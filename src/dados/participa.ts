import type { Estado, Pessoa } from './tipos'
import { eZoom } from './zoom'

/** Uma coisa em que as pessoas podem entrar. */
export interface Participacao { id: string; nome: string; ajuda: string }

export const SAIDAS = 'saidas', PUBLICO = 'publico', ZOOM = 'zoom'
const FIXAS: Participacao[] = [
  { id: SAIDAS, nome: 'Saídas ao campo', ajuda: 'A app pode escolher para dirigir' },
  { id: PUBLICO, nome: 'Testemunho público', ajuda: 'Aparece primeiro ao escolher quem vai para o expositor' },
]

const DO_ZOOM: Participacao = { id: ZOOM, nome: 'Saída por Zoom', ajuda: 'Só quem tem isto ligado é escolhido para a do Zoom' }

/** As de sempre, a do Zoom se a congregação a tiver, e uma por cada escala criada na app. */
export const participacoes = (e: Estado): Participacao[] => [FIXAS[0], ...(haZoom(e) ? [DO_ZOOM] : []), ...FIXAS.slice(1), ...e.escalas.filter((x) => !x.grupos).map((x) => ({ id: x.id, nome: x.nome || 'Escala sem nome', ajuda: 'A app pode escolher para esta escala' }))]
export const entra = (p: Pessoa, em: string) => p.entra.includes(em)

const haZoom = (e: Pick<Estado, 'regras' | 'pessoas'>) => e.regras.some((r) => r.locais.some(eZoom)) || e.pessoas.some((p) => entra(p, ZOOM))
/** Se a app a pode escolher para alguma saída, nem que seja só para a do Zoom. */
export const dirige = (p: Pessoa) => entra(p, SAIDAS) || entra(p, ZOOM)
/** Se este sítio é o Zoom e já se disse quem o faz. Enquanto não se disser, é de todos, como as outras saídas. */
export const soDeAlguns = (e: Pick<Estado, 'pessoas'>, local: string | undefined) => eZoom(local) && e.pessoas.some((p) => entra(p, ZOOM))
export function alternarEntra(p: Pessoa, em: string) { p.entra = entra(p, em) ? p.entra.filter((x) => x !== em) : [...p.entra, em] }
