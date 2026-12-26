import type regras from '../../acessos.json'
import type { Cor } from './cores'

/** 0 = domingo … 6 = sábado, como no Date do JavaScript. */
export type DiaSemana = 0 | 1 | 2 | 3 | 4 | 5 | 6
/** As duas partes do dia. São também os nomes dos campos na ficha da pessoa. */
export type Parte = 'manhas' | 'tardes'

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
/** Um poder que não se dá. O servidor vê na ficha se a pessoa é anciã. */
export type Nomeado = keyof typeof regras.nomeados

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
  /** Opcional. Nunca sai no PDF nem chega a quem só vê o programa. */
  telefone?: string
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
  /** Pode nas saídas dos feriados, mesmo que calhem num dia em que costuma não poder. */
  feriados: boolean
  ausencias: Ausencia[]
  /** Irmão ou irmã. Nas reuniões há partes só de irmãos, e os pares são do mesmo. */
  sexo?: Sexo
  /** O que faz ou não faz nas reuniões, quando não é o que o cargo já diz. */
  faz?: Record<string, boolean>
  /**
   * `false` não é casado. Com `d` é casado com alguém da lista, com `t` é com alguém de fora, e o texto fica
   * vazio se não se souber o nome. Sem um nem outro é casado e ainda não se disse com quem. Sem nada, está por dizer. Muda-se em casamento.ts, para ficar igual na ficha dos dois.
   */
  casado?: false | Nome
}
export type Sexo = 'h' | 'm'

/** Aquilo que vale só entre duas datas. Quando muda, a versão de antes acaba e começa outra, e o que passou fica como foi. */
export interface Datado {
  id: string
  /** Primeiro e último dia em que vale. */
  de?: string
  ate?: string
}

export interface Regra extends Datado {
  dia: DiaSemana
  horas: string[]
  locais: string[]
  /** Os grupos que saem de cada local, pela ordem dos locais. Sem nenhum, a saída é de todos. */
  grupos?: string[][]
  /** Ocorrências no mês. Vazio = todas. 1 a 5, e -1 para a última. */
  ocorrencias: number[]
  /** Meses em que vale, 1 a 12. Vazio = todo o ano. */
  meses: number[]
  ativa: boolean
}

/** A reunião de meio da semana e a do fim de semana. */
export type TipoReuniao = 'meio' | 'fim'
export interface Reuniao extends Datado { tipo: TipoReuniao; dia: DiaSemana; hora: string; local: string }

/** As saídas dos feriados. São de toda a congregação e não dependem do dia da semana. */
export interface SaidaFeriados extends Datado {
  horas: string[]
  local: string
  /** Feriados em que não há saída nenhuma. Os nomes vêm de feriadosDoAno. */
  fora: string[]
  /** Nesses dias só há esta, e as do costume ficam de lado. */
  so: boolean
}

/** Uns tempos sem saída numa parte da semana, por exemplo o sábado à tarde em julho e agosto, por causa do calor. */
export interface Pausa { id: string; dia: DiaSemana; parte: Parte; de: string; ate: string }

/** O que a congregação tem marcado e que mexe com as saídas ou com as reuniões, por exemplo uma assembleia. */
export type TipoEvento = 'assembleia' | 'congresso' | 'celebracao' | 'campanha' | 'visita' | 'especial' | 'outro'
export interface Evento {
  id: string
  tipo: TipoEvento
  nome: string
  /** Primeiro e último dia. São iguais quando é um dia só. */
  de: string
  ate: string
  hora?: string
  local?: string
  /** Uma linha por baixo do nome, por exemplo quem vem. */
  nota?: string
  /** Nesses dias não há saída nenhuma. */
  semSaida: boolean
  /** O que acontece às reuniões dessa semana. "nao" é que não há, e uma data é o dia para onde passa. */
  reunioes?: Partial<Record<TipoReuniao, string>>
  /** Quantos dias antes é que se começa a lembrar. */
  avisar?: number
  /** Já está tudo tratado, e não se lembra mais. */
  pronto?: boolean
}

/** Um sítio de onde se sai. O nome é o que está nas saídas, e aqui guarda-se onde fica. */
export interface Local { id: string; nome: string; /** Endereço do mapa, sempre https. */ mapa?: string; /** Imagens pequenas, já dentro do registo. */ fotos?: string[] }

export interface Saida { id: string; hora: string; nomes: Nome[] }

export interface Dia {
  id: string
  /** AAAA-MM-DD */
  data: string
  locais: string[]
  saidas: Saida[]
  nota?: string
  anulado?: { motivo: string; /** O motivo que alguém já tinha escrito antes de o evento ou o feriado tirar a saída. Volta se ele sair. */ antes?: string }
}

/** O que aconteceu mesmo numa saída. O programa fica como foi entregue, e isto diz se quem estava marcado foi. */
export interface Ida {
  id: string
  saida: string
  /** Quem estava marcado quando se disse isto. */
  era: Nome
  foi: boolean
  /** Quem foi em vez dele. Sem ninguém aqui nem em baixo, ainda falta dizer. */
  quem?: Nome
  /** Não foi ninguém no lugar dele. */
  ninguem?: true
}

export interface Mes {
  chave: string
  dias: Dia[]
  /** Quem foi mesmo a cada saída. Só interessa a quem faz o programa, e nunca vai na versão publicada. */
  foram?: Ida[]
  /** Quem a proposta deste mês deixa de fora. À mão pode-se escolher na mesma. */
  evitar?: string[]
  /** Como estava quando foi publicado. É isto que os outros veem, e não o rascunho. */
  publicado?: { quando: string; dias: Dia[]; /** A primeira vez, se depois disso houve mudanças publicadas. */ desde?: string }
}

/** Grupo de serviço de campo. O responsável é o superintendente do grupo. O ajudante só se houver. */
export interface Grupo { id: string; nome: string; responsavel?: string; ajudante?: string }
/** Visita do superintendente de serviço a um grupo. */
export interface Visita { id: string; grupo: string; data: string; feita: boolean }

export interface Entrega { id: string; quem: Nome; saiu: string; voltou?: string }
export interface Territorio { id: string; numero: string; nome: string; /** Palavras que ajudam a escolher, por exemplo Fácil. Quem o leva também as vê. */ etiquetas?: string[]; entregas: Entrega[] }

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
  /** Primeiro mês em que conta, AAAA-MM. Um lembrete criado a meio do mês não aparece logo atrasado. */
  desde?: string
  /** Quem trata disto. Uma responsabilidade, que passa para quem a tiver, ou uma pessoa certa. */
  cargo?: string
  quem?: Nome
}
/** Os avisos que a app faz sozinha e que se podem desligar. */
export type Aviso = 'visitas' | 'territorios' | 'idas' | 'reunioes'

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
  /** Reparte-se pelos grupos de serviço de campo em vez de pelas pessoas, como a limpeza. Em `feita` o d é o do grupo. */
  grupos?: boolean
  /** Segue os dias das reuniões, e muda quando eles mudarem. Nesse caso os dias de cima não contam. */
  reunioes?: boolean
  /** Quem está em cada data, pela ordem dos lugares. */
  feita: Record<string, Nome[]>
}

/** O que calha a cada grupo na limpeza do salão. */
export type ComoLimpa = 'semana' | 'mes' | 'reuniao'
/** Uma limpeza maior, num dia marcado, por exemplo antes da Celebração. */
export interface LimpezaGeral { id: string; data: string; hora?: string; /** Vazio é de todos. */ grupos: string[]; nota?: string }
/** Quem vai à manutenção, a que horas e o que mais se diz. Sem dia só se sabe a semana. */
export interface DadosManutencao { dia?: DiaSemana; hora?: string; todos?: boolean; /** Vazio e sem `todos` é porque não se disse quem vai. */ grupos: string[]; nota?: string }
/** Um mês em que a manutenção não é como de costume. A semana é a segunda-feira. */
export interface MesManutencao extends DadosManutencao { semana?: string; nao?: boolean }
/** A manutenção do salão, uma vez por mês. O 5 é a última semana. Em `meses`, por AAAA-MM, só os que são diferentes. */
export interface Manutencao extends DadosManutencao { semana: 1 | 2 | 3 | 4 | 5; meses: Record<string, MesManutencao> }
/** A limpeza do salão. Só há um registo, que diz como se reparte, o que há para fazer e de quem é cada semana. */
export interface Limpeza {
  id: string
  como: ComoLimpa
  /** A lista do que se faz de cada vez. */
  fazer: string[]
  /** Pela segunda-feira. O `d` é o do grupo. Quando cada reunião tem o seu grupo são dois, o do meio da semana e o do fim. */
  semanas: Record<string, Nome[]>
  gerais: LimpezaGeral[]
  manutencao?: Manutencao
}

/** Uma parte de uma reunião, com quem a faz. O papel diz quem pode ser escolhido, e está em papeis.ts. */
export interface Designacao {
  id: string
  papel: string
  /** O que está no manual. Sem ele fica o nome do papel. */
  titulo?: string
  minutos?: number
  nota?: string
  /** O posto, por exemplo Entrada. */
  onde?: string
  quem: Nome
  /** O ajudante ou o leitor, nas partes em que há. */
  com?: Nome
  /** Quem entra se alguém disser que não pode, por ordem. Primeiro para quem faz, depois para quem ajuda. */
  suplentes?: string[][]
}
/** O programa de uma reunião. O id é a segunda-feira dessa semana e o tipo, por isso só há um de cada. */
export interface Encontro {
  id: string
  semana: string
  tipo: TipoReuniao
  /** A leitura da semana, por exemplo Ezequiel 7 e 8. */
  leitura?: string
  /** O do princípio, o do meio e o do fim. Um que ainda não se saiba fica vazio no seu lugar. */
  canticos: string[]
  partes: Designacao[]
  evitar?: string[]
  /** Quantos estiveram, contando com quem ligou. Só o vê quem faz as designações. */
  assistencia?: number
  /** Desde que se publica, cada um vê a sua parte e responde. O dia e a hora são os que lhes foram ditos. */
  publicado?: { quando: string; data: string; hora: string; local: string }
}
/** Um sítio onde fica um indicador. As reuniões novas trazem um lugar por cada um. */
export interface Indicador { id: string; nome: string; ordem: number }
/** O que cada um respondeu sobre a sua parte numa reunião. */
export interface Aceite { id: string; encontro: string; parte: string; /** 0 é quem faz, 1 é quem ajuda. */ lado: number; pessoa: string; pode: boolean; data?: string }
/** Alguém de outra congregação que se pode convidar para o discurso público. */
export interface Orador {
  id: string
  nome: string
  congregacao?: string
  /** Nunca chega a quem só vê o programa. */
  telefone?: string
  /** Os discursos que tem preparados, como quem os escreveu quis. */
  temas: string[]
  /** Em que fins de semana do mês costuma poder, de 1 a 5. Vazio é qualquer um. */
  semanas: number[]
  /** Quando não pode. */
  fora: Ausencia[]
  /** A última vez que veio, se foi antes de se marcar aqui. */
  veio?: string
  nota?: string
}
/**
 * Quem faz o discurso público num fim de semana. O id é a segunda-feira, por isso só há um. Marca-se com meses de avanço,
 * antes de haver o programa dessa reunião, e ele acompanha o que estiver aqui.
 */
export interface Discurso {
  id: string
  orador?: string
  /** Quando é alguém da congregação, ou um nome escrito só desta vez. */
  quem?: Nome
  tema?: string
  confirmado: boolean
}
/** Um dos discursos públicos que existem. O id é o número dele. */
export interface Tema {
  id: string
  titulo: string
  /** A última vez que se ouviu, se foi antes de se marcar aqui. */
  feito?: string
}
/** Uma indicação que só veem os anciãos e quem administra a app, e que o algoritmo respeita. Vazia de razões, diz só o que evitar. */
export interface Limite {
  id: string
  pessoa: string
  /** nada = não faz designações. par = não fica com outra pessoa. papeis = não faz estas partes. nota = só para lembrar. */
  tipo: 'nada' | 'par' | 'papeis' | 'nota'
  com?: string
  papeis?: string[]
  nota?: string
  ate?: string
}

/** O que cada um respondeu sobre as suas saídas. */
export interface Resposta { id: string; mes: string; saida: string; indice: number; pessoa: string; pode: boolean; /** O dia e a hora que a pessoa viu quando respondeu. */ data?: string; hora?: string }

export interface Opcoes {
  /** Feriado do concelho, MM-DD. */
  feriado?: string
  /** Avisos que não se querem no Início. */
  calados?: Aviso[]
  /** Semanas que cada um descansa entre duas saídas. Sem nada são duas, e com zero não se conta. */
  descanso?: number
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
  /** Os eventos do mês escritos por baixo da tabela. */
  mostrarEventos: boolean
  /** Os feriados saltam à vista, para ninguém se enganar no dia. */
  destacarFeriados: boolean
  /** O dia da semana e o número em fundo cheio. */
  destacarDia: boolean
  /** Uma cor para as saídas da manhã e outra para as da tarde. */
  coresHora: boolean
  corManha: string
  corTarde: string
  /** A das saídas por Zoom, a qualquer hora. */
  corZoom: string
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
  reunioes: Reuniao[]
  feriados: SaidaFeriados[]
  pausas: Pausa[]
  eventos: Evento[]
  locais: Local[]
  encontros: Encontro[]
  aceites: Aceite[]
  limites: Limite[]
  oradores: Orador[]
  discursos: Discurso[]
  temas: Tema[]
  indicadores: Indicador[]
  limpezas: Limpeza[]
  ultimaCopia?: string
}
