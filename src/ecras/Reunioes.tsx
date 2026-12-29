import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { deIso, DIAS_CURTOS, juntarPalavras, maiuscula, paraIso, somarDias } from '../dados/calendario'
import { escolhivel } from '../dados/cargos'
import { acertarDiscurso, discursoDe } from '../dados/oradores'
import { largarPropostos, porSuplentes, verificarReuniao } from '../dados/designar'
import { textoNome, vazio } from '../dados/distribuir'
import { comIndicacoes, perguntasDaReuniao, proporComIndicacoes, useIndicacoes, useSaber } from '../dados/indicacoes'
import { mudar, useEstado } from '../dados/loja'
import { lerManual, lerSentinela, paginaDaSemana, porManual, porSentinela, semanaDoTexto, type DaSentinela, type DoManual } from '../dados/manual'
import { veIndicacoes, useNuvem } from '../dados/nuvem'
import { DA_EQUIPA, PAPEIS, papelDe, podeFazer, SECCOES, sexoDe } from '../dados/papeis'
import { diaDaReuniao, recadosDaReuniao } from '../dados/recados'
import { DAS_DESIGNACOES, donoDoCargo } from '../dados/responsavel'
import { acertarVisita, apagarReuniao, contasDe, DISCURSO, dizerLado, dizerSemana, encontroDe, encontroNovo, estadoDaSemana, idEncontro, juntarParte, porAcertarVisita, porqueNaoReune, postosDe, quandoReune, recusasDe, respostaEm, semanaDe, sitiosDosIndicadores, type Quando } from '../dados/reunioes'
import type { Encontro, Estado, TipoReuniao } from '../dados/tipos'
import { ir, usePode } from '../rotas'
import { Abre, AoLado, avisar, Botao, BotaoIcone, dizer, Janela, largarPaineis, useLargo } from '../ui/base'
import { limpezaDaReuniao } from '../dados/limpeza'
import { corDoGrupo } from '../dados/grupos'
import { Icone } from '../ui/Icone'
import { mostrarToque, parado, transicao } from '../ui/movimento'
import { Assistencia } from './Assistencia'
import { Avisar, AvisarReuniao } from './AvisarReuniao'
import { EscolherCantico } from './EscolherCantico'
import { EditarParte, EscolherParte } from './EscolherParte'
import { EscolherPessoa } from './EscolherPessoa'
import { Equipa } from './Equipa'
import { SitiosDosIndicadores } from './Indicadores'
import { IrmaosIrmas } from './IrmaosIrmas'
import { Limites, nomeDoPapel } from './Limites'
import { useMeu } from './Meu'
import { CabecaReuniao, ProgramaReuniao, type Lugar } from './ProgramaReuniao'
import { Roda } from './Proposta'
import { Quadro } from './Quadro'
import { Responsavel } from './Responsavel'
import { QuemDiscursa } from './QuemDiscursa'
import { VariasSemanas } from './VariasSemanas'
import { manutencaoNaSemana, quemNaManutencao } from '../dados/manutencao'
import { ManutencaoNaReuniao } from './Manutencao'
import { LimpaNaReuniao } from './VerLimpeza'
import { SaidasDaSemana, VerReunioes } from './VerReunioes'

export type Aba = TipoReuniao | 'saidas'
export const ABAS: { v: Aba; t: string }[] = [{ v: 'meio', t: 'Meio da semana' }, { v: 'fim', t: 'Fim de semana' }, { v: 'saidas', t: 'Saídas' }]

const NOME_DA_REUNIAO: Record<TipoReuniao, string> = { meio: 'Reunião do meio da semana', fim: 'Reunião do fim de semana' }

let pedida: { semana: string; aba: Aba; varias?: true } | undefined
/** Abre o ecrã das reuniões já na semana certa. */
export const abrirReuniao = (semana: string, aba: Aba) => { pedida = { semana, aba }; ir('reunioes') }
/** Abre logo a janela de fazer várias semanas. */
export const abrirVarias = (semana: string, aba: Aba) => { pedida = { semana, aba, varias: true }; ir('reunioes') }

/** Quem faz as designações trabalha aqui. Os outros veem o que está publicado. */
export function Reunioes() {
  const pode = usePode('designacoes')
  return pode ? <Fazer /> : <Ver />
}
function Ver() {
  const { meu, falhou } = useMeu()
  return <div className="pagina">{meu ? <VerReunioes meu={meu} /> : <p className="nada">{falhou ? 'Sem ligação ao servidor. Tenta daqui a pouco.' : 'A abrir.'}</p>}</div>
}

/** A semana e a reunião com que se abre. A de hoje, ou a que vem a seguir. */
export function ondeComecar(quando: (semana: string, tipo: TipoReuniao) => string | undefined, hoje = paraIso(new Date())): { semana: string; aba: Aba } {
  const esta = semanaDe(hoje)
  for (const semana of [esta, somarDias(esta, 7)]) for (const tipo of ['meio', 'fim'] as const) { const d = quando(semana, tipo); if (d && d >= hoje) return { semana, aba: tipo } }
  return { semana: esta, aba: 'meio' }
}

export function SemanaEAbas({ semana, aba, mudar: ir, quando, so, porPublicar, semanas }: { semana: string; aba: Aba; mudar: (s: string, a: Aba) => void; quando: (t: TipoReuniao) => Pick<Quando, 'data' | 'hora'> | undefined; /** Só estes separadores. */ so?: (a: Aba) => boolean; /** Para quem só vê, falta publicar em vez de não haver. */ porPublicar?: boolean; /** As semanas para escolher de uma vez, com o que se sabe de cada uma. */ semanas: { v: string; t?: string }[] }) {
  const esta = semanaDe(paraIso(new Date())), lista = (semanas.some((s) => s.v === semana) ? semanas : [...semanas, { v: semana }]).sort((a, b) => a.v.localeCompare(b.v))
  const andar = (n: number) => void transicao(() => ir(somarDias(semana, n * 7), aba), n > 0 ? 'frente' : 'tras'), abas = ABAS.filter((a) => !so || so(a.v))
  return (
    <>
      <div className="mudar-semana">
        <BotaoIcone icone="esquerda" rotulo="Semana anterior" onClick={() => andar(-1)} />
        <h1 className="escolher-semana"><span>{dizerSemana(semana)}</span><Icone n="baixo" t={20} />
          <select aria-label="Escolher outra semana" value={semana} onChange={(ev) => { const s = ev.target.value; void transicao(() => ir(s, aba), s > semana ? 'frente' : 'tras') }}>{lista.map((s) => <option key={s.v} value={s.v}>{[dizerSemana(s.v), s.v === esta && 'esta semana', s.t].filter(Boolean).join(', ')}</option>)}</select>
        </h1>
        <BotaoIcone icone="direita" rotulo="Semana seguinte" onClick={() => andar(1)} />
        {semana !== esta && <Botao tipo="leve" onClick={() => transicao(() => ir(esta, aba), semana < esta ? 'frente' : 'tras')}>Esta semana</Botao>}
      </div>
      {abas.length > 1 && <div className="abas desliza" role="tablist" aria-label="Reunião">
        {abas.map((a) => { const q = a.v === 'saidas' ? undefined : quando(a.v); return (
          <button type="button" role="tab" key={a.v} aria-selected={a.v === aba} onClick={() => { if (a.v !== aba) transicao(() => ir(semana, a.v), 'aba') }}><strong>{a.t}</strong><small>{a.v === 'saidas' ? 'Quem dirige' : q ? `${maiuscula(DIAS_CURTOS[deIso(q.data).getDay()])} ${deIso(q.data).getDate()}, ${q.hora}` : porPublicar ? 'Por publicar' : 'Não há'}</small></button>
        ) })}
      </div>}
    </>
  )
}

type Aberta = 'evitar' | 'enviar' | 'colar' | 'juntar' | 'sexo' | 'equipa' | 'limites' | 'responsavel' | 'publicar' | 'varias' | 'quadro' | 'indicadores' | 'apagar'

const PARA_TRAS = 8, PARA_A_FRENTE = 27

function Fazer() {
  const e = useIndicacoes(useEstado()), n = useNuvem(), comIndic = veIndicacoes(n), veSaidas = usePode('programa'), podePessoas = usePode('pessoas')
  const [{ semana, aba }, setOnde] = useState(() => pedida ?? ondeComecar((s, t) => quandoReune(e, s, t)?.data))
  const [lugar, setLugar] = useState<Lugar>(), [aberta, setAberta] = useState<Aberta | undefined>(() => (pedida?.varias ? 'varias' : undefined)), [cantico, setCantico] = useState<number>(), [previa, setPrevia] = useState<Lugar & { nome: string }>()
  const [piscar, setPiscar] = useState<string[]>([]), [lado, setLado] = useState<HTMLElement | null>(null)
  const [aPropor, setAPropor] = useState(false), largo = useLargo(1100), { porVir, comecar, saltar, aEscolher } = useEscolhas()
  const tipo: TipoReuniao = aba === 'fim' ? 'fim' : 'meio', x = aba === 'saidas' ? undefined : encontroDe(e, semana, tipo), q = quandoReune(e, semana, tipo), limpa = limpezaDaReuniao(e, semana, tipo), manutencao = manutencaoNaSemana(e, semana)
  const noSalao = <>{limpa && q && <LimpaNaReuniao nome={limpa.nome} cor={limpa.grupo ? corDoGrupo(e, limpa.grupo) : 'cinza'} />}{manutencao && <ManutencaoNaReuniao v={manutencao} quem={quemNaManutencao(e, manutencao)} />}</>
  useSaber(e, x, x ? perguntasDaReuniao(x) : [])
  const quando = x?.publicado ?? q, link = n.ligacao === 'dentro' ? `${location.origin}${location.pathname}#designacoes` : undefined
  const semanas = useMemo(() => { const esta = semanaDe(paraIso(new Date())); return Array.from({ length: PARA_TRAS + PARA_A_FRENTE }, (_, i) => { const v = somarDias(esta, (i - PARA_TRAS) * 7); const t = estadoDaSemana(e, v); return { v, t: v < esta && t !== 'publicada' ? '' : t } }) }, [e])
  const nomes = useMemo(() => e.pessoas.filter(escolhivel).map((p) => p.nome), [e.pessoas])
  useEffect(() => { pedida = undefined }, [])
  useEffect(() => { setLugar(undefined); setCantico(undefined); setPiscar([]); saltar() }, [semana, aba]) // eslint-disable-line react-hooks/exhaustive-deps
  const mudarOnde = (s: string, a: Aba) => { void largarPaineis().then(() => setOnde({ semana: s, aba: a })) }

  /** Tudo passa por aqui. Depois de publicada, a lista de quem entra acompanha sempre o que mudou. */
  const alterar = (f: (x: Encontro, e: Estado) => void, fusao = '') => mudar((est) => {
    const y = est.encontros.find((z) => z.id === idEncontro(semana, tipo))
    if (!y) return
    f(y, est)
    if (y.publicado) porSuplentes(comIndicacoes(est), y)
  }, fusao && `${semana}${tipo}${fusao}`)
  const mostrar = (l: Lugar[]) => { setPiscar(l.map((y) => `${y.parte} ${y.lado}`)); setTimeout(() => setPiscar([]), 1600) }

  const fazerProposta = async (de: Encontro, semente: number, aviso: string) => {
    if (aPropor) return
    setAPropor(true)
    await mostrarToque()
    const r = await proporComIndicacoes(e, de, semente).catch(() => undefined)
    setAPropor(false)
    if (!r) { avisar('Para propor é preciso ter internet. Tenta daqui a pouco.'); return }
    if (de === x && !r.preenchidos) { avisar('Não há mais ninguém livre para os lugares que faltam. Toca num deles para ver porquê.'); return }
    const antes = new Map(x ? postosDe(x).map((p) => [`${p.parte.id} ${p.lado}`, p.nome.d]) : [])
    mudar((est) => { est.encontros = [...est.encontros.filter((y) => y.id !== r.encontro.id), r.encontro]; if (r.encontro.publicado) porSuplentes(comIndicacoes(est), est.encontros.at(-1)!) })
    const novos = postosDe(r.encontro).filter((p) => p.nome.a && antes.get(`${p.parte.id} ${p.lado}`) !== p.nome.d).map((p) => `${p.parte.id} ${p.lado}`)
    comecar(novos, () => dizer(r.faltam.length ? `${aviso} ${r.faltam.length === 1 ? 'Ficou 1 lugar' : `Ficaram ${r.faltam.length} lugares`} sem ninguém livre.` : aviso, true))
  }
  const comecarReuniao = (comNomes: boolean) => {
    const novo = encontroNovo(e, semana, tipo)
    if (comNomes) void fazerProposta(novo, 0, 'A reunião está proposta. Toca num nome para ver porquê ou para trocar.')
    else mudar((est) => { est.encontros.push(novo) })
  }
  const outra = () => { const y = structuredClone(x!); largarPropostos(e, y); void fazerProposta(y, 1 + (Date.now() % 9973), 'Outra proposta. O que escolheste à mão e o que já foi aceite ficou.') }
  const publicar = () => {
    if (!q) return
    alterar((y) => { y.publicado = { quando: new Date().toISOString(), data: q.data, hora: q.hora, local: q.local } })
    setAberta(n.ligacao === 'dentro' ? undefined : 'enviar')
    dizer(n.ligacao === 'dentro' ? 'Publicada. Cada um já pode aceitar ou recusar a sua.' : 'Está pronta a enviar.', true)
  }

  /** A semana volta a ficar por fazer. Dá para desfazer, e por isso só pergunta quando há mais alguém a contar com ela. */
  const apagar = () => {
    if (!x) return
    setAberta(undefined); setLugar(undefined); setCantico(undefined); saltar()
    // O aviso vem depois da mudança. Se viesse antes, a própria mudança tirava-o, e ficava-se sem o Desfazer.
    transicao(() => { mudar((est) => apagarReuniao(est, x.id)); dizer(`${NOME_DA_REUNIAO[tipo]} apagada.`, true) })
  }

  /** O que se colou pode ser de outra semana. Vai para a semana dele, e o ecrã vai atrás. */
  const usarTexto = (m: Colado) => {
    const s = m.semana ?? semana, t: TipoReuniao = m.manual ? 'meio' : 'fim'
    mudar((est) => {
      if (!encontroDe(est, s, t)) est.encontros.push(encontroNovo(est, s, t))
      const y = encontroDe(est, s, t)!
      if (m.manual) porManual(y, m.manual); else porSentinela(y, m.sentinela!)
      if (y.publicado) porSuplentes(comIndicacoes(est), y)
    })
    dizer(m.manual ? 'Os títulos da semana já lá estão.' : 'O tema e os cânticos já lá estão.', true)
    setAberta(undefined)
    if (s !== semana || t !== aba) mudarOnde(s, t)
  }

  const contas = x && contasDe(e, x), avisos = useMemo(() => (x ? verificarReuniao(e, x) : []), [e, x]), graves = avisos.filter((a) => a.nivel !== 'falta'), pesam = graves.filter((a) => !a.dia)
  const mudouDia = !!x?.publicado && !!q && (q.data !== x.publicado.data || q.hora !== x.publicado.hora)
  const semSexo = e.pessoas.filter((p) => escolhivel(p) && !sexoDe(p)), recusas = x ? recusasDe(e.aceites, x) : [], recados = x ? recadosDaReuniao(e, x, link) : []
  const vagos = x ? postosDe(x).filter((p) => vazio(p.nome)) : [], porPropor = vagos.filter((p) => p.lado || !papelDe(p.parte.papel).aMao)
  const dono = donoDoCargo(e, DAS_DESIGNACOES)
  // O som, os microfones e os indicadores são só de quem estiver marcado. Sem ninguém marcado ficam vazios, e convém saber porquê.
  const semGente = podePessoas ? DA_EQUIPA.filter((c) => (x ? x.partes.some((p) => papelDe(p.papel).cargo === c) : true) && !PAPEIS.some((p) => p.cargo === c && e.pessoas.some((y) => escolhivel(y) && podeFazer(y, p.v)))) : []
  const aFazer = x?.partes.find((p) => p.id === lugar?.parte), discurso = x && discursoDe(e, x.semana)
  /** O que falta tratar. No telemóvel fica por cima do programa, e por isso é curto. */
  const aTratar = <>
      {!x && semSexo.length > 0 && aba === 'meio' && <SemSexo n={semSexo.length} abrir={() => setAberta('sexo')} />}
      {!x && semGente.length > 0 && <SemEquipa quais={semGente} abrir={() => setAberta('equipa')} />}
      {x && contas && <>
        <section>
          <h2>{contas.vazios ? (contas.vazios === 1 ? 'Falta 1 nome' : `Faltam ${contas.vazios} nomes`) : !x.publicado ? 'Está completa' : contas.recusados ? 'Há quem não possa' : contas.espera ? (contas.espera === 1 ? 'Falta 1 resposta' : `Faltam ${contas.espera} respostas`) : 'Todos aceitaram'}</h2>
          <Barra c={contas} publicada={!!x.publicado} />
          <div className="botoes">
            {contas.vazios > 0 && !porPropor.length && <Botao tipo="forte" onClick={() => setLugar({ parte: vagos[0].parte.id, lado: vagos[0].lado })}>Escolher quem falta</Botao>}
            {porPropor.length > 0 && <Botao tipo="forte" icone="distribuir" disabled={aPropor} onClick={() => void fazerProposta(x, 0, 'Entraram mais nomes.')}>{contas.vazios === contas.lugares ? 'Propor nomes' : 'Preencher os que faltam'}</Botao>}
            {q && (!x.publicado || mudouDia) && <Botao tipo={contas.vazios ? 'normal' : 'forte'} icone="publicar" onClick={() => (contas.vazios || pesam.length ? setAberta('publicar') : publicar())}>{x.publicado ? 'Publicar outra vez' : 'Publicar'}</Botao>}
            {x.publicado && <Botao icone="enviar" onClick={() => setAberta('enviar')}>Enviar</Botao>}
          </div>
          {x.publicado && n.ligacao === 'dentro' && <p className="nada">O que mudares aqui vê-se logo em todos os telemóveis.</p>}
        </section>
        {recusas.length > 0 && <section>
          <h3>Quem não pode</h3>
          <ul className="recusas">{recusas.map((r) => { const rec = recados.find((y) => y.id === r.entrou.d && y.resposta !== 'aceitou'); return (
            <li key={r.aceite.id}>
              <button type="button" onClick={() => setLugar({ parte: r.parte.id, lado: r.lado })}><strong>{textoNome({ d: r.aceite.pessoa }, e.pessoas)}</strong><small>{dizerLado(r.parte, r.lado)}</small><span className={vazio(r.entrou) ? 'falta' : ''}>{vazio(r.entrou) ? 'Não há mais ninguém livre' : `Entrou ${textoNome(r.entrou, e.pessoas)}`}</span></button>
              {rec && <Avisar r={rec} />}
            </li>
          ) })}</ul>
        </section>}
        {graves.length > 0 && <section><h3>A ver</h3><ul className="tratar">{graves.map((a, i) => <li key={i}><button type="button" className={a.nivel === 'erro' ? 'mau' : ''} onClick={() => a.parte && setLugar({ parte: a.parte, lado: (a.lado ?? 0) as 0 | 1 })}><Icone n="aviso" t={20} /><span>{a.texto}</span></button></li>)}</ul></section>}
        {porAcertarVisita(e, x) && <Visita tipo={tipo} acertar={() => { alterar((y) => acertarVisita(y)); dizer('A reunião está como é na visita.', true) }} />}
        {semSexo.length > 0 && tipo === 'meio' && <SemSexo n={semSexo.length} abrir={() => setAberta('sexo')} />}
        {semGente.length > 0 && <SemEquipa quais={semGente} abrir={() => setAberta('equipa')} />}
        {quando && quando.data <= paraIso(new Date()) && <Assistencia key={x.id} valor={x.assistencia} guardar={(v) => alterar((y) => { if (v) y.assistencia = v; else delete y.assistencia })} />}
      </>}
  </>
  const opcoes = <>
      {x && <>
        <section>
          <h3>A proposta de nomes</h3>
          <ul className="acoes-lista">
            <li><button type="button" onClick={outra}><Icone n="distribuir" /><span>Outra proposta<small>O que escolheste à mão fica</small></span></button></li>
            <li><button type="button" onClick={() => setAberta('evitar')}><Icone n="evitar" /><span>Evitar alguém nesta reunião<small>{x.evitar?.length ? x.evitar.map((id) => textoNome({ d: id }, e.pessoas)).filter(Boolean).join(', ') : 'Ninguém'}</small></span></button></li>
          </ul>
          {!comIndic && <p className="nada">Pode haver indicações que não vês. Antes de publicar, pede a um ancião para dar uma vista de olhos.</p>}
        </section>
        <section>
          <h3>As partes desta reunião</h3>
          <ul className="acoes-lista">
            <li><button type="button" onClick={() => setAberta('colar')}><Icone n="texto" /><span>{tipo === 'meio' ? 'Trazer os títulos do manual' : 'Trazer o tema de A Sentinela'}<small>Copia a semana do jw.org e cola aqui</small></span></button></li>
            <li><button type="button" onClick={() => setAberta('juntar')}><Icone n="mais" /><span>Juntar uma parte<small>Um relatório, uma entrevista, outro posto</small></span></button></li>
            <li><button type="button" className="perigo" onClick={() => (x.publicado || x.assistencia ? setAberta('apagar') : apagar())}><Icone n="lixo" /><span>Apagar esta reunião<small>{tipo === 'meio' ? 'Só a do meio da semana' : 'Só a do fim de semana'}, que fica por fazer</small></span></button></li>
          </ul>
        </section>
      </>}
      <section>
          <h3>Quem pode fazer o quê</h3>
          <ul className="acoes-lista">
            {podePessoas && <li><button type="button" onClick={() => setAberta('equipa')}><Icone n="escala" /><span>Som, vídeo e indicadores<small>Quem pode ficar em cada posto</small></span></button></li>}
            <li><button type="button" onClick={() => setAberta('indicadores')}><Icone n="porta" /><span>Onde ficam os indicadores<small>{sitiosDosIndicadores(e).map((s) => s.nome).join(', ')}</small></span></button></li>
            {comIndic && <li><button type="button" onClick={() => setAberta('limites')}><Icone n="cadeado" /><span>Indicações dos anciãos<small>Só anciãos e administrador</small></span></button></li>}
          </ul>
      </section>
      <section>
          <h3>Adiantar e imprimir</h3>
          <ul className="acoes-lista">
            <li><button type="button" onClick={() => setAberta('varias')}><Icone n="copias" /><span>Fazer várias semanas<small>As próximas 4, 8 ou 12 de uma vez</small></span></button></li>
            <li><button type="button" onClick={() => setAberta('quadro')}><Icone n="imprimir" /><span>Folha para o quadro<small>Um PDF para imprimir e afixar</small></span></button></li>
          </ul>
      </section>
      <section className="quem-trata"><h3>Quem trata das designações</h3><p>{dono?.pessoas.length ? dono.pessoas.map((p) => p.nome).join(' e ') : 'Ainda não há responsável.'}</p>{podePessoas && <Botao tipo="leve" icone="pessoas" onClick={() => setAberta('responsavel')}>{dono?.pessoas.length ? 'Mudar' : 'Escolher'}</Botao>}</section>
  </>

  return (
    <AoLado.Provider value={largo ? lado : null}>
      <div className={`com-resumo ${aba === 'saidas' ? 'sozinho' : ''}`}>
        <div className="lado-reuniao">
          <p className="nome-pagina">Reuniões da semana</p>
          <SemanaEAbas semana={semana} aba={aba} mudar={mudarOnde} quando={(t) => encontroDe(e, semana, t)?.publicado ?? quandoReune(e, semana, t)} so={(a) => veSaidas || a !== 'saidas'} semanas={semanas} />
          {aba === 'saidas' ? <SaidasDaSemana dias={Object.values(e.meses).flatMap((m) => m.dias).filter((d) => d.data >= semana && d.data <= somarDias(semana, 6))} pessoas={e.pessoas} concelho={e.opcoes.feriado} abrir={() => ir('programa')} />
            : x ? (
              <div className="folha-reuniao" key={x.id}>
                {quando && <p className="quando-reuniao"><strong>{maiuscula(diaDaReuniao(quando.data))}</strong>{[quando.hora && `às ${quando.hora}`, quando.local].filter(Boolean).join(', ')}{aEscolher && <Botao tipo="leve" onClick={saltar}>Mostrar já</Botao>}</p>}
                <CabecaReuniao leitura={x.leitura} />
                {!largo && <div className="resumo-reuniao no-topo">{aTratar}</div>}
                <ProgramaReuniao x={x} nome={(v) => textoNome(v, e.pessoas)} estado={(p, l) => (p.papel === DISCURSO && !l && p.quem.t ? discurso && (discurso.confirmado ? 'aceitou' : 'espera') : respostaEm(e.aceites, x, p.id, l, (l ? p.com : p.quem)?.d))} cantar={(i) => { saltar(); setLugar(undefined); setCantico(i) }} aCantar={cantico} tocar={(l) => { saltar(); setCantico(undefined); setLugar(l) }} aberto={lugar} previa={previa} piscar={piscar} porVir={(l) => (porVir(`${l.parte} ${l.lado}`) ? <Roda nomes={nomes} /> : undefined)} />
                {noSalao}
                {!largo && <div className="resumo-reuniao no-fim">{opcoes}</div>}
              </div>
            ) : q ? (
              <div className="sem-reuniao">
                <Icone n="reuniao" t={44} />
                <h2>Ainda não está feita</h2>
                <p>A app põe as partes do costume e propõe quem as faz, com a razão de cada nome. Depois mudas o que quiseres.</p>
                <div className="botoes"><Botao tipo="forte" icone="distribuir" disabled={aPropor} onClick={() => comecarReuniao(true)}>Propor a reunião</Botao>{tipo === 'meio' && <Botao icone="texto" onClick={() => { comecarReuniao(false); setAberta('colar') }}>Trazer do manual</Botao>}</div>
                {!largo && <div className="resumo-reuniao">{aTratar}{opcoes}</div>}
              </div>
            ) : <div className="sem-reuniao"><Icone n="evento" t={44} /><h2>Nesta semana não há</h2><p>{porqueNaoReune(e, semana, tipo) ?? 'O horário não tem esta reunião nesta semana.'}</p>{!e.reunioes.length && <Botao onClick={() => ir('semana')}>Pôr o horário das reuniões</Botao>}</div>}
          {!x && aba !== 'saidas' && <div className="no-salao">{noSalao}</div>}
        </div>
        {largo && aba !== 'saidas' && <aside className="lado-resumo"><div className="resumo-reuniao">{aTratar}{opcoes}</div><div className="painel-zona" ref={setLado} /></aside>}
      </div>
      {x && cantico !== undefined && <EscolherCantico x={x} i={cantico} sub={quando ? maiuscula(diaDaReuniao(quando.data)) : dizerSemana(semana)} abrir={setCantico} alterar={alterar} fechar={() => setCantico(undefined)} />}
      {x && lugar && aFazer?.papel === DISCURSO && <QuemDiscursa key={x.id} semana={x.semana} ver={(nome) => setPrevia(nome === undefined ? undefined : { ...lugar, nome })} mudou={() => mostrar([lugar])} fechar={() => setLugar(undefined)}>
        <OQueEsta titulo="Nota, minutos e tirar"><EditarParte parte={aFazer} alterar={(f, fusao) => alterar((y) => f(y.partes.find((p) => p.id === aFazer.id)!), fusao)} tirar={() => { alterar((y) => { y.partes = y.partes.filter((p) => p.id !== aFazer.id) }); dizer('O discurso saiu desta reunião.', true); setLugar(undefined) }} /></OQueEsta>
      </QuemDiscursa>}
      {x && lugar && aFazer?.papel !== DISCURSO && <EscolherParte key={x.id} x={x} lugar={lugar} sub={quando ? maiuscula(diaDaReuniao(quando.data)) : dizerSemana(semana)} link={link} ver={setPrevia} alterar={alterar} mudou={mostrar} abrir={setLugar} verEquipa={() => { setLugar(undefined); setAberta('equipa') }} fechar={() => setLugar(undefined)} />}
      {x && aberta === 'evitar' && <EscolherPessoa titulo="Evitar nesta reunião" sub="Só conta para as propostas. À mão podes pôr quem quiseres." varias podeCriar={false} ativas={x.evitar ?? []} fechar={() => setAberta(undefined)} escolher={(id) => alterar((y) => { const l = y.evitar ?? []; y.evitar = l.includes(id) ? l.filter((z) => z !== id) : [...l, id]; if (!y.evitar.length) delete y.evitar })} />}
      {x && aberta === 'enviar' && <AvisarReuniao x={x} sub={quando ? maiuscula(diaDaReuniao(quando.data)) : ''} link={link} fechar={() => setAberta(undefined)} />}
      {x && aberta === 'colar' && <Colar tem={x} usar={usarTexto} fechar={() => setAberta(undefined)} />}
      {aberta === 'varias' && <VariasSemanas abrir={(r) => { setAberta(undefined); mudarOnde(r.semana, r.tipo) }} fechar={() => setAberta(undefined)} />}
      {aberta === 'indicadores' && <SitiosDosIndicadores fechar={() => setAberta(undefined)} />}
      {aberta === 'quadro' && <Quadro fechar={() => setAberta(undefined)} />}
      {x && aberta === 'juntar' && <Juntar tipo={x.tipo} escolher={(papel) => { let l: Lugar | undefined; alterar((y, est) => { l = { parte: juntarParte(y, papel).id, lado: 0 }; if (papel === DISCURSO && discursoDe(est, y.semana)) acertarDiscurso(est, y.semana) }); setAberta(undefined); if (l) { mostrar([l]); setLugar(l) } }} fechar={() => setAberta(undefined)} />}
      {x && aberta === 'publicar' && <Janela titulo="Publicar assim" sub={q ? maiuscula(diaDaReuniao(q.data)) : ''} fim={null} fechar={() => setAberta(undefined)} rodape={<><Botao tipo="leve" onClick={() => setAberta(undefined)}>Voltar</Botao><Botao tipo="forte" icone="publicar" onClick={publicar}>Publicar assim</Botao></>}>
        <p>Podes publicar e tratar disto depois. O que mudares vê-se logo.</p>
        <ul className="lista-avisos">{pesam.map((a, i) => <li key={i}><Icone n="aviso" t={20} />{a.texto}</li>)}{contas!.vazios > 0 && <li><Icone n="aviso" t={20} />{contas!.vazios === 1 ? 'Falta escolher 1 nome' : `Falta escolher ${contas!.vazios} nomes`}</li>}</ul>
      </Janela>}
      {x && aberta === 'apagar' && <Janela titulo="Apagar esta reunião?" sub={quando ? maiuscula(diaDaReuniao(quando.data)) : dizerSemana(semana)} fim={null} fechar={() => setAberta(undefined)} rodape={<><Botao onClick={() => setAberta(undefined)}>Deixar ficar</Botao><Botao tipo="perigo" icone="lixo" onClick={apagar}>Apagar</Botao></>}>
        <p>{[x.publicado && 'Já está publicada. Deixa de aparecer a toda a gente, e as respostas que já deram saem também.', x.assistencia && `Perde-se a assistência que lá está, de ${x.assistencia}.`].filter(Boolean).join(' ')}</p>
      </Janela>}
      {aberta === 'sexo' && <IrmaosIrmas fechar={() => setAberta(undefined)} />}
      {aberta === 'equipa' && <Equipa fechar={() => setAberta(undefined)} />}
      {aberta === 'limites' && <Limites fechar={() => setAberta(undefined)} />}
      {aberta === 'responsavel' && <Responsavel cargo={DAS_DESIGNACOES} titulo="Quem trata das designações" fechar={() => setAberta(undefined)} />}
    </AoLado.Provider>
  )
}

const SemSexo = ({ n, abrir }: { n: number; abrir: () => void }) => <section className="faixa falta"><Icone n="pessoas" t={22} /><span>{n === 1 ? 'Falta dizer se 1 pessoa é irmão ou irmã.' : `Falta dizer se ${n} pessoas são irmãos ou irmãs.`} Até lá não entram nas propostas.</span><Botao onClick={abrir}>Dizer agora</Botao></section>

const Visita = ({ tipo, acertar }: { tipo: TipoReuniao; acertar: () => void }) => <section className="faixa aviso-leve"><Icone n="evento" t={22} /><span>{tipo === 'meio' ? 'É a semana da visita do superintendente de circuito. O discurso de serviço dele fica no lugar do estudo bíblico.' : 'É a semana da visita do superintendente de circuito. Costuma ser ele a fazer o discurso público e outro no fim, e o estudo fica com 30 minutos e sem leitor.'}</span><Botao onClick={acertar}>Pôr assim</Botao></section>

const ONDE: Record<string, string> = { som: 'no som e no vídeo', palco: 'no palco', microfones: 'nos microfones', indicador: 'como indicador' }
const SemEquipa = ({ quais, abrir }: { quais: string[]; abrir: () => void }) => <section className="faixa falta"><Icone n="escala" t={22} /><span>Ainda não disseste quem fica {juntarPalavras(quais.map((c) => ONDE[c]))}. Esses lugares ficam vazios até lá.</span><Botao onClick={abrir}>Dizer quem</Botao></section>
function OQueEsta({ titulo, children }: { titulo: string; children: ReactNode }) {
  const [aberto, setAberto] = useState(false)
  return <section className="a-parte"><button type="button" className="quem-esta" aria-expanded={aberto} onClick={() => setAberto(!aberto)}><span><small>Esta parte</small><strong>{titulo}</strong></span><Icone n="baixo" t={20} /></button><Abre aberto={aberto}>{children}</Abre></section>
}

/** Quantos aceitaram, quantos faltam e quantos lugares estão vazios. */
function Barra({ c, publicada }: { c: ReturnType<typeof contasDe>; publicada: boolean }) {
  const cheios = c.lugares - c.vazios, l = publicada
    ? [{ k: 'aceitou', n: c.aceites, t: c.aceites === 1 ? 'aceitou' : 'aceitaram' }, { k: 'espera', n: c.espera, t: 'por responder' }, { k: 'recusou', n: c.recusados, t: 'não pode' }, { k: 'vazio', n: c.vazios, t: c.vazios === 1 ? 'vazio' : 'vazios' }]
    : [{ k: 'posto', n: cheios, t: cheios === 1 ? 'escolhido' : 'escolhidos' }, { k: 'vazio', n: c.vazios, t: c.vazios === 1 ? 'vazio' : 'vazios' }]
  const ha = l.filter((y) => y.n)
  return <div className="barra-respostas"><div aria-hidden="true">{l.map((y) => <i key={y.k} className={y.k} style={{ flexGrow: y.n }} />)}</div><ul>{ha.map((y) => <li key={y.k} className={y.k}><b>{y.n}</b> {y.t}</li>)}</ul></div>
}

/** A proposta aparece nome a nome. Já está toda guardada desde o princípio, por isso nada se perde se a pessoa sair a meio. */
function useEscolhas() {
  const [s, setS] = useState<{ ordem: Map<string, number>; feitos: number }>(), fim = useRef<() => void>(undefined)
  const saltar = () => { const f = fim.current; fim.current = undefined; setS(undefined); f?.() }
  const ativo = !!s, total = s?.ordem.size ?? 0
  useEffect(() => {
    if (!ativo) return
    const inicio = performance.now(), passo = Math.min(120, 2200 / total)
    const t = setInterval(() => { const feitos = Math.floor((performance.now() - inicio - 450) / passo); if (feitos >= total) saltar(); else setS((y) => y && (feitos > y.feitos ? { ...y, feitos } : y)) }, 40)
    return () => clearInterval(t)
  }, [ativo, total])
  const comecar = (novos: string[], acabou: () => void) => { if (!novos.length || parado()) return acabou(); fim.current = acabou; setS({ ordem: new Map(novos.map((k, i) => [k, i])), feitos: -1 }) }
  return { comecar, saltar, aEscolher: ativo, porVir: (k: string) => { const o = s?.ordem.get(k); return o !== undefined && o >= Math.max(0, s!.feitos) } }
}

interface Colado { /** De que semana é, se o texto a trouxer. */ semana?: string; manual?: DoManual; sentinela?: DaSentinela }
/** O texto da semana copiado do jw.org, do manual ou de A Sentinela. Mostra o que percebeu antes de mudar alguma coisa. */
function Colar({ tem, usar, fechar }: { tem: Encontro; usar: (m: Colado) => void; fechar: () => void }) {
  const e = useEstado(), [t, setT] = useState('')
  const m = useMemo<Colado | undefined>(() => { const manual = lerManual(t), sentinela = manual ? undefined : lerSentinela(t); return manual || sentinela ? { semana: semanaDoTexto(t, tem.semana), manual, sentinela } : undefined }, [t, tem.semana])
  const la = m && encontroDe(e, m.semana ?? tem.semana, m.manual ? 'meio' : 'fim'), outra = m?.semana && m.semana !== tem.semana ? m.semana : undefined
  return (
    <Janela titulo="Trazer do jw.org" sub={tem.tipo === 'meio' ? 'Abre o manual desta semana, copia a página toda e cola aqui.' : 'Abre o estudo de A Sentinela desta semana, copia a página toda e cola aqui.'} fechar={fechar} fim={null} rodape={<><Botao tipo="leve" onClick={fechar}>Cancelar</Botao><Botao tipo="forte" disabled={!m} onClick={() => m && usar(m)}>{m?.sentinela ? 'Usar este tema' : 'Usar estes títulos'}</Botao></>}>
      <a className="botao" href={paginaDaSemana(tem.semana)} target="_blank" rel="noopener noreferrer"><Icone n="direita" t={20} />Abrir a semana de {dizerSemana(tem.semana)}</a>
      <textarea className="colar" rows={m ? 3 : 8} value={t} placeholder="Cola aqui o texto da página" aria-label="Texto da semana" onChange={(ev) => setT(ev.target.value)} />
      {t.trim() && !m && <p className="faixa falta"><Icone n="aviso" t={20} />Não encontrei as partes. Copia a página toda, desde a data até ao último cântico.</p>}
      {outra && <p className="faixa aviso-leve"><Icone n="semana" t={20} /><span>Este texto é da semana de {dizerSemana(outra)}. Fica nessa semana.</span></p>}
      {m?.manual && <><CabecaReuniao leitura={m.manual.leitura} canticos={m.manual.canticos.filter(Boolean)} /><ul className="do-manual">{m.manual.partes.map((p, i) => <li key={i} data-seccao={papelDe(p.papel).seccao}><strong>{p.titulo}</strong><small>{[p.minutos && `${p.minutos} min`, p.nota].filter(Boolean).join(', ')}</small></li>)}</ul></>}
      {m?.sentinela && <ul className="do-manual"><li data-seccao="sentinela"><strong>{m.sentinela.titulo}</strong><small>{`Cântico ${m.sentinela.canticos.filter(Boolean).join(' e cântico ')}`}</small></li></ul>}
      {la && postosDe(la).some((p) => !vazio(p.nome)) && <p className="nada">Quem já está numa parte igual continua nela.</p>}
    </Janela>
  )
}

function Juntar({ tipo, escolher, fechar }: { tipo: TipoReuniao; escolher: (papel: string) => void; fechar: () => void }) {
  const l = PAPEIS.filter((p) => (!p.de || p.de === tipo) && !p.v.startsWith('leitor-') && !p.v.startsWith('presidente-'))
  return (
    <Janela titulo="Juntar uma parte" sub="Depois escolhes quem a faz e mudas o título." fechar={fechar}>
      {SECCOES.map((s) => ({ s, l: l.filter((p) => p.seccao === s.v) })).filter((y) => y.l.length).map(({ s, l }) => <section key={s.v} className="juntar-parte"><h3>{s.t || (s.v === 'abertura' ? 'No princípio' : 'No fim')}</h3><div className="opcoes">{l.map((p) => <button type="button" key={p.v} onClick={() => escolher(p.v)}>{nomeDoPapel(p.v)}</button>)}</div></section>)}
    </Janela>
  )
}
