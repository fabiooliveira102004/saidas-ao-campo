import { useState } from 'react'
import { chaveMes, datasDoMes, deIso, DIAS, DIAS_CURTOS, maiuscula, nomeMes, novoId, numeroDia, ORDEM_DIAS, paraIso, tituloMes } from '../dados/calendario'
import { eInativo } from '../dados/cargos'
import { ausenteEm, textoNome, vazio } from '../dados/distribuir'
import { datasDaEscala, IDEIAS, lugarDe, nomesDaEscala, paraEscala, porGrupos, porLugar, preencherEscala, quemFaz } from '../dados/escalas'
import { eventoNaReuniao, haReuniao, REUNIOES, reunioesEm } from '../dados/horario'
import { mudar, useEstado } from '../dados/loja'
import { alternarEntra, entra } from '../dados/participa'
import type { DiaSemana, Escala, Estado } from '../dados/tipos'
import { podePartilharTexto, partilharTexto } from '../folha/exportar'
import { usePode } from '../rotas'
import { avisar, Botao, BotaoIcone, Campo, dizer, Grupo, Interruptor, Janela, logo, Opcoes } from '../ui/base'
import { Icone } from '../ui/Icone'
import { EscolherPessoa } from './EscolherPessoa'
import { MudarMes } from './Programa'

const aDe = (e: Estado, id: string) => e.escalas.find((x) => x.id === id)!
const dataLonga = (iso: string) => `${maiuscula(DIAS[deIso(iso).getDay()])}, ${numeroDia(iso)} de ${nomeMes(iso.slice(0, 7))}`

export const textoEscala = (e: Estado, s: Escala, chave: string, gente = nomesDaEscala(e, s)) => [`*${s.nome}, ${nomeMes(chave)}*`, ...datasDaEscala(e, s, chave).map((d) =>
  `\n*${maiuscula(DIAS[deIso(d).getDay()])}, ${numeroDia(d)}*\n${s.lugares.map((l, i) => { const n = lugarDe(s, d, i); return `${s.lugares.length > 1 && l ? `${l}, ` : ''}${vazio(n) ? 'por escolher' : textoNome(n, gente)}` }).join('\n')}`)].join('\n')

/** Outras tarefas que se repetem, como o jardim ou abrir o salão. A app reparte os lugares por quem entra em cada uma. */
export function Escalas() {
  const e = useEstado()
  const podePessoas = usePode('pessoas')
  const [chave, setChave] = useState(() => chaveMes(new Date()))
  const [qual, setQual] = useState<string>()
  const [editar, setEditar] = useState<string>()
  const [lugar, setLugar] = useState<{ data: string; i: number }>()
  const s = e.escalas.find((x) => x.id === qual) ?? e.escalas[0]
  const hoje = paraIso(new Date())

  const criar = (i?: (typeof IDEIAS)[number]) => {
    const id = novoId()
    mudar((x) => { x.escalas.push({ id, nome: i?.nome ?? '', lugares: [...(i?.lugares ?? [''])], dias: [4, 0], ...(i?.grupos && x.grupos.length && { grupos: true }), ...(x.reunioes.length && { reunioes: true }), feita: {} }) })
    setQual(id); setEditar(id)
  }
  const fecharEditar = () => {
    const x = e.escalas.find((y) => y.id === editar)
    if (x && !x.nome.trim() && !Object.keys(x.feita).length) mudar((y) => tirarEscala(y, x.id), 'vazia')
    setEditar(undefined)
  }
  const ideias = IDEIAS.filter((i) => !e.escalas.some((x) => x.nome === i.nome))
  const novas = ideias.length > 0 && <div className="atalhos">{ideias.map((i) => <button type="button" key={i.nome} onClick={() => criar(i)}>{i.nome}</button>)}</div>

  const datas = s ? datasDaEscala(e, s, chave) : []
  /** As reuniões que um evento tira ou muda de dia neste mês, para se perceber porque é que falta uma data. */
  const mexidas = s?.reunioes ? datasDoMes(chave).filter((d) => d >= hoje).flatMap((d) => reunioesEm({ ...e, eventos: [] }, d).flatMap((r) => { const v = eventoNaReuniao(e, r.tipo, d), para = v?.reunioes?.[r.tipo]; return v && para !== d ? [`${REUNIOES.find((q) => q.v === r.tipo)!.t} do dia ${numeroDia(d)}, ${para === 'nao' ? 'não há' : `passa para ${DIAS[deIso(para!).getDay()]}, dia ${numeroDia(para!)}`}. ${v.nome}.`] : [] })) : []
  const faltam = s ? datas.filter((d) => d >= hoje).flatMap((d) => s.lugares.map((_, i) => lugarDe(s, d, i))).filter(vazio).length : 0
  const quantos = s ? quemFaz(e, s).length : 0, gente = s ? nomesDaEscala(e, s) : []
  const repartir = () => {
    let ficam = 0
    mudar((x) => { ficam = preencherEscala(x, aDe(x, s.id), chave, hoje) })
    dizer(ficam ? `${ficam === 1 ? 'Ficou 1 lugar' : `Ficaram ${ficam} lugares`} sem ninguém livre.` : `${maiuscula(nomeMes(chave))} está preenchido.`, true)
  }

  return (
    <div className="pagina">
      <header className="cabeca-pagina com-acao">
        <div><h1>Outras tarefas</h1><p>O jardim, abrir o salão ou outra coisa que se repita. Dizes quem entra em cada uma, ou que é dos grupos, e a app reparte por todos.</p></div>
        {s && <Botao icone="mais" onClick={() => criar()}>Criar tarefa</Botao>}
      </header>
      {!s ? (
        <div className="bloco"><h2>Começa por uma destas</h2><p>Depois mudas o nome, os lugares e os dias.</p>{novas}<Botao icone="mais" onClick={() => criar()}>Criar outra</Botao></div>
      ) : (
        <>
          {e.escalas.length > 1 && <div className="opcoes quais" role="group" aria-label="Tarefa">{e.escalas.map((x) => <button type="button" key={x.id} aria-pressed={x.id === s.id} onClick={() => setQual(x.id)}>{x.nome || 'Sem nome'}</button>)}</div>}
          {e.escalas.length === 1 && <h2 className="nome-escala">{s.nome || 'Sem nome'}</h2>}
          <div className="cabeca">
            <MudarMes chave={chave} setChave={setChave} />
            <div className="acoes">
              {faltam > 0 && quantos > 0 && <Botao tipo="forte" icone="distribuir" onClick={repartir}>Distribuir</Botao>}
              {datas.length > 0 && !faltam && <Botao tipo="forte" icone="enviar" onClick={() => { const t = textoEscala(e, s, chave); if (podePartilharTexto()) void partilharTexto(t); else navigator.clipboard.writeText(t).then(() => dizer('Tarefa copiada. É só colar no grupo.'), () => avisar('Não deu para copiar.')) }}>Enviar</Botao>}
              <Botao icone="editar" aria-label={`Mudar a tarefa ${s.nome}`} onClick={() => setEditar(s.id)}>Mudar a tarefa</Botao>
            </div>
          </div>
          {quantos === 0 ? (
            <div className="faixa falta sem-gente"><Icone n="pessoas" t={20} /><span>{s.grupos ? 'Esta tarefa é dos grupos, e ainda não há nenhum.' : 'Ainda não há ninguém nesta tarefa.'}</span>{podePessoas && !s.grupos && <Botao onClick={() => setEditar(s.id)}>Escolher quem entra</Botao>}</div>
          ) : (
            <p className="estado-mes quantos">{faltam ? (faltam === 1 ? 'Falta 1 lugar' : `Faltam ${faltam} lugares`) : datas.length ? 'Está tudo preenchido' : 'Este mês não tem datas'}. {s.grupos ? (quantos === 1 ? 'É sempre do mesmo grupo.' : `Reparte-se por ${quantos} grupos.`) : `${quantos === 1 ? '1 pessoa entra' : `${quantos} pessoas entram`} nesta tarefa.`}</p>
          )}
          {mexidas.map((t) => <p className="faixa aviso-leve mexida" key={t}><Icone n="evento" t={20} /><span>{t}</span></p>)}
          <div className="semanas" key={s.id + chave}>
            <section>
              {datas.map((d) => (
                <article className={`dia ${d < hoje ? 'passado' : ''}`} key={d}>
                  <div className="data" aria-hidden="true">{numeroDia(d)}</div>
                  <div className="dia-corpo">
                    <div className="dia-topo"><h2><span className="so-leitor">Dia {numeroDia(d)}, </span>{maiuscula(DIAS[deIso(d).getDay()])}</h2>{s.reunioes && !haReuniao(e, d) && <p className="fora">Neste dia não há reunião</p>}</div>
                    <div className="nomes lugares">
                      {s.lugares.map((l, i) => {
                        const n = lugarDe(s, d, i), p = gente.find((x) => x.id === n.d), fora = p && ausenteEm(p, d)
                        return (
                          <button type="button" key={i} className={`nome-botao ${vazio(n) && d >= hoje ? 'vazio' : ''} ${fora ? 'erro' : ''}`} onClick={() => setLugar({ data: d, i })}>
                            {l && <small>{l}</small>}<span className="escrito-lista" key={textoNome(n, gente)}>{vazio(n) ? (d < hoje ? 'Ninguém' : 'Escolher') : textoNome(n, gente)}</span>
                            {fora && <em><Icone n="aviso" t={16} />Ausente</em>}
                          </button>
                        )
                      })}
                    </div>
                  </div>
                </article>
              ))}
            </section>
          </div>
          {datas.some((d) => s.feita[d]?.some((n) => n.a)) && <Botao tipo="leve" icone="repor" onClick={() => { mudar((x) => { const y = aDe(x, s.id); for (const d of datas) if (y.feita[d]) y.feita[d] = y.feita[d].map((n) => (n.a ? {} : n)) }); dizer('Ficou só o que escolheste à mão.', true) }}>Limpar o que a app escolheu em {tituloMes(chave).toLowerCase()}</Botao>}
        </>
      )}
      {lugar && s && <EscolherLugar s={s} data={lugar.data} i={lugar.i} fechar={() => setLugar(undefined)} />}
      {editar && <EditarEscala id={editar} fechar={fecharEditar} />}
    </div>
  )
}

const tirarEscala = (e: Estado, id: string) => { e.escalas = e.escalas.filter((x) => x.id !== id); for (const p of e.pessoas) p.entra = p.entra.filter((x) => x !== id) }

function EscolherLugar({ s, data, i, fechar }: { s: Escala; data: string; i: number; fechar: () => void }) {
  const e = useEstado()
  const lista = paraEscala(e, s, data, i), atual = lugarDe(s, data, i)
  const por = (n: object) => { mudar((x) => porLugar(aDe(x, s.id), data, i, n)); fechar() }
  return (
    <Janela titulo={s.lugares[i] || s.nome} sub={dataLonga(data)} fechar={fechar} rodape={!vazio(atual) && <Botao tipo="leve" onClick={() => por({})}>Deixar vazio</Botao>}>
      <ul className="candidatos">
        {lista.map((c, k) => (
          <li key={c.pessoa.id}><button type="button" className={c.impedido ? 'fraco' : ''} aria-current={atual.d === c.pessoa.id || undefined} onClick={() => por({ d: c.pessoa.id })}>
            <span className="nome">{c.pessoa.nome}</span>
            <span className="razao">{c.impedido ?? (c.vezes === 0 ? 'Ainda não fez esta tarefa' : `${c.vezes === 1 ? '1 vez' : `${c.vezes} vezes`} em seis meses${c.ultima ? `, a última a ${numeroDia(c.ultima)} de ${nomeMes(c.ultima.slice(0, 7))}` : ''}`)}</span>
            {atual.d === c.pessoa.id ? <Icone n="certo" /> : k === 0 && !c.impedido ? <em>Sugestão</em> : null}
          </button></li>
        ))}
      </ul>
      {!lista.length && <p className="nada">{s.grupos ? 'Ainda não há grupos.' : 'Ainda não há ninguém nesta tarefa. Escolhe quem entra, em Mudar a tarefa.'}</p>}
    </Janela>
  )
}

function EditarEscala({ id, fechar }: { id: string; fechar: () => void }) {
  const e = useEstado()
  const podePessoas = usePode('pessoas')
  const [escolher, setEscolher] = useState(false)
  const s = e.escalas.find((x) => x.id === id)
  if (!s) return null
  const alterar = (f: (s: Escala) => void, fusao = '') => mudar((x) => f(aDe(x, id)), fusao && id + fusao)
  const dentro = e.pessoas.filter((p) => entra(p, id)).sort((a, b) => a.nome.localeCompare(b.nome, 'pt'))
  return (
    <Janela titulo={s.nome || 'Tarefa nova'} fechar={fechar} rodape={<Botao tipo="perigo" icone="lixo" onClick={() => { mudar((x) => tirarEscala(x, id)); dizer('Tarefa tirada.', true); fechar() }}>Tirar</Botao>}>
      <Campo rotulo="Nome"><input type="text" {...logo(!s.nome)} maxLength={60} value={s.nome} placeholder="Por exemplo, Jardim" onChange={(ev) => alterar((x) => { x.nome = ev.target.value }, 'nome')} /></Campo>
      {(e.reunioes.length > 0 || s.reunioes) && <Interruptor rotulo="Nos dias das reuniões" ajuda="Se o horário das reuniões mudar, a tarefa muda também." valor={!!s.reunioes} mudar={(v) => alterar((x) => { if (v) x.reunioes = true; else delete x.reunioes })} />}
      {!s.reunioes && <Grupo rotulo="Dias"><Opcoes colunas={7} rotulo="Dias" opcoes={ORDEM_DIAS.map((x) => ({ v: x, t: DIAS_CURTOS[x], nome: DIAS[x] }))} ativas={s.dias} escolher={(v: DiaSemana) => alterar((x) => { x.dias = x.dias.includes(v) ? x.dias.filter((y) => y !== v) : [...x.dias, v] })} /></Grupo>}
      {(e.grupos.length > 0 || s.grupos) && <Interruptor rotulo="Reparte-se pelos grupos" ajuda="Em vez de pessoas, cada dia é de um grupo de serviço." valor={!!s.grupos} mudar={(v) => mudar((x) => porGrupos(x, aDe(x, id), v, paraIso(new Date())))} />}
      <Grupo rotulo="Lugares" ajuda={s.grupos ? 'Um por cada grupo que faz falta nesse dia.' : 'Um por cada pessoa que faz falta.'}>
        {s.lugares.map((l, i) => (
          <div className="linha-campo" key={i}>
            <input type="text" maxLength={60} value={l} placeholder="Por exemplo, Portão da frente" aria-label={`Lugar ${i + 1}`} onChange={(ev) => alterar((x) => { x.lugares[i] = ev.target.value }, `lugar${i}`)} />
            {s.lugares.length > 1 && <BotaoIcone icone="fechar" rotulo={`Tirar ${l || `o lugar ${i + 1}`}`} onClick={() => alterar((x) => { x.lugares.splice(i, 1); for (const k of Object.keys(x.feita)) x.feita[k].splice(i, 1) })} />}
          </div>
        ))}
        {s.lugares.length < 12 && <Botao tipo="leve" icone="mais" onClick={() => alterar((x) => { x.lugares.push('') })}>Juntar lugar</Botao>}
      </Grupo>
      {!s.grupos && <Grupo rotulo="Quem entra" ajuda={podePessoas ? undefined : 'Quem trata das pessoas é que escolhe quem entra.'}>
        {dentro.length > 0 && <p className="quem-entra">{dentro.map((p) => p.nome).join(', ')}</p>}
        {podePessoas && <Botao tipo={dentro.length ? 'leve' : 'normal'} icone="pessoas" onClick={() => setEscolher(true)}>{dentro.length ? 'Mudar quem entra' : 'Escolher pessoas'}</Botao>}
      </Grupo>}
      {escolher && <EscolherPessoa varias titulo="Quem entra" sub={s.nome} fora={e.pessoas.filter((p) => eInativo(p) && !entra(p, id)).map((p) => p.id)} ativas={dentro.map((p) => p.id)} fechar={() => setEscolher(false)} escolher={(p) => mudar((x) => alternarEntra(x.pessoas.find((y) => y.id === p)!, id))} />}
    </Janela>
  )
}
