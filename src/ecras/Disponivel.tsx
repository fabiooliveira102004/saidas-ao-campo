import { useRef } from 'react'
import { DIAS, DIAS_CURTOS, juntarPalavras, maiuscula, ORDEM_DIAS, paraIso } from '../dados/calendario'
import { escolhivel } from '../dados/cargos'
import { habitosDe } from '../dados/costume'
import { noDia, PARTES, pode, porVaga, quandoPode, vagasComSaida, type Vaga } from '../dados/disponivel'
import { mudar, useEstado } from '../dados/loja'
import { entra, SAIDAS } from '../dados/participa'
import type { DiaSemana, Parte, Pessoa } from '../dados/tipos'
import { Botao, Janela } from '../ui/base'
import { Icone } from '../ui/Icone'

const UTEIS: DiaSemana[] = [1, 2, 3, 4, 5], FIM: DiaSemana[] = [0, 6], TODOS: DiaSemana[] = [0, 1, 2, 3, 4, 5, 6]
const ATALHOS: { t: string; manhas: DiaSemana[]; tardes: DiaSemana[] }[] = [
  { t: 'Sempre', manhas: TODOS, tardes: TODOS }, { t: 'Só manhãs', manhas: TODOS, tardes: [] }, { t: 'Só tardes', manhas: [], tardes: TODOS },
  { t: 'Dias úteis', manhas: UTEIS, tardes: UTEIS }, { t: 'Fim de semana', manhas: FIM, tardes: FIM },
]

/**
 * Toca-se numa casa para a ligar, ou arrasta-se por cima de várias. A primeira decide se as outras ligam ou desligam. Com o
 * dedo, só conta quando ele passa para a casa do lado, para se poder deslizar a página a partir daqui.
 */
function usePintar(ligada: (casa: string) => boolean, por: (casa: string, sim: boolean) => void) {
  const gesto = useRef<{ inicio: string; sim: boolean; feitas: Set<string> } | null>(null), arrastou = useRef(false)
  const casa = (x: EventTarget | null) => (x instanceof Element ? x.closest<HTMLElement>('[data-casa]')?.dataset.casa : undefined)
  const largar = () => { gesto.current = null }
  return {
    onPointerDown: (ev: React.PointerEvent) => { arrastou.current = false; const k = casa(ev.target); gesto.current = k && ev.button === 0 ? { inicio: k, sim: !ligada(k), feitas: new Set() } : null },
    onPointerMove: (ev: React.PointerEvent) => {
      const g = gesto.current
      if (!g) return
      if (!ev.buttons) { largar(); return }
      const x = document.elementFromPoint(ev.clientX, ev.clientY), k = x && ev.currentTarget.contains(x) ? casa(x) : undefined
      if (!k || (k === g.inicio && !g.feitas.size)) return
      arrastou.current = true
      for (const c of [g.inicio, k]) if (!g.feitas.has(c)) { g.feitas.add(c); if (ligada(c) !== g.sim) por(c, g.sim) }
    },
    onPointerUp: largar, onPointerCancel: largar,
    onClick: (ev: React.MouseEvent) => { const k = casa(ev.target); if (arrastou.current) arrastou.current = false; else if (k) por(k, !ligada(k)) },
  }
}

const paraVaga = (casa: string): Vaga => { const [dia, parte] = casa.split('|'); return { dia: Number(dia) as DiaSemana, parte: parte as Parte } }
const dizer = (v: Vaga) => `${maiuscula(DIAS[v.dia])} ${PARTES.find((p) => p.v === v.parte)!.de}`

/** Manhã e tarde de cada dia da semana, numa pessoa. */
export function GrelhaDias({ pessoa, alterar }: { pessoa: Pessoa; alterar: (f: (p: Pessoa) => void, fusao?: string) => void }) {
  const e = useEstado()
  const ha = new Set(vagasComSaida(e, paraIso(new Date())).map((v) => `${v.dia}|${v.parte}`))
  const pintar = usePintar((c) => pode(pessoa, paraVaga(c)), (c, sim) => alterar((p) => porVaga(p, paraVaga(c), sim), 'grelha'))
  const todas = (vagas: Vaga[]) => { const sim = !vagas.every((v) => pode(pessoa, v)); alterar((p) => { for (const v of vagas) porVaga(p, v, sim) }) }
  return (
    <div className="quando-pode">
      <div className="atalhos" role="group" aria-label="Escolhas rápidas">
        {ATALHOS.map((a) => {
          const certo = (['manhas', 'tardes'] as const).every((k) => a[k].length === pessoa[k].length && a[k].every((d) => pessoa[k].includes(d)))
          return <button type="button" key={a.t} aria-pressed={certo} onClick={() => alterar((p) => { p.manhas = [...a.manhas]; p.tardes = [...a.tardes] })}>{a.t}</button>
        })}
      </div>
      <div className="grelha-dias" {...pintar}>
        {ORDEM_DIAS.map((d) => <button type="button" key={d} className="dia-todo" aria-label={`${maiuscula(DIAS[d])}, o dia todo`} onClick={() => todas(PARTES.map(({ v }) => ({ dia: d, parte: v })))}>{DIAS_CURTOS[d]}</button>)}
        {PARTES.map((p) => [
          <button type="button" key={p.v} className="parte" aria-label={`Todas as ${p.v === 'manhas' ? 'manhãs' : 'tardes'}`} onClick={() => todas(ORDEM_DIAS.map((dia) => ({ dia, parte: p.v })))}>{p.t}</button>,
          ...ORDEM_DIAS.map((dia) => {
            const k = `${dia}|${p.v}`
            return <button type="button" key={k} data-casa={k} data-parte={p.v} className="casa" aria-pressed={pode(pessoa, { dia, parte: p.v })} aria-label={dizer({ dia, parte: p.v }) + (ha.has(k) ? ', costuma haver saída' : '')}><Icone n="certo" t={20} />{ha.has(k) && <i />}</button>
          }),
        ])}
      </div>
      <small>Toca ou arrasta para escolher. No nome do dia escolhes o dia todo.{ha.size > 0 && <> O ponto <i className="ponto" /> marca quando costuma haver saída.</>}</small>
    </div>
  )
}

/** O que os programas já feitos dizem desta pessoa. Se a ficha disser o contrário, avisa e deixa acertar com um toque. */
export function PelosProgramas({ pessoa, alterar }: { pessoa: Pessoa; alterar: (f: (p: Pessoa) => void) => void }) {
  const e = useEstado(), l = habitosDe(e, pessoa, paraIso(new Date())), contra = l.filter((h) => h.contra && h.vezes > 1)
  if (!l.length) return null
  const altura = (h: Vaga) => `${noDia(h.dia).toLowerCase()} ${PARTES.find((p) => p.v === h.parte)!.de}`
  return (
    <div className="pelos-programas">
      <p>No último ano dirigiu {juntarPalavras(l.slice(0, 3).map((h, i) => `${h.vezes} ${i ? '' : h.vezes === 1 ? 'vez ' : 'vezes '}${altura(h)}`.replace('  ', ' ')))}. A proposta conta com isso.</p>
      {contra.length > 0 && <div className="faixa falta"><Icone n="aviso" t={20} /><span>Aqui está que não pode {juntarPalavras(contra.map(altura))}, e é nessa altura que tem dirigido.</span><Botao onClick={() => alterar((p) => { for (const h of contra) porVaga(p, h, true) })}>Passar a poder</Botao></div>}
    </div>
  )
}

/** Toda a gente de uma vez, só com as partes da semana em que há saídas. */
export function QuandoPodem({ fechar, abrir }: { fechar: () => void; abrir: (id: string) => void }) {
  const e = useEstado()
  const vagas = vagasComSaida(e, paraIso(new Date()))
  const gente = e.pessoas.filter((p) => entra(p, SAIDAS) && escolhivel(p)).sort((a, b) => a.nome.localeCompare(b.nome, 'pt'))
  const ler = (c: string) => { const i = c.lastIndexOf('/'); return { p: e.pessoas.find((x) => x.id === c.slice(0, i))!, v: paraVaga(c.slice(i + 1)) } }
  // A última coluna são os feriados, que não dependem do dia da semana.
  const eFeriado = (c: string) => c.endsWith('/feriados'), feriados = e.feriados.some((f) => !f.ate || f.ate >= paraIso(new Date()))
  const pintar = usePintar((c) => { const { p, v } = ler(c); return eFeriado(c) ? p.feriados : pode(p, v) }, (c, sim) => { const { p, v } = ler(c); mudar((x) => { const y = x.pessoas.find((z) => z.id === p.id)!; if (eFeriado(c)) y.feriados = sim; else porVaga(y, v, sim) }, 'quem-pode') })
  return (
    <Janela larga titulo="Quando podem" sub="Desliga onde a pessoa não pode dirigir. Aparecem só as partes da semana em que há saídas." fechar={fechar}>
      {!vagas.length || !gente.length ? <p className="nada">{gente.length ? 'Faz primeiro o horário, para se saber em que dias há saídas.' : 'Ainda não há ninguém marcado para as saídas ao campo.'}</p> : (
        <div className="quem-pode" {...pintar}>
          <table>
            <thead><tr><th scope="col">Nome</th>{vagas.map((v) => <th scope="col" key={v.dia + v.parte}><span>{DIAS_CURTOS[v.dia]}</span><small>{v.parte === 'manhas' ? 'manhã' : 'tarde'}</small></th>)}{feriados && <th scope="col"><span>fer</span><small>todos</small></th>}</tr></thead>
            <tbody>
              {gente.map((p) => (
                <tr key={p.id}>
                  <th scope="row"><button type="button" onClick={() => abrir(p.id)}>{p.nome}<small>{quandoPode(p)}</small></button></th>
                  {vagas.map((v) => { const k = `${p.id}/${v.dia}|${v.parte}`; return <td key={k}><button type="button" data-casa={k} data-parte={v.parte} className="casa" aria-pressed={pode(p, v)} aria-label={`${p.nome}, ${dizer(v).toLowerCase()}`}><Icone n="certo" t={20} /></button></td> })}
                  {feriados && <td><button type="button" data-casa={`${p.id}/feriados`} data-parte="feriados" className="casa" aria-pressed={p.feriados} aria-label={`${p.nome}, feriados`}><Icone n="certo" t={20} /></button></td>}
                </tr>
              ))}
            </tbody>
            <tfoot><tr><th scope="row">Quantos podem</th>{vagas.map((v) => { const n = gente.filter((p) => pode(p, v)).length; return <td key={v.dia + v.parte} className={n < 3 ? 'poucos' : ''}>{n}</td> })}{feriados && <td>{gente.filter((p) => p.feriados).length}</td>}</tr></tfoot>
          </table>
        </div>
      )}
    </Janela>
  )
}
