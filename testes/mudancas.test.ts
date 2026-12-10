import { describe, expect, it } from 'vitest'
import { gerarMes } from '../src/dados/calendario'
import { porVaga, quandoPode, vagasComSaida } from '../src/dados/disponivel'
import { distribuir, impedimento, verificar } from '../src/dados/distribuir'
import { estadoVazio, lerEstado } from '../src/dados/inicial'
import { lerPessoa } from '../src/dados/leitores'
import { efeito, locaisEmUso, mudancasDoDia, mudarLocal, mudarSaida, tudoIgual } from '../src/dados/mudancas'
import { novaPessoa, quantosPorVir, tirarPessoa } from '../src/dados/pessoas'
import { diferencas, publicar } from '../src/dados/publicar'
import type { Estado, Regra } from '../src/dados/tipos'

const R = (r: Partial<Regra>): Regra => ({ id: 'r', dia: 0, horas: ['09:30'], locais: ['Casa Abel', 'Casa Bento'], ocorrencias: [], meses: [], ativa: true, ...r })
/** Dezembro de 2026 tem domingos a 6, 13, 20 e 27. Cada lugar tem já alguém. */
function com(...regras: Regra[]): Estado {
  const e = { ...estadoVazio(), regras, pessoas: ['Abel', 'Bento', 'Caio', 'Duarte', 'Elias', 'Fausto', 'Gil', 'Hélio'].map((n) => novaPessoa(n, { id: n })) }
  e.meses['2026-12'] = gerarMes('2026-12', regras)
  e.meses['2026-12'] = distribuir(e, '2026-12').mes
  return e
}
const dias = (e: Estado, c = '2026-12') => e.meses[c].dias.map((d) => [Number(d.data.slice(8)), d.locais.join('+'), d.saidas.map((s) => s.hora).join(' ')])
const nomes = (e: Estado, dia: string) => e.meses[dia.slice(0, 7)].dias.filter((d) => d.data === dia).flatMap((d) => d.saidas.flatMap((s) => s.nomes.map((n) => n.d)))
const muda = (e: Estado, f: (e: Estado) => void) => { const antes = structuredClone(e); f(e); return efeito(antes, e) }

describe('uma casa muda', () => {
  it('passa para outra família a partir de um dia, com as mesmas pessoas, e o que passou fica', () => {
    const e = com(R({})), q13 = nomes(e, '2026-12-13')
    const f = muda(e, (x) => mudarLocal(x, 'Casa Abel', 'Casa Caio', { desde: '2026-12-10' }))
    expect(dias(e).map((d) => d[1])).toEqual(['Casa Abel+Casa Bento', 'Casa Caio+Casa Bento', 'Casa Caio+Casa Bento', 'Casa Caio+Casa Bento'])
    expect(nomes(e, '2026-12-13')).toEqual(q13)
    expect(f).toMatchObject({ mudados: ['2026-12-13', '2026-12-20', '2026-12-27'], novos: [], tirados: [], livres: [], porAtribuir: 0 })
    expect(gerarMes('2026-11', e.regras).dias[0].locais).toEqual(['Casa Abel', 'Casa Bento'])
    expect(gerarMes('2027-01', e.regras).dias[0].locais).toEqual(['Casa Caio', 'Casa Bento'])
  })
  it('de duas fica só uma, e diz quem ficou livre', () => {
    const e = com(R({})), [a, b] = nomes(e, '2026-12-13')
    const f = muda(e, (x) => mudarLocal(x, 'Casa Abel', undefined, { desde: '2026-12-10' }))
    expect(dias(e).slice(1).map((d) => d[1])).toEqual(['Casa Bento', 'Casa Bento', 'Casa Bento'])
    expect(nomes(e, '2026-12-13')).toEqual([b])
    expect(f.livres[0]).toEqual({ nome: a, data: '2026-12-13' })
    expect(f.livres).toHaveLength(3)
    expect(e.meses['2026-12'].dias.every((d) => d.saidas.every((s) => s.nomes.length === d.locais.length))).toBe(true)
  })
  it('de uma passam a duas, e o lugar novo fica por escolher', () => {
    const e = com(R({ locais: ['Casa Bento'] })), [b] = nomes(e, '2026-12-13')
    const f = muda(e, (x) => mudarSaida(x, { regra: 'r', agora: R({ locais: ['Casa Bento', 'Casa Caio'] }), de: { locais: [0, undefined], horas: [0] } }, { desde: '2026-12-10' }))
    expect(nomes(e, '2026-12-13')).toEqual([b, undefined])
    expect(f.porAtribuir).toBe(3)
    expect(verificar(e, '2026-12', '2026-12-01').filter((a) => a.nivel === 'falta')).toHaveLength(3)
  })
  it('as duas passam a ser só uma terceira, e fica quem estava na que lhe deu lugar', () => {
    const e = com(R({})), [, b] = nomes(e, '2026-12-13')
    mudarSaida(e, { regra: 'r', agora: R({ locais: ['Casa Caio'] }), de: { locais: [1], horas: [0] } }, { desde: '2026-12-10' })
    expect(dias(e)[1]).toEqual([13, 'Casa Caio', '09:30'])
    expect(nomes(e, '2026-12-13')).toEqual([b])
  })
  it('só por umas semanas, e depois volta ao que era', () => {
    const e = com(R({}))
    mudarLocal(e, 'Casa Abel', 'Casa Caio', { desde: '2026-12-10', ate: '2026-12-20' })
    expect(dias(e).map((d) => d[1])).toEqual(['Casa Abel+Casa Bento', 'Casa Caio+Casa Bento', 'Casa Caio+Casa Bento', 'Casa Abel+Casa Bento'])
    expect(e.regras.map((r) => [r.de, r.ate])).toEqual([[undefined, '2026-12-09'], ['2026-12-10', '2026-12-20'], ['2026-12-21', undefined]])
    expect(new Set(e.regras.map((r) => r.id)).size).toBe(3)
  })
  it('o salão em obras muda em todas as saídas de uma vez', () => {
    const e = com(R({ id: 'a', dia: 4, horas: ['15:00'], locais: ['Salão'] }), R({ id: 'b', dia: 6, horas: ['09:30', '14:30'], locais: ['Salão'] }), R({ id: 'c' }))
    mudarLocal(e, 'Salão', 'Casa Gil', { desde: '2026-12-14' })
    expect(dias(e).filter((d) => d[1] === 'Salão').map((d) => d[0])).toEqual([3, 5, 10, 12])
    expect(dias(e).filter((d) => d[1] === 'Casa Gil').map((d) => d[0])).toEqual([17, 19, 24, 26, 31])
    expect(locaisEmUso(e, '2026-12-14').map((l) => l.nome)).toEqual(['Casa Abel', 'Casa Bento', 'Casa Gil'])
  })
  it('se a casa nova já lá estava, fica só essa', () => {
    const e = com(R({}))
    mudarLocal(e, 'Casa Abel', 'Casa Bento', { desde: '2026-12-10' })
    expect(dias(e)[1][1]).toBe('Casa Bento')
  })
  it('se era o único sítio e deixa de haver, os dias por vir saem do programa', () => {
    const e = com(R({ locais: ['Casa Abel'] }))
    const f = muda(e, (x) => mudarLocal(x, 'Casa Abel', undefined, { desde: '2026-12-10' }))
    expect(dias(e).map((d) => d[0])).toEqual([6])
    expect(f.tirados).toEqual(['2026-12-13', '2026-12-20', '2026-12-27'])
    expect(gerarMes('2027-01', e.regras).dias).toEqual([])
  })
  it('um dia que só dessa vez era noutro sítio continua nesse sítio', () => {
    const e = com(R({}))
    e.meses['2026-12'].dias[1].locais[0] = 'Parque'
    e.meses['2026-12'].dias[2].saidas[0].hora = '10:15'
    mudarLocal(e, 'Casa Abel', 'Casa Caio', { desde: '2026-12-10' })
    expect(dias(e).slice(1)).toEqual([[13, 'Parque+Casa Bento', '09:30'], [20, 'Casa Caio+Casa Bento', '10:15'], [27, 'Casa Caio+Casa Bento', '09:30']])
  })
  it('um dia tirado à mão não volta, e um dia acrescentado à mão também muda de casa', () => {
    const e = com(R({})), m = e.meses['2026-12']
    m.dias = m.dias.filter((d) => d.data !== '2026-12-20')
    m.dias.push({ id: 'x', data: '2026-12-23', locais: ['Casa Abel'], saidas: [{ id: 's', hora: '10:00', nomes: [{ d: 'Gil' }] }] })
    mudarLocal(e, 'Casa Abel', 'Casa Caio', { desde: '2026-12-10' })
    expect(dias(e).map((d) => [d[0], d[1]])).toEqual([[6, 'Casa Abel+Casa Bento'], [13, 'Casa Caio+Casa Bento'], [23, 'Casa Caio'], [27, 'Casa Caio+Casa Bento']])
  })
  it('num mês já publicado aparece o que mudou', () => {
    const e = com(R({}))
    publicar(e.meses['2026-12'])
    const f = muda(e, (x) => mudarLocal(x, 'Casa Abel', 'Casa Caio', { desde: '2026-12-21' }))
    expect(f.publicados).toEqual(['2026-12'])
    expect(diferencas(e.meses['2026-12'], e.pessoas)).toEqual([{ data: '2026-12-27', texto: 'Casa Abel passa para Casa Caio' }])
  })
  it('mudar duas vezes no mesmo dia não deixa restos', () => {
    const e = com(R({}))
    mudarLocal(e, 'Casa Abel', 'Casa Caio', { desde: '2026-12-10' })
    mudarLocal(e, 'Casa Caio', 'Casa Gil', { desde: '2026-12-10' })
    expect(e.regras.map((r) => r.locais[0])).toEqual(['Casa Abel', 'Casa Gil'])
    expect(dias(e)[1][1]).toBe('Casa Gil+Casa Bento')
  })
})

describe('uma hora ou um dia muda', () => {
  const troca = (e: Estado, r: Partial<Regra>, de = tudoIgual(R(r)), desde = '2026-12-10') => muda(e, (x) => mudarSaida(x, { regra: x.regras.at(-1)!.id, agora: { ...x.regras.at(-1)!, ...r }, de }, { desde }))
  it('a hora nova fica com as mesmas pessoas e a mesma saída', () => {
    const e = com(R({})), q = nomes(e, '2026-12-13'), id = e.meses['2026-12'].dias[1].saidas[0].id
    troca(e, { horas: ['10:00'] }, { locais: [0, 1], horas: [0] })
    expect(dias(e).map((d) => d[2])).toEqual(['09:30', '10:00', '10:00', '10:00'])
    expect(nomes(e, '2026-12-13')).toEqual(q)
    expect(e.meses['2026-12'].dias[1].saidas[0].id).toBe(id)
  })
  it('do domingo para a segunda cada um passa para o dia seguinte, e ninguém perde a vez', () => {
    const e = com(R({})), q20 = nomes(e, '2026-12-20'), q27 = nomes(e, '2026-12-27')
    const f = muda(e, (x) => mudarSaida(x, { regra: 'r', agora: R({ dia: 1, horas: ['18:00'] }), de: tudoIgual(R({})) }, { desde: '2026-12-18' }))
    expect(dias(e).map((d) => d[0])).toEqual([6, 13, 21, 28])
    expect([nomes(e, '2026-12-21'), nomes(e, '2026-12-28')]).toEqual([q20, q27])
    expect(f).toMatchObject({ livres: [], porAtribuir: 0 })
  })
  it('um dia que vem de um mês ainda por criar aparece na mesma, por atribuir', () => {
    const e = com(R({ dia: 5 })), antes = { ...R({ dia: 5 }) }
    muda(e, (x) => mudarSaida(x, { regra: 'r', agora: { ...antes, dia: 3 }, de: tudoIgual(antes) }, { desde: '2026-12-10' }))
    expect(dias(e).map((d) => d[0])).toEqual([4, 16, 23, 30])
    expect(nomes(e, '2026-12-30')).toEqual([undefined, undefined])
  })
  it('do domingo para o sábado, cada semana leva as suas pessoas', () => {
    const e = com(R({})), q = nomes(e, '2026-12-20')
    const f = troca(e, { dia: 6 })
    expect(dias(e).map((d) => d[0])).toEqual([6, 12, 19, 26])
    expect(nomes(e, '2026-12-19')).toEqual(q)
    expect(f.livres).toEqual([])
  })
  it('de todas as semanas para só a primeira do mês', () => {
    const e = com(R({}))
    expect(troca(e, { ocorrencias: [1] }).tirados).toEqual(['2026-12-13', '2026-12-20', '2026-12-27'])
    expect(gerarMes('2027-01', e.regras).dias.map((d) => d.data)).toEqual(['2027-01-03'])
  })
  it('uma saída nova entra nos meses já criados, mas só a partir desse dia', () => {
    const e = com(R({}))
    const f = muda(e, (x) => mudarSaida(x, { agora: R({ id: 'n', dia: 3, horas: ['15:00'], locais: ['Zoom'] }), de: tudoIgual(R({})) }, { desde: '2026-12-10' }))
    expect(f.novos).toEqual(['2026-12-16', '2026-12-23', '2026-12-30'])
    expect(e.regras.at(-1)).toMatchObject({ id: 'n', de: '2026-12-10' })
  })
  it('num sábado partilhado por duas saídas só muda a que se mudou', () => {
    const e = com(R({ id: 'm', dia: 6, horas: ['09:30'], locais: ['Salão'] }), R({ id: 't', dia: 6, horas: ['14:30'], locais: ['Salão'] }))
    expect(dias(e)[1]).toEqual([12, 'Salão', '09:30 14:30'])
    const [manha, tarde] = nomes(e, '2026-12-12')
    troca(e, { locais: ['Casa Gil'] }, { locais: [0], horas: [0] })
    expect(dias(e).filter((d) => d[0] === 12)).toEqual([[12, 'Salão', '09:30'], [12, 'Casa Gil', '14:30']])
    expect(nomes(e, '2026-12-12')).toEqual([manha, tarde])
    mudarSaida(e, { regra: 'm', de: tudoIgual(R({})) }, { desde: '2026-12-14' })
    expect(dias(e).filter((d) => (d[0] as number) > 13)).toEqual([[19, 'Casa Gil', '14:30'], [26, 'Casa Gil', '14:30']])
  })
  it('a semana-tipo com datas sobrevive a uma cópia', () => {
    const e = com(R({}))
    mudarLocal(e, 'Casa Abel', 'Casa Caio', { desde: '2026-12-10', ate: '2026-12-20' })
    expect(lerEstado(JSON.parse(JSON.stringify(e))).regras).toEqual(JSON.parse(JSON.stringify(e.regras)))
  })
})

describe('mudar um dia e os seguintes', () => {
  const mexer = (e: Estado, f: (d: Estado['meses'][string]['dias'][number]) => void, locais: (number | undefined)[]) => {
    const d = e.meses['2026-12'].dias[1], antes = structuredClone(d)
    f(d)
    const l = mudancasDoDia(e, antes, d, locais)
    for (const m of l) mudarSaida(e, m, { desde: antes.data })
    return l.length
  }
  it('leva a casa nova para os domingos seguintes e para a semana-tipo', () => {
    const e = com(R({}))
    expect(mexer(e, (d) => { d.locais[1] = 'Casa Gil' }, [0, 1])).toBe(1)
    expect(dias(e).map((d) => d[1])).toEqual(['Casa Abel+Casa Bento', 'Casa Abel+Casa Gil', 'Casa Abel+Casa Gil', 'Casa Abel+Casa Gil'])
    expect(gerarMes('2027-01', e.regras).dias[0].locais).toEqual(['Casa Abel', 'Casa Gil'])
  })
  it('tirar uma casa e mudar a hora ao mesmo tempo', () => {
    const e = com(R({})), b = nomes(e, '2026-12-20')[1]
    mexer(e, (d) => { d.locais.splice(0, 1); d.saidas[0].nomes.splice(0, 1); d.saidas[0].hora = '10:00' }, [1])
    expect(dias(e).slice(1).map((d) => [d[1], d[2]])).toEqual([['Casa Bento', '10:00'], ['Casa Bento', '10:00'], ['Casa Bento', '10:00']])
    expect(nomes(e, '2026-12-20')).toEqual([b])
  })
  it('um dia que não vem da semana-tipo não pergunta nada', () => {
    const e = com(R({}))
    const solto = { id: 'x', data: '2026-12-23', locais: ['Parque'], saidas: [{ id: 's', hora: '10:00', nomes: [{}] }] }
    expect(mudancasDoDia(e, solto, { ...solto, locais: ['Rio'] }, [0])).toEqual([])
  })
})

describe('quando cada um pode', () => {
  it('segunda de tarde e terça de manhã', () => {
    const p = novaPessoa('Abel', { manhas: [2], tardes: [1] })
    expect(impedimento(p, '2026-12-14', '15:00')).toBeUndefined()
    expect(impedimento(p, '2026-12-14', '09:30')).toBe('À segunda-feira só pode de tarde')
    expect(impedimento(p, '2026-12-15', '09:30')).toBeUndefined()
    expect(impedimento(p, '2026-12-15', '15:00')).toBe('À terça-feira só pode de manhã')
    expect(impedimento(p, '2026-12-19', '15:00')).toBe('Não costuma poder neste dia da semana')
    expect(quandoPode(p)).toBe('Ter de manhã, seg de tarde')
    porVaga(p, { dia: 6, parte: 'manhas' }, true)
    porVaga(p, { dia: 6, parte: 'tardes' }, true)
    expect(quandoPode(p)).toBe('Sáb todo o dia, ter de manhã, seg de tarde')
  })
  it('as fichas antigas passam para a forma nova sem perder nada', () => {
    expect(lerPessoa({ nome: 'A', dias: [1, 6], periodo: 'tarde' })).toMatchObject({ manhas: [], tardes: [1, 6] })
    expect(lerPessoa({ nome: 'A', dias: [6, 1] })).toMatchObject({ manhas: [1, 6], tardes: [1, 6] })
    expect(lerPessoa({ nome: 'A' }).manhas).toHaveLength(7)
    expect(lerPessoa(JSON.parse(JSON.stringify(lerPessoa({ nome: 'A', dias: [], periodo: 'manha' }))))).toMatchObject({ manhas: [], tardes: [] })
  })
  it('só pergunta pelas partes da semana em que há saídas', () => {
    const e = com(R({}), R({ id: 'b', dia: 6, horas: ['09:30', '14:30'] }), R({ id: 'c', dia: 4, horas: ['15:00'], ate: '2026-12-01' }))
    expect(vagasComSaida(e, '2026-12-10')).toEqual([{ dia: 6, parte: 'manhas' }, { dia: 6, parte: 'tardes' }, { dia: 0, parte: 'manhas' }])
  })
})

it('quem sai da lista deixa por atribuir o que ainda vinha, e o nome fica no que já passou', () => {
  const e = com(R({ locais: ['Salão'] }))
  for (const d of e.meses['2026-12'].dias) d.saidas[0].nomes = [{ d: 'Gil' }]
  publicar(e.meses['2026-12'])
  expect(quantosPorVir(e, 'Gil', '2026-12-13')).toBe(3)
  tirarPessoa(e, 'Gil', '2026-12-13')
  expect(e.meses['2026-12'].dias.map((d) => d.saidas[0].nomes[0])).toEqual([{ t: 'Gil' }, {}, {}, {}])
  expect(e.meses['2026-12'].publicado!.dias[3].saidas[0].nomes[0]).toEqual({ t: 'Gil' })
})
