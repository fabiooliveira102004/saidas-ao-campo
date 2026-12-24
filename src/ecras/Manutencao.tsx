import { useState } from 'react'
import { DIAS, DIAS_CURTOS, juntarPalavras, maiuscula, minuscula, nomeMes, numeroDia, ORDEM_DIAS, paraIso, somarDias } from '../dados/calendario'
import type { Cor } from '../dados/cores'
import { corDoGrupo, gruposPorOrdem } from '../dados/grupos'
import { SALAO, terLimpeza } from '../dados/limpeza'
import { mudar, useEstado } from '../dados/loja'
import { DE_ORIGEM, dizerCostume, dizerManutencao, dizerNaManutencao, doCostume, manutencaoDe, manutencoesPorVir, mesesPorVir, mudarCostume, mudarMes, noMesmoDia, quandoNaSemana, quemNaManutencao, razaoDaSemana, semanaCurta, SEMANAS, semanasDoMes, semReunioes, type VezManutencao } from '../dados/manutencao'
import { diaDaReuniao } from '../dados/recados'
import { dizerSemana } from '../dados/reunioes'
import type { DadosManutencao, DiaSemana, Manutencao, MesManutencao } from '../dados/tipos'
import { Botao, BotaoIcone, Campo, dizer, Grupo, Janela, Opcoes } from '../ui/base'
import { Icone } from '../ui/Icone'

/** Na semana de uma reunião. */
export const ManutencaoNaReuniao = ({ v, quem }: { v: VezManutencao; quem: string }) => (
  <p className="limpa-reuniao" data-cor={'laranja' satisfies Cor}><Icone n="manutencao" t={22} /><span>Manutenção do salão</span><strong>{quandoNaSemana(v)}{quem && <small> {minuscula(quem)}</small>}</strong></p>
)

/** Os próximos meses. Toca-se num para mudar só esse, ou na semana do costume para mudar todos. */
export function SeccaoManutencao() {
  const e = useEstado(), hoje = paraIso(new Date()), m = manutencaoDe(e), [aberta, setAberta] = useState<string>(), [mais, setMais] = useState(false)
  const pormenor = (x: VezManutencao) => (x.nao ? '' : [quemNaManutencao(e, x), x.nota, razaoDaSemana(x)].filter(Boolean).join('. ') || (x.mudada ? 'Só neste mês' : ''))
  const lista = m ? mesesPorVir(e, m, hoje, mais ? 12 : 3) : [], v = lista.find((x) => x.mes === aberta)
  return (
    <section className="manutencao">
      <h3>Manutenção do salão</h3>
      {!m ? <>
        <p className="nada">É uma vez por mês, quase sempre na mesma semana. A app marca os meses que vêm, e mudas os que quiseres.</p>
        <Botao icone="mais" onClick={() => setAberta('costume')}>Marcar a manutenção</Botao>
      </> : <>
        <ul className="acoes-lista">
          {lista.map((x) => (
            <li key={x.mes}><button type="button" aria-label={`Manutenção de ${nomeMes(x.mes)}, ${x.nao ? 'não há' : minuscula(dizerManutencao(x))}. Mudar`} className={x.nao ? 'nao-ha' : ''} onClick={() => setAberta(x.mes)}>
              <Icone n="manutencao" /><span>{x.nao ? `Em ${nomeMes(x.mes)} não há` : x.data ? `${maiuscula(diaDaReuniao(x.data))}${x.hora ? `, às ${x.hora}` : ''}` : dizerSemana(x.semana)}{pormenor(x) && <small>{pormenor(x)}</small>}</span><Icone n="direita" t={18} />
            </button></li>
          ))}
        </ul>
        <div className="botoes-leves"><button type="button" className="ligacao" aria-expanded={mais} onClick={() => setMais(!mais)}>{mais ? 'Ver menos' : 'Ver um ano'}</button></div>
        <div className="costume"><span>{dizerCostume(m)}</span><Botao tipo="leve" icone="editar" onClick={() => setAberta('costume')}>Mudar</Botao></div>
      </>}
      {aberta === 'costume' && <Costume m={m} fechar={() => setAberta(undefined)} />}
      {v && m && <UmMes m={m} v={v} fechar={() => setAberta(undefined)} />}
    </section>
  )
}

/** O dia, a hora, quem vai e a nota. São os mesmos na regra e em cada mês. */
function Pormenores<T extends DadosManutencao>({ v, mudar: por, semana }: { v: T; mudar: (v: T) => void; semana?: string }) {
  const e = useEstado(), dia = (d: DiaSemana) => maiuscula(DIAS_CURTOS[d]) + (semana ? ` ${numeroDia(somarDias(semana, (d + 6) % 7))}` : '')
  const tocar = (id: string) => por({ ...v, todos: undefined, grupos: v.grupos.includes(id) ? v.grupos.filter((x) => x !== id) : [...v.grupos, id] })
  return <>
    <Grupo rotulo="Dia">
      <Opcoes<number> rotulo="Dia" opcoes={[{ v: -1, t: 'Sem dia certo' }, ...ORDEM_DIAS.map((d) => ({ v: d as number, t: dia(d), nome: maiuscula(DIAS[d]) + (semana ? ` ${numeroDia(somarDias(semana, (d + 6) % 7))}` : '') }))]} ativas={[v.dia ?? -1]} escolher={(d) => por({ ...v, dia: d < 0 ? undefined : (d as DiaSemana), ...(d < 0 && { hora: undefined }) })} />
    </Grupo>
    {v.dia !== undefined && <Campo rotulo="Hora" ajuda="Se quiseres."><span className="com-limpar hora-manutencao"><input type="time" value={v.hora ?? ''} onChange={(ev) => por({ ...v, hora: ev.target.value || undefined })} />{v.hora && <BotaoIcone icone="fechar" rotulo="Tirar a hora" onClick={() => por({ ...v, hora: undefined })} />}</span></Campo>}
    <Grupo rotulo="Quem vai" ajuda="Se quiseres. Sem ninguém escolhido, a app só diz quando é.">
      <div className="opcoes" role="group" aria-label="Quem vai"><button type="button" aria-pressed={!!v.todos} onClick={() => por({ ...v, todos: v.todos ? undefined : true, grupos: [] })}>Todos</button>{gruposPorOrdem(e).map((x) => <button type="button" key={x.id} data-cor={corDoGrupo(e, x.id)} aria-pressed={v.grupos.includes(x.id)} onClick={() => tocar(x.id)}>{x.nome}</button>)}</div>
    </Grupo>
    <Campo rotulo="Nota" ajuda="Se quiseres. Toda a gente a vê."><input type="text" maxLength={200} value={v.nota ?? ''} placeholder="Por exemplo, trazer ferramentas" onChange={(ev) => por({ ...v, nota: ev.target.value })} /></Campo>
  </>
}

/** A regra de todos os meses. */
function Costume({ m, fechar }: { m?: Manutencao; fechar: () => void }) {
  const e = useEstado(), hoje = paraIso(new Date()), [v, setV] = useState<Omit<Manutencao, 'meses'>>(() => { const { meses: _, ...r } = structuredClone(m ?? DE_ORIGEM); return r })
  const seguintes = manutencoesPorVir(e, mudarCostume(m, v), hoje, 3), mudados = Object.keys(m?.meses ?? {}).filter((x) => x >= hoje.slice(0, 7)).length
  const guardar = () => { mudar((x) => { const l = terLimpeza(x); l.manutencao = mudarCostume(l.manutencao, v) }); dizer(m ? 'Manutenção mudada.' : 'Manutenção marcada para todos os meses.', true); fechar() }
  const tirar = () => { mudar((x) => { const l = x.limpezas.find((y) => y.id === SALAO); if (l) delete l.manutencao }); dizer('A manutenção deixou de estar marcada.', true); fechar() }
  return (
    <Janela titulo="Manutenção do salão" sub={dizerCostume(v)} fechar={fechar} fim={null} rodape={<>{m && <Botao tipo="perigo" icone="lixo" onClick={tirar}>Tirar</Botao>}<Botao tipo="forte" onClick={guardar}>{m ? 'Guardar' : 'Marcar'}</Botao></>}>
      <Grupo rotulo="Em que semana do mês costuma ser"><Opcoes rotulo="Em que semana do mês costuma ser" opcoes={SEMANAS.map((s) => ({ v: s.v, t: s.t, nome: s.v === 5 ? 'Última semana' : `${s.t} semana` }))} ativas={[v.semana]} escolher={(semana) => setV((y) => ({ ...y, semana }))} /></Grupo>
      <p className="as-seguintes" aria-live="polite"><Icone n="semana" t={20} /><span>As próximas são {juntarPalavras(seguintes.map(dizerNaManutencao))}.{mudados > 0 && <small>{mudados === 1 ? 'O mês que mudaste à mão fica como está.' : `Os ${mudados} meses que mudaste à mão ficam como estão.`}</small>}</span></p>
      <Pormenores v={v} mudar={setV} />
    </Janela>
  )
}

/** Muda só um mês, ou diz que nesse não há. */
function UmMes({ m, v: era, fechar }: { m: Manutencao; v: VezManutencao; fechar: () => void }) {
  const e = useEstado(), base = doCostume(e, m, era.mes), semanas = semanasDoMes(era.mes), costume = base.por ? undefined : base.semana
  const [antes] = useState<MesManutencao & { semana: string }>(() => ({ semana: era.semana, dia: era.dia, hora: era.hora, todos: era.todos, grupos: [...era.grupos], nota: era.nota, nao: era.nao })), [v, setV] = useState(antes)
  const data = v.dia === undefined ? undefined : somarDias(v.semana, (v.dia + 6) % 7), ha = !v.nao && data ? noMesmoDia(e, data) : [], evento = v.nao ? undefined : semReunioes(e, v.semana)
  const por = (novo: MesManutencao | undefined, aviso: string) => { mudar((x) => { const y = manutencaoDe(x); if (y) mudarMes(x, y, era.mes, novo) }); dizer(aviso, true); fechar() }
  return (
    <Janela titulo={`Manutenção de ${nomeMes(era.mes)}`} sub={v.nao ? 'Neste mês não há.' : dizerManutencao({ ...v, mes: era.mes, data })} fechar={fechar} fim={null}
      rodape={<>{era.mudada && <Botao tipo="leve" onClick={() => por(undefined, `${maiuscula(nomeMes(era.mes))} voltou ao costume.`)}>Voltar ao costume</Botao>}<Botao tipo="forte" onClick={() => (JSON.stringify(v) === JSON.stringify(antes) ? fechar() : por(v, `Só mudou em ${nomeMes(era.mes)}.`))}>Guardar</Botao></>}>
      <Grupo rotulo="Semana" ajuda={base.por ? `Na semana do costume há ${base.por}.` : 'Só muda este mês. Os outros ficam como estão.'}>
        <div className="opcoes semanas-do-mes" role="group" aria-label="Semana">
          {semanas.map((s) => <button type="button" key={s} aria-pressed={!v.nao && v.semana === s} onClick={() => setV({ ...v, semana: s, nao: undefined })}>{semanaCurta(s)}{s === costume && <small>do costume</small>}{semReunioes(e, s) && <small>{semReunioes(e, s)}</small>}</button>)}
          <button type="button" aria-pressed={!!v.nao} onClick={() => setV({ ...v, nao: true })}>Não há</button>
        </div>
      </Grupo>
      {evento && <p className="faixa aviso-leve"><Icone n="aviso" t={20} /><span>Nessa semana há {evento}.</span></p>}
      {!v.nao && <Pormenores v={v} mudar={setV} semana={v.semana} />}
      {ha.length > 0 && <p className="faixa aviso-leve"><Icone n="aviso" t={20} /><span>Nesse dia também há {juntarPalavras(ha)}.</span></p>}
    </Janela>
  )
}
