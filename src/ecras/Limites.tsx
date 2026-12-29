import { useState } from 'react'
import { novoId, paraIso } from '../dados/calendario'
import { valeLimite } from '../dados/designar'
import { mudar, useEstado } from '../dados/loja'
import { DA_CONGREGACAO, haDirigente, papelDe, podeFazer } from '../dados/papeis'
import type { Estado, Limite } from '../dados/tipos'
import { Abre, Botao, BotaoIcone, Campo, CampoData, Grupo, Interruptor, Janela } from '../ui/base'
import { Icone } from '../ui/Icone'
import { EscolherPessoa } from './EscolherPessoa'
import { PartesPorReuniao } from './PartesPorReuniao'

const nomeDe = (e: Estado, id: string | undefined) => e.pessoas.find((p) => p.id === id)?.nome ?? ''
/** O que está escrito sobre uma pessoa, em poucas palavras. As que são de duas aparecem nas duas. */
export function resumoLimites(e: Estado, id: string, hoje = paraIso(new Date())): string[] {
  return e.limites.filter((l) => (l.pessoa === id || l.com === id) && valeLimite(l, hoje)).map((l) =>
    l.tipo === 'nada' ? 'Não faz designações' : l.tipo === 'par' ? `Não fica com ${nomeDe(e, l.pessoa === id ? l.com : l.pessoa)}` : l.tipo === 'papeis' ? `Não faz ${(l.papeis ?? []).map((p) => nomeDoPapel(p).toLocaleLowerCase('pt')).join(', ') || 'algumas partes'}` : l.nota ?? '')
    .filter(Boolean)
}

/** O que só veem os anciãos e quem administra a app. O algoritmo respeita-o sem dizer a ninguém porquê. */
export function LimitesDaPessoa({ id, semTitulo }: { id: string; semTitulo?: boolean }) {
  const e = useEstado(), pessoa = e.pessoas.find((p) => p.id === id), [comQuem, setComQuem] = useState(false), eu = nomeDe(e, id).split(' ')[0]
  const meus = e.limites.filter((l) => l.pessoa === id), de = (t: Limite['tipo']) => meus.find((l) => l.tipo === t), nada = de('nada'), papeis = de('papeis')?.papeis ?? [], nota = de('nota')?.nota ?? ''
  const pares = e.limites.filter((l) => l.tipo === 'par' && (l.pessoa === id || l.com === id))
  const por = (t: Limite['tipo'], mais: Partial<Limite> | undefined, fusao = '') => mudar((x) => {
    const l = x.limites.find((y) => y.pessoa === id && y.tipo === t)
    if (!mais) x.limites = x.limites.filter((y) => y !== l)
    else if (l) Object.assign(l, mais)
    else x.limites.push({ id: novoId(), pessoa: id, tipo: t, ...mais })
  }, fusao && id + fusao)
  return (
    <section className="so-anciaos">
      <div className="quem-ve"><Icone n="cadeado" t={22} /><div>{!semTitulo && <h3>Só veem os anciãos e quem administra a app</h3>}<p>{semTitulo && 'Só veem isto os anciãos e quem administra a app. '}A app respeita isto ao escolher os nomes. Os outros só leem que a pessoa não está disponível.</p></div></div>
      <Interruptor rotulo="Não faz designações" valor={!!nada} mudar={(v) => por('nada', v ? {} : undefined)} />
      <Abre aberto={!!nada}>{nada && <CampoData rotulo="Até quando, se for só por uns tempos" valor={nada.ate ?? ''} limpa mudar={(v) => mudar((x) => { const l = x.limites.find((y) => y.id === nada.id)!; if (v) l.ate = v; else delete l.ate })} />}</Abre>
      <Grupo rotulo="Não fica na mesma parte com">
        <ul className="pares">
          {pares.map((l) => { const outra = nomeDe(e, l.pessoa === id ? l.com : l.pessoa); return <li key={l.id}>{outra}<BotaoIcone icone="fechar" rotulo={`Tirar ${outra}`} onClick={() => mudar((x) => { x.limites = x.limites.filter((y) => y.id !== l.id) })} /></li> })}
          <li className="mais"><Botao tipo="leve" icone="mais" onClick={() => setComQuem(true)}>Escolher pessoa</Botao></li>
        </ul>
      </Grupo>
      <Grupo rotulo="Partes que não faz" ajuda="Só aparecem as que a app lhe pode dar. Toca nas que não deve fazer.">
        {pessoa && <PartesPorReuniao nao pessoa={pessoa} partes={DA_CONGREGACAO} cabe={(v) => podeFazer(pessoa, v, haDirigente(e.pessoas))} tem={(v) => papeis.includes(v)} tocar={(v) => { const l = papeis.includes(v) ? papeis.filter((y) => y !== v) : [...papeis, v]; por('papeis', l.length ? { papeis: l } : undefined) }} />}
      </Grupo>
      <Campo rotulo="Nota" ajuda="Só para não esquecer. A app não a usa para escolher."><input type="text" maxLength={400} value={nota} onChange={(ev) => por('nota', ev.target.value ? { nota: ev.target.value } : undefined, 'nota')} /></Campo>
      {comQuem && <EscolherPessoa titulo={`${eu} não fica na mesma parte com`} podeCriar={false} ativas={pares.map((l) => (l.pessoa === id ? l.com! : l.pessoa))} fechar={() => setComQuem(false)} escolher={(outra) => { if (outra !== id && !pares.some((l) => l.pessoa === outra || l.com === outra)) mudar((x) => { x.limites.push({ id: novoId(), pessoa: id, tipo: 'par', com: outra }) }) }} />}
    </section>
  )
}
/** Há dois presidentes e dois leitores. Numa lista de todos os papéis tem de se perceber de que reunião são. */
export const nomeDoPapel = (v: string) => (v === 'presidente-meio' ? 'Presidente do meio da semana' : v === 'presidente-fim' ? 'Presidente do fim de semana' : papelDe(v).t)

/** Todas as indicações da congregação juntas. */
export function Limites({ fechar }: { fechar: () => void }) {
  const e = useEstado(), [quem, setQuem] = useState<string>(), [juntar, setJuntar] = useState(false)
  const com = e.pessoas.map((p) => ({ p, l: resumoLimites(e, p.id) })).filter((x) => x.l.length).sort((a, b) => a.p.nome.localeCompare(b.p.nome, 'pt'))
  if (quem) return <Janela titulo={nomeDe(e, quem)} fechar={() => setQuem(undefined)}><LimitesDaPessoa id={quem} /></Janela>
  return (
    <Janela titulo="Indicações dos anciãos" sub="Só as veem os anciãos e quem administra a app. A app salta estes nomes ao propor, e aos outros diz só que a pessoa não está disponível." fechar={fechar} rodape={<Botao icone="mais" onClick={() => setJuntar(true)}>Juntar</Botao>}>
      {com.length ? <ul className="candidatos">{com.map(({ p, l }) => <li key={p.id}><button type="button" onClick={() => setQuem(p.id)}><span className="nome">{p.nome}</span><span className="razao">{l.join('. ')}</span><Icone n="direita" t={18} /></button></li>)}</ul> : <p className="nada">Ainda não há nenhuma. Podes dizer que alguém não faz designações, que não faz certas partes ou que não fica com outra pessoa.</p>}
      {juntar && <EscolherPessoa titulo="Sobre quem" podeCriar={false} ativas={[]} fechar={() => setJuntar(false)} escolher={setQuem} />}
    </Janela>
  )
}
