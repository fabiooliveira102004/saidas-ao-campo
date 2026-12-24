import { describe, expect, it, vi } from 'vitest'
import { criarMes, regerarMes } from '../src/dados/calendario'
import { costumes } from '../src/dados/costume'
import { candidatos, distribuir, mesComNomes, usos, verificar } from '../src/dados/distribuir'
import { dizerIda, emAberto, emTroca, faltas, idaDe, jaFoi, quemFoi, ultimasIdas, type Resultado } from '../src/dados/idas'
import { estadoVazio, lerEstado } from '../src/dados/inicial'
import { participacaoNasSaidas } from '../src/dados/participacao'
import { juntarPessoas, novaPessoa, tirarPessoa } from '../src/dados/pessoas'
import { razoesDe, sugestoes } from '../src/dados/porque'
import { diferencas, publicar, situacao, voltarAoPublicado } from '../src/dados/publicar'
import { aplicar, juntar, registos } from '../src/dados/registos'
import type { Estado } from '../src/dados/tipos'

const NOMES = ['Abel', 'Bento', 'Caio', 'Dinis', 'Elói', 'Fausto', 'Gil', 'Hélio']
/** Oito pessoas e uma saída às terças e outra às quintas, com dezembro e janeiro já feitos e tudo por atribuir. */
function com(): Estado {
  const e = estadoVazio(), b = { ocorrencias: [], meses: [], ativa: true }
  e.pessoas = NOMES.map((n) => novaPessoa(n, { id: n }))
  e.regras = [{ ...b, id: 't', dia: 2, horas: ['15:00'], locais: ['Salão'] }, { ...b, id: 'q', dia: 4, horas: ['15:00'], locais: ['Salão'] }]
  for (const k of ['2026-12', '2027-01']) e.meses[k] = criarMes(e, k, '2026-11-01')
  return e
}
const lugar = (e: Estado, data: string) => { const m = e.meses[data.slice(0, 7)], d = m.dias.find((x) => x.data === data)!; return { m, d, s: d.saidas[0] } }
const por = (e: Estado, data: string, quem: string) => { lugar(e, data).s.nomes[0] = { d: quem } }
const dizer = (e: Estado, data: string, r?: Resultado) => { const { m, s } = lugar(e, data); dizerIda(m, s.id, s.nomes[0], r) }
const datas = (e: Estado, quem: string) => (usos(e.meses).get(quem) ?? []).map((u) => u.data)
const AGORA = { hoje: '2026-12-24', hora: '10:00' }

describe('quem foi mesmo a cada saída', () => {
  it('sem ninguém dizer nada conta quem estava marcado', () => {
    const e = com(); por(e, '2026-12-08', 'Abel')
    const { m, s } = lugar(e, '2026-12-08')
    expect(quemFoi(m, s.id, s.nomes[0])).toEqual({ d: 'Abel' })
    expect(datas(e, 'Abel')).toEqual(['2026-12-08'])
  })
  it('se não foi, a saída passa a contar para quem foi no lugar', () => {
    const e = com(); por(e, '2026-12-08', 'Abel'); dizer(e, '2026-12-08', { foi: false, quem: { d: 'Bento' } })
    expect([datas(e, 'Abel'), datas(e, 'Bento')]).toEqual([[], ['2026-12-08']])
    expect(lugar(e, '2026-12-08').s.nomes).toEqual([{ d: 'Abel' }])
    expect(faltas(e.meses).get('Abel')).toMatchObject([{ data: '2026-12-08', quem: { d: 'Bento' } }])
  })
  it('se não foi ninguém no lugar não conta para nenhum, e isso já não fica por dizer', () => {
    const e = com(); por(e, '2026-12-08', 'Abel'); dizer(e, '2026-12-08', { foi: false })
    const { m, s } = lugar(e, '2026-12-08')
    expect([datas(e, 'Abel'), emAberto(idaDe(m, s.id, s.nomes[0]))]).toEqual([[], true])
    dizer(e, '2026-12-08', { foi: false, ninguem: true })
    expect([usos(e.meses).size, emAberto(idaDe(m, s.id, s.nomes[0]))]).toEqual([0, false])
  })
  it('emendar troca o que se tinha dito, e tirar deixa como se nada fosse', () => {
    const e = com(); por(e, '2026-12-08', 'Abel')
    dizer(e, '2026-12-08', { foi: false, quem: { d: 'Bento' } }); dizer(e, '2026-12-08', { foi: true })
    expect(lugar(e, '2026-12-08').m.foram).toHaveLength(1)
    expect(datas(e, 'Abel')).toEqual(['2026-12-08'])
    dizer(e, '2026-12-08')
    expect(lugar(e, '2026-12-08').m).not.toHaveProperty('foram')
  })
  it('se depois se emenda quem estava marcado, o que se disse do outro já não vale', () => {
    const e = com(); por(e, '2026-12-08', 'Abel'); dizer(e, '2026-12-08', { foi: false, quem: { d: 'Bento' } }); por(e, '2026-12-08', 'Caio')
    expect([datas(e, 'Bento'), datas(e, 'Caio')]).toEqual([[], ['2026-12-08']])
  })
  it('numa manhã com duas casas cada um tem a sua resposta, mesmo que troquem', () => {
    const e = com(), { m, s } = lugar(e, '2026-12-08'); s.nomes = [{ d: 'Abel' }, { d: 'Bento' }]
    dizerIda(m, s.id, s.nomes[0], { foi: false, ninguem: true }); dizerIda(m, s.id, s.nomes[1], { foi: true })
    s.nomes = [s.nomes[1], s.nomes[0]]
    dizerIda(m, s.id, s.nomes[1], { foi: false, quem: { d: 'Caio' } })
    expect(s.nomes.map((n) => quemFoi(m, s.id, n))).toEqual([{ d: 'Bento' }, { d: 'Caio' }])
    expect([m.foram!.length, new Set(m.foram!.map((x) => x.id)).size]).toEqual([2, 2])
  })
  it('esquece o que era de uma saída que se apagou', () => {
    const e = com(); por(e, '2026-12-08', 'Abel'); por(e, '2026-12-10', 'Bento'); dizer(e, '2026-12-08', { foi: true })
    e.meses['2026-12'].dias = e.meses['2026-12'].dias.filter((d) => d.data !== '2026-12-08'); dizer(e, '2026-12-10', { foi: true })
    expect(e.meses['2026-12'].foram!.map((x) => x.era)).toEqual([{ d: 'Bento' }])
  })
  it('quem dirigiu, o costume e as contas de cada um seguem quem foi', () => {
    const e = com(); for (const d of ['2026-12-03', '2026-12-15', '2026-12-22']) { por(e, d, 'Abel'); dizer(e, d, { foi: false, quem: { d: 'Bento' } }) }
    const c = costumes(e, '2027-01'), p = participacaoNasSaidas(e, 6, AGORA.hoje).linhas
    expect([...c.feitas.entries()].filter(([k]) => k.startsWith('Bento')).some(([, n]) => n === 3)).toBe(true)
    expect([...c.feitas.keys()].some((k) => k.startsWith('Abel'))).toBe(false)
    expect(['Abel', 'Bento'].map((n) => p.find((l) => l.pessoa.id === n)!.feitas.length)).toEqual([0, 3])
  })
})

describe('perguntar pelas últimas', () => {
  it('só depois da hora, nas últimas quatro semanas, e da mais recente para a mais antiga', () => {
    expect([jaFoi('2026-12-24', '15:00', AGORA), jaFoi('2026-12-24', '09:30', AGORA), jaFoi('2026-12-23', '20:00', AGORA)]).toEqual([false, true, true])
    const e = com(); e.meses['2026-11'] = criarMes(e, '2026-11', '2026-10-01')
    for (const d of ['2026-11-03', '2026-11-26', '2026-12-17', '2026-12-22', '2026-12-24', '2026-12-29']) por(e, d, 'Abel')
    expect(ultimasIdas(e, AGORA).map((x) => x.dia.data)).toEqual(['2026-12-22', '2026-12-17', '2026-11-26'])
    expect(ultimasIdas(e, AGORA, '2026-12').map((x) => x.dia.data)).toEqual(['2026-12-22', '2026-12-17'])
  })
  it('um dia anulado não se pergunta', () => {
    const e = com(); por(e, '2026-12-22', 'Abel'); lugar(e, '2026-12-22').d.anulado = { motivo: 'Chuva' }
    expect(ultimasIdas(e, AGORA)).toEqual([])
  })
})

describe('quem volta mais cedo em troca de uma a que não foi', () => {
  const caso = () => { const e = com(); for (const d of ['2026-12-10', '2026-12-31', '2027-01-05']) por(e, d, 'Abel'); return e }
  const cedo = (e: Estado) => verificar(e, '2027-01', AGORA.hoje).filter((a) => a.curto === '5 dias depois da anterior').length
  it('deixa de ser aviso assim que se diz que não foi', () => {
    const e = caso(); expect(cedo(e)).toBe(1)
    dizer(e, '2026-12-10', { foi: false, quem: { d: 'Bento' } })
    expect(cedo(e)).toBe(0)
    const { d, s } = lugar(e, '2027-01-05')
    expect(razoesDe(e, d, s, 0)).toContain('É em troca de 10 de dezembro, a que não foi')
  })
  it('se foi a app a escolher continua a avisar', () => {
    const e = caso(); dizer(e, '2026-12-10', { foi: false, quem: { d: 'Bento' } })
    lugar(e, '2027-01-05').s.nomes[0] = { d: 'Abel', a: 1 }
    expect(cedo(e)).toBe(1)
  })
  it('cada falta explica uma vez só, e passados dois meses já não explica nada', () => {
    const f = [{ data: '2026-12-10', chave: '2026-12', diaId: 'd', hora: '15:00', indice: 0 }], curto = (n: number) => n < 13
    const l = ['2026-12-31', '2027-01-05', '2027-01-12']
    expect([emTroca(f, l, '2027-01-05', curto)?.data, emTroca(f, l, '2027-01-12', curto), emTroca(f, ['2027-02-20', '2027-02-25'], '2027-02-25', curto)]).toEqual(['2026-12-10', undefined, undefined])
  })
  it('quem faltou volta a aparecer nas sugestões, e diz-se porquê', () => {
    const e = com(); por(e, '2026-12-17', 'Abel'); dizer(e, '2026-12-17', { foi: false, quem: { d: 'Bento' } })
    const { d, s } = lugar(e, '2027-01-05'), mapa = usos(e.meses), l = candidatos(e, mapa, d, s, 0)
    expect(sugestoes(e, d, s, 0, l, mapa, 8).find((x) => x.c.pessoa.id === 'Abel')!.razoes).toContain('Estava marcado a 17 de dezembro e não foi')
    expect(l.find((x) => x.pessoa.id === 'Bento')!.ultima).toBe('2026-12-17')
  })
  it('a proposta descansa quem foi, e não quem faltou', () => {
    const e = com(); for (const p of e.pessoas.slice(2)) p.ativo = false
    por(e, '2026-12-31', 'Abel'); dizer(e, '2026-12-31', { foi: false, quem: { d: 'Bento' } })
    e.meses['2027-01'].dias = e.meses['2027-01'].dias.filter((d) => d.data === '2027-01-05')
    expect(distribuir(e, '2027-01').mes.dias[0].saidas[0].nomes[0].d).toBe('Abel')
  })
})

describe('não sai de quem faz o programa', () => {
  const publicado = () => { const e = com(); for (const d of e.meses['2026-12'].dias) for (const s of d.saidas) s.nomes = [{ d: 'Abel' }]; publicar(e.meses['2026-12']); dizer(e, '2026-12-08', { foi: false, quem: { d: 'Bento' } }); return e }
  it('não é uma mudança por publicar nem vai no que se publica', () => {
    const e = publicado(), m = e.meses['2026-12']
    expect([situacao(m), diferencas(m, e.pessoas)]).toEqual(['publicado', []])
    publicar(m)
    expect(JSON.stringify(m.publicado)).not.toMatch(/foram|Bento/)
    voltarAoPublicado(m)
    expect(m.foram).toHaveLength(1)
  })
  it('não vai no PDF nem na mensagem de cada um', async () => {
    vi.stubGlobal('document', { createElement: () => ({ getContext: () => ({}) }) })
    const { mensagens } = await import('../src/folha/exportar')
    const e = publicado(), l = mensagens(e, '2026-12')
    expect(JSON.stringify(mesComNomes(e.meses['2026-12'], e))).not.toMatch(/foram|Bento/)
    expect(l.map((x) => x.nome)).toEqual(['Abel'])
    expect(l[0].texto).toContain('dia 8')
  })
})

describe('guardar e juntar', () => {
  it('sobrevive a uma cópia e ao horário, e o que não faz sentido não entra', () => {
    const e = com(); por(e, '2026-12-08', 'Abel'); dizer(e, '2026-12-08', { foi: false, quem: { d: 'Bento' } })
    const volta = lerEstado(JSON.parse(JSON.stringify(e)))
    expect(volta.meses['2026-12'].foram).toEqual(e.meses['2026-12'].foram)
    expect(regerarMes(e.meses['2026-12'], e.regras, e, '2026-12-24').foram).toEqual(e.meses['2026-12'].foram)
    const mau = { ...e, meses: { '2026-12': { ...e.meses['2026-12'], foram: [null, {}, { saida: 's', era: {}, foi: true }, { saida: 's', era: { d: 'x' }, foi: 'sim' }] } } }
    expect(lerEstado(JSON.parse(JSON.stringify(mau))).meses['2026-12']).not.toHaveProperty('foram')
  })
  it('dois aparelhos a confirmar saídas diferentes ficam com as duas', () => {
    const e = com(); por(e, '2026-12-08', 'Abel'); por(e, '2026-12-10', 'Caio')
    const a = structuredClone(e), b = structuredClone(e); dizer(a, '2026-12-08', { foi: true }); dizer(b, '2026-12-10', { foi: false, quem: { d: 'Dinis' } })
    const k = 'mes/2026-12', [x, y, z] = [e, a, b].map((v) => registos(v).get(k))
    expect((juntar(x, y, z) as { foram: unknown[] }).foram).toHaveLength(2)
    const fim = aplicar(a, [{ chave: k, antes: x, agora: z }])
    expect([datas(fim, 'Abel'), datas(fim, 'Dinis'), datas(fim, 'Caio')]).toEqual([['2026-12-08'], ['2026-12-10'], []])
  })
  it('tirar alguém da lista deixa o nome escrito, e juntar duas fichas leva tudo para a que fica', () => {
    const e = com(); por(e, '2026-12-08', 'Abel'); dizer(e, '2026-12-08', { foi: false, quem: { d: 'Bento' } })
    const f = structuredClone(e); tirarPessoa(f, 'Bento', '2026-12-24')
    expect(quemFoi(lugar(f, '2026-12-08').m, lugar(f, '2026-12-08').s.id, { d: 'Abel' })).toEqual({ t: 'Bento' })
    const g = structuredClone(e); tirarPessoa(g, 'Abel', '2026-12-24')
    expect(datas(g, 'Bento')).toEqual(['2026-12-08'])
    juntarPessoas(e, 'Caio', 'Bento')
    expect(datas(e, 'Caio')).toEqual(['2026-12-08'])
  })
})
