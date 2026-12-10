import { useCallback, useState } from 'react'
import { DIAS, DIAS_CURTOS, juntarPalavras as juntar, maiuscula, MESES, novoId, ORDEM_DIAS, paraIso } from '../dados/calendario'
import { mudar, useEstado } from '../dados/loja'
import { dataPorExtenso, locaisEmUso, mudarLocal, mudarSaida, tudoIgual, type Prazo } from '../dados/mudancas'
import { igual } from '../dados/registos'
import type { Estado, Regra } from '../dados/tipos'
import { Botao, BotaoIcone, Campo, dizer, Grupo, Interruptor, Janela, Opcoes } from '../ui/base'
import { Icone } from '../ui/Icone'
import { ListaLocais, LocaisConhecidos } from './EditarDia'
import { PerguntarPrazo } from './Prazo'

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

/** "Domingo às 09:30 e sábado às 14:30" */
const ondeSeUsa = (regras: Regra[]) => maiuscula(juntar([...new Set([...regras].sort((a, b) => ORDEM_DIAS.indexOf(a.dia) - ORDEM_DIAS.indexOf(b.dia)).map((r) => `${DIAS[r.dia]} às ${juntar(r.horas)}`))]))

type Aberto = { t: 'regra'; regra: Regra; nova: boolean } | { t: 'local'; nome: string }

export function Semana({ chave }: { chave: string }) {
  const e = useEstado()
  const hoje = paraIso(new Date())
  const [aberto, setAberto] = useState<Aberto>()
  const [verAntigas, setVerAntigas] = useState(false)
  const acabou = (r: Regra) => !!r.ate && r.ate < hoje
  const antigas = e.regras.filter(acabou).length, locais = locaisEmUso(e, hoje)
  const nova = (dia: Regra['dia']) => setAberto({ t: 'regra', nova: true, regra: { id: novoId(), dia, horas: ['09:30'], locais: [locais[0]?.nome ?? ''], ocorrencias: [], meses: [], ativa: true } })
  return (
    <div className="pagina">
      <header className="cabeca-pagina"><h1>Semana-tipo</h1><p>O que se repete todos os meses. Quando alguma coisa mudar, muda-se aqui, e a app pergunta a partir de quando.</p></header>
      <div className="semana-tipo">
        {ORDEM_DIAS.map((dia) => {
          const regras = e.regras.filter((r) => r.dia === dia && (verAntigas || !acabou(r))).sort((a, b) => (a.ate ?? '9').localeCompare(b.ate ?? '9'))
          return (
            <section key={dia} className={regras.length ? '' : 'vazia'}>
              <h2>{maiuscula(DIAS[dia])}</h2>
              <div>
                {regras.map((r) => {
                  const prazo = [r.de && r.de > hoje && `a partir de ${dataPorExtenso(r.de)}`, r.ate && `até ${dataPorExtenso(r.ate)}`].filter(Boolean).join(', ')
                  const dentro = <><strong>{juntar(r.horas) || 'Sem hora'}</strong><span>{juntar(r.locais.filter(Boolean)) || 'Sem local'}<small>{r.ativa ? quandoVale(r) : 'Desligada'}</small>{prazo && <em>{maiuscula(prazo)}</em>}</span></>
                  return acabou(r) ? <div key={r.id} className="regra antiga">{dentro}</div> : <button type="button" key={r.id} className={`regra ${r.ativa ? '' : 'pausa'}`} onClick={() => setAberto({ t: 'regra', regra: r, nova: false })}>{dentro}</button>
                })}
                {!regras.length && <p>Sem saída</p>}
              </div>
              <BotaoIcone icone="mais" rotulo={`Juntar saída, ${DIAS[dia]}`} onClick={() => nova(dia)} />
            </section>
          )
        })}
      </div>
      {antigas > 0 && <button type="button" className="ligacao" onClick={() => setVerAntigas(!verAntigas)}>{verAntigas ? 'Esconder o que já acabou' : 'Ver como era antes'}</button>}
      {locais.length > 0 && (
        <section className="locais">
          <h2>Locais</h2>
          <p>Uma casa passou para outra família, ou deixou de haver saída ali? Toca nela e muda em todo o lado de uma vez.</p>
          <ul className="lista">{locais.map((l) => <li key={l.nome}><button type="button" onClick={() => setAberto({ t: 'local', nome: l.nome })}><span><strong>{l.nome}</strong><small>{ondeSeUsa(l.regras)}</small></span><small>Mudar</small><Icone n="direita" t={18} /></button></li>)}</ul>
        </section>
      )}
      <div className="aplicar">
        <label className="feriado">Feriado do concelho<input type="date" value={e.opcoes.feriado ? `${chave.slice(0, 4)}-${e.opcoes.feriado}` : ''} onChange={(ev) => { const v = ev.target.value; mudar((x) => { if (v) x.opcoes.feriado = v.slice(5); else delete x.opcoes.feriado }, 'feriado') }} /></label>
        <p>Aparece no programa ao lado dos feriados nacionais.</p>
      </div>
      {aberto?.t === 'regra' && <EditarRegra regra={aberto.regra} nova={aberto.nova} fechar={() => setAberto(undefined)} />}
      {aberto?.t === 'local' && <MudarLocal nome={aberto.nome} onde={ondeSeUsa(locais.find((l) => l.nome === aberto.nome)?.regras ?? [])} fechar={() => setAberto(undefined)} />}
    </div>
  )
}

function MudarLocal({ nome, onde, fechar }: { nome: string; onde: string; fechar: () => void }) {
  const [como, setComo] = useState<'outro' | 'acaba'>('outro')
  const [novo, setNovo] = useState('')
  const para = como === 'outro' ? novo.trim() : undefined
  const aplicar = useCallback((x: Estado, p: Prazo) => mudarLocal(x, nome, para, p), [nome, para])
  return (
    <PerguntarPrazo titulo={nome} sub={onde} aplicar={aplicar} feito={fechar} voltar={fechar} acaba={como === 'acaba'} pronto={como === 'acaba' || (!!para && para !== nome)}>
      <Grupo rotulo="O que mudou"><Opcoes rotulo="O que mudou" opcoes={[{ v: 'outro', t: 'Passa a ser noutro sítio' }, { v: 'acaba', t: 'Deixa de haver aqui' }]} ativas={[como]} escolher={(v) => setComo(v)} /></Grupo>
      {como === 'outro' && <Campo rotulo="Novo local" ajuda="Pode ser a casa de outra pessoa, ou um sítio que já usam."><input type="text" list="locais" autoFocus value={novo} placeholder="Por exemplo, Casa dos Moura" onChange={(ev) => setNovo(ev.target.value)} /></Campo>}
      <LocaisConhecidos />
    </PerguntarPrazo>
  )
}

/** Muda-se numa cópia. Só no fim, e depois de dizer a partir de quando, é que passa para a semana-tipo. */
function EditarRegra({ regra, nova, fechar }: { regra: Regra; nova: boolean; fechar: () => void }) {
  const e = useEstado()
  const [r, setR] = useState(() => structuredClone(regra))
  const [de, setDe] = useState(() => tudoIgual(regra))
  const [pergunta, setPergunta] = useState<'mudar' | 'tirar'>()
  const haMeses = Object.keys(e.meses).length > 0
  const alterar = (f: (r: Regra) => void) => setR((x) => { const y = structuredClone(x); f(y); return y })
  const alternar = (l: number[], v: number) => (l.includes(v) ? l.filter((x) => x !== v) : [...l, v].sort((a, b) => a - b))
  // As horas ficam por ordem e sem repetidas, cada uma com a posição que tinha.
  const horas = r.horas.map((h, i) => ({ h, k: de.horas[i] })).filter((x, i, l) => l.findIndex((y) => y.h === x.h) === i).sort((a, b) => a.h.localeCompare(b.h))
  // Um local deixado em branco ao lado de outro é só uma linha a mais.
  const locais = r.locais.map((l, i) => ({ l: l.trim(), k: de.locais[i] })).filter((x, _, l) => x.l || !l.some((y) => y.l)).slice(0, r.locais.some((l) => l.trim()) ? undefined : 1)
  const pronta: Regra = { ...r, horas: horas.map((x) => x.h), locais: locais.map((x) => x.l) }, origem = { locais: locais.map((x) => x.k), horas: horas.map((x) => x.k) }
  const aplicar = (x: Estado, p: Prazo) => mudarSaida(x, { regra: nova ? undefined : regra.id, agora: pergunta === 'tirar' ? undefined : pronta, de: origem }, p)
  /** Enquanto não há nenhum mês feito, não há nada para trás a respeitar. */
  const direto = (fim?: Regra) => mudar((x) => { const i = x.regras.findIndex((y) => y.id === regra.id); x.regras.splice(i < 0 ? x.regras.length : i, i < 0 ? 0 : 1, ...(fim ? [fim] : [])) })
  const guardar = () => {
    if (!nova && igual(pronta, regra)) return true
    if (haMeses) { setPergunta('mudar'); return false }
    direto(pronta)
    return true
  }
  return (
    <Janela titulo={maiuscula(DIAS[r.dia])} sub={quandoVale(r)} antes={guardar} fechar={fechar}
      rodape={<Botao tipo="perigo" icone="lixo" onClick={() => { if (nova) fechar(); else if (haMeses) setPergunta('tirar'); else { direto(); dizer('Tirado da semana-tipo.', true); fechar() } }}>{nova ? 'Não juntar' : 'Tirar'}</Botao>}>
      {!nova && <Interruptor rotulo="Ligada" ajuda="Desliga se for só uma pausa." valor={r.ativa} mudar={(v) => alterar((x) => { x.ativa = v })} />}
      <Grupo rotulo="Dia da semana"><Opcoes rotulo="Dia da semana" opcoes={ORDEM_DIAS.map((d) => ({ v: d, t: DIAS_CURTOS[d], nome: DIAS[d] }))} ativas={[r.dia]} escolher={(v) => alterar((x) => { x.dia = v })} /></Grupo>
      <Grupo rotulo="Horas">
        {r.horas.map((h, i) => (
          <div className="linha-campo" key={i}>
            <input type="time" value={h} aria-label={`Hora ${i + 1}`} onChange={(ev) => { const v = ev.target.value; if (v) alterar((x) => { x.horas[i] = v }) }} />
            {r.horas.length > 1 && <BotaoIcone icone="fechar" rotulo={`Tirar as ${h}`} onClick={() => { alterar((x) => { x.horas.splice(i, 1) }); setDe({ ...de, horas: de.horas.filter((_, k) => k !== i) }) }} />}
          </div>
        ))}
        <Botao tipo="leve" icone="mais" onClick={() => { alterar((x) => { x.horas.push('14:30') }); setDe({ ...de, horas: [...de.horas, undefined] }) }}>Outra hora</Botao>
      </Grupo>
      <Grupo rotulo="Local" ajuda="Se houver duas casas à mesma hora, junta outro local. Se passar a ser só uma, tira a que deixou de haver."><ListaLocais locais={r.locais} por={(i, v) => alterar((x) => { x.locais[i] = v })} tirar={(i) => { alterar((x) => { x.locais.splice(i, 1) }); setDe({ ...de, locais: de.locais.filter((_, k) => k !== i) }) }} juntar={() => { alterar((x) => { x.locais.push('') }); setDe({ ...de, locais: [...de.locais, undefined] }) }} /></Grupo>
      <Grupo rotulo="Semanas do mês" ajuda="Sem nada escolhido vale para todas.">
        <Opcoes rotulo="Semanas do mês" opcoes={OCORRENCIAS} ativas={r.ocorrencias} escolher={(v) => alterar((x) => { x.ocorrencias = alternar(x.ocorrencias, v) })} />
      </Grupo>
      <Grupo rotulo="Meses do ano" ajuda="Sem nada escolhido vale o ano inteiro. Serve para ter um horário de verão e outro de inverno.">
        <Opcoes rotulo="Meses do ano" opcoes={MESES.map((m, i) => ({ v: i + 1, t: m.slice(0, 3), nome: m }))} ativas={r.meses} escolher={(v) => alterar((x) => { x.meses = alternar(x.meses, v) })} />
      </Grupo>
      {pergunta && (
        <PerguntarPrazo titulo={pergunta === 'tirar' ? 'Deixa de haver' : nova ? 'Juntar à semana-tipo' : 'Mudar a semana-tipo'} sub={`${maiuscula(DIAS[pergunta === 'tirar' ? regra.dia : r.dia])} às ${juntar(pergunta === 'tirar' ? regra.horas : pronta.horas)}`} acao={pergunta === 'tirar' ? 'Tirar' : nova ? 'Juntar' : 'Mudar'}
          aplicar={aplicar} feito={fechar} voltar={() => setPergunta(undefined)} acaba={pergunta === 'tirar'} largar={pergunta === 'mudar' ? { t: nova ? 'Não juntar' : 'Deixar como estava', f: fechar } : undefined} />
      )}
    </Janela>
  )
}
