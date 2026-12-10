import { useMemo, useState, type ReactNode } from 'react'
import { juntarPalavras, nomeMes, paraIso, quandoE, somarDias, somarMeses } from '../dados/calendario'
import { mudar, useEstado } from '../dados/loja'
import type { Prazo } from '../dados/horario'
import { dataPorExtenso, dizerDatas, efeito, type Efeito } from '../dados/mudancas'
import type { Estado } from '../dados/tipos'
import { Botao, Campo, dizer, Grupo, Interruptor, Janela, Opcoes } from '../ui/base'
import { Icone } from '../ui/Icone'

const dias = (n: number) => (n === 1 ? '1 dia' : `${n} dias`)
export function frases(f: Efeito): string[] {
  const r: string[] = []
  if (f.mudados.length) r.push(`Muda ${dias(f.mudados.length)} já ${f.mudados.length === 1 ? 'criado' : 'criados'}, ${dizerDatas(f.mudados)}.${f.livres.length ? '' : ' Quem lá estava escolhido continua.'}`)
  if (f.novos.length) r.push(`Junta ${dias(f.novos.length)}, ${dizerDatas(f.novos)}.`)
  if (f.tirados.length) r.push(`Tira ${dias(f.tirados.length)} do programa, ${dizerDatas(f.tirados)}.`)
  if (f.livres.length) { const l = f.livres.slice(0, 4).map((x) => `${x.nome} a ${dataPorExtenso(x.data)}`); r.push(`${f.livres.length === 1 ? 'Deixa de dirigir' : 'Deixam de dirigir'} ${juntarPalavras(f.livres.length > 4 ? [...l, `mais ${f.livres.length - 4}`] : l)}.`) }
  if (f.porAtribuir) r.push(`${f.porAtribuir === 1 ? 'Fica 1 lugar' : `Ficam ${f.porAtribuir} lugares`} por escolher. No programa, o botão Distribuir trata disso.`)
  if (f.publicados.length) r.push(`${juntarPalavras(f.publicados.map(nomeMes))} já ${f.publicados.length === 1 ? 'foi publicado' : 'foram publicados'}. A app mostra-te lá o que mudou, para voltares a publicar.`.replace(/^./, (x) => x.toUpperCase()))
  return r.length ? r : ['Os meses que já criaste não mudam. Vale para os que criares a seguir.']
}

/** "1 de janeiro" e, se não for deste ano, "1 de janeiro de 2027" */
export const comAno = (iso: string) => `${dataPorExtenso(iso)}${iso.slice(0, 4) === paraIso(new Date()).slice(0, 4) ? '' : ` de ${iso.slice(0, 4)}`}`

/** Pergunta a partir de quando muda, e mostra o que vai acontecer antes de acontecer. */
export function PerguntarPrazo({ titulo, sub, acao = 'Mudar', aplicar, feito, voltar, largar, pronto = true, acaba, inicio, limite, semPrograma, children }: {
  titulo: string; sub?: string; acao?: string; aplicar: (e: Estado, p: Prazo) => void; feito: () => void; voltar: () => void
  /** Botão para deitar fora o que se mudou. */ largar?: { t: string; f: () => void }
  pronto?: boolean; /** A saída acaba, em vez de mudar. */ acaba?: boolean; children?: ReactNode
  /** Para preparar outro ano. Sem outra escolha, começa neste dia. */ inicio?: string; /** A seguir a este dia já está marcada outra coisa. */ limite?: string
  /** Para o que não mexe nos dias de saída. Diz-se isto em vez da conta dos dias. */ semPrograma?: string
}) {
  const e = useEstado()
  const hoje = paraIso(new Date()), seguinte = `${somarMeses(hoje.slice(0, 7), 1)}-01`
  const [como, setComo] = useState<'hoje' | 'mes' | 'data'>('hoje')
  const logo = inicio && inicio > hoje ? inicio : hoje
  const [data, setData] = useState(logo)
  const [ate, setAte] = useState<string>()
  const desde = como === 'hoje' ? logo : como === 'mes' ? seguinte : data
  const fim = ate && ate < desde ? desde : ate
  const f = useMemo(() => { if (!pronto) return undefined; const x = structuredClone(e); aplicar(x, { desde, ate: fim }); return efeito(e, x) }, [e, pronto, desde, fim, aplicar])
  const aceitar = () => { mudar((x) => aplicar(x, { desde, ate: fim })); dizer(desde > hoje ? `Fica marcado para ${comAno(desde)}.` : 'Mudado.', true); feito() }
  return (
    <Janela titulo={titulo} sub={sub} fechar={voltar} fim={null} rodape={<>{largar && <Botao onClick={largar.f}>{largar.t}</Botao>}<Botao tipo="forte" disabled={!pronto} onClick={aceitar}>{acao}</Botao></>}>
      {children}
      <Grupo rotulo="A partir de quando">
        <Opcoes rotulo="A partir de quando" opcoes={[{ v: 'hoje', t: logo === hoje ? 'Já' : comAno(logo) }, ...(logo === hoje ? [{ v: 'mes' as const, t: comAno(seguinte) }] : []), { v: 'data', t: 'Outro dia' }]} ativas={[como]} escolher={(v) => setComo(v)} />
        {como === 'data' && <input type="date" value={data} aria-label="Primeiro dia" onChange={(ev) => ev.target.value && setData(ev.target.value)} />}
      </Grupo>
      <Interruptor rotulo="Só por uns tempos" ajuda={acaba ? 'Depois volta a haver, como agora.' : 'Depois volta sozinho ao que é agora.'} valor={!!ate} mudar={(v) => setAte(v ? somarDias(desde, 28) : undefined)} />
      {ate && <Campo rotulo="Último dia assim"><input type="date" value={fim} min={desde} onChange={(ev) => ev.target.value && setAte(ev.target.value)} /></Campo>}
      {f && (
        <div className="vai-mudar" aria-live="polite">
          <h3>O que vai acontecer</h3>
          <ul>{(semPrograma ? [semPrograma] : frases(f)).map((x) => <li key={x}>{x}</li>)}{limite && limite >= desde && <li>Vale até {comAno(limite)}. Daí para a frente fica o que já tens marcado.</li>}<li><Icone n="historico" t={18} />{desde <= hoje ? 'O que já passou fica como foi.' : `Até ${quandoE(somarDias(desde, -1)).toLowerCase()} fica tudo como está.`}</li></ul>
        </div>
      )}
    </Janela>
  )
}
