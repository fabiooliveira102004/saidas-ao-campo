import { deIso, diaSemana, diasEntre, inicioSemana, novoId, partesMes } from './calendario'
import type { Dia, Dirigente, Estado, Mes, Nome, Saida } from './tipos'

export const vazio = (n: Nome | undefined) => !n || (!n.d && !n.t?.trim())

export function textoNome(n: Nome | undefined, dirigentes: Dirigente[], naFolha = false): string {
  if (!n) return ''
  if (n.d) {
    const d = dirigentes.find((x) => x.id === n.d)
    if (d) return (naFolha && d.curto?.trim()) || d.nome
  }
  return n.t ?? ''
}

export const ausenteEm = (d: Dirigente, data: string) => d.ausencias.find((a) => a.de <= data && data <= (a.ate || a.de))

/** Razão para não poder, ou undefined se pode. */
export function impedimento(d: Dirigente, data: string, hora: string): string | undefined {
  const a = ausenteEm(d, data)
  if (a) return a.motivo ? `Ausente, ${a.motivo}` : 'Ausente neste dia'
  if (!d.ativo) return 'Em pausa'
  if (!d.dias.includes(diaSemana(data))) return 'Não costuma poder neste dia da semana'
  if (d.periodo === 'manha' && hora >= '13:00') return 'Só pode de manhã'
  if (d.periodo === 'tarde' && hora < '13:00') return 'Só pode de tarde'
  return undefined
}

export interface Uso { data: string; diaId: string; saidaId: string; indice: number; hora: string }

/** Todas as vezes que cada dirigente aparece, em todos os meses. Dias anulados não contam. */
export function usos(meses: Record<string, Mes>): Map<string, Uso[]> {
  const m = new Map<string, Uso[]>()
  for (const mes of Object.values(meses))
    for (const dia of mes.dias) {
      if (dia.anulado) continue
      for (const s of dia.saidas)
        s.nomes.forEach((n, indice) => {
          if (n.d) m.set(n.d, [...(m.get(n.d) ?? []), { data: dia.data, diaId: dia.id, saidaId: s.id, indice, hora: s.hora }])
        })
    }
  for (const l of m.values()) l.sort((a, b) => a.data.localeCompare(b.data))
  return m
}

const indiceMes = (chave: string) => { const { ano, mes } = partesMes(chave); return ano * 12 + mes }

export interface Candidato {
  dirigente: Dirigente
  custo: number
  impedido?: string
  noMes: number
  recentes: number
  /** Data da saída mais próxima antes desta. */
  ultima?: string
  mesmoDia: boolean
  mesmaSemana: boolean
}

/** Ordena os dirigentes do mais indicado para o menos, para um lugar concreto. */
export function candidatos(estado: Estado, mapa: Map<string, Uso[]>, dia: Dia, saida: Saida, indice: number): Candidato[] {
  const mesAtual = indiceMes(dia.data.slice(0, 7))
  return estado.dirigentes
    .map((d, ordem): Candidato => {
      const lista = (mapa.get(d.id) ?? []).filter((u) => !(u.saidaId === saida.id && u.indice === indice))
      const noMes = lista.filter((u) => indiceMes(u.data.slice(0, 7)) === mesAtual).length
      const recentes = lista.filter((u) => { const dif = mesAtual - indiceMes(u.data.slice(0, 7)); return dif > 0 && dif <= 3 }).length
      const ultima = lista.filter((u) => u.data < dia.data).at(-1)?.data
      const distancia = lista.reduce((min, u) => Math.min(min, Math.abs(diasEntre(u.data, dia.data))), 84)
      const mesmoDia = lista.some((u) => u.data === dia.data)
      const mesmaSemana = !mesmoDia && lista.some((u) => inicioSemana(u.data) === inicioSemana(dia.data))
      const repeteDia = ultima ? diaSemana(ultima) === diaSemana(dia.data) : false
      let impedido = impedimento(d, dia.data, saida.hora)
      if (!impedido && d.maxMes > 0 && noMes >= d.maxMes) impedido = `Já tem as ${d.maxMes} saídas do mês`
      const custo =
        noMes * 100 + recentes * 22 - Math.min(distancia, 84) + (mesmoDia ? 1000 : 0) + (mesmaSemana ? 160 : 0) + (repeteDia ? 9 : 0) + ordem * 0.01
      return { dirigente: d, custo, impedido, noMes, recentes, ultima, mesmoDia, mesmaSemana }
    })
    .sort((a, b) => Number(!!a.impedido) - Number(!!b.impedido) || a.custo - b.custo || a.dirigente.nome.localeCompare(b.dirigente.nome, 'pt'))
}

/** Frase curta que explica a sugestão. */
export function razao(c: Candidato, data: string): string {
  if (c.impedido) return c.impedido
  if (c.mesmoDia) return 'Já dirige neste dia'
  if (c.mesmaSemana) return 'Já dirige nesta semana'
  const partes: string[] = []
  if (c.noMes) partes.push(c.noMes === 1 ? '1 saída este mês' : `${c.noMes} saídas este mês`)
  if (c.ultima) {
    const semanas = Math.round(diasEntre(c.ultima, data) / 7)
    partes.push(semanas <= 1 ? 'dirigiu há uma semana' : `dirigiu há ${semanas} semanas`)
  } else if (!c.noMes) partes.push('Ainda não dirigiu')
  const t = partes.join(', ')
  return t.charAt(0).toUpperCase() + t.slice(1)
}

export interface Resultado { mes: Mes; preenchidos: number; porResolver: number }

/**
 * Preenche só os lugares vazios. Começa pelos mais difíceis (menos gente disponível)
 * e nunca escolhe quem está ausente nem quem já dirige nesse dia.
 */
export function distribuir(estado: Estado, chave: string): Resultado {
  const mes = structuredClone(estado.meses[chave])
  const trabalho: Estado = { ...estado, meses: { ...estado.meses, [chave]: mes } }
  let preenchidos = 0
  let porResolver = 0
  const lugares = mes.dias
    .filter((d) => !d.anulado)
    .flatMap((dia) => dia.saidas.flatMap((saida) => saida.nomes.map((n, indice) => ({ dia, saida, indice, n }))))
    .filter((l) => vazio(l.n))
    .map((l) => ({ ...l, livres: estado.dirigentes.filter((d) => !impedimento(d, l.dia.data, l.saida.hora)).length }))
    .sort((a, b) => a.livres - b.livres || a.dia.data.localeCompare(b.dia.data) || a.saida.hora.localeCompare(b.saida.hora) || a.indice - b.indice)
  const mapa = usos(trabalho.meses)
  for (const { dia, saida, indice } of lugares) {
    const melhor = candidatos(trabalho, mapa, dia, saida, indice).find((c) => !c.impedido && !c.mesmoDia)
    if (!melhor) { porResolver++; continue }
    const id = melhor.dirigente.id
    saida.nomes[indice] = { d: id }
    const nova = [...(mapa.get(id) ?? []), { data: dia.data, diaId: dia.id, saidaId: saida.id, indice, hora: saida.hora }]
    mapa.set(id, nova.sort((a, b) => a.data.localeCompare(b.data)))
    preenchidos++
  }
  return { mes, preenchidos, porResolver }
}

export interface Aviso { nivel: 'falta' | 'erro' | 'atencao'; texto: string; curto: string; diaId: string; saidaId?: string; indice?: number }

const quando = (iso: string) => `dia ${deIso(iso).getDate()}`

export function verificar(estado: Estado, chave: string): Aviso[] {
  const mes = estado.meses[chave]
  if (!mes) return []
  const avisos: Aviso[] = []
  const porPessoa = new Map<string, { data: string; hora: string; diaId: string; saidaId: string; indice: number; nome: string }[]>()
  for (const dia of mes.dias) {
    if (dia.anulado) continue
    for (const s of dia.saidas)
      s.nomes.forEach((n, indice) => {
        const base = { diaId: dia.id, saidaId: s.id, indice }
        if (vazio(n)) {
          const onde = dia.locais.length > 1 && dia.locais[indice] ? `, ${dia.locais[indice]}` : ''
          avisos.push({ nivel: 'falta', texto: `Falta o dirigente do ${quando(dia.data)} às ${s.hora}${onde}`, curto: 'Falta o dirigente', ...base })
          return
        }
        const nome = textoNome(n, estado.dirigentes)
        const d = n.d ? estado.dirigentes.find((x) => x.id === n.d) : undefined
        const razaoNao = d && impedimento(d, dia.data, s.hora)
        if (razaoNao) avisos.push({ nivel: ausenteEm(d, dia.data) ? 'erro' : 'atencao', texto: `${nome} no ${quando(dia.data)}. ${razaoNao}`, curto: razaoNao, ...base })
        const k = n.d ?? nome.trim().toLocaleLowerCase('pt')
        porPessoa.set(k, [...(porPessoa.get(k) ?? []), { data: dia.data, hora: s.hora, nome, ...base }])
      })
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

export const novoDirigente = (nome = ''): Dirigente => ({
  id: novoId(), nome, ativo: true, dias: [0, 1, 2, 3, 4, 5, 6], periodo: 'todos', maxMes: 0, ausencias: [],
})
