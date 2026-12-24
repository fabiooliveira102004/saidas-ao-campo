import { useCallback, useMemo, useState } from 'react'
import { deIso, MESES, paraIso } from '../dados/calendario'
import { limpezaDaReuniao } from '../dados/limpeza'
import { manutencaoNaSemana, quandoNaSemana, quemNaManutencao } from '../dados/manutencao'
import { useEstado } from '../dados/loja'
import { useNuvem } from '../dados/nuvem'
import { semanasSeguintes } from '../dados/semanas'
import { paginasDoQuadro, pdfDoQuadro } from '../folha/exportar'
import { Grupo, Interruptor, Opcoes } from '../ui/base'
import { Icone } from '../ui/Icone'
import { Papel } from './Papel'

const QUANTAS = [1, 2, 4, 8]
const meses = (datas: string[]) => [...new Set(datas.map((d) => d.slice(0, 7)))].map((m) => MESES[deIso(`${m}-01`).getMonth()]).join(' e ')
export const useCongregacao = () => { const n = useNuvem(); return n.ligacao === 'dentro' ? n.sessao?.congregacao : undefined }

/** A folha das reuniões para afixar. */
export function Quadro({ fechar }: { fechar: () => void }) {
  const e = useEstado(), congregacao = useCongregacao()
  const [n, setN] = useState(4), [equipa, setEquipa] = useState(true)
  const aManutencao = (semana: string) => { const v = manutencaoNaSemana(e, semana), quem = v && quemNaManutencao(e, v); return v && `${quandoNaSemana(v)}${quem ? `, ${quem === 'Todos' ? 'todos' : quem}` : ''}` }
  const reunioes = useMemo(() => semanasSeguintes(e, paraIso(new Date()), n).flatMap((s) => s.reunioes).flatMap((r) => (r.encontro ? [{ x: r.encontro, ...r.quando, limpeza: limpezaDaReuniao(e, r.encontro.semana, r.encontro.tipo)?.nome, manutencao: aManutencao(r.encontro.semana) }] : [])), [e, n])
  const porPublicar = reunioes.filter((r) => !r.x.publicado).length, opcoes = useMemo(() => ({ titulo: 'Programa das reuniões', congregacao, equipa }), [congregacao, equipa])
  const paginas = useMemo(() => (reunioes.length ? paginasDoQuadro(e, reunioes, opcoes) : []), [e, reunioes, opcoes])
  const fazer = useCallback(() => pdfDoQuadro(e, reunioes, opcoes, `Reuniões - ${meses(reunioes.map((r) => r.data))}`), [e, reunioes, opcoes])
  return (
    <Papel titulo="Folha para o quadro" sub="O programa em papel, para afixar no salão." paginas={paginas} fazer={fazer} vazio="Ainda não há nenhuma reunião feita nestas semanas." fechar={fechar}>
      <Grupo rotulo="Quantas semanas"><Opcoes rotulo="Quantas semanas" opcoes={QUANTAS.map((v) => ({ v, t: String(v), nome: v === 1 ? '1 semana' : `${v} semanas` }))} ativas={[n]} escolher={setN} /></Grupo>
      <Interruptor rotulo="Som, microfones, indicadores e limpeza" valor={equipa} mudar={setEquipa} />
      {porPublicar > 0 && <p className="faixa falta"><Icone n="aviso" t={20} />{porPublicar === 1 ? 'Uma destas reuniões ainda não está publicada.' : `${porPublicar} destas reuniões ainda não estão publicadas.`} Os nomes podem mudar.</p>}
    </Papel>
  )
}
