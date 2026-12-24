import { deIso, diasEntre, inicioSemana, MESES, paraIso } from './calendario'
import { simples } from './nomes'
import { papelDe } from './papeis'
import { juntarParte, porCantico, SERVICO } from './reunioes'
import type { Designacao, Encontro } from './tipos'

/*
 * Lê o texto da reunião da semana, copiado do jw.org ou da app JW Library, e tira dele as partes. Assim ninguém tem de
 * escrever os títulos à mão. O que não se perceber fica como estava, para acertar depois.
 */

/** A página da semana no jw.org, em português de Portugal. Lá estão o Manual e A Sentinela dessa semana. */
export function paginaDaSemana(semana: string): string {
  // O ano e o número são os da semana que tem a quinta-feira.
  const quinta = deIso(semana); quinta.setDate(quinta.getDate() + 3)
  const ano = quinta.getFullYear(), n = Math.floor(diasEntre(`${ano}-01-01`, paraIso(quinta)) / 7) + 1
  return `https://wol.jw.org/pt-PT/wol/meetings/r296/lp-tpo/${ano}/${n}`
}
const DATA = new RegExp(`\\b(\\d{1,2})(?:\\s+de\\s+(${MESES.map((m) => simples(m)).join('|')}))?(?:\\s+de\\s+\\d{4})?\\s*(?:a|-|–|—)\\s*\\d{1,2}\\s+de\\s+(${MESES.map((m) => simples(m)).join('|')})`)
/** De que semana é o texto, pela data que traz em cima. O ano é o que ficar mais perto da semana que se está a tratar. */
export function semanaDoTexto(texto: string, perto: string): string | undefined {
  const m = texto.split(/\r?\n/).slice(0, 40).map((l) => DATA.exec(simples(l))).find(Boolean)
  if (!m) return undefined
  const mes = MESES.findIndex((x) => simples(x) === (m[2] ?? m[3])), ano = Number(perto.slice(0, 4))
  return [ano - 1, ano, ano + 1].map((a) => inicioSemana(paraIso(new Date(a, mes, Number(m[1]))))).sort((a, b) => Math.abs(diasEntre(a, perto)) - Math.abs(diasEntre(b, perto)))[0]
}

export interface DoManual { leitura?: string; canticos: string[]; partes: { papel: string; titulo: string; minutos?: number; nota?: string }[] }

const MINUTOS = /\((\d{1,3})\s*min(?:utos?)?\.?\)/i
const NUMERADA = /^(\d{1,2})[.)]\s*(.*)$/
const tirarAspas = (t: string) => t.replace(/^[“"«‘']+|[”"»’']+$/g, '').trim()
const limpo = (t: string) => t.replace(/[\u00a0\u202f]/g, ' ').replace(/\s+/g, ' ').trim()

/** "DE CASA EM CASA. Algum tema. (lmd lição 3 ponto 5)" fica escrito como o resto, sem gritar. */
const arrumarNota = (t: string) => t
  .replace(/^\p{Lu}[\p{Lu}\s-]{3,}(?=[.,(]|$)/u, (p) => p.charAt(0) + p.slice(1).toLocaleLowerCase('pt'))
  .replace(/[.,]?\s*\(([^()]*)\)\.?$/, ', $1').replace(/^, /, '').replace(/\.$/, '').trim()

const NOTA = 120
/** Uma nota comprida fica com as primeiras frases e com a lição, que é o que a pessoa precisa de saber. */
function curta(t: string): string {
  if (arrumarNota(t).length <= NOTA) return arrumarNota(t)
  const licao = /\(([^()]*)\)\.?$/.exec(t)?.[1] ?? '', frases = t.replace(/\s*\([^()]*\)\.?$/, '').split(/(?<=[.?!])\s+/)
  let r = ''
  for (const f of frases) { if (`${r} ${f}`.length + licao.length > NOTA) break; r = `${r} ${f}`.trim() }
  return arrumarNota(`${r}${licao && ` (${licao})`}`)
}

/** O papel de uma parte, pelo título e pela secção em que está. */
function papelPor(titulo: string, seccao: string, nota: string): string {
  const t = simples(titulo)
  if (t.includes('perolas espirituais')) return 'perolas'
  if (t.startsWith('leitura da biblia')) return 'leitura'
  if (t.includes('estudo biblico de congregacao')) return 'estudo'
  if (seccao === 'tesouros') return 'tesouros'
  if (seccao === 'ministerio') {
    // Quando é com a assistência, quem a faz é o presidente, um ancião ou um servo ministerial.
    if (t.startsWith('o que diria') || simples(nota).includes('participacao da assistencia')) return 'debate'
    return t.startsWith('discurso') || /^discurso\b/.test(simples(nota)) ? 'discurso-ministerio' : 'demonstracao'
  }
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
    const nota = papel === 'tesouros' || papel === 'perolas' ? '' : curta(papel === 'vida' ? toda.split(/(?<=\.)\s/)[0] : toda)
    if (titulo) r.partes.push({ papel, titulo, ...(atual.minutos && { minutos: atual.minutos }), ...(nota && nota.length <= NOTA && { nota }) })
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

const DO_MANUAL = ['tesouros', 'perolas', 'leitura', 'demonstracao', 'discurso-ministerio', 'debate', 'vida', 'estudo']
/** Põe na reunião o que veio do manual. Quem já estava numa parte do mesmo género fica nela. */
export function porManual(x: Encontro, m: DoManual) {
  const antes = x.partes.filter((p) => DO_MANUAL.includes(p.papel)), usadas = new Set<Designacao>()
  x.partes = x.partes.filter((p) => !DO_MANUAL.includes(p.papel))
  const servico = x.partes.find((p) => p.papel === SERVICO)
  for (const n of m.partes) {
    // Na visita do superintendente de circuito o discurso de serviço fica no lugar do estudo.
    if (servico && n.papel === 'estudo') continue
    const igual = antes.find((p) => !usadas.has(p) && p.papel === n.papel), nova = juntarParte(x, n.papel, { titulo: n.titulo, minutos: n.minutos ?? papelDe(n.papel).minutos, nota: n.nota })
    if (nova.nota === undefined) delete nova.nota
    if (nova.minutos === undefined) delete nova.minutos
    if (!igual) continue
    usadas.add(igual)
    nova.id = igual.id; nova.quem = igual.quem
    if (igual.com && nova.com) nova.com = igual.com
  }
  if (servico) x.partes = [...x.partes.filter((p) => p !== servico && papelDe(p.papel).seccao !== 'fecho' && papelDe(p.papel).seccao !== 'equipa'), servico, ...x.partes.filter((p) => ['fecho', 'equipa'].includes(papelDe(p.papel).seccao))]
  if (m.leitura) x.leitura = m.leitura
  if (m.canticos.length) x.canticos = m.canticos
}

export interface DaSentinela { titulo: string; canticos: [string, string] }
/** O artigo de estudo de A Sentinela. O primeiro cântico vem antes do título e o último no fim. */
export function lerSentinela(texto: string): DaSentinela | undefined {
  const linhas = texto.split(/\r?\n/).map(limpo).filter(Boolean), onde = linhas.flatMap((l, i) => (/^c[âa]ntico\s+\d{1,3}\b/i.test(l) ? [i] : []))
  if (!onde.length) return undefined
  const n = (i: number) => /\d{1,3}/.exec(linhas[i])![0]
  // O título do cântico pode vir na linha de baixo, em maiúsculas ou não. O do artigo é a última linha antes do texto do dia, que traz a citação.
  const depois = linhas.slice(onde[0] + 1, onde[0] + 6), citacao = depois.findIndex((l) => /[—–-]\s*\d?\s*\p{Lu}[\p{L}.\s]*\d+\s*:/u.test(l)), titulo = citacao > 0 ? depois[citacao - 1] : undefined
  if (!titulo) return undefined
  return { titulo: titulo.slice(0, 160), canticos: [n(onde[0]), onde.length > 1 ? n(onde.at(-1)!) : ''] }
}
export function porSentinela(x: Encontro, m: DaSentinela) {
  const p = x.partes.find((y) => y.papel === 'sentinela')
  if (p) p.titulo = m.titulo
  m.canticos.forEach((c, i) => { if (c) porCantico(x, i + 1, c) })
}
