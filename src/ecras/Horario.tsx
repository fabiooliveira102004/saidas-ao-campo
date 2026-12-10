import { useState } from 'react'
import { acertarDatas, deIso, DIAS, juntarPalavras as juntar, maiuscula, novoId, ORDEM_DIAS, paraIso, parteDoDia, valeEm } from '../dados/calendario'
import { vagasComSaida } from '../dados/disponivel'
import { corDoGrupo, gruposPorOrdem } from '../dados/grupos'
import { feriadosCom, feriadosEntre, gruposDoLocal, gruposVivos, juntarIguais, localDe, mapaDe, mudarFeriados, novidadesDoAno, REUNIOES, reuniaoEmCima, reuniaoNaSaida, reunioesEntre } from '../dados/horario'
import { mudar, useEstado } from '../dados/loja'
import { dataPorExtenso, locaisEmUso } from '../dados/mudancas'
import type { Datado, DiaSemana, Pausa, Regra, Reuniao, SaidaFeriados, TipoReuniao } from '../dados/tipos'
import { Botao, BotaoIcone, dizer, Interruptor } from '../ui/base'
import { Icone } from '../ui/Icone'
import { EditarRegra, quandoVale } from './EditarRegra'
import { EditarFeriados, EditarLocal, EditarReuniao, JuntarPausa, naParte, type NoAno } from './HorarioJanelas'

type Aberto = { t: 'regra'; regra: Regra; nova: boolean } | { t: 'local'; nome: string } | { t: 'reuniao'; tipo: TipoReuniao; reuniao?: Reuniao } | { t: 'feriados'; como?: SaidaFeriados } | { t: 'pausa' }

/** Etiquetas com os grupos, cada um com a sua cor. */
function Etiquetas({ grupos }: { grupos: string[] }) {
  const e = useEstado()
  return grupos.length ? <span className="etiquetas">{gruposPorOrdem(e).filter((g) => grupos.includes(g.id)).map((g) => <i key={g.id} data-cor={corDoGrupo(e, g.id)}>{g.nome}</i>)}</span> : null
}

/** O horário de um ano. Pode deixar-se pronto o do ano que vem, e só começa a 1 de janeiro. */
export function Horario() {
  const e = useEstado()
  const hoje = paraIso(new Date()), este = Number(hoje.slice(0, 4))
  const [ano, setAno] = useState(este)
  const [aberto, setAberto] = useState<Aberto>()
  const [verAntigas, setVerAntigas] = useState(false)
  const futuro = ano > este, quando: NoAno = { de: futuro ? `${ano}-01-01` : hoje, ate: `${ano}-12-31`, ...(futuro && { inicio: `${ano}-01-01` }) }
  const noAno = (x: Datado) => (!x.ate || x.ate >= quando.de) && (!x.de || x.de <= quando.ate), acabou = (x: Datado) => !!x.ate && x.ate < hoje
  const prazo = (x: Datado) => maiuscula([x.de && x.de > quando.de && `a partir de ${dataPorExtenso(x.de)}`, x.ate && x.ate <= quando.ate && `até ${dataPorExtenso(x.ate)}`].filter(Boolean).join(', '))
  const antigas = e.regras.filter(acabou).length, locais = locaisEmUso(e, quando.de, quando.ate), doAno = futuro ? novidadesDoAno(e, ano) : []
  const nova = (dia: DiaSemana) => setAberto({ t: 'regra', nova: true, regra: { id: novoId(), dia, horas: ['09:30'], locais: [locais[0]?.nome ?? ''], ocorrencias: [], meses: [], ativa: true } })
  const fechar = () => setAberto(undefined)

  const usos = (l: (typeof locais)[number]) => maiuscula(juntar([
    ...new Set([...l.regras].sort((a, b) => ORDEM_DIAS.indexOf(a.dia) - ORDEM_DIAS.indexOf(b.dia)).map((r) => `${DIAS[r.dia]} às ${juntar(r.horas)}`)),
    ...(l.feriados ? ['feriados'] : []), ...(l.reunioes ? ['reuniões'] : []),
  ]))
  const pausas = e.pausas.filter((p) => p.ate >= quando.de && p.de <= quando.ate).sort((a, b) => a.de.localeCompare(b.de))
  const novidades = futuro ? [...doAno, ...pausas.map((p) => `Sem saída ${p.dia === 0 || p.dia === 6 ? 'ao' : 'à'} ${naParte(p)}, ${datas(p)}`)] : []
  const pausasDe = (r: Regra) => pausas.filter((p) => p.dia === r.dia && r.horas.some((h) => parteDoDia(h) === p.parte))
  const datas = (p: Pausa) => `de ${dataPorExtenso(p.de)} a ${dataPorExtenso(p.ate)}`
  const tirarPausa = (p: Pausa) => { mudar((x) => acertarDatas(x, hoje, () => { x.pausas = x.pausas.filter((y) => y.id !== p.id) })); dizer('Volta a haver saída nessas semanas.', true) }
  const vagas = vagasComSaida(e, quando.de, quando.ate)

  const feriados = feriadosEntre(e, quando.de, quando.ate), como = feriados[0]
  const lista = feriadosCom(e, ano, undefined).filter((f) => f.data >= hoje).map((f) => { const c = e.feriados.find((x) => valeEm(x, f.data)); return { ...f, como: c, ha: !!c && !c.fora.includes(f.id), reuniao: c?.horas.map((h) => reuniaoEmCima(e, f.data, h)).find(Boolean) } })
  const emCima = (r: Regra) => (r.ativa ? reuniaoNaSaida(e, r, quando.de, quando.ate) : undefined)
  const alternar = (id: string, c: SaidaFeriados) => mudar((x) => {
    mudarFeriados(x, c.id, { ...c, fora: c.fora.includes(id) ? c.fora.filter((y) => y !== id) : [...c.fora, id] }, { desde: quando.de }, novoId)
    juntarIguais(x.feriados)
  })

  return (
    <div className="pagina horario">
      <header className="cabeca-pagina"><h1>Horário</h1><p>As reuniões, as saídas, os feriados e os locais. Muda o que for preciso, e a app pergunta a partir de quando.</p></header>
      <div className="opcoes vista anos" role="group" aria-label="Ano">{[este, este + 1].map((a) => <button type="button" key={a} aria-pressed={a === ano} onClick={() => { setAno(a); setVerAntigas(false) }}>{a}</button>)}</div>
      <div key={ano} className="horario-ano">
        {futuro && (
          <section className="novidades">
            <h2>{novidades.length ? `O que muda em ${ano}` : `${ano} está igual a ${ano - 1}`}</h2>
            {novidades.length ? <ul>{novidades.map((x) => <li key={x}><Icone n="certo" t={18} />{x}</li>)}</ul> : <p>Muda aqui o que for diferente. Só começa a valer a 1 de janeiro, e até lá fica tudo como está.</p>}
          </section>
        )}

        <section>
          <h2>Reuniões</h2>
          <div className="reunioes">
            {REUNIOES.map((q) => {
              const l = reunioesEntre(e, q.v, quando.de, quando.ate)
              return l.length ? l.map((r) => (
                <button type="button" key={r.id} onClick={() => setAberto({ t: 'reuniao', tipo: q.v, reuniao: r })}>
                  <small>{q.curto}</small><strong>{maiuscula(DIAS[r.dia])}</strong><time>{r.hora}</time>{r.local && <span>{r.local}</span>}{prazo(r) && <em>{prazo(r)}</em>}
                </button>
              )) : <button type="button" key={q.v} className="vazio" onClick={() => setAberto({ t: 'reuniao', tipo: q.v })}><small>{q.curto}</small><strong><Icone n="mais" t={20} />Dizer quando é</strong></button>
            })}
          </div>
        </section>

        <section>
          <h2>Saídas ao campo</h2>
          <div className="horario-dias">
            {ORDEM_DIAS.map((dia) => {
              const regras = e.regras.filter((r) => r.dia === dia && (noAno(r) || (verAntigas && acabou(r)))).sort((a, b) => (a.ate ?? '9').localeCompare(b.ate ?? '9'))
              return (
                <section key={dia} className={regras.length ? '' : 'vazia'}>
                  <h3>{maiuscula(DIAS[dia])}</h3>
                  <div>
                    {regras.map((r) => {
                      const comGrupos = r.locais.some((_, i) => gruposVivos(e, r.grupos?.[i]).length)
                      const dentro = (
                        <>
                          <strong>{juntar(r.horas) || 'Sem hora'}</strong>
                          <span>
                            {comGrupos ? r.locais.map((l, i) => <span className="casa-grupos" key={i}>{l || 'Sem local'}<Etiquetas grupos={gruposVivos(e, r.grupos?.[i])} /></span>) : juntar(r.locais.filter(Boolean)) || 'Sem local'}
                            <small>{r.ativa ? quandoVale(r) : 'Desligada'}</small>
                            {prazo(r) && !acabou(r) && <em>{prazo(r)}</em>}
                            {acabou(r) && <em>Até {dataPorExtenso(r.ate!)} de {r.ate!.slice(0, 4)}</em>}
                            {!acabou(r) && emCima(r) && <em>Calha em cima da reunião das {emCima(r)!.hora}</em>}
                            {!acabou(r) && pausasDe(r).map((p) => <em key={p.id}>Sem saída {p.parte === 'tardes' ? 'à tarde' : 'de manhã'} {datas(p)}</em>)}
                          </span>
                        </>
                      )
                      return acabou(r) ? <div key={r.id} className="regra antiga">{dentro}</div> : <button type="button" key={r.id} className={`regra ${r.ativa ? '' : 'pausa'}`} onClick={() => setAberto({ t: 'regra', regra: r, nova: false })}>{dentro}</button>
                    })}
                    {!regras.length && <p>Sem saída</p>}
                  </div>
                  <BotaoIcone icone="mais" rotulo={`Juntar saída, ${DIAS[dia]}`} onClick={() => nova(dia)} />
                </section>
              )
            })}
          </div>
          {!futuro && antigas > 0 && <button type="button" className="ligacao" onClick={() => setVerAntigas(!verAntigas)}>{verAntigas ? 'Esconder o que já acabou' : 'Ver como era antes'}</button>}
        </section>

        {vagas.length > 0 && (
          <section>
            <h2>Uns tempos sem saída</h2>
            <p>Por exemplo o sábado à tarde em julho e agosto, por causa do calor. Cada ano decide-se outra vez.</p>
            {pausas.length > 0 && <ul className="lista">{pausas.map((p) => <li key={p.id}><span className="linha-pausa"><Icone n="sol" t={22} /><span><strong>{maiuscula(naParte(p))}</strong><small>{maiuscula(datas(p))}</small></span></span><BotaoIcone icone="fechar" rotulo={`Tirar a pausa, ${naParte(p)}`} onClick={() => tirarPausa(p)} /></li>)}</ul>}
            <Botao icone="mais" onClick={() => setAberto({ t: 'pausa' })}>Juntar uma pausa</Botao>
          </section>
        )}

        <section>
          <h2>Feriados</h2>
          {como ? (
            <>
              <p>A saída é de toda a congregação, e não de um grupo.</p>
              {feriados.map((f) => <button type="button" key={f.id} className="regra dos-feriados" onClick={() => setAberto({ t: 'feriados', como: f })}><strong>{juntar(f.horas)}</strong><span>{f.local || 'Sem local'}<small>{f.so ? 'Nesses dias só há esta' : 'As do costume a outras horas continuam'}</small>{prazo(f) && <em>{prazo(f)}</em>}</span><Icone n="direita" t={18} /></button>)}
              {lista.length > 0 && <ul className="os-feriados">{lista.map((f) => <li key={f.id} className={f.ha ? (f.reuniao ? 'com-reuniao' : '') : 'fora'}>{f.como ? <Interruptor rotulo={maiuscula(f.nome)} ajuda={`${maiuscula(DIAS[deIso(f.data).getDay()])}, ${dataPorExtenso(f.data)}${f.ha ? (f.reuniao ? `, há reunião às ${f.reuniao.hora}` : '') : ', sem saída'}`} valor={f.ha} mudar={() => alternar(f.id, f.como!)} /> : <span className="interruptor"><span>{maiuscula(f.nome)}<small>{dataPorExtenso(f.data)}</small></span></span>}</li>)}</ul>}
            </>
          ) : (
            <>
              <p>Se costuma haver saída nos feriados, diz a que horas e onde. Depois escolhes em quais não há.</p>
              <Botao icone="mais" onClick={() => setAberto({ t: 'feriados' })}>Há saída nos feriados</Botao>
            </>
          )}
          <label className="feriado do-concelho">Feriado do concelho<input type="date" value={e.opcoes.feriado ? `${ano}-${e.opcoes.feriado}` : ''} onChange={(ev) => { const v = ev.target.value; mudar((x) => acertarDatas(x, hoje, () => { if (v) x.opcoes.feriado = v.slice(5); else delete x.opcoes.feriado }), 'feriado') }} /></label>
        </section>

        {locais.length > 0 && (
          <section>
            <h2>Locais</h2>
            <p>Toca num local para juntar o mapa e fotografias, dizer que grupos saem de lá ou dizer que mudou de sítio.</p>
            <ul className="lista">
              {locais.map((l) => (
                <li key={l.nome}>
                  <button type="button" onClick={() => setAberto({ t: 'local', nome: l.nome })}>{localDe(e, l.nome)?.fotos?.[0] ? <img className="miniatura" src={localDe(e, l.nome)!.fotos![0]} alt="" /> : <i className="miniatura" aria-hidden="true"><Icone n="mapa" t={20} /></i>}<span><strong>{l.nome}</strong><small>{usos(l) || `Não se usa em ${ano}`}</small><Etiquetas grupos={gruposDoLocal(e, l.nome, quando.de, quando.ate)} /></span>{!mapaDe(e, l.nome) && <small>Juntar mapa</small>}<Icone n="direita" t={18} /></button>
                  {mapaDe(e, l.nome) && <a className="so-icone" href={mapaDe(e, l.nome)} target="_blank" rel="noopener noreferrer" aria-label={`Abrir ${l.nome} no mapa`} title="Abrir no mapa"><Icone n="mapa" /></a>}
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>

      {aberto?.t === 'regra' && <EditarRegra regra={aberto.regra} nova={aberto.nova} inicio={quando.inicio} fechar={fechar} />}
      {aberto?.t === 'reuniao' && <EditarReuniao tipo={aberto.tipo} reuniao={aberto.reuniao} quando={quando} fechar={fechar} />}
      {aberto?.t === 'feriados' && <EditarFeriados como={aberto.como} quando={quando} fechar={fechar} />}
      {aberto?.t === 'pausa' && <JuntarPausa vagas={vagas} ano={ano} fechar={fechar} />}
      {aberto?.t === 'local' && (() => { const l = locais.find((x) => x.nome === aberto.nome); return <EditarLocal nome={aberto.nome} onde={l ? usos(l) : ''} usado={!!l?.regras.length} quando={quando} fechar={fechar} /> })()}
    </div>
  )
}
