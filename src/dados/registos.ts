import { DE_UM_SO, INATIVO } from './cargos'
import { estadoVazio } from './inicial'
import { lerAusencia, lerFolha, lerMes, lerOpcoes, lerPessoa, lerRegra } from './leitores'
import { LISTAS } from './listas'
import type { Encontro, Estado, Nome, Pessoa } from './tipos'

/**
 * O estado partido em registos pequenos, cada um com a sua chave "tipo/id". É assim que vai para a base de dados. Dois
 * aparelhos que mexam em coisas diferentes nunca se pisam, e quem mexe na mesma coisa vê as duas mudanças juntas.
 */
export type Registos = Map<string, unknown>

const LEITORES: Record<string, (x: unknown, id: string) => unknown> = {
  pessoa: (x) => { const { ausencias: _, ...p } = lerPessoa(x); return p },
  ausencia: (x) => { const a = lerAusencia(x), dono = (x as { pessoa?: unknown } | null)?.pessoa; return a && typeof dono === 'string' ? { ...a, pessoa: dono } : undefined },
  ...Object.fromEntries(Object.entries(LISTAS).map(([tipo, l]) => [tipo, l.ler])),
  mes: (x, id) => lerMes(id, x),
  geral: (x, id) => (id === 'regras' ? (Array.isArray(x) ? x.map(lerRegra) : []) : id === 'folha' ? lerFolha(x) : id === 'opcoes' ? lerOpcoes(x) : undefined),
}

const partir = (k: string) => { const i = k.indexOf('/'); return [k.slice(0, i), k.slice(i + 1)] as const }
/** Arruma o que chegou do servidor, para nunca entrar na app nada que ela não conheça. */
export function lerRegisto(k: string, x: unknown): unknown {
  const [tipo, id] = partir(k)
  if (x === null || x === undefined) return undefined
  const r = LEITORES[tipo]?.(x, id)
  return r && typeof r === 'object' && !Array.isArray(r) && tipo !== 'geral' && tipo !== 'mes' ? { ...r, id } : r
}

export function registos(e: Estado): Registos {
  const r: Registos = new Map()
  for (const { ausencias, ...p } of e.pessoas) {
    r.set(`pessoa/${p.id}`, p)
    for (const a of ausencias) r.set(`ausencia/${a.id}`, { ...a, pessoa: p.id })
  }
  for (const [tipo, { campo }] of Object.entries(LISTAS)) for (const x of e[campo]) r.set(`${tipo}/${x.id}`, x)
  for (const m of Object.values(e.meses)) r.set(`mes/${m.chave}`, m)
  r.set('geral/regras', e.regras)
  r.set('geral/folha', e.folha)
  r.set('geral/opcoes', e.opcoes)
  return r
}

export function montar(r: Registos, ultimaCopia?: string): Estado {
  const e: Estado = { ...estadoVazio(), cargos: [], ultimaCopia }
  const ausencias: [string, Pessoa['ausencias'][number]][] = []
  for (const [k, x] of r) {
    const [tipo, id] = partir(k)
    if (tipo === 'pessoa') e.pessoas.push({ ...(x as Pessoa), ausencias: [] })
    else if (tipo === 'ausencia') { const { pessoa, ...a } = x as Pessoa['ausencias'][number] & { pessoa: string }; ausencias.push([pessoa, a]) }
    else if (tipo === 'mes') e.meses[id] = x as Estado['meses'][string]
    else if (tipo === 'geral') Object.assign(e, { [id]: x })
    else if (tipo in LISTAS) (e[LISTAS[tipo as keyof typeof LISTAS].campo] as unknown[]).push(x)
  }
  const dono = new Map(e.pessoas.map((p) => [p.id, p]))
  for (const [p, a] of ausencias.sort((x, y) => x[1].de.localeCompare(y[1].de))) dono.get(p)?.ausencias.push(a)
  return e
}

/** Compara sem ligar à ordem das chaves, porque a base de dados não a guarda. */
export function igual(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false
  const x = a as Record<string, unknown>, y = b as Record<string, unknown>
  for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) if (!igual(x[k], y[k])) return false
  return true
}

const simplesObjeto = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x)
/** Quem lá está escreve-se de uma vez, e nunca se junta metade de um nome com metade do outro. */
const eNome = (x: unknown): x is Nome => simplesObjeto(x) && Object.keys(x).every((k) => k === 'd' || k === 't' || k === 'a')
const comId = (l: unknown[]): l is { id: string }[] => l.every((x) => simplesObjeto(x) && typeof x.id === 'string')

/** Listas em que só conta o que lá está, e não a posição. Se cada aparelho juntou uma coisa, ficam as duas. */
const SEM_POSICAO = new Set(['cargos', 'entra', 'manhas', 'tardes', 'papeis', 'etiquetas', 'feitas', 'evitar', 'temas', 'semanas', 'calados', 'grupos', 'fora'])
const soltas = (l: unknown[]) => l.every((x) => typeof x === 'string' || typeof x === 'number')
const juntarSoltas = (antes: unknown[], aqui: unknown[], la: unknown[]) => [...aqui.filter((x) => la.includes(x) || !antes.includes(x)), ...la.filter((x) => !antes.includes(x) && !aqui.includes(x))]
/** Ser ancião, pioneiro ou inativo decide-se de uma vez. Nunca se junta metade de um lado com metade do outro. */
function juntarCargos(antes: unknown[], aqui: unknown[], la: unknown[]) {
  const deUmSo = (l: unknown[]) => l.filter((c) => DE_UM_SO.includes(c as string)), dos = (l: unknown[]) => l.filter((c) => !DE_UM_SO.includes(c as string))
  const que = igual(deUmSo(aqui), deUmSo(antes)) ? deUmSo(la) : deUmSo(aqui)
  return que.includes(INATIVO) ? [INATIVO] : [...que, ...juntarSoltas(dos(antes), dos(aqui), dos(la))]
}

/**
 * Junta o que se fez aqui com o que se fez noutro lado, a partir do que os dois tinham antes. Onde só um mexeu fica o
 * desse. Onde mexeram os dois no mesmo sítio fica o que está neste aparelho, à frente de quem está a olhar para ele.
 */
export function juntar(antes: unknown, aqui: unknown, la: unknown, campo = ''): unknown {
  if (igual(aqui, antes)) return la
  if (igual(la, antes) || igual(aqui, la)) return aqui
  if (eNome(aqui) && eNome(la)) return antes === undefined && igual(aqui, {}) ? la : aqui
  if (simplesObjeto(aqui) && simplesObjeto(la)) {
    const a = simplesObjeto(antes) ? antes : {}, r: Record<string, unknown> = {}
    for (const k of new Set([...Object.keys(la), ...Object.keys(aqui)])) { const v = juntar(a[k], aqui[k], la[k], k); if (v !== undefined) r[k] = v }
    return r
  }
  if (Array.isArray(aqui) && Array.isArray(la)) {
    const a = Array.isArray(antes) ? antes : []
    if (SEM_POSICAO.has(campo) && soltas(a) && soltas(aqui) && soltas(la)) return campo === 'cargos' ? juntarCargos(a, aqui, la) : juntarSoltas(a, aqui, la)
    if (comId(aqui) && comId(la) && comId(a)) {
      const de = (l: { id: string }[]) => new Map(l.map((x) => [x.id, x]))
      const ma = de(a), mq = de(aqui), ml = de(la)
      // A ordem é a deste aparelho, com o que chegou de novo no fim.
      return [...new Set([...mq.keys(), ...ml.keys()])].map((id) => juntar(ma.get(id), mq.get(id), ml.get(id))).filter((x) => x !== undefined)
    }
    if (aqui.length === la.length && a.length === la.length && [...aqui, ...la].every(simplesObjeto)) return aqui.map((x, i) => juntar(a[i], x, la[i]))
  }
  return aqui
}

const lugares = (x: Encontro) => x.partes.flatMap((p) => [{ p, campo: 'quem' as const, nome: p.quem }, ...(p.com ? [{ p, campo: 'com' as const, nome: p.com }] : [])])
/**
 * Duas pessoas propuseram a mesma reunião ao mesmo tempo. Fica a que já foi publicada, porque as pessoas já sabem, ou a deste
 * aparelho. Da outra só vem o que faltava, e nunca para dar um segundo lugar a quem já tem um.
 */
function juntarReuniao(antes: unknown, aqui: Encontro, la: Encontro): unknown {
  const [forte, fraca] = la.publicado && !aqui.publicado ? [la, aqui] : [aqui, la], r = structuredClone(juntar(antes, forte, fraca)) as Encontro
  if (igual(r, forte) || igual(r, fraca)) return r
  const era = new Map(lugares(forte).map((l) => [`${l.p.id} ${l.campo}`, l.nome.d]))
  for (const l of lugares(r)) if (l.nome.a && era.get(`${l.p.id} ${l.campo}`) !== l.nome.d && lugares(r).some((o) => o.nome.d === l.nome.d && !(o.p === l.p && o.campo === l.campo))) l.p[l.campo] = {}
  return r
}

export interface Chegada { chave: string; antes: unknown; agora: unknown }
/** Põe no estado o que chegou, sem perder o que entretanto se mudou aqui. */
export function aplicar(e: Estado, chegadas: Chegada[]): Estado {
  const r = registos(e)
  let mudou = false
  for (const { chave, antes, agora } of chegadas) {
    const tinha = r.get(chave), fica = tinha && agora && chave.startsWith('encontro/') ? juntarReuniao(antes, tinha as Encontro, agora as Encontro) : juntar(antes, tinha, agora)
    if (igual(tinha, fica)) continue
    mudou = true
    if (fica === undefined) r.delete(chave)
    else r.set(chave, lerRegisto(chave, fica))
  }
  if (!mudou) return e
  const novo = montar(r, e.ultimaCopia)
  // O mês pode ter dias juntos dos dois lados. Voltam a ficar por ordem.
  for (const m of Object.values(novo.meses)) m.dias.sort((a, b) => a.data.localeCompare(b.data) || (a.saidas[0]?.hora ?? '').localeCompare(b.saidas[0]?.hora ?? ''))
  return novo
}
