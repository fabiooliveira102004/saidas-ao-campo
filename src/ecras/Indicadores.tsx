import { useState } from 'react'
import { novoId, paraIso } from '../dados/calendario'
import { mudar, useEstado } from '../dados/loja'
import { porIndicadores, sitiosDosIndicadores } from '../dados/reunioes'
import { Botao, BotaoIcone, dizer, Janela } from '../ui/base'

/** Um lugar por cada sítio onde fica um indicador. Guarda-se ao fechar, para as reuniões não mudarem a meio de uma palavra. */
export function SitiosDosIndicadores({ fechar }: { fechar: () => void }) {
  const e = useEstado(), [antes] = useState(() => sitiosDosIndicadores(e)), [l, setL] = useState(() => antes.map(({ id, nome }) => ({ id, nome })))
  const guardar = () => {
    const agora = l.filter((x) => x.nome.trim())
    if (agora.length && (agora.length !== antes.length || agora.some((x, i) => x.id !== antes[i].id || x.nome.trim() !== antes[i].nome))) {
      mudar((x) => porIndicadores(x, antes, agora, paraIso(new Date())))
      dizer('As reuniões que ainda não publicaste já estão assim.', true)
    }
    return true
  }
  return (
    <Janela titulo="Onde ficam os indicadores" sub="Um lugar por cada sítio. Vale para as reuniões que ainda não publicaste e para as que fizeres a seguir." fechar={fechar} antes={guardar}>
      <div className="sitios-indicadores">
        {l.map((x, i) => (
          <div className="linha-campo" key={x.id}>
            <input type="text" maxLength={60} autoFocus={!x.nome} value={x.nome} placeholder="Por exemplo, Rés-do-chão" aria-label={`Sítio ${i + 1}`} onChange={(ev) => setL(l.map((y) => (y.id === x.id ? { ...y, nome: ev.target.value } : y)))} />
            {l.length > 1 && <BotaoIcone icone="fechar" rotulo={`Tirar ${x.nome || `o sítio ${i + 1}`}`} onClick={() => setL(l.filter((y) => y.id !== x.id))} />}
          </div>
        ))}
        {l.length < 10 && <Botao tipo="leve" icone="mais" onClick={() => setL([...l, { id: novoId(), nome: '' }])}>Juntar sítio</Botao>}
      </div>
    </Janela>
  )
}
