import { useState } from 'react'
import type { OMeu, OMeuGrupo } from '../dados/api'
import { anosDe } from '../dados/assistencia'
import { corNumero } from '../dados/cores'
import { Abre } from '../ui/base'
import { Icone } from '../ui/Icone'
import { TabelaAssistencia } from './Assistencia'
import { VerLimpeza } from './VerLimpeza'

const SOBRE: Record<string, string> = { saidas: 'As saídas ao campo', reunioes: 'As partes nas reuniões', territorios: 'Os territórios', publico: 'O testemunho público', publicacoes: 'As publicações', limpeza: 'A limpeza do salão' }
const pessoas = (n: number) => (n === 1 ? '1 pessoa' : `${n} pessoas`)

const Nomes = ({ l }: { l: string[] }) => <ul className="nomes-do-grupo">{l.map((n, i) => <li key={i}>{n}</li>)}</ul>
const Cuidam = ({ g }: { g: OMeuGrupo }) => (
  <dl className="cuidam">
    <div><dt>Superintendente</dt><dd>{g.superintendente ?? 'Ainda não há'}</dd></div>
    {g.ajudante && <div><dt>Ajudante</dt><dd>{g.ajudante}</dd></div>}
  </dl>
)

function OutroGrupo({ g }: { g: OMeuGrupo }) {
  const [aberto, setAberto] = useState(false)
  return (
    <li data-cor={corNumero(g.ordem)}>
      <button type="button" aria-expanded={aberto} onClick={() => setAberto(!aberto)}><span><strong>{g.nome}</strong><small>{[g.superintendente, pessoas(g.pessoas?.length ?? 0)].filter(Boolean).join(', ')}</small></span><Icone n="baixo" t={20} /></button>
      <Abre aberto={aberto}><div className="dentro-do-grupo">{g.ajudante && <p>Ajudante {g.ajudante}</p>}<Nomes l={g.pessoas ?? []} /></div></Abre>
    </li>
  )
}

/**
 * O grupo da pessoa e com quem falar. Quem cuida de um grupo vê também quem lá está, e um ancião vê os grupos todos e a
 * assistência. É o servidor que decide o que manda, aqui só se mostra o que veio.
 */
export function Congregacao({ meu }: { meu: OMeu }) {
  const g = meu.grupo, outros = (meu.grupos ?? []).filter((x) => x.ordem !== g?.ordem), falar = meu.falar ?? [], anos = anosDe(meu.assistencia ?? [])
  return (
    <div className="congregacao">
      <section>
        <h1>{g?.sou ? 'O grupo de que cuidas' : 'O teu grupo'}</h1>
        {g ? (
          <div className="cartao-grupo" data-cor={corNumero(g.ordem)}>
            <h2>{g.nome}</h2>
            <Cuidam g={g} />
            {g.pessoas && <><h3>{pessoas(g.pessoas.length)}</h3><Nomes l={g.pessoas} /></>}
          </div>
        ) : <p className="nada">Ainda não estás em nenhum grupo de serviço de campo.</p>}
      </section>
      <VerLimpeza meu={meu} />
      {falar.length > 0 && <section><h2>Com quem falar</h2><dl className="com-quem-falar">{falar.map((x) => <div key={x.sobre}><dt>{SOBRE[x.sobre] ?? x.sobre}</dt><dd>{x.nomes.join(' ou ')}</dd></div>)}</dl></section>}
      {outros.length > 0 && <section><h2>{g ? 'Os outros grupos' : 'Os grupos'}</h2><p className="nada">Vês isto por seres ancião.</p><ul className="outros-grupos">{outros.map((x) => <OutroGrupo key={x.ordem} g={x} />)}</ul></section>}
      {anos.length > 0 && <section><h2>Assistência às reuniões</h2><p className="nada">A média de cada mês. Vês isto por seres ancião.</p><TabelaAssistencia anos={anos} /></section>}
    </div>
  )
}
