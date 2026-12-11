import { describe, expect, it } from 'vitest'
import { criarMes, gerarMes, mesDe, novoId, regerarMes } from '../src/dados/calendario'
import { distribuir, verificar } from '../src/dados/distribuir'
import { datasDaEscala } from '../src/dados/escalas'
import { mudarFeriados, mudarReuniao } from '../src/dados/horario'
import { estadoVazio } from '../src/dados/inicial'
import { efeito, mudarLocal, mudarSaida, tudoIgual } from '../src/dados/mudancas'
import { novaPessoa } from '../src/dados/pessoas'
import { diferencas, publicar, situacao } from '../src/dados/publicar'
import type { Estado, Pausa, Regra, SaidaFeriados } from '../src/dados/tipos'
import { compor } from '../src/folha/compor'

const R = (r: Partial<Regra>): Regra => ({ id: 'qui', dia: 4, horas: ['15:00'], locais: ['Salão'], ocorrencias: [], meses: [], ativa: true, ...r })
const F = (f: Partial<SaidaFeriados> = {}): SaidaFeriados => ({ id: 'f', horas: ['09:30'], local: 'Salão', fora: ['ano-novo', 'pascoa', 'natal'], so: false, ...f })
const com = (p: Partial<Estado>): Estado => ({ ...estadoVazio(), pessoas: 'ABCDEFGHIJ'.split('').map((n) => novaPessoa(n, { id: n })), ...p })
const criar = (e: Estado, ...c: string[]) => { for (const k of c) { e.meses[k] = mesDe(e, k); e.meses[k] = distribuir(e, k).mes } return e }
const ver = (e: Estado, data: string) => (e.meses[data.slice(0, 7)]?.dias ?? []).filter((d) => d.data === data).map((d) => `${d.locais.join('+')} ${d.saidas.map((s) => s.hora).join(' ')}`)
const quem = (e: Estado, data: string) => e.meses[data.slice(0, 7)].dias.filter((d) => d.data === data).flatMap((d) => d.saidas.flatMap((s) => s.nomes.map((n) => n.d ?? '_')))

describe('mudar uma saída com outras no mesmo dia', () => {
  const comExtra = () => {
    const e = criar(com({ regras: [R({})] }), '2026-12')
    e.meses['2026-12'].dias.unshift({ id: 'extra', data: '2026-12-17', locais: ['Salão'], saidas: [{ id: 'x', hora: '09:30', nomes: [{ d: 'J' }] }] })
    return e
  }
  it('muda a do horário, e a que foi posta à mão fica', () => {
    const e = comExtra(), antes = quem(e, '2026-12-17')
    mudarSaida(e, { regra: 'qui', agora: R({ horas: ['14:00'] }), de: tudoIgual(R({})) }, { desde: '2026-12-10' })
    expect(ver(e, '2026-12-17').sort()).toEqual(['Salão 09:30', 'Salão 14:00'])
    expect(quem(e, '2026-12-17').sort()).toEqual(antes.sort())
  })
  it('tira a do horário, e a que foi posta à mão fica', () => {
    const e = comExtra()
    mudarSaida(e, { regra: 'qui', agora: undefined, de: tudoIgual(R({})) }, { desde: '2026-12-10' })
    expect(ver(e, '2026-12-17')).toEqual(['Salão 09:30'])
    expect(ver(e, '2026-12-24')).toEqual([])
  })
  it('duas regras à mesma hora em sítios diferentes não se confundem', () => {
    const a = R({ id: 'a', locais: ['Casa A'] }), b = R({ id: 'b', locais: ['Casa B'] }), e = criar(com({ regras: [a, b] }), '2026-12')
    mudarSaida(e, { regra: 'b', agora: undefined, de: tudoIgual(b) }, { desde: '2026-12-10' })
    expect(ver(e, '2026-12-17')).toEqual(['Casa A 15:00'])
  })
})

describe('as pausas contam quando o horário muda', () => {
  const sab = R({ id: 'sab', dia: 6, horas: ['09:30', '14:30'] }), verao: Pausa = { id: 'p', dia: 6, parte: 'tardes', de: '2027-07-01', ate: '2027-08-31' }
  it('uma hora nova não aparece onde está em pausa', () => {
    const e = criar(com({ regras: [sab], pausas: [verao] }), '2027-07', '2027-09')
    mudarSaida(e, { regra: 'sab', agora: { ...sab, horas: ['09:30', '15:00'] }, de: { locais: [0], horas: [0, undefined] } }, { desde: '2027-07-01' })
    expect(ver(e, '2027-07-10')).toEqual(['Salão 09:30'])
    expect(ver(e, '2027-09-11')).toEqual(['Salão 09:30 15:00'])
  })
  it('mudar de dia da semana traz de volta as datas que estavam em pausa', () => {
    const r = R({ id: 'sab', dia: 6, horas: ['10:00'] }), e = criar(com({ regras: [r], pausas: [{ id: 'p', dia: 6, parte: 'manhas', de: '2026-12-20', ate: '2027-01-20' }] }), '2027-01')
    mudarSaida(e, { regra: 'sab', agora: { ...r, dia: 5 }, de: tudoIgual(r) }, { desde: '2026-12-15' })
    expect(e.meses['2027-01'].dias.map((d) => d.data.slice(8))).toEqual(['01', '08', '15', '22', '29'])
  })
})

it('depois de muitas mudanças ao acaso, os meses criados dizem o mesmo que o horário', () => {
  let s = 7
  const n = (k: number) => { s = (s * 1103515245 + 12345) % 2147483648; return Math.floor((s / 2147483648) * k) }
  const um = <T,>(l: T[]) => l[n(l.length)]
  const HORAS = ['09:30', '10:00', '14:30', '15:00'], CASAS = ['Casa A', 'Casa B', 'Salão']
  const forma = (m: { dias: Estado['meses'][string]['dias'] }) => m.dias.flatMap((d) => d.saidas.map((x) => `${d.data} ${d.locais.join('+')} ${x.hora}`)).sort()
  const erradas: string[] = []
  for (let i = 0; i < 250; i++) {
    const regras = Array.from({ length: 1 + n(3) }, (_, k) => R({ id: `r${k}`, dia: n(7) as Regra['dia'], horas: [...new Set([um(HORAS), ...(n(2) ? [um(HORAS)] : [])])].sort(), locais: [...new Set([um(CASAS), ...(n(2) ? [um(CASAS)] : [])])] }))
    const pausas: Pausa[] = n(3) ? [] : [{ id: 'p', dia: um(regras).dia, parte: um(['manhas', 'tardes'] as const), de: '2026-12-20', ate: '2027-01-20' }]
    const e = criar(com({ regras, pausas }), '2026-12', '2027-01')
    if (forma(e.meses['2027-01']).length !== new Set(forma(e.meses['2027-01'])).size) continue
    const r = um(e.regras), desde = um(['2026-12-10', '2026-12-28', '2027-01-04']), op = n(4)
    const agora = op === 0 ? undefined : op === 1 ? { ...r, dia: n(7) as Regra['dia'] } : op === 2 ? { ...r, horas: r.horas.map((h, k) => (k ? h : um(HORAS))).filter((h, k, l) => l.indexOf(h) === k) } : { ...r, locais: r.locais.map((l, k) => (k ? l : um(CASAS))).filter((h, k, l) => l.indexOf(h) === k) }
    const rotulo = JSON.stringify({ regras: regras.map((x) => [x.id, x.dia, x.horas, x.locais]), pausas, mudou: r.id, op, agora: agora && [agora.dia, agora.horas, agora.locais], desde })
    mudarSaida(e, { regra: r.id, agora, de: agora ? { horas: agora.horas.map((_, k) => k), locais: agora.locais.map((_, k) => k) } : tudoIgual(r) }, { desde })
    // Duas saídas iguais, à mesma hora e no mesmo sítio, contam como uma.
    for (const c of ['2026-12', '2027-01']) if (JSON.stringify([...new Set(forma(e.meses[c]))]) !== JSON.stringify([...new Set(forma(mesDe(e, c)))])) erradas.push(`${c} ${rotulo}\n   tem ${forma(e.meses[c]).filter((x) => !forma(mesDe(e, c)).includes(x))}\n   falta ${forma(mesDe(e, c)).filter((x) => !forma(e.meses[c]).includes(x))}`)
  }
  expect(erradas.length, erradas.slice(0, 4).join('\n')).toBe(0)
  // São centenas de casos. Num computador ocupado passam dos cinco segundos do costume.
}, 60_000)

describe('nos feriados também fica quem lá estava', () => {
  const base = () => criar(com({ regras: [R({ id: 'sab', dia: 6, horas: ['14:30'] })], feriados: [F()] }), '2026-12', '2027-05')
  it('quando muda a hora', () => {
    const e = base(), antes = quem(e, '2026-12-08'), id = e.meses['2026-12'].dias.find((d) => d.data === '2026-12-08')!.saidas[0].id
    expect(antes[0]).not.toBe('_')
    mudarFeriados(e, 'f', F({ horas: ['10:00'] }), { desde: '2026-12-01' }, novoId)
    expect(ver(e, '2026-12-08')).toEqual(['Salão 10:00'])
    expect(quem(e, '2026-12-08')).toEqual(antes)
    expect(e.meses['2026-12'].dias.find((d) => d.data === '2026-12-08')!.saidas[0].id).toBe(id)
  })
  it('quando muda o local, e num sábado feriado as duas saídas ficam', () => {
    const e = base(), antes = quem(e, '2027-05-01'), a = structuredClone(e)
    mudarLocal(e, 'Salão', 'Salão novo', { desde: '2026-12-01' })
    expect(ver(e, '2027-05-01')).toEqual(['Salão novo 09:30 14:30'])
    expect(quem(e, '2027-05-01')).toEqual(antes)
    expect(efeito(a, e).livres).toEqual([])
  })
  it('quando a saída do costume que calha num feriado muda de hora', () => {
    const e = base(), antes = quem(e, '2027-05-01')
    mudarSaida(e, { regra: 'sab', agora: { ...e.regras[0], horas: ['15:00'] }, de: tudoIgual(e.regras[0]) }, { desde: '2026-12-01' })
    expect(ver(e, '2027-05-01')).toEqual(['Salão 09:30 15:00'])
    expect(quem(e, '2027-05-01')).toEqual(antes)
  })
  it('o que alguém tirou à mão não volta por a hora ter mudado', () => {
    const e = base()
    e.meses['2026-12'].dias = e.meses['2026-12'].dias.filter((d) => d.data !== '2026-12-08')
    mudarFeriados(e, 'f', F({ horas: ['10:00'] }), { desde: '2026-12-01' }, novoId)
    expect(ver(e, '2026-12-08')).toEqual([])
  })
  it('quem dirigia nas casas não passa para a saída de um feriado que se criou por cima', () => {
    const e = criar(com({ regras: [R({ horas: ['15:00'] })] }), '2026-12')
    e.regras = [R({ dia: 2, horas: ['15:00'] })]; criar(e, '2026-12')
    mudarFeriados(e, undefined, F({ horas: ['09:30'], so: true }), { desde: '2026-12-01' }, novoId)
    expect(ver(e, '2026-12-08')).toEqual(['Salão 09:30'])
    expect(quem(e, '2026-12-08')).toEqual(['_'])
  })
  it('juntar os feriados deste ano não se mete nos do ano que vem, que já estavam escritos', () => {
    const e = com({ feriados: [F({ id: 'g', horas: ['11:00'], de: '2027-01-01' })] })
    mudarFeriados(e, undefined, F(), { desde: '2026-12-10' }, novoId)
    expect(gerarMes('2027-04', [], e).dias.find((d) => d.data === '2027-04-25')!.saidas.map((s) => s.hora)).toEqual(['11:00'])
    expect(e.feriados.find((f) => f.id === 'f')!.ate).toBe('2026-12-31')
  })
})

describe('o que mudou desde que se publicou', () => {
  const pronto = () => { const e = criar(com({ regras: [R({ horas: ['09:30', '15:00'] })] }), '2026-12'); publicar(e.meses['2026-12']); return e }
  it('um dia novo sem saída não se anuncia como saída nova', () => {
    const e = pronto()
    e.meses['2026-12'].dias.push({ id: 'n', data: '2026-12-25', locais: ['Salão'], saidas: [{ id: 's', hora: '10:00', nomes: [{}] }], anulado: { motivo: 'Natal' } })
    expect(diferencas(e.meses['2026-12'], e.pessoas)).toEqual([{ data: '2026-12-25', texto: 'Sem saída, Natal' }])
  })
  it('um dia novo diz quem dirige em cada hora', () => {
    const e = pronto()
    e.meses['2026-12'].dias.push({ id: 'n', data: '2026-12-18', locais: ['Salão'], saidas: [{ id: 's', hora: '09:30', nomes: [{ d: 'A' }] }, { id: 't', hora: '14:30', nomes: [{}] }] })
    expect(diferencas(e.meses['2026-12'], e.pessoas)[0].texto).toBe('Nova saída às 09:30, Salão, com A. E às 14:30, ainda por atribuir')
  })
  it('uma nota nova também se diz', () => {
    const e = pronto(), d = e.meses['2026-12'].dias[0]
    d.nota = 'Levar convites'
    expect(situacao(e.meses['2026-12'])).toBe('mudado')
    expect(diferencas(e.meses['2026-12'], e.pessoas).map((x) => x.texto)).toEqual(['Levar convites'])
    publicar(e.meses['2026-12']); delete d.nota
    expect(diferencas(e.meses['2026-12'], e.pessoas).map((x) => x.texto)).toEqual(['Já não conta a nota que dizia Levar convites'])
  })
})

describe('reuniões', () => {
  const r = { id: 'm', tipo: 'meio' as const, dia: 4 as const, hora: '20:00', local: 'Salão' }
  it('criar a deste ano depois da do ano que vem não as deixa as duas em 2027', () => {
    const e = com({ reunioes: [{ ...r, id: 'n', dia: 3, de: '2027-01-01' }] })
    mudarReuniao(e, undefined, r, { desde: '' }, novoId)
    expect(e.reunioes.find((x) => x.id === 'm')).toMatchObject({ ate: '2026-12-31' })
    expect(e.reunioes.find((x) => x.id === 'm')!.de).toBeUndefined()
  })
  it('as escalas já feitas passam para o dia novo, e o que passou fica', () => {
    const e = com({ reunioes: [r] }), feita = { '2026-12-31': [{ d: 'A' }], '2027-01-07': [{ d: 'B' }], '2027-01-14': [{ d: 'C' }] }
    e.escalas.push({ id: 'som', nome: 'Som', lugares: ['Mesa'], dias: [], reunioes: true, feita } as Estado['escalas'][number])
    mudarReuniao(e, 'm', { ...r, dia: 3 }, { desde: '2027-01-01' }, novoId)
    expect(datasDaEscala(e, e.escalas[0], '2027-01').map((d) => d.slice(8))).toEqual(['06', '13', '20', '27'])
    expect(e.escalas[0].feita).toEqual({ '2026-12-31': [{ d: 'A' }], '2027-01-06': [{ d: 'B' }], '2027-01-13': [{ d: 'C' }] })
  })
})

describe('o que já passou', () => {
  it('não se discute nem deixa o mês por tratar', () => {
    const e = criar(com({ regras: [R({})] }), '2026-12'), q = quem(e, '2026-12-03')[0]
    e.pessoas.find((p) => p.id === q)!.ausencias.push({ id: 'a', de: '2026-12-01', ate: '2026-12-05' })
    e.meses['2026-12'].dias[1].saidas[0].nomes = [{}]
    expect(verificar(e, '2026-12', '2026-12-01').map((a) => a.nivel)).toEqual(['erro', 'falta'])
    expect(verificar(e, '2026-12', '2026-12-15')).toEqual([])
  })
  it('quem foi posto em pausa e ainda tem saídas marcadas é para resolver', () => {
    const e = criar(com({ regras: [R({})] }), '2026-12'), q = quem(e, '2026-12-17')[0]
    e.pessoas.find((p) => p.id === q)!.ativo = false
    expect(verificar(e, '2026-12', '2026-12-15').filter((a) => a.diaId === e.meses['2026-12'].dias[2].id).map((a) => a.nivel)).toEqual(['erro'])
  })
  it('um mês que se cria a meio começa hoje', () => {
    const e = com({ regras: [R({})] })
    expect(criarMes(e, '2026-12', '2026-12-10').dias.map((d) => d.data.slice(8))).toEqual(['10', '17', '24', '31'])
    expect(criarMes(e, '2027-01', '2026-12-10').dias).toHaveLength(4)
    expect(criarMes(e, '2026-11', '2026-12-10').dias).toHaveLength(4)
  })
})

it('atualizar pelo horário não deita fora o que se juntou à mão', () => {
  const e = criar(com({ regras: [R({})] }), '2026-12'), m = e.meses['2026-12']
  m.dias.push({ id: 'x', data: '2026-12-21', locais: ['Parque'], saidas: [{ id: 'y', hora: '10:00', nomes: [{ d: 'A' }] }] })
  m.dias.find((d) => d.data === '2026-12-17')!.saidas.unshift({ id: 'z', hora: '09:30', nomes: [{ d: 'B' }] })
  m.dias = m.dias.filter((d) => d.data !== '2026-12-03')
  e.meses['2026-12'] = regerarMes(m, e.regras, e)
  expect(ver(e, '2026-12-21')).toEqual(['Parque 10:00'])
  expect(ver(e, '2026-12-17')).toEqual(['Salão 09:30 15:00'])
  expect(quem(e, '2026-12-17')[0]).toBe('B')
  expect(ver(e, '2026-12-03')).toEqual(['Salão 15:00'])
})

it('criar o mesmo mês em dois aparelhos dá os mesmos dias', () => {
  const e = com({ regras: [R({}), R({ id: 'dom', dia: 0, horas: ['09:30'], locais: ['Casa A', 'Casa B'] })], feriados: [F()] })
  const ids = (m: Estado['meses'][string]) => m.dias.flatMap((d) => [d.id, ...d.saidas.map((s) => s.id)])
  expect(ids(mesDe(e, '2027-01'))).toEqual(ids(mesDe(structuredClone(e), '2027-01')))
  expect(new Set(ids(mesDe(e, '2027-01'))).size).toBe(ids(mesDe(e, '2027-01')).length)
})

it('a nota sai na folha em todos os modelos', () => {
  const e = criar(com({ regras: [R({})] }), '2026-12')
  e.meses['2026-12'].dias[1].nota = 'Levar convites'
  for (const modelo of ['classico', 'semanas', 'lista'] as const) {
    const c = compor(e.meses['2026-12'], e.pessoas, { ...e.folha, modelo }, (t, tam) => t.length * tam * 0.5)
    expect(JSON.stringify(c), modelo).toContain('Levar convites')
  }
})
