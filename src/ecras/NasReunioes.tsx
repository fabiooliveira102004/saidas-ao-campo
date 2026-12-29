import { corDoCargo } from '../dados/cargos'
import { mudar, useEstado } from '../dados/loja'
import { costumaFazer, DA_CONGREGACAO, haDirigente, podeFazer, porFaz, sexoDe } from '../dados/papeis'
import { cargosDosPostos, porPostos, POSTOS } from '../dados/postos'
import type { Pessoa } from '../dados/tipos'
import { Grupo } from '../ui/base'
import { PartesPorReuniao } from './PartesPorReuniao'

const PARTES = DA_CONGREGACAO.filter((p) => !p.equipa)

/** O que a pessoa faz nas reuniões, numa linha. */
export function resumoReunioes(pessoa: Pessoa, dirigente: boolean): string {
  const faz = PARTES.filter((p) => podeFazer(pessoa, p.v, dirigente)).length, postos = POSTOS.filter((p) => podeFazer(pessoa, p.v)).map((p) => p.t)
  if (!sexoDe(pessoa)) return 'Falta dizer se é irmão ou irmã'
  return [faz ? (faz === 1 ? '1 parte' : `${faz} partes`) : 'Nenhuma parte', ...postos].join(', ')
}

/** Na ficha. Os postos em que ajuda e as partes que faz. O cargo já diz quase tudo, aqui só se muda o que for diferente. */
export function NasReunioes({ pessoa, alterar }: { pessoa: Pessoa; alterar: (f: (p: Pessoa) => void) => void }) {
  const e = useEstado(), dirigente = haDirigente(e.pessoas), cargos = cargosDosPostos(e.cargos)
  return (
    <>
      {(sexoDe(pessoa) !== 'm' || POSTOS.some((p) => podeFazer(pessoa, p.v))) && (
        <Grupo rotulo="Som, vídeo e indicadores" ajuda="Toca em todos os que faz. A app só propõe esta pessoa para o que estiver marcado.">
          <div className="opcoes miudas" role="group" aria-label="Som, vídeo e indicadores">{POSTOS.map((p) => { const sim = podeFazer(pessoa, p.v); return <button type="button" key={p.v} data-cor={corDoCargo(cargos.find((c) => c.id === p.cargo)!)} aria-pressed={sim} onClick={() => mudar((x) => porPostos(x, pessoa.id, [p.v], !sim))}>{p.t}</button> })}</div>
        </Grupo>
      )}
      <Grupo rotulo="Partes" ajuda="Vêm do cargo. Toca para mudar só nesta pessoa.">
        <PartesPorReuniao pessoa={pessoa} partes={PARTES} cabe={(v) => costumaFazer(pessoa, v, dirigente)} tem={(v) => podeFazer(pessoa, v, dirigente)} tocar={(v) => alterar((q) => porFaz(q, v, !podeFazer(q, v, dirigente), dirigente))} nota={(v) => (pessoa.faz?.[v] === undefined ? undefined : 'Mudado aqui')} />
      </Grupo>
    </>
  )
}
