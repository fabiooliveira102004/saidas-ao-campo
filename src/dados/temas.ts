import { simples } from './nomes'
import { discursosFeitos, numeroDoTema } from './oradores'
import type { Estado, Tema } from './tipos'

/* Os discursos públicos que existem, cada um com o seu número, e quando é que se ouviu cada um. */

export const escrito = (t: Tema) => `${t.id}. ${t.titulo}`
const doNumero = (e: Pick<Estado, 'temas'>, n: string | undefined) => (n ? e.temas.find((t) => t.id === n) : undefined)
/** Um número sozinho fica com o título à frente. O resto fica como se escreveu. */
export const porExtenso = (e: Pick<Estado, 'temas'>, t: string) => { const v = t.trim(), tema = /^\D{0,4}\d{1,3}\W*$/.test(v) ? doNumero(e, numeroDoTema(v)) : undefined; return tema ? escrito(tema) : v }
/** Vários de uma vez. Só números, separados por vírgulas ou espaços, ou um por linha. */
export const variosTemas = (e: Pick<Estado, 'temas'>, t: string): string[] =>
  t.split('\n').flatMap((l) => (/^[\d\s,;.e]+$/.test(l) ? l.split(/[^\d]+/) : [l])).map((x) => porExtenso(e, x)).filter(Boolean)

export function procurarTemas(e: Pick<Estado, 'temas'>, t: string): Tema[] {
  const p = simples(t), n = numeroDoTema(t)
  if (!p) return e.temas
  if (/^\d+$/.test(p)) return e.temas.filter((x) => x.id.startsWith(p))
  return e.temas.filter((x) => simples(escrito(x)).includes(p) || (n && x.id === n && simples(escrito(x)).startsWith(p)))
}

/** Quando se ouviu cada discurso pela última vez, e quando se vai ouvir. A semana que se está a tratar não conta. */
export function vezesDosTemas(e: Estado, hoje: string, menos?: string): Map<string, { ultima?: string; proxima?: string }> {
  const m = new Map<string, { ultima?: string; proxima?: string }>()
  const juntar = (n: string | undefined, d: string) => {
    if (!n) return
    const v = m.get(n) ?? {}
    if (d < hoje) { if (!v.ultima || d > v.ultima) v.ultima = d } else if (!v.proxima || d < v.proxima) v.proxima = d
    m.set(n, v)
  }
  for (const t of e.temas) if (t.feito) juntar(t.id, t.feito)
  for (const f of discursosFeitos(e)) if (f.semana !== menos) juntar(numeroDoTema(f.tema), f.data)
  return m
}

/** Uma lista nova. Os títulos mudam, as datas que se escreveram ficam, e o que já não vem na lista sai. */
export function trocarTemas(e: Estado, novos: Tema[]) {
  const antes = new Map(e.temas.map((t) => [t.id, t]))
  e.temas = novos.map((t) => ({ ...t, ...(antes.get(t.id)?.feito && { feito: antes.get(t.id)!.feito }) }))
}
