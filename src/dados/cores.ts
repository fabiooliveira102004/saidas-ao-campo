/** As cores dos cargos e dos grupos. Cada uma tem em estilo.css um tom vivo, um escuro para letras e um claro para fundos. */
export const CORES = ['azul', 'verde', 'laranja', 'roxo', 'turquesa', 'rosa', 'amarelo', 'indigo', 'vermelho', 'cinza'] as const
export type Cor = (typeof CORES)[number]
export const NOMES_CORES: Record<Cor, string> = { azul: 'Azul', verde: 'Verde', laranja: 'Laranja', roxo: 'Roxo', turquesa: 'Turquesa', rosa: 'Rosa', amarelo: 'Amarelo', indigo: 'Índigo', vermelho: 'Vermelho', cinza: 'Cinzento' }
/** Uma cor diferente para cada um, e a primeira outra vez quando se acabam. O cinzento fica para quem o escolher. */
export const corNumero = (n: number): Cor => CORES[Math.abs(n) % (CORES.length - 1)]
