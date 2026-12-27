import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { pedir, type OMeu } from '../dados/api'
import { deIso, DIAS, diasEntre, feriado, juntarPalavras, maiuscula, MESES, nomeMes, numeroDia, paraIso, semRepetir, tituloMes, quandoE } from '../dados/calendario'
import { corNumero } from '../dados/cores'
import { costumeDe, eventosEm, proximosEventos } from '../dados/eventos'
import type { MeuGrupo } from '../dados/grupos'
import { estadoVazio } from '../dados/inicial'
import { lerEvento, lerFolha, lerMes, lerTarefa, mapaCerto } from '../dados/leitores'
import { asMinhasLimpezas } from '../dados/limpeza'
import { novaPessoa } from '../dados/pessoas'
import { localDe } from '../dados/horario'
import { mudancasDeAusencias } from '../dados/respostas'
import { DIAS_PARADO, tarefasDoMes } from '../dados/servico'
import { deixaVer, type Vista } from '../dados/vistas'
import { deixarDeVer, type VerComo } from '../dados/ver-como'
import type { Ausencia, Estado } from '../dados/tipos'
import { guardar, pdfDoMes } from '../folha/exportar'
import { Folha } from '../folha/Folha'
import { avisar, Botao, dizer } from '../ui/base'
import { Casca, type ZonaMenu } from '../ui/Casca'
import { eZoom } from '../dados/zoom'
import { LogoZoom, VerFotos } from '../ui/Fotos'
import { Icone, type NomeIcone } from '../ui/Icone'
import { Marca } from '../ui/Marca'
import { transicao } from '../ui/movimento'
import { Congregacao } from './Congregacao'
import { ContaEu } from './ContaEu'
import { LinhaEvento } from './Eventos'
import { asMinhas, MinhasDesignacoes } from './MinhasDesignacoes'
import { EtiquetasDoTerritorio } from './Etiquetas'
import { Ausencias } from './Pessoas'
import { VerReunioes } from './VerReunioes'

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

/** O que há para tratar que é desta pessoa, mesmo que ela não organize o serviço. */
function OsTeusLembretes({ meu, ler }: { meu: OMeu; ler: () => Promise<void> }) {
  const [aEnviar, setAEnviar] = useState('')
  const hoje = paraIso(new Date()), este = hoje.slice(0, 7), tarefas = (meu.lembretes ?? []).map(lerTarefa)
  const l = tarefasDoMes({ ...estadoVazio(), tarefas }, este, hoje).filter((t) => !t.feita && (t.atrasada || diasEntre(hoje, t.data) <= 7))
  const feito = async (id: string, data: string) => {
    setAEnviar(id)
    try { await pedir('PUT', '/meu/lembrete', { id, mes: data.slice(0, 7) }); await ler(); dizer('Feito.') } catch (x) { avisar((x as Error).message) } finally { setAEnviar('') }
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
      <ul className="lista meus-territorios">{l.map((t, i) => <li key={i}><span className="numero">{t.numero}</span><span><strong>{t.nome || 'Sem nome'}</strong>{t.saiu && <small className={diasEntre(t.saiu, hoje) > DIAS_PARADO ? 'fora' : ''}>{t.saiu === hoje ? 'Contigo desde hoje' : `Contigo desde ${numeroDia(t.saiu)} de ${MESES[deIso(t.saiu).getMonth()]}${t.saiu.startsWith(hoje.slice(0, 4)) ? '' : ` de ${t.saiu.slice(0, 4)}`}`}</small>}<EtiquetasDoTerritorio l={t.etiquetas} /></span></li>)}</ul>
    </section>
  ) : null
}

/** As escalas e os turnos em que a pessoa está, e a limpeza do seu grupo, sem dizer quem mais lá está. */
function TambemEstas({ meu }: { meu: OMeu }) {
  const hoje = paraIso(new Date()), daLimpeza = useMemo(() => asMinhasLimpezas(meu, hoje), [meu, hoje])
  const lista = [...(meu.tambem ?? []).filter((x) => x.data >= hoje).map((x) => ({ data: x.data, nome: [x.nome, x.onde].filter(Boolean).join(', '), quando: quandoE(x.data) })), ...daLimpeza].sort((a, b) => a.data.localeCompare(b.data)).slice(0, 8)
  return lista.length ? (
    <section>
      <h2>Também estás em</h2>
      <ul className="minhas simples">
        {lista.map((x, i) => <li key={i}><div className="data" aria-hidden="true">{numeroDia(x.data)}<small>{MESES[deIso(x.data).getMonth()].slice(0, 3)}</small></div><div><strong>{x.nome}</strong><small>{x.quando}</small></div></li>)}
      </ul>
    </section>
  ) : null
}

const estadoDoMeu = (meu: OMeu): Estado => ({ ...estadoVazio(), eventos: (meu.eventos ?? []).flatMap((v) => lerEvento(v) ?? []), folha: lerFolha(meu.folha), pessoas: meu.pessoas.map((p) => novaPessoa(p.nome, { id: p.id, curto: p.curto ?? undefined })), meses: Object.fromEntries(meu.meses.map((m) => [m.chave, lerMes(m.chave, { dias: m.dias, publicado: m })])) })

/** Os dias em que a pessoa não está. Só ela e quem escolhe os nomes é que os veem. */
function QuandoFora({ meu, ler }: { meu: OMeu; ler: () => Promise<void> }) {
  const [fora, setFora] = useState<Ausencia[]>(), [eram, setEram] = useState<Ausencia[]>([]), ausencias = fora ?? meu.ausencias
  return (
    <section>
      <h2>Quando vais estar fora</h2>
      <p className="nada">Nestes dias não te escolhem. Não é preciso dizer porquê.</p>
      <Ausencias lista={ausencias} mudar={(f) => { const l = structuredClone(ausencias); f(l); if (!fora) setEram(meu.ausencias); setFora(l) }} />
      {fora && <Botao tipo="forte" onClick={async () => { try { await pedir('PUT', '/meu/ausencias', mudancasDeAusencias(eram, fora)); await ler(); setFora(undefined); dizer('Datas guardadas.') } catch (x) { avisar((x as Error).message) } }}>Guardar as datas</Botao>}
    </section>
  )
}

/** O que é desta pessoa. Primeiro o que tem de responder. */
export function ParaMim({ meu, ler, lembretes = true, fora = true }: { meu: OMeu; ler: () => Promise<void>; lembretes?: boolean; fora?: boolean }) {
  return <><MinhasDesignacoes meu={meu} ler={ler} />{lembretes && <OsTeusLembretes meu={meu} ler={ler} />}<TambemEstas meu={meu} /><OsTeusTerritorios meu={meu} />{fora && <QuandoFora meu={meu} ler={ler} />}</>
}
const SemLigacao = () => <p className="faixa falta"><Icone n="semrede" t={20} />Sem ligação. Estás a ver o que ficou guardado da última vez.</p>

/** O programa das saídas já publicado, mês a mês, com os eventos e onde fica cada sítio. */
function ProgramaDoMes({ meu }: { meu: OMeu }) {
  const asSaidas = deixaVer(meu, 'saidas')
  const [chave, setChave] = useState<string>()
  const [verFotos, setVerFotos] = useState<{ nome: string; fotos: string[]; inicio: number }>()
  const este = paraIso(new Date()).slice(0, 7)
  const estado = useMemo(() => estadoDoMeu(meu), [meu])
  const chaves = Object.keys(estado.meses).sort(), eventos = proximosEventos(estado.eventos, paraIso(new Date()), 200).slice(0, 6)
  const ver = chave ?? chaves.find((k) => k >= este) ?? chaves.at(-1)
  const sitios = (k: string) => [...new Set(estado.meses[k].dias.filter((d) => !d.anulado).flatMap((d) => d.locais))].flatMap((nome) => { const l = localDe(locaisDoMeu(meu), nome), com = meu.locais?.find((x) => x.id === l?.id); return l ? [{ nome, mapa: l.mapa, fotos: Array.from({ length: com?.fotos ?? 0 }, (_, i) => `./api/meu/foto/${l.id}/${i}?v=${com!.versao}`) }] : [] })
  return (
    <>
        {asSaidas && <section>
          <h1>{ver ? `Saídas de ${nomeMes(ver)}` : 'Saídas'}</h1>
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
              <Botao icone="guardar" onClick={() => pdfDoMes({ ...estado, opcoes: { feriado: meu.concelho ?? undefined } }, ver).then(guardar, () => avisar('Não deu para criar o PDF.'))}>Guardar em PDF</Botao>
            </>
          ) : <p className="nada">Ainda não há nenhum programa publicado.</p>}
        </section>}
        {!asSaidas && !eventos.length && <section><h1>Assembleias e eventos</h1><p className="nada">Não há nada marcado para já.</p></section>}
        {eventos.length > 0 && <section>{asSaidas ? <h2>Eventos</h2> : <h1>Assembleias e eventos</h1>}<ul className="linhas-evento">{eventos.map((v) => <LinhaEvento key={v.id} v={v} hoje={paraIso(new Date())} />)}</ul></section>}
    </>
  )
}

interface Pagina { v: 'designacoes' | 'reunioes' | 'programa' | 'congregacao' | 'conta'; t: string; i: NomeIcone; mostra?: Vista[] }
const PAGINAS: Pagina[] = [{ v: 'designacoes', t: 'As minhas designações', i: 'designacao' }, { v: 'reunioes', t: 'Reuniões', i: 'reuniao', mostra: ['reunioes', 'saidas'] }, { v: 'programa', t: 'Saídas ao campo', i: 'programa', mostra: ['saidas', 'eventos'] }, { v: 'congregacao', t: 'O meu grupo', i: 'grupos' }, { v: 'conta', t: 'A minha conta', i: 'conta' }]
/** Só as que o cargo dela deixa ver. Quem vê os eventos mas não as saídas encontra a mesma página com outro nome. */
const paginasDe = (meu: OMeu): Pagina[] => PAGINAS.filter((p) => !p.mostra || deixaVer(meu, ...p.mostra)).map((p) => (p.v === 'programa' && !deixaVer(meu, 'saidas') ? { ...p, t: 'Assembleias e eventos', i: 'evento' } : p))
/** As páginas de quem não trata de nada. Os endereços são os mesmos dos outros, para um link servir a todos. */
function usePagina() {
  const de = () => PAGINAS.find((s) => `#${s.v}` === location.hash)?.v ?? 'designacoes', [v, setV] = useState<Pagina['v']>(de)
  useEffect(() => { const f = () => transicao(() => { setV(de()); window.scrollTo({ top: 0 }) }); window.addEventListener('hashchange', f); return () => window.removeEventListener('hashchange', f) }, [])
  return v
}

const AEspera = ({ falhou, ler }: { falhou: boolean; ler: () => Promise<void> }) => <main className={`entrada ${falhou ? '' : 'a-abrir'}`}><Marca grande /><p>{falhou ? 'Sem ligação ao servidor. Tenta daqui a pouco.' : 'A abrir.'}</p>{falhou && <Botao onClick={() => void ler()}>Tentar outra vez</Botao>}</main>

/** O que vê quem tem conta mas não trata de nada. O que é dela, o programa das reuniões e o das saídas, e o seu grupo. */
export function Meu() {
  const { meu, falhou, ler } = useMeu()
  if (!meu) return <AEspera falhou={falhou} ler={ler} />
  return <AsPaginas meu={meu} falhou={falhou} ler={ler} conta={<ContaEu nome={nomeDoMeu(meu)} />} />
}
const nomeDoMeu = (meu: OMeu) => meu.pessoas.find((p) => p.id === meu.pessoa)?.nome

function AsPaginas({ meu, falhou, ler, conta, aviso }: { meu: OMeu; falhou: boolean; ler: () => Promise<void>; conta: ReactNode; aviso?: ReactNode }) {
  const pedida = usePagina(), paginas = paginasDe(meu), pagina = paginas.some((p) => p.v === pedida) ? pedida : 'designacoes', faltam = asMinhas(meu).filter((x) => x.resposta === undefined).length
  const zonas: ZonaMenu[] = [{ v: 'meu', t: '', itens: paginas.map((p) => ({ ...p, conta: p.v === 'designacoes' ? faltam : 0 })) }]
  return (
    <Casca zonas={zonas} ecra={pagina} quem={{ nome: nomeDoMeu(meu) || 'A minha conta', grupo: grupoDoMeu(meu), abrir: () => { location.hash = 'conta' } }}>
      <div className="so-ver"><main key={pagina}>{aviso}{falhou && <SemLigacao />}{pagina === 'designacoes' ? <ParaMim meu={meu} ler={ler} /> : pagina === 'reunioes' ? <VerReunioes meu={meu} /> : pagina === 'congregacao' ? <Congregacao meu={meu} /> : pagina === 'conta' ? conta : <ProgramaDoMes meu={meu} />}</main></div>
    </Casca>
  )
}

/** A app tal como outra pessoa a vê, para quem administra confirmar. Vem do servidor, pelas mesmas regras da conta dela. */
export function VerComoOutra({ quem }: { quem: VerComo }) {
  const [meu, setMeu] = useState<OMeu>(), [falhou, setFalhou] = useState(false)
  const ler = useCallback(() => pedir<OMeu>('GET', `/meu/como/${encodeURIComponent(quem.pessoa)}`).then((m) => { setMeu(m); setFalhou(false) }, () => setFalhou(true)), [quem.pessoa])
  useEffect(() => { void ler() }, [ler])
  const aviso = <div className="faixa a-ver-como" role="status"><Icone n="conta" t={22} /><span><strong>Estás a ver como {quem.nome}.</strong> Podes tocar em tudo, que daqui nada é enviado.{quem.paginas.length > 0 && ` Pela conta abre também ${juntarPalavras(quem.paginas)}.`}</span><Botao onClick={deixarDeVer}>Voltar à minha</Botao></div>
  return meu ? <AsPaginas meu={meu} falhou={falhou} ler={ler} aviso={aviso} conta={<section><h1>A minha conta</h1><p className="nada">Aqui essa pessoa vê o email e a palavra-passe dela. Só ela os vê.</p></section>} /> : <main className="entrada"><Marca grande /><p>{falhou ? 'Não deu para abrir. É preciso ter internet.' : 'A abrir.'}</p>{falhou && <Botao onClick={() => void ler()}>Tentar outra vez</Botao>}<Botao onClick={deixarDeVer}>Voltar à minha</Botao></main>
}

/** O mesmo separador, para quem trata de alguma coisa mas não vê a página dos grupos. */
export function MeuGrupoECongregacao() {
  const { meu, falhou } = useMeu()
  return <div className="pagina">{falhou && <SemLigacao />}{meu ? <Congregacao meu={meu} /> : <p className="nada">{falhou ? '' : 'A abrir.'}</p>}</div>
}

/** O separador Designações de quem também trata de outras coisas. */
export function AsMinhas() {
  const { meu, falhou, ler } = useMeu()
  return <div className="pagina estreita para-mim">{falhou && <SemLigacao />}{meu ? <ParaMim meu={meu} ler={ler} lembretes={false} fora /> : <p className="nada">{falhou ? '' : 'A abrir.'}</p>}</div>
}

/** No Início. Diz o que falta responder e mostra o que não está em mais lado nenhum. */
export function NoInicio({ veOPrograma, veOsLembretes }: { veOPrograma: boolean; veOsLembretes: boolean }) {
  const { meu, ler } = useMeu()
  if (!meu) return null
  const l = asMinhas(meu), faltam = l.filter((x) => x.resposta === undefined)
  return (
    <div className="para-mim">
      {l.length > 0 && <section><h2>As tuas designações</h2><a className={`resumo-minhas ${faltam.length ? 'falta' : ''}`} href="#designacoes"><Icone n="designacao" t={26} /><span><strong>{faltam.length ? (faltam.length === 1 ? 'Falta responder a 1' : `Falta responder a ${faltam.length}`) : 'Já respondeste a todas'}</strong><small>{`${quandoE(l[0].data)}, ${l[0].titulo.charAt(0).toLocaleLowerCase('pt')}${l[0].titulo.slice(1)}`}</small></span><Icone n="direita" t={18} /></a></section>}
      {!veOsLembretes && <OsTeusLembretes meu={meu} ler={ler} />}
      <TambemEstas meu={meu} />
      <OsTeusTerritorios meu={meu} />
      {!veOPrograma && deixaVer(meu, 'saidas', 'eventos') && <ProgramaDoMes meu={meu} />}
    </div>
  )
}
