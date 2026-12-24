import { dataDe } from './reunioes'
import type { Estado, TipoReuniao } from './tipos'

/** Quantas pessoas estiveram nas reuniões. São só números, sem nomes. */
export interface Media { reunioes: number; media: number }
export interface MesAssistencia { chave: string; meio?: Media; fim?: Media }

/** A média de cada mês, do mais recente para trás. O mês é o do dia em que foi a reunião. */
export function assistenciaPorMes(e: Pick<Estado, 'encontros' | 'reunioes' | 'eventos'>): MesAssistencia[] {
  const m = new Map<string, Record<TipoReuniao, number[]>>()
  for (const x of e.encontros) {
    if (!x.assistencia) continue
    const chave = dataDe(e, x).slice(0, 7), r = m.get(chave) ?? { meio: [], fim: [] }
    r[x.tipo].push(x.assistencia); m.set(chave, r)
  }
  const media = (l: number[]): Media | undefined => (l.length ? { reunioes: l.length, media: Math.round(l.reduce((s, n) => s + n, 0) / l.length) } : undefined)
  return [...m].sort((a, b) => b[0].localeCompare(a[0])).map(([chave, r]) => ({ chave, meio: media(r.meio), fim: media(r.fim) }))
}
