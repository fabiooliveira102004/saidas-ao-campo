import { useEffect, useMemo, useRef, useState } from 'react'
import { deIso, DIAS_CURTOS, maiuscula, paraIso } from '../dados/calendario'
import { porSuplentes } from '../dados/designar'
import { comIndicacoes, proporComIndicacoes, useIndicacoes } from '../dados/indicacoes'
import { mudar, useEstado } from '../dados/loja'
import { useNuvem } from '../dados/nuvem'
import { dizerSemana, encontroDe } from '../dados/reunioes'
import { daParaPropor, prontasAPublicar, proporVarias, QUANTAS, semanasSeguintes, type UmaReuniao } from '../dados/semanas'
import { avisar, Botao, dizer, Grupo, Janela, Opcoes } from '../ui/base'
import { parado } from '../ui/movimento'

const dia = (iso: string) => `${maiuscula(DIAS_CURTOS[deIso(iso).getDay()])} ${deIso(iso).getDate()}`
const quantas = (n: number) => (n === 1 ? '1 reunião' : `${n} reuniões`)
function diz(r: UmaReuniao): string {
  if (r.como === 'falta') return 'Por fazer'
  if (r.como === 'incompleta') return r.faltam === 1 ? 'Falta 1 nome' : `Faltam ${r.faltam} nomes`
  return r.semOrador ? 'Sem orador' : r.como === 'publicada' ? 'Publicada' : 'Proposta'
}

/** O programa de um ou dois meses feito de uma vez. Cada reunião abre-se ao tocar. */
export function VariasSemanas({ abrir, fechar }: { abrir: (r: UmaReuniao) => void; fechar: () => void }) {
  const e = useIndicacoes(useEstado()), dentro = useNuvem().ligacao === 'dentro', hoje = paraIso(new Date())
  const [n, setN] = useState(QUANTAS[1]), [aFazer, setAFazer] = useState<{ ids: string[]; feitas: number }>(), [tentadas, setTentadas] = useState<string[]>([])
  const vivo = useRef(true)
  useEffect(() => { vivo.current = true; return () => { vivo.current = false } }, [])
  const semanas = useMemo(() => semanasSeguintes(e, hoje, n), [e, hoje, n]), todas = semanas.flatMap((s) => s.reunioes)
  // Se ninguém pode ficar num lugar, propor outra vez não adianta. Essas ficam para escolher à mão.
  const porPropor = todas.filter((r) => daParaPropor(r) && !tentadas.includes(r.id)), prontas = useMemo(() => prontasAPublicar(e, semanas), [e, semanas])

  const propor = async () => {
    const ids = porPropor.map((r) => r.id)
    setAFazer({ ids, feitas: 0 })
    // Um instante entre cada uma, para se ver o programa a encher e o ecrã não parar.
    const feitas = await proporVarias(e, porPropor, async (est, x) => { await new Promise((r) => setTimeout(r, parado() ? 0 : 70)); return proporComIndicacoes(est, x, 0) }, (feitas) => vivo.current && setAFazer({ ids, feitas })).catch(() => undefined)
    if (!vivo.current) return
    setAFazer(undefined)
    if (!feitas) { avisar('Para propor é preciso ter internet. Tenta daqui a pouco.'); return }
    // Se entretanto alguém publicou uma destas noutro aparelho, a dele é que conta.
    mudar((x) => { for (const { encontro } of feitas) if (!encontroDe(x, encontro.semana, encontro.tipo)?.publicado) x.encontros = [...x.encontros.filter((y) => y.id !== encontro.id), encontro] })
    setTentadas(ids)
    const faltam = feitas.reduce((s, r) => s + r.faltam.length, 0)
    dizer(`${ids.length === 1 ? 'A reunião está proposta' : `As ${ids.length} reuniões estão propostas`}.${faltam ? ` ${faltam === 1 ? 'Ficou 1 lugar' : `Ficaram ${faltam} lugares`} sem ninguém que pudesse.` : ' Vê uma a uma antes de publicar.'}`, true)
  }
  const publicar = () => {
    const quando = new Date().toISOString()
    mudar((x) => { for (const r of prontas) { const y = encontroDe(x, r.semana, r.tipo); if (!y) continue; y.publicado = { quando, data: r.quando.data, hora: r.quando.hora, local: r.quando.local }; porSuplentes(comIndicacoes(x), y) } })
    dizer(`${prontas.length === 1 ? 'Está publicada' : `Estão publicadas as ${prontas.length}`}. ${dentro ? 'Cada um já pode aceitar ou recusar.' : 'Falta enviar ao grupo.'}`, true)
  }
  const aFazerJa = !!aFazer

  return (
    <Janela titulo="Várias semanas" sub="Cada pessoa deve saber da sua parte pelo menos três semanas antes." fechar={fechar} larga fim={null}
      rodape={<>
        {!prontas.length && !porPropor.length && !aFazerJa && <Botao tipo="forte" onClick={fechar}>Concluído</Botao>}
        {prontas.length > 0 && !aFazerJa && <Botao tipo={porPropor.length ? 'normal' : 'forte'} icone="publicar" onClick={publicar}>Publicar {quantas(prontas.length)}</Botao>}
        {(porPropor.length > 0 || aFazerJa) && <Botao tipo="forte" icone="distribuir" disabled={aFazerJa} onClick={() => void propor()}>{aFazer ? `A propor ${Math.min(aFazer.feitas + 1, aFazer.ids.length)} de ${aFazer.ids.length}` : `Propor ${quantas(porPropor.length)}`}</Botao>}
      </>}>
      <Grupo rotulo="Quantas semanas"><Opcoes rotulo="Quantas semanas" opcoes={QUANTAS.map((v) => ({ v, t: String(v), nome: `${v} semanas` }))} ativas={[n]} escolher={(v) => !aFazerJa && setN(v)} /></Grupo>
      <ul className="varias-semanas">
        {semanas.map((s) => (
          <li key={s.semana}>
            <h3>{maiuscula(dizerSemana(s.semana))}</h3>
            <div>
              {s.reunioes.map((r) => {
                const i = aFazer?.ids.indexOf(r.id) ?? -1, agora = i >= 0 && i < aFazer!.feitas
                return <button type="button" key={r.id} className={agora ? 'pronta agora' : r.como} disabled={aFazerJa} onClick={() => abrir(r)}><strong>{dia(r.quando.data)}</strong><small>{agora ? 'Proposta' : diz(r)}</small></button>
              })}
              {s.semReuniao && <p>{s.semReuniao}{s.reunioes.length ? '' : ', não há reuniões'}</p>}
            </div>
          </li>
        ))}
      </ul>
      {prontas.length > 0 && !porPropor.length && <p className="nada">{dentro ? 'Publicar mostra o programa a todos, e cada um aceita ou recusa a sua parte.' : 'Depois de publicar podes enviar cada uma ao grupo.'}</p>}
    </Janela>
  )
}
