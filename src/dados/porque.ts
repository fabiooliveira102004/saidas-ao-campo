import { deIso, diaSemana, diasEntre, inicioSemana, juntarPalavras, MESES, parteDoDia } from './calendario'
import { costumes, nomeacaoDe, vagaDe, casaDe, type Costumes } from './costume'
import { noDia } from './disponivel'
import { ausenteEm, candidatos, dizNovo, impedimento, ritmo, usos, type Candidato, type Novo } from './distribuir'
import { grupoDe } from './grupos'
import { eDoFeriado, gruposDoLugar } from './horario'
import { entra, SAIDAS } from './participa'
import type { Dia, Estado, Pessoa, Saida } from './tipos'

/*
 * Porque é que a proposta escolheu cada um. Não é o registo das contas, é o que se confirma a olhar para o mês feito, e por
 * isso continua certo depois de se mudar um nome à mão. Só se diz o que for mesmo verdade.
 */

export interface Porque { data: string; hora: string; local: string; diaId: string; saidaId: string; indice: number; pessoa: Pessoa; daApp: boolean; razoes: string[] }
export interface Explicacao { geral: string[]; fora: { pessoa: Pessoa; razao: string }[]; nomes: Porque[] }

const vezes = (n: number) => (n === 1 ? '1 vez' : `${n} vezes`)
const dia = (iso: string) => `${deIso(iso).getDate()} de ${MESES[deIso(iso).getMonth()]}`

/** As razões de uma pessoa num lugar, da que mais pesou para a que menos pesou. */
export function razoesDe(e: Estado, d: Dia, s: Saida, indice: number, lista: Candidato[] = candidatos(e, usos(e.meses), d, s, indice), c: Costumes = costumes(e, d.data.slice(0, 7))): string[] {
  const eu = lista.find((x) => x.pessoa.id === s.nomes[indice]?.d)
  if (!eu) return []
  const r: string[] = [], outros = lista.filter((x) => x !== eu && !x.impedido && !x.mesmoDia), livres = eu.deFora ? outros : outros.filter((x) => !x.deFora)
  const p = eu.pessoa, meu = grupoDe(e, p), casa = gruposDoLugar(e, d, indice, s.hora), feriado = eDoFeriado(e, d, s.hora)
  if (meu && casa.includes(meu.id)) r.push(`É do ${meu.nome}, que sai ${d.locais[indice] ? `na ${d.locais[indice]}` : 'dali'}`)
  else if (eu.deFora && casa.length) r.push(`${eu.deFora}, e não havia ninguém livre dos grupos dali`)
  if (!livres.length) r.push('Mais ninguém podia')

  if (feriado) { if ((c.nosFeriados.get(nomeacaoDe(p, e.cargos)) ?? 0) > c.feriados / 2) r.push('Nos feriados tem ido quem tem a mesma responsabilidade') }
  else {
    const neste = c.feitas.get(`${p.id} ${vagaDe(d.data, s.hora)}`) ?? 0, aqui = casa.length ? c.feitas.get(`${p.id} ${casaDe(d.locais[indice])}`) ?? 0 : 0
    if (aqui >= 2) r.push(`Já dirigiu ali ${vezes(aqui)} no último ano`)
    else if (neste >= 2) r.push(`Costuma ir ${noDia(diaSemana(d.data)).toLowerCase()} ${parteDoDia(s.hora) === 'manhas' ? 'de manhã' : 'de tarde'}, ${vezes(neste)} no último ano`)
  }

  const semanas = eu.ultima ? Math.round(diasEntre(eu.ultima, d.data) / 7) : 0
  if (!eu.ultima) r.push('Ainda não tinha dirigido')
  else if (eu.novo) r.push(eu.cedo ? `${dizNovo(eu.novo)}, mas não havia ninguém mais indicado` : `${dizNovo(eu.novo)} e já passaram ${semanas} semanas desde a última`)
  else if (semanas >= 3) r.push(`Já não dirigia há ${semanas} semanas`)

  const media = livres.length ? livres.reduce((n, x) => n + x.recentes, 0) / livres.length : 0
  if (!eu.novo && livres.length >= 2 && eu.recentes <= media - 1.5) r.push(`Em seis meses dirigiu ${vezes(eu.recentes)}, e os outros que podiam ${vezes(Math.round(media))} em média`)

  // Só na segunda vez, que é a que pede explicação.
  if (eu.noMes && livres.length && eu.ultima?.startsWith(d.data.slice(0, 7))) {
    const menos = livres.filter((x) => x.noMes < eu.noMes)
    if (!menos.length) r.push('Vai mais do que uma vez porque os outros que podiam também já vão neste mês')
    else if (menos.every((x) => x.estranho || x.mesmaSemana || x.cedo || x.deFora || (x.ultima && diasEntre(x.ultima, d.data) < 14))) r.push('Vai mais do que uma vez porque os outros que podiam não costumam ir nesta altura ou tinham outra saída perto')
  }
  return r
}

/** Porque é que quem dirige não aparece neste mês. */
function porqueFora(e: Estado, chave: string, p: Pessoa, media: number, novo: Novo | undefined, ultima: string | undefined, recentes: number): string {
  const m = e.meses[chave], lugares = m.dias.filter((d) => !d.anulado).flatMap((d) => d.saidas.flatMap((s) => s.nomes.map((_, i) => ({ d, s, i })))), meu = grupoDe(e, p)?.id ?? ''
  if (!p.ativo) return 'Está em pausa'
  if (m.evitar?.includes(p.id)) return 'Pediste para evitar'
  const pode = lugares.filter(({ d, s, i }) => { const g = gruposDoLugar(e, d, i, s.hora); return (!g.length || g.includes(meu)) && !impedimento(p, d.data, s.hora, eDoFeriado(e, d, s.hora)) })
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
  const gente = e.pessoas.filter((p) => entra(p, SAIDAS)), antes = (p: Pessoa) => (mapa.get(p.id) ?? []).filter((u) => u.data < `${chave}-01`)
  const seis = (p: Pessoa) => antes(p).filter((u) => mesesEntre(u.data.slice(0, 7), chave) <= 6).length
  const media = gente.length ? gente.reduce((n, p) => n + seis(p), 0) / gente.length : 0

  const geral = [`${total === 1 ? '1 saída' : `${total} saídas`} ${porPessoa.size === 1 ? 'para 1 pessoa' : `repartidas por ${porPessoa.size} pessoas`}.`, 'A app pôs cada um em alturas em que pode e, sempre que deu, naquelas em que costuma ir.', 'Passou à frente quem tem dirigido menos nos últimos seis meses e quem já não ia há mais tempo.']
  const repete = (perto: (a: string, b: string) => boolean) => [...porPessoa].filter(([id]) => { const l = [...new Set((mapa.get(id) ?? []).map((u) => u.data))].sort(); return l.slice(1).some((x, i) => x.startsWith(chave) && perto(l[i], x)) }).map(([id]) => e.pessoas.find((p) => p.id === id)!.nome)
  const naSemana = repete((a, b) => inicioSemana(a) === inicioSemana(b)), seguidas = repete((a, b) => diasEntre(a, b) < 14)
  if (porPessoa.size) geral.push(naSemana.length ? `${juntarPalavras(naSemana)} ${naSemana.length === 1 ? 'dirige' : 'dirigem'} duas vezes na mesma semana.` : seguidas.length ? `Ninguém dirige duas vezes na mesma semana, mas ${juntarPalavras(seguidas)} ${seguidas.length === 1 ? 'vai' : 'vão'} em semanas seguidas.` : 'Ninguém vai em duas semanas seguidas.')
  return {
    geral, nomes,
    fora: gente.filter((p) => !porPessoa.has(p.id)).map((pessoa) => ({ pessoa, razao: porqueFora(e, chave, pessoa, media, novos.get(pessoa.id), antes(pessoa).at(-1)?.data, seis(pessoa)) })).sort((a, b) => a.pessoa.nome.localeCompare(b.pessoa.nome, 'pt')),
  }
}
const mesesEntre = (a: string, b: string) => (Number(b.slice(0, 4)) - Number(a.slice(0, 4))) * 12 + Number(b.slice(5)) - Number(a.slice(5))
