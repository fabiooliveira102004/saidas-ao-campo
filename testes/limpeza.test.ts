import { describe, expect, it } from 'vitest'
import { inicioSemana, somarDias } from '../src/dados/calendario'
import { oQueMuda } from '../src/dados/eventos'
import { acabarGrupo } from '../src/dados/grupos'
import { historiaDe } from '../src/dados/historia'
import { estadoVazio, lerEstado } from '../src/dados/inicial'
import type { OMeu } from '../src/dados/api'
import { asMinhasLimpezas, dizerNaVez, dizerVez, limpezaDaReuniao, limpezaDe, limpezaDoMeu, limpezaPorTratar, mudarComo, nomeDoGrupo, porRepartir, porVez, quemLimpa, refazer, repartir, semVez, terLimpeza, textoLimpeza, trocarGrupo, vezesDe, vezesDoGrupo } from '../src/dados/limpeza'
import { comporLimpeza } from '../src/folha/comporLimpeza'
import { novaPessoa } from '../src/dados/pessoas'
import { juntar } from '../src/dados/registos'
import type { ComoLimpa, Estado } from '../src/dados/tipos'

const HOJE = '2027-01-06', SEGUNDA = '2027-01-04'
/** Uma congregação inventada, com reuniões à quarta e ao domingo. */
function com(n = 7): Estado {
  const e = estadoVazio()
  e.grupos = Array.from({ length: n }, (_, i) => ({ id: `g${i + 1}`, nome: `Grupo ${i + 1}` }))
  e.reunioes = [{ id: 'm', tipo: 'meio', dia: 3, hora: '20:00', local: '' }, { id: 'f', tipo: 'fim', dia: 0, hora: '10:00', local: '' }]
  return e
}
const feito = (n: number, como: ComoLimpa = 'semana', semanas = 52, primeiro = 'g1') => {
  const e = com(n), l = terLimpeza(e); l.como = como
  const v = vezesDe(e, como, HOJE, semanas)
  porVez(l, v[0], { d: primeiro }, HOJE); repartir(e, l, v, HOJE)
  return { e, l, v, quem: v.map((x) => quemLimpa(l, x).d) }
}
const congresso = (de: string, ate: string) => ({ id: 'c', tipo: 'congresso' as const, nome: 'Congresso inventado', de, ate, reunioes: { meio: 'nao' as const, fim: 'nao' as const }, semSaida: true }) as unknown as Estado['eventos'][number]
const contas = (l: (string | undefined)[]) => { const m = new Map<string, number>(); for (const x of l) if (x) m.set(x, (m.get(x) ?? 0) + 1); return [...m.values()] }

describe('repartir a limpeza pelos grupos', () => {
  it('começa em quem se disser e segue a ordem dos grupos, com o 10 depois do 9', () => {
    expect(feito(7, 'semana', 9, 'g4').quem).toEqual(['g4', 'g5', 'g6', 'g7', 'g1', 'g2', 'g3', 'g4', 'g5'])
    expect(feito(10, 'semana', 11, 'g8').quem).toEqual(['g8', 'g9', 'g10', 'g1', 'g2', 'g3', 'g4', 'g5', 'g6', 'g7', 'g8'])
  })
  it('num ano nenhum grupo limpa mais do que outro, seja qual for a forma de repartir', () => {
    for (const n of [1, 2, 3, 4, 5, 6, 7, 8, 9]) for (const como of ['semana', 'mes', 'reuniao'] as const) {
      const { quem, l, v } = feito(n, como), c = contas(quem)
      expect(quem.every(Boolean)).toBe(true)
      expect(Math.max(...c) - Math.min(...c), `${n} grupos, ${como}`).toBeLessThanOrEqual(1)
      // Com dois grupos e um por reunião, para não calhar sempre o meio da semana ao mesmo, às vezes um faz o fim de uma e o meio da outra.
      if (n > 1 && !(n === 2 && como === 'reuniao')) expect(quem.some((x, i) => i > 0 && x === quem[i - 1]), `${n} grupos, ${como}, seguidas`).toBe(false)
      if (n > 1 && como === 'reuniao') { expect(v.some((x, i) => x.i === 1 && quem[i] === quem[i - 1]), `${n} grupos na mesma semana`).toBe(false); for (let g = 1; g <= n; g++) { const suas = vezesDoGrupo(l, v, `g${g}`), meio = suas.filter((x) => x.i === 0).length; expect(Math.abs(suas.length - 2 * meio), `${n} grupos, o ${g} ao meio da semana`).toBeLessThanOrEqual(2) } }
    }
  })
  it('não mexe no que se escolheu à mão, e não dá logo a seguir a quem já tem uma vez marcada', () => {
    const e = com(), l = terLimpeza(e), v = vezesDe(e, 'semana', HOJE, 14)
    porVez(l, v[0], { d: 'g1' }, HOJE); porVez(l, v[2], { d: 'g2' }, HOJE); repartir(e, l, v, HOJE)
    const quem = v.map((x) => quemLimpa(l, x).d)
    expect([quem[0], quem[2]]).toEqual(['g1', 'g2'])
    expect(quem[1]).toBe('g3')
    quem.forEach((x, i) => expect(quem.slice(i + 1, i + 3)).not.toContain(x))
    expect(Math.max(...contas(quem)) - Math.min(...contas(quem))).toBeLessThanOrEqual(1)
  })
  it('continua de onde ia quando se juntam mais semanas', () => {
    const { e, l } = feito(7, 'semana', 5), v = vezesDe(e, 'semana', HOJE, 12)
    expect(porRepartir(e, l, v, HOJE)).toHaveLength(7)
    repartir(e, l, v, HOJE)
    expect(v.map((x) => quemLimpa(l, x).d)).toEqual(['g1', 'g2', 'g3', 'g4', 'g5', 'g6', 'g7', 'g1', 'g2', 'g3', 'g4', 'g5'])
  })
  it('sem grupos não faz nada', () => { const e = com(0), l = terLimpeza(e); expect(repartir(e, l, vezesDe(e, 'semana', HOJE, 4), HOJE)).toBe(0); expect(l.semanas).toEqual({}) })
})

describe('as vezes', () => {
  it('um mês vai inteiro e a semana é do mês onde tem mais dias', () => {
    const { v, l } = feito(3, 'mes', 9)
    expect(v.map((x) => [dizerVez(x, 'mes'), x.semanas.length, quemLimpa(l, x).d])).toEqual([['Janeiro 2027', 4, 'g1'], ['Fevereiro 2027', 4, 'g2'], ['Março 2027', 4, 'g3']])
    // A primeira semana de janeiro é a de 4, porque a anterior tem mais dias de dezembro.
    expect(v[0].semanas[0]).toBe('2027-01-04')
    expect(Object.keys(l.semanas)).toHaveLength(12)
  })
  it('na semana de um congresso ninguém limpa, e o grupo que lá estava volta se o congresso sair', () => {
    const { e, l, v } = feito(7, 'semana', 9), antes = structuredClone(e)
    e.eventos = [congresso('2027-01-22', '2027-01-24')]
    const agora = vezesDe(e, 'semana', HOJE, 9)
    expect(agora.filter((x) => x.sem).map((x) => [x.chave, x.sem])).toEqual([['2027-01-18', 'Congresso inventado']])
    expect(vezesDoGrupo(l, agora, 'g3')).toHaveLength(0)
    expect(oQueMuda(antes, e, HOJE)).toContain('O Grupo 3 já não limpa o salão de 18 a 24 de janeiro, porque não há reunião.')
    // A seguir é ele, que é quem espera há mais tempo.
    const mais = vezesDe(e, 'semana', HOJE, 12); repartir(e, l, mais, HOJE)
    expect(quemLimpa(l, mais[9]).d).toBe('g3')
    e.eventos = []
    expect(vezesDoGrupo(l, v, 'g3')).toHaveLength(1)
  })
  it('quem só vê o programa não tem o horário e percebe na mesma as semanas sem reuniões', () => {
    const e = { reunioes: [], eventos: [congresso('2027-01-22', '2027-01-24')] }
    expect(vezesDe(e, 'semana', HOJE, 4).map((x) => x.sem)).toEqual([undefined, undefined, 'Congresso inventado', undefined])
    expect(vezesDe(e, 'reuniao', HOJE, 1).map((x) => dizerVez(x, 'reuniao'))).toEqual(['Meio da semana de 4 a 10 de janeiro', 'Fim da semana de 4 a 10 de janeiro'])
  })
  it('diz-se bem a meio de uma frase', () => {
    const e = com()
    expect((['semana', 'mes', 'reuniao'] as const).map((c) => dizerNaVez(vezesDe(e, c, HOJE, 1).at(-1)!, c))).toEqual(['de 4 a 10 de janeiro', 'em janeiro', 'no domingo, 10 de janeiro'])
    expect(dizerNaVez(vezesDe(e, 'reuniao', HOJE, 1)[0], 'reuniao')).toBe('na quarta-feira, 6 de janeiro')
  })
})

describe('trocar e mudar', () => {
  it('dois grupos trocam de vez, e nenhum fica a limpar mais', () => {
    const { l, v } = feito(7, 'semana', 14), outra = trocarGrupo(l, v, v[1], 'g5', HOJE)
    expect(outra?.chave).toBe(v[4].chave)
    expect([1, 4].map((i) => quemLimpa(l, v[i]))).toEqual([{ d: 'g5' }, { d: 'g2' }])
    expect(contas(v.map((x) => quemLimpa(l, x).d))).toEqual(Array(7).fill(2))
  })
  it('numa vez vazia só entra, sem mexer nas outras', () => {
    const { l, v } = feito(7, 'semana', 9); porVez(l, v[3], {}, HOJE)
    expect(trocarGrupo(l, v, v[3], 'g1', HOJE)).toBeUndefined()
    expect([quemLimpa(l, v[3]).d, quemLimpa(l, v[7]).d]).toEqual(['g1', 'g1'])
  })
  it('passar para um mês ou para cada reunião deixa esta semana como está e reparte o resto até onde já ia', () => {
    for (const como of ['mes', 'reuniao'] as const) {
      const { e, l } = feito(5, 'semana', 12, 'g3'); l.semanas['2026-12-28'] = [{ d: 'g2' }]
      mudarComo(e, l, como, HOJE)
      const v = vezesDe(e, como, HOJE, 12)
      expect(l.semanas['2026-12-28']).toEqual([{ d: 'g2' }])
      expect(quemLimpa(l, v[0]).d).toBe('g3')
      expect(porRepartir(e, l, v, HOJE)).toHaveLength(0)
      mudarComo(e, l, 'semana', HOJE)
      expect(quemLimpa(l, vezesDe(e, 'semana', HOJE, 1)[0]).d).toBe('g3')
      expect(porRepartir(e, l, vezesDe(e, 'semana', HOJE, 12), HOJE)).toHaveLength(0)
    }
  })
  it('o que já passou fica como foi', () => {
    const { l, v } = feito(3, 'mes', 4), dia20 = '2027-01-20'
    trocarGrupo(l, v, v[0], 'g3', dia20)
    expect(['2027-01-04', '2027-01-11', '2027-01-18', '2027-01-25'].map((s) => l.semanas[s][0].d)).toEqual(['g1', 'g1', 'g3', 'g3'])
  })
  it('um grupo novo avisa que ficou de fora e entra quando se reparte outra vez, sem mexer no que se escolheu à mão', () => {
    const { e, l, v } = feito(4, 'semana', 16); trocarGrupo(l, v, v[6], 'g1', HOJE)
    const aMao = v.map((x) => quemLimpa(l, x)).map((n, i) => (n.a ? '' : `${i} ${n.d}`)).filter(Boolean)
    e.grupos.push({ id: 'g5', nome: 'Grupo 5' })
    expect(semVez(e, l, v).map((g) => g.id)).toEqual(['g5'])
    refazer(e, l, v, HOJE)
    expect(semVez(e, l, v)).toEqual([])
    expect(aMao.every((x) => { const [i, d] = x.split(' '); return quemLimpa(l, v[Number(i)]).d === d })).toBe(true)
    expect(Math.max(...contas(v.map((x) => quemLimpa(l, x).d))) - Math.min(...contas(v.map((x) => quemLimpa(l, x).d)))).toBeLessThanOrEqual(1)
  })
  it('só avisa depois de a limpeza estar começada, e só das próximas quatro semanas', () => {
    const e = com(5); expect(limpezaPorTratar(e, HOJE)).toBeUndefined()
    terLimpeza(e); expect(limpezaPorTratar(e, HOJE)).toBeUndefined()
    const f = feito(5, 'semana', 3); expect(limpezaPorTratar(f.e, HOJE)).toEqual({ texto: 'Escolher quem limpa o salão', ajuda: 'Falta o grupo de 25 a 31 de janeiro' })
    expect(limpezaPorTratar(feito(5, 'semana', 4).e, HOJE)).toBeUndefined()
  })
  it('um grupo que acaba deixa escrito o que limpou e deixa livre o que faltava', () => {
    const { e, l } = feito(4, 'semana', 6, 'g2'); l.semanas['2026-12-28'] = [{ d: 'g3' }]; l.gerais = [{ id: 'x', data: '2027-03-20', grupos: ['g3', 'g1'] }]
    acabarGrupo(e, 'g3', undefined, true, true, HOJE)
    expect(l.semanas['2026-12-28']).toEqual([{ t: 'Grupo 3' }])
    expect(l.semanas['2027-01-11']).toEqual([{}])
    expect(l.gerais[0].grupos).toEqual(['g1'])
    repartir(e, l, vezesDe(e, 'semana', HOJE, 6), HOJE)
    expect(porRepartir(e, l, vezesDe(e, 'semana', HOJE, 6), HOJE)).toHaveLength(0)
    // Quem o eliminou pode não ter o acesso à limpeza. As semanas dele contam na mesma como livres.
    e.grupos = e.grupos.filter((g) => g.id !== 'g4')
    expect(porRepartir(e, l, vezesDe(e, 'semana', HOJE, 6), HOJE).length).toBeGreaterThan(0)
    repartir(e, l, vezesDe(e, 'semana', HOJE, 6), HOJE)
    expect(vezesDe(e, 'semana', HOJE, 6).map((v) => quemLimpa(l, v).d)).not.toContain('g4')
  })
})

describe('onde mais se vê', () => {
  it('no programa da reunião, na ficha de quem é do grupo e no texto para enviar', () => {
    const { e, l, v } = feito(3, 'semana', 4)
    e.pessoas = [novaPessoa('Ana Um', { id: 'ana', grupo: 'g2' }), novaPessoa('Rui Sem', { id: 'rui' })]
    l.gerais = [{ id: 'x', data: '2027-03-20', hora: '09:30', grupos: [], nota: 'Trazer luvas' }]
    expect([limpezaDaReuniao(e, SEGUNDA, 'meio')?.nome, limpezaDaReuniao(e, SEGUNDA, 'fim')?.nome, limpezaDaReuniao(e, '2027-06-07', 'fim')]).toEqual(['Grupo 1', 'Grupo 1', undefined])
    expect(historiaDe(e, e.pessoas[0], HOJE).vem.map((x) => [x.data, x.texto, x.sub])).toEqual([['2027-01-11', 'Limpeza do salão', 'com o grupo, de 11 a 17 de janeiro'], ['2027-03-20', 'Limpeza geral do salão', '09:30, com todos']])
    expect(historiaDe(e, e.pessoas[1], HOJE).vem).toEqual([])
    const t = textoLimpeza(e, l, v, HOJE)
    expect(t).toContain('4 a 10 de janeiro\n*Grupo 1*')
    expect(t).toContain('Todos os grupos\nTrazer luvas')
    expect(t.replace(/\d\d:\d\d/g, '')).not.toMatch(/[:;]/)
  })
  it('com um grupo por reunião, cada reunião diz o seu', () => { const { e } = feito(3, 'reuniao', 2); expect((['meio', 'fim'] as const).map((t) => limpezaDaReuniao(e, SEGUNDA, t)?.nome)).toEqual(['Grupo 1', 'Grupo 2']) })
  it('guarda-se, volta a ler-se igual e o que vem estragado não entra', () => {
    const { e } = feito(4, 'reuniao', 3); limpezaDe(e)!.gerais = [{ id: 'x', data: '2027-03-20', hora: '09:30', grupos: ['g1'], nota: 'Levar baldes' }]
    expect(lerEstado(JSON.parse(JSON.stringify(e))).limpezas).toEqual(e.limpezas)
    const mau = lerEstado({ ...JSON.parse(JSON.stringify(e)), limpezas: [{ id: 'salao', como: 'ano', fazer: ['  ', 'Varrer', 3], semanas: { ontem: [{ d: 'g1' }], '2027-01-04': [{ d: 'g1' }, {}, { d: 'g2' }] }, gerais: [{ data: 'nunca' }] }] }).limpezas[0]
    expect(mau).toEqual({ id: 'salao', como: 'semana', fazer: ['Varrer'], semanas: { '2027-01-04': [{ d: 'g1' }, {}] }, gerais: [] })
  })
  it('duas pessoas a mudar semanas diferentes ficam com as duas mudanças', () => {
    const { l } = feito(5, 'semana', 6), aqui = structuredClone(l), la = structuredClone(l)
    aqui.semanas['2027-01-11'] = [{ d: 'g5' }]; la.semanas['2027-01-25'] = [{ d: 'g1' }]; la.fazer.push('Regar as plantas')
    const r = juntar(l, aqui, la) as typeof l
    expect([r.semanas['2027-01-11'], r.semanas['2027-01-25'], r.fazer.at(-1)]).toEqual([[{ d: 'g5' }], [{ d: 'g1' }], 'Regar as plantas'])
  })
  it('as semanas começam sempre à segunda', () => { const { l } = feito(3, 'reuniao', 8); for (const s of Object.keys(l.semanas)) expect(inicioSemana(s)).toBe(s); expect(somarDias(SEGUNDA, 0)).toBe(SEGUNDA); expect(nomeDoGrupo({ grupos: [] }, { t: 'Grupo antigo' })).toBe('Grupo antigo') })
  it('quem só vê fica com as vezes do seu grupo, com a semana de um congresso já fora', () => {
    const meu = { pessoa: 'ana', meses: [], pessoas: [], ausencias: [], respostas: [], eventos: [{ id: 'c', tipo: 'congresso', nome: 'Congresso inventado', de: '2027-01-15', ate: '2027-01-17', reunioes: { meio: 'nao', fim: 'nao' } }],
      limpeza: { como: 'semana', fazer: ['Aspirar'], grupos: ['Grupo 1', 'Grupo 2'], meu: 1, semanas: { '2027-01-04': [1], '2027-01-11': [1], '2027-01-18': [0], '2027-01-25': [1], '2027-02-01': [null] }, gerais: [{ id: 'x', data: '2027-03-20', hora: '09:30', grupos: [] }, { id: 'y', data: '2027-03-27', grupos: [0] }] } } as unknown as OMeu
    expect(limpezaDoMeu(meu)?.meu).toBe('g1')
    expect(asMinhasLimpezas(meu, HOJE).map((x) => [x.data, x.nome, x.quando])).toEqual([
      ['2027-01-04', 'Limpeza do salão, com o teu grupo', 'Esta semana'], ['2027-01-25', 'Limpeza do salão, com o teu grupo', 'De 25 a 31 de janeiro'], ['2027-03-20', 'Limpeza geral do salão, com todos', expect.stringContaining('20 de março')],
    ])
    expect(asMinhasLimpezas({ ...meu, limpeza: { ...meu.limpeza!, meu: null } }, HOJE)).toEqual([])
    expect(asMinhasLimpezas({ ...meu, limpeza: null }, HOJE)).toEqual([])
  })
  it('a folha para o quadro leva tudo, cabe na página e continua noutra quando é preciso', () => {
    const medir = (t: string, tam: number) => t.length * tam * .5
    const folha = (meses: number, porMes: number) => ({ titulo: 'Limpeza do salão', congregacao: 'Inventada', fazer: ['Aspirar', 'Vidros', 'Chão'], gerais: [{ quando: 'Sábado, 20 de março', quem: 'Todos os grupos', nota: 'Trazer luvas' }], meses: Array.from({ length: meses }, (_, m) => ({ t: `Mês ${m + 1}`, linhas: Array.from({ length: porMes }, (_, i) => (i === 1 ? { quando: 'Uma semana', grupo: '', sem: 'Congresso inventado' } : { quando: `Semana ${m} ${i}`, grupo: `Grupo ${i + 1}`, cor: 'azul' as const })) })) })
    for (const [m, n, paginas] of [[3, 4, 1], [3, 5, 1], [6, 5, 2]]) {
      const p = comporLimpeza(folha(m, n), medir), escrito = p.flatMap((x) => x.elementos).flatMap((x) => (x.t === 'texto' ? [x] : []))
      expect(p, `${m} meses de ${n}`).toHaveLength(paginas)
      for (const x of escrito) { expect(x.y).toBeLessThan(841 - 40); expect(x.x + x.largura!).toBeLessThanOrEqual(595.28 - 40) }
      for (const t of ['Grupo 1', 'Congresso inventado', 'Todos os grupos. Trazer luvas', 'Vidros']) expect(escrito.some((x) => x.txt === t), t).toBe(true)
      expect(escrito.filter((x) => x.txt.startsWith('Semana'))).toHaveLength(m * (n - 1))
    }
  })
})
