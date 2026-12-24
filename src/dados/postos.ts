import { alternarCargo, cargosPadrao, terCargo } from './cargos'
import { DA_EQUIPA, PAPEIS, papelDe, podeFazer, porFaz } from './papeis'
import type { Cargo, Estado } from './tipos'

/** Áudio, vídeo, palco, microfones e indicador. Cada pessoa pode fazer um, vários ou nenhum. */
export const POSTOS = PAPEIS.filter((p) => p.cargo)
export const postosDoCargo = (cargo: string) => POSTOS.filter((p) => p.cargo === cargo).map((p) => p.v)

/** Os cargos dos postos, mesmo os que esta congregação ainda não tem na lista. Só lá entram quando alguém fica com eles. */
export const cargosDosPostos = (cargos: Cargo[]): Cargo[] => { const padrao = cargosPadrao(); return DA_EQUIPA.map((id) => cargos.find((c) => c.id === id) ?? padrao.find((c) => c.id === id)!) }
export const comPostos = (cargos: Cargo[]) => [...cargos, ...cargosDosPostos(cargos).filter((c) => !cargos.includes(c))]

/**
 * Diz se uma pessoa faz estes postos. O cargo e a ficha contam a mesma história. O áudio e o vídeo são do mesmo cargo, e quem
 * faz só um deles fica com o cargo e com o outro desligado na ficha.
 */
export function porPostos(e: Estado, pessoa: string, papeis: string[], sim: boolean) {
  const p = e.pessoas.find((x) => x.id === pessoa)
  if (!p) return
  for (const cargo of new Set(papeis.map((v) => papelDe(v).cargo!))) {
    const fica = postosDoCargo(cargo).map((v) => [v, papeis.includes(v) ? sim : podeFazer(p, v)] as const)
    if (fica.some(([, s]) => s) !== p.cargos.includes(cargo)) alternarCargo(p, terCargo(e, cargo), e.cargos)
    for (const [v, s] of fica) porFaz(p, v, s)
  }
}
