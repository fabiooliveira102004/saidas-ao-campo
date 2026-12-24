import { useState } from 'react'
import { juntarPalavras, maiuscula, MESES, nomeMes, numeroDia, paraIso, quandoE, somarDias, somarMeses } from '../dados/calendario'
import { daqui, dizerQuando, porOrdem } from '../dados/eventos'
import { mudar, useEstado } from '../dados/loja'
import { donoDaTarefa } from '../dados/responsavel'
import { marcarTarefa, tarefasDoMes } from '../dados/servico'
import type { Aviso, Tarefa } from '../dados/tipos'
import { usePode } from '../rotas'
import { Botao, BotaoIcone, Interruptor } from '../ui/base'
import { Icone } from '../ui/Icone'
import { EditarLembrete, eliminarLembrete } from './EditarLembrete'
import { EditarEvento } from './Eventos'

const quando = (t: Tarefa) => (t.data ? `${numeroDia(t.data)} de ${nomeMes(t.data.slice(0, 7))}` : `Dia ${t.dia}${t.meses.length ? ` de ${juntarPalavras(t.meses.map((m) => MESES[m - 1]))}` : ', todos os meses'}`)

export function Lembretes() {
  const e = useEstado()
  const hoje = paraIso(new Date()), este = hoje.slice(0, 7), meses = [este, somarMeses(este, 1)]
  const [aberto, setAberto] = useState<string>()
  const [aCriar, setACriar] = useState(false), [evento, setEvento] = useState<string>()
  const dosEventos = porOrdem(e.eventos.filter((v) => v.avisar && !v.pronto && v.ate >= hoje))
  // Os avisos são de toda a congregação, por isso só os desliga quem trata do programa.
  const programa = usePode('programa'), reunioes = usePode('designacoes'), servico = usePode('servico'), territorios = usePode('territorios')
  const perto = new Set(meses.flatMap((k) => tarefasDoMes(e, k).map((t) => t.tarefa.id)))
  const resto = e.tarefas.filter((t) => !perto.has(t.id)), maisTarde = resto.filter((t) => !t.data || t.data > hoje), feitos = resto.filter((t) => t.data && t.data <= hoje)
  const aviso = (a: Aviso, v: boolean) => mudar((x) => { const l = (x.opcoes.calados ?? []).filter((y) => y !== a); if (!v) l.push(a); if (l.length) x.opcoes.calados = l; else delete x.opcoes.calados })
  const botoes = (t: Tarefa) => (
    <>
      <BotaoIcone icone="editar" rotulo={`Mudar ${t.titulo}`} onClick={() => setAberto(t.id)} />
      <BotaoIcone icone="lixo" className="eliminar" rotulo={`Eliminar ${t.titulo}`} onClick={() => eliminarLembrete(t.id)} />
    </>
  )
  const deQuem = (t: Tarefa) => { const d = donoDaTarefa(e, t); return d && <small className="de-quem">{d.nome}</small> }
  const lista = (titulo: string, l: Tarefa[]) => l.length > 0 && (
    <section className="bloco">
      <h2>{titulo}</h2>
      <ul className="tratar">{l.map((t) => <li key={t.id}><span>{t.titulo || 'Sem nome'}<small>{quando(t)}</small>{deQuem(t)}</span>{botoes(t)}</li>)}</ul>
    </section>
  )
  return (
    <div className="pagina estreita">
      <header className="cabeca-pagina com-acao"><div><h1>Lembretes</h1><p>O que não pode ficar só na cabeça. Aparecem no Início de quem trata deles quando chega a altura.</p></div><Botao tipo="forte" icone="mais" onClick={() => setACriar(true)}>Criar</Botao></header>
      {!e.tarefas.length && <p className="nada grande">Ainda não há nenhum lembrete. Toca em Criar para fazer o primeiro.</p>}
      {meses.map((k) => {
        const l = tarefasDoMes(e, k)
        return l.length > 0 && (
          <section className="bloco" key={k}>
            <h2>{maiuscula(nomeMes(k))}</h2>
            <ul className="tratar">
              {l.map((t) => (
                <li key={t.tarefa.id} className={t.feita ? 'feita' : ''}>
                  <label><input type="checkbox" checked={t.feita} onChange={(ev) => { const v = ev.target.checked; mudar((x) => marcarTarefa(x.tarefas.find((y) => y.id === t.tarefa.id)!, k, v)) }} /><span>{t.tarefa.titulo || 'Sem nome'}<small className={t.atrasada ? 'fora' : ''}>{t.atrasada ? `Era para dia ${numeroDia(t.data)}${t.data.startsWith(k) ? '' : ` de ${nomeMes(t.data.slice(0, 7))}`}` : `Dia ${numeroDia(t.data)}`}</small>{deQuem(t.tarefa)}</span></label>
                  {botoes(t.tarefa)}
                </li>
              ))}
            </ul>
          </section>
        )
      })}
      {programa && dosEventos.length > 0 && (
        <section className="bloco">
          <h2>Dos eventos</h2>
          <ul className="tratar">{dosEventos.map((v) => { const comeca = somarDias(v.de, -v.avisar!); return <li key={v.id}><button type="button" className="do-evento" onClick={() => setEvento(v.id)}><span>Preparar, {v.nome}<small>{maiuscula(dizerQuando(v))}</small><small>{comeca <= hoje ? `${daqui(v, hoje)}, já está no Início` : `Aparece no Início ${quandoE(comeca).toLowerCase()}`}</small></span><Icone n="direita" t={18} /></button></li> })}</ul>
        </section>
      )}
      {lista('Mais tarde', maisTarde)}
      {lista('Já feitos', feitos)}
      {programa && (
        <section className="bloco">
          <h2>Avisos da app</h2>
          <p>Estes aparecem sozinhos no Início. Desliga os que não queres.</p>
          {reunioes && <Interruptor rotulo="Reuniões por acabar" ajuda="Quando falta um nome, uma resposta ou publicar." valor={!e.opcoes.calados?.includes('reunioes')} mudar={(v) => aviso('reunioes', v)} />}
          <Interruptor rotulo="Saídas por confirmar" ajuda="Pergunta quem foi às das últimas quatro semanas." valor={!e.opcoes.calados?.includes('idas')} mudar={(v) => aviso('idas', v)} />
          {servico && <Interruptor rotulo="Grupo à espera de visita" ajuda="Quando não há nenhuma visita marcada." valor={!e.opcoes.calados?.includes('visitas')} mudar={(v) => aviso('visitas', v)} />}
          {territorios && <Interruptor rotulo="Territórios parados" ajuda="Há mais de quatro meses com a mesma pessoa." valor={!e.opcoes.calados?.includes('territorios')} mudar={(v) => aviso('territorios', v)} />}
        </section>
      )}
      {evento && <EditarEvento key={evento} id={evento} fechar={() => setEvento(undefined)} />}
      {aCriar && <EditarLembrete fechar={() => setACriar(false)} />}
      {aberto && <EditarLembrete key={aberto} id={aberto} fechar={() => setAberto(undefined)} />}
    </div>
  )
}
