import { paraIso, somarDias } from './calendario'
import { alternarCargo, eInativo, INATIVO } from './cargos'
import { corNumero, type Cor } from './cores'
import { tirarGrupo } from './manutencao'
import { deixarPartes, sexoDe } from './papeis'
import type { Cargo, Estado, Grupo, Pessoa } from './tipos'

/** Quem cuida do grupo. O superintendente do grupo é quem o preside e o ajudante é quem o substitui, se houver. */
export type Papel = 'responsavel' | 'ajudante'
export const PAPEIS: { v: Papel; t: string; curto: string; cargo: string }[] = [
  { v: 'responsavel', t: 'Superintendente do grupo', curto: 'Superintendente', cargo: 'superintendente-grupo' },
  { v: 'ajudante', t: 'Ajudante do grupo', curto: 'Ajudante', cargo: 'ajudante-grupo' },
]

export const gruposPorOrdem = (e: Pick<Estado, 'grupos'>): Grupo[] => [...e.grupos].sort((a, b) => a.nome.localeCompare(b.nome, 'pt', { numeric: true }) || a.id.localeCompare(b.id))
export const corDoGrupo = (e: Pick<Estado, 'grupos'>, id: string): Cor => corNumero(Math.max(0, gruposPorOrdem(e).findIndex((g) => g.id === id)))
export const papelDe = (e: Estado, pessoa: string) => { for (const g of e.grupos) for (const p of PAPEIS) if (g[p.v] === pessoa) return { grupo: g, papel: p } }
/** O grupo de cada um, um só. Quem cuida de um grupo é desse grupo, diga a ficha o que disser. */
export const grupoDe = (e: Estado, p: Pessoa): Grupo | undefined => papelDe(e, p.id)?.grupo ?? e.grupos.find((g) => g.id === p.grupo)
/** Primeiro quem cuida do grupo, depois os outros por ordem do nome. */
export function pessoasDoGrupo(e: Estado, g: Grupo): Pessoa[] {
  const peso = (p: Pessoa) => (p.id === g.responsavel ? 0 : p.id === g.ajudante ? 1 : 2)
  return e.pessoas.filter((p) => grupoDe(e, p)?.id === g.id).sort((a, b) => peso(a) - peso(b) || a.nome.localeCompare(b.nome, 'pt'))
}
/** O grupo de quem está a usar a app, com quem o superintende. É o que aparece na barra. */
export interface MeuGrupo { nome: string; cor: Cor; superintendente?: string; /** É a própria pessoa. */ sou: boolean }
export function oMeuGrupo(e: Estado, pessoa: string): MeuGrupo | null {
  const p = e.pessoas.find((x) => x.id === pessoa), g = p && grupoDe(e, p)
  return g ? { nome: g.nome, cor: corDoGrupo(e, g.id), superintendente: e.pessoas.find((x) => x.id === g.responsavel)?.nome, sou: g.responsavel === pessoa } : null
}
export const semGrupo = (e: Estado) => e.pessoas.filter((p) => !grupoDe(e, p))

/** O cargo acompanha o papel, para não se ter de dizer a mesma coisa em dois sítios. */
function cargoCerto(e: Estado, pessoa: string | undefined) {
  const p = e.pessoas.find((x) => x.id === pessoa)
  if (!p) return
  for (const { v, cargo } of PAPEIS) {
    if (!e.cargos.some((c) => c.id === cargo)) continue
    const tem = e.grupos.some((g) => g[v] === pessoa)
    p.cargos = tem ? [...new Set([...p.cargos.filter((c) => c !== INATIVO), cargo])] : p.cargos.filter((c) => c !== cargo)
  }
}
/** Devolve quem deixou de ter um papel. */
function largarPapeis(e: Estado, pessoa: string, menos?: string) {
  let largou = false
  for (const g of e.grupos) if (g.id !== menos) for (const { v } of PAPEIS) if (g[v] === pessoa) { delete g[v]; largou = true }
  return largou
}

/** Cada pessoa está num grupo só. `fichas` é falso para quem não pode mudar as pessoas, e aí só muda o grupo. */
export function darPapel(e: Estado, grupo: string, papel: Papel, pessoa: string | undefined, fichas = true) {
  const g = e.grupos.find((x) => x.id === grupo)
  if (!g) return
  const era = g[papel]
  if (pessoa) { largarPapeis(e, pessoa); g[papel] = pessoa } else delete g[papel]
  if (!fichas) return
  const p = e.pessoas.find((x) => x.id === pessoa)
  if (p) p.grupo = grupo
  cargoCerto(e, era)
  cargoCerto(e, pessoa)
}

export function mudarDeGrupo(e: Estado, pessoa: string, grupo: string | undefined) {
  const p = e.pessoas.find((x) => x.id === pessoa)
  if (!p) return
  p.grupo = grupo
  if (largarPapeis(e, pessoa, grupo)) cargoCerto(e, pessoa)
  // Quem já tinha o cargo passa a cuidar do grupo onde entra, se ainda não houver ninguém.
  const g = e.grupos.find((x) => x.id === grupo)
  if (g) for (const { v, cargo } of PAPEIS) if (!g[v] && p.cargos.includes(cargo) && !papelDe(e, pessoa)) g[v] = pessoa
}

/**
 * Dar o cargo a quem já está num grupo sem ninguém nesse lugar põe essa pessoa a cuidar dele. Tirar o cargo tira o lugar.
 * Quem fica inativo larga tudo o que tinha, também o grupo de que cuidava e aquilo em que entrava.
 */
export function trocarCargo(e: Estado, pessoa: string, cargo: Cargo) {
  const p = e.pessoas.find((x) => x.id === pessoa)
  if (!p) return
  const sexo = sexoDe(p)
  alternarCargo(p, cargo, e.cargos)
  // De um ancião ou de um servo sabia-se pelo cargo que é irmão. Sem o cargo tem de ficar escrito.
  if (eInativo(p)) { if (sexo) p.sexo = sexo; largarPapeis(e, pessoa); p.entra = []; deixarPartes(p); return }
  const papel = PAPEIS.find((x) => x.cargo === cargo.id), g = grupoDe(e, p)
  if (!papel || !g) return
  if (!p.cargos.includes(cargo.id)) { if (g[papel.v] === pessoa) delete g[papel.v] } else if (!g[papel.v]) darPapel(e, g.id, papel.v, pessoa)
}

/** O grupo acaba. As pessoas passam para outro ou ficam sem grupo. Nas escalas dos grupos, o que já passou fica escrito. */
export function acabarGrupo(e: Estado, id: string, para?: string, fichas = true, escalas = true, hoje = paraIso(new Date())) {
  const g = e.grupos.find((x) => x.id === id)
  if (!g) return
  const gente = pessoasDoGrupo(e, g)
  e.grupos = e.grupos.filter((x) => x.id !== id)
  e.visitas = e.visitas.filter((v) => v.grupo !== id)
  if (escalas) for (const s of e.escalas) if (s.grupos) for (const [d, l] of Object.entries(s.feita)) s.feita[d] = l.map((n) => (n.d !== id ? n : d < hoje ? { t: g.nome } : {}))
  if (escalas) for (const l of e.limpezas) {
    for (const [d, nomes] of Object.entries(l.semanas)) l.semanas[d] = nomes.map((n) => (n.d !== id ? n : somarDias(d, 6) < hoje ? { t: g.nome } : {}))
    for (const x of l.gerais) x.grupos = x.grupos.filter((y) => y !== id)
    if (l.manutencao) tirarGrupo(l.manutencao, id)
  }
  if (!fichas) return
  for (const p of gente) p.grupo = para
  cargoCerto(e, g.responsavel)
  cargoCerto(e, g.ajudante)
}
