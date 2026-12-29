import { useLayoutEffect, useRef } from 'react'
import { flushSync } from 'react-dom'

/** Quem pediu ao aparelho menos movimento vê tudo mudar logo. */
export const parado = () => matchMedia('(prefers-reduced-motion: reduce)').matches
/** Espera que o toque apareça no ecrã. Antes de contas demoradas, senão o botão só mostrava que foi tocado depois de estarem feitas. */
export const mostrarToque = () => new Promise<void>((r) => { if (document.visibilityState === 'visible') requestAnimationFrame(() => setTimeout(r)); else r() })
export const SUAVE = 'cubic-bezier(.2, .8, .2, 1)'

let atual: ViewTransition | undefined
/**
 * Muda de ecrã, de mês ou de vista com o que estava a desaparecer enquanto o novo aparece. Sem isto o ecrã ficava em branco
 * por um instante. Onde o navegador não souber, muda logo.
 */
export function transicao(f: () => void, passo: 'ecra' | 'frente' | 'tras' | 'aba' = 'ecra') {
  if (!document.startViewTransition || document.visibilityState !== 'visible' || parado()) return f()
  const raiz = document.documentElement
  raiz.dataset.passo = passo
  const t = document.startViewTransition(() => flushSync(f)), fim = () => { if (atual === t) { atual = undefined; delete raiz.dataset.passo } }
  atual = t
  // Se outra começar a meio, esta acaba logo. Não é um erro.
  t.ready.catch(() => {})
  t.finished.then(fim, fim)
}

/**
 * As linhas de uma lista deslizam para o sítio novo quando uma entra, sai ou muda de lugar. Cada linha leva `data-linha`.
 * Mede-se a posição na página e não no ecrã, para uma linha ainda a mexer não estragar as contas.
 */
export function useDeslizar<T extends HTMLElement>() {
  const ref = useRef<T>(null), antes = useRef<Map<string, { x: number; y: number }>>(undefined)
  useLayoutEffect(() => {
    const linhas = [...(ref.current?.querySelectorAll<HTMLElement>('[data-linha]') ?? [])], a = antes.current
    const agora = new Map(linhas.map((l) => [l.dataset.linha!, { x: l.offsetLeft, y: l.offsetTop }]))
    antes.current = agora
    if (!a?.size || parado()) return
    for (const l of linhas) {
      const n = agora.get(l.dataset.linha!)!, v = a.get(l.dataset.linha!), x = v ? v.x - n.x : 0, y = v ? v.y - n.y : 0
      // O que vem de muito longe aparece no sítio. A atravessar o ecrã só fazia confusão.
      if (!v || Math.abs(y) > innerHeight * .7) l.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, easing: 'ease-out' })
      else if (Math.abs(x) > 1 || Math.abs(y) > 1) l.animate([{ transform: `translate(${x}px, ${y}px)` }, { transform: 'none' }], { duration: 340, easing: SUAVE })
    }
  })
  return ref
}

export interface Sitio { txt: string; x: number; y: number }
/** Quando dois nomes trocam, cada um diz de onde vem. Se mudou meio mês não se segue ninguém. */
export function deOndeVem(antes: Map<string, Sitio>, agora: Map<string, Sitio>): Map<string, { x: number; y: number }> {
  const mudou = [...agora].filter(([k, v]) => antes.has(k) && antes.get(k)!.txt !== v.txt), r = new Map<string, { x: number; y: number }>()
  if (mudou.length > 4) return r
  for (const [k, v] of mudou) {
    const era = mudou.map(([o]) => antes.get(o)!).find((s) => s.txt === v.txt)
    if (era && v.txt) r.set(k, { x: era.x - v.x, y: era.y - v.y })
  }
  return r
}
