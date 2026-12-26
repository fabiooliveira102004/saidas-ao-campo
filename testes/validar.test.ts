import { describe, expect, it, vi } from 'vitest'
vi.mock('../src/ui/base', () => ({ avisar: () => undefined }))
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
