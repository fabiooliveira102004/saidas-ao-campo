import { useRef, useState } from 'react'
import { DIAS, maiuscula, paraIso } from '../dados/calendario'
import { REUNIOES, reunioesEntre } from '../dados/horario'
import { useEstado } from '../dados/loja'
import { porReuniao, sexoDe, type Papel } from '../dados/papeis'
import type { Pessoa } from '../dados/tipos'
import { Botao } from '../ui/base'
import { Icone } from '../ui/Icone'

/** As partes como estão no programa, cada reunião no seu bloco e pela ordem em que acontecem. Uma lista corrida não dizia de que reunião era cada uma. */
export function PartesPorReuniao({ pessoa, partes, tem, tocar, nao, nota }: { pessoa: Pessoa; partes: Papel[]; tem: (v: string) => boolean; tocar: (v: string) => void; /** O que se marca é o que a pessoa não faz. */ nao?: boolean; /** Uma palavra ao lado da parte. */ nota?: (v: string) => string | undefined }) {
  const e = useEstado(), hoje = paraIso(new Date()), [todas, setTodas] = useState(false)
  // Uma irmã só entra nas demonstrações. As outras ficam a um toque, e o que já se marcou nunca se esconde.
  const vistas = useRef(new Set<string>())
  partes.forEach((p) => { if (tem(p.v)) vistas.current.add(p.v) })
  const mostra = todas || sexoDe(pessoa) !== 'm' ? partes : partes.filter((p) => p.quem === 'irmas' || vistas.current.has(p.v))
  const quando = (tipo: 'meio' | 'fim') => { const r = reunioesEntre(e, tipo, hoje, hoje)[0] ?? reunioesEntre(e, tipo, hoje)[0]; return r && `${maiuscula(DIAS[r.dia])}, às ${r.hora}` }
  return (
    <div className={`por-reuniao ${nao ? 'nao-faz' : ''}`}>
      {porReuniao(mostra).map((b) => {
        const n = b.seccoes.reduce((k, s) => k + s.partes.filter((p) => tem(p.v)).length, 0), de = b.seccoes.reduce((k, s) => k + s.partes.length, 0), t = REUNIOES.find((r) => r.v === b.de)
        return (
          <section key={b.de} aria-label={t?.t ?? 'Nas duas reuniões'}>
            <div className="cabeca-bloco"><span><strong>{t?.t ?? 'Nas duas reuniões'}</strong><small>{b.de === 'ambas' ? 'O que se repete em cada uma' : quando(b.de)}</small></span><i className={n ? 'tem' : ''}>{nao ? (n ? `Não faz ${n}` : 'Faz todas') : `${n} de ${de}`}</i></div>
            {b.seccoes.map((s) => (
              <div key={s.v} data-seccao={s.v}>
                {s.t && <h4>{s.t}</h4>}
                <ul>{s.partes.map((p) => <li key={p.v}><button type="button" className="linha-cargo" aria-pressed={tem(p.v)} aria-label={`${p.t}, ${t?.curto.toLocaleLowerCase('pt') ?? 'nas duas reuniões'}`} onClick={() => tocar(p.v)}><span className="marca-cargo"><Icone n={nao ? 'fechar' : 'certo'} t={18} /></span><span>{p.t}</span>{nota?.(p.v) && <small>{nota(p.v)}</small>}</button></li>)}</ul>
              </div>
            ))}
          </section>
        )
      })}
      {mostra.length < partes.length && <Botao tipo="leve" icone="mais" onClick={() => setTodas(true)}>Ver também as partes dos irmãos</Botao>}
    </div>
  )
}
