import { useState } from 'react'
import { paraIso } from '../dados/calendario'
import { mudar, useEstado } from '../dados/loja'
import { acertarOrador, diaEMes, nomeDoOrador, ORDINAIS, tirarOrador, visitasDe } from '../dados/oradores'
import { arrumar, marcar } from '../dados/telefone'
import type { Orador } from '../dados/tipos'
import { Botao, Campo, CampoData, dizer, Grupo, Janela, Opcoes } from '../ui/base'
import { Ausencias, Contactar } from './Pessoas'

/** Tudo o que se sabe de um orador. Quando pode, o que tem preparado e quando já veio. */
export function FichaOrador({ id, fechar }: { id: string; fechar: () => void }) {
  const e = useEstado(), hoje = paraIso(new Date()), o = e.oradores.find((x) => x.id === id), [temas, setTemas] = useState(() => o?.temas.join('\n') ?? '')
  if (!o) return null
  const alterar = (f: (o: Orador) => void, fusao?: string, noPrograma = false) => mudar((x) => { f(x.oradores.find((y) => y.id === id)!); if (noPrograma) acertarOrador(x, id) }, fusao && `orador${id}${fusao}`)
  const escrever = (k: 'congregacao' | 'telefone' | 'nota' | 'veio', v: string) => alterar((y) => { if (v) y[k] = v; else delete y[k] }, k, k === 'congregacao')
  const visitas = visitasDe(e, id), congregacoes = [...new Set(e.oradores.map((y) => y.congregacao).filter(Boolean))].sort()
  const historia = [...visitas.map((v) => ({ data: v.data, t: v.tema ?? '' })), ...(o.veio && !visitas.some((v) => v.data === o.veio) ? [{ data: o.veio, t: '' }] : [])].sort((a, b) => b.data.localeCompare(a.data))
  const tirar = () => { const nome = nomeDoOrador(o); fechar(); mudar((x) => tirarOrador(x, id, hoje)); dizer(`${nome} saiu da lista de oradores.`, true) }
  return (
    <Janela titulo={nomeDoOrador(o)} sub={o.congregacao ? `Congregação ${o.congregacao}` : undefined} fechar={fechar} rodape={<Botao tipo="perigo" icone="lixo" onClick={tirar}>Tirar da lista</Botao>}>
      <Contactar telefone={o.telefone} />
      <Campo rotulo="Nome"><input type="text" value={o.nome} maxLength={80} autoComplete="off" onChange={(ev) => { const v = ev.target.value; alterar((y) => { y.nome = v }, 'nome', true) }} /></Campo>
      <Campo rotulo="Congregação" ajuda="De onde vem. Aparece no programa ao lado do discurso."><input type="text" list="congregacoes" value={o.congregacao ?? ''} maxLength={80} autoComplete="off" onChange={(ev) => escrever('congregacao', ev.target.value)} /></Campo>
      <datalist id="congregacoes">{congregacoes.map((c) => <option key={c} value={c} />)}</datalist>
      <Campo rotulo="Telefone" ajuda={o.telefone && !marcar(o.telefone) ? 'Parece faltar algum algarismo.' : 'Só o vê quem faz as designações.'}><input type="tel" inputMode="tel" autoComplete="off" maxLength={30} value={o.telefone ?? ''} placeholder="912 345 678" onChange={(ev) => escrever('telefone', ev.target.value.replace(/[^\d+ ]/g, ''))} onBlur={(ev) => { const v = arrumar(ev.target.value); if (v !== (o.telefone ?? '')) escrever('telefone', v) }} /></Campo>
      <Grupo rotulo="Em que fins de semana do mês pode" ajuda={o.semanas.length ? undefined : 'Sem escolher nenhum, conta que pode em todos.'}><Opcoes rotulo="Fins de semana do mês" opcoes={ORDINAIS} ativas={o.semanas} escolher={(v) => alterar((y) => { y.semanas = y.semanas.includes(v) ? y.semanas.filter((n) => n !== v) : [...y.semanas, v].sort() })} /></Grupo>
      <Grupo rotulo="Quando não pode"><Ausencias lista={o.fora} mudar={(f, fusao) => alterar((y) => f(y.fora), fusao)} /></Grupo>
      <Campo rotulo="Discursos que tem" ajuda="Um por linha, com o número ou o título. Depois é só escolher."><textarea className="colar" rows={4} value={temas} onChange={(ev) => { const v = ev.target.value; setTemas(v); alterar((y) => { y.temas = [...new Set(v.split('\n').map((t) => t.trim()).filter(Boolean))] }, 'temas') }} /></Campo>
      <CampoData rotulo="Última vez que veio, se foi antes de usares a app" valor={o.veio ?? ''} limpa mudar={(v) => escrever('veio', v)} />
      <Campo rotulo="Nota" ajuda="Por exemplo se precisa de boleia, ou com quem se combina."><input type="text" value={o.nota ?? ''} maxLength={400} onChange={(ev) => escrever('nota', ev.target.value)} /></Campo>
      {historia.length > 0 && <Grupo rotulo="Quando vem e quando veio"><ul className="visitas">{historia.map((v) => <li key={v.data} className={v.data >= hoje ? 'por-vir' : ''}><strong>{diaEMes(v.data, hoje)}</strong><span>{v.t || (v.data >= hoje ? 'Tema por escolher' : 'Sem tema escrito')}</span></li>)}</ul></Grupo>}
    </Janela>
  )
}
