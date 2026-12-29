import { useEffect, useMemo, useRef, useState } from 'react'
import { dirige, entra, SAIDAS, soDeAlguns, ZOOM } from '../dados/participa'
import { respostaDe } from '../dados/respostas'
import { esquecerAusencias } from '../dados/servico'
import { chaveMes, criarMes, deIso, DIAS, diasNoMes, dizerFeriado, feriado, inicioSemana, juntarPalavras, maiuscula, MESES, mesDe, nomeMes, novoId, numeroDia, ordenar, paraIso, parteDoDia, porSemanas, regerarMes, semRepetir, somarDias, somarMeses, tituloMes } from '../dados/calendario'
import { escolhivel } from '../dados/cargos'
import { distribuir, dizSemanas, largarDaApp, semanasDescanso, textoNome, vazio, verificar, type Aviso } from '../dados/distribuir'
import { costumeDe, eventosDoMes, eventosEm, linhaDoEvento } from '../dados/eventos'
import { pausaEm, tirarPausa } from '../dados/horario'
import { agoraMesmo, aindaSePergunta, idaDe, jaFoi, type Momento } from '../dados/idas'
import { desfazer, estadoAtual, mudar, useEstado, useLoja } from '../dados/loja'
import { comPrevia, outrasVezes, type Lugar, type Previa } from '../dados/previa'
import type { Dia, Estado, Mes, Pessoa } from '../dados/tipos'
import { tomDaSaida } from '../folha/compor'
import { Folha } from '../folha/Folha'
import { Abre, AoLado, avisar, Botao, BotaoIcone, dizer, Interruptor, Janela, largarPaineis, useHaPainel, useLargo } from '../ui/base'
import { Icone } from '../ui/Icone'
import { mostrarToque, transicao } from '../ui/movimento'
import { EditarDia } from './EditarDia'
import { EditarEvento } from './Eventos'
import { EscolherNome } from './EscolherNome'
import { diferencas, publicar, situacao, voltarAoPublicado } from '../dados/publicar'
import { useNuvem } from '../dados/nuvem'
import { ir, usePode } from '../rotas'
import { Mudancas, RecuperarMes, VersoesAntigas } from './Mudancas'
import { Partilhar } from './Partilhar'
import { ConfirmarIdas, dizIda, porDizer, QuemFoi } from './QuemFoi'
import { dizEvitados, PorqueProposta, QuemEvitar, Roda, useSorteio, type Sorteio } from './Proposta'

type Aberto = { t: 'nome'; lugar: Lugar } | { t: 'foi'; lugar: Lugar } | { t: 'idas' } | { t: 'dia'; id: string } | { t: 'partilhar' } | { t: 'mais' } | { t: 'mudancas' } | { t: 'antigos' } | { t: 'evitar' } | { t: 'porque' } | null

export function MudarMes({ chave, setChave }: { chave: string; setChave: (c: string) => void }) {
  return (
    <div className="mudar-mes">
      <BotaoIcone icone="esquerda" rotulo="Mês anterior" onClick={() => transicao(() => setChave(somarMeses(chave, -1)), 'tras')} />
      <h1 key={chave} aria-live="polite">{maiuscula(nomeMes(chave))} <span>{chave.slice(0, 4)}</span></h1>
      <BotaoIcone icone="direita" rotulo="Mês seguinte" onClick={() => transicao(() => setChave(somarMeses(chave, 1)), 'frente')} />
    </div>
  )
}

/** Um dia fora do habitual é quase sempre no sítio de onde mais se sai nesse mês. */
const localMaisUsado = (m: Mes) => { const n = new Map<string, number>(); for (const d of m.dias) for (const l of d.locais) if (l) n.set(l, (n.get(l) ?? 0) + 1); return [...n].sort((a, b) => b[1] - a[1])[0]?.[0] ?? '' }

export function Programa({ chave, setChave }: { chave: string; setChave: (c: string) => void }) {
  const e = useEstado()
  const ligada = useNuvem().ligacao === 'dentro'
  const podeDesfazer = useLoja().passado.length > 0
  const mes = e.meses[chave]
  const largo = useLargo(1000)
  const [vista, setVista] = useState<'dias' | 'folha'>('dias')
  const [aberto, setAberto] = useState<Aberto>(null)
  const [destaque, setDestaque] = useState<string>()
  const [verAvisos, setVerAvisos] = useState(false)
  const [piscar, setPiscar] = useState<string[]>([])
  /** O que se está a experimentar, ainda sem mudar nada. */
  const [previa, setPrevia] = useState<Previa>()
  /** Para onde se está a apontar numa lista, para se ver logo na folha. */
  const [apontado, setApontado] = useState<Lugar>()
  const [lado, setLado] = useState<HTMLElement | null>(null)
  const haPainel = useHaPainel()
  const raiz = useRef<HTMLDivElement>(null)
  const avisos = useMemo(() => verificar(e, chave), [e, chave])
  const faltas = avisos.filter((a) => a.nivel === 'falta')
  const alertas = avisos.filter((a) => a.nivel !== 'falta')
  const { sorteio, comecar, saltar } = useSorteio()
  const agora = agoraMesmo(), faltaDizer = e.opcoes.calados?.includes('idas') ? 0 : porDizer(e, chave).length
  useEffect(() => { setVerAvisos(false); setAberto(null); saltar() }, [chave]) // eslint-disable-line react-hooks/exhaustive-deps
  /** Antes de o mês existir, quem não se quer na proposta. Depois fica guardado no próprio mês. */
  const [evitar, setEvitar] = useState<{ chave: string; l: string[] }>()
  const evitados = mes ? mes.evitar ?? [] : evitar?.chave === chave ? evitar.l : []

  const aPropor = useRef(false)
  const outraProposta = async () => {
    if (aPropor.current) return
    aPropor.current = true
    await mostrarToque()
    aPropor.current = false
    const r = distribuir(estadoAtual(), chave, 1 + (Date.now() % 99991))
    mudar((x) => { x.meses[chave] = r.mes })
    comecar(undefined, r.mes, () => dizer('Outra proposta. O que escolheste à mão ficou.', true))
  }
  /** Refaz tudo o que a app tinha escolhido, já sem essas pessoas, para o conjunto continuar equilibrado. */
  const semEles = (l: string[], descanso: number) => {
    const opcoes = { ...e.opcoes, descanso }, mudouDescanso = descanso !== semanasDescanso(e)
    const m = structuredClone(mes)
    largarDaApp(m)
    if (l.length) m.evitar = l; else delete m.evitar
    const r = distribuir({ ...e, opcoes, meses: { ...e.meses, [chave]: m } }, chave)
    mudar((x) => { x.meses[chave] = r.mes; if (mudouDescanso) x.opcoes.descanso = descanso })
    const feito = [l.length ? dizEvitados(e, l) : evitados.length ? 'Já não se evita ninguém' : '', mudouDescanso && (descanso ? `Cada um descansa pelo menos ${dizSemanas(descanso)}` : 'O descanso deixou de contar')].filter(Boolean).join('. ')
    comecar(undefined, r.mes, () => dizer(`${feito || 'Proposta refeita'}.${r.porResolver ? ` Faltam ${r.porResolver} sem ninguém livre.` : ''}`, true))
  }
  const porPublico = () => {
    const antes = mes?.publicado
    mudar((x) => publicar(x.meses[chave]))
    dizer(antes ? 'Mudanças publicadas.' : ligada ? `${tituloMes(chave)} publicado. Quem tem conta já o vê.` : `${tituloMes(chave)} dado como entregue. A partir daqui a app mostra o que mudares.`, true)
    setAberto({ t: 'partilhar' })
  }

  const preencher = (criar = false) => {
    const base = criar ? { ...e, meses: { ...e.meses, [chave]: { ...criarMes(e, chave, paraIso(new Date())), ...(evitados.length && { evitar: evitados }) } } } : e
    const r = distribuir(base, chave)
    if (!criar && !r.preenchidos) {
      avisar(e.pessoas.length ? 'Ninguém está livre para os lugares que faltam.' : 'Diz primeiro quem dirige, em Pessoas.')
      return
    }
    // Ao criar um mês aproveita-se para esquecer ausências com mais de um ano.
    mudar((x) => { x.meses[chave] = r.mes; if (criar) esquecerAusencias(x) })
    const nomes = r.preenchidos === 1 ? '1 nome distribuído' : `${r.preenchidos} nomes distribuídos`
    if (criar) scrollTo({ top: 0 })
    comecar(criar ? undefined : mes, r.mes, () => dizer(r.porResolver ? `${nomes}. Faltam ${r.porResolver} sem ninguém livre.` : `${nomes}.`, true))
  }

  /** Mostra os dias em que se mexeu, ou aquele de que fala um aviso. */
  const irPara = (dias: string[], bloco: ScrollLogicalPosition = 'center') => {
    setPiscar([])
    requestAnimationFrame(() => {
      setPiscar(dias)
      raiz.current?.querySelector(`[data-dia="${dias[0]}"]`)?.scrollIntoView({ block: bloco, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
    })
  }

  if (!mes) return (
    <>
      <MesPorFazer chave={chave} setChave={setChave} criar={() => preencher(true)} soDias={() => mudar((x) => { x.meses[chave] = { ...criarMes(x, chave, paraIso(new Date())), ...(evitados.length && { evitar: evitados }) }; esquecerAusencias(x) })} evitados={evitados} evitar={() => setAberto({ t: 'evitar' })} />
      {aberto?.t === 'evitar' && <QuemEvitar chave={chave} valor={evitados} botao="Guardar" aceitar={(l, n) => { setEvitar({ chave, l }); if (n !== semanasDescanso(e)) mudar((x) => { x.opcoes.descanso = n }) }} fechar={() => setAberto(null)} />}
    </>
  )

  const como = situacao(mes), mudou = como === 'mudado' ? diferencas(mes, e.pessoas).length : 0
  const semanas = porSemanas(semRepetir(mes.dias))
  const seguinte = somarMeses(chave, 1)
  const total = mes.dias.filter((d) => !d.anulado).reduce((n, d) => n + d.saidas.reduce((k, s) => k + s.nomes.length, 0), 0)
  /** As que já passaram e ficaram em branco. Não são para resolver, mas também não se diz que estão todas. */
  const semNome = mes.dias.some((d) => !d.anulado && d.saidas.some((s) => s.nomes.some(vazio)))
  const daApp = mes.dias.some((d) => !d.anulado && d.saidas.some((s) => s.nomes.some((n) => n.a))), dirigem = e.pessoas.filter((p) => escolhivel(p) && dirige(p))
  /** Numa saída que já passou o que interessa é se a pessoa foi. Antes disso é quem vai. */
  const abrirNome = (lugar: Lugar) => {
    const d = mes.dias.find((x) => x.id === lugar.diaId), s = d?.saidas.find((x) => x.id === lugar.saidaId)
    setAberto({ t: d && s && !d.anulado && !vazio(s.nomes[lugar.indice]) && jaFoi(d.data, s.hora, agora) ? 'foi' : 'nome', lugar })
  }
  const doLugar = aberto?.t === 'nome' || aberto?.t === 'foi' ? aberto.lugar : apontado, mostrado = comPrevia(mes, previa)
  const deQuem = previa ? [previa.nome.d, previa.volta?.d] : [doLugar && mes.dias.find((d) => d.id === doLugar.diaId)?.saidas.find((s) => s.id === doLugar.saidaId)?.nomes[doLugar.indice]?.d]
  const outras = doLugar ? deQuem.flatMap((q) => outrasVezes(mostrado, q, [doLugar, previa?.la])) : []
  const folha = (
    <Folha concelho={e.opcoes.feriado} eventos={e.eventos} mes={sorteio ? sorteio.mes(mes) : mostrado} pessoas={e.pessoas} cfg={e.folha} destaque={aberto?.t === 'dia' ? aberto.id : destaque}
      marcas={doLugar && { aqui: doLugar, la: previa?.la, outras, previsto: !!previa }}
      tocar={(z) => { saltar(); void largarPaineis().then((pode) => { if (!pode) return; if (z.saidaId) abrirNome({ diaId: z.diaId, saidaId: z.saidaId, indice: z.indice! }); else setAberto({ t: 'dia', id: z.diaId }) }) }} />
  )

  return (
    <AoLado.Provider value={largo ? lado : null}>
    <div className="com-folha" ref={raiz}>
      <div className="lado-lista" inert={largo && haPainel}>
        <header className="cabeca">
          <p className="nome-pagina">Saídas ao campo</p>
          <MudarMes chave={chave} setChave={setChave} />
          <div className="acoes">
            {faltas.length > 0 && <Botao tipo="forte" icone="distribuir" onClick={() => preencher()}>Distribuir</Botao>}
            {!faltas.length && como !== 'publicado' && mes.dias.length > 0 && <Botao tipo="forte" icone="publicar" onClick={porPublico}>{como === 'mudado' ? 'Publicar mudanças' : 'Publicar'}</Botao>}
            <Botao tipo={!faltas.length && como === 'publicado' ? 'forte' : 'normal'} icone="enviar" disabled={!mes.dias.length} onClick={() => setAberto({ t: 'partilhar' })}>Partilhar</Botao>
            <BotaoIcone icone="pontos" rotulo="Mais opções deste mês" onClick={() => setAberto({ t: 'mais' })} />
          </div>
        </header>
        {!largo && (
          <div className="opcoes vista desliza" role="group" aria-label="Como ver o mês">
            <button type="button" aria-pressed={vista === 'dias'} onClick={() => transicao(() => setVista('dias'), 'aba')}>Dias</button>
            <button type="button" aria-pressed={vista === 'folha'} onClick={() => transicao(() => setVista('folha'), 'aba')}>Folha</button>
          </div>
        )}
        {sorteio ? (
          <div className="ponto-situacao a-escolher"><p className="estado-mes" role="status"><span className="medida" style={{ '--p': sorteio.parte } as React.CSSProperties} />A escolher quem dirige</p></div>
        ) : <div className="ponto-situacao">
          {faltas.length ? (
            <p className="estado-mes falta"><span className="medida" style={{ '--p': (total - faltas.length) / Math.max(total, 1) } as React.CSSProperties} />{faltas.length === 1 ? 'Falta 1 dirigente' : `Faltam ${faltas.length} dirigentes`} em {total}</p>
          ) : (
            <p className="estado-mes certo"><Icone n="certo" t={20} />{!mes.dias.length ? 'Este mês não tem dias' : semNome ? 'As saídas que faltam têm dirigente' : total === 1 ? '1 saída, com dirigente' : `${total} saídas, todas com dirigente`}</p>
          )}
          {como === 'publicado' && <span className="situacao">Publicado a {dataCurta(mes.publicado!.quando)}</span>}
          {como === 'mudado' && <button type="button" className="situacao" onClick={() => setAberto({ t: 'mudancas' })}>{!mudou ? 'Há mudanças por publicar' : mudou === 1 ? '1 mudança por publicar' : `${mudou} mudanças por publicar`}</button>}
          {alertas.length > 0 && (
            <button type="button" className="ver-avisos" aria-expanded={verAvisos} onClick={() => setVerAvisos(!verAvisos)}>
              <Icone n="aviso" t={20} />{alertas.length === 1 ? '1 aviso' : `${alertas.length} avisos`}<Icone n="baixo" t={18} />
            </button>
          )}
          {faltaDizer > 0 && <button type="button" className="situacao" onClick={() => setAberto({ t: 'idas' })}>{faltaDizer === 1 ? '1 saída por confirmar' : `${faltaDizer} saídas por confirmar`}</button>}
          {como === 'rascunho' && dirigem.length > 0 && (
            <div className="sobre-proposta" role="group" aria-label="A proposta de nomes">
              <span>A proposta de nomes</span>
              <div className="da-proposta">
                {daApp && <button type="button" aria-label="Porquê estes nomes" onClick={() => setAberto({ t: 'porque' })}><Icone n="porque" t={18} />Porquê</button>}
                {daApp && <button type="button" onClick={() => void outraProposta()}><Icone n="distribuir" t={18} />Outra proposta</button>}
                <button type="button" aria-pressed={evitados.length > 0} aria-label={evitados.length ? `${dizEvitados(e, evitados)}. Mudar` : 'Evitar alguém na proposta'} title={dizEvitados(e, evitados) || undefined} onClick={() => setAberto({ t: 'evitar' })}><Icone n="evitar" t={18} />{evitados.length ? `${evitados.length} de fora` : 'Evitar'}</button>
              </div>
            </div>
          )}
        </div>}
        <EventosDoMes chave={chave} />
        <Abre aberto={verAvisos && !sorteio && alertas.length > 0}>
          <ul className="avisos" onMouseLeave={() => setApontado(undefined)}>{alertas.map((a, i) => <li key={i} onMouseEnter={() => setApontado(a.saidaId ? { diaId: a.diaId, saidaId: a.saidaId, indice: a.indice ?? 0 } : undefined)}><button type="button" className={a.nivel} onClick={() => { setVista('dias'); irPara([a.diaId]) }}>{a.texto}<Icone n="direita" t={18} /></button></li>)}</ul>
        </Abre>
        {(largo || vista === 'dias') && (
          <div className="semanas" key={chave}>
            {semanas.map((s) => {
              const seg = inicioSemana(s[0].data), dom = somarDias(seg, 6)
              return (
                <section key={seg}>
                  <h2>{intervalo(seg, dom)}</h2>
                  {s.map((d) => (
                    <LinhaDia key={d.id} dia={d} chave={chave} avisos={sorteio ? [] : alertas} sorteio={sorteio} dirigem={dirigem} piscar={piscar.includes(d.id)} destacar={setDestaque}
                      agora={agora} nome={(saidaId, indice) => { saltar(); abrirNome({ diaId: d.id, saidaId, indice }) }} editar={() => setAberto({ t: 'dia', id: d.id })} />
                  ))}
                </section>
              )
            })}
            {!e.meses[seguinte] && chave >= chaveMes(new Date()) && (
              <button type="button" className="seguinte" onClick={() => transicao(() => setChave(seguinte), 'frente')}>Preparar {nomeMes(seguinte)}<Icone n="direita" t={20} /></button>
            )}
          </div>
        )}
        {!largo && vista === 'folha' && <div className="mesa">{folha}<p>Toca num nome para ver sugestões e trocar, ou num dia para o mudar.</p></div>}
      </div>
      {largo && <div className="painel-zona" ref={setLado} />}
      {largo && <aside className="lado-folha">{folha}<LegendaFolha e={e} mes={mostrado} lugar={doLugar} previa={previa} /></aside>}

      {aberto?.t === 'nome' && <EscolherNome key={`${aberto.lugar.saidaId} ${aberto.lugar.indice}`} chave={chave} lugar={aberto.lugar} previa={previa} ver={setPrevia} mudou={(dias) => irPara(dias, 'nearest')} fechar={() => setAberto(null)} />}
      {aberto?.t === 'foi' && <QuemFoi chave={chave} lugar={aberto.lugar} fechar={() => setAberto(null)} emendar={() => setAberto({ t: 'nome', lugar: aberto.lugar })} />}
      {aberto?.t === 'idas' && <ConfirmarIdas chave={chave} fechar={() => setAberto(null)} />}
      {aberto?.t === 'dia' && <EditarDia key={aberto.id} chave={chave} diaId={aberto.id} fechar={() => setAberto(null)} />}
      {aberto?.t === 'evitar' && <QuemEvitar chave={chave} valor={evitados} botao={daApp ? 'Refazer a proposta' : 'Fazer a proposta'} aceitar={semEles} fechar={() => setAberto(null)} />}
      {aberto?.t === 'porque' && <PorqueProposta chave={chave} abrir={(lugar) => { setApontado(undefined); setAberto({ t: 'nome', lugar }) }} apontar={setApontado} fechar={() => { setApontado(undefined); setAberto(null) }} />}
      {aberto?.t === 'partilhar' && <Partilhar chave={chave} fechar={() => setAberto(null)} />}
      {aberto?.t === 'mudancas' && <Mudancas chave={chave} fechar={() => setAberto(null)} publicar={porPublico} />}
      {aberto?.t === 'antigos' && <VersoesAntigas chave={chave} fechar={() => setAberto(null)} />}
      {aberto?.t === 'mais' && (
        <Janela titulo={tituloMes(chave)} fechar={() => setAberto(null)}>
          <div className="menu">
            <button type="button" disabled={!podeDesfazer} onClick={() => { desfazer(); dizer('Voltei atrás uma mudança.') }}><Icone n="desfazer" /><span>Desfazer a última mudança</span></button>
            {como !== 'rascunho' && daApp && <button type="button" onClick={() => setAberto({ t: 'porque' })}><Icone n="porque" /><span>Porquê estes nomes<small>Como a app escolheu quem dirige</small></span></button>}
            <button type="button" onClick={() => {
              const id = novoId()
              const hoje = new Date()
              const n = chaveMes(hoje) === chave ? hoje.getDate() : 1
              const data = `${chave}-${String(Math.min(n, diasNoMes(chave))).padStart(2, '0')}`
              mudar((x) => { const m = x.meses[chave]; m.dias.push({ id, data, locais: [localMaisUsado(m)], saidas: [{ id: novoId(), hora: '09:30', nomes: [{}] }] }); m.dias = ordenar(m.dias) })
              setAberto({ t: 'dia', id })
            }}><Icone n="mais" /><span>Acrescentar um dia<small>Para uma saída fora do habitual</small></span></button>
            <button type="button" onClick={() => { mudar((x) => { x.meses[chave] = regerarMes(x.meses[chave], x.regras, x, paraIso(new Date())) }); dizer('Mês atualizado pelo horário.', true); setAberto(null) }}><Icone n="repor" /><span>Atualizar pelo horário<small>Traz os dias que faltam e mantém os nomes e o que juntaste à mão</small></span></button>
            {faltas.length > 0 && <button type="button" onClick={porPublico}><Icone n="publicar" /><span>Publicar já<small>{faltas.length === 1 ? 'Falta 1 nome' : `Faltam ${faltas.length} nomes`}, aparecem por atribuir</small></span></button>}
            {como === 'mudado' && <button type="button" onClick={() => { mudar((x) => voltarAoPublicado(x.meses[chave])); dizer('Ficou como estava quando foi publicado.', true); setAberto(null) }}><Icone n="historico" /><span>Voltar ao que foi publicado<small>Deita fora as mudanças feitas depois</small></span></button>}
            {ligada && <button type="button" onClick={() => setAberto({ t: 'antigos' })}><Icone n="historico" /><span>Versões anteriores<small>Ver e recuperar como estava antes</small></span></button>}
            <button type="button" onClick={() => { mudar((x) => x.meses[chave].dias.forEach((d) => d.saidas.forEach((s) => { s.nomes = s.nomes.map(() => ({})) }))); dizer('Nomes limpos.', true); setAberto(null) }}><Icone n="fechar" /><span>Limpar os nomes<small>Os dias e as horas ficam</small></span></button>
            <button type="button" className="perigo" onClick={() => { mudar((x) => { delete x.meses[chave] }); dizer(`${tituloMes(chave)} apagado.`, true); setAberto(null) }}><Icone n="lixo" /><span>Apagar este mês</span></button>
          </div>
        </Janela>
      )}
    </div>
    </AoLado.Provider>
  )
}

/** O que se está a ver na folha, dito por palavras. */
function LegendaFolha({ e, mes, lugar, previa }: { e: Estado; mes: Mes; lugar?: Lugar; previa?: Previa }) {
  const oDia = (l?: Lugar) => { const d = l && mes.dias.find((x) => x.id === l.diaId); return d ? numeroDia(d.data) : 0 }
  if (!lugar) return <p>Carrega num nome para ver sugestões e trocar, ou num dia para o mudar.</p>
  const agora = mes.dias.find((d) => d.id === lugar.diaId)?.saidas.find((s) => s.id === lugar.saidaId)?.nomes[lugar.indice]
  const quem = (previa ? [previa.nome, previa.volta] : [agora]).filter((n) => n && !vazio(n)).map((n) => ({ nome: textoNome(n!, e.pessoas), dias: outrasVezes(mes, n!.d, [lugar, previa?.la]).map((v) => numeroDia(v.data)) }))
  const tambem = quem.filter((q) => q.dias.length).map((q) => `${q.nome} também vai a ${juntarPalavras(q.dias.map(String))}`)
  const frase = previa ? `${quem[0]?.nome} a ${oDia(previa.aqui)}${quem[1] ? ` e ${quem[1].nome} a ${oDia(previa.la)}` : ''}` : ''
  return (
    <p className="legenda-folha" aria-live="polite">
      {previa && <strong>Ficava assim, {frase}.</strong>}
      <span>{tambem.length ? `${tambem.join('. ')}, com o fundo azul.` : previa ? 'Nenhum dos nomes se repete neste mês.' : quem.length ? `${quem[0].nome} só vai esta vez em ${nomeMes(mes.chave)}.` : 'Escolhe uma pessoa para a veres aqui.'}</span>
    </p>
  )
}

const dataCurta = (iso: string) => { const d = new Date(iso); return `${d.getDate()} de ${MESES[d.getMonth()]}` }

function intervalo(a: string, b: string) {
  const x = deIso(a), y = deIso(b)
  return x.getMonth() === y.getMonth() ? `${x.getDate()} a ${y.getDate()} de ${MESES[y.getMonth()]}` : `${x.getDate()} de ${MESES[x.getMonth()]} a ${y.getDate()} de ${MESES[y.getMonth()]}`
}

function LinhaDia({ dia, chave, agora, avisos, nome, editar, piscar, destacar, sorteio, dirigem }: { sorteio?: Sorteio; dirigem: Pessoa[]; dia: Dia; chave: string; agora: Momento; avisos: Aviso[]; nome: (s: string, i: number) => void; editar: () => void; piscar: boolean; destacar: (id?: string) => void }) {
  const e = useEstado()
  const f = feriado(dia.data, e.opcoes.feriado), calado = !!e.opcoes.calados?.includes('idas')
  const varios = dia.locais.length > 1
  // As mesmas cores da folha, para se ler da mesma maneira nos dois lados.
  const tom = (hora: string) => { const t = tomDaSaida(e.folha, hora, dia.locais); return t && { background: t.forte, color: t.letra } }
  return (
    <article className={`dia ${f ? 'e-feriado' : ''} ${dia.anulado ? 'anulado' : ''} ${piscar ? 'piscar' : ''}`} data-dia={dia.id} data-mes={chave} onMouseEnter={() => destacar(dia.id)} onMouseLeave={() => destacar(undefined)}>
      <div className="data" aria-hidden="true">{numeroDia(dia.data)}</div>
      <div className="dia-corpo">
        <div className="dia-topo">
          <h3><span className="so-leitor">Dia {numeroDia(dia.data)}, </span>{maiuscula(DIAS[deIso(dia.data).getDay()])}</h3>
          <p>{dia.anulado ? `Sem saída${dia.anulado.motivo ? `, ${dia.anulado.motivo}` : ''}` : varios ? '' : dia.locais[0]}</p>
          {f && <small className="marca-feriado"><Icone n="estrela" t={16} />{dizerFeriado(f)}</small>}
          {eventosEm(e.eventos, dia.data).filter((v) => v.nome !== dia.anulado?.motivo).map((v) => <small key={v.id} className="marca-evento" data-cor={costumeDe(v.tipo).cor}>{v.nome}</small>)}
          <BotaoIcone icone="editar" rotulo={`Editar dia ${numeroDia(dia.data)}`} onClick={editar} />
        </div>
        {!dia.anulado && dia.saidas.map((s) => (
          <div className="saida" key={s.id}>
            <time className={tom(s.hora) && 'com-tom'} style={tom(s.hora)}>{s.hora}</time>
            <div className="nomes">
              {s.nomes.map((n, i) => {
                if (sorteio?.porVir(s.id, i)) return <button type="button" key={i} className="nome-botao a-rodar" onClick={() => nome(s.id, i)}>{varios && <small>{dia.locais[i] || 'Sem local'}</small>}<Roda nomes={dirigem.filter((p) => entra(p, soDeAlguns(e, dia.locais[i]) ? ZOOM : SAIDAS)).map((p) => p.nome)} /></button>
                const alerta = avisos.find((a) => a.saidaId === s.id && a.indice === i)
                const passou = !vazio(n) && jaFoi(dia.data, s.hora, agora), ida = passou ? idaDe(e.meses[chave], s.id, n) : undefined
                const confirmou = !alerta && !passou && !!n.d && !!respostaDe(e.respostas, { data: dia.data, hora: s.hora, saida: s.id, indice: i }, n.d)?.pode
                return (
                  <button type="button" key={i} className={`nome-botao ${sorteio && n.a ? 'assentou' : ''} ${vazio(n) ? 'vazio' : ''} ${alerta ? alerta.nivel : ''}`} onClick={() => nome(s.id, i)}>
                    {varios && <small>{dia.locais[i] || 'Sem local'}</small>}
                    <span key={textoNome(n, e.pessoas)} className={`escrito-lista ${ida && !ida.foi ? 'faltou' : ''}`}>{vazio(n) ? 'Escolher quem dirige' : textoNome(n, e.pessoas)}</span>
                    {alerta && <em><Icone n="aviso" t={16} />{alerta.curto}</em>}
                    {ida ? <em className={ida.foi ? 'confirmou' : 'nao-foi'}><Icone n={ida.foi ? 'certo' : 'fechar'} t={16} />{dizIda(ida, e)}</em> : passou && !calado && aindaSePergunta(dia.data, agora) && <em className="por-confirmar">Por confirmar</em>}
                    {confirmou && <em className="confirmou"><Icone n="certo" t={16} />Confirmou</em>}
                  </button>
                )
              })}
            </div>
          </div>
        ))}
        {dia.nota && <p className="nota">{dia.nota}</p>}
      </div>
    </article>
  )
}

/** O que há marcado neste mês. Toca-se para ver ou mudar. */
function EventosDoMes({ chave }: { chave: string }) {
  const e = useEstado(), [aberto, setAberto] = useState<string>(), l = eventosDoMes(e.eventos, chave)
  return (
    <>
      {l.length > 0 && <ul className="eventos-do-mes" aria-label="Eventos deste mês">{l.map((v) => <li key={v.id}><button type="button" data-cor={costumeDe(v.tipo).cor} onClick={() => setAberto(v.id)}>{linhaDoEvento({ ...v, hora: undefined, local: undefined })}</button></li>)}</ul>}
      {aberto && <EditarEvento key={aberto} id={aberto} fechar={() => setAberto(undefined)} />}
    </>
  )
}

function MesPorFazer({ chave, setChave, criar, soDias, evitados, evitar }: { chave: string; setChave: (c: string) => void; criar: () => void; soDias: () => void; evitados: string[]; evitar: () => void }) {
  const e = useEstado()
  const ligada = useNuvem().ligacao === 'dentro'
  const podePessoas = usePode('pessoas'), ha = e.pessoas.some(dirige)
  const hoje = paraIso(new Date()), previsto = useMemo(() => criarMes(e, chave, hoje), [chave, e, hoje]), aMeio = chave === hoje.slice(0, 7) && previsto.dias.length < mesDe(e, chave).dias.length
  const n = previsto.dias.length
  // No verão às vezes não se sai ao sábado à tarde, por causa do calor. Muda de ano para ano, por isso pergunta-se aqui.
  const de = `${chave}-01`, ate = `${chave}-${diasNoMes(chave)}`, pausa = pausaEm(e, 6, 'tardes', de, ate)
  const verao = ['07', '08'].includes(chave.slice(5)) && e.regras.some((r) => r.ativa && r.dia === 6 && r.horas.some((h) => parteDoDia(h) === 'tardes') && (!r.de || r.de <= ate) && (!r.ate || r.ate >= de))
  return (
    <div className="por-fazer">
      <p className="nome-pagina">Saídas ao campo</p>
      <MudarMes chave={chave} setChave={setChave} />
      <div className="rascunho" aria-hidden="true"><Folha concelho={e.opcoes.feriado} eventos={e.eventos} mes={previsto} pessoas={[]} cfg={e.folha} /></div>
      <div className="convite">
        {n ? (
          <>
            <h2>{maiuscula(nomeMes(chave))} ainda não está feito</h2>
            <EventosDoMes chave={chave} />
            <p>{aMeio ? 'A partir de hoje' : 'Pelo horário'} {n === 1 ? 'é 1 dia' : `são ${n} dias`} de saída. {ha ? 'A app pode já escolher quem dirige, e depois mudas o que quiseres.' : 'Ainda não há ninguém marcado para dirigir.'}</p>
            {verao && <Interruptor rotulo="Há saída ao sábado à tarde" ajuda={`Se em ${nomeMes(chave)} não houver, por causa do calor, desliga.`} valor={!pausa} mudar={(v) => mudar((x) => { if (v) tirarPausa(x, 6, 'tardes', de, ate, novoId); else x.pausas.push({ id: novoId(), dia: 6, parte: 'tardes', de, ate }) })} />}
            {ha && <button type="button" className="evitar-antes" aria-pressed={evitados.length > 0} onClick={evitar}><span><strong>{evitados.length ? dizEvitados(e, evitados) : 'Evitar alguém'}</strong><small>{evitados.length ? 'Toca para mudar' : `Quem não queres na proposta de ${nomeMes(chave)}`}</small></span><Icone n="direita" t={20} /></button>}
            <div className="botoes">
              {ha ? <Botao tipo="forte" icone="distribuir" onClick={criar}>Criar já com os nomes</Botao> : podePessoas && <Botao tipo="forte" icone="pessoas" onClick={() => ir('pessoas')}>Juntar pessoas</Botao>}
              <Botao onClick={soDias}>Criar só os dias</Botao>
            </div>
            {ligada && <RecuperarMes chave={chave} />}
          </>
        ) : (
          <>
            <h2>Falta o horário</h2>
            <p>Diz em que dias costuma haver saída e os meses passam a aparecer feitos.</p>
            <div className="botoes"><Botao tipo="forte" icone="semana" onClick={() => ir('semana')}>Fazer o horário</Botao></div>
          </>
        )}
      </div>
    </div>
  )
}
