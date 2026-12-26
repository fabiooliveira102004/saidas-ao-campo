import { useEffect, useMemo, useRef, useState } from 'react'
import { deIso, DIAS, juntarPalavras, MESES, nomeMes, numeroDia, paraIso, somarMeses, tituloMes } from '../dados/calendario'
import { escolhivel } from '../dados/cargos'
import { dizNovo, dizSemanas, MEMORIA, ritmo, semanasDescanso, usos } from '../dados/distribuir'
import { useEstado } from '../dados/loja'
import { dirige } from '../dados/participa'
import { explicar } from '../dados/porque'
import type { Estado, Mes, Pessoa } from '../dados/tipos'
import { Botao, Grupo, Janela, Opcoes } from '../ui/base'
import { Icone } from '../ui/Icone'
import type { Lugar } from '../dados/previa'

const parados = () => matchMedia('(prefers-reduced-motion: reduce)').matches
const diaMes = (iso: string) => `${deIso(iso).getDate()} de ${MESES[deIso(iso).getMonth()]}`
const nomesDe = (e: Estado, ids: string[]) => juntarPalavras(ids.flatMap((id) => e.pessoas.find((p) => p.id === id)?.nome ?? []))
export const dizEvitados = (e: Estado, ids: string[]) => { const n = nomesDe(e, ids); return n && `${ids.length === 1 ? 'Fica' : 'Ficam'} de fora ${n}` }

/** Escolhe-se antes da proposta. Primeiro quem está a começar, porque é em quem mais se pensa, e depois os outros por ordem. */
export function QuemEvitar({ chave, valor, botao, aceitar, fechar }: { chave: string; valor: string[]; botao: string; aceitar: (l: string[], descanso: number) => void; fechar: () => void }) {
  const e = useEstado()
  const [fora, setFora] = useState(valor), [descanso, setDescanso] = useState(semanasDescanso(e))
  const gente = useMemo(() => {
    const mapa = usos(e.meses), { novos } = ritmo(e, mapa, chave), hoje = paraIso(new Date()), de = somarMeses(chave, -MEMORIA)
    const dizer = (p: Pessoa) => {
      const antes = (mapa.get(p.id) ?? []).filter((u) => u.data < `${chave}-01`), ultima = antes.at(-1)?.data, seis = antes.filter((u) => u.data >= de).length, novo = novos.get(p.id)
      if (!ultima) return 'Ainda não dirigiu'
      return [novo && dizNovo(novo), `${novo ? 'a' : 'A'} última ${ultima >= hoje ? 'é' : 'foi'} a ${diaMes(ultima)}`, !novo && `${seis} em seis meses`].filter(Boolean).join(', ')
    }
    return e.pessoas.filter((p) => escolhivel(p) && dirige(p)).sort((a, b) => Number(novos.has(b.id)) - Number(novos.has(a.id)) || a.nome.localeCompare(b.nome, 'pt')).map((p) => ({ p, razao: dizer(p) }))
  }, [e, chave])
  return (
    <Janela titulo={`Evitar em ${nomeMes(chave)}`} sub="Só conta para a proposta. À mão podes pôr quem quiseres." fechar={fechar} fim={null}
      rodape={<><Botao tipo="leve" onClick={fechar}>Cancelar</Botao><Botao tipo="forte" icone={botao === 'Guardar' ? undefined : 'distribuir'} onClick={() => { aceitar(fora, descanso); fechar() }}>{botao}</Botao></>}>
      <Grupo rotulo="Semanas de descanso entre saídas" ajuda="Cada um só volta depois deste tempo, sempre que houver outra pessoa. Vale para todos os meses.">
        <Opcoes rotulo="Descanso entre saídas" opcoes={[0, 1, 2, 3, 4].map((n) => ({ v: n, t: n ? String(n) : 'Nenhuma', nome: n ? dizSemanas(n) : 'Nenhuma' }))} ativas={[descanso]} escolher={setDescanso} />
      </Grupo>
      <h3 className="os-outros">Quem fica de fora</h3>
      <ul className="candidatos evitar">
        {gente.map(({ p, razao }) => {
          const sim = fora.includes(p.id)
          return <li key={p.id}><button type="button" aria-pressed={sim} aria-label={`Evitar ${p.nome}`} onClick={() => setFora(sim ? fora.filter((x) => x !== p.id) : [...fora, p.id])}><span className="nome">{p.nome}</span><span className="razao">{razao}</span><em>{sim ? 'Fica de fora' : 'Evitar'}</em></button></li>
        })}
      </ul>
    </Janela>
  )
}

/** A proposta explicada. O que contou para todos, quem não foi e porquê, e depois nome a nome. */
export function PorqueProposta({ chave, abrir, apontar, fechar }: { chave: string; abrir: (l: Lugar) => void; /** Mostra na folha o nome por onde se passa. */ apontar?: (l?: Lugar) => void; fechar: () => void }) {
  const e = useEstado()
  const x = useMemo(() => explicar(e, chave), [e, chave])
  return (
    <Janela titulo="Porquê estes nomes" sub={tituloMes(chave)} fechar={fechar}>
      <ul className="porque-geral">{x.geral.map((t) => <li key={t}><Icone n="certo" t={20} />{t}</li>)}</ul>
      {x.fora.length > 0 && <section className="porque"><h3>{x.fora.length === 1 ? 'Ficou de fora' : 'Ficaram de fora'}</h3><ul>{x.fora.map((f) => <li key={f.pessoa.id}><div><strong>{f.pessoa.nome}</strong><p>{f.razao}</p></div></li>)}</ul></section>}
      <section className="porque">
        <h3>Nome a nome</h3>
        <ul>
          {x.nomes.map((n) => (
            <li key={n.saidaId + n.indice} onMouseEnter={() => apontar?.({ diaId: n.diaId, saidaId: n.saidaId, indice: n.indice })} onMouseLeave={() => apontar?.(undefined)}>
              <button type="button" onClick={() => abrir({ diaId: n.diaId, saidaId: n.saidaId, indice: n.indice })} aria-label={`${n.pessoa.nome}, dia ${numeroDia(n.data)} às ${n.hora}. Mudar`}>
                <span className="quando" aria-hidden="true">{numeroDia(n.data)}<small>{DIAS[deIso(n.data).getDay()].slice(0, 3)}</small></span>
                <span><strong>{n.pessoa.nome}</strong><small>{[n.hora, n.local].filter(Boolean).join(', ')}</small><span className="razoes">{n.daApp ? <Razoes l={n.razoes} /> : 'Foi posto à mão'}</span></span>
              </button>
            </li>
          ))}
        </ul>
      </section>
    </Janela>
  )
}
export const Razoes = ({ l }: { l: string[] }) => <>{l.length ? l.map((r) => <span key={r}>{r}</span>) : <span>Era a pessoa mais indicada das que podiam</span>}</>

export interface Sorteio { /** Ainda está a ser escolhido. */ porVir: (saidaId: string, indice: number) => boolean; /** Quantos já foram, de 0 a 1. */ parte: number; /** O mês só com os nomes que já apareceram. */ mes: (m: Mes) => Mes }
const ESPERA = 550
/**
 * A proposta aparece nome a nome. Cada lugar vai passando pelas pessoas e para na escolhida. Os nomes já estão guardados
 * desde o princípio, por isso nada se perde se a pessoa sair a meio ou tocar num deles.
 */
export function useSorteio() {
  const [s, setS] = useState<{ ordem: Map<string, number>; feitos: number; fim: () => void }>()
  const acabar = useRef<() => void>(undefined)
  const ativo = !!s, n = s?.ordem.size ?? 0
  acabar.current = s && (() => { setS(undefined); s.fim() })
  useEffect(() => {
    if (!ativo) return
    const inicio = performance.now(), passo = Math.min(130, 2400 / n)
    const t = setInterval(() => {
      const feitos = Math.floor((performance.now() - inicio - ESPERA) / passo)
      if (feitos >= n) acabar.current?.()
      else setS((x) => x && (feitos > x.feitos ? { ...x, feitos } : x))
    }, 40)
    return () => clearInterval(t)
  }, [ativo, n])
  const comecar = (antes: Mes | undefined, m: Mes, fim: () => void) => {
    const tinha = new Map(antes?.dias.flatMap((d) => d.saidas.map((x) => [x.id, x.nomes] as const)))
    // Só rodam os que a app escolheu agora. Os que já lá estavam ficam quietos.
    const mudaram = m.dias.filter((d) => !d.anulado).flatMap((d) => d.saidas.flatMap((x) => x.nomes.flatMap((y, i) => (y.a && tinha.get(x.id)?.[i]?.d !== y.d ? [`${x.id} ${i}`] : []))))
    if (!mudaram.length || parados()) return fim()
    setS({ ordem: new Map(mudaram.map((k, i) => [k, i])), feitos: -1, fim })
  }
  const porVir = (saidaId: string, i: number) => { const o = s?.ordem.get(`${saidaId} ${i}`); return o !== undefined && o >= Math.max(0, s!.feitos) }
  const sorteio: Sorteio | undefined = s && { porVir, parte: Math.max(0, s.feitos) / n, mes: (m) => ({ ...m, dias: m.dias.map((d) => ({ ...d, saidas: d.saidas.map((x) => ({ ...x, nomes: x.nomes.map((y, i) => (porVir(x.id, i) ? {} : y)) })) })) }) }
  return { sorteio, comecar, saltar: () => acabar.current?.() }
}

/** Um lugar a passar pelos nomes de quem dirige. */
export function Roda({ nomes }: { nomes: string[] }) {
  const [i, setI] = useState(() => Math.floor(Math.random() * nomes.length))
  useEffect(() => { const t = setInterval(() => setI((x) => x + 1 + Math.floor(Math.random() * 3)), 90); return () => clearInterval(t) }, [])
  return <span className="roda"><span className="so-leitor">A escolher</span><span key={i} aria-hidden="true">{nomes[i % nomes.length]}</span></span>
}
