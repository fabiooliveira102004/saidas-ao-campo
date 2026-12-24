import { useState } from 'react'
import { acertarDatas, deIso, DIAS, juntarPalavras as juntar, maiuscula, novoId, ORDEM_DIAS, paraIso, parteDoDia, valeEm } from '../dados/calendario'
import { vagasComSaida } from '../dados/disponivel'
import { corDoGrupo, gruposPorOrdem } from '../dados/grupos'
import { feriadosCom, feriadosEntre, gruposDoLocal, gruposVivos, juntarIguais, localDe, mapaDe, mudarFeriados, REUNIOES, reuniaoEmCima, reuniaoNaSaida, reunioesEntre } from '../dados/horario'
import { mudar, useEstado } from '../dados/loja'
import { dataPorExtenso, locaisEmUso } from '../dados/mudancas'
import type { Datado, DiaSemana, Pausa, Regra, Reuniao, SaidaFeriados, TipoReuniao } from '../dados/tipos'
import { Botao, BotaoIcone, CampoData, dizer, Interruptor } from '../ui/base'
import { eZoom } from '../dados/zoom'
import { ImagemDoLocal, VerFotos } from '../ui/Fotos'
import { Icone } from '../ui/Icone'
import { EditarRegra, quandoVale } from './EditarRegra'
import { EditarFeriados, EditarLocal, EditarReuniao, JuntarPausa, naParte, type NoAno } from './HorarioJanelas'

type Aberto = { t: 'regra'; regra: Regra; nova: boolean } | { t: 'local'; nome: string } | { t: 'reuniao'; tipo: TipoReuniao; reuniao?: Reuniao } | { t: 'feriados'; como?: SaidaFeriados } | { t: 'pausa' }

/** Etiquetas com os grupos, cada um com a sua cor. */
function Etiquetas({ grupos }: { grupos: string[] }) {
  const e = useEstado()
  return grupos.length ? <span className="etiquetas">{gruposPorOrdem(e).filter((g) => grupos.includes(g.id)).map((g) => <i key={g.id} data-cor={corDoGrupo(e, g.id)}>{g.nome}</i>)}</span> : null
}

const PARTES = [{ v: 'semana', t: 'Semana' }, { v: 'feriados', t: 'Feriados e pausas' }, { v: 'locais', t: 'Locais' }] as const

/** O horário de um ano. Pode deixar-se pronto o do ano que vem, e só começa a 1 de janeiro. */
export function Horario() {
  const e = useEstado()
  const hoje = paraIso(new Date()), este = Number(hoje.slice(0, 4))
  const [ano, setAno] = useState(este)
  const [parte, setParte] = useState<(typeof PARTES)[number]['v']>('semana')
  const [aberto, setAberto] = useState<Aberto>()
  const [fotos, setFotos] = useState<{ nome: string; fotos: string[] }>()
  const [verAntigas, setVerAntigas] = useState(false)
  const futuro = ano > este, quando: NoAno = { de: futuro ? `${ano}-01-01` : hoje, ate: `${ano}-12-31`, ...(futuro && { inicio: `${ano}-01-01` }) }
  const noAno = (x: Datado) => (!x.ate || x.ate >= quando.de) && (!x.de || x.de <= quando.ate), acabou = (x: Datado) => !!x.ate && x.ate < hoje
  const prazo = (x: Datado) => maiuscula([x.de && x.de > quando.de && `a partir de ${dataPorExtenso(x.de)}`, x.ate && x.ate <= quando.ate && `até ${dataPorExtenso(x.ate)}`].filter(Boolean).join(', '))
  const antigas = e.regras.filter(acabou).length, locais = locaisEmUso(e, quando.de, quando.ate)
  const nova = (dia: DiaSemana = 6) => setAberto({ t: 'regra', nova: true, regra: { id: novoId(), dia, horas: ['09:30'], locais: [locais[0]?.nome ?? ''], ocorrencias: [], meses: [], ativa: true } })
  const fechar = () => setAberto(undefined)

  const usos = (l: (typeof locais)[number]) => maiuscula(juntar([
    ...ORDEM_DIAS.map((dia) => ({ dia, horas: [...new Set(l.regras.filter((r) => r.dia === dia).flatMap((r) => r.horas))].sort() })).filter((x) => x.horas.length).map((x) => `${DIAS[x.dia]} às ${juntar(x.horas)}`),
    ...(l.feriados ? ['feriados'] : []), ...(l.reunioes ? ['reuniões'] : []),
  ]))
  const pausas = e.pausas.filter((p) => p.ate >= quando.de && p.de <= quando.ate).sort((a, b) => a.de.localeCompare(b.de))
  const pausasDe = (r: Regra) => pausas.filter((p) => p.dia === r.dia && r.horas.some((h) => parteDoDia(h) === p.parte))
  const datas = (p: Pausa) => `de ${dataPorExtenso(p.de)} a ${dataPorExtenso(p.ate)}`
  const tirarPausa = (p: Pausa) => { mudar((x) => acertarDatas(x, hoje, () => { x.pausas = x.pausas.filter((y) => y.id !== p.id) })); dizer('Volta a haver saída nessas semanas.', true) }
  const vagas = vagasComSaida(e, quando.de, quando.ate)

  const feriados = feriadosEntre(e, quando.de, quando.ate), como = feriados[0]
  const lista = feriadosCom(e, ano, undefined).filter((f) => f.data >= hoje).map((f) => { const c = e.feriados.find((x) => valeEm(x, f.data)); return { ...f, como: c, ha: !!c && !c.fora.includes(f.id), reuniao: c?.horas.map((h) => reuniaoEmCima(e, f.data, h)).find(Boolean) } })
  const porDia = ORDEM_DIAS.map((dia) => ({
    dia,
    reunioes: REUNIOES.flatMap((q) => reunioesEntre(e, q.v, quando.de, quando.ate).filter((r) => r.dia === dia).map((r) => ({ tipo: q.v, r }))),
    regras: e.regras.filter((r) => r.dia === dia && (noAno(r) || (verAntigas && acabou(r)))).sort((a, b) => (a.ate ?? '9').localeCompare(b.ate ?? '9') || (a.horas[0] ?? '').localeCompare(b.horas[0] ?? '')),
  }))
  const vazios = porDia.filter((d) => !d.reunioes.length && !d.regras.length).map((d) => DIAS[d.dia]), porDizer = REUNIOES.filter((q) => !reunioesEntre(e, q.v, quando.de, quando.ate).length)
  const emCima = (r: Regra) => (r.ativa ? reuniaoNaSaida(e, r, quando.de, quando.ate) : undefined)
  const alternar = (id: string, c: SaidaFeriados) => mudar((x) => {
    mudarFeriados(x, c.id, { ...c, fora: c.fora.includes(id) ? c.fora.filter((y) => y !== id) : [...c.fora, id] }, { desde: quando.de }, novoId)
    juntarIguais(x.feriados)
  })

  return (
    <div className="pagina horario">
      <header className="cabeca-pagina">
        <div className="titulo-com-ano"><h1>Horários e locais</h1><div className="opcoes vista anos" role="group" aria-label="Ano">{[este, este + 1].map((a) => <button type="button" key={a} aria-pressed={a === ano} onClick={() => { setAno(a); setVerAntigas(false) }}>{a}</button>)}</div></div>
        <p>{futuro ? 'O que mudares aqui só começa a valer a 1 de janeiro. Até lá fica tudo como está.' : 'Toca no que for preciso mudar. A app pergunta a partir de quando.'}</p>
      </header>
      <div className="opcoes vista partes" role="group" aria-label="O que queres ver">{PARTES.map((p) => <button type="button" key={p.v} aria-pressed={p.v === parte} onClick={() => setParte(p.v)}>{p.t}</button>)}</div>
      <div key={`${ano} ${parte}`} className="horario-ano">
        {parte === 'semana' && (
          <section aria-label="Semana">
            <ul className="semana">
              {porDia.filter((d) => d.reunioes.length || d.regras.length).map(({ dia, reunioes, regras }) => (
                <li key={dia}>
                  <h2>{maiuscula(DIAS[dia])}</h2>
                  <div>
                    {[...reunioes.map(({ tipo, r }) => ({ hora: r.hora, ver: (
                      <button type="button" key={r.id} className="marcacao reuniao" onClick={() => setAberto({ t: 'reuniao', tipo, reuniao: r })}>
                        <span className="horas"><time>{r.hora}</time></span>
                        <span><strong>Reunião</strong>{r.local && <span>{r.local}</span>}{prazo(r) && <em>{prazo(r)}</em>}</span>
                        <Icone n="direita" t={18} />
                      </button>
                    ) })), ...regras.map((r) => {
                      const comGrupos = r.locais.some((_, i) => gruposVivos(e, r.grupos?.[i]).length), quais = quandoVale(r)
                      const dentro = (
                        <>
                          <span className="horas">{r.horas.length ? r.horas.map((h) => <time key={h}>{h}</time>) : 'Sem hora'}</span>
                          <span>
                            <strong>Saída ao campo</strong>
                            {comGrupos ? r.locais.map((l, i) => <span className="casa-grupos" key={i}>{l || 'Sem local'}<Etiquetas grupos={gruposVivos(e, r.grupos?.[i])} /></span>) : <span>{juntar(r.locais.filter(Boolean)) || 'Sem local'}</span>}
                            {!r.ativa ? <small>Desligada</small> : quais !== 'Todas as semanas' && <small>{quais}</small>}
                            {prazo(r) && !acabou(r) && <em>{prazo(r)}</em>}
                            {acabou(r) && <em>Até {dataPorExtenso(r.ate!)} de {r.ate!.slice(0, 4)}</em>}
                            {!acabou(r) && emCima(r) && <em>Calha em cima da reunião das {emCima(r)!.hora}</em>}
                            {!acabou(r) && pausasDe(r).map((p) => <em key={p.id}>Sem saída {p.parte === 'tardes' ? 'à tarde' : 'de manhã'} {datas(p)}</em>)}
                          </span>
                        </>
                      )
                      return { hora: r.horas[0] ?? '', ver: acabou(r) ? <div key={r.id} className="marcacao antiga">{dentro}</div> : <button type="button" key={r.id} className={`marcacao ${r.ativa ? '' : 'pausa'}`} onClick={() => setAberto({ t: 'regra', regra: r, nova: false })}>{dentro}<Icone n="direita" t={18} /></button> }
                    })].sort((a, b) => a.hora.localeCompare(b.hora)).map((x) => x.ver)}
                  </div>
                </li>
              ))}
            </ul>
            {vazios.length > 0 && <p className="dias-vazios">{vazios.length === 7 ? 'Ainda não há nada marcado.' : `${maiuscula(juntar(vazios))} sem nada marcado.`}</p>}
            <div className="botoes">
              <Botao icone="mais" onClick={() => nova()}>Juntar uma saída</Botao>
              {porDizer.map((q) => <Botao key={q.v} icone="mais" onClick={() => setAberto({ t: 'reuniao', tipo: q.v })}>{q.t}</Botao>)}
            </div>
            {!futuro && antigas > 0 && <button type="button" className="ligacao" onClick={() => setVerAntigas(!verAntigas)}>{verAntigas ? 'Esconder o que já acabou' : 'Ver como era antes'}</button>}
          </section>
        )}

        {parte === 'feriados' && <section>
          <h2>Feriados</h2>
          {como ? (
            <>
              <p>A saída é de toda a congregação, e não de grupos.</p>
              {feriados.map((f) => <button type="button" key={f.id} className="regra dos-feriados" onClick={() => setAberto({ t: 'feriados', como: f })}><strong>{juntar(f.horas)}</strong><span>{f.local || 'Sem local'}<small>{f.so ? 'Nesses dias só há esta' : 'As do costume a outras horas continuam'}</small>{prazo(f) && <em>{prazo(f)}</em>}</span><Icone n="direita" t={18} /></button>)}
              {lista.length > 0 && <ul className="os-feriados">{lista.map((f) => <li key={f.id} className={f.ha ? (f.reuniao ? 'com-reuniao' : '') : 'fora'}>{f.como ? <Interruptor rotulo={maiuscula(f.nome)} ajuda={`${maiuscula(DIAS[deIso(f.data).getDay()])}, ${dataPorExtenso(f.data)}${f.ha ? (f.reuniao ? `, há reunião às ${f.reuniao.hora}` : '') : ', sem saída'}`} valor={f.ha} mudar={() => alternar(f.id, f.como!)} /> : <span className="interruptor"><span>{maiuscula(f.nome)}<small>{dataPorExtenso(f.data)}</small></span></span>}</li>)}</ul>}
            </>
          ) : (
            <>
              <p>Se costuma haver saída nos feriados, diz a que horas e onde. Depois escolhes em quais não há.</p>
              <Botao icone="mais" onClick={() => setAberto({ t: 'feriados' })}>Há saída nos feriados</Botao>
            </>
          )}
          <CampoData rotulo="Feriado do concelho" classe="feriado do-concelho" limpa valor={e.opcoes.feriado ? `${ano}-${e.opcoes.feriado}` : ''} mudar={(v) => mudar((x) => acertarDatas(x, hoje, () => { if (v) x.opcoes.feriado = v.slice(5); else delete x.opcoes.feriado }))} />
        </section>}

        {parte === 'feriados' && vagas.length > 0 && (
          <section>
            <h2>Uns tempos sem saída</h2>
            <p>Por exemplo o sábado à tarde em julho e agosto, por causa do calor. Cada ano decide-se outra vez.</p>
            {pausas.length > 0 && <ul className="lista">{pausas.map((p) => <li key={p.id}><span className="linha-pausa"><Icone n="sol" t={22} /><span><strong>{maiuscula(naParte(p))}</strong><small>{maiuscula(datas(p))}</small></span></span><BotaoIcone icone="fechar" rotulo={`Tirar a pausa, ${naParte(p)}`} onClick={() => tirarPausa(p)} /></li>)}</ul>}
            <Botao icone="mais" onClick={() => setAberto({ t: 'pausa' })}>Juntar uma pausa</Botao>
          </section>
        )}

        {parte === 'locais' && (locais.length > 0 ? (
          <section aria-label="Locais">
            <p>Toca na fotografia para a ver em grande, ou no nome para mudar o mapa, as fotografias e os grupos.</p>
            <ul className="lista locais">
              {locais.map((l) => {
                const sitio = localDe(e, l.nome), mapa = mapaDe(e, l.nome), zoom = eZoom(l.nome)
                return (
                  <li key={l.nome}>
                    <ImagemDoLocal nome={l.nome} fotos={sitio?.fotos} abrir={() => setFotos({ nome: l.nome, fotos: sitio!.fotos! })} />
                    <button type="button" onClick={() => setAberto({ t: 'local', nome: l.nome })}><span><strong>{l.nome}</strong><small>{usos(l) || `Não se usa em ${ano}`}</small><Etiquetas grupos={gruposDoLocal(e, l.nome, quando.de, quando.ate)} /></span><Icone n="direita" t={18} /></button>
                    {mapa && <a className="so-icone" href={mapa} target="_blank" rel="noopener noreferrer" aria-label={zoom ? `Entrar no ${l.nome}` : `Abrir ${l.nome} no mapa`} title={zoom ? 'Entrar no Zoom' : 'Abrir no mapa'}><Icone n={zoom ? 'sair' : 'mapa'} /></a>}
                  </li>
                )
              })}
            </ul>
          </section>
        ) : <p className="nada">Os locais aparecem aqui quando houver saídas ou reuniões.</p>)}
      </div>

      {fotos && <VerFotos {...fotos} fechar={() => setFotos(undefined)} />}
      {aberto?.t === 'regra' && <EditarRegra key={aberto.regra.id} regra={aberto.regra} nova={aberto.nova} inicio={quando.inicio} fechar={fechar} />}
      {aberto?.t === 'reuniao' && <EditarReuniao key={aberto.reuniao?.id ?? aberto.tipo} tipo={aberto.tipo} reuniao={aberto.reuniao} quando={quando} fechar={fechar} />}
      {aberto?.t === 'feriados' && <EditarFeriados key={aberto.como?.id} como={aberto.como} quando={quando} fechar={fechar} />}
      {aberto?.t === 'pausa' && <JuntarPausa vagas={vagas} ano={ano} fechar={fechar} />}
      {aberto?.t === 'local' && (() => { const l = locais.find((x) => x.nome === aberto.nome); return <EditarLocal key={aberto.nome} nome={aberto.nome} onde={l ? usos(l) : ''} usado={!!l?.regras.length} quando={quando} fechar={fechar} /> })()}
    </div>
  )
}
