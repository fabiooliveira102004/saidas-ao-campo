import regras from '../../acessos.json'
import { escolhivel } from './cargos'
import type { Pessoa, TipoReuniao } from './tipos'

export type Seccao = 'abertura' | 'tesouros' | 'ministerio' | 'vida' | 'publico' | 'sentinela' | 'fecho' | 'equipa'
export const SECCOES: { v: Seccao; t: string; de?: TipoReuniao }[] = [
  { v: 'abertura', t: '' },
  { v: 'tesouros', t: 'Tesouros da Palavra de Deus', de: 'meio' },
  { v: 'ministerio', t: 'Empenhe-se no Ministério', de: 'meio' },
  { v: 'vida', t: 'Viver como Cristãos', de: 'meio' },
  { v: 'publico', t: 'Discurso público', de: 'fim' },
  { v: 'sentinela', t: 'Estudo de A Sentinela', de: 'fim' },
  { v: 'fecho', t: '' },
  { v: 'equipa', t: 'Som, vídeo e indicadores' },
]

/**
 * Quem costuma fazer uma parte. Os irmãos e as irmãs são os publicadores, sem os anciãos nem os servos. O som, o vídeo e os
 * indicadores são só de quem tiver esse cargo. Muda-se pessoa a pessoa, na ficha de cada uma.
 */
type Quem = 'anciaos' | 'nomeados' | 'irmaos' | 'irmas' | 'cargo'
export interface Papel {
  v: string
  t: string
  seccao: Seccao
  de?: TipoReuniao
  quem: Quem
  /** O cargo de quem a faz, quando não vem de ser ancião ou servo. */
  cargo?: string
  /** O segundo nome. Um ajudante é do mesmo sexo, e um leitor é um papel à parte, que está em acessos.json. */
  par?: string
  /** Trabalho de equipa. Evita-se juntar com uma parte no palco, mas pode acontecer. */
  equipa?: true
  /** A app não escolhe, porque muitas vezes vem alguém de fora. */
  aMao?: true
  /** É do superintendente de circuito. Aparece só na semana da visita e nunca na ficha de ninguém. */
  visita?: true
  minutos?: number
}
export const PAPEIS: Papel[] = [
  { v: 'presidente-meio', t: 'Presidente', seccao: 'abertura', de: 'meio', quem: 'anciaos' },
  { v: 'presidente-fim', t: 'Presidente', seccao: 'abertura', de: 'fim', quem: 'anciaos' },
  { v: 'oracao-inicial', t: 'Oração inicial', seccao: 'abertura', quem: 'anciaos' },
  { v: 'tesouros', t: 'Discurso dos Tesouros', seccao: 'tesouros', de: 'meio', quem: 'nomeados', minutos: 10 },
  { v: 'perolas', t: 'Pérolas espirituais', seccao: 'tesouros', de: 'meio', quem: 'nomeados', minutos: 10 },
  { v: 'leitura', t: 'Leitura da Bíblia', seccao: 'tesouros', de: 'meio', quem: 'irmaos', minutos: 4 },
  { v: 'demonstracao', t: 'Demonstração', seccao: 'ministerio', de: 'meio', quem: 'irmas', par: 'Ajudante', minutos: 4 },
  { v: 'discurso-ministerio', t: 'Discurso no Ministério', seccao: 'ministerio', de: 'meio', quem: 'irmaos', minutos: 5 },
  { v: 'debate', t: 'O que diria?', seccao: 'ministerio', de: 'meio', quem: 'nomeados', minutos: 5 },
  { v: 'vida', t: 'Parte de Viver como Cristãos', seccao: 'vida', de: 'meio', quem: 'anciaos', minutos: 15 },
  { v: 'estudo', t: 'Estudo bíblico de congregação', seccao: 'vida', de: 'meio', quem: 'anciaos', par: 'Leitor', minutos: 30 },
  { v: 'leitor-estudo', t: 'Leitor do estudo bíblico', seccao: 'vida', de: 'meio', quem: 'nomeados' },
  { v: 'discurso-servico', t: 'Discurso de serviço', seccao: 'vida', de: 'meio', quem: 'anciaos', aMao: true, visita: true, minutos: 30 },
  { v: 'discurso-publico', t: 'Discurso público', seccao: 'publico', de: 'fim', quem: 'nomeados', aMao: true, minutos: 30 },
  { v: 'sentinela', t: 'Dirigente de A Sentinela', seccao: 'sentinela', de: 'fim', quem: 'anciaos', par: 'Leitor', minutos: 60 },
  { v: 'leitor-sentinela', t: 'Leitor de A Sentinela', seccao: 'sentinela', de: 'fim', quem: 'nomeados' },
  { v: 'discurso-final', t: 'Discurso final', seccao: 'sentinela', de: 'fim', quem: 'anciaos', aMao: true, visita: true, minutos: 30 },
  { v: 'oracao-final', t: 'Oração final', seccao: 'fecho', quem: 'anciaos' },
  { v: 'audio', t: 'Áudio', seccao: 'equipa', quem: 'cargo', cargo: 'som', equipa: true },
  { v: 'video', t: 'Vídeo', seccao: 'equipa', quem: 'cargo', cargo: 'som', equipa: true },
  { v: 'palco', t: 'Palco', seccao: 'equipa', quem: 'cargo', cargo: 'palco', equipa: true },
  { v: 'microfone', t: 'Microfones', seccao: 'equipa', quem: 'cargo', cargo: 'microfones', equipa: true },
  { v: 'indicador', t: 'Indicador', seccao: 'equipa', quem: 'cargo', cargo: 'indicador', equipa: true },
]
/** As que são de alguém da congregação. */
export const DA_CONGREGACAO = PAPEIS.filter((p) => !p.visita)
/** As partes arrumadas por reunião e, dentro de cada uma, pelas secções do programa. As orações e a equipa são iguais nas duas. */
export function porReuniao(partes: Papel[]): { de: TipoReuniao | 'ambas'; seccoes: { v: Seccao; t: string; partes: Papel[] }[] }[] {
  return (['meio', 'fim', 'ambas'] as const).map((de) => ({
    de,
    seccoes: SECCOES.map((s) => ({ v: s.v, t: s.t, partes: partes.filter((p) => p.seccao === s.v && (p.de ?? 'ambas') === de) })).filter((s) => s.partes.length)
      // A oração inicial e a final não têm secção no programa. Aqui ficam juntas.
      .reduce<{ v: Seccao; t: string; partes: Papel[] }[]>((l, s) => { const u = l.at(-1); if (u && !u.t && !s.t) u.partes.push(...s.partes); else l.push(s); return l }, []),
  })).filter((b) => b.seccoes.length)
}
const POR_ID = new Map(PAPEIS.map((p) => [p.v, p]))
export const papelDe = (v: string): Papel => POR_ID.get(v) ?? { v, t: 'Outra parte', seccao: 'vida', quem: 'anciaos' }
const SEGUNDOS: Record<string, string | undefined> = regras.partes.segundos
/** O papel de cada lado de uma parte. O ajudante conta como a própria parte, o leitor não. */
export const papelDoLado = (papel: string, lado: number) => (lado === 1 && SEGUNDOS[papel]) || papel
/** Só há ajudante, do mesmo sexo, nas demonstrações. */
export const eAjudante = (papel: string, lado: number) => lado === 1 && !SEGUNDOS[papel]

/** Os cargos de quem está no som, no palco, nos microfones e à porta, pela ordem em que se veem no programa. */
export const DA_EQUIPA = [...new Set(PAPEIS.flatMap((p) => p.cargo ?? []))]

const ANCIAO = 'anciao', SERVO = 'servo', DIRIGENTE = 'sentinela'
export const eIrmao = (p: Pessoa) => p.sexo === 'h' || p.cargos.includes(ANCIAO) || p.cargos.includes(SERVO)
/** Irmão ou irmã, se já se sabe. Quem é ancião ou servo não precisa de o dizer. */
export const sexoDe = (p: Pessoa) => (eIrmao(p) ? 'h' as const : p.sexo)

/** Pelo cargo, sem contar com o que está escrito na ficha. `haDirigente` diz se há quem tenha a responsabilidade de A Sentinela. */
export function costumaFazer(p: Pessoa, papel: string, haDirigente = false): boolean {
  if (papel === 'sentinela' && haDirigente) return p.cargos.includes(DIRIGENTE)
  const { quem, cargo } = papelDe(papel), anciao = p.cargos.includes(ANCIAO), nomeado = anciao || p.cargos.includes(SERVO)
  if (cargo) return p.cargos.includes(cargo)
  if (quem === 'anciaos') return anciao
  if (quem === 'nomeados') return nomeado
  return !nomeado && sexoDe(p) === (quem === 'irmas' ? 'm' : 'h')
}
/** Falta dizer se é irmão ou irmã, e esta parte depende disso. */
export const porDizerSexo = (p: Pessoa, papel: string) => ['irmaos', 'irmas'].includes(papelDe(papel).quem) && !sexoDe(p)
export const podeFazer = (p: Pessoa, papel: string, haDirigente = false) => p.faz?.[papel] ?? costumaFazer(p, papel, haDirigente)
export const haDirigente = (pessoas: Pessoa[]) => pessoas.some((p) => escolhivel(p) && p.cargos.includes(DIRIGENTE))
/** De quem fica inativo sai o que lhe tinham dado a mais. O que não faz continua escrito, para se saber se voltar. */
export function deixarPartes(p: Pessoa) {
  const fica = Object.entries(p.faz ?? {}).filter(([v, sim]) => !sim && !papelDe(v).cargo)
  if (fica.length) p.faz = Object.fromEntries(fica); else delete p.faz
}
/** Liga ou desliga uma parte. Só se guarda o que é diferente do que o cargo já diz. */
export function porFaz(p: Pessoa, papel: string, sim: boolean, dirigente = false) {
  const { [papel]: _, ...resto } = p.faz ?? {}
  p.faz = sim === costumaFazer(p, papel, dirigente) ? resto : { ...resto, [papel]: sim }
  if (!Object.keys(p.faz).length) delete p.faz
}
