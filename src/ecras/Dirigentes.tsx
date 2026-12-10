import { useMemo, useState } from 'react'
import { deIso, DIAS, DIAS_CURTOS, MESES, nomeMes, novoId, ORDEM_DIAS, paraIso, somarMeses } from '../dados/calendario'
import { novoDirigente, usos } from '../dados/distribuir'
import { mudar, useEstado } from '../dados/loja'
import type { Dirigente } from '../dados/tipos'
import { Botao, BotaoIcone, Campo, dizer, Grupo, Interruptor, Janela, Opcoes, useLargo } from '../ui/base'

const partir = (t: string) => t.split(/[\n,;]+/).map((x) => x.trim()).filter(Boolean)
const curta = (iso: string) => { const d = deIso(iso); return `${d.getDate()} de ${MESES[d.getMonth()]}` }

function resumo(d: Dirigente): string {
  if (!d.ativo) return 'Em pausa'
  const hoje = paraIso(new Date())
  const a = [...d.ausencias].sort((x, y) => x.de.localeCompare(y.de)).find((x) => x.ate >= hoje)
  const p: string[] = []
  if (a) p.push(a.de <= hoje ? `Ausente até ${curta(a.ate)}` : `Ausente de ${curta(a.de)} a ${curta(a.ate)}`)
  if (d.dias.length < 7) p.push(d.dias.length ? `Só ${ORDEM_DIAS.filter((x) => d.dias.includes(x)).map((x) => DIAS_CURTOS[x]).join(', ')}` : 'Sem dias escolhidos')
  if (d.periodo !== 'todos') p.push(d.periodo === 'manha' ? 'Só de manhã' : 'Só de tarde')
  if (d.maxMes) p.push(`Até ${d.maxMes} por mês`)
  return p.join(' · ')
}

export function Dirigentes({ chave }: { chave: string }) {
  const e = useEstado()
  const [novo, setNovo] = useState('')
  const [aberto, setAberto] = useState<string>()
  const largo = useLargo(700)
  const meses = Array.from({ length: largo ? 6 : 3 }, (_, i) => somarMeses(chave, i - (largo ? 5 : 2)))
  const mapa = useMemo(() => usos(e.meses), [e.meses])
  const conta = (id: string, m: string) => (mapa.get(id) ?? []).filter((u) => u.data.startsWith(m)).length
  const lista = [...e.dirigentes].sort((a, b) => Number(b.ativo) - Number(a.ativo) || a.nome.localeCompare(b.nome, 'pt'))
  const total = (id: string) => meses.reduce((n, m) => n + conta(id, m), 0)

  const juntar = (nomes: string[]) => {
    const existem = new Set(e.dirigentes.map((d) => d.nome.toLocaleLowerCase('pt')))
    const bons = [...new Set(nomes)].filter((n) => !existem.has(n.toLocaleLowerCase('pt')))
    if (!bons.length) { if (nomes.length) dizer('Esse nome já está na lista.'); return }
    mudar((x) => { x.dirigentes.push(...bons.map(novoDirigente)) })
    setNovo('')
    dizer(bons.length === 1 ? `${bons[0]} ficou na lista.` : `${bons.length} nomes juntos à lista.`, true)
  }

  return (
    <div className="pagina">
      <header className="cabeca-pagina"><h1>Dirigentes</h1><p>Os quadrados mostram quantas vezes cada um dirigiu em cada mês. A distribuição usa isto para ser justa.</p></header>
      <form className="juntar" onSubmit={(ev) => { ev.preventDefault(); juntar(partir(novo)) }}>
        <input type="text" value={novo} placeholder="Nome do dirigente" aria-label="Nome do dirigente" onChange={(ev) => setNovo(ev.target.value)}
          onPaste={(ev) => { const t = ev.clipboardData.getData('text'); if (/\n/.test(t.trim())) { ev.preventDefault(); juntar(partir(t)) } }} />
        <Botao tipo="forte" type="submit" icone="mais" disabled={!novo.trim()}>Juntar</Botao>
        <small>Podes colar uma lista inteira, com um nome por linha.</small>
      </form>
      {lista.length > 0 ? (
        <div className="quadro" style={{ '--n': meses.length } as React.CSSProperties}>
          <div className="quadro-topo" aria-hidden="true"><span /><div>{meses.map((m) => <span key={m}>{nomeMes(m).slice(0, 3)}</span>)}</div></div>
          <ul>
            {lista.map((d) => (
              <li key={d.id}>
                <button type="button" className={d.ativo ? '' : 'pausa'} onClick={() => setAberto(d.id)}>
                  <span className="quem"><strong>{d.nome}</strong>{resumo(d) && <small>{resumo(d)}</small>}</span>
                  <span className="contas" role="img" aria-label={`${total(d.id)} saídas nos últimos ${meses.length} meses`}>
                    {meses.map((m) => { const n = conta(d.id, m); return <i key={m} data-n={Math.min(n, 4)}>{n || ''}</i> })}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : <p className="nada grande">Ainda não há ninguém. Escreve o primeiro nome em cima.</p>}
      {aberto && <EditarDirigente id={aberto} fechar={() => setAberto(undefined)} />}
    </div>
  )
}

function EditarDirigente({ id, fechar }: { id: string; fechar: () => void }) {
  const e = useEstado()
  const d = e.dirigentes.find((x) => x.id === id)
  if (!d) return null
  const alterar = (f: (d: Dirigente) => void, fusao = '') => mudar((x) => f(x.dirigentes.find((y) => y.id === id)!), fusao && id + fusao)
  const tirar = () => {
    mudar((x) => {
      // Nos meses já feitos o nome fica escrito, para não abrir buracos em programas antigos.
      for (const m of Object.values(x.meses)) for (const dia of m.dias) for (const s of dia.saidas) s.nomes = s.nomes.map((n) => (n.d === id ? { t: d.nome } : n))
      x.dirigentes = x.dirigentes.filter((y) => y.id !== id)
    })
    dizer(`${d.nome} saiu da lista. Nos meses já feitos o nome fica.`, true)
    fechar()
  }
  return (
    <Janela titulo={d.nome || 'Dirigente'} fechar={fechar} rodape={<Botao tipo="perigo" icone="lixo" onClick={tirar}>Tirar da lista</Botao>}>
      <Campo rotulo="Nome"><input type="text" value={d.nome} onChange={(ev) => alterar((x) => { x.nome = ev.target.value }, 'nome')} /></Campo>
      <Campo rotulo="Como aparece na folha" ajuda="Deixa vazio para usar o nome inteiro."><input type="text" value={d.curto ?? ''} placeholder={d.nome} onChange={(ev) => alterar((x) => { x.curto = ev.target.value || undefined }, 'curto')} /></Campo>
      <Interruptor rotulo="Entra na distribuição" ajuda="Desliga para o pôr em pausa sem o apagar." valor={d.ativo} mudar={(v) => alterar((x) => { x.ativo = v })} />
      <Grupo rotulo="Dias em que pode">
        <Opcoes rotulo="Dias em que pode" opcoes={ORDEM_DIAS.map((x) => ({ v: x, t: DIAS_CURTOS[x], nome: DIAS[x] }))} ativas={d.dias} escolher={(v) => alterar((x) => { x.dias = x.dias.includes(v) ? x.dias.filter((y) => y !== v) : [...x.dias, v] })} />
      </Grupo>
      <Grupo rotulo="Parte do dia">
        <Opcoes rotulo="Parte do dia" opcoes={[{ v: 'todos', t: 'Todo o dia' }, { v: 'manha', t: 'Só manhã' }, { v: 'tarde', t: 'Só tarde' }]} ativas={[d.periodo]} escolher={(v) => alterar((x) => { x.periodo = v as Dirigente['periodo'] })} />
      </Grupo>
      <Grupo rotulo="Máximo por mês">
        <Opcoes rotulo="Máximo por mês" opcoes={[{ v: 0, t: 'Sem limite' }, { v: 1, t: '1' }, { v: 2, t: '2' }, { v: 3, t: '3' }, { v: 4, t: '4' }]} ativas={[d.maxMes]} escolher={(v) => alterar((x) => { x.maxMes = v })} />
      </Grupo>
      <Grupo rotulo="Ausências" ajuda="Férias, trabalho ou outro motivo. Nestes dias a app nunca o escolhe.">
        {d.ausencias.map((a, i) => (
          <div className="ausencia" key={a.id}>
            <label>De<input type="date" value={a.de} onChange={(ev) => { const v = ev.target.value; if (v) alterar((x) => { const y = x.ausencias[i]; y.de = v; if (y.ate < v) y.ate = v }, `de${a.id}`) }} /></label>
            <label>Até<input type="date" value={a.ate} min={a.de} onChange={(ev) => { const v = ev.target.value; if (v && v >= a.de) alterar((x) => { x.ausencias[i].ate = v }, `ate${a.id}`) }} /></label>
            <input type="text" value={a.motivo ?? ''} placeholder="Motivo, se quiseres" aria-label="Motivo da ausência" onChange={(ev) => alterar((x) => { x.ausencias[i].motivo = ev.target.value || undefined }, `mot${a.id}`)} />
            <BotaoIcone icone="fechar" rotulo="Tirar esta ausência" onClick={() => alterar((x) => { x.ausencias.splice(i, 1) })} />
          </div>
        ))}
        <Botao tipo="leve" icone="mais" onClick={() => { const h = paraIso(new Date()); alterar((x) => { x.ausencias.push({ id: novoId(), de: h, ate: h }) }) }}>Juntar ausência</Botao>
      </Grupo>
    </Janela>
  )
}

