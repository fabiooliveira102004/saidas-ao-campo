import { describe, expect, it } from 'vitest'
import { gerarMes } from '../src/dados/calendario'
import { alternarCargo, cargoPrincipal, cargosADizer, cargosPadrao, comPublicadores, eInativo, eNaoBatizado, escolhivel, parada, temCargo, tirarCargo } from '../src/dados/cargos'
import { contexto, porSuplentes, possiveis, propor, verificarReuniao } from '../src/dados/designar'
import { candidatos, distribuir, usos, verificar } from '../src/dados/distribuir'
import { preencherEscala } from '../src/dados/escalas'
import { filtrar, linhas } from '../src/dados/filtrar'
import { estadoVazio } from '../src/dados/inicial'
import { participacaoNasSaidas } from '../src/dados/participacao'
import { explicar } from '../src/dados/porque'
import { juntarPessoas, novaPessoa } from '../src/dados/pessoas'
import { encontroNovo, postosDe, quandoReune } from '../src/dados/reunioes'
import type { Estado, Pessoa } from '../src/dados/tipos'

const cargos = cargosPadrao(), de = (id: string) => cargos.find((c) => c.id === id)!
const P = (id: string, meus: string[] = [], mais: Partial<Pessoa> = {}) => novaPessoa(id, { id, cargos: meus, ...mais })
const nomes = (p: Pessoa) => cargosADizer(p, cargos).map((c) => c.nome)

describe('estar inativo', () => {
  it('junta-se a ser publicador ou não batizado, e não tira isso a ninguém', () => {
    const p = P('a'); alternarCargo(p, de('inativo'), cargos)
    expect([eInativo(p), temCargo(p, 'publicador'), nomes(p), escolhivel(p)]).toEqual([true, true, ['Publicador', 'Inativo'], false])
    alternarCargo(p, de('nao-batizado'), cargos); expect([eInativo(p), eNaoBatizado(p), nomes(p)]).toEqual([true, true, ['Publicador não batizado', 'Inativo']])
    alternarCargo(p, de('inativo'), cargos); expect([eInativo(p), eNaoBatizado(p), escolhivel(p)]).toEqual([false, true, true])
    expect(cargoPrincipal(P('b', ['inativo']), cargos)!.id).toBe('inativo')
  })
  it('quem passa a ancião, servo ou pioneiro deixa de estar inativo, e o contrário também', () => {
    for (const novo of ['anciao', 'servo', 'pioneiro-regular']) {
      const p = P('a', ['inativo', 'microfones']); alternarCargo(p, de(novo), cargos); expect([...p.cargos].sort()).toEqual(['microfones', novo].sort())
      alternarCargo(p, de('inativo'), cargos); expect([...p.cargos].sort()).toEqual(['inativo', 'microfones'])
    }
    expect(eInativo(P('a', ['inativo', 'anciao']))).toBe(false)
  })
  it('diz-se inativo ou inativa, e à frente de estar em pausa', () => {
    expect([P('a', ['inativo']), P('b', ['inativo'], { sexo: 'm' }), P('c', ['inativo'], { ativo: false }), P('d', [], { ativo: false }), P('e')].map(parada)).toEqual(['Inativo', 'Inativa', 'Inativo', 'Em pausa', undefined])
  })
  it('existe também nas congregações que já tinham a sua lista de cargos, e não se tira', () => {
    const antes = cargos.filter((c) => c.id !== 'inativo')
    expect(comPublicadores(antes).filter((c) => c.id === 'inativo')).toHaveLength(1)
    expect(cargosADizer(P('a', ['inativo']), antes).map((c) => c.nome)).toEqual(['Publicador', 'Inativo'])
    const e = estadoVazio(); tirarCargo(e, 'inativo'); expect(e.cargos.some((c) => c.id === 'inativo')).toBe(true)
  })
  it('ao juntar duas fichas não se perde, a não ser que a pessoa seja pioneira ou nomeada', () => {
    const junta = (a: string[], b: string[]) => { const e = estadoVazio(); e.pessoas = [P('a', a), P('b', b)]; juntarPessoas(e, 'a', 'b'); return [...e.pessoas[0].cargos].sort() }
    expect(junta(['nao-batizado'], ['inativo'])).toEqual(['inativo', 'nao-batizado'])
    expect(junta(['inativo'], ['nao-batizado'])).toEqual(['inativo', 'nao-batizado'])
    expect(junta(['inativo'], ['pioneiro-regular'])).toEqual(['pioneiro-regular'])
    expect(junta(['servo'], ['inativo'])).toEqual(['servo'])
  })
  it('há um botão para os ver, só quando há alguém', () => {
    const e = estadoVazio(); e.pessoas = [P('a'), P('b', ['inativo']), P('c', ['nao-batizado'])]
    const quem = () => linhas(e, e.pessoas, {}, '2026-12-26').find((l) => l.f === 'quem')!.escolhas.map((x) => [x.t, x.n])
    expect(quem()).toEqual([['Publicadores', 2], ['Não batizados', 1], ['Inativos', 1]])
    expect(filtrar(e, e.pessoas, { quem: 'inativo' }, '2026-12-26').map((p) => p.id)).toEqual(['b'])
    e.pessoas[1].cargos = []; expect(quem()).toEqual([['Publicadores', 2], ['Não batizados', 1]])
  })
})

describe('a app não escolhe quem está inativo', () => {
  const saidas = (): Estado => {
    const e = estadoVazio()
    e.pessoas = ['Abel', 'Bento', 'Caio'].map((n) => P(n, n === 'Bento' ? ['inativo'] : []))
    e.regras = [{ id: 'q', dia: 4, horas: ['15:00'], ocorrencias: [], meses: [], ativa: true, locais: ['Salão'] }]
    e.meses['2027-03'] = gerarMes('2027-03', e.regras)
    return e
  }
  it('nas saídas, nem na proposta nem nas contas de quem vai menos', () => {
    const e = saidas(), d = e.meses['2027-03'].dias[0]
    expect(candidatos(e, usos(e.meses), d, d.saidas[0], 0).find((c) => c.pessoa.id === 'Bento')!.impedido).toBe('Inativo')
    e.meses['2027-03'] = distribuir(e, '2027-03').mes
    const postos = e.meses['2027-03'].dias.flatMap((x) => x.saidas.flatMap((s) => s.nomes.map((n) => n.d)))
    expect(postos).toHaveLength(4); expect(postos).not.toContain('Bento'); expect(postos).not.toContain(undefined)
    expect(explicar(e, '2027-03').fora.find((f) => f.pessoa.id === 'Bento')?.razao).toBe('Está inativo')
    expect(participacaoNasSaidas(e, 6, '2027-03-31').linhas.map((l) => l.pessoa.id)).not.toContain('Bento')
  })
  it('se já tinha uma saída marcada, a app avisa', () => {
    const e = saidas(); e.pessoas[1].cargos = []
    for (const d of e.meses['2027-03'].dias) d.saidas[0].nomes = [{ d: 'Abel' }]
    e.meses['2027-03'].dias[2].saidas[0].nomes = [{ d: 'Bento' }]
    expect(verificar(e, '2027-03', '2027-03-01').filter((a) => a.curto === 'Inativo')).toEqual([])
    e.pessoas[1].cargos = ['inativo']
    expect(verificar(e, '2027-03', '2027-03-01').filter((a) => a.curto === 'Inativo').map((a) => a.nivel)).toEqual(['erro'])
  })
  it('nas reuniões, nem para uma parte, nem para o som, nem para entrar no lugar de outra pessoa', () => {
    const e = estadoVazio()
    e.pessoas = [
      ...[0, 1, 2, 3].map((i) => P(`anciao${i}`, ['anciao'])), ...[0, 1, 2, 3].map((i) => P(`servo${i}`, ['servo'])),
      ...[0, 1, 2, 3, 4, 5].map((i) => P(`irmao${i}`, ['som', 'microfones', 'indicador', 'palco'], { sexo: 'h' })), ...[0, 1, 2, 3, 4, 5].map((i) => P(`irma${i}`, [], { sexo: 'm' })),
    ]
    e.reunioes = [{ id: 'm', tipo: 'meio', dia: 3, hora: '20:00', local: 'Salão' }]
    const parados = ['irmao0', 'irmao1', 'irma0', 'irma1']
    for (const p of e.pessoas) if (parados.includes(p.id)) p.cargos.push('inativo')
    for (let i = 0; i < 6; i++) {
      const x = propor(e, encontroNovo(e, new Date(Date.UTC(2027, 0, 4 + i * 7)).toISOString().slice(0, 10), 'meio')).encontro
      e.encontros.push(x); x.publicado = { quando: '2027-01-01T10:00:00Z', ...quandoReune(e, x.semana, 'meio')! }; porSuplentes(e, x)
      const la = [...postosDe(x).map((o) => o.nome.d), ...x.partes.flatMap((p) => p.suplentes?.flat() ?? [])]
      expect(la.length).toBeGreaterThan(10); expect(la.filter((d) => d && parados.includes(d))).toEqual([])
    }
    const x = e.encontros[0], demonstracao = x.partes.find((p) => p.papel === 'demonstracao')!
    expect(possiveis(contexto(e, x), demonstracao, 0).find((c) => c.pessoa.id === 'irma0')!.impedido).toBe('Inativa')
    const marcada = e.pessoas.find((p) => p.id === demonstracao.quem.d)!, antes = verificarReuniao(e, x).length
    marcada.cargos = ['inativo']; expect(verificarReuniao(e, x).length).toBeGreaterThan(antes)
  })
  it('nas outras escalas', () => {
    const e = estadoVazio()
    e.escalas = [{ id: 'l', nome: 'Porta', dias: [3], lugares: ['Porta'], feita: {} }]
    e.pessoas = ['a', 'b', 'c'].map((n) => P(n, n === 'b' ? ['inativo'] : [], { entra: ['l'] }))
    preencherEscala(e, e.escalas[0], '2027-03')
    const la = Object.values(e.escalas[0].feita).flat().map((n) => n.d)
    expect(la.length).toBeGreaterThan(3); expect(la).not.toContain('b')
  })
})
