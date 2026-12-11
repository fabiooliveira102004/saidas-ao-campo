import { inicioSemana, novoId, paraIso, somarDias } from './calendario'
import { cargosPadrao } from './cargos'
import { FOLHA_PADRAO, lerCargo, lerFolha, lerMes, lerOpcoes, lerPessoa, lerRegra } from './leitores'
import { LISTAS, type Campo } from './listas'
import { PUBLICO, SAIDAS } from './participa'
import { novaPessoa } from './pessoas'
import { DO_SERVICO, DOS_TERRITORIOS } from './responsavel'
import type { Estado, Pessoa, Regra, Tarefa } from './tipos'

const regra = (r: Partial<Regra>): Regra => ({ id: novoId(), dia: 6, horas: ['09:30'], locais: ['Salão Reino'], ocorrencias: [], meses: [], ativa: true, ...r })

export const regrasPadrao = (): Regra[] => [
  regra({ dia: 2, horas: ['15:15'], locais: ['Zoom'], ocorrencias: [1] }),
  regra({ dia: 4, horas: ['15:00'] }),
  regra({ dia: 6, horas: ['09:30', '14:30'] }),
  regra({ dia: 0, horas: ['09:30'], locais: ['Casa 1', 'Casa 2'] }),
]

export const estadoVazio = (): Estado => ({
  ...(Object.fromEntries(Object.values(LISTAS).map((l) => [l.campo, []])) as unknown as Pick<Estado, Campo>),
  versao: 2, pessoas: [], cargos: cargosPadrao(), regras: [], meses: {}, folha: { ...FOLHA_PADRAO }, opcoes: {},
})

const INVENTADOS = ['Abel Moura', 'Bento Salgado', 'Caetano Pires', 'Duarte Leal', 'Elias Brandão', 'Fausto Neves', 'Gil Queirós', 'Horácio Lemos', 'Ivo Tavares', 'Jaime Couto']
/** Se o que está aberto é o exemplo. Avisa-se sempre, para ninguém pensar que são pessoas a sério. */
export const eExemplo = (e: Estado) => INVENTADOS.filter((n) => e.pessoas.some((p) => p.nome === n)).length >= 6

/** Nomes inventados, só para experimentar. */
export function estadoExemplo(hoje = new Date()): Estado {
  const dirigem = INVENTADOS.map((n, i) => novaPessoa(n, { cargos: ['publicador', i < 4 ? 'anciao' : 'servo'], entra: i % 2 ? [SAIDAS, PUBLICO] : [SAIDAS], grupo: `g${i % 3}` }))
  const outros = ['Lídia Moura', 'Marta Pires', 'Noémia Leal', 'Olga Tavares'].map((n, i) => novaPessoa(n, { cargos: [i % 2 ? 'publicador' : 'pioneiro-regular'], entra: [PUBLICO], grupo: `g${i % 3}` }))
  dirigem[0].cargos.push('superintendente-servico')
  for (const i of [0, 1, 2]) { dirigem[i + 1].grupo = dirigem[i + 4].grupo = `g${i}`; dirigem[i + 1].cargos.push('superintendente-grupo'); dirigem[i + 4].cargos.push('ajudante-grupo') }
  dirigem[5].cargos.push('territorios')
  const dia = (n: number) => somarDias(paraIso(hoje), n)
  const entrega = (p: Pessoa, saiu: number, voltou?: number) => ({ id: novoId(), quem: { d: p.id }, saiu: dia(saiu), voltou: voltou === undefined ? undefined : dia(voltou) })
  return {
    ...estadoVazio(), regras: regrasPadrao().map((r) => (r.locais.length > 1 ? { ...r, grupos: [['g0', 'g1'], ['g2']] } : r)), pessoas: [...dirigem, ...outros], tarefas: tarefasPadrao(),
    grupos: ['Grupo 1', 'Grupo 2', 'Grupo 3'].map((nome, i) => ({ id: `g${i}`, nome, responsavel: dirigem[i + 1].id, ajudante: dirigem[i + 4].id })),
    reunioes: [{ id: novoId(), tipo: 'meio', dia: 4, hora: '19:30', local: 'Salão Reino' }, { id: novoId(), tipo: 'fim', dia: 0, hora: '15:00', local: 'Salão Reino' }],
    feriados: [{ id: novoId(), horas: ['09:30'], local: 'Salão Reino', fora: ['ano-novo', 'pascoa', 'natal'], so: false }],
    visitas: [{ id: novoId(), grupo: 'g0', data: dia(-30), feita: true }],
    eventos: [
      { id: novoId(), tipo: 'visita', nome: 'Visita do superintendente de circuito', de: somarDias(inicioSemana(dia(40)), 1), ate: somarDias(inicioSemana(dia(40)), 6), semSaida: false, reunioes: { meio: somarDias(inicioSemana(dia(40)), 1) }, avisar: 30 },
      { id: novoId(), tipo: 'assembleia', nome: 'Assembleia de circuito', de: somarDias(inicioSemana(dia(70)), 6), ate: somarDias(inicioSemana(dia(70)), 6), semSaida: true, reunioes: { meio: 'nao', fim: 'nao' }, avisar: 14 },
    ],
    territorios: [
      { id: novoId(), numero: '1', nome: 'Zona da igreja', entregas: [entrega(outros[0], -150)] },
      { id: novoId(), numero: '2', nome: 'Rua da fábrica', entregas: [entrega(outros[1], -40)] },
      { id: novoId(), numero: '3', nome: 'Bairro novo', entregas: [entrega(dirigem[2], -260, -200)] },
    ],
  }
}

export const tarefasPadrao = (): Tarefa[] => [
  { id: 'visitar-grupo', titulo: 'Combinar a visita do mês a um grupo', dia: 1, meses: [], feitas: [], cargo: DO_SERVICO },
  { id: 'ver-territorios', titulo: 'Ver os territórios parados', dia: 10, meses: [], feitas: [], cargo: DOS_TERRITORIOS },
  { id: 'pedir-ausencias', titulo: 'Perguntar quem vai estar fora no mês seguinte', dia: 15, meses: [], feitas: [], cargo: DO_SERVICO },
]

const objeto = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x)
const CHAVE = /^\d{4}-(0[1-9]|1[0-2])$/

/**
 * Aceita uma cópia vinda de fora e devolve só o que reconhece. Lança erro se não for desta app.
 * A versão 1 só tinha dirigentes. Entram todos como pessoas que dirigem.
 */
export function lerEstado(x: unknown): Estado {
  if (!objeto(x) || (x.versao !== 1 && x.versao !== 2) || !objeto(x.meses)) throw new Error('Este ficheiro não é uma cópia desta app.')
  const de = <T,>(l: unknown, f: (x: unknown) => T | undefined) => (Array.isArray(l) ? l : []).filter(objeto).map(f).filter((y) => y !== undefined) as T[]
  return {
    versao: 2,
    ultimaCopia: typeof x.ultimaCopia === 'string' ? x.ultimaCopia : undefined,
    pessoas: de(x.versao === 1 ? x.dirigentes : x.pessoas, lerPessoa),
    regras: de(x.regras, lerRegra),
    meses: Object.fromEntries(Object.entries(x.meses).filter(([k]) => CHAVE.test(k)).map(([k, m]) => [k, lerMes(k, m)])),
    folha: lerFolha(x.folha), opcoes: lerOpcoes(x.opcoes),
    ...(Object.fromEntries(Object.values(LISTAS).map((l) => [l.campo, de(x[l.campo], l.ler as (x: unknown) => object | undefined)])) as unknown as Pick<Estado, Campo>),
    cargos: Array.isArray(x.cargos) ? de(x.cargos, lerCargo) : cargosPadrao(),
  }
}
