import { versaoDe } from '../dados/publicar'
import { deIso, DIAS, feriado, maiuscula, nomeMes, numeroDia, diaSemana, ordenar, semRepetir, tituloMes } from '../dados/calendario'
import { linhaDoEvento, paraAFolha } from '../dados/eventos'
import { mapaDe } from '../dados/horario'
import { respostaDe } from '../dados/respostas'
import { mesComNomes, textoNome, usos, vazio } from '../dados/distribuir'
import { temWhatsApp } from '../dados/telefone'
import type { Estado } from '../dados/tipos'
import { compor, tituloFolha } from './compor'
import { comporReunioes, type OpcoesQuadro, type ReuniaoNaFolha } from './comporReunioes'
import { comporLimpeza, type LimpezaNaFolha } from './comporLimpeza'
import { bytesLetras, familia, medidor } from './letras'

export const nomeFicheiro = (chave: string, ext: string) => `Saídas ao campo - ${tituloMes(chave)}.${ext}`

export async function pdfDoMes(e: Estado, chave: string): Promise<File> {
  const { gerarPdf } = await import('./pdf')
  const mes = e.meses[chave]
  const comp = compor(mes, e.pessoas, e.folha, medidor(e.folha.letra), e.opcoes.feriado, e.eventos)
  const bytes = await gerarPdf(comp, await bytesLetras(e.folha.letra), tituloFolha(e.folha.titulo, chave), { app: 'saidas-ao-campo', versao: 1, mes: mesComNomes(mes, e), folha: e.folha })
  return new File([bytes as BlobPart], nomeFicheiro(chave, 'pdf'), { type: 'application/pdf' })
}

/** As páginas da folha das reuniões, para ver no ecrã e para o PDF. São as mesmas. */
export const paginasDoQuadro = (e: Estado, reunioes: ReuniaoNaFolha[], o: OpcoesQuadro) => comporReunioes(reunioes, e.pessoas, o, medidor('sans'))
export async function pdfDoQuadro(e: Estado, reunioes: ReuniaoNaFolha[], o: OpcoesQuadro, nome: string): Promise<File> {
  const { gerarPdf } = await import('./pdf')
  return new File([(await gerarPdf(paginasDoQuadro(e, reunioes, o), await bytesLetras('sans'), o.titulo)) as BlobPart], `${nome}.pdf`, { type: 'application/pdf' })
}

export const paginasDaLimpeza = (o: LimpezaNaFolha) => comporLimpeza(o, medidor('sans'))
export async function pdfDaLimpeza(o: LimpezaNaFolha): Promise<File> {
  const { gerarPdf } = await import('./pdf')
  return new File([(await gerarPdf(paginasDaLimpeza(o), await bytesLetras('sans'), o.titulo)) as BlobPart], `${o.titulo}.pdf`, { type: 'application/pdf' })
}

export async function excelDoMes(e: Estado, chave: string): Promise<File> {
  const { escreverExcel } = await import('./excel')
  return new File([escreverExcel(e.meses[chave], tituloFolha(e.folha.titulo, chave), e.pessoas, e.folha, e.opcoes.feriado, e.eventos) as BlobPart], nomeFicheiro(chave, 'xlsx'), { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
}

export async function imagemDoMes(e: Estado, chave: string): Promise<File> {
  const comp = compor(e.meses[chave], e.pessoas, e.folha, medidor(e.folha.letra), e.opcoes.feriado, e.eventos)
  const k = 2.5
  const tela = document.createElement('canvas')
  tela.width = Math.round(comp.largura * k)
  tela.height = Math.round(comp.altura * k)
  const c = tela.getContext('2d')!
  for (const el of comp.elementos) {
    c.setTransform(k, 0, 0, k, 0, 0)
    if (el.t === 'ret') { c.fillStyle = el.cor; c.fillRect(el.x, el.y, el.w, el.h) }
    else if (el.t === 'texto') { c.fillStyle = el.cor; c.font = `${el.negrito ? 700 : 400} ${el.tam}px ${familia(e.folha.letra)}`; c.fillText(el.txt, el.x, el.y) }
    else if (el.t === 'traco') {
      c.translate(el.x, el.y); c.scale(el.escala, el.escala)
      c.strokeStyle = el.cor; c.lineWidth = el.esp; c.lineCap = 'round'; c.stroke(new Path2D(el.d))
    } else {
      const img = new Image()
      img.src = el.src
      await img.decode()
      const f = Math.min(el.w / img.width, el.h / img.height)
      c.drawImage(img, el.x + (el.w - img.width * f) / 2, el.y + (el.h - img.height * f) / 2, img.width * f, img.height * f)
    }
  }
  const blob = await new Promise<Blob | null>((r) => tela.toBlob(r, 'image/png'))
  if (!blob) throw new Error('Não foi possível criar a imagem.')
  return new File([blob], nomeFicheiro(chave, 'png'), { type: 'image/png' })
}

/** Os sítios deste mês de que há mapa. */
export const mapasDoMes = (e: Estado, chave: string) => [...new Set(e.meses[chave].dias.filter((d) => !d.anulado).flatMap((d) => d.locais))].flatMap((nome) => { const mapa = mapaDe(e, nome); return mapa ? [{ nome, mapa }] : [] })

export function textoGrupo(e: Estado, chave: string, comMapas = false): string {
  const linhas = [`*Saídas ao campo, ${nomeMes(chave)} de ${chave.slice(0, 4)}*`], versao = versaoDe(e.meses[chave])
  if (versao) linhas.push(versao)
  for (const d of semRepetir(ordenar(e.meses[chave].dias))) {
    const dia = `*${maiuscula(DIAS[diaSemana(d.data)])}, ${numeroDia(d.data)}${feriado(d.data, e.opcoes.feriado) ? ', feriado' : ''}*`
    if (d.anulado) { linhas.push('', dia, ['Sem saída', d.anulado.motivo].filter(Boolean).join(', '), ...(d.nota?.trim() ? [d.nota.trim()] : [])); continue }
    linhas.push('', d.locais.length === 1 && d.locais[0] ? `${dia}, ${d.locais[0]}` : dia)
    for (const s of d.saidas)
      s.nomes.forEach((n, i) => linhas.push([s.hora, d.locais.length > 1 ? `${d.locais[i]},` : '', vazio(n) ? 'por atribuir' : textoNome(n, e.pessoas)].filter(Boolean).join(' ')))
    if (d.nota) linhas.push(d.nota)
  }
  // No texto os dias sem saída aparecem sempre, diga a folha o que disser.
  const eventos = paraAFolha(e.meses[chave], e.eventos, { mostrarEventos: true, mostrarAnulados: true })
  if (eventos.length) linhas.push('', `*Em ${nomeMes(chave)} há também*`, ...eventos.map(linhaDoEvento))
  if (comMapas) for (const { nome, mapa } of mapasDoMes(e, chave)) linhas.push('', `*${nome}*`, mapa)
  return linhas.join('\n')
}

export interface MensagemPessoa { id: string; nome: string; telefone?: string; vezes: number; texto: string; resposta: string }

export function mensagens(e: Estado, chave: string): MensagemPessoa[] {
  const mes = e.meses[chave]
  // O que se manda é o programa como foi entregue. Quem foi mesmo não é para dizer a ninguém.
  const mapa = usos({ [chave]: { ...mes, foram: undefined } })
  return e.pessoas.filter((d) => mapa.has(d.id)).map((d) => {
    const lista = mapa.get(d.id)!.sort((a, b) => a.data.localeCompare(b.data) || a.hora.localeCompare(b.hora))
    const linhas = lista.map((u) => {
      const local = mes.dias.find((x) => x.id === u.diaId)?.locais[u.indice]
      return `${maiuscula(DIAS[deIso(u.data).getDay()])}, dia ${numeroDia(u.data)}, às ${u.hora}${local ? `, ${local}` : ''}`
    })
    const intro = lista.length === 1 ? `Olá ${d.nome.split(' ')[0]}. Em ${nomeMes(chave)} diriges esta saída ao campo.` : `Olá ${d.nome.split(' ')[0]}. Em ${nomeMes(chave)} diriges estas ${lista.length} saídas ao campo.`
    // Só se fala de respostas quando alguém já as usa. Quem não tem conta recebe o recado e responde como sempre.
    const dela = lista.map((u) => respostaDe(e.respostas, { ...u, saida: u.saidaId }, d.id))
    const sim = dela.filter((r) => r?.pode).length, nao = dela.some((r) => r && !r.pode)
    const resposta = nao ? 'avisou que não pode' : sim === lista.length ? 'confirmou' : sim ? `confirmou ${sim}` : e.respostas.some((r) => r.mes === chave) ? 'sem resposta' : ''
    return { id: d.id, nome: d.nome, telefone: temWhatsApp(d.telefone) ? d.telefone : undefined, vezes: lista.length, resposta, texto: `${intro}\n\n${linhas.join('\n')}\n\nSe não puderes em algum dia, avisa-me. Obrigado.` }
  })
}

export function guardar(f: File | Blob, nome = (f as File).name) {
  const url = URL.createObjectURL(f)
  const a = document.createElement('a')
  a.href = url
  a.download = nome
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 60000)
}

export const podePartilharTexto = () => typeof navigator.share === 'function'
export async function partilharTexto(text: string) {
  try { await navigator.share({ text }) } catch (x) { if ((x as Error).name !== 'AbortError') throw x }
}
export const podePartilhar = (f: File) => !!navigator.canShare?.({ files: [f] })
