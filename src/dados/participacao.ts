import { somarMeses } from './calendario'
import { impedimento, ritmo, textoNome, usos, vazio, type Novo, type Uso } from './distribuir'
import { eDoFeriado } from './horario'
import { quemFoi } from './idas'
import { entra, SAIDAS } from './participa'
import type { Estado, Pessoa } from './tipos'

export type Comparado = 'menos' | 'normal' | 'mais'
export interface Linha {
  pessoa: Pessoa
  /** Já dirigiu e ainda vai dirigir, dentro do período. */
  feitas: Uso[]
  marcadas: Uso[]
  /** Quantas lhe cabiam se cada saída fosse repartida por igual entre quem podia nesse dia. */
  cabiam: number
  comparado: Comparado
  /** Está a começar ou voltou há pouco. Tem menos do que os outros e isso não quer dizer nada. */
  novo?: Novo
}
export interface Participacoes { linhas: Linha[]; de: string; ate: string; total: number; /** Ainda são poucas para se dizer quem faz mais ou menos. */ poucas: boolean; /** Saídas de quem já não entra na escolha. */ outros: number }

/**
 * Quem dirigiu mais e menos nos últimos meses, contando também o que já está marcado. A estimativa é justa com quem só pode
 * em certos dias, porque cada saída só conta para quem podia nela.
 */
export function participacaoNasSaidas(e: Estado, meses: number, hoje: string): Participacoes {
  const de = somarMeses(hoje.slice(0, 7), 1 - meses), chaves = Object.keys(e.meses).filter((k) => k >= de && e.meses[k].dias.length).sort()
  const dentro = Object.fromEntries(chaves.map((k) => [k, e.meses[k]])), mapa = usos(dentro)
  const gente = e.pessoas.filter((p) => entra(p, SAIDAS) && p.ativo), cabe = new Map(gente.map((p) => [p.id, 0]))
  let total = 0, outros = 0
  for (const k of chaves) {
    const noMes = new Map<string, number>()
    for (const dia of dentro[k].dias) if (!dia.anulado) for (const s of dia.saidas) for (const marcado of s.nomes) {
      const n = quemFoi(dentro[k], s.id, marcado)
      if (vazio(n) || !textoNome(n, e.pessoas)) continue
      if (!n.d || !cabe.has(n.d)) { outros++; continue }
      total++
      const podiam = gente.filter((p) => p.id === n.d || !impedimento(p, dia.data, s.hora, eDoFeriado(e, dia, s.hora)))
      for (const p of podiam) noMes.set(p.id, (noMes.get(p.id) ?? 0) + 1 / podiam.length)
    }
    for (const p of gente) { const v = noMes.get(p.id) ?? 0; cabe.set(p.id, cabe.get(p.id)! + (p.maxMes ? Math.min(v, p.maxMes) : v)) }
  }
  const { novos } = ritmo(e, usos(e.meses), hoje.slice(0, 7))
  const linhas = gente.map((pessoa): Linha => {
    const l = mapa.get(pessoa.id) ?? [], cabiam = cabe.get(pessoa.id)!, d = l.length - cabiam, novo = novos.get(pessoa.id)
    // Uma saída a mais ou a menos acontece por acaso. Só se diz quando é mais do que isso.
    return { pessoa, feitas: l.filter((u) => u.data < hoje), marcadas: l.filter((u) => u.data >= hoje), cabiam, novo, comparado: !novo && d <= -1 && l.length <= cabiam * .7 ? 'menos' : d >= 1 && l.length >= cabiam * 1.3 ? 'mais' : 'normal' }
  }).sort((a, b) => b.feitas.length + b.marcadas.length - a.feitas.length - a.marcadas.length || a.pessoa.nome.localeCompare(b.pessoa.nome, 'pt'))
  return { linhas, de: chaves[0] ?? '', ate: chaves.at(-1) ?? '', total, poucas: total < gente.length * 1.5, outros }
}
