import { describe, expect, it } from 'vitest'
import { comPrevia, outrasVezes } from '../src/dados/previa'
import type { Mes } from '../src/dados/tipos'
import { deOndeVem } from '../src/ui/movimento'

const mes: Mes = {
  chave: '2027-01',
  dias: [
    { id: 'a', data: '2027-01-09', locais: ['Casa Norte', 'Casa Sul'], saidas: [{ id: 'a1', hora: '09:30', nomes: [{ d: 'rui' }, { d: 'ana' }] }] },
    { id: 'b', data: '2027-01-16', locais: ['Salão'], saidas: [{ id: 'b1', hora: '14:30', nomes: [{ d: 'leo' }] }] },
    { id: 'c', data: '2027-01-30', locais: ['Salão'], anulado: { motivo: 'Assembleia' }, saidas: [{ id: 'c1', hora: '09:30', nomes: [{ d: 'leo' }] }] },
  ],
}
const aqui = { diaId: 'a', saidaId: 'a1', indice: 1 }, la = { diaId: 'b', saidaId: 'b1', indice: 0 }

describe('ver uma troca antes de a fazer', () => {
  it('mostra os dois nomes trocados e não mexe no que está guardado', () => {
    const antes = structuredClone(mes), m = comPrevia(mes, { aqui, nome: { d: 'leo' }, la, volta: { d: 'ana' } })
    expect(m.dias[0].saidas[0].nomes).toEqual([{ d: 'rui' }, { d: 'leo' }])
    expect(m.dias[1].saidas[0].nomes).toEqual([{ d: 'ana' }])
    expect(mes).toEqual(antes)
    expect(comPrevia(mes, undefined)).toBe(mes)
  })
  it('diz onde mais vai a pessoa, sem o lugar que se está a ver nem os dias sem saída', () => {
    const m = comPrevia(mes, { aqui, nome: { d: 'leo' } })
    expect(outrasVezes(m, 'leo', [aqui]).map((v) => v.data)).toEqual(['2027-01-16'])
    expect(outrasVezes(m, 'leo', [aqui, la])).toEqual([])
    expect(outrasVezes(m, undefined, [])).toEqual([])
  })
})

describe('os nomes a deslizar', () => {
  const s = (txt: string, y: number) => ({ txt, x: 0, y })
  it('cada nome vem do sítio onde estava', () => {
    const r = deOndeVem(new Map([['1', s('Rui', 0)], ['2', s('Ana', 50)]]), new Map([['1', s('Ana', 0)], ['2', s('Rui', 50)]]))
    expect(r.get('1')).toEqual({ x: 0, y: 50 })
    expect(r.get('2')).toEqual({ x: 0, y: -50 })
  })
  it('um nome que entrou de fora não vem de lado nenhum', () => {
    expect(deOndeVem(new Map([['1', s('Rui', 0)]]), new Map([['1', s('Ana', 0)]])).size).toBe(0)
  })
  it('quando muda quase tudo, ninguém desliza', () => {
    const a = 'abcde'.split(''), b = [...a.slice(1), 'a']
    const f = (l: string[]) => new Map(l.map((t, i) => [String(i), s(t, i * 10)]))
    expect(deOndeVem(f(a), f(b)).size).toBe(0)
  })
})
