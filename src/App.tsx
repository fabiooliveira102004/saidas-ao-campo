import { useEffect, useState } from 'react'
import { AspetoFolha } from './ecras/AspetoFolha'
import { abrirFicheiro, Copias } from './ecras/Copias'
import { Dirigentes } from './ecras/Dirigentes'
import { Programa } from './ecras/Programa'
import { Semana } from './ecras/Semana'
import { chaveMes, gerarMes } from './dados/calendario'
import { distribuir } from './dados/distribuir'
import { estadoExemplo, regrasPadrao } from './dados/inicial'
import { desfazer, mudar, refazer, useLoja } from './dados/loja'
import { Botao, BotaoIcone, EscolherFicheiro, Recado } from './ui/base'
import { Icone, type NomeIcone } from './ui/Icone'

type Ecra = 'programa' | 'dirigentes' | 'semana' | 'folha' | 'copias'
const ECRAS: { v: Ecra; t: string; i: NomeIcone }[] = [
  { v: 'programa', t: 'Programa', i: 'programa' }, { v: 'dirigentes', t: 'Dirigentes', i: 'dirigentes' },
  { v: 'semana', t: 'Semana', i: 'semana' }, { v: 'folha', t: 'Folha', i: 'folha' }, { v: 'copias', t: 'Cópias', i: 'copias' },
]
const doEndereco = (): Ecra => ECRAS.find((e) => e.v === location.hash.slice(1))?.v ?? 'programa'

export function App() {
  const loja = useLoja()
  const [ecra, setEcra] = useState<Ecra>(doEndereco)
  const [chave, setChaveCrua] = useState(() => { const c = localStorage.getItem('saidas-mes'); return c && /^\d{4}-\d{2}$/.test(c) ? c : chaveMes(new Date()) })
  const setChave = (c: string) => { setChaveCrua(c); try { localStorage.setItem('saidas-mes', c) } catch { /* só perde o último mês visto */ } }
  const ir = (e: Ecra) => { location.hash = e; window.scrollTo({ top: 0 }) }

  useEffect(() => {
    const f = () => setEcra(doEndereco())
    window.addEventListener('hashchange', f)
    return () => window.removeEventListener('hashchange', f)
  }, [])
  useEffect(() => {
    const f = (ev: KeyboardEvent) => {
      if (!(ev.metaKey || ev.ctrlKey) || ev.key.toLowerCase() !== 'z') return
      if (ev.target instanceof HTMLElement && ev.target.closest('input[type=text],input[type=search],textarea')) return
      ev.preventDefault()
      ev.shiftKey ? refazer() : desfazer()
    }
    window.addEventListener('keydown', f)
    return () => window.removeEventListener('keydown', f)
  }, [])

  const e = loja.atual
  const abriu = (c?: string) => { if (c) setChave(c); ir('programa') }
  const virgem = !e.regras.length && !Object.keys(e.meses).length && !e.dirigentes.length

  if (virgem)
    return (
      <main className="entrada">
        <Marca grande />
        <h1>Saídas ao Campo</h1>
        <p>O programa do mês feito em poucos toques, pronto a imprimir e a enviar.</p>
        {loja.falhaLer && <p className="faixa erro" role="alert"><Icone n="aviso" t={20} />Não foi possível ler o que estava guardado. Se tiveres uma cópia, abre-a.</p>}
        <div className="botoes">
          <Botao tipo="forte" onClick={() => { mudar((x) => { x.regras = regrasPadrao() }); ir('semana') }}>Começar</Botao>
          <EscolherFicheiro icone="copias" aceita=".json,.pdf,application/json,application/pdf" escolher={(f) => abrirFicheiro(f).then(abriu)}>Abrir uma cópia</EscolherFicheiro>
        </div>
        <button type="button" className="ligacao" onClick={() => { mudar((x) => { Object.assign(x, estadoExemplo()); x.meses[chave] = gerarMes(chave, x.regras); x.meses[chave] = distribuir(x, chave).mes }); ir('programa') }}>Ver com um exemplo</button>
        <small>Tudo fica guardado só neste aparelho.</small>
        <Recado />
      </main>
    )

  return (
    <div className="app">
      <nav aria-label="Principal">
        <div className="marca"><Marca /><span>Saídas ao Campo</span></div>
        {ECRAS.map((x) => (
          <a key={x.v} href={`#${x.v}`} aria-current={ecra === x.v ? 'page' : undefined}><Icone n={x.i} /><span>{x.t}</span></a>
        ))}
        <div className="voltas">
          <BotaoIcone icone="desfazer" rotulo="Desfazer" disabled={!loja.passado.length} onClick={desfazer} />
          <BotaoIcone icone="refazer" rotulo="Refazer" disabled={!loja.futuro.length} onClick={refazer} />
        </div>
      </nav>
      <main key={ecra}>
        {loja.falhaGuardar && <p className="faixa erro" role="alert"><Icone n="aviso" t={20} />O aparelho não deixou guardar a última mudança. Guarda uma cópia já, no separador Cópias.</p>}
        {ecra === 'programa' && <Programa chave={chave} setChave={setChave} ir={ir} />}
        {ecra === 'dirigentes' && <Dirigentes chave={chave} />}
        {ecra === 'semana' && <Semana chave={chave} />}
        {ecra === 'folha' && <AspetoFolha chave={chave} />}
        {ecra === 'copias' && <Copias abriu={abriu} />}
      </main>
      <Recado />
    </div>
  )
}

/** A folha a desenhar-se. As linhas aparecem primeiro e o visto no fim. */
function Marca({ grande }: { grande?: boolean }) {
  return (
    <svg className={`simbolo ${grande ? 'grande' : ''}`} viewBox="0 0 64 64" aria-hidden="true">
      <rect width="64" height="64" rx="14" />
      <path pathLength="1" d="M17 16h30v32H17z" /><path pathLength="1" d="M17 25h30" /><path pathLength="1" d="M28 25v23" /><path pathLength="1" d="M28 33h19" /><path pathLength="1" d="m33 41 3.500 3.500L43 37.500" />
    </svg>
  )
}
