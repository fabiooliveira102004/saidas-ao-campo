import { describe, expect, it } from 'vitest'
import { clarear, letraSobre } from '../src/dados/cores'
import { estadoExemplo } from '../src/dados/inicial'
import { FOLHA_PADRAO, lerFolha, lerMes } from '../src/dados/leitores'
import type { ConfigFolha } from '../src/dados/tipos'
import { compor, COR_FERIADO, coresDoTom } from '../src/folha/compor'

const mes = lerMes('2026-12', { dias: [
  { id: 'a', data: '2026-12-08', locais: ['Salão'], saidas: [{ id: 'a1', hora: '09:30', nomes: [{ t: 'Rui Dias' }] }] },
  { id: 'b', data: '2026-12-12', locais: ['Salão'], saidas: [{ id: 'b1', hora: '09:30', nomes: [{ t: 'Ivo Reis' }] }, { id: 'b2', hora: '14:30', nomes: [{ t: 'Abel Moura' }] }] },
] })
const folha = (cfg: Partial<ConfigFolha> = {}, m = mes) => compor(m, estadoExemplo().pessoas, { ...FOLHA_PADRAO, ...cfg }, (t, tam) => t.length * tam * 0.5)
const textos = (c: ReturnType<typeof folha>) => c.elementos.flatMap((e) => (e.t === 'texto' ? [e] : []))
/** A cor que fica por baixo de um texto, ou seja a do último retângulo pintado nesse sítio. */
const fundo = (c: ReturnType<typeof folha>, txt: string) => {
  const t = textos(c).find((e) => e.txt === txt)!, x = t.x + t.largura / 2, y = t.y - t.tam * 0.3
  return c.elementos.slice(0, c.elementos.indexOf(t)).flatMap((e) => (e.t === 'ret' && e.x <= x && e.x + e.w >= x && e.y <= y && e.y + e.h >= y ? [e.cor] : [])).at(-1)
}

describe('cores da folha', () => {
  for (const modelo of ['classico', 'semanas', 'lista'] as const) {
    it(`a manhã e a tarde têm cores diferentes (${modelo})`, () => {
      const c = folha({ modelo })
      expect(fundo(c, '14:30')).toBe(FOLHA_PADRAO.corTarde)
      expect(fundo(c, '09:30')).toBe(FOLHA_PADRAO.corManha)
      expect(fundo(c, 'Ivo Reis')).toBe(coresDoTom(FOLHA_PADRAO, 'manhas').claro)
      expect(fundo(c, 'Abel Moura')).toBe(coresDoTom(FOLHA_PADRAO, 'tardes').claro)
      expect(textos(c).map((e) => e.txt)).toEqual(expect.arrayContaining(['Manhã', 'Tarde']))
    })
    it(`o dia fica em fundo cheio e o feriado noutra cor (${modelo})`, () => {
      const c = folha({ modelo })
      expect([fundo(c, '12'), fundo(c, '8')]).toEqual([FOLHA_PADRAO.cor, COR_FERIADO])
      expect(textos(c).find((e) => e.txt === '12')!.cor).toBe('#FFFFFF')
      expect(fundo(folha({ modelo, destacarFeriados: false }), '8')).toBe(FOLHA_PADRAO.cor)
    })
    it(`desligadas, a folha fica branca como antes (${modelo})`, () => {
      const c = folha({ modelo, coresHora: false, destacarDia: false, destacarFeriados: false }), cores = new Set(c.elementos.flatMap((e) => (e.t === 'ret' ? [e.cor] : [])))
      for (const cor of [FOLHA_PADRAO.corManha, FOLHA_PADRAO.corTarde, COR_FERIADO]) expect(cores.has(cor)).toBe(false)
      expect(textos(c).some((e) => e.txt === 'Manhã')).toBe(false)
      expect(textos(c).find((e) => e.txt === '12')!.cor).toBe(FOLHA_PADRAO.corDia)
    })
  }
  it('a legenda só fala do que há no mês', () => {
    const so = lerMes('2026-12', { dias: [mes.dias[0]] })
    expect(textos(folha({}, so)).map((e) => e.txt)).toContain('Manhã')
    expect(textos(folha({}, so)).map((e) => e.txt)).not.toContain('Tarde')
  })
  it('a saída por Zoom tem uma cor só dela, na folha e na legenda', () => {
    const m = lerMes('2027-01', { dias: [
      { id: 'z', data: '2027-01-05', locais: ['Zoom'], saidas: [{ id: 'z1', hora: '15:15', nomes: [{ t: 'Rui Dias' }] }] },
      { id: 'q', data: '2027-01-07', locais: ['Salão'], saidas: [{ id: 'q1', hora: '15:00', nomes: [{ t: 'Ivo Reis' }] }] },
      { id: 'j', data: '2027-01-12', locais: ['Salão/Zoom'], saidas: [{ id: 'j1', hora: '09:30', nomes: [{ t: 'Abel Moura' }] }] },
    ] })
    for (const modelo of ['classico', 'semanas', 'lista'] as const) {
      const c = folha({ modelo }, m)
      expect([fundo(c, '15:15'), fundo(c, 'Rui Dias'), fundo(c, '15:00'), fundo(c, '09:30')]).toEqual([FOLHA_PADRAO.corZoom, coresDoTom(FOLHA_PADRAO, 'zoom').claro, FOLHA_PADRAO.corTarde, FOLHA_PADRAO.corManha])
      expect(textos(c).map((e) => e.txt)).toContain('Zoom')
      expect(fundo(folha({ modelo, corZoom: '#EFD3E4' }, m), '15:15')).toBe('#EFD3E4')
      expect(fundo(folha({ modelo, coresHora: false }, m), '15:15')).not.toBe(FOLHA_PADRAO.corZoom)
    }
    expect(textos(folha()).map((e) => e.txt)).not.toContain('Zoom')
  })
  it('a letra lê-se em cima de qualquer cor escolhida', () => {
    expect([letraSobre('#FFE29A'), letraSobre('#C3D5FA'), letraSobre('#215C98'), letraSobre('#000000'), letraSobre('#FFFFFF')]).toEqual(['#000000', '#000000', '#FFFFFF', '#FFFFFF', '#000000'])
    expect([clarear('#000000', 0), clarear('#000000', 1)]).toEqual(['#000000', '#FFFFFF'])
  })
  it('uma folha guardada antes destas cores abre com elas, e uma cor estragada volta à de início', () => {
    expect(lerFolha({ titulo: 'O nosso' })).toMatchObject({ titulo: 'O nosso', coresHora: true, destacarDia: true, corManha: FOLHA_PADRAO.corManha })
    expect(lerFolha({ corTarde: 'azul', coresHora: false })).toMatchObject({ corTarde: FOLHA_PADRAO.corTarde, coresHora: false })
  })
})
