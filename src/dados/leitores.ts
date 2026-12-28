import { inicioSemana, novoId } from './calendario'
import { TODOS_ACESSOS } from './cargos'
import { CORES } from './cores'
import { SAIDAS } from './participa'
import type { Aceite, Ausencia, Aviso, Cargo, ConfigFolha, Designacao, DadosManutencao, Dia, DiaSemana, Discurso, Encontro, Escala, Evento, Grupo, Ida, Indicador, Limite, Limpeza, Local, Manutencao, Mes, Nome, Opcoes, Orador, Pausa, Pessoa, Regra, Resposta, Reuniao, SaidaFeriados, Tarefa, Territorio, Turno, Visita, Tema } from './tipos'

/*
 * Tudo o que vem de fora passa por aqui, seja de uma cópia, de um PDF ou do servidor. Cada função aceita qualquer coisa e
 * devolve só o que a app reconhece.
 */

export const FOLHA_PADRAO: ConfigFolha = {
  modelo: 'classico', papel: 'a4', letra: 'serif',
  titulo: 'SAÍDAS AO CAMPO - {MÊS} {ANO}', cabDia: 'DIA', cabLocal: 'LOCAL/DIRIGENTE',
  cor: '#215C98', corDia: '#104861', maiusculas: true, tamanho: 12, alturaLinha: 18.24, linhas: 1.2,
  linhaVazia: true, icone: 'conversa', rodape: '', mostrarAnulados: true, mostrarEventos: true, destacarFeriados: true, textoPorAtribuir: '',
  destacarDia: true, coresHora: true, corManha: '#FFE29A', corTarde: '#C3D5FA', corZoom: '#AEE3DA',
}

const objeto = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x)
const texto = (x: unknown, se = '') => (typeof x === 'string' ? x : se)
const lista = (x: unknown): unknown[] => (Array.isArray(x) ? x : [])
const DATA = /^\d{4}-\d{2}-\d{2}$/
const HORA = /^\d{2}:\d{2}$/

/** Ids que vieram de fora. O resto recebe um novo. */
const id = (x: unknown) => (typeof x === 'string' && /^[A-Za-z0-9_-]{1,60}$/.test(x) ? x : novoId())
/** Um símbolo cortado ao meio deixa meia letra, que a base de dados recusa. */
const curto = (x: unknown, max = 120) => texto(x).slice(0, max).replace(/[\uD800-\uDBFF]$/, '')
const data = (x: unknown) => (DATA.test(texto(x)) ? texto(x) : undefined)
const lerNome = (x: unknown): Nome => (objeto(x) ? { ...(typeof x.d === 'string' ? { d: x.d } : {}), ...(typeof x.t === 'string' ? { t: curto(x.t) } : {}), ...(x.a === 1 && typeof x.d === 'string' ? { a: 1 as const } : {}) } : {})
const semVazios = <T,>(l: (T | undefined)[]) => l.filter((x) => x !== undefined) as T[]

export function lerAusencia(x: unknown): Ausencia | undefined {
  const de = objeto(x) ? data(x.de) : undefined
  if (!objeto(x) || !de) return undefined
  const ate = data(x.ate)
  return { id: id(x.id), de, ate: ate && ate >= de ? ate : de }
}

const TODOS_OS_DIAS: DiaSemana[] = [0, 1, 2, 3, 4, 5, 6]
const diasDaSemana = (x: unknown): DiaSemana[] => TODOS_OS_DIAS.filter((n) => lista(x).includes(n))
/** Antes havia uma lista de dias e uma parte do dia igual para todos eles. */
function lerQuando(d: Record<string, unknown>): Pick<Pessoa, 'manhas' | 'tardes'> {
  if (Array.isArray(d.manhas) || Array.isArray(d.tardes)) return { manhas: diasDaSemana(d.manhas), tardes: diasDaSemana(d.tardes) }
  const dias = Array.isArray(d.dias) ? diasDaSemana(d.dias) : TODOS_OS_DIAS
  return { manhas: d.periodo === 'tarde' ? [] : [...dias], tardes: d.periodo === 'manha' ? [] : [...dias] }
}

/** Ou está na lista ou é de fora, com o nome escrito ou sem ele. Dois aparelhos ao mesmo tempo podiam deixar as duas coisas. */
const lerConjuge = (x: Record<string, unknown>): Nome => (texto(x.d) ? { d: texto(x.d) } : typeof x.t === 'string' ? { t: curto(x.t).trim() } : {})
export function lerPessoa(x: unknown): Pessoa {
  const d = objeto(x) ? x : {}
  return {
    id: id(d.id), nome: curto(d.nome), curto: curto(d.curto) || undefined, telefone: curto(d.telefone, 30).replace(/[^\d+ ]/g, '').trim() || undefined,
    cargos: [...new Set(lista(d.cargos).filter((c) => typeof c === 'string'))].slice(0, 30) as string[],
    grupo: texto(d.grupo) || undefined,
    // As cópias antigas só sabiam se a pessoa dirigia. Agora isso é uma das coisas em que ela entra.
    entra: Array.isArray(d.entra) ? ([...new Set(d.entra.filter((x) => typeof x === 'string' && x))] as string[]).slice(0, 60) : d.dirige === false ? [] : [SAIDAS],
    ativo: d.ativo !== false,
    ...lerQuando(d),
    maxMes: Math.max(0, Math.min(31, Math.trunc(Number(d.maxMes)) || 0)),
    feriados: d.feriados !== false,
    ausencias: semVazios(lista(d.ausencias).map(lerAusencia)),
    ...((d.sexo === 'h' || d.sexo === 'm') && { sexo: d.sexo }),
    ...(objeto(d.faz) && Object.keys(d.faz).length && { faz: Object.fromEntries(Object.entries(d.faz).filter(([k, v]) => k.length <= 40 && typeof v === 'boolean').slice(0, 40)) as Record<string, boolean> }),
    ...(d.casado === false ? { casado: false as const } : objeto(d.casado) && { casado: lerConjuge(d.casado) }),
  }
}

export function lerCargo(x: unknown): Cargo {
  const c = objeto(x) ? x : {}
  return { id: id(c.id), nome: curto(c.nome, 60) || 'Sem nome', tipo: c.tipo === 'situacao' || c.tipo === 'nomeacao' ? c.tipo : 'funcao', acesso: TODOS_ACESSOS.filter((a) => lista(c.acesso).includes(a)), ordem: Math.trunc(Number(c.ordem)) || 0, cor: CORES.find((k) => k === c.cor) }
}
export function lerGrupo(x: unknown): Grupo {
  const g = objeto(x) ? x : {}
  return { id: id(g.id), nome: curto(g.nome, 60), responsavel: texto(g.responsavel) || undefined, ajudante: texto(g.ajudante) || undefined }
}
export function lerVisita(x: unknown): Visita | undefined {
  const v = objeto(x) ? x : {}, d = data(v.data)
  return d && texto(v.grupo) ? { id: id(v.id), grupo: texto(v.grupo), data: d, feita: v.feita === true } : undefined
}
export function lerTerritorio(x: unknown): Territorio {
  const t = objeto(x) ? x : {}, etiquetas = [...new Set(linhas(t.etiquetas, 12).map((l) => curto(l, 24).trim()))].slice(0, 6)
  return {
    id: id(t.id), numero: curto(t.numero, 20), nome: curto(t.nome), ...(etiquetas.length && { etiquetas }),
    entregas: semVazios(lista(t.entregas).filter(objeto).map((e) => { const saiu = data(e.saiu); return saiu ? { id: id(e.id), quem: lerNome(e.quem), saiu, voltou: data(e.voltou) } : undefined })),
  }
}
export function lerTurno(x: unknown): Turno | undefined {
  const t = objeto(x) ? x : {}, d = data(t.data)
  const hora = (h: unknown, se: string) => (HORA.test(texto(h)) ? texto(h) : se)
  return d ? { id: id(t.id), data: d, de: hora(t.de, '10:00'), ate: hora(t.ate, '12:00'), local: curto(t.local), nomes: lista(t.nomes).slice(0, 12).map(lerNome) } : undefined
}
export function lerTarefa(x: unknown): Tarefa {
  const t = objeto(x) ? x : {}, d = data(t.data)
  return {
    id: id(t.id), titulo: curto(t.titulo, 200), ...(d ? { data: d } : { dia: Math.max(1, Math.min(31, Math.trunc(Number(t.dia)) || 1)) }),
    meses: lista(t.meses).map(Number).filter((n) => Number.isInteger(n) && n >= 1 && n <= 12), feitas: lista(t.feitas).filter((f) => /^\d{4}-\d{2}$/.test(texto(f))) as string[],
    ...(!d && /^\d{4}-\d{2}$/.test(texto(t.desde)) && { desde: texto(t.desde) }),
    ...(objeto(t.quem) && (t.quem.d || t.quem.t) ? { quem: lerNome(t.quem) } : texto(t.cargo) && { cargo: curto(t.cargo, 60) }),
  }
}
export function lerEscala(x: unknown): Escala {
  const s = objeto(x) ? x : {}
  const lugares = lista(s.lugares).slice(0, 12).map((l) => curto(l, 60))
  return {
    id: id(s.id), nome: curto(s.nome, 60), lugares: lugares.length ? lugares : [''],
    dias: [...new Set(lista(s.dias))].filter((n) => Number.isInteger(n) && (n as number) >= 0 && (n as number) <= 6) as Escala['dias'],
    ...(s.grupos === true && { grupos: true }), ...(s.reunioes === true && { reunioes: true }),
    feita: objeto(s.feita) ? Object.fromEntries(Object.entries(s.feita).filter(([d]) => DATA.test(d)).map(([d, n]) => [d, lista(n).slice(0, 12).map(lerNome)])) : {},
  }
}
const lerDadosManutencao = (y: Record<string, unknown>): DadosManutencao => ({
  ...(Number.isInteger(y.dia) && (y.dia as number) >= 0 && (y.dia as number) <= 6 && { dia: y.dia as DiaSemana, ...(HORA.test(texto(y.hora)) && { hora: texto(y.hora) }) }),
  ...(y.todos === true && { todos: true }), grupos: lista(y.grupos).filter((v): v is string => typeof v === 'string').slice(0, 60), ...(texto(y.nota).trim() && { nota: curto(y.nota, 200) }),
})
export function lerManutencao(x: unknown): Manutencao | undefined {
  if (!objeto(x)) return undefined
  const semana = Number(x.semana)
  return {
    semana: (Number.isInteger(semana) && semana >= 1 && semana <= 5 ? semana : 2) as Manutencao['semana'], ...lerDadosManutencao(x),
    meses: objeto(x.meses) ? Object.fromEntries(Object.entries(x.meses).filter(([m, v]) => /^\d{4}-(0[1-9]|1[0-2])$/.test(m) && objeto(v)).map(([m, v]) => { const y = v as Record<string, unknown>, s = data(y.semana); return [m, y.nao === true ? { nao: true, grupos: [] } : { ...(s && { semana: inicioSemana(s) }), ...lerDadosManutencao(y) }] })) : {},
  }
}
export function lerLimpeza(x: unknown): Limpeza {
  const s = objeto(x) ? x : {}, manutencao = lerManutencao(s.manutencao)
  return {
    ...(manutencao && { manutencao }), id: id(s.id), como: s.como === 'mes' || s.como === 'reuniao' ? s.como : 'semana', fazer: linhas(s.fazer, 30),
    semanas: objeto(s.semanas) ? Object.fromEntries(Object.entries(s.semanas).filter(([d]) => DATA.test(d)).map(([d, n]) => [d, lista(n).slice(0, 2).map(lerNome)])) : {},
    gerais: lista(s.gerais).flatMap((y) => { const g = objeto(y) ? y : {}, d = data(g.data); return d ? [{ id: id(g.id), data: d, grupos: lista(g.grupos).filter((v): v is string => typeof v === 'string'), ...(HORA.test(texto(g.hora)) && { hora: texto(g.hora) }), ...(texto(g.nota).trim() && { nota: curto(g.nota, 200) }) }] : [] }).slice(0, 60),
  }
}
export function lerResposta(x: unknown): Resposta | undefined {
  const r = objeto(x) ? x : {}
  return texto(r.saida) && texto(r.pessoa) && typeof r.pode === 'boolean' ? { id: id(r.id), mes: texto(r.mes), saida: texto(r.saida), indice: Math.trunc(Number(r.indice)) || 0, pessoa: texto(r.pessoa), pode: r.pode, ...(texto(r.data) && { data: texto(r.data) }), ...(texto(r.hora) && { hora: texto(r.hora) }) } : undefined
}
const papelCerto = (x: unknown) => (/^[a-z-]{1,40}$/.test(texto(x)) ? texto(x) : undefined)
function lerDesignacao(x: unknown): Designacao | undefined {
  const p = objeto(x) ? x : {}, papel = papelCerto(p.papel), minutos = Math.trunc(Number(p.minutos)) || 0
  const suplentes = lista(p.suplentes).slice(0, 2).map((l) => lista(l).filter((i) => typeof i === 'string').slice(0, 12) as string[])
  return papel ? {
    id: id(p.id), papel, ...(texto(p.titulo).trim() && { titulo: curto(p.titulo, 200) }), ...(minutos > 0 && { minutos: Math.min(minutos, 180) }), ...(texto(p.nota).trim() && { nota: curto(p.nota, 400) }),
    ...(texto(p.onde).trim() && { onde: curto(p.onde, 60) }), quem: lerNome(p.quem), ...(objeto(p.com) && { com: lerNome(p.com) }), ...(suplentes.some((l) => l.length) && { suplentes }),
  } : undefined
}
export function lerEncontro(x: unknown): Encontro | undefined {
  const r = objeto(x) ? x : {}, semana = data(r.semana), tipo = r.tipo === 'meio' || r.tipo === 'fim' ? r.tipo : undefined, p = objeto(r.publicado) ? r.publicado : undefined
  if (!semana || !tipo) return undefined
  const evitar = [...new Set(lista(r.evitar).filter((i) => typeof i === 'string' && i))].slice(0, 200) as string[], assistencia = Math.min(9999, Math.trunc(Number(r.assistencia)) || 0)
  return {
    id: `${semana}-${tipo}`, semana, tipo, ...(texto(r.leitura).trim() && { leitura: curto(r.leitura) }), canticos: lista(r.canticos).slice(0, 5).map((c) => curto(c, 120)),
    partes: semVazios(lista(r.partes).slice(0, 60).map(lerDesignacao)), ...(evitar.length && { evitar }), ...(assistencia > 0 && { assistencia }),
    ...(p && data(p.data) && { publicado: { quando: curto(p.quando, 40), data: texto(p.data), hora: HORA.test(texto(p.hora)) ? texto(p.hora) : '', local: curto(p.local) } }),
  }
}
/** O código da resposta diz de quem é e de que lugar. O servidor procura-a por ele, por isso é igual venha ela da pessoa ou do responsável. */
export const idDoAceite = (a: Pick<Aceite, 'encontro' | 'parte' | 'lado' | 'pessoa'>) => `${a.encontro}-${a.parte}-${a.lado}-${a.pessoa}`
export function lerAceite(x: unknown): Aceite | undefined {
  const a = objeto(x) ? x : {}
  if (!texto(a.encontro) || !texto(a.parte) || !texto(a.pessoa) || typeof a.pode !== 'boolean') return undefined
  const de = { encontro: texto(a.encontro), parte: texto(a.parte), lado: a.lado === 1 ? 1 : 0, pessoa: texto(a.pessoa) } as const
  return { id: idDoAceite(de), ...de, pode: a.pode, ...(data(a.data) && { data: texto(a.data) }) }
}
export function lerLimite(x: unknown): Limite | undefined {
  const l = objeto(x) ? x : {}, tipo = (['nada', 'par', 'papeis', 'nota'] as const).find((t) => t === l.tipo)
  const papeis = [...new Set(semVazios(lista(l.papeis).map(papelCerto)))]
  if (!tipo || !texto(l.pessoa) || (tipo === 'par' && !texto(l.com))) return undefined
  return { id: id(l.id), pessoa: texto(l.pessoa), tipo, ...(tipo === 'par' && { com: texto(l.com) }), ...(tipo === 'papeis' && { papeis }), ...(texto(l.nota).trim() && { nota: curto(l.nota, 400) }), ...(data(l.ate) && { ate: texto(l.ate) }) }
}
const linhas = (x: unknown, max: number) => semVazios(lista(x).map((l) => curto(l, 200).trim() || undefined)).slice(0, max)
export function lerOrador(x: unknown): Orador {
  const o = objeto(x) ? x : {}, telefone = curto(o.telefone, 30).replace(/[^\d+ ]/g, '').trim()
  return {
    id: id(o.id), nome: curto(o.nome), ...(texto(o.congregacao).trim() && { congregacao: curto(o.congregacao) }), ...(telefone && { telefone }), temas: linhas(o.temas, 200),
    semanas: [1, 2, 3, 4, 5].filter((n) => lista(o.semanas).includes(n)), fora: semVazios(lista(o.fora).map(lerAusencia)).slice(0, 60), ...(data(o.veio) && { veio: texto(o.veio) }), ...(texto(o.nota).trim() && { nota: curto(o.nota, 400) }),
  }
}
export function lerIndicador(x: unknown): Indicador {
  const i = objeto(x) ? x : {}
  return { id: id(i.id), nome: curto(i.nome, 60), ordem: Math.trunc(Number(i.ordem)) || 0 }
}
export function lerTema(x: unknown): Tema | undefined {
  const t = objeto(x) ? x : {}, n = texto(t.id), titulo = curto(t.titulo, 200).trim()
  return /^[1-9]\d{0,2}$/.test(n) && titulo ? { id: n, titulo, ...(data(t.feito) && { feito: texto(t.feito) }) } : undefined
}
export function lerDiscurso(x: unknown): Discurso | undefined {
  const d = objeto(x) ? x : {}, semana = data(d.id), quem = lerNome(d.quem)
  if (!semana || !(texto(d.orador) || quem.d || quem.t?.trim())) return undefined
  return { id: semana, ...(texto(d.orador) ? { orador: texto(d.orador) } : { quem }), ...(texto(d.tema).trim() && { tema: curto(d.tema, 200) }), confirmado: d.confirmado === true }
}
export function lerOpcoes(x: unknown): Opcoes {
  const f = objeto(x) ? texto(x.feriado) : '', calados = [...new Set(objeto(x) ? lista(x.calados) : [])].filter((a): a is Aviso => ['visitas', 'territorios', 'idas', 'reunioes'].includes(a as string))
  const descanso = objeto(x) && typeof x.descanso === 'number' && [0, 1, 2, 3, 4].includes(x.descanso) ? x.descanso : undefined
  return { ...(/^\d{2}-\d{2}$/.test(f) && { feriado: f }), ...(calados.length && { calados }), ...(descanso !== undefined && { descanso }) }
}

const horas = (x: unknown) => lista(x).map((h) => texto(h)).filter((h) => HORA.test(h))
const semana = (x: unknown) => (Math.abs(Math.trunc(Number(x)) || 0) % 7) as DiaSemana

export function lerReuniao(x: unknown): Reuniao | undefined {
  const r = objeto(x) ? x : {}
  return (r.tipo === 'meio' || r.tipo === 'fim') && HORA.test(texto(r.hora)) ? { id: id(r.id), tipo: r.tipo, dia: semana(r.dia), hora: texto(r.hora), local: curto(r.local), de: data(r.de), ate: data(r.ate) } : undefined
}
export function lerSaidaFeriados(x: unknown): SaidaFeriados | undefined {
  const f = objeto(x) ? x : {}, h = horas(f.horas)
  return h.length ? { id: id(f.id), horas: h, local: curto(f.local), fora: [...new Set(lista(f.fora).filter((k) => typeof k === 'string'))].slice(0, 30) as string[], so: f.so === true, de: data(f.de), ate: data(f.ate) } : undefined
}
export function lerPausa(x: unknown): Pausa | undefined {
  const p = objeto(x) ? x : {}, de = data(p.de), ate = data(p.ate)
  return de && ate && ate >= de && (p.parte === 'manhas' || p.parte === 'tardes') ? { id: id(p.id), dia: semana(p.dia), parte: p.parte, de, ate } : undefined
}
export const DOS_EVENTOS = ['assembleia', 'congresso', 'celebracao', 'campanha', 'visita', 'especial', 'outro'] as const
export function lerEvento(x: unknown): Evento | undefined {
  const v = objeto(x) ? x : {}, de = data(v.de), ate = data(v.ate), r = objeto(v.reunioes) ? v.reunioes : {}
  if (!de) return undefined
  const reunioes = Object.fromEntries((['meio', 'fim'] as const).flatMap((t) => (r[t] === 'nao' || data(r[t]) ? [[t, texto(r[t])]] : []))), avisar = Math.trunc(Number(v.avisar)) || 0
  return {
    id: id(v.id), tipo: DOS_EVENTOS.find((t) => t === v.tipo) ?? 'outro', nome: curto(v.nome, 80).trim() || 'Evento', de, ate: ate && ate >= de ? ate : de,
    ...(HORA.test(texto(v.hora)) && { hora: texto(v.hora) }), ...(texto(v.local).trim() && { local: curto(v.local).trim() }), ...(texto(v.nota).trim() && { nota: curto(v.nota).trim() }),
    semSaida: v.semSaida === true, ...(Object.keys(reunioes).length && { reunioes }), ...(avisar > 0 && { avisar: Math.min(avisar, 365) }), ...(v.pronto === true && { pronto: true }),
  }
}
/** Só se aceitam endereços https, porque isto vira uma ligação em que se toca. */
export const mapaCerto = (x: unknown) => { const t = texto(x).trim(); try { const u = new URL(t); return u.protocol === 'https:' && t.length <= 2000 ? t : undefined } catch { return undefined } }
/** Três fotografias pequenas cabem num registo. Uma maior fazia o servidor recusar o local inteiro. */
export const MAX_FOTOS = 3, MAX_FOTO = 110_000
const fotosCertas = (x: unknown) => lista(x).filter((f): f is string => typeof f === 'string' && f.length <= MAX_FOTO && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/.test(f)).slice(0, MAX_FOTOS)

export function lerLocal(x: unknown): Local | undefined {
  const l = objeto(x) ? x : {}, nome = curto(l.nome), fotos = fotosCertas(l.fotos)
  return nome.trim() ? { id: id(l.id), nome, mapa: mapaCerto(l.mapa), ...(fotos.length && { fotos }) } : undefined
}

export function lerRegra(x: unknown): Regra {
  const r = objeto(x) ? x : {}, locais = lista(r.locais).slice(0, 4).map((l) => texto(l).slice(0, 120))
  const grupos = locais.map((_, i) => [...new Set(lista(lista(r.grupos)[i]).filter((g) => typeof g === 'string' && g))] as string[])
  const numeros = (l: unknown) => lista(l).map(Number).filter((n) => Number.isInteger(n) && n >= -1 && n <= 12)
  return {
    id: id(r.id), dia: semana(r.dia), horas: horas(r.horas), locais, ...(grupos.some((g) => g.length) && { grupos }),
    ocorrencias: numeros(r.ocorrencias), meses: numeros(r.meses), ativa: r.ativa !== false, de: data(r.de), ate: data(r.ate),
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
  for (const k of ['cor', 'corDia', 'corManha', 'corTarde', 'corZoom'] as const) if (!/^#[0-9a-f]{6}$/i.test(cfg[k])) cfg[k] = FOLHA_PADRAO[k]
  return cfg
}

function lerDias(chave: string, x: unknown): Dia[] {
  return lista(x).filter(objeto).slice(0, 120).filter((d) => DATA.test(texto(d.data)) && texto(d.data).startsWith(chave)).map((d) => {
    const locais = lista(d.locais).slice(0, 6).map((l) => curto(l))
    if (!locais.length) locais.push('')
    return {
      id: id(d.id), data: texto(d.data), locais,
      nota: curto(d.nota, 300) || undefined,
      anulado: objeto(d.anulado) ? { motivo: curto(d.anulado.motivo, 200), ...(typeof d.anulado.antes === 'string' && { antes: curto(d.anulado.antes, 200) }) } : undefined,
      saidas: lista(d.saidas).filter(objeto).slice(0, 12).map((s) => { const nomes = lista(s.nomes); return { id: id(s.id), hora: curto(s.hora, 5), nomes: locais.map((_, i) => lerNome(nomes[i])) } }),
    }
  })
}

function lerIda(x: unknown): Ida | undefined {
  if (!objeto(x) || typeof x.saida !== 'string' || typeof x.foi !== 'boolean') return undefined
  const nome = (n: unknown): Nome | undefined => { const { a: _, ...r } = lerNome(n); return r.d || r.t?.trim() ? r : undefined }
  const era = nome(x.era), quem = x.foi ? undefined : nome(x.quem)
  return era && { id: id(x.id), saida: id(x.saida), era, foi: x.foi, ...(quem ? { quem } : !x.foi && x.ninguem === true && { ninguem: true as const }) }
}

export function lerMes(chave: string, x: unknown): Mes {
  const m = objeto(x) ? x : {}
  const p = objeto(m.publicado) ? { quando: texto(m.publicado.quando), dias: lerDias(chave, m.publicado.dias), ...(texto(m.publicado.desde) && { desde: texto(m.publicado.desde) }) } : undefined
  const evitar = [...new Set(lista(m.evitar).map((i) => texto(i)).filter(Boolean))]
  const foram = semVazios(lista(m.foram).slice(0, 600).map(lerIda))
  return { chave, dias: lerDias(chave, m.dias), ...(foram.length && { foram }), ...(evitar.length && { evitar }), ...(p ? { publicado: p } : {}) }
}
