import { useState } from 'react'
import { deIso, MESES, novoId, paraIso } from '../dados/calendario'
import { textoNome } from '../dados/distribuir'
import { mudar, useEstado } from '../dados/loja'
import { simples } from '../dados/nomes'
import { DOS_TERRITORIOS, donoDoCargo } from '../dados/responsavel'
import { livres, porNumero, situacaoTerritorio } from '../dados/servico'
import { corDaEtiqueta, etiquetasUsadas, lerLinhaDeTerritorio } from '../dados/territorios'
import type { Territorio } from '../dados/tipos'
import { usePode } from '../rotas'
import { Botao, BotaoIcone, Campo, dizer, Grupo, Janela } from '../ui/base'
import { Icone } from '../ui/Icone'
import { EscolherPessoa } from './EscolherPessoa'
import { EscolherEtiquetas, EtiquetasDoTerritorio } from './Etiquetas'

const curta = (iso: string) => { const d = deIso(iso); return `${d.getDate()} de ${MESES[d.getMonth()]}${d.getFullYear() === new Date().getFullYear() ? '' : ` de ${d.getFullYear()}`}` }
const tempo = (n: number) => (n < 1 ? 'desde hoje' : n === 1 ? 'há 1 dia' : n < 31 ? `há ${n} dias` : n < 61 ? 'há 1 mês' : `há ${Math.floor(n / 30.4)} meses`)
const FILTROS = [{ v: 'todos', t: 'Todos' }, { v: 'fora', t: 'Entregues' }, { v: 'livres', t: 'Livres' }, { v: 'parados', t: 'Parados' }] as const

export function Territorios() {
  const e = useEstado()
  const podeCriar = usePode('pessoas')
  const hoje = paraIso(new Date())
  const [filtro, setFiltro] = useState<(typeof FILTROS)[number]['v']>('todos')
  const [procura, setProcura] = useState('')
  const [entregar, setEntregar] = useState<string>()
  const [aberto, setAberto] = useState<string>()
  const [novo, setNovo] = useState(''), [etiqueta, setEtiqueta] = useState<string>()
  const p = simples(procura), etiquetas = etiquetasUsadas(e), so = etiquetas.some((x) => x.t === etiqueta) ? etiqueta : undefined, dono = donoDoCargo(e, DOS_TERRITORIOS)
  const passa = (t: Territorio, f: string) => { const s = situacaoTerritorio(t); return f === 'todos' || (f === 'fora' ? !!s.entrega : f === 'livres' ? !s.entrega : s.parado) }
  const base = filtro === 'livres' ? livres(e) : [...e.territorios].sort(porNumero)
  const lista = base.filter((t) => passa(t, filtro) && (!so || t.etiquetas?.includes(so))).filter((t) => { const s = situacaoTerritorio(t); return !p || simples(`${t.numero} ${t.nome} ${t.etiquetas?.join(' ') ?? ''} ${s.entrega ? textoNome(s.entrega.quem, e.pessoas) : ''}`).includes(p) })
  const criar = () => {
    const linhas = novo.split(/\n|;/).map((x) => x.trim()).filter(Boolean)
    if (!linhas.length) return
    mudar((x) => { for (const l of linhas) x.territorios.push({ id: novoId(), ...lerLinhaDeTerritorio(l, x.territorios.length + 1), entregas: [] }) })
    setNovo('')
    dizer(linhas.length === 1 ? 'Território junto.' : `${linhas.length} territórios juntos.`, true)
  }
  const receber = (t: Territorio) => { mudar((x) => { for (const y of x.territorios.find((z) => z.id === t.id)!.entregas) if (!y.voltou) y.voltou = hoje }); dizer(`Território ${t.numero} recebido.`, true) }
  return (
    <div className="pagina">
      <header className="cabeca-pagina"><h1>Territórios</h1><p>Quem tem cada um e desde quando. Ao fim de quatro meses com a mesma pessoa aparece como parado.{dono && ` Quem trata disto é ${dono.nome}.`}</p></header>
      <form className="juntar dupla" onSubmit={(ev) => { ev.preventDefault(); criar() }}>
        <input type="text" value={novo} placeholder="12 Rua da Escola" aria-label="Número e nome do território" onChange={(ev) => setNovo(ev.target.value)} onPaste={(ev) => { const t = ev.clipboardData.getData('text'); if (/\n/.test(t.trim())) { ev.preventDefault(); setNovo(t.trim().replace(/\r?\n/g, '; ')) } }} />
        <Botao type="submit" icone="mais" disabled={!novo.trim()}>Juntar</Botao>
        <small>Só o número e a zona. Nunca escrevas nomes nem moradas de moradores.</small>
      </form>
      {e.territorios.length > 0 ? (
        <>
          <div className="filtros">
            <div className="opcoes vista estados" role="group" aria-label="Mostrar">{FILTROS.map((f) => <button type="button" key={f.v} aria-pressed={filtro === f.v} onClick={() => setFiltro(f.v)}>{f.t}<small>{e.territorios.filter((t) => passa(t, f.v)).length}</small></button>)}</div>
            {etiquetas.length > 0 && <div className="opcoes miudas numa-linha" role="group" aria-label="Só com esta etiqueta">{etiquetas.map((x) => <button type="button" key={x.t} data-cor={corDaEtiqueta(x.t)} aria-pressed={x.t === so} onClick={() => setEtiqueta(x.t === so ? undefined : x.t)}>{x.t}<small>{x.n}</small></button>)}</div>}
            {e.territorios.length > 8 && <input type="search" autoCorrect="off" autoComplete="off" spellCheck={false} value={procura} placeholder="Procurar" aria-label="Procurar território ou pessoa" onChange={(ev) => setProcura(ev.target.value)} />}
          </div>
          <ul className="lista">
            {lista.map((t) => {
              const s = situacaoTerritorio(t)
              return (
                <li key={t.id}>
                  <button type="button" onClick={() => setAberto(t.id)}>
                    <span className="numero">{t.numero}</span>
                    <span><strong>{t.nome || 'Sem nome'}</strong><small className={s.parado ? 'fora' : ''}>{s.entrega ? `${textoNome(s.entrega.quem, e.pessoas)}, ${tempo(s.dias)}` : s.ultima ? `Livre, voltou ${tempo(s.dias)}` : 'Livre, nunca entregue'}</small><EtiquetasDoTerritorio l={t.etiquetas} /></span>
                  </button>
                  {s.entrega ? <Botao onClick={() => receber(t)}>Receber</Botao> : <Botao tipo="forte" onClick={() => setEntregar(t.id)}>Entregar</Botao>}
                </li>
              )
            })}
          </ul>
          {!lista.length && <p className="nada grande">Nenhum território aqui.</p>}
        </>
      ) : <p className="nada grande">Ainda não há territórios. Podes colar a lista do Excel, um por linha.</p>}
      {entregar && <EscolherPessoa titulo="Entregar a quem" sub={`Território ${e.territorios.find((t) => t.id === entregar)?.numero}`} ativas={[]} podeCriar={podeCriar} fechar={() => setEntregar(undefined)}
        info={(id) => { const n = e.territorios.filter((t) => situacaoTerritorio(t).entrega?.quem.d === id).length; return n ? `Já tem ${n === 1 ? '1 território' : `${n} territórios`}` : '' }}
        escolher={(id) => { mudar((x) => { x.territorios.find((t) => t.id === entregar)!.entregas.push({ id: novoId(), quem: { d: id }, saiu: hoje }) }); dizer('Território entregue.', true) }} />}
      {aberto && <EditarTerritorio key={aberto} id={aberto} fechar={() => setAberto(undefined)} />}
    </div>
  )
}

function EditarTerritorio({ id, fechar }: { id: string; fechar: () => void }) {
  const e = useEstado()
  const t = e.territorios.find((x) => x.id === id)
  if (!t) return null
  const alterar = (f: (t: Territorio) => void, fusao = '') => mudar((x) => f(x.territorios.find((y) => y.id === id)!), fusao && id + fusao)
  const entregas = [...t.entregas].sort((a, b) => b.saiu.localeCompare(a.saiu))
  return (
    <Janela titulo={`Território ${t.numero}`} sub={t.nome} fechar={fechar} rodape={<Botao tipo="perigo" icone="lixo" onClick={() => { mudar((x) => { x.territorios = x.territorios.filter((y) => y.id !== id) }); dizer('Território tirado.', true); fechar() }}>Tirar</Botao>}>
      <div className="numero-nome">
        <Campo rotulo="Número"><input type="text" maxLength={20} value={t.numero} onChange={(ev) => alterar((x) => { x.numero = ev.target.value }, 'num')} /></Campo>
        <Campo rotulo="Zona"><input type="text" maxLength={120} value={t.nome} onChange={(ev) => alterar((x) => { x.nome = ev.target.value }, 'nome')} /></Campo>
      </div>
      <EscolherEtiquetas t={t} />
      <Grupo rotulo="Entregas">
        {entregas.map((x) => {
          const mexer = (f: (y: typeof x) => void) => alterar((z) => f(z.entregas.find((y) => y.id === x.id)!), x.id)
          return (
            <div className="ausencia" key={x.id}>
              <strong>{textoNome(x.quem, e.pessoas)}</strong>
              <label>Saiu<input type="date" value={x.saiu} onChange={(ev) => { const v = ev.target.value; if (v) mexer((y) => { y.saiu = v }) }} /></label>
              <label>Voltou<input type="date" value={x.voltou ?? ''} min={x.saiu} onChange={(ev) => { const v = ev.target.value; mexer((y) => { y.voltou = v || undefined }) }} /></label>
              <BotaoIcone icone="fechar" rotulo={`Tirar a entrega de ${curta(x.saiu)}`} onClick={() => alterar((y) => { y.entregas = y.entregas.filter((z) => z.id !== x.id) })} />
            </div>
          )
        })}
        {!entregas.length && <p className="nada">Ainda não foi entregue a ninguém.</p>}
      </Grupo>
      {entregas.some((x) => x.voltou) && <p className="nada"><Icone n="historico" t={18} /> Entregue {entregas.length === 1 ? 'uma vez' : `${entregas.length} vezes`} desde {curta(entregas.at(-1)!.saiu)}.</p>}
    </Janela>
  )
}
