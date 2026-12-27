import { useEffect, useState } from 'react'
import { TODOS_ACESSOS } from './dados/cargos'
import { podeTudo, useNuvem, type Nuvem } from './dados/nuvem'
import type { Acesso } from './dados/tipos'
import { deixaVer, type Vista } from './dados/vistas'
import type { NomeIcone } from './ui/Icone'
import { transicao } from './ui/movimento'

type Zona = 'topo' | 'programas' | 'congregacao' | 'calendario' | 'definicoes'
interface Entrada { v: string; /** O nome diz por si o que lá está. */ t: string; i: NomeIcone; zona: Zona; ajuda: string; /** Basta ter um destes acessos. Vêm de acessos.json. */ precisa?: Acesso[]; /** Mexe em todas as listas ao mesmo tempo. */ precisaTudo?: boolean; soComConta?: boolean; /** Toda a gente abre a página, mas só com um destes acessos é que a muda. */ muda?: Acesso[]; /** Quem não a muda só a abre se o cargo deixar ver uma destas coisas. */ mostra?: Vista[]; /** Quem tem um destes acessos já vê o mesmo numa página completa. */ menosCom?: Acesso[] }

/** As partes do menu, pela ordem em que se veem. A primeira não precisa de título. */
export const ZONAS: { v: Zona; t: string }[] = [{ v: 'topo', t: '' }, { v: 'programas', t: 'Programas' }, { v: 'congregacao', t: 'Congregação' }, { v: 'calendario', t: 'Calendário' }, { v: 'definicoes', t: 'Definições' }]

/**
 * Todos os ecrãs. Para juntar um, põe-se aqui a linha e o TypeScript pede o ecrã em App.tsx. Aparecem todos no menu, arrumados por zonas. No computador fica ao lado e nos outros abre-se nas três linhas.
 */
const TODAS = [
  { v: 'inicio', t: 'Início', i: 'inicio', zona: 'topo', ajuda: 'O que há para tratar' },
  { v: 'designacoes', t: 'As minhas designações', i: 'designacao', zona: 'topo', ajuda: 'O que te calhou, para aceitar ou recusar', soComConta: true },
  { v: 'programa', t: 'Saídas ao campo', i: 'programa', zona: 'programas', ajuda: 'Quem dirige em cada dia do mês, e o PDF', precisa: ['programa'] },
  { v: 'reunioes', t: 'Reuniões', i: 'reuniao', zona: 'programas', ajuda: 'O programa de cada semana e quem faz cada parte', muda: ['designacoes'], mostra: ['reunioes', 'saidas'] },
  { v: 'oradores', t: 'Oradores convidados', i: 'orador', zona: 'programas', ajuda: 'Quem vem fazer o discurso público, e quando', precisa: ['designacoes'] },
  { v: 'publico', t: 'Testemunho público', i: 'turno', zona: 'programas', ajuda: 'Turnos com o expositor', precisa: ['servico'] },
  { v: 'limpeza', t: 'Limpeza e manutenção', i: 'limpeza', zona: 'programas', ajuda: 'Que grupo limpa o salão, e a manutenção de cada mês', precisa: ['escalas'] },
  { v: 'tarefas', t: 'Outras tarefas', i: 'escala', zona: 'programas', ajuda: 'O jardim ou outra coisa que se reparta por todos', precisa: ['escalas'] },
  { v: 'meses', t: 'Programas antigos', i: 'historico', zona: 'programas', ajuda: 'Os meses que já passaram, e trazer PDFs antigos', precisa: ['programa'] },
  { v: 'pessoas', t: 'Pessoas', i: 'pessoas', zona: 'congregacao', ajuda: 'Toda a gente, os cargos e quando cada um pode', precisa: ['pessoas', 'programa'] },
  { v: 'grupos', t: 'Grupos de serviço', i: 'grupos', zona: 'congregacao', ajuda: 'Quem está em cada grupo, quem cuida dele e as visitas', precisa: ['pessoas', 'servico'] },
  { v: 'congregacao', t: 'O meu grupo', i: 'grupos', zona: 'congregacao', ajuda: 'Quem cuida do teu grupo e com quem falar sobre cada coisa', soComConta: true, menosCom: ['pessoas', 'servico'] },
  { v: 'assistencia', t: 'Assistência às reuniões', i: 'assistencia', zona: 'congregacao', ajuda: 'Quantos estiveram e a média de cada mês', precisa: ['designacoes'] },
  { v: 'territorios', t: 'Territórios', i: 'territorio', zona: 'congregacao', ajuda: 'Quem tem cada um e há quanto tempo', precisa: ['territorios'] },
  { v: 'semana', t: 'Horários e locais', i: 'semana', zona: 'calendario', ajuda: 'Dias, horas e sítios das reuniões e das saídas, e os feriados', precisa: ['programa'] },
  { v: 'eventos', t: 'Assembleias e eventos', i: 'evento', zona: 'calendario', ajuda: 'Assembleias, congresso, Celebração e visitas', precisa: ['programa'] },
  { v: 'lembretes', t: 'Lembretes', i: 'lembrete', zona: 'calendario', ajuda: 'O que não pode falhar em cada mês', precisa: ['servico'] },
  { v: 'folha', t: 'Aspeto do PDF', i: 'folha', zona: 'definicoes', ajuda: 'Título, cores e modelo da folha das saídas', precisa: ['programa'] },
  { v: 'copias', t: 'Cópias de segurança', i: 'copias', zona: 'definicoes', ajuda: 'Guardar tudo num ficheiro e voltar a abrir', precisaTudo: true },
  { v: 'contas', t: 'Contas e acessos', i: 'chave', zona: 'definicoes', ajuda: 'Quem entra na app e o que pode fazer', precisa: ['contas'], soComConta: true },
  { v: 'conta', t: 'A minha conta', i: 'conta', zona: 'definicoes', ajuda: 'Email, palavra-passe e sair', soComConta: true },
] as const satisfies readonly Entrada[]
export type EcraComRota = (typeof TODAS)[number]['v']
export type Ecra = EcraComRota
export type Rota = Entrada & { v: EcraComRota }
export const ROTAS: readonly Rota[] = TODAS

export const podeVer = (r: Rota, n: Nuvem) => {
  if (r.soComConta && n.ligacao !== 'dentro') return false
  if (r.menosCom?.some((a) => n.sessao?.eu?.pode.includes(a))) return false
  if (r.precisaTudo) return podeTudo(n)
  if (r.mostra && n.ligacao === 'dentro' && !r.muda?.some((a) => n.sessao?.eu?.pode.includes(a))) return deixaVer(n.sessao?.eu, ...r.mostra)
  if (n.ligacao !== 'dentro' || !r.precisa) return true
  return r.precisa.some((a) => n.sessao?.eu?.pode.includes(a))
}
/** As páginas que uma conta com estes acessos abre, além do que toda a gente tem. */
export const paginasCom = (pode: Acesso[]) => (pode.length ? ROTAS.filter((r) => (r.precisaTudo ? TODOS_ACESSOS.every((a) => pode.includes(a)) : (r.precisa ?? r.muda)?.some((a) => pode.includes(a)))).map((r) => r.t) : [])
export const usePode = (a: Acesso) => { const n = useNuvem(); return n.ligacao !== 'dentro' || !!n.sessao?.eu?.pode.includes(a) }

/** Esta página já teve outro nome, e pode haver quem tenha o endereço antigo guardado. */
const ANTES: Record<string, string> = { escalas: 'tarefas', mais: 'inicio' }
const doEndereco = (): Ecra => { const a = location.hash.slice(1), h = ANTES[a] ?? a; return ROTAS.find((r) => r.v === h)?.v ?? 'inicio' }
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
