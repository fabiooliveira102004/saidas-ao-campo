import { useMemo, useState } from 'react'
import { agrupar, deIso, DIAS, maiuscula, MESES, quandoE } from '../dados/calendario'
import { escolhivel } from '../dados/cargos'
import { impedimentoNoLugar, textoNome } from '../dados/distribuir'
import { agoraMesmo, dizDia, dizerIda, emAberto, idaDe, ultimasIdas, type PorConfirmar, type Resultado } from '../dados/idas'
import { mudar, useEstado } from '../dados/loja'
import { simples } from '../dados/nomes'
import { dirige } from '../dados/participa'
import type { Estado, Ida, Nome } from '../dados/tipos'
import { Botao, dizer, Janela, logo, useLargo } from '../ui/base'
import { Icone } from '../ui/Icone'
import type { Lugar } from '../dados/previa'

/** O que se sabe desta saída, em poucas palavras. Nada se ainda ninguém disse. */
export const dizIda = (x: Ida | undefined, e: Pick<Estado, 'pessoas'>) => (!x ? '' : x.foi ? 'Foi' : x.quem ? `Não foi, foi ${textoNome(x.quem, e.pessoas)}` : x.ninguem ? 'Não foi ninguém' : 'Não foi. Falta dizer quem foi')

const gravar = (chave: string, l: Lugar, r?: Resultado) => mudar((x) => {
  const m = x.meses[chave], n = m?.dias.find((d) => d.id === l.diaId)?.saidas.find((s) => s.id === l.saidaId)?.nomes[l.indice]
  if (n) dizerIda(m, l.saidaId, n, r)
})
const oLugar = (x: PorConfirmar): Lugar => ({ diaId: x.dia.id, saidaId: x.saida.id, indice: x.indice })

/** Foi ou não foi. Tocar outra vez no que está escolhido volta a deixar por confirmar. */
function FoiOuNao({ quem, ida, foi, naoFoi, tirar }: { quem: string; ida?: Ida; foi: () => void; naoFoi: () => void; tirar: () => void }) {
  return (
    <div className="foi-ou-nao" role="group" aria-label={`${quem} foi?`}>
      <button type="button" className="sim" aria-pressed={!!ida?.foi} onClick={ida?.foi ? tirar : foi}><Icone n="certo" t={18} />Foi</button>
      <button type="button" className="nao" aria-pressed={!!ida && !ida.foi} onClick={naoFoi}><Icone n="fechar" t={18} />Não foi</button>
    </div>
  )
}

/** Uma saída que já passou. Diz-se se a pessoa foi e, se não foi, quem foi no lugar dela. */
export function QuemFoi({ chave, lugar, fechar, emendar, naoFoi }: { chave: string; lugar: Lugar; fechar: () => void; /** Quem estava marcado está mal escrito no programa. */ emendar?: () => void; /** Abre já a perguntar quem foi no lugar. */ naoFoi?: boolean }) {
  const e = useEstado(), comTeclado = useLargo(800), [procura, setProcura] = useState('')
  const [perguntar, setPerguntar] = useState(!!naoFoi)
  const mes = e.meses[chave], dia = mes?.dias.find((d) => d.id === lugar.diaId), saida = dia?.saidas.find((s) => s.id === lugar.saidaId), nome = saida?.nomes[lugar.indice]
  const gente = useMemo(() => {
    if (!dia || !saida) return []
    // Quem estava noutra saída à mesma hora não foi a esta. Aparece no fim, porque às vezes o programa é que mudou.
    const ocupados = new Set(mes.dias.filter((d) => d.data === dia.data && !d.anulado).flatMap((d) => d.saidas.filter((s) => s.hora === saida.hora).flatMap((s) => s.nomes.map((n) => n.d))))
    return e.pessoas.filter((p) => p.id !== nome?.d).map((p) => {
      const vai = dirige(p) && escolhivel(p), porque = ocupados.has(p.id) ? 'Estava marcado para a mesma hora' : !vai ? 'Não costuma dirigir' : impedimentoNoLugar(e, p, dia, saida.hora, lugar.indice) ?? ''
      return { p, porque, ordem: ocupados.has(p.id) ? 2 : !vai ? 3 : porque ? 1 : 0 }
    }).sort((a, b) => a.ordem - b.ordem || a.p.nome.localeCompare(b.p.nome, 'pt'))
  }, [e, mes, dia, saida, nome, lugar.indice])
  if (!dia || !saida || !nome) return null
  const ida = idaDe(mes, saida.id, nome), quem = textoNome(nome, e.pessoas), falta = !!ida && !ida.foi, local = dia.locais[lugar.indice]
  const aEscolher = perguntar || falta, q = simples(procura), lista = gente.filter((x) => (q ? simples(x.p.nome).includes(q) : x.ordem < 3)), exato = e.pessoas.some((p) => simples(p.nome) === q)
  const por = (r: Resultado, texto: string) => { gravar(chave, lugar, r); dizer(texto, true); fechar() }
  const foi = (n: Nome) => { const outro = textoNome(n, e.pessoas); por({ foi: false, quem: n }, `${outro} foi no lugar de ${quem}. A app já conta com isso.`) }
  return (
    <Janela titulo={quem} sub={`${maiuscula(DIAS[deIso(dia.data).getDay()])}, ${dizDia(dia.data)}, às ${saida.hora}${local ? `. ${local}` : ''}`} fechar={fechar}
      rodape={emendar && <Botao tipo="leve" onClick={emendar}>Emendar o programa</Botao>}>
      <FoiOuNao quem={quem} ida={ida ?? (perguntar ? { id: '', saida: '', era: {}, foi: false } : undefined)} foi={() => por({ foi: true }, `${quem} foi, no dia ${dizDia(dia.data)}.`)}
        naoFoi={() => { if (aEscolher) { setPerguntar(false); if (falta) { gravar(chave, lugar); dizer('Voltou a ficar por confirmar.', true) } } else { setPerguntar(true); gravar(chave, lugar, { foi: false }) } }}
        tirar={() => { gravar(chave, lugar); dizer('Voltou a ficar por confirmar.', true) }} />
      {!aEscolher ? <p className="nota-ida">{ida?.foi ? 'Está confirmado. Toca outra vez em Foi para voltar a deixar por confirmar.' : 'Se não foi, dizes a seguir quem foi no lugar.'} Isto não aparece na folha nem a quem só vê o programa.</p> : (
        <section className="no-lugar">
          <h3>Quem foi no lugar?</h3>
          <input className="procura" type="search" autoCorrect="off" autoComplete="off" spellCheck={false} {...logo(comTeclado)} value={procura} placeholder="Procurar ou escrever outro nome" aria-label="Procurar ou escrever quem foi no lugar" onChange={(ev) => setProcura(ev.target.value)}
            onKeyDown={(ev) => { if (ev.key === 'Enter' && procura.trim()) { ev.preventDefault(); foi(lista[0] ? { d: lista[0].p.id } : { t: procura.trim() }) } }} />
          {!q && <button type="button" className="ninguem" aria-pressed={!!ida?.ninguem} onClick={() => por({ foi: false, ninguem: true }, `Fica dito que não foi ninguém no dia ${dizDia(dia.data)}.`)}><Icone n="evitar" t={20} />Não foi ninguém{ida?.ninguem && <Icone n="certo" t={20} />}</button>}
          <ul className="candidatos">
            {lista.map(({ p, porque }) => { const este = ida?.quem?.d === p.id; return (
              <li key={p.id}><button type="button" className={porque ? 'fraco' : ''} aria-current={este || undefined} onClick={() => foi({ d: p.id })}><span className="nome">{p.nome}</span>{porque && <span className="razao">{porque}</span>}{este && <Icone n="certo" />}</button></li>
            ) })}
          </ul>
          {procura.trim() && !exato && <Botao icone="mais" onClick={() => foi({ t: procura.trim() })}>{`Foi ${procura.trim()}`}</Botao>}
          {!q && gente.some((x) => x.ordem === 3) && <p className="nota-ida">Quem não costuma dirigir aparece quando o procuras pelo nome.</p>}
        </section>
      )}
    </Janela>
  )
}

/** Uma saída já passada, com as duas respostas à mão. */
export function LinhaIda({ x, comDia, perguntar }: { x: PorConfirmar; comDia?: boolean; perguntar: (x: PorConfirmar) => void }) {
  const e = useEstado(), quem = textoNome(x.nome, e.pessoas), local = x.dia.locais[x.indice], l = oLugar(x), falta = x.ida && !x.ida.foi
  return (
    <li className="ida" data-linha={l.saidaId + l.indice}>
      <span><b className={falta ? 'faltou' : ''}>{quem}</b><small>{[comDia && quandoE(x.dia.data), `às ${x.saida.hora}`, local].filter(Boolean).join(', ')}</small>{falta && <small className="no-lugar-de">{dizIda(x.ida, e).replace('Não foi, foi', 'Foi').replace('Não foi. ', '')}</small>}</span>
      <FoiOuNao quem={quem} ida={x.ida} foi={() => { gravar(x.chave, l, { foi: true }); if (comDia) dizer(`${quem} foi, no dia ${dizDia(x.dia.data)}.`, true) }} naoFoi={() => { if (!falta) gravar(x.chave, l, { foi: false }); perguntar(x) }} tirar={() => gravar(x.chave, l)} />
    </li>
  )
}

/** As saídas das últimas quatro semanas, para se dizer de seguida quem foi. */
export function ConfirmarIdas({ chave, fechar }: { chave?: string; fechar: () => void }) {
  const e = useEstado(), [agora] = useState(agoraMesmo), [aberta, setAberta] = useState<PorConfirmar>()
  const l = useMemo(() => ultimasIdas(e, agora, chave), [e, agora, chave]), semResposta = l.filter((x) => !x.ida), faltam = l.filter((x) => emAberto(x.ida)).length
  const todos = () => {
    mudar((x) => { for (const y of semResposta) dizerIda(x.meses[y.chave], y.saida.id, y.nome, { foi: true }) })
    dizer(semResposta.length === 1 ? 'Ficou confirmada.' : `Ficaram confirmadas ${semResposta.length} saídas.`, true)
  }
  return (
    <Janela titulo="Quem foi" sub={faltam ? `${faltam === 1 ? '1 saída' : `${faltam} saídas`} por confirmar` : 'Está tudo confirmado'} fechar={fechar}
      rodape={semResposta.length > 0 && <Botao icone="certo" onClick={todos}>{semResposta.length === 1 ? 'Foi' : semResposta.length === l.length ? 'Foram todos' : 'Os outros foram'}</Botao>}>
      <p className="nota-ida">Diz primeiro quem faltou, e depois confirmas os outros de uma vez. Quem foi no lugar passa a contar como tendo dirigido.</p>
      <div className="lista-idas">
        {agrupar(l, (x) => x.dia.data).map(([data, doDia]) => (
          <section key={data}><h3>{maiuscula(DIAS[deIso(data).getDay()])}, {deIso(data).getDate()} de {MESES[deIso(data).getMonth()]}</h3><ul>{doDia.map((x) => <LinhaIda key={x.saida.id + x.indice} x={x} perguntar={setAberta} />)}</ul></section>
        ))}
      </div>
      {!l.length && <p className="nada">Não há saídas nas últimas quatro semanas.</p>}
      {aberta && <QuemFoi chave={aberta.chave} lugar={oLugar(aberta)} naoFoi fechar={() => setAberta(undefined)} />}
    </Janela>
  )
}

/** Quantas faltam dizer. Conta também aquelas em que falta dizer quem foi no lugar. */
export const porDizer = (e: Estado, chave?: string) => ultimasIdas(e, agoraMesmo(), chave).filter((x) => emAberto(x.ida))
