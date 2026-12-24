import { somarDias } from './calendario'
import { dataDe, encontroDe, encontroNovo, quandoReune, semanaDe } from './reunioes'
import type { Encontro, Estado, TipoReuniao } from './tipos'

/** Quantas pessoas estiveram nas reuniões. São só números, sem nomes. */
export interface Media { reunioes: number; media: number }
export interface MesAssistencia { chave: string; meio?: Media; fim?: Media }
/** O ano de serviço começa em setembro e tem o número do ano em que acaba. */
export interface AnoAssistencia { ano: number; meses: MesAssistencia[]; /** A média das médias dos meses. */ meio?: number; fim?: number }

/** Uma reunião em que se contou quem lá estava. */
export interface Contada { data: string; tipo: TipoReuniao; quantos: number }
type ParaContar = Pick<Estado, 'encontros' | 'reunioes' | 'eventos'>
const contadas = (e: ParaContar): Contada[] => e.encontros.flatMap((x) => (x.assistencia ? [{ data: dataDe(e, x), tipo: x.tipo, quantos: x.assistencia }] : []))

/** A média de cada mês, do mais recente para trás. O mês é o do dia em que foi a reunião. */
function mesesDe(l: Contada[]): MesAssistencia[] {
  const m = new Map<string, Record<TipoReuniao, number[]>>()
  for (const x of l) { const chave = x.data.slice(0, 7), r = m.get(chave) ?? { meio: [], fim: [] }; r[x.tipo].push(x.quantos); m.set(chave, r) }
  const media = (l: number[]): Media | undefined => { const total = l.reduce((s, n) => s + n, 0); return l.length ? { reunioes: l.length, media: Math.round(total / l.length) } : undefined }
  return [...m].sort((a, b) => b[0].localeCompare(a[0])).map(([chave, r]) => ({ chave, meio: media(r.meio), fim: media(r.fim) }))
}

export function anosDe(l: Contada[]): AnoAssistencia[] {
  const anos = new Map<number, MesAssistencia[]>()
  for (const m of mesesDe(l)) { const [a, n] = m.chave.split('-').map(Number), ano = n >= 9 ? a + 1 : a; anos.set(ano, [...(anos.get(ano) ?? []), m]) }
  const media = (l: (Media | undefined)[]) => { const n = l.flatMap((x) => x?.media ?? []); return n.length ? Math.round(n.reduce((s, x) => s + x, 0) / n.length) : undefined }
  return [...anos].sort((a, b) => b[0] - a[0]).map(([ano, meses]) => ({ ano, meses, meio: media(meses.map((m) => m.meio)), fim: media(meses.map((m) => m.fim)) }))
}
export const assistenciaPorAno = (e: ParaContar) => anosDe(contadas(e))

export interface ReuniaoPassada { semana: string; tipo: TipoReuniao; data: string; valor?: number }
/** As reuniões que já houve, da mais recente para trás, com o número que tiverem. Mesmo as que não se fizeram aqui. */
export function reunioesPassadas(e: ParaContar, hoje: string, semanas: number): ReuniaoPassada[] {
  const l: ReuniaoPassada[] = []
  for (let i = 0, semana = semanaDe(hoje); i < semanas; i++, semana = somarDias(semana, -7)) for (const tipo of ['fim', 'meio'] as const) {
    const x = encontroDe(e, semana, tipo), data = x?.publicado?.data ?? quandoReune(e, semana, tipo)?.data ?? (x?.assistencia ? dataDe(e, x) : undefined)
    if (data && data <= hoje) l.push({ semana, tipo, data, ...(x?.assistencia && { valor: x.assistencia }) })
  }
  return l
}
/** Escreve quantos estiveram. Se essa reunião ainda não existe aqui, nasce com as partes do costume e sem nomes. */
export function porAssistencia(e: Estado, semana: string, tipo: TipoReuniao, n: number | undefined) {
  let x: Encontro | undefined = encontroDe(e, semana, tipo)
  if (!x) { if (!n) return; x = encontroNovo(e, semana, tipo); e.encontros.push(x) }
  if (n) x.assistencia = n; else delete x.assistencia
}
