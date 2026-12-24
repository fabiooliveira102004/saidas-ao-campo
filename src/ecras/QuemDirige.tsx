import { useMemo, useState } from 'react'
import { DIAS, deIso, maiuscula, nomeMes, numeroDia, paraIso, partesMes } from '../dados/calendario'
import { dizNovo, textoNome, type Uso } from '../dados/distribuir'
import { faltas, idaDe } from '../dados/idas'
import { useEstado } from '../dados/loja'
import { participacaoNasSaidas, type Comparado, type Linha } from '../dados/participacao'
import { Botao, Janela, Opcoes, useLargo } from '../ui/base'
import { EditarPessoa } from './Pessoas'

const vezes = (n: number) => (n === 1 ? '1 saída' : `${n} saídas`)
const inteiro = (n: number) => (n < .5 ? 'nenhuma' : n < 1.5 ? '1' : String(Math.round(n)))
const PARTES: { v: Comparado; t: string }[] = [{ v: 'menos', t: 'Têm dirigido menos' }, { v: 'mais', t: 'Têm dirigido mais' }, { v: 'normal', t: 'Perto do normal' }]

/** Quem dirigiu mais e menos, para se ter uma noção antes de fazer o mês seguinte. */
export function QuemDirige() {
  const e = useEstado(), largo = useLargo(800), hoje = paraIso(new Date())
  const [meses, setMeses] = useState(6)
  const [tudo, setTudo] = useState(false)
  const [aberta, setAberta] = useState<string>(), [ficha, setFicha] = useState<string>()
  const q = useMemo(() => participacaoNasSaidas(e, meses, hoje), [e, meses, hoje])
  const anos = useMemo(() => participacaoNasSaidas(e, 12, hoje).total, [e, hoje])
  if (!anos || q.linhas.length < 2) return null
  const max = Math.max(1, ...q.linhas.map((l) => Math.max(l.feitas.length + l.marcadas.length, l.cabiam)))
  const mesmoAno = q.de.slice(0, 4) === q.ate.slice(0, 4), quando = (k: string, ano: boolean) => `${nomeMes(k)}${ano ? ` de ${partesMes(k).ano}` : ''}`
  const uma = q.linhas.find((l) => l.pessoa.id === aberta)
  const lista = (l: Linha[]) => <ul>{l.map((x) => <Barra key={x.pessoa.id} l={x} max={max} abrir={() => setAberta(x.pessoa.id)} />)}</ul>
  return (
    <section className="quem-dirige" aria-label="Quem tem dirigido as saídas">
      <header>
        <div><h2>Quem tem dirigido</h2><p>{q.total ? `${q.de === q.ate ? maiuscula(quando(q.de, true)) : `De ${quando(q.de, !mesmoAno)} a ${quando(q.ate, true)}`}, ${vezes(q.total)}.` : 'Sem saídas neste período.'}</p></div>
        <Opcoes rotulo="Período" opcoes={[{ v: 3, t: '3 meses' }, { v: 6, t: '6 meses' }, { v: 12, t: '1 ano' }]} ativas={[meses]} escolher={setMeses} />
      </header>
      {q.total > 0 && <>
        <p className="legenda-barras"><span><i className="feita" />Já dirigiu</span><span><i className="marcada" />Está marcada</span>{!q.poucas && <span><i className="cabia" />O que lhe cabia</span>}</p>
        {q.poucas ? <><p className="nada">Ainda são poucas saídas para dizer quem faz mais ou menos.</p>{lista(q.linhas)}</> : PARTES.map((p) => {
          const l = q.linhas.filter((x) => x.comparado === p.v), fechada = p.v === 'normal' && !largo && !tudo
          if (!l.length) return null
          return (
            <div className={`parte ${p.v}`} key={p.v}>
              <h3>{p.t}<small>{l.length}</small></h3>
              {fechada ? <Botao tipo="leve" onClick={() => setTudo(true)}>{l.length === 1 ? 'Ver essa pessoa' : `Ver as ${l.length} pessoas`}</Botao> : lista(p.v === 'menos' ? [...l].reverse() : l)}
            </div>
          )
        })}
        <small className="nota-quadro">É uma estimativa. Conta os dias em que cada um pode e as ausências, e reparte cada saída por quem podia nela.{q.outros > 0 && ` ${q.outros === 1 ? 'Há mais 1 saída' : `Há mais ${q.outros} saídas`} de quem já não entra na escolha.`}</small>
      </>}
      {uma && <Detalhe l={uma} de={q.de} poucas={q.poucas} fechar={() => setAberta(undefined)} abrir={() => { setFicha(uma.pessoa.id); setAberta(undefined) }} />}
      {ficha && <EditarPessoa id={ficha} fechar={() => setFicha(undefined)} trocar={setFicha} />}
    </section>
  )
}

function Barra({ l, max, abrir }: { l: Linha; max: number; abrir: () => void }) {
  const f = l.feitas.length, m = l.marcadas.length, dito = `${l.pessoa.nome}. Dirigiu ${vezes(f)}${m ? ` e tem ${m} ${m === 1 ? 'marcada' : 'marcadas'}` : ''}. ${l.novo ? `${dizNovo(l.novo)}.` : `Cabiam-lhe cerca de ${inteiro(l.cabiam)}.`}`
  return (
    <li>
      <button type="button" onClick={abrir} aria-label={dito} title={dito}>
        <span className="nome">{l.pessoa.nome}{l.novo && <small>{dizNovo(l.novo)}</small>}</span>
        <span className="barra" aria-hidden="true" style={{ '--max': max } as React.CSSProperties}>
          {f > 0 && <i className="feita" style={{ '--n': f } as React.CSSProperties} />}{m > 0 && <i className="marcada" style={{ '--n': m } as React.CSSProperties} />}
          {!l.novo && <i className="cabia" style={{ '--n': l.cabiam } as React.CSSProperties} />}
        </span>
        <b aria-hidden="true">{f + m}</b>
      </button>
    </li>
  )
}

function Detalhe({ l, de, poucas, fechar, abrir }: { l: Linha; de: string; poucas: boolean; fechar: () => void; abrir: () => void }) {
  const e = useEstado()
  const linha = (u: Uso) => {
    const d = e.meses[u.data.slice(0, 7)]?.dias.find((x) => x.id === u.diaId), x = deIso(u.data)
    const marcado = d?.saidas.find((s) => s.id === u.saidaId)?.nomes[u.indice], foi = marcado && marcado.d !== l.pessoa.id && idaDe(e.meses[u.data.slice(0, 7)], u.saidaId, marcado)
    return <li key={u.saidaId + u.indice}><strong>{maiuscula(DIAS[x.getDay()])}, {numeroDia(u.data)} de {nomeMes(u.data.slice(0, 7))}</strong><small>{[u.hora, d?.locais[u.indice] ?? d?.locais[0], foi && `no lugar de ${textoNome(marcado, e.pessoas)}`].filter(Boolean).join(', ')}</small></li>
  }
  const faltou = (faltas(e.meses).get(l.pessoa.id) ?? []).filter((x) => x.chave >= de).reverse()
  const n = l.feitas.length + l.marcadas.length
  return (
    <Janela titulo={l.pessoa.nome} sub={n ? [l.feitas.length && `Dirigiu ${vezes(l.feitas.length)}`, l.marcadas.length && `${l.feitas.length ? 'tem' : 'Tem'} ${l.marcadas.length} ${l.marcadas.length === 1 ? 'marcada' : 'marcadas'}`].filter(Boolean).join(' e ') : 'Não dirigiu nenhuma saída neste período'} fechar={fechar} rodape={<Botao tipo="leve" onClick={abrir}>Abrir a ficha</Botao>}>
      {l.novo ? <p>{dizNovo(l.novo)}, por isso ainda não se compara com os outros.</p> : !poucas && <p>Pelos dias em que pode, cabiam-lhe cerca de {inteiro(l.cabiam)}.{l.comparado === 'menos' ? ' Tem dirigido menos do que os outros.' : l.comparado === 'mais' ? ' Tem dirigido mais do que os outros.' : ''}</p>}
      {l.marcadas.length > 0 && <div className="datas-dele"><h3>Marcadas</h3><ul>{l.marcadas.map(linha)}</ul></div>}
      {l.feitas.length > 0 && <div className="datas-dele"><h3>Já dirigiu</h3><ul>{[...l.feitas].reverse().map(linha)}</ul></div>}
      {faltou.length > 0 && <div className="datas-dele"><h3>Estava marcado e não foi</h3><ul>{faltou.map((x) => <li key={x.diaId + x.hora + x.indice}><strong>{maiuscula(DIAS[deIso(x.data).getDay()])}, {numeroDia(x.data)} de {nomeMes(x.chave)}</strong><small>{x.quem ? `Foi ${textoNome(x.quem, e.pessoas)}` : x.ninguem ? 'Não foi ninguém' : 'Falta dizer quem foi'}</small></li>)}</ul></div>}
    </Janela>
  )
}
