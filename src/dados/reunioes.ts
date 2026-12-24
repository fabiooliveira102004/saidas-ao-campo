import { deIso, DIAS, inicioSemana, MESES, novoId, somarDias } from './calendario'
import { textoNome, vazio } from './distribuir'
import { eventoNaReuniao, reunioesEm } from './horario'
import { papelDe, SECCOES, type Seccao } from './papeis'
import type { Aceite, Designacao, Encontro, Estado, Nome, Reuniao, TipoReuniao } from './tipos'

/*
 * O programa das reuniões. Cada semana tem uma reunião do meio e uma do fim, e o dia e a hora vêm do horário da
 * congregação. Aqui está o que cada uma tem. Quem faz cada parte escolhe-se em designar.ts.
 */

export const idEncontro = (semana: string, tipo: TipoReuniao) => `${semana}-${tipo}`
export const encontroDe = (e: Pick<Estado, 'encontros'>, semana: string, tipo: TipoReuniao) => e.encontros.find((x) => x.id === idEncontro(semana, tipo))

export interface Quando extends Pick<Reuniao, 'hora' | 'local'> { data: string }
/** Em que dia calha esta reunião nesta semana. Vazio quando não há, por exemplo na semana de um congresso. */
export function quandoReune(e: Pick<Estado, 'reunioes' | 'eventos'>, semana: string, tipo: TipoReuniao): Quando | undefined {
  for (let i = 0; i < 7; i++) {
    const data = somarDias(semana, i), r = reunioesEm(e, data).find((x) => x.tipo === tipo)
    if (r) return { data, hora: r.hora, local: r.local }
  }
  return undefined
}
/** Porque é que nesta semana não há. */
export const porqueNaoReune = (e: Pick<Estado, 'eventos'>, semana: string, tipo: TipoReuniao) => { const v = eventoNaReuniao(e, tipo, somarDias(semana, 3)); return v?.reunioes?.[tipo] === 'nao' ? v.nome : undefined }
/** O dia de uma reunião já feita ou por fazer. Conta o que foi publicado, e só depois o horário. */
export const dataDe = (e: Pick<Estado, 'reunioes' | 'eventos'>, x: Encontro) => x.publicado?.data ?? quandoReune(e, x.semana, x.tipo)?.data ?? somarDias(x.semana, x.tipo === 'meio' ? 2 : 6)

export const dizerSemana = (semana: string) => {
  const a = deIso(semana), b = deIso(somarDias(semana, 6)), mesmo = a.getMonth() === b.getMonth()
  return `${a.getDate()}${mesmo ? '' : ` de ${MESES[a.getMonth()]}`} a ${b.getDate()} de ${MESES[b.getMonth()]}`
}
/** A semana de que se trata quando se abre. Ao domingo à tarde já interessa a que vem, mas até lá é esta. */
export const semanaDe = (iso: string) => inicioSemana(iso)

const parte = (papel: string, mais: Partial<Designacao> = {}): Designacao => {
  const p = papelDe(papel)
  return { id: novoId(), papel, ...(p.minutos && { minutos: p.minutos }), quem: {}, ...(p.par && { com: {} }), ...mais }
}
const EQUIPA = ['audio', 'video', 'palco', 'microfone', 'microfone']
const PARTES: Record<TipoReuniao, () => Designacao[]> = {
  meio: () => [
    parte('presidente-meio'), parte('oracao-inicial'), parte('tesouros'), parte('perolas'), parte('leitura'),
    parte('demonstracao', { titulo: 'Iniciar conversas', minutos: 3 }), parte('demonstracao', { titulo: 'Cultivar o interesse', minutos: 4 }), parte('demonstracao', { titulo: 'Explicar as suas crenças', minutos: 5 }),
    parte('vida'), parte('estudo'), parte('oracao-final'),
  ],
  fim: () => [parte('presidente-fim'), parte('oracao-inicial'), parte('discurso-publico'), parte('sentinela'), parte('oracao-final')],
}
/** Uma parte só com o lugar, sem o que era daquela semana. Os postos da equipa ficam. */
const soLugar = (d: Designacao): Designacao => ({ ...parte(d.papel), ...(d.onde && { onde: d.onde }), ...(!d.com && { com: undefined }) })
const semVazias = (d: Designacao): Designacao => { if (!d.com) delete d.com; return d }

/** As partes de uma reunião nova. A equipa é a da última vez, porque cada congregação tem os seus postos. */
export function encontroNovo(e: Pick<Estado, 'encontros'>, semana: string, tipo: TipoReuniao): Encontro {
  const antes = e.encontros.filter((x) => x.semana <= semana && x.partes.some((p) => papelDe(p.papel).equipa)).sort((a, b) => b.semana.localeCompare(a.semana) || Number(b.tipo === tipo) - Number(a.tipo === tipo))[0]
  const equipa = antes ? antes.partes.filter((p) => papelDe(p.papel).equipa).map(soLugar) : [...EQUIPA.map((p) => parte(p)), parte('indicador', { onde: 'Entrada' }), parte('indicador', { onde: 'Auditório' })]
  return { id: idEncontro(semana, tipo), semana, tipo, canticos: [], partes: [...PARTES[tipo](), ...equipa].map(semVazias) }
}

export const tituloDaParte = (d: Designacao) => d.titulo ?? papelDe(d.papel).t
/** O nome de cada lado de uma parte, para a pessoa saber ao que vai. */
export const dizerLado = (d: Designacao, lado: number) => (lado === 1 ? `${papelDe(d.papel).par ?? 'Ajudante'}, ${tituloDaParte(d)}` : [tituloDaParte(d), d.onde].filter(Boolean).join(', '))

/** As partes pela ordem em que acontecem, arrumadas por secção. As da equipa ficam no fim. */
export function porSeccao(x: Encontro): { v: Seccao; t: string; partes: Designacao[] }[] {
  return SECCOES.map((s) => ({ ...s, partes: x.partes.filter((p) => papelDe(p.papel).seccao === s.v) })).filter((s) => s.partes.length)
}
/** Onde entra uma parte nova, para ficar a seguir às da mesma secção. */
export function juntarParte(x: Encontro, papel: string, mais: Partial<Designacao> = {}): Designacao {
  const nova = semVazias(parte(papel, mais)), ordem = (p: string) => SECCOES.findIndex((s) => s.v === papelDe(p).seccao)
  let i = x.partes.length
  while (i > 0 && ordem(x.partes[i - 1].papel) > ordem(papel)) i--
  x.partes.splice(i, 0, nova)
  return nova
}

export interface Posto { parte: Designacao; lado: 0 | 1; nome: Nome }
/** Todos os lugares onde vai um nome. */
export const postosDe = (x: Encontro): Posto[] => x.partes.flatMap((p) => [{ parte: p, lado: 0 as const, nome: p.quem }, ...(p.com ? [{ parte: p, lado: 1 as const, nome: p.com }] : [])])
export const nomeEm = (p: Designacao, lado: number): Nome => (lado === 1 ? (p.com ?? {}) : p.quem)
export const porNome = (p: Designacao, lado: number, n: Nome) => { if (lado === 1) p.com = n; else p.quem = n }

export type Estado3 = 'aceitou' | 'recusou' | 'espera'
/** O que a pessoa que lá está respondeu. Se o dia mudou depois, a resposta já não vale. */
export function respostaEm(aceites: Aceite[], x: Encontro, parteId: string, lado: number, pessoa: string | undefined): Estado3 | undefined {
  if (!x.publicado || !pessoa) return undefined
  const a = aceites.find((r) => r.encontro === x.id && r.parte === parteId && r.lado === lado && r.pessoa === pessoa && (!r.data || r.data === x.publicado!.data))
  return a ? (a.pode ? 'aceitou' : 'recusou') : 'espera'
}
export interface Recusa { aceite: Aceite; parte: Designacao; lado: 0 | 1; /** Quem ficou no lugar. */ entrou: Nome }
/** Quem disse que não podia, e quem entrou. Só enquanto o lugar não voltar a ser da mesma pessoa. */
export const recusasDe = (aceites: Aceite[], x: Encontro): Recusa[] => aceites.filter((a) => a.encontro === x.id && !a.pode && (!a.data || a.data === x.publicado?.data)).flatMap((aceite) => {
  const p = x.partes.find((y) => y.id === aceite.parte), lado = aceite.lado as 0 | 1
  return p ? [{ aceite, parte: p, lado, entrou: nomeEm(p, lado) }] : []
})
export interface Contas { lugares: number; vazios: number; aceites: number; recusados: number; espera: number }
export function contasDe(e: Pick<Estado, 'aceites'>, x: Encontro): Contas {
  const c: Contas = { lugares: 0, vazios: 0, aceites: 0, recusados: 0, espera: 0 }
  for (const { parte: p, lado, nome } of postosDe(x)) {
    c.lugares++
    if (vazio(nome)) { c.vazios++; continue }
    const r = respostaEm(e.aceites, x, p.id, lado, nome.d)
    if (r === 'aceitou') c.aceites++; else if (r === 'recusou') c.recusados++; else if (r === 'espera') c.espera++
  }
  return c
}

export interface PorTratar { semana: string; tipo: TipoReuniao; texto: string; ajuda: string; mau?: boolean }
/** O que falta nas próximas reuniões, para o Início de quem as faz. Só começa quando a congregação já usa isto. */
export function reunioesPorTratar(e: Estado, hoje: string): PorTratar[] {
  if (!e.encontros.length) return []
  const esta = semanaDe(hoje), l: PorTratar[] = [], curto = (id?: string) => textoNome({ d: id }, e.pessoas)
  for (const semana of [esta, somarDias(esta, 7)]) for (const tipo of ['meio', 'fim'] as const) {
    const x = encontroDe(e, semana, tipo), q = x?.publicado ?? quandoReune(e, semana, tipo)
    if (!q || q.data < hoje) continue
    const nome = `Reunião de ${DIAS[deIso(q.data).getDay()].toLocaleLowerCase('pt')}, dia ${deIso(q.data).getDate()}`, c = x && contasDe(e, x), perto = q.data <= somarDias(hoje, 3)
    // Quem entrou no lugar de outro e ainda não respondeu. Sai daqui quando responder.
    const novas = x?.publicado ? recusasDe(e.aceites, x).filter((r) => r.entrou.d && respostaEm(e.aceites, x, r.parte.id, r.lado, r.entrou.d) === 'espera') : []
    if (!x) { if (q.data <= somarDias(hoje, 9)) l.push({ semana, tipo, texto: nome, ajuda: 'Ainda não está feita', mau: perto }); continue }
    if (c!.vazios) l.push({ semana, tipo, texto: nome, ajuda: `${c!.vazios === 1 ? 'Falta 1 nome' : `Faltam ${c!.vazios} nomes`}${x.publicado ? ', porque alguém não pode' : ''}`, mau: !!x.publicado || perto })
    else if (!x.publicado) l.push({ semana, tipo, texto: nome, ajuda: 'Está pronta. Falta publicar', mau: perto })
    else if (c!.recusados) l.push({ semana, tipo, texto: nome, ajuda: 'Há quem não possa', mau: true })
    else if (novas.length) l.push({ semana, tipo, texto: nome, ajuda: novas.length === 1 ? `${curto(novas[0].aceite.pessoa)} não pode. Entrou ${curto(novas[0].entrou.d)}, falta avisar` : `Entraram ${novas.length} pessoas no lugar de quem não pode, falta avisar` })
    else if (c!.espera && perto) l.push({ semana, tipo, texto: nome, ajuda: c!.espera === 1 ? 'Falta 1 resposta' : `Faltam ${c!.espera} respostas` })
  }
  return l
}
