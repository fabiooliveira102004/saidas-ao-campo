import type { MeuGrupo } from '../dados/grupos'

/** Quem está a usar a app, o grupo a que pertence e quem o superintende. Toca-se para abrir a conta. */
export function QuemSou({ nome, grupo, classe = '', abrir }: { nome: string; /** null se não tiver grupo, e nada enquanto não se sabe. */ grupo?: MeuGrupo | null; classe?: string; abrir: () => void }) {
  return (
    <button type="button" className={`quem-sou ${classe}`} data-cor={grupo?.cor ?? 'cinza'} onClick={abrir}>
      <strong>{nome}</strong>
      {grupo !== undefined && <em>{grupo?.nome ?? 'Sem grupo'}</em>}
      {grupo && <small>{grupo.sou ? 'És o superintendente do grupo' : grupo.superintendente ? <>Superintendente <b>{grupo.superintendente}</b></> : 'Ainda sem superintendente'}</small>}
    </button>
  )
}
