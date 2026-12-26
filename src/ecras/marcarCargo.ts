import { cargosDe, deSempre, eInativo, INATIVO } from '../dados/cargos'
import { juntarPalavras } from '../dados/calendario'
import { trocarCargo } from '../dados/grupos'
import { estadoAtual, mudar } from '../dados/loja'
import { entra, participacoes } from '../dados/participa'
import type { Cargo } from '../dados/tipos'
import { dizer } from '../ui/base'

/** Dá ou tira um cargo. Quem fica inativo perde os outros, e isso diz-se logo, com um toque para voltar atrás. */
export function marcarCargo(pessoa: string, cargo: Cargo) {
  const e = estadoAtual(), p = e.pessoas.find((x) => x.id === pessoa)
  if (!p) return
  const tinha = cargo.id === INATIVO && !eInativo(p) ? [...cargosDe(p, e.cargos).filter((c) => !deSempre(c.id)), ...participacoes(e).filter((x) => entra(p, x.id))].map((x) => x.nome) : []
  mudar((x) => trocarCargo(x, pessoa, cargo))
  if (tinha.length) dizer(`${p.nome} já não tem ${juntarPalavras(tinha)}.`, true)
}
