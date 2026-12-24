import { maiuscula } from '../dados/calendario'
import { textoNome, vazio } from '../dados/distribuir'
import { papelDe, type Seccao } from '../dados/papeis'
import { diaDaReuniao } from '../dados/recados'
import { CANTICOS, canticoEm, linhasDe, tituloDaParte } from '../dados/reunioes'
import type { Designacao, Encontro, Pessoa } from '../dados/tipos'
import { PAPEL, type Composicao, type Elemento, type Medir } from './compor'

/*
 * A folha das reuniões para o quadro de anúncios. Leva só o programa e os nomes. Telefones, respostas e quem não pôde ficam
 * de fora, porque a folha está à vista de quem entra.
 */

export interface ReuniaoNaFolha { x: Encontro; data: string; hora: string; local: string; /** O grupo que limpa o salão. */ limpeza?: string; /** Quando é a manutenção, se for nesta semana. */ manutencao?: string }
export interface OpcoesQuadro { titulo: string; congregacao?: string; /** O som, os microfones e os indicadores. */ equipa: boolean }

/** As mesmas cores do ecrã. O fundo claro gasta pouca tinta. */
const TOM: Partial<Record<Seccao, { forte: string; claro: string }>> = {
  tesouros: { forte: '#2F6F7B', claro: '#E4F0F2' }, ministerio: { forte: '#8D6200', claro: '#FBF0D9' }, vida: { forte: '#A82A17', claro: '#FBE8E4' },
  publico: { forte: '#1F5C9E', claro: '#E6EFF8' }, sentinela: { forte: '#5C3F8F', claro: '#EFEAF7' }, equipa: { forte: '#3D4B58', claro: '#EEF1F4' },
}
const TINTA = '#15212C', TINTA2 = '#506070', LINHA = '#DBE2E9', FUNDO_DIA = '#15212C'
const M = 40, LINHA_H = 16.5, SECCAO_H = 17, DIA_H = 25, ENTRE = 20, TOPO = 74

export function comporReunioes(reunioes: ReuniaoNaFolha[], pessoas: Pessoa[], o: OpcoesQuadro, medir: Medir): Composicao[] {
  const { w: W, h: H } = PAPEL.a4, L = W - M * 2, paginas: Composicao[] = []
  let els: Elemento[] = [], y = 0
  const ret = (x: number, yy: number, w: number, h: number, cor: string) => els.push({ t: 'ret', x, y: yy, w, h, cor })
  /** Escreve numa linha. Se não couber encolhe um pouco e só depois corta. Devolve a largura que ocupou. */
  const escrever = (txt: string, x: number, base: number, tam: number, max: number, mais: { negrito?: boolean; cor?: string; direita?: boolean } = {}) => {
    const n = !!mais.negrito
    let largura = medir(txt, tam, n)
    if (largura > max) {
      tam = Math.max(tam * .8, (tam * max) / largura); largura = medir(txt, tam, n)
      while (largura > max && txt.length > 2) { txt = `${txt.replace(/…$/, '').slice(0, -1).trimEnd()}…`; largura = medir(txt, tam, n) }
    }
    if (txt) els.push({ t: 'texto', x: mais.direita ? x - largura : x, y: base, txt, tam, negrito: n, cor: mais.cor ?? TINTA, largura })
    return largura
  }
  const pagina = () => {
    els = []; paginas.push({ largura: W, altura: H, elementos: els, zonas: [] })
    escrever(o.titulo, M, M + 15, 19, L * .62, { negrito: true })
    if (o.congregacao) escrever(o.congregacao, W - M, M + 14, 11, L * .36, { cor: TINTA2, direita: true })
    y = TOPO
  }
  const nome = (p: Designacao) => {
    const um = vazio(p.quem) ? '' : textoNome(p.quem, pessoas), dois = p.com && !vazio(p.com) ? textoNome(p.com, pessoas) : ''
    return [um, dois].filter(Boolean).join(papelDe(p.papel).par === 'Leitor' ? ', leitor ' : ' e ')
  }
  const altura = (r: ReuniaoNaFolha) => DIA_H + 5 + linhas(r).reduce((s, x) => s + (x.t ? SECCAO_H + 2 : 0) + (x.v === 'equipa' ? Math.ceil(equipaDe(r, x.linhas.flatMap((l) => l.parte ?? [])).length / 2) : x.linhas.length) * LINHA_H + 3, 0)
  const linhas = (r: ReuniaoNaFolha) => linhasDe(r.x).filter((s) => o.equipa || s.v !== 'equipa')
  /** O posto e quem lá fica. Dois microfones são uma linha só. */
  const equipaDe = (r: ReuniaoNaFolha, l: Designacao[]) => {
    const g = new Map<string, string[]>()
    for (const p of l) { const t = p.onde ? `${tituloDaParte(p)}, ${p.onde}` : tituloDaParte(p); g.set(t, [...(g.get(t) ?? []), nome(p)].filter(Boolean)) }
    if (r.limpeza) g.set('Limpeza', [r.limpeza])
    if (r.manutencao) g.set('Manutenção', [r.manutencao])
    return [...g]
  }
  const desenhar = (r: ReuniaoNaFolha) => {
    ret(M, y, L, DIA_H, FUNDO_DIA)
    const leitura = r.x.leitura ? medir(r.x.leitura, 10.5, false) + 12 : 0
    escrever([maiuscula(diaDaReuniao(r.data)), r.hora && `às ${r.hora}`, r.local].filter(Boolean).join(', '), M + 9, y + 17, 12.5, L - 18 - leitura, { negrito: true, cor: '#FFFFFF' })
    if (r.x.leitura) escrever(r.x.leitura, W - M - 9, y + 16.5, 10.5, L * .4, { cor: '#FFFFFF', direita: true })
    y += DIA_H + 5
    let n = 0
    for (const s of linhas(r)) {
      const tom = TOM[s.v]
      if (s.t) { ret(M, y, L, SECCAO_H, tom?.claro ?? '#EEF1F4'); ret(M, y, 3.5, SECCAO_H, tom?.forte ?? TINTA2); escrever(s.t, M + 10, y + 12.2, 10, L - 20, { negrito: true, cor: tom?.forte ?? TINTA }); y += SECCAO_H + 2 }
      if (s.v === 'equipa') {
        const l = equipaDe(r, s.linhas.flatMap((z) => z.parte ?? [])), meio = L / 2
        l.forEach(([posto, quem], i) => {
          const x = M + 10 + (i % 2) * meio, base = y + Math.floor(i / 2) * LINHA_H + 11.5, w = escrever(posto, x, base, 9.5, meio * .42, { cor: TINTA2 })
          escrever(quem.join(' e '), x + Math.max(w + 8, 92), base, 10, meio - Math.max(w + 8, 92) - 14, { negrito: true })
        })
        y += Math.ceil(l.length / 2) * LINHA_H + 3
        continue
      }
      s.linhas.forEach(({ parte: p, cantico }, i) => {
        const base = y + 11.8
        if (i) ret(M + 10, y - .2, L - 10, .5, LINHA)
        if (p === undefined) escrever(`${CANTICOS[r.x.tipo][cantico!].t}, ${canticoEm(r.x, cantico!)}`, M + 10, base, 9.8, L - 20, { cor: TINTA2 })
        else {
          const conta = r.x.tipo === 'meio' && ['tesouros', 'ministerio', 'vida'].includes(s.v) ? `${++n}. ` : '', quem = nome(p)
          const lado = escrever(quem || 'Por escolher', W - M - 4, base, 10.5, L * .48, { negrito: !!quem, cor: quem ? TINTA : TINTA2, direita: true })
          const min = p.minutos ? `${p.minutos} min` : '', cabe = L - 14 - lado - 14 - (min ? medir(min, 8.8, false) + 7 : 0)
          const w = escrever(`${conta}${tituloDaParte(p)}`, M + 10, base, 10.2, cabe)
          if (min) escrever(min, M + 10 + w + 7, base, 8.8, 60, { cor: TINTA2 })
        }
        y += LINHA_H
      })
      y += 3
    }
    y += ENTRE
  }
  // As duas reuniões da mesma semana ficam na mesma página sempre que lá cabem.
  const semanas = [...new Set(reunioes.map((r) => r.x.semana))].map((s) => reunioes.filter((r) => r.x.semana === s).sort((a, b) => a.data.localeCompare(b.data)))
  const resta = () => H - M - y
  pagina()
  for (const s of semanas) {
    const toda = s.reduce((t, r) => t + altura(r) + ENTRE, -ENTRE)
    if (y > TOPO && toda > resta() && toda <= H - M - TOPO) pagina()
    for (const r of s) { if (y > TOPO && altura(r) > resta()) pagina(); desenhar(r) }
  }
  return paginas
}
