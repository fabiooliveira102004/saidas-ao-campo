import { useEffect, useState } from 'react'
import { podeTudo, useNuvem, type Nuvem } from './dados/nuvem'
import type { Acesso } from './dados/tipos'
import type { NomeIcone } from './ui/Icone'
import { transicao } from './ui/movimento'

type Zona = 'topo' | 'programa' | 'servico' | 'app'
interface Entrada { v: string; t: string; i: NomeIcone; zona: Zona; ajuda: string; /** No telemóvel, quando não cabe em baixo, vai para Mais. */ podeSair?: true; /** Basta ter um destes acessos. Vêm de acessos.json. */ precisa?: Acesso[]; /** Mexe em todas as listas ao mesmo tempo. */ precisaTudo?: boolean; soComConta?: boolean }

/**
 * Todos os ecrãs. Para juntar um, põe-se aqui a linha e o TypeScript pede o ecrã em App.tsx. No computador aparecem todos ao lado. No telemóvel ficam cinco em baixo e os outros a um toque.
 */
const TODAS = [
  { v: 'inicio', t: 'Início', i: 'inicio', zona: 'topo', ajuda: 'O que há para tratar' },
  { v: 'programa', t: 'Saídas', i: 'programa', zona: 'topo', ajuda: 'Quem dirige em cada dia do mês', precisa: ['programa'] },
  { v: 'reunioes', t: 'Reuniões', i: 'reuniao', zona: 'topo', ajuda: 'O programa de cada semana e quem faz cada parte' },
  { v: 'designacoes', t: 'Designações', i: 'designacao', zona: 'topo', ajuda: 'As tuas, para aceitar ou recusar', soComConta: true },
  { v: 'oradores', t: 'Oradores', i: 'orador', zona: 'topo', podeSair: true, ajuda: 'Quem convidar para os discursos e quando vem', precisa: ['designacoes'] },
  { v: 'pessoas', t: 'Pessoas', i: 'pessoas', zona: 'topo', podeSair: true, ajuda: 'Lista, cargos e quando podem', precisa: ['pessoas', 'programa'] },
  { v: 'grupos', t: 'Grupos', i: 'grupos', zona: 'servico', ajuda: 'Quem está em cada um, e as visitas', precisa: ['pessoas', 'servico'] },
  { v: 'territorios', t: 'Territórios', i: 'territorio', zona: 'servico', ajuda: 'Quem tem cada um e há quanto tempo', precisa: ['territorios'] },
  { v: 'publico', t: 'Testemunho público', i: 'turno', zona: 'servico', ajuda: 'Turnos com o expositor', precisa: ['servico'] },
  { v: 'lembretes', t: 'Lembretes', i: 'lembrete', zona: 'servico', ajuda: 'O que se repete todos os meses', precisa: ['servico'] },
  { v: 'escalas', t: 'Escalas', i: 'escala', zona: 'servico', ajuda: 'Som, indicadores, limpeza e outras', precisa: ['escalas'] },
  { v: 'eventos', t: 'Eventos', i: 'evento', zona: 'programa', ajuda: 'Assembleias, congresso, Celebração e visitas', precisa: ['programa'] },
  { v: 'semana', t: 'Horário', i: 'semana', zona: 'programa', ajuda: 'Reuniões, saídas, feriados e locais', precisa: ['programa'] },
  { v: 'folha', t: 'Aspeto da folha', i: 'folha', zona: 'programa', ajuda: 'Título, cores e modelo do PDF', precisa: ['programa'] },
  { v: 'meses', t: 'Meses anteriores', i: 'historico', zona: 'programa', ajuda: 'Ver, comparar e trazer PDFs antigos', precisa: ['programa'] },
  { v: 'copias', t: 'Cópias', i: 'copias', zona: 'app', ajuda: 'Guardar e abrir', precisaTudo: true },
  { v: 'contas', t: 'Contas e acessos', i: 'chave', zona: 'app', ajuda: 'Quem entra na app e o que pode fazer', precisa: ['contas'], soComConta: true },
  { v: 'conta', t: 'A minha conta', i: 'conta', zona: 'app', ajuda: 'Email, palavra-passe e sair', soComConta: true },
] as const satisfies readonly Entrada[]
export type EcraComRota = (typeof TODAS)[number]['v']
/** "servico" e "mais" são as portas do telemóvel, que só mostram os outros ecrãs. */
export type Ecra = EcraComRota | 'servico' | 'mais'
export type Rota = Entrada & { v: EcraComRota }
export const ROTAS: readonly Rota[] = TODAS

export const podeVer = (r: Rota, n: Nuvem) => {
  if (r.soComConta && n.ligacao !== 'dentro') return false
  if (r.precisaTudo) return podeTudo(n)
  if (n.ligacao !== 'dentro' || !r.precisa) return true
  return r.precisa.some((a) => n.sessao?.eu?.pode.includes(a))
}
/** No telemóvel cabem cinco em baixo. Se houver mais, vai primeiro o Serviço para dentro de Mais, e depois os que podem sair, pela ordem em que estão. */
export function emBaixo(n: Nuvem, fone: boolean) {
  const l = ROTAS.filter((r) => podeVer(r, n)), topo = l.filter((r) => r.zona === 'topo'), servico = l.some((r) => r.zona === 'servico')
  const aMais = fone ? topo.length + Number(servico) + 1 - 5 : 0, sai = aMais > 0 && servico, saem = topo.filter((r) => r.podeSair).slice(0, Math.max(0, aMais - Number(sai)))
  return { topo: topo.filter((r) => !saem.includes(r)), saem, servicoSai: sai }
}
export const usePode = (a: Acesso) => { const n = useNuvem(); return n.ligacao !== 'dentro' || !!n.sessao?.eu?.pode.includes(a) }

const doEndereco = (): Ecra => { const h = location.hash.slice(1); return h === 'servico' || h === 'mais' ? h : (ROTAS.find((r) => r.v === h)?.v ?? 'inicio') }
export const ir = (e: Ecra) => { location.hash = e }
export function useEcra(): Ecra {
  const [e, setE] = useState(doEndereco)
  useEffect(() => {
    const f = () => transicao(() => { setE(doEndereco()); window.scrollTo({ top: 0 }) })
    window.addEventListener('hashchange', f)
    return () => window.removeEventListener('hashchange', f)
  }, [])
  return e
}
