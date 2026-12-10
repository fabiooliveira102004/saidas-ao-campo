import { useState } from 'react'
import { MESES, novoId, paraIso, somarDias } from '../dados/calendario'
import { mudar, useEstado } from '../dados/loja'
import { mudarDia } from '../dados/servico'
import type { Tarefa } from '../dados/tipos'
import { Botao, Campo, CampoData, dizer, Grupo, Janela, Opcoes } from '../ui/base'

/** Ajudam a começar quando se cria um lembrete. Escolher uma só enche os campos. */
const IDEIAS: { titulo: string; dia?: number; meses?: number[]; daqui?: number }[] = [
  { titulo: 'Combinar a visita do mês a um grupo', dia: 1 },
  { titulo: 'Falar com quem tem territórios parados', dia: 20 },
  { titulo: 'Perguntar quem vai estar fora no mês seguinte', dia: 15 },
  { titulo: 'Preparar a campanha da Celebração', dia: 1, meses: [2] },
  { titulo: 'Ver quem quer ser pioneiro auxiliar', dia: 5, meses: [2, 3] },
  { titulo: 'Preparar a visita do superintendente de circuito', daqui: 30 },
]

export function eliminarLembrete(id: string) {
  mudar((x) => { x.tarefas = x.tarefas.filter((t) => t.id !== id) })
  dizer('Lembrete eliminado.', true)
}

/** Sem `id` é um novo, e só fica guardado quando se toca em Criar. */
export function EditarLembrete({ id, fechar }: { id?: string; fechar: () => void }) {
  const e = useEstado(), hoje = paraIso(new Date())
  const [novo, setNovo] = useState<Tarefa>(() => ({ id: novoId(), titulo: '', dia: Number(hoje.slice(8)), meses: [], feitas: [] }))
  const t = id ? e.tarefas.find((x) => x.id === id) : novo
  if (!t) return null
  const alterar = (f: (t: Tarefa) => void, fusao = '') => {
    if (!id) { const c = structuredClone(novo); f(c); setNovo(c); return }
    mudar((x) => f(x.tarefas.find((y) => y.id === id)!), fusao && id + fusao)
  }
  const criar = () => { if (!novo.titulo.trim()) return; mudar((x) => { x.tarefas.push({ ...novo, titulo: novo.titulo.trim() }) }); dizer('Lembrete criado.', true); fechar() }
  const ideias = id || t.titulo ? [] : IDEIAS.filter((i) => !e.tarefas.some((x) => x.titulo === i.titulo))
  return (
    <Janela
      titulo={id ? 'Lembrete' : 'Novo lembrete'} fechar={fechar} fim={id ? undefined : null}
      antes={() => { if (id && !t.titulo.trim()) alterar((x) => { x.titulo = 'Sem nome' }, 'titulo'); return true }}
      rodape={id ? <Botao tipo="perigo" icone="lixo" onClick={() => { fechar(); eliminarLembrete(id) }}>Eliminar</Botao> : <Botao tipo="forte" disabled={!t.titulo.trim()} onClick={criar}>Criar lembrete</Botao>}
    >
      <Campo rotulo="O que é"><input type="text" autoFocus={!id} maxLength={200} value={t.titulo} placeholder="Por exemplo, pedir os convites" onKeyDown={(ev) => { if (ev.key === 'Enter' && !id) criar() }} onChange={(ev) => alterar((x) => { x.titulo = ev.target.value }, 'titulo')} /></Campo>
      {ideias.length > 0 && (
        <Grupo rotulo="Ou começa por uma ideia">
          <div className="atalhos">{ideias.map((i) => <button type="button" key={i.titulo} onClick={() => alterar((x) => { x.titulo = i.titulo; x.meses = i.meses ?? []; if (i.daqui) { x.data = somarDias(hoje, i.daqui); delete x.dia } else mudarDia(x, i.dia!, hoje) })}>{i.titulo}</button>)}</div>
        </Grupo>
      )}
      <Grupo rotulo="Quando"><Opcoes rotulo="Quando" opcoes={[{ v: 'mes', t: 'Repete-se' }, { v: 'data', t: 'Só uma vez' }]} ativas={[t.data ? 'data' : 'mes']} escolher={(v) => alterar((x) => { if (v === 'data') { x.data ??= hoje; delete x.dia; delete x.desde } else if (x.data) mudarDia(x, Number(x.data.slice(8)), hoje) })} /></Grupo>
      {t.data ? <CampoData classe="campo" rotulo="Data" valor={t.data} mudar={(v) => { if (v) alterar((x) => { x.data = v }) }} /> : (
        <>
          <Campo rotulo="Dia do mês" ajuda={(t.dia ?? 1) > 28 ? 'Nos meses mais curtos fica no último dia.' : undefined}>
            <select value={t.dia ?? 1} onChange={(ev) => { const v = Number(ev.target.value); alterar((x) => mudarDia(x, v, hoje)) }}>{Array.from({ length: 31 }, (_, i) => <option key={i} value={i + 1}>Dia {i + 1}</option>)}</select>
          </Campo>
          <Grupo rotulo="Meses" ajuda="Sem nada escolhido repete-se todos os meses."><Opcoes rotulo="Meses" opcoes={MESES.map((m, i) => ({ v: i + 1, t: m.slice(0, 3), nome: m }))} ativas={t.meses} escolher={(v) => alterar((x) => { x.meses = x.meses.includes(v) ? x.meses.filter((y) => y !== v) : [...x.meses, v].sort((a, b) => a - b) })} /></Grupo>
        </>
      )}
    </Janela>
  )
}
