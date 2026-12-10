import { useState } from 'react'
import { maiuscula, MESES, novoId, numeroDia, nomeMes, paraIso, somarMeses } from '../dados/calendario'
import { mudar, useEstado } from '../dados/loja'
import { marcarTarefa, tarefasDoMes } from '../dados/servico'
import type { Tarefa } from '../dados/tipos'
import { Botao, BotaoIcone, Campo, dizer, Grupo, Janela, Opcoes } from '../ui/base'
import { Icone } from '../ui/Icone'

/** Ideias que se juntam com um toque. São sugestões, nenhuma vem ligada. */
const IDEIAS: Omit<Tarefa, 'id' | 'feitas'>[] = [
  { titulo: 'Falar com quem tem territórios parados', dia: 20, meses: [] },
  { titulo: 'Preparar a campanha da Celebração', dia: 1, meses: [2] },
  { titulo: 'Preparar a semana da visita do superintendente de circuito', dia: 1, meses: [] },
  { titulo: 'Ver quem quer ser pioneiro auxiliar', dia: 5, meses: [2, 3] },
  { titulo: 'Rever os horários de verão das saídas', dia: 1, meses: [6] },
  { titulo: 'Rever os grupos e os ajudantes', dia: 1, meses: [9] },
]

export function Lembretes() {
  const e = useEstado()
  const hoje = paraIso(new Date()), este = hoje.slice(0, 7)
  const [aberto, setAberto] = useState<string>()
  const criar = (t?: (typeof IDEIAS)[number]) => {
    const id = novoId()
    mudar((x) => { x.tarefas.push({ id, titulo: '', dia: 1, meses: [], ...t, feitas: [] }) })
    if (t) dizer('Lembrete junto.', true)
    setAberto(id)
  }
  const perto = new Set([este, somarMeses(este, 1)].flatMap((k) => tarefasDoMes(e, k).map((t) => t.tarefa.id)))
  // Uma data que já passou e está feita não volta, por isso não aparece.
  const maisTarde = e.tarefas.filter((t) => !perto.has(t.id) && (!t.data || t.data > hoje))
  const ideias = IDEIAS.filter((i) => !e.tarefas.some((t) => t.titulo === i.titulo))
  return (
    <div className="pagina estreita">
      <header className="cabeca-pagina com-acao"><div><h1>Lembretes</h1><p>O que se repete, para não ficar só na cabeça. Aparecem no Início quando chega a altura.</p></div><Botao tipo="forte" icone="mais" onClick={() => criar()}>Juntar</Botao></header>
      {[este, somarMeses(este, 1)].map((k) => {
        const l = tarefasDoMes(e, k)
        return l.length > 0 && (
          <section className="bloco" key={k}>
            <h2>{maiuscula(nomeMes(k))}</h2>
            <ul className="tratar">
              {l.map((t) => (
                <li key={t.tarefa.id} className={t.feita ? 'feita' : ''}>
                  <label><input type="checkbox" checked={t.feita} onChange={(ev) => { const v = ev.target.checked; mudar((x) => marcarTarefa(x.tarefas.find((y) => y.id === t.tarefa.id)!, k, v)) }} /><span>{t.tarefa.titulo || 'Sem nome'}<small className={t.atrasada ? 'fora' : ''}>{t.atrasada ? `Era para dia ${numeroDia(t.data)}${t.data.startsWith(k) ? '' : ` de ${nomeMes(t.data.slice(0, 7))}`}` : `Dia ${numeroDia(t.data)}`}</small></span></label>
                  <BotaoIcone icone="editar" rotulo={`Mudar ${t.tarefa.titulo}`} onClick={() => setAberto(t.tarefa.id)} />
                </li>
              ))}
            </ul>
          </section>
        )
      })}
      {maisTarde.length > 0 && (
        <section className="bloco">
          <h2>Mais tarde</h2>
          <ul className="linhas">{maisTarde.map((t) => <li key={t.id}><button type="button" onClick={() => setAberto(t.id)}><span>{t.titulo || 'Sem nome'}</span><small>{t.data ? `${numeroDia(t.data)} de ${nomeMes(t.data.slice(0, 7))}` : `Dia ${t.dia} de ${t.meses.map((m) => MESES[m - 1]).join(', ')}`}</small><Icone n="direita" t={18} /></button></li>)}</ul>
        </section>
      )}
      {ideias.length > 0 && <section className="bloco"><h2>Ideias</h2><p>Toca para juntar. Depois mudas o dia e os meses.</p><div className="atalhos">{ideias.map((i) => <button type="button" key={i.titulo} onClick={() => criar(i)}>{i.titulo}</button>)}</div></section>}
      {aberto && <Editar id={aberto} fechar={() => { const t = e.tarefas.find((x) => x.id === aberto); if (t && !t.titulo.trim()) mudar((x) => { x.tarefas = x.tarefas.filter((y) => y.id !== aberto) }, 'vazio'); setAberto(undefined) }} />}
    </div>
  )
}

function Editar({ id, fechar }: { id: string; fechar: () => void }) {
  const e = useEstado()
  const t = e.tarefas.find((x) => x.id === id)
  if (!t) return null
  const alterar = (f: (t: Tarefa) => void, fusao = '') => mudar((x) => f(x.tarefas.find((y) => y.id === id)!), fusao && id + fusao)
  const repete = !t.data
  return (
    <Janela titulo={t.titulo || 'Lembrete novo'} fechar={fechar} rodape={<Botao tipo="perigo" icone="lixo" onClick={() => { mudar((x) => { x.tarefas = x.tarefas.filter((y) => y.id !== id) }); dizer('Lembrete tirado.', true); fechar() }}>Tirar</Botao>}>
      <Campo rotulo="O que é"><input type="text" autoFocus={!t.titulo} value={t.titulo} placeholder="Por exemplo, pedir os convites" onChange={(ev) => alterar((x) => { x.titulo = ev.target.value }, 'titulo')} /></Campo>
      <Grupo rotulo="Quando"><Opcoes rotulo="Quando" opcoes={[{ v: 'mes', t: 'Repete-se' }, { v: 'data', t: 'Uma data' }]} ativas={[repete ? 'mes' : 'data']} escolher={(v) => alterar((x) => { if (v === 'data') { x.data ??= paraIso(new Date()); delete x.dia } else { delete x.data; x.dia ??= 1 } })} /></Grupo>
      {repete ? (
        <>
          <Campo rotulo="Dia do mês"><input type="number" inputMode="numeric" min={1} max={31} value={t.dia ?? 1} onChange={(ev) => { const v = Number(ev.target.value); if (v >= 1 && v <= 31) alterar((x) => { x.dia = v }, 'dia') }} /></Campo>
          <Grupo rotulo="Meses" ajuda="Sem nada escolhido repete-se todos os meses."><Opcoes rotulo="Meses" opcoes={MESES.map((m, i) => ({ v: i + 1, t: m.slice(0, 3), nome: m }))} ativas={t.meses} escolher={(v) => alterar((x) => { x.meses = x.meses.includes(v) ? x.meses.filter((y) => y !== v) : [...x.meses, v].sort((a, b) => a - b) })} /></Grupo>
        </>
      ) : <Campo rotulo="Data"><input type="date" value={t.data} onChange={(ev) => { const v = ev.target.value; if (v) alterar((x) => { x.data = v }, 'data') }} /></Campo>}
    </Janela>
  )
}
