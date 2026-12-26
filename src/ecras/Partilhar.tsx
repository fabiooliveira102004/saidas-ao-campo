import { useEffect, useMemo, useState } from 'react'
import { tituloMes } from '../dados/calendario'
import { verificar } from '../dados/distribuir'
import { useEstado } from '../dados/loja'
import { paraWhatsApp } from '../dados/telefone'
import { excelDoMes, guardar, imagemDoMes, mapasDoMes, mensagens, pdfDoMes, podePartilhar, textoGrupo } from '../folha/exportar'
import { avisar, Botao, dizer, Interruptor, Janela } from '../ui/base'
import { Icone } from '../ui/Icone'

async function copiar(t: string, aviso: string) {
  try { await navigator.clipboard.writeText(t); dizer(aviso) } catch { avisar('Não deu para copiar. Experimenta outra vez.') }
}
async function enviar(d: ShareData) {
  try { await navigator.share(d) } catch (x) { if ((x as Error).name !== 'AbortError') avisar('Não deu para abrir a partilha. Guarda o ficheiro e envia-o à mão.') }
}

export function Partilhar({ chave, fechar }: { chave: string; fechar: () => void }) {
  const e = useEstado()
  const [pdf, setPdf] = useState<File>()
  const [imagem, setImagem] = useState<File>()
  const [falha, setFalha] = useState(false)
  const [comMapas, setComMapas] = useState(false)
  // Os ficheiros ficam prontos antes do toque. O iPhone só deixa partilhar logo a seguir a um toque.
  useEffect(() => {
    let vivo = true
    pdfDoMes(e, chave).then((f) => vivo && setPdf(f)).catch((x) => { console.error(x); if (vivo) setFalha(true) })
    imagemDoMes(e, chave).then((f) => vivo && setImagem(f)).catch((x) => { console.error(x); if (vivo) setFalha(true) })
    return () => { vivo = false }
  }, [e, chave])
  const faltam = verificar(e, chave).filter((a) => a.nivel === 'falta').length
  const lista = useMemo(() => mensagens(e, chave), [e, chave])
  const partilha = typeof navigator.share === 'function'

  const abrir = (f: File) => {
    const url = URL.createObjectURL(f)
    if (!window.open(url, '_blank')) guardar(f)
    setTimeout(() => URL.revokeObjectURL(url), 120000)
  }

  return (
    <Janela titulo="Partilhar" sub={tituloMes(chave)} fechar={fechar} larga>
      {faltam > 0 && <p className="faixa falta"><Icone n="aviso" t={20} />{faltam === 1 ? 'Ainda falta um dirigente.' : `Ainda faltam ${faltam} dirigentes.`} Podes partilhar na mesma.</p>}
      {falha && <p className="faixa erro" role="alert"><Icone n="aviso" t={20} />Não foi possível criar o ficheiro. Fecha esta janela e tenta outra vez.</p>}
      <section className="saida-pdf">
        <div>
          <h3>Folha em PDF</h3>
          <p>Pronta a imprimir. Se abrires este PDF aqui na app, noutro aparelho, o mês volta a ser editável.</p>
        </div>
        <div className="botoes">
          {pdf && podePartilhar(pdf) && <Botao tipo="forte" icone="enviar" onClick={() => enviar({ files: [pdf] })}>Enviar</Botao>}
          <Botao tipo={pdf && podePartilhar(pdf) ? 'normal' : 'forte'} icone="guardar" disabled={!pdf} onClick={() => pdf && guardar(pdf)}>{pdf || falha ? 'Guardar' : 'A preparar'}</Botao>
          <Botao icone="imprimir" disabled={!pdf} onClick={() => pdf && abrir(pdf)}>Imprimir</Botao>
        </div>
      </section>
      <section>
        <div>
          <h3>Imagem</h3>
          <p>Vê-se logo na conversa, sem ser preciso abrir.</p>
        </div>
        <div className="botoes">
          {imagem && podePartilhar(imagem) && <Botao icone="enviar" onClick={() => enviar({ files: [imagem] })}>Enviar</Botao>}
          <Botao icone="imagem" disabled={!imagem} onClick={() => imagem && guardar(imagem)}>Guardar</Botao>
        </div>
      </section>
      <section>
        <div>
          <h3>Texto para o grupo</h3>
          <p>O mês inteiro escrito, para colar no WhatsApp.</p>
          {mapasDoMes(e, chave).length > 0 && <Interruptor rotulo="Juntar os links do mapa" ajuda="Se alguma das casas for de uma família, pergunta-lhe primeiro." valor={comMapas} mudar={setComMapas} />}
        </div>
        <div className="botoes">
          {partilha && <Botao icone="enviar" onClick={() => enviar({ text: textoGrupo(e, chave, comMapas) })}>Enviar</Botao>}
          <Botao icone="copiar" onClick={() => copiar(textoGrupo(e, chave, comMapas), 'Texto do mês copiado.')}>Copiar</Botao>
        </div>
      </section>
      <section>
        <div>
          <h3>Excel</h3>
          <p>A mesma tabela num ficheiro que se pode continuar a mexer.</p>
        </div>
        <div className="botoes"><Botao icone="guardar" onClick={() => excelDoMes(e, chave).then(guardar, () => avisar('Não deu para criar o ficheiro.'))}>Guardar</Botao></div>
      </section>
      {lista.length > 0 && (
        <section className="por-dirigente">
          <div>
            <h3>Recado para cada dirigente</h3>
            <p>Só com os dias de cada um, para ninguém se esquecer. Com o telefone na ficha, abre logo a conversa dessa pessoa.</p>
          </div>
          <ul>
            {lista.map((m) => (
              <li key={m.id}>
                <span><strong>{m.nome}</strong> {m.vezes === 1 ? '1 saída' : `${m.vezes} saídas`}{m.resposta && `, ${m.resposta}`}</span>
                {m.telefone ? <a className="botao leve" href={paraWhatsApp(m.telefone, m.texto)} target="_blank" rel="noreferrer" aria-label={`Enviar a ${m.nome} no WhatsApp`}><Icone n="mensagem" t={20} /><span>WhatsApp</span></a> : partilha && <Botao tipo="leve" icone="enviar" aria-label={`Enviar a ${m.nome}`} onClick={() => enviar({ text: m.texto })} />}
                <Botao tipo="leve" icone="copiar" aria-label={`Copiar o recado de ${m.nome}`} onClick={() => copiar(m.texto, `Recado de ${m.nome} copiado.`)} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </Janela>
  )
}
