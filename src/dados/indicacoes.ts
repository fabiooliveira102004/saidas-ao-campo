import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { pedir } from './api'
import { propor, type Proposta } from './designar'
import { veIndicacoes, nuvemAtual, useNuvem } from './nuvem'
import { papelDoLado } from './papeis'
import { dataDe, nomeEm, postosDe } from './reunioes'
import type { Designacao, Encontro, Estado, Limite } from './tipos'

/**
 * O que os anciãos escrevem só o veem eles e quem administra a app, mas quem faz as designações pode não ser nenhum deles. Nesse caso a app pergunta ao
 * servidor pelos nomes que está prestes a pôr, e ele diz só quais saltar. O que se fica a saber não se guarda no aparelho
 * nem se explica no ecrã. Vive na memória, como limites sem dono, para o algoritmo ser o mesmo para todos.
 */
export interface Pergunta { papel: string; pessoa: string; com?: string }

const VALE = 5 * 60_000
const sabidas = new Map<string, { quando: number; limite?: Limite }>()
let lista: Limite[] = []
const ouvintes = new Set<() => void>()
const chave = (data: string, p: Pergunta) => `${data} ${p.papel} ${p.pessoa} ${p.com ?? ''}`

export const temDePerguntar = (n = nuvemAtual()) => n.ligacao === 'dentro' && !veIndicacoes(n) && !!n.sessao?.eu?.pode.includes('designacoes')
export const comIndicacoes = (e: Estado, l = lista): Estado => (l.length && temDePerguntar() ? { ...e, limites: [...e.limites, ...l] } : e)
export function useIndicacoes(e: Estado): Estado {
  const l = useSyncExternalStore((f) => { ouvintes.add(f); return () => ouvintes.delete(f) }, () => lista)
  return useMemo(() => comIndicacoes(e, l), [e, l])
}

/** Uma pessoa num lugar. Com par são duas perguntas, para se saber se é ela que não serve ou se são os dois juntos. */
export function perguntasDe(parte: Designacao, lado: number, pessoa: string): Pergunta[] {
  const papel = papelDoLado(parte.papel, lado), com = parte.com ? nomeEm(parte, 1 - lado).d : undefined
  return [{ papel, pessoa }, ...(com ? [{ papel, pessoa, com }] : [])]
}
export const perguntasDaReuniao = (x: Encontro): Pergunta[] => postosDe(x).flatMap((p) => (p.nome.d ? perguntasDe(p.parte, p.lado, p.nome.d) : []))
const porSaber = (data: string, l: Pergunta[]) => l.filter((p) => { const s = sabidas.get(chave(data, p)); return !s || Date.now() - s.quando > VALE })

/** Pergunta só o que ainda não sabe, e só se quem está aqui não for ancião. Diz se ficou a saber de mais algum nome a saltar. */
export async function perguntar(data: string, perguntas: Pergunta[]): Promise<boolean> {
  if (!temDePerguntar()) return false
  const nomes = porSaber(data, perguntas)
  if (!nomes.length) return false
  const { saltar } = await pedir<{ saltar: number[] }>('POST', '/designacoes/saltar', { data, nomes }), fora = new Set(saltar), quando = Date.now()
  nomes.forEach((p, i) => {
    // Se já não serve sem par, a segunda resposta não traz nada de novo.
    const so = p.com && sabidas.get(chave(data, { papel: p.papel, pessoa: p.pessoa }))?.limite
    sabidas.set(chave(data, p), { quando, ...(fora.has(i) && !so && { limite: { id: '', pessoa: p.pessoa, ate: data, ...(p.com ? { tipo: 'par', com: p.com } : { tipo: 'papeis', papeis: [p.papel] }) } as Limite }) })
  })
  lista = [...sabidas.values()].flatMap((s) => s.limite ?? [])
  ouvintes.forEach((f) => f())
  return fora.size > 0
}

/** Propõe, pergunta se algum nome é de saltar e volta a propor sem ele. Para quem as vê e sem servidor é só propor. */
export async function proporComIndicacoes(e: Estado, x: Encontro, semente: number): Promise<Proposta> {
  let r = propor(comIndicacoes(e), x, semente)
  for (let i = 0; i < 15 && (await perguntar(dataDe(e, x), perguntasDaReuniao(r.encontro))); i++) r = propor(comIndicacoes(e), x, semente)
  return r
}

/** Pergunta por estes nomes enquanto estão no ecrã. É falso enquanto não houver resposta, para não se mostrar um nome que depois desaparece. */
export function useSaber(e: Estado, x: Encontro | undefined, perguntas: Pergunta[]): boolean {
  const pede = temDePerguntar(useNuvem()), data = x ? dataDe(e, x) : '', falta = pede && x ? porSaber(data, perguntas) : [], qual = falta.map((p) => chave(data, p)).join()
  const [semResposta, setSemResposta] = useState('')
  useEffect(() => {
    if (!qual) return
    let ca = true
    perguntar(data, falta).catch(() => { if (ca) setSemResposta(qual) })
    return () => { ca = false }
  }, [qual]) // eslint-disable-line react-hooks/exhaustive-deps
  return !qual || semResposta === qual
}
