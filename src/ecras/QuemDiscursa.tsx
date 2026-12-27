import { useMemo, useState, type ReactNode } from 'react'
import { maiuscula, minuscula, novoId, paraIso } from '../dados/calendario'
import { anotarResposta, contexto, dizerDeMais, jaTem, porSuplentes, possiveis, razoes } from '../dados/designar'
import { textoNome } from '../dados/distribuir'
import { mapaDe } from '../dados/horario'
import { comIndicacoes, perguntasDe, useIndicacoes, useSaber } from '../dados/indicacoes'
import { mudar, useEstado } from '../dados/loja'
import { simples } from '../dados/nomes'
import { aConvidar, confirmarDiscurso, conviteDe, diaEMes, marcadoEm, marcarDiscurso, nomeDoOrador, porTema, temaRepetido, type Convidavel, type Marcado } from '../dados/oradores'
import { diaDaReuniao } from '../dados/recados'
import { DISCURSO, encontroDe, encontroNovo } from '../dados/reunioes'
import { paraWhatsApp, temWhatsApp } from '../dados/telefone'
import type { Encontro, Estado, Nome } from '../dados/tipos'
import { avisar, Botao, dizer, Janela, logo, useLargo } from '../ui/base'
import { Icone } from '../ui/Icone'
import { copiar } from './AvisarReuniao'
import { FichaOrador } from './FichaOrador'
import { Opcao, useExperimentar } from './Opcao'
import { CampoTema } from './Temas'

const SUGESTOES = 4, TEMAS = 6

/** Quem faz o discurso público num fim de semana. A mesma janela nas reuniões e nos oradores, para não haver duas maneiras. */
export function QuemDiscursa({ semana, ver, mudou, fechar, children }: { semana: string; /** Mostra no programa como ficava. */ ver?: (nome?: string) => void; mudou?: () => void; fechar: () => void; children?: ReactNode }) {
  const e = useIndicacoes(useEstado()), hoje = paraIso(new Date()), comTeclado = useLargo(800)
  const [procura, setProcura] = useState(''), [todos, setTodos] = useState(false), [verCasa, setVerCasa] = useState(false), [ficha, setFicha] = useState<string>()
  const { aVer, largar } = useExperimentar<string>(ver ?? (() => {}), semana)
  const m = marcadoEm(e, semana), l = useMemo(() => aConvidar(e, semana), [e, semana])
  const x = useMemo(() => encontroDe(e, semana, 'fim') ?? encontroNovo(e, semana, 'fim'), [e, semana]), parte = x.partes.find((p) => p.papel === DISCURSO)
  const { c, casa } = useMemo(() => { const c = contexto(e, x); return { c, casa: parte ? possiveis(c, parte, 0).filter((q) => !q.impedido && q.pessoa.id !== parte.quem.d) : [] } }, [e, x, parte])
  const sabe = useSaber(e, x, parte && (verCasa || procura) ? casa.slice(0, 20).flatMap((q) => perguntasDe(parte, 0, q.pessoa.id)) : [])
  if (!m) return null
  if (ficha) return <FichaOrador id={ficha} fechar={() => setFicha(undefined)} />
  const p = simples(procura), livres = l.filter((q) => !q.impedido && q.orador.id !== m.orador?.id)
  const sugeridos = p ? [] : livres.slice(0, SUGESTOES), outros = p ? l.filter((q) => simples(`${q.orador.nome} ${q.orador.congregacao ?? ''}`).includes(p)) : todos ? [...livres.slice(SUGESTOES), ...l.filter((q) => q.impedido)] : []
  const daCasa = !sabe ? [] : p ? casa.filter((q) => simples(q.pessoa.nome).includes(p)) : verCasa ? casa : []
  const existe = p && (e.oradores.some((o) => simples(o.nome) === p) || e.pessoas.some((q) => simples(q.nome) === p))

  /** Quem entra se alguém recusar depende de quem discursa. Acompanha sempre. */
  const alterar = (f: (e: Estado, y?: Encontro) => void, fusao?: string) => mudar((est) => {
    const y = encontroDe(est, semana, 'fim')
    f(est, y)
    if (!y || fusao) return
    if (y.publicado) porSuplentes(comIndicacoes(est), y)
  }, fusao)
  const por = (quem: { orador: string } | Nome | undefined, nome?: string) => {
    const ja = parte && quem && 'd' in quem && quem.d ? jaTem(x, quem.d, parte.id, 0) : []
    alterar((est) => marcarDiscurso(est, semana, quem))
    if (nome && ja.length) avisar(`${dizerDeMais(nome, [...ja, { parte: parte!, lado: 0, nome: {} }])}.`, true)
    else dizer(nome ? `${nome} fica com o discurso de ${diaEMes(m.data, hoje)}.` : 'O discurso ficou por convidar.', true)
    setProcura(''); largar(); mudou?.()
  }
  const confirmou = () => { alterar((est, y) => { confirmarDiscurso(est, semana, true); if (y?.publicado && m.pessoa && parte) anotarResposta(est, y, parte.id, 0, m.pessoa.id, true) }); dizer(`${m.nome} confirmou.`, true); mudou?.() }
  const naoPode = () => {
    alterar((est, y) => {
      // Fica escrito na ficha dele, para não voltar a aparecer neste dia.
      est.oradores.find((o) => o.id === m.orador?.id)?.fora.push({ id: novoId(), de: m.data, ate: m.data })
      if (y?.publicado && m.pessoa && parte) anotarResposta(est, y, parte.id, 0, m.pessoa.id, false)
      marcarDiscurso(est, semana)
    })
    dizer(`${m.nome} não pode. Escolhe outro orador.`, true); mudou?.()
  }
  const juntar = () => {
    const id = novoId(), nome = procura.trim()
    alterar((est) => { est.oradores.push({ id, nome, temas: [], semanas: [], fora: [] }); marcarDiscurso(est, semana, { orador: id }) })
    dizer(`${nome} ficou nos oradores e com este discurso.`, true)
    setProcura(''); largar(); mudou?.(); setFicha(id)
  }
  const linha = (q: Convidavel, comRazoes: boolean) => {
    const nome = nomeDoOrador(q.orador), [primeira, ...mais] = q.razoes, de = q.orador.congregacao
    return <Opcao key={q.orador.id} nome={nome} sub={[de, de ? minuscula(q.impedido ?? primeira) : q.impedido ?? primeira].filter(Boolean).join(', ')} mais={comRazoes ? mais : undefined} contra={!q.impedido && q.reparo ? [q.reparo] : undefined} fraco={!!q.impedido} atual={q.orador.id === m.orador?.id} acao="Pôr" fazer={() => por({ orador: q.orador.id }, nome)} {...aVer(q.orador.id, nome)} />
  }
  const caixa = (
    <input className="procura" type="search" autoCorrect="off" autoComplete="off" spellCheck={false} {...logo(comTeclado && !m.nome)} value={procura} placeholder="Procurar ou escrever outro nome" aria-label="Procurar ou escrever outro nome" onChange={(ev) => { setProcura(ev.target.value); largar() }} onKeyDown={(ev) => { if (ev.key !== 'Enter' || !p) return; ev.preventDefault(); if (outros[0]) por({ orador: outros[0].orador.id }, nomeDoOrador(outros[0].orador)); else if (daCasa[0]) por({ d: daCasa[0].pessoa.id }, daCasa[0].pessoa.nome); else juntar() }} />
  )
  return (
    <Janela titulo="Discurso público" procurar={caixa} sub={maiuscula(diaDaReuniao(m.data))} fechar={fechar} rodape={m.nome && <Botao tipo="leve" onClick={() => por(undefined)}>Deixar por convidar</Botao>}>
      {m.evento && <p className="faixa aviso-leve"><Icone n="evento" t={20} /><span>É a semana da {m.evento.charAt(0).toLocaleLowerCase('pt') + m.evento.slice(1)}. O discurso costuma ser dele.</span></p>}
      {m.nome && !p && (
        <div className="porque-este">
          <small>Agora está</small><h3>{m.nome}</h3>
          {(m.orador?.congregacao || m.pessoa) && <p>{m.pessoa ? 'É da congregação' : `Vem da congregação ${m.orador!.congregacao}`}</p>}
          <p className={`resposta ${m.confirmado ? 'aceitou' : 'espera'}`}><Icone n={m.confirmado ? 'certo' : 'espera'} t={18} />{m.confirmado ? 'Já confirmou' : 'Ainda não confirmou'}</p>
          <div className="botoes">
            {!m.confirmado && <Convidar m={m} />}
            {!m.confirmado && <Botao icone="certo" onClick={confirmou}>Confirmou</Botao>}
            <Botao icone="fechar" onClick={naoPode}>Não pode</Botao>
            {m.orador && <Botao tipo="leve" icone="orador" onClick={() => setFicha(m.orador!.id)}>Ver a ficha</Botao>}
          </div>
          <Tema m={m} mudar={(v) => alterar((est) => porTema(est, semana, v), `tema${semana}`)} />
        </div>
      )}
      {!l.length && !p && !m.nome && <p className="nada">Ainda não há oradores na lista. Escreve o nome de quem vais convidar e junta-o.</p>}
      {sugeridos.length > 0 && <section className="trocar"><h3>{m.nome ? 'Convidar outro' : 'Quem convidar'}</h3><ul>{sugeridos.map((q) => linha(q, true))}</ul></section>}
      {outros.length > 0 && <><h3 className="os-outros">{p ? 'Oradores' : 'Os outros'}</h3><ul className="candidatos escolher">{outros.map((q) => linha(q, false))}</ul></>}
      {!p && !todos && l.length > sugeridos.length + Number(!!m.orador) && <Botao tipo="leve" icone="orador" onClick={() => setTodos(true)}>Ver todos os oradores</Botao>}
      {!p && !verCasa && casa.length > 0 && <Botao tipo="leve" icone="pessoas" onClick={() => setVerCasa(true)}>Alguém da congregação</Botao>}
      {daCasa.length > 0 && parte && <><h3 className="os-outros">Da congregação</h3><ul className="candidatos escolher">{daCasa.map((q) => <Opcao key={q.pessoa.id} nome={q.pessoa.nome} sub={razoes(c, q, parte, 0)[0]} acao="Pôr" fazer={() => por({ d: q.pessoa.id }, q.pessoa.nome)} {...aVer(q.pessoa.id, textoNome({ d: q.pessoa.id }, e.pessoas))} />)}</ul></>}
      {p && !existe && <div className="novo-nome"><Botao icone="mais" onClick={juntar}>{`Juntar ${procura.trim()} aos oradores`}</Botao><Botao tipo="leve" onClick={() => por({ t: procura.trim() }, procura.trim())}>Usar só desta vez</Botao></div>}
      {!p && children}
    </Janela>
  )
}

/** Abre a conversa com o convite já escrito. Quem o envia é quem está a usar a app. */
function Convidar({ m }: { m: Marcado }) {
  const e = useEstado(), t = conviteDe(m, mapaDe(e, m.local)), tel = m.orador?.telefone ?? m.pessoa?.telefone
  return temWhatsApp(tel)
    ? <a className="botao" href={paraWhatsApp(tel!, t)} target="_blank" rel="noopener noreferrer"><Icone n="mensagem" t={20} />Convidar</a>
    : <Botao icone="copiar" onClick={() => void copiar(t, 'Convite copiado.')}>Copiar convite</Botao>
}

function Tema({ m, mudar: por }: { m: Marcado; mudar: (v: string) => void }) {
  const e = useEstado(), tem = m.orador?.temas ?? [], temas = [...tem.filter((t) => !temaRepetido(e, t, m.semana)), ...tem.filter((t) => temaRepetido(e, t, m.semana))], [todos, setTodos] = useState(false), repetido = temaRepetido(e, m.tema ?? '', m.semana), hoje = paraIso(new Date())
  return (
    <div className="o-tema">
      <CampoTema valor={m.tema ?? ''} semana={m.semana} mudar={por} />
      {repetido && <p className="contra"><Icone n="aviso" t={18} />{repetido < m.data ? 'Este discurso já foi feito' : 'Este discurso está marcado'} a {diaEMes(repetido, hoje)}.</p>}
      {temas.length > 0 && <div className="opcoes miudas temas" role="group" aria-label="Discursos que tem">{(todos ? temas : temas.slice(0, TEMAS)).map((t) => { const feito = temaRepetido(e, t, m.semana); return <button type="button" key={t} aria-pressed={t === m.tema} onClick={() => por(t === m.tema ? '' : t)}><span>{t}{feito && <small>{`Ouvido a ${diaEMes(feito, hoje)}`}</small>}</span></button> })}{!todos && temas.length > TEMAS && <button type="button" className="outro" onClick={() => setTodos(true)}>Mais {temas.length - TEMAS}</button>}</div>}
    </div>
  )
}
