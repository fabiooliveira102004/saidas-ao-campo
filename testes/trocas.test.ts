import { describe, expect, it } from 'vitest'
import { criarMes, diasEntre } from '../src/dados/calendario'
import { candidatos, distribuir, razao, semDescanso, semanasDescanso, trocas, usos, verificar } from '../src/dados/distribuir'
import { estadoVazio, lerEstado } from '../src/dados/inicial'
import { novaPessoa } from '../src/dados/pessoas'
import { explicar, razoesDe, sugestoes, trocasExplicadas } from '../src/dados/porque'
import type { Estado, Pessoa } from '../src/dados/tipos'

const NOMES = ['Abel', 'Bento', 'Caio', 'Dinis', 'Elói', 'Fausto', 'Gil', 'Hélio', 'Ivo', 'Jaime', 'Leal', 'Mário', 'Nélson', 'Óscar', 'Paulo', 'Rui']
/** Dezasseis pessoas, uma casa para cada metade, o salão ao sábado à tarde e à quinta. */
function com(): Estado {
  const e = estadoVazio(), b = { ocorrencias: [], meses: [], ativa: true }
  e.pessoas = NOMES.map((n, i) => novaPessoa(n, { id: n, grupo: i % 2 ? 'g2' : 'g1' }))
  e.grupos = [{ id: 'g1', nome: 'Grupo 1' }, { id: 'g2', nome: 'Grupo 2' }] as Estado['grupos']
  e.regras = [{ ...b, id: 'c', dia: 6, horas: ['09:30'], locais: ['Casa Norte', 'Casa Sul'], grupos: [['g1'], ['g2']] }, { ...b, id: 's', dia: 6, horas: ['14:30'], locais: ['Salão'] }, { ...b, id: 'q', dia: 4, horas: ['15:00'], locais: ['Salão'] }]
  return e
}
const fazer = (e: Estado, ...ks: string[]) => { for (const k of ks) { e.meses[k] = criarMes(e, k, '2026-12-01'); e.meses[k] = distribuir(e, k).mes } return e }
const intervalos = (e: Estado) => [...usos(e.meses).values()].flatMap((l) => l.slice(1).map((u, i) => diasEntre(l[i].data, u.data)))
const lugar = (e: Estado, data: string, hora: string, indice = 0) => { const d = e.meses[data.slice(0, 7)].dias.find((x) => x.data === data && x.saidas.some((s) => s.hora === hora))!; return { d, s: d.saidas.find((s) => s.hora === hora)!, indice } }
const pessoa = (e: Estado, id: string) => e.pessoas.find((p) => p.id === id) as Pessoa

describe('descanso entre duas saídas', () => {
  it('são duas semanas se ninguém disser outra coisa, e de domingo a sábado também contam', () => {
    const e = com()
    expect(semanasDescanso(e)).toBe(2)
    expect([5, 12, 13, 14].map((n) => semDescanso(e, n))).toEqual([true, true, false, false])
    e.opcoes.descanso = 0
    expect(semDescanso(e, 1)).toBe(false)
  })
  it('a proposta respeita-o, também de um mês para o outro', () => {
    const e = fazer(com(), '2027-01', '2027-02', '2027-03')
    expect(Math.min(...intervalos(e))).toBeGreaterThanOrEqual(13)
    expect(verificar(e, '2027-02', '2027-01-01')).toEqual([])
    expect(explicar(e, '2027-02').geral.at(-1)).toBe('Entre duas saídas da mesma pessoa passam sempre pelo menos 2 semanas.')
  })
  it('com três semanas espera mais', () => {
    const e = com(); e.opcoes.descanso = 3
    expect(Math.min(...intervalos(fazer(e, '2027-01', '2027-02')))).toBeGreaterThanOrEqual(20)
  })
  it('se não houver mais ninguém alguém volta mais cedo, e diz-se', () => {
    const e = com()
    for (const p of e.pessoas.slice(3)) p.ativo = false
    fazer(e, '2027-01')
    expect(e.meses['2027-01'].dias.every((d) => d.saidas.every((s) => s.nomes[0].d))).toBe(true)
    expect(verificar(e, '2027-01', '2026-12-01').some((a) => /^\w+ no dia \d+\. Só passaram \d+ dias desde a saída de \d+ de janeiro$/.test(a.texto))).toBe(true)
  })
  it('avisa quando se põe alguém à mão pouco depois do mês anterior', () => {
    const e = fazer(com(), '2026-12', '2027-01'), a = lugar(e, '2026-12-31', '15:00'), b = lugar(e, '2027-01-07', '15:00')
    for (const l of [a, b]) l.s.nomes[0] = { d: 'Rui' }
    const x = verificar(e, '2027-01', '2027-01-01').filter((v) => v.saidaId === b.s.id)
    expect(x.map((v) => [v.texto, v.curto, v.nivel])).toContainEqual(['Rui no dia 7. Só passaram 7 dias desde a saída de 31 de dezembro', '7 dias depois da anterior', 'atencao'])
    const c = candidatos(e, usos(e.meses), b.d, b.s, 0).find((v) => v.pessoa.id === 'Rui')!
    expect(razao(c, b.d.data)).toBe('Dirigiu a 31 de dezembro, só 7 dias antes')
    expect(razoesDe(e, b.d, b.s, 0)).toContain('Dirigiu a 31 de dezembro, só 7 dias antes')
  })
  it('guarda-se numa cópia, e um valor sem sentido não entra', () => {
    const volta = (n: unknown) => lerEstado(JSON.parse(JSON.stringify({ ...com(), opcoes: { descanso: n } }))).opcoes.descanso
    expect([3, 0, 9, 'x', null].map(volta)).toEqual([3, 0, undefined, undefined, undefined])
  })
})

describe('sugestões para trocar', () => {
  it('dá três nomes livres, com uma razão para cada, e nunca quem já lá está', () => {
    const e = fazer(com(), '2027-01', '2027-02'), l = lugar(e, '2027-02-13', '14:30'), mapa = usos(e.meses), lista = candidatos(e, mapa, l.d, l.s, 0)
    const r = sugestoes(e, l.d, l.s, 0, lista, mapa)
    expect(r).toHaveLength(3)
    for (const s of r) {
      expect(s.c.pessoa.id).not.toBe(l.s.nomes[0].d)
      expect(s.c.impedido || s.c.mesmoDia).toBeFalsy()
      expect(s.razoes.length + s.contra.length).toBeGreaterThan(0)
    }
  })
  it('quem foi há pouco só é sugerido se não houver mais ninguém', () => {
    const e = fazer(com(), '2027-01', '2027-02'), l = lugar(e, '2027-02-13', '14:30')
    const r = () => { const mapa = usos(e.meses); return sugestoes(e, l.d, l.s, 0, candidatos(e, mapa, l.d, l.s, 0), mapa) }
    expect(r().every((s) => !s.c.perto && !s.c.mesmaSemana)).toBe(true)
    const casa = lugar(e, '2027-02-13', '09:30'), mapa = usos(e.meses)
    expect(sugestoes(e, casa.d, casa.s, 0, candidatos(e, mapa, casa.d, casa.s, 0), mapa).every((s) => s.c.pessoa.grupo === 'g1')).toBe(true)
    const cansados = candidatos(e, usos(e.meses), l.d, l.s, 0).filter((c) => c.perto && !c.mesmoDia).map((c) => c.pessoa.id)
    expect(cansados.length).toBeGreaterThan(0)
    for (const p of e.pessoas) p.ativo = cansados.includes(p.id)
    expect(r().length).toBeGreaterThan(0)
    expect(r().every((s) => s.contra.some((x) => /só \d+ dias? (antes|depois)|nesta semana/.test(x)))).toBe(true)
  })
  it('o que se diz de cada um é verdade', () => {
    const e = fazer(com(), '2027-01', '2027-02'), mapa = usos(e.meses)
    for (const d of e.meses['2027-02'].dias) for (const s of d.saidas) s.nomes.forEach((_, i) => {
      for (const x of sugestoes(e, d, s, i, candidatos(e, mapa, d, s, i), mapa, 16)) {
        const id = x.c.pessoa.id, outras = (mapa.get(id) ?? []).filter((u) => u.saidaId !== s.id || u.indice !== i), noMes = outras.filter((u) => u.data.startsWith('2027-02')).length, t = [...x.razoes, ...x.contra].join(' | ')
        expect(/Ainda não vai nenhuma vez em fevereiro/.test(t)).toBe(noMes === 0)
        expect(/Fica com (\d+) saídas em fevereiro/.exec(t)?.[1]).toBe(noMes ? String(noMes + 1) : undefined)
        const depois = /depois só vai a (\d+) de/.exec(t)
        if (depois) expect(outras.some((u) => u.data > d.data && Number(u.data.slice(8)) === Number(depois[1]))).toBe(true)
        expect(/só \d+ dias? (antes|depois)/.test(t)).toBe(outras.some((u) => semDescanso(e, Math.abs(diasEntre(u.data, d.data)))))
      }
    })
  })
})

describe('trocar de dia com outra pessoa', () => {
  it('só propõe trocas em que os dois podem e ninguém fica pior', () => {
    const e = fazer(com(), '2027-01', '2027-02'), antes = verificar(e, '2027-02', '2027-01-01').length
    let n = 0
    for (const d of e.meses['2027-02'].dias) for (const s of d.saidas) s.nomes.forEach((_, i) => {
      for (const t of trocas(e, '2027-02', d, s, i, '2027-01-01')) {
        n++
        const x = structuredClone(e), em = (dia: string, saida: string) => x.meses['2027-02'].dias.find((y) => y.id === dia)!.saidas.find((y) => y.id === saida)!.nomes
        em(d.id, s.id)[i] = { d: t.vem.pessoa.id }
        em(t.dia.id, t.saida.id)[t.indice] = { d: t.vai.pessoa.id }
        expect(verificar(x, '2027-02', '2027-01-01').length).toBeLessThanOrEqual(antes)
      }
    })
    expect(n).toBeGreaterThan(20)
  })
  it('quem não pode naquela altura passa para outra em que pode, e diz-se', () => {
    const e = fazer(com(), '2027-01'), l = lugar(e, '2027-01-16', '14:30'), eu = pessoa(e, l.s.nomes[0].d!)
    eu.tardes = eu.tardes.filter((x) => x !== 6)
    const r = trocasExplicadas(e, '2027-01', l.d, l.s, 0)
    expect(r.length).toBeGreaterThan(0)
    for (const t of r) {
      expect(t.saida.hora === '14:30' && t.dia.data.slice(8) !== '16' && t.vai.impedido).toBeFalsy()
      expect(t.razoes).toContain(`${eu.nome} deixa de estar numa altura em que não pode`)
      expect(t.razoes).toContain('Ninguém fica com mais saídas do que tinha')
    }
  })
  it('não troca com dias que já passaram, nem com quem não pode', () => {
    const e = fazer(com(), '2027-01'), l = lugar(e, '2027-01-23', '14:30')
    expect(trocas(e, '2027-01', l.d, l.s, 0, '2027-01-15').every((t) => t.dia.data >= '2027-01-15')).toBe(true)
    for (const p of e.pessoas) if (p.id !== l.s.nomes[0].d) p.ausencias = [{ id: 'a', de: '2027-01-23', ate: '2027-01-23' }]
    expect(trocas(e, '2027-01', l.d, l.s, 0, '2027-01-01').filter((t) => t.dia.data !== '2027-01-23')).toEqual([])
  })
})
