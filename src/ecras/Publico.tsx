import { useState } from 'react'
import { deIso, maiuscula, MESES, novoId, paraIso, semSaidaPor, somarDias } from '../dados/calendario'
import { eInativo, parada } from '../dados/cargos'
import { ausenteEm, dirigeEntre, textoNome } from '../dados/distribuir'
import { mudar, useEstado } from '../dados/loja'
import { PUBLICO } from '../dados/participa'
import type { Estado, Turno } from '../dados/tipos'
import { podePartilharTexto, partilharTexto } from '../folha/exportar'
import { avisar, Botao, BotaoIcone, Campo, dizer, Grupo, Janela } from '../ui/base'
import { EscolherPessoa } from './EscolherPessoa'
import { dataLonga } from './Grupos'

const porData = (a: Turno, b: Turno) => a.data.localeCompare(b.data) || a.de.localeCompare(b.de)
export const textoTurnos = (e: Estado, turnos: Turno[]) => ['*Testemunho público*', ...turnos.map((t) => `\n*${maiuscula(dataLonga(t.data))}*, das ${t.de} às ${t.ate}${t.local ? `, ${t.local}` : ''}\n${t.nomes.map((n) => textoNome(n, e.pessoas)).join(', ') || 'Falta escolher quem vai'}`)].join('\n')

export function Publico() {
  const e = useEstado()
  const hoje = paraIso(new Date())
  const [aberto, setAberto] = useState<string>()
  const [antigos, setAntigos] = useState(false)
  const proximos = e.turnos.filter((t) => t.data >= hoje).sort(porData), passados = e.turnos.filter((t) => t.data < hoje).sort(porData).reverse()
  const criar = () => {
    const u = [...e.turnos].sort(porData).at(-1), id = novoId()
    mudar((x) => { x.turnos.push({ id, data: u && u.data >= hoje ? somarDias(u.data, 7) : somarDias(hoje, 1), de: u?.de ?? '10:00', ate: u?.ate ?? '12:00', local: u?.local ?? '', nomes: [] }) })
    setAberto(id)
  }
  const texto = textoTurnos(e, proximos)
  const linha = (t: Turno) => (
    <li key={t.id}>
      <button type="button" onClick={() => setAberto(t.id)}>
        <span className="numero">{deIso(t.data).getDate()}<small>{MESES[deIso(t.data).getMonth()].slice(0, 3)}</small></span>
        <span><strong>{t.de} às {t.ate}{t.local && `, ${t.local}`}</strong><small className={t.nomes.length ? '' : 'fora'}>{t.nomes.map((n) => textoNome(n, e.pessoas)).join(', ') || 'Falta escolher quem vai'}</small>{t.data >= hoje && semSaidaPor(e, t.data) && <small className="fora">Nesse dia há {semSaidaPor(e, t.data)!.nome}</small>}</span>
      </button>
      {t.data >= hoje && <Botao tipo="leve" icone="repor" aria-label="Repetir na semana seguinte" onClick={() => { mudar((x) => { x.turnos.push({ ...structuredClone(t), id: novoId(), data: somarDias(t.data, 7) }) }); dizer(`Repetido para ${dataLonga(somarDias(t.data, 7))}.`, true) }}>Repetir</Botao>}
    </li>
  )
  return (
    <div className="pagina">
      <header className="cabeca-pagina com-acao"><div><h1>Testemunho público</h1><p>Os turnos com o expositor, com quem vai e onde.</p></div>{proximos.length > 0 && <Botao tipo="forte" icone="mais" onClick={criar}>Juntar</Botao>}</header>
      {proximos.length ? (
        <>
          <ul className="lista">{proximos.map(linha)}</ul>
          <div className="botoes depois">
            {podePartilharTexto() && <Botao icone="enviar" onClick={() => partilharTexto(texto)}>Enviar ao grupo</Botao>}
            <Botao icone="copiar" onClick={() => navigator.clipboard.writeText(texto).then(() => dizer('Turnos copiados.'), () => avisar('Não deu para copiar.'))}>Copiar</Botao>
          </div>
        </>
      ) : (
        <div className="bloco"><h2>Ainda não há turnos marcados</h2><p>Marcas o dia, as horas, o sítio e quem vai. Depois repetes na semana seguinte com um toque.</p><Botao icone="mais" onClick={criar}>Marcar o primeiro</Botao></div>
      )}
      {passados.length > 0 && <>
        <button type="button" className="ligacao" aria-expanded={antigos} onClick={() => setAntigos(!antigos)}>{antigos ? 'Esconder os que já passaram' : `Ver os que já passaram, ${passados.length}`}</button>
        {antigos && <ul className="lista">{passados.slice(0, 60).map(linha)}</ul>}
      </>}
      {aberto && <EditarTurno id={aberto} fechar={() => setAberto(undefined)} />}
    </div>
  )
}

function EditarTurno({ id, fechar }: { id: string; fechar: () => void }) {
  const e = useEstado()
  const [escolher, setEscolher] = useState(false)
  const t = e.turnos.find((x) => x.id === id)
  if (!t) return null
  const alterar = (f: (t: Turno) => void, fusao = '') => mudar((x) => f(x.turnos.find((y) => y.id === id)!), fusao && id + fusao)
  const naoPode = (p: string) => { const s = dirigeEntre(e, p, t.data, t.de, t.ate), x = e.pessoas.find((y) => y.id === p)!; return eInativo(x) ? parada(x)! : ausenteEm(x, t.data) ? 'Ausente neste dia' : s ? `Dirige a saída das ${s.hora}` : '' }
  const locais = [...new Set(e.turnos.map((x) => x.local).filter(Boolean))]
  return (
    <Janela titulo={maiuscula(dataLonga(t.data))} sub={`Das ${t.de} às ${t.ate}`} fechar={fechar} rodape={<Botao tipo="perigo" icone="lixo" onClick={() => { mudar((x) => { x.turnos = x.turnos.filter((y) => y.id !== id) }); dizer('Turno tirado.', true); fechar() }}>Tirar</Botao>}>
      <Campo rotulo="Data"><input type="date" value={t.data} onChange={(ev) => { const v = ev.target.value; if (v) alterar((x) => { x.data = v }, 'data') }} /></Campo>
      <div className="dois">
        <Campo rotulo="Das"><input type="time" value={t.de} onChange={(ev) => { const v = ev.target.value; if (v) alterar((x) => { x.de = v }, 'de') }} /></Campo>
        <Campo rotulo="Às"><input type="time" value={t.ate} onChange={(ev) => { const v = ev.target.value; if (v) alterar((x) => { x.ate = v }, 'ate') }} /></Campo>
      </div>
      <Campo rotulo="Local"><input type="text" list="locais-turno" maxLength={120} value={t.local} placeholder="Por exemplo, junto à estação" onChange={(ev) => alterar((x) => { x.local = ev.target.value }, 'local')} /></Campo>
      <datalist id="locais-turno">{locais.map((l) => <option key={l} value={l} />)}</datalist>
      <Grupo rotulo="Quem vai">
        {t.nomes.map((n, i) => { const p = e.pessoas.find((x) => x.id === n.d); return <div className="linha-nome" key={n.d ?? i}><span>{textoNome(n, e.pessoas)}{p && naoPode(p.id) && <small className="fora">{naoPode(p.id)}</small>}</span><BotaoIcone icone="fechar" rotulo={`Tirar ${textoNome(n, e.pessoas)}`} onClick={() => alterar((x) => { x.nomes.splice(i, 1) })} /></div> })}
        <Botao tipo="leve" icone="mais" onClick={() => setEscolher(true)}>Escolher pessoas</Botao>
      </Grupo>
      {escolher && <EscolherPessoa varias titulo="Quem vai" sub={maiuscula(dataLonga(t.data))} ativas={t.nomes.flatMap((n) => n.d ?? [])} podeCriar={false} primeiro={PUBLICO} fechar={() => setEscolher(false)}
        info={naoPode}
        escolher={(p) => alterar((x) => { x.nomes = x.nomes.some((n) => n.d === p) ? x.nomes.filter((n) => n.d !== p) : [...x.nomes, { d: p }] })} />}
    </Janela>
  )
}
