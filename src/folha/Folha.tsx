import { useLayoutEffect, useMemo, useRef } from 'react'
import { mesmoLugar, type Lugar } from '../dados/previa'
import type { ConfigFolha, Evento, Pessoa, Mes } from '../dados/tipos'
import { deOndeVem, parado, SUAVE, type Sitio } from '../ui/movimento'
import { compor, tituloFolha, type Elemento, type Zona } from './compor'
import { familia, medidor } from './letras'

/** O que se está a ver, marcado por cima da folha. Só no ecrã, nunca no PDF. */
export interface Marcas { /** O lugar de que se está a tratar. */ aqui?: Lugar; /** O outro lugar da troca. */ la?: Lugar; /** Onde mais vão as mesmas pessoas. */ outras?: Lugar[]; /** O que está escrito nesses dois lugares ainda não se fez. */ previsto?: boolean }

interface Props {
  mes: Mes; pessoas: Pessoa[]; cfg: ConfigFolha
  tocar?: (z: Zona) => void
  destaque?: string
  marcas?: Marcas
  /** O feriado do concelho, MM-DD. */
  concelho?: string
  /** Os eventos da congregação. A folha escolhe os deste mês. */
  eventos?: Evento[]
}

type Escrito = Extract<Elemento, { t: 'texto' }>
const sitioDe = (l: Lugar) => `${l.saidaId}-${l.indice}`

/** Uma moldura à volta de um lugar. Desliza para o lugar seguinte e desaparece devagar quando já não há nenhum. */
function Moldura({ z, classe }: { z?: Zona; classe: string }) {
  const r = useRef({ z, ha: !!z, n: 0 })
  if (z) { if (!r.current.ha) r.current.n++; r.current.z = z }
  r.current.ha = !!z
  const x = r.current.z
  return x ? <rect key={r.current.n} className={`moldura ${classe} ${z ? '' : 'fora'}`} width={x.w} height={x.h} rx={2.5} style={{ transform: `translate(${x.x}px, ${x.y}px)` }} /> : null
}

/** A linha que liga os dois lugares de uma troca, na margem da folha. */
function Ponte({ a, b, xf }: { a: Zona; b: Zona; xf: number }) {
  const ya = a.y + a.h / 2, yb = b.y + b.h / 2, x = xf + 5, d = Math.min(44, 16 + Math.abs(yb - ya) * .16), seta = (y: number) => `M${x + 5} ${y - 3.6}L${x} ${y}L${x + 5} ${y + 3.6}`
  return <g className="ponte" key={`${ya} ${yb}`}><path pathLength={1} d={`M${x} ${ya}C${x + d} ${ya} ${x + d} ${yb} ${x} ${yb}`} /><path className="setas" d={seta(ya) + seta(yb)} /></g>
}

/** A folha tal como sai no PDF. Cada nome e cada dia é um sítio onde se pode tocar. */
export function Folha({ mes, pessoas, cfg, tocar, destaque, marcas, concelho, eventos }: Props) {
  const c = useMemo(() => compor(mes, pessoas, cfg, medidor(cfg.letra), concelho, eventos), [mes, pessoas, cfg, concelho, eventos])
  // Os nomes vão por cima de tudo, para passarem de um lugar para o outro sem se esconderem atrás das linhas.
  const nomes = c.elementos.filter((e): e is Escrito => e.t === 'texto' && !!e.chave)
  const svg = useRef<SVGSVGElement>(null), antes = useRef<{ mes: string; sitios: Map<string, Sitio> }>(undefined), chegou = useRef({ mes: '', quando: 0 })
  // Quando se muda de mês os nomes escrevem-se de seguida. Mudar um só não espera pela vez dele.
  if (chegou.current.mes !== mes.chave) chegou.current = { mes: mes.chave, quando: performance.now() }
  const deSeguida = performance.now() - chegou.current.quando < 700
  useLayoutEffect(() => {
    const agora = new Map(nomes.map((n) => [n.chave!, { txt: n.txt, x: n.x, y: n.y }])), a = antes.current
    antes.current = { mes: mes.chave, sitios: agora }
    if (a?.mes !== mes.chave || parado()) return
    for (const [k, de] of deOndeVem(a.sitios, agora))
      svg.current?.querySelector(`[data-sitio="${CSS.escape(k)}"]`)?.animate([{ transform: `translate(${de.x}px, ${de.y}px)`, opacity: 1 }, { transform: 'none', opacity: 1 }], { duration: 520, easing: SUAVE })
  })
  const zona = (l?: Lugar) => (l ? c.zonas.find((z) => mesmoLugar(l, z as Lugar)) : undefined), aqui = zona(marcas?.aqui), la = zona(marcas?.la)
  const previstos = marcas?.previsto ? [marcas.aqui, marcas.la].flatMap((l) => (l ? sitioDe(l) : [])) : []
  return (
    <svg ref={svg} className="papel" viewBox={`0 0 ${c.largura} ${c.altura}`} role="img" aria-label={`Folha ${tituloFolha(cfg.titulo, mes.chave)}`} fontFamily={familia(cfg.letra)}>
      {c.elementos.map((e, i) => {
        if (e.t === 'ret') return <rect key={i} x={e.x} y={e.y} width={e.w} height={e.h} fill={e.cor} />
        if (e.t === 'texto') return e.chave ? null : <text key={i} x={e.x} y={e.y} fontSize={e.tam} fontWeight={e.negrito ? 700 : 400} fill={e.cor}>{e.txt}</text>
        if (e.t === 'traco') return <path key={i} d={e.d} transform={`translate(${e.x} ${e.y}) scale(${e.escala})`} fill="none" stroke={e.cor} strokeWidth={e.esp} strokeLinecap="round" />
        return <image key={i} href={e.src} x={e.x} y={e.y} width={e.w} height={e.h} />
      })}
      {marcas?.outras?.map((l) => { const z = zona(l); return z && <rect key={sitioDe(l)} className="outra-vez" x={z.x + 1.5} y={z.y + 1.5} width={z.w - 3} height={z.h - 3} rx={2} /> })}
      <Moldura z={aqui} classe="aqui" /><Moldura z={la} classe="la" />
      {nomes.map((e, i) => (
        <text key={`${e.chave}-${e.txt}`} data-sitio={e.chave} className={`escrito ${previstos.includes(e.chave!) ? 'previsto' : ''}`} style={{ '--i': deSeguida ? i : 0, fill: previstos.includes(e.chave!) ? undefined : e.cor } as React.CSSProperties} x={e.x} y={e.y} fontSize={e.tam} fontWeight={e.negrito ? 700 : 400}>{e.txt}</text>
      ))}
      {aqui && la && <Ponte a={aqui} b={la} xf={Math.max(...c.zonas.map((z) => z.x + z.w))} />}
      {tocar && c.zonas.map((z, i) => (
        <rect key={`z${i}`} className={`zona ${z.vazia ? 'vazia' : ''} ${destaque && destaque === z.diaId && !z.saidaId ? 'destaque' : ''}`} x={z.x} y={z.y} width={z.w} height={z.h} onClick={() => tocar(z)}>
          <title>{z.saidaId ? 'Mudar o dirigente' : 'Editar este dia'}</title>
        </rect>
      ))}
    </svg>
  )
}
