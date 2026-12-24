import { useSyncExternalStore } from 'react'
import { soLer } from './api'

/** Quem administra está a ver a app como outra pessoa. Enquanto dura, nada do que é dela segue para o servidor. */
export interface VerComo { pessoa: string; nome: string; /** As páginas que a conta dela abre, além do que toda a gente tem. */ paginas: string[] }
let atual: (VerComo & { voltar: string }) | undefined
const ouvintes = new Set<() => void>()
const por = (v: typeof atual) => { atual = v; soLer(!!v); ouvintes.forEach((f) => f()) }

export const verComo = (v: VerComo) => { const voltar = location.hash; por({ ...v, voltar }); location.hash = 'designacoes' }
export const deixarDeVer = () => { const v = atual?.voltar ?? ''; por(undefined); location.hash = v || 'inicio' }
export const useVerComo = () => useSyncExternalStore((f) => { ouvintes.add(f); return () => ouvintes.delete(f) }, () => atual)
