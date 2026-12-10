import { execFileSync } from 'node:child_process'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { gerarMes } from '../src/dados/calendario'
import { distribuir, textoNome } from '../src/dados/distribuir'
import { estadoExemplo } from '../src/dados/inicial'
import { escreverExcel, lerLivro } from '../src/folha/excel'
import { lerPaginas, lerPrograma, type Pedaco } from '../src/folha/lerAntigo'

describe('Excel', () => {
  it('o que se escreve volta a ler-se igual', async () => {
    const e = estadoExemplo(new Date(2026, 11, 10))
    e.pessoas[0].nome = 'Abel & <Filho>'
    e.meses['2027-01'] = gerarMes('2027-01', e.regras)
    const mes = distribuir(e, '2027-01').mes
    mes.dias[1].nota = 'Levar convites'
    mes.dias[2] = { ...mes.dias[2], anulado: { motivo: 'Congresso' } }
    const bytes = escreverExcel(mes, 'SAÍDAS AO CAMPO - JANEIRO 2027', e.pessoas, e.folha)
    const pasta = mkdtempSync(join(tmpdir(), 'saidas-'))
    writeFileSync(join(pasta, 'a.xlsx'), bytes)
    expect(() => execFileSync('unzip', ['-tq', join(pasta, 'a.xlsx')])).not.toThrow()
    const folhas = await lerLivro(bytes)
    expect(folhas).toHaveLength(1)
    const lido = lerPrograma(folhas[0].pedacos)!
    const plano = (m: typeof mes) => m.dias.map((d) => d.anulado ? [d.data, d.anulado.motivo] : [d.data, d.nota, d.locais, d.saidas.map((s) => [s.hora, s.nomes.map((n) => textoNome(n, e.pessoas))])])
    expect(lido.duvidas).toEqual([])
    expect(plano(lido.mes)).toEqual(plano(mes))
  })
  it('um ficheiro que não é do Excel dá erro e não encrava', async () => { await expect(lerLivro(new Uint8Array(40))).rejects.toThrow() })
})

describe('programas antigos em PDF', () => {
  const t = (txt: string, x: number, y: number, w = txt.length * 5): Pedaco => ({ txt, x, y, w })
  const dia = (nome: string, n: string, hora: string, quem: Pedaco[], y: number) => [t(nome, 80, y), t('SALÃO', 330, y), t(n, 90, y + 15), t(hora, 150, y + 15), ...quem]
  it('lê as duas páginas do mesmo mês e as horas escritas como 10h', () => {
    const l = lerPaginas([
      { alto: 800, pedacos: [t('SAÍDAS AO CAMPO - SETEMBRO 2026', 200, 50), ...dia('Quinta-feira', '3', '10h', [t('Rui Dias', 330, 115)], 100)] },
      { alto: 800, pedacos: dia('Quinta-feira', '10', '15H30', [t('Ivo Reis', 330, 75)], 60) },
    ])
    expect(l).toHaveLength(1)
    expect(l[0].mes.dias.map((d) => [d.data, d.saidas[0].hora, d.saidas[0].nomes[0].t])).toEqual([['2026-09-03', '10:00', 'Rui Dias'], ['2026-09-10', '15:30', 'Ivo Reis']])
  })
  it('lê um mês em cada página', () => {
    const pagina = (m: string, n: string) => ({ alto: 800, pedacos: [t(`SAÍDAS AO CAMPO - ${m} 2026`, 200, 50), ...dia('Quinta-feira', n, '15:00', [t('Rui Dias', 330, 115)], 100)] })
    expect(lerPaginas([pagina('SETEMBRO', '3'), pagina('OUTUBRO', '1')]).map((l) => l.mes.chave)).toEqual(['2026-09', '2026-10'])
  })
  it('junta um nome partido em duas linhas e avisa', () => {
    const l = lerPrograma([t('SETEMBRO 2026', 200, 50), ...dia('Quinta-feira', '3', '15:00', [t('Bartolomeu Exemplo', 320, 108), t('da Silva', 340, 122)], 100)])!
    expect(l.mes.dias[0].saidas[0].nomes).toEqual([{ t: 'Bartolomeu Exemplo da Silva' }])
    expect(l.duvidas).toHaveLength(1)
  })
  it('um dia que não percebe nunca desaparece calado', () => {
    const l = lerPrograma([t('SETEMBRO 2026', 200, 50), ...dia('Quinta-feira', '3', '15:00', [], 100), ...dia('Sábado', '5', 'manhã', [], 140), t('Domingo', 80, 180), t('Sem saída, Congresso', 300, 180), t('6', 90, 195)])!
    expect(l.mes.dias.map((d) => d.data)).toEqual(['2026-09-03', '2026-09-06'])
    expect(l.mes.dias[1].anulado).toEqual({ motivo: 'Congresso' })
    expect(l.duvidas.join()).toContain('horas do dia 5')
  })
})
