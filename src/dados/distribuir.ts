import { costumes, foraDoCostume, foraDoFeriado, nomeacaoDe, type Costumes } from './costume'
import { dirige, entra, SAIDAS, soDeAlguns, ZOOM } from './participa'
import { respostaDe } from './respostas'
import { deIso, diaSemana, diasEntre, juntarPalavras, mesDe, MESES, paraIso, parteDoDia, partesMes, semSaidaPor, somarMeses } from './calendario'
import { escolhivel, parada } from './cargos'
import { noDia } from './disponivel'
import { grupoDe, gruposPorOrdem } from './grupos'
import { apanha, eDoFeriado, gruposDoLugar, reuniaoEmCima } from './horario'
import { emTroca, faltas, quemFoi, type Falta } from './idas'
import type { Dia, Pessoa, Estado, Mes, Nome, Saida } from './tipos'

export const vazio = (n: Nome | undefined) => !n || (!n.d && !n.t?.trim())

export function textoNome(n: Nome | undefined, pessoas: Pessoa[], naFolha = false): string {
  if (!n) return ''
  if (n.d) {
    const d = pessoas.find((x) => x.id === n.d)
    if (d) return (naFolha && d.curto?.trim()) || d.nome
  }
  return n.t ?? ''
}

export const ausenteEm = (d: Pessoa, data: string) => d.ausencias.find((a) => a.de <= data && data <= (a.ate || a.de))

/** Razão para não poder, ou undefined se pode. Num feriado não conta o dia da semana, porque quem trabalha está livre. Com `sempre` também não. */
export function impedimento(d: Pessoa, data: string, hora: string, feriado = false, sempre = false): string | undefined {
  const a = ausenteEm(d, data)
  if (a) return 'Ausente neste dia'
  const p = parada(d)
  if (p) return p
  if (feriado) return d.feriados ? undefined : 'Não pode nos feriados'
  if (sempre) return undefined
  const dia = diaSemana(data), parte = parteDoDia(hora)
  if (!d[parte].includes(dia)) return d[parte === 'manhas' ? 'tardes' : 'manhas'].includes(dia) ? `${noDia(dia)} só pode de ${parte === 'manhas' ? 'tarde' : 'manhã'}` : 'Não costuma poder neste dia da semana'
  return undefined
}

/**
 * O mesmo, já a contar com o sítio. A saída por Zoom é só de quem a tem na ficha, e quem a tem pode nesse dia, porque foi
 * isso que lá se disse. Quem só faz essa não vai às outras.
 */
export function impedimentoAli(d: Pessoa, data: string, hora: string, { feriado, zoom }: { feriado: boolean; zoom: boolean }): string | undefined {
  if (zoom && !entra(d, ZOOM)) return 'Não costuma fazer a saída por Zoom'
  if (!zoom && entra(d, ZOOM) && !entra(d, SAIDAS)) return 'Só faz a saída por Zoom'
  return impedimento(d, data, hora, feriado, zoom)
}
export const impedimentoNoLugar = (e: Estado, d: Pessoa, dia: Dia, hora: string, indice: number) => impedimentoAli(d, dia.data, hora, { feriado: eDoFeriado(e, dia, hora), zoom: soDeAlguns(e, dia.locais[indice]) })

/** Quem está no testemunho público a essa hora não pode dirigir uma saída. */
export const noExpositor = (e: Pick<Estado, 'turnos'>, pessoa: string, data: string, hora: string) => e.turnos.find((t) => t.data === data && t.nomes.some((n) => n.d === pessoa) && apanha(hora, t.de, t.ate))
/** A saída que esta pessoa dirige enquanto dura um turno. */
export const dirigeEntre = (e: Pick<Estado, 'meses'>, pessoa: string, data: string, de: string, ate: string) => e.meses[data.slice(0, 7)]?.dias.filter((d) => d.data === data && !d.anulado).flatMap((d) => d.saidas).find((s) => s.nomes.some((n) => n.d === pessoa) && apanha(s.hora, de, ate))

export interface Uso { data: string; diaId: string; saidaId: string; indice: number; hora: string }

/** Todas as vezes que cada dirigente aparece, em todos os meses. Dias anulados não contam, e se foi outra pessoa conta essa. */
export function usos(meses: Record<string, Mes>): Map<string, Uso[]> {
  const m = new Map<string, Uso[]>()
  for (const mes of Object.values(meses))
    for (const dia of mes.dias) {
      if (dia.anulado) continue
      for (const s of dia.saidas)
        s.nomes.forEach((marcado, indice) => {
          const n = quemFoi(mes, s.id, marcado)
          if (n.d) m.set(n.d, [...(m.get(n.d) ?? []), { data: dia.data, diaId: dia.id, saidaId: s.id, indice, hora: s.hora }])
        })
    }
  for (const l of m.values()) l.sort((a, b) => a.data.localeCompare(b.data))
  return m
}

const indiceMes = (chave: string) => { const { ano, mes } = partesMes(chave); return ano * 12 + mes }

interface EmContas { /** Dias a contar de uma data fixa. */ n: number; mes: number; semana: number; dia: number }
const contas = new Map<string, EmContas>()
/** Uma data já em números. Uma proposta faz milhares destas contas, sempre com as mesmas datas. */
function emContas(iso: string): EmContas {
  let c = contas.get(iso)
  if (!c) {
    const dia = diaSemana(iso), n = diasEntre('2000-01-01', iso)
    contas.set(iso, (c = { n, mes: indiceMes(iso.slice(0, 7)), semana: n - ((dia + 6) % 7), dia }))
  }
  return c
}

export interface Candidato {
  pessoa: Pessoa
  custo: number
  impedido?: string
  noMes: number
  /** Saídas nos seis meses anteriores. */
  recentes: number
  /** Data da saída mais próxima antes desta. */
  ultima?: string
  mesmoDia: boolean
  mesmaSemana: boolean
  /** A saída mais próxima, antes ou depois, que não deixa passar o descanso combinado. */
  perto?: { data: string; dias: number }
  /** Pelos programas já feitos, quase nunca sai nesta altura. Diz qual. */
  estranho?: string
  /** Não é de nenhum dos grupos que saem deste lugar. Diz de qual é. */
  deFora?: string
  /** Começou a dirigir há pouco, ou voltou depois de muito tempo parado. */
  novo?: Novo
  /** E ainda tem outra saída perto desta. */
  cedo: boolean
}

/** Os meses de que se fala, em frases como 3 vezes em seis meses. */
export const MEMORIA = 6
/** Os meses anteriores que entram na conta de quem tem dirigido mais. Os mais antigos pesam cada vez menos. */
const ANO = 12

/**
 * Quem começou a dirigir há menos de três meses, ou voltou depois de muito tempo parado, tem poucas saídas e por isso parecia
 * sempre o mais indicado. Não está em dívida com ninguém. Conta como quem dirige o normal, e descansa entre uma e a seguinte.
 */
const COMECO = 2
/** Cinco semanas, para não ir logo no mês a seguir a estrear-se no fim do anterior. */
const DESCANSO = 35
const CEDO = 600
/** Até três saídas ainda se está a começar. Com mais, é alguém que voltou. */
const POUCAS = 3
const PARADO = 2

export type Novo = 'começou' | 'voltou'
export interface Ritmo {
  novos: Map<string, Novo>
  /** Quanto pesa, em média, o que os outros dirigiram no último ano. */
  medio: number
  /** O que se conta a cada um pelos meses do último ano em que não dirigia, por ainda não ter começado ou ter estado parado. É o que os outros fizeram nesses meses. */
  antes: Map<string, number>
}
export function ritmo(e: Pick<Estado, 'pessoas'>, mapa: Map<string, Uso[]>, chave: string): Ritmo {
  const mes = indiceMes(chave), novos: Ritmo['novos'] = new Map(), antes: Ritmo['antes'] = new Map()
  const deles = e.pessoas.filter((p) => escolhivel(p) && dirige(p)).map((p) => {
    const l = (mapa.get(p.id) ?? []).map((u) => mes - indiceMes(u.data.slice(0, 7))).filter((atras) => atras > 0)
    return { id: p.id, l, desde: Math.max(0, ...l) }
  })
  let medio = 0, outros = 0
  for (const { id, l } of deles) {
    if (!l.some((atras) => atras > COMECO && atras <= MEMORIA)) { novos.set(id, l.length > POUCAS ? 'voltou' : 'começou'); continue }
    outros++
    for (const atras of l) medio += pesoDe(atras)
  }
  // Um mês sem nenhuma é normal. Só se diz que esteve parado se, no tempo todo seguido sem ir, os outros já tivessem ido umas duas vezes.
  const cada = Array.from({ length: ANO + 1 }, (_, atras) => { const ja = deles.filter((x) => atras && x.desde >= atras); return ja.length ? ja.reduce((s, x) => s + x.l.filter((a) => a === atras).length, 0) / ja.length : 0 })
  for (const x of deles) {
    let total = 0
    for (let atras = ANO; atras > 0; atras--) {
      let seguidos = 0, peso = 0
      const fim = atras
      for (; atras > 0 && !x.l.includes(atras); atras--) { seguidos += cada[atras]; peso += cada[atras] * pesoDe(atras) }
      if (seguidos >= PARADO || (fim > x.desde && peso)) total += peso
    }
    if (total) antes.set(x.id, total)
  }
  // Numa app acabada de estrear estão todos a começar, e não há com quem comparar.
  return novos.size > outros ? { novos: new Map(), medio: 0, antes } : { novos, medio: outros ? medio / outros : 0, antes }
}
const pesoDe = (atras: number) => (atras > 0 && atras <= ANO ? (ANO + 1 - atras) / ANO : 0)

/** O que se sabe de um lugar antes de olhar para as pessoas. */
interface DoLugar { /** Os grupos que saem dali. Sem nenhum, é de todos. */ grupos: string[]; feriado: boolean; /** É uma casa, com grupos dela, mesmo que nenhum desses grupos dirija. */ casa: boolean; /** É a saída por Zoom, que é só de quem a tem na ficha. */ zoom: boolean }
function doLugar(e: Estado, dia: Dia, saida: Saida, indice: number): DoLugar {
  const g = gruposDoLugar(e, dia, indice, saida.hora)
  // Enquanto ninguém desses grupos dirigir saídas, a casa é de todos. Senão eram todos de fora e isso não ajudava a escolher.
  const grupos = e.pessoas.some((d) => entra(d, SAIDAS) && g.includes(grupoDe(e, d)?.id ?? '')) ? g : []
  return { grupos, feriado: eDoFeriado(e, dia, saida.hora), casa: g.length > 0, zoom: soDeAlguns(e, dia.locais[indice]) }
}

/** Quem é de outro grupo só vai quando não há ninguém livre dos grupos dali. Pesa mais do que tudo o resto junto. */
const OUTRO_GRUPO = 9000
/**
 * Quanto pesa fugir ao costume. Foi acertado a refazer seis meses já feitos só com o que havia antes de cada um. Com isto a
 * proposta põe as pessoas onde elas costumam ir, e sem isto só o fazia em metade dos lugares.
 */
const COSTUME = 240
/** Quanto pesa o que cada um já dirigiu no último ano, para no fim do ano todos terem ido mais ou menos as mesmas vezes. */
const CARGA = 90, DESVIO = 2
/** E quanto pesa repetir a mesma altura da semana, para cada um ir variando entre os sítios do costume. A partir de certa altura é esse o costume, e já não pesa mais. */
const VARIAR = 20, MUITAS = 5
/** Na saída por Zoom são só duas ou três pessoas, e vão uma de cada vez. Pesa sobretudo quem foi à última. */
const VARIAR_ZOOM = 400
/**
 * As saídas de cada um devem ficar bem espalhadas, e não duas perto e depois nenhuma durante muito tempo. Daqui para baixo
 * cada dia a menos pesa mais do que o anterior. Simulado um ano para a frente com os programas verdadeiros, as voltas com
 * menos de três semanas passaram a ser um terço das que eram.
 */
const ESPACO = 35, APERTO = 4
/** Quanto pesa ir em duas semanas seguidas, para quando se escolhe um descanso mais curto. */
const SEGUIDAS = 90
/**
 * Quem dirigiu há menos do que o descanso só volta se não houver mais ninguém. Pesa mais do que o costume e do que ir uma
 * segunda vez no mês, e menos do que os grupos das casas. Foi quem fazia os programas que o disse, e em um ano só fugiu a
 * isto uma vez em cada dez. Quando não há gente que chegue, voltar um dia ou dois mais cedo custa pouco mais do que isto, e
 * voltar na mesma semana custa muito mais.
 */
const SEM_DESCANSO = 800, EM_CIMA = 7000
export const DESCANSO_PADRAO = 2
export const semanasDescanso = (e: Pick<Estado, 'opcoes'>) => e.opcoes.descanso ?? DESCANSO_PADRAO
/** De um domingo ao sábado de duas semanas depois vão 13 dias, e para toda a gente são duas semanas. */
export const semDescanso = (e: Pick<Estado, 'opcoes'>, dias: number) => dias > 0 && dias < semanasDescanso(e) * 7 - 1
export const dizSemanas = (n: number) => (n === 1 ? '1 semana' : `${n} semanas`)
export const dizDias = (n: number) => (n === 1 ? '1 dia' : `${n} dias`)

/** A partir daqui já se pode dizer que a pessoa não costuma ir. */
const ESTRANHO = 1.5

/** A razão de quem se pediu para ficar de fora da proposta. */
export const EVITADO = 'Pediste para evitar neste mês'

/** O que se sabe desta pessoa para este lugar e não muda com o resto do mês. */
interface Fixo { impedido?: string; deFora?: string; /** Quanto foge ao costume dela. */ estranho: number }
function fixoDe(d: Pessoa, dia: Dia, saida: Saida, indice: number, e: Estado, { grupos, feriado, casa, zoom }: DoLugar, c: Costumes, meu?: { id: string; nome: string }): Fixo {
  let impedido = impedimentoAli(d, dia.data, saida.hora, { feriado, zoom })
  if (!impedido && noExpositor(e, d.id, dia.data, saida.hora)) impedido = 'Está no testemunho público a essa hora'
  if (!impedido && respostaDe(e.respostas, { data: dia.data, hora: saida.hora, saida: saida.id, indice }, d.id)?.pode === false) impedido = 'Avisou que não pode'
  if (!impedido && e.meses[dia.data.slice(0, 7)]?.evitar?.includes(d.id)) impedido = EVITADO
  return {
    impedido, deFora: grupos.length && !grupos.includes(meu?.id ?? '') ? (meu ? `É do ${meu.nome}` : 'Ainda não tem grupo') : undefined,
    // Numa que é só de algumas pessoas, quem está na lista vai, mesmo que ainda nunca lá tenha ido.
    estranho: zoom ? 0 : feriado ? foraDoFeriado(c, nomeacaoDe(d, e.cargos)) : foraDoCostume(c, d.id, dia, saida.hora, indice, casa),
  }
}

/** Quão indicada é esta pessoa para este lugar. Quanto menor o custo, melhor. */
function avaliar(d: Pessoa, mapa: Map<string, Uso[]>, dia: Dia, saida: Saida, indice: number, e: Estado, { feriado, zoom }: DoLugar, r: Ritmo, fixo: Fixo): Candidato {
  const hoje = emContas(dia.data), parte = parteDoDia(saida.hora)
  let noMes = 0, recentes = 0, peso = 0, iguais = 0, distancia = 84, mesmoDia = false, mesmaSemana = false
  let ultima: string | undefined, vizinha: string | undefined
  for (const u of mapa.get(d.id) ?? []) {
    if (u.saidaId === saida.id && u.indice === indice) continue
    const x = emContas(u.data), atras = hoje.mes - x.mes
    if (atras === 0) noMes++
    if (atras > 0 && atras <= ANO) {
      if (atras <= MEMORIA) recentes++
      peso += pesoDe(atras)
      if (x.dia === hoje.dia && parteDoDia(u.hora) === parte) iguais += zoom ? 1 / atras : pesoDe(atras)
    }
    if (x.n < hoje.n && (!ultima || u.data > ultima)) ultima = u.data
    const dias = Math.abs(x.n - hoje.n)
    if (dias < distancia) { distancia = dias; vizinha = u.data }
    if (!dias) mesmoDia = true
    else if (x.semana === hoje.semana) mesmaSemana = true
  }
  const { deFora, estranho } = fixo, cheio = d.maxMes > 0 && noMes >= d.maxMes ? (d.maxMes === 1 ? 'Já tem a saída do mês' : `Já tem as ${d.maxMes} saídas do mês`) : undefined
  const novo = r.novos.get(d.id), cedo = !!novo && distancia < DESCANSO
  peso += r.antes.get(d.id) ?? 0
  if (novo) peso = Math.max(peso, r.medio)
  // Quem só pode numa altura da semana vai sempre mais, ou menos, do que os outros. Isso não se corrige a mandá-lo para onde nunca vai.
  const carga = Math.max(-DESVIO, Math.min(DESVIO, peso - r.medio))
  const perto = vizinha && semDescanso(e, distancia) ? { data: vizinha, dias: distancia } : undefined
  const junto = perto ? SEM_DESCANSO + (1 - distancia / (semanasDescanso(e) * 7)) ** 2 * EM_CIMA : mesmaSemana || distancia < 7 ? 160 : distancia < 14 ? SEGUIDAS : 0
  const aperto = (Math.max(0, ESPACO - distancia) ** 2 / ESPACO) * APERTO
  const custo = noMes * noMes * 100 + carga * CARGA + (zoom ? iguais * VARIAR_ZOOM : Math.min(iguais, MUITAS) * VARIAR) + aperto - distancia + estranho * COSTUME + (mesmoDia ? 1000 : 0) + junto + (cedo ? CEDO : 0) + (deFora ? OUTRO_GRUPO : 0)
  return { pessoa: d, custo, impedido: fixo.impedido ?? cheio, noMes, recentes, ultima, mesmoDia, mesmaSemana, perto, deFora, novo, cedo, estranho: estranho >= ESTRANHO ? (feriado ? 'Nos feriados costuma ir outra pessoa' : `Não costuma ir ${noDia(diaSemana(dia.data)).toLowerCase()} ${parte === 'manhas' ? 'de manhã' : 'de tarde'}`) : undefined }
}

/** Ordena quem dirige do mais indicado para o menos, para um lugar concreto. */
export function candidatos(estado: Estado, mapa: Map<string, Uso[]>, dia: Dia, saida: Saida, indice: number): Candidato[] {
  const l = doLugar(estado, dia, saida, indice), c = costumes(estado, dia.data.slice(0, 7)), r = ritmo(estado, mapa, dia.data.slice(0, 7))
  return estado.pessoas
    .filter((d) => entra(d, SAIDAS) || (l.zoom && entra(d, ZOOM)))
    .map((d) => avaliar(d, mapa, dia, saida, indice, estado, l, r, fixoDe(d, dia, saida, indice, estado, l, c, grupoDe(estado, d))))
    .sort((a, b) => Number(!!a.impedido) - Number(!!b.impedido) || a.custo - b.custo || a.pessoa.nome.localeCompare(b.pessoa.nome, 'pt'))
}

export const dizNovo = (n: Novo) => (n === 'começou' ? 'Está a começar' : 'Voltou há pouco')
export const haQuanto = (ultima: string, data: string) => { const s = Math.round(diasEntre(ultima, data) / 7); return s <= 1 ? 'dirigiu há uma semana' : `dirigiu há ${s} semanas` }
const diaCurto = (iso: string) => `${deIso(iso).getDate()} de ${MESES[deIso(iso).getMonth()]}`
export const dizPerto = (p: { data: string; dias: number }, data: string) => (p.data < data ? `Dirigiu a ${diaCurto(p.data)}, só ${dizDias(p.dias)} antes` : `Volta a dirigir a ${diaCurto(p.data)}, só ${dizDias(p.dias)} depois`)
/** Frase curta que explica a sugestão. */
export function razao(c: Candidato, data: string): string {
  if (c.impedido) return c.impedido
  if (c.mesmoDia) return 'Já dirige neste dia'
  if (c.deFora) return c.deFora
  if (c.mesmaSemana) return 'Já dirige nesta semana'
  if (c.cedo) return `${dizNovo(c.novo!)} e ${c.ultima && diasEntre(c.ultima, data) < DESCANSO ? haQuanto(c.ultima, data) : 'já tem outra saída perto desta'}`
  if (c.perto) return dizPerto(c.perto, data)
  if (c.estranho) return c.estranho
  const partes: string[] = []
  if (c.noMes) partes.push(c.noMes === 1 ? '1 saída este mês' : `${c.noMes} saídas este mês`)
  if (c.ultima) {
    partes.push(haQuanto(c.ultima, data))
  } else if (!c.noMes) partes.push('Ainda não dirigiu')
  if (c.recentes && !c.noMes) partes.push(c.recentes === 1 ? '1 vez em seis meses' : `${c.recentes} vezes em seis meses`)
  const t = partes.join(', ')
  return t.charAt(0).toUpperCase() + t.slice(1)
}

export interface Troca { /** O outro lugar, e quem lá está. */ dia: Dia; saida: Saida; indice: number; /** Quem vem para aqui. */ vem: Candidato; /** Quem está aqui, visto no outro lugar. */ vai: Candidato; /** Como estão agora, um aqui e o outro lá. */ euAgora: Candidato; outroAgora: Candidato; ganho: number }
export type Reparo = 'perto' | 'cedo' | 'deFora' | 'estranho'
/** Coisas de que se avisa numa pessoa que até podia ir. */
export const reparos = (c: Candidato): Reparo[] => [(c.mesmaSemana || c.perto) && 'perto', c.cedo && 'cedo', c.deFora && 'deFora', c.estranho && 'estranho'].filter((x) => !!x) as Reparo[]
/**
 * Com quem é que quem está aqui podia trocar de dia, neste mês. Só entram trocas em que os dois podem, os dois descansam e
 * nenhum fica pior do que estava, e primeiro as que mais melhoram o conjunto.
 */
export function trocas(estado: Estado, chave: string, dia: Dia, saida: Saida, indice: number, hoje = paraIso(new Date())): Troca[] {
  const eu = estado.pessoas.find((p) => p.id === saida.nomes[indice]?.d), mes = estado.meses[chave]
  if (!eu || !mes) return []
  const mapa = usos(estado.meses), c = costumes(estado, chave), r = ritmo(estado, mapa, chave), aqui = doLugar(estado, dia, saida, indice), passou = dia.data < hoje
  const sem = (id: string, s: Saida, i: number) => (mapa.get(id) ?? []).filter((u) => u.saidaId !== s.id || u.indice !== i)
  const l: Troca[] = []
  for (const d of mes.dias) if (!d.anulado && (d.data < hoje) === passou) for (const s of d.saidas) s.nomes.forEach((n, i) => {
    const outro = n.d && n.d !== eu.id ? estado.pessoas.find((p) => p.id === n.d) : undefined
    if (!outro || (s.id === saida.id && i === indice)) return
    const la = doLugar(estado, d, s, i), de = (p: Pessoa, x: Dia, y: Saida, k: number, onde: DoLugar, m: Map<string, Uso[]>) => avaliar(p, m, x, y, k, estado, onde, r, fixoDe(p, x, y, k, estado, onde, c, grupoDe(estado, p)))
    const livre = new Map(mapa).set(eu.id, sem(eu.id, saida, indice)).set(outro.id, sem(outro.id, s, i))
    const vem = de(outro, dia, saida, indice, aqui, livre), vai = de(eu, d, s, i, la, livre)
    // Uma troca que deixe alguém sem descansar não ajuda. Para isso mais vale pôr outra pessoa.
    if ([vem, vai].some((x) => x.impedido || x.mesmoDia || x.mesmaSemana || x.perto)) return
    const euAgora = de(eu, dia, saida, indice, aqui, livre), outroAgora = de(outro, d, s, i, la, livre)
    if (reparos(vem).some((x) => !reparos(outroAgora).includes(x)) || reparos(vai).some((x) => !reparos(euAgora).includes(x))) return
    l.push({ dia: d, saida: s, indice: i, vem, vai, euAgora, outroAgora, ganho: euAgora.custo + outroAgora.custo - vem.custo - vai.custo })
  })
  const conta = (t: Troca) => reparos(t.vem).length + reparos(t.vai).length
  return l.sort((a, b) => conta(a) - conta(b) || b.ganho - a.ganho || a.dia.data.localeCompare(b.dia.data))
}

/** Deixa por atribuir o que a app tinha escolhido. O que foi posto à mão fica. */
export const largarDaApp = (mes: Mes) => { for (const d of mes.dias) for (const s of d.saidas) s.nomes = s.nomes.map((n) => (n.a && !d.anulado ? {} : n)) }

export interface Resultado { mes: Mes; preenchidos: number; porResolver: number }

/** Quantas vezes se baralha e se volta a tentar. Com mais do que isto quase nunca se encontra melhor. */
const TENTATIVAS = 8
/** Mais do que tudo o resto junto, para uma solução com isto nunca ficar. */
const NUNCA = 1e6
/** Até que dia do mês seguinte se olha. São as duas semanas do descanso. */
const A_SEGUIR = '15'

/** Números sempre iguais para a mesma semente, para a mesma proposta poder repetir-se. */
function acaso(semente: number) {
  let s = (semente * 2654435761) >>> 0 || 1
  return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296 }
}

/**
 * Preenche os lugares vazios. Nunca escolhe quem está ausente nem quem já dirige nesse dia.
 *
 * Numa casa escolhe entre os grupos que saem de lá, e só vai buscar alguém de outro se não houver ninguém livre desses.
 * Em todos os lugares prefere quem costuma ir a esse dia da semana, pelo que se vê nos programas do último ano.
 *
 * 1. Começa pelos lugares com menos gente disponível e dá cada um a quem tem dirigido menos,
 *    a contar com o último ano e com há quanto tempo foi a última vez.
 * 2. Depois experimenta pôr outra pessoa em cada lugar e trocar as de dois lugares. Só fica com o que melhora o mês inteiro,
 *    porque mudar uma saída também aproxima ou afasta as outras da mesma pessoa.
 * 3. No fim baralha alguns lugares e volta a tentar, para não se contentar com a primeira solução que parecia boa.
 *
 * Conta também com as duas primeiras semanas do mês seguinte, mas só nas saídas que pouca gente pode fazer, e depois deita
 * isso fora. Sem isso gastava no fim de um mês as únicas pessoas que podiam fazer a primeira do outro.
 *
 * Com `semente` devolve outra proposta igualmente justa, refazendo só o que tinha sido posto pela app.
 */
export function distribuir(estado: Estado, chave: string, semente = 0): Resultado {
  const mes = structuredClone(estado.meses[chave])
  const gente = estado.pessoas.filter(dirige)
  const grupo = new Map(gente.map((d) => [d.id, grupoDe(estado, d)])), evitar = new Set(mes.evitar)
  const sorte = acaso(semente)
  const gosto = new Map(gente.map((d, i) => [d.id, semente ? sorte() * 24 : i * 0.01]))
  if (semente) largarDaApp(mes)
  const osDe = (dias: Dia[]) => dias.filter((d) => !d.anulado).flatMap((dia) => dia.saidas.flatMap((saida) => saida.nomes.map((_, indice) => ({ dia, saida, indice }))))
  const segue = somarMeses(chave, 1), todos = [...osDe(mes.dias), ...osDe(structuredClone(estado.meses[segue] ?? mesDe(estado, segue)).dias.filter((d) => d.data < `${segue}-${A_SEGUIR}`))]
  const uso = (l: { dia: Dia; saida: Saida; indice: number }) => ({ data: l.dia.data, diaId: l.dia.id, saidaId: l.saida.id, saida: l.saida.id, indice: l.indice, hora: l.saida.hora })
  const lugares = todos
    .filter((l) => vazio(l.saida.nomes[l.indice]))
    .map((l) => {
      const onde = doLugar(estado, l.dia, l.saida, l.indice)
      return { ...l, onde, livres: gente.filter((d) => !evitar.has(d.id) && !impedimentoAli(d, l.dia.data, l.saida.hora, onde) && !noExpositor(estado, d.id, l.dia.data, l.saida.hora) && (!onde.grupos.length || onde.grupos.includes(grupo.get(d.id)?.id ?? '')) && respostaDe(estado.respostas, uso(l), d.id)?.pode !== false).length }
    })
    .filter((l) => l.dia.data < segue || l.livres * 3 <= gente.length)
    .sort((a, b) => a.livres - b.livres || a.dia.data.localeCompare(b.dia.data) || a.saida.hora.localeCompare(b.saida.hora) || a.indice - b.indice)
  type Lugar = (typeof lugares)[number]

  const mapa = usos({ ...estado.meses, [chave]: mes }), jeito = costumes(estado, chave), passo = ritmo(estado, mapa, chave)
  const pessoa = new Map(gente.map((d) => [d.id, d]))
  /** Os lugares deste mês em que cada um está, também os que foram postos à mão. */
  const tem = new Map<string, Posto[]>()
  type Posto = Pick<Lugar, 'dia' | 'saida' | 'indice' | 'onde'> & { fixos: Map<string, Fixo> }
  const postoDe = new Map(todos.map((l) => [`${l.saida.id} ${l.indice}`, { ...l, onde: doLugar(estado, l.dia, l.saida, l.indice), fixos: new Map() } as Posto]))
  const doPosto = (l: { saida: Saida; indice: number }) => postoDe.get(`${l.saida.id} ${l.indice}`)!
  for (const p of postoDe.values()) { const d = p.saida.nomes[p.indice].d; if (d && pessoa.has(d)) tem.set(d, [...(tem.get(d) ?? []), p]) }
  const fixo = (p: Posto, id: string) => { let f = p.fixos.get(id); if (!f) p.fixos.set(id, (f = fixoDe(pessoa.get(id)!, p.dia, p.saida, p.indice, estado, p.onde, jeito, grupo.get(id)))); return f }
  const por = (l: Lugar, id: string) => { l.saida.nomes[l.indice] = { d: id, a: 1 }; mapa.set(id, [...(mapa.get(id) ?? []), uso(l)]); tem.set(id, [...(tem.get(id) ?? []), doPosto(l)]) }
  const tirar = (l: Lugar, id: string) => { l.saida.nomes[l.indice] = {}; mapa.set(id, (mapa.get(id) ?? []).filter((u) => u.saidaId !== l.saida.id || u.indice !== l.indice)); const p = doPosto(l); tem.set(id, (tem.get(id) ?? []).filter((x) => x !== p)) }
  const pesar = (p: Posto, id: string) => avaliar(pessoa.get(id)!, mapa, p.dia, p.saida, p.indice, estado, p.onde, passo, fixo(p, id))
  const custo = (l: Lugar, id: string) => { const c = pesar(doPosto(l), id); return c.impedido || c.mesmoDia ? Infinity : c.custo + gosto.get(id)! }
  /** Quanto custa o mês inteiro desta pessoa. O que foi posto à mão conta, mas nunca impede nada. */
  const conta = (id: string) => {
    let soma = 0
    for (const p of tem.get(id) ?? []) { const c = pesar(p, id); if (p.saida.nomes[p.indice].a && (c.impedido || c.mesmoDia)) soma += NUNCA; soma += c.custo + gosto.get(id)! }
    return soma
  }

  const postos: Lugar[] = []
  const melhorPara = (l: Lugar) => {
    let melhor: string | undefined, menor = Infinity
    for (const d of gente) { const c = custo(l, d.id); if (c < menor) { menor = c; melhor = d.id } }
    return melhor
  }
  /** Se ninguém está livre, vê se alguém já posto noutro lugar pode vir para este, com outra pessoa a ficar no dele. */
  const encaixar = (l: Lugar, fundo: number): boolean => {
    const livre = melhorPara(l)
    if (livre) { por(l, livre); return true }
    for (const k of fundo ? [...postos] : []) {
      const d = k.saida.nomes[k.indice].d
      if (!d) continue
      tirar(k, d)
      if (custo(l, d) < Infinity) {
        por(l, d)
        if (encaixar(k, fundo - 1)) return true
        tirar(l, d)
      }
      por(k, d)
    }
    return false
  }
  const semNinguem: Lugar[] = []
  for (const l of lugares) { const melhor = melhorPara(l); if (melhor) { por(l, melhor); postos.push(l) } else semNinguem.push(l) }
  let porResolver = 0
  for (const l of semNinguem) if (encaixar(l, 2)) postos.push(l); else if (l.dia.data < segue) porResolver++

  const quem = (l: Lugar) => l.saida.nomes[l.indice].d!
  /** Faz a mudança e diz se o mês ficou melhor. Se não ficou, põe tudo como estava. */
  const tentar = (x: string, y: string, fazer: () => void, desfazer: () => void) => {
    const antes = conta(x) + conta(y)
    fazer()
    if (conta(x) + conta(y) < antes - 0.5) return true
    desfazer()
    return false
  }
  const trocar = (a: Lugar, b: Lugar) => { const x = quem(a), y = quem(b); tirar(a, x); tirar(b, y); por(a, y); por(b, x) }
  const melhorar = () => {
    for (let volta = 0, mudou = true; mudou && volta < 12; volta++) {
      mudou = false
      // Quem ficou de fora entra no lugar de quem vai duas vezes, se for mais indicado. As trocas só mexem em quem já lá está.
      for (const l of postos) for (const { id } of gente) {
        const x = quem(l)
        if (id === x || fixo(doPosto(l), id).impedido) continue
        if (tentar(x, id, () => { tirar(l, x); por(l, id) }, () => { tirar(l, id); por(l, x) })) mudou = true
      }
      for (let i = 0; i < postos.length; i++) for (let j = i + 1; j < postos.length; j++) {
        const a = postos[i], b = postos[j], x = quem(a), y = quem(b)
        if (x === y || fixo(doPosto(a), y).impedido || fixo(doPosto(b), x).impedido) continue
        if (tentar(x, y, () => trocar(a, b), () => trocar(a, b))) mudou = true
      }
    }
  }
  const total = () => [...new Set(postos.map(quem))].reduce((s, id) => s + conta(id), 0)
  melhorar()
  const dado = acaso(semente + 7), algum = () => postos[Math.floor(dado() * postos.length)]
  let melhor = total(), foto = postos.map(quem)
  for (let vez = 0; vez < TENTATIVAS && postos.length > 2; vez++) {
    for (let k = 0; k < 3; k++) { const a = algum(), b = algum(); if (quem(a) !== quem(b)) trocar(a, b) }
    melhorar()
    const agora = total()
    if (agora < melhor - 0.5) { melhor = agora; foto = postos.map(quem) }
    else { postos.forEach((l) => tirar(l, quem(l))); postos.forEach((l, i) => por(l, foto[i])) }
  }
  return { mes, preenchidos: postos.filter((l) => l.dia.data < segue).length, porResolver }
}

/** Volta mais cedo porque lhe marcaram outra em troca de uma a que não foi. A proposta não faz isto sozinha. */
export const trocaDe = (e: Estado, n: Nome | undefined, data: string, todas = usos(e.meses), f: Map<string, Falta[]> = faltas(e.meses)) =>
  n?.d && !n.a ? emTroca(f.get(n.d), (todas.get(n.d) ?? []).map((u) => u.data), data, (dias) => semDescanso(e, dias)) : undefined

export interface Aviso { nivel: 'falta' | 'erro' | 'atencao'; texto: string; curto: string; diaId: string; saidaId?: string; indice?: number }

const quando = (iso: string) => `dia ${deIso(iso).getDate()}`

/** O que falta resolver num mês. O que já passou não se discute, e por isso não aparece. */
export function verificar(estado: Estado, chave: string, hoje = paraIso(new Date())): Aviso[] {
  const mes = estado.meses[chave]
  if (!mes) return []
  const avisos: Aviso[] = [], todas = usos(estado.meses), faltaram = faltas(estado.meses)
  const porPessoa = new Map<string, { data: string; hora: string; diaId: string; saidaId: string; indice: number; nome: string }[]>()
  for (const dia of mes.dias) {
    if (dia.anulado || dia.data < hoje) continue
    const evento = semSaidaPor(estado, dia.data)
    if (evento) avisos.push({ nivel: 'atencao', texto: `No ${quando(dia.data)} há ${evento.nome} e está marcada uma saída`, curto: evento.nome, diaId: dia.id })
    for (const s of dia.saidas) {
      const r = reuniaoEmCima(estado, dia.data, s.hora)
      if (r) avisos.push({ nivel: 'atencao', texto: `A saída do ${quando(dia.data)} às ${s.hora} calha em cima da reunião das ${r.hora}`, curto: `Há reunião às ${r.hora}`, diaId: dia.id, saidaId: s.id })
      s.nomes.forEach((n, indice) => {
        const base = { diaId: dia.id, saidaId: s.id, indice }
        if (vazio(n)) {
          const onde = dia.locais.length > 1 && dia.locais[indice] ? `, ${dia.locais[indice]}` : ''
          avisos.push({ nivel: 'falta', texto: `Falta o dirigente do ${quando(dia.data)} às ${s.hora}${onde}`, curto: 'Falta o dirigente', ...base })
          return
        }
        const nome = textoNome(n, estado.pessoas)
        const d = n.d ? estado.pessoas.find((x) => x.id === n.d) : undefined
        const razaoNao = d && impedimentoNoLugar(estado, d, dia, s.hora, indice)
        if (razaoNao) avisos.push({ nivel: ausenteEm(d, dia.data) || parada(d) ? 'erro' : 'atencao', texto: `${nome} no ${quando(dia.data)}. ${razaoNao}`, curto: razaoNao, ...base })
        if (n.d && noExpositor(estado, n.d, dia.data, s.hora)) avisos.push({ nivel: 'erro', texto: `${nome} está no testemunho público no ${quando(dia.data)} à hora da saída das ${s.hora}`, curto: 'Está no testemunho público', ...base })
        if (n.d && respostaDe(estado.respostas, { data: dia.data, hora: s.hora, saida: s.id, indice }, n.d)?.pode === false) avisos.push({ nivel: 'erro', texto: `${nome} avisou que não pode no ${quando(dia.data)} às ${s.hora}`, curto: 'Avisou que não pode', ...base })
        const deles = d ? gruposDoLugar(estado, dia, indice, s.hora) : [], meu = d && grupoDe(estado, d)
        if (meu && deles.length && !deles.includes(meu.id)) avisos.push({ nivel: 'atencao', texto: `${nome} é do ${meu.nome} e ${dia.locais[indice] || 'dali'} é ${deles.length === 1 ? 'do' : 'dos grupos'} ${juntarPalavras(gruposPorOrdem(estado).filter((g) => deles.includes(g.id)).map((g) => (deles.length === 1 ? g.nome : g.nome.replace(/^grupo /i, ''))))}, no ${quando(dia.data)}`, curto: `É do ${meu.nome}`, ...base })
        // A última antes desta, mesmo que tenha sido no mês anterior.
        const antes = n.d ? (todas.get(n.d) ?? []).filter((u) => u.data < dia.data).at(-1) : undefined, dias = antes ? diasEntre(antes.data, dia.data) : 0
        if (antes && semDescanso(estado, dias) && !trocaDe(estado, n, dia.data, todas, faltaram)) avisos.push({ nivel: 'atencao', texto: `${nome} no ${quando(dia.data)}. Só ${dias === 1 ? 'passou' : 'passaram'} ${dizDias(dias)} desde a saída de ${diaCurto(antes.data)}`, curto: `${dizDias(dias)} depois da anterior`, ...base })
        const k = n.d ?? nome.trim().toLocaleLowerCase('pt')
        porPessoa.set(k, [...(porPessoa.get(k) ?? []), { data: dia.data, hora: s.hora, nome, ...base }])
      })
    }
  }
  for (const lista of porPessoa.values())
    for (let i = 1; i < lista.length; i++) {
      const anterior = lista.slice(0, i).find((x) => x.data === lista[i].data)
      if (!anterior) continue
      const { nome, data, hora, diaId, saidaId, indice } = lista[i]
      const junto = anterior.hora === hora
      avisos.push({
        nivel: junto ? 'erro' : 'atencao',
        texto: junto ? `${nome} está em dois sítios no ${quando(data)} às ${hora}` : `${nome} dirige duas vezes no ${quando(data)}`,
        curto: junto ? 'Em dois sítios à mesma hora' : 'Duas vezes neste dia',
        diaId, saidaId, indice,
      })
    }
  const peso = { erro: 0, falta: 1, atencao: 2 }
  return avisos.sort((a, b) => peso[a.nivel] - peso[b.nivel])
}

/** Troca os números internos pelos nomes, para o PDF abrir em qualquer aparelho. A versão publicada não vai, porque só diz respeito a este. */
export const mesComNomes = (mes: Mes, e: Estado): Mes => ({
  chave: mes.chave,
  dias: mes.dias.map((d) => ({ ...d, saidas: d.saidas.map((s) => ({ ...s, nomes: s.nomes.map((n) => (vazio(n) ? {} : { t: textoNome(n, e.pessoas) })) })) })),
})
