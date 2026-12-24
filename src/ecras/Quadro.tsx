import { useEffect, useMemo, useState } from 'react'
import { deIso, MESES, paraIso } from '../dados/calendario'
import { useEstado } from '../dados/loja'
import { useNuvem } from '../dados/nuvem'
import { semanasSeguintes } from '../dados/semanas'
import { guardar, paginasDoQuadro, pdfDoQuadro, podePartilhar } from '../folha/exportar'
import { familia } from '../folha/letras'
import type { Composicao } from '../folha/compor'
import { Botao, dizer, Grupo, Interruptor, Janela, Opcoes } from '../ui/base'
import { Icone } from '../ui/Icone'

const QUANTAS = [1, 2, 4, 8]
const meses = (datas: string[]) => [...new Set(datas.map((d) => d.slice(0, 7)))].map((m) => MESES[deIso(`${m}-01`).getMonth()]).join(' e ')

/** A folha das reuniões para afixar. O que se vê aqui é o que sai no papel. */
export function Quadro({ fechar }: { fechar: () => void }) {
  const e = useEstado(), nv = useNuvem(), congregacao = nv.ligacao === 'dentro' ? nv.sessao?.congregacao : undefined
  const [n, setN] = useState(4), [equipa, setEquipa] = useState(true), [pdf, setPdf] = useState<File>(), [falha, setFalha] = useState(false)
  const reunioes = useMemo(() => semanasSeguintes(e, paraIso(new Date()), n).flatMap((s) => s.reunioes).flatMap((r) => (r.encontro ? [{ x: r.encontro, ...r.quando }] : [])), [e, n])
  const porPublicar = reunioes.filter((r) => !r.x.publicado).length, opcoes = useMemo(() => ({ titulo: 'Programa das reuniões', congregacao, equipa }), [congregacao, equipa])
  const paginas = useMemo(() => (reunioes.length ? paginasDoQuadro(e, reunioes, opcoes) : []), [e, reunioes, opcoes])
  // O ficheiro fica pronto antes do toque. O iPhone só deixa partilhar logo a seguir a um toque.
  useEffect(() => {
    let vivo = true
    setPdf(undefined); setFalha(false)
    if (reunioes.length) pdfDoQuadro(e, reunioes, opcoes, `Reuniões - ${meses(reunioes.map((r) => r.data))}`).then((f) => vivo && setPdf(f)).catch((x) => { console.error(x); if (vivo) setFalha(true) })
    return () => { vivo = false }
  }, [e, reunioes, opcoes])
  const abrir = (f: File) => { const url = URL.createObjectURL(f); if (!window.open(url, '_blank')) guardar(f); setTimeout(() => URL.revokeObjectURL(url), 120000) }
  const enviar = (f: File) => navigator.share({ files: [f] }).catch((x) => { if ((x as Error).name !== 'AbortError') dizer('Não deu para abrir a partilha. Guarda o ficheiro e envia-o à mão.') })
  return (
    <Janela titulo="Folha para o quadro" sub="O programa em papel, para afixar no salão." fechar={fechar} larga fim={null}
      rodape={<>
        <Botao icone="imprimir" disabled={!pdf} onClick={() => pdf && abrir(pdf)}>Imprimir</Botao>
        {pdf && podePartilhar(pdf) ? <Botao tipo="forte" icone="enviar" onClick={() => void enviar(pdf)}>Enviar</Botao> : <Botao tipo="forte" icone="guardar" disabled={!pdf} onClick={() => pdf && guardar(pdf)}>Guardar</Botao>}
      </>}>
      <Grupo rotulo="Quantas semanas"><Opcoes rotulo="Quantas semanas" opcoes={QUANTAS.map((v) => ({ v, t: String(v), nome: v === 1 ? '1 semana' : `${v} semanas` }))} ativas={[n]} escolher={setN} /></Grupo>
      <Interruptor rotulo="Som, microfones e indicadores" valor={equipa} mudar={setEquipa} />
      {falha && <p className="faixa erro" role="alert"><Icone n="aviso" t={20} />Não foi possível criar o ficheiro. Fecha esta janela e tenta outra vez.</p>}
      {porPublicar > 0 && <p className="faixa falta"><Icone n="aviso" t={20} />{porPublicar === 1 ? 'Uma destas reuniões ainda não está publicada.' : `${porPublicar} destas reuniões ainda não estão publicadas.`} Os nomes podem mudar.</p>}
      {paginas.length ? <div className="paginas-quadro">{paginas.map((p, i) => <Pagina key={i} c={p} n={i + 1} de={paginas.length} />)}</div> : <p className="nada">Ainda não há nenhuma reunião feita nestas semanas.</p>}
    </Janela>
  )
}

const Pagina = ({ c, n, de }: { c: Composicao; n: number; de: number }) => (
  <svg className="papel" viewBox={`0 0 ${c.largura} ${c.altura}`} role="img" aria-label={`Página ${n} de ${de}`} fontFamily={familia('sans')}>
    {c.elementos.map((e, i) => (e.t === 'ret' ? <rect key={i} x={e.x} y={e.y} width={e.w} height={e.h} fill={e.cor} /> : e.t === 'texto' ? <text key={i} x={e.x} y={e.y} fontSize={e.tam} fontWeight={e.negrito ? 700 : 400} fill={e.cor}>{e.txt}</text> : null))}
  </svg>
)
