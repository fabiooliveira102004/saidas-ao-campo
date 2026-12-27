import { describe, expect, it, vi } from 'vitest'
import regras from '../acessos.json'
import { cargosPadrao } from '../src/dados/cargos'
import { deixaVer, dizerVistas, jaVe, ligadas, ve, VISTAS, type Mudadas } from '../src/dados/vistas'
import type { Nuvem } from '../src/dados/nuvem'

describe('o que cada cargo vê', () => {
  it('sem ninguém mexer, os publicadores veem os programas e os anciãos também os grupos e a assistência', () => {
    expect(ligadas({}, 'publicador')).toEqual(['reunioes', 'saidas', 'eventos', 'limpeza', 'falar'])
    expect(ligadas({}, 'nao-batizado')).toEqual(ligadas({}, 'publicador'))
    expect(ligadas({}, 'anciao')).toEqual(['grupos', 'assistencia'])
    expect(ligadas({}, 'servo')).toEqual([])
    // Um cargo que lá esteja escrito e não exista abria ou fechava uma porta sem ninguém dar por isso.
    const existem = cargosPadrao().map((c) => c.id)
    for (const v of Object.values(regras.vistas)) for (const c of v.de) expect(existem).toContain(c)
  })
  it('quem tem outro cargo é também publicador, e o que vê por isso não se desliga aí', () => {
    expect(jaVe({}, 'servo', 'saidas')).toBe('Já vê por ser publicador')
    const m: Mudadas = { publicador: ['reunioes'] }
    expect([ve(m, 'servo', 'saidas'), ve(m, 'servo', 'reunioes'), ve({ ...m, servo: ['saidas'] }, 'servo', 'saidas')]).toEqual([false, true, true])
    // Um não batizado e um inativo têm a sua lista.
    expect([jaVe(m, 'nao-batizado', 'reunioes'), ve(m, 'inativo', 'saidas')]).toEqual([undefined, true])
  })
  it('quem vê todos os grupos vê o seu, e quem cuida de um vê sempre quem lá está', () => {
    expect(jaVe({}, 'anciao', 'grupo')).toBe('Já vê, porque vê todos os grupos')
    expect(jaVe({ anciao: [] }, 'anciao', 'grupo')).toBe(undefined)
    expect(jaVe({}, 'superintendente-grupo', 'grupo')).toBe('Quem cuida de um grupo vê sempre quem lá está')
  })
  it('diz-se numa linha', () => {
    expect(dizerVistas({}, 'publicador')).toBe('Vê as reuniões, as saídas, os eventos, a limpeza e com quem falar')
    expect(dizerVistas({}, 'anciao')).toBe('Vê também todos os grupos e a assistência')
    expect(dizerVistas({}, 'servo')).toBe('Vê o mesmo que um publicador')
    expect(dizerVistas({ inativo: [] }, 'inativo')).toBe('Só vê o que é seu')
    for (const v of VISTAS) expect(`${v.t} ${v.ajuda} ${v.frase}`).not.toMatch(/[;:]/)
  })
  it('a página das reuniões só aparece a quem vê as reuniões ou as saídas, ou a quem as faz', async () => {
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} }); vi.stubGlobal('window', { addEventListener: () => {} }); vi.stubGlobal('document', { addEventListener: () => {}, visibilityState: 'visible' })
    const { podeVer, ROTAS } = await import('../src/rotas')
    const r = ROTAS.find((x) => x.v === 'reunioes')!, com = (pode: string[], v?: string[]) => podeVer(r, { ligacao: 'dentro', sessao: { ligado: true, eu: { pessoa: 'a', email: '', pode, ve: v, temSenha: true } } } as unknown as Nuvem)
    expect([com(['territorios'], ['eventos']), com(['territorios'], ['saidas']), com(['designacoes'], []), com(['territorios'])]).toEqual([false, true, true, true])
    expect([deixaVer({ ve: [] }, 'saidas'), deixaVer({ ve: null }, 'saidas'), deixaVer(undefined, 'saidas')]).toEqual([false, true, true])
  })
})
