import { deIso, diasEntre, inicioSemana, juntarPalavras, maiuscula, nomeMes, somarDias, tituloMes } from './calendario'
import { vazio } from './distribuir'
import type { OMeu } from './api'
import { gruposPorOrdem } from './grupos'
import { diaDaReuniao } from './recados'
import { dizerSemana, porqueNaoReune, quandoReune, type Quando } from './reunioes'
import { lerEvento, lerManutencao } from './leitores'
import { dizerManutencao, manutencaoDoMeu, manutencoesPorVir, quemNaManutencao, vaiNaManutencao } from './manutencao'
import type { ComoLimpa, Estado, Evento, Limpeza, LimpezaGeral, Nome, TipoReuniao } from './tipos'

/*
 * A limpeza do salão, que é dos grupos de serviço de campo. Cada grupo fica com uma semana, com um mês ou com uma reunião, e
 * a app põe-nos a rodar pela ordem. Nas semanas sem reuniões, por exemplo a de um congresso, ninguém limpa.
 */

type ComHorario = Pick<Estado, 'reunioes' | 'eventos'>
type ComGrupos = Pick<Estado, 'grupos'>
/** Só há um salão, e por isso só um registo destes. */
export const SALAO = 'salao'
export const limpezaDe = (e: Pick<Estado, 'limpezas'>): Limpeza | undefined => e.limpezas.find((x) => x.id === SALAO)

export const COMO: { v: ComoLimpa; t: string; ajuda: string }[] = [
  { v: 'semana', t: 'Uma semana', ajuda: 'O mesmo grupo trata da semana inteira.' },
  { v: 'mes', t: 'Um mês', ajuda: 'O mesmo grupo limpa o mês inteiro.' },
  { v: 'reuniao', t: 'Uma reunião', ajuda: 'Um grupo limpa a meio da semana e outro no fim de semana.' },
]
/** Para não começar de uma folha em branco. Muda-se tudo. */
export const DE_COSTUME = ['Aspirar o auditório', 'Limpar as casas de banho', 'Despejar os caixotes do lixo', 'Lavar o chão', 'Limpar os vidros e os espelhos', 'Limpar o pó']
export function terLimpeza(e: Pick<Estado, 'limpezas'>): Limpeza {
  const tem = limpezaDe(e)
  if (tem) return tem
  const nova: Limpeza = { id: SALAO, como: 'semana', fazer: [...DE_COSTUME], semanas: {}, gerais: [] }
  e.limpezas.push(nova)
  return nova
}

/* ---------- As vezes ---------- */

/** O que calha a um grupo de cada vez. */
export interface Vez {
  chave: string
  /** As segundas-feiras das semanas que abrange. */
  semanas: string[]
  /** Quando cada reunião tem o seu grupo, o meio da semana é o 0 e o fim é o 1. */
  i: 0 | 1
  de: string
  ate: string
  /** As reuniões depois das quais se limpa. Quem só vê o programa não recebe o horário, e aí fica vazio. */
  dias: Quando[]
  /** Porque é que desta vez não se limpa. */
  sem?: string
}

const TIPOS: TipoReuniao[] = ['meio', 'fim']
/** O mês a que pertence uma semana é o da quinta-feira, que é onde fica a maior parte dela. */
export const mesDaSemana = (semana: string) => somarDias(semana, 3).slice(0, 7)
/** Porque é que não há esta reunião. Sem horário só se sabe o que os eventos tiram. */
const falta = (e: ComHorario, semana: string, tipo: TipoReuniao) => porqueNaoReune(e, semana, tipo) ?? (e.reunioes.length && !quandoReune(e, semana, tipo) ? 'Não há reunião' : undefined)

function daSemana(e: ComHorario, semana: string): Vez {
  const faltam = TIPOS.map((t) => falta(e, semana, t))
  return { chave: semana, semanas: [semana], i: 0, de: semana, ate: somarDias(semana, 6), dias: TIPOS.flatMap((t) => quandoReune(e, semana, t) ?? []), ...(faltam.every(Boolean) && { sem: faltam[0] === 'Não há reunião' ? faltam[1] : faltam[0] }) }
}

/** As vezes que há a partir de uma semana. Um mês aparece sempre inteiro. */
export function vezesDe(e: ComHorario, como: ComoLimpa, de: string, quantas: number): Vez[] {
  let semana = inicioSemana(de)
  const semanas: string[] = []
  if (como === 'mes') { const mes = mesDaSemana(semana); while (mesDaSemana(somarDias(semana, -7)) === mes) semana = somarDias(semana, -7) }
  for (const fim = somarDias(inicioSemana(de), 7 * quantas); semana < fim || (como === 'mes' && semanas.length > 0 && mesDaSemana(semana) === mesDaSemana(semanas.at(-1)!)); semana = somarDias(semana, 7)) semanas.push(semana)
  if (como === 'semana') return semanas.map((s) => daSemana(e, s))
  if (como === 'mes') return [...new Set(semanas.map(mesDaSemana))].map((m) => {
    const l = semanas.filter((s) => mesDaSemana(s) === m), com = l.map((s) => daSemana(e, s)).filter((v) => !v.sem)
    return { chave: l[0], semanas: l, i: 0, de: l[0], ate: somarDias(l.at(-1)!, 6), dias: com.flatMap((v) => v.dias), ...(!com.length && { sem: 'Não há reuniões' }) }
  })
  return semanas.flatMap((s) => TIPOS.map((t, i): Vez => {
    const q = quandoReune(e, s, t), f = falta(e, s, t), costume = somarDias(s, i ? 5 : 0)
    return { chave: `${s} ${i}`, semanas: [s], i: i as 0 | 1, de: q?.data ?? costume, ate: q?.data ?? somarDias(s, i ? 6 : 4), dias: q ? [q] : [], ...(f && { sem: f }) }
  }))
}

/** Da primeira à última semana que já é de alguém, com as que passaram. */
export function todasAsVezes(e: ComHorario, l: Limpeza): Vez[] {
  const s = Object.keys(l.semanas).sort()
  return s.length ? vezesDe(e, l.como, s[0], Math.round(diasEntre(inicioSemana(s[0]), inicioSemana(s.at(-1)!)) / 7) + 1) : []
}

/** De quem é esta vez. O `d` é o do grupo. */
export const quemLimpa = (l: Limpeza, v: Vez): Nome => v.semanas.map((s) => l.semanas[s]?.[v.i] ?? {}).filter((n) => !vazio(n)).at(-1) ?? {}
/** Ainda não é de ninguém, ou é de um grupo que já não existe. */
const livre = (e: ComGrupos, n: Nome) => vazio(n) || (!!n.d && !e.grupos.some((g) => g.id === n.d))
export const nomeDoGrupo = (e: ComGrupos, n: Nome) => e.grupos.find((g) => g.id === n.d)?.nome ?? n.t ?? ''
/** As semanas que já acabaram ficam como foram. */
export function porVez(l: Limpeza, v: Vez, n: Nome, hoje: string) {
  for (const s of v.semanas) {
    if (somarDias(s, 6) < hoje) continue
    const nova = Array.from({ length: Math.max(v.i + 1, l.semanas[s]?.length ?? 0) }, (_, i) => (i === v.i ? { ...n } : (l.semanas[s]?.[i] ?? {})))
    if (nova.every(vazio)) delete l.semanas[s]; else l.semanas[s] = nova
  }
}

/* ---------- Repartir ---------- */

interface Feita { d: string; quando: string }
/** Tudo o que já está de alguém, por ordem. */
const feitas = (l: Limpeza): Feita[] => Object.keys(l.semanas).sort().flatMap((s) => l.semanas[s].flatMap((n, i) => (n.d ? [{ d: n.d, quando: `${s} ${i}` }] : [])))
const quandoDe = (v: Vez) => `${v.semanas[0]} ${v.i}`

export interface PesoGrupo { grupo: string; /** A última vez antes desta. */ ultima?: Vez['chave']; /** Já tem outra vez marcada daqui a pouco, ou nesta mesma semana. */ perto: boolean }
/** Os grupos, do que deve ser a seguir para o que limpou há menos tempo. Em empate segue a ordem dos grupos. */
export function ordemDosGrupos(e: ComGrupos, l: Limpeza, vezes: Vez[], v: Vez): PesoGrupo[] {
  const ids = gruposPorOrdem(e).map((g) => g.id), aqui = quandoDe(v), sao = feitas(l).filter((x) => !v.semanas.some((s) => x.quando === `${s} ${v.i}`))
  const antes = sao.filter((x) => x.quando < aqui), k = vezes.findIndex((x) => x.chave === v.chave), folga = Math.floor(ids.length / 2)
  const vizinhas = new Set(vezes.filter((x, i) => i !== k && !x.sem && Math.abs(i - k) <= folga).map((x) => quemLimpa(l, x).d))
  const atras = ids.indexOf(antes.at(-1)?.d ?? ''), volta = (d: string) => (ids.indexOf(d) - atras - 1 + ids.length) % ids.length
  const ordem = ids.map((grupo) => ({ grupo, ultima: antes.findLast((x) => x.d === grupo)?.quando, perto: vizinhas.has(grupo) }))
    .sort((a, b) => Number(a.perto) - Number(b.perto) || (a.ultima ?? '').localeCompare(b.ultima ?? '') || volta(a.grupo) - volta(b.grupo))
  // Com um grupo por reunião e um número par de grupos, metade calhava sempre a meio da semana. Os dois primeiros trocam entre si quando um já leva mais dessas.
  const total = (d: string) => antes.filter((x) => x.d === d).length, aMais = (d: string) => antes.reduce((s, x) => s + (x.d !== d ? 0 : x.quando.endsWith(` ${v.i}`) ? 1 : -1), 0), [um, dois] = ordem, naMesmaSemana = v.i === 1 ? l.semanas[v.semanas[0]]?.[0]?.d : undefined
  if (l.como === 'reuniao' && dois && dois.grupo !== naMesmaSemana && (um.perto === dois.perto || ids.length === 2) && total(dois.grupo) <= total(um.grupo) && aMais(um.grupo) > aMais(dois.grupo)) ordem.splice(0, 2, dois, um)
  return ordem
}

/** Dá um grupo a cada vez que ainda não o tem. O que já estava escolhido não muda. Devolve quantas preencheu. */
export function repartir(e: ComGrupos, l: Limpeza, vezes: Vez[], hoje: string): number {
  let n = 0
  for (const v of vezes) {
    if (v.sem || v.ate < hoje) continue
    const tem = quemLimpa(l, v)
    if (!livre(e, tem)) { if (v.semanas.some((s) => s >= inicioSemana(hoje) && vazio(l.semanas[s]?.[v.i] ?? {}))) porVez(l, v, tem, hoje); continue }
    const primeiro = ordemDosGrupos(e, l, vezes, v)[0]
    if (!primeiro) return n
    porVez(l, v, { d: primeiro.grupo, a: 1 }, hoje); n++
  }
  return n
}
/** Volta a escolher o que a app tinha escolhido daqui para a frente, por exemplo quando há um grupo novo. O que se pôs à mão fica. */
export function refazer(e: ComGrupos, l: Limpeza, vezes: Vez[], hoje: string) {
  for (const v of vezes) if (v.de > hoje && quemLimpa(l, v).a) porVez(l, v, {}, hoje)
  repartir(e, l, vezes, hoje)
}
/** Os grupos que ficaram sem nenhuma vez, quando já cabia uma a cada um. Acontece com um grupo novo. */
export function semVez(e: ComGrupos, l: Limpeza, vezes: Vez[]) {
  const suas = vezes.filter((v) => !v.sem && !vazio(quemLimpa(l, v)))
  return suas.length < e.grupos.length ? [] : gruposPorOrdem(e).filter((g) => !suas.some((v) => quemLimpa(l, v).d === g.id))
}
export const porRepartir = (e: ComGrupos, l: Limpeza, vezes: Vez[], hoje: string) => vezes.filter((v) => !v.sem && v.ate >= hoje && livre(e, quemLimpa(l, v)))

/**
 * Põe um grupo nesta vez. Se a vez já era de outro, e o que entra tem uma sua mais à frente, trocam os dois. Assim nenhum fica
 * a limpar mais do que o outro. Devolve a vez com que trocou.
 */
export function trocarGrupo(l: Limpeza, vezes: Vez[], v: Vez, grupo: string, hoje: string): Vez | undefined {
  const era = quemLimpa(l, v), k = vezes.findIndex((x) => x.chave === v.chave)
  if (era.d === grupo) return undefined
  const outra = vazio(era) ? undefined : vezesDoGrupo(l, vezes, grupo).filter((x) => x.de > hoje && x.chave !== v.chave).sort((a, b) => Math.abs(vezes.indexOf(a) - k) - Math.abs(vezes.indexOf(b) - k))[0]
  porVez(l, v, { d: grupo }, hoje)
  if (outra) porVez(l, outra, era.d ? { d: era.d } : era, hoje)
  return outra
}
export const vezesDoGrupo = (l: Limpeza, vezes: Vez[], grupo: string | undefined) => (grupo ? vezes.filter((v) => !v.sem && quemLimpa(l, v).d === grupo) : [])

/** Muda o que calha a cada grupo. Esta semana continua com quem está, e daqui para a frente reparte-se outra vez até onde já estava. */
export function mudarComo(e: Estado, l: Limpeza, como: ComoLimpa, hoje: string) {
  if (l.como === como) return
  const esta = inicioSemana(hoje), futuras = Object.keys(l.semanas).filter((s) => s > esta).sort(), quem = l.semanas[esta]?.find((n) => !vazio(n))
  for (const s of futuras) delete l.semanas[s]
  l.como = como
  if (quem) l.semanas[esta] = como === 'reuniao' ? [{ ...quem }, { ...quem }] : [quem]
  if (futuras.length) repartir(e, l, vezesDe(e, como, esta, Math.round(diasEntre(esta, futuras.at(-1)!) / 7) + 1), hoje)
}

/* ---------- Dizer ---------- */

/** O nome desta vez, por exemplo 4 a 10 de janeiro. */
export const dizerVez = (v: Vez, como: ComoLimpa) => (como === 'mes' ? tituloMes(mesDaSemana(v.semanas[0])) : como === 'reuniao' && v.dias[0] ? maiuscula(diaDaReuniao(v.dias[0].data)) : como === 'reuniao' ? `${v.i ? 'Fim' : 'Meio'} da semana de ${dizerSemana(v.semanas[0])}` : dizerSemana(v.semanas[0]))
/** Para pôr a meio de uma frase, por exemplo "limpa de 4 a 10 de janeiro". */
export const dizerNaVez = (v: Vez, como: ComoLimpa) => (como === 'mes' ? `em ${nomeMes(mesDaSemana(v.semanas[0]))}` : como === 'reuniao' ? (v.dias[0] ? `${[0, 6].includes(deIso(v.dias[0].data).getDay()) ? 'no' : 'na'} ${diaDaReuniao(v.dias[0].data)}` : `no ${v.i ? 'fim' : 'meio'} da semana de ${dizerSemana(v.semanas[0])}`) : `de ${dizerSemana(v.semanas[0])}`)
/** O mês em que a vez se arruma na lista. */
export const mesDaVez = (v: Vez) => mesDaSemana(v.semanas[0])

export const geraisPorVir = (l: Limpeza, hoje: string) => l.gerais.filter((g) => g.data >= hoje).sort((a, b) => a.data.localeCompare(b.data))
/** Sem grupos escolhidos é de todos. */
export const quemNaGeral = (e: ComGrupos, g: LimpezaGeral) => { const l = gruposPorOrdem(e).filter((x) => g.grupos.includes(x.id)).map((x) => x.nome); return l.length ? juntarPalavras(l) : 'Todos os grupos' }
export const doGrupo = (g: LimpezaGeral, grupo: string | undefined) => !g.grupos.length || (!!grupo && g.grupos.includes(grupo))
export const dizerGeral = (g: LimpezaGeral) => { const d = deIso(g.data); return `${maiuscula(diaDaReuniao(g.data))}${d.getFullYear() === new Date().getFullYear() ? '' : ` de ${d.getFullYear()}`}${g.hora ? `, às ${g.hora}` : ''}` }

/** O grupo que limpa depois de uma reunião, para se ler no programa dela. */
export function limpezaDaReuniao(e: Pick<Estado, 'limpezas' | 'grupos'>, semana: string, tipo: TipoReuniao): { grupo?: string; nome: string } | undefined {
  const l = limpezaDe(e), n = l?.semanas[semana]?.[l.como === 'reuniao' && tipo === 'fim' ? 1 : 0], nome = n && nomeDoGrupo(e, n)
  return nome ? { grupo: n.d, nome } : undefined
}

/** O que falta tratar nas próximas quatro semanas. Só fala disto depois de a limpeza estar começada. */
export function limpezaPorTratar(e: ComHorario & Pick<Estado, 'limpezas' | 'grupos'>, hoje: string): { texto: string; ajuda: string } | undefined {
  const l = limpezaDe(e)
  if (!l || !e.grupos.length || !Object.keys(l.semanas).length) return undefined
  const faltam = porRepartir(e, l, vezesDe(e, l.como, hoje, 4), hoje)
  return faltam.length ? { texto: 'Escolher quem limpa o salão', ajuda: `Falta o grupo ${dizerNaVez(faltam[0], l.como)}${faltam.length > 1 ? ' e para a frente' : ''}` } : undefined
}

/** A limpeza como o servidor a manda a quem só vê. Os grupos vêm só com o nome, pela ordem que lhes dá a cor. */
export function limpezaDoMeu(meu: OMeu): { l: Limpeza; grupos: Estado['grupos']; meu?: string; eventos: Evento[] } | undefined {
  const x = meu.limpeza
  if (!x) return undefined
  const id = (i: number) => `g${i}`
  return {
    grupos: x.grupos.map((nome, i) => ({ id: id(i), nome })), meu: typeof x.meu === 'number' ? id(x.meu) : undefined, eventos: (meu.eventos ?? []).flatMap((v) => lerEvento(v) ?? []),
    l: {
      manutencao: lerManutencao(manutencaoDoMeu(x.manutencao, id)), id: SALAO, como: x.como, fazer: x.fazer ?? [], semanas: Object.fromEntries(Object.entries(x.semanas).map(([s, n]) => [s, n.map((i) => (i === null ? {} : { d: id(i) }))])),
      gerais: x.gerais.map((g) => ({ id: g.id, data: g.data, hora: g.hora ?? undefined, nota: g.nota ?? undefined, grupos: g.grupos.map(id) })),
    },
  }
}
/** As próximas vezes do grupo de quem está a ver, e as limpezas gerais em que ele entra. */
export function asMinhasLimpezas(meu: OMeu, hoje: string): { data: string; nome: string; quando: string }[] {
  const x = limpezaDoMeu(meu)
  if (!x) return []
  const eventos = { eventos: x.eventos }, manutencao = x.l.manutencao ? manutencoesPorVir(eventos, x.l.manutencao, hoje, 2).filter((v) => vaiNaManutencao(v, x.meu)) : []
  const vezes = todasAsVezes({ reunioes: [], eventos: x.eventos }, x.l).filter((v) => v.ate >= hoje)
  return [
    ...vezesDoGrupo(x.l, vezes, x.meu).slice(0, 2).map((v) => ({ data: v.de, nome: 'Limpeza do salão, com o teu grupo', quando: v.de <= hoje && x.l.como !== 'mes' ? 'Esta semana' : maiuscula(dizerNaVez(v, x.l.como)) })),
    ...manutencao.map((v) => ({ data: v.data ?? (v.semana < hoje ? hoje : v.semana), nome: `Manutenção do salão, ${v.todos ? 'com todos' : 'com o teu grupo'}`, quando: dizerManutencao(v) })),
    ...geraisPorVir(x.l, hoje).filter((g) => x.meu && doGrupo(g, x.meu)).map((g) => ({ data: g.data, nome: `Limpeza geral do salão, ${g.grupos.length ? 'com o teu grupo' : 'com todos'}`, quando: dizerGeral(g) })),
  ].sort((a, b) => a.data.localeCompare(b.data))
}

/** Para mandar no grupo da congregação. */
export function textoLimpeza(e: ComGrupos & ComHorario, l: Limpeza, vezes: Vez[], hoje: string): string {
  const linhas = vezes.filter((v) => v.ate >= hoje && !vazio(quemLimpa(l, v)) && !v.sem).map((v) => `${maiuscula(dizerVez(v, l.como))}\n*${nomeDoGrupo(e, quemLimpa(l, v))}*`)
  const gerais = geraisPorVir(l, hoje).map((g) => `*Limpeza geral*\n${[dizerGeral(g), quemNaGeral(e, g), g.nota].filter(Boolean).join('\n')}`)
  const manutencao = l.manutencao ? manutencoesPorVir(e, l.manutencao, hoje, 3).map((v) => [dizerManutencao(v), quemNaManutencao(e, v), v.nota].filter(Boolean).join('\n')) : []
  return [...(linhas.length ? ['*Limpeza do salão*'] : []), ...linhas, ...gerais, ...(manutencao.length ? ['*Manutenção do salão*', ...manutencao] : [])].join('\n\n')
}
