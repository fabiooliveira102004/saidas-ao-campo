import { useMemo, useState } from 'react'
import { agrupar, deIso, DIAS, DIAS_CURTOS, inicioSemana, maiuscula, MESES, novoId, numeroDia, paraIso, somarDias } from '../dados/calendario'
import { aPreparar, comReunioes, costumeDe, daqui, dizerQuando, eventoNovo, mudarEvento, mudarInicio, oQueFaz, oQueMuda, porOrdem, TIPOS_EVENTO } from '../dados/eventos'
import { REUNIOES, reunioesEm } from '../dados/horario'
import { mudar, useEstado } from '../dados/loja'
import { igual } from '../dados/registos'
import type { Estado, Evento, TipoEvento } from '../dados/tipos'
import { usePode } from '../rotas'
import { Bloco, Botao, BotaoIcone, Campo, CampoData, dizer, Grupo, Interruptor, Janela, Opcoes } from '../ui/base'
import { Icone } from '../ui/Icone'
import { LocaisConhecidos } from './EditarDia'

export const mesCurto = (iso: string) => MESES[deIso(iso).getMonth()].slice(0, 3)
const AVISOS = [{ v: 0, t: 'Não' }, { v: 7, t: '1 semana' }, { v: 14, t: '2 semanas' }, { v: 30, t: '1 mês' }, { v: 60, t: '2 meses' }]

/** O dia em que começa e o dia em que acaba, num quadrado com a cor do evento. */
export function DataEvento({ v }: { v: Evento }) {
  const um = v.de === v.ate, mesmo = v.de.slice(0, 7) === v.ate.slice(0, 7)
  return <span className={`data-evento ${um ? '' : 'varios'}`} data-cor={costumeDe(v.tipo).cor} aria-hidden="true"><b>{numeroDia(v.de)}{!um && mesmo && ` a ${numeroDia(v.ate)}`}</b><small>{mesCurto(v.de)}{!mesmo && ` a ${numeroDia(v.ate)} ${mesCurto(v.ate)}`}</small></span>
}

/** Um evento numa lista curta, como a do Início e a de quem só vê o programa. */
export function LinhaEvento({ v, hoje, abrir }: { v: Evento; hoje: string; abrir?: () => void }) {
  const dentro = <><DataEvento v={v} /><span><strong>{v.nome}</strong>{v.nota && <small>{v.nota}</small>}<small>{maiuscula(dizerQuando(v))}{v.local && `, ${v.local}`}</small><small className="daqui">{daqui(v, hoje)}</small></span></>
  return <li>{abrir ? <button type="button" onClick={abrir}>{dentro}<Icone n="direita" t={18} /></button> : <div>{dentro}</div>}</li>
}

/** O que a congregação tem marcado. Cada coisa diz logo o que muda nas saídas e nas reuniões. */
export function Eventos() {
  const e = useEstado(), hoje = paraIso(new Date())
  const [aberto, setAberto] = useState<string>()
  const [novo, setNovo] = useState<TipoEvento | 'escolher'>()
  const [antigos, setAntigos] = useState(false)
  const futuros = porOrdem(e.eventos.filter((v) => v.ate >= hoje)), passados = porOrdem(e.eventos.filter((v) => v.ate < hoje)).reverse()
  const preparar = new Set(aPreparar(e.eventos, hoje).map((v) => v.id))
  const cartao = (v: Evento) => (
    <li key={v.id} data-cor={costumeDe(v.tipo).cor}>
      <button type="button" onClick={() => setAberto(v.id)}>
        <DataEvento v={v} />
        <span className="do-evento">
          <strong>{v.nome}</strong>
          {v.nota && <small className="nota-evento">{v.nota}</small>}
          <small>{maiuscula(dizerQuando(v))}{v.local && `, ${v.local}`}</small>
          {oQueFaz(v).length > 0 && <span className="faz">{oQueFaz(v).map((t) => <i key={t}>{t}</i>)}</span>}
          {v.ate >= hoje && <small className={preparar.has(v.id) ? 'daqui chegar' : 'daqui'}>{daqui(v, hoje)}{preparar.has(v.id) ? ', falta preparar' : v.pronto ? ', já preparado' : ''}</small>}
        </span>
        <Icone n="direita" t={18} />
      </button>
    </li>
  )
  return (
    <div className="pagina">
      <header className="cabeca-pagina com-acao">
        <div><h1>Assembleias e eventos</h1><p>Assembleias, congresso, Celebração e visitas. Marcas o dia e a app trata das saídas e das reuniões dessa semana.</p></div>
        {e.eventos.length > 0 && <Botao tipo="forte" icone="mais" onClick={() => setNovo('escolher')}>Juntar</Botao>}
      </header>
      {!futuros.length && <section className="comecar-evento"><h2>{passados.length ? 'Não há nada marcado para a frente' : 'O que está marcado?'}</h2><EscolherTipo escolher={setNovo} /></section>}
      {agrupar(futuros, (v) => v.de.slice(0, 4)).map(([ano, l], i) => (
        <section key={ano} className="ano-eventos">
          {(i > 0 || ano !== hoje.slice(0, 4)) && <h2>{ano}</h2>}
          <ul className="eventos">{l.map(cartao)}</ul>
        </section>
      ))}
      {passados.length > 0 && <>
        <button type="button" className="ligacao" aria-expanded={antigos} onClick={() => setAntigos(!antigos)}>{antigos ? 'Esconder os que já passaram' : `Ver os que já passaram, ${passados.length}`}</button>
        {antigos && <ul className="eventos passados">{passados.slice(0, 40).map(cartao)}</ul>}
      </>}
      {novo && <EditarEvento key={novo} tipo={novo === 'escolher' ? undefined : novo} fechar={() => setNovo(undefined)} />}
      {aberto && <EditarEvento key={aberto} id={aberto} fechar={() => setAberto(undefined)} />}
    </div>
  )
}

function EscolherTipo({ escolher }: { escolher: (t: TipoEvento) => void }) {
  return (
    <ul className="tipos-evento">
      {TIPOS_EVENTO.map((t) => <li key={t.v}><button type="button" data-cor={t.cor} onClick={() => escolher(t.v)}><span className="bola"><Icone n={t.icone} t={24} /></span><span><strong>{t.t}</strong><small>{t.ajuda}</small></span></button></li>)}
    </ul>
  )
}

/** Sem `id` é um evento novo, e só fica guardado quando se toca em Juntar. */
export function EditarEvento({ id, tipo, dia, fechar }: { id?: string; tipo?: TipoEvento; /** Já se sabe em que dia é. */ dia?: string; fechar: () => void }) {
  const e = useEstado(), hoje = paraIso(new Date()), podeEscalas = usePode('escalas')
  const guardado = id ? e.eventos.find((x) => x.id === id) : undefined
  const comecar = (t: TipoEvento) => { const x = eventoNovo(t, novoId()); return dia ? mudarInicio(e, x, dia) : x }
  const [v, setV] = useState<Evento | undefined>(() => (guardado ? structuredClone(guardado) : tipo && comecar(tipo)))
  const [tirar, setTirar] = useState(false)
  const limpo = v && { ...v, nome: v.nome.trim() || costumeDe(v.tipo).t, ...(v.local !== undefined && { local: v.local.trim() || undefined }), ...(v.nota !== undefined && { nota: v.nota.trim() || undefined }) }
  const mudou = !!limpo && !!limpo.de && !igual(limpo, guardado)
  const previsto = useMemo(() => {
    if (!tirar && !mudou) return []
    const x: Estado = structuredClone(e)
    mudarEvento(x, id, tirar ? undefined : limpo, hoje, podeEscalas)
    return oQueMuda(e, x, hoje)
  }, [e, id, tirar, mudou, JSON.stringify(limpo), hoje, podeEscalas]) // eslint-disable-line react-hooks/exhaustive-deps

  if (id && !guardado) return null
  if (!v || !limpo) return <Janela titulo="Que evento é?" sub="Cada um já sabe o que costuma mudar. Depois ajustas." fechar={fechar} fim={null}><EscolherTipo escolher={(t) => setV(comecar(t))} /></Janela>

  const c = costumeDe(v.tipo), varios = v.de !== v.ate
  const guardar = () => {
    if (!mudou) return
    mudar((x) => mudarEvento(x, id, limpo, hoje, podeEscalas))
    dizer(id ? 'Evento mudado.' : 'Evento juntado.', true)
  }
  const eliminar = () => { mudar((x) => mudarEvento(x, id, undefined, hoje, podeEscalas)); dizer('Evento eliminado.', true); fechar() }
  const ateDia = (d: string) => setV({ ...v, ate: d < v.de ? v.de : d })
  /** Os dias da semana do evento, para escolher com um toque para onde passa a reunião. */
  const semana = v.de ? Array.from({ length: 7 }, (_, i) => somarDias(inicioSemana(v.de), i)) : []
  const daReuniao = REUNIOES.flatMap((q) => {
    const r = v.de ? semana.flatMap((d) => reunioesEm({ ...e, eventos: [] }, d).filter((x) => x.tipo === q.v).map((x) => ({ ...x, data: d })))[0] : undefined
    return r ? [{ q, r }] : []
  })
  const porReuniao = (t: 'meio' | 'fim', para?: string) => { const { [t]: _, ...resto } = v.reunioes ?? {}; setV(comReunioes(v, para ? { ...resto, [t]: para } : resto)) }

  return (
    <Janela
      titulo={id ? v.nome || 'Evento' : c.t} sub={v.de ? maiuscula(dizerQuando(v)) : 'Começa por dizer em que dia é.'} fechar={fechar} fim={id ? undefined : null}
      antes={id ? () => { guardar(); return true } : undefined}
      rodape={id ? <Botao tipo="perigo" icone="lixo" onClick={() => setTirar(true)}>Eliminar</Botao> : <Botao tipo="forte" disabled={!v.de || (v.tipo === 'outro' && !v.nome.trim())} onClick={() => { guardar(); fechar() }}>{v.de ? 'Juntar evento' : 'Escolhe o dia'}</Botao>}
    >
      <Bloco titulo="O evento">
      {(v.tipo === 'outro' || v.de) && <Campo rotulo="Nome"><input type="text" maxLength={80} value={v.nome} placeholder="Por exemplo, jantar da congregação" onChange={(ev) => setV({ ...v, nome: ev.target.value })} /></Campo>}
      <div className="duas-datas do-evento-datas">
        <CampoData rotulo={varios || c.dias > 1 ? 'Primeiro dia' : 'Dia'} valor={v.de} mudar={(d) => { if (d) setV(mudarInicio(e, v, d)) }} />
        {v.de && (varios || c.dias > 1) && <CampoData rotulo="Último dia" valor={v.ate} min={v.de} mudar={(d) => { if (d) ateDia(d) }} />}
      </div>
      {v.de && <>
        {c.dias === 1 && <Interruptor rotulo="Dura mais do que um dia" valor={varios} mudar={(x) => setV({ ...v, ate: x ? somarDias(v.de, 1) : v.de })} />}
        <div className="dois">
          <Campo rotulo="Hora" ajuda="Se quiseres."><span className="com-limpar"><input type="time" value={v.hora ?? ''} onChange={(ev) => setV({ ...v, hora: ev.target.value || undefined })} />{v.hora && <BotaoIcone icone="fechar" rotulo="Tirar a hora" onClick={() => setV({ ...v, hora: undefined })} />}</span></Campo>
          <Campo rotulo="Local" ajuda="Se quiseres."><input type="text" list="locais" maxLength={120} value={v.local ?? ''} placeholder="Onde é" onChange={(ev) => setV({ ...v, local: ev.target.value })} /></Campo>
        </div>
        <LocaisConhecidos />
      {v.de && <Campo rotulo="Nota" ajuda="Se quiseres. Aparece por baixo do nome e toda a gente a vê."><input type="text" maxLength={120} value={v.nota ?? ''} placeholder="Por exemplo, com o superintendente de circuito" onChange={(ev) => setV({ ...v, nota: ev.target.value })} /></Campo>}
      </>}
      </Bloco>
      {v.de && <>
        <Bloco titulo={varios ? 'O que muda nesses dias' : 'O que muda nesse dia'}>
        <Grupo rotulo={varios ? 'Há saída ao campo nesses dias?' : 'Há saída ao campo nesse dia?'}>
          <Opcoes colunas={2} rotulo="Saída ao campo" opcoes={[{ v: 'sim', t: 'Há como sempre' }, { v: 'nao', t: 'Não há' }]} ativas={[v.semSaida ? 'nao' : 'sim']} escolher={(x) => setV({ ...v, semSaida: x === 'nao' })} />
        </Grupo>
        {daReuniao.map(({ q, r }) => {
          const agora = v.reunioes?.[q.v], noutro = !!agora && agora !== 'nao'
          const outro = semana.find((d) => d !== r.data && d >= v.de && !daReuniao.some((y) => y.r.data === d)) ?? semana.find((d) => d !== r.data)!
          return (
            <Grupo key={q.v} rotulo={q.t} ajuda={noutro ? undefined : `${agora ? 'Seria' : 'É'} ${DIAS[deIso(r.data).getDay()]}, dia ${numeroDia(r.data)}, às ${r.hora}.`}>
              <Opcoes colunas={3} rotulo={q.t} opcoes={[{ v: 'igual', t: 'Há' }, { v: 'nao', t: 'Não há' }, { v: 'outro', t: 'Noutro dia' }]} ativas={[!agora ? 'igual' : noutro ? 'outro' : 'nao']} escolher={(x) => porReuniao(q.v, x === 'igual' ? undefined : x === 'nao' ? 'nao' : outro)} />
              {noutro && <div className="opcoes dias-semana" role="group" aria-label="Para que dia passa">{semana.filter((d) => d !== r.data).map((d) => <button type="button" key={d} aria-pressed={d === agora} aria-label={`${DIAS[deIso(d).getDay()]}, dia ${numeroDia(d)}`} onClick={() => porReuniao(q.v, d)}><small>{DIAS_CURTOS[deIso(d).getDay()]}</small>{numeroDia(d)}</button>)}</div>}
            </Grupo>
          )
        })}
        </Bloco>
        <Bloco titulo="Lembrete">
        <Grupo rotulo="Lembrar antes" ajuda={v.avisar ? 'Aparece no Início de quem organiza o serviço, até dizer que está preparado.' : undefined}>
          <Opcoes rotulo="Lembrar antes" opcoes={AVISOS.some((a) => a.v === (v.avisar ?? 0)) ? AVISOS : [...AVISOS, { v: v.avisar!, t: `${v.avisar} dias` }]} ativas={[v.avisar ?? 0]} escolher={(n) => setV({ ...v, avisar: n || undefined, pronto: undefined })} />
        </Grupo>
        {id && !!v.avisar && <Interruptor rotulo="Já está preparado" valor={!!v.pronto} mudar={(x) => setV({ ...v, pronto: x || undefined })} />}
        </Bloco>
        {mudou && !tirar && <VaiMudar l={previsto} v={limpo} novo={!id} />}
      </>}
      {tirar && (
        <Janela titulo="Eliminar o evento?" sub={`${v.nome}, ${dizerQuando(v)}`} fechar={() => setTirar(false)} fim={null} rodape={<><Botao onClick={() => setTirar(false)}>Deixar ficar</Botao><Botao tipo="perigo" icone="lixo" onClick={eliminar}>Eliminar</Botao></>}>
          {previsto.length ? <VaiMudar l={previsto} /> : <p>Os meses que já criaste não mudam.</p>}
        </Janela>
      )}
    </Janela>
  )
}

function VaiMudar({ l, v, novo }: { l: string[]; v?: Evento; novo?: boolean }) {
  const nada = v?.semSaida ? 'Quando criares esse mês, já vem sem saída.' : novo ? 'As saídas ficam como estão. O evento aparece no Início e na folha desse mês.' : 'As saídas ficam como estão.'
  return <div className="vai-mudar do-evento-muda" aria-live="polite"><h3>O que vai acontecer</h3><ul>{(l.length ? l : [nada]).map((x) => <li key={x}>{x}</li>)}</ul></div>
}
