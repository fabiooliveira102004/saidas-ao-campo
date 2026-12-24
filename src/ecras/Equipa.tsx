import { useState } from 'react'
import { cargosPadrao, corDoCargo, terCargo } from '../dados/cargos'
import { trocarCargo } from '../dados/grupos'
import { mudar, useEstado } from '../dados/loja'
import { DA_EQUIPA, sexoDe } from '../dados/papeis'
import { Janela } from '../ui/base'
import { EtiquetasCargos, TocarEmQuem } from './DarCargos'

/** Quem pode ficar no som, no palco, nos microfones e à porta. São cargos como os outros, por isso também se veem na ficha. */
export function Equipa({ fechar }: { fechar: () => void }) {
  const e = useEstado(), [qual, setQual] = useState(DA_EQUIPA[0]), padrao = cargosPadrao()
  const cargos = DA_EQUIPA.map((id) => e.cargos.find((c) => c.id === id) ?? padrao.find((c) => c.id === id)!), cargo = cargos.find((c) => c.id === qual)!
  const quantos = (id: string) => e.pessoas.filter((p) => p.ativo && p.cargos.includes(id)).length
  return (
    <Janela larga titulo="Som, vídeo e indicadores" sub="Escolhe o posto e toca em quem o pode fazer. A app só propõe quem estiver marcado." fechar={fechar}>
      <div className="opcoes miudas" role="group" aria-label="Posto">{cargos.map((c) => <button type="button" key={c.id} data-cor={corDoCargo(c)} aria-pressed={c.id === qual} onClick={() => setQual(c.id)}>{c.nome}{quantos(c.id) > 0 && <small>{quantos(c.id)}</small>}</button>)}</div>
      <TocarEmQuem key={qual} titulo={cargo.nome} cor={corDoCargo(cargo)} so={(p) => p.ativo && sexoDe(p) !== 'm'} tem={(p) => p.cargos.includes(qual)} tocar={(id) => mudar((x) => trocarCargo(x, id, terCargo(x, qual)))} info={(p) => <EtiquetasCargos pessoa={p} sem={qual} />} />
    </Janela>
  )
}
