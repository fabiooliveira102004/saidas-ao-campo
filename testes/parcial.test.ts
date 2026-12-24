import { beforeEach, describe, expect, it, vi } from 'vitest'
import regras from '../acessos.json'

const json = (x: unknown, status = 200) => new Response(JSON.stringify(x), { status, headers: { 'content-type': 'application/json' } })
const esperar = (ms = 80) => new Promise((r) => setTimeout(r, ms))
let guardado: Map<string, string>
// Um servidor de faz de conta que imita Trocar, Validar, QueNaoSePodeTirar e Esquecer do Sincronizar.cs.
let reg: Map<string, { v: number; d: any }>, rel: number, pode: string[], eu: { pessoa: string; email: string }, comConta: string[], falha: undefined | 'rede' | 401, recebidas: any[]
const R = regras.registos as any
const porNome = (n: any, ids: Map<string, string>): boolean => { let m = false; if (!n || typeof n !== 'object') return false; if (Array.isArray(n)) { for (const x of n) m = porNome(x, ids) || m; return m } for (const [k, v] of Object.entries(n)) { if (typeof v === 'string' && ids.has(v)) { if (k === 'd') { delete n.d; delete n.a; n.t = ids.get(v); m = true } else if (k === 'responsavel' || k === 'ajudante') { delete n[k]; m = true } } else m = porNome(v, ids) || m } return m }
function trocar(c: any) {
  const acessos = [...pode].sort().join(), conflitos: string[] = [], tirados = new Map<string, string>()
  for (const m of c.mudancas) if (!R[m.tipo].escrever.some((a: string) => pode.includes(a))) return json({ erro: 'A tua conta não pode mudar isto.' }, 403)
  recebidas.push(...c.mudancas)
  const recusados = c.mudancas.filter((m: any) => m.tipo === 'pessoa' && m.dados === null && comConta.includes(m.id)).map((m: any) => `pessoa/${m.id}`)
  for (const m of c.mudancas) { const k = `${m.tipo}/${m.id}`; if (recusados.includes(k)) continue; const a = reg.get(k); if ((a?.v ?? 0) !== m.base) { conflitos.push(k); continue } if (!a && m.dados === null) continue; if (m.tipo === 'pessoa' && m.dados === null && a?.d) tirados.set(m.id, a.d.nome); reg.set(k, { v: ++rel, d: structuredClone(m.dados) }) }
  if (tirados.size) for (const [k, r] of reg) { if (!r.d || k.startsWith('pessoa/') || k.startsWith('cargo/')) continue; const dela = /^(ausencia|resposta)/.test(k) && tirados.has(r.d.pessoa); if (!dela && !porNome(r.d, tirados)) continue; reg.set(k, { v: ++rel, d: dela ? null : r.d }) }
  const tudo = c.desde <= 0 || c.acessos !== acessos, desde = tudo ? 0 : c.desde
  const novos = [...reg].filter(([k, r]) => ((r.v > desde && [...R[k.split('/')[0]].ler, ...(R[k.split('/')[0]].soNome ?? [])].some((a: string) => pode.includes(a)) && (!tudo || r.d !== null)) || conflitos.includes(k) || recusados.includes(k))).map(([k, r]) => ({ tipo: k.split('/')[0], id: k.slice(k.indexOf('/') + 1), versao: r.v, dados: r.d && !R[k.split('/')[0]].ler.some((a: string) => pode.includes(a)) ? { nome: r.d.nome } : r.d }))
  return json({ ate: rel, acessos, tudo, novos, conflitos, recusados, comConta: pode.includes('pessoas') || pode.includes('contas') ? comConta : null })
}
const outroPoe = (k: string, d: any) => reg.set(k, { v: ++rel, d })
beforeEach(() => {
  vi.resetModules()
  guardado = new Map(); reg = new Map(); rel = 0; comConta = []; falha = undefined; recebidas = []; eu = { pessoa: 'eu', email: 'a@x.test' }
  vi.stubGlobal('localStorage', { getItem: (k: string) => guardado.get(k) ?? null, setItem: (k: string, v: string) => void guardado.set(k, v), removeItem: (k: string) => void guardado.delete(k) })
  vi.stubGlobal('window', { addEventListener: () => {} }); vi.stubGlobal('document', { addEventListener: () => {}, visibilityState: 'visible' })
  vi.stubGlobal('fetch', async (url: string, o: RequestInit) => {
    const c = url.replace('./api', '')
    if (c === '/sessao') return json({ ligado: true, congregacao: 'T', eu: { ...eu, temSenha: true, pode } })
    if (falha === 'rede') throw new TypeError('rede'); if (falha === 401) return json({ erro: 'acabou' }, 401)
    return trocar(JSON.parse(o.body as string))
  })
})
const P = (id: string, nome: string, entra: string[] = ['saidas']) => ({ id, nome, cargos: [], entra, ativo: true, dias: [0, 1, 2, 3, 4, 5, 6], periodo: 'todos', maxMes: 0 })
const mes = (chave: string, d: string) => { const dias = [{ id: 'd' + chave, data: chave + '-05', locais: ['Casa'], saidas: [{ id: 's' + chave, hora: '09:30', nomes: [{ d }] }] }]; return { chave, dias, publicado: { quando: 'x', dias: structuredClone(dias) } } }
const carregar = async () => ({ ...(await import('../src/dados/nuvem')), ...(await import('../src/dados/loja')), ...(await import('../src/dados/pessoas')), ...(await import('../src/dados/inicial')) })

const E = (id: string, nome: string, mais: object = {}) => ({ id, nome, lugares: ['Mesa'], dias: [0], feita: {}, ...mais })

describe('contas com acesso parcial e falhas de ligação', () => {
  it('quem só faz escalas continua a receber quem entra, depois de apagar uma', async () => {
    pode = ['escalas']
    outroPoe('pessoa/rui', P('rui', 'Rui', ['saidas', 'e1'])); outroPoe('escala/e1', E('e1', 'Leitor'))
    const a = await carregar(); await a.entrou(); await esperar()
    a.mudar((e) => { e.escalas = [E('e2', 'Som') as any]; for (const p of e.pessoas) p.entra = p.entra.filter((x) => x !== 'e1') })
    await a.sincronizar(); await esperar()
    outroPoe('pessoa/rui', P('rui', 'Rui', ['saidas', 'e1', 'e2']))
    await a.sincronizar(); await esperar()
    expect(a.estadoAtual().pessoas[0].entra).toContain('e2')
    expect([...reg.entries()].filter(([, r]) => r.d).map(([k]) => k)).toContain('escala/e2')
  })
  it('só quem vê tudo mexe no que toca a todas as listas', async () => {
    pode = ['programa']
    const a = await carregar(); await a.entrou(); await esperar()
    const { ROTAS, podeVer } = await import('../src/rotas'), copias = ROTAS.find((r) => r.v === 'copias')!
    expect([a.podeTudo(), podeVer(copias, a.nuvemAtual())]).toEqual([false, false])
    pode = ['programa', 'pessoas', 'territorios', 'servico', 'escalas', 'designacoes']
    await a.sincronizar(); await esperar()
    expect([a.podeTudo(), podeVer(copias, a.nuvemAtual())]).toEqual([true, true])
  })
  it('se a primeira ida falhar, não deixa trabalhar até chegar o que está guardado', async () => {
    pode = ['programa', 'pessoas']; outroPoe('pessoa/rui', P('rui', 'Rui Dias'))
    const a = await carregar(); falha = 'rede'; await a.entrou(); await esperar()
    expect(a.nuvemAtual()).toMatchObject({ ligacao: 'dentro', estado: 'sem-rede', aReceber: true })
    vi.resetModules(); vi.stubGlobal('window', { addEventListener: () => {} })
    const b = await carregar(); expect(b.nuvemAtual().aReceber).toBe(true)
    falha = undefined; await b.sincronizar(); await esperar()
    expect(b.nuvemAtual()).toMatchObject({ estado: 'guardado', aReceber: false })
    expect(b.estadoAtual().pessoas.map((p) => p.nome)).toEqual(['Rui Dias'])
  })
  it('um acesso novo aparece na volta seguinte, sem recarregar', async () => {
    pode = ['programa', 'contas']
    const a = await carregar(); await a.entrou(); await esperar()
    pode = ['programa', 'contas', 'escalas']; outroPoe('escala/e1', E('e1', 'Som'))
    await a.sincronizar(); await esperar()
    expect(a.nuvemAtual().sessao!.eu!.pode).toContain('escalas')
    expect(a.estadoAtual().escalas).toHaveLength(1)
  })
  it('quem passa a gerir só as contas fica só com os nomes, e desfazer não traz o resto de volta', async () => {
    pode = ['programa', 'pessoas', 'territorios', 'servico', 'escalas', 'contas']
    outroPoe('pessoa/rui', { ...P('rui', 'Rui Dias'), cargos: ['anciao'], maxMes: 2 }); outroPoe('mes/2026-12', mes('2026-12', 'rui')); outroPoe('escala/e1', E('e1', 'Som'))
    outroPoe('ausencia/a1', { id: 'a1', pessoa: 'rui', de: '2026-12-01', ate: '2026-12-03' }); outroPoe('grupo/g1', { id: 'g1', nome: 'Grupo 1', responsavel: 'rui' })
    outroPoe('geral/regras', [{ id: 'r1', dia: 6, horas: ['09:30'], locais: ['Casa do Rui'], quando: 'sempre', ativa: true }]); outroPoe('local/l1', { id: 'l1', nome: 'Casa do Rui', mapa: 'https://maps.example/x' })
    const a = await carregar(); await a.entrou(); await esperar()
    a.mudar((e) => { e.pessoas[0].maxMes = 3 }); await a.sincronizar(); await esperar()
    expect(a.lojaAtual().passado).not.toHaveLength(0)
    pode = ['contas']
    for (let i = 0; i < 3; i++) { await a.sincronizar(); await esperar() }
    const e = a.estadoAtual()
    expect(e.pessoas.map((p) => [p.nome, p.cargos, p.ausencias, p.maxMes])).toEqual([['Rui Dias', [], [], 0]])
    expect([Object.keys(e.meses), e.grupos, e.escalas, e.regras, e.locais]).toEqual([[], [], [], [], []])
    expect(a.lojaAtual().passado).toHaveLength(0)
    expect([...guardado.values()].join()).not.toMatch(/Casa do Rui|maps\.example|2026-12-0/)
    expect(a.soContas()).toBe(true)
    const { ROTAS, podeVer } = await import('../src/rotas')
    expect(ROTAS.filter((r) => podeVer(r, a.nuvemAtual())).map((r) => r.v)).toEqual(['inicio', 'designacoes', 'reunioes', 'congregacao', 'contas', 'conta'])
    // O que ele não vê continua todo no servidor.
    expect(reg.get('pessoa/rui')!.d).toMatchObject({ cargos: ['anciao'], maxMes: 3 })
    expect(reg.get('mes/2026-12')!.d).not.toBeNull()
    recebidas = []; await a.sincronizar(); await esperar()
    expect(recebidas).toEqual([])
  })
  it('mudarem o email a alguém não lhe apaga o que faltava enviar', async () => {
    pode = ['programa', 'pessoas']
    const a = await carregar(); await a.entrou(); await esperar()
    falha = 401; a.mudar((x) => { x.pessoas.push(a.novaPessoa('Por enviar')) }); await a.sincronizar(); await esperar()
    expect(a.nuvemAtual().ligacao).toBe('acabou')
    falha = undefined; eu = { ...eu, email: 'novo@x.test' }; await a.entrou(); await esperar()
    expect([...reg.values()].map((r) => r.d?.nome)).toContain('Por enviar')
  })
  it('se o que estava no aparelho se perder, recebe tudo em vez de apagar tudo', async () => {
    pode = ['programa', 'pessoas']; outroPoe('pessoa/rui', P('rui', 'Rui Dias')); outroPoe('mes/2026-12', mes('2026-12', 'rui'))
    const a = await carregar(); await a.entrou(); await esperar()
    for (const estraga of [() => guardado.set('saidas-ao-campo', '{estragado'), () => guardado.delete('saidas-ao-campo')]) {
      estraga(); vi.resetModules()
      const b = await carregar(); await b.sincronizar(); await esperar()
      expect(reg.get('pessoa/rui')!.d).toBeTruthy(); expect(reg.get('mes/2026-12')!.d).toBeTruthy()
      expect(b.estadoAtual().pessoas.map((p) => p.nome)).toEqual(['Rui Dias'])
    }
  })
  it('antes de tirar alguém, sabe se lhe deram conta há pouco', async () => {
    pode = ['pessoas']; outroPoe('pessoa/rui', P('rui', 'Rui Dias'))
    const a = await carregar(); await a.entrou(); await esperar()
    comConta = ['rui']; expect(a.nuvemAtual().comConta).toEqual([])
    expect(await a.emDia()).toBe(true); expect(a.nuvemAtual().comConta).toEqual(['rui'])
    falha = 'rede'; expect(await a.emDia()).toBe(false)
  })
  it('ao guardar as ausências só segue o que a pessoa mudou', async () => {
    const { mudancasDeAusencias } = await import('../src/dados/respostas')
    const l = [{ id: 'a', de: '2026-12-01', ate: '2026-12-02' }, { id: 'b', de: '2026-12-05', ate: '2026-12-06' }, { id: 'c', de: '2026-12-08', ate: '2026-12-09' }]
    expect(mudancasDeAusencias(l, [l[0], { ...l[1], ate: '2026-12-07' }, { id: 'n', de: '2026-12-20', ate: '2026-12-21' }])).toEqual({ ausencias: [{ ...l[1], ate: '2026-12-07' }, { id: 'n', de: '2026-12-20', ate: '2026-12-21' }], conhecidas: ['c'] })
  })
})

describe('o que a revisão encontrou', () => {
  it('depois de uma versão antiga, recebe primeiro e não escreve por cima do que ela não conhecia', async () => {
    pode = ['programa', 'pessoas']
    outroPoe('pessoa/rui', { ...P('rui', 'Rui'), manhas: [6], tardes: [], feriados: false }); outroPoe('local/l1', { id: 'l1', nome: 'Casa', mapa: 'https://maps.app.goo.gl/x' })
    const a = await carregar(); await a.entrou(); await esperar()
    // Como a app de antes deixava isto escrito. Sem os campos novos, sem os locais e já à frente deles.
    const m = JSON.parse(guardado.get('saidas-nuvem')!), e = JSON.parse(guardado.get('saidas-ao-campo')!)
    for (const p of [m.base['pessoa/rui'].d, e.pessoas[0]]) { delete p.manhas; delete p.tardes; delete p.feriados }
    delete m.base['local/l1']; delete m.formato; e.locais = []
    guardado.set('saidas-nuvem', JSON.stringify(m)); guardado.set('saidas-ao-campo', JSON.stringify(e)); recebidas = []
    vi.resetModules(); vi.stubGlobal('window', { addEventListener: () => {} })
    const b = await carregar(); await b.sincronizar(); await esperar()
    expect(recebidas).toEqual([])
    expect(b.estadoAtual().pessoas[0]).toMatchObject({ manhas: [6], tardes: [], feriados: false })
    expect(b.estadoAtual().locais.map((l) => l.nome)).toEqual(['Casa'])
    b.mudar((x) => { x.pessoas[0].nome = 'Rui Dias' }); await b.sincronizar(); await esperar()
    expect(reg.get('pessoa/rui')!.d).toMatchObject({ nome: 'Rui Dias', manhas: [6] })
  })
  it('quem recebe mais acessos com a app fechada não repõe a folha nem os cargos de origem', async () => {
    pode = ['contas']; outroPoe('geral/folha', { titulo: 'O nosso programa' }); outroPoe('cargo/anciao', { id: 'anciao', nome: 'Anciãos da casa', tipo: 'nomeacao' }); outroPoe('pessoa/rui', { ...P('rui', 'Rui'), manhas: [6] })
    const a = await carregar(); await a.entrou(); await esperar()
    pode = ['contas', 'pessoas', 'programa']; recebidas = []
    vi.resetModules(); vi.stubGlobal('window', { addEventListener: () => {} })
    const b = await carregar(); await b.verSessao(); await esperar()
    // O que o servidor não tinha pode ir. O que lá estava, não.
    expect(recebidas.map((m) => `${m.tipo}/${m.id}`).filter((k) => /cargo|pessoa|folha/.test(k))).toEqual([])
    expect(reg.get('geral/folha')!.d.titulo).toBe('O nosso programa')
    expect(b.estadoAtual().folha.titulo).toBe('O nosso programa')
    expect(b.estadoAtual().cargos.map((c) => c.nome)).toEqual(['Anciãos da casa'])
    expect(b.estadoAtual().pessoas[0].manhas).toEqual([6])
  })
  it('quem fica sem acessos não fica com os nomes no aparelho', async () => {
    pode = ['programa', 'pessoas']; outroPoe('pessoa/rui', P('rui', 'Rui'))
    const a = await carregar(); await a.entrou(); await esperar()
    expect(guardado.get('saidas-ao-campo')).toContain('Rui')
    pode = []; await a.verSessao(); await esperar()
    expect([guardado.get('saidas-ao-campo')?.includes('Rui'), guardado.has('saidas-nuvem')]).toEqual([false, false])
  })
  it('se outra conta entrou e a app se fechou a meio, não mistura as duas', async () => {
    pode = ['programa', 'pessoas']; outroPoe('pessoa/rui', P('rui', 'Rui'))
    const a = await carregar(); await a.entrou(); await esperar()
    eu = { pessoa: 'outro', email: 'b@x.test' }; pode = ['pessoas']; reg.clear(); outroPoe('pessoa/ana', P('ana', 'Ana'))
    vi.resetModules(); vi.stubGlobal('window', { addEventListener: () => {} })
    const b = await carregar(); recebidas = []; await b.verSessao(); await esperar()
    expect(b.estadoAtual().pessoas.map((p) => p.nome)).toEqual(['Ana'])
    expect(recebidas.filter((m) => m.id === 'rui')).toEqual([])
  })
  it('as fotografias não se guardam duas vezes, e mexer noutra coisa do local não as estraga', async () => {
    const foto = 'data:image/jpeg;base64,' + 'A'.repeat(4000)
    pode = ['programa', 'pessoas']; outroPoe('local/l1', { id: 'l1', nome: 'Casa', fotos: [foto] })
    const a = await carregar(); await a.entrou(); await esperar()
    expect(guardado.get('saidas-nuvem')).not.toContain('AAAA')
    recebidas = []; await a.sincronizar(); await esperar(); expect(recebidas).toEqual([])
    a.mudar((e) => { e.locais[0].nome = 'Casa nova' }); await a.sincronizar(); await esperar()
    expect(reg.get('local/l1')!.d).toMatchObject({ nome: 'Casa nova', fotos: [foto] })
    outroPoe('local/l1', { id: 'l1', nome: 'Casa nova', fotos: [] }); await a.sincronizar(); await esperar()
    expect(a.estadoAtual().locais[0].fotos ?? []).toEqual([])
  })
  it('sem espaço para a memória, o que se mudou não volta atrás', async () => {
    pode = ['programa', 'pessoas']; outroPoe('pessoa/rui', P('rui', 'Rui'))
    const por = localStorage.setItem
    localStorage.setItem = (k: string, v: string) => { if (k === 'saidas-nuvem' && v.includes('"recebeu"')) throw new Error('cheio'); por(k, v) }
    const a = await carregar(); await a.entrou(); await esperar()
    a.mudar((e) => { e.pessoas[0].nome = 'Rui Dias' }); await a.sincronizar(); await esperar()
    expect(a.estadoAtual().pessoas[0].nome).toBe('Rui Dias')
    expect(reg.get('pessoa/rui')!.d.nome).toBe('Rui Dias')
  })
  it('uma mudança que já não pode seguir diz-se', async () => {
    pode = ['programa', 'pessoas']; outroPoe('pessoa/rui', P('rui', 'Rui'))
    const a = await carregar(); await a.entrou(); await esperar()
    falha = 'rede'; a.mudar((e) => { e.pessoas[0].nome = 'Rui Dias' }); await a.sincronizar(); await esperar()
    falha = undefined; pode = ['programa']; await a.verSessao(); await esperar()
    expect(a.nuvemAtual().recado).toContain('ficou sem efeito')
    expect(a.estadoAtual().pessoas[0].nome).toBe('Rui')
  })
  it('se os registos ganharem campos ou tipos, o formato tem de subir', async () => {
    const { novaPessoa } = await import('../src/dados/pessoas'), { LISTAS } = await import('../src/dados/listas'), { estadoVazio } = await import('../src/dados/inicial'), { lerMes, lerOpcoes } = await import('../src/dados/leitores'), e = estadoVazio()
    // Se isto falhar, sobe o "formato" no acessos.json e no pedido dos testes do servidor, e só depois muda o que está aqui.
    expect({ formato: regras.formato, pessoa: Object.keys(novaPessoa('A')).sort(), folha: Object.keys(e.folha).sort(), opcoes: Object.keys(lerOpcoes({ feriado: '07-11', calados: ['visitas'], descanso: 3 })).sort(), listas: Object.keys(LISTAS).sort(), mes: Object.keys(lerMes('2026-01', { evitar: ['a'], foram: [{ saida: 's', era: { d: 'a' }, foi: true }], publicado: { quando: 'x', desde: 'y' } })).sort() }).toMatchInlineSnapshot(`
      {
        "folha": [
          "alturaLinha",
          "cabDia",
          "cabLocal",
          "cor",
          "corDia",
          "corManha",
          "corTarde",
          "corZoom",
          "coresHora",
          "destacarDia",
          "destacarFeriados",
          "faixas",
          "icone",
          "letra",
          "linhaVazia",
          "linhas",
          "maiusculas",
          "modelo",
          "mostrarAnulados",
          "mostrarEventos",
          "papel",
          "rodape",
          "tamanho",
          "textoPorAtribuir",
          "titulo",
        ],
        "formato": 13,
        "listas": [
          "aceite",
          "cargo",
          "discurso",
          "encontro",
          "escala",
          "evento",
          "feriado",
          "grupo",
          "indicador",
          "limite",
          "limpeza",
          "local",
          "orador",
          "pausa",
          "resposta",
          "reuniao",
          "tarefa",
          "tema",
          "territorio",
          "turno",
          "visita",
        ],
        "mes": [
          "chave",
          "dias",
          "evitar",
          "foram",
          "publicado",
        ],
        "opcoes": [
          "calados",
          "descanso",
          "feriado",
        ],
        "pessoa": [
          "ativo",
          "ausencias",
          "cargos",
          "entra",
          "feriados",
          "id",
          "manhas",
          "maxMes",
          "nome",
          "tardes",
        ],
      }
    `)
  })
})
