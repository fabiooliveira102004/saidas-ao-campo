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
}
const memoriaVazia = (): Memoria => ({ base: {}, ate: 0, acessos: '' })
const lerMemoria = (): Memoria => { try { return { ...memoriaVazia(), ...JSON.parse(localStorage.getItem(CHAVE) ?? '{}') } } catch { return memoriaVazia() } }

/** Ainda não recebeu nada do servidor. Até lá não se envia nem se deixa trabalhar, porque o que chegar ocupa o lugar do que cá está. */
const porReceber = (m: Memoria) => !m.recebeu && m.ate === 0 && !Object.keys(m.base).length && !m.trazer
// Se o que estava neste aparelho se perdeu ou não se lê, comparar com o servidor parecia que se tinha apagado tudo. Recebe de novo.
if (!temGuardado()) localStorage.removeItem(CHAVE)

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
/** Só administra as contas. Vê os nomes e mais nada do que os outros tratam. */
export const soContas = (n = nuvem) => n.ligacao === 'dentro' && n.sessao?.eu?.pode.join() === 'contas'
/** Quem tem algum acesso trabalha nos registos. Os outros só veem o que está publicado. */
export const editor = (s = nuvem.sessao) => !!s?.eu?.pode.length

function acabou(s?: Sessao) {
  const sessao: Sessao = { ...nuvem.sessao, ...s, eu: nuvem.sessao?.eu, ligado: false }
  guardarSessao(sessao)
  por({ ligacao: 'acabou', sessao, aReceber: false })
}

export async function verSessao(): Promise<void> {
  try {
    const s = await pedir<Sessao>('GET', '/sessao')
    localStorage.setItem(CHAVE_SERVIDOR, '1')
    if (!s.ligado && nuvem.sessao?.eu) { acabou(s); return }
    guardarSessao(s)
    por({ ligacao: s.ligado ? 'dentro' : 'fora', sessao: s })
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
const possoVer = (chave: string) => { const t = TIPOS[chave.slice(0, chave.indexOf('/'))]; return !!t && [...t.ler, ...(t.soNome ?? [])].some((a) => nuvem.sessao?.eu?.pode.includes(a as never)) }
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
  const enviar = primeira ? [] : porEnviar(m)
  por({ estado: enviar.length ? 'a-guardar' : nuvem.estado === 'guardado' ? 'guardado' : 'a-guardar', aReceber: primeira })
  let r: Trocado
  try {
    r = await pedir<Trocado>('POST', '/sincronizar', {
      desde: m.ate, acessos: m.acessos,
      mudancas: enviar.map((x) => ({ tipo: x.chave.slice(0, x.chave.indexOf('/')), id: x.chave.slice(x.chave.indexOf('/') + 1), base: x.base, dados: x.dados })),
    })
  } catch (x) {
    if (x instanceof SemRede) { por({ estado: 'sem-rede', aReceber: primeira }); return }
    if (x instanceof ErroDoServidor && x.estado === 401) { acabou(); return }
    // Se perdeu o acesso a meio, a sessão nova diz o que ainda pode fazer.
    if (x instanceof ErroDoServidor && x.estado === 403) { const s = await pedir<Sessao>('GET', '/sessao').catch(() => undefined); if (s) { guardarSessao(s); por({ sessao: s }) } }
    console.error(x)
    por({ estado: 'erro', erro: (x as Error).message, aReceber: primeira })
    return
  }

  const conflitos = new Set(r.conflitos), recusados = new Set(r.recusados)
  for (const x of enviar) if (!conflitos.has(x.chave) && !recusados.has(x.chave)) m.base[x.chave] = { v: m.base[x.chave]?.v ?? 0, d: x.dados ?? undefined }
  const chegadas: Chegada[] = [], vieram = new Set<string>(), aqui = registos(estadoAtual())
  // O que o servidor recusou volta ao que lá está, e no que esta conta não pode escrever manda sempre o servidor. Sem
  // isto, uma mudança que nunca pode seguir ficava aqui para sempre a tapar as novidades.
  const antesDe = (chave: string) => (recusados.has(chave) ? undefined : possoEscrever(chave) ? m.base[chave]?.d : aqui.get(chave))
  for (const n of r.novos) {
    const chave = `${n.tipo}/${n.id}`, agora = lerRegisto(chave, n.dados)
    vieram.add(chave)
    chegadas.push({ chave, antes: antesDe(chave), agora })
    m.base[chave] = { v: n.versao, d: agora }
  }
  // Numa volta completa, o que não veio foi apagado ou deixou de se poder ver.
  if (r.tudo) for (const chave of Object.keys(m.base)) if (!vieram.has(chave)) { chegadas.push({ chave, antes: antesDe(chave), agora: undefined }); delete m.base[chave] }
  // O que está aqui e esta conta já não pode ver nem mudar também sai, mesmo que nunca tenha chegado ao servidor.
  if (r.tudo && !primeira) for (const chave of aqui.keys()) if (!vieram.has(chave) && !possoVer(chave) && !chegadas.some((c) => c.chave === chave)) chegadas.push({ chave, antes: aqui.get(chave), agora: undefined })
  m.ate = r.ate
  m.acessos = r.acessos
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
  if (!lojaAtual().falhaGuardar) try { localStorage.setItem(CHAVE, JSON.stringify(m)) } catch { /* na volta seguinte vem tudo de novo */ }
  por({ estado: 'guardado', erro: undefined, aReceber: false, comConta: m.comConta, recado: recusados.size ? 'Quem tem conta na app só sai da lista depois de lhe tirares a conta.' : undefined })
  // Deram ou tiraram acessos a esta conta. O menu e os botões vêm da sessão, por isso pede-se outra vez.
  if (r.acessos !== [...(nuvem.sessao?.eu?.pode ?? [])].sort().join(',')) {
    const s = await pedir<Sessao>('GET', '/sessao').catch(() => undefined)
    if (s?.ligado) { guardarSessao(s); por({ sessao: s }) }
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
  localStorage.setItem(CHAVE, JSON.stringify({ ...memoriaVazia(), trazer: !!nova }))
  guardarSessao(s)
  por({ ligacao: 'dentro', sessao: s, estado: 'a-guardar', aReceber: !nova && editor(s) })
  await sincronizar()
}

export const faltaEnviar = () => { const m = lerMemoria(); return nuvem.ligacao === 'dentro' && editor() && !porReceber(m) ? porEnviar(m).length : 0 }

/** Sai e limpa este aparelho, para o próximo que o use não ver os nomes. */
export async function sair() {
  if (faltaEnviar()) await sincronizar()
  if (faltaEnviar()) throw new Error('Há mudanças que ainda não chegaram ao servidor. Liga-te à internet antes de sair.')
  await pedir('POST', '/sair', {}).catch((x) => { if (!(x instanceof ErroDoServidor && x.estado === 401)) throw x })
  limparAparelho()
}
export function limparAparelho() {
  localStorage.removeItem(CHAVE)
  localStorage.removeItem('saidas-meu')
  localStorage.removeItem(ANTES)
  for (const k of Object.keys(localStorage)) if (k.startsWith('saidas-ao-campo-ilegivel')) localStorage.removeItem(k)
  guardarSessao(undefined)
  por({ ligacao: 'a-ver', sessao: undefined, estado: 'guardado', comConta: [] })
  substituir(estadoVazio())
  void verSessao()
}
