import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { agrupar, deIso, DIAS, diasEntre, feriado, maiuscula, MESES, nomeMes, numeroDia, paraIso, quandoE, semRepetir } from '../dados/calendario'
import { escolhivel } from '../dados/cargos'
import { ausenteEm, textoNome, vazio, verificar } from '../dados/distribuir'
import { aPreparar, daqui, dizerQuando, proximosEventos } from '../dados/eventos'
import { mudar, useEstado } from '../dados/loja'
import { dirige } from '../dados/participa'
import { useNuvem } from '../dados/nuvem'
import { diferencas, situacao } from '../dados/publicar'
import { limpezaPorTratar } from '../dados/limpeza'
import { DA_LIMPEZA, DAS_DESIGNACOES, DO_SERVICO, DOS_TERRITORIOS, donoDaTarefa, donoDoCargo, eMeu, type Dono } from '../dados/responsavel'
import { discursosPorTratar } from '../dados/oradores'
import { reunioesPorTratar, type PorTratar } from '../dados/reunioes'
import { semAvanco } from '../dados/semanas'
import { dataParaVisita, grupoSeguinte, marcarTarefa, mesATratar, proximaVisita, proximos, situacaoTerritorio, tarefasDoMes } from '../dados/servico'
import { emMais, podeVer, ROTAS, ir, usePode, type Ecra } from '../rotas'
import { Botao, BotaoIcone, dizer, useLargo } from '../ui/base'
import { parado, useDeslizar } from '../ui/movimento'
import { Icone } from '../ui/Icone'
import { EditarLembrete } from './EditarLembrete'
import { EditarEvento, LinhaEvento } from './Eventos'
import { NoInicio } from './Meu'
import { QuemDirige } from './QuemDirige'
import { abrirDiscurso } from './Oradores'
import { abrirReuniao, abrirVarias } from './Reunioes'
import { ConfirmarIdas, LinhaIda, porDizer, QuemFoi } from './QuemFoi'
import { novoId } from '../dados/calendario'
import type { PorConfirmar } from '../dados/idas'
import type { Aviso } from '../dados/tipos'

export function Inicio({ abrirMes }: { abrirMes: (chave: string) => void }) {
  const e = useEstado()
  const n = useNuvem()
  const servico = usePode('servico')
  const hoje = paraIso(new Date())
  const ve = (v: Ecra) => podeVer(ROTAS.find((r) => r.v === v)!, n)
  const chave = mesATratar(e)
  const mes = e.meses[chave]
  const avisos = useMemo(() => verificar(e, chave), [e, chave])
  const faltas = avisos.filter((a) => a.nivel === 'falta').length, erros = avisos.filter((a) => a.nivel === 'erro')
  const fora = e.pessoas.filter((p) => dirige(p) && escolhivel(p) && Array.from({ length: 31 }, (_, i) => `${chave}-${String(i + 1).padStart(2, '0')}`).some((d) => ausenteEm(p, d)))
  const como = mes && situacao(mes)
  const mudancas = mes && como === 'mudado' ? diferencas(mes, e.pessoas).length : 0
  // O que correu mal num mês já entregue é mais urgente do que preparar o seguinte.
  const urgentes = useMemo(() => (podeVer(ROTAS.find((r) => r.v === 'programa')!, n) ? Object.values(e.meses).filter((m) => m.chave >= hoje.slice(0, 7) && m.chave !== chave).sort((a, b) => a.chave.localeCompare(b.chave)).flatMap((m) => [
    ...verificar(e, m.chave).filter((a) => a.nivel !== 'atencao' && (m.dias.find((d) => d.id === a.diaId)?.data ?? '') >= hoje).map((a) => ({ mes: m.chave, texto: a.texto.replace(/\bdia (\d+)/, `dia $1 de ${nomeMes(m.chave)}`), ajuda: a.nivel === 'falta' ? 'Escolher quem dirige' : 'Escolher outra pessoa' })),
    ...(m.publicado && situacao(m) === 'mudado' ? [{ mes: m.chave, texto: `Há mudanças em ${nomeMes(m.chave)} por publicar`, ajuda: 'Quem tem o programa ainda não sabe' }] : []),
  ]) : []), [e, chave, hoje, n])
  const eu = n.sessao?.eu?.pessoa
  const [lembrete, setLembrete] = useState<string>(), [evento, setEvento] = useState<string>(), [quemFoi, setQuemFoi] = useState<PorConfirmar | 'todas'>()
  const aTratar = useDeslizar<HTMLUListElement>()
  // No mesmo dia pode haver saídas de sítios diferentes. O dia escreve-se uma vez só.
  const dias = agrupar(semRepetir(proximos(e.meses, hoje, 8)), (d) => d.data).slice(0, 4)
  const eventos = proximosEventos(e.eventos, hoje, 120).slice(0, 4), chegam = ve('programa') ? aPreparar(e.eventos, hoje) : []
  // Cada coisa é de alguém. O que não é de quem está a ver aparece com o nome de quem trata.
  const doServico = donoDoCargo(e, DO_SERVICO), dosTerritorios = donoDoCargo(e, DOS_TERRITORIOS)
  const servicoMeu = eMeu(doServico, eu), territoriosMeus = eMeu(dosTerritorios, eu)
  const fazReunioes = usePode('designacoes'), dasReunioes = donoDoCargo(e, DAS_DESIGNACOES), reunioesMinhas = eMeu(dasReunioes, eu)
  const reunioes = useMemo(() => (fazReunioes ? [...reunioesPorTratar(e, hoje), ...semAvanco(e, hoje), ...discursosPorTratar(e, hoje)] : []), [e, hoje, fazReunioes])
  const abrirPorTratar = (r: PorTratar) => (r.discurso ? abrirDiscurso(r.semana) : (r.varias ? abrirVarias : abrirReuniao)(r.semana, r.tipo))

  const passos: { feito: boolean; texto: string; mau?: boolean }[] = [
    { feito: !!mes, texto: mes ? `${mes.dias.length} dias criados pelo horário` : 'Criar os dias pelo horário' },
    { feito: !!mes && !faltas, texto: !mes ? 'Escolher quem dirige' : faltas ? (faltas === 1 ? 'Falta 1 dirigente' : `Faltam ${faltas} dirigentes`) : 'Todas as saídas têm dirigente' },
    ...erros.slice(0, 3).map((a) => ({ feito: false, texto: a.texto, mau: true })),
    { feito: como === 'publicado', texto: como === 'publicado' ? 'Publicado' : como === 'mudado' ? `${mudancas === 1 ? '1 mudança' : `${mudancas} mudanças`} por publicar` : 'Publicar e enviar' },
  ]
  const pronto = passos.every((p) => p.feito)
  const calado = (a: Aviso) => !!e.opcoes.calados?.includes(a)
  const calar = (a: Aviso) => { mudar((x) => { x.opcoes.calados = [...(x.opcoes.calados ?? []), a] }); dizer('Este aviso já não aparece. Voltas a ligá-lo em Lembretes.', true) }
  const idas = ve('programa') && !calado('idas') ? porDizer(e) : []
  const parados = ve('territorios') && !calado('territorios') ? e.territorios.filter((t) => situacaoTerritorio(t).parado) : []
  const visita = servico ? e.visitas.filter((v) => !v.feita && e.grupos.some((g) => g.id === v.grupo)).sort((a, b) => a.data.localeCompare(b.data))[0] : undefined
  const espera = servico && !visita && !calado('visitas') ? grupoSeguinte(e) : undefined, semVisita = espera && !proximaVisita(e, espera.id) ? espera : undefined
  // Quando a app já diz a que grupo se deve ir ou que territórios estão parados, o lembrete que pede o mesmo não se repete.
  const jaDito = (id: string) => (id === 'visitar-grupo' && !!(visita || semVisita)) || (id === 'ver-territorios' && ve('territorios') && (parados.length > 0 || !e.territorios.length))
  const tarefas = ve('lembretes') ? tarefasDoMes(e, hoje.slice(0, 7)).filter((t) => !t.feita && (t.atrasada || diasEntre(hoje, t.data) <= 7) && !jaDito(t.tarefa.id)).map((t) => ({ ...t, dono: donoDaTarefa(e, t.tarefa), quando: t.atrasada ? `Era para dia ${numeroDia(t.data)}` : quandoE(t.data) })) : []
  const minhas = tarefas.filter((t) => eMeu(t.dono, eu))
  const nomeVisita = visita && `Visita ao ${e.grupos.find((g) => g.id === visita.grupo)?.nome ?? 'grupo'}`, quandoVisita = visita && (visita.data < hoje ? 'Já passou. Falta dizer se foi feita.' : quandoE(visita.data))
  const textoParados = parados.length === 1 ? 'Um território parado' : `${parados.length} territórios parados`
  const deles: { dono: Dono; texto: string; ajuda: string; mau?: boolean; abrir: () => void }[] = []
  if (ve('programa') && !servicoMeu) {
    for (const u of urgentes) deles.push({ dono: doServico!, texto: u.texto, ajuda: u.ajuda, mau: true, abrir: () => abrirMes(u.mes) })
    if (!pronto) deles.push({ dono: doServico!, texto: `Programa de ${nomeMes(chave)}`, ajuda: !mes ? 'Ainda não está feito' : erros.length ? erros[0].texto : faltas ? passos[1].texto : como === 'mudado' ? passos.at(-1)!.texto : 'Falta publicar', mau: erros.length > 0, abrir: () => abrirMes(chave) })
  }
  if (!servicoMeu) {
    if (visita) deles.push({ dono: doServico!, texto: nomeVisita!, ajuda: quandoVisita!, abrir: () => ir('grupos') })
    if (semVisita) deles.push({ dono: doServico!, texto: `Marcar a visita ao ${semVisita.nome}`, ajuda: 'É o que espera há mais tempo', abrir: () => ir('grupos') })
  }
  const textoIdas = idas.length === 1 ? '1 saída por confirmar' : `${idas.length} saídas por confirmar`
  if (!servicoMeu && idas.length) deles.push({ dono: doServico!, texto: 'Dizer quem foi às saídas', ajuda: textoIdas, abrir: () => setQuemFoi('todas') })
  if (reunioes.length && !calado('reunioes') && !reunioesMinhas) for (const r of reunioes) deles.push({ dono: dasReunioes!, texto: r.texto, ajuda: r.ajuda, mau: r.mau, abrir: () => abrirPorTratar(r) })
  if (!servicoMeu) for (const v of chegam) deles.push({ dono: doServico!, texto: `Preparar, ${v.nome}`, ajuda: `${daqui(v, hoje)}, ${dizerQuando(v)}`, abrir: () => setEvento(v.id) })
  for (const x of tarefas) if (!eMeu(x.dono, eu)) deles.push({ dono: x.dono!, texto: x.tarefa.titulo, ajuda: x.quando, abrir: () => setLembrete(x.tarefa.id) })
  if (parados.length && !territoriosMeus) deles.push({ dono: dosTerritorios!, texto: textoParados, ajuda: 'Há mais de quatro meses com a mesma pessoa', abrir: () => ir('territorios') })
  const limpeza = ve('limpeza') ? limpezaPorTratar(e, hoje) : undefined, daLimpeza = donoDoCargo(e, DA_LIMPEZA), limpezaMinha = eMeu(daLimpeza, eu)
  if (limpeza && !limpezaMinha) deles.push({ dono: daLimpeza!, ...limpeza, abrir: () => ir('limpeza') })
  const ocartao = ve('programa') && servicoMeu, asReunioes = reunioesMinhas && !calado('reunioes') ? reunioes : [], nadaMeu = !minhas.length && !asReunioes.length && !(limpeza && limpezaMinha) && !(servicoMeu && (visita || semVisita || chegam.length || idas.length)) && !(territoriosMeus && parados.length)

  return (
    <div className="pagina inicio">
      {!ocartao && ve('programa') && <header className="ola"><h1>{maiuscula(DIAS[deIso(hoje).getDay()])}, {numeroDia(hoje)} de {MESES[deIso(hoje).getMonth()]}</h1></header>}
      {servicoMeu && urgentes.length > 0 && (
        <section className="precisa" aria-label="Precisa de ti">
          <ul className="tratar">
            {urgentes.slice(0, 4).map((u, i) => <li key={i}><button type="button" className="urgente" onClick={() => abrirMes(u.mes)}><Icone n="aviso" t={20} /><span>{u.texto}<small>{u.ajuda}</small></span><Icone n="direita" t={18} /></button></li>)}
          </ul>
          {urgentes.length > 4 && <small>E mais {urgentes.length - 4}. Vês todos em cada mês.</small>}
        </section>
      )}
      {ocartao && (
        <section className="destaque">
          <h1>{pronto ? `${maiuscula(nomeMes(chave))} está tratado` : `Programa de ${nomeMes(chave)}`}</h1>
          <ul className="passos">
            {passos.map((p, i) => <li key={i} className={p.feito ? 'feito' : p.mau ? 'mau' : ''}><Icone n={p.feito ? 'certo' : p.mau ? 'aviso' : 'direita'} t={20} />{p.texto}</li>)}
          </ul>
          {fora.length > 0 && !pronto && <p>{fora.length === 1 ? `${fora[0].nome} vai estar fora alguns dias.` : `${fora.length} pessoas vão estar fora alguns dias. A app já conta com isso.`}</p>}
          <Botao tipo={pronto ? 'normal' : 'forte'} onClick={() => abrirMes(chave)}>{pronto ? 'Ver o programa' : mes ? 'Continuar' : 'Começar'}</Botao>
        </section>
      )}
      <div className="duas">
        {ve('programa') && (dias.length > 0 || eventos.length > 0) && (
          <section>
            {dias.length > 0 && <h2>A seguir</h2>}
            {dias.length > 0 && <ul className="proximas">
              {dias.map(([data, doDia]) => (
                <li key={data} className={doDia.every((d) => d.anulado) ? 'anulado' : ''}>
                  <strong>{quandoE(data)}{feriado(data, e.opcoes.feriado) && <small className="marca-feriado"><Icone n="estrela" t={14} />Feriado</small>}</strong>
                  {doDia.map((d) => <Fragment key={d.id}>{d.anulado ? <p>Sem saída{d.anulado.motivo ? `, ${d.anulado.motivo}` : ''}</p> : d.saidas.map((s) => (
                    <p key={s.id}><time>{s.hora}</time> {s.nomes.map((x, i) => <span key={i} className={eu && x.d === eu ? 'sou-eu' : ''}>{vazio(x) ? 'Por atribuir' : textoNome(x, e.pessoas)}{d.locais.length > 1 && d.locais[i] ? <small> {d.locais[i]}</small> : null}</span>)}{d.locais.length === 1 && d.locais[0] && <small>{d.locais[0]}</small>}</p>
                  ))}</Fragment>)}
                </li>
              ))}
            </ul>}
            {eventos.length > 0 && <div className="os-eventos"><div className="titulo-com-botao"><h2>Eventos</h2><a className="botao leve" href="#eventos">Ver todos</a></div><ul className="linhas-evento">{eventos.map((v) => <LinhaEvento key={v.id} v={v} hoje={hoje} abrir={() => setEvento(v.id)} />)}</ul></div>}
          </section>
        )}
        {(ve('programa') || ve('lembretes') || ve('territorios') || ve('limpeza') || fazReunioes) && <section>
          <div className="titulo-com-botao"><h2>A tratar</h2>{ve('lembretes') && <Botao icone="mais" onClick={() => setLembrete('')}>Lembrete</Botao>}</div>
          <ul className="tratar" ref={aTratar}>
            {asReunioes.map((r) => <li key={r.semana + r.tipo + (r.discurso ?? '')} data-linha={r.semana + r.tipo + (r.discurso ?? '')}><button type="button" className="do-evento" onClick={() => abrirPorTratar(r)}><span>{r.texto}<small className={r.mau ? 'a-mal' : ''}>{r.ajuda}</small></span><Icone n="direita" t={18} /></button></li>)}
            {minhas.map((t) => (
              <PorFazer key={t.tarefa.id} id={t.tarefa.id} titulo={t.tarefa.titulo} ajuda={t.quando} fazer={() => { mudar((x) => marcarTarefa(x.tarefas.find((y) => y.id === t.tarefa.id)!, hoje.slice(0, 7), true)); dizer('Feito.', true) }}>
                <BotaoIcone icone="editar" rotulo={`Mudar ${t.tarefa.titulo}`} onClick={() => setLembrete(t.tarefa.id)} />
              </PorFazer>
            ))}
            {servicoMeu && idas.length <= 2 && idas.map((x) => <LinhaIda key={x.saida.id + x.indice} x={x} comDia perguntar={setQuemFoi} />)}
            {servicoMeu && idas.length > 2 && <li data-linha="idas"><button type="button" className="do-evento" onClick={() => setQuemFoi('todas')}><span>Dizer quem foi às saídas<small>{textoIdas}, das últimas quatro semanas</small></span><Icone n="direita" t={18} /></button><BotaoIcone icone="fechar" rotulo="Não perguntar quem foi às saídas" onClick={() => calar('idas')} /></li>}
            {servicoMeu && chegam.map((v) => (
              <PorFazer key={v.id} id={v.id} titulo={`Preparar, ${v.nome}`} ajuda={`${daqui(v, hoje)}, ${dizerQuando(v)}`} fazer={() => { mudar((x) => { x.eventos.find((y) => y.id === v.id)!.pronto = true }); dizer('Já está preparado.', true) }}>
                <BotaoIcone icone="direita" rotulo={`Ver ${v.nome}`} onClick={() => setEvento(v.id)} />
              </PorFazer>
            ))}
            {servicoMeu && visita && <li data-linha="visita"><a href="#grupos"><span>{nomeVisita}<small>{quandoVisita}</small></span><Icone n="direita" t={18} /></a></li>}
            {servicoMeu && semVisita && (
              <li data-linha="marcar"><span>Marcar a visita ao {semVisita.nome}<small>É o que espera há mais tempo</small></span>
                <Botao onClick={() => { const este = hoje.slice(0, 7), data = dataParaVisita(e, este); mudar((x) => { x.visitas.push({ id: novoId(), grupo: semVisita.id, data, feita: false }); const t = x.tarefas.find((y) => y.id === 'visitar-grupo'); if (t) marcarTarefa(t, este, true) }); dizer(`Visita marcada para ${quandoE(data).toLowerCase()}.`, true) }}>Marcar</Botao>
                {ve('programa') && <BotaoIcone icone="fechar" rotulo="Não avisar das visitas" onClick={() => calar('visitas')} />}</li>
            )}
            {territoriosMeus && parados.length > 0 && <li data-linha="parados"><a href="#territorios"><span>{textoParados}<small>Há mais de quatro meses com a mesma pessoa</small></span><Icone n="direita" t={18} /></a>{ve('programa') && <BotaoIcone icone="fechar" rotulo="Não avisar dos territórios parados" onClick={() => calar('territorios')} />}</li>}
            {limpeza && limpezaMinha && <li data-linha="limpeza"><a href="#limpeza"><span>{limpeza.texto}<small>{limpeza.ajuda}</small></span><Icone n="direita" t={18} /></a></li>}
            {nadaMeu && <li className="nada" data-linha="nada">{deles.length ? 'Nada à tua espera.' : 'Nada por tratar esta semana.'}</li>}
          </ul>
          {deles.length > 0 && <div className="com-outros">
            <h2>Com outras pessoas</h2>
            {agrupar(deles, (x) => x.dono.nome).map(([nome, l]) => (
              <section key={nome}>
                <h3>{nome}{l[0].dono.cargo && <small>{l[0].dono.cargo.nome}</small>}</h3>
                <ul className="tratar">{l.map((x, i) => <li key={i}><button type="button" className={x.mau ? 'mau' : ''} onClick={x.abrir}><span>{x.texto}<small>{x.ajuda}</small></span><Icone n="direita" t={18} /></button></li>)}</ul>
              </section>
            ))}
          </div>}
        </section>}
      </div>
      {ve('programa') && <QuemDirige />}
      {lembrete !== undefined && <EditarLembrete key={lembrete} id={lembrete || undefined} fechar={() => setLembrete(undefined)} />}
      {quemFoi === 'todas' ? <ConfirmarIdas fechar={() => setQuemFoi(undefined)} /> : quemFoi && <QuemFoi chave={quemFoi.chave} lugar={{ diaId: quemFoi.dia.id, saidaId: quemFoi.saida.id, indice: quemFoi.indice }} naoFoi fechar={() => setQuemFoi(undefined)} />}
      {evento && <EditarEvento key={evento} id={evento} fechar={() => setEvento(undefined)} />}
      {n.ligacao === 'dentro' && eu && <NoInicio veOPrograma={ve('programa')} veOsLembretes={servico} />}
    </div>
  )
}

/** Uma coisa para fazer. Primeiro vê-se o visto, e só depois é que a linha sai. */
function PorFazer({ id, titulo, ajuda, fazer, children }: { id: string; titulo: string; ajuda: string; fazer: () => void; children: ReactNode }) {
  const [feito, setFeito] = useState(false), falta = useRef<() => void>(undefined)
  useEffect(() => {
    if (!feito) return
    falta.current = fazer
    const acabar = () => { const f = falta.current; falta.current = undefined; f?.() }, t = setTimeout(acabar, parado() ? 0 : 420)
    // Se a pessoa sair do ecrã antes disso, fica feito na mesma.
    return () => { clearTimeout(t); acabar() }
  }, [feito]) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <li data-linha={id} className={feito ? 'ja-feito' : ''}>
      <label><input type="checkbox" checked={feito} onChange={() => setFeito(!feito)} /><span>{titulo}<small>{ajuda}</small></span></label>
      {children}
    </li>
  )
}

/** No telemóvel e no tablet, a porta para os ecrãs que não cabem no menu, arrumados como no computador. */
export function Porta() {
  const zonas = emMais(useNuvem(), !useLargo(720))
  return (
    <div className="pagina estreita">
      <header className="cabeca-pagina"><h1>Mais</h1></header>
      {zonas.map((z) => (
        <section className="zona-porta" key={z.v}>
          {z.t && <h2>{z.t}</h2>}
          <ul className="porta">
            {z.rotas.map((r) => <li key={r.v}><a href={`#${r.v}`}><Icone n={r.i} /><span><strong>{r.t}</strong><small>{r.ajuda}</small></span><Icone n="direita" t={18} /></a></li>)}
          </ul>
        </section>
      ))}
    </div>
  )
}
export { ir }
