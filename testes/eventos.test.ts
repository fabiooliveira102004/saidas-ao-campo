import { describe, expect, it, vi } from 'vitest'
import { criarMes, gerarMes, mesDe, regerarMes, semRepetir } from '../src/dados/calendario'
import { datasDaEscala } from '../src/dados/escalas'
import { aPreparar, daqui, dizerQuando, eventoNovo, eventosDoMes, linhaDoEvento, mudarEvento, mudarInicio, oQueFaz, oQueMuda, paraAFolha } from '../src/dados/eventos'
import { distribuir, verificar } from '../src/dados/distribuir'
import { reuniaoEmCima, reunioesEm } from '../src/dados/horario'
import { estadoVazio, lerEstado } from '../src/dados/inicial'
import { FOLHA_PADRAO, lerEvento } from '../src/dados/leitores'
import { novaPessoa } from '../src/dados/pessoas'
import { diferencas, publicar, situacao } from '../src/dados/publicar'
import { aplicar, registos } from '../src/dados/registos'
import { dataParaVisita } from '../src/dados/servico'
import type { Estado, Evento, Regra } from '../src/dados/tipos'
import { mudarSaida, tudoIgual } from '../src/dados/mudancas'
import { compor } from '../src/folha/compor'
import { escreverExcel, lerLivro } from '../src/folha/excel'
import { textoGrupo } from '../src/folha/exportar'
import { lerPrograma } from '../src/folha/lerAntigo'

// As letras medem-se com o navegador, que aqui não há.
vi.mock('../src/folha/letras', () => ({ medidor: () => (t: string, tam: number) => t.length * tam * 0.5, familia: () => '', bytesLetras: async () => ({}) }))

const HOJE = '2026-12-11'
const R = (r: Partial<Regra>): Regra => ({ id: 'r', dia: 6, horas: ['09:30'], locais: ['Salão'], ocorrencias: [], meses: [], ativa: true, ...r })
const com = (x: Partial<Estado> = {}): Estado => ({
  ...estadoVazio(), pessoas: ['Abel', 'Bento', 'Caio', 'Dinis'].map((n) => novaPessoa(n, { id: n })),
  regras: [R({ id: 'ter', dia: 2, horas: ['15:00'] }), R({ id: 'casas', locais: ['Casa A', 'Casa B'] }), R({ id: 'tarde', horas: ['14:30'] })],
  reunioes: [{ id: 'm', tipo: 'meio', dia: 3, hora: '20:00', local: 'Salão' }, { id: 'f', tipo: 'fim', dia: 0, hora: '10:00', local: 'Salão' }], ...x,
})
const criar = (e: Estado, ...c: string[]) => { for (const k of c) { e.meses[k] = mesDe(e, k); e.meses[k] = distribuir(e, k).mes } return e }
const evento = (x: Partial<Evento> = {}): Evento => ({ id: 'a', tipo: 'assembleia', nome: 'Assembleia de circuito', de: '2027-02-14', ate: '2027-02-14', semSaida: true, reunioes: { meio: 'nao', fim: 'nao' }, ...x })
const dia = (e: Estado, d: string) => e.meses[d.slice(0, 7)].dias.filter((x) => x.data === d)
const nomes = (e: Estado, d: string) => dia(e, d).flatMap((x) => x.saidas.flatMap((s) => s.nomes.map((n) => n.d)))

describe('um evento tira as saídas', () => {
  it('num dia em que havia, cada saída fica a dizer porquê e quem lá estava não se perde', () => {
    const e = criar(com(), '2027-02'), antes = structuredClone(e), eram = nomes(e, '2027-02-20')
    expect(eram.every(Boolean)).toBe(true)
    mudarEvento(e, undefined, evento({ de: '2027-02-20', ate: '2027-02-20' }), HOJE)
    expect(dia(e, '2027-02-20').map((d) => d.anulado?.motivo)).toEqual(['Assembleia de circuito', 'Assembleia de circuito'])
    expect(semRepetir(dia(e, '2027-02-20'))).toHaveLength(1)
    mudarEvento(e, 'a', undefined, HOJE)
    expect(e.meses).toEqual(antes.meses)
  })
  it('num dia em que nunca se sai, aparece à mesma e sai quando o evento sai', () => {
    const e = criar(com(), '2027-02'), antes = structuredClone(e)
    mudarEvento(e, undefined, evento(), HOJE)
    expect(dia(e, '2027-02-14')).toMatchObject([{ locais: [''], saidas: [], anulado: { motivo: 'Assembleia de circuito' } }])
    mudarEvento(e, 'a', evento({ nome: 'Assembleia com o superintendente' }), HOJE)
    expect(dia(e, '2027-02-14').map((d) => d.anulado?.motivo)).toEqual(['Assembleia com o superintendente'])
    mudarEvento(e, 'a', undefined, HOJE)
    expect(e.meses).toEqual(antes.meses)
  })
  it('se mudar de dia, o dia antigo volta a ser o que era', () => {
    const e = criar(com(), '2027-02', '2027-03'), antes = structuredClone(e)
    mudarEvento(e, undefined, evento({ de: '2027-02-20', ate: '2027-02-20' }), HOJE)
    mudarEvento(e, 'a', evento({ de: '2027-03-06', ate: '2027-03-06' }), HOJE)
    expect(e.meses['2027-02']).toEqual(antes.meses['2027-02'])
    expect(dia(e, '2027-03-06').every((d) => d.anulado)).toBe(true)
  })
  it('de vários dias só toca nos que tinham saída', () => {
    const e = criar(com(), '2027-07'), n = e.meses['2027-07'].dias.length
    mudarEvento(e, undefined, evento({ tipo: 'congresso', nome: 'Congresso', de: '2027-07-09', ate: '2027-07-11' }), HOJE)
    expect(e.meses['2027-07'].dias).toHaveLength(n)
    expect(e.meses['2027-07'].dias.filter((d) => d.anulado).map((d) => d.data)).toEqual(['2027-07-10', '2027-07-10'])
  })
  it('um mês criado depois já nasce assim, e nos feriados manda o evento', () => {
    const e = com({ feriados: [{ id: 'x', horas: ['09:30'], local: 'Salão', fora: ['natal'], so: false }] })
    mudarEvento(e, undefined, evento({ de: '2027-05-01', ate: '2027-05-01' }), HOJE)
    expect(mesDe(e, '2027-05').dias.filter((d) => d.data === '2027-05-01').every((d) => d.anulado?.motivo === 'Assembleia de circuito')).toBe(true)
  })
  it('o que já passou fica como foi', () => {
    const e = criar(com(), '2026-12'), antes = structuredClone(e.meses)
    mudarEvento(e, undefined, evento({ de: '2026-12-05', ate: '2026-12-05' }), HOJE)
    expect(e.meses).toEqual(antes)
  })
  it('uma saída juntada à mão nesse dia fica, e a app avisa', () => {
    const e = criar(com(), '2027-02')
    e.meses['2027-02'].dias.push({ id: 'mao', data: '2027-02-14', locais: ['Praça'], saidas: [{ id: 's', hora: '15:00', nomes: [{ d: 'Abel' }] }] })
    mudarEvento(e, undefined, evento(), HOJE)
    expect(dia(e, '2027-02-14').map((d) => d.id)).toEqual(['mao'])
    expect(verificar(e, '2027-02', HOJE).map((a) => a.texto)).toContain('No dia 14 há Assembleia de circuito e está marcada uma saída')
    e.meses['2027-02'] = regerarMes(e.meses['2027-02'], e.regras, e, HOJE)
    expect(dia(e, '2027-02-14').map((d) => d.id)).toEqual(['mao'])
  })
  it('atualizar pelo horário e mudar a saída da semana respeitam o evento', () => {
    const e = criar(com(), '2027-02')
    mudarEvento(e, undefined, evento({ de: '2027-02-20', ate: '2027-02-20' }), HOJE)
    const antes = structuredClone(e.meses['2027-02'])
    expect(regerarMes(e.meses['2027-02'], e.regras, e, HOJE)).toEqual(antes)
    const tarde = e.regras.find((r) => r.id === 'tarde')!
    mudarSaida(e, { regra: 'tarde', agora: { ...tarde, horas: ['15:30'] }, de: tudoIgual(tarde) }, { desde: '2027-02-01' })
    expect(dia(e, '2027-02-20').every((d) => d.anulado)).toBe(true)
    expect(dia(e, '2027-02-20').flatMap((d) => d.saidas.map((s) => s.hora))).toEqual(['09:30', '15:30'])
    expect(dia(e, '2027-02-27').every((d) => !d.anulado)).toBe(true)
  })
  it('a proposta não escolhe ninguém para esse dia', () => {
    const e = com({ eventos: [evento({ de: '2027-02-20', ate: '2027-02-20' })] })
    criar(e, '2027-02')
    expect(nomes(e, '2027-02-20').filter(Boolean)).toEqual([])
    expect(verificar(e, '2027-02', HOJE).filter((a) => a.nivel === 'falta')).toEqual([])
  })
  it('num mês publicado fica por publicar, e diz o que muda', () => {
    const e = criar(com(), '2027-02'); publicar(e.meses['2027-02'], new Date(2027, 0, 20))
    mudarEvento(e, undefined, evento({ de: '2027-02-20', ate: '2027-02-20' }), HOJE)
    expect(situacao(e.meses['2027-02'])).toBe('mudado')
    expect(diferencas(e.meses['2027-02'], e.pessoas).map((d) => d.texto)).toContain('Deixa de haver saída, Assembleia de circuito')
  })
  it('diz quem deixa de dirigir, sem repetir a data a cada nome', () => {
    const e = criar(com(), '2027-02'), antes = structuredClone(e), [a, b, c] = nomes(e, '2027-02-20')
    mudarEvento(e, undefined, evento({ de: '2027-02-20', ate: '2027-02-20' }), HOJE)
    expect(oQueMuda(antes, e, HOJE)).toEqual(['Fica sem saída a 20 de fevereiro.', `Deixam de dirigir ${a}, ${b} e ${c} a 20 de fevereiro.`])
  })
  it('um dia tirado à mão continua tirado depois de passar por lá um evento', () => {
    const e = criar(com(), '2027-02'); for (const d of dia(e, '2027-02-20')) d.anulado = { motivo: 'Chuva' }
    const antes = structuredClone(e)
    mudarEvento(e, undefined, evento({ de: '2027-02-20', ate: '2027-02-20' }), HOJE)
    expect(dia(e, '2027-02-20').map((d) => d.anulado?.motivo)).toEqual(['Assembleia de circuito', 'Assembleia de circuito'])
    expect(lerEstado(JSON.parse(JSON.stringify(e))).meses).toEqual(e.meses)
    mudarEvento(e, 'a', evento({ nome: 'Outro nome', de: '2027-02-20', ate: '2027-02-20' }), HOJE)
    mudarEvento(e, 'a', undefined, HOJE)
    expect(e.meses).toEqual(antes.meses)
    // Quem já tinha escrito o próprio evento à mão e depois o criou a sério fica só com um.
    for (const d of dia(e, '2027-02-20')) d.anulado = { motivo: 'Assembleia de circuito' }
    mudarEvento(e, undefined, evento({ de: '2027-02-20', ate: '2027-02-20' }), HOJE)
    mudarEvento(e, 'a', evento({ de: '2027-02-27', ate: '2027-02-27' }), HOJE)
    expect(dia(e, '2027-02-20').some((d) => d.anulado)).toBe(false)
  })
  it('um mês criado a meio também', () => {
    const e = com({ eventos: [evento({ de: '2026-12-19', ate: '2026-12-19' })] })
    expect(criarMes(e, '2026-12', HOJE).dias.filter((d) => d.anulado).map((d) => d.data)).toEqual(['2026-12-19', '2026-12-19'])
  })
  it('sem eventos nada muda nos meses', () => {
    const e = com(); expect(gerarMes('2027-02', e.regras, e)).toEqual(gerarMes('2027-02', e.regras))
  })
})

describe('um evento mexe nas reuniões', () => {
  const escala = (feita: Record<string, { d: string }[]>) => ({ id: 'som', nome: 'Som', lugares: ['Mesa'], dias: [], reunioes: true, feita })
  it('na semana da assembleia não há, e na seguinte volta a haver', () => {
    const e = com({ eventos: [evento()] })
    expect(['2027-02-07', '2027-02-10', '2027-02-14', '2027-02-17', '2027-02-21'].map((d) => reunioesEm(e, d).length)).toEqual([1, 0, 0, 1, 1])
    expect(datasDaEscala(e, escala({}), '2027-02')).toEqual(['2027-02-03', '2027-02-07', '2027-02-17', '2027-02-21', '2027-02-24', '2027-02-28'])
  })
  it('na visita a reunião passa para terça, com quem já lá estava', () => {
    const e = com({ escalas: [escala({ '2027-03-03': [{ d: 'Abel' }], '2027-03-10': [{ d: 'Bento' }] })] })
    const v = mudarInicio(e, eventoNovo('visita', 'v'), '2027-03-02')
    expect(v).toMatchObject({ ate: '2027-03-07', semSaida: false, reunioes: { meio: '2027-03-02' } })
    const antes = structuredClone(e)
    mudarEvento(e, undefined, v, HOJE)
    expect(e.escalas[0].feita).toEqual({ '2027-03-02': [{ d: 'Abel' }], '2027-03-10': [{ d: 'Bento' }] })
    expect(oQueMuda(antes, e, HOJE)).toEqual(['Em Som, quem estava a 3 de março passa para 2 de março.'])
    expect(reuniaoEmCima(e, '2027-03-02', '19:00')?.hora).toBe('20:00')
    mudarEvento(e, 'v', undefined, HOJE)
    expect(e.escalas[0].feita).toEqual(antes.escalas[0].feita)
  })
  it('quem estava marcado numa reunião que deixa de haver sai, e só se quem muda puder mexer nas escalas', () => {
    const faz = (pode: boolean) => { const e = com({ escalas: [escala({ '2027-02-10': [{ d: 'Abel' }] })] }); mudarEvento(e, undefined, evento(), HOJE, pode); return e }
    expect(faz(true).escalas[0].feita).toEqual({})
    expect(Object.keys(faz(false).escalas[0].feita)).toEqual(['2027-02-10'])
  })
  it('a Celebração a meio da semana tira a reunião do meio da semana, e ao fim de semana tira a outra', () => {
    const e = com(), v = mudarInicio(e, eventoNovo('celebracao', 'c'), '2027-03-22')
    expect(v.reunioes).toEqual({ meio: 'nao' })
    expect(mudarInicio(e, v, '2027-03-27').reunioes).toEqual({ fim: 'nao' })
    expect(mudarInicio(com({ reunioes: [] }), eventoNovo('celebracao', 'c'), '2027-03-22').reunioes).toBeUndefined()
  })
  it('ao mudar o primeiro dia, a duração e o que se escolheu vão atrás', () => {
    const e = com(), v = { ...mudarInicio(e, eventoNovo('congresso', 'c'), '2027-07-09'), reunioes: { meio: '2027-07-06' } }
    expect(mudarInicio(e, v, '2027-07-16')).toMatchObject({ de: '2027-07-16', ate: '2027-07-18', reunioes: { meio: '2027-07-13' } })
  })
})

describe('na folha e nas mensagens', () => {
  const visita = evento({ id: 'v', tipo: 'visita', nome: 'Visita do superintendente de circuito', de: '2027-02-02', ate: '2027-02-07', semSaida: false, reunioes: { meio: '2027-02-02' } })
  const e = criar(com({ eventos: [evento(), visita, evento({ id: 'm', tipo: 'campanha', nome: 'Campanha', de: '2027-02-27', ate: '2027-03-21', semSaida: false })] }), '2027-02')
  const textos = (cfg = {}) => compor(e.meses['2027-02'], e.pessoas, { ...FOLHA_PADRAO, ...cfg }, (t, tam) => t.length * tam * 0.5, undefined, e.eventos).elementos.flatMap((x) => (x.t === 'texto' ? [x] : []))
  it('a assembleia lê-se na tabela e os outros por baixo', () => {
    expect(paraAFolha(e.meses['2027-02'], e.eventos, FOLHA_PADRAO).map(linhaDoEvento)).toEqual(['2 a 7, Visita do superintendente de circuito', '27 de fevereiro a 21 de março, Campanha'])
    expect(paraAFolha(e.meses['2027-02'], e.eventos, { ...FOLHA_PADRAO, mostrarAnulados: false })).toHaveLength(3)
    expect(paraAFolha(e.meses['2027-02'], e.eventos, { ...FOLHA_PADRAO, mostrarEventos: false })).toEqual([])
  })
  it.each(['classico', 'semanas', 'lista'] as const)('cabe na página no modelo %s, sem tapar a tabela', (modelo) => {
    for (const papel of ['a4', 'letter'] as const) {
      const c = compor(e.meses['2027-02'], e.pessoas, { ...FOLHA_PADRAO, modelo, papel, rodape: 'Rodapé' }, (t, tam) => t.length * tam * 0.5, undefined, e.eventos)
      const t = c.elementos.flatMap((x) => (x.t === 'texto' ? [x] : [])), linhas = t.filter((x) => x.txt.startsWith('2 a 7') || x.txt.startsWith('27 de')), resto = t.filter((x) => !linhas.includes(x) && x.txt !== 'Rodapé')
      expect(linhas).toHaveLength(2)
      expect(Math.min(...linhas.map((x) => x.y - x.tam))).toBeGreaterThan(Math.max(...resto.filter((x) => !/^Versão|^Publicado/.test(x.txt)).map((x) => x.y)) - 1)
      expect(Math.max(...linhas.map((x) => x.y))).toBeLessThan(c.altura - 46)
    }
  })
  it('um dia com duas saídas só diz uma vez que não há', () => {
    const x = criar(com({ eventos: [evento({ de: '2027-02-20', ate: '2027-02-20' })] }), '2027-02')
    expect(compor(x.meses['2027-02'], x.pessoas, FOLHA_PADRAO, (t, tam) => t.length * tam * 0.5, undefined, x.eventos).elementos.filter((y) => y.t === 'texto' && y.txt === 'Assembleia de circuito')).toHaveLength(1)
    expect(textoGrupo(x, '2027-02').match(/Assembleia/g)).toHaveLength(1)
  })
  it('a mensagem para o grupo também os diz', () => {
    expect(textoGrupo(e, '2027-02')).toContain('*Em fevereiro há também*\n2 a 7, Visita do superintendente de circuito')
    expect(textos({ mostrarEventos: false }).some((t) => t.txt.startsWith('2 a 7'))).toBe(false)
  })
  it('o Excel escreve-os longe da tabela, e lido de volta o mês é o mesmo', async () => {
    const lido = lerPrograma((await lerLivro(escreverExcel(e.meses['2027-02'], 'SAÍDAS AO CAMPO - FEVEREIRO 2027', e.pessoas, e.folha, undefined, e.eventos)))[0].pedacos)!
    expect(lido.mes.dias.some((d) => d.nota)).toBe(false)
    expect(lido.mes.dias.map((d) => d.data)).toEqual(e.meses['2027-02'].dias.map((d) => d.data))
  })
})

describe('guardar e lembrar', () => {
  it('vai e vem inteiro, na cópia e no servidor', () => {
    const v = evento({ hora: '10:00', local: 'Salão de assembleias', avisar: 14, pronto: true }), e = com({ eventos: [v] })
    expect(lerEstado(JSON.parse(JSON.stringify(e))).eventos).toEqual([v])
    expect(registos(e).get('evento/a')).toEqual(v)
    expect(aplicar(com(), [{ chave: 'evento/a', antes: undefined, agora: v }]).eventos).toEqual([v])
  })
  it('o que vem estragado arruma-se', () => {
    expect(lerEvento({ nome: 'Sem data' })).toBeUndefined()
    expect(lerEvento({ id: 'x', de: '2027-02-14', ate: '2027-01-01', tipo: 'festa', hora: 'tarde', reunioes: { meio: 'talvez', fim: 'nao' }, avisar: -3 })).toEqual({ id: 'x', tipo: 'outro', nome: 'Evento', de: '2027-02-14', ate: '2027-02-14', semSaida: false, reunioes: { fim: 'nao' } })
  })
  it('lembra a partir do dia certo e até estar preparado', () => {
    const v = evento({ avisar: 14 })
    expect(['2027-01-30', '2027-01-31', '2027-02-14', '2027-02-15'].map((d) => aPreparar([v], d).length)).toEqual([0, 1, 1, 0])
    expect(aPreparar([{ ...v, pronto: true }], '2027-02-01')).toEqual([])
  })
  it('diz as datas como se dizem', () => {
    expect(dizerQuando(evento())).toBe('domingo, 14 de fevereiro')
    expect(dizerQuando({ de: '2027-03-02', ate: '2027-03-07' })).toBe('de 2 a 7 de março')
    expect(dizerQuando({ de: '2027-02-27', ate: '2027-03-21' })).toBe('de 27 de fevereiro a 21 de março')
    expect([HOJE, '2026-12-12', '2026-12-20', '2027-01-10', '2027-02-14'].map((d) => daqui({ de: d, ate: d }, HOJE))).toEqual(['Hoje', 'Amanhã', 'Daqui a 9 dias', 'Daqui a 4 semanas', 'Daqui a 2 meses'])
    expect(oQueFaz(evento())).toEqual(['Sem saída', 'Sem reuniões'])
    expect(oQueFaz(evento({ semSaida: false, reunioes: { meio: '2027-03-02' } }))).toEqual(['Reunião na terça-feira, 2 de março'])
  })
  it('encontra os de um mês, mesmo os que passam de um para o outro', () => {
    const l = [evento({ de: '2027-02-27', ate: '2027-03-21' })]
    expect(['2027-01', '2027-02', '2027-03', '2027-04'].map((c) => eventosDoMes(l, c).length)).toEqual([0, 1, 1, 0])
  })
  it('a visita a um grupo não se marca para esse sábado', () => {
    expect(dataParaVisita(com(), '2027-02', HOJE)).toBe('2027-02-06')
    expect(dataParaVisita(com({ eventos: [evento({ de: '2027-02-06', ate: '2027-02-06' })] }), '2027-02', HOJE)).toBe('2027-02-13')
  })
})
