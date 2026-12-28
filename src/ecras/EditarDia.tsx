import { useState } from 'react'
import { deIso, DIAS, diasNoMes, emparelhar, feriado, maiuscula, MESES, novoId, ordenar, semSaidaPor } from '../dados/calendario'
import { tipoPeloNome } from '../dados/eventos'
import { mapaDe } from '../dados/horario'
import { mudar, useEstado } from '../dados/loja'
import { igual } from '../dados/registos'
import { diaPorExtenso, efeito, mudancasDoDia, mudarSaida, type Mudanca } from '../dados/mudancas'
import type { Dia, Estado } from '../dados/tipos'
import { Botao, BotaoIcone, Campo, dizer, Grupo, Interruptor, Janela } from '../ui/base'
import { Icone } from '../ui/Icone'
import { EditarEvento } from './Eventos'

const MOTIVOS = ['Assembleia de circuito', 'Congresso', 'Visita do superintendente de circuito', 'Celebração']

/** Os locais que já se usaram, para aparecerem ao escrever. */
export function LocaisConhecidos() {
  const e = useEstado()
  const conhecidos = [...new Set([...e.regras.flatMap((r) => r.locais), ...e.feriados.map((f) => f.local), ...e.reunioes.map((r) => r.local), ...e.locais.map((l) => l.nome), ...Object.values(e.meses).flatMap((m) => m.dias.flatMap((d) => d.locais))])].filter(Boolean)
  return <datalist id="locais">{conhecidos.map((l) => <option key={l} value={l} />)}</datalist>
}

export function ListaLocais({ locais, por, tirar, juntar }: { locais: string[]; por: (i: number, v: string) => void; tirar: (i: number) => void; juntar: () => void }) {
  return (
    <>
      <LocaisConhecidos />
      {locais.map((l, i) => (
        <div className="linha-campo" key={i}>
          <input type="text" list="locais" maxLength={120} value={l} placeholder="Nome do local" aria-label={`Local ${i + 1}`} onChange={(ev) => por(i, ev.target.value)} />
          {locais.length > 1 && <BotaoIcone icone="fechar" rotulo={`Tirar o local ${l || i + 1}`} onClick={() => tirar(i)} />}
        </div>
      ))}
      {locais.length < 4 && <Botao tipo="leve" icone="mais" onClick={juntar}>Outro local à mesma hora</Botao>}
    </>
  )
}

export function EditarDia({ chave, diaId, fechar }: { chave: string; diaId: string; fechar: () => void }) {
  const e = useEstado()
  const dia = e.meses[chave]?.dias.find((d) => d.id === diaId)
  /** Como estava ao abrir, e a posição que cada local de agora tinha nessa altura. */
  const [inicial] = useState(() => dia && structuredClone(dia))
  const [eram, setEram] = useState<(number | undefined)[]>(() => dia?.locais.map((_, i) => i) ?? [])
  const [seguintes, setSeguintes] = useState<Mudanca[]>()
  const [oEvento, setOEvento] = useState<{ id?: string }>()
  if (!dia || !inicial) return null
  const alterar = (f: (d: Dia) => void, fusao = '') => mudar((x) => f(x.meses[chave].dias.find((d) => d.id === diaId)!), fusao && `${diaId}${fusao}`)
  const data = deIso(dia.data)
  const f = feriado(dia.data, e.opcoes.feriado)
  /** O evento que tirou a saída a este dia. Muda-se lá, e o dia vai atrás. */
  const evento = dia.anulado && semSaidaPor(e, dia.data), doEvento = evento?.nome === dia.anulado?.motivo ? evento : undefined
  /** Um espaço a mais no fim fazia do mesmo sítio outro. */
  const limpo = { ...dia, locais: dia.locais.map((l) => l.trim()) }
  const sair = () => {
    if (!igual(limpo.locais, dia.locais)) alterar((d) => { d.locais = limpo.locais }, 'ordem')
    const certo = [...dia.saidas].sort((a, b) => a.hora.localeCompare(b.hora))
    if (certo.some((s, i) => s !== dia.saidas[i])) mudar((x) => { const m = x.meses[chave]; m.dias.find((d) => d.id === diaId)!.saidas.sort((a, b) => a.hora.localeCompare(b.hora)); m.dias = ordenar(m.dias) }, 'ordem')
    fechar()
  }
  /** Se mudou o local ou a hora de um dia que vem do horário, pode ser para ficar assim. */
  const perguntar = () => {
    if (dia.anulado || inicial.anulado || dia.data !== inicial.data) return true
    const m = mudancasDoDia(e, inicial, limpo, eram.length === dia.locais.length ? eram : emparelhar(inicial.locais, limpo.locais))
    if (m.length) setSeguintes(m)
    return !m.length
  }
  const paraTodos = (x: Estado) => { for (const m of seguintes ?? []) mudarSaida(x, m, { desde: inicial.data }) }
  const outros = () => { const x = structuredClone(e); paraTodos(x); const f = efeito(e, x); return new Set([...f.mudados, ...f.tirados, ...f.novos].filter((d) => d !== inicial.data)).size }
  return (
    <Janela antes={perguntar}
      titulo={`${maiuscula(DIAS[data.getDay()])}, ${data.getDate()} de ${MESES[data.getMonth()]}`} sub={f && `É ${f}.`} fechar={sair}
      rodape={!doEvento && <Botao tipo="perigo" icone="lixo" onClick={() => { mudar((x) => { x.meses[chave].dias = x.meses[chave].dias.filter((d) => d.id !== diaId) }); dizer('Dia tirado do programa.', true); fechar() }}>Tirar o dia</Botao>}
    >
      <Interruptor
        rotulo="Não há saída neste dia" ajuda="O dia continua na folha, com o motivo escrito." valor={!!dia.anulado}
        mudar={(v) => alterar((d) => { if (v) d.anulado = { motivo: '' }; else delete d.anulado })}
      />
      {doEvento ? (
        <button type="button" className="abrir-evento" onClick={() => setOEvento({ id: doEvento.id })}><Icone n="evento" /><span><strong>{doEvento.nome}</strong><small>É um evento da congregação. Toca para o ver ou mudar.</small></span><Icone n="direita" t={18} /></button>
      ) : dia.anulado ? (
        <>
          <Campo rotulo="Motivo">
            <input type="text" maxLength={200} value={dia.anulado.motivo} placeholder="Por exemplo, Assembleia de circuito" onChange={(ev) => alterar((d) => { d.anulado = { motivo: ev.target.value } }, 'motivo')} />
          </Campo>
          <div className="atalhos">{MOTIVOS.map((m) => <button type="button" key={m} onClick={() => alterar((d) => { d.anulado = { motivo: m } })}>{m}</button>)}</div>
          <Botao tipo="leve" icone="evento" onClick={() => setOEvento({})}>Criar um evento para este dia</Botao>
        </>
      ) : (
        <>
          <Campo rotulo="Data">
            <input type="date" value={dia.data} min={`${chave}-01`} max={`${chave}-${diasNoMes(chave)}`} onChange={(ev) => { const v = ev.target.value; if (v.startsWith(chave)) mudar((x) => { const m = x.meses[chave]; m.dias.find((d) => d.id === diaId)!.data = v; m.dias = ordenar(m.dias) }, `${diaId}data`) }} />
          </Campo>
          <Grupo rotulo="Horas">
            {dia.saidas.map((s, i) => (
              <div className="linha-campo" key={s.id}>
                <input type="time" value={s.hora} aria-label={`Hora ${i + 1}`} onChange={(ev) => { const v = ev.target.value; if (v) alterar((d) => { d.saidas[i].hora = v }, `hora${s.id}`) }} />
                {dia.saidas.length > 1 && <BotaoIcone icone="fechar" rotulo={`Tirar as ${s.hora}`} onClick={() => alterar((d) => { d.saidas.splice(i, 1) })} />}
              </div>
            ))}
            <Botao tipo="leve" icone="mais" onClick={() => alterar((d) => { d.saidas.push({ id: novoId(), hora: d.saidas.length ? '14:30' : '09:30', nomes: d.locais.map(() => ({})) }) })}>Outra hora</Botao>
          </Grupo>
          <Grupo rotulo="Local">
            <ListaLocais
              locais={dia.locais}
              por={(i, v) => alterar((d) => { d.locais[i] = v }, `local${i}`)}
              tirar={(i) => { setEram(eram.filter((_, k) => k !== i)); alterar((d) => { d.locais.splice(i, 1); d.saidas.forEach((s) => s.nomes.splice(i, 1)) }) }}
              juntar={() => { setEram([...eram, undefined]); alterar((d) => { d.locais.push(''); d.saidas.forEach((s) => s.nomes.push({})) }) }}
            />
            {dia.locais.map((l, i) => { const m = mapaDe(e, l); return m && <a key={i} className="botao leve abrir-mapa" href={m} target="_blank" rel="noopener noreferrer"><Icone n="mapa" t={20} /><span>{dia.locais.length > 1 ? `${l} no mapa` : 'Abrir no mapa'}</span></a> })}
          </Grupo>
        </>
      )}
      <Campo rotulo="Nota para a folha" ajuda="Aparece por baixo deste dia. Podes deixar vazio.">
        <input type="text" maxLength={300} value={dia.nota ?? ''} placeholder="Por exemplo, levar convites" onChange={(ev) => alterar((d) => { d.nota = ev.target.value || undefined }, 'nota')} />
      </Campo>
      {oEvento && <EditarEvento id={oEvento.id} tipo={oEvento.id ? undefined : tipoPeloNome(dia.anulado?.motivo)} dia={dia.data} fechar={() => setOEvento(undefined)} />}
      {seguintes && (
        <Janela titulo="Só neste dia?" sub={`Mudaste ${diaPorExtenso(inicial.data)}.`} fim={null} fechar={() => setSeguintes(undefined)}>
          <div className="menu">
            <button type="button" onClick={sair}><Icone n="programa" /><span>Só neste dia<small>{`${maiuscula(DIAS[data.getDay()])} continua como era nas outras semanas`}</small></span></button>
            <button type="button" onClick={() => { const n = outros(); mudar(paraTodos); dizer(n ? `Mudou também ${n === 1 ? 'mais 1 dia' : `mais ${n} dias`} e o horário.` : 'Mudou também o horário.', true); sair() }}><Icone n="repor" /><span>Neste e nos seguintes<small>Muda os que já estão criados e os meses que vierem</small></span></button>
          </div>
        </Janela>
      )}
    </Janela>
  )
}
