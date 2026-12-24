import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Encontro, Estado, Sexo } from '../src/dados/tipos'

/** O servidor a fingir. Sabe o que os anciãos escreveram e só diz que lugares saltar. */
const servidor = vi.hoisted(() => ({ pedidos: [] as { papel: string; pessoa: string; com?: string }[][], impede: (_: { papel: string; pessoa: string; com?: string }): boolean => false, veIndicacoes: false }))
vi.mock('../src/dados/nuvem', () => ({
  veIndicacoes: () => servidor.veIndicacoes, useNuvem: () => ({}),
  nuvemAtual: () => ({ ligacao: 'dentro', sessao: { eu: { pode: ['designacoes'] } } }),
}))
vi.mock('../src/dados/api', () => ({
  pedir: async (_m: string, _c: string, { nomes }: { nomes: { papel: string; pessoa: string; com?: string }[] }) => { servidor.pedidos.push(nomes); return { saltar: nomes.flatMap((n, i) => (servidor.impede(n) ? [i] : [])) } },
}))

const { estadoVazio } = await import('../src/dados/inicial')
const { novaPessoa } = await import('../src/dados/pessoas')
const { encontroNovo, postosDe } = await import('../src/dados/reunioes')
const { SALTAR, verificarReuniao } = await import('../src/dados/designar')

function comecar(): { e: Estado; x: Encontro } {
  const e = estadoVazio()
  const grupo = (n: number, nome: string, cargos: string[], sexo: Sexo) => Array.from({ length: n }, (_, i) => novaPessoa(`${nome}${i}`, { id: `${nome}${i}`, cargos, sexo }))
  e.pessoas = [...grupo(6, 'anciao', ['anciao'], 'h'), ...grupo(6, 'servo', ['servo'], 'h'), ...grupo(12, 'irmao', ['som', 'palco', 'microfones', 'indicador'], 'h'), ...grupo(10, 'irma', [], 'm')]
  return { e, x: encontroNovo(e, '2027-01-04', 'meio') }
}
const nomes = (x: Encontro) => postosDe(x).map((p) => p.nome.d)

describe('as indicações dos anciãos para quem não é ancião', () => {
  let m: typeof import('../src/dados/indicacoes')
  beforeEach(async () => { vi.resetModules(); servidor.pedidos = []; servidor.impede = () => false; servidor.veIndicacoes = false; m = await import('../src/dados/indicacoes') })

  it('propõe sem os nomes que o servidor manda saltar', async () => {
    const { e, x } = comecar(), leitor = (y: Encontro) => y.partes.find((p) => p.papel === 'leitura')!.quem.d!
    const antes = leitor((await m.proporComIndicacoes(e, x, 0)).encontro)
    vi.resetModules(); m = await import('../src/dados/indicacoes')
    servidor.impede = (n) => n.pessoa === antes && n.papel === 'leitura'
    const r = await m.proporComIndicacoes(e, x, 0)
    expect(leitor(r.encontro)).not.toBe(antes)
    expect(r.faltam).toEqual([])
    expect(e.limites).toEqual([])
  })
  it('separa duas pessoas que não ficam juntas, sem as tirar das outras partes', async () => {
    const { e, x } = comecar(), par = (y: Encontro) => { const p = y.partes.find((q) => q.com?.d)!; return [p.quem.d!, p.com!.d!] }
    const [a, b] = par((await m.proporComIndicacoes(e, x, 0)).encontro)
    vi.resetModules(); m = await import('../src/dados/indicacoes')
    const juntos = (p: string, q?: string) => (p === a && q === b) || (p === b && q === a)
    servidor.impede = (n) => juntos(n.pessoa, n.com)
    const r = (await m.proporComIndicacoes(e, x, 0)).encontro
    expect(r.partes.some((p) => p.com && juntos(p.quem.d!, p.com.d))).toBe(false)
    expect(nomes(r)).toEqual(expect.arrayContaining([a]))
  })
  it('avisa de um nome posto à mão sem dizer de onde vem', async () => {
    const { e, x } = comecar(), y = (await m.proporComIndicacoes(e, x, 0)).encontro, id = y.partes[2].quem.d!
    vi.resetModules(); m = await import('../src/dados/indicacoes')
    servidor.impede = (n) => n.pessoa === id
    await m.perguntar('2027-01-06', m.perguntasDaReuniao(y))
    const avisos = verificarReuniao(m.comIndicacoes(e), y).filter((a) => a.texto.includes(id))
    expect(avisos.length).toBeGreaterThan(0)
    for (const a of avisos) { expect(a.texto).toContain(SALTAR); expect(a.texto).not.toMatch(/anci[ãa]os? pediram/) }
  })
  it('não pergunta duas vezes o mesmo, e um ancião não pergunta nada', async () => {
    const { e, x } = comecar(), y = (await m.proporComIndicacoes(e, x, 0)).encontro
    expect(servidor.pedidos).toHaveLength(1)
    expect(await m.perguntar('2027-01-06', m.perguntasDaReuniao(y))).toBe(false)
    expect(servidor.pedidos).toHaveLength(1)
    servidor.veIndicacoes = true
    await m.proporComIndicacoes(e, comecar().x, 5)
    expect(servidor.pedidos).toHaveLength(1)
  })
})
