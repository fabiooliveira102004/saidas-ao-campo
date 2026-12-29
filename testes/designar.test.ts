import { describe, expect, it } from 'vitest'
import { estadoVazio } from '../src/dados/inicial'
import { lerAceite } from '../src/dados/leitores'
import { lerManual, porManual } from '../src/dados/manual'
import { contexto, deixarDeFazer, largarPropostos, possiveis, propor, porSuplentes, razoes, verificarReuniao } from '../src/dados/designar'
import { costumaFazer, DA_CONGREGACAO, podeFazer, porFaz } from '../src/dados/papeis'
import { juntarPessoas, novaPessoa, tirarPessoa } from '../src/dados/pessoas'
import { acertarVisita, apagarReuniao, contasDe, encontroDe, encontroNovo, estadoDaSemana, juntarParte, postosDe, quandoReune, recusasDe, respostaEm } from '../src/dados/reunioes'
import { aplicar, juntar } from '../src/dados/registos'
import type { Encontro, Estado, Pessoa } from '../src/dados/tipos'

const SEGUNDA = '2027-01-04'
const P = (id: string, cargos: string[] = [], mais: Partial<Pessoa> = {}) => novaPessoa(id, { id, cargos, ...mais })
/** Quem está marcado para o som, o palco, os microfones e a porta. */
const POSTOS: Record<string, string[]> = { som: ['irmao0', 'irmao1', 'irmao2', 'irmao3'], palco: ['irmao2', 'irmao3', 'irmao4'], microfones: ['irmao4', 'irmao5', 'irmao6', 'irmao7'], indicador: ['servo0', 'irmao0', 'irmao5', 'irmao6'] }
/** Seis anciãos, seis servos, oito irmãos e oito irmãs. Os que vierem a mais não têm mais cargos. */
function congregacao(anciaos = 6, irmaos = 8): Estado {
  const e = estadoVazio()
  e.pessoas = [
    ...Array.from({ length: anciaos }, (_, i) => P(`anciao${i}`, ['anciao'])), ...Array.from({ length: 6 }, (_, i) => P(`servo${i}`, ['servo'])),
    ...Array.from({ length: irmaos }, (_, i) => P(`irmao${i}`, ['publicador'], { sexo: 'h' })), ...Array.from({ length: 8 }, (_, i) => P(`irma${i}`, ['publicador'], { sexo: 'm' })),
  ]
  for (const [cargo, l] of Object.entries(POSTOS)) for (const p of e.pessoas) if (l.includes(p.id)) p.cargos.push(cargo)
  e.reunioes = [{ id: 'm', tipo: 'meio', dia: 3, hora: '20:00', local: 'Salão' }, { id: 'f', tipo: 'fim', dia: 0, hora: '10:00', local: 'Salão' }]
  return e
}
const semanaMais = (n: number) => new Date(Date.UTC(2027, 0, 4 + n * 7)).toISOString().slice(0, 10)
const feito = (e: Estado, semana = SEGUNDA, tipo: 'meio' | 'fim' = 'meio') => { const { encontro } = propor(e, encontroNovo(e, semana, tipo)); e.encontros.push(encontro); return encontro }
const quem = (x: Encontro, papel: string) => x.partes.find((p) => p.papel === papel)?.quem.d
const publicar = (e: Estado, x: Encontro) => { const q = quandoReune(e, x.semana, x.tipo)!; x.publicado = { quando: '2027-01-01T10:00:00Z', ...q }; porSuplentes(e, x) }

describe('quem pode fazer cada parte', () => {
  it('vem do cargo, e a ficha pode dizer outra coisa', () => {
    const anciao = P('a', ['anciao']), servo = P('b', ['servo']), irmao = P('c', [], { sexo: 'h' }), irma = P('d', [], { sexo: 'm' }), semSaber = P('e')
    expect(['presidente-meio', 'estudo', 'tesouros', 'leitura'].map((v) => [anciao, servo, irmao, irma].map((p) => podeFazer(p, v)))).toEqual([[true, false, false, false], [true, false, false, false], [true, true, false, false], [false, false, true, false]])
    expect(['oracao-inicial', 'oracao-final', 'vida', 'leitor-estudo', 'demonstracao', 'discurso-ministerio'].map((v) => [anciao, servo, irmao, irma].map((p) => podeFazer(p, v)))).toEqual([[true, false, false, false], [true, false, false, false], [true, false, false, false], [true, true, false, false], [false, false, false, true], [false, false, true, false]])
    expect(podeFazer(irma, 'demonstracao')).toBe(true)
    expect(podeFazer(semSaber, 'demonstracao')).toBe(false)
    porFaz(servo, 'presidente-meio', true); expect(podeFazer(servo, 'presidente-meio')).toBe(true); expect(costumaFazer(servo, 'presidente-meio')).toBe(false)
    porFaz(servo, 'presidente-meio', false); expect(servo.faz).toBeUndefined()
  })
  it('a ficha de cada um mostra só as partes que o cargo dá', () => {
    const de = (p: ReturnType<typeof P>) => DA_CONGREGACAO.filter((x) => podeFazer(p, x.v)).map((x) => x.v)
    expect(de(P('a', ['nao-batizado'], { sexo: 'h' }))).toEqual(['leitura', 'discurso-ministerio'])
    expect(de(P('b', ['publicador', 'indicador'], { sexo: 'h' }))).toEqual(['leitura', 'discurso-ministerio', 'indicador'])
    expect(de(P('c', ['publicador'], { sexo: 'm' }))).toEqual(['demonstracao'])
    expect(de(P('d', ['servo']))).toEqual(['tesouros', 'perolas', 'debate', 'leitor-estudo', 'discurso-publico', 'leitor-sentinela'])
    expect(de(P('e', ['anciao']))).not.toContain('leitura')
    expect(de(P('f', ['publicador']))).toEqual([])
  })
  it('A Sentinela é de quem tem essa responsabilidade, se houver', () => {
    const e = congregacao(); e.pessoas[2].cargos.push('sentinela')
    for (let i = 0; i < 4; i++) expect(quem(feito(e, semanaMais(i), 'fim'), 'sentinela')).toBe('anciao2')
  })
})

describe('a proposta', () => {
  it('ninguém fica à porta e no auditório ao mesmo tempo, mesmo que falte gente', () => {
    const e = congregacao(); for (const p of e.pessoas) if (!['servo0', 'irmao0'].includes(p.id)) p.cargos = p.cargos.filter((c) => c !== 'indicador')
    e.indicadores = ['Entrada', 'Auditório', 'Rés-do-chão', 'Zoom'].map((nome, ordem) => ({ id: nome, nome, ordem }))
    const x = feito(e), sao = x.partes.filter((p) => p.papel === 'indicador').map((p) => p.quem.d)
    expect(sao).toHaveLength(4)
    expect(sao.filter(Boolean).sort()).toEqual(['irmao0', 'servo0'])
  })
  it('em nenhuma reunião alguém fica com duas responsabilidades, nem com as orações nem à porta', () => {
    const e = congregacao()
    for (let i = 0; i < 12; i++) for (const tipo of ['meio', 'fim'] as const) {
      const l = postosDe(feito(e, semanaMais(i), tipo)).flatMap((p) => p.nome.d ?? [])
      expect(new Set(l).size).toBe(l.length)
    }
  })
  it('se faltar gente o lugar fica vazio, e lê-se quem o podia fazer', () => {
    const e = congregacao(); e.pessoas = e.pessoas.filter((p) => !p.cargos.includes('anciao') || p.id === 'anciao0')
    const { encontro: x, faltam } = propor(e, encontroNovo(e, SEGUNDA, 'meio')), l = postosDe(x).filter((p) => p.nome.d === 'anciao0')
    expect(l).toHaveLength(1); expect(faltam.length).toBeGreaterThan(2)
    const p = possiveis(contexto(e, x), faltam[0].parte, faltam[0].lado).filter((q) => q.ocupado)
    expect(p.map((q) => q.pessoa.id)).toContain('anciao0'); expect(p[0].impedido).toMatch(/^Já tem .+ nesta reunião$/)
  })
  it('com poucos anciãos faltam as orações, e não quem preside nem quem dirige', () => {
    for (const n of [3, 4]) {
      const e = congregacao(n), { encontro: x, faltam } = propor(e, encontroNovo(e, SEGUNDA, 'meio'))
      expect([quem(x, 'presidente-meio'), quem(x, 'estudo'), quem(x, 'vida')].every(Boolean)).toBe(true)
      expect(faltam.map((p) => p.parte.papel).every((v) => v.startsWith('oracao-'))).toBe(true); expect(faltam).toHaveLength(5 - n)
    }
  })
  it('à mão pode dar-se uma segunda, e a app avisa uma vez só', () => {
    const e = congregacao(), x = feito(e), a = x.partes.find((p) => p.papel === 'presidente-meio')!, b = x.partes.find((p) => p.papel === 'oracao-final')!
    b.quem = { d: a.quem.d }
    expect(verificarReuniao(e, x)).toEqual([{ parte: b.id, lado: 0, nivel: 'atencao', texto: `${a.quem.d} tem duas responsabilidades nesta reunião, presidente e oração final` }])
    b.quem = { d: a.quem.d, a: 1 }; expect(verificarReuniao(e, x).map((y) => y.nivel)).toEqual(['erro'])
    expect(postosDe(propor(e, x).encontro).filter((p) => p.nome.d === a.quem.d)).toHaveLength(2)
  })
  it('preenche tudo, com o par certo nas demonstrações', () => {
    const e = congregacao(), { encontro: x, faltam } = propor(e, encontroNovo(e, SEGUNDA, 'meio'))
    expect(faltam).toEqual([])
    for (const p of x.partes.filter((p) => p.papel === 'demonstracao')) expect(p.quem.d!.startsWith('irma') && !p.quem.d!.startsWith('irmao')).toBe(p.com!.d!.startsWith('irma') && !p.com!.d!.startsWith('irmao'))
  })
  it('reparte ao longo das semanas', () => {
    const e = congregacao(), conta = new Map<string, number>()
    for (let i = 0; i < 12; i++) { const p = quem(feito(e, semanaMais(i)), 'presidente-meio')!; conta.set(p, (conta.get(p) ?? 0) + 1) }
    expect(conta.size).toBe(6)
    // Com seis anciãos para cinco lugares que só eles fazem, alguém pode ir uma vez a mais.
    expect(Math.max(...conta.values()) - Math.min(...conta.values())).toBeLessThanOrEqual(2)
  })
  it('não mexe no que foi posto à mão nem no que já foi aceite', () => {
    const e = congregacao(), x = encontroNovo(e, SEGUNDA, 'meio'); x.partes[0].quem = { d: 'anciao5' }
    const { encontro } = propor(e, x); expect(quem(encontro, 'presidente-meio')).toBe('anciao5')
    const t = encontro.partes.find((p) => p.papel === 'tesouros')!
    e.aceites = [{ id: 'a', encontro: encontro.id, parte: t.id, lado: 0, pessoa: t.quem.d!, pode: true }]
    largarPropostos(e, encontro)
    expect([quem(encontro, 'presidente-meio'), quem(encontro, 'tesouros'), quem(encontro, 'perolas')]).toEqual(['anciao5', t.quem.d, undefined])
  })
  it('respeita ausências, quem se pediu para evitar e as indicações dos anciãos', () => {
    const e = congregacao()
    e.pessoas.find((p) => p.id === 'anciao0')!.ausencias = [{ id: 'x', de: '2027-01-01', ate: '2027-01-20' }]
    e.limites = [{ id: '1', pessoa: 'anciao1', tipo: 'nada' }, { id: '2', pessoa: 'anciao2', tipo: 'papeis', papeis: ['presidente-meio'] }, { id: '3', pessoa: 'irma0', tipo: 'par', com: 'irma1' }, { id: '4', pessoa: 'servo1', tipo: 'nada', ate: '2026-12-31' }]
    const novo = encontroNovo(e, SEGUNDA, 'meio'); novo.evitar = ['anciao3']
    const { encontro } = propor(e, novo), todos = postosDe(encontro).map((p) => p.nome.d)
    for (const id of ['anciao0', 'anciao1', 'anciao3']) expect(todos).not.toContain(id)
    expect(['anciao4', 'anciao5']).toContain(quem(encontro, 'presidente-meio'))
    const d = encontro.partes.find((p) => p.papel === 'demonstracao')!
    d.quem = { d: 'irma1' }; d.com = {}
    const l = possiveis(contexto(e, encontro), d, 1)
    expect(l.find((p) => p.pessoa.id === 'irma0')!.impedido).toContain('anciãos')
    expect(l.find((p) => p.pessoa.id === 'irmao0')!.impedido).toBeTruthy()
  })
  it('troca alguém de lugar quando de outra maneira sobrava um', () => {
    const e = estadoVazio(); e.reunioes = congregacao().reunioes
    e.pessoas = [P('a', ['anciao']), P('s', ['servo'])]
    const x: Encontro = { id: `${SEGUNDA}-meio`, semana: SEGUNDA, tipo: 'meio', canticos: [], partes: [] }
    juntarParte(x, 'tesouros'); juntarParte(x, 'estudo').com = undefined
    x.partes[0].quem = { d: 'a', a: 1 }
    const { encontro, faltam } = propor(e, x)
    expect(faltam).toEqual([])
    expect([quem(encontro, 'tesouros'), quem(encontro, 'estudo')]).toEqual(['s', 'a'])
  })
  it('troca vários de seguida se for preciso, mas não mexe em quem já foi avisado', () => {
    const e = estadoVazio(); e.reunioes = congregacao().reunioes
    // O ancião só pode a oração se largar os Tesouros, e o servo só os Tesouros se largar a leitura do estudo.
    e.pessoas = [P('a', ['anciao'], { faz: { 'leitor-estudo': false } }), P('s', ['servo']), P('i', ['publicador'], { sexo: 'h', faz: { 'leitor-estudo': true } })]
    const x: Encontro = { id: `${SEGUNDA}-meio`, semana: SEGUNDA, tipo: 'meio', canticos: [], partes: [] }
    juntarParte(x, 'tesouros').quem = { d: 'a', a: 1 }; const estudo = juntarParte(x, 'estudo'); estudo.quem = { t: 'Visita' }; estudo.com = { d: 's', a: 1 }; juntarParte(x, 'oracao-final')
    const nomes = (y: Encontro) => [quem(y, 'tesouros'), y.partes.find((p) => p.papel === 'estudo')!.com!.d, quem(y, 'oracao-final')]
    expect(nomes(propor(e, x).encontro)).toEqual(['s', 'i', 'a'])
    x.publicado = { quando: '2027-01-01T10:00:00Z', ...quandoReune(e, SEGUNDA, 'meio')! }
    expect(nomes(propor(e, x).encontro)).toEqual(['a', 's', undefined])
  })
  it('a equipa é a mesma nas duas reuniões, e quem preside não faz a oração', () => {
    const e = congregacao(), meio = feito(e), fim = feito(e, SEGUNDA, 'fim')
    const sem = new Set(postosDe(fim).filter((p) => !['audio', 'video', 'palco', 'microfone', 'indicador'].includes(p.parte.papel)).map((p) => p.nome.d))
    for (const papel of ['audio', 'video', 'palco']) if (!sem.has(quem(meio, papel))) expect(quem(fim, papel)).toBe(quem(meio, papel))
    expect(quem(fim, 'oracao-inicial')).not.toBe(quem(fim, 'presidente-fim'))
    expect(quem(fim, 'discurso-publico')).toBeUndefined()
  })
  it('explica cada nome', () => {
    const e = congregacao(); feito(e); const x = feito(e, semanaMais(1)), p = x.partes[0], c = contexto(e, x), eu = possiveis(c, p, 0).find((y) => y.pessoa.id === p.quem.d)!
    // Com uma semana de registos não se pode dizer que ninguém fez nada em seis meses.
    expect(razoes(c, eu, p, 0)[0]).toBe('Sem registo de já ter feito esta parte'); expect(razoes(c, eu, p, 0)[1]).toMatch(/registadas?$/)
    feito(e, semanaMais(-20)); const d = contexto(e, x), ele = possiveis(d, p, 0).find((y) => y.pessoa.id === p.quem.d)!
    expect(razoes(d, ele, p, 0).join(' ')).toMatch(/seis meses/)
  })
  it('outra proposta dá nomes diferentes', () => {
    const e = congregacao(), x = encontroNovo(e, SEGUNDA, 'meio'), nomes = (s: number) => postosDe(propor(e, x, s).encontro).map((p) => p.nome.d).join()
    expect(new Set([0, 1, 2, 3].map(nomes)).size).toBeGreaterThan(2)
  })
})

describe('o que mais conta na escolha', () => {
  it('o som, o palco, os microfones e a porta são só de quem tem esse cargo', () => {
    const e = congregacao(), cargo: Record<string, string> = { audio: 'som', video: 'som', palco: 'palco', microfone: 'microfones', indicador: 'indicador' }
    for (let i = 0; i < 6; i++) for (const p of feito(e, semanaMais(i)).partes) if (cargo[p.papel]) expect(POSTOS[cargo[p.papel]]).toContain(p.quem.d)
    for (const p of e.pessoas) p.cargos = p.cargos.filter((c) => c !== 'som')
    const x = propor(e, encontroNovo(e, semanaMais(7), 'meio')).encontro
    expect([quem(x, 'audio'), quem(x, 'video')]).toEqual([undefined, undefined])
  })
  it('as demonstrações são das irmãs, e um irmão só entra à mão', () => {
    const e = congregacao(6, 12), x = encontroNovo(e, SEGUNDA, 'meio'), d = x.partes.find((p) => p.papel === 'demonstracao')!
    for (let i = 0; i < 6; i++) for (const p of feito(e, semanaMais(i)).partes.filter((y) => y.papel === 'demonstracao')) expect([p.quem.d, p.com!.d].every((id) => id!.startsWith('irma') && !id!.startsWith('irmao'))).toBe(true)
    d.quem = { d: 'irmao1' }
    const feita = propor(e, x).encontro.partes.find((p) => p.id === d.id)!
    expect(feita.quem.d).toBe('irmao1'); expect(feita.com!.d).toMatch(/^irmao/)
    expect(verificarReuniao(e, { ...x, partes: [feita] })).toEqual([])
  })
  it('o leitor do estudo bíblico é um servo, e só um ancião quando nenhum servo pode', () => {
    const e = congregacao(10), leitor = (x: Encontro) => x.partes.find((p) => p.papel === 'estudo')!.com!.d
    for (let i = 0; i < 10; i++) expect(leitor(feito(e, semanaMais(i)))).toMatch(/^servo/)
    const x = encontroNovo(e, semanaMais(11), 'meio'), p = x.partes.find((y) => y.papel === 'estudo')!, c = contexto(e, x), l = possiveis(c, p, 1)
    expect(razoes(c, l[0], p, 1)).toContain('É servo ministerial, e nesta leitura vão eles primeiro')
    for (const q of e.pessoas) if (q.cargos.includes('servo')) q.ausencias = [{ id: 'z', de: '2027-03-22', ate: '2027-03-28' }]
    expect(leitor(propor(e, x).encontro)).toMatch(/^anciao/)
  })
  it('quem deixa de fazer designações sai do que está por vir, e entra outro', () => {
    const e = congregacao(), antes = feito(e, semanaMais(-2)), x = feito(e), id = quem(x, 'presidente-meio')!; publicar(e, x)
    antes.partes[0].quem = { d: id }
    deixarDeFazer(e, id, '2027-01-02', () => 'novo')
    expect(e.limites).toEqual([{ id: 'novo', pessoa: id, tipo: 'nada' }])
    expect(postosDe(x).map((p) => p.nome.d)).not.toContain(id); expect(quem(x, 'presidente-meio')).toMatch(/^anciao/)
    expect(JSON.stringify(x.partes.map((p) => p.suplentes))).not.toContain(`"${id}"`)
    expect(antes.partes[0].quem.d).toBe(id)
  })
  it('se a ficha mudou e a app é que o tinha posto, avisa', () => {
    const e = congregacao(), x = feito(e), p = x.partes.find((y) => y.papel === 'audio')!
    e.pessoas.find((y) => y.id === p.quem.d)!.cargos = ['publicador']
    expect(verificarReuniao(e, x).map((a) => a.nivel)).toEqual(['atencao'])
    p.quem = { d: p.quem.d }; expect(verificarReuniao(e, x)).toEqual([])
  })
  it('quem dirige uma saída nessa semana fica para depois, e lê-se porquê', () => {
    const e = congregacao(), x = encontroNovo(e, SEGUNDA, 'meio'), id = quem(propor(e, x).encontro, 'tesouros')!
    e.meses['2027-01'] = { chave: '2027-01', dias: [{ id: 'd', data: '2027-01-09', locais: ['Salão'], saidas: [{ id: 's', hora: '09:30', nomes: [{ d: id }] }] }] }
    expect(quem(propor(e, x).encontro, 'tesouros')).not.toBe(id)
    const p = possiveis(contexto(e, x), x.partes.find((q) => q.papel === 'tesouros')!, 0).find((q) => q.pessoa.id === id)!
    expect(p.impedido).toBeUndefined(); expect(p.reparo).toBe('Dirige a saída de sábado nesta semana')
  })
  it('no fim de semana, o leitor não é alguém da equipa se houver outro', () => {
    const e = congregacao(), meio = feito(e), x = feito(e, SEGUNDA, 'fim'), equipa = meio.partes.filter((p) => ['audio', 'video', 'palco', 'microfone', 'indicador'].includes(p.papel)).map((p) => p.quem.d)
    expect(equipa).not.toContain(x.partes.find((p) => p.papel === 'sentinela')!.com!.d)
  })
})

describe('publicar, aceitar e recusar', () => {
  it('fica a lista de quem entra, sem ninguém que já lá esteja nem que não possa', () => {
    const e = congregacao(9); e.limites = [{ id: '1', pessoa: 'anciao5', tipo: 'nada' }]
    const x = feito(e); publicar(e, x)
    const estudo = x.partes.find((p) => p.papel === 'estudo')!, lá = new Set(postosDe(x).map((p) => p.nome.d))
    expect(estudo.suplentes![0].length).toBeGreaterThan(0)
    for (const id of estudo.suplentes![0]) { expect(lá.has(id)).toBe(false); expect(id).toMatch(/^anciao[0-46-8]$/) }
  })
  it('a resposta só vale para o dia em que foi dada', () => {
    const e = congregacao(), x = feito(e), p = x.partes[0], id = p.quem.d!
    expect(respostaEm(e.aceites, x, p.id, 0, id)).toBeUndefined()
    publicar(e, x); expect(respostaEm(e.aceites, x, p.id, 0, id)).toBe('espera')
    e.aceites = [{ id: 'a', encontro: x.id, parte: p.id, lado: 0, pessoa: id, pode: true, data: x.publicado!.data }]
    expect(respostaEm(e.aceites, x, p.id, 0, id)).toBe('aceitou')
    expect(contasDe(e, x).aceites).toBe(1)
    x.publicado!.data = '2027-01-07'; expect(respostaEm(e.aceites, x, p.id, 0, id)).toBe('espera')
  })
  it('quem recusou não volta a ser proposto nesta reunião', () => {
    const e = congregacao(), x = feito(e), p = x.partes[0], id = p.quem.d!; publicar(e, x)
    e.aceites = [{ id: 'a', encontro: x.id, parte: p.id, lado: 0, pessoa: id, pode: false, data: x.publicado!.data }]
    p.quem = {}
    expect(recusasDe(e.aceites, x)).toHaveLength(1)
    const novo = propor(e, x).encontro
    expect(quem(novo, 'presidente-meio')).toBeTruthy()
    expect(postosDe(novo).map((y) => y.nome.d)).not.toContain(id)
  })
  it('avisa do que falta e do que ficou mal', () => {
    const e = congregacao(), x = feito(e), id = x.partes[0].quem.d!
    expect(verificarReuniao(e, x)).toEqual([])
    e.pessoas.find((p) => p.id === id)!.ausencias = [{ id: 'x', de: '2027-01-06', ate: '2027-01-06' }]; x.partes[2].quem = {}
    expect(verificarReuniao(e, x).map((a) => a.nivel)).toEqual(['erro', 'falta'])
  })
})

describe('uma pessoa que sai ou que estava repetida', () => {
  it('não deixa rasto nas indicações nem nas respostas', () => {
    const e = congregacao(), x = feito(e), id = x.partes[0].quem.d!; publicar(e, x)
    e.limites = [{ id: '1', pessoa: id, tipo: 'nada' }, { id: '2', pessoa: 'irma0', tipo: 'par', com: id }, { id: '3', pessoa: 'irma0', tipo: 'nota', nota: 'x' }]
    e.aceites = [{ id: 'a', encontro: x.id, parte: x.partes[0].id, lado: 0, pessoa: id, pode: true }]
    tirarPessoa(e, id, '2026-12-24')
    expect(e.limites.map((l) => l.id)).toEqual(['3']); expect(e.aceites).toEqual([]); expect(x.partes[0].quem).toEqual({})
    expect(JSON.stringify(e.encontros)).not.toContain(`"${id}"`)
  })
  it('passa tudo para a ficha que fica', () => {
    const e = congregacao(), x = feito(e), id = x.partes[0].quem.d!
    e.pessoas.push(P('novo')); e.limites = [{ id: '1', pessoa: id, tipo: 'nada' }]
    juntarPessoas(e, 'novo', id)
    expect(x.partes[0].quem.d).toBe('novo'); expect(e.limites[0].pessoa).toBe('novo'); expect(e.pessoas.find((p) => p.id === 'novo')!.cargos).toContain('anciao')
  })
})

describe('os anciãos ficam para o que só eles fazem', () => {
  it('as demonstrações e a leitura são sempre de quem não é ancião nem servo', () => {
    const e = congregacao()
    for (let i = 0; i < 8; i++) for (const { nome } of postosDe(feito(e, semanaMais(i))).filter((p) => ['demonstracao', 'leitura'].includes(p.parte.papel))) expect(nome.d).toMatch(/^irma/)
  })
  it('se a ficha diz que um ancião costuma ler no estudo, conta como os servos', () => {
    const e = congregacao(), x = encontroNovo(e, SEGUNDA, 'meio'), p = x.partes.find((y) => y.papel === 'estudo')!, custo = () => possiveis(contexto(e, x), p, 1).find((y) => y.pessoa.id === 'anciao0')!.custo, antes = custo()
    e.pessoas[0].faz = { 'leitor-estudo': true }; expect(custo()).toBeLessThan(antes - 1000)
  })
})

describe('o texto do manual', () => {
  const TEXTO = `4-10 de janeiro
GÉNESIS 1-2
Cântico 11 e oração | Palavras iniciais (1 min)
TESOUROS DA PALAVRA DE DEUS
1. “Um título inventado”
(10 min)
Um parágrafo qualquer.
Outro parágrafo.
2. Pérolas espirituais
(10 min)
3. Leitura da Bíblia
(4 min) Gén. 1:1-15 (th lição 5)
EMPENHE-SE NO MINISTÉRIO
4. Iniciar conversas
(3 min) DE CASA EM CASA. Alguma coisa.
5. Discurso
(5 min) Um tema.
VIVER COMO CRISTÃOS
Cântico 22
6. Um assunto (15 min) Consideração.
7. Estudo bíblico de congregação
(30 min) cap. 3
Palavras finais (3 min) | Cântico 33 e oração`
  it('dá as partes, os minutos e os cânticos', () => {
    const m = lerManual(TEXTO)!
    expect(m.leitura).toBe('Génesis 1-2'); expect(m.canticos).toEqual(['11', '22', '33'])
    expect(m.partes.map((p) => [p.papel, p.titulo, p.minutos])).toEqual([['tesouros', 'Um título inventado', 10], ['perolas', 'Pérolas espirituais', 10], ['leitura', 'Leitura da Bíblia', 4], ['demonstracao', 'Iniciar conversas', 3], ['discurso-ministerio', 'Discurso', 5], ['vida', 'Um assunto', 15], ['estudo', 'Estudo bíblico de congregação', 30]])
  })
  it('a nota fica legível', () => expect(lerManual(TEXTO)!.partes.map((p) => p.nota)).toEqual([undefined, undefined, 'Gén. 1:1-15, th lição 5', 'De casa em casa. Alguma coisa', 'Um tema', 'Consideração', 'cap. 3']))
  it('entra na reunião sem tirar quem já lá estava', () => {
    const e = congregacao(), x = feito(e), antes = { t: quem(x, 'tesouros'), e: quem(x, 'estudo') }
    porManual(x, lerManual(TEXTO)!)
    expect({ t: quem(x, 'tesouros'), e: quem(x, 'estudo') }).toEqual(antes)
    expect(x.partes.map((p) => p.papel).slice(0, 10)).toEqual(['presidente-meio', 'oracao-inicial', 'tesouros', 'perolas', 'leitura', 'demonstracao', 'discurso-ministerio', 'vida', 'estudo', 'oracao-final'])
    expect(lerManual('nada disto')).toBeUndefined()
  })
  it('dá à resposta o mesmo código que o servidor procura', () => {
    // Tem de bater certo com o `id` de `Designado` em Meu.Designacoes.cs. Senão a pessoa volta a ver por responder o que já disse.
    expect(lerAceite({ id: 'ao-acaso', encontro: '2027-01-04-meio', parte: 'p1', lado: 1, pessoa: 'ana', pode: true })?.id).toBe('2027-01-04-meio-p1-1-ana')
  })
})

describe('apagar uma reunião', () => {
  it('sai só essa, com as respostas dela, e a semana fica por fazer', () => {
    const e = congregacao(), meio = feito(e), fim = feito(e, SEGUNDA, 'fim')
    for (const x of [meio, fim]) { publicar(e, x); const p = postosDe(x).find((y) => y.nome.d)!; e.aceites.push(lerAceite({ id: `${x.id}-r`, encontro: x.id, parte: p.parte.id, lado: p.lado, pessoa: p.nome.d, pode: true })!) }
    expect(estadoDaSemana(e, SEGUNDA)).toBe('publicada')
    apagarReuniao(e, meio.id)
    expect([encontroDe(e, SEGUNDA, 'meio'), encontroDe(e, SEGUNDA, 'fim')?.id]).toEqual([undefined, fim.id])
    expect(e.aceites.map((a) => a.encontro)).toEqual([fim.id])
    expect(estadoDaSemana(e, SEGUNDA)).toBe('por fazer')
  })
  it('o discurso que já está combinado continua marcado', () => {
    const e = congregacao(), x = feito(e, SEGUNDA, 'fim')
    e.discursos.push({ id: SEGUNDA, quem: { t: 'Um irmão de fora' }, confirmado: true })
    apagarReuniao(e, x.id)
    expect(e.discursos).toHaveLength(1)
    expect(quem(encontroNovo(e, SEGUNDA, 'fim'), 'discurso')).toBeUndefined()
    expect(encontroNovo(e, SEGUNDA, 'fim').partes.find((p) => p.quem.t)?.quem.t).toBe('Um irmão de fora')
  })
})

describe('duas pessoas a propor a mesma reunião ao mesmo tempo', () => {
  /** Cada uma parte do mesmo e chega a uma proposta diferente. A segunda recebe a da primeira e devolve o que ficou. */
  const duas = (tipo: 'meio' | 'fim', i: number, j: number) => {
    const base = congregacao(), a = structuredClone(base), b = structuredClone(base)
    a.encontros.push(propor(a, encontroNovo(a, SEGUNDA, tipo), i).encontro); b.encontros.push(propor(b, encontroNovo(b, SEGUNDA, tipo), j).encontro)
    return { a, b, x: a.encontros[0], y: b.encontros[0], chave: `encontro/${a.encontros[0].id}` }
  }
  it('ninguém vê as partes a dobrar, e os dois aparelhos acabam iguais', () => {
    for (const tipo of ['meio', 'fim'] as const) for (let i = 0; i < 6; i++) {
      const { a, b, x, y, chave } = duas(tipo, i, i + 3), papeis = x.partes.map((p) => p.papel)
      expect(y.partes.map((p) => p.id)).toEqual(x.partes.map((p) => p.id))
      expect(new Set(x.partes.map((p) => p.id)).size).toBe(x.partes.length)
      const deB = aplicar(b, [{ chave, antes: undefined, agora: x }]), deA = aplicar(a, [{ chave, antes: x, agora: deB.encontros[0] }])
      expect(deB.encontros).toHaveLength(1)
      expect(deB.encontros[0].partes.map((p) => p.papel)).toEqual(papeis)
      expect(deA.encontros).toEqual(deB.encontros)
      const quem = postosDe(deB.encontros[0]).flatMap((p) => p.nome.d ?? [])
      expect(new Set(quem).size).toBe(quem.length)
    }
  })
  it('a que já foi publicada não muda por causa de uma proposta feita ao mesmo tempo', () => {
    const { a, b, x, chave } = duas('meio', 0, 4)
    publicar(a, x)
    const nomes = (e: Encontro) => postosDe(e).map((p) => p.nome.d), certo = nomes(x), r = aplicar(b, [{ chave, antes: undefined, agora: x }]).encontros[0]
    expect(r.publicado).toEqual(x.publicado)
    expect(nomes(r)).toEqual(certo)
  })
  it('de uma proposta só vem o que falta na outra, e não para quem já tem um lugar', () => {
    const { b, x, y, chave } = duas('meio', 0, 0), vaga = y.partes.find((p) => p.papel === 'tesouros')!, outra = y.partes.find((p) => p.papel === 'perolas')!
    const eu = vaga.quem.d!; vaga.quem = {}; outra.quem = { d: eu }
    expect(quem(aplicar(b, [{ chave, antes: undefined, agora: x }]).encontros[0], 'tesouros')).toBeUndefined()
    outra.quem = { t: 'Alguém de fora' }
    const r = aplicar(b, [{ chave, antes: undefined, agora: x }]).encontros[0]
    expect(quem(r, 'tesouros')).toBe(eu)
    expect(r.partes.find((p) => p.papel === 'perolas')!.quem).toEqual({ t: 'Alguém de fora' })
  })
  it('na visita também não ficam a dobrar', () => {
    const e = congregacao(); e.eventos = [{ id: 'v', nome: 'Visita', tipo: 'visita', de: '2027-01-05', ate: '2027-01-10', semSaida: false }]
    const um = () => { const x = encontroNovo({ ...e, eventos: [] }, SEGUNDA, 'fim'); acertarVisita(x); return x }
    expect(um()).toEqual(um())
    expect(encontroNovo(e, SEGUNDA, 'meio')).toEqual(encontroNovo(e, SEGUNDA, 'meio'))
  })
  it('um nome escolhido à mão não passa a parecer escolhido pela app', () => {
    expect(juntar({}, { d: 'x' }, { d: 'y', a: 1 })).toEqual({ d: 'x' })
    expect(juntar(undefined, { t: 'Zé de fora' }, { d: 'y', a: 1 })).toEqual({ t: 'Zé de fora' })
    expect(juntar(undefined, {}, { d: 'y', a: 1 })).toEqual({ d: 'y', a: 1 })
    expect(juntar({ d: 'x' }, {}, { d: 'y' })).toEqual({})
  })
})
