import { useLayoutEffect, useMemo, useRef } from 'react'
import { deIso, DIAS, inicioSemana, maiuscula, numeroDia } from '../dados/calendario'
import { textoNome, vazio } from '../dados/distribuir'
import { comPrevia, mesmoLugar, outrasVezes, type Lugar, type Previa } from '../dados/previa'
import type { ConfigFolha, Dia, Mes, Pessoa } from '../dados/tipos'
import { tomDaSaida } from '../folha/compor'
import { deOndeVem, parado, SUAVE, type Sitio } from '../ui/movimento'

interface Linha { k: string; d: Dia; l?: Lugar; hora: string; txt: string; vazia?: boolean; quem?: string; local: string; /** Primeira linha desse dia. */ abre: boolean; semana: boolean }

/**
 * O mês em poucas linhas, para ficar à vista enquanto se escolhe quem dirige. É para o telemóvel e para o tablet ao alto, onde
 * a folha não cabe ao lado. Quando os dois lugares de uma troca estão longe um do outro, saltam-se as linhas do meio.
 */
export function ProgramaCurto({ mes, pessoas, cfg, aqui, previa }: { mes: Mes; pessoas: Pessoa[]; cfg: ConfigFolha; aqui: Lugar; previa?: Previa }) {
  const ref = useRef<HTMLUListElement>(null), rolo = useRef(0), antes = useRef<{ topos: Map<string, number>; nomes: Map<string, Sitio> }>(undefined)
  const { todas, marcadas } = useMemo(() => {
    const m = comPrevia(mes, previa), todas: Linha[] = []
    let dia = '', semana = ''
    for (const d of m.dias) {
      const novo = (hora: string, resto: Partial<Linha> & { k: string }) => {
        const s = inicioSemana(d.data)
        todas.push({ d, hora, txt: '', local: '', ...resto, abre: d.data !== dia, semana: s !== semana && !!semana })
        dia = d.data; semana = s
      }
      if (d.anulado) novo('', { k: d.id, txt: ['Sem saída', d.anulado.motivo].filter(Boolean).join(', ') })
      else for (const s of d.saidas) s.nomes.forEach((n, indice) => novo(s.hora, { k: `${s.id}-${indice}`, l: { diaId: d.id, saidaId: s.id, indice }, txt: vazio(n) ? 'Por atribuir' : textoNome(n, pessoas), vazia: vazio(n), quem: n.d, local: d.locais[indice] ?? '' }))
    }
    const quem = previa ? [previa.nome.d, previa.volta?.d] : [todas.find((x) => mesmoLugar(x.l, aqui))?.quem]
    return { todas, marcadas: quem.flatMap((q) => outrasVezes(m, q, [aqui, previa?.la])) }
  }, [mes, pessoas, previa, aqui])
  const la = previa?.la, a = todas.findIndex((x) => mesmoLugar(x.l, aqui)), b = la ? todas.findIndex((x) => mesmoLugar(x.l, la)) : a
  const longe = Math.abs(a - b) > 4
  const linhas = longe ? todas.filter((x, i) => Math.min(Math.abs(i - a), Math.abs(i - b)) <= 1 || marcadas.some((v) => mesmoLugar(v, x.l))) : todas

  useLayoutEffect(() => {
    const el = ref.current!, filhos = [...el.children] as HTMLElement[], era = antes.current, rolava = rolo.current
    const meus = filhos.filter((f) => f.classList.contains('aqui') || f.classList.contains('la'))
    if (meus.length) el.scrollTop = (meus[0].offsetTop + meus.at(-1)!.offsetTop + meus.at(-1)!.offsetHeight - el.clientHeight) / 2
    rolo.current = el.scrollTop
    const topos = new Map(filhos.map((f) => [f.dataset.k!, f.offsetTop])), nomes = new Map(linhas.map((x) => [x.k, { txt: x.txt, x: 0, y: topos.get(x.k)! }]))
    antes.current = { topos, nomes }
    if (!era || parado()) return
    // Os nomes vão com a linha onde estão, e por isso só se conta o que andaram de uma linha para a outra.
    const doOutro = deOndeVem(era.nomes, new Map([...nomes].map(([k, v]) => [k, { ...v, y: era.nomes.get(k)?.y ?? v.y }])))
    for (const f of filhos) {
      const k = f.dataset.k!, y = era.topos.has(k) ? era.topos.get(k)! - rolava - (topos.get(k)! - rolo.current) : undefined
      if (y === undefined) f.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300 })
      else if (Math.abs(y) > 1) f.animate([{ transform: `translateY(${y}px)` }, { transform: 'none' }], { duration: 420, easing: SUAVE })
      const de = doOutro.get(k)
      if (de) f.querySelector('b')!.animate([{ transform: `translateY(${de.y}px)`, opacity: 1 }, { transform: 'none', opacity: 1 }], { duration: 520, easing: SUAVE })
    }
  }, [linhas.map((x) => x.k + x.txt).join(), a, b]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <ul ref={ref} className="programa-curto" aria-label="O programa deste mês" tabIndex={0} onScroll={(ev) => { rolo.current = ev.currentTarget.scrollTop }}>
      {linhas.map((x, i) => {
        const tom = x.hora ? tomDaSaida(cfg, x.hora, x.d.locais) : undefined, e = mesmoLugar(x.l, aqui) ? 'aqui' : mesmoLugar(x.l, la) ? 'la' : marcadas.some((v) => mesmoLugar(v, x.l)) ? 'outra' : ''
        const salto = longe && i > 0 && todas.indexOf(x) - todas.indexOf(linhas[i - 1]) > 1
        return (
          <li key={x.k} data-k={x.k} className={`${e} ${x.semana && !salto ? 'semana-nova' : ''} ${salto ? 'salto' : ''} ${previa && e && e !== 'outra' ? 'previsto' : ''} ${x.vazia ? 'vazia' : ''}`}>
            <span className="qual">{x.abre || salto ? <><strong>{numeroDia(x.d.data)}</strong> {maiuscula(DIAS[deIso(x.d.data).getDay()]).slice(0, 3)}</> : null}</span>
            {x.hora ? <time style={tom && { background: tom.forte, color: tom.letra }}>{x.hora}</time> : <span />}
            <b key={x.txt}>{x.txt}</b><small>{x.local}</small>
          </li>
        )
      })}
    </ul>
  )
}
