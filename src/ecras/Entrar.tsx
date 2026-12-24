import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ErroDoServidor, pedir, type Sessao } from '../dados/api'
import { estadoAtual } from '../dados/loja'
import { mesmoNome, novaPessoa } from '../dados/pessoas'
import { entrou, limparAparelho, porSeguir, sincronizar, useNuvem } from '../dados/nuvem'
import { Botao, Campo } from '../ui/base'
import { Icone } from '../ui/Icone'
import { Marca } from '../ui/Marca'
import { NOME } from '../nome'

type Google = { accounts: { id: { initialize(o: object): void; renderButton(e: HTMLElement, o: object): void } } }

function Moldura({ titulo, texto, children }: { titulo: string; texto?: string; children: ReactNode }) {
  return (
    <main className="entrada">
      <Marca grande />
      <h1>{titulo}</h1>
      {texto && <p>{texto}</p>}
      {children}
    </main>
  )
}

function useEnvio() {
  const [erro, setErro] = useState('')
  const [aEnviar, setAEnviar] = useState(false)
  const enviar = async (f: () => Promise<void>) => {
    setErro(''); setAEnviar(true)
    try { await f() } catch (x) { setErro((x as Error).message) } finally { setAEnviar(false) }
  }
  return { erro, setErro, aEnviar, enviar }
}
const Erro = ({ t }: { t: string }) => (t ? <p className="faixa erro" role="alert"><Icone n="aviso" t={20} />{t}</p> : null)

function Senha({ valor, por, rotulo = 'Palavra-passe', nova, ajuda }: { valor: string; por: (v: string) => void; rotulo?: string; nova?: boolean; ajuda?: string }) {
  const [ver, setVer] = useState(false)
  return (
    <Campo rotulo={rotulo} ajuda={ajuda}>
      <span className="senha">
        <input type={ver ? 'text' : 'password'} value={valor} required minLength={nova ? 8 : undefined} autoComplete={nova ? 'new-password' : 'current-password'} onChange={(ev) => por(ev.target.value)} />
        <button type="button" onClick={() => setVer(!ver)}>{ver ? 'Esconder' : 'Mostrar'}</button>
      </span>
    </Campo>
  )
}

function BotaoGoogle({ id, receber }: { id: string; receber: (credencial: string) => void }) {
  const sitio = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const por = () => {
      const g = (window as unknown as { google?: Google }).google
      if (!g || !sitio.current) return
      g.accounts.id.initialize({ client_id: id, callback: (r: { credential: string }) => receber(r.credential) })
      g.accounts.id.renderButton(sitio.current, { theme: 'outline', size: 'large', text: 'signin_with', locale: 'pt-PT', width: 320 })
    }
    if ((window as unknown as { google?: Google }).google) { por(); return }
    const s = Object.assign(document.createElement('script'), { src: 'https://accounts.google.com/gsi/client', async: true, onload: por })
    document.head.append(s)
  }, [id])
  return <div className="google" ref={sitio} />
}

export function Entrar({ criar }: { criar: () => void }) {
  const n = useNuvem()
  const [email, setEmail] = useState(n.sessao?.eu?.email ?? '')
  const [senha, setSenha] = useState('')
  const [esqueci, setEsqueci] = useState(false)
  const [limpar, setLimpar] = useState(false)
  const { erro, aEnviar, enviar } = useEnvio()
  const acabou = n.ligacao === 'acabou'
  const google = n.sessao?.google
  /** Outra pessoa a entrar por cima de uma sessão que acabou com coisas por enviar. */
  const confirmar = (quem?: string) => { const eu = n.sessao?.eu?.email; if (acabou && eu && porSeguir() && quem !== eu) throw new Error(`Há mudanças de ${eu} neste aparelho que ainda não seguiram. Entra primeiro com essa conta, ou toca em Não sou eu para as apagar.`) }
  return (
    <Moldura titulo={NOME} texto={acabou ? 'A sessão acabou. Entra outra vez, e o que mudaste entretanto segue logo.' : 'Entra com o email que deste à congregação.'}>
      <form className="formulario" onSubmit={(ev) => { ev.preventDefault(); void enviar(async () => { confirmar(email.trim().toLowerCase()); await pedir('POST', '/entrar', { email: email.trim(), senha }); await entrou() }) }}>
        <Campo rotulo="Email"><input type="email" value={email} required autoComplete="username" onChange={(ev) => setEmail(ev.target.value)} /></Campo>
        <Senha valor={senha} por={setSenha} />
        <Erro t={erro} />
        <Botao tipo="forte" type="submit" disabled={aEnviar}>{aEnviar ? 'A entrar' : 'Entrar'}</Botao>
      </form>
      {google && <><small>ou</small><BotaoGoogle id={google} receber={(credencial) => void enviar(async () => { await pedir('POST', '/entrar/google', { credencial }); await entrou() })} /></>}
      <button type="button" className="ligacao" onClick={() => setEsqueci(!esqueci)}>Esqueci-me da palavra-passe</button>
      {esqueci && <p role="status">Pede um link novo a quem trata das contas. Essa pessoa cria-o na tua ficha e manda-to por mensagem.</p>}
      {acabou ? (limpar
        ? <div className="botoes"><Botao tipo="perigo" onClick={limparAparelho}>Apagar deste aparelho</Botao><Botao onClick={() => setLimpar(false)}>Cancelar</Botao></div>
        : <button type="button" className="ligacao discreta" onClick={() => setLimpar(true)}>Não sou eu</button>)
        : <button type="button" className="ligacao discreta" onClick={criar}>Começar uma congregação nova</button>}
    </Moldura>
  )
}

export function CriarCongregacao({ voltar, temDados }: { voltar: () => void; temDados: boolean }) {
  const n = useNuvem()
  const [f, setF] = useState({ congregacao: '', pessoa: '', email: '', senha: '', codigo: '' })
  const [trazer, setTrazer] = useState(temDados)
  const { erro, aEnviar, enviar } = useEnvio()
  const por = (k: keyof typeof f) => (ev: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: ev.target.value })
  return (
    <Moldura titulo="Congregação nova" texto="Esta primeira conta pode tudo. Depois és tu que dás acesso aos outros.">
      <form className="formulario" onSubmit={(ev) => { ev.preventDefault(); void enviar(async () => { 
        // A pessoa já pode estar na lista deste aparelho. Se estiver, a conta fica ligada a essa ficha.
        const tinha = trazer ? estadoAtual().pessoas.find((p) => mesmoNome(p.nome, f.pessoa)) : undefined
        const eu = tinha ?? novaPessoa(f.pessoa.trim())
        await pedir('POST', '/criar', { ...f, pessoa: eu.id })
        await entrou({ levar: trazer, eu: tinha ? undefined : eu })
      }) }}>
        <Campo rotulo="Nome da congregação"><input type="text" value={f.congregacao} required onChange={por('congregacao')} /></Campo>
        <Campo rotulo="O teu nome"><input type="text" value={f.pessoa} required autoComplete="name" onChange={por('pessoa')} /></Campo>
        <Campo rotulo="Email"><input type="email" value={f.email} required autoComplete="username" onChange={por('email')} /></Campo>
        <Senha nova valor={f.senha} por={(senha) => setF({ ...f, senha })} ajuda="Pelo menos 8 letras ou números. Uma frase curta serve bem." />
        {n.sessao?.pedeCodigo && <Campo rotulo="Código para criar" ajuda="Só quem instalou a app o tem."><input type="text" value={f.codigo} required autoComplete="off" onChange={por('codigo')} /></Campo>}
        {temDados && <label className="marcar"><input type="checkbox" checked={trazer} onChange={(ev) => setTrazer(ev.target.checked)} /><span>Levar o que já está neste aparelho</span></label>}
        <Erro t={erro} />
        <Botao tipo="forte" type="submit" disabled={aEnviar}>{aEnviar ? 'A criar' : 'Criar'}</Botao>
      </form>
      <button type="button" className="ligacao" onClick={voltar}>Já tenho conta</button>
    </Moldura>
  )
}

/**
 * Um convite vale uma vez. Se a ligação falhar a meio, volta-se a tentar com o mesmo link, e só se diz que não serve quando o
 * servidor o disser. O aparelho pode ser de outra pessoa, que lá tem a conta aberta.
 */
export function AceitarConvite({ convite, acabar }: { convite: string; acabar: () => void }) {
  const n = useNuvem()
  const [visto, setVisto] = useState<{ email: string; congregacao: string; novo: boolean }>()
  const [senha, setSenha] = useState('')
  const [semEfeito, setSemEfeito] = useState(false)
  const aceite = useRef(false)
  const { erro, setErro, aEnviar, enviar } = useEnvio()
  const ver = () => { setErro(''); pedir<{ email: string; congregacao: string; novo: boolean }>('POST', '/convite/ver', { convite }).then(setVisto, (x) => { setSemEfeito(x instanceof ErroDoServidor && x.estado === 404); setErro((x as Error).message) }) }
  useEffect(ver, [convite])
  const google = n.sessao?.google, outra = n.sessao?.eu && visto && n.sessao.eu.email !== visto.email ? n.sessao.eu.email : undefined
  const entrar = (pedido: () => Promise<unknown>) => enviar(async () => {
    // O que a outra conta tem por enviar perdia-se quando esta entrasse.
    if (outra && porSeguir()) { if (n.ligacao === 'dentro') await sincronizar(); if (porSeguir()) throw new Error(`Há mudanças de ${outra} que ainda não seguiram. Abre a app com essa conta e com internet, e depois volta a este link.`) }
    if (!aceite.current) try { await pedido() } catch (x) {
      // A resposta pode ter-se perdido pelo caminho. Se a conta já está aberta, o convite já foi aceite.
      const s = x instanceof ErroDoServidor && x.estado === 404 ? await pedir<Sessao>('GET', '/sessao').catch(() => undefined) : undefined
      if (!s?.ligado || s.eu?.email !== visto?.email) throw x
    }
    aceite.current = true
    await entrou()
    acabar()
  })
  return (
    <Moldura titulo={visto?.congregacao ?? NOME} texto={visto ? (visto.novo ? 'Escolhe uma palavra-passe para entrares sempre que quiseres.' : 'Escolhe a palavra-passe nova.') : erro ? undefined : 'A abrir o convite. Se o servidor estiver a acordar, pode demorar um minuto.'}>
      {outra && <p className="faixa falta" role="status"><span>Neste aparelho está aberta a conta {outra}. Ao entrares com esta, a outra sai daqui.</span></p>}
      {visto && (
        <form className="formulario" onSubmit={(ev) => { ev.preventDefault(); void entrar(() => pedir('POST', '/convite/aceitar', { convite, senha })) }}>
          <Campo rotulo="Email"><input type="email" value={visto.email} readOnly autoComplete="username" /></Campo>
          <Senha nova valor={senha} por={setSenha} ajuda="Pelo menos 8 letras ou números. Uma frase curta serve bem." />
          <Erro t={erro} />
          <Botao tipo="forte" type="submit" disabled={aEnviar}>{aEnviar ? 'A entrar' : 'Entrar'}</Botao>
        </form>
      )}
      {visto && google && <><small>ou, se este email é do Google</small><BotaoGoogle id={google} receber={(credencial) => void entrar(() => pedir('POST', '/entrar/google', { credencial }))} /></>}
      {!visto && <Erro t={erro} />}
      {!visto && erro && (semEfeito ? <Botao onClick={acabar}>Ir para a entrada</Botao> : <Botao tipo="forte" onClick={ver}>Tentar outra vez</Botao>)}
    </Moldura>
  )
}
