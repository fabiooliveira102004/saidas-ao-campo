import { useEffect, useMemo, useState } from 'react'
import { diasEntre } from '../dados/calendario'
import { useEstado } from '../dados/loja'
import { CANTICOS, canticoEm, porCantico } from '../dados/reunioes'
import type { Encontro, Estado } from '../dados/tipos'
import { Botao, dizer, Janela, logo, useLargo } from '../ui/base'

/** Quantos há no cancioneiro em português. Se um dia sair outro, escreve-se o número à mão até isto mudar. */
const HA = 164
const PERTO = 8 * 7

/** Os três cânticos de uma reunião. Tocar num número põe-no e passa ao que ainda falta. */
export function EscolherCantico({ x, i, sub, abrir, alterar, fechar }: { x: Encontro; i: number; sub: string; abrir: (i: number) => void; alterar: (f: (x: Encontro, e: Estado) => void) => void; fechar: () => void }) {
  const e = useEstado(), comTeclado = useLargo(800), [procura, setProcura] = useState('')
  useEffect(() => { setProcura('') }, [i])
  const quais = CANTICOS[x.tipo], atual = canticoEm(x, i), v = procura.trim()
  /** Os que se cantam por perto, para não se repetirem sem querer. */
  const perto = useMemo(() => new Set(e.encontros.filter((y) => y.id !== x.id && Math.abs(diasEntre(y.semana, x.semana)) <= PERTO).flatMap((y) => y.canticos.filter(Boolean))), [e.encontros, x.id, x.semana])
  const por = (n: string) => {
    alterar((y) => porCantico(y, i, n))
    if (!n) return
    const falta = quais.findIndex((_, j) => j !== i && !canticoEm(x, j))
    if (falta >= 0) abrir(falta); else { dizer('Os cânticos estão escolhidos.', true); fechar() }
  }
  const l = Array.from({ length: HA }, (_, n) => String(n + 1)).filter((n) => n.startsWith(v))
  const caixa = (
    <input className="procura" type="search" autoCorrect="off" autoComplete="off" spellCheck={false} inputMode="numeric" {...logo(comTeclado)} value={procura} placeholder="Escrever o número" aria-label="Escrever o número do cântico" onChange={(ev) => setProcura(ev.target.value)} onKeyDown={(ev) => { if (ev.key === 'Enter' && v) { ev.preventDefault(); por(v) } }} />
  )
  return (
    <Janela titulo="Cânticos" procurar={caixa} sub={sub} fechar={fechar} rodape={atual && <Botao tipo="leve" onClick={() => por('')}>Tirar este</Botao>}>
      <div className="opcoes vista lados tres" role="group" aria-label="Qual">{quais.map((q, j) => <button type="button" key={q.t} aria-pressed={j === i} onClick={() => abrir(j)}>{q.curto}<small key={canticoEm(x, j)}>{canticoEm(x, j) || 'Por escolher'}</small></button>)}</div>
      {l.length > 0 ? <div className="numeros" role="group" aria-label={quais[i].t}>{l.map((n) => <button type="button" key={n} aria-pressed={n === atual} className={perto.has(n) ? 'ha-pouco' : ''} title={perto.has(n) ? 'Cantado há pouco tempo' : undefined} onClick={() => por(n)}>{n}</button>)}</div>
        : <Botao onClick={() => por(v)}>{`Usar ${v}`}</Botao>}
      {perto.size > 0 && l.length > 0 && <p className="nada legenda-numeros"><i aria-hidden="true" />Cantado há menos de dois meses, ou já escolhido para breve.</p>}
    </Janela>
  )
}
