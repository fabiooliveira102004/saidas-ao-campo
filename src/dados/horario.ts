import { acertarDatas, DIAS, diaSemana, emparelhar, feriadosDoAno, juntarPalavras, noFeriado, regraVale, somarDias, valeEm } from './calendario'
import { igual } from './registos'
import type { Datado, Dia, DiaSemana, Estado, Local, Parte, Regra, Reuniao, SaidaFeriados, TipoReuniao } from './tipos'

/*
 * O horário da congregação. As reuniões, as saídas da semana, as dos feriados e as pausas. Tudo vale entre datas, por isso
 * pode deixar-se pronto hoje o que só muda a 1 de janeiro, e o que passou fica como foi.
 */

/** Quando começa a valer. Com `ate` é só por uns tempos, e no dia seguinte volta tudo ao que era. */
export interface Prazo { desde: string; ate?: string }

/** Troca uma versão por outra a partir de uma data. Sem `agora`, deixa de haver. Devolve entre que datas é que mudou. */
export function trocarNoTempo<T extends Datado>(lista: T[], qual: string | undefined, agora: T | undefined, { desde, ate }: Prazo, novoId: () => string): { inicio: string; fim?: string } | undefined {
  const i = lista.findIndex((x) => x.id === qual), velha = i < 0 ? undefined : structuredClone(lista[i])
  const inicio = velha?.de && velha.de > desde ? velha.de : desde
  const fim = [ate, velha?.ate].filter((x) => x !== undefined).sort()[0]
  if (fim && fim < inicio) return undefined
  const fica = velha && (!velha.de || velha.de < inicio), novas: T[] = []
  if (velha && fica) novas.push({ ...velha, ate: somarDias(inicio, -1) })
  if (agora) novas.push({ ...structuredClone(agora), id: velha ? (fica ? novoId() : velha.id) : agora.id, de: inicio, ate: fim })
  if (velha && ate && (!velha.ate || velha.ate > ate)) novas.push({ ...velha, id: novoId(), de: somarDias(ate, 1) })
  lista.splice(i < 0 ? lista.length : i, velha ? 1 : 0, ...novas)
  return { inicio, fim }
}

/** O que se cria agora acaba na véspera do que já estava marcado para depois. Senão valiam os dois ao mesmo tempo. */
export function ateAoSeguinte(lista: Datado[], { desde, ate }: Prazo): Prazo {
  const depois = lista.flatMap((x) => (x.de && x.de > desde ? [somarDias(x.de, -1)] : [])).sort()[0]
  return { desde, ate: [ate, depois].filter((x) => x !== undefined).sort()[0] }
}

/** Duas versões seguidas que ficaram iguais passam a ser uma, para o horário não dizer que muda quando não muda. */
export function juntarIguais<T extends Datado & { grupos?: string[][] }>(lista: T[]) {
  const forma = (x: T) => ({ ...x, id: '', de: '', ate: '', grupos: x.grupos?.map((g) => [...g].sort()) ?? [] })
  for (const a of [...lista]) for (let b; (b = a.ate && lista.includes(a) ? lista.find((x) => x !== a && x.de === somarDias(a.ate!, 1) && igual(forma(a), forma(x))) : undefined);) {
    if (b.ate) a.ate = b.ate
    else delete a.ate
    lista.splice(lista.indexOf(b), 1)
  }
}

/* ---------- De que saída é cada dia ---------- */

export const locaisDe = (r: Regra) => (r.locais.length ? r.locais : [''])
/** Quanto este dia tem desta regra. O local conta mais do que a hora, porque há dias em que a hora muda só dessa vez. */
const pontos = (r: Regra, d: Dia) => (regraVale(r, d.data) ? 2 * Number(locaisDe(r).some((l) => d.locais.includes(l))) + Number(d.saidas.some((s) => r.horas.includes(s.hora))) : 0)

/** Se é a saída do feriado, que é de toda a congregação. */
export function eDoFeriado(e: Estado, d: Pick<Dia, 'data' | 'locais'>, hora?: string): boolean {
  const f = noFeriado(e, d.data)
  return !!f?.ha && d.locais.includes(f.como.local) && (hora === undefined || f.como.horas.includes(hora))
}
/** As saídas da semana a que este dia pertence. Um sábado com manhã e tarde no mesmo sítio pode ser de duas. */
export function regrasDoDia(e: Estado, d: Dia): Regra[] {
  const maior = Math.max(0, ...e.regras.map((r) => pontos(r, d)))
  // Um domingo feriado no salão tem a mesma hora das casas, e não é delas.
  if (!maior || (maior < 2 && eDoFeriado(e, d))) return []
  return e.regras.filter((r) => pontos(r, d) === maior)
}

/* ---------- Os grupos de cada casa ---------- */

/** Os grupos que saem deste lugar. Vazio quando a saída é de todos. */
export function gruposDoLugar(e: Estado, d: Dia, indice: number, hora: string): string[] {
  if (!e.grupos.length || eDoFeriado(e, d, hora)) return []
  const regras = regrasDoDia(e, d).filter((r) => r.grupos).sort((a, b) => Number(b.horas.includes(hora)) - Number(a.horas.includes(hora)))
  for (const r of regras) {
    const k = emparelhar(r.locais, d.locais)[indice], g = k === undefined ? [] : gruposVivos(e, r.grupos?.[k])
    if (g.length) return g.length === e.grupos.length ? [] : g
  }
  return []
}
/** Um grupo apagado pode ter ficado escrito numa saída. Não conta. */
export const gruposVivos = (e: Estado, l: string[] | undefined) => (l ?? []).filter((g) => e.grupos.some((x) => x.id === g))

/**
 * Os grupos de uma saída cujos locais mudaram. `origem` diz que posição tinha cada local. Se de várias casas ficou uma só,
 * vão todos para essa.
 */
export function gruposDepois(r: Regra, origem: (number | undefined)[]): string[][] | undefined {
  if (!r.grupos) return undefined
  const g = origem.length === 1 ? [[...new Set(r.grupos.flat())]] : origem.map((k) => [...(k === undefined ? [] : (r.grupos![k] ?? []))])
  return g.some((x) => x.length) ? g : undefined
}

/** As saídas da semana que ainda valem, ou que vão valer, entre duas datas. */
export const regrasEntre = (e: Estado, de: string, ate?: string) => e.regras.filter((r) => r.ativa && (!r.ate || r.ate >= de) && (!ate || !r.de || r.de <= ate))

/** Os grupos que saem de um sítio. */
export const gruposDoLocal = (e: Estado, local: string, de: string, ate?: string) => gruposVivos(e, [...new Set(regrasEntre(e, de, ate).flatMap((r) => r.locais.flatMap((l, i) => (l === local ? (r.grupos?.[i] ?? []) : []))))])

/** Cada grupo sai de uma casa só, em cada saída. Com `local` vazio deixa de ter casa. */
export function porGrupoNoLocal(r: Regra, grupo: string, local: string | undefined) {
  const k = local === undefined ? -1 : r.locais.indexOf(local)
  const g = r.locais.map((_, i) => [...(r.grupos?.[i] ?? []).filter((x) => x !== grupo), ...(i === k ? [grupo] : [])])
  if (g.some((x) => x.length)) r.grupos = g
  else delete r.grupos
}
/**
 * Muda a casa de um grupo em todas as saídas que lá há. Deste ano muda logo, porque não mexe em quem já está escolhido. Com
 * `futuro` só muda a partir da primeira data.
 */
export function porGrupoEm(e: Estado, grupo: string, local: string, sai: boolean, { de, ate, futuro }: { de: string; ate?: string; futuro?: boolean }, novoId: () => string) {
  for (const r of regrasEntre(e, de, ate).filter((x) => x.locais.includes(local))) {
    const nova = structuredClone(r)
    porGrupoNoLocal(nova, grupo, sai ? local : undefined)
    if (futuro && (!r.de || r.de < de)) trocarNoTempo(e.regras, r.id, nova, { desde: de }, novoId)
    else e.regras[e.regras.findIndex((x) => x.id === r.id)] = nova
  }
  juntarIguais(e.regras)
}
/** Os sítios de que se pode dizer que grupo lá sai. São aqueles onde há mais do que um à mesma hora, ou que já têm grupos. */
export const casas = (e: Estado, de: string, ate?: string): string[] => [...new Set(regrasEntre(e, de, ate).flatMap((r) => r.locais.filter((l, i) => l.trim() && (r.locais.length > 1 || gruposVivos(e, r.grupos?.[i]).length > 0))))].sort((a, b) => a.localeCompare(b, 'pt'))
/** De onde sai um grupo. */
export const casaDoGrupo = (e: Estado, grupo: string, de: string, ate?: string) => casas(e, de, ate).filter((c) => gruposDoLocal(e, c, de, ate).includes(grupo))

/* ---------- Reuniões ---------- */

export const REUNIOES: { v: TipoReuniao; t: string; curto: string; dia: Reuniao['dia']; hora: string }[] = [
  { v: 'meio', t: 'Reunião de meio da semana', curto: 'Meio da semana', dia: 3, hora: '20:00' },
  { v: 'fim', t: 'Reunião do fim de semana', curto: 'Fim de semana', dia: 0, hora: '10:00' },
]
export const reunioesEntre = (e: Estado, tipo: TipoReuniao, de: string, ate?: string) => e.reunioes.filter((r) => r.tipo === tipo && (!r.ate || r.ate >= de) && (!ate || !r.de || r.de <= ate)).sort((a, b) => (a.de ?? '').localeCompare(b.de ?? ''))
/**
 * Muda uma reunião a partir de uma data. Sem `qual` é uma que ainda não existia. As escalas que seguem as reuniões vão
 * atrás dela, com quem já lá estava, se `escalas` o permitir.
 */
export function mudarReuniao(e: Estado, qual: string | undefined, agora: Reuniao | undefined, prazo: Prazo, novoId: () => string, escalas = true) {
  const velha = structuredClone(e.reunioes.find((r) => r.id === qual))
  if (!velha && agora) {
    // Se a do ano que vem já estava escrita, esta vale até à véspera.
    const { desde, ate } = ateAoSeguinte(e.reunioes.filter((r) => r.tipo === agora.tipo), prazo)
    e.reunioes.push({ ...agora, ...(desde && { de: desde }), ...(ate && { ate }) })
  } else trocarNoTempo(e.reunioes, qual, agora, prazo, novoId)
  juntarIguais(e.reunioes)
  if (!velha || !agora || velha.dia === agora.dia || !escalas) return
  const salto = ((agora.dia - velha.dia + 10) % 7) - 3
  for (const s of e.escalas.filter((x) => x.reunioes)) for (const data of Object.keys(s.feita).sort()) {
    if (data < prazo.desde || (prazo.ate && data > prazo.ate) || diaSemana(data) !== velha.dia || !valeEm(velha, data) || haReuniao(e, data, velha.dia)) continue
    const nova = somarDias(data, salto), cheia = (d: string) => s.feita[d]?.some((n) => n.d || n.t)
    if (!cheia(data) || cheia(nova) || !haReuniao(e, nova, diaSemana(nova))) continue
    s.feita[nova] = s.feita[data]
    delete s.feita[data]
  }
}
export const haReuniao = (e: Pick<Estado, 'reunioes'>, data: string, dia: number) => e.reunioes.some((r) => r.dia === dia && valeEm(r, data))

const minutos = (h: string) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3))
/** Uma saída conta como duas horas. Serve para saber o que lhe calha em cima. */
const SAIDA = 120
/** Se uma coisa que vai de uma hora a outra apanha uma saída a esta hora. */
export const apanha = (hora: string, de: string, ate: string) => minutos(de) < minutos(hora) + SAIDA && minutos(ate) > minutos(hora)
/** A reunião que calha em cima de uma saída, por exemplo um feriado ao domingo de manhã quando a reunião também é de manhã. */
export const reuniaoEmCima = (e: Pick<Estado, 'reunioes'>, data: string, hora: string) => e.reunioes.find((r) => r.dia === diaSemana(data) && valeEm(r, data) && Math.abs(minutos(r.hora) - minutos(hora)) < SAIDA)
/** A reunião que calha em cima de uma saída da semana, nalgum dia entre estas datas em que as duas valem. */
export const reuniaoNaSaida = (e: Pick<Estado, 'reunioes'>, r: Regra, de: string, ate: string) => e.reunioes.find((m) => m.dia === r.dia && r.horas.some((h) => Math.abs(minutos(m.hora) - minutos(h)) < SAIDA)
  && [de, r.de ?? '', m.de ?? ''].sort().at(-1)! <= [ate, r.ate ?? ate, m.ate ?? ate].sort()[0])

/* ---------- Feriados e pausas ---------- */

export const feriadosEntre = (e: Estado, de: string, ate?: string) => e.feriados.filter((f) => (!f.ate || f.ate >= de) && (!ate || !f.de || f.de <= ate)).sort((a, b) => (a.de ?? '').localeCompare(b.de ?? ''))
export function mudarFeriados(e: Estado, qual: string | undefined, agora: SaidaFeriados | undefined, prazo: Prazo, novoId: () => string) {
  acertarDatas(e, prazo.desde, () => { trocarNoTempo(e.feriados, qual, agora, qual ? prazo : ateAoSeguinte(e.feriados, prazo), novoId) })
}
/** Se nesta altura não há saída nessa parte da semana. */
export const pausaEm = (e: Estado, dia: DiaSemana, parte: Parte, de: string, ate: string) => e.pausas.find((p) => p.dia === dia && p.parte === parte && p.de <= ate && p.ate >= de)
/** Tira a pausa só entre estas datas. O que ela apanhava antes e depois fica em pausa na mesma. */
export function tirarPausa(e: Estado, dia: DiaSemana, parte: Parte, de: string, ate: string, novoId: () => string) {
  e.pausas = e.pausas.flatMap((p) => (p.dia !== dia || p.parte !== parte || p.de > ate || p.ate < de ? [p] : [...(p.de < de ? [{ ...p, ate: somarDias(de, -1) }] : []), ...(p.ate > ate ? [{ ...p, id: p.de < de ? novoId() : p.id, de: somarDias(ate, 1) }] : [])]))
}
/** O sítio mais usado para as saídas de todos. É o palpite para os feriados e para as reuniões. */
export function salao(e: Estado): string {
  const n = new Map<string, number>()
  for (const r of e.regras) if (r.locais.length === 1 && r.locais[0].trim()) n.set(r.locais[0], (n.get(r.locais[0]) ?? 0) + r.horas.length)
  return e.reunioes.find((r) => r.local.trim())?.local ?? e.feriados[0]?.local ?? [...n].sort((a, b) => b[1] - a[1])[0]?.[0] ?? ''
}

/* ---------- Locais ---------- */

/** O que se sabe de um sítio. O nome é que o liga às saídas. */
export const localDe = (e: Pick<Estado, 'locais'>, nome: string | undefined): Local | undefined => (nome?.trim() ? e.locais.find((l) => l.nome.trim().toLocaleLowerCase('pt') === nome.trim().toLocaleLowerCase('pt')) : undefined)
export const mapaDe = (e: Pick<Estado, 'locais'>, nome: string | undefined) => localDe(e, nome)?.mapa

/* ---------- O que muda de um ano para o outro ---------- */

const art = (d: number) => (d === 0 || d === 6 ? 'ao' : 'à')
const noDia = (d: number) => `${art(d)} ${DIAS[d]}`
const quandoE = (r: Pick<Regra, 'horas' | 'locais'>) => `${juntarPalavras(r.horas)}${r.locais.some((l) => l.trim()) ? `, ${juntarPalavras(r.locais.filter((l) => l.trim()))}` : ''}`

/** Em frases, o que a 1 de janeiro fica diferente de como estava a 31 de dezembro. */
export function novidadesDoAno(e: Estado, ano: number): string[] {
  const antes = `${ano - 1}-12-31`, agora = `${ano}-01-01`, r: string[] = []
  for (const { v, t } of REUNIOES) {
    const a = e.reunioes.find((x) => x.tipo === v && valeEm(x, antes)), b = e.reunioes.find((x) => x.tipo === v && valeEm(x, agora))
    if (a && b && (a.dia !== b.dia || a.hora !== b.hora)) r.push(`A ${t.toLowerCase()} passa para ${DIAS[b.dia]} às ${b.hora}`)
    else if (a && !b) r.push(`Deixa de haver ${t.toLowerCase()}`)
    if (a && b && a.local !== b.local) r.push(`A ${t.toLowerCase()} passa a ser em ${b.local || 'sítio por dizer'}`)
  }
  for (const d of [1, 2, 3, 4, 5, 6, 0]) {
    const de = (iso: string) => e.regras.filter((x) => x.ativa && x.dia === d && valeEm(x, iso)).map(quandoE).sort()
    const a = de(antes), b = de(agora)
    if (a.join('|') === b.join('|')) continue
    const sai = a.filter((x) => !b.includes(x)), entra = b.filter((x) => !a.includes(x))
    if (!b.length) r.push(`Deixa de haver saída ${noDia(d)}`)
    else if (!a.length) r.push(`Passa a haver saída ${noDia(d)}, às ${juntarPalavras(entra)}`)
    else r.push(entra.length ? `A saída de ${DIAS[d]} passa a ser às ${juntarPalavras(entra)}` : `${noDia(d).replace(/^./, (x) => x.toUpperCase())} deixa de haver a das ${juntarPalavras(sai)}`)
  }
  const fa = e.feriados.find((x) => valeEm(x, antes)), fb = e.feriados.find((x) => valeEm(x, agora))
  if (fa && !fb) r.push('Deixa de haver saída nos feriados')
  else if (fb && !fa) r.push(`Passa a haver saída nos feriados, às ${juntarPalavras(fb.horas)}`)
  else if (fa && fb && (fa.horas.join() !== fb.horas.join() || fa.local !== fb.local || [...fa.fora].sort().join() !== [...fb.fora].sort().join())) r.push('Muda a saída dos feriados')
  return r
}

/** Os feriados de um ano, com a resposta de cada um. */
export const feriadosCom = (e: Estado, ano: number, f: Pick<SaidaFeriados, 'fora'> | undefined) => feriadosDoAno(ano, e.opcoes.feriado).map((x) => ({ ...x, ha: !!f && !f.fora.includes(x.id) }))
