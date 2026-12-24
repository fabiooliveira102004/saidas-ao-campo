import { versaoDe } from '../dados/publicar'
import { DIAS, diaSemana, feriado, maiuscula, nomeMes, numeroDia, parteDoDia, partesMes, porSemanas, semRepetir } from '../dados/calendario'
import { clarear, letraSobre } from '../dados/cores'
import { textoNome, vazio } from '../dados/distribuir'
import { linhaDoEvento, paraAFolha } from '../dados/eventos'
import type { ConfigFolha, Dia, Evento, Parte, Pessoa, Mes } from '../dados/tipos'
import { soPorZoom } from '../dados/zoom'

/** Tudo em pontos (1/72 de polegada), com a origem no canto de cima à esquerda. */
export type Elemento =
  | { t: 'ret'; x: number; y: number; w: number; h: number; cor: string }
  | { t: 'texto'; x: number; y: number; txt: string; tam: number; negrito: boolean; cor: string; largura: number; chave?: string }
  | { t: 'traco'; x: number; y: number; escala: number; d: string; cor: string; esp: number }
  | { t: 'imagem'; x: number; y: number; w: number; h: number; src: string }

export interface Zona { x: number; y: number; w: number; h: number; diaId: string; saidaId?: string; indice?: number; vazia?: boolean }
export interface Composicao { largura: number; altura: number; elementos: Elemento[]; zonas: Zona[] }
export type Medir = (txt: string, tam: number, negrito: boolean) => number

export const PAPEL = { a4: { w: 595.28, h: 841.89 }, letter: { w: 612, h: 792 } }
export const ICONE_CONVERSA =
  'M9 10.2a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM3 20v-1.6A4.6 4.6 0 0 1 7.6 13.8h2.8A4.6 4.6 0 0 1 15 18.4V20M14.2 3.4H21V9h-3.2l-1.9 1.9V9h-1.7Z'

const TEXTO = '#000000'
const LARGURA_TABELA = 488.28
/** Os feriados vão a vermelho, como nos calendários. O amarelo é da manhã. */
const FUNDO_FERIADO = '#FCE1DE'
export const COR_FERIADO = '#B3261E'

/** O que dá a cor a uma saída. É de manhã, é de tarde ou é por Zoom, que tem a dela a qualquer hora. */
export type Tom = Parte | 'zoom'
export const tomDe = (hora: string, locais: string[]): Tom => (soPorZoom(locais) ? 'zoom' : parteDoDia(hora))
type Cores = Pick<ConfigFolha, 'corManha' | 'corTarde' | 'corZoom'>
/** As cores de uma saída. A hora leva o tom cheio e os nomes um mais claro. */
export function tomDaSaida(cfg: Cores & Pick<ConfigFolha, 'coresHora'>, hora: string, locais: string[]) {
  return cfg.coresHora ? coresDoTom(cfg, tomDe(hora, locais)) : undefined
}
export function coresDoTom(cfg: Cores, tom: Tom) {
  const forte = tom === 'zoom' ? cfg.corZoom : tom === 'manhas' ? cfg.corManha : cfg.corTarde
  return { forte, claro: clarear(forte, 0.68), letra: letraSobre(forte) }
}

export function tituloFolha(modelo: string, chave: string): string {
  const mes = nomeMes(chave)
  const ano = String(partesMes(chave).ano)
  return modelo
    .replace(/\{M[ÊE]S\}/g, mes.toLocaleUpperCase('pt'))
    .replace(/\{M[êe]s\}/g, maiuscula(mes))
    .replace(/\{m[êe]s\}/g, mes)
    .replace(/\{ano\}/gi, ano)
}

class Pincel {
  elementos: Elemento[] = []
  zonas: Zona[] = []
  constructor(private medir: Medir) {}

  ret(x: number, y: number, w: number, h: number, cor: string) {
    this.elementos.push({ t: 'ret', x, y, w, h, cor })
  }

  /** Escreve dentro de uma caixa. Se não couber encolhe até 65% e só depois corta com reticências. */
  caixa(txt: string, x: number, y: number, w: number, h: number, o: { tam: number; negrito?: boolean; cor?: string; alinhar?: 'centro' | 'esq' | 'dir'; chave?: string }) {
    if (!txt.trim()) return
    const negrito = !!o.negrito
    const folga = o.alinhar && o.alinhar !== 'centro' ? 0 : 8
    const max = Math.max(w - folga, 4)
    let tam = o.tam
    let largura = this.medir(txt, tam, negrito)
    if (largura > max) {
      tam = Math.max(o.tam * 0.65, (o.tam * max) / largura)
      largura = this.medir(txt, tam, negrito)
      while (largura > max && txt.length > 2) {
        txt = txt.replace(/…$/, '').slice(0, -1).trimEnd() + '…'
        largura = this.medir(txt, tam, negrito)
      }
    }
    const tx = o.alinhar === 'esq' ? x : o.alinhar === 'dir' ? x + w - largura : x + (w - largura) / 2
    this.elementos.push({ t: 'texto', x: tx, y: y + h / 2 + tam * 0.335, txt, tam, negrito, cor: o.cor ?? TEXTO, largura, chave: o.chave })
  }
}

interface Contexto { p: Pincel; cfg: ConfigFolha; pessoas: Pessoa[]; W: number; H: number; x0: number; chave: string; semanas: Dia[][]; /** O que há nesse mês, já escrito. */ eventos: string[]; cx: (t: string) => string; feriado: (d: Dia) => boolean }

function icone(c: Contexto, x: number, y: number, lado: number) {
  const { cfg, p } = c
  if (cfg.icone === 'proprio' && cfg.imagem) p.elementos.push({ t: 'imagem', x, y, w: lado, h: lado, src: cfg.imagem })
  else if (cfg.icone !== 'nenhum') {
    p.ret(x, y, lado, lado, cfg.cor)
    p.ret(x + 0.8, y + 0.8, lado - 1.6, lado - 1.6, '#F4F6F9')
    p.elementos.push({ t: 'traco', x: x + lado * 0.1, y: y + lado * 0.1, escala: (lado * 0.8) / 24, d: ICONE_CONVERSA, cor: cfg.cor, esp: 1.5 })
  }
}

const nomeDe = (c: Contexto, d: Dia, s: number, i: number) => {
  const n = d.saidas[s].nomes[i]
  return vazio(n) ? c.cfg.textoPorAtribuir : textoNome(n, c.pessoas, true)
}

function rodape(c: Contexto) {
  if (c.cfg.rodape.trim()) c.p.caixa(c.cfg.rodape, c.x0, c.H - 46, LARGURA_TABELA, 14, { tam: 10, cor: '#4A5560' })
}

const ALTURA_LEGENDA = 17
const LEGENDA: { v: Tom; t: string }[] = [{ v: 'manhas', t: 'Manhã' }, { v: 'tardes', t: 'Tarde' }, { v: 'zoom', t: 'Zoom' }]
const tonsDe = (c: Contexto) => {
  const ha = new Set(c.semanas.flat().flatMap((d) => (d.anulado ? [] : d.saidas.map((s) => tomDe(s.hora, d.locais)))))
  return c.cfg.coresHora ? LEGENDA.filter((x) => ha.has(x.v)) : []
}
const ALTURA_EVENTO = 14
const folgaLegenda = (c: Contexto) => (tonsDe(c).length ? ALTURA_LEGENDA : 0) + (c.eventos.length ? 8 + c.eventos.length * ALTURA_EVENTO : 0)
/** Diz qual é a cor da manhã, qual é a da tarde e qual é a do Zoom, logo por baixo da tabela, e depois os eventos do mês. */
function legenda(c: Contexto, y: number) {
  let x = c.x0
  for (const { v, t } of tonsDe(c)) {
    c.p.ret(x, y + 6, 18, 10, coresDoTom(c.cfg, v).forte)
    c.p.caixa(t, x + 23, y + 6, 50, 10, { tam: 9.5, cor: '#333F4A', alinhar: 'esq' })
    x += 72
  }
  let ye = y + (tonsDe(c).length ? ALTURA_LEGENDA : 0) + 8
  for (const t of c.eventos) {
    c.p.ret(c.x0, ye + 4.5, 5, 5, c.cfg.cor)
    c.p.caixa(t, c.x0 + 11, ye, LARGURA_TABELA - 11, ALTURA_EVENTO, { tam: 10.5, negrito: true, cor: '#26323C', alinhar: 'esq' })
    ye += ALTURA_EVENTO
  }
}

/** A folha de sempre, com as mesmas medidas do programa original. */
function classico(c: Contexto) {
  const { p, cfg, x0, H } = c
  const x1 = x0 + 62.1, x2 = x0 + 146.4, xf = x0 + LARGURA_TABELA
  const topo = 96
  const linhasTabela = 1 + Number(cfg.linhaVazia) + c.semanas.flat().reduce((n, d) => n + 1 + Math.max(1, d.anulado ? 1 : d.saidas.length) + Number(!!d.nota?.trim()), 0)
  const intervalos = c.semanas.length - 1
  const limite = H - topo - (cfg.rodape.trim() ? 56 : 40) - folgaLegenda(c)
  const total = linhasTabela * cfg.alturaLinha + intervalos * cfg.alturaLinha * 0.79
  const k = Math.min(1, limite / total)
  const h = cfg.alturaLinha * k, vao = h * 0.79, tam = cfg.tamanho * k, e = cfg.linhas
  const hor = (xa: number, xb: number, y: number) => p.ret(xa - e / 2, y - e / 2, xb - xa + e, e, TEXTO)
  const ver = (x: number, ya: number, yb: number) => p.ret(x - e / 2, ya - e / 2, e, yb - ya + e, TEXTO)

  icone(c, x0 + 5.5, 56, 25)
  const margem = cfg.icone === 'nenhum' ? 0 : 36
  p.caixa(tituloFolha(cfg.titulo, c.chave), x0 + margem, 56, LARGURA_TABELA - margem * 2 + 12, 26, { tam: 20, negrito: true, cor: cfg.cor })

  let y = topo
  hor(x0, xf, y)
  p.caixa(c.cx(cfg.cabDia), x0, y, x2 - x0, h, { tam: tam * 1.33, negrito: true, cor: cfg.cor })
  p.caixa(c.cx(cfg.cabLocal), x2, y, xf - x2, h, { tam: tam * 1.33, negrito: true, cor: cfg.cor })
  for (const x of [x0, x2, xf]) ver(x, y, y + h)
  y += h
  hor(x0, xf, y)
  if (cfg.linhaVazia) {
    for (const x of [x0, x1, x2, xf]) ver(x, y, y + h)
    y += h
    hor(x0, xf, y)
  }

  c.semanas.forEach((semana, iS) => {
    if (iS > 0) {
      if (cfg.faixas) p.ret(x0 - e / 2, y + e / 2, LARGURA_TABELA + e, vao - e, '#F2F2F2')
      y += vao
      hor(x0, xf, y)
    }
    for (const d of semana) {
      const inicio = y
      const n = d.anulado ? 1 : d.locais.length
      const col = (xf - x2) / n
      const xc = (i: number) => x2 + col * i, fer = c.feriado(d)
      const cheio = fer ? COR_FERIADO : cfg.cor, fundoDia = cfg.destacarDia ? cheio : fer ? FUNDO_FERIADO : undefined
      const letraDia = cfg.destacarDia ? letraSobre(cheio) : undefined
      if (fundoDia) p.ret(x0 + e / 2, y + e / 2, x2 - x0 - e, h - e, fundoDia)
      p.caixa(c.cx(DIAS[diaSemana(d.data)] + (fer ? ', feriado' : '')), x0, y, x2 - x0, h, { tam, negrito: true, cor: letraDia ?? (fer ? COR_FERIADO : cfg.cor) })
      if (d.anulado) p.caixa(c.cx('Sem saída'), x2, y, xf - x2, h, { tam, negrito: true, cor: '#5B6670' })
      else d.locais.forEach((l, i) => p.caixa(c.cx(l), xc(i), y, col, h, { tam, negrito: true, cor: cfg.cor }))
      y += h
      hor(x0, xf, y)
      const corpo = y
      if (d.anulado) {
        p.caixa(d.anulado.motivo, x2, y, xf - x2, h, { tam })
        y += h
      } else {
        d.saidas.forEach((s, j) => {
          const tom = tomDaSaida(cfg, s.hora, d.locais)
          if (tom) { p.ret(x1 + e / 2, y + e / 2, x2 - x1 - e, h - e, tom.forte); p.ret(x2 + e / 2, y + e / 2, xf - x2 - e, h - e, tom.claro) }
          if (j > 0) hor(x1, xf, y)
          p.caixa(s.hora, x1, y, x2 - x1, h, { tam, cor: tom?.letra })
          s.nomes.forEach((nm, i) => {
            p.caixa(nomeDe(c, d, j, i), xc(i), y, col, h, { tam, chave: `${s.id}-${i}` })
            p.zonas.push({ x: xc(i), y, w: col, h, diaId: d.id, saidaId: s.id, indice: i, vazia: vazio(nm) })
          })
          y += h
        })
        if (!d.saidas.length) y += h
      }
      // Em fundo cheio, o nome do dia e o número fazem um bloco só, sem o traço pelo meio.
      const sobe = cfg.destacarDia ? -e / 2 : e / 2
      if (fundoDia) p.ret(x0 + e / 2, corpo + sobe, x1 - x0 - e, y - corpo - e / 2 - sobe, fundoDia)
      p.caixa(String(numeroDia(d.data)), x0, corpo, x1 - x0, y - corpo, { tam: cfg.destacarDia ? Math.min(tam * 1.35, h * 0.95) : tam, negrito: true, cor: letraDia ?? (fer ? COR_FERIADO : cfg.corDia) })
      ver(x1, corpo, y)
      for (let i = 1; i < n; i++) ver(xc(i), inicio, y)
      if (d.nota?.trim()) {
        hor(x0, xf, y)
        p.caixa(d.nota, x0, y, LARGURA_TABELA, h, { tam: tam * 0.88, cor: '#333F4A' })
        y += h
      }
      hor(x0, xf, y)
      p.zonas.unshift({ x: x0, y: inicio, w: x2 - x0, h: y - inicio, diaId: d.id })
      for (const x of [x0, xf]) ver(x, inicio, y)
      ver(x2, inicio, d.nota?.trim() ? y - h : y)
    }
  })
  legenda(c, y)
}

/** Mais leve, sem grelha. Número grande à esquerda e os nomes em destaque. */
function semanasLimpas(c: Contexto) {
  const { p, cfg, x0, H } = c
  const xf = x0 + LARGURA_TABELA, topo = 112
  const alturaDia = (d: Dia) => 16 + (d.anulado ? 20 : 12 + d.saidas.length * 17) + (d.nota?.trim() ? 14 : 0)
  const total = c.semanas.flat().reduce((n, d) => n + alturaDia(d), 0) + (c.semanas.length - 1) * 14
  const k = Math.min(1.25, (H - topo - (cfg.rodape.trim() ? 58 : 40) - folgaLegenda(c)) / total)
  const fator = (cfg.tamanho / 12) * k
  const temIcone = cfg.icone !== 'nenhum'
  if (temIcone) icone(c, x0, 52, 34)
  p.caixa(tituloFolha(cfg.titulo, c.chave), x0 + (temIcone ? 46 : 0), 52, LARGURA_TABELA - (temIcone ? 46 : 0), 34, { tam: 22, negrito: true, cor: cfg.cor, alinhar: 'esq' })
  let y = topo
  c.semanas.forEach((semana, iS) => {
    if (iS > 0) y += 14 * k
    p.ret(x0, y, LARGURA_TABELA, 1.6, cfg.cor)
    semana.forEach((d, iD) => {
      const inicio = y, a = alturaDia(d) * k
      if (iD > 0) p.ret(x0, y, LARGURA_TABELA, 0.6, '#C9D2DC')
      const meio = a - (d.nota?.trim() ? 14 * k : 0)
      const fer = c.feriado(d), desce = fer ? 6.5 * k : 0
      const cheio = fer ? COR_FERIADO : cfg.cor
      if (cfg.destacarDia) p.ret(x0, y + 4 * k, 37, a - 8 * k, cheio)
      else if (fer) p.ret(x0 - 5, y + 2.2, 138, a - 3, FUNDO_FERIADO)
      p.caixa(String(numeroDia(d.data)), x0, y, cfg.destacarDia ? 37 : 40, cfg.destacarDia ? a : meio, { tam: (cfg.destacarDia ? 20 : 24) * k, negrito: true, cor: cfg.destacarDia ? letraSobre(cheio) : fer ? COR_FERIADO : cfg.corDia, alinhar: cfg.destacarDia ? 'centro' : 'esq' })
      p.caixa(c.cx(DIAS[diaSemana(d.data)]), x0 + 44, y - desce, 86, meio, { tam: 10.5 * fator, negrito: true, cor: fer ? COR_FERIADO : cfg.cor, alinhar: 'esq' })
      if (fer) p.caixa('Feriado', x0 + 44, y + desce, 86, meio, { tam: 9.5 * fator, cor: COR_FERIADO, alinhar: 'esq' })
      const xh = x0 + 144, xn = x0 + 198
      let yy = y + 8 * k
      if (d.anulado) p.caixa(['Sem saída', d.anulado.motivo].filter(Boolean).join(', '), xh, yy, xf - xh, 20 * k, { tam: 12 * fator, cor: '#5B6670', alinhar: 'esq' })
      else {
        const col = (xf - xn) / d.locais.length
        d.locais.forEach((l, i) => p.caixa(c.cx(l), xn + col * i, yy, col - 8, 12 * k, { tam: 8.5 * fator, negrito: true, cor: cfg.cor, alinhar: 'esq' }))
        yy += 12 * k
        d.saidas.forEach((s, j) => {
          const tom = tomDaSaida(cfg, s.hora, d.locais)
          if (tom) { p.ret(xh - 6, yy + 0.7 * k, 48, 15.6 * k, tom.forte); p.ret(xh + 42, yy + 0.7 * k, xf - xh - 42, 15.6 * k, tom.claro) }
          p.caixa(s.hora, tom ? xh - 6 : xh, yy, tom ? 48 : 50, 17 * k, { tam: 13 * fator, cor: tom?.letra ?? '#333F4A', alinhar: tom ? 'centro' : 'esq' })
          s.nomes.forEach((nm, i) => {
            p.caixa(nomeDe(c, d, j, i), xn + col * i, yy, col - 8, 17 * k, { tam: 13 * fator, alinhar: 'esq', chave: `${s.id}-${i}` })
            p.zonas.push({ x: xn + col * i - 4, y: yy, w: col - 4, h: 17 * k, diaId: d.id, saidaId: s.id, indice: i, vazia: vazio(nm) })
          })
          yy += 17 * k
        })
      }
      if (d.nota?.trim()) p.caixa(d.nota, xh, inicio + meio - 5 * k, xf - xh, 14 * k, { tam: 10 * fator, cor: '#4A5560', alinhar: 'esq' })
      y += a
      p.zonas.unshift({ x: x0, y: inicio, w: 140, h: a, diaId: d.id })
    })
  })
  legenda(c, y)
}

/** Uma linha por saída, letra tão grande quanto couber. Para o quadro de anúncios e para ler no telemóvel. */
function lista(c: Contexto) {
  const { p, cfg, x0, H } = c
  const topo = 104
  const NOTA = -2, linhas = c.semanas.map((s) => s.flatMap((d) => [...(d.anulado || !d.saidas.length ? [{ d, j: -1, i: 0 }] : d.saidas.flatMap((x, j) => x.nomes.map((_, i) => ({ d, j, i })))), ...(d.nota?.trim() ? [{ d, j: NOTA, i: 0 }] : [])]))
  const n = linhas.flat().length + 1
  const alt = Math.min(27, (H - topo - (cfg.rodape.trim() ? 56 : 38) - folgaLegenda(c)) / (n + (c.semanas.length - 1) * 0.35))
  const tam = Math.min((cfg.tamanho / 12) * 14.5, alt * 0.62)
  const cols = [0, 128, 186, 318, LARGURA_TABELA].map((v) => x0 + v)
  const temIcone = cfg.icone !== 'nenhum'
  if (temIcone) icone(c, x0, 50, 32)
  p.caixa(tituloFolha(cfg.titulo, c.chave), x0 + (temIcone ? 44 : 0), 50, LARGURA_TABELA - (temIcone ? 44 : 0), 32, { tam: 22, negrito: true, cor: cfg.cor, alinhar: 'esq' })
  let y = topo
  p.ret(x0, y, LARGURA_TABELA, alt, cfg.cor)
  ;['Dia', 'Hora', 'Local', 'Dirigente'].forEach((t, i) => p.caixa(c.cx(t), cols[i] + 8, y, cols[i + 1] - cols[i] - 10, alt, { tam: tam * 0.85, negrito: true, cor: '#FFFFFF', alinhar: 'esq' }))
  y += alt
  linhas.forEach((semana, iS) => {
    if (iS > 0) y += alt * 0.35
    const inicio = y
    if (iS % 2 === 0 && !cfg.coresHora) p.ret(x0, inicio, LARGURA_TABELA, semana.length * alt, '#F1F5FA')
    semana.forEach(({ d, j, i }, iL) => {
      const primeiro = iL === 0 || semana[iL - 1].d !== d
      const s = j >= 0 ? d.saidas[j] : undefined, tom = s && tomDaSaida(cfg, s.hora, d.locais)
      if (tom) { p.ret(cols[1], y, cols[2] - cols[1], alt, tom.forte); p.ret(cols[2], y, cols[4] - cols[2], alt, tom.claro) }
      if (primeiro) {
        const ds = DIAS[diaSemana(d.data)].replace('-feira', ''), fer = c.feriado(d), cheio = fer ? COR_FERIADO : cfg.cor
        const fundo = cfg.destacarDia ? cheio : fer ? FUNDO_FERIADO : undefined, letra = cfg.destacarDia ? letraSobre(cheio) : undefined
        if (fundo) p.ret(cols[0], y, cols[1] - cols[0], alt * semana.filter((x) => x.d === d).length, fundo)
        if (iL > 0) p.ret(x0, y - 0.6, LARGURA_TABELA, 1.2, cfg.destacarDia || cfg.coresHora ? '#FFFFFF' : '#B9C6D4')
        p.caixa(`${numeroDia(d.data)}`, cols[0] + 8, y, 26, alt, { tam, negrito: true, cor: letra ?? (fer ? COR_FERIADO : cfg.corDia), alinhar: 'esq' })
        p.caixa(c.cx(ds + (fer ? ', feriado' : '')), cols[0] + 36, y, 88, alt, { tam: tam * 0.85, negrito: true, cor: letra ?? (fer ? COR_FERIADO : cfg.cor), alinhar: 'esq' })
      }
      if (j === NOTA) p.caixa(d.nota!.trim(), cols[1] + 8, y, cols[4] - cols[1] - 12, alt, { tam: tam * 0.85, cor: '#4A5560', alinhar: 'esq' })
      else if (!s) {
        p.caixa(['Sem saída', d.anulado?.motivo].filter(Boolean).join(', '), cols[1] + 8, y, cols[4] - cols[1] - 12, alt, { tam, cor: '#5B6670', alinhar: 'esq' })
      } else {
        if (i === 0) p.caixa(s.hora, cols[1] + 8, y, 48, alt, { tam, cor: tom?.letra, alinhar: 'esq' })
        p.caixa(c.cx(d.locais[i] ?? ''), cols[2] + 8, y, cols[3] - cols[2] - 12, alt, { tam: tam * 0.85, cor: '#333F4A', alinhar: 'esq' })
        p.caixa(nomeDe(c, d, j, i), cols[3] + 8, y, cols[4] - cols[3] - 12, alt, { tam, negrito: true, alinhar: 'esq', chave: `${s.id}-${i}` })
        p.zonas.push({ x: cols[2], y, w: cols[4] - cols[2], h: alt, diaId: d.id, saidaId: s.id, indice: i, vazia: vazio(s.nomes[i]) })
      }
      p.zonas.unshift({ x: x0, y, w: cols[2] - x0, h: alt, diaId: d.id })
      y += alt
    })
  })
  legenda(c, y)
}

export function compor(mes: Mes, pessoas: Pessoa[], cfg: ConfigFolha, medir: Medir, /** O feriado do concelho, MM-DD. */ concelho?: string, eventos: Evento[] = []): Composicao {
  const { w: W, h: H } = PAPEL[cfg.papel]
  const p = new Pincel(medir)
  p.ret(0, 0, W, H, '#FFFFFF')
  const semanas = porSemanas(semRepetir(mes.dias.filter((d) => cfg.mostrarAnulados || !d.anulado)))
  const c: Contexto = {
    p, cfg, pessoas, W, H, x0: (W - LARGURA_TABELA) / 2, chave: mes.chave, semanas, eventos: paraAFolha(mes, eventos, cfg).map(linhaDoEvento).slice(0, 6),
    feriado: (d) => cfg.destacarFeriados && !!feriado(d.data, concelho),
    cx: (t) => (cfg.maiusculas ? t.toLocaleUpperCase('pt') : maiuscula(t)),
  }
  if (cfg.modelo === 'semanas') semanasLimpas(c)
  else if (cfg.modelo === 'lista') lista(c)
  else classico(c)
  rodape(c)
  const versao = versaoDe(mes)
  if (versao) p.caixa(versao, c.x0, H - 30, LARGURA_TABELA, 12, { tam: 9, cor: '#4A5560' })
  return { largura: W, altura: H, elementos: p.elementos, zonas: p.zonas }
}

