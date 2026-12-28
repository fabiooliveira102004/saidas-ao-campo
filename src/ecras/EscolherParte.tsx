import { useEffect, useMemo, useState } from 'react'
import { novoId, paraIso } from '../dados/calendario'
import { comIndicacoes, perguntasDe, useIndicacoes, useSaber } from '../dados/indicacoes'
import { anotarResposta, contexto, deixarDeFazer, dizerDeMais, jaTem, possiveis, razoes, substituir, type Possivel } from '../dados/designar'
import { textoNome, vazio } from '../dados/distribuir'
import { useEstado } from '../dados/loja'
import { simples } from '../dados/nomes'
import { veIndicacoes } from '../dados/nuvem'
import { papelDe } from '../dados/papeis'
import { novaPessoa } from '../dados/pessoas'
import { recadosDaReuniao } from '../dados/recados'
import { dizerLado, nomeEm, porNome, respostaEm, tituloDaParte } from '../dados/reunioes'
import type { Designacao, Encontro, Estado, Nome } from '../dados/tipos'
import { usePode } from '../rotas'
import { Abre, avisar, Botao, Campo, dizer, Interruptor, Janela, logo, useLargo } from '../ui/base'
import { Icone } from '../ui/Icone'
import { Avisar } from './AvisarReuniao'
import { Opcao, useExperimentar } from './Opcao'
import { DIZ, type Lugar } from './ProgramaReuniao'
import { Razoes } from './Proposta'

/** Quantas sugestões aparecem com as razões à vista. */
const SUGESTOES = 4

interface Props {
  x: Encontro
  lugar: Lugar
  sub: string
  ver: (p?: Lugar & { nome: string }) => void
  /** Muda a reunião. Depois de publicada, quem entra se alguém recusar volta a ser escolhido. */
  alterar: (f: (x: Encontro, e: Estado) => void, fusao?: string) => void
  mudou: (l: Lugar[]) => void
  abrir: (l: Lugar) => void
  link?: string
  /** Abre a janela onde se diz quem faz o som, os microfones e os indicadores. */
  verEquipa: () => void
  fechar: () => void
}

/** Uma parte da reunião. Quem a faz, o que respondeu, quem mais a podia fazer e o que está escrito nela. */
export function EscolherParte({ x, lugar, sub, ver, alterar, mudou, abrir, link, verEquipa, fechar }: Props) {
  const e = useIndicacoes(useEstado()), comTeclado = useLargo(800), podeCriar = usePode('pessoas')
  const [procura, setProcura] = useState(''), [todos, setTodos] = useState(false), [verParte, setVerParte] = useState(false)
  const { aVer, largar } = useExperimentar(ver, `${lugar.parte} ${lugar.lado}`)
  useEffect(() => { setProcura(''); setTodos(false) }, [lugar.parte, lugar.lado])
  const parte = x.partes.find((p) => p.id === lugar.parte), { lado } = lugar
  const { c, lista } = useMemo(() => { const c = contexto(e, x); return { c, lista: parte ? possiveis(c, parte, lado) : [] } }, [e, x, parte, lado])
  const livres = lista.filter((p) => !p.impedido && p.pessoa.id !== (parte && nomeEm(parte, lado).d)), sabe = useSaber(e, x, parte ? livres.slice(0, SUGESTOES * 3).flatMap((p) => perguntasDe(parte, lado, p.pessoa.id)) : [])
  if (!parte) return null
  const papel = papelDe(parte.papel), atual = nomeEm(parte, lado), esta = vazio(atual) ? undefined : textoNome(atual, e.pessoas), eu = lista.find((p) => p.pessoa.id === atual.d)
  const resposta = respostaEm(e.aceites, x, parte.id, lado, atual.d), recado = resposta && resposta !== 'aceitou' ? recadosDaReuniao(e, x, link).find((r) => r.id === atual.d) : undefined
  const sugeridas = sabe ? livres.slice(0, SUGESTOES) : []
  const ocupados = livres.length ? [] : lista.filter((q) => q.ocupado)
  const p = simples(procura), outros = procura ? lista.filter((q) => simples(q.pessoa.nome).includes(p)) : [...(sabe ? livres.slice(SUGESTOES) : []), ...(todos ? lista.filter((q) => q.impedido && q.pessoa.id !== atual.d && !ocupados.includes(q)) : [])]
  const noSitio = (y: Encontro) => y.partes.find((q) => q.id === parte.id)!
  const por = (n: Nome) => {
    const ja = n.d ? jaTem(x, n.d, parte.id, lado) : []
    alterar((y) => porNome(noSitio(y), lado, n))
    const novo = textoNome(n, e.pessoas)
    if (ja.length) avisar(`${dizerDeMais(novo, [...ja, { parte, lado, nome: n }])}.`, true)
    else dizer(novo ? `${novo} fica com ${dizerLado(parte, lado)}.` : `${dizerLado(parte, lado)} ficou por escolher.`, true)
    mudou([lugar]); fechar()
  }
  /** Muita gente responde de viva voz ou por mensagem. Fica escrito como se tivesse respondido na app. */
  const respondeu = (pode: boolean) => {
    let entrou: string | undefined
    const id = atual.d!
    alterar((y, est) => {
      anotarResposta(est, y, parte.id, lado, id, pode)
      if (!pode) entrou = substituir(comIndicacoes(est), y, noSitio(y), lado)?.nome
    })
    dizer(pode ? `${esta} confirmou.` : entrou ? `${esta} não pode. Entrou ${entrou}.` : `${esta} não pode, e não há mais ninguém livre para esta parte.`, true)
    if (!pode) mudou([lugar])
  }
  /** Por ser mais velha ou por outra razão, já não conta com ela. Fica escrito nas indicações dos anciãos. */
  const deixou = () => {
    const id = atual.d!
    let entrou = ''
    alterar((y, est) => { deixarDeFazer(est, id, paraIso(new Date()), novoId); entrou = textoNome(nomeEm(noSitio(y), lado), est.pessoas) })
    dizer(`${esta} já não entra nas propostas.${entrou ? ` Entrou ${entrou}.` : ''}`, true)
    mudou([lugar])
  }
  const linha = (q: Possivel, comRazoes: boolean) => {
    const [primeira, ...mais] = razoes(c, q, parte, lado)
    return <Opcao key={q.pessoa.id} nome={q.pessoa.nome} sub={q.impedido ?? primeira} mais={comRazoes ? mais.filter((r) => r !== q.reparo) : undefined} contra={!q.impedido && comRazoes && q.reparo ? [q.reparo] : undefined} fraco={!!q.impedido} atual={q.pessoa.id === atual.d} acao="Pôr" fazer={() => por({ d: q.pessoa.id })} {...aVer(q.pessoa.id, { ...lugar, nome: q.pessoa.nome })} />
  }
  const juntar = () => {
    const nova = novaPessoa(procura.trim(), { entra: [] })
    alterar((y, est) => { est.pessoas.push(nova); porNome(noSitio(y), lado, { d: nova.id }) })
    dizer(`${nova.nome} ficou na lista de pessoas.`, true)
    mudou([lugar]); fechar()
  }
  const caixa = (
    <input className="procura" type="search" autoCorrect="off" autoComplete="off" spellCheck={false} {...logo(comTeclado)} value={procura} placeholder="Procurar ou escrever outro nome" aria-label="Procurar ou escrever outro nome" onChange={(ev) => { setProcura(ev.target.value); largar() }}
      onKeyDown={(ev) => { if (ev.key === 'Enter' && p) { ev.preventDefault(); por(outros[0] ? { d: outros[0].pessoa.id } : { t: procura.trim() }) } }} />
  )
  return (
    <Janela titulo={dizerLado(parte, lado)} procurar={caixa} sub={sub} fechar={fechar} rodape={!vazio(atual) && <Botao tipo="leve" onClick={() => por({})}>Deixar por escolher</Botao>}>
      {parte.com && <div className="opcoes vista lados" role="group" aria-label="Lugar">{([0, 1] as const).map((l) => <button type="button" key={l} aria-pressed={l === lado} onClick={() => abrir({ parte: parte.id, lado: l })}>{l ? papel.par : 'Quem faz'}<small>{textoNome(nomeEm(parte, l), e.pessoas) || 'Por escolher'}</small></button>)}</div>}
      {esta && !procura && (
        <div className="porque-este">
          <small>Agora está</small><h3>{esta}</h3>
          {resposta && <p className={`resposta ${resposta}`}><Icone n={DIZ[resposta].i} t={18} />{DIZ[resposta].t}</p>}
          {eu?.impedido && <p className="contra"><Icone n="aviso" t={18} />{eu.impedido}</p>}
          {eu && <p className="razoes"><Razoes l={atual.a ? razoes(c, eu, parte, lado) : ['Foi escolhido à mão']} /></p>}
          {x.publicado && atual.d && <div className="botoes">
            {resposta !== 'aceitou' && <Botao icone="certo" onClick={() => respondeu(true)}>Aceitou</Botao>}
            <Botao icone="fechar" onClick={() => respondeu(false)}>Não pode</Botao>
            {recado && <Avisar r={recado} />}
          </div>}
          {atual.a && !x.publicado && <Botao tipo="leve" icone="certo" onClick={() => por({ d: atual.d })}>Fixar este nome</Botao>}
          {eu && veIndicacoes() && !eu.impedido && <Botao tipo="leve" icone="evitar" onClick={deixou}>Já não faz designações</Botao>}
        </div>
      )}
      {!procura && sugeridas.length > 0 && <section className="trocar"><h3>{esta ? 'Pôr outra pessoa' : 'Sugestões'}</h3><ul>{sugeridas.map((q) => linha(q, true))}</ul></section>}
      {!procura && !livres.length && (papel.cargo && !esta && podeCriar
        ? <div className="faixa falta"><Icone n="pessoas" t={22} /><span>Ninguém está livre. Aqui só entra quem estiver marcado para isto.</span><Botao onClick={verEquipa}>Marcar quem faz</Botao></div>
        : <p className="nada">{['irmaos', 'irmas'].includes(papel.quem) ? 'Ninguém está livre. Vê se já disseste quem é irmão e quem é irmã.' : 'Ninguém está livre para esta parte.'}</p>)}
      {!procura && ocupados.length > 0 && <section className="trocar"><h3>Já têm outra responsabilidade</h3><p className="nada">A app não dá duas à mesma pessoa. Se quiseres, podes dar tu.</p><ul>{ocupados.map((q) => linha(q, false))}</ul></section>}
      {(outros.length > 0 || procura) && <><h3 className="os-outros">{procura ? 'Encontrados' : 'Os outros'}</h3><ul className="candidatos escolher">{outros.map((q) => linha(q, false))}</ul></>}
      {!procura && !todos && lista.some((q) => q.impedido) && <Botao tipo="leve" icone="pessoas" onClick={() => setTodos(true)}>Ver quem não pode e porquê</Botao>}
      {p && !e.pessoas.some((q) => simples(q.nome) === p) && <div className="novo-nome">{podeCriar && <Botao icone="mais" onClick={juntar}>{`Juntar ${procura.trim()} à lista`}</Botao>}<Botao tipo="leve" onClick={() => por({ t: procura.trim() })}>Usar só desta vez</Botao></div>}
      {!procura && <section className="a-parte">
        <button type="button" className="quem-esta" aria-expanded={verParte} onClick={() => setVerParte(!verParte)}><span><small>O que está escrito</small><strong>{tituloDaParte(parte)}</strong></span><Icone n="baixo" t={20} /></button>
        <Abre aberto={verParte}><EditarParte parte={parte} alterar={(f, fusao) => alterar((y) => f(noSitio(y)), fusao)} tirar={() => { alterar((y) => { y.partes = y.partes.filter((q) => q.id !== parte.id) }); dizer('A parte saiu desta reunião.', true); fechar() }} /></Abre>
      </section>}
    </Janela>
  )
}

/** O que está escrito numa parte. O tema do discurso público escolhe-se com o orador, por isso não aparece aqui. */
export function EditarParte({ parte, alterar, tirar }: { parte: Designacao; alterar: (f: (p: Designacao) => void, fusao?: string) => void; tirar: () => void }) {
  const papel = papelDe(parte.papel), texto = (k: 'titulo' | 'nota' | 'onde') => (ev: React.ChangeEvent<HTMLInputElement>) => { const v = ev.target.value; alterar((p) => { if (v) p[k] = v; else delete p[k] }, parte.id + k) }
  return (
    <div className="editar-parte">
      {papel.equipa ? <Campo rotulo="Posto" ajuda="Por exemplo a entrada. Fica igual nas semanas seguintes."><input type="text" maxLength={60} value={parte.onde ?? ''} onChange={texto('onde')} /></Campo> : <>
        {!papel.aMao && <Campo rotulo="Título"><input type="text" maxLength={200} value={parte.titulo ?? ''} placeholder={papel.t} onChange={texto('titulo')} /></Campo>}
        <Campo rotulo="Minutos"><input type="number" inputMode="numeric" min={1} max={180} value={parte.minutos ?? ''} onChange={(ev) => { const v = Math.min(180, Math.trunc(Number(ev.target.value))); alterar((p) => { if (v > 0) p.minutos = v; else delete p.minutos }, `${parte.id}minutos`) }} /></Campo>
        <Campo rotulo="Nota" ajuda="Por exemplo a lição da brochura, ou a congregação de quem vem discursar."><input type="text" maxLength={400} value={parte.nota ?? ''} onChange={texto('nota')} /></Campo>
        {papel.par && <Interruptor rotulo={`Tem ${papel.par.toLocaleLowerCase('pt')}`} valor={!!parte.com} mudar={(v) => alterar((p) => { if (v) p.com = {}; else delete p.com })} />}
      </>}
      <Botao tipo="perigo" icone="lixo" onClick={tirar}>Tirar esta parte</Botao>
    </div>
  )
}
