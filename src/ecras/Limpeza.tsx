import { useCallback, useMemo, useState } from 'react'
import { agrupar, deIso, DIAS, diasEntre, inicioSemana, juntarPalavras, maiuscula, novoId, paraIso, tituloMes } from '../dados/calendario'
import { vazio } from '../dados/distribuir'
import { corDoGrupo, gruposPorOrdem } from '../dados/grupos'
import { COMO, dizerGeral, dizerNaVez, dizerVez, geraisPorVir, limpezaDe, mesDaVez, mudarComo, nomeDoGrupo, ordemDosGrupos, porRepartir, porVez, quemLimpa, quemNaGeral, refazer, repartir, semVez, SALAO, terLimpeza, textoLimpeza, todasAsVezes, trocarGrupo, vezesDe, vezesDoGrupo, type Vez } from '../dados/limpeza'
import { mudar, useEstado } from '../dados/loja'
import { DA_LIMPEZA, donoDoCargo } from '../dados/responsavel'
import type { ComoLimpa, Estado, Limpeza, LimpezaGeral } from '../dados/tipos'
import { paginasDaLimpeza, partilharTexto, pdfDaLimpeza, podePartilharTexto } from '../folha/exportar'
import { ir, usePode } from '../rotas'
import { avisar, Botao, BotaoIcone, Campo, CampoData, dizer, Grupo, Janela, Opcoes } from '../ui/base'
import { Icone } from '../ui/Icone'
import { manutencoesPorVir, dizerManutencao, quemNaManutencao } from '../dados/manutencao'
import { SeccaoManutencao } from './Manutencao'
import { useCongregacao } from './Quadro'
import { Papel } from './Papel'
import { Responsavel } from './Responsavel'

/** Quantas semanas se repartem ao começar, e quantas se juntam de cada vez que se pede mais. */
const MEIO_ANO = 26, MAIS = 13
/** Quantas se veem sem abrir a lista toda. */
const A_VISTA = 9
const doSalao = (e: Estado) => e.limpezas.find((x) => x.id === SALAO)!
type Janelas = 'como' | 'fazer' | 'quadro' | 'responsavel'

/** Quem limpa o salão em cada semana. Escolhe-se quem começa e a app põe os outros grupos a seguir, pela ordem. */
export function PaginaLimpeza() {
  const e = useEstado(), hoje = paraIso(new Date()), l = limpezaDe(e), podePessoas = usePode('pessoas'), veGrupos = usePode('pessoas') || usePode('servico')
  const [aberta, setAberta] = useState<Janelas>(), [escolher, setEscolher] = useState<Vez>(), [geral, setGeral] = useState<string>(), [todas, setTodas] = useState(false), [antigas, setAntigas] = useState(false)
  const comecada = !!l && Object.keys(l.semanas).length > 0
  const { vezes, passadas } = useMemo(() => {
    if (!l || !comecada) return { vezes: [], passadas: [] }
    const ultima = Object.keys(l.semanas).sort().at(-1)!, quantas = Math.max(4, Math.round(diasEntre(inicioSemana(hoje), ultima) / 7) + 1)
    return { vezes: vezesDe(e, l.como, hoje, quantas).filter((v) => v.ate >= hoje), passadas: todasAsVezes(e, l).filter((v) => v.ate < hoje && !v.sem && !vazio(quemLimpa(l, v))).reverse().slice(0, 26) }
  }, [e, l, comecada, hoje])
  const dono = donoDoCargo(e, DA_LIMPEZA), gerais = l ? geraisPorVir(l, hoje) : []

  const cabeca = (
    <header className="cabeca-pagina com-acao">
      <div><h1>Limpeza e manutenção</h1><p>Que grupo limpa o salão, e quando é a manutenção de cada mês. Todos na congregação veem, e cada um vê a vez do seu grupo.</p></div>
      {l && (comecada || l.manutencao) && <Botao tipo="forte" icone="enviar" onClick={() => { const t = textoLimpeza(e, l, vezes.slice(0, 14), hoje); if (podePartilharTexto()) void partilharTexto(t); else navigator.clipboard.writeText(t).then(() => dizer('Texto copiado. É só colar no grupo.'), () => avisar('Não deu para copiar.')) }}>Enviar</Botao>}
    </header>
  )
  if (!e.grupos.length) return <div className="pagina limpeza">{cabeca}<div className="sem-reuniao"><Icone n="grupos" t={44} /><h2>Primeiro os grupos</h2><p>A limpeza reparte-se pelos grupos de serviço de campo, e ainda não há nenhum.</p>{veGrupos && <Botao tipo="forte" onClick={() => ir('grupos')}>Criar os grupos</Botao>}</div><div className="resumo-reuniao a-parte"><SeccaoManutencao /></div></div>
  if (!l || !comecada) return <div className="pagina limpeza">{cabeca}<div className="duas-limpeza"><Comecar /><div className="resumo-reuniao"><SeccaoManutencao /></div></div></div>

  const esta = vezes.filter((v) => !v.sem && v.de <= hoje && v.ate >= hoje), destaque = esta.length ? esta : vezes.filter((v) => !v.sem).slice(0, 1), agora = esta.length > 0
  const outras = vezes.filter((v) => !destaque.includes(v)), faltam = porRepartir(e, l, vezes, hoje), novos = semVez(e, l, vezes), ver = todas ? outras : outras.slice(0, A_VISTA)
  const juntar = (n: number) => {
    const de = inicioSemana(hoje), ultima = Object.keys(l.semanas).sort().at(-1)!, quantas = Math.max(0, Math.round(diasEntre(de, ultima) / 7) + 1) + n
    mudar((x) => { repartir(x, doSalao(x), vezesDe(x, l.como, hoje, quantas), hoje) })
    setTodas(true); dizer(n ? 'Mais três meses repartidos.' : 'Já está tudo repartido.', true)
  }
  const denovo = () => { mudar((x) => refazer(x, doSalao(x), vezesDe(x, l.como, hoje, Math.round(diasEntre(inicioSemana(hoje), Object.keys(l.semanas).sort().at(-1)!) / 7) + 1), hoje)); dizer('Repartido outra vez. O que escolheste à mão ficou.', true) }
  const linha = (v: Vez) => {
    const n = quemLimpa(l, v), quando = maiuscula(dizerVez(v, l.como))
    return v.sem ? <li key={v.chave} className="sem"><span>{quando}</span><small>{v.sem}</small></li>
      : <li key={v.chave} data-cor={n.d ? corDoGrupo(e, n.d) : 'cinza'}><button type="button" className={vazio(n) ? 'vazio' : ''} aria-label={`${quando}, ${nomeDoGrupo(e, n) || 'por escolher'}. Mudar`} onClick={() => setEscolher(v)}><span>{quando}</span><strong key={nomeDoGrupo(e, n)}><i className="pinta" />{nomeDoGrupo(e, n) || 'Escolher'}</strong><Icone n="direita" t={18} /></button></li>
  }
  return (
    <div className="pagina limpeza">
      {cabeca}
      <div className="duas-limpeza">
        <div>
          {destaque.map((v) => { const n = quemLimpa(l, v); return (
            <button type="button" key={v.chave} className="esta-limpeza" data-cor={n.d ? corDoGrupo(e, n.d) : 'cinza'} onClick={() => setEscolher(v)}>
              <small>{!agora ? 'A seguir' : l.como === 'mes' ? 'Este mês' : l.como === 'reuniao' ? 'Hoje' : 'Esta semana'}</small>
              <strong key={nomeDoGrupo(e, n)}>{nomeDoGrupo(e, n) || 'Por escolher'}</strong>
              <span>{maiuscula(dizerVez(v, l.como))}{l.como === 'semana' && v.dias.length > 0 && `. Reunião ${juntarPalavras(v.dias.map((d) => `${[0, 6].includes(deIso(d.data).getDay()) ? 'no' : 'na'} ${DIAS[deIso(d.data).getDay()]}`))}`}</span>
              <Icone n="limpeza" t={92} />
            </button>
          ) })}
          {faltam.length > 0 && <p className="faixa falta"><Icone n="aviso" t={20} /><span>{faltam.length === 1 ? `Falta o grupo ${dizerNaVez(faltam[0], l.como)}.` : `Faltam ${faltam.length} grupos por escolher.`}</span><Botao onClick={() => juntar(0)}>Repartir</Botao></p>}
          {novos.length > 0 && <p className="faixa aviso-leve"><Icone n="grupos" t={20} /><span>{novos.length === 1 ? `O ${novos[0].nome} ainda não tem nenhuma vez.` : `${juntarPalavras(novos.map((g) => g.nome))} ainda não têm nenhuma vez.`}</span><Botao onClick={denovo}>Repartir com todos</Botao></p>}
          {agrupar(ver, mesDaVez).map(([m, lista]) => <section key={m} className="mes-limpeza">{l.como !== 'mes' && <h2>{tituloMes(m)}</h2>}<ul className="vezes">{lista.map(linha)}</ul></section>)}
          <div className="botoes-leves">
            {outras.length > A_VISTA && <button type="button" className="ligacao" onClick={() => setTodas(!todas)}>{todas ? 'Ver menos' : `Ver mais ${outras.length - A_VISTA}`}</button>}
            {(todas || outras.length <= A_VISTA) && <button type="button" className="ligacao" onClick={() => juntar(MAIS)}>Juntar mais três meses</button>}
            {passadas.length > 0 && <button type="button" className="ligacao" aria-expanded={antigas} onClick={() => setAntigas(!antigas)}>{antigas ? 'Esconder as que passaram' : 'Ver as que passaram'}</button>}
          </div>
          {antigas && <ul className="vezes passadas">{passadas.map((v) => { const n = quemLimpa(l, v); return <li key={v.chave} data-cor={n.d ? corDoGrupo(e, n.d) : 'cinza'}><span>{maiuscula(dizerVez(v, l.como))}</span><strong><i className="pinta" />{nomeDoGrupo(e, n)}</strong></li> })}</ul>}
        </div>
        <div className="resumo-reuniao">
          <SeccaoManutencao />
          <section>
            <h3>Limpezas gerais</h3>
            {gerais.length > 0 && <ul className="acoes-lista">{gerais.map((g) => <li key={g.id}><button type="button" onClick={() => setGeral(g.id)}><Icone n="semana" /><span>{dizerGeral(g)}<small>{[quemNaGeral(e, g), g.nota].filter(Boolean).join('. ')}</small></span></button></li>)}</ul>}
            {!gerais.length && <p className="nada">Uma limpeza maior, por exemplo antes da Celebração. Podem ir todos ou só alguns grupos.</p>}
            <Botao icone="mais" onClick={() => setGeral('')}>Marcar limpeza geral</Botao>
          </section>
          <section>
            <h3>O programa</h3>
            <ul className="acoes-lista">
              <li><button type="button" onClick={() => setAberta('fazer')}><Icone n="lembrete" /><span>O que há para fazer<small>{l.fazer.length ? `${l.fazer[0]}${l.fazer.length > 1 ? ` e mais ${l.fazer.length - 1}` : ''}` : 'Ainda não há lista'}</small></span></button></li>
              <li><button type="button" onClick={() => setAberta('quadro')}><Icone n="imprimir" /><span>Folha para o quadro<small>Um PDF para imprimir e afixar</small></span></button></li>
              <li><button type="button" onClick={() => setAberta('como')}><Icone n="distribuir" /><span>O que calha a cada grupo<small>{COMO.find((c) => c.v === l.como)!.t}</small></span></button></li>
              <li><button type="button" onClick={denovo}><Icone n="repor" /><span>Repartir outra vez<small>O que escolheste à mão fica</small></span></button></li>
            </ul>
          </section>
          <section className="quem-trata"><h3>Quem trata da limpeza</h3><p>{dono?.nome ?? 'Ainda não há responsável.'}</p>{podePessoas && <Botao tipo="leve" icone="pessoas" onClick={() => setAberta('responsavel')}>{dono ? 'Mudar' : 'Escolher'}</Botao>}</section>
        </div>
      </div>
      {escolher && <EscolherGrupo l={l} vezes={vezes} v={escolher} fechar={() => setEscolher(undefined)} />}
      {geral !== undefined && <Geral g={l.gerais.find((g) => g.id === geral)} fechar={() => setGeral(undefined)} />}
      {aberta === 'como' && <Como l={l} fechar={() => setAberta(undefined)} />}
      {aberta === 'fazer' && <OQueFazer l={l} fechar={() => setAberta(undefined)} />}
      {aberta === 'quadro' && <FolhaDaLimpeza l={l} vezes={vezes} fechar={() => setAberta(undefined)} />}
      {aberta === 'responsavel' && <Responsavel cargo={DA_LIMPEZA} titulo="Quem trata da limpeza" fechar={() => setAberta(undefined)} />}
    </div>
  )
}

const EscolherComo = ({ como, escolher }: { como: ComoLimpa; escolher: (c: ComoLimpa) => void }) => (
  <div className="como-limpa" role="group" aria-label="O que calha a cada grupo">{COMO.map((c) => <button type="button" key={c.v} aria-pressed={c.v === como} onClick={() => escolher(c.v)}><strong>{c.t}</strong><small>{c.ajuda}</small></button>)}</div>
)

/** Duas perguntas, e fica meio ano repartido. */
function Comecar() {
  const e = useEstado(), hoje = paraIso(new Date()), [como, setComo] = useState<ComoLimpa>('semana')
  const primeira = useMemo(() => vezesDe(e, como, hoje, 8).find((v) => !v.sem && v.ate >= hoje), [e, como, hoje])
  const comecar = (grupo: string) => {
    mudar((x) => { const l = terLimpeza(x), vezes = vezesDe(x, como, hoje, MEIO_ANO), v = vezes.find((y) => y.chave === primeira?.chave); l.como = como; if (v) porVez(l, v, { d: grupo }, hoje); repartir(x, l, vezes, hoje) })
    dizer('Está repartido por meio ano.', true)
  }
  return (
    <div className="comecar-limpeza">
      <section><h2>O que calha a cada grupo?</h2><EscolherComo como={como} escolher={setComo} /></section>
      {primeira ? <section>
        <h2>Quem limpa {primeira.de <= hoje && como !== 'reuniao' ? (como === 'mes' ? 'este mês' : 'esta semana') : dizerNaVez(primeira, como)}?</h2>
        <p>A seguir vêm os outros grupos, pela ordem. Depois mudas o que quiseres.</p>
        <div className="opcoes">{gruposPorOrdem(e).map((g) => <button type="button" key={g.id} data-cor={corDoGrupo(e, g.id)} onClick={() => comecar(g.id)}>{g.nome}</button>)}</div>
      </section> : <p className="nada">Nas próximas semanas não há reuniões.</p>}
    </div>
  )
}

function EscolherGrupo({ l, vezes, v, fechar }: { l: Limpeza; vezes: Vez[]; v: Vez; fechar: () => void }) {
  const e = useEstado(), hoje = paraIso(new Date()), atual = quemLimpa(l, v), todas = useMemo(() => todasAsVezes(e, l), [e, l]), nome = (id: string) => nomeDoGrupo(e, { d: id })
  const ordem = useMemo(() => ordemDosGrupos(e, l, vezes, v), [e, l, vezes, v])
  const outraDe = (id: string) => vezesDoGrupo(l, vezes, id).filter((x) => x.chave !== v.chave && x.de > hoje).sort((a, b) => Math.abs(diasEntre(v.de, a.de)) - Math.abs(diasEntre(v.de, b.de)))[0]
  const razao = (id: string) => {
    const antes = vezesDoGrupo(l, todas, id).filter((x) => x.de < v.de && x.chave !== v.chave).at(-1), outra = outraDe(id)
    if (id === atual.d) return 'É quem está agora'
    if (outra && !vazio(atual)) return `Troca com ${nomeDoGrupo(e, atual)}, que passa a limpar ${dizerNaVez(outra, l.como)}`
    return antes ? `${antes.ate < hoje ? 'Limpou' : 'Limpa'} ${dizerNaVez(antes, l.como)}` : 'Ainda não tem nenhuma vez antes desta'
  }
  const por = (id: string) => {
    if (id !== atual.d) {
      const outra = vazio(atual) ? undefined : outraDe(id)
      mudar((x) => { trocarGrupo(doSalao(x), vezes, v, id, hoje) })
      dizer(outra ? `${nome(id)} e ${nomeDoGrupo(e, atual)} trocaram de vez.` : `${nome(id)} limpa ${dizerNaVez(v, l.como)}.`, true)
    }
    fechar()
  }
  return (
    <Janela titulo="Quem limpa" sub={maiuscula(dizerVez(v, l.como))} fechar={fechar} fim={null} rodape={!vazio(atual) && <Botao tipo="leve" onClick={() => { mudar((x) => porVez(doSalao(x), v, {}, hoje)); dizer('Ficou sem grupo.', true); fechar() }}>Deixar vazio</Botao>}>
      <ul className="candidatos dos-grupos">
        {ordem.map(({ grupo }, k) => <li key={grupo} data-cor={corDoGrupo(e, grupo)}><button type="button" aria-current={grupo === atual.d || undefined} onClick={() => por(grupo)}><span className="nome"><i className="pinta" />{nome(grupo)}</span><span className="razao">{razao(grupo)}</span>{grupo === atual.d ? <Icone n="certo" /> : k === 0 && vazio(atual) ? <em>Sugestão</em> : null}</button></li>)}
      </ul>
    </Janela>
  )
}

function Como({ l, fechar }: { l: Limpeza; fechar: () => void }) {
  const hoje = paraIso(new Date())
  return (
    <Janela titulo="O que calha a cada grupo" sub="Quem está agora fica. Daqui para a frente a app reparte outra vez." fechar={fechar}>
      <EscolherComo como={l.como} escolher={(c) => { if (c === l.como) return; mudar((x) => mudarComo(x, doSalao(x), c, hoje)); dizer('Repartido outra vez.', true) }} />
    </Janela>
  )
}

/** Guarda-se ao fechar, para não ir uma linha a meio para os outros aparelhos. */
function OQueFazer({ l, fechar }: { l: Limpeza; fechar: () => void }) {
  const [t, setT] = useState(() => l.fazer.map((nome) => ({ id: novoId(), nome })))
  const guardar = () => {
    const agora = t.map((x) => x.nome.trim()).filter(Boolean)
    if (agora.join('\n') !== l.fazer.join('\n')) { mudar((x) => { doSalao(x).fazer = agora }); dizer('Lista mudada.', true) }
    return true
  }
  return (
    <Janela titulo="O que há para fazer" sub="Toda a gente vê esta lista, e vai também na folha para o quadro." fechar={fechar} antes={guardar}>
      <div className="sitios-indicadores">
        {t.map((x, i) => (
          <div className="linha-campo" key={x.id}>
            <input type="text" maxLength={120} autoFocus={!x.nome} value={x.nome} placeholder="Por exemplo, limpar os vidros" aria-label={`Tarefa ${i + 1}`} onChange={(ev) => setT(t.map((y) => (y.id === x.id ? { ...y, nome: ev.target.value } : y)))} />
            <BotaoIcone icone="fechar" rotulo={`Tirar ${x.nome || `a tarefa ${i + 1}`}`} onClick={() => setT(t.filter((y) => y.id !== x.id))} />
          </div>
        ))}
        {t.length < 30 && <Botao tipo="leve" icone="mais" onClick={() => setT([...t, { id: novoId(), nome: '' }])}>Juntar tarefa</Botao>}
      </div>
    </Janela>
  )
}

function Geral({ g, fechar }: { g?: LimpezaGeral; fechar: () => void }) {
  const e = useEstado(), hoje = paraIso(new Date()), [v, setV] = useState<LimpezaGeral>(() => (g ? structuredClone(g) : { id: novoId(), data: '', grupos: [] }))
  const guardar = () => {
    const limpa: LimpezaGeral = { ...v, nota: v.nota?.trim() || undefined }
    mudar((x) => { const l = doSalao(x), i = l.gerais.findIndex((y) => y.id === v.id); if (i < 0) l.gerais.push(limpa); else l.gerais[i] = limpa })
    dizer(g ? 'Limpeza geral mudada.' : 'Limpeza geral marcada.', true); fechar()
  }
  const tocar = (id: string) => { const l = v.grupos.includes(id) ? v.grupos.filter((x) => x !== id) : [...v.grupos, id]; setV({ ...v, grupos: l.length === e.grupos.length ? [] : l }) }
  return (
    <Janela titulo="Limpeza geral" sub={v.data ? dizerGeral(v) : 'Começa por dizer em que dia é.'} fechar={fechar} fim={null}
      rodape={<>{g && <Botao tipo="perigo" icone="lixo" onClick={() => { mudar((x) => { const l = doSalao(x); l.gerais = l.gerais.filter((y) => y.id !== g.id) }); dizer('Limpeza geral tirada.', true); fechar() }}>Tirar</Botao>}<Botao tipo="forte" disabled={!v.data} onClick={guardar}>{!v.data ? 'Escolhe o dia' : g ? 'Guardar' : 'Marcar'}</Botao></>}>
      <div className="dois quando-geral">
        <CampoData classe="campo" rotulo="Dia" valor={v.data} min={g && g.data < hoje ? undefined : hoje} mudar={(d) => { if (d) setV({ ...v, data: d }) }} />
        <Campo rotulo="Hora" ajuda="Se quiseres."><span className="com-limpar"><input type="time" value={v.hora ?? ''} onChange={(ev) => setV({ ...v, hora: ev.target.value || undefined })} />{v.hora && <BotaoIcone icone="fechar" rotulo="Tirar a hora" onClick={() => setV({ ...v, hora: undefined })} />}</span></Campo>
      </div>
      <Grupo rotulo="Quem vai">
        <div className="opcoes" role="group" aria-label="Quem vai"><button type="button" aria-pressed={!v.grupos.length} onClick={() => setV({ ...v, grupos: [] })}>Todos</button>{gruposPorOrdem(e).map((x) => <button type="button" key={x.id} data-cor={corDoGrupo(e, x.id)} aria-pressed={v.grupos.includes(x.id)} onClick={() => tocar(x.id)}>{x.nome}</button>)}</div>
      </Grupo>
      <Campo rotulo="Nota" ajuda="Se quiseres. Toda a gente a vê."><input type="text" maxLength={200} value={v.nota ?? ''} placeholder="Por exemplo, trazer luvas e baldes" onChange={(ev) => setV({ ...v, nota: ev.target.value })} /></Campo>
    </Janela>
  )
}

/** A folha para afixar. Leva os grupos, as limpezas gerais e o que há para fazer. */
function FolhaDaLimpeza({ l, vezes, fechar }: { l: Limpeza; vezes: Vez[]; fechar: () => void }) {
  const e = useEstado(), hoje = paraIso(new Date()), congregacao = useCongregacao(), tem = Math.ceil(new Set(vezes.flatMap((v) => v.semanas)).size / 4.35)
  const [n, setN] = useState(Math.min(3, Math.max(1, tem)))
  const folha = useMemo(() => {
    const meses = agrupar(vezes, mesDaVez).slice(0, n).map(([m, lista]) => ({ t: tituloMes(m), linhas: lista.map((v) => { const q = quemLimpa(l, v); return { quando: l.como === 'mes' ? 'O mês todo' : maiuscula(dizerVez(v, l.como)), grupo: nomeDoGrupo(e, q), cor: q.d ? corDoGrupo(e, q.d) : undefined, sem: v.sem } }) }))
    const ate = agrupar(vezes, mesDaVez)[n - 1]?.[0] ?? '9999-12', manutencao = l.manutencao ? manutencoesPorVir(e, l.manutencao, hoje, n).filter((v) => v.mes <= ate).map((v) => ({ quando: dizerManutencao(v), quem: quemNaManutencao(e, v), nota: v.nota })) : []
    return { titulo: 'Limpeza do salão', congregacao, meses, manutencao, gerais: geraisPorVir(l, hoje).map((g) => ({ quando: dizerGeral(g), quem: quemNaGeral(e, g), nota: g.nota })), fazer: l.fazer }
  }, [e, l, vezes, n, congregacao, hoje])
  const paginas = useMemo(() => paginasDaLimpeza(folha), [folha]), fazer = useCallback(() => pdfDaLimpeza(folha), [folha])
  return (
    <Papel titulo="Folha para o quadro" sub="Que grupo limpa e quando, para afixar no salão." paginas={paginas} fazer={fazer} vazio="Ainda não há nenhum grupo escolhido." fechar={fechar}>
      <Grupo rotulo="Quantos meses"><Opcoes rotulo="Quantos meses" opcoes={[1, 2, 3, 6].map((v) => ({ v, t: String(v), nome: v === 1 ? '1 mês' : `${v} meses` }))} ativas={[n]} escolher={setN} /></Grupo>
    </Papel>
  )
}
