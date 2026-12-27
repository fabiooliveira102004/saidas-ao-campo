import { useState } from 'react'
import { cargosADizer, eInativo } from '../dados/cargos'
import { mudar, useEstado } from '../dados/loja'
import { simples } from '../dados/nomes'
import { entra } from '../dados/participa'
import { novaPessoa } from '../dados/pessoas'
import { Botao, dizer, Janela, logo, useLargo } from '../ui/base'
import { Icone } from '../ui/Icone'

interface Props {
  titulo: string
  sub?: string
  /** Quem já está escolhido. */
  ativas: string[]
  /** Com várias, a janela fica aberta para escolher mais. */
  varias?: boolean
  escolher: (id: string) => void
  fechar: () => void
  /** Texto curto ao lado de cada nome. */
  info?: (id: string) => string
  podeCriar?: boolean
  /** Quem entra nisto aparece primeiro. */
  primeiro?: string
  /** Estas pessoas aparecem antes das outras. */
  antes?: string[]
  /** E estas logo a seguir. */
  depois?: string[]
  /** Estas não aparecem. */
  fora?: string[]
  /** Para deixar o lugar vazio. */
  tirar?: { t: string; f: () => void }
}

export function EscolherPessoa({ titulo, sub, ativas, varias, escolher, fechar, info, podeCriar = true, primeiro, antes = [], depois = [], fora = [], tirar }: Props) {
  const e = useEstado()
  const [procura, setProcura] = useState('')
  const comTeclado = useLargo(800)
  const p = simples(procura)
  const lista = e.pessoas.filter((x) => !fora.includes(x.id) && simples(x.nome).includes(p)).sort((a, b) => Number(antes.includes(b.id)) - Number(antes.includes(a.id)) || Number(eInativo(a)) - Number(eInativo(b)) || Number(depois.includes(b.id)) - Number(depois.includes(a.id)) || (primeiro ? Number(entra(b, primeiro)) - Number(entra(a, primeiro)) : 0) || a.nome.localeCompare(b.nome, 'pt'))
  const um = (id: string) => { escolher(id); if (!varias) fechar() }
  const criar = () => {
    const n = novaPessoa(procura.trim(), { entra: [] })
    mudar((x) => { x.pessoas.push(n) })
    dizer(`${n.nome} ficou na lista de pessoas.`, true)
    setProcura('')
    um(n.id)
  }
  const caixa = (
    <input className="procura" type="search" autoCorrect="off" autoComplete="off" spellCheck={false} {...logo(comTeclado)} value={procura} placeholder="Procurar pessoa" aria-label="Procurar pessoa" onChange={(ev) => setProcura(ev.target.value)}
      onKeyDown={(ev) => { if (ev.key === 'Enter' && lista.length && p) { ev.preventDefault(); um(lista[0].id); setProcura('') } }} />
  )
  return (
    <Janela titulo={titulo} procurar={caixa} sub={sub} fechar={fechar} rodape={tirar && <Botao tipo="leve" onClick={() => { tirar.f(); fechar() }}>{tirar.t}</Botao>}>
      <ul className="candidatos">
        {lista.map((x) => (
          <li key={x.id}>
            <button type="button" aria-pressed={ativas.includes(x.id)} onClick={() => um(x.id)}>
              <span className="nome">{x.nome}</span>
              <span className="razao">{info?.(x.id) || cargosADizer(x, e.cargos).map((c) => c.nome).join(', ')}</span>
              {ativas.includes(x.id) && <Icone n="certo" />}
            </button>
          </li>
        ))}
      </ul>
      {!lista.length && !p && <p className="nada">Ainda não há pessoas na lista.</p>}
      {podeCriar && p && !e.pessoas.some((x) => simples(x.nome) === p) && <Botao icone="mais" onClick={criar}>{`Criar ${procura.trim()}`}</Botao>}
    </Janela>
  )
}
