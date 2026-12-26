import { useEffect, useLayoutEffect, useRef, useState, type ComponentType } from 'react'
import { abrirFicheiro, Copias } from './ecras/Copias'
import { AspetoFolha } from './ecras/AspetoFolha'
import { PaginaAssistencia } from './ecras/Assistencia'
import { ContaEu } from './ecras/ContaEu'
import { PaginaContas } from './ecras/Contas'
import { AceitarConvite, CriarCongregacao, Entrar } from './ecras/Entrar'
import { Escalas } from './ecras/Escalas'
import { Eventos } from './ecras/Eventos'
import { Grupos } from './ecras/Grupos'
import { Horario } from './ecras/Horario'
import { Inicio, Porta } from './ecras/Inicio'
import { PaginaLimpeza } from './ecras/Limpeza'
import { Lembretes } from './ecras/Lembretes'
import { Meses } from './ecras/Meses'
import { AsMinhas, grupoDoMeu, Meu, MeuGrupoECongregacao, useMeu, VerComoOutra } from './ecras/Meu'
import { Oradores } from './ecras/Oradores'
import { Pessoas } from './ecras/Pessoas'
import { Programa } from './ecras/Programa'
import { Publico } from './ecras/Publico'
import { Reunioes } from './ecras/Reunioes'
import { Territorios } from './ecras/Territorios'
import { chaveMes, mesDe } from './dados/calendario'
import { distribuir } from './dados/distribuir'
import { oMeuGrupo } from './dados/grupos'
import { eExemplo, estadoExemplo, estadoVazio, regrasPadrao, tarefasPadrao } from './dados/inicial'
import { desfazer, mudar, refazer, useLoja } from './dados/loja'
import { parado } from './ui/movimento'
import { editor, podeTudo, sincronizar, soContas, useNuvem, verSessao } from './dados/nuvem'
import { useVerComo } from './dados/ver-como'
import { emBaixo, ir, podeVer, ROTAS, useEcra, ZONAS, type Ecra, type Rota } from './rotas'
import { avisar, Botao, BotaoIcone, dizer, EscolherFicheiro, Recado, useLargo } from './ui/base'
import { Icone } from './ui/Icone'
import { Marca } from './ui/Marca'
import { NOME } from './nome'
import { QuemSou } from './ui/QuemSou'

interface DoEcra { chave: string; setChave: (c: string) => void; abrirMes: (c?: string) => void }
/** O que cada rota mostra. O TypeScript não deixa nenhuma de fora. */
const ECRAS: Record<Ecra, ComponentType<DoEcra>> = {
  inicio: Inicio, programa: Programa, pessoas: Pessoas, semana: Horario, eventos: Eventos, folha: AspetoFolha, grupos: Grupos, territorios: Territorios, publico: Publico, lembretes: Lembretes, escalas: Escalas, limpeza: PaginaLimpeza,
  reunioes: () => <Reunioes />,
  designacoes: () => <AsMinhas />,
  oradores: () => <Oradores />,
  congregacao: () => <MeuGrupoECongregacao />,
  assistencia: () => <PaginaAssistencia />,
  conta: () => <ContaEu />,
  contas: () => <PaginaContas />,
  meses: ({ abrirMes }) => <Meses abrir={abrirMes} />,
  copias: ({ abrirMes }) => <Copias abriu={abrirMes} />,
  mais: () => <Porta />,
}

const doConvite = () => new URLSearchParams(location.hash.slice(1)).get('convite')

export function App() {
  const n = useNuvem()
  const loja = useLoja()
  const [convite, setConvite] = useState(doConvite), comoOutra = useVerComo()
  const [criar, setCriar] = useState(false)
  useEffect(() => {
    const f = () => { const c = doConvite(); if (c) setConvite(c) }
    window.addEventListener('hashchange', f)
    return () => window.removeEventListener('hashchange', f)
  }, [])
  useEffect(() => { if (n.ligacao === 'dentro') setCriar(false) }, [n.ligacao])
  const temDados = loja.atual.pessoas.length > 0 || Object.keys(loja.atual.meses).length > 0

  if (convite && n.ligacao !== 'sem-servidor') return <><AceitarConvite convite={convite} acabar={() => { history.replaceState(null, '', location.pathname); setConvite(null) }} /><Recado /></>
  if (n.ligacao === 'a-ver') return <main className="entrada"><Marca grande /><p className="so-leitor">A abrir</p></main>
  if (n.ligacao === 'sem-rede') return <main className="entrada"><Marca grande /><h1>Sem ligação</h1><p>Não deu para falar com o servidor. Vê se tens internet e tenta outra vez.</p><Botao tipo="forte" onClick={() => void verSessao()}>Tentar outra vez</Botao></main>
  if (n.ligacao === 'fora' || n.ligacao === 'acabou') return <>{criar && n.ligacao === 'fora' ? <CriarCongregacao voltar={() => setCriar(false)} temDados={temDados} /> : <Entrar criar={() => setCriar(true)} />}<Recado /></>
  if (n.ligacao === 'dentro' && !editor(n.sessao)) return <Meu />
  if (n.aReceber) return n.estado === 'sem-rede' || n.estado === 'erro'
    ? <main className="entrada"><Marca grande /><h1>Falta trazer o programa</h1><p>{n.estado === 'erro' ? `O servidor não respondeu bem. ${n.erro ?? ''}` : 'Entraste, mas a internet falhou antes de chegar o que está guardado. Assim que voltar, abre.'}</p><Botao tipo="forte" onClick={() => void sincronizar()}>Tentar outra vez</Botao></main>
    : <main className="entrada"><Marca grande /><p>A trazer o programa para este aparelho.</p></main>
  if (comoOutra && n.ligacao === 'dentro') return <VerComoOutra key={comoOutra.pessoa} quem={comoOutra} />
  return <Trabalho />
}

function Trabalho() {
  const loja = useLoja()
  const n = useNuvem()
  const ecra = useEcra(), fone = !useLargo(720)
  const [chave, setChaveCrua] = useState(() => { const c = localStorage.getItem('saidas-mes'); return c && /^\d{4}-\d{2}$/.test(c) ? c : chaveMes(new Date()) })
  const setChave = (c: string) => { setChaveCrua(c); try { localStorage.setItem('saidas-mes', c) } catch { /* só perde o último mês visto */ } }

  useEffect(() => {
    const f = (ev: KeyboardEvent) => {
      if (!(ev.metaKey || ev.ctrlKey) || ev.key.toLowerCase() !== 'z') return
      if (ev.target instanceof HTMLElement && ev.target.closest('input:not([type=checkbox]),textarea')) return
      ev.preventDefault()
      ev.shiftKey ? refazer() : desfazer()
    }
    window.addEventListener('keydown', f)
    return () => window.removeEventListener('keydown', f)
  }, [])

  useEffect(() => { if (n.recado) avisar(n.recado) }, [n.recado])

  const e = loja.atual
  const abrirMes = (c?: string) => { if (c) setChave(c); ir('programa') }
  const ligada = n.ligacao === 'dentro'
  // Quem só administra as contas não recebe os grupos, e o dele vem do servidor. Nos outros sai daqui, para mudar logo que se mude.
  const { meu } = useMeu(soContas(n)), eu = ligada ? e.pessoas.find((p) => p.id === n.sessao?.eu?.pessoa) : undefined
  const quemSou = (classe: string) => eu && <QuemSou classe={classe} nome={eu.nome} grupo={soContas(n) ? grupoDoMeu(meu) : oMeuGrupo(e, eu.id)} abrir={() => ir('conta')} />
  const pode = (v: Ecra) => { const r = ROTAS.find((x) => x.v === v); return !r || podeVer(r, n) }
  // A marca do menu vai para o ecrã onde se está. Mede-se porque os nomes não têm todos o mesmo tamanho.
  const menu = useRef<HTMLElement>(null), pilha = useRef<HTMLSpanElement>(null)
  const marcar = () => {
    const p = pilha.current, a = [...(menu.current?.querySelectorAll<HTMLElement>('a[aria-current]') ?? [])].find((x) => x.offsetParent)
    if (!p) return
    p.classList.toggle('posta', !!a)
    if (!a) return
    Object.assign(p.style, { transform: `translate(${a.offsetLeft}px, ${a.offsetTop}px)`, width: `${a.offsetWidth}px`, height: `${a.offsetHeight}px` })
    if (!p.classList.contains('anda')) requestAnimationFrame(() => p.classList.add('anda'))
  }
  useLayoutEffect(marcar)
  useEffect(() => { const r = new ResizeObserver(marcar); if (menu.current) r.observe(menu.current); return () => r.disconnect() }, [])
  // Se o menu não couber todo, corre até ao ecrã onde se está, sem ficar tapado pelo que está preso em baixo.
  useEffect(() => {
    const m = menu.current, a = [...(m?.querySelectorAll<HTMLElement>('a[aria-current]') ?? [])].find((x) => x.offsetParent)
    if (!m || !a || m.scrollHeight <= m.clientHeight) return
    const baixo = m.scrollTop + m.clientHeight - (m.querySelector<HTMLElement>('.voltas')?.offsetHeight ?? 0) - 24, fim = a.offsetTop + a.offsetHeight
    if (a.offsetTop < m.scrollTop) m.scrollTo({ top: a.offsetTop - 60, behavior: parado() ? 'auto' : 'smooth' })
    else if (fim > baixo) m.scrollTo({ top: m.scrollTop + fim - baixo, behavior: parado() ? 'auto' : 'smooth' })
  }, [ecra])
  const [verDefinicoes, setVerDefinicoes] = useState(false)
  const virgem = pode('programa') && !e.regras.length && !Object.keys(e.meses).length && e.pessoas.length <= (ligada ? 1 : 0)

  if (virgem)
    return (
      <main className="entrada">
        <Marca grande />
        <h1>{NOME}</h1>
        <p>O programa do mês feito em poucos toques, pronto a imprimir e a enviar.</p>
        {loja.falhaLer && <p className="faixa erro" role="alert"><Icone n="aviso" t={20} />Não foi possível ler o que estava guardado. Se tiveres uma cópia, abre-a.</p>}
        <div className="botoes">
          <Botao tipo="forte" onClick={() => { mudar((x) => { x.regras = regrasPadrao(); x.tarefas = tarefasPadrao() }); ir('semana') }}>Começar</Botao>
          {podeTudo(n) && <EscolherFicheiro icone="copias" aceita=".json,.pdf,application/json,application/pdf" escolher={(f) => abrirFicheiro(f).then(abrirMes)}>Abrir uma cópia</EscolherFicheiro>}
        </div>
        {!ligada && <button type="button" className="ligacao" onClick={() => { mudar((x) => { Object.assign(x, estadoExemplo()); x.meses[chave] = mesDe(x, chave); x.meses[chave] = distribuir(x, chave).mes }); ir('inicio') }}>Ver com um exemplo</button>}
        <small>{ligada ? `${n.sessao?.congregacao}. Tudo fica guardado na tua conta.` : 'Tudo fica guardado só neste aparelho.'}</small>
        <Recado />
      </main>
    )

  const ve = pode(ecra) ? ecra : 'inicio', Ecra = ECRAS[ve]
  const rotas = ROTAS.filter((r) => podeVer(r, n)), baixo = emBaixo(n, fone), zona = ROTAS.find((r) => r.v === ve)?.zona
  /** Os ecrãs que não estão no menu do telemóvel e do tablet voltam a Mais. */
  const dentroDeMais = !baixo.some((r) => r.v === ve)
  const item = (r: Pick<Rota, 't' | 'curto' | 'i' | 'ajuda'> & { v: Ecra }, ativo: boolean) => <a key={r.v} href={`#${r.v}`} title={r.ajuda || undefined} aria-current={ativo ? 'page' : undefined}><Icone n={r.i} /><span>{r.t}</span></a>
  return (
    <div className="app">
      <nav aria-label="Principal" ref={menu}>
        <span className="pilha" aria-hidden="true" ref={pilha} />
        <div className="marca"><Marca /><span>{NOME}</span></div>
        {quemSou('so-barra')}
        {/* No telemóvel e no tablet só os principais. No computador todos, arrumados por zonas. */}
        <div className="so-estreito menu-curto">
          {baixo.map((r) => item({ ...r, t: r.curto ?? r.t }, ve === r.v))}
          {rotas.length > baixo.length && item({ v: 'mais', t: 'Mais', i: 'outros', ajuda: '' }, dentroDeMais)}
        </div>
        {ZONAS.map((z) => {
          const l = rotas.filter((r) => r.zona === z.v), abre = z.v === 'definicoes', aberta = !abre || verDefinicoes || zona === z.v
          return l.length > 0 && (
            <div className="so-barra zona-menu" key={z.v} role="group" aria-label={z.t || undefined}>
              {abre ? <button type="button" className="titulo-zona" aria-expanded={aberta} disabled={zona === z.v} onClick={() => setVerDefinicoes(!verDefinicoes)}>{z.t}<Icone n="baixo" t={18} /></button> : z.t && <h2 className="titulo-zona">{z.t}</h2>}
              {aberta && l.map((r) => item(r, ve === r.v))}
            </div>
          )
        })}
        <div className="voltas">
          {ligada && <EstadoNuvem />}
          {!soContas(n) && <BotaoIcone icone="desfazer" rotulo="Desfazer" disabled={!loja.passado.length} onClick={desfazer} />}
          {!soContas(n) && <BotaoIcone icone="refazer" rotulo="Refazer" disabled={!loja.futuro.length} onClick={refazer} />}
        </div>
      </nav>
      <div className="corpo">
      {quemSou('so-estreito')}
      <main key={ve}>
        {!ligada && eExemplo(e) && <div className="faixa exemplo" role="status"><Icone n="aviso" t={20} /><span><strong>Isto é um exemplo.</strong> As pessoas são inventadas e nada disto é a sério.</span><Botao onClick={() => { mudar((x) => { Object.assign(x, estadoVazio()) }); dizer('Saíste do exemplo.', true) }}>Sair do exemplo</Botao></div>}
        {loja.falhaGuardar && <p className="faixa erro" role="alert"><Icone n="aviso" t={20} />O aparelho não deixou guardar a última mudança. Guarda uma cópia já, em Cópias de segurança.</p>}
        {ligada && n.estado === 'sem-rede' && <p className="faixa falta em-cima" role="status"><Icone n="semrede" t={20} />Sem ligação. Podes continuar, e segue tudo quando voltar a internet.</p>}
        {ligada && n.estado === 'erro' && <div className="faixa erro em-cima" role="alert"><Icone n="aviso" t={20} /><span>O servidor não aceitou a última mudança. {n.erro}</span><Botao onClick={() => void sincronizar()}>Tentar outra vez</Botao></div>}
        {dentroDeMais && ve !== 'mais' && <a className="voltar so-estreito" href="#mais"><Icone n="esquerda" t={18} />Mais</a>}
        <Ecra chave={chave} setChave={setChave} abrirMes={abrirMes} />
      </main>
      </div>
      <Recado />
    </div>
  )
}

function EstadoNuvem() {
  const { estado } = useNuvem()
  return <small className="nuvem" role="status">{{ guardado: 'Guardado', 'a-guardar': 'A guardar', 'sem-rede': 'Sem ligação', erro: 'Por guardar' }[estado]}</small>
}
