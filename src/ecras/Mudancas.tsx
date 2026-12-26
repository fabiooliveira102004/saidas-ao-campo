import { useEffect, useState } from 'react'
import { pedir } from '../dados/api'
import { maiuscula, nomeMes, tituloMes } from '../dados/calendario'
import { lerMes } from '../dados/leitores'
import { mudar, useEstado } from '../dados/loja'
import { diferencas, tituloDia } from '../dados/publicar'
import type { Mes } from '../dados/tipos'
import { podePartilharTexto, partilharTexto } from '../folha/exportar'
import { avisar, Botao, dizer, Janela } from '../ui/base'

export function Mudancas({ chave, fechar, publicar }: { chave: string; fechar: () => void; publicar: () => void }) {
  const e = useEstado()
  const l = diferencas(e.meses[chave], e.pessoas)
  const texto = [`*Mudanças no programa de ${nomeMes(chave)}*`, ...l.map((d) => `\n*${tituloDia(d.data)}*\n${d.texto}`)].join('\n')
  return (
    <Janela titulo="O que mudou" sub={`Desde que ${tituloMes(chave)} foi publicado`} fechar={fechar} fim={null} rodape={<><Botao tipo="leve" onClick={fechar}>Fechar</Botao><Botao tipo="forte" icone="publicar" onClick={publicar}>Publicar mudanças</Botao></>}>
      <ul className="diferencas">{l.map((d, i) => <li key={i}><strong>{tituloDia(d.data)}</strong><span>{d.texto}</span></li>)}</ul>
      {!l.length && <p className="nada">Só mudaram pormenores, como uma nota.</p>}
      <div className="botoes">
        {podePartilharTexto() && <Botao icone="enviar" onClick={() => partilharTexto(texto)}>Enviar só as mudanças</Botao>}
        <Botao icone="copiar" onClick={() => navigator.clipboard.writeText(texto).then(() => dizer('Mudanças copiadas.'), () => avisar('Não deu para copiar.'))}>Copiar</Botao>
      </div>
    </Janela>
  )
}

/** O servidor guarda como cada mês estava antes de cada mudança. */
export function VersoesAntigas({ chave, fechar }: { chave: string; fechar: () => void }) {
  const [l, setL] = useState<{ numero: number; guardado: string; dados: unknown }[]>()
  const [erro, setErro] = useState('')
  useEffect(() => { pedir<typeof l & object>('GET', `/antigos/mes/${chave}`).then(setL, (x) => setErro((x as Error).message)) }, [chave])
  const recuperar = (m: Mes) => { mudar((x) => { const agora = x.meses[chave]; x.meses[chave] = { ...m, publicado: agora?.publicado ?? m.publicado, ...(agora?.foram && { foram: agora.foram }) } }); dizer('Versão recuperada.', true); fechar() }
  return (
    <Janela titulo="Versões anteriores" sub={tituloMes(chave)} fechar={fechar}>
      {erro && <p className="nada">{erro}</p>}
      {!l && !erro && <p className="nada">A procurar.</p>}
      {l && !l.length && <p className="nada">Ainda não há versões guardadas deste mês.</p>}
      <ul className="lista">
        {l?.map((v) => {
          const m = lerMes(chave, v.dados), n = m.dias.reduce((k, d) => k + d.saidas.reduce((j, s) => j + s.nomes.filter((x) => x.d || x.t).length, 0), 0), q = new Date(v.guardado)
          return <li key={v.numero}><span className="texto"><strong>{maiuscula(q.toLocaleDateString('pt-PT', { weekday: 'long', day: 'numeric', month: 'long' }))}, {q.toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' })}</strong><small>{m.dias.length} dias, {n} nomes escolhidos</small></span><Botao onClick={() => recuperar(m)}>Recuperar</Botao></li>
        })}
      </ul>
    </Janela>
  )
}

/** Num mês por fazer, se ele já existiu e foi apagado. Pergunta ao servidor uma vez e, se não houver nada ou não houver internet, não mostra nada. */
export function RecuperarMes({ chave }: { chave: string }) {
  const [ha, setHa] = useState(false)
  const [aberto, setAberto] = useState(false)
  useEffect(() => {
    let vale = true
    setHa(false)
    pedir<unknown[]>('GET', `/antigos/mes/${chave}`).then((l) => { if (vale) setHa(l.length > 0) }, () => {})
    return () => { vale = false }
  }, [chave])
  return <>{ha && <button type="button" className="ligacao" onClick={() => setAberto(true)}>Este mês foi apagado. Recuperar como estava</button>}{aberto && <VersoesAntigas chave={chave} fechar={() => setAberto(false)} />}</>
}
