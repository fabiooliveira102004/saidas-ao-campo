import { useEffect, useRef, useState } from 'react'
import { abrirPorCima, BotaoIcone } from './base'
import { Icone } from './Icone'

/** Um sítio que não é na rua. Não tem mapa nem fotografias, tem um link para entrar. */
export const eZoom = (nome: string) => /^\s*zoom\b/i.test(nome)

/** O logótipo do Zoom, do Simple Icons. */
export function LogoZoom() {
  return <i className="miniatura zoom" role="img" aria-label="Zoom"><svg viewBox="0 8.800 24 6.400" aria-hidden="true"><path fill="currentColor" d="M5.033 14.649H.743a.74.74 0 0 1-.686-.458.74.74 0 0 1 .16-.808L3.19 10.41H1.06A1.06 1.06 0 0 1 0 9.35h3.957c.301 0 .57.18.686.458a.74.74 0 0 1-.161.808L1.51 13.59h2.464c.585 0 1.06.475 1.06 1.06zM24 11.338c0-1.140-.927-2.066-2.066-2.066-.61 0-1.158.265-1.537.686a2.061 2.061 0 0 0-1.536-.686c-1.140 0-2.066.926-2.066 2.066v3.311a1.060 1.060 0 0 0 1.060-1.060v-2.251a1.004 1.004 0 0 1 2.013 0v2.251c0 .586.474 1.060 1.060 1.060v-3.311a1.004 1.004 0 0 1 2.012 0v2.251c0 .586.475 1.060 1.060 1.060zM16.265 12a2.728 2.728 0 1 1-5.457 0 2.728 2.728 0 0 1 5.457 0zm-1.060 0a1.669 1.669 0 1 0-3.338 0 1.669 1.669 0 0 0 3.338 0zm-4.820 0a2.728 2.728 0 1 1-5.458 0 2.728 2.728 0 0 1 5.457 0zm-1.060 0a1.669 1.669 0 1 0-3.338 0 1.669 1.669 0 0 0 3.338 0z" /></svg></i>
}

/** A imagem de um local numa lista. Se tiver fotografias, toca-se e abrem em grande. */
export function ImagemDoLocal({ nome, fotos, abrir }: { nome: string; fotos?: string[]; abrir: () => void }) {
  if (fotos?.length) return <button type="button" className="miniatura" aria-label={`Ver ${fotos.length === 1 ? 'a fotografia' : `as ${fotos.length} fotografias`}, ${nome}`} onClick={abrir}><img src={fotos[0]} alt="" /></button>
  return eZoom(nome) ? <LogoZoom /> : <i className="miniatura" aria-hidden="true"><Icone n="mapa" t={22} /></i>
}

/** As fotografias inteiras, no ecrã todo. Passam-se com o dedo, com as setas ou com os botões. */
export function VerFotos({ nome, fotos, inicio = 0, fechar }: { nome: string; fotos: string[]; inicio?: number; fechar: () => void }) {
  const ref = useRef<HTMLDialogElement>(null), rolo = useRef<HTMLDivElement>(null)
  const [i, setI] = useState(inicio)
  useEffect(() => {
    abrirPorCima(ref.current!)
    rolo.current!.scrollLeft = inicio * rolo.current!.clientWidth
  }, [inicio])
  const ir = (n: number) => { if (n >= 0 && n < fotos.length) rolo.current!.scrollTo({ left: n * rolo.current!.clientWidth, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }) }
  return (
    <dialog ref={ref} className="visor" aria-label={`Fotografias, ${nome}`} tabIndex={-1}
      onCancel={(ev) => { ev.stopPropagation(); ev.preventDefault(); fechar() }}
      onKeyDown={(ev) => { if (ev.key === 'ArrowRight') { ev.preventDefault(); ir(i + 1) } else if (ev.key === 'ArrowLeft') { ev.preventDefault(); ir(i - 1) } }}>
      <div className="visor-topo"><strong>{nome}{fotos.length > 1 && <small aria-live="polite">{i + 1} de {fotos.length}</small>}</strong><BotaoIcone icone="fechar" rotulo="Fechar" onClick={fechar} /></div>
      <div ref={rolo} className="visor-rolo" onScroll={(ev) => setI(Math.round(ev.currentTarget.scrollLeft / Math.max(1, ev.currentTarget.clientWidth)))}>
        {fotos.map((f, n) => <div key={n} onClick={(ev) => { if (ev.target === ev.currentTarget) fechar() }}><img src={f} alt={`${nome}, fotografia ${n + 1}`} /></div>)}
      </div>
      {fotos.length > 1 && <div className="visor-setas"><BotaoIcone icone="esquerda" rotulo="Fotografia anterior" disabled={i === 0} onClick={() => ir(i - 1)} /><BotaoIcone icone="direita" rotulo="Fotografia seguinte" disabled={i === fotos.length - 1} onClick={() => ir(i + 1)} /></div>}
    </dialog>
  )
}
