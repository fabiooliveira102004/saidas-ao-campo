import { useEffect, useMemo, useRef, useState } from 'react'
import { deIso, DIAS, maiuscula, MESES, numeroDia } from '../dados/calendario'
import { candidatos, razao, textoNome, usos, vazio, verificar } from '../dados/distribuir'
import { mudar, useEstado } from '../dados/loja'
import { simples } from '../dados/nomes'
import { entra, SAIDAS } from '../dados/participa'
import { novaPessoa } from '../dados/pessoas'
import { emTrocaDe, razoesDe, sugestoes, trocasExplicadas, type TrocaExplicada } from '../dados/porque'
import type { Lugar, Previa } from '../dados/previa'
import type { Nome } from '../dados/tipos'
import { usePode } from '../rotas'
import { Abre, Botao, dizer, Janela, useLargo } from '../ui/base'
import { Icone } from '../ui/Icone'
import { ProgramaCurto } from './ProgramaCurto'
import { Razoes } from './Proposta'

/**
 * Quem dirige um lugar. Passar por cima de uma pessoa, ou tocar nela, mostra no programa como ficava. O botão é que muda.
 * `ver` avisa o programa do que se está a experimentar e `mudou` diz os dias em que se mexeu.
 */
export function EscolherNome({ chave, lugar, previa, ver, mudou, fechar }: { chave: string; lugar: Lugar; previa?: Previa; ver: (p?: Previa) => void; mudou: (dias: string[]) => void; fechar: () => void }) {
  const e = useEstado()
  const podeCriar = usePode('pessoas')
  const [todos, setTodos] = useState(false)
  const [procura, setProcura] = useState('')
  const comTeclado = useLargo(800), aoLado = useLargo(1000)
  const [verPorque, setVerPorque] = useState(aoLado)
  /** Quem está escolhido para se ver. Com o rato vê-se também só de passar por cima. */
  const [fixo, setFixo] = useState<{ k: string; p: Previa }>()
  const espera = useRef<ReturnType<typeof setTimeout>>(undefined), rato = useRef({ x: -1, y: -1 })
  useEffect(() => { setFixo(undefined); setProcura(''); ver(undefined); return () => { clearTimeout(espera.current); ver(undefined) } }, [lugar]) // eslint-disable-line react-hooks/exhaustive-deps
  const mes = e.meses[chave], dia = mes?.dias.find((d) => d.id === lugar.diaId)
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
  // O que é igual em todas as trocas diz-se uma vez só, em cima.
  const comuns = trocas.length > 1 ? trocas[0].razoes.filter((r) => trocas.every((t) => t.razoes.includes(r))) : []

  const lugarEm = (x: typeof e, l: Lugar) => x.meses[chave].dias.find((d) => d.id === l.diaId)!.saidas.find((s) => s.id === l.saidaId)!.nomes
  const acabar = (dias: string[]) => { mudou(dias); fechar() }
  const por = (n: Nome) => {
    mudar((x) => { lugarEm(x, lugar)[lugar.indice] = n })
    const novo = textoNome(n, e.pessoas)
    dizer(novo && novo === esta ? `${novo} fica no dia ${numeroDia(dia.data)}, mesmo com outra proposta.` : novo ? `${novo} fica com o dia ${numeroDia(dia.data)}.` : `O dia ${numeroDia(dia.data)} ficou por atribuir.`, true)
    acabar([dia.id])
  }
  const trocar = (t: TrocaExplicada) => {
    mudar((x) => {
      lugarEm(x, lugar)[lugar.indice] = { d: t.vem.pessoa.id }
      lugarEm(x, { diaId: t.dia.id, saidaId: t.saida.id, indice: t.indice })[t.indice] = { d: t.vai.pessoa.id }
    })
    dizer(t.dia.data === dia.data ? `${t.vem.pessoa.nome} e ${t.vai.pessoa.nome} trocaram de lugar.` : `${t.vem.pessoa.nome} fica com o dia ${numeroDia(dia.data)} e ${t.vai.pessoa.nome} com o dia ${numeroDia(t.dia.data)}.`, true)
    acabar([dia.id, t.dia.id])
  }
  const juntar = () => {
    const d = novaPessoa(procura.trim())
    mudar((x) => {
      x.pessoas.push(d)
      lugarEm(x, lugar)[lugar.indice] = { d: d.id }
    })
    dizer(`${d.nome} ficou na lista de pessoas.`, true)
    acabar([dia.id])
  }

  const aVer = (k: string, p: Previa) => ({
    ver: fixo?.k === k,
    escolher: (ev: React.MouseEvent) => {
      clearTimeout(espera.current)
      rato.current = { x: ev.clientX, y: ev.clientY }
      const novo = fixo?.k === k ? undefined : { k, p }
      setFixo(novo); ver(novo?.p)
    },
    // Quando a lista se mexe por baixo do rato parado, o navegador diz que ele entrou noutra linha. Isso não conta.
    entrar: (ev: React.PointerEvent) => {
      if (ev.pointerType !== 'mouse' || (ev.clientX === rato.current.x && ev.clientY === rato.current.y)) return
      clearTimeout(espera.current)
      espera.current = setTimeout(() => ver(p), 90)
    },
    sair: (ev: React.PointerEvent) => {
      if (ev.pointerType !== 'mouse' || (ev.clientX === rato.current.x && ev.clientY === rato.current.y)) return
      clearTimeout(espera.current)
      espera.current = setTimeout(() => ver(fixo?.p), 180)
    },
  })
  const so = (d: string): Previa => ({ aqui: lugar, nome: { d } })
  const caixa = (
    <input
      className="procura" type="search" autoFocus={comTeclado} value={procura} placeholder="Procurar ou escrever outro nome" aria-label="Procurar ou escrever outro nome"
      onChange={(ev) => { setProcura(ev.target.value); setFixo(undefined); ver(undefined) }}
      onKeyDown={(ev) => { if (ev.key === 'Enter' && procura.trim()) { ev.preventDefault(); const p = filtrada[0]?.pessoa ?? outros[0]; por(p ? { d: p.id } : { t: procura.trim() }) } }}
    />
  )

  return (
    <Janela
      titulo={esta ? 'Trocar quem dirige' : 'Quem dirige'}
      sub={`${maiuscula(DIAS[data.getDay()])}, ${data.getDate()} de ${MESES[data.getMonth()]}, às ${saida.hora}${dia.locais[lugar.indice] ? `. ${dia.locais[lugar.indice]}` : ''}`}
      fechar={fechar}
      vista={!aoLado && <ProgramaCurto mes={mes} pessoas={e.pessoas} cfg={e.folha} aqui={lugar} previa={previa} />}
      rodape={!vazio(atual) && <Botao tipo="leve" onClick={() => por({})}>Deixar por atribuir</Botao>}
    >
      {esta && !procura && (
        <div className="porque-este">
          <button type="button" className="quem-esta" aria-expanded={verPorque} onClick={() => setVerPorque(!verPorque)}><span><small>Agora está</small><strong>{esta}</strong></span><Icone n="baixo" t={20} /></button>
          {avisos.map((a) => <p key={a.curto} className="contra"><Icone n="aviso" t={18} />{a.curto}</p>)}
          <Abre aberto={verPorque}>
            <p className="razoes">{daApp ? <Razoes l={razoesDe(e, dia, saida, lugar.indice, lista)} /> : <><span>{atual?.d ? 'Foi escolhido à mão' : 'Está escrito à mão e não é de nenhuma pessoa da lista'}</span>{troca && <span>{troca}</span>}</>}</p>
            {daApp && <Botao tipo="leve" icone="certo" onClick={() => por({ d: atual!.d })}>Fixar este nome</Botao>}
          </Abre>
        </div>
      )}
      {(aoLado || !!procura) && <div className="caixa-procura" key="procura">{caixa}</div>}
      {!procura && sugeridas.length > 0 && (
        <section className="trocar">
          <h3>{esta ? 'Pôr outra pessoa' : 'Sugestões'}</h3>
          <ul>
            {sugeridas.map((s) => { const [primeira, ...mais] = s.razoes; return (
              <Opcao key={s.c.pessoa.id} nome={s.c.pessoa.nome} sub={primeira} mais={mais} contra={s.contra} acao="Pôr" fazer={() => por({ d: s.c.pessoa.id })} {...aVer(s.c.pessoa.id, so(s.c.pessoa.id))} />
            ) })}
          </ul>
        </section>
      )}
      {!procura && trocas.length > 0 && (
        <section className="trocar">
          <h3>Trocar de dia</h3>
          {comuns.length > 0 && <p>{comuns.join('. ')}.</p>}
          <ul>
            {trocas.map((t) => (
              <Opcao key={t.saida.id + t.indice} nome={t.vem.pessoa.nome} sub={`Agora no ${t.quando}`} mais={t.razoes.filter((r) => !comuns.includes(r))} contra={t.contra} acao="Trocar" fazer={() => trocar(t)}
                {...aVer(t.saida.id + t.indice, { aqui: lugar, nome: { d: t.vem.pessoa.id }, la: { diaId: t.dia.id, saidaId: t.saida.id, indice: t.indice }, volta: { d: t.vai.pessoa.id } })} />
            ))}
          </ul>
        </section>
      )}
      {!procura && filtrada.length > 0 && <h3 className="os-outros">{sugeridas.length ? 'Os outros' : 'Ninguém está livre'}</h3>}
      {!aoLado && !procura && <div className="caixa-procura em-baixo" key="procura-baixo">{caixa}</div>}
      <ul className="candidatos escolher">
        {filtrada.map((c) => (
          <Opcao key={c.pessoa.id} nome={c.pessoa.nome} sub={razao(c, dia.data)} fraco={!!c.impedido || c.mesmoDia} atual={atual?.d === c.pessoa.id} acao="Pôr" fazer={() => por({ d: c.pessoa.id })} {...aVer(`l${c.pessoa.id}`, so(c.pessoa.id))} />
        ))}
        {(todos || procura) && outros.map((p) => (
          <Opcao key={p.id} nome={p.nome} sub="Não costuma dirigir" fraco atual={atual?.d === p.id} acao="Pôr" fazer={() => por({ d: p.id })} {...aVer(`l${p.id}`, so(p.id))} />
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

/** Uma pessoa que se pode escolher. A linha mostra como ficava, e o botão é que muda. */
function Opcao({ nome, sub, mais, contra, acao, fraco, atual, ver, escolher, entrar, sair, fazer }: { nome: string; sub?: string; mais?: string[]; contra?: string[]; acao: string; fraco?: boolean; atual?: boolean; ver: boolean; escolher: (ev: React.MouseEvent) => void; entrar: (ev: React.PointerEvent) => void; sair: (ev: React.PointerEvent) => void; fazer: () => void }) {
  return (
    <li className={`opcao ${ver ? 'a-ver' : ''} ${fraco ? 'fraco' : ''}`} aria-current={atual || undefined} onPointerEnter={atual ? undefined : entrar} onPointerLeave={atual ? undefined : sair}>
      <button type="button" className="ver" aria-pressed={ver} aria-label={`Ver como ficava com ${nome}`} disabled={atual} onClick={escolher}><strong>{nome}</strong>{sub && <small>{sub}</small>}</button>
      {atual ? <Icone n="certo" /> : <button type="button" className="fazer" aria-label={`${acao} ${nome}`} onClick={fazer}>{acao}</button>}
      {contra?.map((r) => <p key={r} className="contra"><Icone n="aviso" t={18} />{r}</p>)}
      {!!mais?.length && <Abre aberto={ver} className="razoes">{mais.map((r) => <span key={r}>{r}</span>)}</Abre>}
    </li>
  )
}
