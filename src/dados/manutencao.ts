import type { OMeu } from './api'
import { chaveMes, deIso, DIAS, diaSemana, inicioSemana, juntarPalavras, maiuscula, mesDe, MESES, nomeMes, somarDias, somarMeses } from './calendario'
import { gruposPorOrdem } from './grupos'
import { limpezaDe, mesDaSemana } from './limpeza'
import { diaDaReuniao } from './recados'
import { dizerSemana, porqueNaoReune, quandoReune } from './reunioes'
import type { DadosManutencao, DiaSemana, Estado, Manutencao, MesManutencao } from './tipos'

/*
 * A manutenção do salão, que é uma vez por mês. Guarda-se a semana do costume e só os meses que são diferentes. Os outros
 * saem da regra, por isso mudar a regra muda-os a todos, e o que se mudou à mão fica.
 */

type ComEventos = Pick<Estado, 'eventos'>
type ComGrupos = Pick<Estado, 'grupos'>

/** Quase sempre é na segunda semana. */
export const DE_ORIGEM: Manutencao = { semana: 2, grupos: [], meses: {} }
export const SEMANAS: { v: Manutencao['semana']; t: string }[] = [{ v: 1, t: '1.ª' }, { v: 2, t: '2.ª' }, { v: 3, t: '3.ª' }, { v: 4, t: '4.ª' }, { v: 5, t: 'Última' }]
export const manutencaoDe = (e: Pick<Estado, 'limpezas'>) => limpezaDe(e)?.manutencao

/** As segundas-feiras das semanas de um mês. Uma semana é do mês onde tem mais dias, como na limpeza. */
export function semanasDoMes(mes: string): string[] {
  const l: string[] = []
  for (let s = inicioSemana(`${mes}-04`); mesDaSemana(s) === mes; s = somarDias(s, 7)) l.push(s)
  return l
}
/** O que tira as reuniões todas a esta semana, por exemplo um congresso. */
export const semReunioes = (e: ComEventos, semana: string) => { const a = porqueNaoReune(e, semana, 'meio'); return a && porqueNaoReune(e, semana, 'fim') ? a : undefined }

/** A manutenção de um mês, já com a data feita. */
export interface VezManutencao extends DadosManutencao {
  mes: string
  /** A segunda-feira. */
  semana: string
  /** Só quando se sabe o dia certo. */
  data?: string
  /** Este mês não há. */
  nao?: boolean
  /** Foi mudado à mão neste mês. */
  mudada?: boolean
  /** O que há na semana do costume, e que a fez passar para outra. */
  por?: string
  /** O que há nesta semana. Só acontece quando se escolheu à mão ou não havia outra livre. */
  choca?: string
}
const doDia = (semana: string, dia: DiaSemana | undefined) => (dia === undefined ? undefined : somarDias(semana, (dia + 6) % 7))
const limpar = (d: DadosManutencao): DadosManutencao => ({ ...(d.dia !== undefined && { dia: d.dia, ...(d.hora && { hora: d.hora }) }), ...(d.todos && { todos: true }), grupos: d.todos ? [] : [...d.grupos].sort(), ...(d.nota?.trim() && { nota: d.nota.trim() }) })

/** Como seria este mês sem lhe mexer. Se na semana do costume não houver reuniões, passa para a seguinte. */
export function doCostume(e: ComEventos, m: Manutencao, mes: string): VezManutencao {
  const l = semanasDoMes(mes), costume = m.semana === 5 ? l.at(-1)! : l[m.semana - 1], por = semReunioes(e, costume)
  const semana = !por ? costume : (l.find((s) => s > costume && !semReunioes(e, s)) ?? l.findLast((s) => s < costume && !semReunioes(e, s)) ?? costume)
  const d = limpar(m)
  return { ...d, mes, semana, data: doDia(semana, d.dia), ...(por && (semana === costume ? { choca: por } : { por })) }
}
export function noMes(e: ComEventos, m: Manutencao, mes: string): VezManutencao {
  const seu = m.meses[mes], base = doCostume(e, m, mes)
  if (!seu) return base
  if (seu.nao) return { grupos: [], mes, semana: base.semana, nao: true, mudada: true }
  const semana = seu.semana ?? base.semana, d = limpar(seu)
  return { ...d, mes, semana, data: doDia(semana, d.dia), mudada: true, choca: semReunioes(e, semana) }
}
const acaba = (v: VezManutencao) => v.data ?? somarDias(v.semana, 6)
/** Os próximos meses, a começar neste enquanto não tiver passado. Um mês sem manutenção também vem, para se poder voltar atrás. */
export function mesesPorVir(e: ComEventos, m: Manutencao, hoje: string, quantos: number): VezManutencao[] {
  const l: VezManutencao[] = []
  for (let mes = mesDaSemana(inicioSemana(hoje)), i = 0; l.length < quantos && i < quantos + 2; mes = somarMeses(mes, 1), i++) { const v = noMes(e, m, mes); if (acaba(v) >= hoje) l.push(v) }
  return l
}
export const manutencoesPorVir = (e: ComEventos, m: Manutencao, hoje: string, quantas: number) => mesesPorVir(e, m, hoje, quantas + 12).filter((v) => !v.nao).slice(0, quantas)
/** A que calha nesta semana, para se ler ao pé das reuniões. */
export function manutencaoNaSemana(e: ComEventos & Pick<Estado, 'limpezas'>, semana: string): VezManutencao | undefined {
  const m = manutencaoDe(e), v = m && noMes(e, m, mesDaSemana(semana))
  return v && !v.nao && v.semana === semana ? v : undefined
}

const igual = (a: DadosManutencao, b: DadosManutencao) => JSON.stringify(limpar(a)) === JSON.stringify(limpar(b))
/** Muda só um mês. Se ficar igual ao costume, deixa de ser diferente. */
export function mudarMes(e: ComEventos, m: Manutencao, mes: string, novo: MesManutencao | undefined) {
  const base = doCostume(e, m, mes)
  if (!novo || (!novo.nao && (novo.semana ?? base.semana) === base.semana && igual(novo, base))) delete m.meses[mes]
  else m.meses[mes] = novo.nao ? { nao: true, grupos: [] } : { semana: novo.semana ?? base.semana, ...limpar(novo) }
}
/** Muda a regra para todos os meses. Os que foram mudados à mão ficam como estão. */
export function mudarCostume(m: Manutencao | undefined, novo: Omit<Manutencao, 'meses'>): Manutencao {
  return { semana: novo.semana, ...limpar(novo), meses: m?.meses ?? {} }
}
/** Um grupo que acaba sai também daqui. */
export function tirarGrupo(m: Manutencao, id: string) { for (const x of [m, ...Object.values(m.meses)]) x.grupos = x.grupos.filter((g) => g !== id) }

/** O que mais há nesse dia, para não se marcar por cima. */
export function noMesmoDia(e: Estado, data: string): string[] {
  const mes = data.slice(0, 7), dias = (e.meses[mes] ?? mesDe(e, mes)).dias.filter((d) => d.data === data && !d.anulado), horas = [...new Set(dias.flatMap((d) => d.saidas.map((s) => s.hora)))].filter(Boolean).sort()
  const reuniao = (['meio', 'fim'] as const).map((t) => quandoReune(e, inicioSemana(data), t)).find((q) => q?.data === data)
  return [...(horas.length ? [`saída ao campo às ${juntarPalavras(horas)}`] : []), ...(reuniao ? [`reunião${reuniao.hora ? ` às ${reuniao.hora}` : ''}`] : [])]
}

/* ---------- Dizer ---------- */

const ao = (d: DiaSemana) => `${d === 0 || d === 6 ? 'ao' : 'à'} ${DIAS[d]}`
const anoDe = (iso: string) => (deIso(iso).getFullYear() === new Date().getFullYear() ? '' : ` de ${deIso(iso).getFullYear()}`)
/** Por exemplo "Semana de 11 a 17 de janeiro", ou o dia e a hora quando se sabem. */
export const dizerManutencao = (v: VezManutencao) => (v.data ? `${maiuscula(diaDaReuniao(v.data))}${anoDe(v.data)}${v.hora ? `, às ${v.hora}` : ''}` : `Semana de ${dizerSemana(v.semana)}${anoDe(somarDias(v.semana, 6))}`)
/** Para pôr a meio de uma frase. */
export const dizerNaManutencao = (v: VezManutencao) => (v.data ? `${[0, 6].includes(diaSemana(v.data)) ? 'no' : 'na'} ${diaDaReuniao(v.data)}` : `de ${dizerSemana(v.semana)}`)
/** Quando já se sabe a semana. */
export const quandoNaSemana = (v: VezManutencao | undefined) => v && (v.data ? `${maiuscula(DIAS[diaSemana(v.data)])}${v.hora ? ` às ${v.hora}` : ''}` : 'Nesta semana')
/** Por exemplo "Na 2.ª semana de cada mês, ao sábado às 09:30". */
export const dizerCostume = (m: Omit<Manutencao, 'meses'>) => `Na ${m.semana === 5 ? 'última' : SEMANAS[m.semana - 1].t} semana de cada mês${m.dia === undefined ? '' : `, ${ao(m.dia)}${m.hora ? ` às ${m.hora}` : ''}`}`
/** Só diz quem vai quando se escolheu. */
export const quemNaManutencao = (e: ComGrupos, d: DadosManutencao) => (d.todos ? 'Todos' : juntarPalavras(gruposPorOrdem(e).filter((g) => d.grupos.includes(g.id)).map((g) => g.nome)))
/** Porque é que não ficou na semana do costume. */
export const razaoDaSemana = (v: VezManutencao) => (v.por ? `Na semana do costume há ${v.por}` : v.choca ? `Nessa semana há ${v.choca}` : '')
export const vaiNaManutencao = (d: DadosManutencao, grupo: string | undefined) => !!d.todos || (!!grupo && d.grupos.includes(grupo))
/** Uma semana em poucas letras, para os botões. */
export const semanaCurta = (s: string) => { const a = deIso(s), b = deIso(somarDias(s, 6)), curto = (d: Date) => MESES[d.getMonth()].slice(0, 3); return a.getMonth() === b.getMonth() ? `${a.getDate()} a ${b.getDate()}` : `${a.getDate()} ${curto(a)} a ${b.getDate()} ${curto(b)}` }

/** O que um evento muda na manutenção, para se ler antes de o aceitar. */
export function manutencaoComEvento(antes: Estado, depois: Estado, hoje: string): string[] {
  const m = manutencaoDe(depois)
  if (!m) return []
  const r: string[] = []
  for (let mes = chaveMes(deIso(hoje)), i = 0; i < 24; mes = somarMeses(mes, 1), i++) {
    const a = noMes(antes, m, mes), d = noMes(depois, m, mes)
    if (d.nao || acaba(d) < hoje) continue
    if (a.semana !== d.semana) r.push(`A manutenção do salão de ${nomeMes(mes)} passa para ${d.data ? diaDaReuniao(d.data) : `a semana de ${dizerSemana(d.semana)}`}.`)
    else if (d.choca && !a.choca) r.push(`A manutenção do salão de ${nomeMes(mes)} está marcada para essa semana.`)
  }
  return r
}

/** O que vem do servidor diz cada grupo pelo lugar que tem na lista. */
export function manutencaoDoMeu(x: NonNullable<OMeu['limpeza']>['manutencao'], id: (i: number) => string): unknown {
  return x && { ...x, grupos: x.grupos.map(id), meses: Object.fromEntries(Object.entries(x.meses).map(([k, v]) => [k, { ...v, grupos: v.grupos.map(id) }])) }
}
