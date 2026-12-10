import type { Estado, Pessoa } from './tipos'

/** Uma coisa em que as pessoas podem entrar. */
export interface Participacao { id: string; nome: string; ajuda: string }

export const SAIDAS = 'saidas', PUBLICO = 'publico'
const FIXAS: Participacao[] = [
  { id: SAIDAS, nome: 'Saídas ao campo', ajuda: 'A app pode escolher para dirigir' },
  { id: PUBLICO, nome: 'Testemunho público', ajuda: 'Aparece primeiro ao escolher quem vai para o expositor' },
]

/** As de sempre e uma por cada escala criada na app. */
export const participacoes = (e: Estado): Participacao[] => [...FIXAS, ...e.escalas.map((x) => ({ id: x.id, nome: x.nome || 'Escala sem nome', ajuda: 'A app pode escolher para esta escala' }))]
export const entra = (p: Pessoa, em: string) => p.entra.includes(em)
export function alternarEntra(p: Pessoa, em: string) { p.entra = entra(p, em) ? p.entra.filter((x) => x !== em) : [...p.entra, em] }
