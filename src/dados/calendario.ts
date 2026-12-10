import type { Dia, DiaSemana, Mes, Nome, Regra } from './tipos'

export const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
export const DIAS = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado']
export const DIAS_CURTOS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb']
/** Ordem para mostrar, a começar na segunda. */
export const ORDEM_DIAS: DiaSemana[] = [1, 2, 3, 4, 5, 6, 0]

export const novoId = () => Math.random().toString(36).slice(2, 10)
export const maiuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)

const dois = (n: number) => String(n).padStart(2, '0')
export const paraIso = (d: Date) => `${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}`
/** Meio-dia local, para a mudança da hora nunca trocar o dia. */
export const deIso = (iso: string) => {
  const [a, m, d] = iso.split('-').map(Number)
  return new Date(a, m - 1, d, 12)
}
export const diaSemana = (iso: string) => deIso(iso).getDay() as DiaSemana
export const numeroDia = (iso: string) => Number(iso.slice(8))
export const somarDias = (iso: string, n: number) => {
  const d = deIso(iso)
  d.setDate(d.getDate() + n)
  return paraIso(d)
}
export const diasEntre = (a: string, b: string) => Math.round((deIso(b).getTime() - deIso(a).getTime()) / 86400000)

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

export function porSemanas(dias: Dia[]): Dia[][] {
  const semanas = new Map<string, Dia[]>()
  for (const d of ordenar(dias)) {
    const k = inicioSemana(d.data)
    semanas.set(k, [...(semanas.get(k) ?? []), d])
  }
  return [...semanas.values()]
}

export function regraVale(r: Regra, iso: string): boolean {
  if (!r.ativa || diaSemana(iso) !== r.dia) return false
  const n = numeroDia(iso)
  if (r.meses.length && !r.meses.includes(Number(iso.slice(5, 7)))) return false
  if (!r.ocorrencias.length) return true
  const ocorrencia = Math.ceil(n / 7)
  const ultima = n + 7 > diasNoMes(iso.slice(0, 7))
  return r.ocorrencias.includes(ocorrencia) || (ultima && r.ocorrencias.includes(-1))
}

const mesmosLocais = (a: string[], b: string[]) => a.length === b.length && a.every((l, i) => l === b[i])

export function gerarMes(chave: string, regras: Regra[]): Mes {
  const dias: Dia[] = []
  for (const data of datasDoMes(chave)) {
    for (const r of regras.filter((x) => regraVale(x, data))) {
      const locais = r.locais.length ? [...r.locais] : ['']
      let dia = dias.find((d) => d.data === data && mesmosLocais(d.locais, locais))
      if (!dia) {
        dia = { id: novoId(), data, locais, saidas: [] }
        dias.push(dia)
      }
      for (const hora of r.horas) {
        if (!dia.saidas.some((s) => s.hora === hora)) dia.saidas.push({ id: novoId(), hora, nomes: locais.map(() => ({})) })
      }
      dia.saidas.sort((a, b) => a.hora.localeCompare(b.hora))
    }
  }
  return { chave, dias: ordenar(dias) }
}

/** Volta a gerar o mês pela semana-tipo e mantém os nomes onde o dia, a hora e o local coincidem. */
export function regerarMes(antigo: Mes, regras: Regra[]): Mes {
  const novo = gerarMes(antigo.chave, regras)
  const nomes = new Map<string, Nome>()
  for (const d of antigo.dias) for (const s of d.saidas) s.nomes.forEach((n, i) => nomes.set(`${d.data}|${s.hora}|${d.locais[i]}`, n))
  for (const d of novo.dias) {
    for (const s of d.saidas) s.nomes = d.locais.map((l) => nomes.get(`${d.data}|${s.hora}|${l}`) ?? {})
    const igual = antigo.dias.find((x) => x.data === d.data && mesmosLocais(x.locais, d.locais))
    if (igual?.nota) d.nota = igual.nota
    if (igual?.anulado) d.anulado = igual.anulado
  }
  return novo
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

/** Feriados nacionais. Servem só de aviso, nunca mudam o programa sozinhos. */
export function feriado(iso: string): string | undefined {
  const ano = Number(iso.slice(0, 4))
  const fixos: Record<string, string> = {
    '01-01': 'Ano Novo', '04-25': '25 de Abril', '05-01': 'Dia do Trabalhador', '06-10': 'Dia de Portugal',
    '08-15': 'feriado de 15 de agosto', '10-05': 'Implantação da República', '11-01': 'feriado de 1 de novembro',
    '12-01': 'Restauração da Independência', '12-08': 'feriado de 8 de dezembro', '12-25': 'feriado de 25 de dezembro',
  }
  const p = pascoa(ano)
  if (iso === somarDias(p, -2)) return 'Sexta-feira Santa'
  if (iso === p) return 'domingo de Páscoa'
  if (iso === somarDias(p, 60)) return 'Corpo de Deus'
  return fixos[iso.slice(5)]
}
