import { useMemo, useState } from 'react'
import { pedir, type OMeu } from '../dados/api'
import { agrupar, deIso, feriado, maiuscula, MESES, minuscula, numeroDia, paraIso, quandoE } from '../dados/calendario'
import { mapaDe } from '../dados/horario'
import { mapaCerto } from '../dados/leitores'
import { textoNome } from '../dados/distribuir'
import { papelDe, type Seccao } from '../dados/papeis'
import { novaPessoa } from '../dados/pessoas'
import { juntarPostos } from '../dados/respostas'
import { nomeEm, postosDe, tituloDaParte } from '../dados/reunioes'
import { ficheiroCalendario, minhasSaidas } from '../folha/calendarioIcs'
import { guardar } from '../folha/exportar'
import { Abre, avisar, Botao, dizer, Janela } from '../ui/base'
import { Icone } from '../ui/Icone'
import { useDeslizar } from '../ui/movimento'
import { encontrosDoMeu } from './VerReunioes'

interface Minha { k: string; data: string; hora: string; local: string; mapa?: string; titulo: string; sub: string; seccao: Seccao | 'saida'; reuniao?: string; semana?: string; resposta?: boolean; /** O mesmo posto na outra reunião da semana. Responde-se às duas de uma vez. */ tambem?: Minha; responder: (pode: boolean) => Promise<{ entrou?: boolean } | unknown> }

/** Tudo o que esta pessoa tem marcado, por ordem. As partes nas reuniões e as saídas ao campo respondem-se da mesma maneira. */
export function asMinhas(meu: OMeu, hoje = paraIso(new Date())): Minha[] {
  const pessoas = meu.pessoas.map((p) => novaPessoa(p.nome, { id: p.id })), locais = { locais: (meu.locais ?? []).map((l) => ({ id: l.id, nome: l.nome, mapa: mapaCerto(l.mapa) })) }
  const reunioes = encontrosDoMeu(meu).filter((x) => x.publicado!.data >= hoje).flatMap((x) => postosDe(x).filter((p) => p.nome.d === meu.pessoa).map(({ parte, lado }): Minha => {
    const p = papelDe(parte.papel), q = x.publicado!, outro = lado || parte.com ? textoNome(nomeEm(parte, 1 - lado), pessoas) : '', r = meu.aceites?.find((a) => a.encontro === x.id && a.parte === parte.id && a.lado === lado && (!a.data || a.data === q.data))
    return {
      k: `${x.id} ${parte.id} ${lado}`, data: q.data, hora: q.hora, local: q.local, reuniao: x.id, semana: x.semana, seccao: p.seccao, titulo: lado ? `${p.par}, ${tituloDaParte(parte)}` : [tituloDaParte(parte), parte.onde].filter(Boolean).join(', '), resposta: r?.pode,
      sub: [!lado && parte.minutos && `${parte.minutos} min`, outro && `com ${outro}`, parte.nota].filter(Boolean).join(', '),
      responder: (pode) => pedir('PUT', '/meu/designacao', { encontro: x.id, parte: parte.id, lado, pode }),
    }
  }))
  const saidas = minhasSaidas(meu.meses, meu.pessoa).filter((s) => s.dia.data >= hoje).map((s): Minha => {
    const r = meu.respostas.find((y) => y.saida === s.saida && y.indice === s.indice && (!y.data || y.data === s.dia.data) && (!y.hora || y.hora === s.hora))
    return { k: `saida ${s.saida} ${s.indice}`, data: s.dia.data, hora: s.hora, local: s.local ?? '', mapa: mapaDe(locais, s.local), seccao: 'saida', titulo: 'Dirigir a saída ao campo', sub: '', resposta: r?.pode, responder: (pode) => pedir('PUT', '/meu/resposta', { mes: s.mes, saida: s.saida, indice: s.indice, pode }) }
  })
  return juntarPostos([...reunioes, ...saidas].sort((a, b) => a.data.localeCompare(b.data) || a.hora.localeCompare(b.hora)))
}

const soltas = (l: Minha[]) => l.flatMap((x) => (x.tambem ? [{ ...x, tambem: undefined }, x.tambem] : [x])), asDuas = (x: Minha) => (x.tambem ? [x, x.tambem] : [x])
const horaELocal = (x: Minha) => [x.hora && `às ${x.hora}`, x.local].filter(Boolean).join(', ')
const curto = (iso: string) => quandoE(iso).split(',')[0]

export function MinhasDesignacoes({ meu, ler }: { meu: OMeu; ler: () => Promise<void> }) {
  const [aEnviar, setAEnviar] = useState(''), [recusar, setRecusar] = useState<Minha>(), [foram, setForam] = useState<string[]>([])
  const l = useMemo(() => asMinhas(meu), [meu]), faltam = l.filter((x) => x.resposta === undefined).length, raiz = useDeslizar<HTMLDivElement>()
  const responder = async (quais: Minha[], pode: boolean) => {
    setAEnviar(quais[0].k)
    try {
      let entrou = true
      for (const x of quais) { const r = (await x.responder(pode)) as { entrou?: boolean }; if (!pode && x.reuniao && !r.entrou) entrou = false }
      if (!pode) setForam((f) => [...f, ...quais.filter((x) => x.reuniao).map((x) => x.k)])
      await ler()
      dizer(pode ? 'Obrigado. Ficou confirmado.' : !quais[0].reuniao ? 'Ficou avisado. Quem faz o programa escolhe outra pessoa.' : entrou ? 'Obrigado por avisares. Já passou a outra pessoa.' : 'Obrigado por avisares. Quem trata das designações vai escolher outra pessoa.')
    } catch (x) { avisar((x as Error).message); void ler() } finally { setAEnviar('') }
  }
  const saidas = minhasSaidas(meu.meses, meu.pessoa).filter((s) => s.dia.data >= paraIso(new Date()))
  return (
    <div className="minhas-designacoes" ref={raiz}>
      <header><h1>As tuas designações</h1><p>{!l.length ? 'Não tens nada marcado.' : faltam ? `${faltam === 1 ? 'Falta responder a 1' : `Falta responder a ${faltam}`}. Diz se podes, para se escolher outra pessoa a tempo.` : 'Já respondeste a todas. Obrigado.'}</p></header>
      {agrupar(l, (x) => x.data).map(([data, doDia]) => {
        // Uma saída e uma reunião no mesmo dia são a horas diferentes, e aí cada uma leva a sua.
        const aHoras = [...new Set(doDia.map(horaELocal))], umaHora = aHoras.length < 2
        return (
        <section key={data} data-linha={data}>
          <h2><span className="data" aria-hidden="true">{numeroDia(data)}<small>{MESES[deIso(data).getMonth()].slice(0, 3)}</small></span><span>{quandoE(data)}{umaHora && aHoras[0] && <small>{aHoras[0]}</small>}{feriado(data, meu.concelho ?? undefined) && <small className="marca-feriado"><Icone n="estrela" t={14} />Feriado</small>}</span></h2>
          <ul>
            {doDia.map((x) => (
              <li key={x.k} data-seccao={x.seccao} className={x.resposta === undefined ? 'falta' : x.resposta ? 'sim' : 'nao'}>
                <div><strong>{x.titulo}</strong>{!umaHora && <small>{maiuscula(horaELocal(x))}</small>}{x.sub && <small>{x.sub}</small>}{x.tambem && <small className="nas-duas"><Icone n="semana" t={18} />Também {minuscula(quandoE(x.tambem.data))}{x.tambem.hora && `, às ${x.tambem.hora}`}</small>}{x.mapa && <a className="abrir-mapa" href={x.mapa} target="_blank" rel="noopener noreferrer"><Icone n="mapa" t={18} />Ver no mapa</a>}</div>
                {x.resposta === undefined
                  ? <div className="aceitar"><Botao tipo="forte" icone="certo" disabled={aEnviar === x.k} onClick={() => void responder(asDuas(x), true)}>{x.tambem ? 'Aceitar as duas' : 'Aceitar'}</Botao><Botao disabled={aEnviar === x.k} onClick={() => setRecusar(x)}>Não posso</Botao></div>
                  : <div className="respondida"><span><Icone n={x.resposta ? 'certo' : 'fechar'} t={18} />{x.resposta ? 'Aceitaste' : 'Disseste que não podes'}</span><Botao tipo="leve" disabled={aEnviar === x.k} onClick={() => (x.resposta ? setRecusar(x) : void responder(asDuas(x), true))}>{x.resposta ? 'Afinal não posso' : 'Afinal posso'}</Botao></div>}
              </li>
            ))}
          </ul>
        </section>
        )
      })}
      {saidas.length > 0 && <Botao tipo="leve" icone="semana" onClick={() => guardar(ficheiroCalendario(saidas))}>Juntar as saídas ao calendário do telemóvel</Botao>}
      {recusar && <Recusar x={recusar} outras={soltas(l).filter((y) => y.k !== recusar.k && y.reuniao && y.reuniao === recusar.reuniao && y.resposta !== false && !foram.includes(y.k))} fazer={(quais) => { setRecusar(undefined); void responder(quais, false) }} fechar={() => setRecusar(undefined)} />}
    </div>
  )
}

/** Pergunta uma vez, porque numa reunião a parte passa logo para outra pessoa. O motivo não se pede. */
function Recusar({ x, outras, fazer, fechar }: { x: Minha; outras: Minha[]; fazer: (l: Minha[]) => void; fechar: () => void }) {
  const [todas, setTodas] = useState(false), [das, setDas] = useState<'duas' | 'esta' | 'outra'>('duas'), y = x.tambem
  const quais = y ? { duas: [x, y], esta: [x], outra: [y] }[das] : todas ? [x, ...outras] : [x]
  return (
    <Janela titulo="Não podes?" sub={`${x.titulo}, ${minuscula(quandoE(x.data))}${y ? ` e ${minuscula(quandoE(y.data))}` : ''}`} fechar={fechar} fim={null}
      rodape={<><Botao tipo="leve" onClick={fechar}>Voltar</Botao><Botao tipo="forte" onClick={() => fazer(quais)}>{x.reuniao ? 'Passar a outra pessoa' : 'Avisar que não posso'}</Botao></>}>
      <p>{x.reuniao ? 'A app escolhe já quem fica no teu lugar, e quem trata das designações fica a saber. Não é preciso dizer porquê.' : 'Quem faz o programa das saídas fica a saber e escolhe outra pessoa. Não é preciso dizer porquê.'}</p>
      {y && <div className="opcoes vista tres" role="group" aria-label="Em que reunião não podes">{([['duas', 'Nas duas'], ['esta', `Só ${minuscula(curto(x.data))}`], ['outra', `Só ${minuscula(curto(y.data))}`]] as const).map(([v, t]) => <button type="button" key={v} aria-pressed={das === v} onClick={() => setDas(v)}>{t}</button>)}</div>}
      {!y && outras.length > 0 && <Abre aberto><div className="opcoes vista duas-escolhas" role="group" aria-label="O que passa a outra pessoa"><button type="button" aria-pressed={!todas} onClick={() => setTodas(false)}>Só esta</button><button type="button" aria-pressed={todas} onClick={() => setTodas(true)}>Tudo nesta reunião<small>{[x, ...outras].map((y) => y.titulo).join(', ')}</small></button></div></Abre>}
    </Janela>
  )
}
