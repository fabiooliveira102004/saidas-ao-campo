import fontkit from '@pdf-lib/fontkit'
import { PDFDocument, PDFHexString, PDFName, PDFString, PDFDict, LineCapStyle, rgb, type PDFFont } from 'pdf-lib'
import { lerFolha, lerMes } from '../dados/leitores'
import type { ConfigFolha, Mes } from '../dados/tipos'
import { NOME } from '../nome'
import type { Composicao } from './compor'

export interface Letras { normal: ArrayBuffer | Uint8Array; negrito: ArrayBuffer | Uint8Array }
/** O que vai escondido no PDF para ele poder voltar a ser editado. Só leva o que já se vê na folha. */
export interface DadosPdf { app: 'saidas-ao-campo'; versao: 1; mes: Mes; folha: ConfigFolha }

const CAMPO = PDFName.of('SaidasAoCampo')
const cor = (hex: string) => rgb(parseInt(hex.slice(1, 3), 16) / 255, parseInt(hex.slice(3, 5), 16) / 255, parseInt(hex.slice(5, 7), 16) / 255)

export async function gerarPdf(comp: Composicao | Composicao[], letras: Letras, titulo: string, dados?: DadosPdf): Promise<Uint8Array> {
  const pdf = await PDFDocument.create()
  pdf.registerFontkit(fontkit)
  const normal = await pdf.embedFont(letras.normal, { subset: true })
  const negrito = await pdf.embedFont(letras.negrito, { subset: true })
  for (const c of Array.isArray(comp) ? comp : [comp]) {
    const pagina = pdf.addPage([c.largura, c.altura])
    const H = c.altura
    for (const e of c.elementos) {
      if (e.t === 'ret') pagina.drawRectangle({ x: e.x, y: H - e.y - e.h, width: e.w, height: e.h, color: cor(e.cor) })
      else if (e.t === 'texto') {
        const font: PDFFont = e.negrito ? negrito : normal
        pagina.drawText(e.txt, { x: e.x, y: H - e.y, size: e.tam, font, color: cor(e.cor) })
      } else if (e.t === 'traco') {
        pagina.drawSvgPath(e.d, { x: e.x, y: H - e.y, scale: e.escala, borderColor: cor(e.cor), borderWidth: e.esp, borderLineCap: LineCapStyle.Round })
      } else {
        const bytes = Uint8Array.from(atob(e.src.split(',')[1]), (ch) => ch.charCodeAt(0))
        const img = e.src.startsWith('data:image/png') ? await pdf.embedPng(bytes) : await pdf.embedJpg(bytes)
        const k = Math.min(e.w / img.width, e.h / img.height)
        const w = img.width * k, h = img.height * k
        pagina.drawImage(img, { x: e.x + (e.w - w) / 2, y: H - e.y - e.h + (e.h - h) / 2, width: w, height: h })
      }
    }
  }
  pdf.setTitle(titulo, { showInWindowTitleBar: true })
  pdf.setLanguage('pt-PT')
  pdf.setProducer(NOME)
  pdf.setCreator(NOME)
  if (dados) {
    const info = pdf.context.lookup(pdf.context.trailerInfo.Info, PDFDict)
    info.set(CAMPO, PDFHexString.fromText(JSON.stringify(dados)))
  }
  return pdf.save()
}

/** Lê um PDF feito por esta app. Devolve undefined se o PDF for de outro lado. */
export async function lerPdf(bytes: ArrayBuffer | Uint8Array): Promise<{ mes: Mes; folha: ConfigFolha } | undefined> {
  const pdf = await PDFDocument.load(bytes, { updateMetadata: false })
  const ref = pdf.context.trailerInfo.Info
  const info = ref && pdf.context.lookup(ref)
  if (!(info instanceof PDFDict)) return undefined
  const v = info.lookup(CAMPO)
  if (!(v instanceof PDFHexString || v instanceof PDFString)) return undefined
  const d = JSON.parse(v.decodeText()) as DadosPdf
  if (d?.app !== 'saidas-ao-campo' || !/^\d{4}-\d{2}$/.test(d.mes?.chave ?? '')) return undefined
  return { mes: lerMes(d.mes.chave, d.mes), folha: lerFolha(d.folha) }
}
