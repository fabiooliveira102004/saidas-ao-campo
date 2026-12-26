import { useState } from 'react'
import { corDoCargo, escolhivel } from '../dados/cargos'
import { mudar, useEstado } from '../dados/loja'
import { DA_EQUIPA, podeFazer, sexoDe } from '../dados/papeis'
import { cargosDosPostos, porPostos, postosDoCargo } from '../dados/postos'
import type { Pessoa } from '../dados/tipos'
import { Janela } from '../ui/base'
import { EtiquetasCargos, TocarEmQuem } from './DarCargos'

/** Quem pode ficar no som, no palco, nos microfones e à porta. São cargos como os outros, por isso também se veem na ficha. */
export function Equipa({ fechar }: { fechar: () => void }) {
  const e = useEstado(), [qual, setQual] = useState(DA_EQUIPA[0])
  const cargos = cargosDosPostos(e.cargos), cargo = cargos.find((c) => c.id === qual)!
  const faz = (p: Pessoa, id: string) => postosDoCargo(id).some((v) => podeFazer(p, v)), quantos = (id: string) => e.pessoas.filter((p) => escolhivel(p) && faz(p, id)).length
  return (
    <Janela larga titulo="Som, vídeo e indicadores" sub="Escolhe o posto e toca em quem o pode fazer. A app só propõe quem estiver marcado." fechar={fechar}>
      <div className="opcoes miudas" role="group" aria-label="Posto">{cargos.map((c) => <button type="button" key={c.id} data-cor={corDoCargo(c)} aria-pressed={c.id === qual} onClick={() => setQual(c.id)}>{c.nome}{quantos(c.id) > 0 && <small>{quantos(c.id)}</small>}</button>)}</div>
      <TocarEmQuem key={qual} titulo={cargo.nome} cor={corDoCargo(cargo)} so={(p) => escolhivel(p) && sexoDe(p) !== 'm'} tem={(p) => faz(p, qual)} tocar={(id) => mudar((x) => porPostos(x, id, postosDoCargo(qual), !faz(x.pessoas.find((p) => p.id === id)!, qual)))} info={(p) => <EtiquetasCargos pessoa={p} sem={qual} />} />
    </Janela>
  )
}
