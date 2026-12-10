import { useState } from 'react'
import { deIso, DIAS, diasEntre, juntarPalavras, maiuscula, MESES, novoId, paraIso } from '../dados/calendario'
import { acabarGrupo, corDoGrupo, darPapel, grupoDe, gruposPorOrdem, mudarDeGrupo, PAPEIS, papelDe, pessoasDoGrupo, semGrupo, type Papel } from '../dados/grupos'
import { casaDoGrupo, casas, porGrupoEm } from '../dados/horario'
import { mudar, useEstado } from '../dados/loja'
import { dataParaVisita, grupoSeguinte, proximaVisita, ultimaVisita } from '../dados/servico'
import type { Grupo } from '../dados/tipos'
import { usePode } from '../rotas'
import { Botao, BotaoIcone, Campo, dizer, Grupo as Caixa, Interruptor, Janela } from '../ui/base'
import { Icone } from '../ui/Icone'
import { TocarEmQuem } from './DarCargos'
import { EscolherPessoa } from './EscolherPessoa'

export const dataLonga = (iso: string) => { const d = deIso(iso); return `${DIAS[d.getDay()]}, ${d.getDate()} de ${MESES[d.getMonth()]}` }
const ha = (iso: string) => { const n = diasEntre(iso, paraIso(new Date())); return n < 14 ? 'há poucos dias' : n < 60 ? `há ${Math.round(n / 7)} semanas` : `há ${Math.round(n / 30.4)} meses` }
const pessoas = (n: number) => (n === 1 ? '1 pessoa' : `${n} pessoas`)

export function Grupos() {
  const e = useEstado()
  const podePessoas = usePode('pessoas'), podeServico = usePode('servico')
  const [aberto, setAberto] = useState<string>()
  const [por, setPor] = useState<string | true>()
  const grupos = gruposPorOrdem(e), soltas = semGrupo(e), hoje = paraIso(new Date())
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
        <div><h1>Grupos</h1><p>Os grupos de serviço de campo da congregação. Cada um com o seu superintendente, o ajudante se houver, e as pessoas.</p></div>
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
          {podePessoas && soltas.length > 0 && (
            <div className="faixa aviso-leve"><Icone n="pessoas" t={20} /><span>{soltas.length === 1 ? `${soltas[0].nome} ainda não tem grupo.` : `${pessoas(soltas.length)} ainda não têm grupo. Escolhes o grupo e tocas em quem é dele.`}</span><Botao tipo="forte" onClick={() => setPor(true)}>Pôr nos grupos</Botao></div>
          )}
          <ul className="grupos">
            {grupos.map((g) => {
              const gente = pessoasDoGrupo(e, g), outros = gente.filter((p) => p.id !== g.responsavel && p.id !== g.ajudante)
              return (
                <li key={g.id} data-cor={corDoGrupo(e, g.id)}>
                  <button type="button" className="abrir-grupo" onClick={() => setAberto(g.id)}><h2>{g.nome || 'Sem nome'}</h2><small>{gente.length ? pessoas(gente.length) : 'Ainda sem ninguém'}</small><Icone n="direita" t={20} /></button>
                  <dl>
                    {PAPEIS.map(({ v, curto }) => { const p = e.pessoas.find((x) => x.id === g[v]); return (p || v === 'responsavel') && <div key={v}><dt>{curto}</dt><dd className={p ? '' : 'falta'}>{p?.nome ?? 'Por escolher'}</dd></div> })}
                    {casaDoGrupo(e, g.id, hoje).length > 0 && <div><dt>Sai de</dt><dd>{juntarPalavras(casaDoGrupo(e, g.id, hoje))}</dd></div>}
                  </dl>
                  {outros.length > 0 && <p>{juntarPalavras(outros.map((p) => p.nome))}</p>}
                  {podePessoas && <Botao tipo="leve" icone="pessoas" onClick={() => setPor(g.id)}>{gente.length ? 'Mudar as pessoas' : 'Escolher as pessoas'}</Botao>}
                </li>
              )
            })}
          </ul>
          {podeServico && <Visitas />}
        </>
      )}
      {aberto && <EditarGrupo id={aberto} fechar={() => setAberto(undefined)} por={() => setPor(aberto)} />}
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

function EditarGrupo({ id, fechar, por }: { id: string; fechar: () => void; por: () => void }) {
  const e = useEstado()
  const podePessoas = usePode('pessoas'), podeServico = usePode('servico'), podePrograma = usePode('programa')
  const hoje = paraIso(new Date()), sitios = casas(e, hoje), minhas = casaDoGrupo(e, id, hoje)
  const [escolher, setEscolher] = useState<Papel>()
  const [aAcabar, setAAcabar] = useState(false)
  const g = e.grupos.find((x) => x.id === id)
  if (!g) return null
  const alterar = (f: (g: Grupo) => void, fusao = '') => mudar((x) => f(x.grupos.find((y) => y.id === id)!), fusao && id + fusao)
  const gente = pessoasDoGrupo(e, g), outros = gruposPorOrdem(e).filter((x) => x.id !== id)
  const visitas = e.visitas.filter((v) => v.grupo === id).sort((a, b) => b.data.localeCompare(a.data))
  const nome = (x?: string) => e.pessoas.find((p) => p.id === x)?.nome
  const acabar = (para?: string) => { const n = gente.length; mudar((x) => acabarGrupo(x, id, para, podePessoas)); dizer(para && n ? `${g.nome} apagado. ${n === 1 ? 'A pessoa passou' : `As ${n} pessoas passaram`} para ${e.grupos.find((x) => x.id === para)!.nome}.` : `${g.nome} apagado.`, true); fechar() }
  const papel = PAPEIS.find((p) => p.v === escolher)
  return (
    <Janela titulo={g.nome || 'Grupo'} sub={gente.length ? pessoas(gente.length) : undefined} fechar={fechar} rodape={<Botao tipo="perigo" icone="lixo" onClick={() => (gente.length && podePessoas && outros.length ? setAAcabar(true) : acabar())}>Apagar grupo</Botao>}>
      <Campo rotulo="Nome"><input type="text" value={g.nome} onChange={(ev) => alterar((x) => { x.nome = ev.target.value }, 'nome')} /></Campo>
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
          {gente.length > 0 && <p className="nomes-juntos">{juntarPalavras(gente.map((p) => p.nome))}</p>}
          <Botao tipo="leve" icone="pessoas" onClick={por}>{gente.length ? 'Mudar as pessoas' : 'Escolher as pessoas'}</Botao>
        </Caixa>
      )}
      {podePrograma && sitios.length > 0 && (
        <Caixa rotulo="Sai de" ajuda="A casa de onde este grupo sai. Nas saídas de lá, a proposta escolhe entre as pessoas dele.">
          <div className="opcoes" role="group" aria-label="Sai de">{sitios.map((s) => { const sim = minhas.includes(s); return <button type="button" key={s} aria-pressed={sim} onClick={() => mudar((x) => porGrupoEm(x, id, s, !sim, { de: hoje }, novoId))}>{s}</button> })}</div>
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
      {papel && (
        <EscolherPessoa titulo={papel.t} sub={podePessoas ? 'Quem escolheres passa para este grupo e fica com o cargo.' : undefined} ativas={g[papel.v] ? [g[papel.v]!] : []} podeCriar={podePessoas} fechar={() => setEscolher(undefined)}
          antes={e.pessoas.filter((p) => p.cargos.includes(papel.cargo) || p.grupo === id).map((p) => p.id)}
          info={(p) => { const o = papelDe(e, p); return o && o.grupo.id !== id ? `${o.papel.curto}, ${o.grupo.nome}` : '' }}
          escolher={(p) => mudar((x) => darPapel(x, id, papel.v, g[papel.v] === p ? undefined : p, podePessoas))} />
      )}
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
