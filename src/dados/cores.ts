/** As cores dos cargos e dos grupos. Cada uma tem em estilo.css um tom vivo, um escuro para letras e um claro para fundos. */
export const CORES = ['azul', 'verde', 'laranja', 'roxo', 'turquesa', 'rosa', 'amarelo', 'indigo', 'vermelho', 'cinza'] as const
export type Cor = (typeof CORES)[number]
export const NOMES_CORES: Record<Cor, string> = { azul: 'Azul', verde: 'Verde', laranja: 'Laranja', roxo: 'Roxo', turquesa: 'Turquesa', rosa: 'Rosa', amarelo: 'Amarelo', indigo: 'Índigo', vermelho: 'Vermelho', cinza: 'Cinzento' }
/** Uma cor diferente para cada um, e a primeira outra vez quando se acabam. O cinzento fica para quem o escolher. */
export const corNumero = (n: number): Cor => CORES[Math.abs(n) % (CORES.length - 1)]

const partes = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
/** A mesma cor com branco misturado. Com 0 fica igual e com 1 fica branca. */
export const clarear = (hex: string, k: number) => '#' + partes(hex).map((v) => Math.round(v + (255 - v) * k).toString(16).padStart(2, '0')).join('').toUpperCase()
/** Letra preta ou branca, a que se ler melhor em cima desta cor. */
export function letraSobre(hex: string): string {
  const [r, g, b] = partes(hex).map((v) => { const x = v / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4 })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.18 ? '#000000' : '#FFFFFF'
}
