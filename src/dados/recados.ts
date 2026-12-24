import { deIso, DIAS, MESES } from './calendario'
import { textoNome, vazio } from './distribuir'
import { papelDe } from './papeis'
import { canticoEm, dizerLado, linhasDe, postosDe, respostaEm, tituloDaParte, type Estado3 } from './reunioes'
import { temWhatsApp } from './telefone'
import type { Encontro, Estado } from './tipos'

/** Os recados das reuniões. O que vai para o grupo é só o programa. Quem recusou nunca vai em nenhum. */

export const diaDaReuniao = (data: string) => `${DIAS[deIso(data).getDay()]}, ${deIso(data).getDate()} de ${MESES[deIso(data).getMonth()]}`

export interface Recado { id: string; nome: string; telefone?: string; partes: string[]; resposta: Estado3; texto: string }
/** Um recado por pessoa, com tudo o que ela tem nesta reunião. */
export function recadosDaReuniao(e: Estado, x: Encontro, link?: string): Recado[] {
  const p = x.publicado
  if (!p) return []
  return e.pessoas.flatMap((q) => {
    const minhas = postosDe(x).filter((o) => o.nome.d === q.id)
    if (!minhas.length) return []
    const partes = minhas.map((o) => { const m = o.parte.minutos && !o.lado ? `, ${o.parte.minutos} minutos` : ''; return `${dizerLado(o.parte, o.lado)}${m}` })
    const r = minhas.map((o) => respostaEm(e.aceites, x, o.parte.id, o.lado, q.id))
    const resposta: Estado3 = r.includes('recusou') ? 'recusou' : r.every((y) => y === 'aceitou') ? 'aceitou' : 'espera'
    return [{
      id: q.id, nome: q.nome, telefone: temWhatsApp(q.telefone) ? q.telefone : undefined, partes, resposta,
      texto: [`Olá ${q.nome.split(' ')[0]}. Na reunião de ${diaDaReuniao(p.data)}${p.hora && `, às ${p.hora}`}, tens ${minhas.length === 1 ? 'esta designação' : 'estas designações'}.`, partes.join('\n'), link ? `Diz se podes aqui, ou responde-me por mensagem.\n${link}` : 'Diz-me se podes. Obrigado.'].join('\n\n'),
    }]
  }).sort((a, b) => Number(a.resposta === 'aceitou') - Number(b.resposta === 'aceitou') || a.nome.localeCompare(b.nome, 'pt'))
}

/** O programa escrito, para o grupo da congregação. */
export function textoDaReuniao(e: Pick<Estado, 'pessoas'>, x: Encontro, quando: { data: string; hora: string; local: string }): string {
  const nome = (n: { d?: string; t?: string }) => (vazio(n) ? 'Por escolher' : textoNome(n, e.pessoas))
  const l = [`*Reunião de ${diaDaReuniao(quando.data)}*`, [quando.hora && `Às ${quando.hora}`, quando.local].filter(Boolean).join(', '), x.leitura && `Leitura da semana, ${x.leitura}`].filter(Boolean) as string[]
  for (const s of linhasDe(x)) {
    l.push('')
    if (s.t) l.push(`*${s.t}*`)
    for (const { parte: p, cantico } of s.linhas) l.push(p === undefined ? `Cântico ${canticoEm(x, cantico!)}` : `${tituloDaParte(p)}${p.onde ? `, ${p.onde}` : ''} - ${[nome(p.quem), p.com && !(papelDe(p.papel).par === 'Ajudante' && vazio(p.com)) ? nome(p.com) : ''].filter(Boolean).join(' e ')}`)
  }
  return l.join('\n')
}
