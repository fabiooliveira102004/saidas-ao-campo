import { useState, type ReactNode } from 'react'
import { cargosADizer, cargosArrumados, cargosDe, comPublicadores, corDoCargo, deSempre, eInativo, INATIVO, NAO_BATIZADO, PUBLICADOR, temCargo } from '../dados/cargos'
import type { Cor } from '../dados/cores'
import { mudar, useEstado } from '../dados/loja'
import { simples } from '../dados/nomes'
import { DA_EQUIPA } from '../dados/papeis'
import { alternarEntra, participacoes } from '../dados/participa'
import { comPostos, porPostos, postosDoCargo } from '../dados/postos'
import type { Pessoa } from '../dados/tipos'
import { Botao, Grupo, Janela, useLargo } from '../ui/base'
import { Icone } from '../ui/Icone'
import { marcarCargo } from './marcarCargo'

type Marca = { t: 'cargo' | 'entra'; id: string }

/** Os cargos de uma pessoa. A nomeação e a situação vêm numa etiqueta, e as responsabilidades escritas a seguir, para se lerem bem quando são muitas. */
export function EtiquetasCargos({ pessoa, sem, semPublicador }: { pessoa: Pessoa; /** O que já está dito à volta. */ sem?: string; /** Numa lista grande, dizê-lo em quase todas as linhas só enche. */ semPublicador?: boolean }) {
  const e = useEstado()
  const l = cargosADizer(pessoa, e.cargos).filter((c) => c.id !== sem && !(semPublicador && c.id === PUBLICADOR))
  return l.length ? <span className="etiquetas">{l.map((c) => <i key={c.id} className={c.tipo === 'funcao' ? 'responsabilidade' : ''} data-cor={corDoCargo(c)}>{c.nome}</i>)}</span> : null
}

/** Toda a gente à vista, para marcar uma atrás da outra. */
export function TocarEmQuem({ titulo, cor, tem, tocar, info, so, nota }: { /** Sem ele fica só a conta, para quando a janela já diz o nome. */ titulo?: string; nota?: string; cor: Cor; /** Só estas pessoas. */ so?: (p: Pessoa) => boolean; tem: (p: Pessoa) => boolean; tocar: (id: string) => void; info: (p: Pessoa) => ReactNode }) {
  const e = useEstado()
  const [procura, setProcura] = useState('')
  const gente = e.pessoas.filter((p) => !so || so(p)).sort((a, b) => a.nome.localeCompare(b.nome, 'pt')), n = gente.filter(tem).length
  return (
    <div className="dar-a" data-cor={cor}>
      <h3 aria-live="polite">{titulo}<small>{n === 1 ? '1 pessoa' : `${n} pessoas`}</small></h3>
      {nota && <p className="nada">{nota}</p>}
      {gente.length > 20 && <input type="search" autoCorrect="off" autoComplete="off" spellCheck={false} value={procura} placeholder="Procurar" aria-label="Procurar pessoa" onChange={(ev) => setProcura(ev.target.value)} />}
      <ul>
        {gente.filter((p) => simples(p.nome).includes(simples(procura))).map((p) => (
          <li key={p.id}><button type="button" aria-pressed={tem(p)} onClick={() => tocar(p.id)}><span className="visto"><Icone n="certo" t={18} /></span><span>{p.nome}<small>{info(p)}</small></span></button></li>
        ))}
      </ul>
    </div>
  )
}

/** Escolhe-se um cargo e toca-se em todas as pessoas que o têm. No telemóvel é um passo de cada vez, e com espaço ficam lado a lado. */
export function DarCargos({ fechar, lista }: { fechar: () => void; lista: () => void }) {
  const e = useEstado(), largo = useLargo(720)
  // Publicador não se dá. É quem não for publicador não batizado nem inativo.
  const cargos = comPostos(comPublicadores(e.cargos)).filter((c) => c.id !== PUBLICADOR), entradas = participacoes(e)
  const [escolhida, setEscolhida] = useState<Marca>()
  const marca = escolhida ?? (largo ? { t: 'cargo' as const, id: cargosArrumados(cargos)[0].cargos[0].id } : undefined)
  const cargo = marca?.t === 'cargo' ? cargos.find((c) => c.id === marca.id) : undefined
  const nome = cargo?.nome ?? entradas.find((x) => x.id === marca?.id)?.nome ?? ''
  const tem = (p: Pessoa, m: Marca) => (m.t === 'cargo' ? temCargo(p, m.id) : p.entra.includes(m.id))
  const tocar = (id: string) => {
    if (cargo && !DA_EQUIPA.includes(cargo.id)) { marcarCargo(id, cargo); return }
    mudar((x) => { const p = x.pessoas.find((y) => y.id === id)!; if (cargo) porPostos(x, id, postosDoCargo(cargo.id), !p.cargos.includes(cargo.id)); else if (marca) alternarEntra(p, marca.id) })
  }
  const grupos: { t: string; l: { m: Marca; nome: string; cor: Cor }[] }[] = [
    ...cargosArrumados(cargos).map((a) => ({ t: a.t, l: a.cargos.map((c) => ({ m: { t: 'cargo' as const, id: c.id }, nome: c.nome, cor: corDoCargo(c) })) })),
    { t: 'Aquilo em que entra', l: entradas.map((x) => ({ m: { t: 'entra' as const, id: x.id }, nome: x.nome, cor: 'azul' as const })) },
  ].filter((g) => g.l.length)
  const quais = (
    <div className="dar-lista">
      {grupos.map((g) => (
        <Grupo key={g.t} rotulo={g.t}>
          <ul className="linhas">
            {g.l.map(({ m, nome, cor }) => { const n = e.pessoas.filter((p) => tem(p, m)).length, aqui = marca?.t === m.t && marca.id === m.id; return <li key={m.id}><button type="button" data-cor={cor} aria-current={aqui || undefined} onClick={() => setEscolhida(m)}><i className="pinta" data-cor={cor} /><span>{nome}</span><small>{n || ''}</small><Icone n="direita" t={18} /></button></li> })}
          </ul>
        </Grupo>
      ))}
    </div>
  )
  return (
    <Janela larga titulo={!largo && marca ? (marca.t === 'cargo' ? nome : `Entra em ${nome}`) : 'Dar cargos'} sub={!largo && marca ? 'Toca em quem o tem.' : 'Escolhe o cargo e toca em quem o tem.'} fechar={fechar} rodape={!largo && marca ? <Botao icone="esquerda" onClick={() => setEscolhida(undefined)}>Outro cargo</Botao> : <Botao tipo="leve" icone="editar" onClick={lista}>Mudar a lista</Botao>}>
      <div className={largo ? 'dar-dois' : ''}>
        {(largo || !marca) && quais}
        {marca && <TocarEmQuem key={marca.id} titulo={!largo ? undefined : marca.t === 'cargo' ? nome : `Entra em ${nome}`} cor={cargo ? corDoCargo(cargo) : 'azul'} tem={(p) => tem(p, marca)} tocar={tocar}
          so={cargo && deSempre(cargo.id) ? (p) => !cargosDe(p, e.cargos).some((c) => c.tipo !== 'funcao' && !deSempre(c.id)) : (p) => !eInativo(p)}
          nota={cargo?.id === NAO_BATIZADO ? 'Todos os outros são publicadores. Os anciãos, os servos e os pioneiros não aparecem aqui, porque já o são.' : cargo?.id === INATIVO ? 'Ficam na lista, sem mais cargos, e a app não os escolhe para nada. Os anciãos, os servos e os pioneiros mudam-se na ficha de cada um.' : undefined}
          info={(p) => <EtiquetasCargos pessoa={p} />} />}
      </div>
    </Janela>
  )
}
