import { describe, expect, it } from 'vitest'
import { alternarCargo, cargoPrincipal, cargosADizer, cargosDe, cargosPadrao, eNaoBatizado, temCargo, tirarCargo } from '../src/dados/cargos'
import { dizFiltro, filtrar, linhas, procurar, type Filtro } from '../src/dados/filtrar'
import { estadoVazio } from '../src/dados/inicial'
import { juntarPessoas, novaPessoa } from '../src/dados/pessoas'
import type { Estado, Pessoa } from '../src/dados/tipos'

const HOJE = '2026-12-24', cargos = cargosPadrao(), de = (id: string) => cargos.find((c) => c.id === id)!
const P = (id: string, nome: string, meus: string[] = [], mais: Partial<Pessoa> = {}) => novaPessoa(nome, { id, cargos: meus, entra: [], ...mais })
const nomes = (l: { nome: string }[]) => l.map((c) => c.nome)

describe('toda a gente é publicador ou publicador não batizado', () => {
  it('quem não tem nada marcado é publicador, e os anciãos, os servos e os pioneiros também', () => {
    for (const meus of [[], ['publicador'], ['anciao'], ['servo'], ['pioneiro-auxiliar'], ['pioneiro-regular'], ['som'], ['anciao', 'nao-batizado']])
      expect([meus, temCargo(P('a', 'A', meus), 'publicador'), eNaoBatizado(P('a', 'A', meus))]).toEqual([meus, true, false])
    expect([temCargo(P('a', 'A', ['nao-batizado']), 'publicador'), eNaoBatizado(P('a', 'A', ['nao-batizado', 'microfones']))]).toEqual([false, true])
  })
  it('a ficha diz tudo, e numa linha não se repete o que já se sabe', () => {
    const p = P('a', 'A', ['anciao', 'superintendente-grupo'])
    expect(nomes(cargosDe(p, cargos))).toEqual(['Ancião', 'Publicador', 'Superintendente de grupo'])
    expect(nomes(cargosADizer(p, cargos))).toEqual(['Ancião', 'Superintendente de grupo'])
    expect(nomes(cargosADizer(P('b', 'B', ['som']), cargos))).toEqual(['Publicador', 'Som e vídeo'])
    expect([['pioneiro-regular'], ['anciao', 'pioneiro-regular'], [], ['nao-batizado']].map((c) => cargoPrincipal(P('a', 'A', c), cargos)!.id)).toEqual(['pioneiro-regular', 'anciao', 'publicador', 'nao-batizado'])
  })
  it('ao receber uma nomeação ou ao ser pioneiro deixa de ser não batizado', () => {
    for (const novo of ['anciao', 'servo', 'pioneiro-regular']) { const p = P('a', 'A', ['nao-batizado', 'microfones']); alternarCargo(p, de(novo), cargos); expect([...p.cargos].sort()).toEqual(['microfones', novo].sort()) }
    const p = P('a', 'A', ['nao-batizado']); alternarCargo(p, de('microfones'), cargos)
    expect(eNaoBatizado(p)).toBe(true)
  })
  it('ao passar a não batizado fica sem nomeação, e ao tirar isso volta a publicador', () => {
    const p = P('a', 'A', ['servo', 'pioneiro-regular', 'microfones'])
    alternarCargo(p, de('nao-batizado'), cargos); expect(p.cargos).toEqual(['microfones', 'nao-batizado'])
    alternarCargo(p, de('nao-batizado'), cargos); expect([p.cargos, temCargo(p, 'publicador')]).toEqual([['microfones'], true])
    alternarCargo(p, de('publicador'), cargos); expect(temCargo(p, 'publicador')).toBe(true)
  })
  it('estes dois não se tiram da lista, e se já faltarem voltam a aparecer', () => {
    const e = estadoVazio(); tirarCargo(e, 'publicador'); tirarCargo(e, 'nao-batizado')
    expect(e.cargos.filter((c) => ['publicador', 'nao-batizado'].includes(c.id)).length).toBe(2)
    expect(nomes(cargosDe(P('a', 'A'), cargos.filter((c) => c.id !== 'publicador')))).toEqual(['Publicador'])
  })
  it('duas fichas da mesma pessoa, uma não batizada e outra de servo, ficam num servo', () => {
    const e = estadoVazio(); e.pessoas = [P('a', 'A', ['nao-batizado']), P('b', 'A', ['servo'])]
    juntarPessoas(e, 'a', 'b')
    expect(e.pessoas[0].cargos).toEqual(['servo'])
  })
})

const congregacao = (): Estado => {
  const e = estadoVazio()
  e.grupos = [{ id: 'g1', nome: 'Grupo 1', responsavel: 'abel' }, { id: 'g2', nome: 'Grupo 2' }]
  e.pessoas = [
    P('abel', 'Abel Moura', ['anciao', 'superintendente-grupo'], { grupo: 'g1', entra: ['saidas'] }), P('bento', 'Bento Salgado', ['servo', 'pioneiro-regular'], { grupo: 'g2', entra: ['saidas'], ativo: false }),
    P('lidia', 'Lídia Moura', ['pioneiro-auxiliar'], { grupo: 'g1', sexo: 'm' }), P('marta', 'Marta Pires', [], { grupo: 'g2', ausencias: [{ id: 'x', de: '2026-12-01', ate: '2027-01-05' }] }),
    P('noel', 'Noel Couto', ['nao-batizado'], { grupo: 'g1' }), P('olga', 'Olga de Sá', ['publicador']),
  ]
  return e
}
const ver = (f: Filtro, e = congregacao()) => filtrar(e, e.pessoas, f, HOJE).map((p) => p.id)
const linha = (f: string, filtro: Filtro = {}, e = congregacao(), achadas = e.pessoas) => { const l = linhas(e, achadas, filtro, HOJE).find((x) => x.f === f); return l && Object.fromEntries(l.escolhas.map((x) => [x.t, x.n])) }

describe('procurar e filtrar as pessoas', () => {
  it('os publicadores são todos menos os não batizados', () => {
    expect(ver({ quem: 'publicador' })).toEqual(['abel', 'bento', 'lidia', 'marta', 'olga'])
    expect(ver({ quem: 'nao-batizado' })).toEqual(['noel'])
    expect(ver({ quem: 'pioneiros' })).toEqual(['bento', 'lidia'])
  })
  it('escolhas de linhas diferentes juntam-se', () => {
    expect(ver({ quem: 'pioneiros', grupo: 'g2' })).toEqual(['bento'])
    expect(ver({ grupo: 'g1', entra: 'saidas' })).toEqual(['abel'])
    expect([ver({ estado: 'fora' }), ver({ estado: 'pausa' }), ver({ grupo: 'sem-grupo' }), ver({ sexo: 'm' }), ver({ sexo: 'por-dizer' })]).toEqual([['marta'], ['bento'], ['olga'], ['lidia'], ['marta', 'noel', 'olga']])
  })
  it('o número de cada botão é o que se vai ver ao tocar nele', () => {
    const e = congregacao()
    for (const filtro of [{}, { grupo: 'g1' }, { quem: 'anciao' }, { quem: 'pioneiros', grupo: 'g2' }] as Filtro[]) for (const l of linhas(e, e.pessoas, filtro, HOJE)) {
      expect(l.todos).toBe(ver({ ...filtro, [l.f]: undefined }, e).length)
      for (const x of l.escolhas) expect([l.f, x.t, x.n]).toEqual([l.f, x.t, ver({ ...filtro, [l.f]: x.id }, e).length])
    }
  })
  it('só aparecem as escolhas que alguém tem, e não fogem do sítio quando ficam a zero', () => {
    expect(linha('quem')).toEqual({ Anciãos: 1, Servos: 1, Pioneiros: 2, Publicadores: 5, 'Não batizados': 1 })
    expect(linha('quem', { grupo: 'g2' })).toEqual({ Anciãos: 0, Servos: 1, Pioneiros: 1, Publicadores: 2, 'Não batizados': 0 })
    expect(linha('grupo')).toEqual({ 1: 3, 2: 2, 'Sem grupo': 1 })
    expect(linha('funcao')).toEqual({ 'Superintendente de grupo': 1 })
    expect(linha('grupo', {}, { ...congregacao(), grupos: [] })).toBeUndefined()
  })
  it('um grupo com outro nome aparece inteiro', () => {
    const e = congregacao(); e.grupos[1].nome = 'Ribeira'
    expect(Object.keys(linha('grupo', {}, e)!)).toEqual(expect.arrayContaining(['Grupo 1', 'Ribeira']))
  })
  it('diz por palavras o que está escolhido', () => {
    const e = congregacao(), f = { grupo: 'g2', quem: 'servo' }
    expect(dizFiltro(linhas(e, e.pessoas, f, HOJE), f)).toEqual(['Servos ministeriais', 'Grupo 2'])
  })
  it('acha pelo começo das palavras, sem acentos e por qualquer ordem', () => {
    const g = congregacao().pessoas, acha = (t: string) => procurar(g, t).map((p) => p.id)
    expect([acha('mou'), acha('moura ab'), acha('LIDIA'), acha('sa'), acha('  ')]).toEqual([['abel', 'lidia'], ['abel'], ['lidia'], ['bento', 'olga'], g.map((p) => p.id)])
    // A meio de um nome só se ninguém começar assim.
    expect([acha('algado'), acha('xyz')]).toEqual([['bento'], []])
  })
})
