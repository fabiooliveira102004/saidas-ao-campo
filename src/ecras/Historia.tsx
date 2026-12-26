import { useMemo, useState } from 'react'
import { deIso, DIAS, maiuscula, MESES, numeroDia, paraIso } from '../dados/calendario'
import { historiaDe, type ComoFicou, type Passo } from '../dados/historia'
import { useEstado } from '../dados/loja'
import { situacaoTerritorio } from '../dados/servico'
import type { Pessoa } from '../dados/tipos'
import { Botao, Secao } from '../ui/base'

const COMO: Record<ComoFicou, string> = { aceitou: 'Aceitou', recusou: 'Não pode', espera: 'Por responder', rascunho: 'Por publicar', faltou: 'Não foi' }
const PRIMEIRAS = 6
const quando = (iso: string) => `${maiuscula(DIAS[deIso(iso).getDay()])}, ${numeroDia(iso)} de ${MESES[deIso(iso).getMonth()]}${iso.slice(0, 4) === paraIso(new Date()).slice(0, 4) ? '' : ` de ${iso.slice(0, 4)}`}`

function Lista({ titulo, l }: { titulo: string; l: Passo[] }) {
  const [todas, setTodas] = useState(false)
  return l.length ? (
    <section>
      <h3>{titulo}</h3>
      <ul className="historico">{(todas ? l : l.slice(0, PRIMEIRAS)).map((x) => <li key={x.k}><span><strong>{x.texto}</strong><small>{[quando(x.data), x.sub].filter(Boolean).join(', ')}</small></span>{x.como && <em data-como={x.como}>{COMO[x.como]}</em>}</li>)}</ul>
      {!todas && l.length > PRIMEIRAS && <Botao tipo="leve" onClick={() => setTodas(true)}>Ver mais {l.length - PRIMEIRAS}</Botao>}
    </section>
  ) : null
}

/** O que esta pessoa tem marcado e o que já fez, de tudo o que se faz na app. Lê-se dos programas e por isso não se muda aqui. */
export function Historia({ pessoa }: { pessoa: Pessoa }) {
  const e = useEstado(), hoje = paraIso(new Date()), [aberta, setAberta] = useState(false)
  const { vem, foi } = useMemo(() => historiaDe(e, pessoa, hoje), [e, pessoa, hoje])
  const tem = e.territorios.filter((t) => situacaoTerritorio(t).entrega?.quem.d === pessoa.id)
  if (!vem.length && !foi.length && !tem.length) return null
  const feitas = foi.filter((x) => x.como !== 'faltou').length
  const resumo = [vem.length && (vem.length === 1 ? '1 marcada' : `${vem.length} marcadas`), feitas && (feitas === 1 ? '1 já feita' : `${feitas} já feitas`), tem.length && (tem.length === 1 ? '1 território' : `${tem.length} territórios`)].filter(Boolean).join(', ')
  return (
    <Secao icone="designacao" titulo="O que tem marcado e já fez" resumo={resumo} aberta={aberta} alternar={() => setAberta(!aberta)}>
      <div className="historia">
        <Lista titulo="Marcadas" l={vem} />
        <Lista titulo="Já feitas" l={foi} />
        {tem.length > 0 && <section><h3>{tem.length === 1 ? 'Território que tem' : 'Territórios que tem'}</h3><ul className="historico">{tem.map((t) => <li key={t.id}><span><strong>{[t.numero, t.nome].filter(Boolean).join(', ')}</strong><small>Desde {quando(situacaoTerritorio(t).entrega!.saiu).toLocaleLowerCase('pt')}</small></span></li>)}</ul></section>}
      </div>
    </Secao>
  )
}
