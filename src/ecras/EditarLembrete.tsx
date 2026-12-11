import { useState } from 'react'
import { MESES, novoId, paraIso, somarDias } from '../dados/calendario'
import { mudar, useEstado } from '../dados/loja'
import { cargosDe, ordenarCargos } from '../dados/cargos'
import { useNuvem } from '../dados/nuvem'
import { DO_SERVICO, DOS_TERRITORIOS, donoDaTarefa, donoDoCargo } from '../dados/responsavel'
import { mudarDia } from '../dados/servico'
import type { Tarefa } from '../dados/tipos'
import { Botao, Campo, CampoData, dizer, Grupo, Janela, Opcoes } from '../ui/base'

/** Ajudam a começar quando se cria um lembrete. Escolher uma só enche os campos. */
const IDEIAS: { titulo: string; cargo: string; dia?: number; meses?: number[]; daqui?: number }[] = [
  { titulo: 'Combinar a visita do mês a um grupo', cargo: DO_SERVICO, dia: 1 },
  { titulo: 'Falar com quem tem territórios parados', cargo: DOS_TERRITORIOS, dia: 20 },
  { titulo: 'Perguntar quem vai estar fora no mês seguinte', cargo: DO_SERVICO, dia: 15 },
  { titulo: 'Preparar a campanha da Celebração', cargo: DO_SERVICO, dia: 1, meses: [2] },
  { titulo: 'Ver quem quer ser pioneiro auxiliar', cargo: DO_SERVICO, dia: 5, meses: [2, 3] },
  { titulo: 'Preparar a visita do superintendente de circuito', cargo: DO_SERVICO, daqui: 30 },
]

export function eliminarLembrete(id: string) {
  mudar((x) => { x.tarefas = x.tarefas.filter((t) => t.id !== id) })
  dizer('Lembrete eliminado.', true)
}

/** Sem `id` é um novo, e só fica guardado quando se toca em Criar. */
export function EditarLembrete({ id, fechar }: { id?: string; fechar: () => void }) {
  const e = useEstado(), hoje = paraIso(new Date()), eu = useNuvem().sessao?.eu?.pessoa
  const [novo, setNovo] = useState<Tarefa>(() => ({ id: novoId(), titulo: '', dia: Number(hoje.slice(8)), meses: [], feitas: [], ...(eu && { quem: { d: eu } }) }))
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
          <div className="atalhos">{ideias.map((i) => <button type="button" key={i.titulo} onClick={() => alterar((x) => { x.titulo = i.titulo; x.meses = i.meses ?? []; if (donoDoCargo(e, i.cargo)) { x.cargo = i.cargo; delete x.quem } if (i.daqui) { x.data = somarDias(hoje, i.daqui); delete x.dia } else mudarDia(x, i.dia!, hoje) })}>{i.titulo}</button>)}</div>
        </Grupo>
      )}
      <QuemTrata t={t} alterar={alterar} />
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

/** Uma responsabilidade ou uma pessoa. Só aparecem as que alguém tem e quem costuma ajudar, para a lista ser curta. */
function QuemTrata({ t, alterar }: { t: Tarefa; alterar: (f: (t: Tarefa) => void) => void }) {
  const e = useEstado(), eu = useNuvem().sessao?.eu?.pessoa, dono = donoDaTarefa(e, t)
  const funcoes = ordenarCargos(e.cargos).filter((c) => c.tipo === 'funcao' && !['superintendente-grupo', 'ajudante-grupo'].includes(c.id) && (donoDoCargo(e, c.id) || t.cargo === c.id))
  const gente = e.pessoas.filter((p) => p.id === eu || p.id === t.quem?.d || cargosDe(p, e.cargos).some((c) => c.tipo !== 'situacao')).sort((a, b) => a.nome.localeCompare(b.nome, 'pt'))
  const valor = t.quem?.d ? `p ${t.quem.d}` : t.quem?.t ? 'texto' : t.cargo ? `c ${t.cargo}` : ''
  return (
    <Campo rotulo="Quem trata" ajuda={!dono ? 'Aparece no Início de quem organiza o serviço.' : dono.cargo ? 'Aparece no Início dessa pessoa. Se a responsabilidade mudar de mãos, o lembrete vai atrás.' : 'Aparece no Início dessa pessoa.'}>
      <select value={valor} onChange={(ev) => { const v = ev.target.value; alterar((x) => { delete x.cargo; delete x.quem; if (v.startsWith('c ')) x.cargo = v.slice(2); else if (v.startsWith('p ')) x.quem = { d: v.slice(2) } }) }}>
        <option value="">Ninguém em especial</option>
        {t.quem?.t && <option value="texto">{t.quem.t}</option>}
        {funcoes.length > 0 && <optgroup label="Quem tiver esta responsabilidade">{funcoes.map((c) => <option key={c.id} value={`c ${c.id}`}>{c.nome}{donoDoCargo(e, c.id) ? `, ${donoDoCargo(e, c.id)!.nome}` : ''}</option>)}</optgroup>}
        {gente.length > 0 && <optgroup label="Uma pessoa certa">{gente.map((p) => <option key={p.id} value={`p ${p.id}`}>{p.nome}</option>)}</optgroup>}
      </select>
    </Campo>
  )
}
