import type { Ausencia, Resposta } from './tipos'

/**
 * O que uma pessoa respondeu sobre um lugar. Só vale para o dia e a hora a que respondeu. Se a saída mudou de dia, é
 * preciso perguntar outra vez.
 */
export function respostaDe(respostas: Resposta[], onde: { data: string; hora: string; saida: string; indice: number }, pessoa: string | undefined): Resposta | undefined {
  const dela = respostas.filter((r) => r.pessoa === pessoa && r.saida === onde.saida && (!r.data || r.data === onde.data) && (!r.hora || r.hora === onde.hora))
  return dela.find((r) => r.indice === onde.indice) ?? dela[0]
}

/** Só o que esta pessoa mudou. O resto da lista pode já ter sido corrigido por quem faz o programa. */
export const mudancasDeAusencias = (eram: Ausencia[], sao: Ausencia[]) => ({
  ausencias: sao.filter((a) => !eram.some((b) => b.id === a.id && b.de === a.de && b.ate === a.ate)).map(({ id, de, ate }) => ({ id, de, ate })),
  conhecidas: eram.filter((a) => !sao.some((b) => b.id === a.id)).map((a) => a.id),
})

interface Posto { k: string; seccao: string; semana?: string; reuniao?: string; titulo: string; resposta?: boolean }
/** A equipa é a mesma nas duas reuniões da semana. Quem fica no mesmo posto nas duas vê uma só, enquanto tiver respondido o mesmo às duas. */
export function juntarPostos<T extends Posto & { tambem?: T }>(l: T[]): T[] {
  const juntas = new Set<string>()
  return l.flatMap((x) => {
    if (juntas.has(x.k)) return []
    const y = x.seccao === 'equipa' ? l.find((o) => o.seccao === 'equipa' && !juntas.has(o.k) && o.semana === x.semana && o.reuniao !== x.reuniao && o.titulo === x.titulo && o.resposta === x.resposta) : undefined
    if (!y) return [x]
    juntas.add(y.k)
    return [{ ...x, tambem: y }]
  })
}
