import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { aoMudar, desfazer } from '../dados/loja'
import { Icone, type NomeIcone } from './Icone'
import { parado, SUAVE } from './movimento'

export function Botao({ icone, children, tipo = 'normal', ...r }: { icone?: NomeIcone; tipo?: 'forte' | 'normal' | 'leve' | 'perigo' } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" {...r} className={`botao ${tipo} ${r.className ?? ''}`}>
      {icone && <Icone n={icone} t={20} />}
      {children && <span>{children}</span>}
    </button>
  )
}

export function BotaoIcone({ icone, rotulo, ...r }: { icone: NomeIcone; rotulo: string } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" {...r} className={`so-icone ${r.className ?? ''}`} aria-label={rotulo} title={rotulo}>
      <Icone n={icone} />
    </button>
  )
}

/** As janelas abertas, da mais antiga para a mais recente. Tudo o que fica fora da última não se vê nem se toca. */
let janelas: HTMLDialogElement[] = []
const aoAbrir = new Set<() => void>()
const porJanelas = (l: HTMLDialogElement[]) => { janelas = l; aoAbrir.forEach((f) => f()) }

/** Para o campo onde se começa logo a escrever quando a janela abre. Com o dedo não, porque o teclado tapava o resto antes de se ler. */
export const logo = (sim = true) => (sim ? { 'data-logo': '', autoFocus: true } : {})
const comecar = (d: HTMLElement) => {
  const c = matchMedia('(pointer: fine)').matches ? d.querySelector<HTMLInputElement>('input[data-logo]') : null
  if (c) { c.focus({ preventScroll: true }); c.select() } else d.focus({ preventScroll: true })
}
/** Abre por cima de tudo. O foco fica na janela e não no X, que no iPhone aparecia com uma moldura, como se estivesse escolhido. */
export function abrirPorCima(d: HTMLDialogElement) { if (!d.open) d.showModal(); comecar(d) }

/** Onde se abrem as janelas quando há espaço ao lado do que se está a ver. Sem isto abrem por cima. */
export const AoLado = createContext<HTMLElement | null>(null)
interface Painel { el: HTMLElement; /** Falso se a pessoa ainda tem de responder a alguma coisa. */ sair: (logo?: boolean) => Promise<boolean> }
let paineis: Painel[] = []
const aoMudarPaineis = new Set<() => void>()
const porPaineis = (l: Painel[]) => { paineis = l; aoMudarPaineis.forEach((f) => f()) }
export const useHaPainel = () => useSyncExternalStore((f) => { aoMudarPaineis.add(f); return () => aoMudarPaineis.delete(f) }, () => paineis.length > 0)
/** Fecha o que está aberto ao lado, para se abrir outra coisa no lugar. Guarda primeiro o que houver por guardar. */
export async function largarPaineis() {
  for (const p of [...paineis].reverse()) if (!(await p.sair(true))) return false
  return true
}

/** Quando não dá para guardar o que lá está, diz-se porquê e a janela fica. Quem fechar outra vez sem mudar nada sai na mesma, para ninguém ficar lá preso. */
export function useSairSemGuardar() {
  const ultima = useRef<string>(undefined)
  return (como: string, porque: string) => {
    if (ultima.current === como) { tirarRecado(); return true }
    ultima.current = como
    avisar(`${porque} Fecha outra vez para saíres sem guardar isto.`)
    return false
  }
}

/** Quando se fechou a última. Uma janela que vem logo a seguir a outra toma o lugar dela, sem o fundo piscar. */
let fechou = 0
const noTelemovel = () => matchMedia('(max-width: 719px)').matches

/** Janela. No telemóvel sobe de baixo, no computador aparece ao centro ou, no programa, ao lado da folha. */
export function Janela({ titulo, sub, fechar, children, rodape, larga, fim, antes, vista, procurar }: { titulo: string; sub?: string; fechar: () => void; children: ReactNode; rodape?: ReactNode; larga?: boolean; /** null tira o botão Concluído. */ fim?: null; /** Corre antes de fechar. Se devolver false a janela fica aberta. */ antes?: () => Promise<boolean> | boolean; /** O que fica sempre à vista enquanto se percorre o resto. */ vista?: ReactNode; /** O campo de procurar. Fica sempre no mesmo sítio, por cima do que muda enquanto se escreve. */ procurar?: ReactNode }) {
  const lado = useContext(AoLado)
  const ref = useRef<HTMLElement>(null)
  const premiuFora = useRef(false)
  /** O que falta para fechar. Dois toques seguidos em Concluído guardavam tudo duas vezes. */
  const saida = useRef<'a-ver' | ReturnType<typeof setTimeout>>(undefined)
  const sair = async (logo = false) => {
    if (saida.current === 'a-ver') return false
    if (saida.current !== undefined) { if (logo) { clearTimeout(saida.current); saida.current = undefined; fechar() } return true }
    saida.current = 'a-ver'
    // Há campos que só gravam quando se sai deles. Com a tecla Escape a janela fechava antes disso.
    if (ref.current?.contains(document.activeElement)) (document.activeElement as HTMLElement).blur()
    const pode = await Promise.resolve(antes?.() ?? true).catch(() => false)
    saida.current = undefined
    if (!pode) { if (ref.current) ref.current.style.transform = ''; return false }
    const d = ref.current
    if (!d || logo || parado()) { fechar(); return true }
    d.classList.add('a-sair')
    d.style.transform = ''
    saida.current = setTimeout(() => { saida.current = undefined; fechar() }, !lado && noTelemovel() ? 210 : 150)
    return true
  }
  // Se entretanto se abriu outra coisa no lugar desta, já não há nada para fechar.
  useEffect(() => () => { if (typeof saida.current !== 'string') clearTimeout(saida.current) }, [])
  const agora = useRef(sair)
  agora.current = sair
  useEffect(() => {
    const d = ref.current!, veio = document.activeElement
    d.classList.toggle('seguida', performance.now() - fechou < 80)
    const tecla = (ev: KeyboardEvent) => {
      if (ev.key !== 'Escape' || ev.defaultPrevented || paineis.at(-1)?.el !== d || document.querySelector('dialog[open]')) return
      if (ev.target instanceof HTMLInputElement && ev.target.type === 'search' && ev.target.value) return
      ev.preventDefault()
      void agora.current()
    }
    if (d instanceof HTMLDialogElement) { abrirPorCima(d); porJanelas([...janelas, d]) }
    else { comecar(d); porPaineis([...paineis, { el: d, sair: (logo) => agora.current(logo) }]); document.addEventListener('keydown', tecla) }
    return () => {
      fechou = performance.now()
      if (d instanceof HTMLDialogElement) porJanelas(janelas.filter((x) => x !== d))
      else { porPaineis(paineis.filter((x) => x.el !== d)); document.removeEventListener('keydown', tecla) }
      // Volta-se ao botão de onde se veio, para quem usa o teclado não recomeçar do princípio da página.
      if (veio instanceof HTMLElement && veio.isConnected && veio.matches('button, a') && (!document.activeElement || document.activeElement === document.body)) veio.focus({ preventScroll: true })
    }
  }, [lado])
  /** No telemóvel puxa-se a janela para baixo pelo topo, como nas outras apps. */
  const puxar = (ev: React.PointerEvent) => {
    const d = ref.current
    if (!d || lado || ev.pointerType === 'mouse' || !noTelemovel() || (ev.target as Element).closest('button')) return
    const y0 = ev.clientY, t0 = ev.timeStamp
    let y = 0
    const mover = (m: PointerEvent) => { y = Math.max(0, m.clientY - y0); d.style.transition = 'none'; d.style.transform = `translateY(${y}px)` }
    const largar = (m: PointerEvent) => {
      removeEventListener('pointermove', mover); removeEventListener('pointerup', largar); removeEventListener('pointercancel', largar)
      d.style.transition = ''
      if (m.type === 'pointerup' && (y > 120 || (y > 30 && y / (m.timeStamp - t0) > .55))) void sair()
      else d.style.transform = ''
    }
    addEventListener('pointermove', mover); addEventListener('pointerup', largar); addEventListener('pointercancel', largar)
  }
  const dentro = (
    <div className="janela-dentro">
      <header onPointerDown={puxar}>
        <div>
          <h2>{titulo}</h2>
          {sub && <p>{sub}</p>}
        </div>
        <BotaoIcone icone="fechar" rotulo="Fechar" onClick={() => void sair()} />
      </header>
      {procurar && <div className="caixa-procura" onInput={(ev) => { const c = ev.currentTarget.parentElement?.querySelector('.janela-corpo'); if (c) c.scrollTop = 0 }}>{procurar}</div>}
      {vista}
      <div className="janela-corpo">{children}</div>
      {(rodape || fim !== null) && <footer>{rodape}{fim !== null && <Botao tipo="forte" onClick={() => void sair()}>Concluído</Botao>}</footer>}
    </div>
  )
  if (lado) return createPortal(<section ref={ref} role="dialog" className="painel" aria-label={titulo} tabIndex={-1}>{dentro}</section>, lado)
  return (
    <dialog
      ref={ref as React.RefObject<HTMLDialogElement>} className={`janela ${larga ? 'larga' : ''} ${vista ? 'com-vista' : ''}`} aria-label={titulo} tabIndex={-1}
      onCancel={(e) => { if (e.target !== e.currentTarget) return; e.preventDefault(); void sair() }}
      // Ao procurar, a lista fica mais curta. A janela não encolhe com ela, senão o campo fugia enquanto se escreve.
      onFocus={(e) => { if (e.target instanceof HTMLInputElement && e.target.type === 'search') e.currentTarget.style.minHeight = `${e.currentTarget.offsetHeight}px` }}
      onPointerDown={(e) => { premiuFora.current = e.target === e.currentTarget }}
      onClick={(e) => { if (e.target === e.currentTarget && premiuFora.current) void sair() }}
    >
      {dentro}
    </dialog>
  )
}

/** Abre e fecha com a altura a acompanhar. O que está por baixo desce e sobe devagar, em vez de saltar. */
export function Abre({ aberto, className, children }: { aberto: boolean; className?: string; children: ReactNode }) {
  const [fica, setFica] = useState(aberto)
  const ref = useRef<HTMLDivElement>(null), era = useRef(aberto), anima = useRef<Animation>(undefined), ultimo = useRef(children)
  if (aberto) ultimo.current = children
  if (aberto && !fica) setFica(true)
  useLayoutEffect(() => {
    const el = ref.current
    if (era.current === aberto || !el) return
    era.current = aberto
    const de = anima.current ? el.getBoundingClientRect().height : aberto ? 0 : el.offsetHeight
    anima.current?.cancel()
    anima.current = undefined
    if (parado()) { setFica(aberto); return }
    const a = el.animate([{ height: `${de}px`, opacity: aberto ? 0 : 1, overflow: 'clip' }, { height: `${aberto ? el.offsetHeight : 0}px`, opacity: aberto ? 1 : 0, overflow: 'clip' }], { duration: aberto ? 260 : 200, easing: SUAVE, fill: aberto ? 'none' : 'forwards' })
    anima.current = a
    a.onfinish = () => { anima.current = undefined; if (!aberto) setFica(false) }
  }, [aberto, fica])
  return fica || aberto ? <div ref={ref} className={className} inert={!aberto}>{ultimo.current}</div> : null
}

export function Campo({ rotulo, ajuda, children }: { rotulo: string; ajuda?: string; children: ReactNode }) {
  return (
    <label className="campo">
      <span>{rotulo}</span>
      {children}
      {ajuda && <small>{ajuda}</small>}
    </label>
  )
}

export function Grupo({ rotulo, ajuda, children }: { rotulo: string; ajuda?: string; children: ReactNode }) {
  return (
    <fieldset className="campo">
      <legend>{rotulo}</legend>
      {children}
      {ajuda && <small>{ajuda}</small>}
    </fieldset>
  )
}

/** Parte que se abre e fecha, com o resumo à vista. */
export function Secao({ titulo, resumo, icone, aberta, alternar, children }: { titulo: string; resumo?: string; icone?: NomeIcone; aberta: boolean; alternar: () => void; children: ReactNode }) {
  return (
    <div className={`secao ${aberta ? 'aberta' : ''}`}>
      <button type="button" aria-expanded={aberta} onClick={alternar}>{icone && <span className="sinal-seccao"><Icone n={icone} t={22} /></span>}<span><strong>{titulo}</strong>{resumo && <small>{resumo}</small>}</span><Icone n="baixo" t={20} /></button>
      <Abre aberto={aberta}><div className="secao-dentro">{children}</div></Abre>
    </div>
  )
}

/** Um assunto numa janela ou numa página comprida. A faixa em cima diz do que se trata, para as opções não ficarem todas seguidas. */
export function Bloco({ titulo, ajuda, children }: { titulo: string; ajuda?: string; children: ReactNode }) {
  return <div className="assunto" role="group" aria-label={titulo}><div className="cabeca-bloco"><span><strong>{titulo}</strong>{ajuda && <small>{ajuda}</small>}</span></div><div className="dentro">{children}</div></div>
}

export function Interruptor({ rotulo, ajuda, valor, mudar, preso }: { rotulo: string; ajuda?: string; valor: boolean; /** Não se muda aqui. A ajuda diz porquê. */ preso?: boolean; mudar: (v: boolean) => void }) {
  return (
    <label className="interruptor">
      <span>{rotulo}{ajuda && <small>{ajuda}</small>}</span>
      <input type="checkbox" role="switch" disabled={preso} checked={valor} onChange={(e) => mudar(e.target.checked)} />
    </label>
  )
}

/** Fila de opções. `varias` permite ligar mais do que uma. */
export function Opcoes<T extends string | number>({ opcoes, ativas, escolher, rotulo, colunas }: { /** Em colunas certas, para não sobrar uma sozinha na linha de baixo. */ colunas?: number; opcoes: { v: T; t: string; nome?: string }[]; ativas: T[]; escolher: (v: T) => void; rotulo: string }) {
  return (
    <div className={`opcoes ${colunas ? 'em-colunas' : ''} ${colunas && colunas > 5 ? 'muitas' : ''}`} style={colunas ? { '--n': colunas } as React.CSSProperties : undefined} role="group" aria-label={rotulo}>
      {opcoes.map((o) => (
        <button type="button" key={o.v} aria-pressed={ativas.includes(o.v)} aria-label={o.nome} onClick={() => escolher(o.v)}>{o.t}</button>
      ))}
    </div>
  )
}

interface Mensagem { id: number; texto: string; desfaz: boolean; /** Alguma coisa correu mal, ou falta preencher. */ mal: boolean; /** Quanto tempo fica à vista. */ dura: number; /** Com o rato ou o teclado em cima, o tempo não passa. */ parada?: boolean; aSair?: boolean }
let mensagem: Mensagem | null = null, numero = 0
let relogio: ReturnType<typeof setTimeout>, acaba = 0, resta = 0
const ouvintes = new Set<() => void>()
const avisarTodos = () => ouvintes.forEach((f) => f())
/** Desaparece devagar. Se entretanto chegar outra mensagem, é essa que fica. */
function tirarRecado() {
  if (!mensagem || mensagem.aSair) return
  const { id } = mensagem
  mensagem = { ...mensagem, aSair: true }
  avisarTodos()
  setTimeout(() => { if (mensagem?.id === id) { mensagem = null; avisarTodos() } }, 180)
}
function contar(tempo: number) { clearTimeout(relogio); resta = tempo; acaba = Date.now() + tempo; relogio = setTimeout(tirarRecado, tempo) }
function mostrar(texto: string, desfaz: boolean, mal: boolean, dura: number) { mensagem = { id: ++numero, texto, desfaz, mal, dura }; contar(dura); avisarTodos() }
function parar(sim: boolean) {
  if (!mensagem || mensagem.aSair || !!mensagem.parada === sim) return
  if (sim) { clearTimeout(relogio); resta = Math.max(0, acaba - Date.now()) } else contar(resta)
  mensagem = { ...mensagem, parada: sim }
  avisarTodos()
}
export const dizer = (texto: string, desfaz = false) => mostrar(texto, desfaz, false, desfaz ? 7000 : 4000)
/** O que correu mal ou falta preencher. Fica mais tempo do que os outros avisos, e mais ainda se houver muito para ler. */
export const avisar = (texto: string, desfaz = false) => mostrar(texto, desfaz, true, Math.min(12_000, Math.max(6000, texto.length * 75)))

// O Desfazer do aviso é para aquilo que ele diz. Se entretanto se mudou outra coisa, o aviso sai.
aoMudar(() => { if (mensagem?.desfaz) tirarRecado() })

export function Recado() {
  const m = useSyncExternalStore((f) => { ouvintes.add(f); return () => ouvintes.delete(f) }, () => mensagem)
  const dentro = useSyncExternalStore((f) => { aoAbrir.add(f); return () => aoAbrir.delete(f) }, () => janelas.at(-1))
  // Com uma janela ao lado, fica por cima dos botões do fundo dela. Com uma no meio do ecrã só sobe se lhe fosse cair em cima.
  const painel = useHaPainel() && !dentro ? paineis.at(-1)?.el : undefined, livre = dentro ? innerHeight - dentro.offsetTop - dentro.offsetHeight : 0
  const rodape = livre > 90 ? 0 : Math.max(0, livre) + ((dentro ?? painel)?.querySelector<HTMLElement>('footer')?.offsetHeight ?? 0)
  const zona = (
    <div className={`recado-zona ${dentro ? 'em-janela' : ''}`} role="status" aria-live="polite" style={rodape ? { '--rodape': `${rodape}px` } as React.CSSProperties : undefined}>
      {m && (
        <div className={`recado ${m.mal ? 'mal' : ''} ${m.parada ? 'parado' : ''} ${m.aSair ? 'a-sair' : ''}`} key={m.id} role={m.mal ? 'alert' : undefined}
          onPointerEnter={(ev) => ev.pointerType === 'mouse' && parar(true)} onPointerLeave={(ev) => ev.pointerType === 'mouse' && parar(false)} onFocus={() => parar(true)} onBlur={() => parar(false)}>
          {m.mal && <span className="sinal"><Icone n="aviso" t={20} /></span>}
          <span>{m.texto}</span>
          {m.desfaz && <button type="button" className="desfazer" disabled={m.aSair} onClick={() => { desfazer(); tirarRecado() }}>Desfazer</button>}
          {m.mal && <button type="button" className="fechar" aria-label="Fechar o aviso" disabled={m.aSair} onClick={tirarRecado}><Icone n="fechar" t={18} /></button>}
          <i className="tempo" style={{ animationDuration: `${m.dura}ms` }} />
        </div>
      )}
    </div>
  )
  return dentro ? createPortal(zona, dentro) : zona
}

export function useLargo(px: number) {
  const q = `(min-width: ${px}px)`
  const [v, setV] = useState(() => matchMedia(q).matches)
  useEffect(() => {
    const m = matchMedia(q)
    const f = () => setV(m.matches)
    m.addEventListener('change', f)
    return () => m.removeEventListener('change', f)
  }, [q])
  return v
}

/** Escolhe e limpa um ficheiro, para se poder abrir o mesmo duas vezes. */
export function EscolherFicheiro({ aceita, escolher, children, icone }: { aceita: string; escolher: (f: File) => void; children: ReactNode; icone: NomeIcone }) {
  const ref = useRef<HTMLInputElement>(null)
  return (
    <>
      <Botao icone={icone} onClick={() => ref.current?.click()}>{children}</Botao>
      <input ref={ref} type="file" accept={aceita} hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) escolher(f) }} />
    </>
  )
}

/**
 * Uma data que se pode escrever à mão. A meio da escrita passa por datas que não são as que a pessoa quer, por isso só conta
 * quando ela sai do campo. Com o dedo escolhe-se no calendário do telemóvel, que já dá a data inteira, e conta logo.
 */
export function CampoData({ rotulo, valor, min, limpa, classe, mudar: guardar }: { rotulo: string; valor: string; min?: string; /** Pode ficar vazia. */ limpa?: boolean; classe?: string; mudar: (v: string) => void }) {
  const [aEscrever, setAEscrever] = useState<string>()
  const v = aEscrever ?? valor, mal = !!min && !!v && v < min
  const acabar = () => { if (mal) avisar('Essa data é antes do primeiro dia. Escolhe outra.'); if (aEscrever !== undefined && (aEscrever || limpa) && !mal && aEscrever !== valor) guardar(aEscrever); if (!mal) setAEscrever(undefined) }
  const escrever = (n: string) => {
    if (n && !(min && n < min) && matchMedia('(pointer: coarse)').matches) { setAEscrever(undefined); if (n !== valor) guardar(n) } else setAEscrever(n)
  }
  return <label className={classe}>{rotulo}<input type="date" value={v} min={min} aria-invalid={mal || undefined} onChange={(ev) => escrever(ev.target.value)} onBlur={acabar} onKeyDown={(ev) => { if (ev.key === 'Enter') acabar() }} /></label>
}
