import { useState } from 'react'
import { deIso, juntarPalavras, MESES, paraIso, somarMeses, tituloMes } from '../dados/calendario'
import { mudar, useEstado } from '../dados/loja'
import { reconhecer, repetidos, simples } from '../dados/nomes'
import { entra, SAIDAS } from '../dados/participa'
import { novaPessoa } from '../dados/pessoas'
import { situacao } from '../dados/publicar'
import { lerPaginas, ligarNomes, lerPrograma, textoDoPdf, type Lido } from '../folha/lerAntigo'
import { usePode } from '../rotas'
import { Botao, dizer, Janela } from '../ui/base'
import { Icone } from '../ui/Icone'
import { useRef } from 'react'
import { abrirFicheiro } from './Copias'

const CRIAR = '+', DEIXAR = '', IGUAL = '='

export function Meses({ abrir }: { abrir: (chave: string) => void }) {
  const e = useEstado()
  const [lidos, setLidos] = useState<Lido[]>()
  const [aLer, setALer] = useState(false)
  const [falhas, setFalhas] = useState<string[]>([])
  const [largar, setLargar] = useState(false)
  const entrada = useRef<HTMLInputElement>(null)
  const meses = Object.values(e.meses).sort((a, b) => b.chave.localeCompare(a.chave))

  const trazer = async (ficheiros: File[]) => {
    if (!ficheiros.length) return
    setALer(true); setFalhas([])
    const bons: Lido[] = [], maus: string[] = []
    for (const f of ficheiros) {
      try {
        const bytes = new Uint8Array(await f.arrayBuffer())
        if (bytes[0] === 0x25) {
          const { lerPdf } = await import('../folha/pdf')
          if (await lerPdf(bytes.slice()).catch(() => undefined)) { const k = await abrirFicheiro(f); if (k && ficheiros.length === 1) { abrir(k); return } continue }
          const l = lerPaginas(await textoDoPdf(bytes))
          l.length ? bons.push(...l) : maus.push(f.name)
        } else if (bytes[0] === 0x50 && bytes[1] === 0x4b) {
          const { lerLivro } = await import('../folha/excel')
          const folhas = (await lerLivro(bytes)).flatMap((x) => lerPrograma(x.pedacos) ?? [])
          folhas.length ? bons.push(...folhas) : maus.push(f.name)
        } else maus.push(f.name)
      } catch (x) { console.error(x); maus.push(f.name) }
    }
    setALer(false)
    setFalhas(maus)
    if (bons.length) setLidos([...new Map(bons.map((l) => [l.mes.chave, l])).values()].sort((a, b) => a.mes.chave.localeCompare(b.mes.chave)))
  }

  return (
    <div className="pagina">
      <header className="cabeca-pagina"><h1>Programas antigos</h1><p>Quanto mais meses aqui estiverem, mais justa fica a distribuição. A app conta as saídas do último ano, para todos irem mais ou menos as mesmas vezes, e aprende com elas em que dias cada um costuma ir.</p></header>
      <div className={`largar ${largar ? 'por-cima' : ''}`} onDragOver={(ev) => { ev.preventDefault(); setLargar(true) }} onDragLeave={() => setLargar(false)} onDrop={(ev) => { ev.preventDefault(); setLargar(false); void trazer([...ev.dataTransfer.files]) }}>
        <div><h2>Trazer programas antigos</h2><p>Escolhe os PDFs ou os ficheiros do Excel que já tens. Podem ser vários de uma vez.</p></div>
        <Botao tipo="forte" icone="copias" disabled={aLer} onClick={() => entrada.current?.click()}>{aLer ? 'A ler' : 'Escolher ficheiros'}</Botao>
        <input ref={entrada} type="file" hidden multiple accept=".pdf,.xlsx,application/pdf,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={(ev) => { const f = [...(ev.target.files ?? [])]; ev.target.value = ''; void trazer(f) }} />
      </div>
      {falhas.length > 0 && <p className="faixa erro" role="alert"><Icone n="aviso" t={20} /><span>Não consegui ler {falhas.join(', ')}. Tem de ser o PDF original ou um ficheiro .xlsx, e não uma fotografia.</span></p>}
      {meses.length ? (
        <ul className="lista">
          {meses.map((m) => {
            const n = m.dias.filter((d) => !d.anulado).reduce((k, d) => k + d.saidas.reduce((j, s) => j + s.nomes.length, 0), 0), s = situacao(m), q = m.publicado && deIso(m.publicado.quando.slice(0, 10))
            return (
              <li key={m.chave}><button type="button" onClick={() => abrir(m.chave)}>
                <span><strong>{tituloMes(m.chave)}</strong><small>{n === 1 ? '1 saída' : `${n} saídas`} em {m.dias.length === 1 ? '1 dia' : `${m.dias.length} dias`}</small></span>
                <small>{s === 'rascunho' ? 'Por publicar' : `${s === 'mudado' ? 'Mudado depois de publicado' : 'Publicado'} a ${q!.getDate()} de ${MESES[q!.getMonth()]}`}</small><Icone n="direita" t={18} />
              </button></li>
            )
          })}
        </ul>
      ) : <p className="nada grande">Ainda não há nenhum mês guardado.</p>}
      {lidos && <Confirmar lidos={lidos} fechar={() => setLidos(undefined)} feito={(k) => { setLidos(undefined); abrir(k) }} />}
    </div>
  )
}

/** Mostra os nomes que a app leu e a quem os liga, antes de guardar seja o que for. */
function Confirmar({ lidos, fechar, feito }: { lidos: Lido[]; fechar: () => void; feito: (chave: string) => void }) {
  const e = useEstado()
  const podeCriar = usePode('pessoas')
  const nomes = [...new Set(lidos.flatMap((l) => l.nomes))].sort((a, b) => a.localeCompare(b, 'pt'))
  const [mapa, setMapa] = useState<Record<string, string>>(() => {
    const ja = Object.fromEntries(nomes.map((n) => [n, reconhecer(n, e.pessoas) ?? reconhecer(n, e.pessoas.filter((p) => entra(p, SAIDAS)))])), iguais = podeCriar ? repetidos(nomes.filter((n) => !ja[n])) : {}
    return Object.fromEntries(nomes.map((n) => [n, ja[n] ?? (iguais[n] ? IGUAL + iguais[n] : podeCriar ? CRIAR : DEIXAR)]))
  })
  // O que a app adivinhou fica em cima, para se confirmar de uma vez. Não muda de sítio enquanto se escolhe.
  const [adivinhados] = useState(() => nomes.filter((n) => mapa[n].startsWith(IGUAL) || (mapa[n] !== CRIAR && mapa[n] !== DEIXAR && simples(e.pessoas.find((p) => p.id === mapa[n])!.nome) !== simples(n))))
  const novos = nomes.filter((n) => mapa[n] === CRIAR), jaHa = lidos.filter((l) => e.meses[l.mes.chave]?.dias.length)
  const duvidas = lidos.flatMap((l) => l.duvidas.map((d) => `${tituloMes(l.mes.chave)}. ${d}`))
  // Quem dirigiu há pouco tempo tem de entrar na escolha, senão a app nunca mais o propunha.
  const ha3 = somarMeses(paraIso(new Date()).slice(0, 7), -3), agora = new Set(lidos.filter((l) => l.mes.chave >= ha3).flatMap((l) => l.mes.dias.flatMap((d) => d.saidas.flatMap((s) => s.nomes.map((n) => n.t && mapa[n.t])))))
  const entram = e.pessoas.filter((p) => agora.has(p.id) && !entra(p, SAIDAS))
  const guardar = () => {
    mudar((x) => {
      const ids: Record<string, string> = {}
      for (const n of nomes) {
        if (mapa[n] === CRIAR) { const p = novaPessoa(n); x.pessoas.push(p); ids[n] = p.id } else if (mapa[n] && !mapa[n].startsWith(IGUAL)) ids[n] = mapa[n]
      }
      for (const n of nomes) if (mapa[n].startsWith(IGUAL)) { const outro = ids[mapa[n].slice(1)]; if (outro) ids[n] = outro }
      for (const p of x.pessoas) if (entram.some((y) => y.id === p.id)) p.entra.push(SAIDAS)
      for (const l of lidos) {
        const m = ligarNomes(l.mes, ids)
        // Um programa que já foi entregue entra como publicado.
        x.meses[m.chave] = { ...m, publicado: { quando: `${m.chave}-01T09:00:00.000Z`, dias: structuredClone(m.dias) } }
      }
    })
    dizer(lidos.length === 1 ? `${tituloMes(lidos[0].mes.chave)} guardado.` : `${lidos.length} meses guardados.`, true)
    feito(lidos.at(-1)!.mes.chave)
  }
  // Se o nome a que outro está ligado deixa de se criar, esse volta a ser uma pessoa própria.
  const escolher = (n: string, v: string) => setMapa(Object.fromEntries(nomes.map((x) => [x, x === n ? v : mapa[x] === IGUAL + n && v !== CRIAR ? (v.startsWith(IGUAL) || !v ? CRIAR : v) : mapa[x]])))
  const linha = (n: string) => (
    <li key={n}><span>{n}</span>
      <select value={mapa[n]} aria-label={`Quem é ${n}`} onChange={(ev) => escolher(n, ev.target.value)}>
        {podeCriar && <option value={CRIAR}>Criar pessoa</option>}
        <option value={DEIXAR}>Deixar só o texto</option>
        {e.pessoas.length > 0 && <optgroup label="Já na lista">{[...e.pessoas].sort((a, b) => a.nome.localeCompare(b.nome, 'pt')).map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}</optgroup>}
        {novos.some((x) => x !== n) && <optgroup label="A mesma pessoa que">{novos.filter((x) => x !== n).map((x) => <option key={x} value={IGUAL + x}>{x}</option>)}</optgroup>}
      </select>
    </li>
  )
  const resto = nomes.filter((n) => !adivinhados.includes(n))
  return (
    <Janela titulo={lidos.length === 1 ? tituloMes(lidos[0].mes.chave) : `${lidos.length} meses lidos`} sub={`${lidos.reduce((n, l) => n + l.mes.dias.length, 0)} dias e ${nomes.length} nomes`} fechar={fechar} fim={null}
      rodape={<><Botao tipo="leve" onClick={fechar}>Cancelar</Botao><Botao tipo="forte" onClick={guardar}>Guardar</Botao></>}>
      {jaHa.length > 0 && <p className="faixa falta"><Icone n="aviso" t={20} />{jaHa.map((l) => tituloMes(l.mes.chave)).join(' e ')} já cá {jaHa.length === 1 ? 'está e vai ser trocado' : 'estão e vão ser trocados'} por este.</p>}
      {entram.length > 0 && <p className="nada">{juntarPalavras(entram.map((p) => p.nome))} {entram.length === 1 ? 'passa' : 'passam'} a entrar nas saídas ao campo, porque {entram.length === 1 ? 'dirigiu' : 'dirigiram'} há pouco tempo.</p>}
      {duvidas.map((d) => <p className="faixa falta" key={d}><Icone n="aviso" t={20} />{d}</p>)}
      {adivinhados.length > 0 && <>
        <h3>Parecem a mesma pessoa</h3>
        <p className="nada">Estão escritos de outra maneira. Confirma, para ninguém ficar repetido.</p>
        <ul className="ligar-nomes">{adivinhados.map(linha)}</ul>
        {resto.length > 0 && <h3>Os outros nomes</h3>}
      </>}
      {novos.length > 0 && <p className="nada">{novos.length === 1 ? 'Vai ser criada 1 pessoa' : `Vão ser criadas ${novos.length} pessoas`}. Os cargos escolhem-se depois, em Pessoas.</p>}
      {resto.length > 0 && <ul className="ligar-nomes">{resto.map(linha)}</ul>}
    </Janela>
  )
}
