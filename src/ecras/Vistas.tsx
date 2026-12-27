import { useEffect, useState } from 'react'
import { pedir } from '../dados/api'
import { cargosArrumados, comPublicadores, corDoCargo, temCargo } from '../dados/cargos'
import { lerCargo } from '../dados/leitores'
import { useEstado } from '../dados/loja'
import { podeTudo, sincronizar, soContas, useNuvem } from '../dados/nuvem'
import type { Cargo } from '../dados/tipos'
import { verComo } from '../dados/ver-como'
import { dizerVistas, jaVe, ligadas, VISTAS, type Mudadas, type Vista } from '../dados/vistas'
import { avisar, Botao, dizer, Grupo, Interruptor, Janela, Secao, useLargo } from '../ui/base'
import { Icone } from '../ui/Icone'

/** Pede-se ao servidor quando é preciso, como as contas. É ele que decide o que cada um recebe, e a app só mostra as escolhas. */
let guardadas: { mudadas: Mudadas; cargos: Cargo[] } | undefined, falhou = false
const ouvintes = new Set<() => void>(), avisarTodos = () => ouvintes.forEach((f) => f())
const lerVistas = () => pedir<{ mudadas: Mudadas; cargos: unknown[] }>('GET', '/vistas').then((r) => { guardadas = { mudadas: r.mudadas, cargos: r.cargos.map(lerCargo) }; falhou = false; avisarTodos() }, () => { falhou = true; avisarTodos() })
function useVistas() {
  const [, outra] = useState(0)
  useEffect(() => { const f = () => outra((n) => n + 1); ouvintes.add(f); void lerVistas(); return () => { ouvintes.delete(f) } }, [])
  return { vistas: guardadas, falhou }
}

/** Uma de cada vez, para a última escolha ser sempre a que fica. O botão muda logo, e se não der volta atrás. */
let fila: Promise<void> = Promise.resolve()
function guardar(cargo: string, ve: Vista[] | null) {
  if (!guardadas) return
  const { [cargo]: antes, ...resto } = guardadas.mudadas
  guardadas = { ...guardadas, mudadas: ve ? { ...resto, [cargo]: ve } : resto }
  avisarTodos()
  fila = fila.then(async () => {
    // Um cargo acabado de criar pode ainda não ter chegado ao servidor.
    try { await sincronizar(); await pedir('PUT', `/vistas/${encodeURIComponent(cargo)}`, { ve }) } catch (x) {
      if (guardadas) { const { [cargo]: _, ...r } = guardadas.mudadas; guardadas = { ...guardadas, mudadas: antes ? { ...r, [cargo]: antes } : r } }
      avisarTodos(); avisar((x as Error).message)
    }
  })
}

/** O que vê quem tem este cargo, para ligar e desligar. */
export function VistasDoCargo({ cargo }: { cargo: Cargo }) {
  const { vistas, falhou } = useVistas(), e = useEstado(), n = useNuvem()
  if (!vistas) return <p className="nada">{falhou ? 'Sem ligação ao servidor. Isto aparece quando houver internet.' : 'A abrir.'}</p>
  const m = vistas.mudadas, l = ligadas(m, cargo.id)
  // Primeiro quem não tem mais nenhum cargo, para se ver só o que este dá.
  const exemplo = podeTudo(n) && !soContas(n) ? e.pessoas.filter((p) => p.id !== n.sessao?.eu?.pessoa && temCargo(p, cargo.id)).sort((a, b) => a.cargos.length - b.cargos.length || a.nome.localeCompare(b.nome, 'pt'))[0] : undefined
  return (
    <div className="vistas-do-cargo">
      {VISTAS.map((x) => { const ja = jaVe(m, cargo.id, x.v); return <Interruptor key={x.v} rotulo={x.t} ajuda={ja ?? x.ajuda} preso={!!ja} valor={!!ja || l.includes(x.v)} mudar={(sim) => guardar(cargo.id, sim ? [...l, x.v] : l.filter((y) => y !== x.v))} /> })}
      <div className="botoes-leves">
        {exemplo && <Botao tipo="leve" icone="conta" onClick={() => void fila.then(() => verComo({ pessoa: exemplo.id, nome: exemplo.nome, paginas: [] }))}>Ver a app como {exemplo.nome.split(' ')[0]}</Botao>}
        {m[cargo.id] && <Botao tipo="leve" icone="repor" onClick={() => { guardar(cargo.id, null); dizer('Voltou ao que era de costume.') }}>Voltar ao costume</Botao>}
      </div>
    </div>
  )
}

let ultimo: string | undefined
/** Todos os cargos e o que cada um vê. Com espaço ficam lado a lado, e no telemóvel abre-se um de cada vez. */
export function VistasDosCargos() {
  const e = useEstado(), n = useNuvem(), largo = useLargo(980), { vistas, falhou } = useVistas(), [aberto, setAberto] = useState(ultimo), [mais, setMais] = useState(false)
  if (!vistas) return falhou ? <p className="faixa falta"><Icone n="semrede" t={20} />Sem ligação ao servidor. Isto aparece quando houver internet.</p> : <p className="nada">A abrir.</p>
  const cargos = comPublicadores(soContas(n) ? vistas.cargos : e.cargos), grupos = cargosArrumados(cargos.filter((x) => x.tipo !== 'funcao')), responsabilidades = cargosArrumados(cargos.filter((x) => x.tipo === 'funcao')), abrir = (id?: string) => { ultimo = id; setAberto(id) }
  const c = cargos.find((x) => x.id === aberto) ?? (largo ? cargos.find((x) => x.id === 'publicador') : undefined)
  const lista = (l: typeof grupos) => l.map((g) => (
    <Grupo key={g.t} rotulo={g.t}>
      <ul className="linhas">{g.cargos.map((x) => <li key={x.id}><button type="button" data-cor={corDoCargo(x)} aria-current={(largo && x.id === c?.id) || undefined} onClick={() => abrir(x.id)}><i className="pinta" data-cor={corDoCargo(x)} /><span>{x.nome || 'Sem nome'}<small>{dizerVistas(vistas.mudadas, x.id)}</small></span>{!largo && <Icone n="direita" t={18} />}</button></li>)}</ul>
    </Grupo>
  ))
  const diferentes = responsabilidades.flatMap((g) => g.cargos).filter((x) => vistas.mudadas[x.id]).length
  return (
    <>
      <div className={largo ? 'dar-dois vistas' : 'vistas'}>
        <div className="dar-lista">
          {lista(grupos)}
          {responsabilidades.length > 0 && <Secao titulo="Responsabilidades" resumo={diferentes ? `${diferentes === 1 ? '1 vê' : `${diferentes} veem`} mais do que um publicador` : 'Cada uma pode também mostrar mais alguma coisa'} aberta={mais || responsabilidades.some((g) => g.cargos.some((x) => x.id === c?.id))} alternar={() => setMais(!mais)}>{lista(responsabilidades)}</Secao>}
        </div>
        {largo && c && <section className="dar-a" key={c.id} data-cor={corDoCargo(c)}><h2>{c.nome}</h2><p className="nada">O que vê quem tem este cargo</p><VistasDoCargo cargo={c} /></section>}
      </div>
      {!largo && c && <Janela titulo={c.nome} sub="O que vê quem tem este cargo" fechar={() => abrir()}><VistasDoCargo cargo={c} /></Janela>}
    </>
  )
}
