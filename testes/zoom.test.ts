import { describe, expect, it } from 'vitest'
import { diasEntre, diaSemana, gerarMes, mesDe, somarMeses } from '../src/dados/calendario'
import { candidatos, distribuir, usos, verificar } from '../src/dados/distribuir'
import { estadoVazio } from '../src/dados/inicial'
import { FOLHA_PADRAO, lerFolha } from '../src/dados/leitores'
import { participacoes, SAIDAS, ZOOM } from '../src/dados/participa'
import { novaPessoa } from '../src/dados/pessoas'
import { razoesDe } from '../src/dados/porque'
import type { Estado } from '../src/dados/tipos'
import { eZoom, soPorZoom, vezesNoZoom } from '../src/dados/zoom'

const NOMES = ['Abel', 'Bento', 'Caio', 'Dinis', 'Elói', 'Fausto', 'Gil', 'Hélio', 'Ivo', 'Jorge', 'Luís', 'Mário']
/** Doze pessoas. A primeira terça é por Zoom, à quinta de tarde só podem as cinco primeiras e ao sábado podem todas. */
function comZoom(quem: string[] = ['Abel', 'Bento', 'Caio']): Estado {
  const e = estadoVazio(), b = { ocorrencias: [], meses: [], ativa: true, locais: ['Salão'] }
  e.pessoas = NOMES.map((n, i) => novaPessoa(n, { id: n, entra: quem.includes(n) ? [SAIDAS, ZOOM] : [SAIDAS], manhas: [0, 1, 2, 3, 4, 5, 6], tardes: i < 5 ? [4, 6] : [6] }))
  e.regras = [{ ...b, id: 'z', dia: 2, horas: ['15:15'], locais: ['Zoom'], ocorrencias: [1] }, { ...b, id: 'q', dia: 4, horas: ['15:00'] }, { ...b, id: 's', dia: 6, horas: ['09:30', '14:30'] }]
  return e
}
const propor = (e: Estado, de: string, n: number) => { for (let i = 0; i < n; i++) { const k = somarMeses(de, i); e.meses[k] = mesDe(e, k); e.meses[k] = distribuir(e, k).mes } return e }
const feitas = (e: Estado) => Object.values(e.meses).flatMap((m) => m.dias.flatMap((d) => d.saidas.flatMap((s) => s.nomes.map((n, i) => ({ data: d.data, local: d.locais[i], d: n.d })))))
const conta = (l: (string | undefined)[]) => l.reduce((m, x) => m.set(x!, (m.get(x!) ?? 0) + 1), new Map<string, number>())

describe('a saída por Zoom', () => {
  it('conhece-se pelo local, e um dia no salão e no Zoom não conta', () => {
    expect(['Zoom', ' zoom da congregação', 'JW Conf', 'Salão Reino/Zoom', 'Zoomarine', '', undefined].map(eZoom)).toEqual([true, true, true, false, false, false, false])
    expect([soPorZoom(['Zoom']), soPorZoom(['Zoom', 'Salão']), soPorZoom([])]).toEqual([true, false, false])
  })
  it('é só de quem a tem na ficha, mesmo que não possa nas outras terças, e vão uma pessoa de cada vez', () => {
    const e = propor(comZoom(), '2027-01', 12), z = feitas(e).filter((l) => eZoom(l.local))
    expect(z.length).toBe(12)
    expect(z.every((l) => diaSemana(l.data) === 2 && Number(l.data.slice(8)) <= 7)).toBe(true)
    expect(conta(z.map((l) => l.d))).toEqual(new Map([['Abel', 4], ['Bento', 4], ['Caio', 4]].sort((a, b) => z.findIndex((l) => l.d === a[0]) - z.findIndex((l) => l.d === b[0])) as [string, number][]))
    for (let i = 1; i < z.length; i++) expect(z[i].d).not.toBe(z[i - 1].d)
  })
  it('se ninguém estiver marcado, continua a ser de todos os que podem', () => {
    const e = comZoom([])
    for (const p of e.pessoas.slice(5)) p.tardes.push(2)
    propor(e, '2027-01', 3)
    expect(feitas(e).filter((l) => eZoom(l.local)).every((l) => NOMES.indexOf(l.d!) >= 5)).toBe(true)
  })
  it('quem só faz a do Zoom não vai às outras, e quem não a faz aparece na lista com a razão', () => {
    const e = comZoom(['Abel']); e.pessoas[0].entra = [ZOOM]
    propor(e, '2027-01', 2)
    expect(feitas(e).filter((l) => l.d === 'Abel').map((l) => l.local)).toEqual(['Zoom', 'Zoom'])
    const m = e.meses['2027-01'], z = m.dias.find((d) => eZoom(d.locais[0]))!, s = m.dias.find((d) => diaSemana(d.data) === 6)!
    expect(candidatos(e, usos(e.meses), z, z.saidas[0], 0).filter((c) => !c.impedido).map((c) => c.pessoa.id)).toEqual(['Abel'])
    expect(candidatos(e, usos(e.meses), z, z.saidas[0], 0).find((c) => c.pessoa.id === 'Gil')!.impedido).toBe('Não costuma fazer a saída por Zoom')
    expect(candidatos(e, usos(e.meses), s, s.saidas[0], 0).some((c) => c.pessoa.id === 'Abel')).toBe(false)
    expect(razoesDe(e, z, z.saidas[0], 0)).toContain('É a única pessoa que faz a saída por Zoom')
  })
  it('à mão pode pôr-se outra pessoa, e a app só avisa', () => {
    const e = comZoom(); e.meses['2027-01'] = mesDe(e, '2027-01')
    const z = e.meses['2027-01'].dias.find((d) => eZoom(d.locais[0]))!
    z.saidas[0].nomes = [{ d: 'Gil' }]
    e.meses['2027-01'] = distribuir(e, '2027-01').mes
    expect(feitas(e).find((l) => eZoom(l.local))!.d).toBe('Gil')
    expect(verificar(e, '2027-01', '2027-01-01').filter((a) => a.diaId === z.id)).toMatchObject([{ nivel: 'atencao', curto: 'Não costuma fazer a saída por Zoom' }])
  })
  it('quem está fora não vai, nem à do Zoom', () => {
    const e = comZoom(); e.pessoas[0].ausencias = [{ id: 'a', de: '2027-01-01', ate: '2027-12-31' }]
    propor(e, '2027-01', 4)
    expect(feitas(e).some((l) => l.d === 'Abel')).toBe(false)
  })
  it('aparece na ficha se houver uma no horário, e diz quem já a fez', () => {
    const e = comZoom()
    expect(participacoes(e).map((x) => x.id)).toContain(ZOOM)
    expect(participacoes({ ...e, regras: e.regras.slice(1), pessoas: [novaPessoa('Rui')] }).map((x) => x.id)).not.toContain(ZOOM)
    propor(e, '2027-01', 3)
    const v = vezesNoZoom(e, '2027-03-31')
    expect([...v.values()]).toEqual([1, 1, 1])
    expect([...vezesNoZoom(e, '2027-01-01').values()]).toEqual([])
  })
  it('uma folha guardada antes desta cor abre com ela', () => {
    const { corZoom: _, ...antiga } = FOLHA_PADRAO
    expect(lerFolha(antiga).corZoom).toBe(FOLHA_PADRAO.corZoom)
    expect(lerFolha({ corZoom: 'verde' }).corZoom).toBe(FOLHA_PADRAO.corZoom)
  })
})

describe('a distribuição ao longo de um ano', () => {
  const e = propor(comZoom(), '2027-01', 12), l = feitas(e)
  it('fica tudo preenchido e ninguém volta antes das duas semanas', () => {
    expect(l.every((x) => x.d)).toBe(true)
    for (const p of NOMES) { const d = l.filter((x) => x.d === p).map((x) => x.data).sort(); for (let i = 1; i < d.length; i++) expect(diasEntre(d[i - 1], d[i])).toBeGreaterThanOrEqual(13) }
  })
  it('no fim do ano todos foram quase as mesmas vezes', () => {
    const n = [...conta(l.map((x) => x.d)).values()]
    expect(n.length).toBe(NOMES.length)
    expect(Math.max(...n) - Math.min(...n)).toBeLessThanOrEqual(2)
  })
  it('as de cada um ficam espalhadas, sem duas perto e depois nenhuma durante muito tempo', () => {
    const pausas = NOMES.flatMap((p) => { const d = l.filter((x) => x.d === p).map((x) => x.data).sort(); return d.slice(1).map((x, i) => diasEntre(d[i], x)) })
    expect(Math.max(...pausas)).toBeLessThanOrEqual(63)
    expect(pausas.filter((x) => x < 20).length / pausas.length).toBeLessThan(0.35)
  })
  it('conta com a primeira do mês seguinte, para não gastar antes as únicas pessoas que a podem fazer', () => {
    // Só a Abel e o Bento fazem a do Zoom, e o Bento está fora no início de fevereiro.
    const x = comZoom(['Abel', 'Bento']); x.pessoas[1].ausencias = [{ id: 'a', de: '2027-02-01', ate: '2027-02-10' }]
    propor(x, '2027-01', 2)
    const dela = feitas(x).filter((y) => y.d === 'Abel').map((y) => y.data)
    expect(dela).toContain('2027-02-02')
    expect(dela.some((d) => d < '2027-02-02' && diasEntre(d, '2027-02-02') < 13)).toBe(false)
  })
  it('quem esteve parado muito tempo não é chamado a recuperar o que não fez', () => {
    const x = comZoom(); for (const p of x.pessoas.slice(5, 6)) p.ausencias = [{ id: 'a', de: '2027-03-01', ate: '2027-07-31' }]
    propor(x, '2027-01', 12)
    const n = (p: string) => feitas(x).filter((y) => y.d === p && y.data >= '2027-08').length
    // Falhou umas sete. Se as fosse recuperar ficava muito acima dos outros.
    expect(n('Fausto')).toBeLessThanOrEqual(Math.max(...NOMES.filter((p) => p !== 'Fausto').map(n)) + 1)
  })
  it('com pouca gente para tantas saídas, ninguém vai duas vezes na mesma semana e continua equilibrado', () => {
    const x = comZoom(); x.pessoas = x.pessoas.slice(0, 7)
    const f = feitas(propor(x, '2027-01', 6)), n = [...conta(f.map((y) => y.d)).values()]
    expect(f.every((y) => y.d)).toBe(true)
    for (const p of x.pessoas) { const d = f.filter((y) => y.d === p.id).map((y) => y.data).sort(); for (let i = 1; i < d.length; i++) expect(diasEntre(d[i - 1], d[i])).toBeGreaterThanOrEqual(7) }
    expect(Math.max(...n) - Math.min(...n)).toBeLessThanOrEqual(3)
  })
  it('a mesma pergunta dá sempre a mesma resposta', () => {
    const x = propor(comZoom(), '2027-01', 2), y = propor(comZoom(), '2027-01', 2)
    expect(feitas(x)).toEqual(feitas(y))
    x.meses['2027-03'] = gerarMes('2027-03', x.regras)
    expect(distribuir(x, '2027-03', 5).mes).toEqual(distribuir(x, '2027-03', 5).mes)
  })
})
