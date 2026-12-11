import { describe, expect, it } from 'vitest'
import { diasEntre, feriado, gerarMes, regerarMes } from '../src/dados/calendario'
import { candidatos, distribuir, EVITADO, largarDaApp, razao, ritmo, usos } from '../src/dados/distribuir'
import { estadoVazio } from '../src/dados/inicial'
import { lerMes } from '../src/dados/leitores'
import { participacaoNasSaidas } from '../src/dados/participacao'
import { juntarPessoas, novaPessoa, tirarPessoa } from '../src/dados/pessoas'
import { explicar, razoesDe } from '../src/dados/porque'
import type { Estado } from '../src/dados/tipos'

const NOMES = ['Abel', 'Bento', 'Caio', 'Dinis', 'Elói', 'Fausto', 'Gil', 'Hélio']
/** Oito pessoas a rodar há seis meses, e o Novato, que dirigiu pela primeira vez no último sábado de junho. */
function comNovato(): Estado {
  const e = estadoVazio(), b = { ocorrencias: [], meses: [], ativa: true, locais: ['Salão'] }
  e.pessoas = [...NOMES, 'Novato'].map((n) => novaPessoa(n, { id: n }))
  e.regras = [{ ...b, id: 'q', dia: 4, horas: ['15:00'] }, { ...b, id: 's', dia: 6, horas: ['09:30'] }]
  let i = 0
  for (const k of ['2026-01', '2026-02', '2026-03', '2026-04', '2026-05', '2026-06']) {
    e.meses[k] = gerarMes(k, e.regras)
    for (const d of e.meses[k].dias) for (const s of d.saidas) s.nomes = [{ d: NOMES[i++ % 8] }]
  }
  e.meses['2026-06'].dias.at(-1)!.saidas[0].nomes = [{ d: 'Novato' }]
  return e
}
const propor = (e: Estado, k: string) => { e.meses[k] ??= gerarMes(k, e.regras); e.meses[k] = distribuir(e, k).mes; return e.meses[k] }
const datas = (e: Estado, quem: string) => (usos(e.meses).get(quem) ?? []).map((u) => u.data)

describe('quem está a começar', () => {
  it('não volta logo a seguir a ter dirigido pela primeira vez', () => {
    const e = comNovato(), primeira = datas(e, 'Novato')[0]
    propor(e, '2026-07'); propor(e, '2026-08')
    const l = datas(e, 'Novato')
    expect(l.length).toBeGreaterThan(1)
    expect(diasEntre(primeira, l[1])).toBeGreaterThanOrEqual(35)
  })
  it('depois entra no ritmo dos outros, sem recuperar o que não fez', () => {
    const e = comNovato()
    for (const k of ['2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12']) propor(e, k)
    const n = (q: string) => datas(e, q).filter((d) => d > '2026-07').length
    expect(n('Novato')).toBeLessThanOrEqual(Math.max(...NOMES.map(n)))
  })
  it('a lista de nomes diz que está a começar, e não o sugere', () => {
    const e = comNovato(); e.meses['2026-07'] = gerarMes('2026-07', e.regras)
    const d = e.meses['2026-07'].dias[0], l = candidatos(e, usos(e.meses), d, d.saidas[0], 0), novato = l.find((c) => c.pessoa.id === 'Novato')!
    expect(l[0]).not.toBe(novato)
    expect(novato.cedo && razao(novato, d.data)).toMatch(/^Está a começar e /)
  })
  it('numa app acabada de estrear ninguém é tratado como novo', () => {
    const e = comNovato(); for (const k of Object.keys(e.meses)) if (k !== '2026-06') delete e.meses[k]
    expect(ritmo(e, usos(e.meses), '2026-07').novos.size).toBe(0)
  })
  it('no Início não aparece como quem participa menos', () => {
    const e = comNovato()
    expect(participacaoNasSaidas(e, 6, '2026-06-30').linhas.find((l) => l.pessoa.id === 'Novato')).toMatchObject({ novo: 'começou', comparado: 'normal' })
  })
})

describe('a proposta', () => {
  it('não põe a mesma pessoa em duas semanas seguidas quando há outras', () => {
    const e = comNovato()
    for (const k of ['2026-07', '2026-08', '2026-09']) propor(e, k)
    for (const p of e.pessoas) { const l = datas(e, p.id).filter((d) => d >= '2026-07'); for (let i = 1; i < l.length; i++) expect(diasEntre(l[i - 1], l[i])).toBeGreaterThanOrEqual(14) }
  })
  it('ninguém vai duas vezes enquanto houver quem possa e não vá nenhuma', () => {
    const e = comNovato(); e.regras = e.regras.slice(1); propor(e, '2026-07')
    const l = e.meses['2026-07'].dias.map((d) => d.saidas[0].nomes[0].d)
    expect(new Set(l).size).toBe(l.length)
  })
  it('quem se pediu para evitar fica de fora, mas pode ser posto à mão e aí fica', () => {
    const e = comNovato(); e.meses['2026-07'] = { ...gerarMes('2026-07', e.regras), evitar: ['Abel', 'Bento'] }
    const d = e.meses['2026-07'].dias[0]
    expect(candidatos(e, usos(e.meses), d, d.saidas[0], 0).filter((c) => c.impedido === EVITADO).map((c) => c.pessoa.id).sort()).toEqual(['Abel', 'Bento'])
    d.saidas[0].nomes = [{ d: 'Abel' }]
    propor(e, '2026-07')
    expect(datas(e, 'Abel').filter((x) => x > '2026-07')).toEqual([d.data])
    expect(datas(e, 'Bento').filter((x) => x > '2026-07')).toEqual([])
    e.meses['2026-07'] = distribuir(e, '2026-07', 7).mes
    expect(datas(e, 'Bento').filter((x) => x > '2026-07')).toEqual([])
    const m = structuredClone(e.meses['2026-07']); largarDaApp(m)
    expect(m.dias.flatMap((x) => x.saidas.flatMap((s) => s.nomes.filter((n) => n.d)))).toEqual([{ d: 'Abel' }])
  })
  it('os evitados guardam-se com o mês e acompanham as mudanças nas pessoas', () => {
    const e = comNovato()
    expect(lerMes('2026-07', { evitar: ['Abel', 3, 'Abel', ''] }).evitar).toEqual(['Abel'])
    expect('evitar' in lerMes('2026-07', { evitar: [] })).toBe(false)
    e.meses['2026-07'] = { ...gerarMes('2026-07', e.regras), evitar: ['Abel', 'Bento'] }
    expect(regerarMes(e.meses['2026-07'], e.regras).evitar).toEqual(['Abel', 'Bento'])
    juntarPessoas(e, 'Caio', 'Abel')
    expect(e.meses['2026-07'].evitar).toEqual(['Caio', 'Bento'])
    tirarPessoa(e, 'Caio'); tirarPessoa(e, 'Bento')
    expect('evitar' in e.meses['2026-07']).toBe(false)
  })
})

describe('porquê estes nomes', () => {
  it('explica quem ficou de fora e cada nome, e não diz nada que não seja verdade', () => {
    const e = comNovato(); e.meses['2026-07'] = { ...gerarMes('2026-07', e.regras), evitar: ['Abel'] }
    e.pessoas.find((p) => p.id === 'Bento')!.ausencias = [{ id: 'a', de: '2026-07-01', ate: '2026-07-31' }]
    propor(e, '2026-07')
    const x = explicar(e, '2026-07'), fora = new Map(x.fora.map((f) => [f.pessoa.id, f.razao]))
    expect(fora.get('Abel')).toBe('Pediste para evitar')
    expect(fora.get('Bento')).toBe('Está fora o mês todo')
    expect(fora.get('Novato')).toBe(`Está a começar, e a última foi a ${Number(datas(e, 'Novato')[0].slice(8))} de junho`)
    expect(x.nomes.length).toBe(e.meses['2026-07'].dias.length)
    expect(x.nomes.every((n) => n.daApp)).toBe(true)
    for (const n of x.nomes) for (const r of n.razoes) { const q = r.match(/^Costuma ir .*, (\d+) vezes no último ano$/); if (q) expect(datas(e, n.pessoa.id).filter((d) => d < '2026-07' && !feriado(d) && diasEntre(d, n.data) % 7 === 0).length).toBe(Number(q[1])) }
  })
  it('diz quando era a única pessoa livre', () => {
    const e = comNovato(), k = '2026-07'; e.meses[k] = gerarMes(k, e.regras)
    const d = e.meses[k].dias[0], s = d.saidas[0]
    for (const p of e.pessoas) if (p.id !== 'Gil') p.ativo = false
    s.nomes = [{ d: 'Gil', a: 1 }]
    expect(razoesDe(e, d, s, 0)).toContain('Mais ninguém podia')
  })
})
