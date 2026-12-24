import { describe, expect, it, vi } from 'vitest'
import { assistenciaPorAno, porAssistencia, reunioesPassadas } from '../src/dados/assistencia'
import { cargosPadrao, acessoSugerido } from '../src/dados/cargos'
import { criarMes } from '../src/dados/calendario'
import { datasDaEscala, lugarDe, nomesDaEscala, porGrupos, preencherEscala } from '../src/dados/escalas'
import { acabarGrupo } from '../src/dados/grupos'
import { historiaDe } from '../src/dados/historia'
import { estadoVazio, lerEstado } from '../src/dados/inicial'
import { conviteDe, type Marcado } from '../src/dados/oradores'
import { novaPessoa } from '../src/dados/pessoas'
import { juntarPostos } from '../src/dados/respostas'
import { encontroNovo, estadoDaSemana, porIndicadores, quandoReune, sitiosDosIndicadores } from '../src/dados/reunioes'
import { alternarEtiqueta, corDaEtiqueta, etiquetasUsadas, lerLinhaDeTerritorio } from '../src/dados/territorios'
import type { Escala, Estado } from '../src/dados/tipos'

const HOJE = '2027-01-13'
/** Três grupos, seis pessoas e as duas reuniões. HOJE é uma quarta-feira, dia de reunião. */
function com(): Estado {
  const e = estadoVazio()
  e.grupos = ['Grupo 1', 'Grupo 2', 'Grupo 10'].map((nome) => ({ id: nome, nome }))
  e.pessoas = ['Abel', 'Bento', 'Caio', 'Dinis', 'Elói', 'Fausto'].map((n, i) => novaPessoa(n, { id: n, grupo: e.grupos[i % 3].id }))
  e.reunioes = [{ id: 'm', tipo: 'meio', dia: 3, hora: '20:00', local: 'Salão' }, { id: 'f', tipo: 'fim', dia: 0, hora: '10:00', local: 'Salão' }]
  return e
}
const indicadores = (x: { partes: { papel: string; onde?: string }[] }) => x.partes.filter((p) => p.papel === 'indicador').map((p) => p.onde)

describe('territórios', () => {
  it('o número é o que vem à frente, com ou sem letra e traço', () => {
    expect(['12 Rua da Escola', 'C.23 — Fonte Nova', 'A3, Outeiro', '7', 'Zona do Rio', '14. Largo do 1 de Maio'].map((l) => lerLinhaDeTerritorio(l, 9))).toEqual([
      { numero: '12', nome: 'Rua da Escola' }, { numero: 'C.23', nome: 'Fonte Nova' }, { numero: 'A3', nome: 'Outeiro' }, { numero: '7', nome: '' }, { numero: '9', nome: 'Zona do Rio' }, { numero: '14', nome: 'Largo do 1 de Maio' },
    ])
  })
  it('a mesma etiqueta escrita de outra maneira é uma só, e tirar a última não deixa nada guardado', () => {
    const e = com(); e.territorios = ['1', '2'].map((n) => ({ id: n, numero: n, nome: '', entregas: [] }))
    const [a, b] = e.territorios
    alternarEtiqueta(e, a, ' Fácil '); alternarEtiqueta(e, b, 'facil'); alternarEtiqueta(e, b, 'Prédios')
    expect([a.etiquetas, b.etiquetas]).toEqual([['Fácil'], ['Fácil', 'Prédios']])
    expect(etiquetasUsadas(e)).toEqual([{ t: 'Fácil', n: 2 }, { t: 'Prédios', n: 1 }])
    expect(corDaEtiqueta('FÁCIL')).toBe('verde')
    alternarEtiqueta(e, a, 'FACIL'); expect('etiquetas' in a).toBe(false)
    expect(lerEstado(JSON.parse(JSON.stringify(e))).territorios[1].etiquetas).toEqual(['Fácil', 'Prédios'])
  })
})

describe('escalas que são dos grupos', () => {
  const limpeza = (e: Estado): Escala => { const s: Escala = { id: 'l', nome: 'Limpeza', lugares: [''], dias: [6], grupos: true, feita: {} }; e.escalas = [s]; return s }
  it('repartem-se por todos os grupos, e nenhum repete antes dos outros', () => {
    const e = com(), s = limpeza(e)
    expect(preencherEscala(e, s, '2027-01')).toBe(0); preencherEscala(e, s, '2027-02')
    const l = [...datasDaEscala(e, s, '2027-01'), ...datasDaEscala(e, s, '2027-02')].map((d) => lugarDe(s, d, 0).d!)
    expect(l.length).toBeGreaterThanOrEqual(9)
    for (let i = 0; i + 3 <= l.length; i++) expect(new Set(l.slice(i, i + 3)).size).toBe(3)
    expect(nomesDaEscala(e, s).map((p) => p.nome)).toEqual(['Grupo 1', 'Grupo 2', 'Grupo 10'])
  })
  it('quando passa a ser de pessoas, o que já foi fica escrito e o resto escolhe-se outra vez', () => {
    const e = com(), s = limpeza(e); s.feita = { '2027-01-09': [{ d: 'Grupo 2' }], '2027-01-16': [{ d: 'Grupo 1' }] }
    porGrupos(e, s, false, HOJE)
    expect([s.grupos, s.feita]).toEqual([undefined, { '2027-01-09': [{ t: 'Grupo 2' }] }])
  })
  it('um grupo que acaba deixa o nome no que já passou e o lugar vazio no que falta', () => {
    const e = com(), s = limpeza(e); s.feita = { '2027-01-09': [{ d: 'Grupo 2' }], '2027-01-16': [{ d: 'Grupo 2' }] }
    acabarGrupo(e, 'Grupo 2', 'Grupo 1', true, true, HOJE)
    expect(s.feita).toEqual({ '2027-01-09': [{ t: 'Grupo 2' }], '2027-01-16': [{}] })
  })
})

describe('onde ficam os indicadores', () => {
  it('as reuniões por publicar mudam logo, as publicadas só mudam o nome, e as novas já nascem assim', () => {
    const e = com(), uma = encontroNovo(e, '2027-01-18', 'meio'), outra = encontroNovo(e, '2027-01-18', 'fim'), antiga = encontroNovo(e, '2027-01-04', 'meio')
    uma.partes.find((p) => p.onde === 'Entrada')!.quem = { d: 'Abel' }
    outra.publicado = { quando: '', ...quandoReune(e, '2027-01-18', 'fim')! }
    e.encontros = [antiga, uma, outra]
    const antes = sitiosDosIndicadores(e)
    expect(antes.map((s) => s.nome)).toEqual(['Entrada', 'Auditório'])
    porIndicadores(e, antes, [{ id: antes[0].id, nome: 'Porta' }, { id: antes[1].id, nome: 'Auditório' }, { id: 'n', nome: 'Rés-do-chão' }, { id: 'v', nome: '  ' }], HOJE)
    expect([indicadores(uma), indicadores(outra), indicadores(antiga)]).toEqual([['Porta', 'Auditório', 'Rés-do-chão'], ['Porta', 'Auditório'], ['Entrada', 'Auditório']])
    expect(uma.partes.find((p) => p.onde === 'Porta')!.quem).toEqual({ d: 'Abel' })
    expect(indicadores(encontroNovo(e, '2027-01-25', 'meio'))).toEqual(['Porta', 'Auditório', 'Rés-do-chão'])
    expect(lerEstado(JSON.parse(JSON.stringify(e))).indicadores).toHaveLength(3)
  })
})

describe('a assistência', () => {
  it('escreve-se também a de uma reunião que não se fez aqui, e apagar não cria nenhuma', () => {
    const e = com()
    expect(reunioesPassadas(e, HOJE, 2).map((r) => r.data)).toEqual(['2027-01-13', '2027-01-10', '2027-01-06'])
    porAssistencia(e, '2027-01-04', 'fim', undefined); expect(e.encontros).toHaveLength(0)
    porAssistencia(e, '2027-01-04', 'fim', 92)
    expect(reunioesPassadas(e, HOJE, 2)[1]).toEqual({ semana: '2027-01-04', tipo: 'fim', data: '2027-01-10', valor: 92 })
    expect(e.encontros[0].publicado).toBeUndefined()
  })
  it('arruma-se por anos de serviço, que começam em setembro', () => {
    const e = com(); for (const [s, n] of [['2026-08-10', 80], ['2026-08-31', 90], ['2027-01-04', 100]] as const) porAssistencia(e, s, 'meio', n)
    expect(assistenciaPorAno(e).map((a) => [a.ano, a.meses.map((m) => m.chave), a.meio, a.fim])).toEqual([[2027, ['2027-01', '2026-09'], 95, undefined], [2026, ['2026-08'], 80, undefined]])
  })
})

describe('o que uma pessoa tem marcado e já fez', () => {
  it('junta as saídas, as reuniões, as escalas do grupo e os turnos, e diz como está cada uma', () => {
    const e = com()
    e.regras = [{ id: 'r', dia: 6, horas: ['09:30'], locais: ['Salão'], ocorrencias: [], meses: [], ativa: true }]
    const m = (e.meses['2027-01'] = criarMes(e, '2027-01', '2026-12-01')), nos = m.dias.map((d) => d.saidas[0])
    nos[0].nomes = [{ d: 'Abel' }]; nos[1].nomes = [{ d: 'Abel' }]; nos[2].nomes = [{ d: 'Abel' }]
    m.foram = [{ id: 'x', saida: nos[0].id, era: { d: 'Abel' }, foi: false, quem: { d: 'Bento' } }] as typeof m.foram
    e.escalas = [{ id: 'l', nome: 'Limpeza', lugares: [''], dias: [6], grupos: true, feita: { '2027-01-23': [{ d: 'Grupo 1' }] } }]
    e.turnos = [{ id: 't', data: '2027-01-20', de: '10:00', ate: '12:00', local: 'Praça', nomes: [{ d: 'Abel' }] }] as Estado['turnos']
    const x = encontroNovo(e, '2027-01-11', 'meio'); x.partes.find((p) => p.papel === 'oracao-inicial')!.quem = { d: 'Abel' }; e.encontros = [x]
    const { vem, foi } = historiaDe(e, e.pessoas[0], HOJE)
    expect(foi.map((p) => [p.data, p.texto, p.como])).toEqual([['2027-01-09', 'Dirigir a saída ao campo', undefined], ['2027-01-02', 'Dirigir a saída ao campo', 'faltou']])
    expect(vem.map((p) => [p.data, p.texto, p.como])).toEqual([['2027-01-13', 'Oração inicial', 'rascunho'], ['2027-01-16', 'Dirigir a saída ao campo', 'rascunho'], ['2027-01-20', 'Testemunho público', undefined], ['2027-01-23', 'Limpeza', undefined]])
    // Quem foi no lugar dele fica com essa, mesmo sem estar no programa.
    expect(historiaDe(e, e.pessoas[1], HOJE).foi.map((p) => p.data)).toEqual(['2027-01-02'])
  })
})

describe('o mesmo posto nas duas reuniões', () => {
  interface Um { k: string; seccao: string; semana: string; reuniao: string; titulo: string; resposta?: boolean; tambem?: Um }
  const P = (k: string, mais: Partial<Um> = {}): Um => ({ k, seccao: 'equipa', semana: 's1', reuniao: `r${k}`, titulo: 'Indicador, Entrada', ...mais })
  it('responde-se uma vez, e separa-se assim que se responde diferente', () => {
    expect(juntarPostos([P('1'), P('2')]).map((x) => [x.k, x.tambem?.k])).toEqual([['1', '2']])
    expect(juntarPostos([P('1'), P('2', { resposta: false })])).toHaveLength(2)
    expect(juntarPostos([P('1'), P('2', { titulo: 'Indicador, Auditório' })])).toHaveLength(2)
    expect(juntarPostos([P('1'), P('2', { semana: 's2' })])).toHaveLength(2)
    expect(juntarPostos([P('1', { seccao: 'abertura' }), P('2', { seccao: 'abertura' })])).toHaveLength(2)
    expect(juntarPostos([P('1'), P('2', { reuniao: 'r1' })])).toHaveLength(2)
  })
})

describe('escolher a semana', () => {
  it('diz como está cada uma', () => {
    const e = com(), S = '2027-01-18', por = (tipo: 'meio' | 'fim', publicado: boolean) => { const x = encontroNovo(e, S, tipo); if (publicado) x.publicado = { quando: '', ...quandoReune(e, S, tipo)! }; e.encontros = [...e.encontros.filter((y) => y.tipo !== tipo), x] }
    expect(estadoDaSemana(e, S)).toBe('por fazer')
    por('meio', false); expect(estadoDaSemana(e, S)).toBe('por publicar')
    por('meio', true); expect(estadoDaSemana(e, S)).toBe('por fazer')
    por('fim', true); expect(estadoDaSemana(e, S)).toBe('publicada')
    expect(estadoDaSemana(estadoVazio(), S)).toBe('sem reuniões')
  })
})

describe('os acessos', () => {
  it('ser ancião não dá nenhum, e a responsabilidade sugere só o seu', () => {
    const cargos = cargosPadrao(), de = (...ids: string[]) => acessoSugerido(novaPessoa('a', { cargos: ids }), cargos)
    expect([de('anciao'), de('servo'), de('pioneiro-regular'), de('superintendente-grupo')]).toEqual([[], [], [], []])
    expect([de('anciao', 'coordenador'), de('secretario'), de('servo', 'territorios'), de('vida-ministerio')]).toEqual([['designacoes'], ['pessoas'], ['territorios'], ['designacoes']])
  })
  it('cada um abre só as páginas do seu trabalho', async () => {
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} }); vi.stubGlobal('window', { addEventListener: () => {} }); vi.stubGlobal('document', { addEventListener: () => {}, visibilityState: 'visible' })
    const { paginasCom } = await import('../src/rotas')
    expect(paginasCom([])).toEqual([])
    expect(paginasCom(['territorios'])).toEqual(['Territórios'])
    expect(paginasCom(['designacoes'])).toEqual(['Reuniões', 'Oradores convidados', 'Assistência às reuniões'])
    expect(paginasCom(['programa', 'pessoas', 'territorios', 'servico', 'designacoes', 'escalas', 'contas'])).toContain('Cópias de segurança')
  })
})

describe('o convite', () => {
  const m = { semana: '2027-01-18', data: '2027-01-24', hora: '10:00', local: 'Salão', tema: '7. Um tema', nome: 'Gil Prates', orador: { id: 'o', nome: 'Gil Prates', temas: [] } } as unknown as Marcado
  it('leva o mapa a quem vem de fora, e não a quem é de cá', () => {
    expect(conviteDe(m, 'https://maps.example/x')).toContain('Fica aqui https://maps.example/x')
    expect(conviteDe(m)).not.toContain('Fica aqui')
    expect(conviteDe({ ...m, orador: undefined, pessoa: novaPessoa('Abel') } as Marcado, 'https://maps.example/x')).not.toContain('maps')
  })
})
