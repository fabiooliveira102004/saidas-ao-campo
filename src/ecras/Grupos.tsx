import { useState } from 'react'
import { cargoPrincipal, corDoCargo, eInativo, escolhivel, PUBLICADOR } from '../dados/cargos'
import { deIso, DIAS, diasEntre, juntarPalavras, maiuscula, MESES, novoId, paraIso } from '../dados/calendario'
import { acabarGrupo, corDoGrupo, darPapel, grupoDe, gruposPorOrdem, mudarDeGrupo, PAPEIS, papelDe, pessoasDoGrupo, semGrupo, type Papel } from '../dados/grupos'
import { casaDoGrupo, casas, porGrupoEm } from '../dados/horario'
import { dizerNaVez, limpezaDe, todasAsVezes, vezesDoGrupo } from '../dados/limpeza'
import { estadoAtual, mudar, useEstado } from '../dados/loja'
import { simples } from '../dados/nomes'
import { entra, SAIDAS } from '../dados/participa'
import { dataParaVisita, grupoSeguinte, proximaVisita, ultimaVisita } from '../dados/servico'
import type { Grupo, Pessoa } from '../dados/tipos'
import { usePode } from '../rotas'
import { Botao, BotaoIcone, Campo, dizer, Grupo as Caixa, Interruptor, Janela } from '../ui/base'
import { Icone } from '../ui/Icone'
import { TocarEmQuem } from './DarCargos'
import { EscolherPessoa } from './EscolherPessoa'
import { EditarPessoa } from './Pessoas'

export const dataLonga = (iso: string) => { const d = deIso(iso); return `${DIAS[d.getDay()]}, ${d.getDate()} de ${MESES[d.getMonth()]}` }
const ha = (iso: string) => { const n = diasEntre(iso, paraIso(new Date())); return n < 14 ? 'há poucos dias' : n < 60 ? `há ${Math.round(n / 7)} semanas` : `há ${Math.round(n / 30.4)} meses` }
const pessoas = (n: number) => (n === 1 ? '1 pessoa' : `${n} pessoas`)

/** Um nome por linha, por ordem alfabética, para se achar alguém com os olhos. Um toque abre a ficha. */
function Gente({ lista, abrir, papel }: { lista: Pessoa[]; abrir?: (id: string) => void; /** Diz também quem cuida do grupo. */ papel?: boolean }) {
  const e = useEstado()
  return (
    <ul className="gente">
      {lista.map((p) => {
        const [primeiro, ...resto] = p.nome.split(' '), c = cargoPrincipal(p, e.cargos), x = papel ? papelDe(e, p.id)?.papel.curto : undefined
        const dentro = <><span><b>{primeiro || 'Sem nome'}</b>{resto.length > 0 && ` ${resto.join(' ')}`}</span>{x ? <small>{x}</small> : c && c.id !== PUBLICADOR && <small data-cor={corDoCargo(c)}>{c.nome}</small>}</>
        return <li key={p.id} className={escolhivel(p) ? '' : 'pausa'}>{abrir ? <button type="button" onClick={() => abrir(p.id)}>{dentro}</button> : <div>{dentro}</div>}</li>
      })}
    </ul>
  )
}

export function Grupos() {
  const e = useEstado()
  const [procura, setProcura] = useState(''), [ficha, setFicha] = useState<string>()
  const podePessoas = usePode('pessoas'), podeServico = usePode('servico')
  const [aberto, setAberto] = useState<string>()
  const [por, setPor] = useState<string | true>()
  const [escolher, setEscolher] = useState<{ grupo: string; papel: Papel }>()
  const grupos = gruposPorOrdem(e), soltas = semGrupo(e), hoje = paraIso(new Date())
  const palavras = simples(procura).split(/\s+/).filter(Boolean), acha = (p: Pessoa) => { const n = simples(p.nome).split(/[\s-]+/); return palavras.every((w) => n.some((x) => x.startsWith(w))) }
  const achados = palavras.length ? [...grupos.map((g) => ({ id: g.id, nome: g.nome, cor: corDoGrupo(e, g.id), gente: pessoasDoGrupo(e, g).filter(acha) })), { id: '', nome: 'Sem grupo', cor: 'cinza', gente: soltas.filter(acha) }].filter((g) => g.gente.length) : undefined
  const abrir = podePessoas ? setFicha : undefined
  /** Quando é que este grupo limpa o salão a seguir. */
  const limpeza = limpezaDe(e), vezes = limpeza ? todasAsVezes(e, limpeza).filter((v) => v.ate >= hoje) : []
  const limpa = (id: string) => { const v = limpeza && vezesDoGrupo(limpeza, vezes, id)[0]; return v && maiuscula(dizerNaVez(v, limpeza.como)) }
  const criar = (n = 1) => {
    const ids = Array.from({ length: n }, novoId)
    mudar((x) => {
      // O primeiro número livre, para não haver dois grupos com o mesmo nome.
      for (const id of ids) { let k = 1; while (x.grupos.some((g) => g.nome === `Grupo ${k}`)) k++; x.grupos.push({ id, nome: `Grupo ${k}` }) }
    })
    if (n > 1) { if (podePessoas && e.pessoas.length) setPor(true) } else setAberto(ids[0])
  }
  return (
    <div className="pagina">
      <header className="cabeca-pagina com-acao">
        <div><h1>Grupos de serviço</h1><p>Os grupos de serviço de campo da congregação, cada um com o seu superintendente, o ajudante se houver, e as pessoas.</p></div>
        {grupos.length > 0 && <Botao icone="mais" onClick={() => criar()}>Juntar grupo</Botao>}
      </header>
      {!grupos.length ? (
        <div className="primeiros-grupos">
          <h2>Quantos grupos tem a congregação?</h2>
          <div className="opcoes" role="group" aria-label="Quantos grupos">{[2, 3, 4, 5, 6, 7, 8].map((n) => <button type="button" key={n} aria-label={`${n} grupos`} onClick={() => criar(n)}>{n}</button>)}</div>
          <p>Ficam criados com os nomes Grupo 1, Grupo 2 e por aí fora. Depois mudas o que quiseres.</p>
        </div>
      ) : (
        <>
          {e.pessoas.length > 20 && <input className="procurar-pessoa" type="search" autoCorrect="off" autoComplete="off" spellCheck={false} value={procura} placeholder="Procurar em que grupo está alguém" aria-label="Procurar em que grupo está uma pessoa" onChange={(ev) => setProcura(ev.target.value)} />}
          {!achados && podePessoas && soltas.length > 0 && (
            <div className="faixa aviso-leve"><Icone n="pessoas" t={20} /><span>{soltas.length === 1 ? `${soltas[0].nome} ainda não tem grupo.` : `${pessoas(soltas.length)} ainda não têm grupo. Escolhes o grupo e tocas em quem é dele.`}</span><Botao tipo="forte" onClick={() => setPor(true)}>Pôr nos grupos</Botao></div>
          )}
          {achados && !achados.length && <p className="nada grande" role="status">Não há ninguém com esse nome.</p>}
          {achados && <ul className="grupos">{achados.map((g) => <li key={g.id} data-cor={g.cor}>{g.id ? <button type="button" className="abrir-grupo" onClick={() => setAberto(g.id)}><h2>{g.nome}</h2><Icone n="direita" t={20} /></button> : <div className="abrir-grupo"><h2>{g.nome}</h2></div>}<Gente lista={g.gente} abrir={abrir} papel /></li>)}</ul>}
          {!achados && <ul className="grupos">
            {grupos.map((g) => {
              const gente = pessoasDoGrupo(e, g), outros = gente.filter((p) => p.id !== g.responsavel && p.id !== g.ajudante)
              return (
                <li key={g.id} data-cor={corDoGrupo(e, g.id)}>
                  <button type="button" className="abrir-grupo" onClick={() => setAberto(g.id)}><h2>{g.nome || 'Sem nome'}</h2><small>{gente.length ? pessoas(gente.length) : 'Ainda sem ninguém'}</small><Icone n="direita" t={20} /></button>
                  <dl>
                    {PAPEIS.map(({ v, t, curto }) => { const p = e.pessoas.find((x) => x.id === g[v]); return <div key={v}><dt>{curto}</dt><dd><button type="button" className={`mudar-papel ${p ? '' : v === 'responsavel' ? 'falta' : 'livre'}`} aria-label={`${t}, ${g.nome}. ${p ? `${p.nome}. Mudar` : 'Escolher'}`} onClick={() => setEscolher({ grupo: g.id, papel: v })}>{p?.nome ?? (v === 'responsavel' ? 'Por escolher' : 'Escolher, se houver')}<Icone n="editar" t={18} /></button></dd></div> })}
                    {casaDoGrupo(e, g.id, hoje).length > 0 && <div><dt>Saída na</dt><dd>{juntarPalavras(casaDoGrupo(e, g.id, hoje))}</dd></div>}
                    {limpa(g.id) && <div><dt>Limpeza</dt><dd>{limpa(g.id)}</dd></div>}
                  </dl>
                  {outros.length > 0 && <Gente lista={outros} abrir={abrir} />}
                  {podePessoas && <Botao tipo="leve" icone="pessoas" onClick={() => setPor(g.id)}>{gente.length ? 'Mudar as pessoas' : 'Escolher as pessoas'}</Botao>}
                </li>
              )
            })}
          </ul>}
          {!achados && podeServico && <Visitas />}
        </>
      )}
      {aberto && <EditarGrupo key={aberto} id={aberto} fechar={() => setAberto(undefined)} por={() => setPor(aberto)} />}
      {escolher && <EscolherPapel {...escolher} fechar={() => setEscolher(undefined)} />}
      {ficha && <EditarPessoa id={ficha} fechar={() => setFicha(undefined)} trocar={setFicha} />}
      {por && grupos.length > 0 && <PorNosGrupos primeiro={por === true ? grupos[0].id : por} fechar={() => setPor(undefined)} />}
    </div>
  )
}

/** Escolhe-se um grupo e toca-se em quem é dele. Cada pessoa está num só, por isso tocar em quem está noutro traz essa pessoa. */
function PorNosGrupos({ primeiro, fechar }: { primeiro: string; fechar: () => void }) {
  const e = useEstado()
  const grupos = gruposPorOrdem(e)
  const [id, setId] = useState(primeiro)
  const g = grupos.find((x) => x.id === id) ?? grupos[0]
  if (!g) return null
  const faltam = semGrupo(e).length
  return (
    <Janela larga titulo="Pôr nos grupos" sub={faltam ? `${faltam === 1 ? 'Falta 1 pessoa' : `Faltam ${faltam} pessoas`}. Escolhe o grupo e toca em quem é dele.` : 'Já estão todos num grupo.'} fechar={fechar}>
      <div className="opcoes miudas" role="group" aria-label="Grupo">
        {grupos.map((x) => { const n = pessoasDoGrupo(e, x).length; return <button type="button" key={x.id} data-cor={corDoGrupo(e, x.id)} aria-pressed={x.id === g.id} onClick={() => setId(x.id)}>{x.nome}{n > 0 && <small>{n}</small>}</button> })}
      </div>
      <TocarEmQuem titulo={g.nome} cor={corDoGrupo(e, g.id)} tem={(p) => grupoDe(e, p)?.id === g.id} tocar={(id) => mudar((x) => mudarDeGrupo(x, id, grupoDe(x, x.pessoas.find((y) => y.id === id)!)?.id === g.id ? undefined : g.id))}
        info={(p) => { const o = grupoDe(e, p), papel = papelDe(e, p.id); return o ? <span className="etiquetas"><i className="de-grupo" data-cor={corDoGrupo(e, o.id)}>{papel ? `${papel.papel.curto}, ${o.nome}` : o.nome}</i></span> : 'Sem grupo' }} />
    </Janela>
  )
}

function Visitas() {
  const e = useEstado()
  const hoje = paraIso(new Date()), seguinte = grupoSeguinte(e), marcada = e.visitas.some((v) => !v.feita)
  return (
    <section className="visitas">
      <h2>Visitas aos grupos</h2>
      {seguinte && !marcada && (
        <div className="sugestao">
          <div><h3>A seguir, {seguinte.nome}</h3><p>{ultimaVisita(e, seguinte.id) ? `A última visita foi ${ha(ultimaVisita(e, seguinte.id)!)}.` : 'Ainda não tem nenhuma visita registada.'}</p></div>
          <Botao tipo="forte" onClick={() => { const data = dataParaVisita(e, hoje.slice(0, 7)); mudar((x) => { x.visitas.push({ id: novoId(), grupo: seguinte.id, data, feita: false }) }); dizer(`Marcada para ${dataLonga(data)}.`, true) }}>Marcar {dataLonga(dataParaVisita(e, hoje.slice(0, 7)))}</Botao>
        </div>
      )}
      <ul className="lista">
        {gruposPorOrdem(e).map((g) => {
          const p = proximaVisita(e, g.id), u = ultimaVisita(e, g.id)
          return (
            <li key={g.id}>
              <span className="linha-visita"><i className="pinta" data-cor={corDoGrupo(e, g.id)} /><strong>{g.nome || 'Sem nome'}</strong><small className={p && p.data < hoje ? 'fora' : ''}>{p ? (p.data < hoje ? 'Visita por confirmar' : `Visita ${dataLonga(p.data)}`) : u ? `Visitado ${ha(u)}` : 'Sem visitas'}</small></span>
              {p && p.data <= hoje && <Botao icone="certo" onClick={() => { mudar((x) => { x.visitas.find((v) => v.id === p.id)!.feita = true }); dizer('Visita feita.', true) }}>Foi feita</Botao>}
            </li>
          )
        })}
      </ul>
    </section>
  )
}

/** Quem cuida do grupo muda-se quando for preciso. Quem estava antes perde o cargo e continua no grupo. */
function EscolherPapel({ grupo, papel, fechar }: { grupo: string; papel: Papel; fechar: () => void }) {
  const e = useEstado()
  const podePessoas = usePode('pessoas')
  const g = e.grupos.find((x) => x.id === grupo), x = PAPEIS.find((p) => p.v === papel)!
  if (!g) return null
  const tem = g[papel], nome = (id?: string) => e.pessoas.find((p) => p.id === id)?.nome
  return (
    <EscolherPessoa titulo={x.t} sub={`${g.nome}. ${podePessoas ? 'Quem escolheres passa para este grupo e fica com o cargo.' : ''}`.trim()} ativas={tem ? [tem] : []} podeCriar={podePessoas} fora={e.pessoas.filter(eInativo).map((p) => p.id)} fechar={fechar}
      antes={e.pessoas.filter((p) => p.grupo === grupo && entra(p, SAIDAS)).map((p) => p.id)} depois={e.pessoas.filter((p) => p.grupo === grupo).map((p) => p.id)}
      tirar={tem ? { t: `Tirar ${nome(tem) ?? ''}`.trim(), f: () => { mudar((y) => darPapel(y, grupo, papel, undefined, podePessoas)); dizer(`${g.nome} ficou sem ${x.curto.toLowerCase()}.`, true) } } : undefined}
      info={(p) => { const o = papelDe(e, p); return o && !(o.grupo.id === grupo && o.papel.v === papel) ? `${o.papel.curto}, ${o.grupo.nome}` : '' }}
      escolher={(p) => { if (p === tem) return; mudar((y) => darPapel(y, grupo, papel, p, podePessoas)); dizer(`${estadoAtual().pessoas.find((y) => y.id === p)?.nome} é ${x.curto.toLowerCase()} do ${g.nome}.`, true) }} />
  )
}

function EditarGrupo({ id, fechar, por }: { id: string; fechar: () => void; por: () => void }) {
  const e = useEstado()
  const podePessoas = usePode('pessoas'), podeServico = usePode('servico'), podePrograma = usePode('programa'), podeEscalas = usePode('escalas')
  const hoje = paraIso(new Date()), sitios = casas(e, hoje), minhas = casaDoGrupo(e, id, hoje)
  const [escolher, setEscolher] = useState<Papel>()
  const [aAcabar, setAAcabar] = useState(false), [ficha, setFicha] = useState<string>()
  const g = e.grupos.find((x) => x.id === id)
  if (!g) return null
  const alterar = (f: (g: Grupo) => void, fusao = '') => mudar((x) => f(x.grupos.find((y) => y.id === id)!), fusao && id + fusao)
  const gente = pessoasDoGrupo(e, g), outros = gruposPorOrdem(e).filter((x) => x.id !== id)
  const visitas = e.visitas.filter((v) => v.grupo === id).sort((a, b) => b.data.localeCompare(a.data))
  const nome = (x?: string) => e.pessoas.find((p) => p.id === x)?.nome
  const acabar = (para?: string) => { const n = gente.length; mudar((x) => acabarGrupo(x, id, para, podePessoas, podeEscalas)); dizer(para && n ? `${g.nome} apagado. ${n === 1 ? 'A pessoa passou' : `As ${n} pessoas passaram`} para ${e.grupos.find((x) => x.id === para)!.nome}.` : `${g.nome} apagado.`, true); fechar() }
  return (
    <Janela titulo={g.nome || 'Grupo'} sub={gente.length ? pessoas(gente.length) : undefined} fechar={fechar} rodape={<Botao tipo="perigo" icone="lixo" onClick={() => (gente.length && podePessoas && outros.length ? setAAcabar(true) : acabar())}>Apagar grupo</Botao>}>
      <Campo rotulo="Nome"><input type="text" maxLength={60} value={g.nome} onChange={(ev) => alterar((x) => { x.nome = ev.target.value }, 'nome')} /></Campo>
      <div className="papeis">
        {PAPEIS.map(({ v, t, curto }) => (
          <Caixa key={v} rotulo={t}>
            <div className="linha-campo">
              <button type="button" className={`escolha ${g[v] ? '' : 'vazio'}`} onClick={() => setEscolher(v)}>{nome(g[v]) ?? (v === 'ajudante' ? 'Escolher, se houver' : 'Escolher')}</button>
              {g[v] && <BotaoIcone icone="fechar" rotulo={`Tirar ${curto.toLowerCase()}`} onClick={() => mudar((x) => darPapel(x, id, v, undefined, podePessoas))} />}
            </div>
          </Caixa>
        ))}
      </div>
      {podePessoas && (
        <Caixa rotulo="Pessoas do grupo">
          {gente.length > 0 && <Gente lista={gente} abrir={setFicha} papel />}
          <Botao tipo="leve" icone="pessoas" onClick={por}>{gente.length ? 'Mudar as pessoas' : 'Escolher as pessoas'}</Botao>
        </Caixa>
      )}
      {podePrograma && sitios.length > 0 && (
        <Caixa rotulo="Saída na" ajuda="A casa onde este grupo tem a saída. Nas de lá, a proposta escolhe entre as pessoas dele.">
          <div className="opcoes" role="group" aria-label="Saída na">{sitios.map((s) => { const sim = minhas.includes(s); return <button type="button" key={s} aria-pressed={sim} onClick={() => mudar((x) => porGrupoEm(x, id, s, !sim, { de: hoje }, novoId))}>{s}</button> })}</div>
        </Caixa>
      )}
      {podeServico && (
        <Caixa rotulo="Visitas do superintendente de serviço">
          {visitas.map((v) => (
            <div className="visita" key={v.id}>
              <input type="date" value={v.data} aria-label="Data da visita" onChange={(ev) => { const d = ev.target.value; if (d) mudar((x) => { x.visitas.find((y) => y.id === v.id)!.data = d }, `v${v.id}`) }} />
              <Interruptor rotulo="Feita" valor={v.feita} mudar={(f) => mudar((x) => { x.visitas.find((y) => y.id === v.id)!.feita = f })} />
              <BotaoIcone icone="fechar" rotulo={`Tirar a visita de ${dataLonga(v.data)}`} onClick={() => mudar((x) => { x.visitas = x.visitas.filter((y) => y.id !== v.id) })} />
            </div>
          ))}
          <Botao tipo="leve" icone="mais" onClick={() => mudar((x) => { x.visitas.push({ id: novoId(), grupo: id, data: dataParaVisita(x, paraIso(new Date()).slice(0, 7)), feita: false }) })}>Juntar visita</Botao>
        </Caixa>
      )}
      {escolher && <EscolherPapel grupo={id} papel={escolher} fechar={() => setEscolher(undefined)} />}
      {ficha && <EditarPessoa id={ficha} fechar={() => setFicha(undefined)} trocar={setFicha} />}
      {aAcabar && (
        <Janela titulo={`Apagar ${g.nome}`} sub={`Para onde ${gente.length === 1 ? 'vai a pessoa' : `vão as ${gente.length} pessoas`}?`} fim={null} fechar={() => setAAcabar(false)}>
          <div className="menu">
            {outros.map((x) => <button type="button" key={x.id} onClick={() => acabar(x.id)}><i className="pinta" data-cor={corDoGrupo(e, x.id)} /><span>{maiuscula(x.nome)}<small>{pessoas(pessoasDoGrupo(e, x).length)}</small></span></button>)}
            <button type="button" onClick={() => acabar()}><Icone n="fechar" /><span>{gente.length === 1 ? 'Fica' : 'Ficam'} sem grupo<small>Escolhes depois</small></span></button>
          </div>
        </Janela>
      )}
    </Janela>
  )
}
