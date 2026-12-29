import { describe, expect, it } from 'vitest'
import { deIso, diaSemana, diasEntre, somarDias } from '../src/dados/calendario'

describe('contas de dias', () => {
  it('dá o mesmo dia da semana e a mesma distância que o calendário, também quando a hora muda', () => {
    let dia = '1999-12-28'
    const errados: string[] = []
    for (let i = 0; i < 11500; i++) {
      if (diaSemana(dia) !== deIso(dia).getDay()) errados.push(dia)
      if (diasEntre('1999-12-28', dia) !== i || diasEntre(dia, '1999-12-28') !== (i ? -i : 0)) errados.push(`${dia} a ${i}`)
      dia = somarDias(dia, 1)
    }
    expect(errados).toEqual([])
    expect(diaSemana('1969-12-31')).toBe(3)
  })
})
