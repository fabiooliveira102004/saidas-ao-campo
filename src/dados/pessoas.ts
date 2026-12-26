import { SAIDAS } from './participa'
import { novoId, paraIso, somarDias } from './calendario'
import { deSempre, eInativo, eNaoBatizado, INATIVO, NAO_BATIZADO } from './cargos'
import { acertarCasamentos, juntarCasamentos } from './casamento'
import { reconhecer, simples } from './nomes'
import { porNome, postosDe } from './reunioes'
import type { Estado, Nome, Pessoa } from './tipos'

export const novaPessoa = (nome = '', mais: Partial<Pessoa> = {}): Pessoa => ({
  id: novoId(), nome, cargos: [], entra: [SAIDAS], ativo: true, manhas: [0, 1, 2, 3, 4, 5, 6], tardes: [0, 1, 2, 3, 4, 5, 6], maxMes: 0, feriados: true, ausencias: [], ...mais,
})

/** Passa por todos os sítios onde um nome pode estar, incluindo o que já foi publicado. */
export function trocarNomes(e: Estado, f: (n: Nome) => Nome) {
  const passar = (x: Record<string, unknown>) => {
    for (const [k, v] of Object.entries(x)) {
      if (!v || typeof v !== 'object') continue
      if (eNome(v)) x[k] = f(v)
      else passar(v as Record<string, unknown>)
    }
  }
  passar(e as unknown as Record<string, unknown>)
}
/** Um nome reconhece-se pela forma, por isso uma lista nova com nomes já fica incluída. */
const eNome = (x: object): x is Nome => { const c = Object.keys(x); return c.length > 0 && c.every((k) => k === 'd' || k === 't' || k === 'a') && (!('d' in x) || typeof x.d === 'string') && (!('t' in x) || typeof x.t === 'string') }

/** Nos meses e nas reuniões em que se pediu para evitar esta pessoa, e onde ela entrava se outra faltasse. */
function trocarEvitados(e: Estado, sai: string, fica?: string) {
  const trocar = (l: string[]) => [...new Set(l.flatMap((x) => (x !== sai ? [x] : fica ? [fica] : [])))]
  for (const m of [...Object.values(e.meses), ...e.encontros]) if (m.evitar?.includes(sai)) {
    m.evitar = trocar(m.evitar)
    if (!m.evitar.length) delete m.evitar
  }
  for (const p of e.encontros.flatMap((x) => x.partes)) if (p.suplentes?.some((l) => l.includes(sai))) p.suplentes = p.suplentes.map(trocar)
}

/** As saídas, os turnos, as escalas e as partes nas reuniões que a pessoa ainda tem pela frente. */
function lugaresPorVir(e: Estado, id: string, hoje: string) {
  const listas = [
    ...Object.values(e.meses).flatMap((m) => m.dias.filter((d) => d.data >= hoje).flatMap((d) => d.saidas.map((s) => ({ data: d.data, nomes: s.nomes })))),
    ...e.escalas.flatMap((s) => Object.entries(s.feita).filter(([d]) => d >= hoje).map(([data, nomes]) => ({ data, nomes }))),
  ]
  const partes = e.encontros.map((x) => ({ x, data: x.publicado?.data ?? somarDias(x.semana, x.tipo === 'meio' ? 2 : 6) })).filter(({ data }) => data >= hoje).flatMap(({ x, data }) => postosDe(x).map((p) => ({ data, ...p })))
  return [
    ...partes.filter((p) => p.nome.d === id).map((p) => ({ data: p.data, largar: () => porNome(p.parte, p.lado, {}) })),
    ...listas.flatMap(({ data, nomes }) => nomes.flatMap((n, i) => (n.d === id ? [{ data, largar: () => { nomes[i] = {} } }] : []))),
    ...e.discursos.filter((d) => d.quem?.d === id && somarDias(d.id, 6) >= hoje && !e.encontros.some((x) => x.semana === d.id && x.tipo === 'fim')).map((d) => ({ data: somarDias(d.id, 6), largar: () => { e.discursos = e.discursos.filter((x) => x !== d) } })),
    // Num turno não há lugares marcados. Vai quem vai.
    ...e.turnos.filter((t) => t.data >= hoje && t.nomes.some((n) => n.d === id)).map((t) => ({ data: t.data, largar: () => { t.nomes = t.nomes.filter((n) => n.d !== id) } })),
  ]
}
export const quantosPorVir = (e: Estado, id: string, hoje = paraIso(new Date())) => lugaresPorVir(e, id, hoje).length

/**
 * Tira da lista. Onde a pessoa já esteve o nome fica escrito, para não abrir buracos em programas antigos. O que ainda
 * estava por vir fica por atribuir, para a app avisar que falta alguém.
 */
export function tirarPessoa(e: Estado, id: string, hoje = paraIso(new Date())) {
  const p = e.pessoas.find((x) => x.id === id)
  if (!p) return
  for (const l of lugaresPorVir(e, id, hoje)) l.largar()
  e.discursos = e.discursos.filter((d) => d.quem?.d !== id || somarDias(d.id, 6) < hoje)
  trocarNomes(e, (n) => (n.d === id ? { t: p.nome } : n))
  e.pessoas = e.pessoas.filter((x) => x.id !== id)
  e.respostas = e.respostas.filter((r) => r.pessoa !== id)
  e.aceites = e.aceites.filter((r) => r.pessoa !== id)
  e.limites = e.limites.filter((l) => l.pessoa !== id && l.com !== id)
  trocarEvitados(e, id)
  for (const g of e.grupos) { if (g.responsavel === id) delete g.responsavel; if (g.ajudante === id) delete g.ajudante }
}

/** A mesma pessoa estava na lista duas vezes. Tudo o que era de `sai` passa para `fica`. */
export function juntarPessoas(e: Estado, fica: string, sai: string) {
  const a = e.pessoas.find((p) => p.id === fica), b = e.pessoas.find((p) => p.id === sai)
  if (!a || !b || a === b) return
  trocarNomes(e, (n) => (n.d === sai ? { ...n, d: fica } : n))
  const unico = new Set(e.cargos.filter((c) => c.tipo !== 'funcao').map((c) => c.id))
  // Estar inativo não ocupa o lugar de ser pioneiro nem de ser não batizado, por isso não entra nestas contas.
  const tipoDe = (id: string) => e.cargos.find((c) => c.id === id)?.tipo
  a.cargos = [...a.cargos, ...b.cargos.filter((c) => !a.cargos.includes(c) && !(unico.has(c) && c !== INATIVO && a.cargos.some((x) => x !== INATIVO && tipoDe(x) === tipoDe(c))))]
  // Se uma das fichas tem cargos, não se perdem por a outra estar inativa.
  if (a.cargos.some((c) => !deSempre(c))) a.cargos = a.cargos.filter((c) => c !== INATIVO)
  if (!eNaoBatizado(a)) a.cargos = a.cargos.filter((c) => c !== NAO_BATIZADO)
  a.ausencias = [...a.ausencias, ...b.ausencias]
  a.entra = eInativo(a) ? [] : [...new Set([...a.entra, ...b.entra])]
  a.grupo ??= b.grupo
  a.curto ??= b.curto
  a.telefone ??= b.telefone
  a.sexo ??= b.sexo
  if (b.faz) a.faz = { ...b.faz, ...a.faz }
  for (const g of e.grupos) { if (g.responsavel === sai) g.responsavel = fica; if (g.ajudante === sai) g.ajudante = fica }
  e.pessoas = e.pessoas.filter((p) => p.id !== sai)
  juntarCasamentos(e, fica, a.casado, b.casado)
  e.respostas = e.respostas.filter((r) => r.pessoa !== sai)
  e.aceites = e.aceites.filter((r) => r.pessoa !== sai)
  // Uma indicação sobre as duas juntas deixa de fazer sentido quando são a mesma pessoa.
  for (const l of e.limites) { if (l.pessoa === sai) l.pessoa = fica; if (l.com === sai) l.com = fica }
  e.limites = e.limites.filter((l) => l.pessoa !== l.com)
  trocarEvitados(e, sai, fica)
}

/**
 * Abre uma cópia por cima do que está aqui. Quem tem conta continua na lista, porque a conta está presa à ficha. Se na
 * cópia houver alguém com o mesmo nome é essa pessoa, e tudo o que era dela passa para a ficha com conta.
 */
export function abrirCopia(e: Estado, copia: Estado, comConta: string[]) {
  const ficam = e.pessoas.filter((p) => comConta.includes(p.id) && !copia.pessoas.some((c) => c.id === p.id)), { limites } = e, nomes = new Map(e.pessoas.map((p) => [p.id, p.nome]))
  Object.assign(e, structuredClone(copia))
  // As indicações dos anciãos não vão nas cópias. Abrir uma não as pode apagar.
  if (!copia.limites.length) e.limites = limites.filter((l) => e.pessoas.some((p) => p.id === l.pessoa) && (!l.com || e.pessoas.some((p) => p.id === l.com)))
  for (const p of ficam) {
    const la = e.pessoas.filter((c) => mesmoNome(c.nome, p.nome) && !comConta.includes(c.id))
    e.pessoas.push(p)
    if (la.length !== 1) continue
    // A ficha da cópia sabe mais do que a que nasceu com a conta.
    Object.assign(p, la[0], { id: p.id, ausencias: [], entra: la[0].entra, cargos: [...la[0].cargos] })
    juntarPessoas(e, p.id, la[0].id)
  }
  acertarCasamentos(e, nomes)
}

/** Liga o texto solto à pessoa certa, quando não há dúvida. Serve para o que veio de um PDF ou do Excel. */
export const ligar = (n: Nome, gente: Pessoa[]): Nome => {
  const id = n.t && reconhecer(n.t, gente)
  return id ? { d: id } : n
}

/** Alguém já na lista que parece ser a mesma pessoa. */
export const parecida = (nome: string, gente: Pessoa[]) => {
  const id = nome.trim().length > 2 ? reconhecer(nome, gente) : undefined
  return gente.find((p) => p.id === id)
}
export const mesmoNome = (a: string, b: string) => simples(a) === simples(b)
