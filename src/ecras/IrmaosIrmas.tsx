import { useMemo, useState } from 'react'
import { escolhivel } from '../dados/cargos'
import { mudar, useEstado } from '../dados/loja'
import { sexoDe } from '../dados/papeis'
import type { Sexo } from '../dados/tipos'
import { Janela } from '../ui/base'

export const SEXOS: { v: Sexo; t: string }[] = [{ v: 'h', t: 'Irmão' }, { v: 'm', t: 'Irmã' }]

/** Um toque por pessoa. A lista não se mexe enquanto se escolhe, para o dedo não acertar na linha errada. */
export function IrmaosIrmas({ fechar }: { fechar: () => void }) {
  const e = useEstado()
  const [ids] = useState(() => e.pessoas.filter((p) => escolhivel(p) && !sexoDe(p)).sort((a, b) => a.nome.localeCompare(b.nome, 'pt')).map((p) => p.id))
  const lista = useMemo(() => ids.flatMap((id) => e.pessoas.find((p) => p.id === id) ?? []), [ids, e.pessoas]), feitas = lista.filter((p) => p.sexo).length
  return (
    <Janela titulo="Irmão ou irmã" sub="Há partes que são só de irmãos, e nas demonstrações os pares são de dois irmãos ou de duas irmãs. Os anciãos e os servos já contam." fechar={fechar}>
      <div className="progresso" role="status"><i style={{ width: `${lista.length ? (feitas / lista.length) * 100 : 100}%` }} /><span>{feitas} de {lista.length}</span></div>
      <ul className="irmaos">
        {lista.map((p) => (
          <li key={p.id} className={p.sexo ? 'dito' : ''}><span>{p.nome}</span>
            <div className="opcoes" role="group" aria-label={p.nome}>{SEXOS.map((s) => <button type="button" key={s.v} aria-pressed={p.sexo === s.v} onClick={() => mudar((x) => { const q = x.pessoas.find((y) => y.id === p.id)!; if (q.sexo === s.v) delete q.sexo; else q.sexo = s.v })}>{s.t}</button>)}</div>
          </li>
        ))}
      </ul>
    </Janela>
  )
}
