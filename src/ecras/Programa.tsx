import { useEffect, useMemo, useRef, useState } from 'react'
import { chaveMes, deIso, DIAS, diasNoMes, feriado, gerarMes, inicioSemana, maiuscula, MESES, nomeMes, novoId, numeroDia, ordenar, porSemanas, regerarMes, somarDias, somarMeses, tituloMes } from '../dados/calendario'
import { distribuir, textoNome, vazio, verificar, type Aviso } from '../dados/distribuir'
import { desfazer, mudar, useEstado, useLoja } from '../dados/loja'
import type { Dia } from '../dados/tipos'
import { Folha } from '../folha/Folha'
import { Botao, BotaoIcone, dizer, Janela, useLargo } from '../ui/base'
import { Icone } from '../ui/Icone'
import { EditarDia } from './EditarDia'
import { EscolherNome, type Lugar } from './EscolherNome'
import { Partilhar } from './Partilhar'

type Aberto = { t: 'nome'; lugar: Lugar } | { t: 'dia'; id: string } | { t: 'partilhar' } | { t: 'mais' } | null

export function MudarMes({ chave, setChave }: { chave: string; setChave: (c: string) => void }) {
  return (
    <div className="mudar-mes">
      <BotaoIcone icone="esquerda" rotulo="Mês anterior" onClick={() => setChave(somarMeses(chave, -1))} />
      <h1 key={chave} aria-live="polite">{maiuscula(nomeMes(chave))} <span>{chave.slice(0, 4)}</span></h1>
      <BotaoIcone icone="direita" rotulo="Mês seguinte" onClick={() => setChave(somarMeses(chave, 1))} />
    </div>
  )
}

export function Programa({ chave, setChave, ir }: { chave: string; setChave: (c: string) => void; ir: (e: 'semana' | 'dirigentes') => void }) {
  const e = useEstado()
  const podeDesfazer = useLoja().passado.length > 0
  const mes = e.meses[chave]
  const largo = useLargo(1080)
  const [vista, setVista] = useState<'dias' | 'folha'>('dias')
  const [aberto, setAberto] = useState<Aberto>(null)
  const [destaque, setDestaque] = useState<string>()
  const [verAvisos, setVerAvisos] = useState(false)
  const [piscar, setPiscar] = useState<string>()
  const raiz = useRef<HTMLDivElement>(null)
  const avisos = useMemo(() => verificar(e, chave), [e, chave])
  const faltas = avisos.filter((a) => a.nivel === 'falta')
  const alertas = avisos.filter((a) => a.nivel !== 'falta')
  useEffect(() => { setVerAvisos(false); setAberto(null) }, [chave])

  const preencher = (criar = false) => {
    const base = criar ? { ...e, meses: { ...e.meses, [chave]: gerarMes(chave, e.regras) } } : e
    const r = distribuir(base, chave)
    if (!criar && !r.preenchidos) {
      dizer(e.dirigentes.length ? 'Ninguém está livre para os lugares que faltam.' : 'Junta primeiro os dirigentes à lista.')
      return
    }
    mudar((x) => { x.meses[chave] = r.mes })
    const nomes = r.preenchidos === 1 ? '1 nome distribuído' : `${r.preenchidos} nomes distribuídos`
    dizer(r.porResolver ? `${nomes}. Faltam ${r.porResolver} sem ninguém livre.` : `${nomes}.`, true)
  }

  const irPara = (a: Aviso) => {
    setVista('dias')
    setPiscar(undefined)
    requestAnimationFrame(() => {
      setPiscar(a.diaId)
      raiz.current?.querySelector(`[data-dia="${a.diaId}"]`)?.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
    })
  }

  if (!mes) return <MesPorFazer chave={chave} setChave={setChave} criar={() => preencher(true)} soDias={() => mudar((x) => { x.meses[chave] = gerarMes(chave, e.regras) })} ir={ir} />

  const semanas = porSemanas(mes.dias)
  const seguinte = somarMeses(chave, 1)
  const total = mes.dias.filter((d) => !d.anulado).reduce((n, d) => n + d.saidas.reduce((k, s) => k + s.nomes.length, 0), 0)
  const folha = (
    <Folha mes={mes} dirigentes={e.dirigentes} cfg={e.folha} destaque={destaque}
      tocar={(z) => setAberto(z.saidaId ? { t: 'nome', lugar: { diaId: z.diaId, saidaId: z.saidaId, indice: z.indice! } } : { t: 'dia', id: z.diaId })} />
  )

  return (
    <div className="com-folha" ref={raiz}>
      <div className="lado-lista">
        <header className="cabeca">
          <MudarMes chave={chave} setChave={setChave} />
          <div className="acoes">
            <Botao tipo={faltas.length ? 'forte' : 'normal'} icone="distribuir" disabled={!faltas.length} onClick={() => preencher()}>Distribuir</Botao>
            <Botao tipo={faltas.length ? 'normal' : 'forte'} icone="enviar" disabled={!mes.dias.length} onClick={() => setAberto({ t: 'partilhar' })}>Partilhar</Botao>
            <BotaoIcone icone="pontos" rotulo="Mais opções deste mês" onClick={() => setAberto({ t: 'mais' })} />
          </div>
        </header>
        {!largo && (
          <div className="opcoes vista" role="group" aria-label="Como ver o mês">
            <button type="button" aria-pressed={vista === 'dias'} onClick={() => setVista('dias')}>Dias</button>
            <button type="button" aria-pressed={vista === 'folha'} onClick={() => setVista('folha')}>Folha</button>
          </div>
        )}
        <div className="ponto-situacao">
          {faltas.length ? (
            <p className="estado-mes falta"><span className="medida" style={{ '--p': (total - faltas.length) / Math.max(total, 1) } as React.CSSProperties} />{faltas.length === 1 ? 'Falta 1 dirigente' : `Faltam ${faltas.length} dirigentes`} em {total}</p>
          ) : (
            <p className="estado-mes certo"><Icone n="certo" t={20} />{mes.dias.length ? `${total} saídas, todas com dirigente` : 'Este mês não tem dias'}</p>
          )}
          {alertas.length > 0 && (
            <button type="button" className="ver-avisos" aria-expanded={verAvisos} onClick={() => setVerAvisos(!verAvisos)}>
              <Icone n="aviso" t={20} />{alertas.length === 1 ? '1 aviso' : `${alertas.length} avisos`}<Icone n="baixo" t={18} />
            </button>
          )}
        </div>
        {verAvisos && alertas.length > 0 && (
          <ul className="avisos">{alertas.map((a, i) => <li key={i}><button type="button" className={a.nivel} onClick={() => irPara(a)}>{a.texto}<Icone n="direita" t={18} /></button></li>)}</ul>
        )}
        {(largo || vista === 'dias') && (
          <div className="semanas" key={chave}>
            {semanas.map((s) => {
              const seg = inicioSemana(s[0].data), dom = somarDias(seg, 6)
              return (
                <section key={seg}>
                  <h2>{intervalo(seg, dom)}</h2>
                  {s.map((d) => (
                    <LinhaDia key={d.id} dia={d} chave={chave} avisos={alertas} piscar={piscar === d.id} destacar={setDestaque}
                      nome={(saidaId, indice) => setAberto({ t: 'nome', lugar: { diaId: d.id, saidaId, indice } })} editar={() => setAberto({ t: 'dia', id: d.id })} />
                  ))}
                </section>
              )
            })}
            {!e.meses[seguinte] && chave >= chaveMes(new Date()) && (
              <button type="button" className="seguinte" onClick={() => setChave(seguinte)}>Preparar {nomeMes(seguinte)}<Icone n="direita" t={20} /></button>
            )}
          </div>
        )}
        {!largo && vista === 'folha' && <div className="mesa">{folha}<p>Toca num nome ou num dia para o mudar.</p></div>}
      </div>
      {largo && <aside className="lado-folha">{folha}<p>Clica num nome ou num dia da folha para o mudar.</p></aside>}

      {aberto?.t === 'nome' && <EscolherNome chave={chave} lugar={aberto.lugar} fechar={() => setAberto(null)} />}
      {aberto?.t === 'dia' && <EditarDia chave={chave} diaId={aberto.id} fechar={() => setAberto(null)} />}
      {aberto?.t === 'partilhar' && <Partilhar chave={chave} fechar={() => setAberto(null)} />}
      {aberto?.t === 'mais' && (
        <Janela titulo={tituloMes(chave)} fechar={() => setAberto(null)}>
          <div className="menu">
            <button type="button" disabled={!podeDesfazer} onClick={() => { desfazer(); dizer('Voltei atrás uma mudança.') }}><Icone n="desfazer" /><span>Desfazer a última mudança</span></button>
            <button type="button" onClick={() => {
              const id = novoId()
              const hoje = new Date()
              const n = chaveMes(hoje) === chave ? hoje.getDate() : 1
              const data = `${chave}-${String(Math.min(n, diasNoMes(chave))).padStart(2, '0')}`
              mudar((x) => { const m = x.meses[chave]; m.dias.push({ id, data, locais: [e.regras[0]?.locais[0] ?? ''], saidas: [{ id: novoId(), hora: '09:30', nomes: [{}] }] }); m.dias = ordenar(m.dias) })
              setAberto({ t: 'dia', id })
            }}><Icone n="mais" /><span>Acrescentar um dia<small>Para uma saída fora do habitual</small></span></button>
            <button type="button" onClick={() => { mudar((x) => { x.meses[chave] = regerarMes(x.meses[chave], x.regras) }); dizer('Mês atualizado pela semana-tipo.', true); setAberto(null) }}><Icone n="repor" /><span>Atualizar pela semana-tipo<small>Refaz os dias e mantém os nomes que ainda servem</small></span></button>
            <button type="button" onClick={() => { mudar((x) => x.meses[chave].dias.forEach((d) => d.saidas.forEach((s) => { s.nomes = s.nomes.map(() => ({})) }))); dizer('Nomes limpos.', true); setAberto(null) }}><Icone n="fechar" /><span>Limpar os nomes<small>Os dias e as horas ficam</small></span></button>
            <button type="button" className="perigo" onClick={() => { mudar((x) => { delete x.meses[chave] }); dizer(`${tituloMes(chave)} apagado.`, true); setAberto(null) }}><Icone n="lixo" /><span>Apagar este mês</span></button>
          </div>
        </Janela>
      )}
    </div>
  )
}

function intervalo(a: string, b: string) {
  const x = deIso(a), y = deIso(b)
  return x.getMonth() === y.getMonth() ? `${x.getDate()} a ${y.getDate()} de ${MESES[y.getMonth()]}` : `${x.getDate()} de ${MESES[x.getMonth()]} a ${y.getDate()} de ${MESES[y.getMonth()]}`
}

function LinhaDia({ dia, chave, avisos, nome, editar, piscar, destacar }: { dia: Dia; chave: string; avisos: Aviso[]; nome: (s: string, i: number) => void; editar: () => void; piscar: boolean; destacar: (id?: string) => void }) {
  const e = useEstado()
  const f = feriado(dia.data)
  const varios = dia.locais.length > 1
  return (
    <article className={`dia ${dia.anulado ? 'anulado' : ''} ${piscar ? 'piscar' : ''}`} data-dia={dia.id} data-mes={chave} onMouseEnter={() => destacar(dia.id)} onMouseLeave={() => destacar(undefined)}>
      <div className="data" aria-hidden="true">{numeroDia(dia.data)}</div>
      <div className="dia-corpo">
        <div className="dia-topo">
          <h3><span className="so-leitor">Dia {numeroDia(dia.data)}, </span>{maiuscula(DIAS[deIso(dia.data).getDay()])}</h3>
          <p>{[dia.anulado ? `Sem saída${dia.anulado.motivo ? `, ${dia.anulado.motivo}` : ''}` : varios ? '' : dia.locais[0], f && maiuscula(f)].filter(Boolean).join(' · ')}</p>
          <BotaoIcone icone="editar" rotulo={`Editar dia ${numeroDia(dia.data)}`} onClick={editar} />
        </div>
        {!dia.anulado && dia.saidas.map((s) => (
          <div className="saida" key={s.id}>
            <time>{s.hora}</time>
            <div className="nomes">
              {s.nomes.map((n, i) => {
                const alerta = avisos.find((a) => a.saidaId === s.id && a.indice === i)
                return (
                  <button type="button" key={i} className={`nome-botao ${vazio(n) ? 'vazio' : ''} ${alerta ? alerta.nivel : ''}`} onClick={() => nome(s.id, i)}>
                    {varios && <small>{dia.locais[i] || 'Sem local'}</small>}
                    <span key={textoNome(n, e.dirigentes)} className="escrito-lista">{vazio(n) ? 'Escolher dirigente' : textoNome(n, e.dirigentes)}</span>
                    {alerta && <em><Icone n="aviso" t={16} />{alerta.curto}</em>}
                  </button>
                )
              })}
            </div>
          </div>
        ))}
        {dia.nota && <p className="nota">{dia.nota}</p>}
      </div>
    </article>
  )
}

function MesPorFazer({ chave, setChave, criar, soDias, ir }: { chave: string; setChave: (c: string) => void; criar: () => void; soDias: () => void; ir: (e: 'semana' | 'dirigentes') => void }) {
  const e = useEstado()
  const previsto = useMemo(() => gerarMes(chave, e.regras), [chave, e.regras])
  const n = previsto.dias.length
  return (
    <div className="por-fazer">
      <MudarMes chave={chave} setChave={setChave} />
      <div className="rascunho" aria-hidden="true"><Folha mes={previsto} dirigentes={[]} cfg={e.folha} /></div>
      <div className="convite">
        {n ? (
          <>
            <h2>{maiuscula(nomeMes(chave))} ainda não está feito</h2>
            <p>Pela semana-tipo são {n} dias de saída. {e.dirigentes.length ? 'A app pode já escolher os dirigentes, e depois mudas o que quiseres.' : 'Ainda não há dirigentes na lista.'}</p>
            <div className="botoes">
              {e.dirigentes.length ? <Botao tipo="forte" icone="distribuir" onClick={criar}>Criar já com os nomes</Botao> : <Botao tipo="forte" icone="dirigentes" onClick={() => ir('dirigentes')}>Juntar dirigentes</Botao>}
              <Botao onClick={soDias}>Criar só os dias</Botao>
            </div>
          </>
        ) : (
          <>
            <h2>Falta a semana-tipo</h2>
            <p>Diz em que dias costuma haver saída e os meses passam a aparecer feitos.</p>
            <div className="botoes"><Botao tipo="forte" icone="semana" onClick={() => ir('semana')}>Fazer a semana-tipo</Botao></div>
          </>
        )}
      </div>
    </div>
  )
}
