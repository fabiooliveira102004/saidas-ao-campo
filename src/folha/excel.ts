import { DIAS, diaSemana, feriado, maiuscula, numeroDia, ordenar, semRepetir } from '../dados/calendario'
import { letraSobre } from '../dados/cores'
import { textoNome } from '../dados/distribuir'
import { linhaDoEvento, paraAFolha } from '../dados/eventos'
import type { ConfigFolha, Evento, Mes, Pessoa } from '../dados/tipos'
import { coresDoTom, COR_FERIADO, tomDe, type Tom } from './compor'
import type { Pedaco } from './lerAntigo'

/* Um .xlsx é um zip com ficheiros XML. O navegador já sabe descomprimir, por isso não é preciso nenhuma biblioteca. */

async function abrirZip(b: Uint8Array): Promise<(nome: string) => Promise<string | undefined>> {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength)
  let fim = b.length - 22
  while (fim >= 0 && v.getUint32(fim, true) !== 0x06054b50) fim--
  if (fim < 0) throw new Error('Isto não é um ficheiro do Excel.')
  const onde = new Map<string, { modo: number; tam: number; pos: number }>()
  let p = v.getUint32(fim + 16, true)
  for (let i = v.getUint16(fim + 10, true); i > 0; i--) {
    const n = v.getUint16(p + 28, true)
    onde.set(new TextDecoder().decode(b.subarray(p + 46, p + 46 + n)), { modo: v.getUint16(p + 10, true), tam: v.getUint32(p + 20, true), pos: v.getUint32(p + 42, true) })
    p += 46 + n + v.getUint16(p + 30, true) + v.getUint16(p + 32, true)
  }
  return async (nome) => {
    const f = onde.get(nome)
    if (!f) return
    const ini = f.pos + 30 + v.getUint16(f.pos + 26, true) + v.getUint16(f.pos + 28, true)
    const dados = b.slice(ini, ini + f.tam)
    if (f.modo === 0) return new TextDecoder().decode(dados)
    // Um programa do mês tem poucos KB. Mais do que isto é um ficheiro que não interessa, ou feito para encravar.
    let total = 0
    const limite = new TransformStream<Uint8Array, Uint8Array>({ transform(x, c) { total += x.length; if (total > 30e6) c.error(new Error('Ficheiro grande demais.')); else c.enqueue(x) } })
    return new Response(new Blob([dados]).stream().pipeThrough(new DecompressionStream('deflate-raw')).pipeThrough(limite)).text()
  }
}

const desfazerXml = (t: string) => t.replace(/&(lt|gt|quot|apos|amp|#\d+|#x[\da-f]+);/gi, (_, c: string) => (c[0] === '#' ? String.fromCodePoint(c[1] === 'x' ? parseInt(c.slice(2), 16) : Number(c.slice(1))) : { lt: '<', gt: '>', quot: '"', apos: "'", amp: '&' }[c.toLowerCase()]!))
const textoDe = (xml: string) => desfazerXml([...xml.replace(/<rPh[\s\S]*?<\/rPh>/g, '').matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((m) => m[1]).join(''))
const atributo = (xml: string, n: string) => { const m = xml.match(new RegExp(`\\s${n}="([^"]*)"`)); return m ? desfazerXml(m[1]) : undefined }
const coluna = (ref: string) => [...ref.replace(/\d/g, '')].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1

/** Cada folha do livro, com as células como pedaços de texto no sítio delas, para o mesmo leitor dos PDFs as entender. */
export async function lerLivro(bytes: Uint8Array): Promise<{ nome: string; pedacos: Pedaco[] }[]> {
  const ler = await abrirZip(bytes)
  const partilhados = [...((await ler('xl/sharedStrings.xml')) ?? '').matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => textoDe(m[1]))
  const livro = (await ler('xl/workbook.xml')) ?? ''
  const ligacoes = new Map([...((await ler('xl/_rels/workbook.xml.rels')) ?? '').matchAll(/<Relationship\s[^>]*>/g)].map((m) => [atributo(m[0], 'Id'), atributo(m[0], 'Target')]))
  const saida: { nome: string; pedacos: Pedaco[] }[] = []
  for (const [f] of livro.matchAll(/<sheet\s[^>]*>/g)) {
    const alvo = ligacoes.get(atributo(f, 'r:id')), nome = atributo(f, 'name') ?? ''
    const xml = alvo && (await ler(alvo.startsWith('/') ? alvo.slice(1) : `xl/${alvo}`))
    if (!xml) continue
    const juntas = new Map([...xml.matchAll(/<mergeCell\s[^>]*>/g)].map((m) => { const [a, b] = (atributo(m[0], 'ref') ?? '').split(':'); return [a, coluna(b ?? a) - coluna(a) + 1] }))
    const pedacos: Pedaco[] = [{ txt: nome, x: 0, y: -18, w: 80 }]
    for (const c of xml.matchAll(/<c\s([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const ref = atributo(` ${c[1]}`, 'r'), tipo = atributo(` ${c[1]}`, 't'), cru = c[2]?.match(/<v>([\s\S]*?)<\/v>/)?.[1]
      if (!ref || !c[2]) continue
      let txt = tipo === 's' ? (partilhados[Number(cru)] ?? '') : tipo === 'inlineStr' ? textoDe(c[2]) : desfazerXml(cru ?? '')
      if (!tipo || tipo === 'n') txt = numero(Number(cru))
      const linhas = txt.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)
      linhas.forEach((l, i) => pedacos.push({ txt: l, x: coluna(ref) * 120, y: Number(ref.replace(/\D/g, '')) * 40 + i * 12, w: (juntas.get(ref) ?? 1) * 120 - 30 }))
    }
    saida.push({ nome, pedacos })
  }
  return saida
}

/** O Excel guarda as horas como parte do dia e as datas como dias desde 1900. */
function numero(n: number): string {
  if (!Number.isFinite(n)) return ''
  if (n > 0 && n < 1) { const m = Math.round(n * 1440); return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}` }
  if (n > 36000 && n < 73000) return String(new Date(Math.round((Math.floor(n) - 25569) * 86400000)).getUTCDate())
  return String(n)
}

const CRC = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0 })
const crc = (b: Uint8Array) => { let c = ~0; for (const x of b) c = CRC[(c ^ x) & 255] ^ (c >>> 8); return ~c >>> 0 }
function fazerZip(ficheiros: [string, string][]): Uint8Array {
  const partes: Uint8Array[] = [], indice: Uint8Array[] = []
  let pos = 0
  const cab = (tam: number, f: (v: DataView) => void) => { const b = new Uint8Array(tam); f(new DataView(b.buffer)); return b }
  for (const [nome, texto] of ficheiros) {
    const n = new TextEncoder().encode(nome), d = new TextEncoder().encode(texto), c = crc(d)
    const comum = (v: DataView, i: number) => { v.setUint16(i, 20, true); v.setUint16(i + 2, 0x800, true); v.setUint16(i + 8, 0x21, true); v.setUint32(i + 10, c, true); v.setUint32(i + 14, d.length, true); v.setUint32(i + 18, d.length, true); v.setUint16(i + 22, n.length, true) }
    partes.push(cab(30, (v) => { v.setUint32(0, 0x04034b50, true); comum(v, 4) }), n, d)
    indice.push(cab(46, (v) => { v.setUint32(0, 0x02014b50, true); v.setUint16(4, 20, true); comum(v, 6); v.setUint32(42, pos, true) }), n)
    pos += 30 + n.length + d.length
  }
  const tam = indice.reduce((s, x) => s + x.length, 0)
  const tudo = [...partes, ...indice, cab(22, (v) => { v.setUint32(0, 0x06054b50, true); v.setUint16(8, ficheiros.length, true); v.setUint16(10, ficheiros.length, true); v.setUint32(12, tam, true); v.setUint32(16, pos, true) })]
  const r = new Uint8Array(tudo.reduce((s, x) => s + x.length, 0))
  let i = 0
  for (const x of tudo) { r.set(x, i); i += x.length }
  return r
}

const xml = (t: string) => t.replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' })[c]!).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
const CABECA = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'

/** Os estilos da hora e dos nomes, pela ordem em que estão no fim do ficheiro. */
const ESTILO: Record<Tom, [number, number]> = { manhas: [7, 8], tardes: [9, 10], zoom: [16, 17] }

/** A mesma tabela que se costuma fazer à mão, para quem quiser continuar no Excel. Lê-se de volta sem perder nada. */
export function escreverExcel(mes: Mes, titulo: string, pessoas: Pessoa[], cfg: ConfigFolha, /** O feriado do concelho, MM-DD. */ concelho?: string, eventos: Evento[] = []): Uint8Array {
  const n = Math.max(1, ...mes.dias.map((d) => d.locais.length))
  const letra = (i: number) => String.fromCharCode(65 + i), fim = letra(1 + n)
  const linhas: string[] = [], juntas: string[] = []
  let r = 0
  const cel = (c: number, v: string | number, s: number) => (typeof v === 'number' ? `<c r="${letra(c)}${r}" s="${s}"><v>${v}</v></c>` : `<c r="${letra(c)}${r}" s="${s}" t="inlineStr"><is><t xml:space="preserve">${xml(v)}</t></is></c>`)
  const linha = (alto: number, ...c: string[]) => linhas.push(`<row r="${r}" ht="${alto}" customHeight="1">${c.join('')}</row>`)
  const cheia = (de: number, s: number) => Array.from({ length: 2 + n - de }, (_, i) => cel(de + i, '', s))
  r++; linha(34, cel(0, titulo, 1)); juntas.push(`A1:${fim}1`)
  r++; linha(22, cel(0, cfg.cabDia, 2), cel(1, '', 2), cel(2, cfg.cabLocal, 2), ...cheia(3, 2)); juntas.push('A2:B2'); if (n > 1) juntas.push(`C2:${fim}2`)
  for (const d of semRepetir(ordenar(mes.dias))) {
    if (d.anulado && !cfg.mostrarAnulados) continue
    const um = d.locais.length === 1 || !!d.anulado
    const fer = cfg.destacarFeriados && !!feriado(d.data, concelho)
    const [sDia, sNumero] = cfg.destacarDia || fer ? (fer ? [13, 14] : [11, 12]) : [3, 5]
    r++
    linha(20, cel(0, maiuscula(DIAS[diaSemana(d.data)]), sDia), cel(1, '', sDia), ...(d.anulado ? [cel(2, ['Sem saída', d.anulado.motivo].filter(Boolean).join(', '), 4)] : d.locais.map((l, i) => cel(2 + i, l, 4))), ...(n > 1 && um ? cheia(3, 4) : []))
    juntas.push(`A${r}:B${r}`); if (n > 1 && um) juntas.push(`C${r}:${fim}${r}`)
    const saidas = d.anulado ? [undefined] : d.saidas
    saidas.forEach((s, i) => {
      r++
      const [h, m] = (s?.hora ?? '0:0').split(':').map(Number)
      const [sHora, sNome] = !s || !cfg.coresHora ? [6, 5] : ESTILO[tomDe(s.hora, d.locais)]
      linha(20, i ? cel(0, '', sNumero) : cel(0, numeroDia(d.data), sNumero), s ? cel(1, (h * 60 + m) / 1440, sHora) : cel(1, '', 5), ...(s ? s.nomes.map((x, j) => cel(2 + j, textoNome(x, pessoas), sNome)) : [cel(2, '', 5)]), ...(n > 1 && um ? cheia(3, sNome) : []))
      if (n > 1 && um) juntas.push(`C${r}:${fim}${r}`)
    })
    if (d.nota?.trim()) { r++; linha(20, cel(0, 'Nota', 5), cel(1, '', 5), cel(2, d.nota.trim(), 5), ...(n > 1 ? cheia(3, 5) : [])); if (n > 1) juntas.push(`C${r}:${fim}${r}`) }
  }
  // Os eventos ficam afastados da tabela, para ninguém os confundir com a nota do último dia.
  const doMes = paraAFolha(mes, eventos, cfg)
  if (doMes.length) r += 2
  for (const v of doMes) { r++; linha(20, cel(0, linhaDoEvento(v), 15)); juntas.push(`A${r}:${fim}${r}`) }
  const cor = (c: string) => `FF${c.replace('#', '').toUpperCase()}`
  const borda = '<border><left style="thin"><color rgb="FFBFC8D1"/></left><right style="thin"><color rgb="FFBFC8D1"/></right><top style="thin"><color rgb="FFBFC8D1"/></top><bottom style="thin"><color rgb="FFBFC8D1"/></bottom><diagonal/></border>'
  const estilo = (letraN: number, fundo: number, b: number, fmt = 0) => `<xf numFmtId="${fmt}" fontId="${letraN}" fillId="${fundo}" borderId="${b}" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>`
  const manha = coresDoTom(cfg, 'manhas'), tarde = coresDoTom(cfg, 'tardes'), zoom = coresDoTom(cfg, 'zoom')
  const letraXml = (tam: number, b: boolean, c?: string) => `<font>${b ? '<b/>' : ''}<sz val="${tam}"/>${c ? `<color rgb="${cor(c)}"/>` : ''}<name val="Cambria"/></font>`
  const letras = [letraXml(12, false), letraXml(16, true), letraXml(12, true, letraSobre(cfg.cor)), letraXml(12, true, cfg.corDia), letraXml(12, true), letraXml(16, true, letraSobre(cfg.cor)), letraXml(12, true, manha.letra), letraXml(12, true, tarde.letra), letraXml(12, true, '#FFFFFF'), letraXml(16, true, '#FFFFFF'), letraXml(12, true, zoom.letra)]
  const fundos = [cfg.cor, '#E9EEF4', manha.forte, manha.claro, tarde.forte, tarde.claro, COR_FERIADO, zoom.forte, zoom.claro].map((c) => `<fill><patternFill patternType="solid"><fgColor rgb="${cor(c)}"/></patternFill></fill>`)
  /* Pela ordem em que as células os usam. 1 título, 2 cabeçalho, 3 dia, 4 local, 5 nome, 6 hora, 7 e 8 manhã, 9 e 10 tarde, 11 e 12 dia em destaque, 13 e 14 feriado, 15 eventos, 16 e 17 Zoom. */
  const estilos = [estilo(1, 0, 0), estilo(2, 2, 1), estilo(3, 3, 1), estilo(4, 3, 1), estilo(0, 0, 1), estilo(0, 0, 1, 164), estilo(6, 4, 1, 164), estilo(0, 5, 1), estilo(7, 6, 1, 164), estilo(0, 7, 1), estilo(2, 2, 1), estilo(5, 2, 1), estilo(8, 8, 1), estilo(9, 8, 1), estilo(4, 0, 0), estilo(10, 9, 1, 164), estilo(0, 10, 1)]
  return fazerZip([
    ['[Content_Types].xml', `${CABECA}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`],
    ['_rels/.rels', `${CABECA}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `${CABECA}<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${xml(titulo.replace(/[[\]:*?/\\]/g, ' ').slice(-31).trim())}" sheetId="1" r:id="rId1"/></sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels', `${CABECA}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`],
    ['xl/styles.xml', `${CABECA}<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="hh:mm"/></numFmts><fonts count="${letras.length}">${letras.join('')}</fonts><fills count="${fundos.length + 2}"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>${fundos.join('')}</fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border>${borda}</borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="${estilos.length + 1}"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>${estilos.join('')}</cellXfs></styleSheet>`],
    ['xl/worksheets/sheet1.xml', `${CABECA}<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><cols><col min="1" max="1" width="9" customWidth="1"/><col min="2" max="2" width="11" customWidth="1"/><col min="3" max="${2 + n}" width="${n > 1 ? 30 : 46}" customWidth="1"/></cols><sheetData>${linhas.join('')}</sheetData><mergeCells count="${juntas.length}">${juntas.map((j) => `<mergeCell ref="${j}"/>`).join('')}</mergeCells><printOptions horizontalCentered="1"/><pageMargins left="0.5" right="0.5" top="0.5" bottom="0.5" header="0.3" footer="0.3"/><pageSetup paperSize="${cfg.papel === 'a4' ? 9 : 1}" fitToWidth="1" fitToHeight="1"/></worksheet>`],
  ])
}
