import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
vi.mock('../src/ui/base', () => ({ avisar: () => undefined }))
import { lerOpcoes } from '../src/dados/leitores'
import { oQueFalta } from '../src/ui/validar'

const campo = (validity: Partial<ValidityState>, mais = {}) => ({ type: 'text', minLength: -1, validationMessage: '', validity, ...mais })
describe('o que se diz quando um campo está mal', () => {
  it('fala do campo pelo nome que se vê no ecrã', () => {
    expect(oQueFalta(campo({ valueMissing: true }), 'O teu nome')).toBe('Falta preencher “O teu nome”.')
    expect(oQueFalta(campo({ valueMissing: true }), '')).toBe('Falta preencher este campo.')
    expect(oQueFalta(campo({ typeMismatch: true }, { type: 'email' }), 'Email')).toBe('Esse email não está completo. Tem de ser como nome@exemplo.pt.')
    expect(oQueFalta(campo({ tooShort: true }, { minLength: 8 }), 'A nova')).toBe('“A nova” precisa de pelo menos 8 letras ou números.')
    expect(oQueFalta(campo({ badInput: true }, { validationMessage: 'Data errada' }), 'Data')).toBe('Data errada')
  })
})

it('nenhum campo de texto deixa escrever mais do que aquilo que fica guardado', () => {
  // Nestes escreve-se ou cola-se uma lista inteira, ou é uma coisa que não fica guardada.
  const livres = ['12 Rua da Escola', 'Juntar um discurso', 'Nome do orador', 'f.codigo']
  const sem = readdirSync('src/ecras').flatMap((f) => (readFileSync(`src/ecras/${f}`, 'utf8').match(/<input[^\n]*?type="text"[^\n]*/g) ?? []).filter((x) => !x.includes('maxLength') && !livres.some((l) => x.includes(l))).map((x) => `${f} ${x.slice(0, 80)}`))
  expect(sem).toEqual([])
})
it('os avisos desligados ficam pela ordem em que se desligaram', () => {
  expect(lerOpcoes({ calados: ['reunioes', 'idas', 'reunioes', 'outra'] })).toEqual({ calados: ['reunioes', 'idas'] })
})
