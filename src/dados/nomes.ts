import type { Pessoa } from './tipos'

/** Sem acentos, sem maiúsculas e sem espaços a mais. Só para comparar. */
export const simples = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()

/** Para cumprimentar. */
export const primeiroNome = (nome: string) => nome.trim().split(/\s+/)[0] ?? ''

/**
 * A mesma palavra com uma gralha, como "Adalbeto" e "Adalberto". As palavras curtas têm de ser iguais, e a última letra
 * não conta como gralha, porque Fernando e Fernanda ou Manuel e Manuela são pessoas diferentes.
 */
function gralha(a: string, b: string): boolean {
  if (a === b) return true
  const [c, l] = a.length <= b.length ? [a, b] : [b, a]
  if (c.length < 5 || l.length - c.length > 1) return false
  let i = 0
  while (i < c.length && c[i] === l[i]) i++
  if (l.length === c.length) return c.length > 5 && i > 0 && i < c.length - 1 && c.slice(i + 1) === l.slice(i + 1)
  return c.slice(i) === l.slice(i + 1) && !(i === c.length && 'ao'.includes(l[i]))
}
const quaseIgual = (a: string, b: string) => {
  const x = a.split(' '), y = b.split(' ')
  return x.length === y.length && x.filter((p, i) => p !== y[i]).length < 2 && x.every((p, i) => gralha(p, y[i]))
}

/** Descobre de quem é um nome abreviado ou com uma gralha. Se houver dúvida não adivinha. */
export function reconhecer(nome: string, gente: Pick<Pessoa, 'id' | 'nome' | 'curto'>[]): string | undefined {
  const t = simples(nome)
  const unico = (l: typeof gente) => (l.length === 1 ? l[0].id : undefined)
  const exatos = gente.filter((g) => simples(g.nome) === t || (g.curto && simples(g.curto) === t))
  if (exatos.length) return unico(exatos)
  const partes = t.split(' ').map((x) => x.replace(/\.$/, ''))
  // "Rui M", "Moura" e "Gil". Cada parte tem de começar uma palavra do nome, pela mesma ordem.
  const curtos = gente.filter((g) => {
    const alvo = simples(g.nome).split(' ')
    let j = 0
    return partes.every((x, i) => { while (j < alvo.length && !(x.length > 2 && i === 0 ? alvo[j] === x : alvo[j].startsWith(x))) j++; return j++ < alvo.length })
  })
  if (curtos.length) return unico(curtos)
  return unico(gente.filter((g) => quaseIgual(simples(g.nome), t)))
}

const maiusculas = (t: string) => t.replace(/[^\p{Lu}]/gu, '').length
/** Numa lista de nomes lidos, junta os que são a mesma pessoa escrita de outra maneira. Devolve o nome mais completo de cada um desses. */
export function repetidos(nomes: string[]): Record<string, string> {
  const r: Record<string, string> = {}, inteiros: { id: string; nome: string }[] = []
  for (const n of [...nomes].sort((a, b) => b.split(' ').length - a.split(' ').length || b.length - a.length || maiusculas(b) - maiusculas(a))) {
    const mesmo = reconhecer(n, inteiros)
    if (mesmo) r[n] = mesmo
    else inteiros.push({ id: n, nome: n })
  }
  return r
}
