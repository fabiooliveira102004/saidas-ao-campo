import { useEffect, useMemo, useState } from 'react'
import { maiuscula, novoId, numeroDia, paraIso } from '../dados/calendario'
import { mudar, useEstado } from '../dados/loja'
import { simples } from '../dados/nomes'
import { diaEMes, lerLinha, nomeDoOrador, proximosDiscursos, SEMANAS, visitasDe, type Marcado } from '../dados/oradores'
import { diaDaReuniao } from '../dados/recados'
import type { Orador } from '../dados/tipos'
import { ir } from '../rotas'
import { Botao, dizer } from '../ui/base'
import { Icone } from '../ui/Icone'
import { mesCurto } from './Eventos'
import { FichaOrador } from './FichaOrador'
import { QuemDiscursa } from './QuemDiscursa'
import { Temas, TrazerTemas } from './Temas'

let pedida: string | undefined
/** Abre os oradores já no fim de semana que se quer tratar. */
export const abrirDiscurso = (semana: string) => { pedida = semana; ir('oradores') }

const POUCAS = 8

/** Quem convidar para o discurso público, e quando vem cada um. */
export function Oradores() {
  const e = useEstado(), hoje = paraIso(new Date())
  const [semana, setSemana] = useState(pedida), [ficha, setFicha] = useState<string>(), [novo, setNovo] = useState(''), [procura, setProcura] = useState(''), [mais, setMais] = useState(false), [temas, setTemas] = useState(false)
  useEffect(() => { pedida = undefined }, [])
  const vem = useMemo(() => proximosDiscursos(e, hoje, mais ? SEMANAS * 2 : SEMANAS), [e, hoje, mais]), avista = mais ? vem : vem.slice(0, POUCAS), faltam = vem.slice(0, POUCAS).filter((m) => !m.nome && !m.naoHa && !m.evento).length
  const lista = useMemo(() => [...e.oradores].filter((o) => simples(`${o.nome} ${o.congregacao ?? ''}`).includes(simples(procura))).sort((a, b) => a.nome.localeCompare(b.nome, 'pt')), [e.oradores, procura])

  const juntar = (texto: string) => {
    const linhas = texto.split('\n').map((t) => lerLinha(t, novoId())).filter((o): o is Orador => !!o), tem = new Set(e.oradores.map((o) => simples(o.nome))), novos = linhas.filter((o) => { const k = simples(o.nome); return !tem.has(k) && !!tem.add(k) })
    setNovo('')
    if (!novos.length) { const ja = linhas[0] && e.oradores.find((o) => simples(o.nome) === simples(linhas[0].nome)); if (ja) { setFicha(ja.id); dizer(`${ja.nome} já estava na lista.`) } return }
    mudar((x) => { x.oradores.push(...novos) })
    if (novos.length === 1) setFicha(novos[0].id)
    dizer(novos.length === 1 ? `${novos[0].nome} ficou nos oradores.` : `${novos.length} oradores na lista.`, true)
  }
  return (
    <div className="pagina">
      <header className="cabeca-pagina com-acao"><div><h1>Oradores convidados</h1><p>Quem convidar para o discurso público, quando pode e quando vem.</p></div>{e.temas.length > 0 && <Botao icone="texto" onClick={() => setTemas(true)}>Temas</Botao>}</header>
      {!e.temas.length && <div className="faixa aviso-leve"><Icone n="texto" t={22} /><span>Traz os temas do ficheiro S-34, dos esboços de discursos. Depois escolhes cada um só pelo número.</span><TrazerTemas>Escolher o ficheiro</TrazerTemas></div>}
      <div className="duas oradores">
        <section>
          <div className="titulo-com-botao"><h2>Próximos discursos</h2>{faltam > 0 && <span className="marca-falta">{faltam === 1 ? 'Falta convidar 1' : `Falta convidar ${faltam}`}</span>}</div>
          {vem.length > 0 ? <ul className="discursos">{avista.map((m) => <Discurso key={m.semana} m={m} abrir={() => setSemana(m.semana)} />)}</ul> : <p className="nada">O horário ainda não tem reunião ao fim de semana. <button type="button" className="ligacao" onClick={() => ir('semana')}>Pôr o horário</button></p>}
          {!mais && vem.length > POUCAS && <Botao tipo="leve" icone="baixo" onClick={() => setMais(true)}>Ver mais para a frente</Botao>}
        </section>
        <section>
          <div className="titulo-com-botao"><h2>Quem se pode convidar</h2>{e.oradores.length > 0 && <small>{e.oradores.length === 1 ? '1 orador' : `${e.oradores.length} oradores`}</small>}</div>
          <form className="juntar dupla" onSubmit={(ev) => { ev.preventDefault(); if (novo.trim()) juntar(novo) }}>
            <input type="text" value={novo} placeholder="Nome do orador" aria-label="Nome do orador" autoComplete="off" onChange={(ev) => setNovo(ev.target.value)} onPaste={(ev) => { const t = ev.clipboardData.getData('text'); if (/\n/.test(t.trim())) { ev.preventDefault(); juntar(t) } }} />
            <Botao tipo="forte" type="submit" icone="mais" disabled={!novo.trim()}>Juntar</Botao>
            <small>Podes colar uma lista inteira, uma pessoa por linha, com o nome, a congregação e o telefone separados por vírgulas.</small>
          </form>
          {e.oradores.length > POUCAS && <input className="procura" type="search" autoCorrect="off" autoComplete="off" spellCheck={false} value={procura} placeholder="Procurar pelo nome ou pela congregação" aria-label="Procurar orador" onChange={(ev) => setProcura(ev.target.value)} />}
          {lista.length > 0 && <ul className="lista">{lista.map((o) => <li key={o.id}><button type="button" onClick={() => setFicha(o.id)}><span className="do-orador"><strong>{nomeDoOrador(o)}</strong><small>{o.congregacao || 'Falta a congregação'}</small></span><Vezes o={o} /></button></li>)}</ul>}
          {!lista.length && <p className="nada">{procura ? 'Ninguém com esse nome.' : 'Ainda não há ninguém. Junta os irmãos que costumam vir de outras congregações, e a app diz-te quem não vem há mais tempo.'}</p>}
        </section>
      </div>
      {semana && <QuemDiscursa key={semana} semana={semana} fechar={() => setSemana(undefined)} />}
      {temas && <Temas fechar={() => setTemas(false)} />}
      {ficha && <FichaOrador key={ficha} id={ficha} fechar={() => setFicha(undefined)} />}
    </div>
  )
}

/** Quando vem a seguir, ou quando veio pela última vez. */
function Vezes({ o }: { o: Orador }) {
  const e = useEstado(), hoje = paraIso(new Date()), datas = [...visitasDe(e, o.id).map((v) => v.data), ...(o.veio ? [o.veio] : [])].sort(), vem = datas.find((d) => d >= hoje), veio = datas.filter((d) => d < hoje).at(-1)
  return <small className={vem ? 'vem' : ''}>{vem ? `Vem a ${diaEMes(vem, hoje)}` : veio ? `Veio a ${diaEMes(veio, hoje)}` : 'Sem registo'}</small>
}

function Discurso({ m, abrir }: { m: Marcado; abrir: () => void }) {
  const estado = !m.nome ? 'falta' : m.confirmado ? 'aceitou' : 'espera'
  const data = <span className="data-evento" data-cor={m.naoHa ? 'cinzento' : 'azul'} aria-hidden="true"><b>{numeroDia(m.data)}</b><small>{mesCurto(m.data)}</small></span>
  if (m.naoHa) return <li className="nao-ha"><div>{data}<span><strong>Não há reunião</strong><small>{m.naoHa}</small></span></div></li>
  const de = m.pessoa ? 'Da congregação' : m.orador?.congregacao
  return (
    <li><button type="button" aria-label={`${maiuscula(diaDaReuniao(m.data))}, ${m.nome || 'por convidar'}`} onClick={abrir}>
      {data}
      <span><strong className={m.nome ? '' : 'por-convidar'}>{m.nome || (m.evento ? m.evento : 'Por convidar')}</strong>{de && <small>{de}</small>}{m.tema && <small className="o-que-vem">{m.tema}</small>}{!m.nome && m.evento && <small>O discurso costuma ser dele</small>}
      {m.nome && <small className={`resposta ${estado}`}><Icone n={m.confirmado ? 'certo' : 'espera'} t={18} />{m.confirmado ? 'Confirmou' : 'Falta confirmar'}</small>}</span>
      <Icone n="direita" t={18} />
    </button></li>
  )
}
