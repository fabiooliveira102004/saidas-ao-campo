import { useRef, useState } from 'react'
import { casar, conjuge } from '../dados/casamento'
import { estadoAtual, mudar, useEstado } from '../dados/loja'
import { sexoDe } from '../dados/papeis'
import { mesmoNome } from '../dados/pessoas'
import type { Pessoa } from '../dados/tipos'
import { Botao, dizer, Grupo, Opcoes } from '../ui/base'
import { EscolherPessoa } from './EscolherPessoa'

type Resposta = 'sim' | 'nao'
const SIM_NAO: { v: Resposta; t: string }[] = [{ v: 'sim', t: 'Sim' }, { v: 'nao', t: 'Não' }]
export const casadoOuCasada = (p: Pessoa) => ({ h: 'casado', m: 'casada', '': 'casado ou casada' })[sexoDe(p) ?? '']

/** Pergunta se é casado, se é com alguém da congregação, e com quem. Da congregação escolhe-se da lista e fica nas duas fichas. De fora escreve-se o nome, se se souber. */
export function Casamento({ pessoa }: { pessoa: Pessoa }) {
  const e = useEstado(), c = pessoa.casado, par = conjuge(e, pessoa), escrito = (c && c.t) || '', deFora = !!c && c.t !== undefined
  /** A segunda resposta, enquanto ainda não há nome nenhum que a diga. */
  const [disse, setDisse] = useState<Resposta>(), [escolher, setEscolher] = useState(false), [aEscrever, setAEscrever] = useState<string>()
  const daqui = par ? 'sim' : disse ?? (deFora ? 'nao' : undefined), nome = aEscrever ?? escrito
  /** Logo a seguir a dizer que é de fora ainda se vai escrever o nome. Só depois é que ficar vazio quer dizer que não se sabe. */
  const [tocou, setTocou] = useState<boolean>(), naoSei = !nome && (tocou ?? !disse), caixa = useRef<HTMLInputElement>(null)
  const naLista = nome.trim() ? e.pessoas.find((p) => p.id !== pessoa.id && mesmoNome(p.nome, nome)) : undefined

  const por = (com?: Pessoa['casado']) => {
    let soltos: string[] = []
    mudar((x) => { soltos = casar(x, pessoa.id, com) })
    setAEscrever(undefined)
    const outra = com && com.d ? estadoAtual().pessoas.find((p) => p.id === com.d)?.nome : undefined, resto = soltos.length ? `Na de ${soltos.join(' e na de ')} ficou por dizer.` : ''
    if (outra) dizer(`Ficou também na ficha de ${outra}. ${resto}`.trim(), true)
    else if (resto) dizer(`Já não estão ligados. ${resto.replace('Na de', 'Na ficha de')}`, true)
  }
  const casado = (v: Resposta) => {
    // Tocar outra vez no que está escolhido volta a deixar por dizer, mas nunca apaga o que se disse a seguir.
    if (v === 'nao') por(c === false ? undefined : false)
    else if (!c) por({})
    else if (!par && !deFora) por(undefined)
    if (v === 'nao' || c) setDisse(undefined)
  }
  const daCongregacao = (v: Resposta) => {
    setDisse(v)
    setTocou(undefined)
    // De fora fica logo guardado, porque o nome pode não se saber.
    if (v === 'nao') { if (!deFora) por({ t: '' }) } else { if (deFora && !escrito) por({}); setEscolher(true) }
  }
  const acabar = () => { const t = nome.trim(); if (aEscrever !== undefined && t !== escrito) por({ t }); setAEscrever(undefined) }
  const semNome = () => {
    setTocou(!naoSei)
    if (naoSei) { caixa.current?.focus(); return }
    setAEscrever(undefined)
    if (escrito) { por({ t: '' }); dizer(`${escrito} saiu da ficha.`, true) }
  }
  // Primeiro aparece quem pode ser. Os outros ficam no fim, para o caso de a ficha deles estar enganada.
  const sexo = sexoDe(pessoa), podeSer = e.pessoas.filter((p) => !conjuge(e, p) && p.casado !== false && !(sexo && sexoDe(p) === sexo)).map((p) => p.id)

  return (
    <div className="casamento">
      <Grupo rotulo={`É ${casadoOuCasada(pessoa)}?`}><Opcoes rotulo={`É ${casadoOuCasada(pessoa)}?`} opcoes={SIM_NAO} ativas={c ? ['sim'] : c === false ? ['nao'] : []} escolher={casado} /></Grupo>
      {c && <Grupo rotulo="Com alguém da congregação?"><Opcoes rotulo="Com alguém da congregação?" opcoes={SIM_NAO} ativas={daqui ? [daqui] : []} escolher={daCongregacao} /></Grupo>}
      {c && daqui === 'sim' && (
        <Grupo rotulo="Com quem" ajuda={par && 'Está escrito nas duas fichas.'}>
          {par ? <div className="com-quem"><strong>{par.nome}</strong><Botao tipo="leve" onClick={() => setEscolher(true)}>Mudar</Botao></div> : <Botao icone="pessoas" onClick={() => setEscolher(true)}>Escolher da lista</Botao>}
        </Grupo>
      )}
      {c && daqui === 'nao' && (
        <div className="de-fora">
          <Grupo rotulo="Com quem" ajuda="Pode ser de outra congregação, ou não ser de nenhuma.">
            <div className="opcoes nome-de-fora">
              <input ref={caixa} type="text" value={nome} maxLength={120} autoComplete="off" placeholder="Nome" aria-label="Com quem, nome da pessoa" onChange={(ev) => setAEscrever(ev.target.value)} onBlur={acabar} onKeyDown={(ev) => { if (ev.key === 'Enter') acabar() }} />
              <button type="button" aria-pressed={naoSei} onMouseDown={(ev) => ev.preventDefault()} onClick={semNome}>Não sei</button>
            </div>
          </Grupo>
          {naLista && <div className="faixa falta"><span>{naLista.nome} está na lista da congregação.</span><Botao onMouseDown={(ev) => ev.preventDefault()} onClick={() => { setDisse(undefined); por({ d: naLista.id }) }}>É essa pessoa</Botao></div>}
        </div>
      )}
      {escolher && (
        <EscolherPessoa titulo={`Com quem é ${casadoOuCasada(pessoa)}`} sub={pessoa.nome} ativas={par ? [par.id] : []} fora={[pessoa.id]} antes={podeSer}
          info={(id) => { const q = e.pessoas.find((p) => p.id === id), com = q && conjuge(e, q); return com && com.id !== pessoa.id ? `Com ${com.nome}` : '' }}
          escolher={(id) => { setDisse(undefined); if (id !== par?.id) por({ d: id }) }} fechar={() => { setEscolher(false); if (escrito) setDisse(undefined) }} />
      )}
    </div>
  )
}
