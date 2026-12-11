import { chaveMes, deIso, diasEntre, diasNoMes, paraIso, semSaidaPor, somarDias, somarMeses } from './calendario'
import type { Entrega, Estado, Grupo, Mes, Tarefa, Territorio } from './tipos'

/** Dias com a mesma pessoa a partir dos quais vale a pena perguntar por um território. */
export const DIAS_PARADO = 120

export interface SituacaoTerritorio { entrega?: Entrega; dias: number; parado: boolean; ultima?: string }
export function situacaoTerritorio(t: Territorio, hoje = paraIso(new Date())): SituacaoTerritorio {
  const abertas = t.entregas.filter((x) => !x.voltou).sort((a, b) => b.saiu.localeCompare(a.saiu))
  const entrega = abertas[0]
  if (entrega) { const dias = Math.max(0, diasEntre(entrega.saiu, hoje)); return { entrega, dias, parado: dias > DIAS_PARADO } }
  const ultima = t.entregas.map((x) => x.voltou!).sort().at(-1)
  return { dias: ultima ? Math.max(0, diasEntre(ultima, hoje)) : 0, parado: false, ultima }
}

/** Os livres há mais tempo primeiro, para nenhum ficar esquecido. */
export function livres(e: Estado, hoje?: string): Territorio[] {
  return e.territorios.filter((t) => !situacaoTerritorio(t, hoje).entrega)
    .sort((a, b) => (situacaoTerritorio(a, hoje).ultima ?? '').localeCompare(situacaoTerritorio(b, hoje).ultima ?? '') || porNumero(a, b))
}
export const porNumero = (a: Territorio, b: Territorio) => a.numero.localeCompare(b.numero, 'pt', { numeric: true })

export const ultimaVisita = (e: Estado, grupo: string) => e.visitas.filter((v) => v.grupo === grupo && v.feita).map((v) => v.data).sort().at(-1)
export const proximaVisita = (e: Estado, grupo: string) => e.visitas.filter((v) => v.grupo === grupo && !v.feita).sort((a, b) => a.data.localeCompare(b.data))[0]

/** O grupo que espera há mais tempo e ainda não tem visita marcada. */
export function grupoSeguinte(e: Estado): Grupo | undefined {
  return e.grupos.filter((g) => !proximaVisita(e, g.id))
    .sort((a, b) => (ultimaVisita(e, a.id) ?? '').localeCompare(ultimaVisita(e, b.id) ?? '') || a.nome.localeCompare(b.nome, 'pt', { numeric: true }))[0]
}

/**
 * Uma boa data para a visita do mês. Em regra é ao fim de semana, por isso procura o primeiro sábado livre de hoje em
 * diante, e nunca um dia que já tenha visita ou em que um evento tire as saídas.
 */
export function dataParaVisita(e: Estado, chave: string, hoje = paraIso(new Date())): string {
  const usados = new Set(e.visitas.map((v) => v.data))
  let d = chave === hoje.slice(0, 7) ? hoje : `${chave}-01`
  for (let i = 0; i < 60; i++, d = somarDias(d, 1)) if (deIso(d).getDay() === 6 && !usados.has(d) && !semSaidaPor(e, d)) return d
  return d
}

export interface TarefaDoMes { tarefa: Tarefa; data: string; feita: boolean; atrasada: boolean }
/** Lembretes que calham neste mês, e os de data única que ficaram por fazer antes. */
export function tarefasDoMes(e: Estado, chave: string, hoje = paraIso(new Date())): TarefaDoMes[] {
  const mes = Number(chave.slice(5))
  const r: TarefaDoMes[] = []
  for (const t of e.tarefas) {
    if (t.data) {
      const feita = t.feitas.length > 0
      if (t.data.startsWith(chave) || (!feita && t.data < `${chave}-01` && chave === hoje.slice(0, 7))) r.push({ tarefa: t, data: t.data, feita, atrasada: !feita && t.data < hoje })
    } else if ((!t.meses.length || t.meses.includes(mes)) && !(t.desde && chave < t.desde)) {
      const data = `${chave}-${String(Math.min(t.dia ?? 1, diasNoMes(chave))).padStart(2, '0')}`, feita = t.feitas.includes(chave)
      r.push({ tarefa: t, data, feita, atrasada: !feita && data < hoje })
    }
  }
  return r.sort((a, b) => Number(a.feita) - Number(b.feita) || a.data.localeCompare(b.data))
}
/** Muda o dia em que se repete. Se este mês esse dia já passou, começa no mês que vem. O que já estava atrasado continua. */
export function mudarDia(t: Tarefa, dia: number, hoje = paraIso(new Date())) {
  const este = hoje.slice(0, 7), passou = (d: number) => Math.min(d, diasNoMes(este)) < Number(hoje.slice(8))
  const atrasada = !t.data && t.dia !== undefined && passou(t.dia) && !(t.desde && t.desde > este)
  delete t.data
  t.dia = dia
  if (passou(dia) && !atrasada) t.desde = somarMeses(este, 1)
  else if (!passou(dia)) delete t.desde
}
export function marcarTarefa(t: Tarefa, chave: string, feita: boolean) {
  const k = t.data ? t.data.slice(0, 7) : chave
  t.feitas = feita ? [...new Set([...t.feitas, k])].slice(-36) : t.feitas.filter((x) => x !== k)
}

/** A partir do dia 15 o que interessa é o mês seguinte. Antes disso só se este já estiver tratado. */
export function mesATratar(e: Estado, hoje = new Date()): string {
  const este = chaveMes(hoje), seguinte = somarMeses(este, 1)
  return hoje.getDate() >= 15 || (e.meses[este]?.publicado && !e.meses[seguinte]?.publicado) ? seguinte : este
}

/** As próximas saídas a partir de hoje, de qualquer mês. */
export function proximos(meses: Record<string, Mes>, hoje: string, quantos: number) {
  return Object.values(meses).flatMap((m) => m.dias).filter((d) => d.data >= hoje).sort((a, b) => a.data.localeCompare(b.data)).slice(0, quantos)
}

/** Ausências acabadas há mais de um ano já não servem para nada e são dados de pessoas. */
export function esquecerAusencias(e: Estado, hoje = paraIso(new Date())) {
  const limite = somarDias(hoje, -365)
  for (const p of e.pessoas) p.ausencias = p.ausencias.filter((a) => a.ate >= limite)
}
