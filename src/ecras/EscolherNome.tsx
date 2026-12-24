import { useMemo, useState } from 'react'
import { deIso, DIAS, maiuscula, MESES, numeroDia } from '../dados/calendario'
import { candidatos, razao, textoNome, usos, vazio, verificar } from '../dados/distribuir'
import { mudar, useEstado } from '../dados/loja'
import { simples } from '../dados/nomes'
import { entra, SAIDAS } from '../dados/participa'
import { novaPessoa } from '../dados/pessoas'
import { emTrocaDe, razoesDe, sugestoes, trocasExplicadas, type TrocaExplicada } from '../dados/porque'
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
  const { lista, sugeridas, trocas } = useMemo(() => {
    if (!dia || !saida) return { lista: [], sugeridas: [], trocas: [] }
    const mapa = usos(e.meses), l = candidatos(e, mapa, dia, saida, lugar.indice)
    return { lista: l, sugeridas: sugestoes(e, dia, saida, lugar.indice, l, mapa), trocas: trocasExplicadas(e, chave, dia, saida, lugar.indice) }
  }, [e, chave, dia, saida, lugar.indice])
  if (!dia || !saida) return null
  const atual = saida.nomes[lugar.indice]
  const data = deIso(dia.data)
  // Quem já aparece em cima com as razões não se repete em baixo, a não ser que se procure.
  const emCima = new Set([atual?.d, ...sugeridas.map((s) => s.c.pessoa.id)])
  const filtrada = lista.filter((c) => (procura ? simples(c.pessoa.nome).includes(simples(procura)) : !emCima.has(c.pessoa.id)))
  // Quem não costuma dirigir também se pode escolher, mas só aparece se for procurado ou pedido.
  const outros = e.pessoas.filter((p) => !entra(p, SAIDAS) && simples(p.nome).includes(simples(procura))).sort((a, b) => a.nome.localeCompare(b.nome, 'pt'))
  const esta = vazio(atual) ? undefined : textoNome(atual, e.pessoas), daApp = !!atual?.a && !!atual.d
  const avisos = verificar(e, chave).filter((a) => a.saidaId === saida.id && a.indice === lugar.indice && a.nivel !== 'falta')
  const troca = emTrocaDe(e, atual, dia.data)
  const exato = e.pessoas.some((p) => simples(p.nome) === simples(procura))

  const lugarEm = (x: typeof e, l: Lugar) => x.meses[chave].dias.find((d) => d.id === l.diaId)!.saidas.find((s) => s.id === l.saidaId)!.nomes
  const por = (n: Nome) => {
    mudar((x) => { lugarEm(x, lugar)[lugar.indice] = n })
    const novo = textoNome(n, e.pessoas)
    dizer(novo && novo === esta ? `${novo} fica no dia ${numeroDia(dia.data)}, mesmo com outra proposta.` : novo ? `${novo} fica com o dia ${numeroDia(dia.data)}.` : `O dia ${numeroDia(dia.data)} ficou por atribuir.`, true)
    fechar()
  }
  const trocar = (t: TrocaExplicada) => {
    mudar((x) => {
      lugarEm(x, lugar)[lugar.indice] = { d: t.vem.pessoa.id }
      lugarEm(x, { diaId: t.dia.id, saidaId: t.saida.id, indice: t.indice })[t.indice] = { d: t.vai.pessoa.id }
    })
    dizer(t.dia.data === dia.data ? `${t.vem.pessoa.nome} e ${t.vai.pessoa.nome} trocaram de lugar.` : `${t.vem.pessoa.nome} fica com o dia ${numeroDia(dia.data)} e ${t.vai.pessoa.nome} com o dia ${numeroDia(t.dia.data)}.`, true)
    fechar()
  }
  const juntar = () => {
    const d = novaPessoa(procura.trim())
    mudar((x) => {
      x.pessoas.push(d)
      lugarEm(x, lugar)[lugar.indice] = { d: d.id }
    })
    dizer(`${d.nome} ficou na lista de pessoas.`, true)
    fechar()
  }

  return (
    <Janela
      titulo={esta ? 'Trocar quem dirige' : 'Quem dirige'}
      sub={`${maiuscula(DIAS[data.getDay()])}, ${data.getDate()} de ${MESES[data.getMonth()]}, às ${saida.hora}${dia.locais[lugar.indice] ? `. ${dia.locais[lugar.indice]}` : ''}`}
      fechar={fechar}
      rodape={!vazio(atual) && <Botao tipo="leve" onClick={() => por({})}>Deixar por atribuir</Botao>}
    >
      {esta && !procura && (
        <div className="porque-este">
          <h3><small>Agora está</small>{esta}</h3>
          {avisos.map((a) => <p key={a.curto} className="contra"><Icone n="aviso" t={18} />{a.curto}</p>)}
          <p className="razoes">{daApp ? <Razoes l={razoesDe(e, dia, saida, lugar.indice, lista)} /> : <><span>{atual?.d ? 'Foi escolhido à mão' : 'Está escrito à mão e não é de nenhuma pessoa da lista'}</span>{troca && <span>{troca}</span>}</>}</p>
          {daApp && <Botao tipo="leve" icone="certo" onClick={() => por({ d: atual!.d })}>Fixar este nome</Botao>}
        </div>
      )}
      <input
        className="procura" type="search" autoFocus={comTeclado} value={procura} placeholder="Procurar ou escrever outro nome" aria-label="Procurar ou escrever outro nome"
        onChange={(ev) => setProcura(ev.target.value)}
        onKeyDown={(ev) => { if (ev.key === 'Enter' && procura.trim()) { ev.preventDefault(); const p = filtrada[0]?.pessoa ?? outros[0]; por(p ? { d: p.id } : { t: procura.trim() }) } }}
      />
      {!procura && sugeridas.length > 0 && (
        <section className="trocar">
          <h3>{esta ? 'Pôr outra pessoa' : 'Sugestões'}</h3>
          <ul>
            {sugeridas.map((s) => (
              <li key={s.c.pessoa.id}>
                <button type="button" onClick={() => por({ d: s.c.pessoa.id })}>
                  <strong>{s.c.pessoa.nome}</strong><em>Pôr</em>
                  <Porque razoes={s.razoes} contra={s.contra} />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {!procura && trocas.length > 0 && (
        <section className="trocar">
          <h3>Trocar de dia</h3>
          <ul>
            {trocas.map((t) => (
              <li key={t.saida.id + t.indice}>
                <button type="button" onClick={() => trocar(t)}>
                  <strong>{t.vem.pessoa.nome}<small>Agora no {t.quando}</small></strong><em>Trocar</em>
                  <Porque razoes={t.razoes} contra={t.contra} />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {!procura && filtrada.length > 0 && <h3 className="os-outros">{sugeridas.length ? 'Os outros' : 'Ninguém está livre'}</h3>}
      <ul className="candidatos">
        {filtrada.map((c) => {
          const escolhido = atual?.d === c.pessoa.id
          return (
            <li key={c.pessoa.id}>
              <button type="button" className={c.impedido || c.mesmoDia ? 'fraco' : ''} aria-current={escolhido || undefined} onClick={() => por({ d: c.pessoa.id })}>
                <span className="nome">{c.pessoa.nome}</span>
                <span className="razao">{razao(c, dia.data)}</span>
                {escolhido && <Icone n="certo" />}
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
    </Janela>
  )
}

const Porque = ({ razoes, contra }: { razoes: string[]; contra: string[] }) => (
  <>
    <span className="razoes">{razoes.map((r) => <span key={r}>{r}</span>)}</span>
    {contra.map((r) => <span key={r} className="contra"><Icone n="aviso" t={18} />{r}</span>)}
  </>
)
