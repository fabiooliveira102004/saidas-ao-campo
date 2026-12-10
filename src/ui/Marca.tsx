/** A folha a desenhar-se. As linhas aparecem primeiro e o visto no fim. */
export function Marca({ grande }: { grande?: boolean }) {
  return (
    <svg className={`simbolo ${grande ? 'grande' : ''}`} viewBox="0 0 64 64" aria-hidden="true">
      <rect width="64" height="64" rx="14" />
      <path pathLength="1" d="M17 16h30v32H17z" /><path pathLength="1" d="M17 25h30" /><path pathLength="1" d="M28 25v23" /><path pathLength="1" d="M28 33h19" /><path pathLength="1" d="m33 41 3.500 3.500L43 37.500" />
    </svg>
  )
}
