import { describe, expect, it } from 'vitest'
import { estadoVazio } from '../src/dados/inicial'
import { lerDiscurso, lerEncontro, lerOrador } from '../src/dados/leitores'
import { propor, verificarReuniao } from '../src/dados/designar'
import { aConvidar, acertarOrador, confirmarDiscurso, conviteDe, discursosPorTratar, lerLinha, marcadoEm, marcarDiscurso, porTema, proximosDiscursos, temaRepetido, tirarOrador } from '../src/dados/oradores'
import { novaPessoa, tirarPessoa } from '../src/dados/pessoas'
import { textoDaReuniao } from '../src/dados/recados'
import { DISCURSO, encontroNovo, linhasDe, porCantico, quandoReune } from '../src/dados/reunioes'
import type { Encontro, Estado, Orador } from '../src/dados/tipos'

const HOJE = '2027-01-02', S = '2027-01-04'
const O = (id: string, mais: Partial<Orador> = {}): Orador => ({ id, nome: `Orador ${id}`, temas: [], semanas: [], fora: [], ...mais })
function comecar(): Estado {
  const e = estadoVazio()
  e.reunioes = [{ id: 'm', tipo: 'meio', dia: 3, hora: '20:00', local: 'Salão' }, { id: 'f', tipo: 'fim', dia: 0, hora: '10:00', local: 'Salão' }]
  e.pessoas = [novaPessoa('Da Casa', { id: 'casa', cargos: ['anciao'] })]
  e.oradores = [O('a', { congregacao: 'Monte Verde', telefone: '912 345 678', temas: ['12 O futuro', '30 A família'] }), O('b', { semanas: [1] }), O('c', { fora: [{ id: 'x', de: '2027-01-10', ate: '2027-01-17' }] })]
  return e
}
const parte = (x: Encontro) => x.partes.find((p) => p.papel === DISCURSO)!

describe('quem se convida para o discurso', () => {
  it('primeiro quem não veio, depois quem veio há mais tempo, e no fim quem não pode', () => {
    const e = comecar(); e.oradores.push(O('d', { veio: '2026-03-01' }), O('f', { veio: '2025-03-01' }), O('g', { veio: '2026-12-13' }))
    // 10 de janeiro é o segundo domingo.
    const l = aConvidar(e, S)
    expect(l.map((q) => q.orador.id)).toEqual(['a', 'f', 'd', 'g', 'b', 'c'])
    expect(l.at(-1)!.impedido).toBe('Não pode neste dia'); expect(l[4].impedido).toMatch(/1\.º fim de semana/)
    expect(l[3].reparo).toBe('Veio a 13 de dezembro'); expect(l[2].razoes[0]).toBe('Veio há 10 meses')
  })
  it('marcado com avanço, entra sozinho no programa quando ele se faz', () => {
    const e = comecar(); marcarDiscurso(e, S, { orador: 'a' }); porTema(e, S, '12 O futuro')
    const x = encontroNovo(e, S, 'fim')
    expect(parte(x)).toMatchObject({ quem: { t: 'Orador a' }, titulo: '12 O futuro', nota: 'Monte Verde' })
    e.encontros = [propor(e, x).encontro]
    expect(parte(e.encontros[0]).quem).toEqual({ t: 'Orador a' })
    expect(verificarReuniao(e, e.encontros[0]).map((a) => a.texto)).toContain('Orador a ainda não confirmou o discurso')
    confirmarDiscurso(e, S, true)
    expect(verificarReuniao(e, e.encontros[0]).map((a) => a.texto)).not.toContain('Orador a ainda não confirmou o discurso')
  })
  it('o que muda num lado muda no outro', () => {
    const e = comecar(), x = encontroNovo(e, S, 'fim'); e.encontros = [x]
    marcarDiscurso(e, S, { orador: 'a' }); expect(parte(x).quem.t).toBe('Orador a')
    e.oradores[0].nome = 'Nome Novo'; e.oradores[0].congregacao = 'Vale'; acertarOrador(e, 'a')
    expect(parte(x)).toMatchObject({ quem: { t: 'Nome Novo' }, nota: 'Vale' })
    marcarDiscurso(e, S, { d: 'casa' }); expect(parte(x).quem).toEqual({ d: 'casa' }); expect(parte(x).nota).toBeUndefined()
    marcarDiscurso(e, S); expect(parte(x).quem).toEqual({}); expect(e.discursos).toEqual([])
  })
  it('um nome que só estava no programa passa a contar', () => {
    const e = comecar(), x = encontroNovo(e, S, 'fim'); e.encontros = [x]
    parte(x).quem = { t: 'Visitante' }; parte(x).titulo = '40 A esperança'
    expect(marcadoEm(e, S)).toMatchObject({ nome: 'Visitante', confirmado: false })
    confirmarDiscurso(e, S, true)
    expect(e.discursos).toEqual([{ id: S, quem: { t: 'Visitante' }, tema: '40 A esperança', confirmado: true }])
  })
  it('se a pessoa da congregação recusar pela app, o fim de semana volta a ficar por convidar', () => {
    const e = comecar(), x = encontroNovo(e, S, 'fim'); e.encontros = [x]; marcarDiscurso(e, S, { d: 'casa' }); confirmarDiscurso(e, S, true)
    parte(x).quem = {}
    expect(marcadoEm(e, S)).toMatchObject({ nome: '', confirmado: false })
  })
  it('avisa quando o mesmo discurso já foi feito há pouco, pelo número ou pelo título', () => {
    const e = comecar(); marcarDiscurso(e, S, { orador: 'a' }); porTema(e, S, '12 O futuro'); marcarDiscurso(e, '2027-02-01', { orador: 'b' })
    expect(temaRepetido(e, 'n.º 12', '2027-02-01')).toBe('2027-01-10'); expect(temaRepetido(e, '112', '2027-02-01')).toBeUndefined(); expect(temaRepetido(e, '12', '2028-03-06')).toBeUndefined()
  })
  it('tirar um orador deixa escrito o que passou e solta o que está por vir', () => {
    const e = comecar(); marcarDiscurso(e, '2026-12-07', { orador: 'a' }); marcarDiscurso(e, S, { orador: 'a' })
    tirarOrador(e, 'a', HOJE)
    expect(e.oradores.map((o) => o.id)).toEqual(['b', 'c']); expect(e.discursos).toEqual([{ id: '2026-12-07', quem: { t: 'Orador a' }, confirmado: false }])
  })
  it('uma pessoa que sai da congregação larga o discurso que tinha', () => {
    const e = comecar(); marcarDiscurso(e, S, { d: 'casa' }); tirarPessoa(e, 'casa', HOJE); expect(e.discursos).toEqual([])
  })
  it('mostra só os fins de semana que ainda faltam, e diz quando não há reunião', () => {
    const e = comecar(); e.eventos = [{ id: 'v', tipo: 'assembleia', nome: 'Assembleia', de: '2027-01-17', ate: '2027-01-17', semSaida: true, reunioes: { fim: 'nao' } } as unknown as Estado['eventos'][number]]
    const l = proximosDiscursos(e, HOJE, 4)
    expect(l.map((m) => m.data)).toEqual(['2027-01-03', '2027-01-10', '2027-01-17', '2027-01-24']); expect(l[2].naoHa).toBeTruthy()
  })
  it('no Início aparece o que falta convidar e confirmar', () => {
    const e = comecar(); marcarDiscurso(e, S, { orador: 'a' })
    const l = discursosPorTratar(e, HOJE)
    // Vários por convidar são uma linha só, que abre no primeiro.
    expect(l[0]).toMatchObject({ semana: '2026-12-28', texto: '4 discursos por convidar', ajuda: 'O primeiro é já a 3 de janeiro', mau: true }); expect(l).toHaveLength(2); expect(l[1]).toMatchObject({ semana: S, ajuda: 'Orador a ainda não confirmou' })
    e.oradores = []; expect(discursosPorTratar(e, HOJE)).toEqual([])
  })
  it('o convite leva o dia, a hora e o tema', () => {
    const e = comecar(); marcarDiscurso(e, S, { orador: 'a' }); porTema(e, S, '12 O futuro')
    expect(conviteDe(marcadoEm(e, S)!)).toBe('Olá Orador. Podes vir fazer o discurso público à nossa congregação no domingo, 10 de janeiro, às 10:00, Salão?\n\nO tema seria 12 O futuro.\n\nDiz-me se podes. Obrigado.')
  })
  it('lê uma lista colada e limpa o que vem estragado', () => {
    expect(lerLinha('João Exemplo, Monte Verde, 912345678', 'i')).toMatchObject({ nome: 'João Exemplo', congregacao: 'Monte Verde', telefone: '912 345 678' })
    expect(lerLinha('João Exemplo\t912345678', 'i')).toMatchObject({ telefone: '912 345 678' }); expect(lerLinha('  ', 'i')).toBeUndefined()
    expect(lerOrador({ id: 'z', nome: 'Z', semanas: [5, 9, 1], temas: ['', ' 3 '], fora: 'x', telefone: '<b>912' })).toEqual({ id: 'z', nome: 'Z', telefone: '912', temas: ['3'], semanas: [1, 5], fora: [] })
    expect(lerDiscurso({ id: 'ontem', orador: 'a' })).toBeUndefined(); expect(lerDiscurso({ id: S })).toBeUndefined()
  })
})

describe('os cânticos', () => {
  it('cada um no sítio onde se canta', () => {
    const e = comecar(), meio = encontroNovo(e, S, 'meio'), fim = encontroNovo(e, S, 'fim')
    expect(linhasDe(meio).flatMap((s) => s.linhas).some((l) => l.cantico !== undefined)).toBe(false)
    const onde = (x: Encontro) => linhasDe(x, true).flatMap((s) => s.linhas.flatMap((l, i) => (l.cantico === undefined ? [] : [`${s.v} ${i} de ${s.linhas.length}`])))
    expect(onde(meio)).toEqual(['abertura 1 de 3', 'vida 0 de 3', 'fecho 0 de 2']); expect(onde(fim)).toEqual(['abertura 1 de 3', 'sentinela 0 de 2', 'fecho 0 de 2'])
  })
  it('guarda só o último e mostra-o no lugar certo, também no texto', () => {
    const e = comecar(), x = encontroNovo(e, S, 'fim'); porCantico(x, 2, ' 33 ')
    expect(x.canticos).toEqual(['', '', '33']); expect(lerEncontro(x)!.canticos).toEqual(['', '', '33'])
    const t = textoDaReuniao(e, x, quandoReune(e, S, 'fim')!); expect(t.match(/Cântico/g)).toHaveLength(1); expect(t).toContain('Cântico 33')
    porCantico(x, 2, ''); expect(x.canticos).toEqual([])
  })
})
