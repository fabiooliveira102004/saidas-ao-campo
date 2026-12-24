import { useState } from 'react'
import { assistenciaPorMes, type Media } from '../dados/assistencia'
import { maiuscula, tituloMes } from '../dados/calendario'
import { useEstado } from '../dados/loja'
import { Botao, Campo, Janela } from '../ui/base'

/** Quantos estiveram nesta reunião. Aparece no dia da reunião e depois dele. */
export function Assistencia({ valor, guardar, verMeses }: { valor?: number; guardar: (n: number | undefined) => void; verMeses: () => void }) {
  const [v, setV] = useState(valor ? String(valor) : ''), [visto, setVisto] = useState(valor)
  // Se o número mudar noutro aparelho, é o novo que fica à vista.
  if (visto !== valor) { setVisto(valor); setV(valor ? String(valor) : '') }
  const acabar = () => { const n = Math.min(9999, Number(v)) || undefined; if (n !== valor) guardar(n) }
  return (
    <section className="assistencia">
      <Campo rotulo="Assistência"><input type="text" inputMode="numeric" autoComplete="off" maxLength={4} value={v} placeholder="Quantos estiveram" onChange={(ev) => setV(ev.target.value.replace(/\D/g, ''))} onBlur={acabar} onKeyDown={(ev) => { if (ev.key === 'Enter') ev.currentTarget.blur() }} /></Campo>
      <Botao tipo="leve" onClick={verMeses}>Ver as médias</Botao>
    </section>
  )
}

export function MediasAssistencia({ fechar }: { fechar: () => void }) {
  const l = assistenciaPorMes(useEstado()), celula = (m?: Media) => (m ? <><strong>{m.media}</strong><small>{m.reunioes === 1 ? '1 reunião' : `${m.reunioes} reuniões`}</small></> : <small>Sem registo</small>)
  return (
    <Janela titulo="Assistência às reuniões" sub="A média de cada mês." fechar={fechar}>
      {l.length ? (
        <table className="medias">
          <thead><tr><th scope="col">Mês</th><th scope="col">Meio da semana</th><th scope="col">Fim de semana</th></tr></thead>
          <tbody>{l.map((m) => <tr key={m.chave}><th scope="row">{maiuscula(tituloMes(m.chave))}</th><td>{celula(m.meio)}</td><td>{celula(m.fim)}</td></tr>)}</tbody>
        </table>
      ) : <p className="nada">Ainda não há nenhuma. No dia de cada reunião aparece um espaço para escreveres quantos estiveram.</p>}
    </Janela>
  )
}
