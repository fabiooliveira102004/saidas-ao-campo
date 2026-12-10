import { useMemo, useState } from 'react'
import { deIso, DIAS, maiuscula, MESES } from '../dados/calendario'
import { candidatos, novoDirigente, razao, textoNome, usos, vazio } from '../dados/distribuir'
import { mudar, useEstado } from '../dados/loja'
import type { Nome } from '../dados/tipos'
import { Botao, dizer, Janela, useLargo } from '../ui/base'
import { Icone } from '../ui/Icone'

export interface Lugar { diaId: string; saidaId: string; indice: number }
const simples = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()

export function EscolherNome({ chave, lugar, fechar }: { chave: string; lugar: Lugar; fechar: () => void }) {
  const e = useEstado()
  const [procura, setProcura] = useState('')
  const comTeclado = useLargo(800)
  const dia = e.meses[chave]?.dias.find((d) => d.id === lugar.diaId)
  const saida = dia?.saidas.find((s) => s.id === lugar.saidaId)
  const lista = useMemo(() => (dia && saida ? candidatos(e, usos(e.meses), dia, saida, lugar.indice) : []), [e, dia, saida, lugar.indice])
  if (!dia || !saida) return null
  const atual = saida.nomes[lugar.indice]
  const data = deIso(dia.data)
  const filtrada = lista.filter((c) => simples(c.dirigente.nome).includes(simples(procura)))
  const exato = lista.some((c) => simples(c.dirigente.nome) === simples(procura))

  const por = (n: Nome) => {
    mudar((x) => { x.meses[chave].dias.find((d) => d.id === lugar.diaId)!.saidas.find((s) => s.id === lugar.saidaId)!.nomes[lugar.indice] = n })
    fechar()
  }
  const juntar = () => {
    const d = novoDirigente(procura.trim())
    mudar((x) => {
      x.dirigentes.push(d)
      x.meses[chave].dias.find((y) => y.id === lugar.diaId)!.saidas.find((s) => s.id === lugar.saidaId)!.nomes[lugar.indice] = { d: d.id }
    })
    dizer(`${d.nome} ficou na lista de dirigentes.`, true)
    fechar()
  }

  return (
    <Janela
      titulo="Quem dirige"
      sub={`${maiuscula(DIAS[data.getDay()])}, ${data.getDate()} de ${MESES[data.getMonth()]}, às ${saida.hora}${dia.locais[lugar.indice] ? `. ${dia.locais[lugar.indice]}` : ''}`}
      fechar={fechar}
      rodape={!vazio(atual) && <Botao tipo="leve" onClick={() => por({})}>Deixar por atribuir</Botao>}
    >
      <input
        className="procura" type="search" autoFocus={comTeclado} value={procura} placeholder="Procurar ou escrever outro nome" aria-label="Procurar ou escrever outro nome"
        onChange={(ev) => setProcura(ev.target.value)}
        onKeyDown={(ev) => { if (ev.key === 'Enter' && procura.trim()) { ev.preventDefault(); filtrada.length ? por({ d: filtrada[0].dirigente.id }) : por({ t: procura.trim() }) } }}
      />
      <ul className="candidatos">
        {filtrada.map((c, i) => {
          const escolhido = atual?.d === c.dirigente.id
          const sugestao = i === 0 && !c.impedido && !c.mesmoDia && !procura
          return (
            <li key={c.dirigente.id}>
              <button type="button" className={c.impedido || c.mesmoDia ? 'fraco' : ''} aria-current={escolhido || undefined} onClick={() => por({ d: c.dirigente.id })}>
                <span className="nome">{c.dirigente.nome}</span>
                <span className="razao">{razao(c, dia.data)}</span>
                {escolhido ? <Icone n="certo" /> : sugestao ? <em>Sugestão</em> : null}
              </button>
            </li>
          )
        })}
      </ul>
      {!lista.length && !procura && <p className="nada">A lista de dirigentes está vazia. Escreve um nome em cima e ele fica guardado.</p>}
      {procura.trim() && !exato && (
        <div className="novo-nome">
          <Botao icone="mais" onClick={juntar}>{`Juntar ${procura.trim()} à lista`}</Botao>
          <Botao tipo="leve" onClick={() => por({ t: procura.trim() })}>Usar só desta vez</Botao>
        </div>
      )}
      {atual?.t && <p className="nada">Está escrito à mão {textoNome(atual, e.dirigentes)}.</p>}
    </Janela>
  )
}
