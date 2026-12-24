import { describe, expect, it } from 'vitest'
import type { OMeu } from '../src/dados/api'
import { diaSemana } from '../src/dados/calendario'
import { oQueMuda } from '../src/dados/eventos'
import { acabarGrupo } from '../src/dados/grupos'
import { historiaDe } from '../src/dados/historia'
import { estadoVazio, lerEstado } from '../src/dados/inicial'
import { asMinhasLimpezas, limpezaDoMeu, limpezaPorTratar, terLimpeza, textoLimpeza } from '../src/dados/limpeza'
import { DE_ORIGEM, dizerCostume, dizerManutencao, manutencaoNaSemana, manutencoesPorVir, mesesPorVir, mudarCostume, mudarMes, noMes, noMesmoDia, quemNaManutencao, razaoDaSemana, semanaCurta, semanasDoMes } from '../src/dados/manutencao'
import { novaPessoa } from '../src/dados/pessoas'
import { juntar } from '../src/dados/registos'
import type { Estado, Manutencao } from '../src/dados/tipos'
import { comporLimpeza } from '../src/folha/comporLimpeza'

const HOJE = '2027-01-06'
/** Uma congregação inventada, com reuniões à quarta e ao domingo. */
function com(mais: Partial<Manutencao> = {}) {
  const e = estadoVazio()
  e.grupos = [1, 2, 3].map((n) => ({ id: `g${n}`, nome: `Grupo ${n}` }))
  e.reunioes = [{ id: 'm', tipo: 'meio', dia: 3, hora: '20:00', local: '' }, { id: 'f', tipo: 'fim', dia: 0, hora: '10:00', local: '' }]
  const l = terLimpeza(e), m: Manutencao = (l.manutencao = { ...structuredClone(DE_ORIGEM), ...mais })
  return { e, l, m }
}
const assembleia = (de: string, ate = de) => ({ id: `a${de}`, tipo: 'congresso' as const, nome: 'Congresso inventado', de, ate, reunioes: { meio: 'nao' as const, fim: 'nao' as const }, semSaida: true }) as unknown as Estado['eventos'][number]
const semanas = (e: Estado, m: Manutencao, n = 4) => manutencoesPorVir(e, m, HOJE, n).map((v) => v.semana)

describe('a manutenção do salão', () => {
  it('de origem é na segunda semana de cada mês, sem dia nem ninguém escolhido', () => {
    const { e, m } = com()
    expect(semanas(e, m)).toEqual(['2027-01-11', '2027-02-08', '2027-03-08', '2027-04-05'])
    expect(manutencoesPorVir(e, m, HOJE, 1)[0]).toEqual({ grupos: [], mes: '2027-01', semana: '2027-01-11', data: undefined })
    expect([dizerCostume(m), dizerManutencao(noMes(e, m, '2027-01')).replace(' de 2027', ''), quemNaManutencao(e, m)]).toEqual(['Na 2.ª semana de cada mês', 'Semana de 11 a 17 de janeiro', ''])
  })
  it('em qualquer mês de vinte anos há sempre as cinco escolhas, e cada semana é de um só mês', () => {
    const { e } = com(), vistas = new Set<string>()
    for (let ano = 2026; ano < 2046; ano++) for (let k = 1; k <= 12; k++) {
      const mes = `${ano}-${String(k).padStart(2, '0')}`, l = semanasDoMes(mes)
      expect([4, 5]).toContain(l.length)
      for (const s of l) { expect(diaSemana(s)).toBe(1); expect(vistas.has(s)).toBe(false); vistas.add(s) }
      for (const semana of [1, 2, 3, 4, 5] as const) expect(l).toContain(noMes(e, { ...DE_ORIGEM, semana }, mes).semana)
      expect(noMes(e, { ...DE_ORIGEM, semana: 5 }, mes).semana).toBe(l.at(-1))
    }
    expect(vistas.size).toBe(Math.round((20 * 365.25) / 7))
  })
  it('com dia e hora diz a data certa, e o domingo é o fim da semana', () => {
    const { e, m } = com({ dia: 6, hora: '09:30' })
    expect(noMes(e, m, '2027-01').data).toBe('2027-01-16')
    expect(noMes(e, { ...m, dia: 0 }, '2027-01').data).toBe('2027-01-17')
    expect(noMes(e, { ...m, dia: 1 }, '2027-01').data).toBe('2027-01-11')
    expect(dizerCostume(m)).toBe('Na 2.ª semana de cada mês, ao sábado às 09:30')
    expect(dizerCostume({ ...m, semana: 5, dia: 2, hora: undefined })).toBe('Na última semana de cada mês, à terça-feira')
  })
  it('se na semana do costume houver uma assembleia passa para a seguinte e diz porquê, e se for a última passa para a de antes', () => {
    const { e, m } = com()
    e.eventos = [assembleia('2027-02-14')]
    expect(semanas(e, m, 2)).toEqual(['2027-01-11', '2027-02-15'])
    expect(razaoDaSemana(noMes(e, m, '2027-02'))).toBe('Na semana do costume há Congresso inventado')
    e.eventos = [assembleia('2027-02-26')]
    expect(noMes(e, { ...m, semana: 5 }, '2027-02').semana).toBe('2027-02-15')
  })
  it('muda-se só um mês, tira-se de um mês, e volta-se ao costume', () => {
    const { e, m } = com({ dia: 6, hora: '09:30', grupos: ['g1'] })
    mudarMes(e, m, '2027-02', { semana: '2027-02-22', dia: 4, grupos: ['g2'], nota: ' Pintar ' })
    mudarMes(e, m, '2027-03', { nao: true, grupos: [] })
    expect(manutencoesPorVir(e, m, HOJE, 3).map((v) => [v.mes, v.data, v.nota, !!v.mudada])).toEqual([['2027-01', '2027-01-16', undefined, false], ['2027-02', '2027-02-25', 'Pintar', true], ['2027-04', '2027-04-10', undefined, false]])
    expect(mesesPorVir(e, m, HOJE, 3).map((v) => !!v.nao)).toEqual([false, false, true])
    // Guardar o que já era o costume não deixa o mês preso.
    mudarMes(e, m, '2027-02', { semana: '2027-02-08', dia: 6, hora: '09:30', grupos: ['g1'] })
    mudarMes(e, m, '2027-03', undefined)
    expect(m.meses).toEqual({})
  })
  it('mudar a regra muda os outros meses e respeita o que se mudou à mão', () => {
    const { e, l, m } = com()
    mudarMes(e, m, '2027-02', { semana: '2027-02-01', grupos: [] })
    l.manutencao = mudarCostume(m, { semana: 3, dia: 6, grupos: ['g3', 'g1'] })
    expect(semanas(e, l.manutencao, 3)).toEqual(['2027-01-18', '2027-02-01', '2027-03-15'])
    expect(quemNaManutencao(e, l.manutencao)).toBe('Grupo 1 e Grupo 3')
  })
  it('a deste mês sai da lista quando passa', () => {
    const { e, m } = com({ dia: 2 })
    expect(manutencoesPorVir(e, m, '2027-01-12', 1)[0].mes).toBe('2027-01')
    expect(manutencoesPorVir(e, m, '2027-01-13', 1)[0].mes).toBe('2027-02')
    expect(manutencoesPorVir(e, { ...m, dia: undefined }, '2027-01-17', 1)[0].mes).toBe('2027-01')
    expect(manutencoesPorVir(e, { ...m, dia: undefined }, '2027-01-18', 1)[0].mes).toBe('2027-02')
  })
  it('aparece na semana certa das reuniões, na ficha, no texto e na folha', () => {
    const { e, l } = com({ dia: 6, hora: '09:30', grupos: ['g2'], nota: 'Trazer ferramentas' })
    e.pessoas = [novaPessoa('Ana Um', { id: 'a', grupo: 'g2' }), novaPessoa('Rui Dois', { id: 'b', grupo: 'g1' })]
    expect(manutencaoNaSemana(e, '2027-01-11')?.data).toBe('2027-01-16')
    expect(manutencaoNaSemana(e, '2027-01-18')).toBeUndefined()
    const vem = (i: number) => historiaDe(e, e.pessoas[i], HOJE).vem.filter((x) => x.texto === 'Manutenção do salão').map((x) => [x.data, x.sub])
    expect([vem(0), vem(1)]).toEqual([[['2027-01-16', '09:30, com o grupo'], ['2027-02-13', '09:30, com o grupo']], []])
    const t = textoLimpeza(e, l, [], HOJE)
    expect(t.startsWith('*Manutenção do salão*')).toBe(true)
    expect(t).toContain('às 09:30\nGrupo 2\nTrazer ferramentas')
    const folha = comporLimpeza({ titulo: 'Limpeza', meses: [], gerais: [], fazer: [], manutencao: [{ quando: 'Sábado, 16 de janeiro', quem: 'Grupo 2' }] }, (x, tam) => x.length * tam * .5)
    expect(folha[0].elementos.flatMap((x) => (x.t === 'texto' ? [x.txt] : []))).toEqual(expect.arrayContaining(['Manutenção do salão', 'Sábado, 16 de janeiro', 'Grupo 2']))
  })
  it('a manutenção sozinha não dá a limpeza por começada', () => { const { e } = com(); expect(limpezaPorTratar(e, HOJE)).toBeUndefined() })
  it('antes de aceitar um evento diz-se para onde passa a manutenção', () => {
    const { e, m } = com(), depois = structuredClone(e)
    depois.eventos = [assembleia('2027-02-14')]
    expect(oQueMuda(e, depois, HOJE)).toContain('A manutenção do salão de fevereiro passa para a semana de 15 a 21 de fevereiro.')
    // Escolhida à mão fica onde está, e avisa.
    mudarMes(e, m, '2027-02', { semana: '2027-02-08', dia: 6, grupos: [] })
    const outro = structuredClone(e); outro.eventos = [assembleia('2027-02-14')]
    expect(oQueMuda(e, outro, HOJE)).toContain('A manutenção do salão de fevereiro está marcada para essa semana.')
  })
  it('avisa do que mais há nesse dia', () => {
    const { e } = com()
    e.regras = []
    expect(noMesmoDia(e, '2027-01-17')).toEqual(['reunião às 10:00'])
    expect(noMesmoDia(e, '2027-01-16')).toEqual([])
  })
  it('um grupo que acaba sai da regra e dos meses', () => {
    const { e, l, m } = com({ grupos: ['g1', 'g2'] })
    mudarMes(e, m, '2027-02', { semana: '2027-02-22', grupos: ['g1'] })
    acabarGrupo(e, 'g1', undefined, true, true, HOJE)
    expect([l.manutencao!.grupos, l.manutencao!.meses['2027-02'].grupos]).toEqual([['g2'], []])
  })
  it('guarda-se, volta a ler-se igual, e o que vem estragado não entra', () => {
    const { e, m } = com({ dia: 6, hora: '09:30', todos: true })
    mudarMes(e, m, '2027-02', { nao: true, grupos: [] }); mudarMes(e, m, '2027-03', { semana: '2027-03-15', grupos: ['g1'] })
    expect(lerEstado(JSON.parse(JSON.stringify(e))).limpezas).toEqual(e.limpezas)
    const mau = lerEstado({ ...JSON.parse(JSON.stringify(e)), limpezas: [{ id: 'salao', manutencao: { semana: 9, dia: 12, hora: 'ontem', grupos: [3], meses: { abril: { nao: true }, '2027-05': { semana: '2027-05-13', dia: 1 } } } }] }).limpezas[0].manutencao
    expect(mau).toEqual({ semana: 2, grupos: [], meses: { '2027-05': { semana: '2027-05-10', dia: 1, grupos: [] } } })
    expect(lerEstado({ ...JSON.parse(JSON.stringify(e)), limpezas: [{ id: 'salao' }] }).limpezas[0]).not.toHaveProperty('manutencao')
  })
  it('duas pessoas a mudar meses diferentes ficam com as duas mudanças', () => {
    const base = com(), a = structuredClone(base.l), b = structuredClone(base.l)
    mudarMes(base.e, a.manutencao!, '2027-02', { semana: '2027-02-22', grupos: [] }); mudarMes(base.e, b.manutencao!, '2027-03', { nao: true, grupos: [] })
    const j = juntar(base.l as never, a as never, b as never) as unknown as typeof a
    expect(Object.keys(j.manutencao!.meses).sort()).toEqual(['2027-02', '2027-03'])
  })
  it('quem só vê fica com as suas, com a assembleia já contada', () => {
    const meu = (grupo: number | undefined, mais: object) => ({ eventos: [assembleia('2027-02-14')], limpeza: { como: 'semana', grupos: ['Grupo 1', 'Grupo 2'], meu: grupo, semanas: {}, gerais: [], manutencao: { semana: 2, dia: null, hora: null, todos: false, grupos: [1], nota: null, meses: {}, ...mais } } }) as unknown as OMeu
    const datas = (m: OMeu) => asMinhasLimpezas(m, HOJE).map((x) => [x.data, x.nome])
    expect(datas(meu(1, {}))).toEqual([['2027-01-11', 'Manutenção do salão, com o teu grupo'], ['2027-02-15', 'Manutenção do salão, com o teu grupo']])
    expect(datas(meu(0, {}))).toEqual([])
    expect(datas(meu(undefined, { todos: true, grupos: [] })).map((x) => x[1])).toEqual(['Manutenção do salão, com todos', 'Manutenção do salão, com todos'])
    expect(limpezaDoMeu(meu(0, { dia: 6, hora: '09:30' }))!.l.manutencao).toMatchObject({ semana: 2, dia: 6, hora: '09:30', grupos: ['g1'] })
  })
  it('a semana escreve-se curta nos botões', () => expect([semanaCurta('2027-01-11'), semanaCurta('2026-12-28')]).toEqual(['11 a 17', '28 dez a 3 jan']))
})
