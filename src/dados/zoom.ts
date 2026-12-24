import { somarMeses } from './calendario'
import { quemFoi } from './idas'
import type { Estado } from './tipos'

/*
 * A saída por Zoom não é na rua. Não tem mapa nem fotografias, na folha tem uma cor só dela, e costuma ser feita sempre pelas
 * mesmas duas ou três pessoas. Quem a faz diz-se na ficha de cada um, em participa.ts.
 */

/** Um sítio que não é na rua. O JW Conf era o que se usava antes. Um dia escrito como Salão Reino/Zoom é no salão, e por isso não conta. */
export const eZoom = (nome: string | undefined) => /^\s*(zoom|jw\s*conf)\b/i.test(nome ?? '')
/** Uma saída só por Zoom. Se à mesma hora também se sai de outro sítio, é uma saída como as outras. */
export const soPorZoom = (locais: string[]) => locais.length > 0 && locais.every(eZoom)

/** Quantas vezes cada pessoa já fez a saída por Zoom no último ano. Serve para se saber quem a costuma fazer. */
export function vezesNoZoom(e: Pick<Estado, 'meses'>, hoje: string): Map<string, number> {
  const n = new Map<string, number>(), de = somarMeses(hoje.slice(0, 7), -12)
  for (const m of Object.values(e.meses)) if (m.chave >= de) for (const d of m.dias) if (!d.anulado && d.data < hoje) for (const s of d.saidas) s.nomes.forEach((marcado, i) => {
    const quem = eZoom(d.locais[i]) ? quemFoi(m, s.id, marcado).d : undefined
    if (quem) n.set(quem, (n.get(quem) ?? 0) + 1)
  })
  return n
}
