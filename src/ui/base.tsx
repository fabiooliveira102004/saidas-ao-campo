import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { desfazer } from '../dados/loja'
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

/** Janela. No telemóvel sobe de baixo, no computador aparece ao centro. */
export function Janela({ titulo, sub, fechar, children, rodape, larga }: { titulo: string; sub?: string; fechar: () => void; children: ReactNode; rodape?: ReactNode; larga?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null)
  const premiuFora = useRef(false)
  useEffect(() => {
    const d = ref.current!
    if (!d.open) d.showModal()
  }, [])
  const sair = () => {
    const d = ref.current
    if (!d || matchMedia('(prefers-reduced-motion: reduce)').matches) return fechar()
    d.classList.add('a-sair')
    setTimeout(fechar, 150)
  }
  return (
    <dialog
      ref={ref} className={`janela ${larga ? 'larga' : ''}`} aria-label={titulo}
      onCancel={(e) => { if (e.target !== e.currentTarget) return; e.preventDefault(); sair() }}
      onPointerDown={(e) => { premiuFora.current = e.target === e.currentTarget }}
      onClick={(e) => { if (e.target === e.currentTarget && premiuFora.current) sair() }}
    >
      <div className="janela-dentro">
        <header>
          <div>
            <h2>{titulo}</h2>
            {sub && <p>{sub}</p>}
          </div>
          <BotaoIcone icone="fechar" rotulo="Fechar" onClick={sair} />
        </header>
        <div className="janela-corpo">{children}</div>
        <footer>{rodape}<Botao tipo="forte" onClick={sair}>Concluído</Botao></footer>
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

export function Recado() {
  const m = useSyncExternalStore((f) => { ouvintes.add(f); return () => ouvintes.delete(f) }, () => mensagem)
  return (
    <div className="recado-zona" role="status" aria-live="polite">
      {m && (
        <div className="recado" key={m.id}>
          <span>{m.texto}</span>
          {m.desfaz && <button type="button" onClick={() => { desfazer(); mensagem = null; avisarTodos() }}>Desfazer</button>}
        </div>
      )}
    </div>
  )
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
