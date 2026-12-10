import { useEffect, useRef, useState, type ReactNode } from 'react'
import { pedir } from '../dados/api'
import { estadoAtual } from '../dados/loja'
import { mesmoNome, novaPessoa } from '../dados/pessoas'
import { entrou, limparAparelho, useNuvem } from '../dados/nuvem'
import { Botao, Campo } from '../ui/base'
import { Icone } from '../ui/Icone'
import { Marca } from '../ui/Marca'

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
  return (
    <Moldura titulo="Saídas ao Campo" texto={acabou ? 'A sessão acabou. Entra outra vez, e o que mudaste entretanto segue logo.' : 'Entra com o email que deste à congregação.'}>
      <form className="formulario" onSubmit={(ev) => { ev.preventDefault(); void enviar(async () => { await pedir('POST', '/entrar', { email: email.trim(), senha }); await entrou() }) }}>
        <Campo rotulo="Email"><input type="email" value={email} required autoComplete="username" onChange={(ev) => setEmail(ev.target.value)} /></Campo>
        <Senha valor={senha} por={setSenha} />
        <Erro t={erro} />
        <Botao tipo="forte" type="submit" disabled={aEnviar}>{aEnviar ? 'A entrar' : 'Entrar'}</Botao>
      </form>
      {google && <><small>ou</small><BotaoGoogle id={google} receber={(credencial) => void enviar(async () => { await pedir('POST', '/entrar/google', { credencial }); await entrou() })} /></>}
      <button type="button" className="ligacao" onClick={() => setEsqueci(!esqueci)}>Esqueci-me da palavra-passe</button>
      {esqueci && <p role="status">Pede a quem trata das contas um link novo. Aparece na tua ficha, em Pessoas, e chega-te por mensagem.</p>}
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

export function AceitarConvite({ convite, acabar }: { convite: string; acabar: () => void }) {
  const n = useNuvem()
  const [visto, setVisto] = useState<{ email: string; congregacao: string; novo: boolean }>()
  const [senha, setSenha] = useState('')
  const { erro, setErro, aEnviar, enviar } = useEnvio()
  useEffect(() => { pedir<{ email: string; congregacao: string; novo: boolean }>('POST', '/convite/ver', { convite }).then(setVisto, (x) => setErro((x as Error).message)) }, [convite])
  const google = n.sessao?.google
  return (
    <Moldura titulo={visto?.congregacao ?? 'Saídas ao Campo'} texto={visto ? (visto.novo ? 'Escolhe uma palavra-passe para entrares sempre que quiseres.' : 'Escolhe a palavra-passe nova.') : erro ? undefined : 'A abrir o convite.'}>
      {visto && (
        <form className="formulario" onSubmit={(ev) => { ev.preventDefault(); void enviar(async () => { await pedir('POST', '/convite/aceitar', { convite, senha }); await entrou(); acabar() }) }}>
          <Campo rotulo="Email"><input type="email" value={visto.email} readOnly autoComplete="username" /></Campo>
          <Senha nova valor={senha} por={setSenha} ajuda="Pelo menos 8 letras ou números. Uma frase curta serve bem." />
          <Erro t={erro} />
          <Botao tipo="forte" type="submit" disabled={aEnviar}>{aEnviar ? 'A entrar' : 'Entrar'}</Botao>
        </form>
      )}
      {visto && google && <><small>ou, se este email é do Google</small><BotaoGoogle id={google} receber={(credencial) => void enviar(async () => { await pedir('POST', '/entrar/google', { credencial }); await entrou(); acabar() })} /></>}
      {!visto && <Erro t={erro} />}
      {!visto && erro && <Botao onClick={acabar}>Ir para a entrada</Botao>}
    </Moldura>
  )
}
