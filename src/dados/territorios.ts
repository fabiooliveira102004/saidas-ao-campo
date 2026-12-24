import { type Cor, corNumero } from './cores'
import { simples } from './nomes'
import type { Estado, Territorio } from './tipos'

/** As que quase todas as congregações usam. Aparecem para escolher mesmo antes de alguém as pôr. */
export const IDEIAS_ETIQUETAS = ['Fácil', 'Difícil', 'Convites']

/** A mesma palavra tem sempre a mesma cor, também no telemóvel de quem leva o território. */
export function corDaEtiqueta(t: string): Cor {
  const s = simples(t)
  if (s.startsWith('facil')) return 'verde'
  if (s.startsWith('dificil')) return 'laranja'
  return corNumero([...s].reduce((n, c) => n * 31 + c.charCodeAt(0), 7) % 9973)
}

/** Quantos territórios têm cada etiqueta, por ordem do nome. */
export function etiquetasUsadas(e: Pick<Estado, 'territorios'>): { t: string; n: number }[] {
  const m = new Map<string, number>()
  for (const t of e.territorios) for (const x of t.etiquetas ?? []) m.set(x, (m.get(x) ?? 0) + 1)
  return [...m].map(([t, n]) => ({ t, n })).sort((a, b) => a.t.localeCompare(b.t, 'pt'))
}

/** Uma etiqueta escrita de outra maneira é a mesma. Fica como já estava escrita. */
export function alternarEtiqueta(e: Pick<Estado, 'territorios'>, t: Territorio, nova: string) {
  const escrita = nova.trim().slice(0, 24).trim()
  if (!escrita) return
  const igual = (x: string) => simples(x) === simples(escrita), minhas = t.etiquetas ?? []
  const l = minhas.some(igual) ? minhas.filter((x) => !igual(x)) : [...minhas, etiquetasUsadas(e).find((x) => igual(x.t))?.t ?? escrita].slice(0, 6)
  if (l.length) t.etiquetas = l; else delete t.etiquetas
}

const LIGA = '[\\s.,:–—-]'
/** Uma linha escrita ou colada. O número é o que vem à frente, por exemplo 12, A3 ou C.23, com ou sem traço a seguir. */
export function lerLinhaDeTerritorio(linha: string, seguinte: number): Pick<Territorio, 'numero' | 'nome'> {
  const m = linha.trim().match(new RegExp(`^(\\S*\\d\\S*)${LIGA}*(.*)$`))
  return m ? { numero: m[1].replace(new RegExp(`${LIGA}+$`), ''), nome: m[2].trim() } : { numero: String(seguinte), nome: linha.trim() }
}
