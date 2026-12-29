import type { Datado, Dia, DiaSemana, Estado, Mes, Nome, Parte, Regra, Saida } from './tipos'

export const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
export const DIAS = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado']
export const DIAS_CURTOS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb']
/** Ordem para mostrar, a começar na segunda. */
export const ORDEM_DIAS: DiaSemana[] = [1, 2, 3, 4, 5, 6, 0]

export const novoId = () => Math.random().toString(36).slice(2, 10)
/** O mesmo texto dá sempre o mesmo número. Assim dois aparelhos que criem o mesmo mês ou a mesma reunião criam os mesmos dias e as mesmas partes, e não o dobro. */
export const idDe = (texto: string) => {
  let a = 0x811c9dc5, b = 0x1b873593
  for (let i = 0; i < texto.length; i++) { const c = texto.charCodeAt(i); a = Math.imul(a ^ c, 0x01000193); b = Math.imul(b ^ c, 0x85ebca6b) ^ (b >>> 13) }
  return `h${(a >>> 0).toString(36)}${(b >>> 0).toString(36)}`
}
/** Um dia que mudou de data leva o número com ele. O que nascer na data antiga precisa de outro. */
export const idsLivres = (d: Dia, ha: Dia[]): Dia => {
  const usados = new Set(ha.flatMap((x) => [x.id, ...x.saidas.map((s) => s.id)])), livre = (id: string) => (usados.has(id) ? novoId() : id)
  return { ...d, id: livre(d.id), saidas: d.saidas.map((s) => ({ ...s, id: livre(s.id) })) }
}
export const maiuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)
export const minuscula = (t: string) => t.charAt(0).toLocaleLowerCase('pt') + t.slice(1)
/** Junta o que tem a mesma chave, pela ordem em que aparece. O Map.groupBy ainda não existe nos telemóveis mais antigos. */
export function agrupar<T>(lista: T[], chave: (x: T) => string): [string, T[]][] {
  const m = new Map<string, T[]>()
  for (const x of lista) { const k = chave(x), l = m.get(k); if (l) l.push(x); else m.set(k, [x]) }
  return [...m]
}
/** "a, b e c" */
export const juntarPalavras = (l: string[]) => (l.length < 2 ? (l[0] ?? '') : `${l.slice(0, -1).join(', ')} e ${l.at(-1)}`)

const dois = (n: number) => String(n).padStart(2, '0')
export const paraIso = (d: Date) => `${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}`
/** Meio-dia local, para a mudança da hora nunca trocar o dia. */
export const deIso = (iso: string) => {
  const [a, m, d] = iso.split('-').map(Number)
  return new Date(a, m - 1, d, 12)
}
/** Que dia é, a contar de 1970. Uma proposta faz milhares destas contas, e assim não cria uma data para cada uma. */
const contado = (iso: string) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / 86400000
/** O primeiro dia de 1970 foi uma quinta-feira. */
export const diaSemana = (iso: string) => ((((contado(iso) + 4) % 7) + 7) % 7) as DiaSemana
export const numeroDia = (iso: string) => Number(iso.slice(8))
export const somarDias = (iso: string, n: number) => {
  const d = deIso(iso)
  d.setDate(d.getDate() + n)
  return paraIso(d)
}
export const parteDoDia = (hora: string): Parte => (hora < '13:00' ? 'manhas' : 'tardes')
/** Se este dia está entre as duas datas. */
export const valeEm = (x: Pick<Datado, 'de' | 'ate'>, iso: string) => (!x.de || iso >= x.de) && (!x.ate || iso <= x.ate)
export const diasEntre = (a: string, b: string) => contado(b) - contado(a)

export const chaveMes = (d: Date) => `${d.getFullYear()}-${dois(d.getMonth() + 1)}`
export const partesMes = (chave: string) => {
  const [ano, mes] = chave.split('-').map(Number)
  return { ano, mes }
}
export const somarMeses = (chave: string, n: number) => {
  const { ano, mes } = partesMes(chave)
  return chaveMes(new Date(ano, mes - 1 + n, 1))
}
export const nomeMes = (chave: string) => MESES[partesMes(chave).mes - 1]
export const tituloMes = (chave: string) => `${maiuscula(nomeMes(chave))} ${partesMes(chave).ano}`
export const diasNoMes = (chave: string) => {
  const { ano, mes } = partesMes(chave)
  return new Date(ano, mes, 0).getDate()
}
export const datasDoMes = (chave: string) => Array.from({ length: diasNoMes(chave) }, (_, i) => `${chave}-${dois(i + 1)}`)

/** Segunda-feira da semana desta data. */
export const inicioSemana = (iso: string) => somarDias(iso, -((diaSemana(iso) + 6) % 7))

export const ordenar = (dias: Dia[]) =>
  [...dias].sort((a, b) => a.data.localeCompare(b.data) || (a.saidas[0]?.hora ?? '').localeCompare(b.saidas[0]?.hora ?? ''))

/** Um dia com saídas de dois sítios, e sem nenhuma delas, diz-se uma vez só. */
export const semRepetir = (dias: Dia[]) => dias.filter((d, i) => !d.anulado || d.nota || !dias.some((x, k) => k < i && x.data === d.data && x.anulado?.motivo === d.anulado!.motivo))

export function porSemanas(dias: Dia[]): Dia[][] {
  const semanas = new Map<string, Dia[]>()
  for (const d of ordenar(dias)) {
    const k = inicioSemana(d.data)
    semanas.set(k, [...(semanas.get(k) ?? []), d])
  }
  return [...semanas.values()]
}

export function regraVale(r: Regra, iso: string): boolean {
  if (!r.ativa || diaSemana(iso) !== r.dia || !valeEm(r, iso)) return false
  const n = numeroDia(iso)
  if (r.meses.length && !r.meses.includes(Number(iso.slice(5, 7)))) return false
  if (!r.ocorrencias.length) return true
  const ocorrencia = Math.ceil(n / 7)
  const ultima = n + 7 > diasNoMes(iso.slice(0, 7))
  return r.ocorrencias.includes(ocorrencia) || (ultima && r.ocorrencias.includes(-1))
}

export const mesmosLocais = (a: string[], b: string[]) => a.length === b.length && a.every((l, i) => l === b[i])

/** O que, além da semana, decide se há saída num dia. O Estado serve. */
export type Excecoes = Pick<Estado, 'feriados' | 'pausas' | 'opcoes' | 'eventos'>

/** O que está combinado para este dia, se for feriado e a congregação tiver dito como faz nos feriados. */
export function noFeriado(h: Excecoes, iso: string) {
  const f = qualFeriado(iso, h.opcoes.feriado), como = f && h.feriados.find((x) => valeEm(x, iso))
  return como && { ...f, como, ha: !como.fora.includes(f.id) }
}
/** O evento que tira as saídas deste dia, por exemplo uma assembleia. */
export const semSaidaPor = (h: Pick<Estado, 'eventos'>, iso: string) => h.eventos.find((v) => v.semSaida && v.de <= iso && iso <= v.ate)
export const emPausa = (h: Pick<Estado, 'pausas'>, iso: string, hora: string) => h.pausas.some((p) => p.dia === diaSemana(iso) && p.parte === parteDoDia(hora) && valeEm(p, iso))

/**
 * Os dias de um mês, pelo horário. Nos feriados a saída é de toda a congregação, por isso a essa hora não há outra noutro
 * sítio. Se num feriado sem saída calhasse uma do costume, o dia aparece na mesma, a dizer que não há. Com um evento que
 * tira as saídas é igual, e se for de um dia só aparece sempre, mesmo que nesse dia nunca se saísse.
 */
export function gerarMes(chave: string, regras: Regra[], h?: Excecoes): Mes {
  const dias: Dia[] = []
  for (const data of datasDoMes(chave)) {
    const por = (locais: string[], horas: string[]) => {
      if (!horas.length) return
      let dia = dias.find((d) => d.data === data && mesmosLocais(d.locais, locais))
      if (!dia) {
        dia = { id: idDe([data, ...locais].join('|')), data, locais, saidas: [] }
        dias.push(dia)
      }
      for (const hora of horas) {
        if (!dia.saidas.some((s) => s.hora === hora)) dia.saidas.push({ id: idDe([data, hora, ...locais].join('|')), hora, nomes: locais.map(() => ({})) })
      }
      dia.saidas.sort((a, b) => a.hora.localeCompare(b.hora))
    }
    const f = h && noFeriado(h, data)
    for (const r of regras.filter((x) => regraVale(x, data)))
      por(r.locais.length ? [...r.locais] : [''], r.horas.filter((x) => !(h && emPausa(h, data, x)) && !(f?.ha && (f.como.so || f.como.horas.includes(x)))))
    if (f?.ha) por([f.como.local], f.como.horas)
    if (f && !f.ha) for (const d of dias) if (d.data === data) d.anulado = { motivo: maiuscula(f.nome) }
    const v = h && semSaidaPor(h, data)
    if (v) {
      const doDia = dias.filter((d) => d.data === data)
      for (const d of doDia) d.anulado = { motivo: v.nome }
      if (!doDia.length && v.de === v.ate) dias.push({ id: idDe(`${data}|`), data, locais: [''], saidas: [], anulado: { motivo: v.nome } })
    }
  }
  return { chave, dias: ordenar(dias) }
}
/** Os dias do mês como o horário diz agora. */
export const mesDe = (e: Estado, chave: string) => gerarMes(chave, e.regras, e)
/** Um mês que se cria a meio começa hoje. Dos dias que já passaram não se sabe quem dirigiu, e inventar estragava as contas. */
export function criarMes(e: Estado, chave: string, hoje: string): Mes {
  const m = mesDe(e, chave), dias = chave === hoje.slice(0, 7) ? m.dias.filter((d) => d.data >= hoje) : m.dias
  return { ...m, dias: dias.length ? dias : m.dias }
}

/** Liga cada local de agora ao que lhe corresponde antes. Primeiro pelo nome, e os que sobram, se forem os mesmos de cada lado, pela ordem. */
export function emparelhar(antes: string[], agora: string[]): (number | undefined)[] {
  const livres = new Set(antes.keys())
  const r = agora.map((l) => { const i = [...livres].find((k) => antes[k] === l); if (i !== undefined) livres.delete(i); return i })
  const faltam = r.flatMap((x, i) => (x === undefined ? [i] : []))
  if (faltam.length === livres.size) [...livres].forEach((k, i) => { r[faltam[i]] = k })
  return r
}

/**
 * Volta a gerar o mês pelo horário e mantém os nomes onde o dia, a hora e o local coincidem. O que se juntou à mão, e que
 * não é de nenhuma saída do horário, fica.
 */
export function regerarMes(antigo: Mes, regras: Regra[], h?: Excecoes, /** Os dias antes deste que já não estavam no mês não voltam. */ hoje = ''): Mes {
  const novo = gerarMes(antigo.chave, regras, h)
  // Cada dia novo fica com o que já lá estava, incluindo a nota e o aviso de que não há saída. Primeiro quem tem os mesmos
  // locais, depois quem partilha algum, e por fim o que sobra nessa data, que é o caso de um local que mudou de nome.
  const par = new Map<Dia, Dia>(), livres = new Set(antigo.dias)
  for (const serve of [(a: Dia, b: Dia) => mesmosLocais(a.locais, b.locais), (a: Dia, b: Dia) => a.locais.some((l) => l && b.locais.includes(l)), () => true])
    for (const d of novo.dias) {
      // Um dia que só diz que há um evento não fica com uma saída que se juntou à mão.
      const a = par.has(d) ? undefined : [...livres].find((x) => x.data === d.data && (d.saidas.length || !x.saidas.length) && serve(x, d))
      if (a) { par.set(d, a); livres.delete(a) }
    }
  for (const [d, a] of par) {
    const de = emparelhar(a.locais, d.locais)
    d.id = a.id
    if (a.nota) d.nota = a.nota
    if (a.anulado) d.anulado = a.anulado
    const horas = emparelhar(a.saidas.map((s) => s.hora), d.saidas.map((s) => s.hora))
    for (const [j, s] of d.saidas.entries()) {
      const b = horas[j] === undefined ? undefined : a.saidas[horas[j]!]
      if (!b) continue
      // A saída que continua fica com o mesmo número, para as respostas de cada um não se perderem.
      s.id = b.id
      s.nomes = de.map((k) => (k === undefined ? {} : b.nomes[k] ?? {}))
    }
    const aMais = a.saidas.filter((_, k) => !horas.includes(k))
    if (aMais.length && mesmosLocais(a.locais, d.locais)) d.saidas = [...d.saidas, ...aMais].sort((x, y) => x.hora.localeCompare(y.hora))
    else if (aMais.length) livres.add({ ...a, id: novoId(), saidas: aMais })
  }
  const ficam = [...livres]
  novo.dias = novo.dias.filter((d) => d.saidas.length || !ficam.some((x) => x.data === d.data && x.saidas.length))
  novo.dias = ordenar([...novo.dias.filter((d) => par.has(d) || d.data >= hoje).map((d) => (par.has(d) ? d : idsLivres(d, [...par.keys(), ...ficam]))), ...ficam])
  return { ...novo, ...(antigo.foram && { foram: antigo.foram }), ...(antigo.evitar && { evitar: antigo.evitar }), ...(antigo.publicado && { publicado: antigo.publicado }) }
}

/**
 * Acerta uma data de um mês já criado, quando o que o horário diz dela passou de `antes` para `depois`. O que foi posto à
 * mão fica, o que alguém já tinha tirado não volta, e quem estava escolhido continua se a hora e o local forem os mesmos, ou
 * se `veio` disser que a saída é a mesma e só mudou de hora ou de sítio.
 */
export function acertarData(m: Mes, data: string, antes: Dia[], depois: Dia[], veio: Map<string, string> = new Map()) {
  const forma = (l: Dia[]) => JSON.stringify(l.map((d) => [d.locais, d.saidas.map((s) => s.hora), d.anulado?.motivo]))
  if (forma(antes) === forma(depois)) return
  const lugares = (l: Dia[]) => new Map(l.flatMap((d) => d.saidas.flatMap((s) => d.locais.map((local, i) => [`${s.hora} ${local}`, { s, n: s.nomes[i] ?? {} }] as [string, { s: Saida; n: Nome }]))))
  const ha = m.dias.filter((d) => d.data === data), eram = lugares(antes), tem = lugares(ha), usados = new Set<Dia>()
  const novos: Dia[] = [], serao = lugares(depois)
  const origem = (k: string) => { const v = veio.get(k); return !eram.has(k) && !tem.has(k) && v !== undefined && eram.has(v) && !serao.has(v) ? v : k }
  for (const d of depois) {
    const saidas = d.saidas.flatMap((s): Saida[] => {
      const onde = d.locais.map((l) => origem(`${s.hora} ${l}`)), ja = onde.map((k) => tem.get(k))
      return onde.every((k) => eram.has(k) && !tem.has(k)) ? [] : [{ id: ja.find(Boolean)?.s.id ?? s.id, hora: s.hora, nomes: ja.map((x) => x?.n ?? {}) }]
    })
    if (!saidas.length) continue
    const par = [(a: Dia) => mesmosLocais(a.locais, d.locais), (a: Dia) => a.locais.some((l) => d.locais.includes(l)), (a: Dia) => a.saidas.some((s) => saidas.some((x) => x.id === s.id))].map((f) => ha.find((a) => !usados.has(a) && f(a))).find(Boolean)
    if (par) usados.add(par)
    // O que alguém tirou à mão continua tirado, mesmo que entretanto passe por lá um evento. Se o motivo é o mesmo, é dele.
    const aMao = antes.some((x) => x.anulado) ? par?.anulado?.antes : par?.anulado?.motivo
    const anulado = d.anulado ? { motivo: d.anulado.motivo, ...(aMao !== undefined && aMao !== d.anulado.motivo && { antes: aMao }) } : aMao !== undefined ? { motivo: aMao } : undefined
    const id = par?.id ?? (m.dias.some((x) => x.id === d.id) ? novoId() : d.id)
    novos.push({ id, data, locais: d.locais, saidas, ...(par?.nota && { nota: par.nota }), ...(anulado && { anulado }) })
  }
  // As saídas acrescentadas à mão não eram do horário, e ficam.
  for (const d of ha) {
    const minhas = d.saidas.filter((s) => d.locais.every((l) => !eram.has(`${s.hora} ${l}`)) && !novos.some((n) => n.saidas.some((x) => x.id === s.id)))
    if (!minhas.length) continue
    const junto = novos.find((n) => mesmosLocais(n.locais, d.locais))
    if (junto) junto.saidas = [...junto.saidas, ...minhas].sort((a, b) => a.hora.localeCompare(b.hora))
    else novos.push({ ...d, id: usados.has(d) ? novoId() : d.id, saidas: minhas })
  }
  // Um dia sem nenhuma saída, só a dizer o que há. O do evento vai e vem com ele, e o que se escreveu à mão fica.
  if (!novos.length) {
    const so = depois.find((d) => !d.saidas.length), tinha = ha.find((d) => !d.saidas.length)
    if (so) novos.push({ ...so, id: tinha?.id ?? (m.dias.some((x) => x.id === so.id) ? novoId() : so.id), ...(tinha?.nota && { nota: tinha.nota }) })
    else if (tinha && !antes.some((d) => !d.saidas.length)) novos.push(tinha)
  }
  m.dias = ordenar([...m.dias.filter((d) => d.data !== data), ...novos])
}

/**
 * Muda alguma coisa do horário e acerta os meses já criados, data a data, de `desde` em diante. `so` escolhe as datas, e
 * sem isso são todas as que ficaram diferentes. `veio` diz que hora e local de agora eram outros antes.
 */
export function acertarDatas(e: Estado, desde: string, mexer: () => void, so: (data: string) => boolean = () => true, veio: [string, string][] = []) {
  const chaves = Object.keys(e.meses).filter((c) => c >= desde.slice(0, 7)), antes = new Map(chaves.map((c) => [c, mesDe(e, c).dias]))
  const eram = new Set(chaves.flatMap(datasDoMes).filter((d) => d >= desde && so(d)))
  const feriados = new Map(chaves.flatMap(datasDoMes).map((d) => [d, noFeriado(e, d)]))
  mexer()
  // A saída do feriado é a mesma quando só lhe mudam a hora ou o sítio.
  const doFeriado = (data: string): [string, string][] => {
    const a = feriados.get(data), b = noFeriado(e, data)
    if (!a?.ha || !b?.ha) return []
    const de = emparelhar(a.como.horas, b.como.horas)
    return b.como.horas.flatMap((h, i): [string, string][] => (de[i] === undefined ? [] : [[`${h} ${b.como.local}`, `${a.como.horas[de[i]!]} ${a.como.local}`]]))
  }
  for (const c of chaves) {
    const depois = mesDe(e, c).dias
    for (const data of datasDoMes(c)) if (eram.has(data) || (data >= desde && so(data))) acertarData(e.meses[c], data, antes.get(c)!.filter((d) => d.data === data), depois.filter((d) => d.data === data), new Map([...veio, ...doFeriado(data)]))
  }
}

function pascoa(ano: number): string {
  const a = ano % 19, b = Math.floor(ano / 100), c = ano % 100
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25)
  const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7
  const m = Math.floor((a + 11 * h + 22 * l) / 451)
  const mes = Math.floor((h + l - 7 * m + 114) / 31), dia = ((h + l - 7 * m + 114) % 31) + 1
  return `${ano}-${dois(mes)}-${dois(dia)}`
}

export interface Feriado { id: string; data: string; nome: string }
/** Os feriados nacionais de um ano e o do concelho, por ordem. */
export function feriadosDoAno(ano: number, concelho?: string): Feriado[] {
  const p = pascoa(ano), f = (id: string, data: string, nome: string): Feriado => ({ id, data: data.length === 5 ? `${ano}-${data}` : data, nome })
  const l = [
    f('ano-novo', '01-01', 'Ano Novo'), f('sexta-santa', somarDias(p, -2), 'Sexta-feira Santa'), f('pascoa', p, 'domingo de Páscoa'),
    f('abril-25', '04-25', '25 de Abril'), f('maio-1', '05-01', 'Dia do Trabalhador'), f('corpo-de-deus', somarDias(p, 60), 'Corpo de Deus'),
    f('junho-10', '06-10', 'Dia de Portugal'), f('agosto-15', '08-15', 'feriado de 15 de agosto'), f('outubro-5', '10-05', 'Implantação da República'),
    f('novembro-1', '11-01', 'feriado de 1 de novembro'), f('dezembro-1', '12-01', 'Restauração da Independência'), f('dezembro-8', '12-08', 'feriado de 8 de dezembro'),
    f('natal', '12-25', 'feriado de 25 de dezembro'),
  ]
  if (concelho && !l.some((x) => x.data.slice(5) === concelho)) l.push(f('concelho', concelho, 'feriado do concelho'))
  return l.sort((a, b) => a.data.localeCompare(b.data))
}
const porAno = new Map<string, Map<string, Feriado>>()
function qualFeriado(iso: string, concelho?: string): Feriado | undefined {
  const k = iso.slice(0, 4) + (concelho ?? '')
  if (!porAno.has(k)) porAno.set(k, new Map(feriadosDoAno(Number(iso.slice(0, 4)), concelho).reverse().map((f) => [f.data, f])))
  return porAno.get(k)!.get(iso)
}
export const feriado = (iso: string, concelho?: string): string | undefined => qualFeriado(iso, concelho)?.nome

/** "Feriado, Dia de Portugal" e "Feriado de 8 de dezembro" */
export const dizerFeriado = (nome: string) => (nome.startsWith('feriado') ? maiuscula(nome) : `Feriado, ${nome}`)

/** Uma data dita como se diz em voz alta. */
export const quandoE = (iso: string, hoje = paraIso(new Date())) => {
  const n = diasEntre(hoje, iso)
  const d = deIso(iso)
  return n === 0 ? 'Hoje' : n === 1 ? 'Amanhã' : n > 1 && n < 7 ? maiuscula(DIAS[d.getDay()]) : `${maiuscula(DIAS[d.getDay()])}, ${d.getDate()} de ${MESES[d.getMonth()]}`
}
