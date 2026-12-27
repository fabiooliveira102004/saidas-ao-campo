import { AVE, ESPELHO } from './ave'

/** O símbolo da app. */
export function Marca({ grande }: { grande?: boolean }) {
  return (
    <svg className={`simbolo ${grande ? 'grande' : ''}`} viewBox="0 0 64 64" aria-hidden="true">
      <rect width="64" height="64" rx="14" />
      <path d={AVE.corpo} /><path d={AVE.asa} /><path d={AVE.asa} transform={ESPELHO} />
    </svg>
  )
}
