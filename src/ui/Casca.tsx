import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import type { MeuGrupo } from '../dados/grupos'
import { NOME } from '../nome'
import { Recado, useLargo } from './base'
import { Icone, type NomeIcone } from './Icone'
import { Marca } from './Marca'
import { parado } from './movimento'
import { QuemSou } from './QuemSou'

export interface ItemMenu { v: string; t: string; i: NomeIcone; ajuda?: string; /** Quantas coisas estão à espera de resposta. */ conta?: number }
export interface ZonaMenu { v: string; t: string; itens: ItemMenu[]; /** Só se abre quando se toca no título, ou quando se está lá dentro. */ fechada?: boolean }

const CHAVE = 'saidas-menu'

/** As três linhas, que viram um X quando o menu está por cima da página. */
function BotaoMenu({ aberto, rotulo, conta, tocar }: { aberto: boolean; rotulo: string; conta?: number; tocar: () => void }) {
  return <button type="button" className={`hamburguer ${aberto ? 'aberto' : ''}`} aria-label={rotulo} title={rotulo} aria-expanded={aberto} aria-controls="menu" onClick={tocar}><i /><i /><i />{!!conta && <b aria-hidden="true" />}</button>
}

/**
 * O que está à volta de cada página. Num ecrã largo o menu fica ao lado e pode-se esconder. Nos outros abre-se nas três linhas,
 * por cima da página, com tudo lá dentro arrumado da mesma maneira. Não há nada preso em baixo.
 */
export function Casca({ zonas, ecra, quem, ferramentas, children }: { zonas: ZonaMenu[]; ecra: string; quem?: { nome: string; grupo?: MeuGrupo | null; abrir: () => void }; ferramentas?: ReactNode; children: ReactNode }) {
  const largo = useLargo(1280)
  const [escondido, setEscondido] = useState(() => localStorage.getItem(CHAVE) === 'escondido'), [gaveta, setGaveta] = useState(false)
  const [abertas, setAbertas] = useState<string[]>([])
  const aoLado = largo && !escondido, visto = aoLado || gaveta
  const menu = useRef<HTMLElement>(null), rolo = useRef<HTMLDivElement>(null), pilha = useRef<HTMLSpanElement>(null), topo = useRef<HTMLElement>(null)
  const esconder = (sim: boolean) => { setEscondido(sim); try { localStorage.setItem(CHAVE, sim ? 'escondido' : 'aberto') } catch { /* volta como estava da próxima vez */ } }

  // Quem escolhe uma página já não precisa do menu à frente dela.
  useLayoutEffect(() => setGaveta(false), [ecra, largo])

  // A marca vai para a página onde se está. Mede-se porque os nomes não têm todos o mesmo tamanho.
  const marcar = () => {
    const p = pilha.current, a = rolo.current?.querySelector<HTMLElement>('a[aria-current]')
    if (!p) return
    p.classList.toggle('posta', !!a)
    if (!a) return
    // Enquanto as linhas entram, cada zona conta como a sua própria origem. Soma-se até ao rolo.
    let x = 0, y = 0
    for (let o: HTMLElement | null = a; o && o !== rolo.current; o = o.offsetParent as HTMLElement | null) { x += o.offsetLeft; y += o.offsetTop }
    Object.assign(p.style, { transform: `translate(${x}px, ${y}px)`, width: `${a.offsetWidth}px`, height: `${a.offsetHeight}px` })
    if (!p.classList.contains('anda')) requestAnimationFrame(() => p.classList.add('anda'))
  }
  useLayoutEffect(marcar)
  useEffect(() => { const r = new ResizeObserver(marcar); if (rolo.current) r.observe(rolo.current); return () => r.disconnect() }, [])
  // Se o menu não couber todo, corre até à página onde se está.
  useEffect(() => {
    const m = rolo.current, a = m?.querySelector<HTMLElement>('a[aria-current]')
    if (!visto || !m || !a || m.scrollHeight <= m.clientHeight) return
    const fim = a.offsetTop + a.offsetHeight + 40
    if (a.offsetTop - 140 < m.scrollTop || fim > m.scrollTop + m.clientHeight) m.scrollTo({ top: a.offsetTop - m.clientHeight / 2, behavior: parado() || gaveta ? 'auto' : 'smooth' })
  }, [ecra, visto, gaveta])

  useEffect(() => {
    if (!gaveta) return
    const m = menu.current!, voltar = topo.current
    m.querySelector<HTMLElement>('.hamburguer')?.focus({ preventScroll: true })
    const tecla = (ev: KeyboardEvent) => { if (ev.key === 'Escape') { ev.preventDefault(); setGaveta(false) } }
    document.addEventListener('keydown', tecla)
    // No Android o botão de voltar fecha o menu, em vez de sair da página que está por baixo.
    const Vigia = (window as { CloseWatcher?: new () => EventTarget & { destroy: () => void } }).CloseWatcher, vigia = Vigia && new Vigia()
    vigia?.addEventListener('close', () => setGaveta(false))
    return () => { vigia?.destroy(); document.removeEventListener('keydown', tecla); if (m.contains(document.activeElement) || document.activeElement === document.body) voltar?.querySelector<HTMLElement>('.hamburguer')?.focus({ preventScroll: true }) }
  }, [gaveta])

  /** Com o dedo, o menu empurra-se para fora pelo lado de onde veio. */
  const empurrar = (ev: React.PointerEvent) => {
    const m = menu.current
    if (!gaveta || !m || ev.pointerType === 'mouse') return
    const x0 = ev.clientX, y0 = ev.clientY, t0 = ev.timeStamp
    let x = 0, agarrado = false
    const mover = (p: PointerEvent) => {
      const dx = p.clientX - x0, dy = p.clientY - y0
      if (!agarrado && Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)) { fim(); return }
      if (!agarrado && dx > -10) return
      agarrado = true
      x = Math.min(0, dx)
      m.style.transition = 'none'
      m.style.transform = `translateX(${x}px)`
    }
    const fim = () => { removeEventListener('pointermove', mover); removeEventListener('pointerup', largar); removeEventListener('pointercancel', largar); m.style.transition = m.style.transform = '' }
    const largar = (p: PointerEvent) => { fim(); if (p.type === 'pointerup' && agarrado && (x < -90 || (x < -25 && -x / (p.timeStamp - t0) > .5))) setGaveta(false) }
    addEventListener('pointermove', mover); addEventListener('pointerup', largar); addEventListener('pointercancel', largar)
  }

  const conta = zonas.reduce((n, z) => n + z.itens.reduce((m, i) => m + (i.conta ?? 0), 0), 0)
  return (
    <div className={`app ${aoLado ? 'com-menu' : 'com-topo'} ${gaveta ? 'com-gaveta' : ''}`}>
      {!aoLado && (
        <header className="topo" ref={topo} inert={gaveta}>
          <BotaoMenu aberto={gaveta} rotulo={conta ? `Abrir o menu, ${conta} por responder` : 'Abrir o menu'} conta={conta} tocar={() => (largo ? esconder(false) : setGaveta(true))} />
          {quem ? <><QuemSou {...quem} classe="no-topo" /><Marca /></> : <span className="marca"><Marca /><strong>{NOME}</strong></span>}
        </header>
      )}
      <div className="veu-menu" aria-hidden="true" onClick={() => setGaveta(false)} />
      <nav id="menu" aria-label="Principal" ref={menu} inert={!visto} onPointerDown={empurrar}>
        <div className="cabeca-menu">
          <BotaoMenu aberto={gaveta} rotulo={aoLado ? 'Esconder o menu' : 'Fechar o menu'} tocar={() => (aoLado ? esconder(true) : setGaveta(false))} />
          <span className="marca"><Marca /><strong>{NOME}</strong></span>
        </div>
        <div className="rolo-menu" ref={rolo}>
          <span className="pilha" aria-hidden="true" ref={pilha} />
          {quem && <QuemSou {...quem} abrir={() => { setGaveta(false); quem.abrir() }} classe="no-menu" />}
          {ferramentas && <div className="ferramentas-menu">{ferramentas}</div>}
          {zonas.map((z, k) => {
            const la = z.itens.some((x) => x.v === ecra), aberta = !z.fechada || la || abertas.includes(z.v)
            return z.itens.length > 0 && (
              <div className="zona-menu" key={z.v} role="group" aria-label={z.t || undefined} style={{ '--k': k } as CSSProperties}>
                {z.fechada ? <button type="button" className="titulo-zona" aria-expanded={aberta} disabled={la} onClick={() => setAbertas(aberta ? abertas.filter((x) => x !== z.v) : [...abertas, z.v])}>{z.t}<Icone n="baixo" t={18} /></button> : z.t && <h2 className="titulo-zona">{z.t}</h2>}
                {aberta && z.itens.map((r) => (
                  <a key={r.v} href={`#${r.v}`} title={r.ajuda || undefined} aria-current={r.v === ecra ? 'page' : undefined} onClick={() => { if (r.v === ecra) setGaveta(false) }}>
                    <Icone n={r.i} /><span>{r.t}</span>{!!r.conta && <b aria-label={`${r.conta} por responder`}>{r.conta}</b>}
                  </a>
                ))}
              </div>
            )
          })}
        </div>
      </nav>
      <div className="corpo" inert={gaveta}>{children}</div>
      <Recado />
    </div>
  )
}
