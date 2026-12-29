import { useMemo, useRef, useState } from 'react'
import { pedir } from '../dados/api'
import { deIso, juntarPalavras, MESES, nomeMes, novoId, paraIso, somarMeses } from '../dados/calendario'
import { alternarCargo, cargosDe, comPublicadores, corDoCargo, deSempre, eInativo, eNaoBatizado, INATIVO, NAO_BATIZADO, ordenarCargos, parada, PIONEIROS, porAssunto, PUBLICADOR, TIPOS_CARGO } from '../dados/cargos'
import { arrumar, marcar, paraLigar, paraWhatsApp, temWhatsApp } from '../dados/telefone'
import type { Cor } from '../dados/cores'
import { quandoPode } from '../dados/disponivel'
import { dizFiltro, filtrar, linhas, procurar, type Faceta, type Filtro, type Linha } from '../dados/filtrar'
import { corDoGrupo, grupoDe, gruposPorOrdem, mudarDeGrupo, papelDe } from '../dados/grupos'
import { comQuem } from '../dados/casamento'
import { usos } from '../dados/distribuir'
import { estadoAtual, mudar, semVolta, useEstado } from '../dados/loja'
import { simples } from '../dados/nomes'
import { vezesNoZoom } from '../dados/zoom'
import { juntarPessoas, mesmoNome, novaPessoa, parecida, quantosPorVir, tirarPessoa } from '../dados/pessoas'
import { DA_EQUIPA, eIrmao, haDirigente, sexoDe } from '../dados/papeis'
import { alternarEntra, dirige, entra, participacoes, SAIDAS, ZOOM } from '../dados/participa'
import type { Cargo, Pessoa, TipoCargo } from '../dados/tipos'
import { avisar, Botao, BotaoIcone, Campo, CampoData, dizer, Grupo, Interruptor, Janela, Opcoes, Secao, useLargo } from '../ui/base'
import { Icone } from '../ui/Icone'
import { Cargos } from './Cargos'
import { casadoOuCasada, Casamento } from './Casamento'
import { ContaDaPessoa, lerContas } from './Contas'
import { veIndicacoes, emDia, nuvemAtual, podeTudo, sincronizar, useNuvem } from '../dados/nuvem'
import { usePode } from '../rotas'
import { DarCargos, EtiquetasCargos } from './DarCargos'
import { GrelhaDias, PelosProgramas, QuandoPodem } from './Disponivel'
import { EscolherPessoa } from './EscolherPessoa'
import { Historia } from './Historia'
import { SEXOS } from './IrmaosIrmas'
import { LimitesDaPessoa, resumoLimites } from './Limites'
import { marcarCargo } from './marcarCargo'
import { NasReunioes, resumoReunioes } from './NasReunioes'

const partir = (t: string) => t.split(/[\n,;\t]+/).map((x) => x.trim()).filter(Boolean)
const curta = (iso: string) => { const d = deIso(iso); return `${d.getDate()} de ${MESES[d.getMonth()]}` }

export function ausencia(d: Pessoa): string | undefined {
  const hoje = paraIso(new Date())
  const a = [...d.ausencias].sort((x, y) => x.de.localeCompare(y.de)).find((x) => x.ate >= hoje)
  return a && (a.de <= hoje ? `Fora até ${curta(a.ate)}` : a.de === a.ate ? `Fora a ${curta(a.de)}` : `Fora de ${curta(a.de)} a ${curta(a.ate)}`)
}

function disponibilidade(d: Pessoa): string {
  const p: string[] = []
  const razao = parada(d)
  if (razao) p.push(razao)
  const quando = quandoPode(d)
  if (quando) p.push(quando)
  if (d.maxMes) p.push(`Até ${d.maxMes} por mês`)
  return p.join(' · ')
}

const pessoas = (n: number) => (n === 1 ? '1 pessoa' : `${n} pessoas`)

export function Pessoas({ chave }: { chave: string }) {
  const e = useEstado()
  const [texto, setTexto] = useState('')
  const [filtro, setFiltro] = useState<Filtro>({})
  const [mais, setMais] = useState(false)
  const [aberto, setAberto] = useState<string>()
  const [janela, setJanela] = useState<'dar' | 'cargos' | 'quando'>()
  /** O nome com que se começa a criar alguém, se vier da procura. */
  const [novo, setNovo] = useState<string>()
  const pode = usePode('pessoas'), largo = useLargo(700)
  const meses = Array.from({ length: largo ? 6 : 3 }, (_, i) => somarMeses(chave, i - (largo ? 5 : 2)))
  const mapa = useMemo(() => usos(e.meses), [e.meses])
  const conta = (id: string, m: string) => (mapa.get(id) ?? []).filter((u) => u.data.startsWith(m)).length

  const hoje = paraIso(new Date()), todos = [...e.pessoas].sort((a, b) => a.nome.localeCompare(b.nome, 'pt')), achadas = procurar(todos, texto)
  const escolhas = linhas(e, achadas, filtro, hoje), lista = filtrar(e, achadas, filtro, hoje), ditos = dizFiltro(escolhas, filtro)
  // Quem dirige as saídas procura-se muito. Onde há espaço fica logo à vista.
  const aVista = (l: Linha) => l.sempre || (largo && l.f === 'entra')
  const escondidas = escolhas.filter((l) => !aVista(l)), escolhidas = escondidas.filter((l) => filtro[l.f]).length
  const por = (f: Faceta, v?: string) => setFiltro((x) => ({ ...x, [f]: x[f] === v ? undefined : v }))
  const limpar = () => { setFiltro({}); setTexto('') }
  // As contas de cada mês só dizem alguma coisa quando se está a ver quem dirige.
  const comContas = filtro.entra === SAIDAS || filtro.entra === ZOOM
  const letras = !comContas && lista.length > 12, letra = (d?: Pessoa) => simples(d?.nome ?? '')[0]?.toUpperCase()

  const criadas = (novas: Pessoa[]) => { setTexto(''); if (filtrar(e, novas, filtro, hoje).length < novas.length) setFiltro({}) }
  const linha = (l: Linha) => <LinhaFiltro key={l.f} linha={l} valor={filtro[l.f]} por={(v) => por(l.f, v)} />

  return (
    <div className="pagina">
      <header className="cabeca-pagina cabeca-pessoas">
        <h1>Pessoas</h1>
        {pode && <Botao tipo={novo === undefined ? 'forte' : 'normal'} icone={novo === undefined ? 'mais' : 'fechar'} aria-expanded={novo !== undefined} onClick={() => setNovo(novo === undefined ? '' : undefined)}>{novo === undefined ? 'Nova pessoa' : 'Fechar'}</Botao>}
        {pode && todos.length > 1 && <div className="ferramentas"><Botao icone="lembrete" onClick={() => setJanela('dar')}>Dar cargos</Botao><Botao icone="semana" onClick={() => setJanela('quando')}>Quando podem</Botao></div>}
      </header>
      {pode && (novo !== undefined || !todos.length) && <CriarPessoas key={novo} nome={novo ?? ''} grupo={e.grupos.some((g) => g.id === filtro.grupo) ? filtro.grupo : undefined} criou={criadas} abrir={(id) => { setAberto(id); setNovo(undefined) }} />}
      {!todos.length ? <p className="nada grande">Ainda não há ninguém. Escreve o primeiro nome em cima, ou cola a lista do Excel. Cada pessoa cria-se uma vez, e depois é só escolhê-la no programa, nos grupos e nos territórios.</p> : (
        <>
          {todos.length > 8 && (
            <search className="achar">
              <div className="achar-topo">
                <label className="caixa-lupa"><Icone n="procurar" t={20} /><input type="search" autoCorrect="off" value={texto} placeholder={largo ? 'Procurar pelo nome' : 'Procurar'} aria-label="Procurar pelo nome" autoComplete="off" onChange={(ev) => setTexto(ev.target.value)} /></label>
                {escondidas.length > 0 && <Botao icone="escala" className={escolhidas ? 'com-escolhas' : ''} aria-expanded={mais} onClick={() => setMais(!mais)}>{`${largo ? 'Mais filtros' : 'Filtros'}${escolhidas ? `, ${escolhidas}` : ''}`}</Botao>}
              </div>
              {escolhas.filter(aVista).map(linha)}
              {mais && <div className="mais-filtros">{escondidas.map(linha)}</div>}
            </search>
          )}
          <div className="achadas">
            <p role="status"><strong>{pessoas(lista.length)}</strong>{ditos.length > 0 && <span>{ditos.join(', ')}</span>}</p>
            {(ditos.length > 0 || texto) && <Botao tipo="leve" icone="fechar" onClick={limpar}>Limpar</Botao>}
          </div>
          {comContas && lista.length > 0 && <div className="topo-contas" style={{ '--n': meses.length } as React.CSSProperties}><p>Saídas que cada um dirigiu em cada mês</p><div className="meses" aria-hidden="true">{meses.map((m) => <span key={m}>{nomeMes(m).slice(0, 3)}</span>)}</div></div>}
          {lista.length > 0 && (
            <ul key={JSON.stringify(filtro)} className={`pessoas ${comContas ? 'com-contas' : ''} ${letras ? 'com-letras' : ''}`} style={{ '--n': meses.length } as React.CSSProperties}>
              {lista.map((d, i) => {
                const g = grupoDe(e, d), fora = ausencia(d), quando = comContas && disponibilidade(d)
                const grupo = g && <span className="etiquetas grupo-dela"><i className="de-grupo" data-cor={corDoGrupo(e, g.id)}>{g.nome}</i></span>
                return (
                  <li key={d.id}>
                    <button type="button" className={dirige(d) && !d.ativo ? 'pausa' : ''} onClick={() => setAberto(d.id)}>
                      <span className="nome-dela"><strong data-letra={letras && letra(d) !== letra(lista[i - 1]) ? letra(d) : undefined}>{d.nome || 'Sem nome'}</strong>{quando && <small>{quando}</small>}{!comContas && dirige(d) && !d.ativo && !eInativo(d) && <small>Em pausa</small>}{fora && <small className="fora">{fora}</small>}</span>
                      <EtiquetasCargos pessoa={d} semPublicador />
                      {comContas ? (
                        <span className="contas" role="img" aria-label={`${meses.reduce((n, m) => n + conta(d.id, m), 0)} saídas nos últimos ${meses.length} meses`}>
                          {meses.map((m) => { const n = conta(d.id, m); return <i key={m} data-n={Math.min(n, 4)} title={`${n === 0 ? 'Nenhuma saída' : n === 1 ? '1 saída' : `${n} saídas`} em ${nomeMes(m)}`}>{n || ''}</i> })}
                        </span>
                      ) : grupo}
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
          {!lista.length && <Ninguem texto={texto} fora={ditos.length > 0 ? achadas.length : 0} semFiltros={() => setFiltro({})} limpar={limpar} criar={pode && texto.trim() && !e.pessoas.some((x) => mesmoNome(x.nome, texto)) ? () => setNovo(texto.trim()) : undefined} />}
        </>
      )}
      {aberto && <EditarPessoa id={aberto} fechar={() => setAberto(undefined)} trocar={setAberto} />}
      {janela === 'quando' && <QuandoPodem fechar={() => setJanela(undefined)} abrir={setAberto} />}
      {(janela === 'dar' || janela === 'cargos') && <DarCargos fechar={() => setJanela(undefined)} lista={() => setJanela('cargos')} />}
      {janela === 'cargos' && <Cargos fechar={() => setJanela('dar')} />}
    </div>
  )
}

/** De cada linha escolhe-se uma coisa. No telemóvel a linha corre para o lado, para os nomes não ficarem longe. */
function LinhaFiltro({ linha: l, valor, por }: { linha: Linha; valor?: string; por: (v?: string) => void }) {
  return (
    <div className="linha-filtro">
      <span id={`f-${l.f}`}>{l.t}</span>
      <div className="opcoes miudas" role="group" aria-labelledby={`f-${l.f}`}>
        <button type="button" aria-pressed={!valor} onClick={() => por(undefined)}>Todos</button>
        {l.escolhas.map((x) => <button type="button" key={x.id} data-cor={x.cor} className={x.n ? '' : 'sem-ninguem'} aria-label={`${x.nome ?? x.t}, ${pessoas(x.n)}`} aria-pressed={valor === x.id} onClick={() => por(x.id)}>{x.t}<small>{x.n}</small></button>)}
      </div>
    </div>
  )
}

/** Não apareceu ninguém. Diz porquê e dá logo a saída. */
function Ninguem({ texto, fora, semFiltros, limpar, criar }: { texto: string; /** Quantos têm este nome mas ficaram de fora pelos filtros. */ fora: number; semFiltros: () => void; limpar: () => void; criar?: () => void }) {
  return (
    <div className="ninguem">
      <p>{!texto ? 'Ninguém junta tudo o que escolheste.' : fora ? `Aqui não há ninguém com esse nome, mas ${fora === 1 ? 'há 1 pessoa' : `há ${fora} pessoas`} fora do que escolheste.` : 'Ninguém na lista tem esse nome.'}</p>
      <div className="botoes">
        {fora > 0 && texto ? <Botao tipo="forte" onClick={semFiltros}>Procurar em todos</Botao> : !texto && <Botao tipo="forte" onClick={limpar}>Ver todos</Botao>}
        {criar && !fora && <Botao tipo="forte" icone="mais" onClick={criar}>{`Criar ${texto.trim()}`}</Botao>}
      </div>
    </div>
  )
}

function CriarPessoas({ nome, grupo, criou, abrir }: { nome: string; grupo?: string; criou: (p: Pessoa[]) => void; abrir: (id: string) => void }) {
  const e = useEstado()
  const [novo, setNovo] = useState(nome)
  const [cargo, setCargo] = useState(PUBLICADOR)
  const [noGrupo, setNoGrupo] = useState(grupo ?? '')
  const [duvida, setDuvida] = useState<{ nome: string; existe: Pessoa }>()
  const escolhiveis = ordenarCargos(comPublicadores(e.cargos)).filter((c) => c.tipo !== 'funcao').sort((a, b) => Number(deSempre(b.id)) - Number(deSempre(a.id)))

  const criar = (nomes: string[]) => {
    const escolhido = escolhiveis.find((c) => c.id === cargo)
    // Quem é ancião ou servo costuma dirigir. Os outros entram na lista sem irem para a distribuição.
    const mais = { cargos: escolhido && escolhido.id !== PUBLICADOR ? [escolhido.id] : [], entra: escolhido?.tipo === 'nomeacao' ? [SAIDAS] : [], grupo: noGrupo || undefined }
    const novas = nomes.map((n) => novaPessoa(n, mais))
    mudar((x) => { x.pessoas.push(...novas) })
    setNovo('')
    setDuvida(undefined)
    criou(novas)
    dizer(nomes.length === 1 ? `${nomes[0]} ficou na lista.` : `${nomes.length} pessoas juntas à lista.`, true)
  }
  const juntar = (nomes: string[]) => {
    const bons = nomes.filter((n, i) => nomes.findIndex((y) => mesmoNome(n, y)) === i && !e.pessoas.some((d) => mesmoNome(d.nome, n)))
    if (!bons.length) { if (nomes.length) avisar(nomes.length === 1 ? 'Essa pessoa já está na lista.' : 'Já estão todos na lista.'); return }
    const existe = bons.length === 1 ? parecida(bons[0], e.pessoas) : undefined
    if (existe) { setDuvida({ nome: bons[0], existe }); return }
    criar(bons)
  }
  return (
    <form className="juntar criar-pessoa" onSubmit={(ev) => { ev.preventDefault(); juntar(partir(novo)) }}>
      <input type="text" maxLength={120} value={novo} autoFocus={e.pessoas.length > 0} placeholder="Nome da pessoa nova" aria-label="Nome da pessoa nova" autoComplete="off" onChange={(ev) => { setNovo(ev.target.value); setDuvida(undefined) }}
        onPaste={(ev) => { const t = ev.clipboardData.getData('text'); if (/\n/.test(t.trim())) { ev.preventDefault(); juntar(partir(t)) } }} />
      <select value={cargo} aria-label="Cargo" onChange={(ev) => setCargo(ev.target.value)}>{escolhiveis.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</select>
      {e.grupos.length > 0 && <select value={noGrupo} aria-label="Grupo" onChange={(ev) => setNoGrupo(ev.target.value)}><option value="">Sem grupo</option>{gruposPorOrdem(e).map((g) => <option key={g.id} value={g.id}>{g.nome}</option>)}</select>}
      <Botao tipo="forte" type="submit" icone="mais" disabled={!novo.trim()}>Criar</Botao>
      {duvida ? (
        <div className="faixa falta" role="alert">
          <Icone n="aviso" t={20} /><span>{duvida.existe.nome} já está na lista. É a mesma pessoa?</span>
          <Botao onClick={() => abrir(duvida.existe.id)}>É a mesma</Botao>
          <Botao tipo="leve" onClick={() => criar([duvida.nome])}>É outra</Botao>
        </div>
      ) : <small>Podes colar uma lista inteira, com um nome por linha.</small>}
    </form>
  )
}

/** Um cargo numa linha. A cor só enche quando a pessoa o tem, para se ver logo o que está escolhido. */
function LinhaCargo({ nome, cor, tem, tocar }: { nome: string; cor: Cor; tem: boolean; tocar: () => void }) {
  return <li><button type="button" className="linha-cargo" data-cor={cor} aria-pressed={tem} onClick={tocar}><span className="marca-cargo"><Icone n="certo" t={18} /></span>{nome}</button></li>
}

/** O som, o palco, os microfones e os indicadores não estão aqui. Têm o seu sítio na ficha, em O que faz nas reuniões. */
function EscolherCargos({ pessoa }: { pessoa: Pessoa }) {
  const e = useEstado()
  const [novo, setNovo] = useState<{ tipo: TipoCargo; nome: string }>()
  const [juntar, setJuntar] = useState(false)
  const cargos = ordenarCargos(e.cargos), tem = (c: Cargo) => pessoa.cargos.includes(c.id), trocar = (c: Cargo) => marcarCargo(pessoa.id, c)
  const nomeacoes = cargos.filter((c) => c.tipo === 'nomeacao'), nomeado = nomeacoes.find(tem)
  const pioneiros = cargos.filter((c) => c.tipo === 'situacao' && !deSempre(c.id)), pioneiro = pioneiros.find(tem), soPioneiros = pioneiros.every((c) => PIONEIROS.includes(c.id))
  const [publicador, naoBatizado, inativo] = [PUBLICADOR, NAO_BATIZADO, INATIVO].map((id) => comPublicadores(e.cargos).find((c) => c.id === id)!), porBatizar = eNaoBatizado(pessoa), parado = eInativo(pessoa)
  const funcoes = cargos.filter((c) => c.tipo === 'funcao' && !DA_EQUIPA.includes(c.id)), minhas = funcoes.filter(tem)
  const criar = () => {
    const nome = novo!.nome.trim()
    if (!nome) { setNovo(undefined); return }
    mudar((x) => {
      const igual = x.cargos.find((c) => mesmoNome(c.nome, nome))
      const c = igual ?? { id: novoId(), nome, tipo: novo!.tipo, acesso: [], ordem: Math.max(0, ...x.cargos.map((y) => y.ordem)) + 1 }
      if (!igual) x.cargos.push(c)
      const p = x.pessoas.find((y) => y.id === pessoa.id)!
      if (!p.cargos.includes(c.id)) alternarCargo(p, c, x.cargos)
    })
    setNovo(undefined)
  }
  return (
    <>
      <Grupo rotulo="Situação" ajuda={parado ? 'Quem está inativo não tem cargos nem responsabilidades. Para lhe dar algum, escolhe primeiro Publicador.' : nomeado || pioneiro ? 'Os anciãos, os servos e os pioneiros são sempre publicadores. Com Publicador inativo ficam sem cargos.' : undefined}>
        <div className="opcoes" role="group" aria-label="Situação">
          <button type="button" data-cor={corDoCargo(publicador)} aria-pressed={!porBatizar && !parado} onClick={() => (porBatizar ? trocar(naoBatizado) : parado && trocar(inativo))}>{publicador.nome}</button>
          <button type="button" data-cor={corDoCargo(naoBatizado)} aria-pressed={porBatizar} disabled={!!(nomeado || pioneiro)} onClick={() => !porBatizar && trocar(naoBatizado)}>{naoBatizado.nome}</button>
          <button type="button" data-cor={corDoCargo(inativo)} aria-pressed={parado} onClick={() => !parado && trocar(inativo)}>{inativo.nome}</button>
        </div>
      </Grupo>
      {!parado && <><div className="dois-cargos">
        <Grupo rotulo="Nomeação"><ul className="lista-cargos">{[...nomeacoes].map((c) => <LinhaCargo key={c.id} nome={c.nome} cor={corDoCargo(c)} tem={tem(c)} tocar={() => trocar(c)} />)}<LinhaCargo nome="Nenhuma" cor="cinza" tem={!nomeado} tocar={() => nomeado && trocar(nomeado)} /></ul></Grupo>
        {pioneiros.length > 0 && <Grupo rotulo={soPioneiros ? 'Pioneiro' : 'Serviço de campo'}><ul className="lista-cargos">{pioneiros.map((c) => <LinhaCargo key={c.id} nome={c.nome} cor={corDoCargo(c)} tem={tem(c)} tocar={() => trocar(c)} />)}<LinhaCargo nome={soPioneiros ? 'Não é pioneiro' : 'Nenhum destes'} cor="cinza" tem={!pioneiro} tocar={() => pioneiro && trocar(pioneiro)} /></ul></Grupo>}
      </div>
      <Grupo rotulo="Responsabilidades">
        {minhas.length > 0 ? (
          <ul className="minhas-funcoes">{minhas.map((c) => <li key={c.id} data-cor={corDoCargo(c)}><span>{c.nome}</span><BotaoIcone icone="fechar" rotulo={`Tirar ${c.nome}`} onClick={() => trocar(c)} /></li>)}</ul>
        ) : !juntar && <p className="nada">Não tem nenhuma.</p>}
        {juntar && (
          <div className="por-assunto">
            {porAssunto(funcoes).map((a) => <div key={a.t}><h4>{a.t}</h4><ul className="lista-cargos">{a.cargos.map((c) => <LinhaCargo key={c.id} nome={c.nome} cor={corDoCargo(c)} tem={tem(c)} tocar={() => trocar(c)} />)}</ul></div>)}
          </div>
        )}
        <div className="botoes">
          <Botao tipo="leve" icone={juntar ? 'certo' : 'mais'} aria-expanded={juntar} onClick={() => setJuntar(!juntar)}>{juntar ? 'Já está' : 'Juntar responsabilidades'}</Botao>
          {!novo && <Botao tipo="leve" icone="editar" onClick={() => setNovo({ tipo: 'funcao', nome: '' })}>Criar outro cargo</Botao>}
        </div>
      </Grupo>
      {novo && (
        <form className="criar-cargo" onSubmit={(ev) => { ev.preventDefault(); criar() }}>
          <Campo rotulo="Nome do cargo novo"><input type="text" autoFocus maxLength={60} value={novo.nome} placeholder="Por exemplo, Limpeza do salão" onChange={(ev) => setNovo({ ...novo, nome: ev.target.value })} /></Campo>
          <Opcoes rotulo="Tipo" opcoes={TIPOS_CARGO.map((t) => ({ v: t.v, t: t.t }))} ativas={[novo.tipo]} escolher={(v) => setNovo({ ...novo, tipo: v })} />
          <div className="botoes"><Botao tipo="forte" type="submit">{novo.nome.trim() ? 'Criar e dar' : 'Fechar'}</Botao></div>
        </form>
      )}</>}
    </>
  )
}

/** Ligar ou abrir a conversa, quando há número para isso. */
export function Contactar({ telefone }: { telefone?: string }) {
  if (!marcar(telefone)) return null
  return (
    <div className="contactar">
      <a className="botao" href={paraLigar(telefone!)}><Icone n="telefone" t={20} /><span>Ligar</span></a>
      {temWhatsApp(telefone) && <a className="botao" href={paraWhatsApp(telefone!)} target="_blank" rel="noreferrer"><Icone n="mensagem" t={20} /><span>WhatsApp</span></a>}
    </div>
  )
}

/** Só fica guardado ao sair do campo, já arrumado, para não seguir um número a meio para os outros aparelhos. */
function Telefone({ valor = '', guardar }: { valor?: string; guardar: (v: string | undefined) => void }) {
  const [aEscrever, setAEscrever] = useState<string>()
  const v = aEscrever ?? valor
  const acabar = () => { if (aEscrever === undefined) return; const n = arrumar(aEscrever); if (n !== valor) guardar(n || undefined); if (n && !marcar(n)) avisar('Parece faltar algum algarismo no telefone.'); setAEscrever(undefined) }
  return (
    <div className="telefone">
      <Campo rotulo="Telefone" ajuda={aEscrever === undefined && v && !marcar(v) ? 'Parece faltar algum algarismo.' : v ? undefined : 'Só se quiseres. Serve para ligar ou mandar o recado com um toque.'}>
        <input type="tel" inputMode="tel" autoComplete="off" maxLength={30} value={v} placeholder="912 345 678" onChange={(ev) => setAEscrever(ev.target.value.replace(/[^\d+ ]/g, ''))} onBlur={acabar} onKeyDown={(ev) => { if (ev.key === 'Enter') acabar() }} />
      </Campo>
      <Contactar telefone={v} />
    </div>
  )
}

export function EditarPessoa({ id, fechar, trocar }: { id: string; fechar: () => void; trocar?: (id: string) => void }) {
  const e = useEstado()
  const n = useNuvem()
  const [abertas, setAbertas] = useState<ReadonlySet<string>>(new Set())
  const abrir = (v: string) => setAbertas((l) => { const s = new Set(l); if (!s.delete(v)) s.add(v); return s })
  const [aJuntar, setAJuntar] = useState(false)
  const [certeza, setCerteza] = useState(false)
  const pode = usePode('pessoas'), podePrograma = usePode('programa'), geraContas = usePode('contas')
  const souEu = n.ligacao === 'dentro' && n.sessao?.eu?.pessoa === id, temConta = n.ligacao === 'dentro' && n.comConta.includes(id)
  /** O email e os acessos só seguem para o servidor quando se fecha a ficha, ou no botão deles. */
  const porGuardar = useRef<(() => Promise<boolean>) | null>(null)
  const d = e.pessoas.find((x) => x.id === id), [eraNome] = useState(d?.nome ?? '')
  if (!d) return null
  const alterar = (f: (d: Pessoa) => void, fusao = '') => mudar((x) => f(x.pessoas.find((y) => y.id === id)!), fusao && id + fusao)
  /** Um nome apagado sem querer volta ao que era. Sem nome, ninguém sabia de quem falam os avisos e a folha. */
  const comNome = () => { if (d.nome.trim()) return; const nome = eraNome.trim() || 'Sem nome'; alterar((x) => { x.nome = nome }, 'nome'); if (eraNome.trim()) avisar(`O nome estava vazio e voltou a ser ${nome}.`) }
  const completo = podeTudo(n)
  /** Outra pessoa pode ter criado uma conta há pouco. Pergunta-se ao servidor antes de mexer. */
  const confirmar = async () => {
    if (await emDia()) return true
    avisar('Para isto é preciso internet. Tenta daqui a pouco.')
    return false
  }
  const tirar = async () => {
    if (!(await confirmar())) return
    if (!temConta && nuvemAtual().comConta.includes(id)) { avisar('Esta pessoa passou a ter conta na app. Tirar da lista tira também a conta.'); return }
    if (temConta) {
      if (!certeza) { setCerteza(true); return }
      try { await pedir('DELETE', `/contas/${id}`); await sincronizar(); void lerContas().catch(() => undefined) } catch (x) { avisar((x as Error).message); return }
    }
    porGuardar.current = null
    const tinha = quantosPorVir(estadoAtual(), id)
    mudar((x) => tirarPessoa(x, id))
    // Sem ver os meses todos, desfazer trazia a pessoa mas não as saídas dela.
    if (temConta || !completo) semVolta()
    dizer(`${d.nome} saiu da lista${temConta ? ' e já não entra na app' : ''}. ${tinha ? `${tinha === 1 ? 'O lugar que tinha' : `Os ${tinha} lugares que tinha`} daqui para a frente ${tinha === 1 ? 'ficou' : 'ficaram'} por atribuir.` : 'Nos meses já feitos o nome fica.'}`, !temConta && completo)
    fechar()
  }
  const inativo = eInativo(d), porVir = inativo ? quantosPorVir(e, id) : 0, cargos = cargosDe(d, e.cargos), noZoom = vezesNoZoom(e, paraIso(new Date())).get(id) ?? 0, papel = papelDe(e, id), meu = grupoDe(e, d)?.id
  const sub = cargos.map((c) => c.nome).join(', ')
  // De um ancião ou de um servo já se sabe que é irmão.
  const nomeado = eIrmao(d) && d.sexo !== 'h', emQueEntra = juntarPalavras(participacoes(e).filter((x) => entra(d, x.id)).map((x) => x.nome))
  /** Ao fechar a parte da conta guarda-se primeiro o que estiver por guardar. Se nascer um convite, fica aberta para o mostrar. */
  const abrirConta = async () => { if (!abertas.has('conta') || !porGuardar.current || (await porGuardar.current())) abrir('conta') }
  const ausencias = (
    <Grupo rotulo={pode ? 'Datas' : 'Quando vai estar fora'} ajuda="Nestes dias a app nunca escolhe esta pessoa. Só se guardam as datas.">
      <Ausencias lista={d.ausencias} mudar={(f, fusao) => alterar((x) => f(x.ausencias), fusao)} />
    </Grupo>
  )
  if (!pode) return (
    <Janela titulo={d.nome || 'Pessoa'} sub={sub} fechar={fechar} antes={async () => (porGuardar.current ? porGuardar.current() : true)}>
      <p className="nada">Quem trata das pessoas é que muda o nome, os cargos e aquilo em que entra.</p>
      {d.entra.length > 0 && <Grupo rotulo="Entra em"><span className="entradas">{participacoes(e).filter((x) => entra(d, x.id)).map((x) => <i key={x.id}>{x.nome}</i>)}</span></Grupo>}
      {comQuem(e, d) && <p>É {casadoOuCasada(d)} com {comQuem(e, d)}.</p>}
      <Contactar telefone={d.telefone} />
      <Historia pessoa={d} />
      <ContaDaPessoa pessoa={d} porGuardar={porGuardar} />
      {podePrograma && ausencias}
    </Janela>
  )
  return (
    <Janela titulo={d.nome || 'Pessoa'} sub={sub} fechar={fechar} antes={async () => { comNome(); return porGuardar.current ? porGuardar.current() : true }}
      rodape={!souEu && (!temConta || geraContas) && <Botao tipo="perigo" icone="lixo" onClick={() => void tirar()}>{certeza ? 'Tirar a pessoa e a conta' : 'Tirar da lista'}</Botao>}>
      <Campo rotulo="Nome"><input type="text" maxLength={120} value={d.nome} onChange={(ev) => alterar((x) => { x.nome = ev.target.value }, 'nome')} /></Campo>
      <Telefone valor={d.telefone} guardar={(v) => alterar((x) => { x.telefone = v })} />
      {!nomeado && <Grupo rotulo="Irmão ou irmã"><div className="opcoes" role="group" aria-label="Irmão ou irmã">{SEXOS.map((s) => <button type="button" key={s.v} aria-pressed={sexoDe(d) === s.v} onClick={() => alterar((p) => { if (p.sexo === s.v) delete p.sexo; else p.sexo = s.v })}>{s.t}</button>)}</div></Grupo>}
      <Casamento key={id} pessoa={d} />
      {e.grupos.length > 0 && (
        <Grupo rotulo="Grupo de serviço de campo" ajuda={papel && `É ${papel.papel.t.toLowerCase()}.`}>
          <div className="opcoes" role="group" aria-label="Grupo">{gruposPorOrdem(e).map((g) => <button type="button" key={g.id} data-cor={corDoGrupo(e, g.id)} aria-pressed={meu === g.id} onClick={() => mudar((x) => mudarDeGrupo(x, id, meu === g.id ? undefined : g.id))}>{g.nome || 'Sem nome'}</button>)}</div>
        </Grupo>
      )}
      {inativo && <p className="faixa aviso-leve"><Icone n="aviso" t={20} /><span>Está como publicador inativo, por isso não tem cargos e a app não escolhe esta pessoa para nada.{porVir > 0 && ` Ainda tem ${porVir === 1 ? '1 lugar marcado' : `${porVir} lugares marcados`} daqui para a frente, que podes trocar no programa.`}</span></p>}
      {/* Fechadas mostram o que lá está. Assim vê-se a pessoa toda de uma vez, e abre-se só o que é para mudar. */}
      <div className="seccoes">
        <Secao icone="estrela" titulo="Cargos" resumo={sub} aberta={abertas.has('cargos')} alternar={() => abrir('cargos')}><EscolherCargos pessoa={d} /></Secao>
        {!inativo && <Secao icone="reuniao" titulo="O que faz nas reuniões" resumo={resumoReunioes(d, haDirigente(e.pessoas))} aberta={abertas.has('reunioes')} alternar={() => abrir('reunioes')}><NasReunioes pessoa={d} alterar={alterar} /></Secao>}
        {!inativo && (
          <Secao icone="servico" titulo="Saídas e outros serviços" resumo={emQueEntra ? `${emQueEntra}${dirige(d) && !d.ativo ? '. Em pausa' : ''}` : 'Não entra em nada'} aberta={abertas.has('servico')} alternar={() => abrir('servico')}>
            <div className="entra-em">
              <Grupo rotulo="Entra em" ajuda="A app só escolhe esta pessoa para o que estiver ligado aqui.">
                {participacoes(e).map((x) => <Interruptor key={x.id} rotulo={x.nome} ajuda={x.id === ZOOM && noZoom ? `Já a fez ${noZoom === 1 ? '1 vez' : `${noZoom} vezes`} no último ano` : x.ajuda} valor={entra(d, x.id)} mudar={() => alterar((y) => alternarEntra(y, x.id))} />)}
              </Grupo>
            </div>
            {dirige(d) && (
              <div className="recuo">
                <h3>Nas saídas ao campo</h3>
                <Interruptor rotulo="Está disponível" ajuda="Desliga para uma pausa. Continua na lista." valor={d.ativo} mudar={(v) => alterar((x) => { x.ativo = v })} />
                {entra(d, SAIDAS) && <Grupo rotulo="Quando pode" ajuda={entra(d, ZOOM) ? 'Para a do Zoom não conta. Quem a tem ligada pode ir sempre, a não ser que esteja fora.' : undefined}><GrelhaDias pessoa={d} alterar={alterar} /><PelosProgramas pessoa={d} alterar={alterar} /></Grupo>}
                {e.feriados.length > 0 && <Interruptor rotulo="Pode nos feriados" ajuda="Mesmo que calhem num dia em que costuma não poder." valor={d.feriados} mudar={(v) => alterar((x) => { x.feriados = v })} />}
                <Grupo rotulo="Máximo por mês">
                  <Opcoes rotulo="Máximo por mês" opcoes={[{ v: 0, t: 'Sem limite' }, { v: 1, t: '1' }, { v: 2, t: '2' }, { v: 3, t: '3' }, { v: 4, t: '4' }]} ativas={[d.maxMes]} escolher={(v) => alterar((x) => { x.maxMes = v })} />
                </Grupo>
                <Campo rotulo="Como aparece na folha" ajuda="Deixa vazio para usar o nome inteiro."><input type="text" maxLength={120} value={d.curto ?? ''} placeholder={d.nome} onChange={(ev) => alterar((x) => { x.curto = ev.target.value || undefined }, 'curto')} /></Campo>
              </div>
            )}
          </Secao>
        )}
        {!inativo && <Secao icone="semana" titulo="Quando vai estar fora" resumo={ausencia(d) ?? 'Sem datas marcadas'} aberta={abertas.has('fora')} alternar={() => abrir('fora')}>{ausencias}</Secao>}
        <Historia pessoa={d} />
        {veIndicacoes(n) && <Secao icone="cadeado" titulo="Indicações dos anciãos" resumo={resumoLimites(e, id).join('. ') || 'Nada escrito'} aberta={abertas.has('limites')} alternar={() => abrir('limites')}><LimitesDaPessoa id={id} semTitulo /></Secao>}
        {n.ligacao !== 'sem-servidor' && n.ligacao !== 'fora' && geraContas && <Secao icone="conta" titulo="Conta na app" resumo={temConta ? 'Já tem conta' : 'Ainda não tem conta'} aberta={abertas.has('conta')} alternar={() => void abrirConta()}><ContaDaPessoa pessoa={d} porGuardar={porGuardar} /></Secao>}
      </div>
      {temConta && !geraContas && <p className="nada">Esta pessoa tem conta na app. Só quem gere as contas a pode tirar da lista.</p>}
      {trocar && completo && e.pessoas.length > 1 && <Botao tipo="leve" icone="pessoas" onClick={() => setAJuntar(true)}>Está repetida? Juntar a outra pessoa</Botao>}
      {aJuntar && (
        <EscolherPessoa titulo="Juntar a quem" sub={`As saídas e as ausências de ${d.nome} passam para a pessoa que escolheres.${veIndicacoes(n) ? '' : ' Se houver indicações dos anciãos nesta ficha perdem-se, por isso pede a um ancião para as juntar.'}`} ativas={[]} podeCriar={false} fechar={() => setAJuntar(false)}
          escolher={async (outra) => {
            if (outra === id || !(await confirmar())) return
            const contas = nuvemAtual().comConta, temConta = n.ligacao === 'dentro' && contas.includes(id)
            // A ficha que tem conta é sempre a que fica, senão a pessoa perdia o acesso.
            if (temConta && contas.includes(outra)) { avisar('As duas têm conta na app. Tira primeiro a conta que está a mais.'); return }
            const [fica, sai] = temConta ? [id, outra] : [outra, id]
            mudar((x) => juntarPessoas(x, fica, sai))
            dizer(`Ficou tudo em ${e.pessoas.find((x) => x.id === fica)?.nome}.`, true)
            trocar!(fica)
          }} />
      )}
    </Janela>
  )
}

export function Ausencias({ lista, mudar: alterar }: { lista: Pessoa['ausencias']; mudar: (f: (l: Pessoa['ausencias']) => void, fusao?: string) => void }) {
  return (
    <>
      {lista.map((a, i) => (
        <div className="ausencia" key={a.id}>
          <CampoData rotulo="De" valor={a.de} mudar={(v) => alterar((l) => { l[i].de = v; if (l[i].ate < v) l[i].ate = v }, `de${a.id}`)} />
          <CampoData rotulo="Até" valor={a.ate} min={a.de} mudar={(v) => alterar((l) => { l[i].ate = v }, `ate${a.id}`)} />
          <BotaoIcone icone="fechar" rotulo="Tirar estas datas" onClick={() => alterar((l) => { l.splice(i, 1) })} />
        </div>
      ))}
      <Botao tipo="leve" icone="mais" onClick={() => { const h = paraIso(new Date()); alterar((l) => { l.push({ id: novoId(), de: h, ate: h }) }) }}>Juntar datas</Botao>
    </>
  )
}
