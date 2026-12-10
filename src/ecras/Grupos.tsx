import { useState } from 'react'
import { deIso, DIAS, diasEntre, maiuscula, MESES, novoId, paraIso } from '../dados/calendario'
import { mudar, useEstado } from '../dados/loja'
import { dataParaVisita, grupoSeguinte, proximaVisita, ultimaVisita } from '../dados/servico'
import type { Grupo } from '../dados/tipos'
import { usePode } from '../rotas'
import { Botao, BotaoIcone, Campo, dizer, Grupo as Caixa, Interruptor, Janela } from '../ui/base'
import { Icone } from '../ui/Icone'
import { EscolherPessoa } from './EscolherPessoa'

export const dataLonga = (iso: string) => { const d = deIso(iso); return `${DIAS[d.getDay()]}, ${d.getDate()} de ${MESES[d.getMonth()]}` }
const ha = (iso: string) => { const n = diasEntre(iso, paraIso(new Date())); return n < 14 ? 'há poucos dias' : n < 60 ? `há ${Math.round(n / 7)} semanas` : `há ${Math.round(n / 30.4)} meses` }

export function Grupos() {
  const e = useEstado()
  const hoje = paraIso(new Date())
  const [aberto, setAberto] = useState<string>()
  const seguinte = grupoSeguinte(e)
  const nome = (id?: string) => e.pessoas.find((p) => p.id === id)?.nome
  const criar = () => { const id = novoId(); mudar((x) => { x.grupos.push({ id, nome: `Grupo ${x.grupos.length + 1}` }) }); setAberto(id) }
  const marcada = e.visitas.some((v) => !v.feita)
  return (
    <div className="pagina">
      <header className="cabeca-pagina com-acao">
        <div><h1>Grupos e visitas</h1><p>Quem está em cada grupo e quando foi a última visita. A app vai sugerindo o grupo que espera há mais tempo.</p></div>
        <Botao icone="mais" onClick={criar}>Juntar grupo</Botao>
      </header>
      {seguinte && !marcada && (
        <div className="sugestao">
          <div><h2>A seguir, {seguinte.nome}</h2><p>{ultimaVisita(e, seguinte.id) ? `A última visita foi ${ha(ultimaVisita(e, seguinte.id)!)}.` : 'Ainda não tem nenhuma visita registada.'}</p></div>
          <Botao tipo="forte" onClick={() => { const data = dataParaVisita(e, hoje.slice(0, 7)); mudar((x) => { x.visitas.push({ id: novoId(), grupo: seguinte.id, data, feita: false }) }); dizer(`Marcada para ${dataLonga(data)}.`, true) }}>Marcar {dataLonga(dataParaVisita(e, hoje.slice(0, 7)))}</Botao>
        </div>
      )}
      {e.grupos.length ? (
        <ul className="lista">
          {[...e.grupos].sort((a, b) => a.nome.localeCompare(b.nome, 'pt', { numeric: true })).map((g) => {
            const p = proximaVisita(e, g.id), u = ultimaVisita(e, g.id), n = e.pessoas.filter((x) => x.grupo === g.id).length
            return (
              <li key={g.id}>
                <button type="button" onClick={() => setAberto(g.id)}>
                  <span><strong>{g.nome || 'Sem nome'}</strong><small>{[nome(g.responsavel), nome(g.ajudante)].filter(Boolean).join(' e ') || 'Sem responsável'}{n ? `, ${n === 1 ? '1 pessoa' : `${n} pessoas`}` : ''}</small></span>
                  <small className={p && p.data < hoje ? 'fora' : ''}>{p ? (p.data < hoje ? 'Visita por confirmar' : `Visita ${dataLonga(p.data)}`) : u ? `Visitado ${ha(u)}` : 'Sem visitas'}</small>
                  <Icone n="direita" t={18} />
                </button>
                {p && p.data <= hoje && <Botao icone="certo" onClick={() => { mudar((x) => { x.visitas.find((v) => v.id === p.id)!.feita = true }); dizer('Visita feita.', true) }}>Foi feita</Botao>}
              </li>
            )
          })}
        </ul>
      ) : <p className="nada grande">Ainda não há grupos. Junta o primeiro e escolhe quem está nele.</p>}
      {aberto && <EditarGrupo id={aberto} fechar={() => setAberto(undefined)} />}
    </div>
  )
}

function EditarGrupo({ id, fechar }: { id: string; fechar: () => void }) {
  const e = useEstado()
  const podePessoas = usePode('pessoas')
  const [escolher, setEscolher] = useState<'responsavel' | 'ajudante' | 'membros'>()
  const g = e.grupos.find((x) => x.id === id)
  if (!g) return null
  const alterar = (f: (g: Grupo) => void, fusao = '') => mudar((x) => f(x.grupos.find((y) => y.id === id)!), fusao && id + fusao)
  const membros = e.pessoas.filter((p) => p.grupo === id).sort((a, b) => a.nome.localeCompare(b.nome, 'pt'))
  const visitas = e.visitas.filter((v) => v.grupo === id).sort((a, b) => b.data.localeCompare(a.data))
  const nome = (x?: string) => e.pessoas.find((p) => p.id === x)?.nome
  return (
    <Janela titulo={g.nome || 'Grupo'} fechar={fechar} rodape={<Botao tipo="perigo" icone="lixo" onClick={() => { mudar((x) => { x.grupos = x.grupos.filter((y) => y.id !== id); x.visitas = x.visitas.filter((v) => v.grupo !== id); if (podePessoas) for (const p of x.pessoas) if (p.grupo === id) delete p.grupo }); dizer('Grupo tirado.', true); fechar() }}>Tirar</Botao>}>
      <Campo rotulo="Nome"><input type="text" value={g.nome} onChange={(ev) => alterar((x) => { x.nome = ev.target.value }, 'nome')} /></Campo>
      <div className="dois">
        {(['responsavel', 'ajudante'] as const).map((k) => (
          <Caixa key={k} rotulo={k === 'responsavel' ? 'Superintendente' : 'Ajudante'}>
            <button type="button" className={`escolha ${g[k] ? '' : 'vazio'}`} onClick={() => setEscolher(k)}>{nome(g[k]) ?? 'Escolher'}</button>
          </Caixa>
        ))}
      </div>
      {podePessoas && (
        <Caixa rotulo={`Pessoas do grupo${membros.length ? `, ${membros.length}` : ''}`}>
          {membros.length > 0 && <p className="nomes-juntos">{membros.map((p) => p.nome).join(', ')}</p>}
          <Botao tipo="leve" icone="pessoas" onClick={() => setEscolher('membros')}>Escolher pessoas</Botao>
        </Caixa>
      )}
      <Caixa rotulo="Visitas">
        {visitas.map((v) => (
          <div className="visita" key={v.id}>
            <input type="date" value={v.data} aria-label="Data da visita" onChange={(ev) => { const d = ev.target.value; if (d) mudar((x) => { x.visitas.find((y) => y.id === v.id)!.data = d }, `v${v.id}`) }} />
            <Interruptor rotulo="Feita" valor={v.feita} mudar={(f) => mudar((x) => { x.visitas.find((y) => y.id === v.id)!.feita = f })} />
            <BotaoIcone icone="fechar" rotulo={`Tirar a visita de ${dataLonga(v.data)}`} onClick={() => mudar((x) => { x.visitas = x.visitas.filter((y) => y.id !== v.id) })} />
          </div>
        ))}
        <Botao tipo="leve" icone="mais" onClick={() => mudar((x) => { x.visitas.push({ id: novoId(), grupo: id, data: dataParaVisita(x, paraIso(new Date()).slice(0, 7)), feita: false }) })}>Juntar visita</Botao>
      </Caixa>
      {escolher === 'membros' && <EscolherPessoa varias titulo={`Quem está no ${g.nome}`} ativas={membros.map((p) => p.id)} fechar={() => setEscolher(undefined)}
        info={(p) => { const o = e.pessoas.find((x) => x.id === p)?.grupo; return o && o !== id ? maiuscula(e.grupos.find((x) => x.id === o)?.nome ?? '') : '' }}
        escolher={(p) => mudar((x) => { const y = x.pessoas.find((z) => z.id === p)!; y.grupo = y.grupo === id ? undefined : id })} />}
      {escolher && escolher !== 'membros' && <EscolherPessoa titulo={escolher === 'responsavel' ? 'Superintendente do grupo' : 'Ajudante do grupo'} ativas={g[escolher] ? [g[escolher]!] : []} podeCriar={podePessoas} fechar={() => setEscolher(undefined)}
        escolher={(p) => alterar((x) => { x[escolher] = x[escolher] === p ? undefined : p })} />}
    </Janela>
  )
}
