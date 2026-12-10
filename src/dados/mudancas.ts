import { DIAS, deIso, gerarMes, juntarPalavras, mesmosLocais, MESES, novoId, numeroDia, ordenar, regraVale, somarDias } from './calendario'
import { textoNome, vazio } from './distribuir'
import { igual } from './registos'
import type { Dia, Estado, Regra } from './tipos'

/*
 * O que se repete todas as semanas também muda. Uma casa passa para outra família, de duas fica só uma, a hora é outra.
 * Aqui muda-se a semana-tipo a partir de uma data e acertam-se os dias que já estavam criados. O que passou não se toca, e
 * quem já estava escolhido fica, desde que o lugar continue a existir.
 */

/** Quando começa a valer. Com `ate` é só por uns tempos, e no dia seguinte volta tudo ao que era. */
export interface Prazo { desde: string; ate?: string }
/** A posição que cada local e cada hora de agora tinha antes. Sem número é novo. */
export interface Origem { locais: (number | undefined)[]; horas: (number | undefined)[] }
export interface Mudanca {
  /** A saída da semana-tipo que muda. Sem ela, é uma saída nova. */
  regra?: string
  /** Como passa a ser. Sem isto, deixa de haver. */
  agora?: Regra
  de: Origem
}
export const tudoIgual = (r: Regra): Origem => ({ locais: r.locais.map((_, i) => i), horas: r.horas.map((_, i) => i) })

const locaisDe = (r: Regra) => (r.locais.length ? r.locais : [''])

/** Quanto este dia tem desta regra. O local conta mais do que a hora, porque há dias em que a hora muda só dessa vez. */
const pontos = (r: Regra, d: Dia) => (regraVale(r, d.data) ? 2 * Number(locaisDe(r).some((l) => d.locais.includes(l))) + Number(d.saidas.some((s) => r.horas.includes(s.hora))) : 0)
/** As saídas da semana-tipo a que este dia pertence. Um sábado com manhã e tarde no mesmo sítio pode ser de duas. */
export function regrasDoDia(e: Estado, d: Dia): Regra[] {
  const maior = Math.max(0, ...e.regras.map((r) => pontos(r, d)))
  return maior ? e.regras.filter((r) => pontos(r, d) === maior) : []
}

export function mudarSaida(e: Estado, { regra, agora, de }: Mudanca, { desde, ate }: Prazo) {
  const i = e.regras.findIndex((r) => r.id === regra), velha = i < 0 ? undefined : structuredClone(e.regras[i])
  const inicio = velha?.de && velha.de > desde ? velha.de : desde
  const fim = [ate, velha?.ate].filter((x) => x !== undefined).sort()[0]
  if (fim && fim < inicio) return
  const dentro = (data: string) => data >= inicio && (!fim || data <= fim)
  // Antes de mexer na semana-tipo, vê que dias já criados são desta saída.
  const meus = new Map<string, { chave: string; dia: Dia; outros: Regra[] }>()
  if (velha) for (const m of Object.values(e.meses)) for (const dia of m.dias) {
    if (!dentro(dia.data) || meus.has(dia.data)) continue
    const donos = regrasDoDia(e, dia)
    if (donos.some((r) => r.id === velha.id)) meus.set(dia.data, { chave: m.chave, dia, outros: donos.filter((r) => r.id !== velha.id) })
  }

  // A semana-tipo. O que valia até aqui acaba na véspera, e o que é só por uns tempos dá lugar ao que era.
  const fica = velha && (!velha.de || velha.de < inicio), nova: Regra | undefined = agora && { ...structuredClone(agora), id: velha && !fica ? velha.id : regra ? novoId() : agora.id, de: inicio, ate: fim }
  const lista: Regra[] = []
  if (velha && fica) lista.push({ ...velha, ate: somarDias(inicio, -1) })
  if (nova) lista.push(nova)
  if (velha && ate && (!velha.ate || velha.ate > ate)) lista.push({ ...velha, id: novoId(), de: somarDias(ate, 1) })
  e.regras.splice(i < 0 ? e.regras.length : i, velha ? 1 : 0, ...lista)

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
    for (const n of gerarMes(m.chave, [nova!]).dias) {
      const irmao = velha && somarDias(n.data, -salto)
      if (velha && irmao && regraVale(velha, irmao) && dentro(irmao) && e.meses[irmao.slice(0, 7)]) {
        const meu = meus.get(irmao)
        // Se alguém já tinha tirado este dia do programa, não volta a aparecer.
        if (!meu || feitos.has(irmao)) continue
        feitos.add(irmao)
        let dia = meu.dia
        const dosOutros = dia.saidas.filter((s) => !velha.horas.includes(s.hora) && meu.outros.some((r) => r.horas.includes(s.hora)))
        if (dosOutros.length && dosOutros.length < dia.saidas.length && (irmao !== n.data || !mesmosLocais(locaisDe(velha), locaisDe(nova!)))) {
          dia = { ...structuredClone(dia), id: novoId(), saidas: dia.saidas.filter((s) => !dosOutros.includes(s)) }
          meu.dia.saidas = dosOutros
        } else e.meses[meu.chave].dias = e.meses[meu.chave].dias.filter((d) => d !== dia)
        dia.data = n.data
        acertar(dia, velha, nova!, de)
        if (dia.saidas.length) m.dias.push(dia)
      } else {
        const ja = m.dias.find((d) => d.data === n.data && mesmosLocais(d.locais, n.locais))
        if (ja) ja.saidas = [...ja.saidas, ...n.saidas.filter((s) => !ja.saidas.some((x) => x.hora === s.hora))].sort((a, b) => a.hora.localeCompare(b.hora))
        else m.dias.push(n)
      }
    }
  }
  for (const data of meus.keys()) if (!feitos.has(data)) largar(data)
  for (const m of Object.values(e.meses)) m.dias = ordenar(m.dias)
}

/** Passa um dia já criado para a forma nova. O que só neste dia era diferente continua diferente. */
function acertar(d: Dia, velha: Regra, nova: Regra, de: Origem) {
  const antes = locaisDe(velha), agora = locaisDe(nova)
  const sucessor = (k: number) => { const j = de.locais.indexOf(k); return j < 0 ? undefined : j }
  let lugares: { nome: string; k?: number }[] = mesmosLocais(d.locais, antes)
    ? agora.map((nome, j) => ({ nome, k: de.locais[j] }))
    : d.locais.flatMap((nome, k) => { const v = antes.indexOf(nome); if (v < 0) return [{ nome, k }]; const j = sucessor(v); return j === undefined ? [] : [{ nome: agora[j], k }] })
  if (!lugares.length) lugares = agora.map((nome) => ({ nome }))
  d.locais = lugares.map((l) => l.nome)
  d.saidas = d.saidas.filter((s) => { const k = velha.horas.indexOf(s.hora); return k < 0 || de.horas.includes(k) })
  for (const s of d.saidas) {
    const k = velha.horas.indexOf(s.hora)
    if (k >= 0) s.hora = nova.horas[de.horas.indexOf(k)]
    s.nomes = lugares.map(({ k: l }) => (l === undefined ? {} : (s.nomes[l] ?? {})))
  }
  nova.horas.forEach((hora, j) => { if (de.horas[j] === undefined && !d.saidas.some((s) => s.hora === hora)) d.saidas.push({ id: novoId(), hora, nomes: lugares.map(() => ({})) }) })
  d.saidas.sort((a, b) => a.hora.localeCompare(b.hora))
}

/** Os locais que a semana-tipo usa de `hoje` em diante. */
export function locaisEmUso(e: Estado, hoje: string): { nome: string; regras: Regra[] }[] {
  const r = new Map<string, Regra[]>()
  for (const x of e.regras) if (x.ativa && (!x.ate || x.ate >= hoje)) for (const l of new Set(x.locais)) if (l.trim()) r.set(l, [...(r.get(l) ?? []), x])
  return [...r].map(([nome, regras]) => ({ nome, regras })).sort((a, b) => a.nome.localeCompare(b.nome, 'pt'))
}

/**
 * Um local que muda em todo o lado ao mesmo tempo. Com `novo` passa a ser esse, e se esse já lá está fica só ele. Sem
 * `novo` deixa de se sair dali. Onde havia dois locais ficam os outros, e onde só havia este deixa de haver saída.
 */
export function mudarLocal(e: Estado, local: string, novo: string | undefined, prazo: Prazo) {
  const alvo = e.regras.filter((r) => r.locais.includes(local) && (!r.ate || r.ate >= prazo.desde) && (!r.de || !prazo.ate || r.de <= prazo.ate))
  for (const r of alvo) {
    const troca = !!novo && !r.locais.includes(novo)
    const ficam = r.locais.flatMap((l, i) => (l !== local ? [{ l, i }] : troca ? [{ l: novo, i }] : []))
    mudarSaida(e, { regra: r.id, agora: ficam.length ? { ...structuredClone(r), locais: ficam.map((x) => x.l) } : undefined, de: { locais: ficam.map((x) => x.i), horas: r.horas.map((_, i) => i) } }, prazo)
  }
  // Os dias acrescentados à mão não são de nenhuma saída da semana-tipo.
  for (const m of Object.values(e.meses)) for (const d of m.dias) {
    if (d.data < prazo.desde || (prazo.ate && d.data > prazo.ate)) continue
    const k = d.locais.indexOf(local)
    if (k < 0) continue
    if (novo && !d.locais.includes(novo)) d.locais[k] = novo
    else if (d.locais.length > 1) { d.locais.splice(k, 1); d.saidas.forEach((s) => s.nomes.splice(k, 1)) }
  }
}

/**
 * Alguém mudou um dia e quer o mesmo daí para a frente. Devolve as mudanças a fazer à semana-tipo, ou nada se esse dia não
 * vinha de lá. `locais` diz a posição que cada local tinha quando se abriu o dia.
 */
export function mudancasDoDia(e: Estado, antes: Dia, agora: Dia, locais: (number | undefined)[]): Mudanca[] {
  const horaDe = new Map(antes.saidas.map((s) => [s.id, s.hora]))
  return regrasDoDia({ ...e, meses: {} }, antes).filter((r) => mesmosLocais(locaisDe(r), antes.locais)).map((r, n) => {
    const horas = agora.saidas.flatMap((s) => { const h = horaDe.get(s.id), k = h === undefined ? -1 : r.horas.indexOf(h); return k >= 0 ? [{ h: s.hora, k: k as number | undefined }] : h === undefined && n === 0 ? [{ h: s.hora, k: undefined }] : [] })
    const nova = { ...structuredClone(r), locais: [...agora.locais], horas: horas.map((x) => x.h) }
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
