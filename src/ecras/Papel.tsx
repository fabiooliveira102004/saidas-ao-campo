import { useEffect, useState, type ReactNode } from 'react'
import { guardar, podePartilhar } from '../folha/exportar'
import { familia } from '../folha/letras'
import type { Composicao } from '../folha/compor'
import { avisar, Botao, Janela } from '../ui/base'
import { Icone } from '../ui/Icone'

/** Uma folha para imprimir ou enviar. O que se vê aqui é o que sai no papel. O `fazer` só muda quando a folha muda. */
export function Papel({ titulo, sub, paginas, fazer, vazio, fechar, children }: { titulo: string; sub: string; paginas: Composicao[]; fazer: () => Promise<File>; /** O que dizer quando não há nada para pôr na folha. */ vazio: string; fechar: () => void; children?: ReactNode }) {
  const [pdf, setPdf] = useState<File>(), [falha, setFalha] = useState(false), ha = paginas.length > 0
  // O ficheiro fica pronto antes do toque. O iPhone só deixa partilhar logo a seguir a um toque.
  useEffect(() => {
    let vivo = true
    setPdf(undefined); setFalha(false)
    if (ha) fazer().then((f) => vivo && setPdf(f)).catch((x) => { console.error(x); if (vivo) setFalha(true) })
    return () => { vivo = false }
  }, [fazer, ha])
  const abrir = (f: File) => { const url = URL.createObjectURL(f); if (!window.open(url, '_blank')) guardar(f); setTimeout(() => URL.revokeObjectURL(url), 120000) }
  const enviar = (f: File) => navigator.share({ files: [f] }).catch((x) => { if ((x as Error).name !== 'AbortError') avisar('Não deu para abrir a partilha. Guarda o ficheiro e envia-o à mão.') })
  return (
    <Janela titulo={titulo} sub={sub} fechar={fechar} larga fim={null}
      rodape={<>
        <Botao icone="imprimir" disabled={!pdf} onClick={() => pdf && abrir(pdf)}>Imprimir</Botao>
        {pdf && podePartilhar(pdf) ? <Botao tipo="forte" icone="enviar" onClick={() => void enviar(pdf)}>Enviar</Botao> : <Botao tipo="forte" icone="guardar" disabled={!pdf} onClick={() => pdf && guardar(pdf)}>Guardar</Botao>}
      </>}>
      {children}
      {falha && <p className="faixa erro" role="alert"><Icone n="aviso" t={20} />Não foi possível criar o ficheiro. Fecha esta janela e tenta outra vez.</p>}
      {ha ? <div className="paginas-quadro">{paginas.map((p, i) => <Pagina key={i} c={p} n={i + 1} de={paginas.length} />)}</div> : <p className="nada">{vazio}</p>}
    </Janela>
  )
}

const Pagina = ({ c, n, de }: { c: Composicao; n: number; de: number }) => (
  <svg className="papel" viewBox={`0 0 ${c.largura} ${c.altura}`} role="img" aria-label={`Página ${n} de ${de}`} fontFamily={familia('sans')}>
    {c.elementos.map((e, i) => (e.t === 'ret' ? <rect key={i} x={e.x} y={e.y} width={e.w} height={e.h} fill={e.cor} /> : e.t === 'texto' ? <text key={i} x={e.x} y={e.y} fontSize={e.tam} fontWeight={e.negrito ? 700 : 400} fill={e.cor}>{e.txt}</text> : null))}
  </svg>
)
