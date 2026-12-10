/** 0 = domingo … 6 = sábado, como no Date do JavaScript. */
export type DiaSemana = 0 | 1 | 2 | 3 | 4 | 5 | 6

/** Quem dirige. Ou aponta para a lista (d) ou é texto solto (t). Vazio = por atribuir. */
export interface Nome { d?: string; t?: string }

export interface Ausencia { id: string; de: string; ate: string; motivo?: string }

export interface Dirigente {
  id: string
  nome: string
  /** Como aparece na folha. Vazio = nome inteiro. */
  curto?: string
  ativo: boolean
  /** Dias da semana em que pode dirigir. */
  dias: DiaSemana[]
  periodo: 'todos' | 'manha' | 'tarde'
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

export interface Mes { chave: string; dias: Dia[] }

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
  versao: 1
  dirigentes: Dirigente[]
  regras: Regra[]
  meses: Record<string, Mes>
  folha: ConfigFolha
  ultimaCopia?: string
}
