import { acertarDatas, DIAS, deIso, emPausa, gerarMes, idsLivres, juntarPalavras, mesmosLocais, MESES, noFeriado, novoId, numeroDia, ordenar, regraVale, semSaidaPor, somarDias } from './calendario'
import { textoNome, vazio } from './distribuir'
import { feriadosEntre, gruposDepois, locaisDe, localDe, regrasDoDia, regrasEntre, trocarNoTempo, type Prazo } from './horario'
import { igual } from './registos'
import type { Datado, Dia, Estado, Regra } from './tipos'

/*
 * O que se repete todas as semanas também muda. Uma casa passa para outra família, de duas fica só uma, a hora é outra.
 * Aqui muda-se o horário a partir de uma data e acertam-se os dias que já estavam criados. O que passou não se toca, e
 * quem já estava escolhido fica, desde que o lugar continue a existir.
 */

/** A posição que cada local e cada hora de agora tinha antes. Sem número é novo. */
export interface Origem { locais: (number | undefined)[]; horas: (number | undefined)[] }
export interface Mudanca {
  /** A saída do horário que muda. Sem ela, é uma saída nova. */
  regra?: string
  /** Como passa a ser. Sem isto, deixa de haver. */
  agora?: Regra
  de: Origem
}
export const tudoIgual = (r: Regra): Origem => ({ locais: r.locais.map((_, i) => i), horas: r.horas.map((_, i) => i) })

/**
 * Muda uma saída da semana. Os feriados e os eventos têm regras próprias, por isso essas datas acertam-se à parte, pelo que o horário
 * passa a dizer delas.
 */
export function mudarSaida(e: Estado, mudanca: Mudanca, prazo: Prazo) {
  const especial = (data: string) => !!noFeriado(e, data) || !!semSaidaPor(e, data)
  const velha = e.regras.find((r) => r.id === mudanca.regra), { agora, de } = mudanca
  const veio = !velha || !agora || velha.dia !== agora.dia ? [] : agora.horas.flatMap((h, j) => locaisDe(agora).flatMap((l, i): [string, string][] => {
    const hora = velha.horas[de.horas[j] ?? -1], local = locaisDe(velha)[de.locais[i] ?? (agora.locais.length ? -1 : 0)]
    return hora === undefined || local === undefined ? [] : [[`${h} ${l}`, `${hora} ${local}`]]
  }))
  acertarDatas(e, prazo.desde, () => mudarNaSemana(e, mudanca, prazo, especial), especial, veio)
}

function mudarNaSemana(e: Estado, { regra, agora, de }: Mudanca, { desde, ate }: Prazo, especial: (data: string) => boolean) {
  const i = e.regras.findIndex((r) => r.id === regra), velha = i < 0 ? undefined : structuredClone(e.regras[i])
  const inicio = velha?.de && velha.de > desde ? velha.de : desde
  const fim = [ate, velha?.ate].filter((x) => x !== undefined).sort()[0]
  if (fim && fim < inicio) return
  const dentro = (data: string) => data >= inicio && (!fim || data <= fim)
  // Antes de mexer no horário, vê que dias já criados são desta saída.
  const meus = new Map<string, { chave: string; dia: Dia; outros: Regra[]; jeito: number }>()
  if (velha) for (const m of Object.values(e.meses)) for (const dia of m.dias) {
    if (!dentro(dia.data) || especial(dia.data)) continue
    const donos = regrasDoDia(e, dia)
    if (!donos.some((r) => r.id === velha.id)) continue
    // Na mesma data pode haver outra saída, do horário ou posta à mão. A que muda é a mais parecida com a que o horário dizia.
    const jeito = 2 * Number(mesmosLocais(dia.locais, locaisDe(velha))) + dia.saidas.filter((s) => velha.horas.includes(s.hora)).length / velha.horas.length
    if (jeito > (meus.get(dia.data)?.jeito ?? -1)) meus.set(dia.data, { chave: m.chave, dia, jeito, outros: donos.filter((r) => r.id !== velha.id && mesmosLocais(locaisDe(r), locaisDe(velha))) })
  }
  const parada = (data: string, hora: string) => emPausa(e, data, hora)

  // O que valia até aqui acaba na véspera, e o que é só por uns tempos dá lugar ao que era.
  const tinha = new Set(e.regras.map((r) => r.id)), onde = { inicio: '', fim: undefined as string | undefined, ...trocarNoTempo(e.regras, regra, agora, { desde, ate }, novoId) }
  const nova = agora && (e.regras.find((r) => r.de === onde.inicio && r.ate === onde.fim && (!tinha.has(r.id) || r.id === regra)))

  // Os dias já criados. Quando muda o dia da semana, cada um passa para o mais próximo, três dias para trás ou para a frente.
  const salto = velha && nova ? ((nova.dia - velha.dia + 10) % 7) - 3 : 0
  const feitos = new Set<string>()
  const largar = (data: string) => {
    const { chave, dia, outros } = meus.get(data)!, m = e.meses[chave]
    const ficam = dia.saidas.filter((s) => outros.some((r) => r.horas.includes(s.hora)))
    if (ficam.length) dia.saidas = ficam
    else m.dias = m.dias.filter((d) => d !== dia)
  }
  for (const m of nova ? Object.values(e.meses) : []) {
    for (const n of gerarMes(m.chave, [nova!], { ...e, feriados: [] }).dias) {
      if (especial(n.data)) continue
      const irmao = velha && somarDias(n.data, -salto)
      const meu = irmao ? meus.get(irmao) : undefined
      if (velha && irmao && !especial(irmao) && regraVale(velha, irmao) && dentro(irmao) && e.meses[irmao.slice(0, 7)] && (meu || velha.horas.some((h) => !parada(irmao, h)))) {
        // Se alguém já tinha tirado este dia do programa, não volta a aparecer.
        if (!meu || feitos.has(irmao)) continue
        feitos.add(irmao)
        let dia = meu.dia
        // O que também é de outra saída do horário fica onde está. O que só era desta vai com ela.
        const daOutra = (s: Dia['saidas'][number]) => meu.outros.some((r) => r.horas.includes(s.hora)), ficam = dia.saidas.filter(daOutra)
        if (ficam.length && (irmao !== n.data || !mesmosLocais(locaisDe(velha), locaisDe(nova!)))) {
          const vao = dia.saidas.filter((s) => !daOutra(s) || velha.horas.includes(s.hora)).map((s) => (daOutra(s) ? { id: novoId(), hora: s.hora, nomes: s.nomes.map(() => ({})) } : structuredClone(s)))
          dia = { ...structuredClone(dia), id: novoId(), saidas: vao }
          meu.dia.saidas = ficam
        } else e.meses[meu.chave].dias = e.meses[meu.chave].dias.filter((d) => d !== dia)
        dia.data = n.data
        acertar(dia, velha, nova!, de, { era: irmao, parada })
        if (dia.saidas.length) m.dias.push(dia)
      } else {
        const ja = m.dias.find((d) => d.data === n.data && mesmosLocais(d.locais, n.locais))
        if (ja) ja.saidas = [...ja.saidas, ...n.saidas.filter((s) => !ja.saidas.some((x) => x.hora === s.hora))].sort((a, b) => a.hora.localeCompare(b.hora))
        else m.dias.push(idsLivres(n, Object.values(e.meses).flatMap((x) => x.dias)))
      }
    }
  }
  for (const data of meus.keys()) if (!feitos.has(data)) largar(data)
  for (const m of Object.values(e.meses)) m.dias = ordenar(m.dias)
}

/** Passa um dia já criado para a forma nova. O que só neste dia era diferente continua diferente. */
function acertar(d: Dia, velha: Regra, nova: Regra, de: Origem, { era, parada }: { era: string; parada: (data: string, hora: string) => boolean }) {
  const antes = locaisDe(velha), agora = locaisDe(nova)
  const sucessor = (k: number) => { const j = de.locais.indexOf(k); return j < 0 ? undefined : j }
  let lugares: { nome: string; k?: number }[] = mesmosLocais(d.locais, antes)
    ? agora.map((nome, j) => ({ nome, k: de.locais[j] }))
    : d.locais.flatMap((nome, k) => { const v = antes.indexOf(nome); if (v < 0) return [{ nome, k }]; const j = sucessor(v); return j === undefined ? [] : [{ nome: agora[j], k }] })
  if (!lugares.length) lugares = agora.map((nome) => ({ nome }))
  d.locais = lugares.map((l) => l.nome)
  // Uma hora que passa para uma altura em que não há saída sai do programa, como sairia se o mês fosse criado agora.
  d.saidas = d.saidas.filter((s) => { const k = velha.horas.indexOf(s.hora), j = de.horas.indexOf(k); return k < 0 || (j >= 0 && (parada(era, s.hora) || !parada(d.data, nova.horas[j]))) })
  for (const s of d.saidas) {
    const k = velha.horas.indexOf(s.hora)
    if (k >= 0) s.hora = nova.horas[de.horas.indexOf(k)]
    s.nomes = lugares.map(({ k: l }) => (l === undefined ? {} : (s.nomes[l] ?? {})))
  }
  const falta = (k: number | undefined) => k === undefined || parada(era, velha.horas[k])
  nova.horas.forEach((hora, j) => { if (falta(de.horas[j]) && !parada(d.data, hora) && !d.saidas.some((s) => s.hora === hora)) d.saidas.push({ id: novoId(), hora, nomes: lugares.map(() => ({})) }) })
  d.saidas.sort((a, b) => a.hora.localeCompare(b.hora))
}

/** Os locais do horário, entre duas datas, e aqueles de que só se guardou o mapa. */
export function locaisEmUso(e: Estado, hoje: string, ate?: string): { nome: string; regras: Regra[]; feriados: boolean; reunioes: boolean }[] {
  const r = new Map<string, { regras: Regra[]; feriados: boolean; reunioes: boolean }>()
  const de = (l: string) => { if (!r.has(l)) r.set(l, { regras: [], feriados: false, reunioes: false }); return r.get(l)! }
  for (const x of regrasEntre(e, hoje, ate)) for (const l of new Set(x.locais)) if (l.trim()) de(l).regras.push(x)
  for (const f of feriadosEntre(e, hoje, ate)) if (f.local.trim()) de(f.local).feriados = true
  for (const x of e.reunioes) if (x.local.trim() && (!x.ate || x.ate >= hoje) && (!ate || !x.de || x.de <= ate)) de(x.local).reunioes = true
  for (const l of e.locais) if (![...r.keys()].some((n) => localDe(e, n) === l)) de(l.nome)
  return [...r].map(([nome, x]) => ({ nome, ...x })).sort((a, b) => a.nome.localeCompare(b.nome, 'pt'))
}

/**
 * Um local que muda em todo o lado ao mesmo tempo. Com `novo` passa a ser esse, e se esse já lá está fica só ele. Sem
 * `novo` deixa de se sair dali. Onde havia dois locais ficam os outros, e onde só havia este deixa de haver saída.
 */
export function mudarLocal(e: Estado, local: string, novo: string | undefined, prazo: Prazo) {
  const toca = (x: Datado, p: Prazo) => (!x.ate || x.ate >= p.desde) && (!x.de || !p.ate || x.de <= p.ate)
  const alvo = e.regras.filter((r) => r.locais.includes(local) && toca(r, prazo))
  for (const r of alvo) {
    const troca = !!novo && !r.locais.includes(novo), destino = novo ? r.locais.indexOf(novo) : -1
    const ficam = r.locais.flatMap((l, i) => (l !== local ? [{ l, i }] : troca ? [{ l: novo, i }] : []))
    const grupos = gruposDepois(r, ficam.map((x) => x.i))
    // Quem saía desta casa passa a sair da outra, se essa já lá estava.
    if (grupos && !troca && destino >= 0) grupos[ficam.findIndex((x) => x.i === destino)] = [...new Set([...(r.grupos?.[destino] ?? []), ...(r.grupos?.[r.locais.indexOf(local)] ?? [])])]
    mudarSaida(e, { regra: r.id, agora: ficam.length ? { ...structuredClone(r), locais: ficam.map((x) => x.l), grupos } : undefined, de: { locais: ficam.map((x) => x.i), horas: r.horas.map((_, i) => i) } }, prazo)
  }
  for (const f of e.feriados.filter((x) => x.local === local && toca(x, prazo))) if (novo) acertarDatas(e, prazo.desde, () => { trocarNoTempo(e.feriados, f.id, { ...f, local: novo }, prazo, novoId) }); else acertarDatas(e, prazo.desde, () => { trocarNoTempo(e.feriados, f.id, undefined, prazo, novoId) })
  for (const r of e.reunioes.filter((x) => x.local === local && toca(x, prazo))) trocarNoTempo(e.reunioes, r.id, { ...r, local: novo ?? '' }, prazo, novoId)
  // Os dias acrescentados à mão não são de nenhuma saída do horário.
  for (const m of Object.values(e.meses)) for (const d of m.dias) {
    if (d.data < prazo.desde || (prazo.ate && d.data > prazo.ate)) continue
    const k = d.locais.indexOf(local)
    if (k < 0) continue
    if (novo && !d.locais.includes(novo)) d.locais[k] = novo
    else if (d.locais.length > 1) { d.locais.splice(k, 1); d.saidas.forEach((s) => s.nomes.splice(k, 1)) }
  }
}

/**
 * O sítio é o mesmo e só se passa a chamar de outra maneira. Muda em todo o lado, e o mapa, as fotografias e os grupos
 * ficam. O que já passou fica escrito como estava.
 */
export function mudarNomeDoLocal(e: Estado, local: string, novo: string, hoje: string) {
  const l = localDe(e, local), troca = (x: string) => (x === local ? novo : x)
  if (l) l.nome = novo
  for (const r of e.regras) r.locais = r.locais.map(troca)
  for (const x of [...e.feriados, ...e.reunioes]) x.local = troca(x.local)
  for (const t of e.turnos) if (t.data >= hoje) t.local = troca(t.local)
  for (const m of Object.values(e.meses)) for (const d of m.dias) if (d.data >= hoje) d.locais = d.locais.map(troca)
}

/**
 * Alguém mudou um dia e quer o mesmo daí para a frente. Devolve as mudanças a fazer ao horário, ou nada se esse dia não
 * vinha de lá. `locais` diz a posição que cada local tinha quando se abriu o dia.
 */
export function mudancasDoDia(e: Estado, antes: Dia, agora: Dia, locais: (number | undefined)[]): Mudanca[] {
  const horaDe = new Map(antes.saidas.map((s) => [s.id, s.hora]))
  return regrasDoDia({ ...e, meses: {} }, antes).filter((r) => mesmosLocais(locaisDe(r), antes.locais)).map((r, n) => {
    const horas = agora.saidas.flatMap((s) => { const h = horaDe.get(s.id), k = h === undefined ? -1 : r.horas.indexOf(h); return k >= 0 ? [{ h: s.hora, k: k as number | undefined }] : h === undefined && n === 0 ? [{ h: s.hora, k: undefined }] : [] })
    const nova = { ...structuredClone(r), locais: [...agora.locais], horas: horas.map((x) => x.h), grupos: gruposDepois(r, locais) }
    return { regra: r.id, agora: horas.length ? nova : undefined, de: { locais, horas: horas.map((x) => x.k) } }
  }).filter((m) => !m.agora || !igual({ ...m.agora, horas: [...m.agora.horas].sort() }, { ...e.regras.find((r) => r.id === m.regra)!, horas: [...e.regras.find((r) => r.id === m.regra)!.horas].sort() }))
}

export interface Efeito { mudados: string[]; novos: string[]; tirados: string[]; livres: { nome: string; data: string }[]; porAtribuir: number; publicados: string[] }
/** O que uma mudança faz aos meses já criados, para se ver antes de a aceitar. */
export function efeito(antes: Estado, depois: Estado): Efeito {
  const r: Efeito = { mudados: [], novos: [], tirados: [], livres: [], porAtribuir: 0, publicados: [] }
  for (const [chave, m] of Object.entries(antes.meses)) {
    const n = depois.meses[chave], agora = new Map(n.dias.map((d) => [d.id, d])), eram = new Map(m.dias.map((d) => [d.id, d]))
    if (igual(m.dias, n.dias)) continue
    if (m.publicado) r.publicados.push(chave)
    for (const d of m.dias) { const x = agora.get(d.id); if (!x) r.tirados.push(d.data); else if (!igual(x, d)) r.mudados.push(x.data) }
    for (const d of n.dias) if (!eram.has(d.id)) r.novos.push(d.data)
    const quem = (dias: Dia[]) => dias.flatMap((d) => (d.anulado ? [] : d.saidas.flatMap((s) => s.nomes.filter((x) => !vazio(x)).map((x) => ({ k: `${s.id} ${x.d ?? x.t}`, nome: textoNome(x, antes.pessoas), data: d.data })))))
    const ficam = new Set(quem(n.dias).map((x) => x.k))
    r.livres.push(...quem(m.dias).filter((x) => !ficam.has(x.k)).map(({ nome, data }) => ({ nome, data })))
    const faltam = (dias: Dia[]) => dias.flatMap((d) => (d.anulado ? [] : d.saidas.flatMap((s) => s.nomes))).filter(vazio).length
    r.porAtribuir += Math.max(0, faltam(n.dias) - faltam(m.dias))
  }
  return r
}

/** "13, 20 e 27 de dezembro e 3 de janeiro" */
export function dizerDatas(datas: string[]): string {
  const meses = new Map<string, number[]>()
  for (const d of [...new Set(datas)].sort()) meses.set(d.slice(0, 7), [...(meses.get(d.slice(0, 7)) ?? []), numeroDia(d)])
  return juntarPalavras([...meses].map(([m, dias]) => `${juntarPalavras(dias.map(String))} de ${MESES[Number(m.slice(5)) - 1]}`))
}
export const dataPorExtenso = (iso: string) => `${numeroDia(iso)} de ${MESES[deIso(iso).getMonth()]}`
export const diaPorExtenso = (iso: string) => `${DIAS[deIso(iso).getDay()]}, ${dataPorExtenso(iso)}`
