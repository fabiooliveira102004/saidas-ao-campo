import { useState } from 'react'
import { DIAS, DIAS_CURTOS, maiuscula, MESES, nomeMes, novoId, ORDEM_DIAS, regerarMes } from '../dados/calendario'
import { mudar, useEstado } from '../dados/loja'
import type { Regra } from '../dados/tipos'
import { Botao, BotaoIcone, dizer, Grupo, Interruptor, Janela, Opcoes } from '../ui/base'
import { ListaLocais } from './EditarDia'

const juntar = (l: string[]) => (l.length < 2 ? (l[0] ?? '') : `${l.slice(0, -1).join(', ')} e ${l.at(-1)}`)
const OCORRENCIAS = [{ v: 1, t: '1.ª' }, { v: 2, t: '2.ª' }, { v: 3, t: '3.ª' }, { v: 4, t: '4.ª' }, { v: 5, t: '5.ª' }, { v: -1, t: 'Última' }]

export function quandoVale(r: Regra): string {
  const partes: string[] = []
  if (r.ocorrencias.length) partes.push(`só na ${juntar(OCORRENCIAS.filter((o) => r.ocorrencias.includes(o.v)).map((o) => o.t.toLowerCase()))} do mês`)
  else partes.push('todas as semanas')
  if (r.meses.length) {
    const fora = MESES.filter((_, i) => !r.meses.includes(i + 1))
    partes.push(r.meses.length > 7 ? `exceto em ${juntar(fora)}` : `em ${juntar(MESES.filter((_, i) => r.meses.includes(i + 1)))}`)
  }
  return maiuscula(partes.join(', '))
}

export function Semana({ chave }: { chave: string }) {
  const e = useEstado()
  const [aberta, setAberta] = useState<string>()
  const nova = (dia: Regra['dia']) => {
    const id = novoId()
    mudar((x) => { x.regras.push({ id, dia, horas: ['09:30'], locais: [x.regras[0]?.locais[0] ?? ''], ocorrencias: [], meses: [], ativa: true }) })
    setAberta(id)
  }
  return (
    <div className="pagina">
      <header className="cabeca-pagina"><h1>Semana-tipo</h1><p>O que se repete todos os meses. Cada mês novo nasce daqui, e depois mudas só as exceções.</p></header>
      <div className="semana-tipo">
        {ORDEM_DIAS.map((dia) => {
          const regras = e.regras.filter((r) => r.dia === dia)
          return (
            <section key={dia} className={regras.length ? '' : 'vazia'}>
              <h2>{maiuscula(DIAS[dia])}</h2>
              <div>
                {regras.map((r) => (
                  <button type="button" key={r.id} className={`regra ${r.ativa ? '' : 'pausa'}`} onClick={() => setAberta(r.id)}>
                    <strong>{juntar(r.horas) || 'Sem hora'}</strong>
                    <span>{juntar(r.locais.filter(Boolean)) || 'Sem local'}<small>{r.ativa ? quandoVale(r) : 'Desligada'}</small></span>
                  </button>
                ))}
                {!regras.length && <p>Sem saída</p>}
              </div>
              <BotaoIcone icone="mais" rotulo={`Juntar saída, ${DIAS[dia]}`} onClick={() => nova(dia)} />
            </section>
          )
        })}
      </div>
      <div className="aplicar">
        <label className="feriado">Feriado do concelho<input type="date" value={e.opcoes.feriado ? `${chave.slice(0, 4)}-${e.opcoes.feriado}` : ''} onChange={(ev) => { const v = ev.target.value; mudar((x) => { if (v) x.opcoes.feriado = v.slice(5); else delete x.opcoes.feriado }, 'feriado') }} /></label>
        <p>Aparece no programa ao lado dos feriados nacionais.</p>
      </div>
      {e.meses[chave] && (
        <div className="aplicar">
          <p>As mudanças valem para os meses que ainda não criaste.</p>
          <Botao icone="repor" onClick={() => { mudar((x) => { x.meses[chave] = regerarMes(x.meses[chave], x.regras) }); dizer(`${maiuscula(nomeMes(chave))} atualizado.`, true) }}>{`Usar já em ${nomeMes(chave)}`}</Botao>
        </div>
      )}
      {aberta && <EditarRegra id={aberta} fechar={() => setAberta(undefined)} />}
    </div>
  )
}

function EditarRegra({ id, fechar }: { id: string; fechar: () => void }) {
  const e = useEstado()
  const r = e.regras.find((x) => x.id === id)
  if (!r) return null
  const alterar = (f: (r: Regra) => void, fusao = '') => mudar((x) => f(x.regras.find((y) => y.id === id)!), fusao && id + fusao)
  const alternar = (l: number[], v: number) => (l.includes(v) ? l.filter((x) => x !== v) : [...l, v].sort((a, b) => a - b))
  return (
    <Janela titulo={maiuscula(DIAS[r.dia])} sub={quandoVale(r)} fechar={() => { alterar((x) => { x.horas = [...new Set(x.horas)].sort() }, 'ordem'); fechar() }}
      rodape={<Botao tipo="perigo" icone="lixo" onClick={() => { mudar((x) => { x.regras = x.regras.filter((y) => y.id !== id) }); dizer('Tirado da semana-tipo.', true); fechar() }}>Tirar</Botao>}>
      <Interruptor rotulo="Ligada" ajuda="Desliga se for só uma pausa." valor={r.ativa} mudar={(v) => alterar((x) => { x.ativa = v })} />
      <Grupo rotulo="Dia da semana"><Opcoes rotulo="Dia da semana" opcoes={ORDEM_DIAS.map((d) => ({ v: d, t: DIAS_CURTOS[d], nome: DIAS[d] }))} ativas={[r.dia]} escolher={(v) => alterar((x) => { x.dia = v })} /></Grupo>
      <Grupo rotulo="Horas">
        {r.horas.map((h, i) => (
          <div className="linha-campo" key={i}>
            <input type="time" value={h} aria-label={`Hora ${i + 1}`} onChange={(ev) => { const v = ev.target.value; if (v) alterar((x) => { x.horas[i] = v }, `hora${i}`) }} />
            {r.horas.length > 1 && <BotaoIcone icone="fechar" rotulo={`Tirar as ${h}`} onClick={() => alterar((x) => { x.horas.splice(i, 1) })} />}
          </div>
        ))}
        <Botao tipo="leve" icone="mais" onClick={() => alterar((x) => { x.horas.push('14:30') })}>Outra hora</Botao>
      </Grupo>
      <Grupo rotulo="Local"><ListaLocais locais={r.locais} por={(i, v) => alterar((x) => { x.locais[i] = v }, `local${i}`)} tirar={(i) => alterar((x) => { x.locais.splice(i, 1) })} juntar={() => alterar((x) => { x.locais.push('') })} /></Grupo>
      <Grupo rotulo="Semanas do mês" ajuda="Sem nada escolhido vale para todas.">
        <Opcoes rotulo="Semanas do mês" opcoes={OCORRENCIAS} ativas={r.ocorrencias} escolher={(v) => alterar((x) => { x.ocorrencias = alternar(x.ocorrencias, v) })} />
      </Grupo>
      <Grupo rotulo="Meses do ano" ajuda="Sem nada escolhido vale o ano inteiro. Serve para ter um horário de verão e outro de inverno.">
        <Opcoes rotulo="Meses do ano" opcoes={MESES.map((m, i) => ({ v: i + 1, t: m.slice(0, 3), nome: m }))} ativas={r.meses} escolher={(v) => alterar((x) => { x.meses = alternar(x.meses, v) })} />
      </Grupo>
    </Janela>
  )
}
