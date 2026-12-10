import type regras from '../../acessos.json'
import type { Cor } from './cores'

/** 0 = domingo … 6 = sábado, como no Date do JavaScript. */
export type DiaSemana = 0 | 1 | 2 | 3 | 4 | 5 | 6

/** Quem dirige. Ou aponta para a lista (d) ou é texto solto (t). Vazio = por atribuir. */
export interface Nome {
  d?: string
  t?: string
  /** Posto pela distribuição. O que foi escolhido à mão não leva isto e nunca é mexido. */
  a?: 1
}

/**
 * O que uma conta pode fazer. O cargo só serve para sugerir. Quem gere as contas é que decide.
 * Sem nenhum, a pessoa vê os programas publicados e as suas coisas.
 */
export type Acesso = keyof typeof regras.acessos

/** Situação e nomeação só há uma por pessoa. Responsabilidades pode haver várias. */
export type TipoCargo = 'situacao' | 'nomeacao' | 'funcao'
export interface Cargo { id: string; nome: string; tipo: TipoCargo; acesso: Acesso[]; ordem: number; /** Sem ela, a cor é a de costume para este cargo. */ cor?: Cor }

/** Só as datas. O motivo é da vida de cada um e a app não precisa dele. */
export interface Ausencia { id: string; de: string; ate: string }

export interface Pessoa {
  id: string
  nome: string
  /** Como aparece na folha. Vazio = nome inteiro. */
  curto?: string
  cargos: string[]
  /** Grupo de serviço de campo. */
  grupo?: string
  /**
   * Aquilo em que a pessoa entra, por exemplo "saidas". O cargo diz quem a pessoa é, isto diz para o que a app a pode
   * escolher. A lista está em participa.ts.
   */
  entra: string[]
  /** Em pausa continua na lista e não é escolhido. */
  ativo: boolean
  /** Dias da semana em que pode dirigir de manhã, e os dias em que pode de tarde. São listas à parte porque muita gente só pode numa das duas. */
  manhas: DiaSemana[]
  tardes: DiaSemana[]
  /** Máximo de saídas por mês. 0 = sem limite. */
  maxMes: number
  ausencias: Ausencia[]
}

export interface Regra {
  id: string
  dia: DiaSemana
  horas: string[]
  locais: string[]
  /** Ocorrências no mês. Vazio = todas. 1 a 5, e -1 para a última. */
  ocorrencias: number[]
  /** Meses em que vale, 1 a 12. Vazio = todo o ano. */
  meses: number[]
  ativa: boolean
  /** Primeiro e último dia em que vale. Quando uma casa ou uma hora muda, a de antes acaba e começa outra, e o que passou fica como foi. */
  de?: string
  ate?: string
}

export interface Saida { id: string; hora: string; nomes: Nome[] }

export interface Dia {
  id: string
  /** AAAA-MM-DD */
  data: string
  locais: string[]
  saidas: Saida[]
  nota?: string
  anulado?: { motivo: string }
}

export interface Mes {
  chave: string
  dias: Dia[]
  /** Como estava quando foi publicado. É isto que os outros veem, e não o rascunho. */
  publicado?: { quando: string; dias: Dia[]; /** A primeira vez, se depois disso houve mudanças publicadas. */ desde?: string }
}

/** Grupo de serviço de campo. O responsável é o superintendente do grupo. O ajudante só se houver. */
export interface Grupo { id: string; nome: string; responsavel?: string; ajudante?: string }
/** Visita do superintendente de serviço a um grupo. */
export interface Visita { id: string; grupo: string; data: string; feita: boolean }

export interface Entrega { id: string; quem: Nome; saiu: string; voltou?: string }
export interface Territorio { id: string; numero: string; nome: string; entregas: Entrega[] }

/** Testemunho público, com expositor. */
export interface Turno { id: string; data: string; de: string; ate: string; local: string; nomes: Nome[] }

/** Um lembrete. Ou tem uma data certa ou repete-se num dia do mês. */
export interface Tarefa {
  id: string
  titulo: string
  data?: string
  dia?: number
  /** Meses em que se repete, 1 a 12. Vazio = todos. */
  meses: number[]
  /** Meses em que já está feita. */
  feitas: string[]
}

/**
 * Uma escala que se repete, como o som ou os indicadores. Cada uma é também uma coisa em que as pessoas entram, e só
 * quem entra nela é escolhido.
 */
export interface Escala {
  id: string
  nome: string
  /** Um por cada pessoa que faz falta, por exemplo Mesa e Microfones. */
  lugares: string[]
  dias: DiaSemana[]
  /** Quem está em cada data, pela ordem dos lugares. */
  feita: Record<string, Nome[]>
}

/** O que cada um respondeu sobre as suas saídas. */
export interface Resposta { id: string; mes: string; saida: string; indice: number; pessoa: string; pode: boolean; /** O dia e a hora que a pessoa viu quando respondeu. */ data?: string; hora?: string }

export interface Opcoes {
  /** Feriado do concelho, MM-DD. */
  feriado?: string
}

export type Modelo = 'classico' | 'semanas' | 'lista'

export interface ConfigFolha {
  modelo: Modelo
  papel: 'a4' | 'letter'
  letra: 'serif' | 'sans'
  titulo: string
  cabDia: string
  cabLocal: string
  cor: string
  corDia: string
  maiusculas: boolean
  tamanho: number
  alturaLinha: number
  linhas: number
  faixas: boolean
  linhaVazia: boolean
  icone: 'conversa' | 'proprio' | 'nenhum'
  imagem?: string
  rodape: string
  mostrarAnulados: boolean
  textoPorAtribuir: string
}

export interface Estado {
  versao: 2
  pessoas: Pessoa[]
  cargos: Cargo[]
  regras: Regra[]
  meses: Record<string, Mes>
  folha: ConfigFolha
  opcoes: Opcoes
  grupos: Grupo[]
  visitas: Visita[]
  territorios: Territorio[]
  turnos: Turno[]
  tarefas: Tarefa[]
  escalas: Escala[]
  respostas: Resposta[]
  ultimaCopia?: string
}
