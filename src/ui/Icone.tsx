const TRACOS = {
  programa: 'M4 5h16v15H4zM4 10h16M9 10v10M9 15h11',
  dirigentes: 'M9 11a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7ZM2.500 20v-1a5 5 0 0 1 5-5h3a5 5 0 0 1 5 5v1M16 4.300a3.500 3.500 0 0 1 0 6.400M18 14.300a5 5 0 0 1 3.500 4.700v1',
  semana: 'M4 6h16v14H4zM8 3v5M16 3v5M8 12h2M14 12h2M8 16h2M14 16h2',
  folha: 'M6 3h8l5 5v13H6zM14 3v5h5M9 13h7M9 17h5',
  copias: 'M4 7.500 6 4h12l2 3.500V20H4zM4 8h16M12 11v6M9.300 14.500 12 17.200l2.700-2.700',
  esquerda: 'm14.500 5-7 7 7 7',
  direita: 'm9.500 5 7 7-7 7',
  baixo: 'm6 9 6 6 6-6',
  mais: 'M12 5v14M5 12h14',
  fechar: 'm6 6 12 12M18 6 6 18',
  editar: 'm4 20 1-4.500L16 4.500l3.500 3.500-11 11zM13.500 7l3.500 3.500',
  distribuir: 'M3 7h3.500c5 0 6 10 11 10H21M18 14l3 3-3 3M3 17h3.500c1.700 0 2.900-1.200 3.900-2.700M13.500 9.700c1-1.500 2.200-2.700 4-2.700H21M18 4l3 3-3 3',
  enviar: 'M12 15V3.500M7.500 8 12 3.500 16.500 8M5 13v7h14v-7',
  guardar: 'M12 4v11.500M7.500 11l4.500 4.500 4.500-4.500M5 20h14',
  copiar: 'M9 9h11v11H9zM5 15H4V4h11v1',
  certo: 'm5 12.500 4.500 4.500L19 7.500',
  aviso: 'M12 4 2.800 20h18.400zM12 10v4.500M12 17.200v.1',
  desfazer: 'M8 5 4 9l4 4M4 9h10a6 6 0 0 1 0 12h-3',
  refazer: 'm16 5 4 4-4 4M20 9H10a6 6 0 0 0 0 12h3',
  lixo: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13M10.500 11v5.500M13.500 11v5.500',
  pontos: 'M6 12h.01M12 12h.01M18 12h.01',
  imagem: 'M4 5h16v14H4zM4 16l4.500-4.500 4 4 2.500-2.500 5 5M15.500 9.500h.01',
  texto: 'M5 5h14v11h-8l-4 4v-4H5zM9 9h6M9 12h4',
  imprimir: 'M7 8V3.500h10V8M7 17H4V8h16v9h-3M7 14h10v6.500H7z',
  repor: 'M5 5v5h5M5.500 10A7.500 7.500 0 1 1 4.500 14',
} as const
export type NomeIcone = keyof typeof TRACOS
export function Icone({ n, t = 22 }: { n: NomeIcone; t?: number }) {
  return (
    <svg className="icone" width={t} height={t} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={n === 'pontos' ? 3 : 1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={TRACOS[n]} />
    </svg>
  )
}
