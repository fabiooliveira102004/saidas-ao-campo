import { useMemo, useState } from 'react'
import type { OMeu } from '../dados/api'
import { juntarPalavras, maiuscula, paraIso } from '../dados/calendario'
import type { Cor } from '../dados/cores'
import { corDoGrupo } from '../dados/grupos'
import { dizerGeral, dizerNaVez, dizerVez, doGrupo, geraisPorVir, limpezaDoMeu, nomeDoGrupo, quemLimpa, quemNaGeral, todasAsVezes, vezesDoGrupo } from '../dados/limpeza'
import { vazio } from '../dados/distribuir'
import { dizerManutencao, dizerNaManutencao, manutencoesPorVir, quemNaManutencao, vaiNaManutencao } from '../dados/manutencao'
import { Abre } from '../ui/base'
import { Icone } from '../ui/Icone'

/** No fim do programa de uma reunião. */
export const LimpaNaReuniao = ({ nome, cor, meu }: { nome: string; cor: Cor; meu?: boolean }) => (
  <p className="limpa-reuniao" data-cor={cor}><Icone n="limpeza" t={22} /><span>Limpeza do salão</span><strong>{nome}{meu && <small> o teu grupo</small>}</strong></p>
)

/** Que grupo limpa o salão, para quem não faz o programa. O grupo da pessoa vem primeiro. */
export function VerLimpeza({ meu }: { meu: OMeu }) {
  const x = useMemo(() => limpezaDoMeu(meu), [meu]), hoje = paraIso(new Date()), [todas, setTodas] = useState(false), [fazer, setFazer] = useState(false)
  if (!x) return null
  const vezes = todasAsVezes({ reunioes: [], eventos: x.eventos }, x.l).filter((v) => v.ate >= hoje && (v.sem || !vazio(quemLimpa(x.l, v)))), gerais = geraisPorVir(x.l, hoje), [proxima, ...depois] = x.l.manutencao ? manutencoesPorVir(x, x.l.manutencao, hoje, 3) : []
  if (!vezes.length && !gerais.length && !proxima) return null
  const minhas = vezesDoGrupo(x.l, vezes, x.meu), agora = minhas[0]?.de <= hoje, ver = todas ? vezes : vezes.slice(0, 6)
  return (
    <section className="ver-limpeza">
      <h2>{proxima ? (vezes.length || gerais.length ? 'Limpeza e manutenção' : 'Manutenção do salão') : 'Limpeza do salão'}</h2>
      {x.meu && minhas.length > 0 && (
        <p className="a-minha-vez" data-cor={corDoGrupo(x, x.meu)}><Icone n="limpeza" t={26} /><span><strong>{agora && x.l.como !== 'reuniao' ? `${x.l.como === 'mes' ? 'Este mês' : 'Esta semana'} limpa o teu grupo` : `O teu grupo limpa ${dizerNaVez(minhas[0], x.l.como)}`}</strong>
          {minhas.length > 1 && <small>E outra vez {juntarPalavras(minhas.slice(1, 3).map((v) => dizerNaVez(v, x.l.como)))}</small>}</span></p>
      )}
      {proxima && <p className="linha-geral"><Icone n="manutencao" t={22} /><span><strong>Manutenção do salão</strong><small>{[dizerManutencao(proxima), quemNaManutencao(x, proxima), proxima.nota].filter(Boolean).join('. ')}</small>{depois.length > 0 && <small>Depois é {juntarPalavras(depois.map(dizerNaManutencao))}</small>}</span>{vaiNaManutencao(proxima, x.meu) && <em>Vais tu também</em>}</p>}
      {gerais.map((g) => <p key={g.id} className="linha-geral"><Icone n="semana" t={22} /><span><strong>Limpeza geral, {quemNaGeral(x, g).toLocaleLowerCase('pt') === 'todos os grupos' ? 'todos os grupos' : quemNaGeral(x, g)}</strong><small>{[dizerGeral(g), g.nota].filter(Boolean).join('. ')}</small></span>{doGrupo(g, x.meu) && <em>Vais tu também</em>}</p>)}
      {vezes.length > 0 && <ul className="vezes">
        {ver.map((v) => { const n = quemLimpa(x.l, v); return v.sem ? <li key={v.chave} className="sem"><span>{maiuscula(dizerVez(v, x.l.como))}</span><small>{v.sem}</small></li> : <li key={v.chave} data-cor={corDoGrupo(x, n.d ?? '')} className={n.d && n.d === x.meu ? 'meu' : ''}><span>{maiuscula(dizerVez(v, x.l.como))}</span><strong><i className="pinta" />{nomeDoGrupo(x, n)}</strong></li> })}
      </ul>}
      <div className="botoes-leves">
        {vezes.length > 6 && <button type="button" className="ligacao" onClick={() => setTodas(!todas)}>{todas ? 'Ver menos' : `Ver mais ${vezes.length - 6}`}</button>}
        {x.l.fazer.length > 0 && <button type="button" className="ligacao" aria-expanded={fazer} onClick={() => setFazer(!fazer)}>{fazer ? 'Esconder o que há para fazer' : 'O que há para fazer'}</button>}
      </div>
      <Abre aberto={fazer}><ul className="o-que-fazer">{x.l.fazer.map((t, i) => <li key={i}><Icone n="certo" t={18} />{t}</li>)}</ul></Abre>
    </section>
  )
}
