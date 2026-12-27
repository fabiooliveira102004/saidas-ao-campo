import { useMemo, useState } from 'react'
import type { OMeu } from '../dados/api'
import { deIso, DIAS, feriado, maiuscula, numeroDia, paraIso, semRepetir, somarDias } from '../dados/calendario'
import { textoNome } from '../dados/distribuir'
import { corDoGrupo } from '../dados/grupos'
import { lerEncontro } from '../dados/leitores'
import { deixaVer } from '../dados/vistas'
import { limpezaDaReuniao, limpezaDoMeu } from '../dados/limpeza'
import { novaPessoa } from '../dados/pessoas'
import { diaDaReuniao } from '../dados/recados'
import { semanaDe } from '../dados/reunioes'
import type { Dia, Encontro, Pessoa } from '../dados/tipos'
import { Botao } from '../ui/base'
import { Icone } from '../ui/Icone'
import { CabecaReuniao, ProgramaReuniao } from './ProgramaReuniao'
import { ondeComecar, SemanaEAbas } from './Reunioes'
import { manutencaoNaSemana, quemNaManutencao } from '../dados/manutencao'
import { ManutencaoNaReuniao } from './Manutencao'
import { LimpaNaReuniao } from './VerLimpeza'

/** As reuniões como o servidor as manda a quem só vê. */
export const encontrosDoMeu = (meu: OMeu): Encontro[] => (meu.encontros ?? []).flatMap((x) => lerEncontro({ ...x, publicado: { quando: '', data: x.data, hora: x.hora, local: x.local } }) ?? [])

/** O programa da semana, para quem não o faz. O próprio nome fica marcado. */
export function VerReunioes({ meu }: { meu: OMeu }) {
  const asReunioes = deixaVer(meu, 'reunioes'), asSaidas = deixaVer(meu, 'saidas')
  const l = useMemo(() => encontrosDoMeu(meu), [meu]), pessoas = useMemo(() => meu.pessoas.map((p) => novaPessoa(p.nome, { id: p.id })), [meu])
  const de = (s: string, t: string) => l.find((x) => x.semana === s && x.tipo === t)
  const [{ semana, aba: escolhida }, setOnde] = useState(() => ondeComecar((s, t) => de(s, t)?.publicado?.data)), aba = asReunioes ? escolhida : 'saidas', x = aba === 'saidas' ? undefined : de(semana, aba), q = x?.publicado
  const limpeza = useMemo(() => limpezaDoMeu(meu), [meu]), limpa = x && limpeza ? limpezaDaReuniao({ limpezas: [limpeza.l], grupos: limpeza.grupos }, x.semana, x.tipo) : undefined, manutencao = aba !== 'saidas' && limpeza ? manutencaoNaSemana({ limpezas: [limpeza.l], eventos: limpeza.eventos }, semana) : undefined, aManutencao = manutencao && <ManutencaoNaReuniao v={manutencao} quem={quemNaManutencao({ grupos: limpeza!.grupos }, manutencao)} />
  return (
    <div className="ver-reunioes">
      <SemanaEAbas semana={semana} aba={aba} mudar={(s, a) => setOnde({ semana: s, aba: a })} quando={(t) => de(semana, t)?.publicado} porPublicar so={(a) => (a === 'saidas' ? asSaidas : asReunioes)} semanas={[...new Set([semanaDe(paraIso(new Date())), ...l.map((y) => y.semana)])].map((v) => ({ v }))} />
      {aba === 'saidas' ? <SaidasDaSemana dias={meu.meses.flatMap((m) => m.dias).filter((d) => d.data >= semana && d.data <= somarDias(semana, 6))} pessoas={pessoas} concelho={meu.concelho ?? undefined} eu={meu.pessoa} />
        : x && q ? <div className="folha-reuniao" key={x.id}><p className="quando-reuniao"><strong>{maiuscula(diaDaReuniao(q.data))}</strong>{[q.hora && `às ${q.hora}`, q.local].filter(Boolean).join(', ')}</p><CabecaReuniao leitura={x.leitura} /><ProgramaReuniao x={x} nome={(v) => textoNome(v, pessoas)} eu={meu.pessoa} />{limpa && <LimpaNaReuniao nome={limpa.nome} cor={corDoGrupo({ grupos: limpeza!.grupos }, limpa.grupo!)} meu={limpa.grupo === limpeza!.meu} />}{aManutencao}</div>
          : <div className="sem-reuniao"><Icone n="reuniao" t={44} /><h2>Ainda não está publicada</h2><p>Assim que estiver, aparece aqui.</p>{aManutencao}</div>}
    </div>
  )
}

/** As saídas ao campo desta semana, com quem as dirige. */
export function SaidasDaSemana({ dias, pessoas, concelho, eu, abrir }: { dias: Dia[]; pessoas: Pessoa[]; concelho?: string; eu?: string; abrir?: () => void }) {
  const l = semRepetir([...dias].sort((a, b) => a.data.localeCompare(b.data))), hoje = paraIso(new Date())
  return (
    <div className="folha-reuniao">
      {l.length ? <ul className="saidas-semana">
        {l.map((d) => (
          <li key={d.id} className={`${d.anulado ? 'anulado' : ''} ${d.data < hoje ? 'passou' : ''}`}>
            <div className="data" aria-hidden="true">{numeroDia(d.data)}<small>{DIAS[deIso(d.data).getDay()].slice(0, 3)}</small></div>
            <div><span className="so-leitor">{diaDaReuniao(d.data)}</span>{feriado(d.data, concelho) && <small className="marca-feriado"><Icone n="estrela" t={14} />Feriado</small>}
              {d.anulado ? <p>Sem saída{d.anulado.motivo && `, ${d.anulado.motivo}`}</p> : d.saidas.map((s) => <p key={s.id}><time>{s.hora}</time><span>{s.nomes.map((n, i) => <span key={i} className={eu && n.d === eu ? 'sou-eu' : ''}><b>{textoNome(n, pessoas) || 'Por atribuir'}</b>{d.locais[i] && <small>{d.locais[i]}</small>}</span>)}</span></p>)}
            </div>
          </li>
        ))}
      </ul> : <div className="sem-reuniao"><Icone n="programa" t={44} /><h2>Sem saídas nesta semana</h2><p>{abrir ? 'O mês pode ainda não estar feito.' : 'O programa pode ainda não estar publicado.'}</p></div>}
      {abrir && <Botao tipo="leve" icone="programa" onClick={abrir}>Abrir o programa do mês</Botao>}
    </div>
  )
}
