import { tituloMes } from '../dados/calendario'
import type { Dia } from '../dados/tipos'

export interface MinhaSaida { mes: string; dia: Dia; saida: string; hora: string; indice: number; local: string }

/** As saídas de uma pessoa, por ordem, a partir do que está publicado. */
export const minhasSaidas = (meses: { chave: string; dias: Dia[] }[], pessoa: string): MinhaSaida[] =>
  meses.flatMap((m) => m.dias.filter((d) => !d.anulado).flatMap((dia) => dia.saidas.flatMap((s) => s.nomes.flatMap((n, indice) => (n.d === pessoa ? [{ mes: m.chave, dia, saida: s.id, hora: s.hora, indice, local: dia.locais[indice] ?? '' }] : [])))))
    .sort((a, b) => a.dia.data.localeCompare(b.dia.data) || a.hora.localeCompare(b.hora))

const limpo = (t: string) => t.replace(/[\;,]/g, (c) => `\\${c}`).replace(/\r?\n/g, '\\n')

/** Um ficheiro que o calendário do telemóvel abre. Traz um aviso na véspera. */
export function ficheiroCalendario(l: MinhaSaida[], agora = new Date()): File {
  const selo = agora.toISOString().replace(/[-:]|\.\d+/g, '')
  const linhas = l.flatMap((s) => [
    'BEGIN:VEVENT', `UID:${s.saida}-${s.indice}@saidas-ao-campo`, `DTSTAMP:${selo}`, `DTSTART:${s.dia.data.replace(/-/g, '')}T${s.hora.replace(':', '')}00`, 'DURATION:PT2H',
    `SUMMARY:${limpo('Dirigir a saída ao campo')}`, ...(s.local ? [`LOCATION:${limpo(s.local)}`] : []), 'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Dirigir a saída ao campo', 'TRIGGER:-P1D', 'END:VALARM', 'END:VEVENT',
  ])
  const t = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Saidas ao Campo//PT', ...linhas, 'END:VCALENDAR', ''].join('\r\n')
  return new File([t], `As minhas saídas${l[0] ? ` - ${tituloMes(l[0].mes)}` : ''}.ics`, { type: 'text/calendar' })
}
