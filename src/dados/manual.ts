import { juntarParte } from './reunioes'
import { papelDe } from './papeis'
import { simples } from './nomes'
import type { Designacao, Encontro } from './tipos'

/*
 * Lê o texto da reunião da semana, copiado do jw.org ou da app JW Library, e tira dele as partes. Assim ninguém tem de
 * escrever os títulos à mão. O que não se perceber fica como estava, para acertar depois.
 */

export interface DoManual { leitura?: string; canticos: string[]; partes: { papel: string; titulo: string; minutos?: number; nota?: string }[] }

const MINUTOS = /\((\d{1,3})\s*min(?:utos?)?\.?\)/i
const NUMERADA = /^(\d{1,2})[.)]\s*(.*)$/
const tirarAspas = (t: string) => t.replace(/^[“"«‘']+|[”"»’']+$/g, '').trim()
const limpo = (t: string) => t.replace(/[\u00a0\u202f]/g, ' ').replace(/\s+/g, ' ').trim()

/** "DE CASA EM CASA. Algum tema. (lmd lição 3 ponto 5)" fica escrito como o resto, sem gritar. */
const arrumarNota = (t: string) => t
  .replace(/^\p{Lu}[\p{Lu}\s-]{3,}(?=[.,(]|$)/u, (p) => p.charAt(0) + p.slice(1).toLocaleLowerCase('pt'))
  .replace(/[.,]?\s*\(([^()]*)\)\.?$/, ', $1').replace(/^, /, '').replace(/\.$/, '').trim()

/** O papel de uma parte, pelo título e pela secção em que está. */
function papelPor(titulo: string, seccao: string, nota: string): string {
  const t = simples(titulo)
  if (t.includes('perolas espirituais')) return 'perolas'
  if (t.startsWith('leitura da biblia')) return 'leitura'
  if (t.includes('estudo biblico de congregacao')) return 'estudo'
  if (seccao === 'tesouros') return 'tesouros'
  if (seccao === 'ministerio') return t.startsWith('discurso') || /^discurso\b/.test(simples(nota)) ? 'discurso-ministerio' : 'demonstracao'
  return 'vida'
}
export function lerManual(texto: string): DoManual | undefined {
  const linhas = texto.split(/\r?\n/).map(limpo).filter(Boolean)
  const r: DoManual = { canticos: [], partes: [] }
  let seccao = '', atual: { titulo: string; minutos?: number; notas: string[]; seccao: string } | undefined
  const fechar = () => {
    if (!atual) return
    const toda = atual.notas.join(' ').trim(), titulo = tirarAspas(atual.titulo), papel = papelPor(titulo, atual.seccao, toda)
    // Nos discursos o que vem a seguir é a matéria, e essa lê-se no manual. Nas outras partes diz o que é preciso saber.
    const nota = arrumarNota(papel === 'tesouros' || papel === 'perolas' ? '' : papel === 'vida' ? toda.split(/(?<=\.)\s/)[0] : toda)
    if (titulo) r.partes.push({ papel, titulo, ...(atual.minutos && { minutos: atual.minutos }), ...(nota && nota.length <= 120 && { nota }) })
    atual = undefined
  }
  for (const l of linhas) {
    const s = simples(l)
    for (const c of l.matchAll(/c[âa]ntico\s+(\d{1,3})/gi)) r.canticos.push(c[1])
    const nova = s.includes('tesouros da palavra') ? 'tesouros' : s.includes('empenhe-se no ministerio') || s.includes('faca seu melhor no ministerio') ? 'ministerio' : /^(viver como cristaos|nossa vida crista)/.test(s) ? 'vida' : ''
    if (nova && !MINUTOS.test(l)) { fechar(); seccao = nova; continue }
    const n = NUMERADA.exec(l)
    if (n && seccao) {
      fechar()
      const m = MINUTOS.exec(n[2])
      atual = { titulo: limpo(m ? n[2].slice(0, m.index) : n[2]), minutos: m ? Number(m[1]) : undefined, notas: m ? [limpo(n[2].slice(m.index + m[0].length))].filter(Boolean) : [], seccao }
      continue
    }
    if (/^c[âa]ntico\s+\d/i.test(l) || s.startsWith('comentarios finais') || s.startsWith('palavras finais') || s.startsWith('comentarios iniciais') || s.startsWith('palavras iniciais')) { fechar(); continue }
    if (!seccao && !r.leitura && /\d/.test(l) && !/min\b|\b(de|a)\b.*\b(janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)\b/.test(s) && !/^\d/.test(l) && !s.includes('cantico')) { r.leitura = l.length > 3 && l === l.toLocaleUpperCase('pt') ? l.toLocaleLowerCase('pt').replace(/\p{L}+/u, (p) => p.charAt(0).toLocaleUpperCase('pt') + p.slice(1)) : l; continue }
    if (!atual) continue
    const m = MINUTOS.exec(l)
    if (m && !atual.minutos) { atual.minutos = Number(m[1]); const resto = limpo(l.slice(m.index + m[0].length)); if (resto) atual.notas.push(resto); continue }
    // Só a primeira linha do que explica a parte. O resto é o conteúdo, e lê-se no manual.
    if (atual.minutos && !atual.notas.length) atual.notas.push(l)
  }
  fechar()
  r.canticos = [...new Set(r.canticos)].slice(0, 3)
  return r.partes.length ? r : undefined
}

const DO_MANUAL = ['tesouros', 'perolas', 'leitura', 'demonstracao', 'discurso-ministerio', 'vida', 'estudo']
/** Põe na reunião o que veio do manual. Quem já estava numa parte do mesmo género fica nela. */
export function porManual(x: Encontro, m: DoManual) {
  const antes = x.partes.filter((p) => DO_MANUAL.includes(p.papel)), usadas = new Set<Designacao>()
  x.partes = x.partes.filter((p) => !DO_MANUAL.includes(p.papel))
  for (const n of m.partes) {
    const igual = antes.find((p) => !usadas.has(p) && p.papel === n.papel), nova = juntarParte(x, n.papel, { titulo: n.titulo, minutos: n.minutos ?? papelDe(n.papel).minutos, nota: n.nota })
    if (nova.nota === undefined) delete nova.nota
    if (nova.minutos === undefined) delete nova.minutos
    if (!igual) continue
    usadas.add(igual)
    nova.id = igual.id; nova.quem = igual.quem
    if (igual.com && nova.com) nova.com = igual.com
  }
  if (m.leitura) x.leitura = m.leitura
  if (m.canticos.length) x.canticos = m.canticos
}
