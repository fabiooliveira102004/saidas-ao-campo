import { useState } from 'react'
import { mudar, useEstado } from '../dados/loja'
import { simples } from '../dados/nomes'
import { alternarEtiqueta, corDaEtiqueta, etiquetasUsadas, IDEIAS_ETIQUETAS } from '../dados/territorios'
import type { Territorio } from '../dados/tipos'
import { Botao, Grupo } from '../ui/base'

export const EtiquetasDoTerritorio = ({ l }: { l?: string[] | null }) => (l?.length ? <span className="etiquetas">{l.map((t) => <i key={t} data-cor={corDaEtiqueta(t)}>{t}</i>)}</span> : null)

/** As que já se usam e as mais comuns ficam a um toque. Também se escreve outra. */
export function EscolherEtiquetas({ t }: { t: Territorio }) {
  const e = useEstado(), [nova, setNova] = useState('')
  const tocar = (x: string) => mudar((est) => alternarEtiqueta(est, est.territorios.find((y) => y.id === t.id)!, x))
  const usadas = etiquetasUsadas(e).map((x) => x.t), todas = [...usadas, ...IDEIAS_ETIQUETAS.filter((i) => !usadas.some((u) => simples(u) === simples(i)))]
  return (
    <Grupo rotulo="Etiquetas" ajuda="Ajudam a escolher o território certo. Quem o leva também as vê.">
      <div className="opcoes miudas" role="group" aria-label="Etiquetas">{todas.map((x) => <button type="button" key={x} data-cor={corDaEtiqueta(x)} aria-pressed={!!t.etiquetas?.includes(x)} onClick={() => tocar(x)}>{x}</button>)}</div>
      <form className="linha-campo" onSubmit={(ev) => { ev.preventDefault(); if (nova.trim() && !t.etiquetas?.some((x) => simples(x) === simples(nova))) tocar(nova); setNova('') }}>
        <input type="text" maxLength={24} value={nova} placeholder="Outra, por exemplo Prédios" aria-label="Outra etiqueta" onChange={(ev) => setNova(ev.target.value)} />
        <Botao type="submit" disabled={!nova.trim()}>Juntar</Botao>
      </form>
    </Grupo>
  )
}
