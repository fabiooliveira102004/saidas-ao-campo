import { describe, expect, it } from 'vitest'
import { acertarDatas, feriadosDoAno, gerarMes, mesDe, novoId, regerarMes } from '../src/dados/calendario'
import { candidatos, dirigeEntre, distribuir, impedimento, razao, usos, verificar } from '../src/dados/distribuir'
import { datasDaEscala } from '../src/dados/escalas'
import { casaDoGrupo, casas, gruposDoLocal, gruposDoLugar, mudarFeriados, porGrupoNoLocal, reuniaoNaSaida, trocarNoTempo } from '../src/dados/horario'
import { estadoVazio, lerEstado } from '../src/dados/inicial'
import { lerLocal, lerPausa, lerRegra } from '../src/dados/leitores'
import { efeito, mudancasDoDia, mudarLocal, mudarNomeDoLocal, mudarSaida, tudoIgual } from '../src/dados/mudancas'
import { novaPessoa } from '../src/dados/pessoas'
import type { Estado, Regra, SaidaFeriados } from '../src/dados/tipos'

const R = (r: Partial<Regra>): Regra => ({ id: 'dom', dia: 0, horas: ['09:30'], locais: ['Casa Abel', 'Casa Bento'], ocorrencias: [], meses: [], ativa: true, ...r })
const F = (f: Partial<SaidaFeriados> = {}): SaidaFeriados => ({ id: 'f', horas: ['09:30'], local: 'Salão', fora: ['ano-novo', 'pascoa', 'natal'], so: false, ...f })
const NOMES = ['Abel', 'Bento', 'Caio', 'Duarte', 'Elias', 'Fausto', 'Gil', 'Hélio']
/** Quatro grupos com duas pessoas cada. Na casa do Abel saem o 1 e o 2, na do Bento o 3 e o 4. */
function com(p: Partial<Estado> = {}): Estado {
  return {
    ...estadoVazio(), pessoas: NOMES.map((n, i) => novaPessoa(n, { id: n, grupo: `g${(i % 4) + 1}` })), grupos: [1, 2, 3, 4].map((n) => ({ id: `g${n}`, nome: `Grupo ${n}` })),
    regras: [R({ grupos: [['g1', 'g2'], ['g3', 'g4']] }), R({ id: 'sab', dia: 6, horas: ['09:30', '14:30'], locais: ['Salão'] }), R({ id: 'qui', dia: 4, horas: ['15:00'], locais: ['Salão'] })], feriados: [F()], ...p,
  }
}
const dia = (e: Estado, d: string) => (e.meses[d.slice(0, 7)] ?? mesDe(e, d.slice(0, 7))).dias.filter((x) => x.data === d).map((x) => `${x.locais.join('+')} ${x.saidas.map((s) => s.hora).join(' ')}${x.anulado ? ` sem saída, ${x.anulado.motivo}` : ''}`)
const criar = (e: Estado, ...c: string[]) => { for (const k of c) { e.meses[k] = mesDe(e, k); e.meses[k] = distribuir(e, k).mes } return e }
const muda = (e: Estado, f: (e: Estado) => void) => { const antes = structuredClone(e); f(e); return efeito(antes, e) }

describe('feriados', () => {
  it('a lista de 2027 tem as datas certas', () => {
    const l = new Map(feriadosDoAno(2027, '07-11').map((f) => [f.id, f.data]))
    expect([l.get('pascoa'), l.get('sexta-santa'), l.get('corpo-de-deus'), l.get('concelho')]).toEqual(['2027-03-28', '2027-03-26', '2027-05-27', '2027-07-11'])
    expect(l.size).toBe(14)
  })
  it('há saída de manhã no salão, menos no Natal, na Páscoa e no Ano Novo', () => {
    const e = com()
    expect(dia(e, '2026-12-08')).toEqual(['Salão 09:30'])
    expect(dia(e, '2027-03-26')).toEqual(['Salão 09:30'])
    for (const d of ['2026-12-25', '2027-01-01']) expect(dia(e, d)).toEqual([])
  })
  it('num domingo feriado ninguém sai das casas a essa hora, e a tarde do costume fica', () => {
    const e = com()
    expect(dia(e, '2026-11-01')).toEqual(['Salão 09:30'])
    expect(dia(e, '2027-05-01')).toEqual(['Salão 09:30 14:30'])
    expect(dia(e, '2027-05-27')).toEqual(['Salão 09:30 15:00'])
    expect(dia(com({ feriados: [F({ so: true })] }), '2027-05-27')).toEqual(['Salão 09:30'])
  })
  it('se uma saída do costume cai num feriado sem saída, o dia diz que não há', () => {
    const e = com()
    expect(dia(e, '2027-03-28')).toEqual(['Casa Abel+Casa Bento 09:30 sem saída, Domingo de Páscoa'])
    expect(dia(e, '2027-12-25')).toEqual(['Salão 09:30 14:30 sem saída, Feriado de 25 de dezembro'])
  })
  it('sem nada combinado para os feriados fica tudo como antes', () => {
    const e = com({ feriados: [] })
    expect(dia(e, '2026-12-08')).toEqual([]); expect(dia(e, '2027-03-28')).toEqual(['Casa Abel+Casa Bento 09:30'])
  })
  it('juntar, mudar e tirar acerta os meses já criados, e tirar devolve o que lá estava', () => {
    const e = criar(com({ feriados: [] }), '2026-11', '2026-12'), antes = structuredClone(e.meses)
    const f = muda(e, (x) => mudarFeriados(x, undefined, F(), { desde: '2026-10-01' }, novoId))
    expect(dia(e, '2026-11-01')).toEqual(['Salão 09:30']); expect(dia(e, '2026-12-08')).toEqual(['Salão 09:30'])
    expect(f.novos).toContain('2026-12-08'); expect(f.livres.filter((x) => x.data === '2026-11-01')).toHaveLength(2)
    mudarFeriados(e, e.feriados[0].id, undefined, { desde: '2026-10-01' }, novoId)
    expect(dia(e, '2026-11-01')).toEqual(['Casa Abel+Casa Bento 09:30']); expect(dia(e, '2026-12-08')).toEqual([])
    const resto = (m: typeof antes) => m['2026-11'].dias.filter((d) => d.data !== '2026-11-01')
    expect(resto(e.meses)).toEqual(resto(antes))
  })
  it('não mexe no que já passou nem no que foi posto à mão', () => {
    const e = criar(com({ feriados: [] }), '2026-12')
    e.meses['2026-12'].dias.push({ id: 'm', data: '2026-12-08', locais: ['Parque'], saidas: [{ id: 'ms', hora: '18:00', nomes: [{ d: 'Abel' }] }] })
    mudarFeriados(e, undefined, F(), { desde: '2026-12-05' }, novoId)
    expect(dia(e, '2026-12-08').sort()).toEqual(['Parque 18:00', 'Salão 09:30']); expect(dia(e, '2026-12-01')).toEqual([])
  })
  it('mudar a hora do sábado não estraga a saída do feriado que calha ao sábado', () => {
    const e = criar(com(), '2027-05')
    mudarSaida(e, { regra: 'sab', agora: { ...e.regras[1], horas: ['10:00', '14:30'] }, de: tudoIgual(e.regras[1]) }, { desde: '2027-04-01' })
    expect(dia(e, '2027-05-01')).toEqual(['Salão 09:30 10:00 14:30']); expect(dia(e, '2027-05-08')).toEqual(['Salão 10:00 14:30'])
    mudarSaida(e, { regra: e.regras.find((r) => r.dia === 6 && !r.ate)!.id, de: { locais: [], horas: [] } }, { desde: '2027-04-01' })
    expect(dia(e, '2027-05-01')).toEqual(['Salão 09:30']); expect(dia(e, '2027-05-08')).toEqual([])
  })
  it('quem só não pode por causa do trabalho pode no feriado, a não ser que diga que não', () => {
    const e = com(), p = novaPessoa('Zé', { manhas: [0, 6], tardes: [0, 6] })
    expect(impedimento(p, '2026-12-08', '09:30')).toBe('Não costuma poder neste dia da semana')
    expect(impedimento(p, '2026-12-08', '09:30', true)).toBeUndefined()
    expect(impedimento({ ...p, feriados: false }, '2026-12-08', '09:30', true)).toBe('Não pode nos feriados')
    e.pessoas = [p]; criar(e, '2026-12')
    expect(e.meses['2026-12'].dias.find((d) => d.data === '2026-12-08')!.saidas[0].nomes[0].d).toBe(p.id)
  })
  it('mudar só o dia do feriado não pergunta pelas semanas seguintes', () => {
    const e = com(), d = mesDe(e, '2026-11').dias.find((x) => x.data === '2026-11-01')!
    expect(mudancasDoDia(e, d, { ...d, locais: ['Parque'] }, [0])).toEqual([])
  })
})

describe('os grupos de cada casa', () => {
  it('quem dirige numa casa é dos grupos que saem de lá', () => {
    const e = criar(com(), '2026-12', '2027-01', '2027-02'), grupo = (id?: string) => e.pessoas.find((p) => p.id === id)!.grupo!
    const casasDe = Object.values(e.meses).flatMap((m) => m.dias).filter((d) => d.locais.length === 2)
    expect(casasDe.length).toBeGreaterThan(11)
    for (const d of casasDe) { const [a, b] = d.saidas[0].nomes; expect(['g1', 'g2']).toContain(grupo(a.d)); expect(['g3', 'g4']).toContain(grupo(b.d)) }
  })
  it('no salão e nos feriados pode ser qualquer um', () => {
    const e = com(), m = mesDe(e, '2026-11')
    for (const d of m.dias.filter((x) => x.locais[0] === 'Salão')) expect(gruposDoLugar(e, d, 0, d.saidas[0].hora)).toEqual([])
  })
  it('se ninguém dos grupos puder, vai alguém de outro e a app avisa', () => {
    const e = com(); for (const p of e.pessoas) if (p.grupo === 'g1' || p.grupo === 'g2') p.ativo = false
    criar(e, '2027-02')
    const domingos = e.meses['2027-02'].dias.filter((d) => d.locais.length === 2)
    expect(domingos.every((d) => d.saidas[0].nomes.every((n) => n.d))).toBe(true)
    const a = verificar(e, '2027-02', '2027-01-01').filter((x) => /^É do/.test(x.curto))
    expect(a).toHaveLength(4); expect(a[0].texto).toMatch(/é do Grupo [34] e Casa Abel é dos grupos 1 e 2/)
    expect(verificar(e, '2027-02', '2027-03-01').filter((x) => /^É do/.test(x.curto))).toEqual([])
  })
  it('na lista para escolher, quem é de outro grupo vem depois e diz de qual é', () => {
    const e = com({ meses: {} }); e.meses['2027-02'] = mesDe(e, '2027-02')
    const d = e.meses['2027-02'].dias.find((x) => x.locais.length === 2)!, l = candidatos(e, usos(e.meses), d, d.saidas[0], 0)
    expect(l.slice(0, 4).map((c) => c.pessoa.grupo).sort()).toEqual(['g1', 'g1', 'g2', 'g2'])
    expect(razao(l[4], d.data)).toMatch(/^É do Grupo [34]$/)
  })
  it('enquanto ninguém tiver grupo, a proposta é a de sempre', () => {
    const sem = (e: Estado) => { for (const p of e.pessoas) delete p.grupo; return criar(e, '2027-02').meses['2027-02'].dias.map((d) => d.saidas.map((s) => s.nomes.map((n) => n.d))) }
    expect(sem(com())).toEqual(sem(com({ regras: com().regras.map(({ grupos: _, ...r }) => r) })))
  })
  it('a casa passa para outra família e os grupos vão com ela, antes e depois da data certa', () => {
    const e = com(); mudarLocal(e, 'Casa Abel', 'Casa Caio', { desde: '2027-02-10' })
    const g = (d: string) => { const x = mesDe(e, d.slice(0, 7)).dias.find((y) => y.data === d)!; return x.locais.map((l, i) => [l, gruposDoLugar(e, x, i, '09:30').join(' ')]) }
    expect(g('2027-02-07')).toEqual([['Casa Abel', 'g1 g2'], ['Casa Bento', 'g3 g4']]); expect(g('2027-02-14')).toEqual([['Casa Caio', 'g1 g2'], ['Casa Bento', 'g3 g4']])
  })
  it('se fica só uma casa, vão todos para lá', () => {
    for (const novo of [undefined, 'Casa Bento']) {
      const e = com(); mudarLocal(e, 'Casa Abel', novo, { desde: '2027-02-10' })
      const d = mesDe(e, '2027-02').dias.find((y) => y.data === '2027-02-14')!
      expect(d.locais).toEqual(['Casa Bento']); expect(gruposDoLugar(e, d, 0, '09:30')).toEqual([])
      expect(gruposDoLocal(e, 'Casa Bento', '2027-03-01').sort()).toEqual(['g1', 'g2', 'g3', 'g4'])
    }
  })
  it('cada grupo sai de uma casa só e o grupo apagado deixa de contar', () => {
    const e = com(); porGrupoNoLocal(e.regras[0], 'g1', 'Casa Bento')
    expect(e.regras[0].grupos).toEqual([['g2'], ['g3', 'g4', 'g1']]); expect(casaDoGrupo(e, 'g1', '2027-01-01')).toEqual(['Casa Bento'])
    e.grupos = e.grupos.filter((g) => g.id !== 'g2')
    expect(gruposDoLocal(e, 'Casa Abel', '2027-01-01')).toEqual([]); expect(casas(e, '2027-01-01')).toEqual(['Casa Abel', 'Casa Bento'])
  })
  it('um dia em que a casa é outra só dessa vez continua a ser dos mesmos grupos', () => {
    const e = com(), d = mesDe(e, '2027-02').dias.find((y) => y.data === '2027-02-14')!
    expect(gruposDoLugar(e, { ...d, locais: ['Casa Gil', 'Casa Bento'] }, 0, '09:30')).toEqual(['g1', 'g2'])
  })
})

describe('pausas', () => {
  const pausa = { id: 'p', dia: 6 as const, parte: 'tardes' as const, de: '2027-07-01', ate: '2027-08-31' }
  it('no verão o sábado fica só de manhã, e em setembro volta', () => {
    const e = com({ pausas: [pausa] })
    expect([dia(e, '2027-06-26'), dia(e, '2027-07-03'), dia(e, '2027-08-28'), dia(e, '2027-09-04')].flat()).toEqual(['Salão 09:30 14:30', 'Salão 09:30', 'Salão 09:30', 'Salão 09:30 14:30'])
  })
  it('num mês já criado tira só essas, e se a pausa sair voltam', () => {
    const e = criar(com(), '2027-07'), quem = () => e.meses['2027-07'].dias.map((d) => d.saidas.filter((s) => s.hora !== '14:30').map((s) => s.nomes))
    const antes = quem()
    acertarDatas(e, '2027-01-01', () => { e.pausas.push(pausa) })
    expect(dia(e, '2027-07-10')).toEqual(['Salão 09:30']); expect(quem()).toEqual(antes)
    acertarDatas(e, '2027-01-01', () => { e.pausas = [] })
    expect(dia(e, '2027-07-10')).toEqual(['Salão 09:30 14:30']); expect(quem()).toEqual(antes)
  })
  it('um horário novo a meio respeita a pausa', () => {
    const e = criar(com({ pausas: [pausa], regras: [] }), '2027-07')
    mudarSaida(e, { agora: R({ id: 'novo', dia: 6, horas: ['09:30', '15:00'], locais: ['Salão'] }), de: { locais: [], horas: [] } }, { desde: '2027-01-01' })
    expect(dia(e, '2027-07-10')).toEqual(['Salão 09:30'])
  })
})

describe('o horário de outro ano', () => {
  const ano = () => { const e = com({ reunioes: [{ id: 'm', tipo: 'meio', dia: 3, hora: '20:00', local: 'Salão' }, { id: 's', tipo: 'fim', dia: 6, hora: '19:30', local: 'Salão' }] })
    trocarNoTempo(e.reunioes, 's', { ...e.reunioes[1], dia: 0 as const, hora: '10:00' }, { desde: '2027-01-01' }, novoId); return e }
  it('deixa-se pronto agora e só muda a 1 de janeiro', () => {
    const e = criar(ano(), '2026-12', '2027-01'), dez = structuredClone(e.meses['2026-12'])
    mudarSaida(e, { regra: 'dom', de: { locais: [], horas: [] } }, { desde: '2027-01-01' })
    expect(e.meses['2026-12']).toEqual(dez); expect(e.meses['2027-01'].dias.some((d) => new Date(`${d.data}T12:00`).getDay() === 0)).toBe(false)
    expect(e.reunioes.filter((r) => r.tipo === 'fim').map((r) => [r.dia, r.hora, r.de, r.ate])).toEqual([[6, '19:30', undefined, '2026-12-31'], [0, '10:00', '2027-01-01', undefined]])
  })
  it('as casas passam de domingo para sábado de manhã, e a tarde fica no salão', () => {
    const e = com({ regras: [R({ id: 'sab', dia: 6, horas: ['09:30', '14:30'], locais: ['Salão'] }), R({ id: 'dom', dia: 0, horas: ['09:30'], locais: ['Casa A', 'Casa B'] })] }), p = { desde: '2027-01-01' }
    mudarSaida(e, { regra: 'dom', de: { locais: [], horas: [] } }, p)
    mudarSaida(e, { regra: 'sab', agora: R({ id: 'sab', dia: 6, horas: ['14:30'], locais: ['Salão'] }), de: { locais: [0], horas: [1] } }, p)
    mudarSaida(e, { agora: R({ id: 'novo', dia: 6, horas: ['09:30'], locais: ['Casa A', 'Casa B'] }), de: { locais: [], horas: [] } }, p)
    criar(e, '2027-02'); expect(dia(e, '2027-02-06')).toEqual(['Casa A+Casa B 09:30', 'Salão 14:30'])
  })
  it('a escala segue as reuniões', () => {
    const e = ano(), s = { id: 'x', nome: 'Som', lugares: [''], dias: [4 as const], reunioes: true, feita: {} }
    expect(datasDaEscala(e, s, '2026-12').slice(0, 3)).toEqual(['2026-12-02', '2026-12-05', '2026-12-09']); expect(datasDaEscala(e, s, '2027-01').slice(0, 3)).toEqual(['2027-01-03', '2027-01-06', '2027-01-10'])
  })
  it('o salão muda de sítio e leva as reuniões e os feriados', () => {
    const e = ano(); mudarLocal(e, 'Salão', 'Salão novo', { desde: '2027-06-01' })
    expect(dia(e, '2027-05-27')).toEqual(['Salão 09:30 15:00']); expect(dia(e, '2027-06-10')).toEqual(['Salão novo 09:30 15:00'])
    expect(e.reunioes.filter((r) => !r.ate).map((r) => r.local)).toEqual(['Salão novo', 'Salão novo'])
  })
})

describe('uma coisa influencia as outras', () => {
  it('avisa quando uma saída calha em cima da reunião, e deixa de avisar se a reunião mudar', () => {
    const e = criar(com({ reunioes: [{ id: 'f', tipo: 'fim', dia: 0, hora: '10:00', local: 'Salão', de: '2027-01-01' }] }), '2026-12', '2027-04')
    const deles = (k: string) => verificar(e, k, '2026-12-01').filter((a) => a.curto === 'Há reunião às 10:00').map((a) => e.meses[k].dias.find((d) => d.id === a.diaId)!.data)
    expect(deles('2026-12')).toEqual([]); expect(deles('2027-04')).toContain('2027-04-25')
    expect(reuniaoNaSaida(e, e.regras[0], '2026-12-01', '2026-12-31')).toBeUndefined(); expect(reuniaoNaSaida(e, e.regras[0], '2027-01-01', '2027-12-31')?.hora).toBe('10:00')
    expect(reuniaoNaSaida(e, { ...e.regras[0], ate: '2026-12-31' }, '2026-12-01', '2027-12-31')).toBeUndefined()
    e.reunioes[0].hora = '17:00'; expect(deles('2027-04')).toEqual([])
  })
  it('quem está no testemunho público a essa hora não é escolhido, e o turno diz quem dirige', () => {
    const turno = { id: 't', data: '2026-12-12', de: '10:00', ate: '12:00', local: '', nomes: NOMES.slice(1).map((d) => ({ d })) }
    const e = criar(com({ turnos: [turno] }), '2026-12'), s = e.meses['2026-12'].dias.find((d) => d.data === '2026-12-12')!.saidas
    expect(s[0].nomes[0].d).toBe('Abel'); expect(s[1].nomes[0].d).not.toBe('Abel')
    expect([dirigeEntre(e, 'Abel', '2026-12-12', '10:00', '12:00')?.hora, dirigeEntre(e, 'Abel', '2026-12-12', '12:00', '13:00')]).toEqual(['09:30', undefined])
    s[0].nomes[0] = { d: 'Caio' }
    expect(verificar(e, '2026-12', '2026-12-01').find((a) => a.saidaId === s[0].id)).toMatchObject({ nivel: 'erro', curto: 'Está no testemunho público' })
  })
  it('mudar só o nome de um local muda em todo o lado e guarda o mapa, as fotografias e os grupos', () => {
    const e = criar(com({ locais: [{ id: 'l', nome: 'Casa Abel', mapa: 'https://x.pt/1', fotos: ['f'] }, { id: 's', nome: 'salão', mapa: 'https://x.pt/2' }], reunioes: [{ id: 'm', tipo: 'meio', dia: 3, hora: '20:00', local: 'Salão' }] }), '2026-12')
    const quem = e.meses['2026-12'].dias.map((d) => d.saidas.map((s) => s.nomes))
    mudarNomeDoLocal(e, 'Casa Abel', 'Casa dos Abel', '2026-12-10'); mudarNomeDoLocal(e, 'Salão', 'Salão do Reino', '2026-12-10')
    expect(e.locais.map((l) => [l.nome, l.mapa, l.fotos])).toEqual([['Casa dos Abel', 'https://x.pt/1', ['f']], ['Salão do Reino', 'https://x.pt/2', undefined]])
    expect([dia(e, '2026-12-06'), dia(e, '2026-12-13'), dia(e, '2027-12-01')]).toEqual([['Casa Abel+Casa Bento 09:30'], ['Casa dos Abel+Casa Bento 09:30'], ['Salão do Reino 09:30']])
    expect([gruposDoLocal(e, 'Casa dos Abel', '2026-12-10'), e.reunioes[0].local, e.meses['2026-12'].dias.map((d) => d.saidas.map((s) => s.nomes))]).toEqual([['g1', 'g2'], 'Salão do Reino', quem])
  })
  it('a pessoa muda de grupo, fica fora ou deixa de dirigir, e o programa já feito dá por isso', () => {
    const e = criar(com({ opcoes: { descanso: 0 } }), '2026-12'), d = e.meses['2026-12'].dias.find((x) => x.data === '2026-12-13')!, p = e.pessoas.find((x) => x.id === d.saidas[0].nomes[0].d)!
    const aviso = () => verificar(e, '2026-12', '2026-12-01').filter((a) => a.diaId === d.id && a.indice === 0).map((a) => a.nivel)
    expect(aviso()).toEqual([])
    p.grupo = 'g3'; expect(aviso()).toEqual(['atencao'])
    p.ausencias = [{ id: 'a', de: '2026-12-12', ate: '2026-12-14' }]; expect(aviso()).toContain('erro')
  })
})

describe('o que vem de fora', () => {
  it('tudo isto sobrevive a uma cópia', () => {
    const e = com({ locais: [{ id: 'l', nome: 'Salão', mapa: 'https://maps.app.goo.gl/x' }], pausas: [{ id: 'p', dia: 6, parte: 'tardes', de: '2027-07-01', ate: '2027-08-31' }], reunioes: [{ id: 'm', tipo: 'meio', dia: 3, hora: '20:00', local: 'Salão' }] })
    const l = lerEstado(JSON.parse(JSON.stringify(e)))
    for (const k of ['feriados', 'locais', 'pausas', 'reunioes', 'regras'] as const) expect(JSON.parse(JSON.stringify(l[k]))).toEqual(JSON.parse(JSON.stringify(e[k])))
  })
  it('um mapa que não seja https não entra', () => {
    const foto = 'data:image/jpeg;base64,/9j/4AAQ', grande = `data:image/jpeg;base64,${'A'.repeat(110_000)}`
    expect(lerLocal({ id: 'l', nome: 'Casa', fotos: [foto, 'data:text/html;base64,PGI+', 'https://x.pt/a.jpg', grande, 3, foto, foto, foto] })!.fotos).toEqual([foto, foto, foto])
    expect(lerLocal({ id: 'l', nome: 'Casa', fotos: [] })).not.toHaveProperty('fotos')
    for (const m of ['javascript:alert(1)', 'http://x.pt', 'casa do lado', '']) expect(lerLocal({ id: 'l', nome: 'Casa', mapa: m })!.mapa).toBeUndefined()
    expect(lerPausa({ dia: 6, parte: 'tardes', de: '2027-08-01', ate: '2027-07-01' })).toBeUndefined()
    expect(lerRegra({ dia: 0, locais: ['A', 'B'], grupos: [['g1', 3, 'g1']] }).grupos).toEqual([['g1'], []])
  })
  it('atualizar o mês pelo horário mete os feriados e as pausas', () => {
    const e = com({ meses: { '2026-12': gerarMes('2026-12', com().regras) } })
    expect(regerarMes(e.meses['2026-12'], e.regras, e).dias.some((d) => d.data === '2026-12-08')).toBe(true)
  })
})
