import { describe, expect, it } from 'vitest'
import regras from '../acessos.json'
import { casar, comQuem, conjuge } from '../src/dados/casamento'
import { estadoVazio, lerEstado } from '../src/dados/inicial'
import { lerPessoa } from '../src/dados/leitores'
import { abrirCopia, juntarPessoas, novaPessoa, tirarPessoa } from '../src/dados/pessoas'
import { aplicar, igual, registos } from '../src/dados/registos'
import type { Estado } from '../src/dados/tipos'

const com = () => { const e = estadoVazio(); e.pessoas = ['Abel', 'Berta', 'Caio', 'Dora'].map((n) => novaPessoa(n, { id: n })); return e }
const p = (e: Estado, id: string) => e.pessoas.find((x) => x.id === id)!
const ditos = (e: Estado) => Object.fromEntries(e.pessoas.filter((x) => x.casado !== undefined).map((x) => [x.id, x.casado]))

describe('casamento', () => {
  it('escolher alguém da lista fica nas duas fichas', () => {
    const e = com()
    expect(casar(e, 'Abel', { d: 'Berta' })).toEqual([])
    expect(ditos(e)).toEqual({ Abel: { d: 'Berta' }, Berta: { d: 'Abel' } })
    expect([conjuge(e, p(e, 'Berta'))?.id, comQuem(e, p(e, 'Abel'))]).toEqual(['Abel', 'Berta'])
  })
  it('trocar de pessoa solta quem estava antes, dos dois lados', () => {
    const e = com()
    casar(e, 'Abel', { d: 'Berta' }); casar(e, 'Caio', { d: 'Dora' })
    expect(casar(e, 'Abel', { d: 'Dora' }).sort()).toEqual(['Berta', 'Caio'])
    expect(ditos(e)).toEqual({ Abel: { d: 'Dora' }, Dora: { d: 'Abel' } })
  })
  it('deixar de ser com alguém da lista solta também a outra ficha', () => {
    for (const novo of [false, {}, { t: 'Alguém de fora' }, { t: '' }, undefined] as const) {
      const e = com()
      casar(e, 'Abel', { d: 'Berta' })
      expect(casar(e, 'Berta', novo)).toEqual(['Abel'])
      expect(ditos(e)).toEqual(novo === undefined ? {} : { Berta: novo })
    }
  })
  it('ninguém casa consigo nem com quem não está na lista', () => {
    const e = com()
    casar(e, 'Abel', { d: 'Abel' }); casar(e, 'Abel', { d: 'ninguém' })
    expect(ditos(e)).toEqual({})
  })
  it('tirar alguém da lista deixa o nome escrito na ficha da outra pessoa', () => {
    const e = com()
    casar(e, 'Abel', { d: 'Berta' })
    tirarPessoa(e, 'Berta')
    expect(ditos(e)).toEqual({ Abel: { t: 'Berta' } })
  })
  it('juntar duas fichas repetidas não perde o casamento', () => {
    const e = com()
    casar(e, 'Caio', { d: 'Dora' })
    p(e, 'Abel').casado = {}
    juntarPessoas(e, 'Abel', 'Caio')
    expect(ditos(e)).toEqual({ Abel: { d: 'Dora' }, Dora: { d: 'Abel' } })
  })
  it('se as duas fichas tinham casamentos vale o da que fica, e se eram um com o outro não vale nenhum', () => {
    const e = com()
    casar(e, 'Abel', { d: 'Berta' }); casar(e, 'Caio', { d: 'Dora' })
    const f = structuredClone(e)
    juntarPessoas(e, 'Abel', 'Caio')
    expect(ditos(e)).toEqual({ Abel: { d: 'Berta' }, Berta: { d: 'Abel' } })
    juntarPessoas(f, 'Abel', 'Berta')
    expect(ditos(f)).toEqual({ Caio: { d: 'Dora' }, Dora: { d: 'Caio' } })
  })
  it('de quem é de fora pode não se saber o nome, e isso fica guardado', () => {
    const e = com()
    casar(e, 'Abel', { t: '' })
    const lido = lerEstado(JSON.parse(JSON.stringify(e)))
    expect(ditos(lido)).toEqual({ Abel: { t: '' } })
    expect([comQuem(lido, p(lido, 'Abel')), comQuem(lido, p(lido, 'Caio'))]).toEqual(['alguém de fora da congregação', undefined])
    p(e, 'Caio').casado = {}
    juntarPessoas(e, 'Caio', 'Abel')
    expect(ditos(e)).toEqual({ Caio: { t: '' } })
  })
  it('vai nas cópias e lê-se de volta igual', () => {
    const e = com()
    casar(e, 'Abel', { d: 'Berta' }); casar(e, 'Caio', false); casar(e, 'Dora', { t: 'Alguém de fora' })
    expect(ditos(lerEstado(JSON.parse(JSON.stringify(e))))).toEqual(ditos(e))
  })
  it('só entra o que se reconhece', () => {
    const ler = (casado: unknown) => lerPessoa({ id: 'x', nome: 'X', casado }).casado
    expect([ler(undefined), ler(null), ler('sim'), ler(true), ler(false), ler({}), ler({ t: '  ' }), ler({ t: ' Eva ' }), ler({ d: 'a', t: 'b', z: 1 })]).toEqual([undefined, undefined, undefined, undefined, false, {}, { t: '' }, { t: 'Eva' }, { d: 'a' }])
    expect('casado' in lerPessoa({ id: 'x', nome: 'X' })).toBe(false)
  })
  it('abrir uma cópia sem um dos dois não deixa ninguém ligado a uma ficha que já não há', () => {
    const e = com(), copia = estadoVazio()
    casar(e, 'Abel', { d: 'Berta' })
    copia.pessoas = [novaPessoa('Caio', { id: 'Caio' })]
    abrirCopia(e, copia, ['Abel'])
    expect(ditos(e)).toEqual({ Abel: { t: 'Berta' } })
  })
  it('abrir uma cópia em que a pessoa com conta tinha outra ficha mantém os dois ligados', () => {
    const e = estadoVazio(), copia = com()
    e.pessoas = [novaPessoa('Abel', { id: 'conta' })]
    casar(copia, 'Abel', { d: 'Berta' })
    abrirCopia(e, copia, ['conta'])
    expect(ditos(e)).toEqual({ conta: { d: 'Berta' }, Berta: { d: 'conta' } })
  })
  it('chega ao outro aparelho sem desfazer o que lá se mudou na mesma ficha', () => {
    const antes = com(), aqui = structuredClone(antes), la = structuredClone(antes)
    casar(aqui, 'Abel', { d: 'Berta' })
    p(la, 'Berta').telefone = '900 000 001'
    const ra = registos(antes), rq = registos(aqui)
    const junto = aplicar(la, [...rq].filter(([k, v]) => !igual(v, ra.get(k))).map(([chave, agora]) => ({ chave, antes: ra.get(chave), agora })))
    expect(ditos(junto)).toEqual({ Abel: { d: 'Berta' }, Berta: { d: 'Abel' } })
    expect(p(junto, 'Berta').telefone).toBe('900 000 001')
  })
  it('só chega a quem trata das pessoas ou do serviço', () => {
    expect(regras.registos.pessoa.campos.casado).toEqual(['pessoas', 'servico'])
  })
})
