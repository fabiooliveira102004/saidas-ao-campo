/** Uma ave de asas abertas, vista de cima. As asas são o telhado do salão, com o lanço de cima e os dois de baixo que saem de lado. */
export function Marca({ grande }: { grande?: boolean }) {
  return (
    <svg className={`simbolo ${grande ? 'grande' : ''}`} viewBox="0 0 64 64" aria-hidden="true">
      <rect width="64" height="64" rx="14" />
      <g transform="translate(2.56 2.38) scale(.92)">
        <path className="telhado" d="M32 11.6c-2.4 1.1-3.9 3-4.3 5.5l-12.9 8.7 3.5 5.5c4.4-1.6 9-2.3 13.7-2.3s9.3.7 13.7 2.3l3.5-5.5-12.9-8.7c-.4-2.5-1.9-4.4-4.3-5.5z" />
        <path className="cauda" d="M28.2 33.1c2.5-.4 5.1-.4 7.6 0-1.1 6.4-.1 12.9 3.5 19.8-3.3-2.2-5.8-4.9-7.3-8-1.5 3.1-4 5.8-7.3 8 3.6-6.9 4.6-13.4 3.5-19.8z" />
        <path className="asa" d="M12.2 29.5 2.9 42.8c4.1-2.8 8.3-4.9 12.6-6.6z" />
        <path className="asa direita" d="M51.8 29.5l9.3 13.3c-4.1-2.8-8.3-4.9-12.6-6.6z" />
      </g>
    </svg>
  )
}
