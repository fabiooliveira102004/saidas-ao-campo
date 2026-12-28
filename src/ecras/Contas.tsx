import { useEffect, useRef, useState, type RefObject } from 'react'
import { pedir, type Conta } from '../dados/api'
import { ACESSOS, acessoSugerido } from '../dados/cargos'
import { estadoAtual, useEstado } from '../dados/loja'
import { podeTudo, sincronizar, soContas, useNuvem } from '../dados/nuvem'
import { simples } from '../dados/nomes'
import type { Acesso, Estado, Pessoa } from '../dados/tipos'
import { verComo } from '../dados/ver-como'
import { podePartilharTexto, partilharTexto } from '../folha/exportar'
import { NOME } from '../nome'
import { paginasCom } from '../rotas'
import { VistasDosCargos } from './Vistas'
import { parado, transicao } from '../ui/movimento'
import { avisar, Botao, Campo, dizer, Grupo, Interruptor, Janela, Opcoes, useSairSemGuardar } from '../ui/base'
import { Icone } from '../ui/Icone'

/** As contas pedem-se ao servidor quando são precisas e nunca ficam guardadas no aparelho, porque têm emails. */
let guardadas: Conta[] | undefined
const ouvintes = new Set<() => void>()
export async function lerContas() { guardadas = await pedir<Conta[]>('GET', '/contas'); ouvintes.forEach((f) => f()) }
export function useContas(ligado: boolean): { contas?: Conta[]; falhou: boolean } {
  const [, outra] = useState(0)
  const [falhou, setFalhou] = useState(false)
  useEffect(() => {
    const f = () => outra((n) => n + 1)
    ouvintes.add(f)
    if (ligado) lerContas().then(() => setFalhou(false), () => setFalhou(true))
    return () => { ouvintes.delete(f) }
  }, [ligado])
  return { contas: ligado ? guardadas : undefined, falhou }
}
export const esquecerContas = () => { guardadas = undefined }

/** Os três casos do costume. O resto escolhe-se um a um. */
const PERFIS: { v: string; t: string; pode: Acesso[] }[] = [{ v: 'ver', t: 'Ver o que é seu', pode: [] }, { v: 'contas', t: 'Só gerir as contas', pode: ['contas'] }, { v: 'tudo', t: 'Administrador', pode: ACESSOS.map((a) => a.v) }]
const mesmos = (a: Acesso[], b: Acesso[]) => [...a].sort().join() === [...b].sort().join()

export const resumoAcesso = (pode: Acesso[], semNenhum = 'Vê o que é seu e o que o cargo deixa ver') => (pode.length === ACESSOS.length ? 'Administrador, vê e trata de tudo' : mesmos(pode, ['contas']) ? 'Só gere as contas e vê os nomes' : pode.length ? ACESSOS.filter((a) => pode.includes(a.v)).map((a) => a.t).join(', ') : semNenhum)
/** Quem cuida de um grupo vê sempre quem lá está, tenha o cargo que tiver. */
const oQueVe = (e: Estado, p: Pessoa) => (e.grupos.some((g) => g.responsavel === p.id || g.ajudante === p.id) ? 'Vê o que é seu, quem está no grupo de que cuida e o que o cargo deixa ver' : undefined)
const enderecoConvite = (t: string) => `${location.origin}${location.pathname}#convite=${t}`

export function EscolherAcesso({ pode, mudar }: { pode: Acesso[]; mudar: (p: Acesso[]) => void }) {
  return (
    <Grupo rotulo="O que pode fazer na app" ajuda="Toda a gente vê o que é seu e o que o cargo deixa ver. Isto é só para quem trata de alguma coisa.">
      <Opcoes rotulo="O que pode fazer" opcoes={PERFIS.map((p) => ({ v: p.v, t: p.t }))} ativas={PERFIS.filter((p) => mesmos(p.pode, pode)).map((p) => p.v)} escolher={(v) => mudar([...PERFIS.find((p) => p.v === v)!.pode])} />
      {ACESSOS.map((a) => <Interruptor key={a.v} rotulo={a.t} ajuda={a.ajuda} valor={pode.includes(a.v)} mudar={(v) => mudar(v ? [...pode, a.v] : pode.filter((x) => x !== a.v))} />)}
      {pode.length > 0 && <div className="paginas-que-ve"><h3>Além do que é seu, abre</h3><p>{paginasCom(pode).map((t) => <i key={t}>{t}</i>)}</p></div>}
    </Grupo>
  )
}

/** Na ficha da pessoa. Juntar o email é que cria a conta. */
export function ContaDaPessoa({ pessoa, porGuardar }: { pessoa: Pessoa; porGuardar: RefObject<(() => Promise<boolean>) | null> }) {
  const n = useNuvem()
  const gere = n.ligacao === 'dentro' && !!n.sessao?.eu?.pode.includes('contas')
  const { contas, falhou } = useContas(gere)
  if (n.ligacao === 'sem-servidor' || n.ligacao === 'fora') return null
  if (!gere) return null
  if (falhou) return <Grupo rotulo="Conta na app"><p className="nada">Sem ligação ao servidor. O email e a conta aparecem quando houver internet.</p></Grupo>
  if (!contas) return <Grupo rotulo="Conta na app"><p className="nada">A ver se já tem conta.</p></Grupo>
  return <Formulario key={pessoa.id} pessoa={pessoa} conta={contas.find((c) => c.pessoa === pessoa.id)} outras={contas.filter((c) => c.pessoa !== pessoa.id)} porGuardar={porGuardar} />
}

/** O link nasce por baixo de tudo o resto. Sem correr até lá, parecia que não tinha acontecido nada. */
const mostrarConvite = (d: HTMLElement | null) => d?.scrollIntoView({ block: 'nearest', behavior: parado() ? 'auto' : 'smooth' })

function Formulario({ pessoa, conta, outras, porGuardar }: { pessoa: Pessoa; conta?: Conta; outras: Conta[]; porGuardar: RefObject<(() => Promise<boolean>) | null> }) {
  const n = useNuvem()
  const cargos = pessoa.cargos.join()
  const sugerido = () => acessoSugerido(pessoa, estadoAtual().cargos)
  const [email, setEmail] = useState(conta?.email ?? '')
  const [pode, setPode] = useState<Acesso[]>(() => conta?.pode ?? sugerido())
  const [mexeu, setMexeu] = useState(false)
  const [convite, setConvite] = useState<string>()
  const [aEnviar, setAEnviar] = useState(false)
  const [certeza, setCerteza] = useState(false)
  const souEu = n.sessao?.eu?.pessoa === pessoa.id
  useEffect(() => { if (!conta && !mexeu) setPode(sugerido()) }, [cargos])
  // Quem administra pode sempre voltar a dar o acesso, por isso avisa-se e não se proíbe.
  const semPrograma = !!conta?.pode.includes('programa') && !pode.includes('programa') && !outras.some((c) => c.pode.includes('programa') && c.ultimaEntrada)
  const mudou = !conta || email.trim().toLowerCase() !== conta.email || [...pode].sort().join() !== [...conta.pode].sort().join()

  const semGuardar = useSairSemGuardar()
  const fazer = async (f: () => Promise<void>, falhou: (porque: string) => boolean = (p) => { avisar(p); return false }) => {
    setAEnviar(true)
    try { await f(); return true } catch (x) { return falhou((x as Error).message) } finally { setAEnviar(false) }
  }
  const guardar = (falhou?: (porque: string) => boolean) => fazer(async () => {
    await sincronizar()
    const r = await pedir<{ convite: string | null }>('PUT', `/contas/${pessoa.id}`, { email: email.trim(), pode })
    if (r.convite) setConvite(r.convite)
    else dizer('Conta atualizada.')
    await lerContas()
    if (souEu) await sincronizar()
  }, falhou)
  // Ao fechar a ficha guarda-se o que ficou por guardar. Se nasceu um convite, a janela fica aberta para o mostrar.
  const pendente = mudou && !!email.trim()
  useEffect(() => {
    porGuardar.current = pendente ? async () => {
      const nova = !conta
      let desistiu = false
      const bem = await guardar((p) => (desistiu = semGuardar(`${email.trim()} ${[...pode].sort().join()}`, p)))
      if (bem && nova && !desistiu) dizer('Conta criada. Falta enviar o convite.')
      return desistiu || (bem && !nova)
    } : null
    return () => { porGuardar.current = null }
  })
  const texto = convite && `Olá ${pessoa.nome.split(' ')[0]}. Já tens conta na ${NOME}, a app da congregação. Abre este link, escolhe uma palavra-passe e ficas a ver o programa.\n\n${enderecoConvite(convite)}\n\nO link é só teu e vale 14 dias.`

  return (
    <div className="conta-pessoa">
      <Campo rotulo="Email" ajuda={conta ? undefined : 'Opcional. Ao juntares o email crias a conta desta pessoa.'}>
        <input type="email" value={email} placeholder="nome@exemplo.pt" autoComplete="off" onChange={(ev) => setEmail(ev.target.value)} />
      </Campo>
      {(conta || email.trim()) && <EscolherAcesso pode={pode} mudar={(p) => { setPode(p); setMexeu(true) }} />}
      {semPrograma && <p className="faixa falta"><Icone n="aviso" t={20} />Assim ninguém fica a fazer o programa. Dá primeiro esse acesso a outra pessoa, e espera que ela entre.</p>}
      {(conta || email.trim()) && mudou && <Botao tipo="forte" disabled={aEnviar || !email.trim()} onClick={() => void guardar()}>{aEnviar ? 'A guardar' : conta ? 'Guardar a conta' : 'Criar a conta'}</Botao>}
      {podeTudo(n) && !souEu && !pendente && <Botao tipo="leve" icone="conta" onClick={() => verComo({ pessoa: pessoa.id, nome: pessoa.nome, paginas: paginasCom(conta?.pode ?? []) })}>Ver a app como esta pessoa</Botao>}
      {convite && texto && (
        <div className="convite-feito" role="status" ref={mostrarConvite}>
          <strong>{conta?.ultimaEntrada ? 'Link novo pronto' : 'Conta criada'}</strong>
          <p>Envia este link a {pessoa.nome.split(' ')[0]}. Só vale uma vez.</p>
          <div className="botoes">
            {podePartilharTexto() && <Botao tipo="forte" icone="enviar" onClick={() => partilharTexto(texto)}>Enviar o convite</Botao>}
            <Botao icone="copiar" onClick={() => navigator.clipboard.writeText(texto).then(() => dizer('Convite copiado.'), () => avisar('Não deu para copiar.'))}>Copiar o convite</Botao>
          </div>
        </div>
      )}
      {conta && !convite && (
        <div className="conta-estado">
          <small>{conta.ultimaEntrada ? `Entrou pela última vez a ${new Date(conta.ultimaEntrada).toLocaleDateString('pt-PT', { day: 'numeric', month: 'long' })}.` : conta.convite ? 'Ainda não entrou. Tem um convite à espera.' : 'Ainda não entrou e o convite já passou do prazo.'}</small>
          <div className="botoes">
            <Botao tipo="leve" icone="enviar" disabled={aEnviar} onClick={() => fazer(async () => { setConvite((await pedir<{ convite: string }>('POST', `/contas/${pessoa.id}/convite`, {})).convite); await lerContas() })}>{conta.ultimaEntrada ? 'Link para nova palavra-passe' : 'Novo convite'}</Botao>
            {!souEu && (certeza
              ? <Botao tipo="perigo" disabled={aEnviar} onClick={() => fazer(async () => { await pedir('DELETE', `/contas/${pessoa.id}`); setEmail(''); setMexeu(false); setCerteza(false); await lerContas(); dizer('Conta tirada. A pessoa continua na lista.') })}>Tirar mesmo a conta</Botao>
              : <Botao tipo="perigo" onClick={() => setCerteza(true)}>Tirar a conta</Botao>)}
          </div>
        </div>
      )}
    </div>
  )
}

/** Só o nome, a conta e o que ela pode. É tudo o que quem administra precisa de ver. */
function JanelaConta({ pessoa, fechar }: { pessoa: Pessoa; fechar: () => void }) {
  const porGuardar = useRef<(() => Promise<boolean>) | null>(null)
  return <Janela titulo={pessoa.nome || 'Pessoa'} fechar={fechar} antes={async () => (porGuardar.current ? porGuardar.current() : true)}><ContaDaPessoa pessoa={pessoa} porGuardar={porGuardar} /></Janela>
}

/** O que cada cargo vê. As regras são do servidor, aqui escolhem-se. */
function OQueCadaCargoVe() {
  return (
    <>
      <p className="nada">O que é da própria pessoa vê-se sempre, como as suas designações, quem cuida do seu grupo, os territórios que tem e as datas em que vai estar fora. O resto escolhes aqui para cada cargo, e o que desligares nem chega ao telemóvel dessas pessoas.</p>
      <VistasDosCargos />
      <section className="quem-ve quem-trata-ve">
        <h2>Quem trata de alguma coisa</h2>
        <p className="nada">Isto dá-se a cada pessoa, na conta dela, e abre as páginas de que precisa.</p>
        <dl>{ACESSOS.filter((a) => a.v !== 'contas').map((a) => <div key={a.v}><dt>{a.t}</dt><dd>{paginasCom([a.v]).join(', ')}</dd></div>)}<div><dt>Administrador</dt><dd>Vê e muda tudo</dd></div></dl>
        <p className="faixa aviso-leve"><Icone n="cadeado" t={20} /><span>Quem não trata de nada nunca recebe telefones, emails, cargos dos outros, com quem cada um é casado, quem está fora nem quem recusou. Os telefones só chegam a quem trata das pessoas, das saídas ou das designações, e os casamentos a quem trata das pessoas ou do serviço. As indicações sobre pessoas são só para anciãos com o acesso Tratar das pessoas ou Fazer as designações, e para quem administra.</span></p>
      </section>
    </>
  )
}

const ABAS = [{ v: 'contas', t: 'Quem tem conta' }, { v: 'cargos', t: 'O que cada cargo vê' }] as const
let aba: (typeof ABAS)[number]['v'] = 'contas'

/** Quem tem conta e o que cada um pode fazer. Serve a quem administra sem ver os cargos nem o programa. */
export function PaginaContas() {
  const e = useEstado(), n = useNuvem()
  const { contas, falhou } = useContas(true)
  const [aberta, setAberta] = useState<string>()
  const [procura, setProcura] = useState(''), [qual, setQual] = useState(aba)
  const pessoas = [...e.pessoas].sort((a, b) => a.nome.localeCompare(b.nome, 'pt')), contaDe = (id: string) => contas?.find((c) => c.pessoa === id)
  const com = pessoas.filter((p) => contaDe(p.id)), sem = pessoas.filter((p) => !contaDe(p.id)), achadas = sem.filter((p) => simples(p.nome).includes(simples(procura)))
  const pessoa = e.pessoas.find((p) => p.id === aberta)
  const linha = (p: Pessoa) => {
    const c = contaDe(p.id)
    return <li key={p.id}><button type="button" onClick={() => setAberta(p.id)}><span><strong>{p.nome || 'Sem nome'}</strong>{c && <small>{resumoAcesso(c.pode, oQueVe(e, p))}</small>}{c && !c.ultimaEntrada && <small className="fora">{c.convite ? 'Ainda não entrou' : 'O convite passou do prazo'}</small>}</span><Icone n="direita" t={18} /></button></li>
  }
  return (
    <div className={`pagina pagina-contas ${qual === 'contas' ? 'estreita' : ''}`}>
      <header className="cabeca-pagina"><h1>Contas e acessos</h1><p>{soContas(n) ? 'Dás e tiras acessos, e das outras pessoas só vês o nome.' : 'Quem entra na app e o que pode fazer.'}</p></header>
      <div className="opcoes vista" role="group" aria-label="O que queres ver">{ABAS.map((a) => <button type="button" key={a.v} aria-pressed={qual === a.v} onClick={() => { if (a.v !== qual) void transicao(() => { aba = a.v; setQual(a.v) }, a.v === 'cargos' ? 'frente' : 'tras') }}>{a.t}</button>)}</div>
      {qual === 'cargos' ? <OQueCadaCargoVe /> : falhou && !contas ? <p className="faixa falta"><Icone n="semrede" t={20} />Sem ligação ao servidor. As contas aparecem quando houver internet.</p> : !contas ? <p className="nada">A abrir.</p> : (
        <>
          {contas.filter((c) => c.pode.includes('contas') && c.ultimaEntrada).length === 1 && <p className="faixa aviso-leve"><Icone n="chave" t={20} /><span>Só uma pessoa que já entrou gere as contas. Se essa palavra-passe se perder, ninguém consegue fazer uma nova. Dá esse acesso a mais alguém de confiança.</span></p>}
          <section><h2>Têm conta</h2><ul className="lista">{com.map(linha)}</ul></section>
          <section>
            <h2>Sem conta</h2>
            {sem.length > 8 && <input type="search" autoCorrect="off" autoComplete="off" spellCheck={false} value={procura} placeholder="Procurar" aria-label="Procurar quem não tem conta" onChange={(ev) => setProcura(ev.target.value)} />}
            {achadas.length ? <ul className="lista">{achadas.map(linha)}</ul> : <p className="nada">{sem.length ? 'Ninguém com esse nome.' : 'Toda a gente da lista tem conta.'}</p>}
          </section>
        </>
      )}
      {pessoa && <JanelaConta pessoa={pessoa} fechar={() => setAberta(undefined)} />}
    </div>
  )
}
