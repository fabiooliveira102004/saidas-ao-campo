import { useSyncExternalStore } from 'react'
import { estadoVazio, lerEstado } from './inicial'
import type { Estado } from './tipos'

const CHAVE = 'saidas-ao-campo'
const ouvintes = new Set<() => void>()

interface Loja { atual: Estado; passado: Estado[]; futuro: Estado[]; falhaGuardar: boolean; falhaLer: boolean }

function carregar(): Loja {
  const base: Loja = { atual: estadoVazio(), passado: [], futuro: [], falhaGuardar: false, falhaLer: false }
  const cru = localStorage.getItem(CHAVE)
  if (!cru) return base
  try {
    return { ...base, atual: lerEstado(JSON.parse(cru)) }
  } catch {
    // Não deitar nada fora. Guarda o que lá estava antes de começar de novo.
    localStorage.setItem(`${CHAVE}-ilegivel-${Date.now()}`, cru)
    return { ...base, falhaLer: true }
  }
}

let loja = carregar()

function publicar(nova: Loja) {
  loja = nova
  try {
    localStorage.setItem(CHAVE, JSON.stringify(loja.atual))
    loja.falhaGuardar = false
  } catch {
    loja.falhaGuardar = true
  }
  ouvintes.forEach((f) => f())
}

let ultimaFusao = { chave: '', quando: 0 }

/** Altera o estado. Com `fusao`, escritas seguidas no mesmo campo contam como um só passo para desfazer. */
export function mudar(f: (e: Estado) => void, fusao = '') {
  const novo = structuredClone(loja.atual)
  f(novo)
  const agora = Date.now()
  const juntar = !!fusao && ultimaFusao.chave === fusao && agora - ultimaFusao.quando < 1500
  ultimaFusao = { chave: fusao, quando: agora }
  publicar({ ...loja, atual: novo, passado: juntar ? loja.passado : [...loja.passado.slice(-59), loja.atual], futuro: [] })
}

export function desfazer() {
  const anterior = loja.passado.at(-1)
  if (!anterior) return
  ultimaFusao.chave = ''
  publicar({ ...loja, atual: anterior, passado: loja.passado.slice(0, -1), futuro: [loja.atual, ...loja.futuro] })
}

export function refazer() {
  const seguinte = loja.futuro[0]
  if (!seguinte) return
  ultimaFusao.chave = ''
  publicar({ ...loja, atual: seguinte, passado: [...loja.passado, loja.atual], futuro: loja.futuro.slice(1) })
}

export const useLoja = () => useSyncExternalStore((f) => { ouvintes.add(f); return () => ouvintes.delete(f) }, () => loja)
export const useEstado = () => useLoja().atual
export const estadoAtual = () => loja.atual

// Outro separador aberto com a mesma app. Fica a valer o que foi escrito por último.
window.addEventListener('storage', (e) => {
  if (e.key !== CHAVE || !e.newValue) return
  try { loja = { ...loja, atual: lerEstado(JSON.parse(e.newValue)), passado: [], futuro: [] }; ouvintes.forEach((f) => f()) } catch { /* ignora o que não se lê */ }
})
