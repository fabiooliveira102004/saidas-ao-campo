import { useMemo, useState } from 'react'
import { paraIso } from '../dados/calendario'
import { lerFicheiroTemas } from '../dados/jwpub'
import { mudar, useEstado } from '../dados/loja'
import { diaEMes, nomeDoOrador, numeroDoTema } from '../dados/oradores'
import { escrito, porExtenso, procurarTemas, trocarTemas, variosTemas, vezesDosTemas } from '../dados/temas'
import type { Tema } from '../dados/tipos'
import { Abre, avisar, Botao, BotaoIcone, Campo, CampoData, dizer, EscolherFicheiro, Janela, logo } from '../ui/base'
import { Icone } from '../ui/Icone'

const SUGESTOES = 6

const useVezes = (menos?: string) => { const e = useEstado(), hoje = paraIso(new Date()); return useMemo(() => { const m = vezesDosTemas(e, hoje, menos); return { m, diz: (n: string | undefined) => { const v = n ? m.get(n) : undefined; return v?.proxima ? `Marcado para ${diaEMes(v.proxima, hoje)}` : v?.ultima ? `Ouvido a ${diaEMes(v.ultima, hoje)}` : '' } } }, [e, hoje, menos]) }

/** Traz os temas do ficheiro da JW Library. É lido aqui no aparelho. */
export function TrazerTemas({ children }: { children: string }) {
  const [aLer, setALer] = useState(false)
  const ler = async (f: File) => {
    setALer(true)
    const l = await lerFicheiroTemas(f).catch(() => [])
    setALer(false)
    if (!l.length) { avisar('Não encontrei os temas neste ficheiro. Tem de ser o S-34, dos esboços de discursos.'); return }
    mudar((e) => trocarTemas(e, l))
    dizer(`Ficaram ${l.length} temas na app.`, true)
  }
  return <EscolherFicheiro aceita=".jwpub,.txt" icone="texto" escolher={(f) => void ler(f)}>{aLer ? 'A ler o ficheiro' : children}</EscolherFicheiro>
}

function Sugestoes({ l, semana, escolher }: { l: Tema[]; semana?: string; escolher: (t: Tema) => void }) {
  const { diz } = useVezes(semana)
  // O campo não pode perder o foco antes do toque, senão a lista fechava-se por baixo do dedo.
  return l.length ? <ul className="sugestoes-tema" onPointerDown={(ev) => ev.preventDefault()}>{l.map((t) => <li key={t.id}><button type="button" onClick={() => escolher(t)}><b>{t.id}</b><span>{t.titulo}{diz(t.id) && <small>{diz(t.id)}</small>}</span></button></li>)}</ul> : null
}

/** O tema de um discurso. Escreve-se o número ou uma palavra e toca-se no certo. */
export function CampoTema({ valor, semana, mudar: por }: { valor: string; semana: string; mudar: (v: string) => void }) {
  const e = useEstado(), [aberto, setAberto] = useState(false), l = aberto && valor.trim() && !e.temas.some((t) => escrito(t) === valor) ? procurarTemas(e, valor).slice(0, SUGESTOES) : []
  return (
    <div className="campo-tema">
      <Campo rotulo="Tema"><input type="text" value={valor} maxLength={210} autoComplete="off" placeholder={e.temas.length ? 'Escreve o número ou uma palavra' : 'Número ou título do discurso'} onFocus={() => setAberto(true)} onChange={(ev) => { setAberto(true); por(ev.target.value) }}
        onBlur={() => { setAberto(false); const v = porExtenso(e, valor); if (v !== valor) por(v) }} onKeyDown={(ev) => { if (ev.key === 'Enter' && l[0]) { ev.preventDefault(); por(escrito(numeroDoTema(valor) === l[0].id ? l[0] : (l.find((t) => t.id === numeroDoTema(valor)) ?? l[0]))) } }} /></Campo>
      <Sugestoes l={l} semana={semana} escolher={(t) => por(escrito(t))} />
    </div>
  )
}

/** Os discursos que um orador tem. Podem escrever-se vários números de uma vez. */
export function TemasDoOrador({ temas, mudar: por }: { temas: string[]; mudar: (l: string[]) => void }) {
  const e = useEstado(), { diz } = useVezes(), [novo, setNovo] = useState(''), so = /^[\d\s,;.e]+$/.test(novo), l = novo.trim() && !/[\d][\s,;]+\d/.test(novo) ? procurarTemas(e, novo).filter((t) => !temas.includes(escrito(t))).slice(0, SUGESTOES) : []
  const juntar = (x: string[]) => { por([...new Set([...temas, ...x])].sort((a, b) => Number(numeroDoTema(a) ?? 999) - Number(numeroDoTema(b) ?? 999))); setNovo('') }
  return (
    <div className="temas-orador">
      {temas.length > 0 && <ul className="os-temas">{temas.map((t) => <li key={t}><span>{t}{diz(numeroDoTema(t)) && <small>{diz(numeroDoTema(t))}</small>}</span><BotaoIcone icone="fechar" rotulo={`Tirar ${t}`} onClick={() => por(temas.filter((y) => y !== t))} /></li>)}</ul>}
      <div className="juntar-tema">
        <input type="text" value={novo} autoComplete="off" aria-label="Juntar um discurso" placeholder={e.temas.length ? 'Números ou uma palavra do título' : 'Número ou título'} onChange={(ev) => setNovo(ev.target.value)} onPaste={(ev) => { const t = ev.clipboardData.getData('text'); if (/\n/.test(t.trim())) { ev.preventDefault(); juntar(variosTemas(e, t)) } }}
          onKeyDown={(ev) => { if (ev.key !== 'Enter' || !novo.trim()) return; ev.preventDefault(); juntar(so || !l.length ? variosTemas(e, novo) : [escrito(l[0])]) }} onBlur={() => { if (so && novo.trim()) juntar(variosTemas(e, novo)) }} />
        <Botao icone="mais" disabled={!novo.trim()} onClick={() => juntar(variosTemas(e, novo))}>Juntar</Botao>
      </div>
      <Sugestoes l={l} escolher={(t) => juntar([escrito(t)])} />
      <small>Podes escrever vários números seguidos, separados por vírgulas.</small>
    </div>
  )
}

/** Todos os discursos que existem, e há quanto tempo não se ouve cada um. */
export function Temas({ fechar }: { fechar: () => void }) {
  const e = useEstado(), { m, diz } = useVezes(), [procura, setProcura] = useState(''), [ordem, setOrdem] = useState<'numero' | 'tempo'>('numero'), [aberto, setAberto] = useState<string>()
  const l = useMemo(() => { const x = procurarTemas(e, procura); return ordem === 'numero' ? x : [...x].sort((a, b) => { const q = (t: Tema) => m.get(t.id)?.proxima ?? m.get(t.id)?.ultima ?? ''; return q(a).localeCompare(q(b)) || Number(a.id) - Number(b.id) }) }, [e, procura, ordem, m])
  const ouvidos = e.temas.filter((t) => m.get(t.id)?.ultima).length
  return (
    <Janela titulo="Temas dos discursos" procurar={<input className="procura" type="search" autoCorrect="off" autoComplete="off" spellCheck={false} {...logo()} value={procura} placeholder="Número ou palavra do título" aria-label="Procurar tema" onChange={(ev) => setProcura(ev.target.value)} />} sub={`${e.temas.length} temas${ouvidos ? `, ${ouvidos} com a data em que se ouviram` : ''}`} fechar={fechar} rodape={<TrazerTemas>Trazer outra lista</TrazerTemas>}>
      <div className="opcoes vista" role="group" aria-label="Ordem"><button type="button" aria-pressed={ordem === 'numero'} onClick={() => setOrdem('numero')}>Por número</button><button type="button" aria-pressed={ordem === 'tempo'} onClick={() => setOrdem('tempo')}>Há mais tempo sem se ouvir</button></div>
      {l.length > 0 ? <ul className="todos-temas">{l.map((t) => { const quem = e.oradores.filter((o) => o.temas.some((y) => numeroDoTema(y) === t.id)), este = aberto === t.id; return (
        <li key={t.id}>
          <button type="button" aria-expanded={este} onClick={() => setAberto(este ? undefined : t.id)}><b>{t.id}</b><span>{t.titulo}<small className={m.get(t.id)?.proxima ? 'vem' : ''}>{[diz(t.id), quem.length && (quem.length === 1 ? `Tem-no ${nomeDoOrador(quem[0])}` : `${quem.length} oradores têm-no`)].filter(Boolean).join('. ')}</small></span><Icone n="baixo" t={18} /></button>
          <Abre aberto={este}>{este && <div className="um-tema">{quem.length > 1 && <p>{quem.map(nomeDoOrador).join(', ')}</p>}<CampoData rotulo="Última vez que se ouviu, se foi antes de usares a app" valor={t.feito ?? ''} limpa mudar={(v) => mudar((x) => { const y = x.temas.find((z) => z.id === t.id)!; if (v) y.feito = v; else delete y.feito }, `tema${t.id}`)} /></div>}</Abre>
        </li>
      ) })}</ul> : <p className="nada">Nenhum tema com isso.</p>}
    </Janela>
  )
}
