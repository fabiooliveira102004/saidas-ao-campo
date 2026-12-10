import { deIso, DIAS, emparelhar, juntarPalavras, maiuscula, MESES, numeroDia } from './calendario'
import { textoNome, vazio } from './distribuir'
import { igual } from './registos'
import type { Dia, Mes, Nome, Pessoa } from './tipos'

export type Situacao = 'rascunho' | 'publicado' | 'mudado'

const semMarcas = (dias: Dia[]) => dias.map((d) => ({ ...d, saidas: d.saidas.map((s) => ({ ...s, nomes: s.nomes.map(({ a: _, ...n }) => n) })) }))

export function situacao(m: Mes): Situacao {
  if (!m.publicado) return 'rascunho'
  return igual(semMarcas(m.dias), semMarcas(m.publicado.dias)) ? 'publicado' : 'mudado'
}
export const publicar = (m: Mes, quando = new Date()) => {
  const antes = m.publicado
  m.publicado = { quando: quando.toISOString(), dias: structuredClone(m.dias), ...(antes && { desde: antes.desde ?? antes.quando }) }
}
/** O dia desta versão, se já tinha saído outra antes. Vai escrito na folha, para se saber qual das duas vale. */
export function versaoDe(m: Mes, agora = new Date()): string | undefined {
  const quando = situacao(m) === 'mudado' ? agora : m.publicado?.desde ? new Date(m.publicado.quando) : undefined
  return quando && `Atualizado a ${quando.getDate()} de ${MESES[quando.getMonth()]}`
}
export const voltarAoPublicado = (m: Mes) => { if (m.publicado) m.dias = structuredClone(m.publicado.dias) }

export interface Diferenca { data: string; texto: string }

/** O que mudou desde que o mês foi publicado, em frases que se podem enviar ao grupo. */
export function diferencas(m: Mes, pessoas: Pessoa[]): Diferenca[] {
  if (!m.publicado) return []
  const r: Diferenca[] = []
  const quem = (n: Nome | undefined) => (vazio(n) ? 'por atribuir' : textoNome(n, pessoas))
  const com = (l: Nome[]) => (l.every(vazio) ? 'ainda por atribuir' : `com ${l.map(quem).join(' e ')}`)
  const antes = new Map(m.publicado.dias.map((d) => [d.id, d])), agora = new Map(m.dias.map((d) => [d.id, d]))
  for (const d of m.dias) {
    const a = antes.get(d.id)
    const por = (texto: string) => r.push({ data: d.data, texto })
    const horas = d.saidas.map((s) => s.hora).join(' e ')
    const onde = juntarPalavras(d.locais.filter(Boolean))
    if (!a && d.anulado) { por(`Sem saída${d.anulado.motivo ? `, ${d.anulado.motivo}` : ''}`); continue }
    if (!a) { por(`Nova saída ${d.saidas.map((s, i) => `às ${s.hora}${!i && onde ? `, ${onde}` : ''}, ${com(s.nomes)}`).join('. E ')}`); continue }
    if (d.anulado && !a.anulado) { por(`Deixa de haver saída${d.anulado.motivo ? `, ${d.anulado.motivo}` : ''}`); continue }
    const nota = d.nota?.trim() ?? '', era = a.nota?.trim() ?? ''
    if (nota !== era) por(nota || `Já não conta a nota que dizia ${era}`)
    if (d.anulado) continue
    if (a.anulado) { por(`Volta a haver saída às ${horas}`); continue }
    if (a.data !== d.data) por(`A saída passou do dia ${numeroDia(a.data)} para o dia ${numeroDia(d.data)}`)
    const de = emparelhar(a.locais, d.locais)
    d.locais.forEach((l, i) => { const k = de[i]; if (k === undefined) por(`Também há saída em ${l || 'outro local'}`); else if (a.locais[k] !== l) por(d.locais.length > 1 && a.locais[k] ? `${a.locais[k]} passa para ${l || 'um local por definir'}` : `O local passa a ser ${l || 'por definir'}`) })
    a.locais.forEach((l, k) => { if (!de.includes(k)) { const quem1 = a.saidas.map((s) => s.nomes[k]).filter((n) => !vazio(n)).map(quem); por(`Deixa de haver saída em ${l || 'um dos locais'}${quem1.length ? `, onde dirigia ${[...new Set(quem1)].join(' e ')}` : ''}`) } })
    for (const s of d.saidas) {
      const b = a.saidas.find((x) => x.id === s.id)
      if (!b) { por(`Nova saída às ${s.hora}, ${com(s.nomes)}`); continue }
      if (b.hora !== s.hora) por(`A saída das ${b.hora} passa para as ${s.hora}`)
      s.nomes.forEach((n, i) => {
        const x = de[i] === undefined ? undefined : b.nomes[de[i]!]
        if ((n.d ?? n.t ?? '') === (x?.d ?? x?.t ?? '')) return
        const onde = d.locais.length > 1 && d.locais[i] ? `, ${d.locais[i]}` : ''
        por(vazio(x) ? `Às ${s.hora}${onde}, dirige ${quem(n)}` : `Às ${s.hora}${onde}, dirige ${quem(n)} em vez de ${quem(x)}`)
      })
    }
    for (const b of a.saidas) if (!d.saidas.some((s) => s.id === b.id)) por(`Deixa de haver saída às ${b.hora}`)
  }
  for (const a of m.publicado.dias) if (!agora.has(a.id) && !a.anulado) r.push({ data: a.data, texto: `Deixa de haver saída${a.saidas.length ? ` às ${a.saidas.map((s) => s.hora).join(' e ')}` : ''}` })
  return r.sort((x, y) => x.data.localeCompare(y.data))
}

export const tituloDia = (data: string) => `${maiuscula(DIAS[deIso(data).getDay()])}, ${numeroDia(data)}`
