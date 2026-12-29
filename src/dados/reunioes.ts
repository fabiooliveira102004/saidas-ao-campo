import { deIso, DIAS, idDe, inicioSemana, MESES, novoId, somarDias } from './calendario'
import { textoNome, vazio } from './distribuir'
import { eventoNaReuniao, reunioesEm } from './horario'
import { papelDe, SECCOES, type Seccao } from './papeis'
import type { Aceite, Designacao, Discurso, Encontro, Estado, Indicador, Nome, Orador, Reuniao, TipoReuniao } from './tipos'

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
/** As partes que nascem com a reunião têm sempre o mesmo número, seja em que aparelho for. A segunda do mesmo género tem outro. */
const comNumeros = (x: Encontro) => { const n = new Map<string, number>(); for (const p of x.partes) { const i = n.get(p.papel) ?? 0; n.set(p.papel, i + 1); p.id = idDe([x.id, p.papel, i].join('|')) } }
const semVazias = (d: Designacao): Designacao => { if (!d.com) delete d.com; return d }

export const DISCURSO = 'discurso-publico', SERVICO = 'discurso-servico'
export const visitaEm = (e: Pick<Estado, 'eventos'>, semana: string) => e.eventos.find((v) => v.tipo === 'visita' && v.de <= somarDias(semana, 6) && v.ate >= semana)
const SUPERINTENDENTE = 'Superintendente de circuito'
/** Falta pôr esta reunião como é na semana da visita. */
export const porAcertarVisita = (e: Pick<Estado, 'eventos'>, x: Encontro) => !!visitaEm(e, x.semana) && !x.partes.some((p) => p.papel === (x.tipo === 'meio' ? SERVICO : 'discurso-final'))
/**
 * Na visita do superintendente de circuito, o discurso de serviço fica no lugar do estudo bíblico. No fim de semana o discurso
 * público é dele, o estudo de A Sentinela leva meia hora e não se leem os parágrafos, e ele termina com outro discurso.
 */
export function acertarVisita(x: Encontro) {
  const dele = () => ({ t: SUPERINTENDENTE }), novo = (papel: string) => ({ ...parte(papel), id: idDe([x.id, papel, 0].join('|')), quem: dele() })
  if (x.tipo === 'meio') {
    const i = x.partes.findIndex((p) => p.papel === 'estudo')
    if (i >= 0) x.partes[i] = novo(SERVICO); else juntarParte(x, SERVICO, { id: idDe([x.id, SERVICO, 0].join('|')), quem: dele() })
    return
  }
  const i = x.partes.findIndex((p) => p.papel === 'sentinela'), d = x.partes.find((p) => p.papel === DISCURSO)
  if (d && vazio(d.quem)) d.quem = dele()
  if (i < 0) return
  x.partes[i] = { ...x.partes[i], minutos: 30 }; delete x.partes[i].com
  x.partes.splice(i + 1, 0, novo('discurso-final'))
}
/** Escreve no programa quem está marcado para o discurso público, com o tema e a congregação de onde vem. */
export function escreverDiscurso(p: Designacao, d: Discurso | undefined, oradores: Orador[]) {
  const o = oradores.find((x) => x.id === d?.orador)
  p.quem = o ? { t: o.nome } : { ...d?.quem }
  if (d?.tema) p.titulo = d.tema; else delete p.titulo
  // Uma nota escrita à mão fica. A que veio de um orador sai com ele.
  if (o?.congregacao) p.nota = o.congregacao; else if (o || oradores.some((y) => y.congregacao === p.nota)) delete p.nota
}

/** Como está uma semana, para se escolher numa lista. As duas reuniões contam, e a que não se faz não falta. */
export function estadoDaSemana(e: Pick<Estado, 'encontros' | 'reunioes' | 'eventos'>, semana: string): 'publicada' | 'por publicar' | 'por fazer' | 'sem reuniões' {
  const l = (['meio', 'fim'] as const).filter((t) => encontroDe(e, semana, t) || quandoReune(e, semana, t)).map((t) => encontroDe(e, semana, t))
  return !l.length ? 'sem reuniões' : l.every((x) => x?.publicado) ? 'publicada' : l.some((x) => x && !x.publicado) ? 'por publicar' : 'por fazer'
}

export const INDICADOR = 'indicador'
const doIndicador = (onde: string) => parte(INDICADOR, onde ? { onde } : {})
const indicadoresEscritos = (e: Pick<Estado, 'indicadores'>): Indicador[] => [...e.indicadores].sort((a, b) => a.ordem - b.ordem).filter((x) => x.nome.trim())
/** Onde ficam os indicadores. Enquanto ninguém o disser, são os da última reunião. */
export function sitiosDosIndicadores(e: Pick<Estado, 'indicadores' | 'encontros'>): Indicador[] {
  const escritos = indicadoresEscritos(e)
  if (escritos.length) return escritos
  const x = [...e.encontros].sort((a, b) => b.id.localeCompare(a.id)).find((y) => y.partes.some((p) => p.papel === INDICADOR && p.onde))
  return (x ? x.partes.flatMap((p) => (p.papel === INDICADOR && p.onde) || []) : ['Entrada', 'Auditório']).map((nome, ordem) => ({ id: idDe(`${INDICADOR}|${ordem}`), nome, ordem }))
}
/**
 * Muda os sítios, e as reuniões daqui para a frente mudam com eles. Um que mude de nome leva quem lá estava. Numa reunião já
 * publicada só muda o nome, porque um lugar novo aparecia vazio a toda a gente.
 */
export function porIndicadores(e: Estado, antes: Indicador[], agora: Pick<Indicador, 'id' | 'nome'>[], hoje: string) {
  e.indicadores = agora.filter((x) => x.nome.trim()).map((x, ordem) => ({ id: x.id, nome: x.nome.trim(), ordem }))
  for (const x of e.encontros.filter((y) => dataDe(e, y) >= hoje)) {
    const seus = x.partes.filter((p) => p.papel === INDICADOR), de = new Map<string, Designacao>()
    for (const a of antes) { const p = seus.find((y) => y.onde === a.nome && ![...de.values()].includes(y)); if (p) de.set(a.id, p) }
    for (const n of e.indicadores) { const p = de.get(n.id); if (p) p.onde = n.nome }
    if (x.publicado) continue
    const outros = seus.filter((p) => ![...de.values()].includes(p))
    x.partes = [...x.partes.filter((p) => p.papel !== INDICADOR), ...e.indicadores.map((n) => de.get(n.id) ?? outros.splice(0, outros.length).find((p) => p.onde === n.nome) ?? { ...doIndicador(n.nome), id: idDe([x.id, INDICADOR, n.id].join('|')) }), ...outros]
  }
}

/** As partes de uma reunião nova. A equipa é a da última vez, porque cada congregação tem os seus postos. */
export function encontroNovo(e: Pick<Estado, 'encontros' | 'discursos' | 'oradores' | 'eventos' | 'indicadores'>, semana: string, tipo: TipoReuniao): Encontro {
  const antes = e.encontros.filter((x) => x.semana <= semana && x.partes.some((p) => papelDe(p.papel).equipa)).sort((a, b) => b.semana.localeCompare(a.semana) || Number(b.tipo === tipo) - Number(a.tipo === tipo))[0]
  const daUltima = antes ? antes.partes.filter((p) => papelDe(p.papel).equipa).map(soLugar) : [...EQUIPA.map((p) => parte(p)), doIndicador('Entrada'), doIndicador('Auditório')], sitios = indicadoresEscritos(e)
  const equipa = sitios.length ? [...daUltima.filter((p) => p.papel !== INDICADOR), ...sitios.map((s) => doIndicador(s.nome))] : daUltima
  const x: Encontro = { id: idEncontro(semana, tipo), semana, tipo, canticos: [], partes: [...PARTES[tipo](), ...equipa].map(semVazias) }
  const d = tipo === 'fim' && e.discursos.find((y) => y.id === semana), p = d && x.partes.find((y) => y.papel === DISCURSO)
  if (d && p) escreverDiscurso(p, d, e.oradores)
  // No fim de semana pergunta-se, porque nem sempre é igual.
  if (tipo === 'meio' && visitaEm(e, semana)) acertarVisita(x)
  comNumeros(x)
  return x
}

/** Os três cânticos de cada reunião, e a secção onde se canta cada um. */
export const CANTICOS: Record<TipoReuniao, { t: string; curto: string; seccao: Seccao }[]> = {
  meio: [{ t: 'Cântico inicial', curto: 'Início', seccao: 'abertura' }, { t: 'Cântico do meio', curto: 'Meio', seccao: 'vida' }, { t: 'Cântico final', curto: 'Fim', seccao: 'fecho' }],
  fim: [{ t: 'Cântico inicial', curto: 'Início', seccao: 'abertura' }, { t: 'Cântico antes do estudo', curto: 'Antes do estudo', seccao: 'sentinela' }, { t: 'Cântico final', curto: 'Fim', seccao: 'fecho' }],
}
export const canticoEm = (x: Pick<Encontro, 'canticos'>, i: number) => x.canticos[i]?.trim() ?? ''
export function porCantico(x: Encontro, i: number, v: string) {
  const l = CANTICOS[x.tipo].map((_, j) => (j === i ? v.trim() : (x.canticos[j] ?? '')))
  x.canticos = l.some(Boolean) ? l : []
}

export const tituloDaParte = (d: Designacao) => d.titulo ?? papelDe(d.papel).t
/** O nome de cada lado de uma parte, para a pessoa saber ao que vai. */
export const dizerLado = (d: Designacao, lado: number) => (lado === 1 ? `${papelDe(d.papel).par ?? 'Ajudante'}, ${tituloDaParte(d)}` : [tituloDaParte(d), d.onde].filter(Boolean).join(', '))

/** As partes pela ordem em que acontecem, arrumadas por secção. As da equipa ficam no fim. */
export function porSeccao(x: Encontro): { v: Seccao; t: string; partes: Designacao[] }[] {
  return SECCOES.map((s) => ({ ...s, partes: x.partes.filter((p) => papelDe(p.papel).seccao === s.v) })).filter((s) => s.partes.length)
}
export type Linha = { parte: Designacao; cantico?: undefined } | { parte?: undefined; cantico: number }
/** O programa como se lê, com cada cântico no sítio onde se canta. `todos` mostra também os que ainda não se escolheram. */
export function linhasDe(x: Encontro, todos = false): { v: Seccao; t: string; linhas: Linha[] }[] {
  const com = porSeccao(x)
  return SECCOES.map((s) => {
    const partes: Linha[] = (com.find((y) => y.v === s.v)?.partes ?? []).map((parte) => ({ parte })), i = CANTICOS[x.tipo].findIndex((c) => c.seccao === s.v)
    if (i < 0 || !(canticoEm(x, i) || (todos && partes.length))) return { ...s, linhas: partes }
    // No princípio canta-se antes da oração, e nas outras secções é o cântico que as abre.
    const oracao = partes.findIndex((l) => l.parte?.papel === 'oracao-inicial'), onde = s.v !== 'abertura' ? 0 : oracao < 0 ? partes.length : oracao
    return { ...s, linhas: [...partes.slice(0, onde), { cantico: i }, ...partes.slice(onde)] }
  }).filter((s) => s.linhas.length)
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
/** Apaga a reunião e as respostas que lhe deram. A semana fica por fazer, e o discurso já combinado continua marcado nos oradores. */
export function apagarReuniao(e: Pick<Estado, 'encontros' | 'aceites'>, id: string) {
  e.encontros = e.encontros.filter((x) => x.id !== id)
  e.aceites = e.aceites.filter((a) => a.encontro !== id)
}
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

/** Falta só o nome do discurso público, que se escolhe à mão e muitas vezes vem de fora. */
const soOrador = (x: Encontro) => postosDe(x).every((p) => !vazio(p.nome) || (p.parte.papel === DISCURSO && !p.lado))

export interface PorTratar { semana: string; tipo: TipoReuniao; texto: string; ajuda: string; mau?: boolean; /** É dos oradores, e trata-se no ecrã deles. */ discurso?: boolean; /** São várias, e tratam-se todas juntas. */ varias?: boolean }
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
    if (c!.vazios) l.push({ semana, tipo, texto: nome, ajuda: soOrador(x) ? 'Falta o orador' : `${c!.vazios === 1 ? 'Falta 1 nome' : `Faltam ${c!.vazios} nomes`}${recusasDe(e.aceites, x).some((r) => vazio(r.entrou)) ? ', porque alguém não pode' : ''}`, mau: !!x.publicado || perto })
    else if (!x.publicado) l.push({ semana, tipo, texto: nome, ajuda: 'Está pronta. Falta publicar', mau: perto })
    else if (c!.recusados) l.push({ semana, tipo, texto: nome, ajuda: 'Há quem não possa', mau: true })
    else if (novas.length) l.push({ semana, tipo, texto: nome, ajuda: novas.length === 1 ? `${curto(novas[0].aceite.pessoa)} não pode. Entrou ${curto(novas[0].entrou.d)}, falta avisar` : `Entraram ${novas.length} pessoas no lugar de quem não pode, falta avisar` })
    else if (c!.espera && perto) l.push({ semana, tipo, texto: nome, ajuda: c!.espera === 1 ? 'Falta 1 resposta' : `Faltam ${c!.espera} respostas` })
  }
  return l
}
