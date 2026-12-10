import { useMemo, useState, type ReactNode } from 'react'
import { juntarPalavras, nomeMes, paraIso, quandoE, somarDias, somarMeses } from '../dados/calendario'
import { mudar, useEstado } from '../dados/loja'
import { dataPorExtenso, dizerDatas, efeito, type Efeito, type Prazo } from '../dados/mudancas'
import type { Estado } from '../dados/tipos'
import { Botao, Campo, dizer, Grupo, Interruptor, Janela, Opcoes } from '../ui/base'
import { Icone } from '../ui/Icone'

const dias = (n: number) => (n === 1 ? '1 dia' : `${n} dias`)
function frases(f: Efeito): string[] {
  const r: string[] = []
  if (f.mudados.length) r.push(`Muda ${dias(f.mudados.length)} já ${f.mudados.length === 1 ? 'criado' : 'criados'}, ${dizerDatas(f.mudados)}. Quem lá estava escolhido continua.`)
  if (f.novos.length) r.push(`Junta ${dias(f.novos.length)}, ${dizerDatas(f.novos)}.`)
  if (f.tirados.length) r.push(`Tira ${dias(f.tirados.length)} do programa, ${dizerDatas(f.tirados)}.`)
  if (f.livres.length) { const l = f.livres.slice(0, 4).map((x) => `${x.nome} a ${dataPorExtenso(x.data)}`); r.push(`${f.livres.length === 1 ? 'Deixa de dirigir' : 'Deixam de dirigir'} ${juntarPalavras(f.livres.length > 4 ? [...l, `mais ${f.livres.length - 4}`] : l)}.`) }
  if (f.porAtribuir) r.push(`${f.porAtribuir === 1 ? 'Fica 1 lugar' : `Ficam ${f.porAtribuir} lugares`} por escolher. No programa, o botão Distribuir trata disso.`)
  if (f.publicados.length) r.push(`${juntarPalavras(f.publicados.map(nomeMes))} já ${f.publicados.length === 1 ? 'foi publicado' : 'foram publicados'}. A app mostra-te lá o que mudou, para voltares a publicar.`.replace(/^./, (x) => x.toUpperCase()))
  return r.length ? r : ['Os meses que já criaste não mudam. Vale para os que criares a seguir.']
}

/** Pergunta a partir de quando muda, e mostra o que vai acontecer antes de acontecer. */
export function PerguntarPrazo({ titulo, sub, acao = 'Mudar', aplicar, feito, voltar, largar, pronto = true, acaba, children }: {
  titulo: string; sub?: string; acao?: string; aplicar: (e: Estado, p: Prazo) => void; feito: () => void; voltar: () => void
  /** Botão para deitar fora o que se mudou. */ largar?: { t: string; f: () => void }
  pronto?: boolean; /** A saída acaba, em vez de mudar. */ acaba?: boolean; children?: ReactNode
}) {
  const e = useEstado()
  const hoje = paraIso(new Date()), seguinte = `${somarMeses(hoje.slice(0, 7), 1)}-01`
  const [como, setComo] = useState<'hoje' | 'mes' | 'data'>('hoje')
  const [data, setData] = useState(hoje)
  const [ate, setAte] = useState<string>()
  const desde = como === 'hoje' ? hoje : como === 'mes' ? seguinte : data
  const fim = ate && ate < desde ? desde : ate
  const f = useMemo(() => { if (!pronto) return undefined; const x = structuredClone(e); aplicar(x, { desde, ate: fim }); return efeito(e, x) }, [e, pronto, desde, fim, aplicar])
  const aceitar = () => { mudar((x) => aplicar(x, { desde, ate: fim })); dizer(desde > hoje ? `Fica marcado para ${dataPorExtenso(desde)}.` : 'Mudado.', true); feito() }
  return (
    <Janela titulo={titulo} sub={sub} fechar={voltar} fim={null} rodape={<>{largar && <Botao onClick={largar.f}>{largar.t}</Botao>}<Botao tipo="forte" disabled={!pronto} onClick={aceitar}>{acao}</Botao></>}>
      {children}
      <Grupo rotulo="A partir de quando">
        <Opcoes rotulo="A partir de quando" opcoes={[{ v: 'hoje', t: 'Já' }, { v: 'mes', t: dataPorExtenso(seguinte) }, { v: 'data', t: 'Outro dia' }]} ativas={[como]} escolher={(v) => setComo(v)} />
        {como === 'data' && <input type="date" value={data} aria-label="Primeiro dia" onChange={(ev) => ev.target.value && setData(ev.target.value)} />}
      </Grupo>
      <Interruptor rotulo="Só por uns tempos" ajuda={acaba ? 'Depois volta a haver, como agora.' : 'Depois volta sozinho ao que é agora.'} valor={!!ate} mudar={(v) => setAte(v ? somarDias(desde, 28) : undefined)} />
      {ate && <Campo rotulo="Último dia assim"><input type="date" value={fim} min={desde} onChange={(ev) => ev.target.value && setAte(ev.target.value)} /></Campo>}
      {f && (
        <div className="vai-mudar" aria-live="polite">
          <h3>O que vai acontecer</h3>
          <ul>{frases(f).map((x) => <li key={x}>{x}</li>)}<li><Icone n="historico" t={18} />{desde <= hoje ? 'O que já passou fica como foi.' : `Até ${quandoE(somarDias(desde, -1)).toLowerCase()} fica tudo como está.`}</li></ul>
        </div>
      )}
    </Janela>
  )
}
