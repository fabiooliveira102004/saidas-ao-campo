import { useEffect, useMemo, useState } from 'react'
import { pedir, type OMeu } from '../dados/api'
import { deIso, DIAS, diasEntre, feriado, maiuscula, MESES, nomeMes, numeroDia, paraIso, semRepetir, tituloMes, quandoE } from '../dados/calendario'
import { corNumero } from '../dados/cores'
import { costumeDe, eventosEm, proximosEventos } from '../dados/eventos'
import type { MeuGrupo } from '../dados/grupos'
import { estadoVazio } from '../dados/inicial'
import { lerEvento, lerFolha, lerMes, lerTarefa, mapaCerto } from '../dados/leitores'
import { novaPessoa } from '../dados/pessoas'
import { localDe, mapaDe } from '../dados/horario'
import { mudancasDeAusencias } from '../dados/respostas'
import { DIAS_PARADO, tarefasDoMes } from '../dados/servico'
import type { Ausencia, Estado } from '../dados/tipos'
import { ficheiroCalendario, minhasSaidas } from '../folha/calendarioIcs'
import { guardar, pdfDoMes } from '../folha/exportar'
import { Folha } from '../folha/Folha'
import { Botao, dizer, Recado } from '../ui/base'
import { eZoom, LogoZoom, VerFotos } from '../ui/Fotos'
import { Icone } from '../ui/Icone'
import { Marca } from '../ui/Marca'
import { QuemSou } from '../ui/QuemSou'
import { ContaEu } from './ContaEu'
import { LinhaEvento } from './Eventos'
import { Ausencias } from './Pessoas'

const CHAVE = 'saidas-meu'
const lido = (): OMeu | undefined => { try { return JSON.parse(localStorage.getItem(CHAVE) ?? 'null') ?? undefined } catch { return undefined } }

/** Guarda-se a última resposta, para se ver o programa mesmo sem internet. Com `sim` a falso não pede nada. */
export function useMeu(sim = true) {
  const [meu, setMeu] = useState(lido)
  const [falhou, setFalhou] = useState(false)
  const ler = () => pedir<OMeu>('GET', '/meu').then((m) => { setMeu(m); setFalhou(false); try { localStorage.setItem(CHAVE, JSON.stringify(m)) } catch { /* só não fica para quando não houver rede */ } }, () => setFalhou(true))
  useEffect(() => {
    if (!sim) return
    void ler()
    const f = () => { if (document.visibilityState === 'visible') void ler() }
    document.addEventListener('visibilitychange', f)
    return () => document.removeEventListener('visibilitychange', f)
  }, [sim])
  return { meu, falhou, ler }
}
export const grupoDoMeu = (meu: OMeu | undefined): MeuGrupo | null | undefined => (meu?.grupo ? { nome: meu.grupo.nome, cor: corNumero(meu.grupo.ordem), superintendente: meu.grupo.superintendente ?? undefined, sou: meu.grupo.sou } : meu && meu.grupo === null ? null : undefined)

const locaisDoMeu = (meu: OMeu) => ({ locais: (meu.locais ?? []).map((l) => ({ id: l.id, nome: l.nome, mapa: mapaCerto(l.mapa) })) })

/** As saídas de quem está a usar a app, com a resposta de cada uma. */
export function MinhasSaidas({ meu, ler }: { meu: OMeu; ler: () => Promise<void> }) {
  const [aEnviar, setAEnviar] = useState('')
  const hoje = paraIso(new Date())
  const lista = minhasSaidas(meu.meses, meu.pessoa).filter((s) => s.dia.data >= hoje)
  const responder = async (s: (typeof lista)[number], pode: boolean) => {
    setAEnviar(s.saida + s.indice)
    try { await pedir('PUT', '/meu/resposta', { mes: s.mes, saida: s.saida, indice: s.indice, pode }); await ler(); dizer(pode ? 'Obrigado. Ficou confirmado.' : 'Ficou avisado. Quem faz o programa vai ver e escolher outra pessoa.') }
    catch (x) { dizer((x as Error).message) } finally { setAEnviar('') }
  }
  if (!lista.length) return <p className="nada">Não tens nenhuma saída marcada para dirigir.</p>
  return (
    <>
      <ul className="minhas">
        {lista.map((s) => {
          const r = meu.respostas.find((x) => x.saida === s.saida && x.indice === s.indice && (!x.data || x.data === s.dia.data) && (!x.hora || x.hora === s.hora)), k = s.saida + s.indice
          return (
            <li key={k}>
              <div className="data" aria-hidden="true">{numeroDia(s.dia.data)}<small>{MESES[deIso(s.dia.data).getMonth()].slice(0, 3)}</small></div>
              <div><strong>{quandoE(s.dia.data)}, às {s.hora}</strong>{feriado(s.dia.data, meu.concelho ?? undefined) && <small className="marca-feriado"><Icone n="estrela" t={14} />Feriado</small>}<small>{s.local || 'Local por definir'}</small>{mapaDe(locaisDoMeu(meu), s.local) && <a className="abrir-mapa" href={mapaDe(locaisDoMeu(meu), s.local)} target="_blank" rel="noopener noreferrer"><Icone n="mapa" t={18} />Ver no mapa</a>}{s.dia.nota && <small>{s.dia.nota}</small>}</div>
              <div className="opcoes" role="group" aria-label={`Podes no dia ${numeroDia(s.dia.data)}`}>
                <button type="button" disabled={aEnviar === k} aria-pressed={r?.pode === true} onClick={() => responder(s, true)}>Posso</button>
                <button type="button" disabled={aEnviar === k} aria-pressed={r?.pode === false} className="nao" onClick={() => responder(s, false)}>Não posso</button>
              </div>
            </li>
          )
        })}
      </ul>
      <Botao tipo="leve" icone="semana" onClick={() => guardar(ficheiroCalendario(lista))}>Juntar ao calendário do telemóvel</Botao>
    </>
  )
}

/** O que há para tratar que é desta pessoa, mesmo que ela não organize o serviço. */
function OsTeusLembretes({ meu, ler }: { meu: OMeu; ler: () => Promise<void> }) {
  const [aEnviar, setAEnviar] = useState('')
  const hoje = paraIso(new Date()), este = hoje.slice(0, 7), tarefas = (meu.lembretes ?? []).map(lerTarefa)
  const l = tarefasDoMes({ ...estadoVazio(), tarefas }, este, hoje).filter((t) => !t.feita && (t.atrasada || diasEntre(hoje, t.data) <= 7))
  const feito = async (id: string, data: string) => {
    setAEnviar(id)
    try { await pedir('PUT', '/meu/lembrete', { id, mes: data.slice(0, 7) }); await ler(); dizer('Feito.') } catch (x) { dizer((x as Error).message) } finally { setAEnviar('') }
  }
  return l.length ? (
    <section>
      <h2>A tratar</h2>
      <ul className="tratar">{l.map((t) => <li key={t.tarefa.id}><label><input type="checkbox" checked={aEnviar === t.tarefa.id} disabled={!!aEnviar} onChange={() => void feito(t.tarefa.id, t.data)} /><span>{t.tarefa.titulo}<small>{t.atrasada ? `Era para dia ${numeroDia(t.data)}` : quandoE(t.data)}</small></span></label></li>)}</ul>
    </section>
  ) : null
}

/** Os territórios que a pessoa tem com ela. Os dos outros não se veem aqui. */
function OsTeusTerritorios({ meu }: { meu: OMeu }) {
  const hoje = paraIso(new Date()), l = meu.territorios ?? []
  return l.length ? (
    <section>
      <h2>{l.length === 1 ? 'O teu território' : 'Os teus territórios'}</h2>
      <ul className="lista meus-territorios">{l.map((t, i) => <li key={i}><span className="numero">{t.numero}</span><span><strong>{t.nome || 'Sem nome'}</strong>{t.saiu && <small className={diasEntre(t.saiu, hoje) > DIAS_PARADO ? 'fora' : ''}>{t.saiu === hoje ? 'Contigo desde hoje' : `Contigo desde ${numeroDia(t.saiu)} de ${MESES[deIso(t.saiu).getMonth()]}${t.saiu.startsWith(hoje.slice(0, 4)) ? '' : ` de ${t.saiu.slice(0, 4)}`}`}</small>}</span></li>)}</ul>
    </section>
  ) : null
}

/** As escalas e os turnos em que a pessoa está, sem dizer quem mais lá está. */
function TambemEstas({ meu }: { meu: OMeu }) {
  const hoje = paraIso(new Date()), lista = (meu.tambem ?? []).filter((x) => x.data >= hoje).slice(0, 8)
  return lista.length ? (
    <section>
      <h2>Também estás em</h2>
      <ul className="minhas simples">
        {lista.map((x, i) => <li key={i}><div className="data" aria-hidden="true">{numeroDia(x.data)}<small>{MESES[deIso(x.data).getMonth()].slice(0, 3)}</small></div><div><strong>{x.nome}{x.onde && `, ${x.onde}`}</strong><small>{quandoE(x.data)}</small></div></li>)}
      </ul>
    </section>
  ) : null
}

const estadoDoMeu = (meu: OMeu): Estado => ({ ...estadoVazio(), eventos: (meu.eventos ?? []).flatMap((v) => lerEvento(v) ?? []), folha: lerFolha(meu.folha), pessoas: meu.pessoas.map((p) => novaPessoa(p.nome, { id: p.id, curto: p.curto ?? undefined })), meses: Object.fromEntries(meu.meses.map((m) => [m.chave, lerMes(m.chave, { dias: m.dias, publicado: m })])) })

/** As saídas, as ausências e o programa publicado, do ponto de vista de quem dirige. */
export function ParaMim({ meu, falhou, ler }: { meu: OMeu; falhou: boolean; ler: () => Promise<void> }) {
  const [fora, setFora] = useState<Ausencia[]>()
  const [eram, setEram] = useState<Ausencia[]>([])
  const [chave, setChave] = useState<string>()
  const [verFotos, setVerFotos] = useState<{ nome: string; fotos: string[]; inicio: number }>()
  const este = paraIso(new Date()).slice(0, 7)
  const estado = useMemo(() => estadoDoMeu(meu), [meu])
  const chaves = Object.keys(estado.meses).sort(), eventos = proximosEventos(estado.eventos, paraIso(new Date()), 200).slice(0, 6)
  const ver = chave ?? chaves.find((k) => k >= este) ?? chaves.at(-1)
  const ausencias = fora ?? meu.ausencias
  const sitios = (k: string) => [...new Set(estado.meses[k].dias.filter((d) => !d.anulado).flatMap((d) => d.locais))].flatMap((nome) => { const l = localDe(locaisDoMeu(meu), nome), com = meu.locais?.find((x) => x.id === l?.id); return l ? [{ nome, mapa: l.mapa, fotos: Array.from({ length: com?.fotos ?? 0 }, (_, i) => `./api/meu/foto/${l.id}/${i}?v=${com!.versao}`) }] : [] })
  return (
    <>
        {falhou && <p className="faixa falta"><Icone n="semrede" t={20} />Sem ligação. Estás a ver o que ficou guardado da última vez.</p>}
        <section><h1>As tuas saídas</h1><MinhasSaidas meu={meu} ler={ler} /></section>
        <OsTeusLembretes meu={meu} ler={ler} />
        <TambemEstas meu={meu} />
        <OsTeusTerritorios meu={meu} />
        {eventos.length > 0 && <section><h2>Eventos</h2><ul className="linhas-evento">{eventos.map((v) => <LinhaEvento key={v.id} v={v} hoje={paraIso(new Date())} />)}</ul></section>}
        <section>
          <h2>Quando vais estar fora</h2>
          <p className="nada">Nestes dias não te escolhem. Não é preciso dizer porquê.</p>
          <Ausencias lista={ausencias} mudar={(f) => { const l = structuredClone(ausencias); f(l); if (!fora) setEram(meu.ausencias); setFora(l) }} />
          {fora && <Botao tipo="forte" onClick={async () => { try { await pedir('PUT', '/meu/ausencias', mudancasDeAusencias(eram, fora)); await ler(); setFora(undefined); dizer('Datas guardadas.') } catch (x) { dizer((x as Error).message) } }}>Guardar as datas</Botao>}
        </section>
        <section>
          <h2>{ver ? `Programa de ${nomeMes(ver)}` : 'Programa'}</h2>
          {ver ? (
            <>
              {chaves.length > 1 && <div className="opcoes" role="group" aria-label="Mês">{chaves.slice(-6).map((k) => <button type="button" key={k} aria-pressed={k === ver} onClick={() => setChave(k)}>{maiuscula(nomeMes(k))}</button>)}</div>}
              <ul className="proximas">
                {semRepetir(estado.meses[ver].dias).filter((d) => ver > este || ver < este || d.data >= paraIso(new Date())).map((d) => (
                  <li key={d.id} className={d.anulado ? 'anulado' : ''}><strong>{maiuscula(DIAS[deIso(d.data).getDay()])}, {numeroDia(d.data)}{feriado(d.data, meu.concelho ?? undefined) && <small className="marca-feriado"><Icone n="estrela" t={14} />Feriado</small>}{eventosEm(estado.eventos, d.data).filter((v) => v.nome !== d.anulado?.motivo).map((v) => <small key={v.id} className="marca-evento" data-cor={costumeDe(v.tipo).cor}>{v.nome}</small>)}</strong>
                    {d.anulado ? <p>Sem saída{d.anulado.motivo && `, ${d.anulado.motivo}`}</p> : d.saidas.map((s) => <p key={s.id}><time>{s.hora}</time> {s.nomes.map((x, i) => <span key={i} className={x.d === meu.pessoa ? 'sou-eu' : ''}>{estado.pessoas.find((p) => p.id === x.d)?.nome ?? x.t ?? 'Por atribuir'}{d.locais.length > 1 && d.locais[i] && <small> {d.locais[i]}</small>}</span>)}{d.locais.length === 1 && d.locais[0] && <small>{d.locais[0]}</small>}</p>)}
                    {d.nota && <p><small>{d.nota}</small></p>}</li>
                ))}
              </ul>
              {sitios(ver).length > 0 && <div className="sitios"><h3>Onde fica</h3><ul>{sitios(ver).map((l) => <li key={l.nome}>{l.fotos.length > 0 && <div className="rolo">{l.fotos.map((f, i) => <button type="button" key={f} aria-label={`Ver em grande, ${l.nome}, fotografia ${i + 1}`} onClick={() => setVerFotos({ nome: l.nome, fotos: l.fotos, inicio: i })}><img src={f} loading="lazy" alt="" onError={(ev) => { ev.currentTarget.parentElement!.hidden = true }} /></button>)}</div>}<div>{eZoom(l.nome) && <LogoZoom />}<strong>{l.nome}</strong>{l.mapa && <a className="abrir-mapa" href={l.mapa} target="_blank" rel="noopener noreferrer"><Icone n={eZoom(l.nome) ? 'sair' : 'mapa'} t={18} />{eZoom(l.nome) ? 'Entrar' : 'Ver no mapa'}</a>}</div></li>)}</ul></div>}
              {verFotos && <VerFotos {...verFotos} fechar={() => setVerFotos(undefined)} />}
              <div className="mesa" aria-label={tituloMes(ver)}><Folha concelho={meu.concelho ?? undefined} eventos={estado.eventos} mes={estado.meses[ver]} pessoas={estado.pessoas} cfg={estado.folha} /></div>
              <Botao icone="guardar" onClick={() => pdfDoMes({ ...estado, opcoes: { feriado: meu.concelho ?? undefined } }, ver).then(guardar, () => dizer('Não deu para criar o PDF.'))}>Guardar em PDF</Botao>
            </>
          ) : <p className="nada">Ainda não há nenhum programa publicado.</p>}
        </section>
    </>
  )
}

/** O que vê quem tem conta mas não trata de nada. Uma página só, sem menus. */
export function Meu() {
  const { meu, falhou, ler } = useMeu()
  const [conta, setConta] = useState(false)
  if (!meu) return <main className="entrada"><Marca grande /><p>{falhou ? 'Sem ligação ao servidor. Tenta daqui a pouco.' : 'A abrir.'}</p>{falhou && <Botao onClick={() => void ler()}>Tentar outra vez</Botao>}</main>
  const nome = meu.pessoas.find((p) => p.id === meu.pessoa)?.nome
  if (conta) return <div className="so-ver"><header><button type="button" className="ligacao" onClick={() => setConta(false)}>Voltar ao programa</button></header><main><ContaEu nome={nome} /></main><Recado /></div>
  return (
    <div className="so-ver">
      <header><Marca /><QuemSou nome={nome || 'A minha conta'} grupo={grupoDoMeu(meu)} abrir={() => setConta(true)} /></header>
      <main><ParaMim meu={meu} falhou={falhou} ler={ler} /></main>
      <Recado />
    </div>
  )
}

/** No Início de quem trata de alguma coisa. Quem não mexe no programa vê-o aqui, os outros veem só as saídas que dirigem. */
export function NoInicio({ veOPrograma, veOsLembretes }: { veOPrograma: boolean; veOsLembretes: boolean }) {
  const { meu, falhou, ler } = useMeu()
  if (!meu) return null
  if (!veOPrograma) return <div className="para-mim"><ParaMim meu={meu} falhou={falhou} ler={ler} /></div>
  const hoje = paraIso(new Date())
  const dirige = minhasSaidas(meu.meses, meu.pessoa).some((s) => s.dia.data >= hoje)
  return <div className="para-mim">{dirige && <section><h2>As tuas saídas</h2><MinhasSaidas meu={meu} ler={ler} /></section>}{!veOsLembretes && <OsTeusLembretes meu={meu} ler={ler} />}<TambemEstas meu={meu} /><OsTeusTerritorios meu={meu} /></div>
}
