import regras from '../../acessos.json'
import { juntarPalavras } from './calendario'
import { deSempre, PUBLICADOR } from './cargos'

/** O que se pode mostrar ou esconder a cada cargo. O que é da própria pessoa não está aqui, porque o vê sempre. */
export type Vista = keyof typeof regras.vistas
export const VISTAS = Object.entries(regras.vistas).map(([v, x]) => ({ v: v as Vista, t: x.nome, frase: x.frase, ajuda: x.ajuda, de: x.de as string[] }))
/** Só os cargos em que alguém mexeu. */
export type Mudadas = Record<string, Vista[]>

const costume = (cargo: string) => VISTAS.filter((x) => x.de.includes(cargo)).map((x) => x.v)
/** O que está ligado neste cargo. */
export const ligadas = (m: Mudadas, cargo: string): Vista[] => m[cargo] ?? costume(cargo)
/** Porque é que quem tem este cargo já vê isto, mesmo que aqui não esteja ligado. */
export function jaVe(m: Mudadas, cargo: string, v: Vista): string | undefined {
  // Quem é ancião, servo, pioneiro ou tem uma responsabilidade é também publicador.
  if (!deSempre(cargo) && ligadas(m, PUBLICADOR).includes(v)) return 'Já vê por ser publicador'
  if (v !== 'grupo') return undefined
  if (cargo === 'superintendente-grupo' || cargo === 'ajudante-grupo') return 'Quem cuida de um grupo vê sempre quem lá está'
  return ligadas(m, cargo).includes('grupos') || !!jaVe(m, cargo, 'grupos') ? 'Já vê, porque vê todos os grupos' : undefined
}
export const ve = (m: Mudadas, cargo: string, v: Vista) => ligadas(m, cargo).includes(v) || !!jaVe(m, cargo, v)

/** Numa linha, o que vê quem tem este cargo. Dos que são também publicadores diz-se só o que veem a mais. */
export function dizerVistas(m: Mudadas, cargo: string): string {
  const l = VISTAS.filter((x) => ve(m, cargo, x.v) && !(x.v === 'grupo' && ve(m, cargo, 'grupos')))
  if (deSempre(cargo)) return l.length ? `Vê ${juntarPalavras(l.map((x) => x.frase))}` : 'Só vê o que é seu'
  const mais = l.filter((x) => !ve(m, PUBLICADOR, x.v))
  return mais.length ? `Vê também ${juntarPalavras(mais.map((x) => x.frase))}` : 'Vê o mesmo que um publicador'
}

/** O que chegou do servidor já vem escolhido por ele. Uma resposta guardada de antes disto não diz nada, e aí mostra-se o que ela traz. */
export const deixaVer = (quem: { ve?: string[] | null } | undefined, ...quais: Vista[]) => !quem?.ve || quais.some((v) => quem.ve!.includes(v))
