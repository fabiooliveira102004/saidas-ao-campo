import { useState } from 'react'
import { corDoCargo } from '../dados/cargos'
import { mudar, useEstado } from '../dados/loja'
import { DA_CONGREGACAO, eIrmao, haDirigente, podeFazer, porFaz, sexoDe } from '../dados/papeis'
import { cargosDosPostos, porPostos, POSTOS } from '../dados/postos'
import type { Pessoa } from '../dados/tipos'
import { Grupo, Secao } from '../ui/base'
import { SEXOS } from './IrmaosIrmas'
import { nomeDoPapel } from './Limites'

const PARTES = DA_CONGREGACAO.filter((p) => !p.equipa)

/** Na ficha. Irmão ou irmã, os postos em que ajuda e as partes que faz. O cargo já diz quase tudo, aqui só se muda o que for diferente. */
export function NasReunioes({ pessoa, alterar, so }: { pessoa: Pessoa; alterar: (f: (p: Pessoa) => void) => void; /** Só se é irmão ou irmã. De quem está inativo o resto não conta. */ so?: boolean }) {
  const e = useEstado(), [ver, setVer] = useState(false), dirigente = haDirigente(e.pessoas), sexo = sexoDe(pessoa), nomeado = eIrmao(pessoa) && pessoa.sexo !== 'h'
  const faz = PARTES.filter((p) => podeFazer(pessoa, p.v, dirigente)), cargos = cargosDosPostos(e.cargos)
  return (
    <>
      {!nomeado && <Grupo rotulo="Irmão ou irmã"><div className="opcoes" role="group" aria-label="Irmão ou irmã">{SEXOS.map((s) => <button type="button" key={s.v} aria-pressed={sexo === s.v} onClick={() => alterar((p) => { if (p.sexo === s.v) delete p.sexo; else p.sexo = s.v })}>{s.t}</button>)}</div></Grupo>}
      {!so && (sexo !== 'm' || POSTOS.some((p) => podeFazer(pessoa, p.v))) && (
        <Grupo rotulo="Som, vídeo e indicadores" ajuda="Toca em todos os que faz. A app só propõe esta pessoa para o que estiver marcado.">
          <div className="opcoes miudas" role="group" aria-label="Som, vídeo e indicadores">{POSTOS.map((p) => { const sim = podeFazer(pessoa, p.v); return <button type="button" key={p.v} data-cor={corDoCargo(cargos.find((c) => c.id === p.cargo)!)} aria-pressed={sim} onClick={() => mudar((x) => porPostos(x, pessoa.id, [p.v], !sim))}>{p.t}</button> })}</div>
        </Grupo>
      )}
      {!so && <Secao titulo="Partes nas reuniões" resumo={!sexo ? 'Falta dizer se é irmão ou irmã' : faz.length === PARTES.length ? 'Faz todas' : `${faz.length} ${faz.length === 1 ? 'parte' : 'partes'} que pode fazer`} aberta={ver} alternar={() => setVer(!ver)}>
        <p className="nada">Vem do cargo. Toca para mudar só nesta pessoa.</p>
        <div className="opcoes miudas">{PARTES.map((p) => { const sim = podeFazer(pessoa, p.v, dirigente); return <button type="button" key={p.v} aria-pressed={sim} onClick={() => alterar((q) => porFaz(q, p.v, !sim, dirigente))}>{nomeDoPapel(p.v)}</button> })}</div>
      </Secao>}
    </>
  )
}
