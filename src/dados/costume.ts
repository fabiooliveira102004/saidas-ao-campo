import { diaSemana, feriado, parteDoDia, somarMeses } from './calendario'
import { quemFoi } from './idas'
import { simples } from './nomes'
import { entra, SAIDAS } from './participa'
import type { Cargo, Dia, DiaSemana, Estado, Parte, Pessoa } from './tipos'

/*
 * O que se aprende com os programas já feitos. Há quem só saia à quinta de tarde e quem nunca saia nesse dia, e ninguém
 * teve de o escrever na ficha. Conta-se quantas vezes cada um dirigiu em cada parte da semana e em cada casa, e compara-se
 * com as que lhe calhavam se todos fossem a todo o lado por igual.
 */

/** Um ano. Apanha as mudanças de verão e esquece o que já não é assim. */
const MESES = 12
/** Com menos do que isto ainda não é um costume. */
const POUCAS_DA_PESSOA = 4, POUCAS_DO_SITIO = 6

export interface Costumes { /** Quantas saídas houve em cada sítio e parte da semana. */ total: Map<string, number>; /** Por pessoa e sítio. */ feitas: Map<string, number>; /** Todas as de cada pessoa. */ pessoa: Map<string, number>; tudo: number; /** Quantas fez quem tem cada nomeação, em todas e nos feriados. */ nomeacao: Map<string, number>; nosFeriados: Map<string, number>; feriados: number }

export const vagaDe = (data: string, hora: string) => `${diaSemana(data)} ${parteDoDia(hora)}`
export const casaDe = (local: string | undefined) => `casa ${simples(local ?? '')}`

/** Ancião, servo ministerial ou nenhuma. */
export const nomeacaoDe = (p: Pessoa, cargos: Cargo[]) => p.cargos.find((c) => cargos.find((x) => x.id === c)?.tipo === 'nomeacao') ?? ''

/** Os meses antes deste. Os feriados contam-se à parte, porque nesses dias vai quem normalmente não pode. */
export function costumes(e: Estado, chave: string): Costumes {
  const c: Costumes = { total: new Map(), feitas: new Map(), pessoa: new Map(), tudo: 0, nomeacao: new Map(), nosFeriados: new Map(), feriados: 0 }, de = somarMeses(chave, -MESES)
  const gente = new Map(e.pessoas.filter((p) => entra(p, SAIDAS)).map((p) => [p.id, nomeacaoDe(p, e.cargos)])), mais = (m: Map<string, number>, k: string) => m.set(k, (m.get(k) ?? 0) + 1)
  for (const m of Object.values(e.meses)) {
    if (m.chave < de || m.chave >= chave) continue
    for (const d of m.dias) {
      if (d.anulado) continue
      const livre = !!feriado(d.data, e.opcoes.feriado)
      for (const s of d.saidas) s.nomes.forEach((marcado, i) => {
        const n = quemFoi(m, s.id, marcado)
        const cargo = n.d && gente.get(n.d)
        if (!n.d || cargo === undefined) return
        if (livre) { c.feriados++; mais(c.nosFeriados, cargo); return }
        c.tudo++
        mais(c.nomeacao, cargo)
        mais(c.pessoa, n.d)
        for (const k of [vagaDe(d.data, s.hora), casaDe(d.locais[i])]) { mais(c.total, k); mais(c.feitas, `${n.d} ${k}`) }
      })
    }
  }
  return c
}

/**
 * Quanto este lugar foge ao costume da pessoa. Zero é o normal ou ainda não se saber, e vai até 3 para quem nunca lá foi.
 * O sítio do costume não ganha nada com isso, senão cada um ficava preso sempre ao mesmo. Numa casa com grupos conta a parte da semana ou a casa, a que lhe for mais familiar,
 * para quem sempre foi àquela casa continuar a ir quando o dia muda.
 */
export function foraDoCostume(c: Costumes, pessoa: string, dia: Dia, hora: string, indice: number, casa: boolean): number {
  const n = c.pessoa.get(pessoa) ?? 0
  if (n < POUCAS_DA_PESSOA) return 0
  const ver = (k: string) => { const t = c.total.get(k) ?? 0; return t < POUCAS_DO_SITIO ? undefined : Math.log2(((t * n) / c.tudo + MEIA) / ((c.feitas.get(`${pessoa} ${k}`) ?? 0) + MEIA)) }
  const l = [ver(vagaDe(dia.data, hora)), casa ? ver(casaDe(dia.locais[indice])) : undefined].filter((x) => x !== undefined)
  return l.length ? Math.max(0, Math.min(3, ...l)) : 0
}
/** Num feriado ninguém tem dia certo, mas vê-se quem é que costuma ir. Se foram sempre anciãos, continua a ser um. */
export function foraDoFeriado(c: Costumes, nomeacao: string): number {
  if (c.feriados < POUCAS_DO_SITIO || !c.tudo) return 0
  return Math.max(0, Math.min(3, Math.log2((c.feriados * (c.nomeacao.get(nomeacao) ?? 0) / c.tudo + MEIA) / ((c.nosFeriados.get(nomeacao) ?? 0) + MEIA))))
}
/** Para uma vez só não pesar tanto como muitas. */
const MEIA = 0.5

export interface Habito { dia: DiaSemana; parte: Parte; vezes: number; /** Na ficha está que não pode nesta altura. */ contra: boolean }
/** Em que alturas da semana a pessoa tem dirigido no último ano, da mais para a menos frequente. */
export function habitosDe(e: Estado, p: Pessoa, hoje: string): Habito[] {
  const c = costumes(e, somarMeses(hoje.slice(0, 7), 1))
  return ([1, 2, 3, 4, 5, 6, 0] as DiaSemana[]).flatMap((dia) => (['manhas', 'tardes'] as const).map((parte) => ({ dia, parte, vezes: c.feitas.get(`${p.id} ${dia} ${parte}`) ?? 0, contra: !p[parte].includes(dia) })))
    .filter((h) => h.vezes).sort((a, b) => b.vezes - a.vezes)
}
