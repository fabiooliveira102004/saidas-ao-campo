import { paraWhatsApp } from '../dados/telefone'
import { quandoReune } from '../dados/reunioes'
import { recadosDaReuniao, textoDaReuniao, type Recado } from '../dados/recados'
import { useEstado } from '../dados/loja'
import type { Encontro } from '../dados/tipos'
import { partilharTexto, podePartilharTexto } from '../folha/exportar'
import { avisar, Botao, dizer, Janela } from '../ui/base'
import { Icone } from '../ui/Icone'
import { DIZ } from './ProgramaReuniao'

export const copiar = async (t: string, aviso: string) => { try { await navigator.clipboard.writeText(t); dizer(aviso) } catch { avisar('Não deu para copiar. Experimenta outra vez.') } }

/** Abre a conversa da pessoa com o recado escrito. Sem telefone na ficha, copia-o. */
export function Avisar({ r }: { r: Recado }) {
  return r.telefone
    ? <a className="botao" href={paraWhatsApp(r.telefone, r.texto)} target="_blank" rel="noopener noreferrer" aria-label={`Avisar ${r.nome} pelo WhatsApp`}><Icone n="mensagem" t={20} />Avisar</a>
    : <Botao icone="copiar" aria-label={`Copiar o recado para ${r.nome}`} onClick={() => void copiar(r.texto, `Recado para ${r.nome} copiado.`)}>Copiar recado</Botao>
}

export function AvisarReuniao({ x, sub, link, fechar }: { x: Encontro; sub: string; link?: string; fechar: () => void }) {
  const e = useEstado(), l = recadosDaReuniao(e, x, link), q = x.publicado ?? quandoReune(e, x.semana, x.tipo)!, texto = textoDaReuniao(e, x, q)
  return (
    <Janela titulo="Enviar" sub={sub} fechar={fechar}>
      <section className="avisar">
        <h3>Programa para o grupo</h3>
        <p className="nada">A reunião inteira escrita, para colar no WhatsApp.</p>
        <div className="botoes">{podePartilharTexto() && <Botao icone="enviar" onClick={() => partilharTexto(texto).catch(() => avisar('Não deu para abrir a partilha. Copia o texto.'))}>Enviar</Botao>}<Botao icone="copiar" onClick={() => void copiar(texto, 'Programa copiado.')}>Copiar</Botao></div>
      </section>
      <section className="avisar">
        <h3>Recado para cada pessoa</h3>
        <p className="nada">Só com o que é dela. Quem ainda não respondeu está em cima.</p>
        <ul className="recados">{l.map((r) => <li key={r.id}><span><strong>{r.nome}</strong><small>{r.partes.join(', ')}</small><small className={`resposta ${r.resposta}`}><Icone n={DIZ[r.resposta].i} t={16} />{DIZ[r.resposta].t}</small></span><Avisar r={r} /></li>)}</ul>
      </section>
    </Janela>
  )
}
