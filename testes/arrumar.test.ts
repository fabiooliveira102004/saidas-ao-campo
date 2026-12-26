import { describe, expect, it } from 'vitest'
import { cargosArrumados, cargosPadrao } from '../src/dados/cargos'
import { DA_CONGREGACAO, porReuniao } from '../src/dados/papeis'

describe('as listas compridas, arrumadas', () => {
  it('as partes vêm por reunião e pelas secções do programa, sem faltar nenhuma', () => {
    const l = porReuniao(DA_CONGREGACAO), todas = l.flatMap((b) => b.seccoes.flatMap((s) => s.partes))
    expect(l.map((b) => b.de)).toEqual(['meio', 'fim', 'ambas'])
    expect(todas).toHaveLength(DA_CONGREGACAO.length); expect(new Set(todas).size).toBe(todas.length)
    for (const b of l) for (const s of b.seccoes) for (const p of s.partes) expect(p.de ?? 'ambas').toBe(b.de)
    expect(l[0].seccoes.map((s) => s.t).filter(Boolean)).toEqual(['Tesouros da Palavra de Deus', 'Empenhe-se no Ministério', 'Viver como Cristãos'])
  })
  it('as orações ficam as duas no mesmo sítio', () => {
    const s = porReuniao(DA_CONGREGACAO).at(-1)!.seccoes.find((y) => y.partes.some((p) => p.v === 'oracao-inicial'))!
    expect(s.partes.map((p) => p.v)).toEqual(['oracao-inicial', 'oracao-final'])
  })
  it('os cargos vêm por assunto, cada um uma vez', () => {
    const c = cargosPadrao(), l = cargosArrumados(c)
    expect(l.slice(0, 3).map((g) => [g.t, g.cargos.map((x) => x.id)])).toEqual([['Nomeação', ['anciao', 'servo']], ['Publicadores', ['publicador', 'nao-batizado', 'inativo']], ['Pioneiros', ['pioneiro-auxiliar', 'pioneiro-regular', 'pioneiro-especial']]])
    expect(l.flatMap((g) => g.cargos).map((x) => x.id).sort()).toEqual(c.map((x) => x.id).sort())
  })
  it('um cargo do serviço de campo criado pela congregação muda o título desse grupo', () => {
    const c = [...cargosPadrao(), { id: 'novo', nome: 'Missionário', tipo: 'situacao' as const, acesso: [], ordem: 99 }]
    expect(cargosArrumados(c)[2].t).toBe('Serviço de campo')
  })
})
