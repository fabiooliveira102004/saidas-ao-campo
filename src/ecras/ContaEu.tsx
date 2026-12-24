import { useState } from 'react'
import { pedir } from '../dados/api'
import { useEstado } from '../dados/loja'
import { ANTES, faltaEnviar, limparAparelho, podeTudo, sair, useNuvem, verSessao } from '../dados/nuvem'
import { Botao, Campo, dizer } from '../ui/base'
import { Icone } from '../ui/Icone'
import { esquecerContas, resumoAcesso } from './Contas'

export function ContaEu({ nome: dado }: { nome?: string }) {
  const n = useNuvem(), e = useEstado()
  const eu = n.sessao?.eu
  const nome = dado ?? e.pessoas.find((p) => p.id === eu?.pessoa)?.nome
  const [senha, setSenha] = useState<{ atual: string; nova: string }>()
  const [apagar, setApagar] = useState<string>()
  const [erro, setErro] = useState('')
  const [aEnviar, setAEnviar] = useState(false)
  if (!eu) return null
  const fazer = async (f: () => Promise<void>) => { setErro(''); setAEnviar(true); try { await f() } catch (x) { setErro((x as Error).message) } finally { setAEnviar(false) } }
  return (
    <div className="pagina estreita">
      <header className="cabeca-pagina"><h1>{nome || 'A minha conta'}</h1><p>{eu.email}, {n.sessao?.congregacao}. {resumoAcesso(eu.pode.filter((a) => a !== 'anciao'), 'Vês o que é teu e os programas publicados')}.</p></header>
      {erro && <p className="faixa erro" role="alert"><Icone n="aviso" t={20} />{erro}</p>}
      <section className="bloco">
        <h2>Palavra-passe</h2>
        {senha ? (
          <form className="formulario" onSubmit={(ev) => { ev.preventDefault(); void fazer(async () => { await pedir('POST', '/senha', senha); setSenha(undefined); dizer('Palavra-passe mudada.'); await verSessao() }) }}>
            {eu.temSenha && <Campo rotulo="A de agora"><input type="password" required autoComplete="current-password" value={senha.atual} onChange={(ev) => setSenha({ ...senha, atual: ev.target.value })} /></Campo>}
            <Campo rotulo="A nova" ajuda="Pelo menos 8 letras ou números."><input type="password" required minLength={8} autoComplete="new-password" value={senha.nova} onChange={(ev) => setSenha({ ...senha, nova: ev.target.value })} /></Campo>
            <div className="botoes"><Botao tipo="forte" type="submit" disabled={aEnviar}>Guardar</Botao><Botao onClick={() => setSenha(undefined)}>Cancelar</Botao></div>
          </form>
        ) : <Botao onClick={() => setSenha({ atual: '', nova: '' })}>{eu.temSenha ? 'Mudar a palavra-passe' : 'Escolher uma palavra-passe'}</Botao>}
      </section>
      <section className="bloco">
        <h2>Sair</h2>
        <p>Os nomes saem deste aparelho e ficam no servidor. Quando voltares a entrar aparece tudo.</p>
        {localStorage.getItem(ANTES) && <p className="faixa falta"><Icone n="aviso" t={20} /><span>O programa que este aparelho tinha antes de entrares também é apagado. Se o quiseres, guarda-o primeiro em <a href="#copias">Cópias</a>.</span></p>}
        <Botao icone="sair" disabled={aEnviar} onClick={() => fazer(async () => { await sair(); esquecerContas() })}>Sair deste aparelho</Botao>
        {faltaEnviar() > 0 && <p className="faixa falta"><Icone n="aviso" t={20} />Há mudanças que ainda não chegaram ao servidor.</p>}
      </section>
      {eu.pode.includes('contas') && podeTudo(n) && (
        <section className="bloco">
          <h2>Apagar a congregação</h2>
          {apagar === undefined ? <><p>Apaga do servidor todas as pessoas, contas e meses. Não dá para voltar atrás.</p><Botao tipo="perigo" onClick={() => setApagar('')}>Apagar tudo</Botao></> : (
            <form className="formulario" onSubmit={(ev) => { ev.preventDefault(); void fazer(async () => { await pedir('POST', '/apagar-tudo', { atual: apagar }); esquecerContas(); limparAparelho() }) }}>
              <p>Guarda primeiro uma cópia, em Cópias de segurança. Para apagar mesmo, escreve a tua palavra-passe.</p>
              <Campo rotulo="Palavra-passe"><input type="password" required autoComplete="current-password" value={apagar} onChange={(ev) => setApagar(ev.target.value)} /></Campo>
              <div className="botoes"><Botao tipo="perigo" type="submit" disabled={aEnviar}>Apagar tudo do servidor</Botao><Botao onClick={() => setApagar(undefined)}>Cancelar</Botao></div>
            </form>
          )}
        </section>
      )}
    </div>
  )
}
