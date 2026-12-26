import { useState, type ReactNode } from 'react'
import { cargosADizer, cargosDe, comPublicadores, corDoCargo, deSempre, eInativo, INATIVO, NAO_BATIZADO, ordenarCargos, porAssunto, PUBLICADOR, temCargo, TIPOS_CARGO } from '../dados/cargos'
import type { Cor } from '../dados/cores'
import { mudar, useEstado } from '../dados/loja'
import { simples } from '../dados/nomes'
import { DA_EQUIPA } from '../dados/papeis'
import { alternarEntra, participacoes } from '../dados/participa'
import { comPostos, porPostos, postosDoCargo } from '../dados/postos'
import type { Pessoa } from '../dados/tipos'
import { Botao, Grupo, Janela } from '../ui/base'
import { Icone } from '../ui/Icone'
import { marcarCargo } from './marcarCargo'

type Marca = { t: 'cargo' | 'entra'; id: string }
/** Os que quase toda a gente precisa. Os outros ficam a um toque. */
const FREQUENTES = ['anciao', 'servo', 'pioneiro-regular', NAO_BATIZADO, INATIVO]

/** Os cargos de uma pessoa. A nomeação e a situação vêm numa etiqueta, e as responsabilidades escritas a seguir, para se lerem bem quando são muitas. */
export function EtiquetasCargos({ pessoa, sem, semPublicador }: { pessoa: Pessoa; /** O que já está dito à volta. */ sem?: string; /** Numa lista grande, dizê-lo em quase todas as linhas só enche. */ semPublicador?: boolean }) {
  const e = useEstado()
  const l = cargosADizer(pessoa, e.cargos).filter((c) => c.id !== sem && !(semPublicador && c.id === PUBLICADOR))
  return l.length ? <span className="etiquetas">{l.map((c) => <i key={c.id} className={c.tipo === 'funcao' ? 'responsabilidade' : ''} data-cor={corDoCargo(c)}>{c.nome}</i>)}</span> : null
}

/** Toda a gente à vista, para marcar uma atrás da outra. */
export function TocarEmQuem({ titulo, cor, tem, tocar, info, so, nota }: { titulo: string; nota?: string; cor: Cor; /** Só estas pessoas. */ so?: (p: Pessoa) => boolean; tem: (p: Pessoa) => boolean; tocar: (id: string) => void; info: (p: Pessoa) => ReactNode }) {
  const e = useEstado()
  const [procura, setProcura] = useState('')
  const gente = e.pessoas.filter((p) => !so || so(p)).sort((a, b) => a.nome.localeCompare(b.nome, 'pt')), n = gente.filter(tem).length
  return (
    <div className="dar-a" data-cor={cor}>
      <h3 aria-live="polite">{titulo}<small>{n === 1 ? '1 pessoa' : `${n} pessoas`}</small></h3>
      {nota && <p className="nada">{nota}</p>}
      {gente.length > 20 && <input type="search" value={procura} placeholder="Procurar" aria-label="Procurar pessoa" onChange={(ev) => setProcura(ev.target.value)} />}
      <ul>
        {gente.filter((p) => simples(p.nome).includes(simples(procura))).map((p) => (
          <li key={p.id}><button type="button" aria-pressed={tem(p)} onClick={() => tocar(p.id)}><span className="visto"><Icone n="certo" t={18} /></span><span>{p.nome}<small>{info(p)}</small></span></button></li>
        ))}
      </ul>
    </div>
  )
}

/** Escolhe-se um cargo e toca-se em todas as pessoas que o têm. É mais rápido do que abrir a ficha de cada uma. */
export function DarCargos({ fechar, lista }: { fechar: () => void; lista: () => void }) {
  const e = useEstado()
  // Publicador não se dá. É quem não for publicador não batizado.
  const cargos = ordenarCargos(comPostos(comPublicadores(e.cargos))).filter((c) => c.id !== PUBLICADOR), entradas = participacoes(e)
  const [marca, setMarca] = useState<Marca>({ t: 'cargo', id: cargos[0]?.id ?? '' })
  const [mais, setMais] = useState(false)
  const cargo = marca.t === 'cargo' ? cargos.find((c) => c.id === marca.id) : undefined
  const nome = cargo?.nome ?? entradas.find((x) => x.id === marca.id)?.nome ?? ''
  const tem = (id: string, m: Marca) => { const p = e.pessoas.find((x) => x.id === id)!; return m.t === 'cargo' ? temCargo(p, m.id) : p.entra.includes(m.id) }
  const quantos = (m: Marca) => e.pessoas.filter((p) => tem(p.id, m)).length
  const tocar = (id: string) => { if (cargo && !DA_EQUIPA.includes(cargo.id)) marcarCargo(id, cargo); else mudar((x) => { if (marca.t === 'entra') alternarEntra(x.pessoas.find((y) => y.id === id)!, marca.id); else if (cargo && DA_EQUIPA.includes(cargo.id)) porPostos(x, id, postosDoCargo(cargo.id), !x.pessoas.find((y) => y.id === id)!.cargos.includes(cargo.id)) }) }
  const cor = (m: Marca): Cor => { const c = m.t === 'cargo' && cargos.find((x) => x.id === m.id); return c ? corDoCargo(c) : 'azul' }
  const chip = (m: Marca, t: string) => { const n = quantos(m); return <button type="button" key={m.id} data-cor={cor(m)} aria-pressed={marca.t === m.t && marca.id === m.id} onClick={() => { setMarca(m); setMais(false) }}>{t}{n > 0 && <small>{n}</small>}</button> }
  // Uma escolha feita nos outros cargos continua à vista depois de a lista se fechar.
  const avista = cargos.filter((c) => FREQUENTES.includes(c.id) || (marca.t === 'cargo' && marca.id === c.id)), resto = cargos.filter((c) => !avista.includes(c))
  return (
    <Janela larga titulo="Dar cargos" sub="Escolhe o cargo e toca em quem o tem." fechar={fechar} rodape={<Botao tipo="leve" icone="editar" onClick={lista}>Mudar a lista</Botao>}>
      <div className="dar-marcas">
        <div className="opcoes miudas" role="group" aria-label="O que dar">
          {avista.map((c) => chip({ t: 'cargo', id: c.id }, c.nome))}
          {resto.length > 0 && <button type="button" className="outro" aria-expanded={mais} onClick={() => setMais(!mais)}>{mais ? 'Menos' : 'Outros cargos'}<Icone n="baixo" t={18} /></button>}
        </div>
        {mais && [...TIPOS_CARGO.filter((t) => t.v !== 'funcao').map((t) => ({ t: t.t, cargos: resto.filter((c) => c.tipo === t.v) })), ...porAssunto(resto.filter((c) => c.tipo === 'funcao'))].filter((a) => a.cargos.length).map((a) => <Grupo key={a.t} rotulo={a.t}><div className="opcoes miudas" role="group" aria-label={a.t}>{a.cargos.map((c) => chip({ t: 'cargo', id: c.id }, c.nome))}</div></Grupo>)}
        <Grupo rotulo="Ou aquilo em que entra"><div className="opcoes miudas" role="group" aria-label="Entra em">{entradas.map((x) => chip({ t: 'entra', id: x.id }, x.nome))}</div></Grupo>
      </div>
      <TocarEmQuem titulo={marca.t === 'cargo' ? nome : `Entra em ${nome}`} cor={cor(marca)} tem={(p) => tem(p.id, marca)} tocar={tocar}
        so={cargo && deSempre(cargo.id) ? (p) => !cargosDe(p, e.cargos).some((c) => c.tipo !== 'funcao' && !deSempre(c.id)) : (p) => !eInativo(p)}
        nota={cargo?.id === NAO_BATIZADO ? 'Todos os outros são publicadores. Os anciãos, os servos e os pioneiros não aparecem aqui, porque já o são.' : cargo?.id === INATIVO ? 'Ficam na lista, sem mais cargos, e a app não os escolhe para nada. Os anciãos, os servos e os pioneiros mudam-se na ficha de cada um.' : undefined}
        info={(p) => <EtiquetasCargos pessoa={p} />} />
    </Janela>
  )
}
