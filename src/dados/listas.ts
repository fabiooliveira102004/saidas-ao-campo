import { lerAceite, lerCargo, lerDiscurso, lerEncontro, lerEscala, lerEvento, lerGrupo, lerIndicador, lerLimite, lerLimpeza, lerLocal, lerOrador, lerPausa, lerResposta, lerReuniao, lerSaidaFeriados, lerTarefa, lerTema, lerTerritorio, lerTurno, lerVisita } from './leitores'

/**
 * As listas do estado. Cada linha diz o nome do registo no servidor, o campo do Estado onde vive e a função que lê um
 * registo vindo de fora. Uma lista nova junta-se aqui, em tipos.ts e em acessos.json, e passa a guardar-se no aparelho, a
 * ir nas cópias e a sincronizar-se.
 */
export const LISTAS = {
  cargo: { campo: 'cargos', ler: lerCargo },
  grupo: { campo: 'grupos', ler: lerGrupo },
  visita: { campo: 'visitas', ler: lerVisita },
  territorio: { campo: 'territorios', ler: lerTerritorio },
  turno: { campo: 'turnos', ler: lerTurno },
  tarefa: { campo: 'tarefas', ler: lerTarefa },
  escala: { campo: 'escalas', ler: lerEscala },
  resposta: { campo: 'respostas', ler: lerResposta },
  reuniao: { campo: 'reunioes', ler: lerReuniao },
  feriado: { campo: 'feriados', ler: lerSaidaFeriados },
  pausa: { campo: 'pausas', ler: lerPausa },
  evento: { campo: 'eventos', ler: lerEvento },
  local: { campo: 'locais', ler: lerLocal },
  encontro: { campo: 'encontros', ler: lerEncontro },
  aceite: { campo: 'aceites', ler: lerAceite },
  limite: { campo: 'limites', ler: lerLimite },
  orador: { campo: 'oradores', ler: lerOrador },
  discurso: { campo: 'discursos', ler: lerDiscurso },
  tema: { campo: 'temas', ler: lerTema },
  indicador: { campo: 'indicadores', ler: lerIndicador },
  limpeza: { campo: 'limpezas', ler: lerLimpeza },
} as const
export type Campo = (typeof LISTAS)[keyof typeof LISTAS]['campo']
