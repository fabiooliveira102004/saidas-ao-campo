import { eInativo, INATIVO, terCargo } from '../dados/cargos'
import { mudar, useEstado } from '../dados/loja'
import { useNuvem } from '../dados/nuvem'
import { donoDoCargo } from '../dados/responsavel'
import { usePode } from '../rotas'
import { dizer } from '../ui/base'
import { EscolherPessoa } from './EscolherPessoa'

/** Quem fica com esta responsabilidade. O acesso da conta dá-se à parte, em Contas e acessos. */
export function Responsavel({ cargo, titulo, fechar }: { cargo: string; titulo: string; fechar: () => void }) {
  const e = useEstado(), contas = usePode('contas'), n = useNuvem(), sao = donoDoCargo(e, cargo)?.pessoas.map((p) => p.id) ?? []
  return (
    <EscolherPessoa titulo={titulo} sub={n.ligacao === 'dentro' ? 'Fica escrito na ficha. Para poder trabalhar aqui precisa também do acesso, em Contas.' : 'Fica escrito na ficha da pessoa.'} varias podeCriar={false} fora={e.pessoas.filter((p) => eInativo(p) && !sao.includes(p.id)).map((p) => p.id)} ativas={sao} fechar={() => { fechar(); if (contas && n.ligacao === 'dentro') dizer('Se ainda não tem, dá-lhe o acesso em Contas e acessos.') }}
      escolher={(id) => mudar((x) => {
        terCargo(x, cargo)
        const p = x.pessoas.find((y) => y.id === id)!
        p.cargos = p.cargos.includes(cargo) ? p.cargos.filter((c) => c !== cargo) : [...p.cargos.filter((c) => c !== INATIVO), cargo]
      })} />
  )
}
