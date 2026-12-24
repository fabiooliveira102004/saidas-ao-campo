import { useState } from 'react'
import { assistenciaPorAno, porAssistencia, reunioesPassadas, type AnoAssistencia, type Media } from '../dados/assistencia'
import { maiuscula, paraIso, tituloMes } from '../dados/calendario'
import { mudar, useEstado } from '../dados/loja'
import { diaDaReuniao } from '../dados/recados'
import { ir } from '../rotas'
import { Botao, Campo } from '../ui/base'

/** Quantos estiveram. Só se guarda ao sair do campo, para não seguir um número a meio. */
function Quantos({ valor, guardar, rotulo }: { valor?: number; guardar: (n: number | undefined) => void; rotulo?: string }) {
  const [v, setV] = useState(valor ? String(valor) : ''), [visto, setVisto] = useState(valor)
  // Se o número mudar noutro aparelho, é o novo que fica à vista.
  if (visto !== valor) { setVisto(valor); setV(valor ? String(valor) : '') }
  const acabar = () => { const n = Math.min(9999, Number(v)) || undefined; if (n !== valor) guardar(n) }
  return <input type="text" inputMode="numeric" autoComplete="off" maxLength={4} aria-label={rotulo} value={v} placeholder={rotulo ? 'Quantos' : 'Quantos estiveram'} onChange={(ev) => setV(ev.target.value.replace(/\D/g, ''))} onBlur={acabar} onKeyDown={(ev) => { if (ev.key === 'Enter') ev.currentTarget.blur() }} />
}

/** Na própria reunião. Aparece no dia e depois dele. */
export function Assistencia({ valor, guardar }: { valor?: number; guardar: (n: number | undefined) => void }) {
  return (
    <section className="assistencia">
      <Campo rotulo="Assistência"><Quantos valor={valor} guardar={guardar} /></Campo>
      <Botao tipo="leve" onClick={() => ir('assistencia')}>Ver as médias</Botao>
    </section>
  )
}

/** A média de cada mês, arrumada por anos de serviço. Os anciãos veem a mesma, sem poder mudar. */
export function TabelaAssistencia({ anos }: { anos: AnoAssistencia[] }) {
  const celula = (m?: Media) => (m ? <><strong>{m.media}</strong><small>{m.reunioes === 1 ? '1 reunião' : `${m.reunioes} reuniões`}</small></> : <small>Sem registo</small>)
  return <>{anos.map((a) => (
    <table className="medias" key={a.ano}>
      <caption>Ano de serviço de {a.ano}</caption>
      <thead><tr><th scope="col">Mês</th><th scope="col">Meio da semana</th><th scope="col">Fim de semana</th></tr></thead>
      <tbody>{a.meses.map((m) => <tr key={m.chave}><th scope="row">{maiuscula(tituloMes(m.chave))}</th><td>{celula(m.meio)}</td><td>{celula(m.fim)}</td></tr>)}</tbody>
      {a.meses.length > 1 && <tfoot><tr><th scope="row">Média do ano</th><td><strong>{a.meio ?? ''}</strong></td><td><strong>{a.fim ?? ''}</strong></td></tr></tfoot>}
    </table>
  ))}</>
}

const PRIMEIRAS = 4
/** Escreve-se o número de cada reunião e a app faz as médias. Dá também para as que não se fizeram aqui. */
export function PaginaAssistencia() {
  const e = useEstado(), [semanas, setSemanas] = useState(PRIMEIRAS)
  const l = reunioesPassadas(e, paraIso(new Date()), semanas), anos = assistenciaPorAno(e)
  return (
    <div className="pagina">
      <header className="cabeca-pagina"><h1>Assistência às reuniões</h1><p>Escreves quantos estiveram em cada reunião e a app faz a média de cada mês. São só números, sem nomes. Os anciãos também veem as médias.</p></header>
      <div className="duas">
        <section>
          <h2>As últimas reuniões</h2>
          {l.length ? <ul className="lista por-contar">{l.map((r) => <li key={`${r.semana}${r.tipo}`}><span><strong>{maiuscula(diaDaReuniao(r.data)).replace('-feira', '')}</strong><small>{r.tipo === 'meio' ? 'Meio da semana' : 'Fim de semana'}</small></span><Quantos valor={r.valor} rotulo={`Quantos estiveram, ${diaDaReuniao(r.data)}`} guardar={(n) => mudar((x) => porAssistencia(x, r.semana, r.tipo, n))} /></li>)}</ul> : <p className="nada">{e.reunioes.length ? 'Ainda não houve nenhuma.' : 'Falta pôr o horário das reuniões, em Horários e locais.'}</p>}
          {l.length > 0 && semanas < 104 && <Botao tipo="leve" icone="historico" onClick={() => setSemanas(semanas + 8)}>Ver mais para trás</Botao>}
        </section>
        <section>
          <h2>Média de cada mês</h2>
          {anos.length ? <TabelaAssistencia anos={anos} /> : <p className="nada">Aparece aqui assim que escreveres o primeiro número.</p>}
        </section>
      </div>
    </div>
  )
}
