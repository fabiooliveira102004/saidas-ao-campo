import type { Tema } from './tipos'

/*
 * Os títulos dos discursos públicos, lidos do ficheiro S-34 da JW Library. É um zip com outro zip dentro, e lá está uma base
 * de dados SQLite. Lê-se só o número e o título de cada um, aqui no aparelho. O texto dos esboços vem fechado e não se toca nele.
 */

const texto = new TextDecoder()
const vista = (b: Uint8Array) => new DataView(b.buffer, b.byteOffset, b.byteLength)

/** O primeiro ficheiro de um zip que servir. */
export async function doZip(b: Uint8Array, serve: (nome: string) => boolean): Promise<Uint8Array | undefined> {
  const v = vista(b)
  let fim = b.length - 22
  while (fim >= 0 && v.getUint32(fim, true) !== 0x06054b50) fim--
  if (fim < 0) return undefined
  let p = v.getUint32(fim + 16, true)
  for (let i = v.getUint16(fim + 10, true); i > 0 && p + 46 <= b.length && v.getUint32(p, true) === 0x02014b50; i--) {
    const n = v.getUint16(p + 28, true), nome = texto.decode(b.subarray(p + 46, p + 46 + n))
    if (serve(nome)) {
      const metodo = v.getUint16(p + 10, true), tamanho = v.getUint32(p + 20, true), onde = v.getUint32(p + 42, true), dados = onde + 30 + v.getUint16(onde + 26, true) + v.getUint16(onde + 28, true), cru = b.subarray(dados, dados + tamanho)
      if (!metodo) return cru
      if (metodo !== 8) return undefined
      return new Uint8Array(await new Response(new Blob([cru as BlobPart]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer())
    }
    p += 46 + n + v.getUint16(p + 30, true) + v.getUint16(p + 32, true)
  }
  return undefined
}

/** As linhas de uma tabela de um ficheiro SQLite. Só faz o que é preciso para ler títulos, para não trazer uma biblioteca inteira. */
export function linhasSqlite(b: Uint8Array, tabela: string, colunas: string[]): (string | number | null)[][] {
  if (texto.decode(b.subarray(0, 15)) !== 'SQLite format 3') throw new Error('não é SQLite')
  const v = vista(b), pagina = v.getUint16(16) === 1 ? 65536 : v.getUint16(16), util = pagina - b[20], letras = v.getUint32(56) === 1 ? texto : new TextDecoder(v.getUint32(56) === 2 ? 'utf-16le' : 'utf-16be')
  /** Um número escrito com poucos bytes. Devolve também onde acaba. */
  const numero = (d: Uint8Array, p: number): [number, number] => { let n = 0; for (let i = 0; i < 8; i++) { const x = d[p + i]; n = n * 128 + (x & 127); if (x < 128) return [n, p + i + 1] } return [n * 256 + d[p + 8], p + 9] }
  const registo = (p: number): Uint8Array => {
    const [total, a] = numero(b, p), [, inicio] = numero(b, a), max = util - 35
    if (total <= max) return b.subarray(inicio, inicio + total)
    // O que não cabe na página continua noutras, em fila.
    const min = Math.floor(((util - 12) * 32) / 255) - 23, k = min + ((total - min) % (util - 4)), aqui = k <= max ? k : min, d = new Uint8Array(total)
    d.set(b.subarray(inicio, inicio + aqui))
    let feito = aqui, segue = v.getUint32(inicio + aqui)
    while (segue && feito < total) { const o = (segue - 1) * pagina, n = Math.min(util - 4, total - feito); d.set(b.subarray(o + 4, o + 4 + n), feito); feito += n; segue = v.getUint32(o) }
    return d
  }
  const valores = (d: Uint8Array): (string | number | null)[] => {
    const r: (string | number | null)[] = []
    let [cabeca, p] = numero(d, 0), corpo = cabeca
    while (p < cabeca) {
      const [t, q] = numero(d, p); p = q
      const n = t >= 12 ? Math.floor((t - 12) / 2) : [0, 1, 2, 3, 4, 6, 8, 8, 0, 0][t] ?? 0, parte = d.subarray(corpo, corpo + n)
      r.push(t >= 12 ? (t % 2 ? letras.decode(parte) : null) : t === 8 || t === 9 ? t - 8 : t >= 1 && t <= 6 ? parte.reduce((s, x) => s * 256 + x, 0) : null)
      corpo += n
    }
    return r
  }
  const ler = (raiz: number, fundo = 0): (string | number | null)[][] => {
    if (fundo > 20) return []
    const o = (raiz - 1) * pagina, h = o + (raiz === 1 ? 100 : 0), tipo = b[h], n = v.getUint16(h + 3), folha = tipo === 13
    if (!folha && tipo !== 5) return []
    const celulas = Array.from({ length: n }, (_, i) => o + v.getUint16(h + (folha ? 8 : 12) + i * 2))
    return folha ? celulas.map((c) => valores(registo(c))) : [...celulas.map((c) => v.getUint32(c)), v.getUint32(h + 8)].flatMap((f) => ler(f, fundo + 1))
  }
  const mestre = ler(1).find((r) => r[0] === 'table' && r[1] === tabela)
  if (!mestre) return []
  const nomes = String(mestre[4]).replace(/^[^(]*\(/, '').split(',').map((c) => c.trim().split(/\s+/)[0].replace(/["`[\]]/g, '')), quais = colunas.map((c) => nomes.indexOf(c))
  return ler(Number(mestre[3])).map((r) => quais.map((i) => r[i] ?? null))
}

const LINHA = /^\s*(?:n\.?\s*[ºo°]\s*)?(\d{1,3})\s*[.\-–—:)\t]?\s*(\S.*?)\s*$/i
/** Uma lista escrita, com um discurso por linha. O número vem primeiro. */
export function temasDoTexto(t: string): Tema[] {
  const l = new Map<string, Tema>()
  for (const linha of t.split('\n')) { const m = LINHA.exec(linha); if (m && Number(m[1]) > 0 && /\p{L}/u.test(m[2])) l.set(String(Number(m[1])), { id: String(Number(m[1])), titulo: m[2].slice(0, 200) }) }
  return [...l.values()].sort((a, b) => Number(a.id) - Number(b.id))
}

/** Os temas de um ficheiro .jwpub ou de um texto. Uma lista vazia quer dizer que não era este o ficheiro. */
export async function lerFicheiroTemas(f: Blob): Promise<Tema[]> {
  const b = new Uint8Array(await f.arrayBuffer())
  if (b[0] !== 0x50 || b[1] !== 0x4b) return temasDoTexto(texto.decode(b))
  const manifesto = await doZip(b, (n) => n === 'manifest.json'), symbol = manifesto && JSON.parse(texto.decode(manifesto))?.publication?.symbol
  if (!/^S-34/i.test(String(symbol ?? ''))) return []
  const dentro = await doZip(b, (n) => n === 'contents'), base = dentro && (await doZip(dentro, (n) => n.endsWith('.db')))
  return base ? temasDoTexto(linhasSqlite(base, 'Document', ['Title']).map((r) => r[0] ?? '').join('\n')) : []
}
