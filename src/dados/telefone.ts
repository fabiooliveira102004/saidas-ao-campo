/** O número como se marca, com o indicativo. Nove algarismos são de cá. Devolve undefined se não parecer um número inteiro. */
export function marcar(t?: string): string | undefined {
  const cru = (t ?? '').trim(), n = cru.replace(/\D/g, '')
  if (/^(\+|00)/.test(cru)) { const i = cru.startsWith('+') ? n : n.slice(2); return /^351/.test(i) ? (/^351[239]\d{8}$/.test(i) ? `+${i}` : undefined) : /^[1-9]\d{7,14}$/.test(i) ? `+${i}` : undefined }
  return /^[239]\d{8}$/.test(n) ? `+351${n}` : undefined
}
/** Arrumado para se ler. O que não se reconhece fica como foi escrito. */
export function arrumar(t: string): string {
  const n = marcar(t)
  if (!n) return t.trim()
  return n.startsWith('+351') ? n.slice(4).replace(/(\d{3})(\d{3})(\d{3})/, '$1 $2 $3') : t.trim().replace(/^00/, '+').replace(/\s+/g, ' ')
}
/** Um número fixo não tem WhatsApp. */
export const temWhatsApp = (t?: string) => { const n = marcar(t); return !!n && !/^\+351[23]/.test(n) }
export const paraLigar = (t: string) => `tel:${marcar(t)}`
/** Abre a conversa com essa pessoa, com o texto já escrito. Quem envia é quem está a usar a app. */
export const paraWhatsApp = (t: string, texto = '') => `https://wa.me/${marcar(t)!.slice(1)}${texto && `?text=${encodeURIComponent(texto)}`}`
