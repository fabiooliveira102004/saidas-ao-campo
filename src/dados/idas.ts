import { DIAS, deIso, diaSemana, diasEntre, MESES, somarDias } from './calendario'
import { simples } from './nomes'
import type { Dia, Estado, Ida, Mes, Nome, Saida } from './tipos'

/*
 * O programa diz quem estava marcado. Aqui fica quem foi mesmo. Está à parte dos dias, por isso não entra na folha, não
 * conta como mudança por publicar e nunca chega a quem só vê o programa. Enquanto ninguém disser nada, conta quem estava
 * marcado.
 */

const semNome = (n: Nome | undefined) => !n || (!n.d && !n.t?.trim())
const mesmo = (a: Nome, b: Nome) => (a.d || b.d ? a.d === b.d : (a.t ?? '').trim().toLocaleLowerCase('pt') === (b.t ?? '').trim().toLocaleLowerCase('pt'))

/** O que se disse desta pessoa nesta saída. Se entretanto passou a estar outra marcada, já não vale. */
export const idaDe = (m: Pick<Mes, 'foram'> | undefined, saida: string, n: Nome | undefined): Ida | undefined => (n && !semNome(n) ? m?.foram?.find((x) => x.saida === saida && mesmo(x.era, n)) : undefined)

/** Quem conta para esta saída. Vazio se quem estava marcado não foi e ninguém ficou no lugar. */
export function quemFoi(m: Pick<Mes, 'foram'>, saida: string, n: Nome): Nome {
  const x = m.foram?.length ? idaDe(m, saida, n) : undefined
  return !x || x.foi ? n : x.quem ?? {}
}

/** Falta dizer se foi, ou quem foi em vez dele. */
export const emAberto = (x: Ida | undefined) => !x || (!x.foi && !x.quem && !x.ninguem)

/** Depois disto já ninguém se lembra, e a app deixa de perguntar. Continua a dar para dizer. */
export const PERGUNTAR = 28
export interface Momento { hoje: string; /** HH:MM */ hora: string }
export const agoraMesmo = (d = new Date()): Momento => ({ hoje: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`, hora: `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` })
export const jaFoi = (data: string, hora: string, m: Momento) => data < m.hoje || (data === m.hoje && hora <= m.hora)
export const aindaSePergunta = (data: string, m: Momento) => data >= somarDias(m.hoje, -PERGUNTAR)

export interface PorConfirmar { chave: string; dia: Dia; saida: Saida; indice: number; nome: Nome; ida?: Ida }
/** As saídas das últimas semanas, da mais recente para a mais antiga. */
export function ultimasIdas(e: Pick<Estado, 'meses'>, m: Momento, chave?: string): PorConfirmar[] {
  const l: PorConfirmar[] = []
  for (const mes of Object.values(e.meses)) {
    if (chave ? mes.chave !== chave : mes.chave > m.hoje.slice(0, 7) || mes.chave < somarDias(m.hoje, -PERGUNTAR).slice(0, 7)) continue
    for (const dia of mes.dias) if (!dia.anulado && aindaSePergunta(dia.data, m)) for (const saida of dia.saidas) if (jaFoi(dia.data, saida.hora, m)) saida.nomes.forEach((nome, indice) => {
      if (!semNome(nome)) l.push({ chave: mes.chave, dia, saida, indice, nome, ida: idaDe(mes, saida.id, nome) })
    })
  }
  return l.sort((a, b) => b.dia.data.localeCompare(a.dia.data) || a.saida.hora.localeCompare(b.saida.hora) || a.indice - b.indice)
}

export interface Resultado { foi: boolean; quem?: Nome; ninguem?: true }
/**
 * Diz se foi ou não. Sem resultado volta a ficar por dizer. O número é da saída e da pessoa, e não do lugar, porque os dois
 * nomes de uma manhã podem trocar de casa. Aproveita-se para esquecer o que era de saídas que já não existem.
 */
export function dizerIda(m: Mes, saida: string, nome: Nome, r?: Resultado) {
  const id = `${saida}-${nome.d ?? simples(nome.t ?? '').replace(/\W+/g, '-')}`.slice(0, 60), era: Nome = nome.d ? { d: nome.d } : { t: nome.t ?? '' }, ha = new Set(m.dias.flatMap((d) => d.saidas.map((s) => s.id)))
  const l = (m.foram ?? []).filter((x) => ha.has(x.saida) && x.id !== id && !(x.saida === saida && mesmo(x.era, nome)))
  if (r) l.push({ id, saida, era, foi: r.foi, ...(!r.foi && r.quem && !semNome(r.quem) ? { quem: r.quem.d ? { d: r.quem.d } : { t: r.quem.t } } : !r.foi && r.ninguem ? { ninguem: true as const } : {}) })
  if (l.length) m.foram = l; else delete m.foram
}

export interface Falta { data: string; chave: string; diaId: string; hora: string; indice: number; quem?: Nome; ninguem?: true }
/** As vezes em que cada um estava marcado e não foi, da mais antiga para a mais recente. */
export function faltas(meses: Record<string, Mes>): Map<string, Falta[]> {
  const r = new Map<string, Falta[]>()
  for (const m of Object.values(meses)) if (m.foram?.some((x) => !x.foi)) for (const d of m.dias) if (!d.anulado) for (const s of d.saidas) s.nomes.forEach((n, indice) => {
    const x = idaDe(m, s.id, n)
    if (n.d && x && !x.foi) r.set(n.d, [...(r.get(n.d) ?? []), { data: d.data, chave: m.chave, diaId: d.id, hora: s.hora, indice, ...(x.quem && { quem: x.quem }), ...(x.ninguem && { ninguem: x.ninguem }) }])
  })
  for (const l of r.values()) l.sort((a, b) => a.data.localeCompare(b.data))
  return r
}

/** Durante quanto tempo é que uma saída que ficou por fazer ainda se compensa. */
export const COMPENSAR = 60
/** A saída a que não foi há pouco e que ainda não teve outra em troca antes desta data. */
export const porCompensar = (l: Falta[] | undefined, data: string, ultima?: string) => l?.filter((x) => x.data < data && diasEntre(x.data, data) <= COMPENSAR && (!ultima || ultima < x.data)).at(-1)
/**
 * Quem faltou e volta mais cedo do que o costume, porque lhe marcaram outra em troca. Cada falta explica uma vez só. As
 * datas são as da pessoa, por ordem, e "cedo" diz se o intervalo é curto.
 */
export function emTroca(l: Falta[] | undefined, datas: string[], data: string, cedo: (dias: number) => boolean): Falta | undefined {
  const perto = l?.filter((x) => x.data < data && diasEntre(x.data, data) <= COMPENSAR)
  if (!perto?.length) return undefined
  const usadas = datas.filter((d, i) => d < data && d > perto[0].data && i > 0 && cedo(diasEntre(datas[i - 1], d))).length
  return perto[usadas]
}

export const dizDia = (iso: string) => `${deIso(iso).getDate()} de ${MESES[deIso(iso).getMonth()]}`
export const diaComNome = (iso: string) => `${DIAS[diaSemana(iso)]}, ${dizDia(iso)}`
