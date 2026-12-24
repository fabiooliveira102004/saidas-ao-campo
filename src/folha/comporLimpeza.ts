import type { Cor } from '../dados/cores'
import { PAPEL, type Composicao, type Elemento, type Medir } from './compor'

/* A folha da limpeza para o quadro. Diz que grupo limpa em cada semana e o que há para fazer. Só leva nomes de grupos. */

export interface LinhaLimpeza { quando: string; /** Vazio quando ainda não há grupo. */ grupo: string; cor?: Cor; /** Porque é que não se limpa. */ sem?: string }
export interface LimpezaNaFolha { titulo: string; congregacao?: string; meses: { t: string; linhas: LinhaLimpeza[] }[]; gerais: { quando: string; quem: string; nota?: string }[]; /** A de cada mês. */ manutencao?: { quando: string; quem: string; nota?: string }[]; fazer: string[] }

/** O tom escuro de cada cor, o mesmo do ecrã. */
const FORTE: Record<Cor, string> = { azul: '#1f5c9e', verde: '#17694a', laranja: '#a2420b', roxo: '#6a3ba8', turquesa: '#0b6470', rosa: '#a02468', amarelo: '#7a5200', indigo: '#3f47b5', vermelho: '#b0281f', cinza: '#485666' }
const TINTA = '#15212C', TINTA2 = '#506070', LINHA = '#DBE2E9', CLARO = '#EEF1F4'
const M = 46, TOPO = 82, LINHA_H = 19, TITULO_H = 21, ENTRE = 9

export function comporLimpeza(o: LimpezaNaFolha, medir: Medir): Composicao[] {
  const { w: W, h: H } = PAPEL.a4, L = W - M * 2, paginas: Composicao[] = []
  let els: Elemento[] = [], y = 0
  const ret = (x: number, yy: number, w: number, h: number, cor: string) => els.push({ t: 'ret', x, y: yy, w, h, cor })
  const escrever = (txt: string, x: number, base: number, tam: number, max: number, mais: { negrito?: boolean; cor?: string; direita?: boolean } = {}) => {
    const n = !!mais.negrito
    let largura = medir(txt, tam, n)
    if (largura > max) {
      tam = Math.max(tam * .8, (tam * max) / largura); largura = medir(txt, tam, n)
      while (largura > max && txt.length > 2) { txt = `${txt.replace(/…$/, '').slice(0, -1).trimEnd()}…`; largura = medir(txt, tam, n) }
    }
    if (txt) els.push({ t: 'texto', x: mais.direita ? x - largura : x, y: base, txt, tam, negrito: n, cor: mais.cor ?? TINTA, largura })
  }
  const pagina = () => {
    els = []; paginas.push({ largura: W, altura: H, elementos: els, zonas: [] })
    escrever(o.titulo, M, M + 17, 22, L * .62, { negrito: true })
    if (o.congregacao) escrever(o.congregacao, W - M, M + 16, 11, L * .36, { cor: TINTA2, direita: true })
    y = TOPO
  }
  const cabe = (h: number) => { if (y > TOPO && y + h > H - M) pagina() }
  const titulo = (t: string) => { ret(M, y, L, TITULO_H, CLARO); escrever(t, M + 10, y + 14.8, 11.5, L - 20, { negrito: true }); y += TITULO_H + 2 }
  const seccao = (t: string, linhas: number, f: (i: number) => void) => {
    // O título nunca fica sozinho no fundo de uma página. Se a secção não couber toda, continua na seguinte com o mesmo título.
    cabe(Math.min(TITULO_H + 2 + linhas * LINHA_H, H - M - TOPO)); titulo(t)
    for (let i = 0; i < linhas; i++) { if (y + LINHA_H > H - M) { pagina(); titulo(t) } f(i); y += LINHA_H }
    y += ENTRE
  }
  pagina()
  for (const m of o.meses) seccao(m.t, m.linhas.length, (i) => {
    const l = m.linhas[i], base = y + 13.4
    if (i) ret(M + 10, y - .2, L - 10, .5, LINHA)
    escrever(l.quando, M + 10, base, 11, L * .5)
    if (l.sem) escrever(l.sem, W - M - 6, base, 10.5, L * .44, { cor: TINTA2, direita: true })
    else { if (l.grupo) ret(M + L * .62, y + 5, 9, 9, FORTE[l.cor ?? 'cinza']); escrever(l.grupo || 'Por escolher', M + L * .62 + 16, base, 11.5, L * .36, { negrito: !!l.grupo, cor: l.grupo ? TINTA : TINTA2 }) }
  })
  for (const [t, l] of [['Manutenção do salão', o.manutencao ?? []], [o.gerais.length === 1 ? 'Limpeza geral' : 'Limpezas gerais', o.gerais]] as const) if (l.length) seccao(t, l.length, (i) => {
    const g = l[i]
    escrever(g.quando, M + 10, y + 13.4, 11, L * .5)
    escrever([g.quem, g.nota].filter(Boolean).join('. '), W - M - 6, y + 13.4, 11, L * .44, { negrito: true, direita: true })
  })
  const pares = Math.ceil(o.fazer.length / 2)
  if (pares) seccao('O que há para fazer', pares, (i) => {
    for (const lado of [0, 1]) {
      const t = o.fazer[i + lado * pares], x = M + 10 + lado * (L / 2)
      if (!t) continue
      ret(x, y + 5, 9, 9, TINTA2); ret(x + .9, y + 5.9, 7.2, 7.2, '#FFFFFF'); escrever(t, x + 16, y + 13.4, 11, L / 2 - 36)
    }
  })
  return paginas
}
