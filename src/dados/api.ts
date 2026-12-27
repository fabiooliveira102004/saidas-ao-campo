import type { Contada } from './assistencia'
import type { Acesso, ComoLimpa, Dia, Nomeado } from './tipos'

/** Um pedido que o servidor recusou. A mensagem já vem escrita para a pessoa ler. */
export class ErroDoServidor extends Error { constructor(public estado: number, mensagem: string) { super(mensagem) } }
/** Veio uma página em vez de uma resposta. É o que acontece num endereço que só tem a app, sem servidor. */
export class SemApi extends ErroDoServidor {}
/** Não há rede, ou o servidor está a acordar. */
export class SemRede extends Error {}

const ESPERA = 75_000
let aVerComoOutra = false
/** Quem administra pode ver a app como outra pessoa. O que é dela só se lê, toque-se onde se tocar. */
export const soLer = (sim: boolean) => { aVerComoOutra = sim }

export async function pedir<T>(metodo: 'GET' | 'POST' | 'PUT' | 'DELETE', caminho: string, corpo?: unknown): Promise<T> {
  if (aVerComoOutra && metodo !== 'GET' && caminho.startsWith('/meu/')) throw new ErroDoServidor(409, 'Estás só a ver como fica. Daqui nada é enviado.')
  let r: Response
  try {
    r = await fetch(`./api${caminho}`, {
      method: metodo, credentials: 'same-origin', cache: 'no-store', signal: AbortSignal.timeout(ESPERA),
      headers: { 'X-Saidas': '1', ...(corpo === undefined ? {} : { 'Content-Type': 'application/json' }) },
      body: corpo === undefined ? undefined : JSON.stringify(corpo),
    })
  } catch (x) { throw new SemRede('Sem ligação ao servidor.', { cause: x }) }
  const eJson = r.headers.get('content-type')?.includes('json')
  if (r.status === 502 || r.status === 503 || r.status === 504) throw new SemRede('O servidor está a acordar.')
  if (!eJson) throw new SemApi(r.status, 'O servidor não respondeu como devia.')
  const t = await r.json()
  if (!r.ok) throw new ErroDoServidor(r.status, t?.erro ?? 'O servidor não conseguiu fazer isto.')
  return t as T
}

export interface Sessao {
  ligado: boolean
  google?: string | null
  pedeCodigo?: boolean
  congregacao?: string
  eu?: { pessoa: string; email: string; pode: (Acesso | Nomeado)[]; /** O que o cargo dela deixa ver, além do que é seu. */ ve?: string[] | null; temSenha: boolean }
}
export interface Conta { pessoa: string; email: string; pode: Acesso[]; convite: boolean; ultimaEntrada: string | null }
export interface OMeuGrupo { nome: string; ordem: number; superintendente?: string | null; ajudante?: string | null; sou: boolean; /** Só para quem o pode ver. */ pessoas?: string[] | null }
/** Quem vai à manutenção do salão. Um grupo diz-se pelo lugar que tem na lista. */
interface ManutencaoDoMeu { semana?: string | number | null; nao?: boolean | null; dia?: number | null; hora?: string | null; todos?: boolean | null; grupos: number[]; nota?: string | null }
export interface OMeu {
  pessoa: string
  /** O que o cargo desta pessoa deixa ver. O resto nem vem. */
  ve?: string[] | null
  folha?: unknown
  meses: { chave: string; quando: string; desde?: string | null; dias: Dia[] }[]
  pessoas: { id: string; nome: string; curto?: string | null }[]
  ausencias: { id: string; de: string; ate: string }[]
  respostas: { saida: string; indice: number; pode: boolean; data?: string | null; hora?: string | null }[]
  /** As reuniões publicadas, com os nomes que lá estão. */
  encontros?: ({ data: string; hora: string; local: string } & Record<string, unknown>)[]
  /** O que esta pessoa já respondeu sobre as suas partes. */
  aceites?: { encontro: string; parte: string; lado: number; pode: boolean; data?: string | null }[]
  /** Escalas e turnos em que a pessoa está. */
  tambem?: { data: string; nome: string; onde: string }[]
  /** Os lembretes de que esta pessoa trata, ou de que trata quem tem a responsabilidade dela. */
  lembretes?: unknown[]
  /** Os territórios que esta pessoa tem agora. */
  territorios?: { numero: string; nome: string; etiquetas?: string[] | null; saiu?: string | null }[]
  /** Onde ficam os sítios dos programas publicados. */
  locais?: { id: string; nome: string; mapa?: string | null; /** Quantas. Pedem-se uma a uma e ficam guardadas no aparelho. */ fotos?: number; versao?: number }[]
  /** O grupo desta pessoa e quem o superintende. A ordem dá a cor. */
  grupo?: OMeuGrupo | null
  /** Todos os grupos, com quem lá está. Só chega a quem os pode ver. */
  grupos?: OMeuGrupo[] | null
  /** Quantos estiveram em cada reunião. Só chega a quem a pode ver. */
  assistencia?: Contada[] | null
  /** Com quem se fala sobre cada coisa. */
  falar?: { sobre: string; nomes: string[] }[]
  /** O que a congregação tem marcado. */
  eventos?: unknown[]
  /** Que grupo limpa o salão em cada semana. Um grupo diz-se pelo lugar que tem na lista. */
  limpeza?: { como: ComoLimpa; fazer?: string[] | null; grupos: string[]; meu?: number | null; semanas: Record<string, (number | null)[]>; gerais: { id: string; data: string; hora?: string | null; nota?: string | null; grupos: number[] }[]; manutencao?: (ManutencaoDoMeu & { meses: Record<string, ManutencaoDoMeu> }) | null } | null
  /** O feriado do concelho, MM-DD. */
  concelho?: string | null
}
export interface Trocado { ate: number; acessos: string; tudo: boolean; novos: { tipo: string; id: string; versao: number; dados: unknown }[]; conflitos: string[]; recusados?: string[]; comConta?: string[] | null }
