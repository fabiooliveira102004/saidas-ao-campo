import { describe, expect, it } from 'vitest'
import { gerarMes, regerarMes } from '../src/dados/calendario'
import { acessoSugerido, alternarCargo, cargosPadrao, tirarCargo } from '../src/dados/cargos'
import { candidatos, distribuir, usos, verificar } from '../src/dados/distribuir'
import regras from '../acessos.json'
import { porLugar, preencherEscala } from '../src/dados/escalas'
import { estadoExemplo, estadoVazio, lerEstado } from '../src/dados/inicial'
import { lerOpcoes, lerPessoa, lerTarefa } from '../src/dados/leitores'
import { LISTAS } from '../src/dados/listas'
import { abrirCopia, juntarPessoas, novaPessoa, parecida, tirarPessoa } from '../src/dados/pessoas'
import { diferencas, publicar, situacao } from '../src/dados/publicar'
import { corDoCargo } from '../src/dados/cargos'
import { acabarGrupo, darPapel, mudarDeGrupo, oMeuGrupo, pessoasDoGrupo, semGrupo, trocarCargo } from '../src/dados/grupos'
import { lerCargo } from '../src/dados/leitores'
import { aplicar, igual, juntar, lerRegisto, montar, registos } from '../src/dados/registos'
import { dataParaVisita, grupoSeguinte, livres, marcarTarefa, mesATratar, mudarDia, situacaoTerritorio, tarefasDoMes } from '../src/dados/servico'
import { arrumar, marcar, paraLigar, paraWhatsApp, temWhatsApp } from '../src/dados/telefone'
import type { Estado, Mes, Pessoa, Regra } from '../src/dados/tipos'
import { mesComNomes } from '../src/dados/distribuir'
import { participacaoNasSaidas } from '../src/dados/participacao'

const cheio = (chave = '2026-12') => { const e = estadoExemplo(new Date(2026, 11, 10)); e.meses[chave] = gerarMes(chave, e.regras); e.meses[chave] = distribuir(e, chave).mes; return e }
const limpo = (x: unknown) => JSON.parse(JSON.stringify(x))

describe('registos e sincronização', () => {
  it('partir e montar devolve o mesmo estado', () => {
    const e = cheio()
    e.pessoas[0].ausencias = [{ id: 'a1', de: '2026-12-01', ate: '2026-12-05' }]
    publicar(e.meses['2026-12'])
    expect(limpo(montar(registos(e)))).toEqual(limpo(e))
    for (const [k, x] of registos(e)) expect(igual(lerRegisto(k, limpo(x)), x), k).toBe(true)
  })
  it('mudanças em coisas diferentes do mesmo mês ficam as duas', () => {
    const base = cheio(), aqui = structuredClone(base), la = structuredClone(base)
    const dia = (e: Estado, i: number) => e.meses['2026-12'].dias[i]
    dia(aqui, 0).saidas[0].nomes = [{ t: 'Daqui' }]
    dia(la, 1).saidas[0].nomes = [{ t: 'De lá' }]
    la.meses['2026-12'].dias.splice(3, 1)
    const r = aplicar(aqui, [{ chave: 'mes/2026-12', antes: base.meses['2026-12'], agora: la.meses['2026-12'] }])
    expect(dia(r, 0).saidas[0].nomes[0].t).toBe('Daqui')
    expect(dia(r, 1).saidas[0].nomes[0].t).toBe('De lá')
    expect(r.meses['2026-12'].dias).toHaveLength(base.meses['2026-12'].dias.length - 1)
  })
  it('no mesmo sítio fica o deste aparelho e o que se apagou lá sai daqui', () => {
    expect(juntar({ n: 1, m: 1 }, { n: 2, m: 1 }, { n: 3, m: 5 })).toEqual({ n: 2, m: 5 })
    expect(juntar([{ id: 'a' }, { id: 'b' }], [{ id: 'a' }, { id: 'b' }, { id: 'c' }], [{ id: 'b' }])).toEqual([{ id: 'b' }, { id: 'c' }])
    expect(juntar({ id: 'a', x: 1 }, { id: 'a', x: 1 }, undefined)).toBeUndefined()
    expect(juntar({ id: 'a', x: 1 }, { id: 'a', x: 2 }, undefined)).toEqual({ id: 'a', x: 2 })
    expect(juntar([0, 1, 2], [0, 1], [1, 2])).toEqual([0, 1])
  })
  it('dois aparelhos a dar cargos à mesma pessoa ficam com os dois, e o que ela é nunca fica a meio', () => {
    const j = (antes: string[], aqui: string[], la: string[]) => (juntar({ cargos: antes }, { cargos: aqui }, { cargos: la }) as { cargos: string[] }).cargos
    expect(j(['som'], ['som', 'palco'], ['som', 'territorios'])).toEqual(['som', 'palco', 'territorios'])
    expect(j(['som', 'palco'], ['palco'], ['som', 'palco', 'limpeza'])).toEqual(['palco', 'limpeza'])
    expect(j(['servo', 'som'], ['servo', 'som', 'palco'], ['anciao', 'som'])).toEqual(['anciao', 'som', 'palco'])
    expect(j(['servo'], ['anciao'], ['pioneiro-regular'])).toEqual(['anciao'])
    expect(j(['som'], ['som', 'palco'], ['inativo'])).toEqual(['inativo'])
    // Nos locais de um dia a posição diz quem lá dirige, por isso não se misturam.
    expect(juntar({ locais: ['a'] }, { locais: ['a', 'b'] }, { locais: ['a', 'c'] })).toEqual({ locais: ['a', 'b'] })
  })
  it('a ausência escrita pela própria pessoa entra na pessoa certa', () => {
    const e = cheio(), p = e.pessoas[2]
    const r = aplicar(e, [{ chave: 'ausencia/z', antes: undefined, agora: { id: 'z', pessoa: p.id, de: '2026-12-20', ate: '2026-12-24' } }])
    expect(r.pessoas.find((x) => x.id === p.id)!.ausencias).toEqual([{ id: 'z', de: '2026-12-20', ate: '2026-12-24' }])
    expect(aplicar(r, [{ chave: 'ausencia/z', antes: { id: 'z', pessoa: p.id, de: '2026-12-20', ate: '2026-12-24' }, agora: undefined }]).pessoas.find((x) => x.id === p.id)!.ausencias).toEqual([])
  })
  it('o que chega estragado não rebenta a app', () => {
    for (const x of [null, 3, 'x', [], {}, { dias: [{ data: 'ontem' }, null] }]) expect(() => lerRegisto('mes/2026-12', x)).not.toThrow()
    expect(lerRegisto('desconhecido/x', {})).toBeUndefined()
    expect((lerRegisto('pessoa/certo', { id: 'outro', nome: 'X' }) as { id: string }).id).toBe('certo')
  })
})

describe('pessoas e cargos', () => {
  it('uma cópia da versão antiga abre com os dirigentes como pessoas', () => {
    const e = lerEstado({ versao: 1, meses: {}, regras: [], folha: {}, dirigentes: [{ id: 'abc', nome: 'Rui', ativo: true, dias: [0], periodo: 'manha', maxMes: 1, ausencias: [{ id: 'a', de: '2026-08-01', ate: '2026-08-10', motivo: 'férias' }] }] })
    expect(e.pessoas[0]).toMatchObject({ id: 'abc', nome: 'Rui', entra: ['saidas'], manhas: [0], tardes: [], maxMes: 1, cargos: [] })
    expect(e.pessoas[0].ausencias).toEqual([{ id: 'a', de: '2026-08-01', ate: '2026-08-10' }])
    expect(e.cargos.some((c) => c.nome === 'Ancião')).toBe(true)
  })
  it('só há uma situação e uma nomeação, responsabilidades há as que forem', () => {
    const cargos = cargosPadrao(), p = novaPessoa('A'), de = (id: string) => cargos.find((c) => c.id === id)!
    for (const id of ['publicador', 'pioneiro-regular', 'servo', 'anciao', 'secretario', 'som']) alternarCargo(p, de(id), cargos)
    expect([...p.cargos].sort()).toEqual(['anciao', 'pioneiro-regular', 'secretario', 'som'])
    alternarCargo(p, de('anciao'), cargos)
    expect(p.cargos).not.toContain('anciao')
  })
  it('o cargo só sugere o acesso', () => {
    const e = estadoVazio(), p = novaPessoa('A', { cargos: ['anciao', 'territorios'] })
    e.pessoas = [p]
    expect(acessoSugerido(p, e.cargos)).toEqual(['territorios'])
    tirarCargo(e, 'territorios')
    expect(p.cargos).toEqual(['anciao'])
  })
  it('juntar duas fichas da mesma pessoa passa tudo para uma', () => {
    const e = cheio(), [a, b] = e.pessoas
    b.ausencias = [{ id: 'f', de: '2026-12-01', ate: '2026-12-02' }]
    const n = (id: string) => (usos(e.meses).get(id) ?? []).length
    const total = n(a.id) + n(b.id)
    e.grupos[0].responsavel = b.id
    juntarPessoas(e, a.id, b.id)
    expect(n(a.id)).toBe(total)
    expect(e.pessoas.some((p) => p.id === b.id)).toBe(false)
    expect(e.grupos[0].responsavel).toBe(a.id)
    expect(a.ausencias).toHaveLength(1)
    expect(JSON.stringify(e)).not.toContain(b.id)
  })
  it('tirar uma pessoa deixa o nome escrito onde ela já estava', () => {
    const e = cheio(), id = e.territorios[0].entregas[0].quem.d!
    tirarPessoa(e, id)
    expect(e.territorios[0].entregas[0].quem).toEqual({ t: 'Lídia Moura' })
    expect(JSON.stringify(e)).not.toContain(id)
  })
  it('avisa quando o nome já parece estar na lista', () => {
    const gente = [novaPessoa('Xavier Antunes'), novaPessoa('Hugo Faria'), novaPessoa('Hugo Matos')]
    expect(parecida('xavier', gente)?.nome).toBe('Xavier Antunes')
    expect(parecida('Xavier Antumes', gente)?.nome).toBe('Xavier Antunes')
    expect(parecida('Hugo', gente)).toBeUndefined()
    expect(parecida('Zacarias', gente)).toBeUndefined()
  })
})

describe('publicar', () => {
  it('diz o que mudou desde que se publicou', () => {
    const e = cheio(), m: Mes = e.meses['2026-12']
    expect(situacao(m)).toBe('rascunho')
    publicar(m)
    expect(situacao(m)).toBe('publicado')
    expect(situacao(lerEstado(limpo(e)).meses['2026-12'])).toBe('publicado')
    const s = m.dias[1].saidas[0], antes = e.pessoas.find((p) => p.id === s.nomes[0].d)!.nome
    s.nomes[0] = { t: 'Outro' }
    m.dias[2].anulado = { motivo: 'assembleia' }
    expect(situacao(m)).toBe('mudado')
    const t = diferencas(m, e.pessoas).map((d) => d.texto)
    expect(t).toHaveLength(2)
    expect(t[0]).toContain(`dirige Outro em vez de ${antes}`)
    expect(t[1]).toBe('Deixa de haver saída, assembleia')
  })
  it('refazer pela semana-tipo não muda os números dos dias que ficam', () => {
    const e = cheio(), m = e.meses['2026-12']
    publicar(m)
    expect(diferencas(regerarMes(m, e.regras), e.pessoas)).toEqual([])
  })
  it('quem avisou que não pode aparece como erro', () => {
    const e = cheio(), d = e.meses['2026-12'].dias[0], s = d.saidas[0]
    e.respostas = [{ id: 'r', mes: '2026-12', saida: s.id, indice: 0, pessoa: s.nomes[0].d!, pode: false }]
    expect(verificar(e, '2026-12', '2026-12-01').find((a) => a.curto === 'Avisou que não pode')).toMatchObject({ nivel: 'erro', diaId: d.id })
    expect(candidatos(e, usos(e.meses), d, s, 0).find((c) => c.pessoa.id === s.nomes[0].d)!.impedido).toBe('Avisou que não pode')
    expect(distribuir(e, '2026-12', 3).mes.dias[0].saidas[0].nomes[0].d).not.toBe(s.nomes[0].d)
  })
})

describe('serviço', () => {
  const hoje = '2026-12-10'
  it('territórios parados e livres', () => {
    const e = estadoExemplo(new Date(2026, 11, 10))
    expect(e.territorios.map((t) => situacaoTerritorio(t, hoje).parado)).toEqual([true, false, false])
    expect(livres(e, hoje).map((t) => t.numero)).toEqual(['3'])
  })
  it('a visita vai para o grupo que espera há mais tempo, num sábado livre', () => {
    const e = estadoExemplo(new Date(2026, 11, 10))
    expect(grupoSeguinte(e)!.nome).toBe('Grupo 2')
    e.visitas.push({ id: 'v', grupo: 'g1', data: '2026-12-12', feita: false })
    expect(grupoSeguinte(e)!.nome).toBe('Grupo 3')
    expect(dataParaVisita(e, '2026-12', hoje)).toBe('2026-12-19')
  })
  it('lembretes repetem-se todos os meses e o dia 31 cabe em fevereiro', () => {
    const e = estadoVazio()
    e.tarefas = [{ id: 't', titulo: 'X', dia: 31, meses: [], feitas: [] }, { id: 'u', titulo: 'Y', data: '2026-11-03', meses: [], feitas: [] }, { id: 'v', titulo: 'Z', dia: 1, meses: [3], feitas: [] }]
    expect(tarefasDoMes(e, '2027-02', hoje).map((t) => t.data)).toEqual(['2027-02-28'])
    expect(tarefasDoMes(e, '2026-12', hoje).map((t) => [t.tarefa.id, t.atrasada])).toEqual([['u', true], ['t', false]])
    marcarTarefa(e.tarefas[0], '2026-12', true)
    marcarTarefa(e.tarefas[1], '2026-12', true)
    expect(tarefasDoMes(e, '2026-12', hoje).map((t) => t.tarefa.id)).toEqual(['t'])
    expect(tarefasDoMes(e, '2027-01', hoje)[0].feita).toBe(false)
  })
  it('um lembrete criado para um dia que já passou começa no mês que vem', () => {
    const e = estadoVazio(), novo = { id: 'n', titulo: 'N', dia: 9, meses: [], feitas: [] } as Estado['tarefas'][number]
    e.tarefas = [novo]
    const ve = (k: string) => tarefasDoMes(e, k, '2026-12-09').map((t) => [t.data, t.atrasada])
    mudarDia(novo, 5, '2026-12-09')
    expect([ve('2026-12'), ve('2027-01')]).toEqual([[], [['2027-01-05', false]]])
    expect(lerTarefa(structuredClone(novo))).toEqual(novo)
    mudarDia(novo, 20, '2026-12-09')
    expect([ve('2026-12'), novo.desde]).toEqual([[['2026-12-20', false]], undefined])
    // Um que já vinha atrasado continua a dizer que está.
    const velho = { id: 'v', titulo: 'V', dia: 1, meses: [], feitas: [] } as Estado['tarefas'][number]
    e.tarefas = [velho]; mudarDia(velho, 3, '2026-12-09')
    expect(ve('2026-12')).toEqual([['2026-12-03', true]])
  })
  it('os avisos desligados guardam-se e o que não se conhece não entra', () => {
    expect(lerOpcoes({ feriado: '07-11', calados: ['visitas', 'x', 3] })).toEqual({ feriado: '07-11', calados: ['visitas'] })
    expect(lerOpcoes({ calados: [] })).toEqual({})
  })
  it('a meio do mês passa a tratar do seguinte', () => {
    const e = estadoVazio()
    expect(mesATratar(e, new Date(2026, 11, 10))).toBe('2026-12')
    expect(mesATratar(e, new Date(2026, 11, 24))).toBe('2027-01')
    e.meses['2026-12'] = { chave: '2026-12', dias: [], publicado: { quando: '', dias: [] } }
    expect(mesATratar(e, new Date(2026, 11, 10))).toBe('2027-01')
  })
})

describe('distribuição com história', () => {
  it('quem dirigiu muito nos meses anteriores fica para trás', () => {
    const e = estadoVazio(), [a, b, c] = ['A', 'B', 'C'].map((n) => novaPessoa(n))
    e.pessoas = [a, b, c]
    e.regras = estadoExemplo().regras.filter((r) => r.dia === 4)
    for (const k of ['2026-09', '2026-10', '2026-11']) { e.meses[k] = gerarMes(k, e.regras); for (const d of e.meses[k].dias) d.saidas[0].nomes = [{ d: a.id }] }
    e.meses['2026-12'] = gerarMes('2026-12', e.regras)
    const r = distribuir(e, '2026-12').mes
    const n = (id: string) => r.dias.filter((d) => d.saidas[0].nomes[0].d === id).length
    expect(n(a.id)).toBeLessThanOrEqual(1)
    expect(n(b.id) + n(c.id)).toBe(r.dias.length - n(a.id))
  })
  it('outra proposta é diferente, continua justa e não mexe no que foi escolhido à mão', () => {
    const e = cheio(), m = e.meses['2026-12']
    const fixo = e.pessoas[3].id
    m.dias[0].saidas[0].nomes[0] = { d: fixo }
    const plano = (x: Mes) => x.dias.flatMap((d) => d.saidas.flatMap((s) => s.nomes.map((n) => n.d)))
    const outra = distribuir(e, '2026-12', 7).mes
    expect(plano(outra)[0]).toBe(fixo)
    expect(plano(outra)).not.toEqual(plano(m))
    expect(plano(outra).every(Boolean)).toBe(true)
    const contas = e.pessoas.filter((p) => p.entra.includes('saidas')).map((p) => plano(outra).filter((x) => x === p.id).length)
    expect(Math.max(...contas) - Math.min(...contas)).toBeLessThanOrEqual(2)
    expect(verificar({ ...e, opcoes: { descanso: 0 }, meses: { '2026-12': outra } }, '2026-12', '2026-12-01')).toEqual([])
  })
  it('quem não dirige nunca é escolhido', () => {
    const e = cheio(), nao = new Set(e.pessoas.filter((p) => !p.entra.includes('saidas')).map((p) => p.id))
    expect([...usos(e.meses).keys()].some((id) => nao.has(id))).toBe(false)
  })
})

describe('nomes repetidos nos programas antigos', () => {
  it('junta gralhas, iniciais e primeiros nomes sem outro igual', async () => {
    const { repetidos } = await import('../src/dados/nomes')
    expect(repetidos(['Raul', 'Raul Pinheiro', 'Adalbeto', 'Adalberto', 'Rui M', 'Rui Mendonça', 'Tomás nogueira', 'Tomás Nogueira', 'Saul Antune', 'Saul Antunes']))
      .toEqual({ Raul: 'Raul Pinheiro', Adalbeto: 'Adalberto', 'Rui M': 'Rui Mendonça', 'Tomás nogueira': 'Tomás Nogueira', 'Saul Antune': 'Saul Antunes' })
  })
  it('na dúvida não junta ninguém', async () => {
    const { repetidos } = await import('../src/dados/nomes')
    expect(repetidos(['José', 'José Costa', 'José Reis', 'João Costa', 'Fernando Dias', 'Fernanda Dias', 'Manuel Sá', 'Manuela Sá', 'Marta Reis', 'Maria Reis', 'Paulo Cruz', 'Paula Cruz'])).toEqual({})
  })
})

describe('folha que já andava a circular', () => {
  it('só diz que foi atualizada a partir da segunda versão', async () => {
    const { publicar, versaoDe } = await import('../src/dados/publicar')
    const m = { chave: '2026-12', dias: gerarMes('2026-12', estadoExemplo().regras).dias } as Parameters<typeof publicar>[0]
    expect(versaoDe(m)).toBeUndefined()
    publicar(m, new Date(2026, 10, 28)); expect(versaoDe(m)).toBeUndefined()
    m.dias[0].saidas[0].nomes[0] = { t: 'Outro' }
    expect(versaoDe(m, new Date(2026, 11, 9))).toBe('Atualizado a 9 de dezembro')
    publicar(m, new Date(2026, 11, 10)); expect(versaoDe(m)).toBe('Atualizado a 10 de dezembro')
  })
})

describe('atualizar pela semana-tipo', () => {
  const regra = (locais: string[], horas = ['09:30']): Regra => ({ id: 'r', dia: 0, horas, locais, meses: [], ocorrencias: [], ativa: true })
  it('mudar o nome do local não traz de volta um dia anulado nem apaga a nota e os nomes', () => {
    const m = gerarMes('2026-12', [regra(['Salão'])])
    m.dias[0].anulado = { motivo: 'Congresso' }; m.dias[0].nota = 'Ver datas'
    m.dias[1].saidas[0].nomes = [{ d: 'p1' }]
    const n = regerarMes(m, [regra(['Casa nova'])])
    expect(n.dias[0]).toMatchObject({ id: m.dias[0].id, locais: ['Casa nova'], anulado: { motivo: 'Congresso' }, nota: 'Ver datas' })
    expect(n.dias[1].saidas[0]).toMatchObject({ id: m.dias[1].saidas[0].id, nomes: [{ d: 'p1' }] })
  })
  it('juntar um grupo em paralelo mantém a saída e quem já lá estava', () => {
    const m = gerarMes('2026-12', [regra(['Casa 1'])]); m.dias[0].saidas[0].nomes = [{ d: 'p1' }]
    const n = regerarMes(m, [regra(['Casa 0', 'Casa 1'])])
    expect(n.dias[0].saidas[0]).toMatchObject({ id: m.dias[0].saidas[0].id, nomes: [{}, { d: 'p1' }] })
  })
  it('dois grupos no mesmo local não ficam com a mesma pessoa', () => {
    const r = [regra(['', ''])], m = gerarMes('2026-12', r); m.dias[0].saidas[0].nomes = [{ d: 'p1' }, { d: 'p2' }]
    expect(regerarMes(m, r).dias[0].saidas[0].nomes).toEqual([{ d: 'p1' }, { d: 'p2' }])
  })
})

describe('respostas e mudanças', () => {
  it('uma resposta deixa de valer quando a saída muda de dia ou de hora', () => {
    const e = estadoExemplo(new Date(2026, 11, 10)); e.meses['2026-12'] = gerarMes('2026-12', e.regras); e.meses['2026-12'] = distribuir(e, '2026-12').mes
    const d = e.meses['2026-12'].dias[0], s = d.saidas[0], quem = s.nomes[0].d!
    e.respostas = [{ id: 'r', mes: '2026-12', saida: s.id, indice: 0, pessoa: quem, pode: false, data: d.data, hora: s.hora }]
    const avisou = () => verificar(e, '2026-12', '2026-12-01').some((a) => a.curto === 'Avisou que não pode')
    expect(avisou()).toBe(true)
    s.hora = '18:45'
    expect(avisou()).toBe(false)
  })
  it('tirar um dos grupos em paralelo aparece no que mudou', () => {
    const e = estadoVazio(), m: Mes = gerarMes('2026-12', [{ id: 'r', dia: 0, horas: ['09:30'], locais: ['Casa 1', 'Casa 2'], meses: [], ocorrencias: [1], ativa: true }])
    m.dias[0].saidas[0].nomes = [{ t: 'Rui' }, { t: 'Ivo' }]
    publicar(m)
    m.dias[0].locais.splice(0, 1); m.dias[0].saidas[0].nomes.splice(0, 1)
    expect(diferencas(m, e.pessoas).map((x) => x.texto)).toEqual(['Deixa de haver saída em Casa 1, onde dirigia Rui'])
  })
  it('procura trocas antes de dizer que ninguém está livre', () => {
    const e = estadoVazio()
    const p = (nome: string, dias: Pessoa['manhas']) => novaPessoa(nome, { maxMes: 1, manhas: dias, tardes: dias })
    e.pessoas = [p('A', [0, 1, 2, 3, 4, 5, 6]), p('B', [6]), p('C', [3])]
    const b = e.pessoas[1].id
    e.meses['2026-11'] = { chave: '2026-11', dias: [{ id: 'x', data: '2026-11-28', locais: [''], saidas: [{ id: 'y', hora: '09:30', nomes: [{ d: b }] }] }] }
    e.meses['2026-12'] = { chave: '2026-12', dias: ['05', '09', '16'].map((n) => ({ id: n, data: `2026-12-${n}`, locais: [''], saidas: [{ id: `s${n}`, hora: '09:30', nomes: [{}] }] })) }
    const r = distribuir(e, '2026-12')
    expect(r.porResolver).toBe(0)
    expect(r.mes.dias[0].saidas[0].nomes[0].d).toBe(b)
  })
})

describe('aquilo em que cada pessoa entra', () => {
  it('uma cópia de quando só se sabia se dirigia continua a servir', () => {
    expect([lerPessoa({ nome: 'A' }), lerPessoa({ nome: 'B', dirige: false }), lerPessoa({ nome: 'C', dirige: true, entra: [] })].map((p) => p.entra)).toEqual([['saidas'], [], []])
  })
  const comEscala = () => {
    const e = estadoVazio()
    e.escalas = [{ id: 'som', nome: 'Som', lugares: ['Mesa', 'Microfone'], dias: [4, 0], feita: {} }]
    e.pessoas = ['A', 'B', 'C', 'D'].map((n) => novaPessoa(n, { id: n, entra: ['som'] }))
    e.pessoas.push(novaPessoa('Fora', { id: 'F', entra: ['saidas'] }))
    return e
  }
  it('a escala reparte só por quem entra nela, por igual e sem repetir no mesmo dia', () => {
    const e = comEscala(), s = e.escalas[0]
    e.pessoas[0].ausencias = [{ id: 'x', de: '2026-12-01', ate: '2026-12-10' }]
    expect(preencherEscala(e, s, '2026-12')).toBe(0)
    const dias = Object.entries(s.feita)
    expect(dias).toHaveLength(9)
    for (const [d, n] of dias) { expect(new Set(n.map((x) => x.d)).size).toBe(2); if (d <= '2026-12-10') expect(n.map((x) => x.d)).not.toContain('A') }
    const conta = ['A', 'B', 'C', 'D', 'F'].map((p) => dias.flatMap(([, n]) => n).filter((x) => x.d === p).length)
    expect(conta[4]).toBe(0)
    expect(Math.max(...conta.slice(0, 4)) - Math.min(...conta.slice(0, 4))).toBeLessThanOrEqual(1)
  })
  it('na escala ninguém fica sempre no mesmo lugar', () => {
    const e = comEscala(), s = e.escalas[0]
    e.pessoas = e.pessoas.filter((p) => ['A', 'B'].includes(p.id))
    // O B chegou agora e tem menos vezes, por isso é sempre o primeiro a ser escolhido.
    s.feita = Object.fromEntries(['2026-11-01', '2026-11-05', '2026-11-08', '2026-11-12'].map((d) => [d, [{}, { d: 'A' }]]))
    expect(preencherEscala(e, s, '2026-12')).toBe(0)
    for (const i of [0, 1]) for (const p of ['A', 'B']) expect(Object.entries(s.feita).filter(([d, n]) => d > '2026-12' && n[i].d === p).length).toBeGreaterThanOrEqual(2)
  })
  it('a escala não mexe no que foi escolhido à mão e tirar alguém deixa lá o nome', () => {
    const e = comEscala(), s = e.escalas[0]
    porLugar(s, '2026-12-03', 1, { d: 'F' })
    preencherEscala(e, s, '2026-12')
    expect(s.feita['2026-12-03'][1]).toEqual({ d: 'F' })
    tirarPessoa(e, 'F')
    expect(s.feita['2026-12-03'][1]).toEqual({ t: 'Fora' })
    expect(lerEstado(JSON.parse(JSON.stringify(e))).escalas).toEqual(e.escalas)
  })
  it('abrir uma cópia com conta não tira quem tem conta e junta-o à ficha com o mesmo nome', () => {
    const e = estadoVazio(), copia = comEscala()
    e.pessoas = [novaPessoa('a', { id: 'conta', cargos: [] }), novaPessoa('Sem conta', { id: 'z' })]
    copia.pessoas[0].cargos = ['anciao']
    copia.meses['2026-12'] = { chave: '2026-12', dias: [{ id: 'd', data: '2026-12-05', locais: [''], saidas: [{ id: 's', hora: '09:30', nomes: [{ d: 'A' }] }] }] }
    abrirCopia(e, copia, ['conta'])
    expect(e.pessoas.map((p) => p.id).sort()).toEqual(['B', 'C', 'D', 'F', 'conta'])
    expect(e.pessoas.find((p) => p.id === 'conta')).toMatchObject({ nome: 'A', cargos: ['anciao'], entra: ['som'] })
    expect(e.meses['2026-12'].dias[0].saidas[0].nomes).toEqual([{ d: 'conta' }])
  })
  it('cada lista do estado tem regras de acesso no servidor', () => {
    expect(Object.keys(regras.registos).sort()).toEqual([...Object.keys(LISTAS), 'pessoa', 'ausencia', 'mes', 'geral'].sort())
  })
})

describe('grupos da congregação', () => {
  const com = () => { const e = estadoVazio(); e.pessoas = ['A', 'B', 'C', 'D'].map((n) => novaPessoa(n, { id: n })); e.grupos = [{ id: 'g1', nome: 'Grupo 1' }, { id: 'g2', nome: 'Grupo 2' }]; return e }
  const p = (e: Estado, id: string) => e.pessoas.find((x) => x.id === id)!
  it('o superintendente entra no grupo e fica com o cargo, e quem sai perde-o', () => {
    const e = com()
    darPapel(e, 'g1', 'responsavel', 'A')
    darPapel(e, 'g1', 'ajudante', 'B')
    expect([p(e, 'A').grupo, p(e, 'A').cargos, p(e, 'B').cargos]).toEqual(['g1', ['superintendente-grupo'], ['ajudante-grupo']])
    darPapel(e, 'g1', 'responsavel', 'B')
    expect(e.grupos[0]).toEqual({ id: 'g1', nome: 'Grupo 1', responsavel: 'B' })
    expect([p(e, 'A').cargos, p(e, 'A').grupo, p(e, 'B').cargos]).toEqual([[], 'g1', ['superintendente-grupo']])
  })
  it('a barra diz o grupo de quem está a usar a app e quem o superintende, e acompanha as mudanças', () => {
    const e = com()
    expect(oMeuGrupo(e, 'C')).toBeNull()
    darPapel(e, 'g2', 'responsavel', 'A')
    mudarDeGrupo(e, 'C', 'g2')
    expect(oMeuGrupo(e, 'C')).toMatchObject({ nome: 'Grupo 2', superintendente: 'A', sou: false })
    expect(oMeuGrupo(e, 'A')).toMatchObject({ nome: 'Grupo 2', superintendente: 'A', sou: true })
    darPapel(e, 'g2', 'responsavel', undefined)
    expect(oMeuGrupo(e, 'C')?.superintendente).toBeUndefined()
  })
  it('mudar de grupo larga o papel, e quem já tinha o cargo cuida do grupo onde entra', () => {
    const e = com()
    darPapel(e, 'g1', 'responsavel', 'A')
    mudarDeGrupo(e, 'A', 'g2')
    expect([e.grupos[0].responsavel, e.grupos[1].responsavel, p(e, 'A').cargos]).toEqual([undefined, undefined, []])
    p(e, 'C').cargos = ['superintendente-grupo']
    p(e, 'D').cargos = ['superintendente-grupo']
    mudarDeGrupo(e, 'C', 'g2')
    mudarDeGrupo(e, 'D', 'g2')
    expect([e.grupos[1].responsavel, p(e, 'D').grupo, p(e, 'D').cargos]).toEqual(['C', 'g2', ['superintendente-grupo']])
    expect(pessoasDoGrupo(e, e.grupos[1]).map((x) => x.id)).toEqual(['C', 'A', 'D'])
  })
  it('quando um grupo acaba as pessoas passam para outro', () => {
    const e = com()
    darPapel(e, 'g1', 'responsavel', 'A')
    mudarDeGrupo(e, 'B', 'g1')
    e.visitas = [{ id: 'v', grupo: 'g1', data: '2026-12-12', feita: false }]
    acabarGrupo(e, 'g1', 'g2')
    expect([e.grupos.map((g) => g.id), e.visitas, p(e, 'A').grupo, p(e, 'B').grupo, p(e, 'A').cargos]).toEqual([['g2'], [], 'g2', 'g2', []])
    expect(semGrupo(e).map((x) => x.id)).toEqual(['C', 'D'])
  })
  it('quem só organiza o serviço muda o grupo sem mexer nas fichas das pessoas', () => {
    const e = com(), antes = structuredClone(e.pessoas)
    darPapel(e, 'g1', 'responsavel', 'A', false)
    acabarGrupo(e, 'g2', undefined, false)
    expect(e.pessoas).toEqual(antes)
    expect(e.grupos).toEqual([{ id: 'g1', nome: 'Grupo 1', responsavel: 'A' }])
  })
  it('cada pessoa conta num grupo só, o de que cuida, e o cargo dado na ficha também conta', () => {
    const e = com()
    p(e, 'A').grupo = 'g2'
    e.grupos[0].responsavel = 'A'
    expect(e.grupos.map((g) => pessoasDoGrupo(e, g).length)).toEqual([1, 0])
    const cargo = e.cargos.find((c) => c.id === 'ajudante-grupo')!
    p(e, 'B').grupo = p(e, 'C').grupo = 'g1'
    trocarCargo(e, 'B', cargo)
    trocarCargo(e, 'C', cargo)
    expect([e.grupos[0].ajudante, p(e, 'C').cargos]).toEqual(['B', ['ajudante-grupo']])
    trocarCargo(e, 'B', cargo)
    expect([e.grupos[0].ajudante, p(e, 'B').cargos]).toEqual([undefined, []])
  })
  it('no exemplo ninguém está em dois grupos', () => {
    const e = estadoExemplo()
    expect(e.grupos.flatMap((g) => pessoasDoGrupo(e, g)).length).toBe(e.pessoas.length)
  })
  it('a cor de um cargo guarda-se, e uma que não existe volta à de costume', () => {
    const c = estadoVazio().cargos.find((x) => x.id === 'anciao')!
    expect(corDoCargo(c)).toBe('roxo')
    expect(corDoCargo(lerCargo({ ...c, cor: 'rosa' }))).toBe('rosa')
    expect(corDoCargo(lerCargo({ ...c, cor: 'url(x)' }))).toBe('roxo')
  })
})

describe('telefone', () => {
  it('arruma os de cá e deixa os de fora com o indicativo', () => {
    expect(['912345678', '912 345 678', '+351912345678', '00351 912 345 678', '252100200'].map(arrumar)).toEqual(['912 345 678', '912 345 678', '912 345 678', '912 345 678', '252 100 200'])
    expect([arrumar('0033 6 12 34 56 78'), marcar('0033 6 12 34 56 78')]).toEqual(['+33 6 12 34 56 78', '+33612345678'])
    expect(['', '91234', '1234567890', '+351 91234', undefined].map(marcar)).toEqual([undefined, undefined, undefined, undefined, undefined])
  })
  it('abre a conversa certa e nunca num fixo', () => {
    expect([temWhatsApp('912345678'), temWhatsApp('252100200'), temWhatsApp('')]).toEqual([true, false, false])
    expect(paraWhatsApp('912 345 678', 'Olá Rui. Dia 5 & 6')).toBe('https://wa.me/351912345678?text=Ol%C3%A1%20Rui.%20Dia%205%20%26%206')
    expect(paraLigar('252100200')).toBe('tel:+351252100200')
  })
  it('guarda-se na ficha e não vai dentro do PDF nem do Excel', () => {
    const e = estadoVazio(), chave = '2026-12', p = lerPessoa({ id: 'a', nome: 'Rui Dias', telefone: '912 345 678' })
    e.pessoas = [p]; e.meses[chave] = { chave, dias: [{ id: 'd', data: '2026-12-12', locais: ['Salão'], saidas: [{ id: 's', hora: '09:30', nomes: [{ d: 'a' }] }] }] }
    expect(lerPessoa({ nome: 'A', telefone: ' 912 345 678<b> ' }).telefone).toBe('912 345 678')
    expect('telefone' in JSON.parse(JSON.stringify(lerPessoa({ nome: 'A' })))).toBe(false)
    const vai = JSON.stringify(mesComNomes(e.meses[chave], e))
    expect([vai.includes('Rui Dias'), /912|telefone/.test(vai)]).toEqual([true, false])
  })
})

describe('quem dirige mais e menos', () => {
  const S = (id: string, mais: object = {}) => lerPessoa({ id, nome: id.toUpperCase(), entra: ['saidas'], manhas: [0, 1, 2, 3, 4, 5, 6], tardes: [0, 1, 2, 3, 4, 5, 6], ...mais })
  const com = (nomes: Record<string, string>) => { const e = estadoVazio(); for (const [data, d] of Object.entries(nomes)) { const k = data.slice(0, 7); e.meses[k] ??= { chave: k, dias: [] }; e.meses[k].dias.push({ id: data, data, locais: ['Salão'], saidas: [{ id: 's' + data, hora: '09:30', nomes: [{ d }] }] }) } return e }
  const sabados = ['2026-10-03', '2026-10-10', '2026-10-17', '2026-10-24', '2026-11-07', '2026-11-14', '2026-11-21', '2026-11-28', '2026-12-05', '2026-12-12', '2026-12-19', '2026-12-26']
  const ver = (e: Estado, meses = 6) => Object.fromEntries(participacaoNasSaidas(e, meses, '2026-12-10').linhas.map((l) => [l.pessoa.id, [l.feitas.length, l.marcadas.length, Math.round(l.cabiam * 10) / 10, l.comparado]]))
  it('separa o que já foi do que está marcado e reparte por igual', () => {
    const e = com(Object.fromEntries(sabados.map((d, i) => [d, i < 8 ? 'a' : i < 11 ? 'b' : 'c']))); e.pessoas = [S('a'), S('b'), S('c')]
    expect(ver(e)).toEqual({ a: [8, 0, 4, 'mais'], b: [1, 2, 4, 'normal'], c: [0, 1, 4, 'menos'] })
    expect(ver(e, 1)).toEqual({ a: [0, 0, 1.3, 'menos'], b: [1, 2, 1.3, 'mais'], c: [0, 1, 1.3, 'normal'] })
  })
  it('quem só pode noutro dia, esteve fora ou está em pausa não aparece como quem faz menos', () => {
    const e = com(Object.fromEntries(sabados.map((d, i) => [d, i % 2 ? 'a' : 'b'])))
    e.pessoas = [S('a'), S('b'), S('c', { manhas: [0], tardes: [] }), S('d', { ausencias: [{ id: 'x', de: '2026-09-01', ate: '2026-12-31' }] }), S('p', { ativo: false }), S('n', { entra: [] })]
    expect(ver(e)).toEqual({ a: [4, 2, 6, 'normal'], b: [5, 1, 6, 'normal'], c: [0, 0, 0, 'normal'], d: [0, 0, 0, 'normal'] })
  })
  it('os dias anulados e os nomes de fora não entram na conta', () => {
    const e = com({ '2026-12-05': 'a', '2026-12-12': 'a', '2026-12-19': 'x' }); e.pessoas = [S('a'), S('b'), S('x', { entra: [] })]
    e.meses['2026-12'].dias[1].anulado = { motivo: '' }
    const q = participacaoNasSaidas(e, 6, '2026-12-10')
    expect([q.total, q.outros, q.poucas]).toEqual([1, 1, true])
  })
})
