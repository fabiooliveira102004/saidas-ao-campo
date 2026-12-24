import { grupoDe } from './grupos'
import { idaDe, quemFoi } from './idas'
import { dizerManutencao, manutencoesPorVir, vaiNaManutencao } from './manutencao'
import { dizerNaVez, doGrupo, limpezaDe, todasAsVezes, vezesDoGrupo } from './limpeza'
import { dataDe, dizerLado, postosDe, respostaEm, type Estado3 } from './reunioes'
import { respostaDe } from './respostas'
import type { Estado, Pessoa } from './tipos'

/*
 * O que uma pessoa tem marcado e o que já fez, de tudo o que quem está a ver pode ver. Nada disto se guarda. Lê-se dos
 * programas, por isso está sempre certo com eles.
 */

export type ComoFicou = Estado3 | /** Ainda ninguém lhe disse, porque o programa não foi publicado. */ 'rascunho' | /** Estava marcado e não foi. */ 'faltou'
export interface Passo { k: string; data: string; texto: string; sub?: string; como?: ComoFicou }
export interface Historia { /** Da mais próxima para a mais longe. */ vem: Passo[]; /** Da mais recente para a mais antiga. */ foi: Passo[] }

export function historiaDe(e: Estado, p: Pessoa, hoje: string): Historia {
  const l: Passo[] = [], grupo = grupoDe(e, p)?.id
  for (const m of Object.values(e.meses)) for (const d of m.dias) if (!d.anulado) for (const s of d.saidas) s.nomes.forEach((n, i) => {
    const foi = d.data < hoje ? quemFoi(m, s.id, n) : n, k = `${s.id} ${i}`, base = { k, data: d.data, texto: 'Dirigir a saída ao campo', sub: [s.hora, d.locais[i]].filter(Boolean).join(', ') }
    if (foi.d === p.id) {
      const r = d.data >= hoje && respostaDe(e.respostas, { data: d.data, hora: s.hora, saida: s.id, indice: i }, p.id)
      l.push({ ...base, ...(d.data >= hoje && { como: !m.publicado ? 'rascunho' as const : r ? (r.pode ? 'aceitou' as const : 'recusou' as const) : 'espera' as const }) })
    } else if (n.d === p.id && idaDe(m, s.id, n)?.foi === false) l.push({ ...base, como: 'faltou' })
  })
  for (const x of e.encontros) {
    const data = dataDe(e, x)
    for (const { parte, lado, nome } of postosDe(x)) if (nome.d === p.id) l.push({ k: `${x.id} ${parte.id} ${lado}`, data, texto: dizerLado(parte, lado), ...(data >= hoje && { como: x.publicado ? respostaEm(e.aceites, x, parte.id, lado, p.id) : 'rascunho' as const }) })
  }
  for (const s of e.escalas) for (const [data, nomes] of Object.entries(s.feita)) nomes.slice(0, s.lugares.length).forEach((n, i) => { if (n.d && n.d === (s.grupos ? grupo : p.id)) l.push({ k: `${s.id} ${data} ${i}`, data, texto: s.nome, sub: [s.lugares[i], s.grupos && 'com o grupo'].filter(Boolean).join(', ') || undefined }) })
  const limpeza = limpezaDe(e)
  if (limpeza && grupo) {
    for (const v of vezesDoGrupo(limpeza, todasAsVezes(e, limpeza), grupo)) l.push({ k: `limpeza ${v.chave}`, data: v.de < hoje && v.ate >= hoje ? hoje : v.de, texto: 'Limpeza do salão', sub: `com o grupo, ${dizerNaVez(v, limpeza.como)}` })
    for (const g of limpeza.gerais) if (doGrupo(g, grupo)) l.push({ k: `geral ${g.id}`, data: g.data, texto: 'Limpeza geral do salão', sub: [g.hora, g.grupos.length ? 'com o grupo' : 'com todos'].filter(Boolean).join(', ') })
  }
  // Só as próximas. As que passaram saem da regra, que pode ter mudado entretanto.
  if (limpeza?.manutencao) for (const v of manutencoesPorVir(e, limpeza.manutencao, hoje, 2)) if (vaiNaManutencao(v, grupo)) l.push({ k: `manutencao ${v.mes}`, data: v.data ?? (v.semana < hoje ? hoje : v.semana), texto: 'Manutenção do salão', sub: [v.data ? v.hora : dizerManutencao(v), v.todos ? 'com todos' : 'com o grupo'].filter(Boolean).join(', ') })
  for (const t of e.turnos) if (t.nomes.some((n) => n.d === p.id)) l.push({ k: t.id, data: t.data, texto: 'Testemunho público', sub: [`das ${t.de} às ${t.ate}`, t.local].filter(Boolean).join(', ') })
  const cresce = (a: Passo, b: Passo) => a.data.localeCompare(b.data)
  return { vem: l.filter((x) => x.data >= hoje).sort(cresce), foi: l.filter((x) => x.data < hoje).sort((a, b) => cresce(b, a)) }
}
