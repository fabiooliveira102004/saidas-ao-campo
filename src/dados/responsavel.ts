import type { Cargo, Estado, Pessoa, Tarefa } from './tipos'

/*
 * De quem é cada coisa que há para tratar. Quase sempre é de uma responsabilidade, como o superintendente de serviço, e
 * assim passa sozinha para quem a tiver a seguir. Também pode ser de uma pessoa certa.
 */

export const DO_SERVICO = 'superintendente-servico', DOS_TERRITORIOS = 'territorios', DAS_DESIGNACOES = 'designacoes', DA_LIMPEZA = 'limpeza'

export interface Dono { /** Pode haver mais do que um com a mesma responsabilidade. Vazio quando a pessoa já saiu da lista. */ pessoas: Pessoa[]; nome: string; cargo?: Cargo }

/** Quem tem esta responsabilidade. Nada se ainda ninguém a tiver. */
export function donoDoCargo(e: Estado, id: string | undefined): Dono | undefined {
  const cargo = e.cargos.find((c) => c.id === id), pessoas = cargo ? e.pessoas.filter((p) => p.cargos.includes(cargo.id)) : []
  return cargo && pessoas.length ? { pessoas, nome: pessoas.map((p) => p.nome).join(' e '), cargo } : undefined
}
export function donoDaTarefa(e: Estado, t: Pick<Tarefa, 'quem' | 'cargo'>): Dono | undefined {
  if (!t.quem) return donoDoCargo(e, t.cargo)
  const p = e.pessoas.find((x) => x.id === t.quem!.d), nome = p?.nome ?? t.quem.t
  return nome ? { pessoas: p ? [p] : [], nome } : undefined
}
/** O que não é de ninguém é de quem está a ver, senão ninguém dava por isso. Sem conta não se sabe quem é, e é tudo de quem usa. */
export const eMeu = (d: Dono | undefined, eu: string | undefined) => !eu || !d || d.pessoas.some((p) => p.id === eu)
