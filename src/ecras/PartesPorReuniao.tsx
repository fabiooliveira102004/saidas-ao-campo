import { useRef, useState } from 'react'
import { DIAS, maiuscula, paraIso } from '../dados/calendario'
import { REUNIOES, reunioesEntre } from '../dados/horario'
import { useEstado } from '../dados/loja'
import { porReuniao, sexoDe, type Papel } from '../dados/papeis'
import type { Pessoa } from '../dados/tipos'
import { Botao } from '../ui/base'
import { Icone } from '../ui/Icone'

/**
 * As partes como estão no programa, cada reunião no seu bloco e pela ordem em que acontecem. Só aparecem as que o cargo dá a esta
 * pessoa e as que já estão marcadas. Um publicador não tem de ler as dos anciãos para dizer que não faz a leitura da Bíblia.
 */
export function PartesPorReuniao({ pessoa, partes, cabe, tem, tocar, nao, nota }: { pessoa: Pessoa; partes: Papel[]; /** Se a parte é das que esta pessoa pode ter. */ cabe: (v: string) => boolean; tem: (v: string) => boolean; tocar: (v: string) => void; /** O que se marca é o que a pessoa não faz. */ nao?: boolean; /** Uma palavra ao lado da parte. */ nota?: (v: string) => string | undefined }) {
  const e = useEstado(), hoje = paraIso(new Date()), [todas, setTodas] = useState(false)
  // Uma parte em que se tocou fica à vista até sair daqui, senão fugia debaixo do dedo ao ser desligada.
  const tocadas = useRef(new Set<string>())
  const mostra = partes.filter((p) => todas || cabe(p.v) || tem(p.v) || tocadas.current.has(p.v)), escondidas = mostra.length < partes.length
  const conta = (n: number, de: number) => (nao ? (n ? (de === 1 ? 'Não faz' : `Não faz ${n}`) : de === 1 ? 'Faz' : 'Faz todas') : todas ? `${n} de ${de}` : n ? (n === 1 ? '1 parte' : `${n} partes`) : 'Nenhuma')
  const quando = (tipo: 'meio' | 'fim') => { const r = reunioesEntre(e, tipo, hoje, hoje)[0] ?? reunioesEntre(e, tipo, hoje)[0]; return r && `${maiuscula(DIAS[r.dia])}, às ${r.hora}` }
  return (
    <div className={`por-reuniao ${nao ? 'nao-faz' : ''}`}>
      {porReuniao(mostra).map((b) => {
        const n = b.seccoes.reduce((k, s) => k + s.partes.filter((p) => tem(p.v)).length, 0), de = b.seccoes.reduce((k, s) => k + s.partes.length, 0), t = REUNIOES.find((r) => r.v === b.de)
        return (
          <section key={b.de} aria-label={t?.t ?? 'Nas duas reuniões'}>
            <div className="cabeca-bloco"><span><strong>{t?.t ?? 'Nas duas reuniões'}</strong><small>{b.de === 'ambas' ? 'O que se repete em cada uma' : quando(b.de)}</small></span><i className={n ? 'tem' : ''}>{conta(n, de)}</i></div>
            {b.seccoes.map((s) => (
              <div key={s.v} data-seccao={s.v}>
                {s.t && <h4>{s.t}</h4>}
                <ul>{s.partes.map((p) => <li key={p.v}><button type="button" className="linha-cargo" aria-pressed={tem(p.v)} aria-label={`${p.t}, ${t?.curto.toLocaleLowerCase('pt') ?? 'nas duas reuniões'}`} onClick={() => { tocadas.current.add(p.v); tocar(p.v) }}><span className="marca-cargo"><Icone n={nao ? 'fechar' : 'certo'} t={18} /></span><span>{p.t}</span>{nota?.(p.v) && <small>{nota(p.v)}</small>}</button></li>)}</ul>
              </div>
            ))}
          </section>
        )
      })}
      {!mostra.length && <p className="nada">{sexoDe(pessoa) ? 'O cargo desta pessoa não lhe dá nenhuma parte.' : 'Falta dizer na ficha se é irmão ou irmã. As partes dependem disso.'}</p>}
      {/* Para dar uma parte que o cargo não dá. Ao dizer o que não faz não é preciso, porque a app já não lha propõe. */}
      {!nao && escondidas && <Botao tipo="leve" icone="mais" onClick={() => setTodas(true)}>Ver as que o cargo não dá</Botao>}
    </div>
  )
}
