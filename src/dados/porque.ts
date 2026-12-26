import { deIso, diaSemana, DIAS, diasEntre, inicioSemana, juntarPalavras, MESES, nomeMes, parteDoDia } from './calendario'
import { eInativo, parada } from './cargos'
import { costumes, nomeacaoDe, vagaDe, casaDe, type Costumes } from './costume'
import { noDia } from './disponivel'
import { ausenteEm, candidatos, dizNovo, dizPerto, dizSemanas, impedimentoNoLugar, ritmo, semanasDescanso, semDescanso, trocaDe, trocas, usos, type Candidato, type Novo, type Troca, type Uso } from './distribuir'
import { grupoDe } from './grupos'
import { dizDia, faltas, porCompensar, type Falta } from './idas'
import { eDoFeriado, gruposDoLugar } from './horario'
import { dirige, entra, soDeAlguns, ZOOM } from './participa'
import type { Dia, Estado, Nome, Pessoa, Saida } from './tipos'

/*
 * Porque é que a proposta escolheu cada um. Não é o registo das contas, é o que se confirma a olhar para o mês feito, e por
 * isso continua certo depois de se mudar um nome à mão. Só se diz o que for mesmo verdade.
 */

export interface Porque { data: string; hora: string; local: string; diaId: string; saidaId: string; indice: number; pessoa: Pessoa; daApp: boolean; razoes: string[] }
export interface Explicacao { geral: string[]; fora: { pessoa: Pessoa; razao: string }[]; nomes: Porque[] }

const vezes = (n: number) => (n === 1 ? '1 vez' : `${n} vezes`)
const dia = (iso: string) => `${deIso(iso).getDate()} de ${MESES[deIso(iso).getMonth()]}`

/** O que os programas do último ano dizem desta pessoa neste lugar. */
function doCostume(c: Costumes, p: Pessoa, d: Dia, s: Saida, indice: number, casa: boolean): string | undefined {
  const neste = c.feitas.get(`${p.id} ${vagaDe(d.data, s.hora)}`) ?? 0, aqui = casa ? c.feitas.get(`${p.id} ${casaDe(d.locais[indice])}`) ?? 0 : 0
  return aqui >= 2 ? `Já dirigiu ali ${vezes(aqui)} no último ano` : neste >= 2 ? `Costuma ir ${noDia(diaSemana(d.data)).toLowerCase()} ${parteDoDia(s.hora) === 'manhas' ? 'de manhã' : 'de tarde'}, ${vezes(neste)} no último ano` : undefined
}
const doGrupo = (e: Estado, p: Pessoa, d: Dia, s: Saida, indice: number) => {
  const meu = grupoDe(e, p)
  return meu && gruposDoLugar(e, d, indice, s.hora).includes(meu.id) ? `É do ${meu.nome}, que sai ${d.locais[indice] ? `na ${d.locais[indice]}` : 'dali'}` : undefined
}

/** A saída por Zoom é só de quem a tem na ficha. */
const doZoom = (e: Estado, p: Pessoa, d: Dia, indice: number) => {
  if (!soDeAlguns(e, d.locais[indice]) || !entra(p, ZOOM)) return undefined
  const n = e.pessoas.filter((x) => entra(x, ZOOM)).length
  return n === 1 ? 'É a única pessoa que faz a saída por Zoom' : `É uma das ${n} pessoas que fazem a saída por Zoom`
}

/** Uma saída que lhe calhava e a que não foi, se depois dela ainda não dirigiu outra. */
const emFalta = (f: Falta[] | undefined, c: Candidato, data: string) => { const x = porCompensar(f, data, c.ultima); return x && `Estava marcado a ${dizDia(x.data)} e não foi` }

/** Foi posto à mão, mais cedo do que o costume, para compensar uma a que não foi. */
export const emTrocaDe = (e: Estado, n: Nome | undefined, data: string) => { const x = trocaDe(e, n, data); return x && `É em troca de ${dizDia(x.data)}, a que não foi` }

export interface Sugestao { c: Candidato; /** Porque é boa ideia. */ razoes: string[]; /** O que convém saber antes de escolher. */ contra: string[] }
/** O que convém saber desta pessoa neste lugar. */
const cuidados = (c: Candidato, data: string): string[] => [
  c.perto ? dizPerto(c.perto, data) : c.mesmaSemana && 'Já dirige nesta semana',
  c.cedo && !c.perto && `${dizNovo(c.novo!)}, convém descansar mais tempo`,
  c.deFora && `${c.deFora}, que não sai dali`.replace('Ainda não tem grupo, que não sai dali', 'Ainda não tem grupo'),
  c.estranho,
].filter((x) => !!x) as string[]

/** Quem melhor podia ir para este lugar em vez de quem lá está, e porquê cada um. */
export function sugestoes(e: Estado, d: Dia, s: Saida, indice: number, lista: Candidato[], mapa: Map<string, Uso[]>, quantas = 3): Sugestao[] {
  const c = costumes(e, d.data.slice(0, 7)), casa = gruposDoLugar(e, d, indice, s.hora).length > 0, feriado = eDoFeriado(e, d, s.hora), mes = nomeMes(d.data.slice(0, 7)), f = faltas(e.meses)
  const livres = lista.filter((x) => !x.impedido && !x.mesmoDia), atual = s.nomes[indice]?.d
  const media = livres.length ? livres.reduce((n, x) => n + x.recentes, 0) / livres.length : 0
  // Quem foi há pouco, está a começar ou é da outra casa só se sugere se não houver mais ninguém. Continua na lista, mais abaixo.
  const outros = livres.filter((x) => x.pessoa.id !== atual), certos = outros.filter((x) => !x.perto && !x.mesmaSemana && !x.cedo && !x.deFora)
  return (certos.length ? certos : outros).slice(0, quantas).map((x) => {
    const p = x.pessoa, outras = (mapa.get(p.id) ?? []).filter((u) => u.saidaId !== s.id || u.indice !== indice), seguinte = outras.find((u) => u.data > d.data)?.data
    const semanas = x.ultima ? Math.round(diasEntre(x.ultima, d.data) / 7) : 0, r: (string | undefined)[] = [doGrupo(e, p, d, s, indice), doZoom(e, p, d, indice), feriado ? undefined : doCostume(c, p, d, s, indice, casa)]
    if (!x.perto && !x.mesmaSemana) {
      if (!x.ultima) r.push('Ainda não dirigiu nenhuma saída')
      else r.push(`${x.novo ? `${dizNovo(x.novo)}, e` : semanas >= 3 ? 'Já não dirige há' : 'Passaram'}${x.novo ? ' passaram' : ''} ${dizSemanas(semanas)}${semanas >= 3 && !x.novo ? '' : ' desde a última'}${seguinte ? `, e depois só vai a ${dia(seguinte)}` : ''}`)
    }
    r.push(emFalta(f.get(p.id), x, d.data), x.noMes ? undefined : `Ainda não vai nenhuma vez em ${mes}`)
    if (!x.novo && livres.length > 2 && x.recentes <= media - 1) r.push(`Em seis meses dirigiu ${vezes(x.recentes)}, menos do que os outros que podiam`)
    return { c: x, razoes: r.filter((t) => !!t) as string[], contra: [x.noMes ? `Fica com ${x.noMes + 1} saídas em ${mes}` : '', ...cuidados(x, d.data)].filter(Boolean) }
  })
}

export interface TrocaExplicada extends Troca { quando: string; razoes: string[]; contra: string[] }
/** As melhores trocas de dia entre quem está aqui e outra pessoa do mesmo mês, e porquê. */
export function trocasExplicadas(e: Estado, chave: string, d: Dia, s: Saida, indice: number, quantas = 3): TrocaExplicada[] {
  const l = trocas(e, chave, d, s, indice).slice(0, quantas), c = costumes(e, chave)
  return l.map((t) => {
    const eu = t.vai.pessoa, outro = t.vem.pessoa, n = (iso: string) => `dia ${deIso(iso).getDate()}`, casa = (x: Dia, y: Saida, i: number) => gruposDoLugar(e, x, i, y.hora).length > 0
    const local = t.dia.locais[t.indice], quando = `${n(t.dia.data)}, ${DIAS[deIso(t.dia.data).getDay()]} às ${t.saida.hora}${local ? `, ${local}` : ''}`
    const r = [t.dia.data === d.data ? `${outro.nome} vem para as ${s.hora} e ${eu.nome} passa para as ${t.saida.hora}, no mesmo dia` : `${outro.nome} vem para o ${n(d.data)} e ${eu.nome} passa para o ${n(t.dia.data)}`]
    if (t.euAgora.impedido) r.push(`${eu.nome} deixa de estar numa altura em que não pode`)
    if (t.outroAgora.impedido) r.push(`${outro.nome} também deixa de estar numa altura em que não pode`)
    const solta = [t.euAgora.perto && !t.vai.perto && eu.nome, t.outroAgora.perto && !t.vem.perto && outro.nome].filter((x) => !!x) as string[]
    const descanso = semanasDescanso(e)
    if (solta.length) r.push(`${juntarPalavras(solta)} ${solta.length === 1 ? 'passa' : 'passam'} a descansar o tempo combinado`)
    else if (descanso) r.push(`Os dois continuam com ${dizSemanas(descanso)} ou mais entre saídas`)
    const h = eDoFeriado(e, d, s.hora) ? undefined : doCostume(c, outro, d, s, indice, casa(d, s, indice))
    if (h) r.push(`${outro.nome} ${h.charAt(0).toLowerCase()}${h.slice(1)}`)
    r.push('Ninguém fica com mais saídas do que tinha')
    const de = (x: Candidato, data: string) => cuidados(x, data).map((y) => (y.startsWith('Nos feriados') ? `${y}, e não ${x.pessoa.nome}` : `${x.pessoa.nome} ${y.charAt(0).toLowerCase()}${y.slice(1)}`))
    return { ...t, quando, razoes: r, contra: [...de(t.vem, d.data), ...de(t.vai, t.dia.data)] }
  })
}

/** As razões de uma pessoa num lugar, da que mais pesou para a que menos pesou. */
export function razoesDe(e: Estado, d: Dia, s: Saida, indice: number, lista: Candidato[] = candidatos(e, usos(e.meses), d, s, indice), c: Costumes = costumes(e, d.data.slice(0, 7))): string[] {
  const eu = lista.find((x) => x.pessoa.id === s.nomes[indice]?.d)
  if (!eu) return []
  const r: string[] = [], outros = lista.filter((x) => x !== eu && !x.impedido && !x.mesmoDia), livres = eu.deFora ? outros : outros.filter((x) => !x.deFora)
  const p = eu.pessoa, casa = gruposDoLugar(e, d, indice, s.hora), feriado = eDoFeriado(e, d, s.hora), dali = doGrupo(e, p, d, s, indice)
  if (dali) r.push(dali)
  else if (eu.deFora && casa.length) r.push(`${eu.deFora}, e não havia ninguém livre dos grupos dali`)
  const zoom = doZoom(e, p, d, indice)
  if (zoom) r.push(zoom)
  if (!livres.length && !zoom?.startsWith('É a única')) r.push(zoom ? 'Das outras, nenhuma podia' : 'Mais ninguém podia')

  if (feriado) { if ((c.nosFeriados.get(nomeacaoDe(p, e.cargos)) ?? 0) > c.feriados / 2) r.push('Nos feriados tem ido quem tem a mesma responsabilidade') }
  else { const h = doCostume(c, p, d, s, indice, casa.length > 0); if (h) r.push(h) }

  const semanas = eu.ultima ? Math.round(diasEntre(eu.ultima, d.data) / 7) : 0
  if (!eu.ultima) r.push('Ainda não tinha dirigido')
  else if (eu.novo) r.push(eu.cedo ? `${dizNovo(eu.novo)}, mas não havia ninguém mais indicado` : `${dizNovo(eu.novo)} e já passaram ${semanas} semanas desde a última`)
  else if (semanas >= 3) r.push(`Já não dirigia há ${semanas} semanas`)
  // Só se diz de quem vai pela segunda vez, senão aparecia nos dois lugares.
  const troca = emTrocaDe(e, s.nomes[indice], d.data), falta = !troca && emFalta(faltas(e.meses).get(p.id), eu, d.data)
  if (troca || falta) r.push((troca || falta) as string)
  if (eu.perto && eu.perto.data < d.data) r.push(livres.every((x) => x.perto || x.mesmaSemana) ? `${dizPerto(eu.perto, d.data)}, porque os outros que podiam também foram há pouco` : dizPerto(eu.perto, d.data))

  const media = livres.length ? livres.reduce((n, x) => n + x.recentes, 0) / livres.length : 0
  if (!eu.novo && livres.length >= 2 && eu.recentes <= media - 1.5) r.push(`Em seis meses dirigiu ${vezes(eu.recentes)}, e os outros que podiam ${vezes(Math.round(media))} em média`)

  // Só na segunda vez, que é a que pede explicação.
  if (eu.noMes && livres.length && eu.ultima?.startsWith(d.data.slice(0, 7))) {
    const menos = livres.filter((x) => x.noMes < eu.noMes)
    if (!menos.length) r.push('Vai mais do que uma vez porque os outros que podiam também já vão neste mês')
    else if (menos.every((x) => x.estranho || x.mesmaSemana || x.cedo || x.deFora || x.perto || (x.ultima && diasEntre(x.ultima, d.data) < 14))) r.push('Vai mais do que uma vez porque os outros que podiam não costumam ir nesta altura ou tinham outra saída perto')
  }
  return r
}

/** Porque é que quem dirige não aparece neste mês. */
function porqueFora(e: Estado, chave: string, p: Pessoa, media: number, novo: Novo | undefined, ultima: string | undefined, recentes: number): string {
  const m = e.meses[chave], lugares = m.dias.filter((d) => !d.anulado).flatMap((d) => d.saidas.flatMap((s) => s.nomes.map((_, i) => ({ d, s, i })))), meu = grupoDe(e, p)?.id ?? ''
  if (parada(p)) return eInativo(p) ? 'É publicador inativo' : 'Está em pausa'
  if (m.evitar?.includes(p.id)) return 'Pediste para evitar'
  const pode = lugares.filter(({ d, s, i }) => { const g = gruposDoLugar(e, d, i, s.hora); return (!g.length || g.includes(meu)) && !impedimentoNoLugar(e, p, d, s.hora, i) })
  if (!pode.length) return lugares.every(({ d }) => ausenteEm(p, d.data)) ? 'Está fora o mês todo' : 'Não pode em nenhum destes dias'
  if (novo && ultima) return `${dizNovo(novo)}, e a última foi a ${dia(ultima)}`
  const partes: string[] = []
  if (pode.length <= lugares.length / 3) partes.push(`Só podia em ${pode.length} das ${lugares.length} saídas`)
  if (recentes > media + .5) partes.push(`Em seis meses dirigiu ${vezes(recentes)}, mais do que a média`)
  if (ultima && diasEntre(ultima, `${chave}-01`) <= 14) partes.push(`Dirigiu a ${dia(ultima)}`)
  return partes.length ? partes.join('. ') : 'Desta vez calhou a outras pessoas'
}

export function explicar(e: Estado, chave: string): Explicacao {
  const m = e.meses[chave], mapa = usos(e.meses), c = costumes(e, chave), novos = ritmo(e, mapa, chave).novos
  const nomes: Porque[] = [], porPessoa = new Map<string, string[]>()
  let total = 0
  for (const d of m.dias) if (!d.anulado) for (const s of d.saidas) s.nomes.forEach((n, indice) => {
    total++
    const pessoa = n.d && e.pessoas.find((p) => p.id === n.d)
    if (!pessoa) return
    porPessoa.set(pessoa.id, [...(porPessoa.get(pessoa.id) ?? []), d.data])
    nomes.push({ data: d.data, hora: s.hora, local: d.locais[indice] ?? '', diaId: d.id, saidaId: s.id, indice, pessoa, daApp: !!n.a, razoes: razoesDe(e, d, s, indice, candidatos(e, mapa, d, s, indice), c) })
  })
  const gente = e.pessoas.filter(dirige), antes = (p: Pessoa) => (mapa.get(p.id) ?? []).filter((u) => u.data < `${chave}-01`)
  const seis = (p: Pessoa) => antes(p).filter((u) => mesesEntre(u.data.slice(0, 7), chave) <= 6).length
  const media = gente.length ? gente.reduce((n, p) => n + seis(p), 0) / gente.length : 0

  const geral = [`${total === 1 ? '1 saída' : `${total} saídas`} ${porPessoa.size === 1 ? 'para 1 pessoa' : `repartidas por ${porPessoa.size} pessoas`}.`, 'A app pôs cada um em alturas em que pode e, sempre que deu, naquelas em que costuma ir.', 'Passou à frente quem tem dirigido menos nos últimos seis meses e quem já não ia há mais tempo.']
  const repete = (perto: (a: string, b: string) => boolean) => [...porPessoa].filter(([id]) => { const l = [...new Set((mapa.get(id) ?? []).map((u) => u.data))].sort(); return l.slice(1).some((x, i) => x.startsWith(chave) && perto(l[i], x)) }).map(([id]) => e.pessoas.find((p) => p.id === id)!.nome)
  const naSemana = repete((a, b) => inicioSemana(a) === inicioSemana(b)), n = semanasDescanso(e), seguidas = repete((a, b) => (n ? semDescanso(e, diasEntre(a, b)) : diasEntre(a, b) < 14))
  if (porPessoa.size) geral.push(naSemana.length ? `${juntarPalavras(naSemana)} ${naSemana.length === 1 ? 'dirige' : 'dirigem'} duas vezes na mesma semana.` : seguidas.length ? `Ninguém dirige duas vezes na mesma semana, mas ${juntarPalavras(seguidas)} ${seguidas.length === 1 ? 'volta' : 'voltam'} ${n ? `antes de ${dizSemanas(n)}` : 'na semana a seguir'}.` : n ? `Entre duas saídas da mesma pessoa ${n === 1 ? 'passa' : 'passam'} sempre pelo menos ${dizSemanas(n)}.` : 'Ninguém vai em duas semanas seguidas.')
  return {
    geral, nomes,
    fora: gente.filter((p) => !porPessoa.has(p.id)).map((pessoa) => ({ pessoa, razao: porqueFora(e, chave, pessoa, media, novos.get(pessoa.id), antes(pessoa).at(-1)?.data, seis(pessoa)) })).sort((a, b) => a.pessoa.nome.localeCompare(b.pessoa.nome, 'pt')),
  }
}
const mesesEntre = (a: string, b: string) => (Number(b.slice(0, 4)) - Number(a.slice(0, 4))) * 12 + Number(b.slice(5)) - Number(a.slice(5))
