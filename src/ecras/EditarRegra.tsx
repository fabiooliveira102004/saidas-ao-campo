import { useState } from 'react'
import { DIAS, DIAS_CURTOS, juntarPalavras as juntar, maiuscula, MESES, ORDEM_DIAS, paraIso } from '../dados/calendario'
import { escolhivel } from '../dados/cargos'
import { corDoGrupo, gruposPorOrdem } from '../dados/grupos'
import { gruposVivos, juntarIguais, trocarNoTempo, type Prazo } from '../dados/horario'
import { mudar, useEstado } from '../dados/loja'
import { mudarSaida, tudoIgual } from '../dados/mudancas'
import { alternarEntra, dirige, entra, ZOOM } from '../dados/participa'
import { igual } from '../dados/registos'
import { novoId } from '../dados/calendario'
import type { Estado, Regra } from '../dados/tipos'
import { eZoom, vezesNoZoom } from '../dados/zoom'
import { Bloco, Botao, BotaoIcone, dizer, Grupo, Interruptor, Janela, Opcoes } from '../ui/base'
import { ListaLocais } from './EditarDia'
import { PerguntarPrazo } from './Prazo'
import { usePode } from '../rotas'

const OCORRENCIAS = [{ v: 1, t: '1.ª' }, { v: 2, t: '2.ª' }, { v: 3, t: '3.ª' }, { v: 4, t: '4.ª' }, { v: 5, t: '5.ª' }, { v: -1, t: 'Última' }]

export function quandoVale(r: Regra): string {
  const partes: string[] = []
  if (r.ocorrencias.length) partes.push(`só na ${juntar(OCORRENCIAS.filter((o) => r.ocorrencias.includes(o.v)).map((o) => o.t.toLowerCase()))} do mês`)
  else partes.push('todas as semanas')
  if (r.meses.length) {
    const fora = MESES.filter((_, i) => !r.meses.includes(i + 1))
    partes.push(r.meses.length > 7 ? `exceto em ${juntar(fora)}` : `em ${juntar(MESES.filter((_, i) => r.meses.includes(i + 1)))}`)
  }
  return maiuscula(partes.join(', '))
}

export function ListaHoras({ horas, por, tirar, juntar: mais }: { horas: string[]; por: (i: number, v: string) => void; tirar: (i: number) => void; juntar: () => void }) {
  return (
    <>
      {horas.map((h, i) => (
        <div className="linha-campo" key={i}>
          <input type="time" value={h} aria-label={`Hora ${i + 1}`} onChange={(ev) => { if (ev.target.value) por(i, ev.target.value) }} />
          {horas.length > 1 && <BotaoIcone icone="fechar" rotulo={`Tirar as ${h}`} onClick={() => tirar(i)} />}
        </div>
      ))}
      <Botao tipo="leve" icone="mais" onClick={mais}>Outra hora</Botao>
    </>
  )
}

/** Toca-se nos grupos que saem de um sítio. */
export function EscolherGrupos({ ativos, tocar, rotulo }: { ativos: string[]; tocar: (id: string, sai: boolean) => void; rotulo: string }) {
  const e = useEstado()
  return (
    <div className="opcoes miudas" role="group" aria-label={rotulo}>
      {gruposPorOrdem(e).map((g) => { const sim = ativos.includes(g.id); return <button type="button" key={g.id} data-cor={corDoGrupo(e, g.id)} aria-pressed={sim} onClick={() => tocar(g.id, !sim)}>{g.nome || 'Sem nome'}</button> })}
    </div>
  )
}

/** Quem faz a saída por Zoom. Fica logo na ficha de cada um, porque não é do horário. Primeiro quem já a fez mais vezes. */
function QuemFazOZoom() {
  const e = useEstado(), [todos, setTodos] = useState(false), ja = vezesNoZoom(e, paraIso(new Date()))
  const gente = e.pessoas.filter((p) => escolhivel(p) && dirige(p)).sort((a, b) => (ja.get(b.id) ?? 0) - (ja.get(a.id) ?? 0) || a.nome.localeCompare(b.nome, 'pt'))
  const primeiros = gente.filter((p) => entra(p, ZOOM) || ja.has(p.id)), vista = todos || !primeiros.length ? gente : primeiros
  return (
    <Grupo rotulo="Quem faz a do Zoom" ajuda={gente.some((p) => entra(p, ZOOM)) ? 'A proposta só escolhe entre estas pessoas, e vão uma de cada vez.' : 'Toca em quem costuma fazer. Enquanto não escolheres ninguém, pode calhar a qualquer pessoa.'}>
      <div className="opcoes miudas" role="group" aria-label="Quem faz a do Zoom">
        {vista.map((p) => <button type="button" key={p.id} aria-pressed={entra(p, ZOOM)} onClick={() => mudar((x) => alternarEntra(x.pessoas.find((y) => y.id === p.id)!, ZOOM))}>{p.nome}{ja.has(p.id) && <small>{ja.get(p.id)}</small>}</button>)}
        {vista.length < gente.length && <button type="button" className="outro" onClick={() => setTodos(true)}>Outra pessoa</button>}
      </div>
    </Grupo>
  )
}

/** Muda-se numa cópia. Só no fim, e depois de dizer a partir de quando, é que passa para o horário. `inicio` é o primeiro dia do ano que se está a preparar. */
export function EditarRegra({ regra, nova, inicio, fechar }: { regra: Regra; nova: boolean; inicio?: string; fechar: () => void }) {
  const e = useEstado(), podePessoas = usePode('pessoas')
  const [r, setR] = useState(() => structuredClone(regra))
  const [de, setDe] = useState(() => tudoIgual(regra))
  const [pergunta, setPergunta] = useState<'mudar' | 'tirar'>()
  // Para outro ano pergunta-se sempre, porque este tem de ficar como está.
  const perguntar = Object.keys(e.meses).length > 0 || !!inicio
  const alterar = (f: (r: Regra) => void) => setR((x) => { const y = structuredClone(x); f(y); return y })
  const alternar = (l: number[], v: number) => (l.includes(v) ? l.filter((x) => x !== v) : [...l, v].sort((a, b) => a - b))
  // As horas ficam por ordem e sem repetidas, cada uma com a posição que tinha.
  const horas = r.horas.map((h, i) => ({ h, k: de.horas[i] })).filter((x, i, l) => l.findIndex((y) => y.h === x.h) === i).sort((a, b) => a.h.localeCompare(b.h))
  // Um local deixado em branco ao lado de outro é só uma linha a mais.
  const locais = r.locais.map((l, i) => ({ l: l.trim(), k: de.locais[i], g: gruposVivos(e, r.grupos?.[i]) })).filter((x, _, l) => x.l || !l.some((y) => y.l)).slice(0, r.locais.some((l) => l.trim()) ? undefined : 1)
  const { grupos: _, ...resto } = r
  const pronta: Regra = { ...resto, horas: horas.map((x) => x.h), locais: locais.map((x) => x.l), ...(locais.some((x) => x.g.length) && { grupos: locais.map((x) => x.g) }) }, origem = { locais: locais.map((x) => x.k), horas: horas.map((x) => x.k) }
  const aplicar = (x: Estado, p: Prazo) => mudarSaida(x, { regra: nova ? undefined : regra.id, agora: pergunta === 'tirar' ? undefined : pronta, de: origem }, p)
  /** Enquanto não há nenhum mês feito, não há nada para trás a respeitar. */
  const direto = (fim?: Regra) => mudar((x) => { const i = x.regras.findIndex((y) => y.id === regra.id); x.regras.splice(i < 0 ? x.regras.length : i, i < 0 ? 0 : 1, ...(fim ? [fim] : [])) })
  const guardar = () => {
    if (!nova && igual(pronta, regra)) return true
    // Só mudaram os grupos. Os dias ficam iguais, por isso não há nada a perguntar.
    if (!nova && igual({ ...pronta, grupos: [] }, { ...regra, grupos: [] })) {
      if (inicio && (!regra.de || regra.de < inicio)) mudar((x) => { trocarNoTempo(x.regras, regra.id, pronta, { desde: inicio }, novoId); juntarIguais(x.regras) })
      else direto(pronta)
      return true
    }
    if (perguntar) { setPergunta('mudar'); return false }
    direto(pronta)
    return true
  }
  const comGrupos = e.grupos.length > 0 && (r.locais.filter((l) => l.trim()).length > 1 || r.grupos?.some((g) => gruposVivos(e, g).length))
  return (
    <Janela titulo={nova ? 'Saída nova' : `Saída de ${DIAS[r.dia]}`} sub={quandoVale(r)} antes={guardar} fechar={fechar}
      rodape={<Botao tipo="perigo" icone="lixo" onClick={() => { if (nova) fechar(); else if (perguntar) setPergunta('tirar'); else { direto(); dizer('Tirada do horário.', true); fechar() } }}>{nova ? 'Não juntar' : 'Tirar'}</Botao>}>
      {!nova && <Interruptor rotulo="Esta saída está ligada" ajuda="Desliga se for só uma pausa." valor={r.ativa} mudar={(v) => alterar((x) => { x.ativa = v })} />}
      <Bloco titulo="Quando é">
        <Grupo rotulo="Dia da semana"><Opcoes colunas={7} rotulo="Dia da semana" opcoes={ORDEM_DIAS.map((d) => ({ v: d, t: DIAS_CURTOS[d], nome: DIAS[d] }))} ativas={[r.dia]} escolher={(v) => alterar((x) => { x.dia = v })} /></Grupo>
        <Grupo rotulo="Horas">
          <ListaHoras horas={r.horas} por={(i, v) => alterar((x) => { x.horas[i] = v })} tirar={(i) => { alterar((x) => { x.horas.splice(i, 1) }); setDe({ ...de, horas: de.horas.filter((_, k) => k !== i) }) }} juntar={() => { alterar((x) => { x.horas.push('14:30') }); setDe({ ...de, horas: [...de.horas, undefined] }) }} />
        </Grupo>
      </Bloco>
      <Bloco titulo="Onde é">
        <Grupo rotulo="Local" ajuda="Se houver duas casas à mesma hora, junta outro local. Se passar a ser só uma, tira a que deixou de haver.">
          <ListaLocais locais={r.locais} por={(i, v) => alterar((x) => { x.locais[i] = v })}
            tirar={(i) => { alterar((x) => { x.locais.splice(i, 1); if (x.grupos) { if (x.locais.length === 1) x.grupos = [[...new Set(x.grupos.flat())]]; else x.grupos.splice(i, 1) } }); setDe({ ...de, locais: de.locais.filter((_, k) => k !== i) }) }}
            juntar={() => { alterar((x) => { x.locais.push(''); x.grupos?.push([]) }); setDe({ ...de, locais: [...de.locais, undefined] }) }} />
        </Grupo>
        {comGrupos && (
          <Grupo rotulo="Que grupos saem de cada sítio" ajuda="A proposta escolhe entre as pessoas desses grupos. Sem nenhum escolhido, pode ser qualquer pessoa.">
            <div className="grupos-por-casa">
              {r.locais.map((l, i) => l.trim() && (
                <div key={i}>
                  <strong>{l}</strong>
                  <EscolherGrupos rotulo={`Grupos que saem de ${l}`} ativos={gruposVivos(e, r.grupos?.[i])} tocar={(g, sai) => alterar((x) => { x.grupos = x.locais.map((_, k) => [...(x.grupos?.[k] ?? []).filter((y) => y !== g), ...(sai && k === i ? [g] : [])]) })} />
                </div>
              ))}
            </div>
          </Grupo>
        )}
      </Bloco>
      {podePessoas && r.locais.some(eZoom) && <Bloco titulo="Quem a faz"><QuemFazOZoom /></Bloco>}
      <Bloco titulo="Só em parte do ano" ajuda={quandoVale(r)}>
        <Grupo rotulo="Semanas do mês" ajuda="Sem nada escolhido vale para todas.">
          <Opcoes colunas={3} rotulo="Semanas do mês" opcoes={OCORRENCIAS} ativas={r.ocorrencias} escolher={(v) => alterar((x) => { x.ocorrencias = alternar(x.ocorrencias, v) })} />
        </Grupo>
        <Grupo rotulo="Meses do ano" ajuda="Sem nada escolhido vale o ano inteiro. Serve para ter um horário de verão e outro de inverno.">
          <Opcoes colunas={6} rotulo="Meses do ano" opcoes={MESES.map((m, i) => ({ v: i + 1, t: m.slice(0, 3), nome: m }))} ativas={r.meses} escolher={(v) => alterar((x) => { x.meses = alternar(x.meses, v) })} />
        </Grupo>
      </Bloco>
      {pergunta && (
        <PerguntarPrazo titulo={pergunta === 'tirar' ? 'Deixa de haver' : nova ? 'Juntar ao horário' : 'Mudar o horário'} sub={`${maiuscula(DIAS[pergunta === 'tirar' ? regra.dia : r.dia])} às ${juntar(pergunta === 'tirar' ? regra.horas : pronta.horas)}`} acao={pergunta === 'tirar' ? 'Tirar' : nova ? 'Juntar' : 'Mudar'}
          inicio={inicio} limite={nova ? undefined : regra.ate} aplicar={aplicar} feito={fechar} voltar={() => setPergunta(undefined)} acaba={pergunta === 'tirar'} largar={pergunta === 'mudar' ? { t: nova ? 'Não juntar' : 'Deixar como estava', f: fechar } : undefined} />
      )}
    </Janela>
  )
}
