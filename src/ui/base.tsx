import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { aoMudar, desfazer } from '../dados/loja'
import { Icone, type NomeIcone } from './Icone'

export function Botao({ icone, children, tipo = 'normal', ...r }: { icone?: NomeIcone; tipo?: 'forte' | 'normal' | 'leve' | 'perigo' } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" {...r} className={`botao ${tipo} ${r.className ?? ''}`}>
      {icone && <Icone n={icone} t={20} />}
      {children && <span>{children}</span>}
    </button>
  )
}

export function BotaoIcone({ icone, rotulo, ...r }: { icone: NomeIcone; rotulo: string } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" {...r} className={`so-icone ${r.className ?? ''}`} aria-label={rotulo} title={rotulo}>
      <Icone n={icone} />
    </button>
  )
}

/** As janelas abertas, da mais antiga para a mais recente. Tudo o que fica fora da última não se vê nem se toca. */
let janelas: HTMLDialogElement[] = []
const aoAbrir = new Set<() => void>()
const porJanelas = (l: HTMLDialogElement[]) => { janelas = l; aoAbrir.forEach((f) => f()) }

/** Janela. No telemóvel sobe de baixo, no computador aparece ao centro. */
/** Abre por cima de tudo. O foco fica na janela e não no X, que no iPhone aparecia com uma moldura, como se estivesse escolhido. */
export function abrirPorCima(d: HTMLDialogElement) { if (!d.open) d.showModal(); d.focus() }

export function Janela({ titulo, sub, fechar, children, rodape, larga, fim, antes }: { titulo: string; sub?: string; fechar: () => void; children: ReactNode; rodape?: ReactNode; larga?: boolean; /** null tira o botão Concluído. */ fim?: null; /** Corre antes de fechar. Se devolver false a janela fica aberta. */ antes?: () => Promise<boolean> | boolean }) {
  const ref = useRef<HTMLDialogElement>(null)
  const premiuFora = useRef(false)
  useEffect(() => {
    const d = ref.current!
    abrirPorCima(d)
    porJanelas([...janelas, d])
    return () => porJanelas(janelas.filter((x) => x !== d))
  }, [])
  const sair = async () => {
    // Há campos que só gravam quando se sai deles. Com a tecla Escape a janela fechava antes disso.
    if (ref.current?.contains(document.activeElement)) (document.activeElement as HTMLElement).blur()
    if (antes && !(await antes())) return
    const d = ref.current
    if (!d || matchMedia('(prefers-reduced-motion: reduce)').matches) return fechar()
    d.classList.add('a-sair')
    setTimeout(fechar, 150)
  }
  return (
    <dialog
      ref={ref} className={`janela ${larga ? 'larga' : ''}`} aria-label={titulo} tabIndex={-1}
      onCancel={(e) => { if (e.target !== e.currentTarget) return; e.preventDefault(); void sair() }}
      onPointerDown={(e) => { premiuFora.current = e.target === e.currentTarget }}
      onClick={(e) => { if (e.target === e.currentTarget && premiuFora.current) void sair() }}
    >
      <div className="janela-dentro">
        <header>
          <div>
            <h2>{titulo}</h2>
            {sub && <p>{sub}</p>}
          </div>
          <BotaoIcone icone="fechar" rotulo="Fechar" onClick={() => void sair()} />
        </header>
        <div className="janela-corpo">{children}</div>
        {(rodape || fim !== null) && <footer>{rodape}{fim !== null && <Botao tipo="forte" onClick={() => void sair()}>Concluído</Botao>}</footer>}
      </div>
    </dialog>
  )
}

export function Campo({ rotulo, ajuda, children }: { rotulo: string; ajuda?: string; children: ReactNode }) {
  return (
    <label className="campo">
      <span>{rotulo}</span>
      {children}
      {ajuda && <small>{ajuda}</small>}
    </label>
  )
}

export function Grupo({ rotulo, ajuda, children }: { rotulo: string; ajuda?: string; children: ReactNode }) {
  return (
    <fieldset className="campo">
      <legend>{rotulo}</legend>
      {children}
      {ajuda && <small>{ajuda}</small>}
    </fieldset>
  )
}

/** Parte que se abre e fecha, com o resumo à vista. */
export function Secao({ titulo, resumo, aberta, alternar, children }: { titulo: string; resumo?: string; aberta: boolean; alternar: () => void; children: ReactNode }) {
  return (
    <div className={`secao ${aberta ? 'aberta' : ''}`}>
      <button type="button" aria-expanded={aberta} onClick={alternar}><span><strong>{titulo}</strong>{!aberta && resumo && <small>{resumo}</small>}</span><Icone n="baixo" t={20} /></button>
      {aberta && <div className="secao-dentro">{children}</div>}
    </div>
  )
}

export function Interruptor({ rotulo, ajuda, valor, mudar }: { rotulo: string; ajuda?: string; valor: boolean; mudar: (v: boolean) => void }) {
  return (
    <label className="interruptor">
      <span>{rotulo}{ajuda && <small>{ajuda}</small>}</span>
      <input type="checkbox" role="switch" checked={valor} onChange={(e) => mudar(e.target.checked)} />
    </label>
  )
}

/** Fila de opções. `varias` permite ligar mais do que uma. */
export function Opcoes<T extends string | number>({ opcoes, ativas, escolher, rotulo }: { opcoes: { v: T; t: string; nome?: string }[]; ativas: T[]; escolher: (v: T) => void; rotulo: string }) {
  return (
    <div className="opcoes" role="group" aria-label={rotulo}>
      {opcoes.map((o) => (
        <button type="button" key={o.v} aria-pressed={ativas.includes(o.v)} aria-label={o.nome} onClick={() => escolher(o.v)}>{o.t}</button>
      ))}
    </div>
  )
}

interface Mensagem { id: number; texto: string; desfaz: boolean }
let mensagem: Mensagem | null = null
let relogio: ReturnType<typeof setTimeout>
const ouvintes = new Set<() => void>()
const avisarTodos = () => ouvintes.forEach((f) => f())
export function dizer(texto: string, desfaz = false) {
  mensagem = { id: Date.now(), texto, desfaz }
  clearTimeout(relogio)
  relogio = setTimeout(() => { mensagem = null; avisarTodos() }, desfaz ? 7000 : 4000)
  avisarTodos()
}

// O Desfazer do aviso é para aquilo que ele diz. Se entretanto se mudou outra coisa, o aviso sai.
aoMudar(() => { if (mensagem?.desfaz) { mensagem = null; avisarTodos() } })

export function Recado() {
  const m = useSyncExternalStore((f) => { ouvintes.add(f); return () => ouvintes.delete(f) }, () => mensagem)
  const dentro = useSyncExternalStore((f) => { aoAbrir.add(f); return () => aoAbrir.delete(f) }, () => janelas.at(-1))
  const zona = (
    <div className={`recado-zona ${dentro ? 'em-janela' : ''}`} role="status" aria-live="polite">
      {m && (
        <div className="recado" key={m.id}>
          <span>{m.texto}</span>
          {m.desfaz && <button type="button" onClick={() => { desfazer(); mensagem = null; avisarTodos() }}>Desfazer</button>}
        </div>
      )}
    </div>
  )
  return dentro ? createPortal(zona, dentro) : zona
}

export function useLargo(px: number) {
  const q = `(min-width: ${px}px)`
  const [v, setV] = useState(() => matchMedia(q).matches)
  useEffect(() => {
    const m = matchMedia(q)
    const f = () => setV(m.matches)
    m.addEventListener('change', f)
    return () => m.removeEventListener('change', f)
  }, [q])
  return v
}

/** Escolhe e limpa um ficheiro, para se poder abrir o mesmo duas vezes. */
export function EscolherFicheiro({ aceita, escolher, children, icone }: { aceita: string; escolher: (f: File) => void; children: ReactNode; icone: NomeIcone }) {
  const ref = useRef<HTMLInputElement>(null)
  return (
    <>
      <Botao icone={icone} onClick={() => ref.current?.click()}>{children}</Botao>
      <input ref={ref} type="file" accept={aceita} hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) escolher(f) }} />
    </>
  )
}

/**
 * Uma data que se pode escrever à mão. A meio da escrita passa por datas que não são as que a pessoa quer, por isso só conta
 * quando ela sai do campo. Com o dedo escolhe-se no calendário do telemóvel, que já dá a data inteira, e conta logo.
 */
export function CampoData({ rotulo, valor, min, limpa, classe, mudar: guardar }: { rotulo: string; valor: string; min?: string; /** Pode ficar vazia. */ limpa?: boolean; classe?: string; mudar: (v: string) => void }) {
  const [aEscrever, setAEscrever] = useState<string>()
  const v = aEscrever ?? valor, mal = !!min && !!v && v < min
  const acabar = () => { if (aEscrever !== undefined && (aEscrever || limpa) && !mal && aEscrever !== valor) guardar(aEscrever); if (!mal) setAEscrever(undefined) }
  const escrever = (n: string) => {
    if (n && !(min && n < min) && matchMedia('(pointer: coarse)').matches) { setAEscrever(undefined); if (n !== valor) guardar(n) } else setAEscrever(n)
  }
  return <label className={classe}>{rotulo}<input type="date" value={v} min={min} aria-invalid={mal || undefined} onChange={(ev) => escrever(ev.target.value)} onBlur={acabar} onKeyDown={(ev) => { if (ev.key === 'Enter') acabar() }} />{mal && <small className="fora">É antes do primeiro dia</small>}</label>
}
