import { useMemo, useState } from 'react'
import { deIso, DIAS, maiuscula, MESES } from '../dados/calendario'
import { candidatos, razao, textoNome, usos, vazio } from '../dados/distribuir'
import { mudar, useEstado } from '../dados/loja'
import { simples } from '../dados/nomes'
import { entra, SAIDAS } from '../dados/participa'
import { novaPessoa } from '../dados/pessoas'
import { razoesDe } from '../dados/porque'
import type { Nome } from '../dados/tipos'
import { usePode } from '../rotas'
import { Botao, dizer, Janela, useLargo } from '../ui/base'
import { Icone } from '../ui/Icone'
import { Razoes } from './Proposta'

export interface Lugar { diaId: string; saidaId: string; indice: number }

export function EscolherNome({ chave, lugar, fechar }: { chave: string; lugar: Lugar; fechar: () => void }) {
  const e = useEstado()
  const podeCriar = usePode('pessoas')
  const [todos, setTodos] = useState(false)
  const [procura, setProcura] = useState('')
  const comTeclado = useLargo(800)
  const dia = e.meses[chave]?.dias.find((d) => d.id === lugar.diaId)
  const saida = dia?.saidas.find((s) => s.id === lugar.saidaId)
  const lista = useMemo(() => (dia && saida ? candidatos(e, usos(e.meses), dia, saida, lugar.indice) : []), [e, dia, saida, lugar.indice])
  if (!dia || !saida) return null
  const atual = saida.nomes[lugar.indice]
  const data = deIso(dia.data)
  const filtrada = lista.filter((c) => simples(c.pessoa.nome).includes(simples(procura)))
  // Quem não costuma dirigir também se pode escolher, mas só aparece se for procurado ou pedido.
  const outros = e.pessoas.filter((p) => !entra(p, SAIDAS) && simples(p.nome).includes(simples(procura))).sort((a, b) => a.nome.localeCompare(b.nome, 'pt'))
  const daApp = atual?.a ? e.pessoas.find((p) => p.id === atual.d) : undefined
  const exato = e.pessoas.some((p) => simples(p.nome) === simples(procura))

  const por = (n: Nome) => {
    mudar((x) => { x.meses[chave].dias.find((d) => d.id === lugar.diaId)!.saidas.find((s) => s.id === lugar.saidaId)!.nomes[lugar.indice] = n })
    fechar()
  }
  const juntar = () => {
    const d = novaPessoa(procura.trim())
    mudar((x) => {
      x.pessoas.push(d)
      x.meses[chave].dias.find((y) => y.id === lugar.diaId)!.saidas.find((s) => s.id === lugar.saidaId)!.nomes[lugar.indice] = { d: d.id }
    })
    dizer(`${d.nome} ficou na lista de pessoas.`, true)
    fechar()
  }

  return (
    <Janela
      titulo="Quem dirige"
      sub={`${maiuscula(DIAS[data.getDay()])}, ${data.getDate()} de ${MESES[data.getMonth()]}, às ${saida.hora}${dia.locais[lugar.indice] ? `. ${dia.locais[lugar.indice]}` : ''}`}
      fechar={fechar}
      rodape={!vazio(atual) && <Botao tipo="leve" onClick={() => por({})}>Deixar por atribuir</Botao>}
    >
      {daApp && !procura && <div className="porque-este"><h3>Porquê {daApp.nome}</h3><p className="razoes"><Razoes l={razoesDe(e, dia, saida, lugar.indice, lista)} /></p></div>}
      <input
        className="procura" type="search" autoFocus={comTeclado} value={procura} placeholder="Procurar ou escrever outro nome" aria-label="Procurar ou escrever outro nome"
        onChange={(ev) => setProcura(ev.target.value)}
        onKeyDown={(ev) => { if (ev.key === 'Enter' && procura.trim()) { ev.preventDefault(); const p = filtrada[0]?.pessoa ?? outros[0]; por(p ? { d: p.id } : { t: procura.trim() }) } }}
      />
      <ul className="candidatos">
        {filtrada.map((c, i) => {
          const escolhido = atual?.d === c.pessoa.id
          const sugestao = i === 0 && !c.impedido && !c.mesmoDia && !procura
          return (
            <li key={c.pessoa.id}>
              <button type="button" className={c.impedido || c.mesmoDia ? 'fraco' : ''} aria-current={escolhido || undefined} onClick={() => por({ d: c.pessoa.id })}>
                <span className="nome">{c.pessoa.nome}</span>
                <span className="razao">{razao(c, dia.data)}</span>
                {escolhido ? <Icone n="certo" /> : sugestao ? <em>Sugestão</em> : null}
              </button>
            </li>
          )
        })}
        {(todos || procura) && outros.map((p) => (
          <li key={p.id}><button type="button" className="fraco" aria-current={atual?.d === p.id || undefined} onClick={() => por({ d: p.id })}><span className="nome">{p.nome}</span><span className="razao">Não costuma dirigir</span></button></li>
        ))}
      </ul>
      {!lista.length && !procura && <p className="nada">Ainda não há ninguém marcado para dirigir. Escreve um nome em cima e ele fica guardado.</p>}
      {!procura && !todos && outros.length > 0 && <Botao tipo="leve" icone="pessoas" onClick={() => setTodos(true)}>Ver também quem não costuma dirigir</Botao>}
      {procura.trim() && !exato && (
        <div className="novo-nome">
          {podeCriar && <Botao icone="mais" onClick={juntar}>{`Juntar ${procura.trim()} à lista`}</Botao>}
          <Botao tipo="leve" onClick={() => por({ t: procura.trim() })}>Usar só desta vez</Botao>
        </div>
      )}
      {atual?.t && <p className="nada">Está escrito à mão {textoNome(atual, e.pessoas)}.</p>}
    </Janela>
  )
}
