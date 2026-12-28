import { useCallback, useMemo, useState } from 'react'
import { acertarDatas, DIAS, DIAS_CURTOS, juntarPalavras as juntar, maiuscula, novoId, ORDEM_DIAS, paraIso } from '../dados/calendario'
import { PARTES, type Vaga } from '../dados/disponivel'
import { ateAoSeguinte, gruposDoLocal, juntarIguais, localDe, mudarFeriados, mudarReuniao, porGrupoEm, REUNIOES, salao, type Prazo } from '../dados/horario'
import { mapaCerto, MAX_FOTOS } from '../dados/leitores'
import { mudar, useEstado } from '../dados/loja'
import { dataPorExtenso, efeito, locaisEmUso, mudarLocal, mudarNomeDoLocal } from '../dados/mudancas'
import { simples } from '../dados/nomes'
import { igual } from '../dados/registos'
import type { Estado, Pausa, Reuniao, SaidaFeriados, TipoReuniao } from '../dados/tipos'
import { ir, usePode } from '../rotas'
import { avisar, Botao, BotaoIcone, Campo, dizer, EscolherFicheiro, Grupo, Interruptor, Janela, Opcoes, useSairSemGuardar } from '../ui/base'
import { eZoom } from '../dados/zoom'
import { VerFotos } from '../ui/Fotos'
import { lerFoto } from '../ui/foto'
import { Icone } from '../ui/Icone'
import { LocaisConhecidos } from './EditarDia'
import { EscolherGrupos, ListaHoras } from './EditarRegra'
import { frases, PerguntarPrazo } from './Prazo'

/** O ano que se está a ver. `inicio` só existe quando é um ano que ainda não começou. */
export interface NoAno { de: string; ate: string; inicio?: string }

/** "Sábado à tarde" e "domingo de manhã" */
export const naParte = (v: Vaga) => `${DIAS[v.dia]} ${v.parte === 'tardes' && (v.dia === 0 || v.dia === 6) ? 'à tarde' : PARTES.find((p) => p.v === v.parte)!.de}`

export function EditarReuniao({ tipo, reuniao, quando, fechar }: { tipo: TipoReuniao; reuniao?: Reuniao; quando: NoAno; fechar: () => void }) {
  const e = useEstado()
  const qual = REUNIOES.find((x) => x.v === tipo)!
  const [r, setR] = useState<Reuniao>(() => structuredClone(reuniao) ?? { id: novoId(), tipo, dia: qual.dia, hora: qual.hora, local: salao(e), ...(quando.inicio && { de: quando.inicio }) })
  const [pergunta, setPergunta] = useState<'mudar' | 'tirar'>()
  const guardar = () => {
    if (reuniao && igual(r, reuniao)) return true
    if (reuniao) { setPergunta('mudar'); return false }
    mudar((x) => mudarReuniao(x, undefined, { ...r, local: r.local.trim() }, { desde: quando.inicio ?? '' }, novoId))
    dizer('Reunião guardada.', true)
    return true
  }
  const podeEscalas = usePode('escalas')
  const aplicar = (x: Estado, p: Prazo) => mudarReuniao(x, reuniao!.id, pergunta === 'tirar' ? undefined : { ...r, local: r.local.trim() }, p, novoId, podeEscalas)
  return (
    <Janela titulo={qual.t} antes={guardar} fechar={fechar} rodape={<Botao tipo="perigo" icone="lixo" onClick={() => (reuniao ? setPergunta('tirar') : fechar())}>{reuniao ? 'Tirar' : 'Não juntar'}</Botao>}>
      <Grupo rotulo="Dia da semana"><Opcoes colunas={7} rotulo="Dia da semana" opcoes={ORDEM_DIAS.map((d) => ({ v: d, t: DIAS_CURTOS[d], nome: DIAS[d] }))} ativas={[r.dia]} escolher={(v) => setR({ ...r, dia: v })} /></Grupo>
      <Campo rotulo="Hora"><input type="time" value={r.hora} onChange={(ev) => { if (ev.target.value) setR({ ...r, hora: ev.target.value }) }} /></Campo>
      <Campo rotulo="Local"><input type="text" list="locais" maxLength={120} value={r.local} placeholder="Nome do local" onChange={(ev) => setR({ ...r, local: ev.target.value })} /></Campo>
      <LocaisConhecidos />
      {pergunta && (
        <PerguntarPrazo titulo={pergunta === 'tirar' ? 'Deixa de haver' : 'Mudar a reunião'} sub={pergunta === 'tirar' ? qual.t : `${maiuscula(DIAS[r.dia])} às ${r.hora}`} acao={pergunta === 'tirar' ? 'Tirar' : 'Mudar'} acaba={pergunta === 'tirar'}
          inicio={quando.inicio} limite={reuniao?.ate} semPrograma={pergunta === 'tirar' ? 'As saídas ao campo não mudam.' : podeEscalas ? 'As saídas ao campo não mudam. As outras tarefas que seguem as reuniões passam para os dias novos, com quem já lá estava.' : 'As saídas ao campo não mudam. Avisa quem organiza as outras tarefas, para passar quem já lá estava para o dia novo.'} aplicar={aplicar} feito={fechar} voltar={() => setPergunta(undefined)} largar={pergunta === 'mudar' ? { t: 'Deixar como estava', f: fechar } : undefined} />
      )}
    </Janela>
  )
}

export function EditarFeriados({ como, quando, fechar }: { como?: SaidaFeriados; quando: NoAno; fechar: () => void }) {
  const e = useEstado()
  const [f, setF] = useState<SaidaFeriados>(() => structuredClone(como) ?? { id: novoId(), horas: ['09:30'], local: salao(e), fora: ['ano-novo', 'pascoa', 'natal'], so: false })
  const [pergunta, setPergunta] = useState<'mudar' | 'tirar'>()
  const pronta: SaidaFeriados = { ...f, horas: [...new Set(f.horas)].sort(), local: f.local.trim() }, perguntar = Object.keys(e.meses).length > 0 || !!quando.inicio || !!como
  const aplicar = (x: Estado, p: Prazo) => { mudarFeriados(x, como?.id, pergunta === 'tirar' ? undefined : pronta, p, novoId); juntarIguais(x.feriados) }
  const guardar = () => {
    if (como && igual(pronta, como)) return true
    if (perguntar) { setPergunta('mudar'); return false }
    mudar((x) => { const { ate } = ateAoSeguinte(x.feriados, { desde: '' }); x.feriados.push({ ...pronta, ...(ate && { ate }) }) })
    return true
  }
  return (
    <Janela titulo="Saída nos feriados" sub="É de toda a congregação, e não de grupos." antes={guardar} fechar={fechar} rodape={<Botao tipo="perigo" icone="lixo" onClick={() => (como ? setPergunta('tirar') : fechar())}>{como ? 'Deixar de haver' : 'Não juntar'}</Botao>}>
      <Grupo rotulo="Horas"><ListaHoras horas={f.horas} por={(i, v) => setF({ ...f, horas: f.horas.map((h, k) => (k === i ? v : h)) })} tirar={(i) => setF({ ...f, horas: f.horas.filter((_, k) => k !== i) })} juntar={() => setF({ ...f, horas: [...f.horas, '14:30'] })} /></Grupo>
      <Campo rotulo="Local"><input type="text" list="locais" maxLength={120} value={f.local} placeholder="Nome do local" onChange={(ev) => setF({ ...f, local: ev.target.value })} /></Campo>
      <LocaisConhecidos />
      <Interruptor rotulo="Nos feriados só há esta" ajuda="Desligado, as saídas do costume a outras horas continuam. À mesma hora há sempre só esta." valor={f.so} mudar={(v) => setF({ ...f, so: v })} />
      {!como && <p className="nada">Natal, Páscoa e Ano Novo ficam sem saída. Depois ligas e desligas cada feriado na lista.</p>}
      {pergunta && (
        <PerguntarPrazo titulo={pergunta === 'tirar' ? 'Deixa de haver' : como ? 'Mudar os feriados' : 'Juntar os feriados'} sub={`${juntar(pronta.horas)}${pronta.local && `, ${pronta.local}`}`} acao={pergunta === 'tirar' ? 'Tirar' : como ? 'Mudar' : 'Juntar'} acaba={pergunta === 'tirar'}
          inicio={quando.inicio} limite={como?.ate} aplicar={aplicar} feito={fechar} voltar={() => setPergunta(undefined)} largar={pergunta === 'mudar' ? { t: como ? 'Deixar como estava' : 'Não juntar', f: fechar } : undefined} />
      )}
    </Janela>
  )
}

const VERAO = [{ v: 'dois', t: 'Julho e agosto', de: '07-01', ate: '08-31' }, { v: 'julho', t: 'Só julho', de: '07-01', ate: '07-31' }, { v: 'agosto', t: 'Só agosto', de: '08-01', ate: '08-31' }] as const

/** Uns tempos sem saída numa parte da semana. Cada ano decide-se outra vez. */
export function JuntarPausa({ vagas, ano, fechar }: { vagas: Vaga[]; ano: number; fechar: () => void }) {
  const e = useEstado()
  const hoje = paraIso(new Date()), k = (v: Vaga) => `${v.dia}${v.parte}`
  const tempos = VERAO.filter((x) => `${ano}-${x.ate}` >= hoje)
  const [vaga, setVaga] = useState(() => k(vagas.find((v) => v.dia === 6 && v.parte === 'tardes') ?? vagas[0]))
  const [tempo, setTempo] = useState<string>(tempos[0]?.v ?? 'outro')
  const [datas, setDatas] = useState({ de: `${ano}-01-01` > hoje ? `${ano}-07-01` : hoje, ate: `${ano}-01-01` > hoje ? `${ano}-08-31` : hoje })
  const t = tempos.find((x) => x.v === tempo), de = t ? `${ano}-${t.de}` : datas.de, ate = t ? `${ano}-${t.ate}` : datas.ate
  const qual = vagas.find((v) => k(v) === vaga) ?? vagas[0]
  const aplicar = useCallback((x: Estado) => acertarDatas(x, hoje, () => { x.pausas.push({ id: novoId(), ...qual, de, ate } satisfies Pausa) }), [hoje, qual, de, ate])
  const f = useMemo(() => { const x = structuredClone(e); aplicar(x); return efeito(e, x) }, [e, aplicar])
  return (
    <Janela titulo="Uns tempos sem saída" sub="Por exemplo no verão, por causa do calor." fim={null} fechar={fechar} rodape={<Botao tipo="forte" disabled={ate < de} onClick={() => { mudar(aplicar); dizer(`Sem saída ao ${naParte(qual)}, de ${dataPorExtenso(de)} a ${dataPorExtenso(ate)}.`.replace(/ao (segunda|terça|quarta|quinta|sexta)/, 'à $1'), true); fechar() }}>Juntar</Botao>}>
      <Grupo rotulo="O que deixa de haver"><Opcoes rotulo="O que deixa de haver" opcoes={vagas.map((v) => ({ v: k(v), t: maiuscula(naParte(v)) }))} ativas={[vaga]} escolher={setVaga} /></Grupo>
      <Grupo rotulo="Quando">
        <Opcoes rotulo="Quando" opcoes={[...tempos.map((x) => ({ v: x.v as string, t: x.t })), { v: 'outro', t: 'Outras datas' }]} ativas={[tempo]} escolher={setTempo} />
        {!t && <div className="duas-datas"><label>De<input type="date" value={datas.de} onChange={(ev) => ev.target.value && setDatas({ ...datas, de: ev.target.value })} /></label><label>Até<input type="date" value={datas.ate} min={datas.de} onChange={(ev) => ev.target.value && setDatas({ ...datas, ate: ev.target.value })} /></label></div>}
      </Grupo>
      <div className="vai-mudar" aria-live="polite"><h3>O que vai acontecer</h3><ul>{frases(f).map((x) => <li key={x}>{x}</li>)}<li><Icone n="historico" t={18} />Depois volta tudo ao costume.</li></ul></div>
    </Janela>
  )
}

/** Tira o endereço do meio do texto que o telemóvel copia com o nome do sítio. */
const endereco = (t: string) => mapaCerto(/https:\/\/\S+/i.exec(t)?.[0])

export function EditarLocal({ nome, onde, usado, quando, fechar }: { nome: string; onde: string; /** Há saídas daqui neste ano. */ usado: boolean; quando: NoAno; fechar: () => void }) {
  const e = useEstado()
  const l = localDe(e, nome)
  const [texto, setTexto] = useState(l?.mapa ?? '')
  const [mudou, setMudou] = useState(false)
  const [ver, setVer] = useState<number>()
  const zoom = eZoom(nome)
  const certo = endereco(texto), mau = !!texto.trim() && !certo
  const [chama, setChama] = useState(nome), novo = chama.trim()
  const semGuardar = useSairSemGuardar()
  const repetido = novo !== nome && locaisEmUso(e, '').some((x) => x.nome !== nome && simples(x.nome) === simples(novo))
  const guardar = () => {
    if (mau) return false
    if (certo !== l?.mapa) mudar((x) => {
      const y = localDe(x, nome)
      if (y) { if (certo) y.mapa = certo; else delete y.mapa } else x.locais.push({ id: novoId(), nome, mapa: certo })
      x.locais = x.locais.filter((z) => z.mapa || z.fotos?.length)
    })
    return true
  }
  /** O nome só muda ao fechar, para não ficar meio escrito nas folhas. */
  const fecharCerto = () => {
    if (mau || repetido) return semGuardar(`${texto} ${novo}`, mau ? 'O link não está certo.' : 'Já há um local com esse nome.')
    guardar()
    if (novo && novo !== nome) { mudar((x) => mudarNomeDoLocal(x, nome, novo, paraIso(new Date()))); dizer(`Passou a chamar-se ${novo} em todo o lado.`, true) }
    return true
  }
  const mudarFotos = (f: (l: string[]) => string[]) => mudar((x) => {
    let y = localDe(x, nome)
    if (!y) x.locais.push(y = { id: novoId(), nome })
    const fotos = f(y.fotos ?? [])
    if (fotos.length) y.fotos = fotos; else delete y.fotos
    x.locais = x.locais.filter((z) => z.mapa || z.fotos?.length)
  })
  const fotos = l?.fotos ?? []
  const grupos = gruposDoLocal(e, nome, quando.de, quando.ate)
  return (
    <Janela titulo={nome} sub={onde} antes={fecharCerto} fechar={fechar}
      rodape={usado || onde ? <Botao icone="repor" onClick={() => { if (guardar()) setMudou(true) }}>Mudou de sítio</Botao> : <Botao tipo="perigo" icone="lixo" onClick={() => { mudar((x) => { x.locais = x.locais.filter((y) => y.id !== l?.id) }); dizer('Local tirado.', true); fechar() }}>Tirar</Botao>}>
      <Campo rotulo="Nome" ajuda={repetido ? undefined : 'Muda em todo o lado onde este local aparece. Se passou a ser noutro sítio, toca em Mudou de sítio.'}>
        <input type="text" value={chama} maxLength={60} aria-invalid={repetido || undefined} onChange={(ev) => setChama(ev.target.value)} />
        {repetido && <small className="fora">Já há um local com este nome. Se passaram para lá, toca em Mudou de sítio.</small>}
      </Campo>
      <Campo rotulo={zoom ? 'Link para entrar' : 'Link do mapa'} ajuda={mau ? undefined : zoom ? 'Quem tem conta na app pode abri-lo. Deixa vazio se preferires enviar o link à parte.' : 'No Google Maps, toca em Partilhar e copia o link. Cola-o aqui.'}>
        <input type="url" inputMode="url" value={texto} placeholder={zoom ? 'https://zoom.us/j/' : 'https://maps.app.goo.gl/'} aria-invalid={mau || undefined} onChange={(ev) => setTexto(ev.target.value)} onBlur={guardar} />
        {mau && <small className="fora">Isto não parece um link. Tem de começar por https.</small>}
      </Campo>
      {certo && <a className="botao leve abrir-mapa" href={certo} target="_blank" rel="noopener noreferrer"><Icone n={zoom ? 'sair' : 'mapa'} t={20} /><span>{zoom ? 'Entrar no Zoom' : 'Abrir no mapa'}</span></a>}
      {(!zoom || fotos.length > 0) && <Grupo rotulo="Fotografias" ajuda="Para quem lá vai pela primeira vez reconhecer o sítio. Não aparecem na folha.">
        {fotos.length > 0 && <ul className="fotos">{fotos.map((f, i) => <li key={f.slice(-40)}><button type="button" aria-label={`Ver a fotografia ${i + 1} em grande`} onClick={() => setVer(i)}><img src={f} alt="" /></button><BotaoIcone icone="fechar" rotulo={`Tirar a fotografia ${i + 1}`} onClick={() => { mudarFotos((x) => x.filter((y) => y !== f)); dizer('Fotografia tirada.', true) }} /></li>)}</ul>}
        {fotos.length < MAX_FOTOS && <EscolherFicheiro icone="imagem" aceita="image/*" escolher={(f) => lerFoto(f).then((x) => mudarFotos((y) => [...y.filter((z) => z !== x), x].slice(0, MAX_FOTOS)), () => avisar('Não deu para abrir essa fotografia.'))}>{fotos.length ? 'Juntar outra' : 'Juntar uma fotografia'}</EscolherFicheiro>}
      </Grupo>}
      {usado && (e.grupos.length > 0 ? (
        <Grupo rotulo="Grupos que saem daqui" ajuda={grupos.length ? 'A proposta escolhe entre as pessoas destes grupos, e só vai buscar outra se nenhuma puder.' : 'Sem nenhum escolhido, pode dirigir aqui qualquer pessoa.'}>
          <EscolherGrupos rotulo="Grupos que saem daqui" ativos={grupos} tocar={(g, sai) => mudar((x) => porGrupoEm(x, g, nome, sai, { de: quando.de, ate: quando.ate, futuro: !!quando.inicio }, novoId))} />
        </Grupo>
      ) : <Grupo rotulo="Grupos que saem daqui"><p className="nada">Cria primeiro os grupos da congregação.</p><Botao tipo="leve" icone="grupos" onClick={() => ir('grupos')}>Ir para os grupos</Botao></Grupo>)}
      {ver !== undefined && <VerFotos nome={nome} fotos={fotos} inicio={ver} fechar={() => setVer(undefined)} />}
      {mudou && <MudarLocal nome={nome} onde={onde} quando={quando} voltar={() => setMudou(false)} feito={fechar} />}
    </Janela>
  )
}

function MudarLocal({ nome, onde, quando, voltar, feito }: { nome: string; onde: string; quando: NoAno; voltar: () => void; feito: () => void }) {
  const [como, setComo] = useState<'outro' | 'acaba'>('outro')
  const [novo, setNovo] = useState('')
  const para = como === 'outro' ? novo.trim() : undefined
  const aplicar = useCallback((x: Estado, p: Prazo) => mudarLocal(x, nome, para, p), [nome, para])
  return (
    <PerguntarPrazo titulo={nome} sub={onde} inicio={quando.inicio} aplicar={aplicar} feito={feito} voltar={voltar} acaba={como === 'acaba'} pronto={como === 'acaba' || (!!para && para !== nome)}>
      <Grupo rotulo="O que mudou"><Opcoes rotulo="O que mudou" opcoes={[{ v: 'outro', t: 'Passa a ser noutro sítio' }, { v: 'acaba', t: 'Deixa de haver aqui' }]} ativas={[como]} escolher={(v) => setComo(v)} /></Grupo>
      {como === 'outro' && <Campo rotulo="Novo local" ajuda="Pode ser a casa de outra pessoa, ou um sítio que já usam. Os grupos vão com ela."><input type="text" list="locais" autoFocus maxLength={60} value={novo} placeholder="Por exemplo, Casa dos Moura" onChange={(ev) => setNovo(ev.target.value)} /></Campo>}
      <LocaisConhecidos />
    </PerguntarPrazo>
  )
}
