import { useState } from 'react'
import { useEstado } from '../dados/loja'
import { DA_CONGREGACAO, eIrmao, haDirigente, podeFazer, porFaz, sexoDe } from '../dados/papeis'
import type { Pessoa } from '../dados/tipos'
import { Grupo, Secao } from '../ui/base'
import { SEXOS } from './IrmaosIrmas'
import { nomeDoPapel } from './Limites'

/** Na ficha. Irmão ou irmã, e as partes que faz. O cargo já diz quase tudo, aqui só se muda o que for diferente. */
export function NasReunioes({ pessoa, alterar }: { pessoa: Pessoa; alterar: (f: (p: Pessoa) => void) => void }) {
  const e = useEstado(), [ver, setVer] = useState(false), dirigente = haDirigente(e.pessoas), sexo = sexoDe(pessoa), nomeado = eIrmao(pessoa) && pessoa.sexo !== 'h'
  const faz = DA_CONGREGACAO.filter((p) => podeFazer(pessoa, p.v, dirigente))
  return (
    <>
      {!nomeado && <Grupo rotulo="Irmão ou irmã"><div className="opcoes" role="group" aria-label="Irmão ou irmã">{SEXOS.map((s) => <button type="button" key={s.v} aria-pressed={sexo === s.v} onClick={() => alterar((p) => { if (p.sexo === s.v) delete p.sexo; else p.sexo = s.v })}>{s.t}</button>)}</div></Grupo>}
      <Secao titulo="Nas reuniões" resumo={!sexo ? 'Falta dizer se é irmão ou irmã' : faz.length === DA_CONGREGACAO.length ? 'Faz tudo' : `${faz.length} ${faz.length === 1 ? 'parte' : 'partes'} que pode fazer`} aberta={ver} alternar={() => setVer(!ver)}>
        <p className="nada">Vem do cargo. Toca para mudar só nesta pessoa.</p>
        <div className="opcoes miudas">{DA_CONGREGACAO.map((p) => { const sim = podeFazer(pessoa, p.v, dirigente); return <button type="button" key={p.v} aria-pressed={sim} onClick={() => alterar((q) => porFaz(q, p.v, !sim, dirigente))}>{nomeDoPapel(p.v)}</button> })}</div>
      </Secao>
    </>
  )
}
