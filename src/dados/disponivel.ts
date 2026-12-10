import { DIAS, DIAS_CURTOS, juntarPalavras, maiuscula, ORDEM_DIAS } from './calendario'
import type { DiaSemana, Estado, Pessoa } from './tipos'

/** As duas partes do dia. São também os nomes dos campos na ficha da pessoa. */
export type Parte = 'manhas' | 'tardes'
export const PARTES: { v: Parte; t: string; de: string }[] = [{ v: 'manhas', t: 'Manhã', de: 'de manhã' }, { v: 'tardes', t: 'Tarde', de: 'de tarde' }]
export const parteDoDia = (hora: string): Parte => (hora < '13:00' ? 'manhas' : 'tardes')
/** "À segunda-feira" e "Ao sábado". */
export const noDia = (d: DiaSemana) => `${d === 0 || d === 6 ? 'Ao' : 'À'} ${DIAS[d]}`

/** Uma casa da grelha, por exemplo segunda-feira de tarde. */
export interface Vaga { dia: DiaSemana; parte: Parte }
export const pode = (p: Pessoa, v: Vaga) => p[v.parte].includes(v.dia)
export const porVaga = (p: Pessoa, v: Vaga, sim: boolean) => { p[v.parte] = ([0, 1, 2, 3, 4, 5, 6] as DiaSemana[]).filter((d) => (d === v.dia ? sim : p[v.parte].includes(d))) }

/** As partes da semana em que há mesmo saídas, pela ordem da semana. São as que interessa perguntar a cada pessoa. */
export function vagasComSaida(e: Estado, hoje: string): Vaga[] {
  const ha = new Set(e.regras.filter((r) => r.ativa && (!r.ate || r.ate >= hoje)).flatMap((r) => r.horas.map((h) => `${r.dia}${parteDoDia(h)}`)))
  return ORDEM_DIAS.flatMap((dia) => PARTES.map(({ v }) => ({ dia, parte: v }))).filter((v) => ha.has(`${v.dia}${v.parte}`))
}

/** Resumo curto para a lista. Vazio quando pode sempre. */
export function quandoPode(p: Pessoa): string {
  const dos = (f: (d: DiaSemana) => boolean) => ORDEM_DIAS.filter(f), m = (d: DiaSemana) => p.manhas.includes(d), t = (d: DiaSemana) => p.tardes.includes(d)
  const todo = dos((d) => m(d) && t(d)), manha = dos((d) => m(d) && !t(d)), tarde = dos((d) => t(d) && !m(d))
  const nomes = (l: DiaSemana[]) => juntarPalavras(l.map((d) => DIAS_CURTOS[d]))
  if (todo.length === 7) return ''
  if (!todo.length && !manha.length && !tarde.length) return 'Sem dias escolhidos'
  if (!todo.length && !tarde.length) return manha.length === 7 ? 'Só de manhã' : `Só ${nomes(manha)} de manhã`
  if (!todo.length && !manha.length) return tarde.length === 7 ? 'Só de tarde' : `Só ${nomes(tarde)} de tarde`
  if (!manha.length && !tarde.length) return `Só ${nomes(todo)}`
  return maiuscula([todo.length && `${nomes(todo)} todo o dia`, manha.length && `${nomes(manha)} de manhã`, tarde.length && `${nomes(tarde)} de tarde`].filter(Boolean).join(', '))
}
