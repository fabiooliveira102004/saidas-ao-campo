import fontkit from '@pdf-lib/fontkit'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { feriado, gerarMes, porSemanas, regerarMes } from '../src/dados/calendario'
import { distribuir, usos, vazio, verificar } from '../src/dados/distribuir'
import { estadoExemplo, estadoVazio, lerEstado, regrasPadrao } from '../src/dados/inicial'
import { FOLHA_PADRAO } from '../src/dados/leitores'
import { novaPessoa } from '../src/dados/pessoas'
import type { Estado } from '../src/dados/tipos'
import { compor, tituloFolha, type Medir } from '../src/folha/compor'
import { gerarPdf, lerPdf } from '../src/folha/pdf'

const bytes = (n: string) => readFileSync(new URL(`../src/letras/${n}.ttf`, import.meta.url))
const letras = { normal: new Uint8Array(bytes('Serif-Regular')), negrito: new Uint8Array(bytes('Serif-Bold')) }
const fN = fontkit.create(letras.normal), fB = fontkit.create(letras.negrito)
const medir: Medir = (t, tam, b) => { const f = b ? fB : fN; return (f.layout(t).advanceWidth / f.unitsPerEm) * tam }
const preparar = (chave = '2026-09', e: Estado = estadoExemplo()) => { e.meses[chave] = gerarMes(chave, e.regras); return e }
const lugares = (e: Estado, c = '2026-09') => e.meses[c].dias.flatMap((d) => d.saidas.flatMap((s) => s.nomes))

describe('calendário', () => {
  it('setembro de 2026 sai com os mesmos dias do programa original', () => {
    const m = gerarMes('2026-09', regrasPadrao())
    expect(m.dias.map((d) => Number(d.data.slice(8)))).toEqual([1, 3, 5, 6, 10, 12, 13, 17, 19, 20, 24, 26, 27])
    expect(porSemanas(m.dias).map((s) => s.length)).toEqual([4, 3, 3, 3])
    expect(m.dias[2].saidas.map((s) => s.hora)).toEqual(['09:30', '14:30'])
    expect(m.dias[3].locais).toHaveLength(2)
  })
  it('agosto de 2026 começa num sábado e tem cinco semanas', () => {
    const m = gerarMes('2026-08', regrasPadrao())
    expect(porSemanas(m.dias).map((s) => s.length)).toEqual([2, 4, 3, 3, 3])
  })
  it('a última ocorrência funciona em meses de quatro e de cinco semanas', () => {
    const r = [{ ...regrasPadrao()[2], ocorrencias: [-1] }]
    expect(gerarMes('2026-08', r).dias.map((d) => d.data)).toEqual(['2026-08-29'])
    expect(gerarMes('2026-02', r).dias.map((d) => d.data)).toEqual(['2026-02-28'])
  })
  it('a mudança da hora não salta nem repete dias', () => {
    const todos = [0, 1, 2, 3, 4, 5, 6].map((dia) => ({ ...regrasPadrao()[1], dia: dia as 0 }))
    for (const c of ['2026-03', '2026-10']) expect(gerarMes(c, todos).dias).toHaveLength(31)
  })
  it('regerar mantém os nomes e as anulações', () => {
    const e = preparar()
    e.meses['2026-09'].dias[0].saidas[0].nomes[0] = { t: 'Convidado' }
    e.meses['2026-09'].dias[1].anulado = { motivo: 'Assembleia' }
    const novo = regerarMes(e.meses['2026-09'], e.regras)
    expect(novo.dias[0].saidas[0].nomes[0].t).toBe('Convidado')
    expect(novo.dias[1].anulado?.motivo).toBe('Assembleia')
  })
  it('feriados móveis', () => {
    expect(feriado('2026-04-03')).toBe('Sexta-feira Santa')
    expect(feriado('2026-04-05')).toBe('domingo de Páscoa')
    expect(feriado('2026-06-04')).toBe('Corpo de Deus')
  })
})

describe('distribuição', () => {
  it('preenche tudo, sem repetir no mesmo dia e com diferença máxima de uma saída', () => {
    const e = preparar()
    const r = distribuir(e, '2026-09')
    e.meses['2026-09'] = r.mes
    expect(r.porResolver).toBe(0)
    expect(lugares(e).some(vazio)).toBe(false)
    // São poucas pessoas para tantas saídas, e por isso alguém tem de voltar antes das duas semanas.
    expect(verificar({ ...e, opcoes: { descanso: 0 } }, '2026-09', '2026-09-01')).toEqual([])
    const n = e.pessoas.filter((p) => p.entra.includes('saidas')).map((d) => usos(e.meses).get(d.id)?.length ?? 0)
    expect(Math.max(...n) - Math.min(...n)).toBeLessThanOrEqual(1)
  })
  it('equilibra ao longo de seis meses', () => {
    const e = estadoExemplo()
    for (const c of ['2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12']) { preparar(c, e); e.meses[c] = distribuir(e, c).mes }
    const n = e.pessoas.filter((p) => p.entra.includes('saidas')).map((d) => usos(e.meses).get(d.id)?.length ?? 0)
    expect(Math.max(...n) - Math.min(...n)).toBeLessThanOrEqual(3)
  })
  it('nunca escolhe ausentes, nem passa limites, nem mexe no que já estava escrito', () => {
    const e = preparar()
    e.pessoas[0].ausencias = [{ id: 'a', de: '2026-09-01', ate: '2026-09-15' }]
    e.pessoas[1].maxMes = 1
    e.pessoas[2].tardes = []
    e.pessoas[3].manhas = [0]; e.pessoas[3].tardes = [0]
    e.meses['2026-09'].dias[0].saidas[0].nomes[0] = { t: 'Visitante' }
    e.meses['2026-09'] = distribuir(e, '2026-09').mes
    const u = usos(e.meses)
    expect(u.get(e.pessoas[0].id)!.every((x) => x.data > '2026-09-15')).toBe(true)
    expect(u.get(e.pessoas[1].id)!.length).toBeLessThanOrEqual(1)
    expect(u.get(e.pessoas[2].id)!.every((x) => x.hora < '13:00')).toBe(true)
    expect(u.get(e.pessoas[3].id)!.every((x) => new Date(x.data).getUTCDay() === 0)).toBe(true)
    expect(e.meses['2026-09'].dias[0].saidas[0].nomes[0].t).toBe('Visitante')
  })
  it('deixa por atribuir quando ninguém pode', () => {
    const e = preparar()
    e.pessoas = [{ ...novaPessoa('Só um'), manhas: [6], tardes: [6] }]
    const r = distribuir(e, '2026-09')
    expect(r.porResolver).toBeGreaterThan(0)
    e.meses['2026-09'] = r.mes
    expect(verificar(e, '2026-09', '2026-09-01').some((a) => a.nivel === 'falta')).toBe(true)
  })
  it('apanha a mesma pessoa em dois sítios à mesma hora, mesmo escrita à mão', () => {
    const e = preparar()
    e.meses['2026-09'].dias[3].saidas[0].nomes = [{ t: 'Fulano' }, { t: 'fulano ' }]
    expect(verificar(e, '2026-09', '2026-09-01')[0]).toMatchObject({ nivel: 'erro' })
  })
})

describe('folha e cópias', () => {
  it('título com mês e ano', () => expect(tituloFolha(FOLHA_PADRAO.titulo, '2026-09')).toBe('SAÍDAS AO CAMPO - SETEMBRO 2026'))
  for (const modelo of ['classico', 'semanas', 'lista'] as const)
    for (const papel of ['a4', 'letter'] as const)
      it(`o pior mês cabe numa página (${modelo}, ${papel})`, () => {
        const e = estadoExemplo()
        e.regras[0].ocorrencias = []
        e.regras.push({ ...e.regras[1], id: 'x', dia: 3, horas: ['10:00', '18:00'] })
        preparar('2026-08', e)
        e.meses['2026-08'].dias.forEach((d) => (d.nota = 'Levar convites'))
        const c = compor(e.meses['2026-08'], e.pessoas, { ...FOLHA_PADRAO, modelo, papel, rodape: 'Rodapé' }, medir)
        for (const el of c.elementos) {
          if (el.t === 'ret') expect(el.y + el.h).toBeLessThanOrEqual(c.altura + 0.01)
          if (el.t === 'texto') { expect(el.y).toBeLessThan(c.altura - 20); expect(el.x).toBeGreaterThan(20); expect(el.x + el.largura).toBeLessThan(c.largura - 20) }
        }
      })
  it('o PDF volta a abrir com os mesmos dados', async () => {
    const e = preparar()
    e.meses['2026-09'].dias[0].saidas[0].nomes[0] = { t: 'João Ação Õ' }
    const comp = compor(e.meses['2026-09'], e.pessoas, e.folha, medir)
    const pdf = await gerarPdf(comp, letras, 't', { app: 'saidas-ao-campo', versao: 1, mes: e.meses['2026-09'], folha: e.folha })
    const lido = await lerPdf(pdf)
    expect(lido?.mes.dias[0].saidas[0].nomes[0].t).toBe('João Ação Õ')
    expect(lido?.mes.dias).toHaveLength(13)
  })
  it('a cópia de segurança dá a volta completa e rejeita lixo', () => {
    const e = preparar()
    expect(JSON.parse(JSON.stringify(lerEstado(JSON.parse(JSON.stringify(e)))))).toEqual(JSON.parse(JSON.stringify(e)))
    for (const lixo of [null, 3, {}, { versao: 3, meses: {} }, []]) expect(() => lerEstado(lixo)).toThrow()
    expect(lerEstado({ versao: 1, meses: {} }).folha).toEqual(estadoVazio().folha)
  })
})
