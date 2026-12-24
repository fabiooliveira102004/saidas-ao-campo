import { useSyncExternalStore } from 'react'
import regras from '../../acessos.json'
import { ErroDoServidor, pedir, SemApi, SemRede, type Sessao, type Trocado } from './api'
import { cargosPadrao } from './cargos'
import { estadoVazio } from './inicial'
import { aoMudar, estadoAtual, lojaAtual, receber, semVolta, substituir, temGuardado } from './loja'
import { igual, lerRegisto, montar, registos, type Chegada } from './registos'
import type { Pessoa } from './tipos'

const CHAVE = 'saidas-nuvem'
const ESPERA_ESCRITA = 1200, ENTRE_VISITAS = 120_000

/** O que o servidor tinha da última vez que falámos com ele. A diferença para o estado de agora é o que falta enviar. */
interface Memoria {
  base: Record<string, { v: number; d?: unknown }>
  ate: number
  acessos: string
  /** Esta conta nasceu agora e o que está neste aparelho é para levar. */
  trazer?: boolean
  /** Já recebeu tudo uma vez. Uma congregação acabada de criar não tem nada para dar, por isso contar registos não chega. */
  recebeu?: boolean
  comConta?: string[]
  /** O formato dos registos quando isto foi escrito. */
  formato: number
  /** O que esta conta podia fazer da última vez que tudo correu bem. */
  pode?: string
}
/** Sobe no acessos.json quando os registos ganham campos ou tipos novos. */
const FORMATO = regras.formato
const memoriaVazia = (): Memoria => ({ base: {}, ate: 0, acessos: '', formato: FORMATO })
/** Quando a memória não cabe no aparelho, fica aqui até a app fechar. Perdê-la fazia parecer que era a primeira vez. */
let viva: Memoria | undefined

/** Uma fotografia já está no estado. Na memória basta uma marca dela, senão cada uma ocupava o dobro. */
const marcaDe = (foto: string) => { let h = 0; for (let i = 0; i < foto.length; i++) h = Math.imul(h ^ foto.charCodeAt(i), 0x01000193); return `marca:${foto.length}:${(h >>> 0).toString(36)}` }
type ComFotos = { fotos?: string[] } | undefined
const semFotos = (m: Memoria): Memoria => ({ ...m, base: Object.fromEntries(Object.entries(m.base).map(([k, b]) => { const f = (b.d as ComFotos)?.fotos; return [k, f ? { ...b, d: { ...(b.d as object), fotos: f.map(marcaDe) } } : b] })) })
const comFotos = (m: Memoria): Memoria => {
  for (const l of estadoAtual().locais) {
    const f = (m.base[`local/${l.id}`]?.d as ComFotos)?.fotos
    if (!f || !l.fotos) continue
    const marcas = new Map(l.fotos.map((x) => [marcaDe(x), x]))
    f.forEach((x, i) => { f[i] = marcas.get(x) ?? x })
  }
  return m
}
const lerMemoria = (): Memoria => {
  if (viva) return viva
  try { const x = JSON.parse(localStorage.getItem(CHAVE) ?? 'null'); return x ? comFotos({ ...memoriaVazia(), formato: 1, ...x }) : memoriaVazia() } catch { return memoriaVazia() }
}
const guardarMemoria = (m: Memoria) => { try { localStorage.setItem(CHAVE, JSON.stringify(semFotos(m))); viva = undefined } catch { viva = m } }
const esquecerMemoria = () => { viva = undefined; localStorage.removeItem(CHAVE) }

/** Ainda não recebeu nada do servidor. Até lá não se envia nem se deixa trabalhar, porque o que chegar ocupa o lugar do que cá está. */
const porReceber = (m: Memoria) => !m.recebeu && m.ate === 0 && !Object.keys(m.base).length && !m.trazer
// Se o que estava neste aparelho se perdeu ou não se lê, comparar com o servidor parecia que se tinha apagado tudo. Recebe de novo.
if (!temGuardado()) esquecerMemoria()

/** acabou = a sessão terminou e este aparelho tem dados dessa conta, por isso só abre depois de entrar outra vez. */
export type Ligacao = 'a-ver' | 'sem-servidor' | 'sem-rede' | 'fora' | 'dentro' | 'acabou'
export interface Nuvem {
  ligacao: Ligacao
  sessao?: Sessao
  /** guardado = está tudo no servidor. */
  estado: 'guardado' | 'a-guardar' | 'sem-rede' | 'erro'
  erro?: string
  /** A primeira vez neste aparelho ainda não acabou de chegar. */
  aReceber: boolean
  /** As pessoas que têm conta na app. Não saem da lista sem lhes tirarem a conta primeiro. */
  comConta: string[]
  /** Alguma coisa que o servidor não deixou fazer e voltou ao que era. */
  recado?: string
}

/** O que este aparelho tinha antes de alguém entrar numa conta. */
export const ANTES = 'saidas-antes-de-entrar'
const CHAVE_SESSAO = 'saidas-sessao'
/** Este endereço tem servidor. Sem isto, abrir sem internet parecia a versão que só vive no aparelho. */
const CHAVE_SERVIDOR = 'saidas-tem-servidor'
const temServidor = () => import.meta.env.VITE_COM_SERVIDOR === '1' || !!localStorage.getItem(CHAVE_SERVIDOR)
const sessaoGuardada = (): Sessao | undefined => { try { return JSON.parse(localStorage.getItem(CHAVE_SESSAO) ?? 'null') ?? undefined } catch { return undefined } }

const inicial = sessaoGuardada()
// Quem já entrou abre logo a app com o que está neste aparelho, sem esperar pelo servidor.
let nuvem: Nuvem = { ligacao: inicial?.ligado ? 'dentro' : inicial ? 'acabou' : 'a-ver', sessao: inicial, estado: 'guardado', aReceber: !!inicial?.ligado && !!inicial.eu?.pode.length && porReceber(lerMemoria()), comConta: inicial?.ligado ? lerMemoria().comConta ?? [] : [] }
const ouvintes = new Set<() => void>()
const por = (n: Partial<Nuvem>) => { nuvem = { ...nuvem, ...n }; ouvintes.forEach((f) => f()) }
export const useNuvem = () => useSyncExternalStore((f) => { ouvintes.add(f); return () => ouvintes.delete(f) }, () => nuvem)
export const nuvemAtual = () => nuvem

const guardarSessao = (s: Sessao | undefined) => { try { s?.eu ? localStorage.setItem(CHAVE_SESSAO, JSON.stringify(s)) : localStorage.removeItem(CHAVE_SESSAO) } catch { /* volta a perguntar ao servidor */ } }
/**
 * Vê e muda tudo, fora as contas dos outros. Uma cópia, juntar duas fichas e desfazer uma pessoa tirada mexem em todas as
 * listas ao mesmo tempo, e com metade delas à vista estragavam a outra metade.
 */
export const podeTudo = (n = nuvem) => n.ligacao !== 'dentro' || Object.keys(regras.acessos).every((a) => a === 'contas' || n.sessao?.eu?.pode.includes(a as never))
/** Vê e escreve as indicações sobre pessoas. São dos anciãos e de quem administra as contas, e o servidor confirma sempre. */
export const veIndicacoes = (n = nuvem) => n.ligacao !== 'dentro' || !!n.sessao?.eu?.pode.includes('anciao')
/** Só administra as contas. Vê os nomes e mais nada do que os outros tratam. */
export const soContas = (n = nuvem) => n.ligacao === 'dentro' && n.sessao?.eu?.pode.join() === 'contas'
/** Quem tem algum acesso trabalha nos registos. Os outros só veem o que está publicado. */
export const editor = (s = nuvem.sessao) => !!s?.eu?.pode.length

function acabou(s?: Sessao) {
  const sessao: Sessao = { ...nuvem.sessao, ...s, eu: nuvem.sessao?.eu, ligado: false }
  guardarSessao(sessao)
  por({ ligacao: 'acabou', sessao, aReceber: false })
}

/** A sessão como o servidor diz que está. Quem deixou de ter acesso a tudo não fica com os nomes no aparelho. */
function sessaoNova(s: Sessao) {
  guardarSessao(s)
  por({ ligacao: s.ligado ? 'dentro' : 'fora', sessao: s })
  if (!s.ligado || editor(s)) return
  const e = estadoAtual()
  esquecerMemoria()
  if (e.pessoas.length || Object.keys(e.meses).length || e.locais.length) substituir(estadoVazio())
}

export async function verSessao(): Promise<void> {
  try {
    const s = await pedir<Sessao>('GET', '/sessao')
    localStorage.setItem(CHAVE_SERVIDOR, '1')
    if (!s.ligado && nuvem.sessao?.eu) { acabou(s); return }
    // Alguém entrou com outra conta e a app fechou-se antes de dar por isso. O que cá está é da conta de antes.
    if (s.ligado && nuvem.sessao?.eu && nuvem.sessao.eu.pessoa !== s.eu?.pessoa) { await entrou(); return }
    sessaoNova(s)
    if (s.ligado && editor(s)) await sincronizar()
  } catch (x) {
    if (nuvem.ligacao === 'dentro') { por({ estado: 'sem-rede' }); return }
    if (nuvem.ligacao === 'acabou') { console.error(x); return }
    // Só é a versão sem servidor se nunca houve um neste endereço. Um erro passageiro não pode abrir uma app vazia.
    por({ ligacao: !temServidor() && (x instanceof SemApi || x instanceof SemRede) ? 'sem-servidor' : 'sem-rede' })
  }
}

const TIPOS: Record<string, { ler: string[]; escrever: string[]; soNome?: string[] } | undefined> = regras.registos
/** Com os acessos da sessão de agora. */
const veCom = (chave: string, pode: string[]) => { const t = TIPOS[chave.slice(0, chave.indexOf('/'))]; return !!t && [...t.ler, ...(t.soNome ?? [])].some((a) => pode.includes(a)) }
const possoVer = (chave: string) => veCom(chave, nuvem.sessao?.eu?.pode ?? [])
const possoEscrever = (chave: string) => { const t = TIPOS[chave.slice(0, chave.indexOf('/'))]?.escrever ?? []; return t.some((a) => nuvem.sessao?.eu?.pode.includes(a as never)) }

function porEnviar(m: Memoria) {
  const agora = registos(estadoAtual())
  const r: { chave: string; base: number; dados: unknown }[] = []
  for (const [chave, dados] of agora) if (possoEscrever(chave) && !igual(m.base[chave]?.d, dados)) r.push({ chave, base: m.base[chave]?.v ?? 0, dados })
  for (const [chave, b] of Object.entries(m.base)) if (b.d !== undefined && !agora.has(chave) && possoEscrever(chave)) r.push({ chave, base: b.v, dados: null })
  return r
}

let aCorrer: Promise<void> | undefined, outraVez = false, seguidas = 0
/** Duas ou três voltas seguidas é normal. Mais do que isto é um engano, e abranda em vez de martelar o servidor. */
const SEGUIDAS = 5
/** Envia o que falta e recebe as novidades. Chamadas ao mesmo tempo juntam-se numa só. */
export function sincronizar(): Promise<void> {
  if (nuvem.ligacao !== 'dentro' || !editor()) return Promise.resolve()
  if (aCorrer) { outraVez = true; return aCorrer }
  aCorrer = comTranca(umaVolta).finally(() => {
    aCorrer = undefined
    if (!outraVez) { seguidas = 0; return }
    outraVez = false
    if (++seguidas < SEGUIDAS) { void sincronizar(); return }
    seguidas = 0
    clearTimeout(relogio)
    relogio = setTimeout(() => void sincronizar(), 30_000)
  })
  return aCorrer
}
/** Dois separadores abertos não sincronizam ao mesmo tempo. */
const comTranca = (f: () => Promise<void>) => ('locks' in navigator ? navigator.locks.request('saidas-sincronizar', f) : f())

async function umaVolta() {
  const m = lerMemoria(), acessosAntes = m.acessos
  // A primeira vez só recebe. Se enviasse, os cargos e a folha de origem iam por cima dos que lá estão.
  const primeira = porReceber(m)
  // Esta versão conhece coisas que a de antes deitava fora. Lê outra vez o que cá estava e pede tudo, antes de enviar.
  const atualizada = m.formato !== FORMATO
  if (atualizada) { for (const [chave, b] of Object.entries(m.base)) b.d = lerRegisto(chave, b.d); m.ate = 0; m.formato = FORMATO }
  // Com acessos novos, o que cá está dessas listas é de origem e não do que lá está. Também só se recebe.
  const tinha = m.recebeu && m.acessos ? m.acessos.split(',') : undefined, acessosDeAgora = [...(nuvem.sessao?.eu?.pode ?? [])].sort().join(',')
  const jaVia = (chave: string) => !tinha || veCom(chave, tinha)
  const enviar = primeira || atualizada || (tinha && m.pode !== acessosDeAgora) ? [] : porEnviar(m)
  // O que estava por seguir numa lista que entretanto deixou de ser desta conta perde-se, e isso diz-se.
  const perdidas = tinha ? [...registos(estadoAtual())].filter(([chave, d]) => jaVia(chave) && !possoEscrever(chave) && TIPOS[chave.slice(0, chave.indexOf('/'))]?.escrever.some((a) => tinha.includes(a)) && !igual(m.base[chave]?.d, d)).length : 0
  por({ estado: enviar.length ? 'a-guardar' : nuvem.estado === 'guardado' ? 'guardado' : 'a-guardar', aReceber: primeira })
  let r: Trocado
  try {
    r = await pedir<Trocado>('POST', '/sincronizar', {
      desde: m.ate, acessos: m.acessos, formato: FORMATO,
      mudancas: enviar.map((x) => ({ tipo: x.chave.slice(0, x.chave.indexOf('/')), id: x.chave.slice(x.chave.indexOf('/') + 1), base: x.base, dados: x.dados })),
    })
  } catch (x) {
    if (x instanceof SemRede) { por({ estado: 'sem-rede', aReceber: primeira }); return }
    if (x instanceof ErroDoServidor && x.estado === 401) { acabou(); return }
    // Se perdeu o acesso a meio, a sessão nova diz o que ainda pode fazer.
    if (x instanceof ErroDoServidor && x.estado === 403) { const s = await pedir<Sessao>('GET', '/sessao').catch(() => undefined); if (s?.ligado) sessaoNova(s); if (s?.ligado && !editor(s)) return }
    // O servidor já tem uma versão mais nova do que a que está aberta. Abre-a sozinha, uma vez.
    if (x instanceof ErroDoServidor && x.estado === 426 && abrirVersaoNova()) return
    console.error(x)
    por({ estado: 'erro', erro: (x as Error).message, aReceber: primeira })
    return
  }

  const conflitos = new Set(r.conflitos), recusados = new Set(r.recusados)
  for (const x of enviar) if (!conflitos.has(x.chave) && !recusados.has(x.chave)) m.base[x.chave] = { v: m.base[x.chave]?.v ?? 0, d: x.dados ?? undefined }
  const chegadas: Chegada[] = [], vieram = new Set<string>(), aqui = registos(estadoAtual())
  // O que o servidor recusou volta ao que lá está, e no que esta conta não pode escrever manda sempre o servidor. Sem
  // isto, uma mudança que nunca pode seguir ficava aqui para sempre a tapar as novidades.
  const antesDe = (chave: string) => (recusados.has(chave) ? undefined : possoEscrever(chave) && jaVia(chave) ? m.base[chave]?.d : aqui.get(chave))
  for (const n of r.novos) {
    const chave = `${n.tipo}/${n.id}`, agora = lerRegisto(chave, n.dados)
    vieram.add(chave)
    chegadas.push({ chave, antes: antesDe(chave), agora })
    m.base[chave] = { v: n.versao, d: agora }
  }
  // Numa volta completa, o que não veio foi apagado ou deixou de se poder ver.
  if (r.tudo) for (const chave of Object.keys(m.base)) if (!vieram.has(chave)) { chegadas.push({ chave, antes: antesDe(chave), agora: undefined }); delete m.base[chave] }
  // O que está aqui e esta conta já não pode ver nem mudar também sai, mesmo que nunca tenha chegado ao servidor.
  if (r.tudo && !primeira) for (const chave of aqui.keys()) if (!vieram.has(chave) && (!possoVer(chave) || !jaVia(chave)) && !chegadas.some((c) => c.chave === chave)) chegadas.push({ chave, antes: aqui.get(chave), agora: undefined })
  m.ate = r.ate
  m.acessos = r.acessos
  m.pode = acessosDeAgora
  m.recebeu = true
  m.comConta = r.comConta ?? []
  delete m.trazer
  if (primeira) {
    const tudo = montar(new Map(chegadas.map((c) => [c.chave, c.agora])))
    if (!tudo.cargos.length) tudo.cargos = cargosPadrao()
    substituir(tudo)
  } else receber(chegadas)
  // Com outros acessos, desfazer trazia de volta o que esta conta já não pode ver.
  if (r.tudo && m.acessos !== acessosAntes) semVolta()
  // Se o estado não coube no aparelho, a memória também não avança, para as duas continuarem a dizer o mesmo.
  if (!lojaAtual().falhaGuardar) guardarMemoria(m)
  por({ estado: 'guardado', erro: undefined, aReceber: false, comConta: m.comConta, recado: recusados.size ? (enviar.some((x) => recusados.has(x.chave) && x.dados === null) ? 'Quem tem conta na app só sai da lista depois de lhe tirares a conta.' : 'Só outro ancião pode dizer que também és ancião.') : perdidas ? 'A tua conta deixou de poder mudar algumas coisas. O que tinhas mudado nelas e ainda não tinha seguido ficou sem efeito.' : undefined })
  // Deram ou tiraram acessos a esta conta. O menu e os botões vêm da sessão, por isso pede-se outra vez.
  if (r.acessos !== [...(nuvem.sessao?.eu?.pode ?? [])].sort().join(',')) {
    const s = await pedir<Sessao>('GET', '/sessao').catch(() => undefined)
    if (s?.ligado) sessaoNova(s)
  }
  if (r.conflitos.length || porEnviar(m).length) outraVez = true
}

/** Garante que este aparelho e o servidor sabem o mesmo, antes de uma coisa que não se pode desfazer a meio. */
export async function emDia(): Promise<boolean> {
  if (nuvem.ligacao !== 'dentro') return true
  for (let i = 0; i < 4; i++) {
    await sincronizar()
    if (nuvem.estado === 'sem-rede' || nuvem.estado === 'erro') return false
    if (nuvem.estado === 'guardado' && !faltaEnviar()) return true
  }
  return false
}

const CHAVE_ABRIU = 'saidas-abriu-versao-nova'
/** Uma vez em cada dez minutos, para nunca ficar a abrir sem parar se a versão nova ainda não chegou a este aparelho. */
function abrirVersaoNova(): boolean {
  try {
    if (lojaAtual().falhaGuardar || Date.now() - Number(sessionStorage.getItem(CHAVE_ABRIU) ?? 0) < 600_000) return false
    sessionStorage.setItem(CHAVE_ABRIU, String(Date.now()))
  } catch { return false }
  location.reload()
  return true
}

let relogio: ReturnType<typeof setTimeout>
export function ligarNuvem() {
  aoMudar(() => {
    if (nuvem.ligacao !== 'dentro' || !editor()) return
    if (nuvem.estado === 'guardado') por({ estado: 'a-guardar' })
    clearTimeout(relogio)
    relogio = setTimeout(() => void sincronizar(), ESPERA_ESCRITA)
  })
  const ver = () => { if (document.visibilityState !== 'visible') return; if (nuvem.ligacao === 'dentro') void sincronizar(); else if (nuvem.ligacao === 'sem-rede') void verSessao() }
  document.addEventListener('visibilitychange', () => {
    // Ao sair da app envia já o que falta, sem esperar pelo relógio.
    // Quem só vê o publicado não sincroniza, e de outro modo não dava por lhe darem um acesso.
    if (document.visibilityState === 'visible' && nuvem.ligacao === 'dentro' && !editor()) void verSessao()
    if (document.visibilityState === 'hidden') { clearTimeout(relogio); if (nuvem.ligacao === 'dentro' && editor() && porEnviar(lerMemoria()).length) void sincronizar() } else ver()
  })
  window.addEventListener('online', ver)
  setInterval(ver, ENTRE_VISITAS)
  void verSessao()
}

/**
 * Depois de entrar. O que estava neste aparelho e não era desta conta fica guardado à parte e nunca se mistura.
 * Numa congregação nova quem manda é este aparelho, que leva pelo menos a pessoa que a criou.
 */
export async function entrou(nova?: { levar: boolean; eu?: Pessoa }) {
  const antes = nuvem.sessao?.eu, daCongregacao = nuvem.sessao?.congregacao
  const s = await pedir<Sessao>('GET', '/sessao')
  // Um navegador que recusa cookies aceita a palavra-passe e esquece logo a entrada. Nada do que cá está se pode apagar por isso.
  if (!s.ligado) throw new Error('Entraste, mas este navegador não guardou a entrada. Vê nas definições dele se os cookies estão bloqueados, ou abre a app noutro.')
  // A mesma pessoa a voltar a entrar, mesmo que lhe tenham mudado o email. O que mudou entretanto neste aparelho ainda segue para o servidor.
  if (antes && antes.pessoa === s.eu?.pessoa && daCongregacao === s.congregacao) {
    guardarSessao(s)
    por({ ligacao: 'dentro', sessao: s })
    await sincronizar()
    return
  }
  // Outra pessoa a entrar onde já estava uma conta. O que cá está é dessa conta e não pode ficar à vista desta.
  localStorage.removeItem('saidas-meu')
  if (antes) substituir(estadoVazio())
  else if (!nova?.levar) {
    const tinha = estadoAtual()
    if (tinha.pessoas.length || Object.keys(tinha.meses).length) try { localStorage.setItem(ANTES, JSON.stringify(tinha)) } catch { /* sem espaço para a cópia */ }
    substituir(estadoVazio())
  }
  if (nova?.eu) substituir({ ...estadoAtual(), pessoas: [...estadoAtual().pessoas, nova.eu] })
  guardarMemoria({ ...memoriaVazia(), trazer: !!nova })
  guardarSessao(s)
  por({ ligacao: 'dentro', sessao: s, estado: 'a-guardar', aReceber: !nova && editor(s) })
  await sincronizar()
}

export const faltaEnviar = () => (nuvem.ligacao === 'dentro' ? porSeguir() : 0)
/** O mesmo, com a sessão acabada. É o que se perdia se outra pessoa entrasse neste aparelho. */
export const porSeguir = () => { const m = lerMemoria(); return editor() && !porReceber(m) ? porEnviar(m).length : 0 }

/** Sai e limpa este aparelho, para o próximo que o use não ver os nomes. */
export async function sair() {
  if (faltaEnviar()) await sincronizar()
  if (faltaEnviar()) throw new Error('Há mudanças que ainda não chegaram ao servidor. Liga-te à internet antes de sair.')
  await pedir('POST', '/sair', {}).catch((x) => { if (!(x instanceof ErroDoServidor && x.estado === 401)) throw x })
  limparAparelho()
}
export function limparAparelho() {
  esquecerMemoria()
  localStorage.removeItem('saidas-meu')
  localStorage.removeItem(ANTES)
  for (const k of Object.keys(localStorage)) if (k.startsWith('saidas-ao-campo-ilegivel')) localStorage.removeItem(k)
  guardarSessao(undefined)
  por({ ligacao: 'a-ver', sessao: undefined, estado: 'guardado', comConta: [] })
  substituir(estadoVazio())
  void verSessao()
}
