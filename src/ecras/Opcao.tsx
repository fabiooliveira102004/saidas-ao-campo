import { useEffect, useRef, useState } from 'react'
import { Abre } from '../ui/base'
import { Icone } from '../ui/Icone'

/**
 * Experimentar antes de mudar. Passar por cima de uma linha, ou tocar nela, mostra no programa como ficava. `de` é o lugar
 * que se está a tratar, e quando muda recomeça tudo.
 */
export function useExperimentar<P>(ver: (p?: P) => void, de: unknown) {
  /** Quem está escolhido para se ver. Com o rato vê-se também só de passar por cima. */
  const [fixo, setFixo] = useState<{ k: string; p: P }>()
  const espera = useRef<ReturnType<typeof setTimeout>>(undefined), rato = useRef({ x: -1, y: -1 })
  const largar = () => { setFixo(undefined); ver(undefined) }
  useEffect(() => { largar(); return () => { clearTimeout(espera.current); ver(undefined) } }, [de]) // eslint-disable-line react-hooks/exhaustive-deps
  const aVer = (k: string, p: P) => ({
    ver: fixo?.k === k,
    escolher: (ev: React.MouseEvent) => {
      clearTimeout(espera.current)
      rato.current = { x: ev.clientX, y: ev.clientY }
      const novo = fixo?.k === k ? undefined : { k, p }
      setFixo(novo); ver(novo?.p)
    },
    // Quando a lista se mexe por baixo do rato parado, o navegador diz que ele entrou noutra linha. Isso não conta.
    entrar: (ev: React.PointerEvent) => {
      if (ev.pointerType !== 'mouse' || (ev.clientX === rato.current.x && ev.clientY === rato.current.y)) return
      clearTimeout(espera.current)
      espera.current = setTimeout(() => ver(p), 90)
    },
    sair: (ev: React.PointerEvent) => {
      if (ev.pointerType !== 'mouse' || (ev.clientX === rato.current.x && ev.clientY === rato.current.y)) return
      clearTimeout(espera.current)
      espera.current = setTimeout(() => ver(fixo?.p), 180)
    },
  })
  return { aVer, largar }
}

/** Uma pessoa que se pode escolher. A linha mostra como ficava, e o botão é que muda. */
export function Opcao({ nome, sub, mais, contra, acao, fraco, atual, ver, escolher, entrar, sair, fazer }: { nome: string; sub?: string; mais?: string[]; contra?: string[]; acao: string; fraco?: boolean; atual?: boolean; ver: boolean; escolher: (ev: React.MouseEvent) => void; entrar: (ev: React.PointerEvent) => void; sair: (ev: React.PointerEvent) => void; fazer: () => void }) {
  return (
    <li className={`opcao ${ver ? 'a-ver' : ''} ${fraco ? 'fraco' : ''}`} aria-current={atual || undefined} onPointerEnter={atual ? undefined : entrar} onPointerLeave={atual ? undefined : sair}>
      <button type="button" className="ver" aria-pressed={ver} aria-label={`Ver como ficava com ${nome}`} disabled={atual} onClick={escolher}><strong>{nome}</strong>{sub && <small>{sub}</small>}</button>
      {atual ? <Icone n="certo" /> : <button type="button" className="fazer" aria-label={`${acao} ${nome}`} onClick={fazer}>{acao}</button>}
      {contra?.map((r) => <p key={r} className="contra"><Icone n="aviso" t={18} />{r}</p>)}
      {!!mais?.length && <Abre aberto={ver} className="razoes">{mais.map((r) => <span key={r}>{r}</span>)}</Abre>}
    </li>
  )
}
