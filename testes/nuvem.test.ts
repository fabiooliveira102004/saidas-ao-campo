import { beforeEach, describe, expect, it, vi } from 'vitest'

// Um servidor de faz de conta, com as respostas que cada teste quiser.
let pedidos: string[], responder: (caminho: string, corpo: any) => Response | Promise<Response>
const json = (x: unknown, status = 200) => new Response(JSON.stringify(x), { status, headers: { 'content-type': 'application/json' } })
const esperar = (ms = 60) => new Promise((r) => setTimeout(r, ms))

beforeEach(() => {
  vi.resetModules()
  const guardado = new Map<string, string>()
  vi.stubGlobal('localStorage', { getItem: (k: string) => guardado.get(k) ?? null, setItem: (k: string, v: string) => void guardado.set(k, v), removeItem: (k: string) => void guardado.delete(k) })
  vi.stubGlobal('window', { addEventListener: () => {} })
  vi.stubGlobal('document', { addEventListener: () => {}, visibilityState: 'visible' })
  pedidos = []
  vi.stubGlobal('fetch', async (url: string, o: RequestInit) => {
    const caminho = url.replace('./api', '')
    pedidos.push(caminho)
    return responder(caminho, o.body ? JSON.parse(o.body as string) : undefined)
  })
})
const sessao = { ligado: true, congregacao: 'Teste', eu: { pessoa: 'p1', email: 'a@exemplo.test', temSenha: true, pode: ['programa', 'pessoas', 'territorios', 'servico', 'contas'] } }

describe('ligação ao servidor', () => {
  it('uma congregação vazia não fica a pedir sem parar', async () => {
    responder = (c) => (c === '/sessao' ? json(sessao) : json({ ate: 0, acessos: 'x', tudo: true, novos: [], conflitos: [] }))
    const { entrou, nuvemAtual } = await import('../src/dados/nuvem')
    await entrou()
    await esperar(150)
    expect(pedidos.filter((x) => x === '/sincronizar').length).toBeLessThanOrEqual(5)
    expect(nuvemAtual().aReceber).toBe(false)
  })
  it('um navegador que não guarda a entrada diz isso, e não apaga o que está no aparelho', async () => {
    responder = () => json({ ligado: false })
    const { entrou, nuvemAtual } = await import('../src/dados/nuvem'), { novaPessoa } = await import('../src/dados/pessoas'), { estadoAtual, substituir } = await import('../src/dados/loja'), { estadoVazio } = await import('../src/dados/inicial')
    substituir({ ...estadoVazio(), pessoas: [novaPessoa('Abel Moura')] })
    await expect(entrou()).rejects.toThrow('cookies')
    expect(nuvemAtual().ligacao).not.toBe('dentro')
    expect(estadoAtual().pessoas.map((p) => p.nome)).toEqual(['Abel Moura'])
  })
  it('numa congregação nova, a pessoa que a criou segue logo no primeiro pedido', async () => {
    const enviados: string[] = []
    responder = (c, corpo) => { if (c === '/sessao') return json(sessao); enviados.push(...corpo.mudancas.map((m: any) => `${m.tipo}/${m.id}`)); return json({ ate: 9, acessos: 'x', tudo: true, novos: corpo.mudancas.map((m: any) => ({ tipo: m.tipo, id: m.id, versao: 9, dados: m.dados })), conflitos: [] }) }
    const { entrou } = await import('../src/dados/nuvem'), { novaPessoa } = await import('../src/dados/pessoas'), { estadoAtual } = await import('../src/dados/loja')
    await entrou({ levar: false, eu: { ...novaPessoa('Abel Moura'), id: 'p1' } })
    await esperar()
    expect(enviados).toContain('pessoa/p1')
    expect(estadoAtual().pessoas.map((p) => p.nome)).toEqual(['Abel Moura'])
    expect(pedidos.filter((x) => x === '/sincronizar').length).toBeLessThanOrEqual(2)
  })
  it('um servidor ocupado ou em baixo nunca parece uma app vazia sem servidor', async () => {
    const { verSessao, nuvemAtual } = await import('../src/dados/nuvem')
    responder = () => json({ erro: 'Foram muitos pedidos seguidos.' }, 429)
    await verSessao(); expect(nuvemAtual().ligacao).toBe('sem-rede')
    responder = () => json({ ligado: false })
    await verSessao(); expect(nuvemAtual().ligacao).toBe('fora')
    responder = () => new Response('<html>', { status: 500, headers: { 'content-type': 'text/html' } })
    await verSessao(); expect(nuvemAtual().ligacao).toBe('sem-rede')
  })
  it('num endereço só com a app, trabalha neste aparelho', async () => {
    const { verSessao, nuvemAtual } = await import('../src/dados/nuvem')
    responder = () => new Response('<html>', { status: 404, headers: { 'content-type': 'text/html' } })
    await verSessao(); expect(nuvemAtual().ligacao).toBe('sem-servidor')
  })
  it('o que o servidor recusa volta ao sítio e o resto segue', async () => {
    const tem = { tipo: 'pessoa', id: 'rui', versao: 3, dados: { nome: 'Rui Dias', entra: [] } }
    let volta = 0
    responder = (c, corpo) => {
      if (c === '/sessao') return json(sessao)
      volta++
      if (volta === 1) return json({ ate: 3, acessos: 'x', tudo: true, novos: [tem], conflitos: [], recusados: [], comConta: ['rui'] })
      const tira = corpo.mudancas.some((m: any) => m.id === 'rui' && m.dados === null)
      return json({ ate: 4, acessos: 'x', tudo: false, novos: tira ? [tem] : [], conflitos: [], recusados: tira ? ['pessoa/rui'] : [], comConta: ['rui'] })
    }
    const { entrou, sincronizar, nuvemAtual, faltaEnviar } = await import('../src/dados/nuvem'), { estadoAtual, mudar } = await import('../src/dados/loja')
    await entrou(); await esperar()
    expect(nuvemAtual().comConta).toEqual(['rui'])
    mudar((x) => { x.pessoas = [] })
    await sincronizar(); await esperar()
    expect(estadoAtual().pessoas.map((p) => p.nome)).toEqual(['Rui Dias'])
    expect(nuvemAtual().estado).toBe('guardado')
    expect(faltaEnviar()).toBe(0)
  })
  it('outra conta no mesmo aparelho não vê nada da anterior', async () => {
    const outra = { ...sessao, eu: { ...sessao.eu, pessoa: 'p2', email: 'b@exemplo.test' } }
    responder = (c) => (c === '/sessao' ? json(sessao) : json({ ate: 1, acessos: 'x', tudo: true, novos: [{ tipo: 'pessoa', id: 'p1', versao: 1, dados: { nome: 'Segredo' } }], conflitos: [] }))
    const { entrou, ANTES } = await import('../src/dados/nuvem'), { estadoAtual } = await import('../src/dados/loja')
    await entrou(); await esperar()
    expect(estadoAtual().pessoas).toHaveLength(1)
    localStorage.setItem('saidas-meu', 'Segredo')
    responder = (c) => (c === '/sessao' ? json(outra) : json({ ate: 0, acessos: 'x', tudo: true, novos: [], conflitos: [] }))
    await entrou(); await esperar()
    expect(estadoAtual().pessoas).toHaveLength(0)
    expect([localStorage.getItem(ANTES), localStorage.getItem('saidas-meu')]).toEqual([null, null])
  })
})
