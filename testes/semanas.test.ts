import { readFileSync } from 'node:fs'
import { PDFDocument } from 'pdf-lib'
import { describe, expect, it } from 'vitest'
import { assistenciaPorAno } from '../src/dados/assistencia'
import { estadoVazio } from '../src/dados/inicial'
import { lerEncontro } from '../src/dados/leitores'
import { lerManual, lerSentinela, paginaDaSemana, porManual, porSentinela, semanaDoTexto } from '../src/dados/manual'
import { propor, verificarReuniao } from '../src/dados/designar'
import { podeFazer } from '../src/dados/papeis'
import { novaPessoa } from '../src/dados/pessoas'
import { acertarVisita, DISCURSO, encontroNovo, porAcertarVisita, postosDe, reunioesPorTratar, SERVICO } from '../src/dados/reunioes'
import { daParaPropor, prontasAPublicar, proporVarias, semanasSeguintes, semAvanco } from '../src/dados/semanas'
import { comporReunioes } from '../src/folha/comporReunioes'
import { gerarPdf } from '../src/folha/pdf'
import type { Encontro, Estado, Evento, Pessoa } from '../src/dados/tipos'

const HOJE = '2027-01-04'
const P = (id: string, cargos: string[], mais: Partial<Pessoa> = {}) => novaPessoa(id, { id, cargos, ...mais })
function congregacao(): Estado {
  const e = estadoVazio()
  e.pessoas = [
    ...Array.from({ length: 7 }, (_, i) => P(`anciao${i}`, ['anciao'])), ...Array.from({ length: 6 }, (_, i) => P(`servo${i}`, ['servo', 'som', 'palco', 'indicador'])),
    ...Array.from({ length: 9 }, (_, i) => P(`irmao${i}`, ['publicador', 'som', 'palco', 'microfones', 'indicador'], { sexo: 'h' })), ...Array.from({ length: 10 }, (_, i) => P(`irma${i}`, ['publicador'], { sexo: 'm' })),
  ]
  e.reunioes = [{ id: 'm', tipo: 'meio', dia: 3, hora: '20:00', local: 'Salão' }, { id: 'f', tipo: 'fim', dia: 0, hora: '10:00', local: 'Salão' }]
  return e
}
const congresso: Evento = { id: 'c', tipo: 'congresso', nome: 'Congresso', de: '2027-01-22', ate: '2027-01-24', semSaida: true, reunioes: { meio: 'nao', fim: 'nao' } }
const visita: Evento = { id: 'v', tipo: 'visita', nome: 'Visita do superintendente de circuito', de: '2027-01-12', ate: '2027-01-17', semSaida: false }
const papeis = (x: Encontro) => x.partes.map((p) => p.papel)

describe('várias semanas de uma vez', () => {
  it('mostra as que faltam e salta a do congresso, com a razão', () => {
    const e = congregacao(); e.eventos.push(congresso)
    const l = semanasSeguintes(e, HOJE, 4)
    expect(l.map((s) => [s.semana, s.reunioes.map((r) => r.como), s.semReuniao])).toEqual([['2027-01-04', ['falta', 'falta'], undefined], ['2027-01-11', ['falta', 'falta'], undefined], ['2027-01-18', [], 'Congresso'], ['2027-01-25', ['falta', 'falta'], undefined]])
  })
  it('não volta às que já passaram', () => {
    const e = congregacao()
    expect(semanasSeguintes(e, '2027-01-07', 2).map((s) => s.reunioes.map((r) => r.tipo))).toEqual([['fim'], ['meio', 'fim']])
  })
  it('propõe todas por ordem, sem repetir as pessoas em semanas seguidas', async () => {
    const e = congregacao(), quais = semanasSeguintes(e, HOJE, 8).flatMap((s) => s.reunioes).filter(daParaPropor), passos: number[] = []
    expect(quais).toHaveLength(16)
    const feitas = await proporVarias(e, [...quais].reverse(), propor, (n) => passos.push(n))
    expect(passos).toEqual(Array.from({ length: 16 }, (_, i) => i + 1))
    expect(feitas.map((r) => r.encontro.id)).toEqual(quais.map((r) => r.id))
    expect(e.encontros).toEqual([])
    const preside = feitas.filter((r) => r.encontro.tipo === 'meio').map((r) => r.encontro.partes[0].quem.d!)
    expect(new Set(preside.slice(0, 7)).size).toBe(7)
    expect(feitas.every((r) => !r.faltam.length)).toBe(true)
  })
  it('é o mesmo que fazer uma de cada vez, e não mexe em nomes que já lá estavam', async () => {
    const e = congregacao(), x = encontroNovo(e, HOJE, 'meio'); x.partes[0].quem = { d: 'anciao6' }; e.encontros.push(x)
    const [r] = await proporVarias(e, [{ semana: HOJE, tipo: 'meio' }], propor)
    expect(r.encontro.partes[0].quem).toEqual({ d: 'anciao6' })
    expect(r.encontro.partes.map((p) => p.quem.d)).toEqual(propor(e, x).encontro.partes.map((p) => p.quem.d))
    expect(e.encontros[0].partes[2].quem).toEqual({})
  })
  it('publica as que estão prontas, mesmo sem orador, e deixa as que têm lugares vazios', async () => {
    const e = congregacao()
    e.encontros = (await proporVarias(e, semanasSeguintes(e, HOJE, 2).flatMap((s) => s.reunioes), propor)).map((r) => r.encontro)
    e.encontros[2].partes[3].quem = {}
    const l = semanasSeguintes(e, HOJE, 2)
    expect(l.flatMap((s) => s.reunioes).map((r) => [r.como, r.faltam, r.semOrador])).toEqual([['pronta', 0, false], ['pronta', 0, true], ['incompleta', 1, false], ['pronta', 0, true]])
    expect(prontasAPublicar(e, l).map((r) => r.id)).toEqual(['2027-01-04-meio', '2027-01-04-fim', '2027-01-11-fim'])
  })
  it('no Início diz que falta o orador, sem dizer que alguém não pode', async () => {
    const e = congregacao()
    e.encontros = (await proporVarias(e, semanasSeguintes(e, HOJE, 1).flatMap((s) => s.reunioes), propor)).map((r) => r.encontro)
    e.encontros[1].publicado = { quando: '', data: '2027-01-10', hora: '10:00', local: '' }
    const diz = () => reunioesPorTratar(e, HOJE).filter((r) => r.tipo === 'fim').map((r) => r.ajuda)
    expect(diz()).toEqual(['Falta o orador'])
    const p = e.encontros[1].partes.find((y) => y.papel === 'sentinela')!; p.quem = {}
    expect(diz()).toEqual(['Faltam 2 nomes'])
    e.aceites.push({ id: 'a', encontro: e.encontros[1].id, parte: p.id, lado: 0, pessoa: 'anciao1', pode: false })
    expect(diz()).toEqual(['Faltam 2 nomes, porque alguém não pode'])
  })
  it('no Início avisa numa linha só, e cala-se quando estão publicadas', async () => {
    const e = congregacao()
    expect(semAvanco(e, HOJE)).toEqual([])
    e.encontros = (await proporVarias(e, semanasSeguintes(e, HOJE, 2).flatMap((s) => s.reunioes), propor)).map((r) => r.encontro)
    expect(semAvanco(e, HOJE).map((r) => [r.semana, r.texto, r.varias])).toEqual([['2027-01-18', '2 reuniões por fazer', true]])
    e.encontros.push(...(await proporVarias(e, [{ semana: '2027-01-18', tipo: 'meio' }, { semana: '2027-01-18', tipo: 'fim' }], propor)).map((r) => r.encontro))
    expect(semAvanco(e, HOJE)[0].texto).toBe('2 reuniões por publicar')
    for (const x of e.encontros) x.publicado = { quando: '', data: x.tipo === 'meio' ? '2027-01-20' : '2027-01-24', hora: '20:00', local: '' }
    expect(semAvanco(e, HOJE)).toEqual([])
  })
})

describe('a visita do superintendente de circuito', () => {
  it('a meio da semana tem o discurso de serviço no lugar do estudo', () => {
    const e = congregacao(); e.eventos.push(visita)
    const x = encontroNovo(e, '2027-01-11', 'meio'), p = x.partes.find((y) => y.papel === SERVICO)!
    expect(papeis(x)).not.toContain('estudo')
    expect([p.quem, p.minutos, p.com]).toEqual([{ t: 'Superintendente de circuito' }, 30, undefined])
    expect(papeis(x).indexOf(SERVICO)).toBe(papeis(x).indexOf('vida') + 1)
    expect(papeis(encontroNovo(e, '2027-01-04', 'meio'))).toContain('estudo')
    expect(porAcertarVisita(e, x)).toBe(false)
  })
  it('no fim de semana só muda quando se pede, e o que já lá estava fica', () => {
    const e = congregacao(); e.eventos.push(visita)
    const x = encontroNovo(e, '2027-01-11', 'fim')
    expect(porAcertarVisita(e, x)).toBe(true)
    x.partes.find((p) => p.papel === 'sentinela')!.quem = { d: 'anciao1' }
    acertarVisita(x)
    const s = x.partes.find((p) => p.papel === 'sentinela')!
    expect([s.quem, s.minutos, s.com]).toEqual([{ d: 'anciao1' }, 30, undefined])
    expect(papeis(x).slice(2, 6)).toEqual([DISCURSO, 'sentinela', 'discurso-final', 'oracao-final'])
    expect(x.partes.find((p) => p.papel === DISCURSO)!.quem.t).toBe('Superintendente de circuito')
    expect(porAcertarVisita(e, x)).toBe(false)
  })
  it('os títulos do manual não trazem o estudo de volta', () => {
    const e = congregacao(); e.eventos.push(visita)
    const x = encontroNovo(e, '2027-01-11', 'meio')
    porManual(x, lerManual('TESOUROS DA PALAVRA DE DEUS\n1. Um tema (10 min)\nVIVER COMO CRISTÃOS\n7. Um assunto (15 min)\n8. Estudo bíblico de congregação (30 min)')!)
    expect(papeis(x).slice(0, 6)).toEqual(['presidente-meio', 'oracao-inicial', 'tesouros', 'vida', SERVICO, 'oracao-final'])
    expect(postosDe(x).filter((p) => p.nome.t)).toHaveLength(1)
  })
})

describe('o que se cola do jw.org', () => {
  it('sabe a página de cada semana, mesmo na passagem do ano', () => {
    expect(['2026-12-28', '2027-01-04', '2027-03-01'].map((s) => paginaDaSemana(s).split('/').slice(-2))).toEqual([['2026', '53'], ['2027', '1'], ['2027', '9']])
  })
  it('percebe de que semana é', () => {
    expect(semanaDoTexto('4 A 10 DE JANEIRO\nEZEQUIEL 1', '2026-12-28')).toBe('2027-01-04')
    expect(semanaDoTexto('Manual\n28 DE SETEMBRO A 4 DE OUTUBRO', '2026-10-05')).toBe('2026-09-28')
    expect(semanaDoTexto('28 de dezembro de 2026 a 3 de Janeiro de 2027', '2027-01-04')).toBe('2026-12-28')
    expect(semanaDoTexto('8-14 de fevereiro', '2027-01-04')).toBe('2027-02-08')
    expect(semanaDoTexto('sem data nenhuma', '2027-01-04')).toBeUndefined()
  })
  it('uma consideração com a assistência é de um ancião ou de um servo', () => {
    const m = lerManual('EMPENHE-SE NO MINISTÉRIO\n4. O que diria?\n(5 min) Discurso com participação da assistência. Um caso inventado.\n5. Outra parte\n(5 min) Consideração com participação da assistência.\n6. Explicar as suas crenças\n(5 min) Demonstração. Tema inventado.\n7. Explicar as suas crenças\n(5 min) Discurso. Tema inventado.')!
    expect(m.partes.map((p) => p.papel)).toEqual(['debate', 'debate', 'demonstracao', 'discurso-ministerio'])
    expect([P('a', ['anciao']), P('b', ['servo']), P('c', ['publicador'], { sexo: 'h' }), P('d', ['publicador'], { sexo: 'm' })].map((p) => podeFazer(p, 'debate'))).toEqual([true, true, false, false])
  })
  it('uma nota comprida fica com a primeira frase e a lição', () => {
    const m = lerManual('EMPENHE-SE NO MINISTÉRIO\n4. Iniciar conversas\n(3 min) TESTEMUNHO INFORMAL. Uma frase inventada. Outra frase muito mais comprida, que só está aqui para passar do tamanho que cabe no ecrã de um telemóvel. (lmd lição 9 ponto 3)')!
    expect(m.partes[0].nota).toBe('Testemunho informal. Uma frase inventada, lmd lição 9 ponto 3')
  })
  it('lê o artigo de A Sentinela, com os dois cânticos', () => {
    const m = lerSentinela('4 A 10 DE JANEIRO DE 2027\nCÂNTICO 36 Um cântico\nUm artigo inventado\n“Uma frase inventada.” — EFÉ. 5:17.\nOBJETIVO\nMuito texto\nCÂNTICO 159 Outro cântico\nNota de rodapé')!
    expect(m).toEqual({ titulo: 'Um artigo inventado', canticos: ['36', '159'] })
    const x = encontroNovo(congregacao(), HOJE, 'fim'); x.canticos = ['5', '', '']
    porSentinela(x, m)
    expect([x.partes.find((p) => p.papel === 'sentinela')!.titulo, x.canticos]).toEqual(['Um artigo inventado', ['5', '36', '159']])
    expect(lerSentinela('Um texto qualquer\nsem cântico')).toBeUndefined()
  })
})

describe('uma reunião que mudou de dia', () => {
  it('diz para que dia passou, para se publicar outra vez', () => {
    const e = congregacao(), x = encontroNovo(e, '2027-02-01', 'meio')
    x.publicado = { quando: '', data: '2027-02-03', hora: '20:00', local: 'Salão' }; e.encontros.push(x)
    const erros = () => verificarReuniao(e, x).filter((a) => a.nivel === 'erro' && /Publica outra vez/.test(a.texto)).map((a) => a.texto)
    expect(erros()).toEqual([])
    e.eventos.push({ id: 'v', tipo: 'visita', nome: 'Visita', de: '2027-02-02', ate: '2027-02-07', semSaida: false, reunioes: { meio: '2027-02-02' } } as Evento)
    expect(erros()).toEqual(['Passou para terça-feira, dia 2, às 20:00. Publica outra vez para todos saberem.'])
  })
})

describe('a assistência', () => {
  it('faz a média de cada mês, à parte para cada reunião', () => {
    const e = congregacao(), por = (semana: string, tipo: 'meio' | 'fim', n?: number) => { e.encontros.push({ ...encontroNovo(e, semana, tipo), ...(n && { assistencia: n }) }) }
    por('2027-01-04', 'meio', 80); por('2027-01-11', 'meio', 91); por('2027-01-18', 'meio'); por('2027-01-04', 'fim', 110); por('2027-01-25', 'fim', 100); por('2027-02-01', 'meio', 70)
    expect(assistenciaPorAno(e)[0].meses).toEqual([{ chave: '2027-02', meio: { reunioes: 1, media: 70 }, fim: undefined }, { chave: '2027-01', meio: { reunioes: 2, media: 86 }, fim: { reunioes: 2, media: 105 } }])
  })
  it('só aceita números que façam sentido', () => {
    const ler = (assistencia: unknown) => lerEncontro({ semana: HOJE, tipo: 'meio', assistencia })!.assistencia
    expect([ler(83), ler('83'), ler(-4), ler(0), ler('muitos'), ler(1e9)]).toEqual([83, 83, undefined, undefined, undefined, 9999])
  })
})

describe('a folha para o quadro', () => {
  const medir = (t: string, tam: number) => t.length * tam * 0.5
  const folha = async (semanas: number, equipa = true) => {
    const e = congregacao(); e.pessoas[0].telefone = '912 345 678'
    const l = semanasSeguintes(e, HOJE, semanas).flatMap((s) => s.reunioes), feitas = await proporVarias(e, l, propor)
    const paginas = comporReunioes(feitas.map((r, i) => ({ x: r.encontro, ...l[i].quando })), e.pessoas, { titulo: 'Programa das reuniões', congregacao: 'Inventada', equipa }, medir)
    return { paginas, textos: paginas.map((p) => p.elementos.flatMap((x) => (x.t === 'texto' ? [x.txt] : []))), feitas }
  }
  it('põe as duas reuniões da semana na mesma página, e nada sai para fora', async () => {
    const { paginas, textos } = await folha(3)
    expect(textos.map((t) => t.filter((x) => /-feira, |^Domingo, /.test(x)))).toEqual([['Quarta-feira, 6 de janeiro, às 20:00, Salão', 'Domingo, 10 de janeiro, às 10:00, Salão'], ['Quarta-feira, 13 de janeiro, às 20:00, Salão', 'Domingo, 17 de janeiro, às 10:00, Salão'], ['Quarta-feira, 20 de janeiro, às 20:00, Salão', 'Domingo, 24 de janeiro, às 10:00, Salão']])
    for (const p of paginas) for (const x of p.elementos) if (x.t === 'texto') { expect(x.y).toBeLessThan(p.altura - 30); expect(x.x).toBeGreaterThanOrEqual(39); expect(x.x + x.largura).toBeLessThanOrEqual(p.largura - 39) }
  })
  it('o PDF tem uma página para cada folha', async () => {
    const letra = (n: string) => readFileSync(new URL(`../src/letras/${n}.ttf`, import.meta.url)), { paginas } = await folha(2)
    const pdf = await PDFDocument.load(await gerarPdf(paginas, { normal: letra('Sans-Regular'), negrito: letra('Sans-Bold') }, 'Programa das reuniões'))
    expect(pdf.getPages().map((x) => Math.round(x.getHeight()))).toEqual([842, 842])
  })
  it('tem os nomes, sem telefones, e sem a equipa quando se tira', async () => {
    const com = (await folha(1)).textos.flat(), sem = (await folha(1, false)).textos.flat()
    expect(com.some((t) => /anciao\d, leitor servo\d/.test(t)) && com.some((t) => /irma\d e irma\d/.test(t))).toBe(true)
    expect([com.includes('Som, vídeo e indicadores'), sem.includes('Som, vídeo e indicadores')]).toEqual([true, false])
    expect(com.join(' ')).not.toContain('912')
    expect(com.filter((t) => t === 'Por escolher')).toHaveLength(1)
  })
})
