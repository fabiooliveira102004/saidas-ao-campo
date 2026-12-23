import { describe, expect, it } from 'vitest'
import { agrupar, gerarMes } from '../src/dados/calendario'
import { costumes, foraDoCostume, habitosDe } from '../src/dados/costume'
import { candidatos, distribuir, razao, usos } from '../src/dados/distribuir'
import { estadoVazio } from '../src/dados/inicial'
import { lerTarefa } from '../src/dados/leitores'
import { juntarPessoas, novaPessoa, tirarPessoa } from '../src/dados/pessoas'
import { tirarCargo } from '../src/dados/cargos'
import { donoDaTarefa, eMeu } from '../src/dados/responsavel'
import type { Estado, Tarefa } from '../src/dados/tipos'

/** Seis pessoas. As duas primeiras só têm ido à quinta de tarde e as outras só ao sábado de manhã. */
function comHistorico(): Estado {
  const e = estadoVazio(), b = { ocorrencias: [], meses: [], ativa: true, locais: ['Salão'] }
  e.pessoas = ['Abel', 'Bento', 'Caio', 'Dinis', 'Elói', 'Fausto'].map((n, i) => novaPessoa(n, { id: `p${i}`, cargos: [i % 2 ? 'servo' : 'anciao'] }))
  e.regras = [{ ...b, id: 'q', dia: 4, horas: ['15:00'] }, { ...b, id: 's', dia: 6, horas: ['09:30'] }]
  let quinta = 0, sabado = 0
  for (const k of ['2026-01', '2026-02', '2026-03', '2026-04', '2026-05', '2026-06']) {
    e.meses[k] = gerarMes(k, e.regras)
    for (const d of e.meses[k].dias) for (const s of d.saidas) s.nomes = [{ d: s.hora === '15:00' ? `p${quinta++ % 2}` : `p${2 + (sabado++ % 4)}` }]
  }
  return e
}
const quem = (e: Estado, k: string, hora: string) => new Set(e.meses[k].dias.flatMap((d) => d.saidas.filter((s) => s.hora === hora).map((s) => s.nomes[0].d)))

describe('aprender com os programas já feitos', () => {
  it('põe cada um na altura da semana em que costuma ir', () => {
    const e = comHistorico()
    e.meses['2026-08'] = gerarMes('2026-08', e.regras)
    const r = distribuir(e, '2026-08')
    e.meses['2026-08'] = r.mes
    expect(r.porResolver).toBe(0)
    expect(quem(e, '2026-08', '15:00')).toEqual(new Set(['p0', 'p1']))
    expect([...quem(e, '2026-08', '09:30')].every((p) => ['p2', 'p3', 'p4', 'p5'].includes(p!))).toBe(true)
  })
  it('antes chama outra pessoa do que dá três saídas no mês à mesma', () => {
    // Julho tem cinco quintas e só dois costumam ir.
    const e = comHistorico()
    e.meses['2026-07'] = gerarMes('2026-07', e.regras)
    const vezes = agrupar(distribuir(e, '2026-07').mes.dias.flatMap((d) => d.saidas.map((s) => s.nomes[0].d!)), (x) => x).map(([, l]) => l.length)
    expect(Math.max(...vezes)).toBe(2)
  })
  it('diz porquê, e quem nunca lá vai continua a poder ser escolhido', () => {
    const e = comHistorico(); e.opcoes.descanso = 0
    e.meses['2026-07'] = gerarMes('2026-07', e.regras)
    const dia = e.meses['2026-07'].dias.find((d) => d.saidas[0].hora === '15:00')!, l = candidatos(e, usos(e.meses), dia, dia.saidas[0], 0)
    expect(l.slice(0, 2).map((c) => c.pessoa.id).sort()).toEqual(['p0', 'p1'])
    expect(l.slice(2).map((c) => razao(c, dia.data))).toEqual(Array(4).fill('Não costuma ir à quinta-feira de tarde'))
    expect(l.every((c) => !c.impedido)).toBe(true)
  })
  it('se os do costume não puderem, vai outra pessoa e nada fica vazio', () => {
    const e = comHistorico()
    e.meses['2026-07'] = gerarMes('2026-07', e.regras)
    for (const p of e.pessoas.slice(0, 2)) p.ativo = false
    expect(distribuir(e, '2026-07').porResolver).toBe(0)
  })
  it('com pouco histórico não tira conclusões', () => {
    const e = comHistorico()
    for (const k of Object.keys(e.meses)) if (k !== '2026-06') delete e.meses[k]
    const c = costumes(e, '2026-07'), dia = gerarMes('2026-07', e.regras).dias.find((d) => d.saidas[0].hora === '15:00')!
    expect(e.pessoas.map((p) => foraDoCostume(c, p.id, dia, '15:00', 0, false))).toEqual([0, 0, 0, 0, 0, 0])
  })
  it('quem sempre foi a uma casa continua a ir quando o dia muda', () => {
    const e = comHistorico()
    for (const m of Object.values(e.meses)) for (const d of m.dias) if (d.saidas[0].hora === '09:30') d.locais = ['Casa Norte']
    const c = costumes(e, '2026-07'), dia = { id: 'x', data: '2026-07-07', locais: ['Casa Norte'], saidas: [] }
    expect(foraDoCostume(c, 'p2', dia, '09:30', 0, true)).toBe(0)
    expect(foraDoCostume(c, 'p0', dia, '09:30', 0, true)).toBeGreaterThan(1.5)
  })
  it('vê quando a ficha diz o contrário do que tem acontecido', () => {
    const e = comHistorico()
    e.pessoas[0].tardes = [0, 6]
    const [h] = habitosDe(e, e.pessoas[0], '2026-06-30')
    expect(h).toMatchObject({ dia: 4, parte: 'tardes', contra: true })
    expect(habitosDe(e, e.pessoas[2], '2026-06-30')).toMatchObject([{ dia: 6, parte: 'manhas', contra: false }])
  })
})

describe('de quem é cada lembrete', () => {
  const t = (x: Partial<Tarefa>): Tarefa => ({ id: 't', titulo: 'X', dia: 1, meses: [], feitas: [], ...x })
  const e = () => { const x = comHistorico(); x.pessoas[1].cargos.push('territorios'); return x }
  it('é de quem tem a responsabilidade, e muda com ela', () => {
    const x = e()
    expect(donoDaTarefa(x, t({ cargo: 'territorios' }))).toMatchObject({ nome: 'Bento', cargo: { id: 'territorios' } })
    x.pessoas[1].cargos = []; x.pessoas[4].cargos.push('territorios')
    expect(donoDaTarefa(x, t({ cargo: 'territorios' }))?.nome).toBe('Elói')
    expect(donoDaTarefa(x, t({ cargo: 'secretario' }))).toBeUndefined()
  })
  it('o que não é de ninguém é de quem está a ver', () => {
    const x = e(), dele = donoDaTarefa(x, t({ cargo: 'territorios' }))
    expect([eMeu(dele, 'p1'), eMeu(dele, 'p0'), eMeu(undefined, 'p0'), eMeu(dele, undefined)]).toEqual([true, false, true, true])
  })
  it('acompanha a pessoa que se junta a outra, que sai da lista, e o cargo que se apaga', () => {
    const x = e()
    x.tarefas = [t({ id: 'a', quem: { d: 'p3' } }), t({ id: 'b', cargo: 'territorios' })]
    juntarPessoas(x, 'p2', 'p3')
    expect(donoDaTarefa(x, x.tarefas[0])?.nome).toBe('Caio')
    tirarPessoa(x, 'p2', '2026-06-01')
    expect(donoDaTarefa(x, x.tarefas[0])).toEqual({ pessoas: [], nome: 'Caio' })
    tirarCargo(x, 'territorios')
    expect(x.tarefas[1].cargo).toBeUndefined()
  })
  it('guarda-se e volta a ler-se', () => {
    expect(lerTarefa({ id: 'a', titulo: 'X', dia: 3, quem: { d: 'p1' }, cargo: 'territorios' })).toEqual(t({ id: 'a', dia: 3, quem: { d: 'p1' } }))
    expect(lerTarefa({ id: 'a', titulo: 'X', dia: 3, cargo: 'territorios' }).cargo).toBe('territorios')
  })
})
