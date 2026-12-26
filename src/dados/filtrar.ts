import { corDoCargo, comPublicadores, deSempre, deTodos, INATIVO, ordenarCargos, PIONEIROS, pluralDoCargo, temCargo } from './cargos'
import type { Cor } from './cores'
import { corDoGrupo, grupoDe, gruposPorOrdem } from './grupos'
import { simples } from './nomes'
import { sexoDe } from './papeis'
import { entra, participacoes } from './participa'
import type { Estado, Pessoa } from './tipos'

/** Aquilo por que se pode escolher. De cada uma escolhe-se uma coisa só, e as várias juntam-se, como os anciãos do Grupo 3. */
export type Faceta = 'quem' | 'grupo' | 'entra' | 'pioneiro' | 'funcao' | 'sexo' | 'estado'
export type Filtro = Partial<Record<Faceta, string>>
export interface Escolha { id: string; t: string; /** O nome por inteiro, quando no botão vai encurtado. */ nome?: string; cor?: Cor; /** Quantas pessoas ficam se a escolherem, a contar com o resto que já está escolhido. */ n: number }
export interface Linha { f: Faceta; t: string; /** Fica sempre à vista. As outras abrem em Mais filtros. */ sempre?: true; /** Quantas ficam sem escolher nada aqui. */ todos: number; escolhas: Escolha[] }

/** Para os botões caberem todos numa linha. */
const CURTOS: Record<string, string> = { 'Servos ministeriais': 'Servos', 'Publicadores não batizados': 'Não batizados', 'Publicadores inativos': 'Inativos' }
const TODOS_PIONEIROS = 'pioneiros', SEM_GRUPO = 'sem-grupo'

function serve(e: Estado, p: Pessoa, f: Faceta, v: string, hoje: string): boolean {
  if (f === 'quem') return v === TODOS_PIONEIROS ? PIONEIROS.some((c) => temCargo(p, c)) : temCargo(p, v)
  if (f === 'pioneiro' || f === 'funcao') return temCargo(p, v)
  if (f === 'grupo') return (grupoDe(e, p)?.id ?? SEM_GRUPO) === v
  if (f === 'entra') return entra(p, v)
  if (f === 'sexo') return (sexoDe(p) ?? 'por-dizer') === v
  return v === 'fora' ? p.ausencias.some((a) => a.ate >= hoje) : !p.ativo
}
export const filtrar = (e: Estado, gente: Pessoa[], filtro: Filtro, hoje: string, menos?: Faceta) =>
  gente.filter((p) => (Object.entries(filtro) as [Faceta, string | undefined][]).every(([f, v]) => !v || f === menos || serve(e, p, f, v, hoje)))

/** Cada palavra tem de começar uma palavra do nome, por qualquer ordem. "ma pi" acha a Marta Pires. Se não houver ninguém assim, procura a meio dos nomes. */
export function procurar(gente: Pessoa[], texto: string): Pessoa[] {
  const partes = simples(texto).split(' ').filter(Boolean)
  if (!partes.length) return gente
  const nome = (p: Pessoa) => simples(`${p.nome} ${p.curto ?? ''}`)
  const l = gente.filter((p) => { const n = nome(p).split(/[ -]/); return partes.every((x) => n.some((y) => y.startsWith(x))) })
  return l.length ? l : gente.filter((p) => partes.every((x) => nome(p).includes(x)))
}

/** O que há para escolher nesta congregação. Só aparece o que alguém tem, sempre pela mesma ordem, para os botões não fugirem do sítio. */
export function linhas(e: Estado, achadas: Pessoa[], filtro: Filtro, hoje: string): Linha[] {
  const cargos = ordenarCargos(comPublicadores(e.cargos)), cargo = (c: (typeof cargos)[number]) => { const nome = pluralDoCargo(c); return { id: c.id, t: CURTOS[nome] ?? nome, nome, cor: corDoCargo(c) } }
  const grupos = gruposPorOrdem(e), curtos = grupos.every((g) => /^grupo \S+$/i.test(g.nome))
  const todas: { f: Faceta; t: string; sempre?: true; escolhas: Omit<Escolha, 'n'>[] }[] = [
    { f: 'quem', t: 'Cargo', sempre: true, escolhas: [
      ...cargos.filter((c) => c.tipo === 'nomeacao').map(cargo),
      { id: TODOS_PIONEIROS, t: 'Pioneiros', cor: 'laranja' },
      ...cargos.filter((c) => c.tipo === 'situacao' && !deSempre(c.id) && !PIONEIROS.includes(c.id)).map(cargo),
      ...cargos.filter((c) => deTodos(c.id)).map(cargo),
      ...cargos.filter((c) => c.id === INATIVO).map(cargo),
    ] },
    { f: 'grupo', t: 'Grupo', sempre: true, escolhas: [...grupos.map((g) => ({ id: g.id, t: curtos ? g.nome.split(' ')[1] : g.nome, nome: g.nome, cor: corDoGrupo(e, g.id) })), ...(grupos.length ? [{ id: SEM_GRUPO, t: 'Sem grupo', cor: 'cinza' as Cor }] : [])] },
    { f: 'entra', t: 'Entra em', escolhas: participacoes(e).map((x) => ({ id: x.id, t: x.nome })) },
    { f: 'funcao', t: 'Responsabilidade', escolhas: cargos.filter((c) => c.tipo === 'funcao').map((c) => ({ id: c.id, t: c.nome, cor: corDoCargo(c) })) },
    { f: 'pioneiro', t: 'Pioneiros', escolhas: cargos.filter((c) => PIONEIROS.includes(c.id)).map((c) => ({ id: c.id, t: c.nome, cor: corDoCargo(c) })) },
    { f: 'sexo', t: 'Irmãos e irmãs', escolhas: [{ id: 'h', t: 'Irmãos' }, { id: 'm', t: 'Irmãs' }, { id: 'por-dizer', t: 'Por dizer' }] },
    { f: 'estado', t: 'Nesta altura', escolhas: [{ id: 'fora', t: 'Vai estar fora' }, { id: 'pausa', t: 'Em pausa' }] },
  ]
  return todas.flatMap(({ escolhas, ...l }) => {
    const base = filtrar(e, achadas, filtro, hoje, l.f)
    const ha = escolhas.filter((x) => filtro[l.f] === x.id || e.pessoas.some((p) => serve(e, p, l.f, x.id, hoje)))
    // Uma escolha só, que serve a toda a gente, não separa ninguém.
    if (!ha.length || (ha.length === 1 && !filtro[l.f] && e.pessoas.every((p) => serve(e, p, l.f, ha[0].id, hoje)))) return []
    return [{ ...l, todos: base.length, escolhas: ha.map((x) => ({ ...x, n: base.filter((p) => serve(e, p, l.f, x.id, hoje)).length })) }]
  })
}

/** O que está escolhido, por palavras, pela ordem em que aparece no ecrã. */
export const dizFiltro = (l: Linha[], filtro: Filtro) => l.flatMap((x) => { const c = x.escolhas.find((y) => y.id === filtro[x.f]); return c ? [c.nome ?? c.t] : [] })
