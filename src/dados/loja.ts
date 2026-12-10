import { useSyncExternalStore } from 'react'
import { estadoVazio, lerEstado } from './inicial'
import { aplicar, type Chegada } from './registos'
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
export const lojaAtual = () => loja
/** Falso se o que estava neste aparelho se perdeu ou não se consegue ler. */
export const temGuardado = () => !loja.falhaLer && localStorage.getItem(CHAVE) !== null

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

const aMudar = new Set<() => void>()
/** Avisa quando a pessoa muda alguma coisa aqui. O que chega do servidor não conta. */
export const aoMudar = (f: () => void) => { aMudar.add(f) }

let ultimaFusao = { chave: '', quando: 0 }

/** Altera o estado. Com `fusao`, escritas seguidas no mesmo campo contam como um só passo para desfazer. */
export function mudar(f: (e: Estado) => void, fusao = '') {
  const novo = structuredClone(loja.atual)
  f(novo)
  const agora = Date.now()
  const juntar = !!fusao && ultimaFusao.chave === fusao && agora - ultimaFusao.quando < 1500
  ultimaFusao = { chave: fusao, quando: agora }
  publicar({ ...loja, atual: novo, passado: juntar ? loja.passado : [...loja.passado.slice(-59), loja.atual], futuro: [] })
  aMudar.forEach((f) => f())
}

/** Põe no estado o que veio do servidor. Os passos para desfazer também o levam, para desfazer só mexer no que se fez aqui. */
export function receber(chegadas: Chegada[]) {
  if (!chegadas.length) return
  const atual = aplicar(loja.atual, chegadas)
  if (atual === loja.atual) return
  publicar({ ...loja, atual, passado: loja.passado.map((e) => aplicar(e, chegadas)), futuro: loja.futuro.map((e) => aplicar(e, chegadas)) })
}

/** Troca tudo, sem volta atrás. Serve para entrar e sair de uma conta. */
export function substituir(e: Estado) { publicar({ ...loja, atual: e, passado: [], futuro: [] }) }

export function desfazer() {
  const anterior = loja.passado.at(-1)
  if (!anterior) return
  ultimaFusao.chave = ''
  publicar({ ...loja, atual: anterior, passado: loja.passado.slice(0, -1), futuro: [loja.atual, ...loja.futuro] })
  aMudar.forEach((f) => f())
}

/** Depois de uma coisa que já não se pode desfazer como deve ser. */
export function semVolta() { publicar({ ...loja, passado: [], futuro: [] }) }

export function refazer() {
  const seguinte = loja.futuro[0]
  if (!seguinte) return
  ultimaFusao.chave = ''
  publicar({ ...loja, atual: seguinte, passado: [...loja.passado, loja.atual], futuro: loja.futuro.slice(1) })
  aMudar.forEach((f) => f())
}

export const useLoja = () => useSyncExternalStore((f) => { ouvintes.add(f); return () => ouvintes.delete(f) }, () => loja)
export const useEstado = () => useLoja().atual
export const estadoAtual = () => loja.atual

// Outro separador aberto com a mesma app. Fica a valer o que foi escrito por último.
window.addEventListener('storage', (e) => {
  if (e.key !== CHAVE || !e.newValue) return
  try { loja = { ...loja, atual: lerEstado(JSON.parse(e.newValue)), passado: [], futuro: [] }; ouvintes.forEach((f) => f()) } catch { /* ignora o que não se lê */ }
})
