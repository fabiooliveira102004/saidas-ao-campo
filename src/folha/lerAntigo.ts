import { DIAS, diaSemana, diasNoMes, MESES, novoId, ordenar } from '../dados/calendario'
import { simples } from '../dados/nomes'
import type { Dia, Mes, Nome } from '../dados/tipos'

/** Um pedaço de texto do PDF. O y cresce para baixo. */
export interface Pedaco { txt: string; x: number; y: number; w: number }
export interface Lido { mes: Mes; nomes: string[]; duvidas: string[] }

const MESES_S = MESES.map(simples), DIAS_S = DIAS.map(simples)
/** Passa de maiúsculas a normal. As siglas, como JW, ficam como estão. */
const titulo = (t: string) => (t === t.toUpperCase() ? t.replace(/\p{L}+/gu, (p) => (/[AEIOUÀ-Ü]/.test(p) ? p[0] + p.slice(1).toLocaleLowerCase('pt') : p)) : t)
/** O dia da semana de uma linha, mesmo que diga também que é feriado. -1 se não for um dia. */
const diaDe = (txt: string) => { const t = simples(txt).replace(/\bferiado\b/, '').replace(/[\s-]+/g, ' ').trim(); return DIAS_S.findIndex((n) => t === n.replace('-', ' ') || t === n.replace('-feira', '')) }
/** O que ocupa o dia todo e faz com que não haja saída. */
const OCUPADO = /\b(assembleia|congresso|reuniao|visita|celebracao|comemoracao|memorial|escola|limpeza)\b/

/** Junta letras e palavras soltas da mesma casa. */
function juntarPedacos(p: Pedaco[]): Pedaco[] {
  const linhas: Pedaco[][] = []
  for (const x of p.filter((y) => y.txt.trim()).sort((a, b) => a.y - b.y)) {
    const l = linhas.find((z) => Math.abs(z[0].y - x.y) < 3)
    l ? l.push(x) : linhas.push([x])
  }
  return linhas.flatMap((l) => {
    const saida: Pedaco[] = []
    for (const x of l.sort((a, b) => a.x - b.x)) {
      const u = saida.at(-1)
      const vao = u ? x.x - (u.x + u.w) : 99
      if (u && vao < 9) { u.txt += (vao > 1.2 && !u.txt.endsWith(' ') ? ' ' : '') + x.txt; u.w = x.x + x.w - u.x } else saida.push({ ...x })
    }
    return saida.map((s) => ({ ...s, txt: s.txt.replace(/\s+/g, ' ').trim() }))
  })
}

const HORA = /^(\d{1,2})\s*(?:[:hH.]\s*(\d{2})|[hH])$/
const lerHora = (t: string) => { const m = t.match(HORA)!; return `${m[1].padStart(2, '0')}:${m[2] ?? '00'}` }

/** O mês que uma página anuncia no cimo, se anunciar algum. */
const mesDe = (p: Pedaco[]) => { const m = p.map((x) => simples(x.txt).match(new RegExp(`(${MESES_S.join('|')})\\s+(?:de\\s+)?(20\\d\\d)`))).find(Boolean); return m ? m[1] + m[2] : undefined }

/** Um ficheiro pode ter um mês em duas páginas, ou um mês em cada página. */
export function lerPaginas(paginas: { pedacos: Pedaco[]; alto: number }[]): Lido[] {
  const meses: { mes?: string; alto: number; pedacos: Pedaco[] }[] = []
  for (const { pedacos, alto } of paginas) {
    const mes = mesDe(juntarPedacos(pedacos).filter((x) => x.y < alto * 0.3)), u = meses.at(-1)
    if (!u || (mes && mes !== u.mes)) meses.push({ mes, alto, pedacos: [...pedacos] })
    else { u.pedacos.push(...pedacos.map((x) => ({ ...x, y: x.y + u.alto }))); u.alto += alto }
  }
  return meses.flatMap((m) => lerPrograma(m.pedacos) ?? [])
}

/** Lê um programa feito à mão no Excel ou no Word, com a tabela de sempre. Devolve undefined se não a reconhecer. */
export function lerPrograma(pedacos: Pedaco[]): Lido | undefined {
  const p = juntarPedacos(pedacos)
  let chave = '', yTitulo = 0
  for (const x of p) {
    const m = simples(x.txt).match(new RegExp(`(${MESES_S.join('|')})\\s+(?:de\\s+)?(20\\d\\d)`))
    if (m) { chave = `${m[2]}-${String(MESES_S.indexOf(m[1]) + 1).padStart(2, '0')}`; yTitulo = x.y; break }
  }
  if (!chave) return
  const cabecas = p.map((x) => ({ x, d: diaDe(x.txt) })).filter((c) => c.d >= 0 && c.x.y > yTitulo).sort((a, b) => a.x.y - b.x.y)
  const aoLado = (cab: Pedaco) => p.filter((x) => Math.abs(x.y - cab.y) <= 4 && x.x > cab.x + cab.w).sort((a, b) => a.x - b.x)
  // Os sítios que a folha usa. Servem para ver quando, a meio do dia, se passa a sair de outro.
  const sitios = [...new Set(cabecas.flatMap((c) => aoLado(c.x).map((l) => simples(l.txt))))].sort((a, b) => b.length - a.length)
  const sitioDe = (x: Pedaco) => { const t = simples(x.txt); return sitios.find((s) => t === s || t.startsWith(`${s} `)) }
  const margem = Math.max(0, ...p.filter((x) => HORA.test(x.txt) && x.y > yTitulo).map((h) => h.x + h.w))
  const centro = (x: Pedaco) => x.x + x.w / 2
  const dias: Dia[] = [], duvidas: string[] = [], nomes = new Set<string>()
  cabecas.forEach(({ x: cab, d }, i) => {
    const fim = cabecas[i + 1]?.x.y ?? Infinity
    const dentro = p.filter((x) => x.y > cab.y + 4 && x.y < fim - 4)
    const locais = aoLado(cab)
    const horas = dentro.filter((x) => HORA.test(x.txt)).sort((a, b) => a.y - b.y)
    const numero = dentro.find((x) => /^\d{1,2}$/.test(x.txt) && Number(x.txt) >= 1 && Number(x.txt) <= diasNoMes(chave))
    if (!numero) { duvidas.push(`Há uma linha de ${DIAS[d]} sem o dia escrito. Esse dia não entrou`); return }
    const data = `${chave}-${numero.txt.padStart(2, '0')}`
    if (diaSemana(data) !== d) duvidas.push(`O dia ${numero.txt} não é ${DIAS[d]}`)
    if (!horas.length) {
      const sem = [...locais, ...dentro].find((x) => /^(sem saida|nao ha saida|anulad)/.test(simples(x.txt)))
      const ocupado = [...locais, ...dentro].find((x) => x.x > margem && OCUPADO.test(simples(x.txt)))
      if (sem) dias.push({ id: novoId(), data, locais: [''], saidas: [], anulado: { motivo: sem.txt.replace(/^[^,.-]*[,.-]?\s*/, '') } })
      else if (ocupado) dias.push({ id: novoId(), data, locais: [''], saidas: [], anulado: { motivo: titulo(ocupado.txt) } })
      else duvidas.push(`Não percebi as horas do dia ${numero.txt}. Esse dia não entrou`)
      return
    }
    // No mesmo dia pode haver outra saída de outro sítio, com o sítio escrito numa linha só dele.
    const partes: { y: number; locais: { txt: string; x: Pedaco }[]; nota: string[]; horas: Pedaco[] }[] = [{ y: cab.y, locais: locais.map((x) => ({ txt: x.txt, x })), nota: [], horas: [] }]
    const linhasDeSitio = new Set<Pedaco>()
    for (const x of dentro.filter((y) => y.x > cab.x && sitioDe(y) && !horas.some((h) => Math.abs(h.y - y.y) <= 4)).sort((a, b) => a.y - b.y || a.x - b.x)) {
      const n = sitioDe(x)!.length, u = partes.at(-1)!, l = { txt: x.txt.slice(0, n), x }, resto = titulo(x.txt.slice(n).trim())
      linhasDeSitio.add(x)
      if (partes.length > 1 && Math.abs(u.y - x.y) <= 4) { u.locais.push(l); if (resto) u.nota.push(resto) } else partes.push({ y: x.y, locais: [l], nota: resto ? [resto] : [], horas: [] })
    }
    for (const h of horas) partes.filter((x) => x.y < h.y).at(-1)!.horas.push(h)
    const direita = Math.max(...horas.map((h) => h.x + h.w))
    const perto = horas.length > 1 ? Math.max(9, Math.min(20, Math.min(...horas.slice(1).map((h, j) => h.y - horas[j].y)) / 2)) : 14
    const marcaNota = dentro.find((x) => x.x < direita && simples(x.txt) === 'nota'), nota = marcaNota && dentro.filter((x) => x.x > direita && Math.abs(x.y - marcaNota.y) < 9).map((x) => x.txt).join(' ')
    const feitos = partes.filter((x) => x.horas.length).map((x) => ({
      ...x, casas: new Map<string, Pedaco[]>(),
      dia: {
        id: novoId(), data, locais: x.locais.length ? x.locais.map((l) => titulo(l.txt)) : [''],
        saidas: x.horas.map((h) => ({ id: novoId(), hora: lerHora(h.txt), nomes: (x.locais.length ? x.locais : [null]).map(() => ({})) })),
      } as Dia,
    }))
    const soltos: string[] = []
    for (const n of dentro.filter((x) => /\p{L}/u.test(x.txt) && !HORA.test(x.txt) && !linhasDeSitio.has(x) && x !== marcaNota && !(marcaNota && Math.abs(x.y - marcaNota.y) < 9)).sort((a, b) => a.y - b.y)) {
      const h = horas.reduce((a, b) => (Math.abs(b.y - n.y) < Math.abs(a.y - n.y) ? b : a))
      if (Math.abs(h.y - n.y) > perto) {
        // Uma faixa entre dois dias, como uma visita ou um congresso, fica na nota do dia de cima. Depois do último dia pode ser o rodapé.
        if (fim < Infinity || n.y - horas.at(-1)!.y < 45) soltos.push(titulo(n.txt)); else duvidas.push(`No fim da folha está escrito ${n.txt}. Isso não entrou`)
        continue
      }
      if (n.x <= direita) continue
      const f = feitos.find((x) => x.horas.includes(h))!, s = f.horas.indexOf(h)
      let c = 0
      f.locais.forEach((l, j) => { if (Math.abs(centro(l.x) - centro(n)) < Math.abs(centro(f.locais[c].x) - centro(n))) c = j })
      f.casas.set(`${s} ${c}`, [...(f.casas.get(`${s} ${c}`) ?? []), n])
    }
    feitos.forEach((f, k) => {
      // Um nome comprido pode vir partido em duas linhas dentro da mesma casa.
      for (const [casa, l] of f.casas) {
        const [s, c] = casa.split(' ').map(Number), t = l.sort((a, b) => a.y - b.y || a.x - b.x).map((x) => x.txt).join(' ')
        f.dia.saidas[s].nomes[c] = { t }
        nomes.add(t)
        if (l.length > 1) duvidas.push(`No dia ${numero.txt} havia mais do que uma linha no mesmo sítio. Vê se ${t} é uma só pessoa`)
      }
      const escrito = [...f.nota, ...(k === feitos.length - 1 ? [...(nota ? [nota] : []), ...soltos] : [])].join('. ')
      if (escrito) f.dia.nota = escrito
      dias.push(f.dia)
    })
  })
  if (!dias.length) return
  return { mes: { chave, dias: ordenar(dias) }, nomes: [...nomes].sort((a, b) => a.localeCompare(b, 'pt')), duvidas }
}

/** Troca os nomes lidos pelas pessoas escolhidas. */
export function ligarNomes(mes: Mes, mapa: Record<string, string>): Mes {
  const troca = (n: Nome): Nome => (n.t && mapa[n.t] ? { d: mapa[n.t] } : n)
  return { ...mes, dias: mes.dias.map((d) => ({ ...d, saidas: d.saidas.map((s) => ({ ...s, nomes: s.nomes.map(troca) })) })) }
}

/** Abre o PDF e tira o texto com as posições. O leitor é grande, por isso só vem quando é preciso. */
export async function textoDoPdf(bytes: Uint8Array): Promise<{ pedacos: Pedaco[]; alto: number }[]> {
  const pdfjs = await import('pdfjs-dist')
  const { default: url } = await import('pdfjs-dist/build/pdf.worker.min.mjs?url')
  pdfjs.GlobalWorkerOptions.workerSrc = url
  const tarefa = pdfjs.getDocument({ data: bytes, useSystemFonts: true })
  const doc = await tarefa.promise
  try { const r = []; for (let i = 1; i <= Math.min(doc.numPages, 24); i++) r.push(await pedacosDe(doc, i)); return r } finally { await tarefa.destroy() }
}

export async function pedacosDe(doc: { getPage(n: number): Promise<any> }, n = 1): Promise<{ pedacos: Pedaco[]; alto: number }> {
  const pagina = await doc.getPage(n)
  const alto = pagina.getViewport({ scale: 1 }).height
  const { items } = await pagina.getTextContent()
  return { alto, pedacos: items.filter((i: any) => typeof i.str === 'string').map((i: any) => ({ txt: i.str, x: i.transform[4], y: alto - i.transform[5], w: i.width })) }
}
