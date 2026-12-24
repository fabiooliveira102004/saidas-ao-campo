import { deIso, diaSemana, DIAS, diasEntre, juntarPalavras, MESES, numeroDia, somarDias } from './calendario'
import { ausenteEm, textoNome, vazio } from './distribuir'
import { simples } from './nomes'
import { visitaEm, dataDe, DISCURSO, encontroDe, escreverDiscurso, porqueNaoReune, quandoReune, respostaEm, semanaDe, type PorTratar } from './reunioes'
import { arrumar, marcar } from './telefone'
import type { Discurso, Encontro, Estado, Nome, Orador, Pessoa } from './tipos'

/*
 * Quem vem fazer o discurso público. Quase sempre é alguém de outra congregação, que se convida com meses de avanço. O que
 * se marca aqui aparece no programa dessa reunião, e quem se escolhe no programa fica marcado aqui.
 */

/** Quantos fins de semana se veem para a frente. */
export const SEMANAS = 16
const SEM_REGISTO = 1100

export const discursoDe = (e: Pick<Estado, 'discursos'>, semana: string) => e.discursos.find((d) => d.id === semana)
export const nomeDoOrador = (o: Pick<Orador, 'nome'>) => o.nome.trim() || 'Sem nome'
const parteDe = (x: Encontro | undefined) => x?.partes.find((p) => p.papel === DISCURSO)
const diaDe = (e: Estado, semana: string) => { const x = encontroDe(e, semana, 'fim'); return x ? dataDe(e, x) : (quandoReune(e, semana, 'fim')?.data ?? somarDias(semana, 6)) }

/** Leva para o programa dessa reunião, se já houver, o que está marcado. */
export function acertarDiscurso(e: Estado, semana: string) {
  const p = parteDe(encontroDe(e, semana, 'fim'))
  if (p) escreverDiscurso(p, discursoDe(e, semana), e.oradores)
}
/** Marca quem faz o discurso nesse fim de semana. Sem nada, fica outra vez por convidar. */
export function marcarDiscurso(e: Estado, semana: string, quem?: { orador: string } | Nome) {
  const antes = discursoDe(e, semana), tema = antes ? undefined : parteDe(encontroDe(e, semana, 'fim'))?.titulo
  e.discursos = e.discursos.filter((d) => d !== antes)
  if (quem && ('orador' in quem || !vazio(quem))) e.discursos.push({ id: semana, ...('orador' in quem ? { orador: quem.orador } : { quem }), ...(tema && { tema }), confirmado: false })
  acertarDiscurso(e, semana)
}
/** O que está marcado. Um nome que só estava escrito no programa passa a estar também aqui. */
function garantir(e: Estado, semana: string): Discurso | undefined {
  const p = parteDe(encontroDe(e, semana, 'fim'))
  if (!discursoDe(e, semana) && p && !vazio(p.quem)) marcarDiscurso(e, semana, p.quem)
  return discursoDe(e, semana)
}
export function confirmarDiscurso(e: Estado, semana: string, sim: boolean) { const d = garantir(e, semana); if (d) d.confirmado = sim }
export function porTema(e: Estado, semana: string, tema: string) {
  const d = garantir(e, semana)
  if (!d) return
  if (tema.trim()) d.tema = tema; else delete d.tema
  acertarDiscurso(e, semana)
}
/** O nome ou a congregação mudou na ficha. Muda também nos programas em que ele está. */
export const acertarOrador = (e: Estado, id: string) => { for (const d of e.discursos) if (d.orador === id) acertarDiscurso(e, d.id) }
/** Sai da lista. Onde já veio fica o nome escrito, e o que ainda estava por vir fica por convidar. */
export function tirarOrador(e: Estado, id: string, hoje: string) {
  const o = e.oradores.find((x) => x.id === id)
  if (!o) return
  for (const d of e.discursos.filter((x) => x.orador === id)) {
    if (diaDe(e, d.id) >= hoje) { marcarDiscurso(e, d.id); continue }
    delete d.orador; d.quem = { t: nomeDoOrador(o) }
  }
  e.oradores = e.oradores.filter((x) => x.id !== id)
}

/** Uma linha de uma lista antiga. O nome, e a seguir a congregação e o telefone, separados por vírgulas ou pelas colunas do Excel. */
export function lerLinha(t: string, id: string): Orador | undefined {
  const [nome, ...resto] = t.split(/[\t,;]/).map((y) => y.trim()).filter(Boolean), telefone = resto.find((y) => marcar(y)), congregacao = resto.find((y) => y !== telefone)
  return nome ? { id, nome, ...(congregacao && { congregacao }), ...(telefone && { telefone: arrumar(telefone) }), temas: [], semanas: [], fora: [] } : undefined
}

export interface Marcado {
  semana: string
  data: string
  hora: string
  local: string
  nome: string
  orador?: Orador
  pessoa?: Pessoa
  discurso?: Discurso
  tema?: string
  confirmado: boolean
  /** A reunião é diferente nesta semana, por exemplo na visita do superintendente de circuito. */
  evento?: string
  /** Não há reunião, e porquê. */
  naoHa?: string
}
/** O discurso de um fim de semana. Quando já há programa conta o que lá está, porque quem recusa pela app sai só dele. */
export function marcadoEm(e: Estado, semana: string): Marcado | undefined {
  const x = encontroDe(e, semana, 'fim'), q = x?.publicado ?? quandoReune(e, semana, 'fim')
  const evento = visitaEm(e, semana)?.nome
  if (!q) { const naoHa = porqueNaoReune(e, semana, 'fim'); return naoHa ? { semana, data: somarDias(semana, 6), hora: '', local: '', nome: '', confirmado: false, naoHa } : undefined }
  const p = parteDe(x), d = discursoDe(e, semana), orador = e.oradores.find((o) => o.id === d?.orador), quem: Nome = p ? p.quem : orador ? { t: nomeDoOrador(orador) } : (d?.quem ?? {})
  const vale = !!d && !vazio(quem), aceitou = !!x && !!p && respostaEm(e.aceites, x, p.id, 0, quem.d) === 'aceitou'
  return {
    semana, data: q.data, hora: q.hora, local: q.local, nome: textoNome(quem, e.pessoas), evento, tema: p ? p.titulo : d?.tema, confirmado: (vale && d.confirmado) || aceitou,
    ...(vale && { discurso: d, orador }), pessoa: e.pessoas.find((y) => y.id === quem.d),
  }
}
export const proximosDiscursos = (e: Estado, hoje: string, quantos = SEMANAS): Marcado[] =>
  Array.from({ length: quantos }, (_, i) => marcadoEm(e, somarDias(semanaDe(hoje), i * 7))).filter((m): m is Marcado => !!m && m.data >= hoje)

/** As vezes em que veio e as que tem marcadas, por ordem. */
export const visitasDe = (e: Estado, id: string) => e.discursos.filter((d) => d.orador === id).map((d) => ({ semana: d.id, data: diaDe(e, d.id), tema: d.tema })).sort((a, b) => a.data.localeCompare(b.data))

export const diaEMes = (iso: string, hoje?: string) => `${numeroDia(iso)} de ${MESES[deIso(iso).getMonth()]}${hoje && iso.slice(0, 4) !== hoje.slice(0, 4) ? ` de ${iso.slice(0, 4)}` : ''}`
export const ORDINAIS = [1, 2, 3, 4, 5].map((v) => ({ v, t: `${v}.º` }))
export const quandoPode = (o: Pick<Orador, 'semanas'>) => (o.semanas.length ? `Costuma poder no ${juntarPalavras(o.semanas.map((n) => `${n}.º`))} fim de semana do mês` : '')
const haQuanto = (dias: number) => { const m = Math.round(dias / 30.4); return m < 1 ? 'há menos de um mês' : m === 1 ? 'há um mês' : m < 24 ? `há ${m} meses` : `há ${Math.round(m / 12)} anos` }

export interface Convidavel { orador: Orador; custo: number; impedido?: string; razoes: string[]; reparo?: string }
/** Quem se pode convidar para este fim de semana. Primeiro quem ainda não veio, e depois quem veio há mais tempo. */
export function aConvidar(e: Estado, semana: string): Convidavel[] {
  const data = diaDe(e, semana), vez = Math.ceil(numeroDia(data) / 7)
  return e.oradores.map((orador): Convidavel => {
    const outras = visitasDe(e, orador.id).filter((v) => v.semana !== semana), antes = [orador.veio, ...outras.map((v) => v.data)].filter((d): d is string => !!d && d < data).sort().at(-1), depois = outras.find((v) => v.data > data)
    const dias = antes ? diasEntre(antes, data) : SEM_REGISTO, impedido = ausenteEm({ ausencias: orador.fora } as Pessoa, data) ? 'Não pode neste dia' : orador.semanas.length && !orador.semanas.includes(vez) ? quandoPode(orador) : undefined
    const perto = antes && dias < 90 ? antes : depois && diasEntre(data, depois.data) < 90 ? depois.data : undefined
    return {
      orador, impedido, custo: -dias + (perto ? 2000 : 0), reparo: perto ? `${perto < data ? 'Veio' : 'Vem'} a ${diaEMes(perto)}` : undefined,
      razoes: [antes ? `Veio ${haQuanto(dias)}` : 'Sem registo de já ter vindo', ...(orador.semanas.length ? [quandoPode(orador)] : []), ...(orador.temas.length ? [orador.temas.length === 1 ? 'Tem 1 discurso' : `Tem ${orador.temas.length} discursos`] : []), ...(orador.nota ? [orador.nota] : [])],
    }
  }).sort((a, b) => Number(!!a.impedido) - Number(!!b.impedido) || a.custo - b.custo || a.orador.nome.localeCompare(b.orador.nome, 'pt'))
}

/** Um discurso conhece-se pelo número. Sem número, pelo título. */
export const numeroDoTema = (t: string | undefined) => { const n = /^(?:n[.r]?\s*[ºo°]?\.?\s*|#\s*)?(\d{1,3})\b/i.exec((t ?? '').trim())?.[1]; return n && String(Number(n)) }
const qualTema = (t: string) => numeroDoTema(t) ?? simples(t)
/** Todos os discursos com tema escrito, já feitos ou por fazer. */
export const discursosFeitos = (e: Estado): { semana: string; data: string; tema: string }[] => [
  ...e.discursos.map((d) => ({ semana: d.id, tema: d.tema })),
  ...e.encontros.filter((x) => x.tipo === 'fim' && !discursoDe(e, x.semana)).map((x) => ({ semana: x.semana, tema: parteDe(x)?.titulo })),
].flatMap((f) => (f.tema ? [{ semana: f.semana, tema: f.tema, data: diaDe(e, f.semana) }] : []))
/** O mesmo discurso no último ano, para não se ouvir duas vezes seguidas. */
export function temaRepetido(e: Estado, tema: string, semana: string): string | undefined {
  if (!tema.trim()) return undefined
  const data = diaDe(e, semana), qual = qualTema(tema), antes = e.temas.find((t) => t.id === qual)?.feito
  return [...discursosFeitos(e).filter((f) => f.semana !== semana && qualTema(f.tema) === qual).map((f) => f.data), ...(antes ? [antes] : [])].filter((d) => Math.abs(diasEntre(d, data)) <= 365).sort().at(-1)
}

/** O convite, para enviar a quem vem. Quem é de fora pode não saber onde fica o salão, e por isso leva o mapa. */
export function conviteDe(m: Marcado, mapa?: string): string {
  const nome = m.nome.split(' ')[0], dia = `${DIAS[diaSemana(m.data)]}, ${diaEMes(m.data)}`
  return [`Olá ${nome}. Podes vir fazer o discurso público à nossa congregação ${dia.includes('feira') ? 'na' : 'no'} ${dia}${m.hora && `, às ${m.hora}`}${m.local && `, ${m.local}`}?`, m.tema && `O tema seria ${m.tema}.`, mapa && !m.pessoa && `Fica aqui ${mapa}`, 'Diz-me se podes. Obrigado.'].filter(Boolean).join('\n\n')
}

/** O que falta tratar com os oradores, para o Início. Só começa quando a congregação já os tem aqui. */
export function discursosPorTratar(e: Estado, hoje: string): PorTratar[] {
  if (!e.oradores.length) return []
  const perto = somarDias(hoje, 14), vem = proximosDiscursos(e, hoje, 5).filter((m) => !m.naoHa && !m.confirmado)
  // Nesta semana e na próxima, com o programa feito, o lugar vazio já conta na reunião.
  const vazios = vem.filter((m) => !m.nome && !m.evento && !(encontroDe(e, m.semana, 'fim') && m.semana <= somarDias(semanaDe(hoje), 7))), espera = vem.filter((m) => m.orador && m.data <= perto), dia = (m: Marcado) => `Discurso de ${DIAS[diaSemana(m.data)]}, dia ${numeroDia(m.data)}`
  const linha = (m: Marcado, texto: string, ajuda: string, mau?: boolean): PorTratar => ({ semana: m.semana, tipo: 'fim', texto, ajuda, discurso: true, ...(mau && { mau }) })
  // Vários por convidar fazem uma linha só, senão enchiam o Início.
  const [um, ...mais] = vazios
  return [
    ...(um ? [mais.length ? linha(um, `${vazios.length} discursos por convidar`, `${um.data <= perto ? 'O primeiro é já' : 'O primeiro é'} a ${diaEMes(um.data, hoje)}`, um.data <= perto) : linha(um, dia(um), 'Falta convidar quem o faz', um.data <= perto)] : []),
    ...espera.map((m) => linha(m, dia(m), `${m.nome} ainda não confirmou`)),
  ]
}
