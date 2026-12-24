import { somarDias } from './calendario'
import { verificarReuniao, type Proposta } from './designar'
import { vazio } from './distribuir'
import { papelDe } from './papeis'
import { encontroDe, encontroNovo, idEncontro, porqueNaoReune, postosDe, quandoReune, semanaDe, type PorTratar, type Quando } from './reunioes'
import type { Encontro, Estado, TipoReuniao } from './tipos'

/*
 * Fazer o programa de várias semanas de uma vez. As instruções da reunião do meio da semana pedem as partes dadas pelo menos
 * três semanas antes, e isso só se consegue se o programa não for feito em cima da hora.
 */

/** Com quantos dias de avanço cada pessoa deve saber da sua parte. */
export const AVANCO = 21
export const QUANTAS = [4, 8, 12]

export type ComoEsta = 'falta' | 'incompleta' | 'pronta' | 'publicada'
export interface UmaReuniao {
  id: string; semana: string; tipo: TipoReuniao; quando: Quando; como: ComoEsta; encontro?: Encontro
  /** Quantos lugares vazios há que a app sabe preencher. */
  faltam: number
  /** Falta um nome que só se escolhe à mão, como o do orador. Não impede de publicar o resto. */
  semOrador: boolean
}
export interface UmaSemana { semana: string; reunioes: UmaReuniao[]; /** Porque é que falta alguma, por exemplo um congresso. */ semReuniao?: string }

/** As semanas que vêm, com o que já está feito em cada reunião. As que já passaram ficam de fora. */
export function semanasSeguintes(e: Estado, hoje: string, quantas: number): UmaSemana[] {
  const l: UmaSemana[] = []
  for (let semana = semanaDe(hoje), i = 0; l.length < quantas && i < quantas + 1; semana = somarDias(semana, 7), i++) {
    const reunioes: UmaReuniao[] = []
    let semReuniao: string | undefined, passou = false
    for (const tipo of ['meio', 'fim'] as const) {
      const x = encontroDe(e, semana, tipo), quando = x?.publicado ?? quandoReune(e, semana, tipo)
      if (!quando) { semReuniao ??= porqueNaoReune(e, semana, tipo); continue }
      if (quando.data < hoje) { passou = true; continue }
      const vagos = x ? postosDe(x).filter((p) => vazio(p.nome)) : [], faltam = vagos.filter((p) => p.lado || !papelDe(p.parte.papel).aMao).length
      reunioes.push({ id: idEncontro(semana, tipo), semana, tipo, quando, faltam, semOrador: vagos.length > faltam, encontro: x, como: !x ? 'falta' : x.publicado ? 'publicada' : faltam ? 'incompleta' : 'pronta' })
    }
    if (reunioes.length || (semReuniao && !passou)) l.push({ semana, reunioes, ...(semReuniao && { semReuniao }) })
  }
  return l
}
/** Se a app ainda pode pôr nomes nesta. */
export const daParaPropor = (r: UmaReuniao) => r.como === 'falta' || r.como === 'incompleta'

/**
 * Propõe uma a seguir à outra, por ordem, para cada uma já contar com as de trás. Só junta, não troca nenhum nome que já lá
 * estivesse. Quem chama é que guarda tudo de uma vez, para se poder desfazer de uma vez.
 */
export async function proporVarias(e: Estado, quais: Pick<UmaReuniao, 'semana' | 'tipo'>[], propor: (e: Estado, x: Encontro) => Proposta | Promise<Proposta>, feita?: (n: number) => void): Promise<Proposta[]> {
  const est = { ...e, encontros: [...e.encontros] }, l: Proposta[] = []
  for (const { semana, tipo } of [...quais].sort((a, b) => a.semana.localeCompare(b.semana) || Number(a.tipo === 'fim') - Number(b.tipo === 'fim'))) {
    const r = await propor(est, encontroDe(est, semana, tipo) ?? encontroNovo(est, semana, tipo))
    est.encontros = [...est.encontros.filter((x) => x.id !== r.encontro.id), r.encontro]
    l.push(r); feita?.(l.length)
  }
  return l
}
/** As que se podem publicar já, sem lugares vazios e sem nada a ver. */
export const prontasAPublicar = (e: Estado, l: UmaSemana[]): UmaReuniao[] =>
  l.flatMap((s) => s.reunioes).filter((r) => r.como === 'pronta' && !!r.encontro && !verificarReuniao(e, r.encontro).some((a) => a.nivel === 'erro'))

/**
 * As reuniões das próximas três semanas de que ninguém sabe ainda, numa linha só para o Início. Esta semana e a que vem já têm
 * as suas linhas, por isso contam só as seguintes.
 */
export function semAvanco(e: Estado, hoje: string): PorTratar[] {
  if (!e.encontros.length) return []
  const depois = somarDias(semanaDe(hoje), 14), ate = somarDias(hoje, AVANCO)
  const l = semanasSeguintes(e, hoje, 5).flatMap((s) => s.reunioes).filter((r) => r.semana >= depois && r.quando.data <= ate && r.como !== 'publicada')
  if (!l.length) return []
  const publicar = l.every((r) => r.como === 'pronta')
  return [{ semana: l[0].semana, tipo: l[0].tipo, varias: true, texto: `${l.length === 1 ? '1 reunião' : `${l.length} reuniões`} por ${publicar ? 'publicar' : 'fazer'}`, ajuda: 'Faltam menos de três semanas, e cada um precisa de tempo para preparar a sua parte' }]
}
