import type { ReactNode } from 'react'
import { papelDe, type Seccao } from '../dados/papeis'
import { CANTICOS, canticoEm, linhasDe, tituloDaParte, type Estado3 } from '../dados/reunioes'
import { vazio } from '../dados/distribuir'
import type { Designacao, Encontro, Nome } from '../dados/tipos'
import { Icone, type NomeIcone } from '../ui/Icone'

export interface Lugar { parte: string; lado: 0 | 1 }
export const oMesmo = (a: Lugar | undefined, b: Lugar | undefined) => !!a && !!b && a.parte === b.parte && a.lado === b.lado
export const DIZ: Record<Estado3, { t: string; i: NomeIcone }> = { aceitou: { t: 'Aceitou', i: 'certo' }, espera: { t: 'À espera de resposta', i: 'espera' }, recusou: { t: 'Não pode', i: 'fechar' } }
const CONTAM: Seccao[] = ['tesouros', 'ministerio', 'vida']

interface Props {
  x: Encontro
  nome: (n: Nome) => string
  /** Quem está a ver. O nome dela fica marcado. */
  eu?: string
  estado?: (p: Designacao, lado: 0 | 1) => Estado3 | undefined
  tocar?: (l: Lugar) => void
  aberto?: Lugar
  /** Quem se está a experimentar, sem mudar nada. */
  previa?: Lugar & { nome: string }
  /** Os que mudaram agora, para se ver onde. */
  piscar?: string[]
  /** Enquanto a proposta ainda está a escolher este lugar. */
  porVir?: (l: Lugar) => ReactNode | undefined
  /** Quem faz o programa toca num cântico para o escolher. */
  cantar?: (i: number) => void
  /** O cântico que se está a escolher. */
  aCantar?: number
}

/** O programa de uma reunião, com as cores e a ordem do manual. O mesmo para quem o faz e para quem só o vê. */
export function ProgramaReuniao({ x, nome, eu, estado, tocar, aberto, previa, piscar, porVir, cantar, aCantar }: Props) {
  let n = 0
  const quem = (p: Designacao, lado: 0 | 1) => {
    const v = lado ? p.com! : p.quem, l = { parte: p.id, lado }, k = `${p.id} ${lado}`, vem = porVir?.(l), aqui = oMesmo(l, previa) ? previa : undefined
    const falta = vazio(v), r = !falta && !aqui && !vem ? estado?.(p, lado) : undefined, papel = lado ? papelDe(p.papel).par : undefined
    const t = aqui?.nome ?? (falta ? 'Por escolher' : nome(v))
    const dentro = <><span className="nome">{vem ?? <span key={t}>{t}</span>}</span>{papel && <small>{papel}</small>}{r && <i className={r} title={DIZ[r].t}><Icone n={DIZ[r].i} t={16} /><span className="so-leitor">{DIZ[r].t}</span></i>}</>
    const classe = `quem-faz ${falta && !aqui && !vem ? 'vazio' : ''} ${eu && v.d === eu ? 'sou-eu' : ''} ${aqui ? 'previsto' : ''} ${piscar?.includes(k) ? 'piscou' : ''}`
    return tocar ? <button type="button" key={k} data-lugar={k} className={classe} aria-pressed={oMesmo(l, aberto)} onClick={() => tocar(l)}>{dentro}</button> : falta && lado ? null : <span key={k} className={classe}>{dentro}</span>
  }
  const cantico = (i: number) => {
    const v = canticoEm(x, i), t = CANTICOS[x.tipo][i].t, valor = <><Icone n="cantico" t={18} /><span key={v}>{v || 'Escolher'}</span></>
    return <li key={`c${i}`} className="cantico"><div className="que"><strong>{t}</strong></div>{cantar ? <button type="button" className={`quem-faz ${v ? '' : 'por-escolher'}`} aria-pressed={aCantar === i} aria-label={v ? `${t}, ${v}` : `Escolher ${t.toLocaleLowerCase('pt')}`} onClick={() => cantar(i)}><span className="nome">{valor}</span></button> : <span className="quem-faz"><span className="nome">{valor}</span></span>}</li>
  }
  return (
    <div className="o-programa" data-tipo={x.tipo}>
      {linhasDe(x, !!cantar).map((s) => (
        <section key={s.v} data-seccao={s.v}>
          {s.t && <h3>{s.t}</h3>}
          <ul>
            {s.linhas.map(({ parte: p, cantico: c }) => (p === undefined ? cantico(c!) : (
              <li key={p.id}>
                <div className="que">
                  <strong>{x.tipo === 'meio' && CONTAM.includes(s.v) && <b>{++n}</b>}{tituloDaParte(p)}</strong>
                  {(p.minutos || p.onde || p.nota) && <small>{[p.minutos && `${p.minutos} min`, p.onde, p.nota].filter(Boolean).join(', ')}</small>}
                </div>
                <div className="quens">{quem(p, 0)}{p.com && quem(p, 1)}</div>
              </li>
            )))}
          </ul>
        </section>
      ))}
    </div>
  )
}

/** A leitura da semana, por cima do programa. Os cânticos só vão aqui quando ainda não há programa para os mostrar no sítio. */
export function CabecaReuniao({ leitura, canticos = [] }: { leitura?: string; canticos?: string[] }) {
  return leitura || canticos.length ? <p className="leitura">{leitura && <strong>{leitura}</strong>}{canticos.length > 0 && <span>Cânticos {canticos.map((c, i) => <i key={i}>{c}</i>)}</span>}</p> : null
}
