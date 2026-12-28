import { useState } from 'react'
import { novoId } from '../dados/calendario'
import { ACESSOS, cargosArrumados, comPublicadores, corDoCargo, deSempre, INATIVO, temCargo, terCargo, TIPOS_CARGO, tirarCargo } from '../dados/cargos'
import { CORES, NOMES_CORES } from '../dados/cores'
import { mudar, useEstado } from '../dados/loja'
import type { Cargo } from '../dados/tipos'
import { useNuvem } from '../dados/nuvem'
import { Botao, Campo, dizer, Grupo, Interruptor, Janela, logo, Opcoes } from '../ui/base'
import { Icone } from '../ui/Icone'
import { VistasDoCargo } from './Vistas'

export function Cargos({ fechar }: { fechar: () => void }) {
  const e = useEstado()
  const [aberto, setAberto] = useState<string>()
  const criar = () => {
    const id = novoId()
    mudar((x) => { x.cargos.push({ id, nome: '', tipo: 'funcao', acesso: [], ordem: Math.max(0, ...x.cargos.map((c) => c.ordem)) + 1 }) })
    setAberto(id)
  }
  const sair = () => { if (e.cargos.some((c) => !c.nome.trim())) mudar((x) => { for (const c of x.cargos.filter((y) => !y.nome.trim())) tirarCargo(x, c.id) }, 'vazios'); fechar() }
  return (
    <Janela titulo="Cargos" sub="Muda os nomes, tira os que não usam e cria os que faltam." fechar={sair} rodape={<Botao icone="mais" onClick={criar}>Criar cargo</Botao>}>
      {cargosArrumados(comPublicadores(e.cargos)).map((a) => (
        <Grupo key={a.t} rotulo={a.t}>
          <ul className="linhas">
            {a.cargos.map((c) => {
              const n = e.pessoas.filter((p) => temCargo(p, c.id)).length
              return <li key={c.id}><button type="button" onClick={() => setAberto(c.id)}><i className="pinta" data-cor={corDoCargo(c)} /><span>{c.nome || 'Sem nome'}</span><small>{n === 0 ? '' : n === 1 ? '1 pessoa' : `${n} pessoas`}</small><Icone n="direita" t={18} /></button></li>
            })}
          </ul>
        </Grupo>
      ))}
      {aberto && <EditarCargo id={aberto} fechar={() => setAberto(undefined)} />}
    </Janela>
  )
}

function EditarCargo({ id, fechar }: { id: string; fechar: () => void }) {
  const e = useEstado()
  const { ligacao, sessao } = useNuvem()
  const c = comPublicadores(e.cargos).find((x) => x.id === id)
  if (!c) return null
  const alterar = (f: (c: Cargo) => void, fusao = '') => mudar((x) => f(terCargo(x, id)), fusao && id + fusao)
  const n = e.pessoas.filter((p) => temCargo(p, id)).length
  return (
    <Janela titulo={c.nome || 'Cargo novo'} sub={n ? `${n === 1 ? '1 pessoa tem' : `${n} pessoas têm`} este cargo` : undefined} fechar={fechar}
      rodape={!deSempre(id) && <Botao tipo="perigo" icone="lixo" onClick={() => { mudar((x) => tirarCargo(x, id)); dizer('Cargo tirado.', true); fechar() }}>Tirar</Botao>}>
      <Campo rotulo="Nome"><input type="text" {...logo(!c.nome)} maxLength={60} value={c.nome} placeholder="Por exemplo, Limpeza do salão" onChange={(ev) => alterar((x) => { x.nome = ev.target.value }, 'nome')} /></Campo>
      {deSempre(id) ? <p className="nada">Toda a gente é publicador, publicador não batizado ou publicador inativo, por isso este não se tira. O nome e a cor podes mudar.</p> : (
        <Grupo rotulo="Tipo" ajuda="Cada pessoa só pode ter um do serviço de campo e uma nomeação. Responsabilidades pode ter várias.">
          <Opcoes rotulo="Tipo" opcoes={TIPOS_CARGO.map((t) => ({ v: t.v, t: t.t }))} ativas={[c.tipo]} escolher={(v) => alterar((x) => { x.tipo = v })} />
        </Grupo>
      )}
      <Grupo rotulo="Cor">
        <div className="escolher-cor" role="group" aria-label="Cor">{CORES.map((k) => <button type="button" key={k} data-cor={k} aria-pressed={corDoCargo(c) === k} aria-label={NOMES_CORES[k]} title={NOMES_CORES[k]} onClick={() => alterar((x) => { x.cor = k })}><Icone n="certo" t={20} /></button>)}</div>
      </Grupo>
      {ligacao === 'dentro' && sessao?.eu?.pode.includes('contas') && c.nome.trim() && <Grupo rotulo="O que vê na app" ajuda="O que é da própria pessoa vê-se sempre. Isto vale logo para toda a gente com este cargo."><VistasDoCargo cargo={c} /></Grupo>}
      {ligacao !== 'sem-servidor' && id !== INATIVO && (
        <Grupo rotulo="O que costuma poder fazer na app" ajuda="Fica já marcado quando criares a conta de alguém com este cargo. Podes sempre mudar pessoa a pessoa, e mudar aqui não mexe em contas que já existem.">
          {ACESSOS.map((a) => <Interruptor key={a.v} rotulo={a.t} ajuda={a.ajuda} valor={c.acesso.includes(a.v)} mudar={(v) => alterar((x) => { x.acesso = v ? [...x.acesso, a.v] : x.acesso.filter((y) => y !== a.v) })} />)}
        </Grupo>
      )}
    </Janela>
  )
}
