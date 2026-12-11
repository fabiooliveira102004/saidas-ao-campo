import { useMemo } from 'react'
import type { ConfigFolha, Evento, Pessoa, Mes } from '../dados/tipos'
import { compor, tituloFolha, type Zona } from './compor'
import { familia, medidor } from './letras'

interface Props {
  mes: Mes; pessoas: Pessoa[]; cfg: ConfigFolha
  tocar?: (z: Zona) => void
  destaque?: string
  /** O feriado do concelho, MM-DD. */
  concelho?: string
  /** Os eventos da congregação. A folha escolhe os deste mês. */
  eventos?: Evento[]
}

/** A folha tal como sai no PDF. Cada nome e cada dia é um sítio onde se pode tocar. */
export function Folha({ mes, pessoas, cfg, tocar, destaque, concelho, eventos }: Props) {
  const c = useMemo(() => compor(mes, pessoas, cfg, medidor(cfg.letra), concelho, eventos), [mes, pessoas, cfg, concelho, eventos])
  let ordem = 0
  return (
    <svg className="papel" viewBox={`0 0 ${c.largura} ${c.altura}`} role="img" aria-label={`Folha ${tituloFolha(cfg.titulo, mes.chave)}`} fontFamily={familia(cfg.letra)}>
      {c.elementos.map((e, i) => {
        if (e.t === 'ret') return <rect key={i} x={e.x} y={e.y} width={e.w} height={e.h} fill={e.cor} />
        if (e.t === 'texto')
          return (
            <text key={e.chave ? `${e.chave}-${e.txt}` : i} className={e.chave ? 'escrito' : undefined} style={e.chave ? ({ '--i': ordem++ } as React.CSSProperties) : undefined} x={e.x} y={e.y} fontSize={e.tam} fontWeight={e.negrito ? 700 : 400} fill={e.cor}>
              {e.txt}
            </text>
          )
        if (e.t === 'traco') return <path key={i} d={e.d} transform={`translate(${e.x} ${e.y}) scale(${e.escala})`} fill="none" stroke={e.cor} strokeWidth={e.esp} strokeLinecap="round" />
        return <image key={i} href={e.src} x={e.x} y={e.y} width={e.w} height={e.h} />
      })}
      {tocar && c.zonas.map((z, i) => (
        <rect key={`z${i}`} className={`zona ${z.vazia ? 'vazia' : ''} ${destaque && destaque === z.diaId && !z.saidaId ? 'destaque' : ''}`} x={z.x} y={z.y} width={z.w} height={z.h} onClick={() => tocar(z)}>
          <title>{z.saidaId ? 'Mudar o dirigente' : 'Editar este dia'}</title>
        </rect>
      ))}
    </svg>
  )
}
