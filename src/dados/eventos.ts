import { acertarDatas, agrupar, DIAS, deIso, diasEntre, diaSemana, inicioSemana, juntarPalavras, MESES, numeroDia, semSaidaPor, somarDias } from './calendario'
import type { Cor } from './cores'
import { haReuniao, REUNIOES, reunioesEm, type ComReunioes } from './horario'
import { manutencaoComEvento } from './manutencao'
import { dizerNaVez, limpezaDe, nomeDoGrupo, quemLimpa, todasAsVezes } from './limpeza'
import { dizerDatas, efeito } from './mudancas'
import type { ConfigFolha, Estado, Evento, Mes, TipoEvento, TipoReuniao } from './tipos'
import type { NomeIcone } from '../ui/Icone'

/*
 * Os eventos da congregação. Uma assembleia tira as saídas e as reuniões, uma visita passa a reunião para outro dia, a
 * Celebração só se escreve na folha. O que cada um costuma fazer está aqui, e em cada evento muda-se o que for preciso.
 */

interface Costume { v: TipoEvento; t: string; ajuda: string; cor: Cor; icone: NomeIcone; dias: number; semSaida: boolean; avisar?: number; /** Dia da semana em que começa. */ comeca?: number }
export const TIPOS_EVENTO: Costume[] = [
  { v: 'assembleia', t: 'Assembleia de circuito', ajuda: 'Sem saída nem reuniões', cor: 'azul', icone: 'pessoas', dias: 1, semSaida: true, avisar: 14 },
  { v: 'congresso', t: 'Congresso', ajuda: 'Vários dias, sem saída nem reuniões', cor: 'roxo', icone: 'grupos', dias: 3, semSaida: true, avisar: 30 },
  { v: 'visita', t: 'Visita do superintendente de circuito', ajuda: 'Uma semana, com a reunião à terça', cor: 'verde', icone: 'conta', dias: 6, semSaida: false, avisar: 30 },
  { v: 'celebracao', t: 'Celebração', ajuda: 'Sem a reunião dessa semana', cor: 'indigo', icone: 'noite', dias: 1, semSaida: false, avisar: 14 },
  { v: 'campanha', t: 'Campanha da Celebração', ajuda: 'As semanas dos convites', cor: 'laranja', icone: 'publicar', dias: 21, semSaida: false, avisar: 14 },
  { v: 'especial', t: 'Reunião especial', ajuda: 'Um dia sem saída', cor: 'turquesa', icone: 'estrela', dias: 1, semSaida: true },
  { v: 'outro', t: 'Outro evento', ajuda: 'Dizes tu o que muda', cor: 'cinza', icone: 'mais', dias: 1, semSaida: false },
]
/** O tipo a que corresponde um motivo escrito à mão. */
export const tipoPeloNome = (nome: string | undefined): TipoEvento | undefined => TIPOS_EVENTO.find((t) => t.t === nome)?.v
export const costumeDe = (t: TipoEvento) => TIPOS_EVENTO.find((x) => x.v === t)!

const eFimDeSemana = (iso: string) => [0, 6].includes(diaSemana(iso))
/** O que costuma acontecer às reuniões na semana deste evento. Só fala das que a congregação já disse que tem. */
export function reunioesDeCostume(e: ComReunioes, tipo: TipoEvento, de: string): Evento['reunioes'] {
  const tem = (t: TipoReuniao) => e.reunioes.some((r) => r.tipo === t), r: NonNullable<Evento['reunioes']> = {}
  if (tipo === 'assembleia' || tipo === 'congresso') for (const { v } of REUNIOES) if (tem(v)) r[v] = 'nao'
  if (tipo === 'celebracao') { const t = eFimDeSemana(de) ? 'fim' : 'meio'; if (tem(t)) r[t] = 'nao' }
  if (tipo === 'visita') {
    const terca = somarDias(inicioSemana(de), 1)
    if (tem('meio') && !reunioesEm({ ...e, eventos: [] }, terca).some((x) => x.tipo === 'meio')) r.meio = terca
  }
  return Object.keys(r).length ? r : undefined
}

export function eventoNovo(tipo: TipoEvento, id: string): Evento {
  const c = costumeDe(tipo)
  return { id, tipo, nome: tipo === 'outro' ? '' : c.t, de: '', ate: '', semSaida: c.semSaida, ...(c.avisar && { avisar: c.avisar }) }
}

/** Muda o primeiro dia. O evento continua com os mesmos dias de duração, e o que se disse das reuniões vai atrás. */
export function mudarInicio(e: ComReunioes, v: Evento, de: string): Evento {
  if (!v.de) return comReunioes({ ...v, de, ate: somarDias(de, costumeDe(v.tipo).dias - 1) }, reunioesDeCostume(e, v.tipo, de))
  const n = diasEntre(v.de, de), eraCostume = JSON.stringify(v.reunioes) === JSON.stringify(reunioesDeCostume(e, v.tipo, v.de))
  const levadas = v.reunioes && Object.fromEntries(Object.entries(v.reunioes).map(([t, d]) => [t, d === 'nao' ? d : somarDias(d, n)]))
  return comReunioes({ ...v, de, ate: somarDias(v.ate, n) }, eraCostume ? reunioesDeCostume(e, v.tipo, de) : levadas)
}
export function comReunioes(v: Evento, reunioes: Evento['reunioes']): Evento {
  const { reunioes: _, ...resto } = v
  return reunioes && Object.keys(reunioes).length ? { ...resto, reunioes } : resto
}

/* ---------- Ler ---------- */

export const porOrdem = (l: Evento[]) => [...l].sort((a, b) => a.de.localeCompare(b.de) || a.ate.localeCompare(b.ate) || a.nome.localeCompare(b.nome, 'pt'))
export const eventosEm = (l: Evento[], iso: string) => porOrdem(l.filter((v) => v.de <= iso && iso <= v.ate))
export const eventosDoMes = (l: Evento[], chave: string) => porOrdem(l.filter((v) => v.de.slice(0, 7) <= chave && chave <= v.ate.slice(0, 7)))
export const proximosEventos = (l: Evento[], hoje: string, ateDias = 366) => porOrdem(l.filter((v) => v.ate >= hoje && v.de <= somarDias(hoje, ateDias)))
/** Os que estão a chegar e ainda não estão tratados. */
export const aPreparar = (l: Evento[], hoje: string) => porOrdem(l.filter((v) => v.avisar && !v.pronto && v.ate >= hoje && somarDias(v.de, -v.avisar) <= hoje))

const comMes = (iso: string) => `${numeroDia(iso)} de ${MESES[deIso(iso).getMonth()]}`
/** "domingo, 14 de fevereiro" ou "de 2 a 7 de março" */
export function dizerQuando(v: Pick<Evento, 'de' | 'ate' | 'hora'>): string {
  const hora = v.hora ? `, às ${v.hora}` : ''
  if (v.de === v.ate) return `${DIAS[diaSemana(v.de)]}, ${comMes(v.de)}${hora}`
  return `de ${v.de.slice(0, 7) === v.ate.slice(0, 7) ? numeroDia(v.de) : comMes(v.de)} a ${comMes(v.ate)}${hora}`
}
/** "Daqui a 3 semanas" */
export function daqui(v: Pick<Evento, 'de' | 'ate'>, hoje: string): string {
  const n = diasEntre(hoje, v.de)
  if (n <= 0) return v.ate < hoje ? 'Já passou' : v.de === v.ate ? 'Hoje' : 'A decorrer'
  if (n === 1) return 'Amanhã'
  if (n < 14) return `Daqui a ${n} dias`
  return n < 60 ? `Daqui a ${Math.floor(n / 7)} semanas` : `Daqui a ${Math.round(n / 30.4)} meses`
}
/** "terça-feira, 2 de março" */
const diaInteiro = (iso: string) => `${DIAS[diaSemana(iso)]}, ${comMes(iso)}`
/** O que este evento faz às saídas e às reuniões, em poucas palavras. */
export function oQueFaz(v: Evento): string[] {
  const r = v.reunioes ?? {}, nao = REUNIOES.filter((q) => r[q.v] === 'nao')
  return [
    ...(v.semSaida ? ['Sem saída'] : []),
    ...(nao.length === REUNIOES.length ? ['Sem reuniões'] : nao.map((q) => `Sem a reunião ${q.v === 'meio' ? 'do meio da semana' : 'do fim de semana'}`)),
    ...new Set(REUNIOES.flatMap((q) => (r[q.v] && r[q.v] !== 'nao' ? [`Reunião ${eFimDeSemana(r[q.v]!) ? 'no' : 'na'} ${diaInteiro(r[q.v]!)}`] : []))),
  ]
}

/* ---------- Na folha ---------- */

/** "Dia 22, Celebração às 20:00" ou "3 a 8, Visita do superintendente de circuito" */
export function linhaDoEvento(v: Evento): string {
  const quando = v.de === v.ate ? `Dia ${numeroDia(v.de)}` : v.de.slice(0, 7) === v.ate.slice(0, 7) ? `${numeroDia(v.de)} a ${numeroDia(v.ate)}` : `${comMes(v.de)} a ${comMes(v.ate)}`
  return `${quando}, ${v.nome}${v.hora ? ` às ${v.hora}` : ''}${v.local ? `, ${v.local}` : ''}`
}
/** Os eventos do mês que ainda não se leem na tabela. Uma assembleia de um dia já lá está, no dia sem saída. */
export const paraAFolha = (mes: Mes, eventos: Evento[], cfg: Pick<ConfigFolha, 'mostrarEventos' | 'mostrarAnulados'>): Evento[] =>
  cfg.mostrarEventos ? eventosDoMes(eventos, mes.chave).filter((v) => v.de !== v.ate || !cfg.mostrarAnulados || !mes.dias.some((d) => d.data === v.de && d.anulado?.motivo === v.nome)) : []

/* ---------- Mudar ---------- */

/**
 * Junta, muda ou tira um evento, e acerta tudo o que depende dele. Os dias já criados perdem ou ganham saídas, e as escalas
 * que seguem as reuniões vão atrás delas. O que já passou fica como foi.
 */
export function mudarEvento(e: Estado, qual: string | undefined, agora: Evento | undefined, hoje: string, escalas = true) {
  const antes = { reunioes: e.reunioes, eventos: e.eventos }
  acertarDatas(e, hoje, () => { e.eventos = [...e.eventos.filter((v) => v.id !== qual), ...(agora ? [agora] : [])] })
  if (!escalas) return
  for (const s of e.escalas.filter((x) => x.reunioes)) for (const data of Object.keys(s.feita).sort()) {
    if (data < hoje || !haReuniao(antes, data) || haReuniao(e, data)) continue
    const tipo = reunioesEm(antes, data)[0].tipo, semana = inicioSemana(data), cheia = (d: string) => s.feita[d]?.some((n) => n.d || n.t)
    const nova = Array.from({ length: 7 }, (_, i) => somarDias(semana, i)).find((d) => reunioesEm(e, d).some((r) => r.tipo === tipo))
    if (nova && nova >= hoje && cheia(data) && !cheia(nova)) s.feita[nova] = s.feita[data]
    delete s.feita[data]
  }
}

/** O que vai acontecer, para se ler antes de aceitar. */
export function oQueMuda(antes: Estado, depois: Estado, hoje: string): string[] {
  const r: string[] = [], f = efeito(antes, depois), datas = (e: Estado) => new Set(Object.values(e.meses).flatMap((m) => m.dias.filter((d) => d.data >= hoje && semSaidaPor(e, d.data) && d.anulado).map((d) => d.data)))
  const eram = datas(antes), sao = datas(depois), sem = [...sao].filter((d) => !eram.has(d)), volta = [...eram].filter((d) => !sao.has(d))
  if (sem.length) r.push(`Fica sem saída a ${dizerDatas(sem)}.`)
  if (volta.length) r.push(`A ${dizerDatas(volta)} volta a ser como era.`)
  // Quem deixa de dirigir, dia a dia, para não repetir a data a cada nome.
  const porDia = agrupar(f.livres, (x) => x.data).map(([d, x]) => `${juntarPalavras(x.map((y) => y.nome))} a ${comMes(d)}`)
  if (porDia.length) r.push(`${f.livres.length === 1 ? 'Deixa de dirigir' : 'Deixam de dirigir'} ${juntarPalavras(porDia.length > 5 ? [...porDia.slice(0, 4), `outros em mais ${porDia.length - 4} dias`] : porDia)}.`)
  if (f.porAtribuir) r.push(`${f.porAtribuir === 1 ? 'Fica 1 lugar' : `Ficam ${f.porAtribuir} lugares`} por escolher no programa.`)
  for (const s of depois.escalas) {
    const a = antes.escalas.find((x) => x.id === s.id), com = (x: typeof s | undefined) => Object.keys(x?.feita ?? {}).filter((d) => d >= hoje && x!.feita[d].some((n) => n.d || n.t))
    const sai = com(a).filter((d) => !com(s).includes(d)), entra = com(s).filter((d) => !com(a).includes(d))
    if (sai.length && entra.length) r.push(`Em ${s.nome}, quem estava a ${dizerDatas(sai)} passa para ${dizerDatas(entra)}.`)
    else if (sai.length) r.push(`Em ${s.nome}, ninguém fica marcado a ${dizerDatas(sai)}, porque não há reunião.`)
  }
  const limpeza = limpezaDe(depois)
  if (limpeza) {
    const havia = new Set(todasAsVezes(antes, limpeza).filter((v) => !v.sem).map((v) => v.chave))
    for (const v of todasAsVezes(depois, limpeza)) if (v.sem && v.ate >= hoje && havia.has(v.chave) && nomeDoGrupo(depois, quemLimpa(limpeza, v))) r.push(`O ${nomeDoGrupo(depois, quemLimpa(limpeza, v))} já não limpa o salão ${dizerNaVez(v, limpeza.como)}, porque não há reunião.`)
  }
  r.push(...manutencaoComEvento(antes, depois, hoje))
  if (f.publicados.length) r.push(`${juntarPalavras(f.publicados.map((c) => MESES[Number(c.slice(5)) - 1]))} já ${f.publicados.length === 1 ? 'foi publicado' : 'foram publicados'}. Tens de voltar a publicar.`.replace(/^./, (x) => x.toUpperCase()))
  return r
}
