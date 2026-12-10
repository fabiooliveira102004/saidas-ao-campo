import { novoId } from './calendario'
import { novoDirigente } from './distribuir'
import type { ConfigFolha, Estado, Regra } from './tipos'

export const FOLHA_PADRAO: ConfigFolha = {
  modelo: 'classico', papel: 'a4', letra: 'serif',
  titulo: 'SAÍDAS AO CAMPO - {MÊS} {ANO}', cabDia: 'DIA', cabLocal: 'LOCAL/DIRIGENTE',
  cor: '#215C98', corDia: '#104861', maiusculas: true, tamanho: 12, alturaLinha: 18.24, linhas: 1.2,
  faixas: true, linhaVazia: true, icone: 'conversa', rodape: '', mostrarAnulados: true, textoPorAtribuir: '',
}

const regra = (r: Partial<Regra>): Regra => ({ id: novoId(), dia: 6, horas: ['09:30'], locais: ['Salão Reino'], ocorrencias: [], meses: [], ativa: true, ...r })

export const regrasPadrao = (): Regra[] => [
  regra({ dia: 2, horas: ['15:15'], locais: ['Zoom'], ocorrencias: [1] }),
  regra({ dia: 4, horas: ['15:00'] }),
  regra({ dia: 6, horas: ['09:30', '14:30'] }),
  regra({ dia: 0, horas: ['09:30'], locais: ['Casa 1', 'Casa 2'] }),
]

export const estadoVazio = (): Estado => ({ versao: 1, dirigentes: [], regras: [], meses: {}, folha: { ...FOLHA_PADRAO } })

/** Nomes inventados, só para experimentar. */
export const estadoExemplo = (): Estado => ({
  ...estadoVazio(),
  regras: regrasPadrao(),
  dirigentes: ['Abel Moura', 'Bento Salgado', 'Caetano Pires', 'Duarte Leal', 'Elias Brandão', 'Fausto Neves', 'Gil Queirós', 'Horácio Lemos', 'Ivo Tavares', 'Jaime Couto'].map(novoDirigente),
})

const objeto = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x)
const texto = (x: unknown, se = '') => (typeof x === 'string' ? x : se)
const lista = (x: unknown): unknown[] => (Array.isArray(x) ? x : [])
const DATA = /^\d{4}-\d{2}-\d{2}$/

/** Aceita uma cópia vinda de fora e devolve só o que reconhece. Lança erro se não for desta app. */
export function lerEstado(x: unknown): Estado {
  if (!objeto(x) || x.versao !== 1 || !objeto(x.meses)) throw new Error('Este ficheiro não é uma cópia desta app.')
  const base = estadoVazio()
  return {
    ...base,
    ultimaCopia: typeof x.ultimaCopia === 'string' ? x.ultimaCopia : undefined,
    dirigentes: lista(x.dirigentes).filter(objeto).map((d) => ({
      ...novoDirigente(texto(d.nome)), id: texto(d.id) || novoId(), curto: texto(d.curto) || undefined, ativo: d.ativo !== false,
      dias: Array.isArray(d.dias) ? (d.dias.filter((n) => Number.isInteger(n) && n >= 0 && n <= 6) as Estado['dirigentes'][0]['dias']) : [0, 1, 2, 3, 4, 5, 6],
      periodo: d.periodo === 'manha' || d.periodo === 'tarde' ? d.periodo : 'todos',
      maxMes: Number(d.maxMes) || 0,
      ausencias: lista(d.ausencias).filter(objeto).filter((a) => DATA.test(texto(a.de))).map((a) => ({ id: texto(a.id) || novoId(), de: texto(a.de), ate: DATA.test(texto(a.ate)) ? texto(a.ate) : texto(a.de), motivo: texto(a.motivo) || undefined })),
    })),
    regras: lista(x.regras).filter(objeto).map((r) => regra({
      id: texto(r.id) || novoId(), dia: (Number(r.dia) % 7) as Regra['dia'], horas: lista(r.horas).map((h) => texto(h)).filter(Boolean), locais: lista(r.locais).map((l) => texto(l)),
      ocorrencias: lista(r.ocorrencias).map(Number), meses: lista(r.meses).map(Number), ativa: r.ativa !== false,
    })),
    meses: Object.fromEntries(Object.entries(x.meses).filter(([k]) => /^\d{4}-\d{2}$/.test(k)).map(([k, m]) => [k, lerMes(k, m)])),
    folha: lerFolha(x.folha),
  }
}

export function lerFolha(x: unknown): ConfigFolha {
  const f = { ...FOLHA_PADRAO } as Record<string, unknown>
  if (objeto(x)) for (const k of [...Object.keys(FOLHA_PADRAO), 'imagem']) {
    const v = x[k]
    if (k === 'imagem') { if (typeof v === 'string' && /^data:image\/(png|jpeg);base64,/.test(v)) f.imagem = v }
    else if (typeof v === typeof f[k]) f[k] = v
  }
  const cfg = f as unknown as ConfigFolha
  if (!['classico', 'semanas', 'lista'].includes(cfg.modelo)) cfg.modelo = 'classico'
  for (const k of ['cor', 'corDia'] as const) if (!/^#[0-9a-f]{6}$/i.test(cfg[k])) cfg[k] = FOLHA_PADRAO[k]
  return cfg
}

export function lerMes(chave: string, x: unknown): Estado['meses'][string] {
  const dias = objeto(x) ? lista(x.dias).filter(objeto) : []
  return {
    chave,
    dias: dias.filter((d) => DATA.test(texto(d.data))).map((d) => {
      const locais = lista(d.locais).map((l) => texto(l))
      if (!locais.length) locais.push('')
      return {
        id: texto(d.id) || novoId(), data: texto(d.data), locais,
        nota: texto(d.nota) || undefined,
        anulado: objeto(d.anulado) ? { motivo: texto(d.anulado.motivo) } : undefined,
        saidas: lista(d.saidas).filter(objeto).map((s) => {
          const nomes = lista(s.nomes)
          return { id: texto(s.id) || novoId(), hora: texto(s.hora), nomes: locais.map((_, i) => { const n = nomes[i]; return objeto(n) ? { ...(typeof n.d === 'string' ? { d: n.d } : {}), ...(typeof n.t === 'string' ? { t: n.t } : {}) } : {} }) }
        }),
      }
    }),
  }
}
