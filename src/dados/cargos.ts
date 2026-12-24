import regras from '../../acessos.json'
import { corNumero, type Cor } from './cores'
import type { Acesso, Cargo, Estado, Pessoa, TipoCargo } from './tipos'

/** O que se pode dar a uma conta. Vem de acessos.json, que o servidor também lê. */
export const ACESSOS = Object.entries(regras.acessos).map(([v, a]) => ({ v: v as Acesso, t: a.nome, ajuda: a.ajuda }))
export const TODOS_ACESSOS = ACESSOS.map((a) => a.v)

export const TIPOS_CARGO: { v: TipoCargo; t: string; ajuda: string }[] = [
  { v: 'situacao', t: 'Serviço de campo', ajuda: 'Uma por pessoa' },
  { v: 'nomeacao', t: 'Nomeação', ajuda: 'Uma por pessoa, ou nenhuma' },
  { v: 'funcao', t: 'Responsabilidades', ajuda: 'As que a pessoa tiver' },
]

const lista = (tipo: TipoCargo, ...nomes: [string, string, Acesso[]?][]): Omit<Cargo, 'ordem'>[] => nomes.map(([id, nome, acesso = []]) => ({ id, nome, tipo, acesso }))

/** Os mais comuns. Dá para mudar o nome, tirar e juntar outros. */
export const cargosPadrao = (): Cargo[] => [
  ...lista('situacao', ['publicador', 'Publicador'], ['nao-batizado', 'Publicador não batizado'], ['pioneiro-auxiliar', 'Pioneiro auxiliar'], ['pioneiro-regular', 'Pioneiro regular'], ['pioneiro-especial', 'Pioneiro especial']),
  ...lista('nomeacao', ['anciao', 'Ancião'], ['servo', 'Servo ministerial']),
  ...lista('funcao',
    ['superintendente-servico', 'Superintendente de serviço', TODOS_ACESSOS], ['coordenador', 'Coordenador do corpo de anciãos', ['designacoes']], ['secretario', 'Secretário', ['pessoas']],
    ['superintendente-grupo', 'Superintendente de grupo'], ['ajudante-grupo', 'Ajudante de grupo'],
    ['vida-ministerio', 'Superintendente da reunião Vida e Ministério', ['designacoes']], ['designacoes', 'Responsável pelas designações', ['designacoes']], ['sentinela', 'Dirigente do estudo de A Sentinela'],
    ['territorios', 'Encarregado dos territórios', ['territorios']], ['testemunho-publico', 'Encarregado do testemunho público', ['servico']],
    ['limpeza', 'Encarregado da limpeza', ['escalas']],
    ['publicacoes', 'Encarregado das publicações'], ['contas', 'Servo das contas'], ['som', 'Som e vídeo'], ['indicador', 'Indicador'], ['microfones', 'Microfones'], ['palco', 'Palco']),
].map((c, i) => ({ ...c, ordem: i }))

/**
 * Toda a gente é publicador, ou publicador não batizado. Não se escreve nem se escolhe quem é publicador. É quem não estiver
 * marcado como não batizado, e quem é ancião, servo ou pioneiro é sempre batizado, diga a ficha o que disser.
 */
export const PUBLICADOR = 'publicador', NAO_BATIZADO = 'nao-batizado', PIONEIROS = ['pioneiro-auxiliar', 'pioneiro-regular', 'pioneiro-especial']
const SO_BATIZADOS = ['anciao', 'servo', ...PIONEIROS]
export const eNaoBatizado = (p: Pessoa) => p.cargos.includes(NAO_BATIZADO) && !p.cargos.some((c) => SO_BATIZADOS.includes(c))
export const deTodos = (id: string) => id === PUBLICADOR || id === NAO_BATIZADO
export const temCargo = (p: Pessoa, id: string) => (id === PUBLICADOR ? !eNaoBatizado(p) : id === NAO_BATIZADO ? eNaoBatizado(p) : p.cargos.includes(id))
/** Estes dois existem sempre, mesmo que alguém os tenha tirado da lista antes de isto ser assim. */
export const comPublicadores = (cargos: Cargo[]): Cargo[] => { const faltam = [PUBLICADOR, NAO_BATIZADO].filter((id) => !cargos.some((c) => c.id === id)); return faltam.length ? [...cargosPadrao().filter((c) => faltam.includes(c.id)), ...cargos] : cargos }

/** Um cargo dos de sempre. Se esta congregação ainda não o tiver na lista, junta-o. */
export function terCargo(e: Estado, id: string): Cargo {
  const tem = e.cargos.find((c) => c.id === id)
  if (tem) return tem
  const novo = { ...cargosPadrao().find((c) => c.id === id)!, ordem: Math.max(0, ...e.cargos.map((c) => c.ordem)) + 1 }
  e.cargos.push(novo)
  return novo
}

const COR_DE_COSTUME: Record<string, Cor> = {
  anciao: 'roxo', servo: 'azul', publicador: 'verde', 'nao-batizado': 'amarelo', 'pioneiro-auxiliar': 'turquesa', 'pioneiro-regular': 'laranja', 'pioneiro-especial': 'vermelho',
  'superintendente-servico': 'indigo', coordenador: 'roxo', secretario: 'rosa', 'superintendente-grupo': 'laranja', 'ajudante-grupo': 'amarelo',
  som: 'indigo', palco: 'roxo', microfones: 'turquesa', indicador: 'laranja',
}
/** A cor escolhida, a de costume, ou uma ao calhas mas sempre a mesma. */
export const corDoCargo = (c: Cargo): Cor => c.cor ?? COR_DE_COSTUME[c.id] ?? corNumero(c.ordem)

/** As responsabilidades são muitas. Arrumadas por assunto encontram-se mais depressa. O que alguém criar vai para Outras. */
const ASSUNTOS: { t: string; ids: string[] }[] = [
  { t: 'Corpo de anciãos', ids: ['coordenador', 'secretario', 'superintendente-servico'] },
  { t: 'Grupos de serviço', ids: ['superintendente-grupo', 'ajudante-grupo'] },
  { t: 'Reuniões', ids: ['vida-ministerio', 'designacoes', 'sentinela', 'som', 'palco', 'microfones', 'indicador'] },
  { t: 'Territórios, publicações e salão', ids: ['territorios', 'testemunho-publico', 'publicacoes', 'contas', 'limpeza'] },
]
export function porAssunto(cargos: Cargo[]): { t: string; cargos: Cargo[] }[] {
  const l = ordenarCargos(cargos), com = ASSUNTOS.map((a) => ({ t: a.t, cargos: l.filter((c) => a.ids.includes(c.id)) })), outras = l.filter((c) => !ASSUNTOS.some((a) => a.ids.includes(c.id)))
  return [...com, { t: 'Outras', cargos: outras }].filter((a) => a.cargos.length)
}

const PLURAL: Record<string, string> = { anciao: 'Anciãos', servo: 'Servos ministeriais', publicador: 'Publicadores', 'nao-batizado': 'Publicadores não batizados', 'pioneiro-auxiliar': 'Pioneiros auxiliares', 'pioneiro-regular': 'Pioneiros regulares', 'pioneiro-especial': 'Pioneiros especiais' }
/** O título de uma lista de pessoas com este cargo. Se lhe mudaram o nome, fica o nome que escolheram. */
export const pluralDoCargo = (c: Cargo) => (cargosPadrao().some((p) => p.id === c.id && p.nome === c.nome) ? PLURAL[c.id] : undefined) ?? c.nome
/** O cargo por que se conhece a pessoa. A nomeação, ou ser pioneiro, e só se não houver mais nada é que é publicador. */
export const cargoPrincipal = (p: Pessoa, cargos: Cargo[]) => { const l = cargosDe(p, cargos).filter((c) => c.tipo !== 'funcao'); return l.find((c) => !deTodos(c.id)) ?? l[0] }

const ORDEM_TIPO: Record<TipoCargo, number> = { nomeacao: 0, situacao: 1, funcao: 2 }
export const ordenarCargos = (l: Cargo[]) => [...l].sort((a, b) => ORDEM_TIPO[a.tipo] - ORDEM_TIPO[b.tipo] || a.ordem - b.ordem || a.nome.localeCompare(b.nome, 'pt'))
export const cargosDe = (p: Pessoa, cargos: Cargo[]) => ordenarCargos(comPublicadores(cargos).filter((c) => temCargo(p, c.id)))
/** Para escrever numa linha. De um ancião ou de um pioneiro já se sabe que é publicador. */
export const cargosADizer = (p: Pessoa, cargos: Cargo[]) => { const l = cargosDe(p, cargos); return l.some((c) => c.tipo !== 'funcao' && !deTodos(c.id)) ? l.filter((c) => c.id !== PUBLICADOR) : l }

/** O que os cargos da pessoa sugerem. Nunca é dado sozinho, aparece já marcado para quem cria a conta confirmar. */
export const acessoSugerido = (p: Pessoa, cargos: Cargo[]): Acesso[] => {
  const s = new Set(cargosDe(p, cargos).flatMap((c) => c.acesso))
  return TODOS_ACESSOS.filter((a) => s.has(a))
}

export function alternarCargo(p: Pessoa, cargo: Cargo, cargos: Cargo[]) {
  const tipo = (id: string) => cargos.find((x) => x.id === id)?.tipo
  if (deTodos(cargo.id)) {
    // Um não batizado não tem nomeação nem é pioneiro. Tirar-lhe isto é o mesmo que dizer que é publicador.
    const fica = cargo.id === NAO_BATIZADO && !eNaoBatizado(p)
    p.cargos = p.cargos.filter((c) => !deTodos(c) && !(fica && (tipo(c) === 'nomeacao' || tipo(c) === 'situacao')))
    if (fica) p.cargos.push(NAO_BATIZADO)
    return
  }
  if (p.cargos.includes(cargo.id)) { p.cargos = p.cargos.filter((c) => c !== cargo.id); return }
  // Quem passa a ter uma nomeação ou a ser pioneiro fica logo publicador.
  const outros = cargo.tipo === 'funcao' ? p.cargos : p.cargos.filter((c) => !deTodos(c) && tipo(c) !== cargo.tipo)
  p.cargos = [...outros, cargo.id]
}

export const tirarCargo = (e: Estado, id: string) => {
  if (deTodos(id)) return
  e.cargos = e.cargos.filter((c) => c.id !== id)
  for (const p of e.pessoas) p.cargos = p.cargos.filter((c) => c !== id)
  for (const t of e.tarefas) if (t.cargo === id) delete t.cargo
}
