import { useEffect, useState, type RefObject } from 'react'
import { pedir, type Conta } from '../dados/api'
import { ACESSOS, acessoSugerido } from '../dados/cargos'
import { estadoAtual } from '../dados/loja'
import { sincronizar, useNuvem } from '../dados/nuvem'
import type { Acesso, Pessoa } from '../dados/tipos'
import { podePartilharTexto, partilharTexto } from '../folha/exportar'
import { Botao, Campo, dizer, Grupo, Interruptor } from '../ui/base'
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

export const resumoAcesso = (pode: Acesso[]) => (pode.length === ACESSOS.length ? 'Pode tudo' : pode.length ? ACESSOS.filter((a) => pode.includes(a.v)).map((a) => a.t).join(', ') : 'Só vê os programas publicados')
const enderecoConvite = (t: string) => `${location.origin}${location.pathname}#convite=${t}`

export function EscolherAcesso({ pode, mudar }: { pode: Acesso[]; mudar: (p: Acesso[]) => void }) {
  return (
    <Grupo rotulo="O que pode fazer na app" ajuda="Sem nada ligado vê só os programas publicados, as suas saídas e diz quando não pode.">
      {ACESSOS.map((a) => <Interruptor key={a.v} rotulo={a.t} ajuda={a.ajuda} valor={pode.includes(a.v)} mudar={(v) => mudar(v ? [...pode, a.v] : pode.filter((x) => x !== a.v))} />)}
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
  return <Formulario key={pessoa.id} pessoa={pessoa} conta={contas.find((c) => c.pessoa === pessoa.id)} porGuardar={porGuardar} />
}

function Formulario({ pessoa, conta, porGuardar }: { pessoa: Pessoa; conta?: Conta; porGuardar: RefObject<(() => Promise<boolean>) | null> }) {
  const n = useNuvem()
  const cargos = pessoa.cargos.join()
  const sugerido = () => acessoSugerido(pessoa, estadoAtual().cargos)
  const [email, setEmail] = useState(conta?.email ?? '')
  const [pode, setPode] = useState<Acesso[]>(() => conta?.pode ?? sugerido())
  const [mexeu, setMexeu] = useState(false)
  const [convite, setConvite] = useState<string>()
  const [aEnviar, setAEnviar] = useState(false)
  const [erro, setErro] = useState('')
  const [certeza, setCerteza] = useState(false)
  const souEu = n.sessao?.eu?.pessoa === pessoa.id
  useEffect(() => { if (!conta && !mexeu) setPode(sugerido()) }, [cargos])
  const mudou = !conta || email.trim().toLowerCase() !== conta.email || [...pode].sort().join() !== [...conta.pode].sort().join()

  const fazer = async (f: () => Promise<void>) => {
    setAEnviar(true); setErro('')
    try { await f(); return true } catch (x) { setErro((x as Error).message); return false } finally { setAEnviar(false) }
  }
  const guardar = () => fazer(async () => {
    await sincronizar()
    const r = await pedir<{ convite: string | null }>('PUT', `/contas/${pessoa.id}`, { email: email.trim(), pode })
    if (r.convite) setConvite(r.convite)
    else dizer('Conta atualizada.')
    await lerContas()
    if (souEu) await sincronizar()
  })
  // Ao fechar a ficha guarda-se o que ficou por guardar. Se nasceu um convite, a janela fica aberta para o mostrar.
  const pendente = mudou && !!email.trim()
  useEffect(() => {
    porGuardar.current = pendente ? async () => { const nova = !conta, bem = await guardar(); if (bem && nova) dizer('Conta criada. Falta enviar o convite.'); return bem && !nova } : null
    return () => { porGuardar.current = null }
  })
  const texto = convite && `Olá ${pessoa.nome.split(' ')[0]}. Já tens conta na app das saídas ao campo. Abre este link, escolhe uma palavra-passe e ficas a ver o programa.\n\n${enderecoConvite(convite)}\n\nO link é só teu e vale 14 dias.`

  return (
    <div className="conta-pessoa">
      <Campo rotulo="Email" ajuda={conta ? undefined : 'Opcional. Ao juntares o email crias a conta desta pessoa.'}>
        <input type="email" value={email} placeholder="nome@exemplo.pt" autoComplete="off" onChange={(ev) => setEmail(ev.target.value)} />
      </Campo>
      {(conta || email.trim()) && <EscolherAcesso pode={pode} mudar={(p) => { setPode(p); setMexeu(true) }} />}
      {erro && <p className="faixa erro" role="alert"><Icone n="aviso" t={20} />{erro}</p>}
      {(conta || email.trim()) && mudou && <Botao tipo="forte" disabled={aEnviar || !email.trim()} onClick={guardar}>{aEnviar ? 'A guardar' : conta ? 'Guardar a conta' : 'Criar a conta'}</Botao>}
      {convite && texto && (
        <div className="convite-feito" role="status">
          <strong>{conta?.ultimaEntrada ? 'Link novo pronto' : 'Conta criada'}</strong>
          <p>Envia este link a {pessoa.nome.split(' ')[0]}. Só vale uma vez.</p>
          <div className="botoes">
            {podePartilharTexto() && <Botao tipo="forte" icone="enviar" onClick={() => partilharTexto(texto)}>Enviar o convite</Botao>}
            <Botao icone="copiar" onClick={() => navigator.clipboard.writeText(texto).then(() => dizer('Convite copiado.'), () => dizer('Não deu para copiar.'))}>Copiar o convite</Botao>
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
