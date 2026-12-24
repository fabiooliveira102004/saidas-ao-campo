import { datasDoMes, diasEntre, diaSemana, somarMeses } from './calendario'
import { ausenteEm, vazio } from './distribuir'
import { gruposPorOrdem } from './grupos'
import { haReuniao, type ComReunioes } from './horario'
import { entra } from './participa'
import { novaPessoa } from './pessoas'
import type { Escala, Estado, Nome, Pessoa } from './tipos'

/** Meses para trás que contam para saber quem já fez muito. */
const MEMORIA = 6

export const IDEIAS: { nome: string; lugares: string[]; grupos?: true }[] = [
  { nome: 'Som e vídeo', lugares: ['Mesa', 'Microfone 1', 'Microfone 2'] },
  { nome: 'Indicadores', lugares: ['Entrada', 'Auditório'] },
  { nome: 'Limpeza do salão', lugares: [''], grupos: true },
  { nome: 'Leitor', lugares: ['Leitor'] },
]

/** As datas do mês em que esta escala acontece, e as que já têm alguém mesmo que o dia da semana tenha mudado. */
export const datasDaEscala = (e: ComReunioes, s: Escala, chave: string): string[] => datasDoMes(chave).filter((d) => (s.reunioes ? haReuniao(e, d) : s.dias.includes(diaSemana(d))) || s.feita[d]?.some((n) => !vazio(n)))
export const lugarDe = (s: Escala, data: string, i: number): Nome => s.feita[data]?.[i] ?? {}
export const porLugar = (s: Escala, data: string, i: number, n: Nome) => { s.feita[data] = s.lugares.map((_, k) => (k === i ? n : lugarDe(s, data, k))) }

/** Quem pode ser escolhido. Numa escala por grupos são os grupos, que aqui fazem de pessoas que estão sempre disponíveis. */
export const quemFaz = (e: Estado, s: Escala): Pessoa[] => (s.grupos ? gruposPorOrdem(e).map((g) => novaPessoa(g.nome || 'Grupo sem nome', { id: g.id })) : e.pessoas.filter((p) => entra(p, s.id)))
/** Onde se procuram os nomes que já estão na escala. Quem deixou de entrar nela continua a ver-se. */
export const nomesDaEscala = (e: Estado, s: Escala): Pessoa[] => (s.grupos ? quemFaz(e, s) : e.pessoas)
/** Passa de pessoas para grupos, ou ao contrário. O que já passou fica escrito como estava, e o que falta escolhe-se outra vez. */
export function porGrupos(e: Estado, s: Escala, sim: boolean, hoje: string) {
  if (!!s.grupos === sim) return
  const antes = nomesDaEscala(e, s)
  for (const d of Object.keys(s.feita)) if (d >= hoje) delete s.feita[d]; else s.feita[d] = s.feita[d].map((n) => { const t = n.d ? antes.find((p) => p.id === n.d)?.nome : n.t; return t ? { t } : {} })
  if (sim) s.grupos = true; else delete s.grupos
}

export interface PesoEscala { pessoa: Pessoa; custo: number; impedido?: string; vezes: number; ultima?: string }

/** Quem entra nesta escala, do mais indicado para o menos. Conta quem fez menos e há mais tempo, e evita repetir o lugar. */
export function paraEscala(e: Estado, s: Escala, data: string, indice: number): PesoEscala[] {
  const desde = `${somarMeses(data.slice(0, 7), -MEMORIA)}-01`
  const feitas = Object.entries(s.feita).filter(([d]) => d >= desde)
  return quemFaz(e, s).map((pessoa) => {
    let vezes = 0, noLugar = 0, perto = 60, ultima: string | undefined
    for (const [d, nomes] of feitas) nomes.forEach((n, i) => {
      if (n.d !== pessoa.id || i >= s.lugares.length || (d === data && i === indice)) return
      vezes++
      if (i === indice) noLugar++
      perto = Math.min(perto, Math.abs(diasEntre(d, data)))
      if (d < data && (!ultima || d > ultima)) ultima = d
    })
    const jaCa = s.feita[data]?.some((n, i) => n.d === pessoa.id && i !== indice && i < s.lugares.length)
    const noutra = e.escalas.find((o) => o.id !== s.id && o.feita[data]?.some((n) => n.d === pessoa.id))
    const impedido = !pessoa.ativo ? 'Em pausa' : ausenteEm(pessoa, data) ? 'Ausente neste dia' : jaCa ? 'Já está neste dia' : undefined
    return { pessoa, impedido: impedido ?? (noutra && `Já está em ${noutra.nome}`), vezes, ultima, custo: vezes * 40 + noLugar * 12 - perto + (impedido ? 10_000 : 0) + (noutra ? 500 : 0) }
  }).sort((a, b) => a.custo - b.custo || a.pessoa.nome.localeCompare(b.pessoa.nome, 'pt', { numeric: true }))
}

/** Preenche os lugares vazios do mês. O que já estava escolhido não muda, e o que já passou antes de `desde` fica como está. Devolve quantos ficaram sem ninguém. */
export function preencherEscala(e: Estado, s: Escala, chave: string, desde = ''): number {
  let faltam = 0
  for (const data of datasDaEscala(e, s, chave).filter((d) => d >= desde)) {
    const novos: number[] = []
    s.lugares.forEach((_, i) => {
      if (!vazio(lugarDe(s, data, i))) return
      const melhor = paraEscala(e, s, data, i).find((x) => !x.impedido)
      if (!melhor) { faltam++; return }
      porLugar(s, data, i, { d: melhor.pessoa.id, a: 1 })
      novos.push(i)
    })
    trocarLugares(s, data, novos)
  }
  return faltam
}

/** As pessoas do dia já estão escolhidas. Trocam entre si até ninguém ficar sempre no mesmo lugar. */
function trocarLugares(s: Escala, data: string, novos: number[]) {
  const desde = `${somarMeses(data.slice(0, 7), -MEMORIA)}-01`
  const antes = Object.entries(s.feita).filter(([d]) => d >= desde && d < data)
  const vezes = (p: string | undefined, i: number) => antes.filter(([, n]) => n[i]?.d === p).length
  const peso = (p: string | undefined, i: number) => vezes(p, i) ** 2
  for (let mudou = true; mudou;) {
    mudou = false
    for (const i of novos) for (const k of novos) {
      const a = lugarDe(s, data, i), b = lugarDe(s, data, k)
      if (i >= k || peso(a.d, k) + peso(b.d, i) >= peso(a.d, i) + peso(b.d, k)) continue
      porLugar(s, data, i, b); porLugar(s, data, k, a)
      mudou = true
    }
  }
}
