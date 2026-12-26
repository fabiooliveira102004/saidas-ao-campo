import { deIso, DIAS, diasEntre, somarDias } from './calendario'
import { parada } from './cargos'
import { ausenteEm, semanasDescanso, vazio } from './distribuir'
import { costumaFazer, eAjudante, haDirigente, junta, papelDe, papelDoLado, podeFazer, porDizerSexo, sexoDe } from './papeis'
import { idDoAceite } from './leitores'
import { marcadoEm, marcarDiscurso } from './oradores'
import { dataDe, DISCURSO, encontroDe, nomeEm, porNome, postosDe, quandoReune, recusasDe, type Posto } from './reunioes'
import type { Designacao, Encontro, Estado, Limite, Pessoa } from './tipos'

/*
 * Quem faz cada parte. Vai para quem está há mais tempo sem a fazer e tem feito menos. Ninguém fica com duas partes na
 * mesma reunião, a não ser uma oração ou um lugar de indicador. O que os anciãos escreveram conta sempre. Quem pode fazer
 * cada parte está em papeis.ts.
 */

/** Dias para trás que contam. */
const MEMORIA = 183
const SUPLENTES = 6

interface Vez { data: string; papel: string; lado: number; encontro: string; com?: string }
/** O que cada um fez ou tem marcado nas outras reuniões, à volta desta data. */
function vezes(e: Estado, x: Encontro, data: string): Map<string, Vez[]> {
  const m = new Map<string, Vez[]>()
  for (const o of e.encontros) {
    if (o.id === x.id) continue
    const d = dataDe(e, o)
    if (Math.abs(diasEntre(d, data)) > MEMORIA) continue
    for (const { parte, lado, nome } of postosDe(o)) if (nome.d) {
      const l = m.get(nome.d) ?? []
      l.push({ data: d, papel: papelDoLado(parte.papel, lado), lado, encontro: o.id, com: nomeEm(parte, 1 - lado).d })
      m.set(nome.d, l)
    }
  }
  return m
}

/** Quem só entra quando não há mais ninguém fica a esta distância dos outros. */
const SO_SE_FALTAR = 3000
/** O que se diz de quem não faz esta parte. À mão pode pôr-se na mesma. */
const NAO_COSTUMA = 'Não costuma fazer esta parte', POR_DIZER = 'Falta dizer se é irmão ou irmã'
/** Quem dirige uma saída nesta semana, e em que dia. Conta para não ter tudo ao mesmo tempo. */
function saidasDaSemana(e: Estado, semana: string): Map<string, string> {
  const fim = somarDias(semana, 6), m = new Map<string, string>()
  for (const k of new Set([semana.slice(0, 7), fim.slice(0, 7)])) for (const d of e.meses[k]?.dias ?? []) {
    if (d.anulado || d.data < semana || d.data > fim) continue
    for (const n of d.saidas.flatMap((s) => s.nomes)) if (n.d && !m.has(n.d)) m.set(n.d, DIAS[deIso(d.data).getDay()].toLocaleLowerCase('pt'))
  }
  return m
}

export const valeLimite = (l: Limite, data: string) => !l.ate || l.ate >= data
/** O que os anciãos escreveram e que impede esta parte. Uma nota sozinha não impede nada. */
export function limiteQueImpede(limites: Limite[], pessoa: string, papel: string, par: string | undefined, data: string): Limite | undefined {
  return limites.find((l) => valeLimite(l, data) && (
    (l.tipo === 'nada' && l.pessoa === pessoa) || (l.tipo === 'papeis' && l.pessoa === pessoa && !!l.papeis?.includes(papel)) ||
    (l.tipo === 'par' && !!par && ((l.pessoa === pessoa && l.com === par) || (l.pessoa === par && l.com === pessoa)))))
}

/** O que lê quem não é ancião. Não diz de onde vem. */
export const SALTAR = 'Não está disponível para esta parte'
export interface Possivel {
  pessoa: Pessoa
  custo: number
  /** Porque é que não pode. À mão pode escolher-se na mesma. */
  impedido?: string
  /** Não é impedimento, mas convém saber. */
  reparo?: string
  /** A última vez nesta parte, e quantas partes teve em seis meses. */
  ultima?: string
  total: number
  aqui: number
}
interface Contexto { e: Estado; x: Encontro; data: string; antes: Map<string, Vez[]>; dirigente: boolean; recusou: Set<string>; semente: number; saidas: Map<string, string>; /** A app só conhece as últimas semanas, por isso não pode falar de seis meses. */ recente: boolean }
export function contexto(e: Estado, x: Encontro, semente = 0): Contexto {
  const data = dataDe(e, x), antes = vezes(e, x, data)
  const recente = !e.encontros.some((o) => { const n = diasEntre(dataDe(e, o), data); return o.id !== x.id && n >= 120 && n <= MEMORIA && dataDe(e, o) < data })
  return { e, x, data, antes, recente, saidas: saidasDaSemana(e, x.semana), dirigente: haDirigente(e.pessoas), recusou: new Set(recusasDe(e.aceites, x).map((r) => r.aceite.pessoa)), semente }
}
const calhas = (t: string) => { let h = 2166136261; for (let i = 0; i < t.length; i++) h = Math.imul(h ^ t.charCodeAt(i), 16777619); return ((h >>> 0) % 1000) / 1000 }

/** A leitura do estudo bíblico vai primeiro para os servos ministeriais, e só para um ancião quando nenhum pode. */
const LEITOR_ESTUDO = 'leitor-estudo'
/** Os anciãos fazem falta onde só eles podem estar. Se alguém o faz por costume, diz-se na ficha e deixa de contar. */
const guardar = (p: Pessoa, papel: string) => (!p.cargos.includes('anciao') || p.faz?.[papel] ? 0 : papel === LEITOR_ESTUDO ? SO_SE_FALTAR : papelDe(papel).equipa ? 90 : 0)

const eOracao = (papel: string) => papel.startsWith('oracao-')

/** Como fica esta pessoa neste lugar. Quanto menor o custo, mais indicada. */
export function avaliar(c: Contexto, pessoa: Pessoa, parte: Designacao, lado: number): Possivel {
  const { e, x, data } = c, papel = papelDoLado(parte.papel, lado), equipa = !!papelDe(papel).equipa
  const par = nomeEm(parte, 1 - lado).d, companhia = parte.com ? par : undefined
  const ca = postosDe(x).filter((o) => o.nome.d === pessoa.id && !(o.parte.id === parte.id && o.lado === lado))
  // Ninguém está à porta e no auditório ao mesmo tempo, por isso dois lugares de indicador também chocam.
  const noutroSitio = junta(papel) && equipa ? ca.find((o) => o.parte.papel === papel) : undefined
  const choca = ca.find((o) => o.parte.id === parte.id || (!junta(papel) && !junta(papelDoLado(o.parte.papel, o.lado))))
  const parceiro = companhia && eAjudante(parte.papel, 1) ? e.pessoas.find((p) => p.id === companhia) : undefined
  // As demonstrações são das irmãs. Quando se põe um irmão à mão, quem o acompanha é outro irmão.
  const faz = podeFazer(pessoa, papel, c.dirigente) || (!!parceiro && sexoDe(parceiro) === 'h' && pessoa.faz?.[papel] === undefined && costumaFazer(pessoa, 'leitura'))
  const ausente = ausenteEm(pessoa, data), limite = limiteQueImpede(e.limites, pessoa.id, papel, companhia, data)
  const impedido = parada(pessoa) ? parada(pessoa)
    : ausente ? 'Ausente neste dia'
      : noutroSitio ? `Já está ${noutroSitio.parte.onde ? `em ${noutroSitio.parte.onde}` : 'noutro sítio'} nesta reunião`
      : choca ? `Já tem ${papelDe(papelDoLado(choca.parte.papel, choca.lado)).t.toLocaleLowerCase('pt')} nesta reunião`
        : limite ? (!limite.id ? SALTAR : limite.tipo === 'par' ? 'Os anciãos pediram para não juntar estas duas pessoas' : 'Os anciãos pediram para não dar esta parte')
          : c.recusou.has(pessoa.id) ? 'Disse que não pode nesta reunião'
            : x.evitar?.includes(pessoa.id) ? 'Pediste para evitar nesta reunião'
              : parceiro && sexoDe(pessoa) && sexoDe(parceiro) && sexoDe(pessoa) !== sexoDe(parceiro) ? 'O par costuma ser de dois irmãos ou de duas irmãs'
                : !faz ? (porDizerSexo(pessoa, papel) ? POR_DIZER : NAO_COSTUMA) : undefined
  const l = c.antes.get(pessoa.id) ?? [], passadas = l.filter((v) => v.data < data), mesma = l.filter((v) => v.papel === papel)
  const longe = (vs: Vez[]) => vs.reduce((m, v) => Math.min(m, Math.abs(diasEntre(v.data, data))), MEMORIA)
  const noPalco = l.filter((v) => !papelDe(v.papel).equipa), semana = l.some((v) => v.encontro !== x.id && v.encontro.startsWith(x.semana) && !papelDe(v.papel).equipa)
  const descanso = semanasDescanso(e) * 7
  let custo = (MEMORIA - longe(mesma)) + mesma.length * 25 + (equipa ? l.filter((v) => papelDe(v.papel).equipa).length * 6 : noPalco.length * 14)
  if (!equipa && longe(noPalco) < descanso) custo += 90 - longe(noPalco) * 3
  if (!equipa && semana) custo += 40
  custo += guardar(pessoa, papel)
  const saida = c.saidas.get(pessoa.id)
  if (saida && !equipa) custo += 45
  // A equipa é a mesma nas duas reuniões da semana, por isso quem já lá está fica para o fim.
  if (!equipa && x.tipo === 'fim' && l.some((v) => papelDe(v.papel).equipa && v.encontro.startsWith(x.semana))) custo += 150
  // Quem já tem uma parte pode fazer a oração ou ser indicador, mas só quando faz falta.
  if (ca.length) custo += equipa || ca.some((o) => papelDe(o.parte.papel).equipa) ? 260 : 60
  // As duas orações são de pessoas diferentes, a não ser que não haja mesmo mais ninguém.
  if (eOracao(papel) && ca.some((o) => eOracao(o.parte.papel))) custo += SO_SE_FALTAR
  if (companhia && l.some((v) => v.com === companhia && Math.abs(diasEntre(v.data, data)) < 120)) custo += 70
  if (parte.papel === 'demonstracao' && l.some((v) => v.papel === papel && v.lado === lado)) custo += 10
  custo += calhas(`${c.semente} ${x.id} ${pessoa.id} ${papel}`) * (c.semente ? 60 : 8)
  const ultima = passadas.filter((v) => v.papel === papel).map((v) => v.data).sort().at(-1)
  return {
    pessoa, custo, impedido, ultima, total: passadas.length, aqui: passadas.filter((v) => v.papel === papel).length,
    reparo: ca.length ? `Também tem ${ca.map((o) => papelDe(papelDoLado(o.parte.papel, o.lado)).t.toLocaleLowerCase('pt')).join(' e ')}` : semana && !equipa ? 'Tem outra parte nesta semana' : saida && !equipa ? `Dirige a saída de ${saida} nesta semana` : undefined,
  }
}
/** Todas as pessoas para um lugar, da mais indicada para a menos. As que não podem vêm no fim, com a razão. */
export const possiveis = (c: Contexto, parte: Designacao, lado: number): Possivel[] =>
  c.e.pessoas.map((p) => avaliar(c, p, parte, lado)).sort((a, b) => Number(!!a.impedido) - Number(!!b.impedido) || a.custo - b.custo || a.pessoa.nome.localeCompare(b.pessoa.nome, 'pt'))

/** Dizer há quanto tempo, sem números a mais. */
const haQuanto = (ultima: string, data: string) => { const s = Math.round(diasEntre(ultima, data) / 7); return s <= 1 ? 'há uma semana' : `há ${s} semanas` }
export function razoes(c: Contexto, p: Possivel, parte: Designacao, lado: number): string[] {
  const papel = papelDoLado(parte.papel, lado), r: string[] = [], { x } = c
  const dai = daReuniao(c, parte, lado)
  if (dai?.id === p.pessoa.id) r.push(dai.porque)
  if (p.pessoa.faz?.[papel]) r.push('Está na ficha que faz esta parte')
  else if (papel === 'sentinela' && c.dirigente) r.push('É quem dirige o estudo de A Sentinela')
  r.push(p.ultima ? `Fez esta parte ${haQuanto(p.ultima, c.data)}` : c.recente ? 'Sem registo de já ter feito esta parte' : 'Ainda não fez esta parte')
  const cargo = c.e.cargos.find((y) => y.id === papelDe(papel).cargo)
  if (cargo && p.pessoa.cargos.includes(cargo.id)) r.push(`Tem o cargo ${cargo.nome}`)
  if (papel === LEITOR_ESTUDO && !p.pessoa.faz?.[papel]) r.push(p.pessoa.cargos.includes('anciao') ? 'É ancião, e nesta leitura vão primeiro os servos ministeriais' : 'É servo ministerial, e nesta leitura vão eles primeiro')
  const n = p.total === 1 ? '1 parte' : `${p.total} partes`
  r.push(c.recente ? (p.total ? `Tem ${n} ${p.total === 1 ? 'registada' : 'registadas'}` : 'Ainda não tem partes registadas') : p.total ? `Teve ${n} em seis meses` : 'Não teve nenhuma parte em seis meses')
  if (p.reparo) r.push(p.reparo)
  const amais = somarDias(x.semana, 7), seguinte = (c.antes.get(p.pessoa.id) ?? []).filter((v) => v.data >= amais && v.data < somarDias(amais, 7) && !papelDe(v.papel).equipa).sort((a, b) => a.data.localeCompare(b.data))[0]
  if (seguinte) r.push('Já tem uma parte na semana seguinte')
  return r
}

/** Lugares que dependem de outro. A equipa é a mesma nas duas reuniões da semana, e no fim de semana quem preside ora primeiro e quem discursa ora no fim. */
function daReuniao(c: Contexto, parte: Designacao, lado: number): { id: string; porque: string } | undefined {
  const { e, x } = c
  if (lado) return undefined
  if (papelDe(parte.papel).equipa) {
    if (x.tipo !== 'fim') return undefined
    const meio = encontroDe(e, x.semana, 'meio'), igual = (p: Designacao) => p.papel === parte.papel && (p.onde ?? '') === (parte.onde ?? '')
    const id = meio?.partes.filter(igual)[x.partes.filter(igual).findIndex((p) => p.id === parte.id)]?.quem.d
    return id ? { id, porque: 'Faz o mesmo na reunião do meio da semana' } : undefined
  }
  if (x.tipo !== 'fim') return undefined
  const de = (papel: string) => x.partes.find((p) => p.papel === papel)?.quem.d
  if (parte.papel === 'oracao-inicial') { const id = de('presidente-fim'); return id ? { id, porque: 'Quem preside faz a oração inicial' } : undefined }
  if (parte.papel === 'oracao-final') { const id = de('discurso-publico'); return id ? { id, porque: 'Quem faz o discurso ora no fim' } : undefined }
  return undefined
}

/** Quem preside ou discursa mudou. As orações que dependem dele acompanham, se foi a app que as pôs e ninguém as aceitou. */
export function acompanhar(e: Estado, x: Encontro, papel: string) {
  if (papel !== 'presidente-fim' && papel !== 'discurso-publico') return
  const c = contexto(e, x), p = postosDe(x).find((o) => o.parte.papel === (papel === 'presidente-fim' ? 'oracao-inicial' : 'oracao-final'))
  const dai = p && (vazio(p.nome) || p.nome.a) && !aceitou(e, x, p) ? daReuniao(c, p.parte, p.lado) : undefined, quem = e.pessoas.find((y) => y.id === dai?.id)
  if (p && quem && !avaliar(c, quem, p.parte, p.lado).impedido) porNome(p.parte, p.lado, { d: quem.id, a: 1 })
}

const aceitou = (e: Pick<Estado, 'aceites'>, x: Encontro, p: Posto) => e.aceites.some((a) => a.encontro === x.id && a.parte === p.parte.id && a.lado === p.lado && a.pessoa === p.nome.d && a.pode)
/** Tira o que a app tinha escolhido e ainda ninguém aceitou. O que foi posto à mão fica. */
export function largarPropostos(e: Pick<Estado, 'aceites'>, x: Encontro) {
  for (const p of postosDe(x)) if (p.nome.a && !aceitou(e, x, p)) porNome(p.parte, p.lado, {})
}

export interface Proposta { encontro: Encontro; preenchidos: number; faltam: Posto[] }
/**
 * Preenche os lugares vazios. Começa pelos que têm menos gente, para um ancião não ir para a leitura quando faz falta a
 * presidir. Se no fim sobrar um lugar, tenta trocar alguém que a app já pôs noutro.
 */
export function propor(e: Estado, original: Encontro, semente = 0): Proposta {
  const x = structuredClone(original), c = contexto(e, x, semente)
  const vazios = () => postosDe(x).filter((p) => vazio(p.nome) && !(papelDe(p.parte.papel).aMao && !p.lado))
  const ficam = (p: Posto) => possiveis(c, p.parte, p.lado).filter((y) => !y.impedido)
  let preenchidos = 0
  const por = (p: Posto, id: string) => { porNome(p.parte, p.lado, { d: id, a: 1 }); preenchidos++ }
  // As orações e a equipa que se repete escolhem-se depois, porque dependem do resto.
  const fase = (p: Posto) => (junta(p.parte.papel) ? 2 : eAjudante(p.parte.papel, p.lado) && p.lado ? 1 : 0)
  for (const f of [0, 1, 2]) {
    let falta = vazios().filter((p) => fase(p) === f)
    for (const p of falta) { const dai = daReuniao(c, p.parte, p.lado), quem = dai && e.pessoas.find((y) => y.id === dai.id); if (quem && !avaliar(c, quem, p.parte, p.lado).impedido) por(p, quem.id) }
    falta = vazios().filter((p) => fase(p) === f)
    while (falta.length) {
      // Primeiro o lugar que menos gente pode ocupar. Quem só entra se faltar alguém não conta, para um servo não ir parar a outro lado.
      const l = falta.map((p) => { const quem = ficam(p); return { p, quem, quantos: quem.filter((y) => y.custo < SO_SE_FALTAR).length || quem.length } }).sort((a, b) => a.quantos - b.quantos || Number(!!papelDe(a.p.parte.papel).equipa) - Number(!!papelDe(b.p.parte.papel).equipa) || (a.quem[0]?.custo ?? 0) - (b.quem[0]?.custo ?? 0))
      const { p, quem } = l[0]
      falta = falta.filter((y) => y !== p)
      if (quem.length) por(p, quem[0].pessoa.id)
      else if (desenrascar(c, p)) preenchidos++
    }
  }
  return { encontro: x, preenchidos, faltam: vazios() }
}
/** Alguém que podia fazer isto já está noutro lugar. Se esse outro tiver mais gente, trocam. */
function desenrascar(c: Contexto, falta: Posto): boolean {
  const { x } = c
  const outros = postosDe(x).filter((o) => o.nome.a && o.nome.d && o.parte.id !== falta.parte.id)
  for (const o of outros) {
    const id = o.nome.d!, pessoa = c.e.pessoas.find((p) => p.id === id)
    if (!pessoa) continue
    porNome(o.parte, o.lado, {})
    if (!avaliar(c, pessoa, falta.parte, falta.lado).impedido) {
      porNome(falta.parte, falta.lado, { d: id, a: 1 })
      const outro = possiveis(c, o.parte, o.lado).find((y) => !y.impedido)
      if (outro) { porNome(o.parte, o.lado, { d: outro.pessoa.id, a: 1 }); return true }
      porNome(falta.parte, falta.lado, {})
    }
    porNome(o.parte, o.lado, o.nome)
  }
  return false
}

/** Quem entra se alguém disser que não pode. Fica escrito por ordem, para o servidor poder tratar disso a qualquer hora. */
export function porSuplentes(e: Estado, x: Encontro) {
  const c = contexto(e, x)
  for (const p of x.partes) {
    const l = [0, ...(p.com ? [1] : [])].map((lado) => (papelDe(p.papel).aMao && !lado ? [] : possiveis(c, p, lado).filter((y) => !y.impedido && y.pessoa.id !== nomeEm(p, lado).d).slice(0, SUPLENTES).map((y) => y.pessoa.id)))
    if (l.some((y) => y.length)) p.suplentes = l; else delete p.suplentes
  }
}
/** O mesmo que o servidor faz quando alguém recusa pela app. Serve a quem trata das designações, quando lhe dizem de viva voz. */
export function substituir(e: Estado, x: Encontro, parte: Designacao, lado: number): Pessoa | undefined {
  const melhor = papelDe(parte.papel).aMao && !lado ? undefined : possiveis(contexto(e, x), parte, lado).find((y) => !y.impedido && y.pessoa.id !== nomeEm(parte, lado).d)
  porNome(parte, lado, melhor ? { d: melhor.pessoa.id, a: 1 } : {})
  return melhor?.pessoa
}

/** Escreve o que alguém respondeu de viva voz ou por mensagem, como se tivesse sido na app. */
export function anotarResposta(e: Estado, x: Encontro, parte: string, lado: 0 | 1, pessoa: string, pode: boolean) {
  const a = e.aceites.find((r) => r.encontro === x.id && r.parte === parte && r.lado === lado && r.pessoa === pessoa), novo = { encontro: x.id, parte, lado, pessoa, pode, data: x.publicado?.data }
  if (a) Object.assign(a, novo); else e.aceites.push({ id: idDoAceite(novo), ...novo })
}
/** Deixa de fazer designações. Sai de tudo o que ainda está por vir, e entra quem vier a seguir. */
export function deixarDeFazer(e: Estado, id: string, hoje: string, novoId: () => string) {
  const tem = e.limites.find((l) => l.pessoa === id && l.tipo === 'nada')
  if (tem) delete tem.ate; else e.limites.push({ id: novoId(), pessoa: id, tipo: 'nada' })
  for (const d of e.discursos.filter((y) => y.quem?.d === id && somarDias(y.id, 6) >= hoje)) marcarDiscurso(e, d.id)
  for (const x of e.encontros.filter((y) => dataDe(e, y) >= hoje)) {
    const dele = postosDe(x).filter((p) => p.nome.d === id)
    for (const p of dele) substituir(e, x, p.parte, p.lado)
    if (dele.length && x.publicado) porSuplentes(e, x)
  }
}

export interface AvisoReuniao { nivel: 'falta' | 'erro' | 'atencao'; texto: string; parte?: string; lado?: number; /** Fica resolvido só com publicar outra vez. */ dia?: true }
/** O que convém ver antes de publicar, e o que mudou depois. */
export function verificarReuniao(e: Estado, x: Encontro): AvisoReuniao[] {
  const c = contexto(e, x), r: AvisoReuniao[] = [], q = quandoReune(e, x.semana, x.tipo)
  if (x.publicado && q && (q.data !== x.publicado.data || q.hora !== x.publicado.hora)) r.push({ nivel: 'erro', dia: true, texto: `Passou para ${DIAS[deIso(q.data).getDay()]}, dia ${deIso(q.data).getDate()}, às ${q.hora}. Publica outra vez para todos saberem.` })
  for (const { parte, lado, nome } of postosDe(x)) {
    const o = { parte: parte.id, lado }, t = lado ? `${papelDe(parte.papel).par}, ${parte.titulo ?? papelDe(parte.papel).t}` : [parte.titulo ?? papelDe(parte.papel).t, parte.onde].filter(Boolean).join(', ')
    if (vazio(nome)) { r.push({ ...o, nivel: 'falta', texto: `Falta escolher ${t}` }); continue }
    const pessoa = e.pessoas.find((p) => p.id === nome.d)
    if (!pessoa) continue
    const a = avaliar(c, pessoa, parte, lado)
    // Quem foi posto à mão numa parte que não costuma fazer é escolha de quem trata disto. Se foi a app, é porque a ficha mudou.
    if (a.impedido && !(!nome.a && (a.impedido === NAO_COSTUMA || a.impedido === POR_DIZER))) r.push({ ...o, nivel: a.impedido.startsWith('O par') || a.impedido.startsWith('Pediste') || a.impedido === NAO_COSTUMA ? 'atencao' : 'erro', texto: `${t}, ${pessoa.nome}. ${a.impedido}` })
  }
  const m = x.tipo === 'fim' ? marcadoEm(e, x.semana) : undefined
  if (m?.orador && !m.confirmado) r.push({ nivel: 'atencao', texto: `${m.nome} ainda não confirmou o discurso`, parte: x.partes.find((p) => p.papel === DISCURSO)!.id, lado: 0 })
  return r
}
