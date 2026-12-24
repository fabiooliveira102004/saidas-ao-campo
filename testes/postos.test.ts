import { describe, expect, it } from 'vitest'
import { cargosPadrao } from '../src/dados/cargos'
import { propor } from '../src/dados/designar'
import { estadoVazio } from '../src/dados/inicial'
import { podeFazer } from '../src/dados/papeis'
import { novaPessoa } from '../src/dados/pessoas'
import { cargosDosPostos, comPostos, porPostos, POSTOS, postosDoCargo } from '../src/dados/postos'
import { encontroNovo } from '../src/dados/reunioes'
import type { Estado } from '../src/dados/tipos'

/** Uma congregação antiga, de antes de haver microfones e palco na lista de cargos. */
function antiga(...ids: string[]): Estado {
  const e = estadoVazio()
  e.cargos = cargosPadrao().filter((c) => !['microfones', 'palco'].includes(c.id))
  e.pessoas = ids.map((id) => novaPessoa(id, { id, cargos: ['publicador'], sexo: 'h' }))
  e.reunioes = [{ id: 'm', tipo: 'meio', dia: 3, hora: '20:00', local: 'Salão' }]
  return e
}
const P = (e: Estado, id: string) => e.pessoas.find((p) => p.id === id)!
const postos = (e: Estado, id: string) => POSTOS.filter((x) => podeFazer(P(e, id), x.v)).map((x) => x.v)

describe('som, vídeo, palco, microfones e indicadores', () => {
  it('são cinco e cada um se escolhe por si', () => {
    const e = antiga('a')
    expect(POSTOS.map((x) => x.t)).toEqual(['Áudio', 'Vídeo', 'Palco', 'Microfones', 'Indicador'])
    porPostos(e, 'a', ['indicador'], true)
    expect(postos(e, 'a')).toEqual(['indicador'])
    porPostos(e, 'a', ['microfone'], true)
    expect(postos(e, 'a')).toEqual(['microfone', 'indicador'])
    porPostos(e, 'a', ['indicador'], false)
    expect(postos(e, 'a')).toEqual(['microfone'])
  })
  it('aparecem todos para escolher, mesmo que a lista de cargos seja antiga, e só entram nela quando são precisos', () => {
    const e = antiga('a')
    expect(cargosDosPostos(e.cargos).map((c) => c.id)).toEqual(['som', 'palco', 'microfones', 'indicador'])
    expect(comPostos(e.cargos)).toHaveLength(e.cargos.length + 2)
    expect(comPostos(cargosPadrao())).toHaveLength(cargosPadrao().length)
    porPostos(e, 'a', ['microfone'], true)
    expect(e.cargos.filter((c) => c.id === 'microfones')).toHaveLength(1)
    expect(e.cargos.some((c) => c.id === 'palco')).toBe(false)
    expect(P(e, 'a').cargos).toEqual(['publicador', 'microfones'])
  })
  it('o áudio e o vídeo são o mesmo cargo, mas pode fazer-se só um', () => {
    const e = antiga('a')
    porPostos(e, 'a', ['audio'], true)
    expect([postos(e, 'a'), P(e, 'a').cargos, P(e, 'a').faz]).toEqual([['audio'], ['publicador', 'som'], { video: false }])
    porPostos(e, 'a', ['video'], true)
    expect([postos(e, 'a'), P(e, 'a').faz]).toEqual([['audio', 'video'], undefined])
    porPostos(e, 'a', ['audio'], false)
    porPostos(e, 'a', ['video'], false)
    expect([postos(e, 'a'), P(e, 'a').cargos, P(e, 'a').faz]).toEqual([[], ['publicador'], undefined])
  })
  it('na janela de cada posto marca-se o cargo inteiro e não fica nada esquecido na ficha', () => {
    const e = antiga('a')
    porPostos(e, 'a', ['audio'], true)
    porPostos(e, 'a', postosDoCargo('som'), false)
    porPostos(e, 'a', postosDoCargo('som'), true)
    expect([postos(e, 'a'), P(e, 'a').faz]).toEqual([['audio', 'video'], undefined])
  })
  it('a proposta só põe cada um no que está marcado', () => {
    const e = antiga('ind0', 'ind1', 'mic0', 'mic1', 'som0', 'som1', 'palco0', 'nada0', 'nada1')
    for (const [ids, quais] of [[['ind0', 'ind1'], ['indicador']], [['mic0', 'mic1'], ['microfone']], [['som0'], ['audio']], [['som1'], ['video']], [['palco0'], ['palco']]]) for (const id of ids) porPostos(e, id, quais, true)
    const { encontro } = propor(e, encontroNovo(e, '2027-01-04', 'meio')), de = (v: string) => encontro.partes.filter((p) => p.papel === v).map((p) => p.quem.d).sort()
    expect(['audio', 'video', 'palco', 'microfone', 'indicador'].map(de)).toEqual([['som0'], ['som1'], ['palco0'], ['mic0', 'mic1'], ['ind0', 'ind1']])
  })
})
