import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { crc32, deflateRawSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { estadoVazio } from '../src/dados/inicial'
import { lerFicheiroTemas, linhasSqlite, temasDoTexto } from '../src/dados/jwpub'
import { lerTema } from '../src/dados/leitores'
import { numeroDoTema, temaRepetido } from '../src/dados/oradores'
import { porExtenso, procurarTemas, trocarTemas, variosTemas, vezesDosTemas } from '../src/dados/temas'

/** Um zip pequeno, feito à mão. */
function zip(ficheiros: [string, Uint8Array][], fechado = true): Uint8Array {
  const partes: Buffer[] = [], indice: Buffer[] = []
  let onde = 0
  for (const [nome, dados] of ficheiros) {
    const n = Buffer.from(nome), d = fechado ? deflateRawSync(dados) : Buffer.from(dados), a = Buffer.alloc(30), c = Buffer.alloc(46), soma = crc32(dados)
    a.writeUInt32LE(0x04034b50, 0); a.writeUInt16LE(fechado ? 8 : 0, 8); a.writeUInt32LE(soma, 14); a.writeUInt32LE(d.length, 18); a.writeUInt32LE(dados.length, 22); a.writeUInt16LE(n.length, 26)
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(fechado ? 8 : 0, 10); c.writeUInt32LE(soma, 16); c.writeUInt32LE(d.length, 20); c.writeUInt32LE(dados.length, 24); c.writeUInt16LE(n.length, 28); c.writeUInt32LE(onde, 42)
    partes.push(a, n, d); indice.push(c, n); onde += 30 + n.length + d.length
  }
  const i = Buffer.concat(indice), f = Buffer.alloc(22)
  f.writeUInt32LE(0x06054b50, 0); f.writeUInt16LE(ficheiros.length, 8); f.writeUInt16LE(ficheiros.length, 10); f.writeUInt32LE(i.length, 12); f.writeUInt32LE(onde, 16)
  return new Uint8Array(Buffer.concat([...partes, i, f]))
}
function base(titulos: string[]): Uint8Array {
  const pasta = mkdtempSync(join(tmpdir(), 'temas-')), f = join(pasta, 'a.db'), d = new DatabaseSync(f)
  d.exec('CREATE TABLE Outra (x TEXT); CREATE TABLE Document (DocumentId INTEGER PRIMARY KEY, Class TEXT, Title TEXT, Content BLOB)')
  const p = d.prepare('INSERT INTO Document (Class, Title, Content) VALUES (?, ?, ?)')
  titulos.forEach((t) => p.run('1', t, Buffer.alloc(3000, 7)))
  d.close()
  const b = new Uint8Array(readFileSync(f)); rmSync(pasta, { recursive: true })
  return b
}
const TITULOS = Array.from({ length: 60 }, (_, i) => `${i + 1}. Tema inventado número ${i + 1}`)
const pub = (symbol: string, fechado = true) => new Blob([zip([['manifest.json', Buffer.from(JSON.stringify({ publication: { symbol } }))], ['contents', zip([['foto.jpg', new Uint8Array(50)], ['x.db', base(['Prefácio', ...TITULOS])]], fechado)]], fechado) as BlobPart])

describe('os temas do ficheiro', () => {
  it('lê o número e o título de cada discurso, mesmo com muitas páginas', async () => {
    const l = await lerFicheiroTemas(pub('S-34'))
    expect(l).toHaveLength(60); expect(l[0]).toEqual({ id: '1', titulo: 'Tema inventado número 1' }); expect(l.at(-1)!.id).toBe('60')
    expect(await lerFicheiroTemas(pub('S-34', false))).toEqual(l)
  })
  it('não aceita outra publicação nem um ficheiro estragado', async () => {
    expect(await lerFicheiroTemas(pub('mwb26'))).toEqual([])
    expect(await lerFicheiroTemas(new Blob([new Uint8Array([0x50, 0x4b, 1, 2, 3])]))).toEqual([])
  })
  it('segue um título que não cabe numa página da base de dados', () => {
    const grande = `7. ${'palavra '.repeat(1500)}fim`
    expect(linhasSqlite(base([grande]), 'Document', ['Title'])).toEqual([[grande]])
    expect(linhasSqlite(base([]), 'NaoHa', ['Title'])).toEqual([])
  })
  it('também lê uma lista escrita, com um por linha', () => {
    expect(temasDoTexto('Lista de 2027\n2 - Segundo\nn.º 1 Primeiro\n10) Décimo\n5\n\n2. Segundo de novo')).toEqual([{ id: '1', titulo: 'Primeiro' }, { id: '2', titulo: 'Segundo de novo' }, { id: '10', titulo: 'Décimo' }])
  })
})

describe('escolher o tema pelo número', () => {
  const com = () => { const e = estadoVazio(); e.temas = temasDoTexto('5. A casa nova\n12. O rio claro\n50. A árvore'); return e }
  it('o número sozinho traz o título, e o resto fica como se escreveu', () => {
    const e = com()
    expect(porExtenso(e, '12')).toBe('12. O rio claro'); expect(porExtenso(e, 'n.º 5')).toBe('5. A casa nova'); expect(porExtenso(e, '99')).toBe('99'); expect(porExtenso(e, ' Uma coisa ')).toBe('Uma coisa')
    expect(variosTemas(e, '5, 12 e 50')).toEqual(['5. A casa nova', '12. O rio claro', '50. A árvore']); expect(variosTemas(e, 'Um título, com vírgula')).toEqual(['Um título, com vírgula'])
  })
  it('um número a meio de um título não é o número do discurso', () => {
    expect(['12', '12. O rio', 'n.º 12', 'Nº 12 O rio', '#12', '012'].map(numeroDoTema)).toEqual(Array(6).fill('12'))
    expect(['Os 10 conselhos', 'As 3 casas', '1914, o ano', ''].map(numeroDoTema)).toEqual(['', '', '', ''].map(() => undefined))
  })
  it('procura pelo princípio do número ou por uma palavra sem acentos', () => {
    const e = com()
    expect(procurarTemas(e, '5').map((t) => t.id)).toEqual(['5', '50']); expect(procurarTemas(e, 'arvore').map((t) => t.id)).toEqual(['50']); expect(procurarTemas(e, '')).toHaveLength(3)
  })
  it('sabe quando se ouviu e quando se vai ouvir, e avisa se for há pouco', () => {
    const e = com()
    e.reunioes = [{ id: 'f', tipo: 'fim', dia: 0, hora: '10:00', local: 'Salão' }]
    e.temas[0].feito = '2026-11-01'
    e.discursos = [{ id: '2026-12-07', orador: 'a', tema: '12. O rio claro', confirmado: true }, { id: '2027-01-11', orador: 'a', tema: '12', confirmado: false }]
    const v = vezesDosTemas(e, '2027-01-02')
    expect(v.get('5')).toEqual({ ultima: '2026-11-01' }); expect(v.get('12')).toEqual({ ultima: '2026-12-13', proxima: '2027-01-17' }); expect(v.get('50')).toBeUndefined()
    expect(vezesDosTemas(e, '2027-01-02', '2027-01-11').get('12')).toEqual({ ultima: '2026-12-13' })
    expect(temaRepetido(e, '5', '2027-01-04')).toBe('2026-11-01'); expect(temaRepetido(e, '50', '2027-01-04')).toBeUndefined()
  })
  it('uma lista nova muda os títulos e guarda as datas', () => {
    const e = com(); e.temas[1].feito = '2026-05-03'
    trocarTemas(e, temasDoTexto('12. O rio limpo\n60. Outro'))
    expect(e.temas).toEqual([{ id: '12', titulo: 'O rio limpo', feito: '2026-05-03' }, { id: '60', titulo: 'Outro' }])
  })
  it('não guarda um tema sem número ou sem título', () => {
    expect(lerTema({ id: '3', titulo: 'Bom', feito: 'ontem' })).toEqual({ id: '3', titulo: 'Bom' })
    expect(lerTema({ id: 'x', titulo: 'Mau' })).toBeUndefined(); expect(lerTema({ id: '3' })).toBeUndefined()
  })
})
