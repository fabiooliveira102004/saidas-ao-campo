import type { Mes, Nome } from './tipos'

export interface Lugar { diaId: string; saidaId: string; indice: number }
/** Uma troca que ainda não se fez, só para se ver como ficava. `volta` é quem passa para o outro lugar. */
export interface Previa { aqui: Lugar; nome: Nome; la?: Lugar; volta?: Nome }

export const mesmoLugar = (a: Omit<Lugar, 'diaId'> | undefined, b: Omit<Lugar, 'diaId'> | undefined) => !!a && !!b && a.saidaId === b.saidaId && a.indice === b.indice

const por = (m: Mes, l: Lugar, n: Nome): Mes => ({
  ...m, dias: m.dias.map((d) => (d.id !== l.diaId ? d : { ...d, saidas: d.saidas.map((s) => (s.id !== l.saidaId ? s : { ...s, nomes: s.nomes.map((x, i) => (i === l.indice ? n : x)) })) })),
})
/** O mês como ficava. O que está guardado não muda. */
export function comPrevia(m: Mes, p: Previa | undefined): Mes {
  if (!p) return m
  const x = por(m, p.aqui, p.nome)
  return p.la ? por(x, p.la, p.volta ?? {}) : x
}

export interface Vez extends Lugar { data: string; hora: string }
/** Onde mais vai esta pessoa neste mês, sem contar com os lugares que se estão a ver. */
export function outrasVezes(m: Mes, quem: string | undefined, sem: (Lugar | undefined)[]): Vez[] {
  if (!quem) return []
  return m.dias.filter((d) => !d.anulado).flatMap((d) => d.saidas.flatMap((s) => s.nomes.flatMap((n, indice) => (n.d === quem && !sem.some((l) => mesmoLugar(l, { saidaId: s.id, indice })) ? [{ diaId: d.id, saidaId: s.id, indice, data: d.data, hora: s.hora }] : []))))
}
