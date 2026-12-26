import type { Estado, Nome, Pessoa } from './tipos'

const ligado = (p?: Pessoa) => (p?.casado ? p.casado.d : undefined)

/** Com quem a pessoa é casada, quando também está na lista da congregação. */
export const conjuge = (e: Estado, p: Pessoa): Pessoa | undefined => { const id = ligado(p); return id ? e.pessoas.find((x) => x.id === id) : undefined }
/** Com quem é casada, em palavras. De quem é de fora pode não se saber o nome. */
export const comQuem = (e: Estado, p: Pessoa): string | undefined => conjuge(e, p)?.nome ?? (p.casado && p.casado.t !== undefined ? p.casado.t || 'alguém de fora da congregação' : undefined)

/**
 * Um casamento é dos dois. Quem fica ligado a alguém da congregação fica também escrito na ficha dessa pessoa, e quem
 * estava ligado a um deles e deixa de estar fica por dizer. Devolve o nome desses. Sem `com` a pessoa também fica por dizer.
 */
export function casar(e: Estado, id: string, com?: Pessoa['casado']): string[] {
  const p = e.pessoas.find((x) => x.id === id), outra = com ? com.d : undefined, q = outra ? e.pessoas.find((x) => x.id === outra) : undefined
  if (!p || q === p || (outra && !q)) return []
  const soltos = e.pessoas.filter((x) => x !== p && x !== q && (ligado(x) === id || (q && ligado(x) === q.id)))
  for (const x of soltos) delete x.casado
  if (q) q.casado = { d: id }
  if (com === undefined) delete p.casado
  else p.casado = com
  return soltos.map((x) => x.nome)
}

/** Depois de juntar duas fichas. Vale o que diz com quem, venha de qual vier, e ninguém fica casado consigo. */
export function juntarCasamentos(e: Estado, id: string, ...ditos: Pessoa['casado'][]) {
  const l = ditos.filter((c) => c !== undefined && !(c && c.d === id))
  casar(e, id, l.find((c) => c && (c.d || c.t)) ?? l.find((c) => c && c.t !== undefined) ?? l[0])
}

/** Depois de abrir uma cópia. Quem já não está na lista fica só com o nome escrito, e o que só um dos dois diz passa a estar nos dois. */
export function acertarCasamentos(e: Estado, nomes: Map<string, string>) {
  for (const p of e.pessoas) {
    const id = ligado(p), q = conjuge(e, p)
    if (!id || ligado(q) === p.id) continue
    if (!q) { const t = nomes.get(id); p.casado = (t ? { t } : {}) satisfies Nome }
    else if (ligado(q)) delete p.casado
    else q.casado = { d: p.id }
  }
}
