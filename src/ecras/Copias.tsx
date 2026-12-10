import { useState } from 'react'
import { deIso, MESES, paraIso, tituloMes } from '../dados/calendario'
import { estadoVazio, lerEstado } from '../dados/inicial'
import { estadoAtual, mudar, useEstado } from '../dados/loja'
import { guardar } from '../folha/exportar'
import { Botao, dizer, EscolherFicheiro } from '../ui/base'

const simples = (t: string) => t.trim().toLocaleLowerCase('pt')

/** Abre uma cópia completa ou um PDF feito pela app. Devolve o mês a mostrar. */
export async function abrirFicheiro(f: File): Promise<string | undefined> {
  try {
    const bytes = new Uint8Array(await f.arrayBuffer())
    if (bytes[0] === 0x25 && bytes[1] === 0x50) {
      const { lerPdf } = await import('../folha/pdf')
      const lido = await lerPdf(bytes)
      if (!lido) { dizer('Este PDF não foi feito por esta app, por isso não dá para editar.'); return }
      const primeira = !estadoAtual().regras.length && !Object.keys(estadoAtual().meses).length
      mudar((x) => {
        if (primeira) x.folha = lido.folha
        for (const d of lido.mes.dias) for (const s of d.saidas) s.nomes = s.nomes.map((n) => { const q = n.t && x.dirigentes.find((y) => simples(y.nome) === simples(n.t!)); return q ? { d: q.id } : n })
        x.meses[lido.mes.chave] = lido.mes
      })
      dizer(`${tituloMes(lido.mes.chave)} aberto do PDF.`, true)
      return lido.mes.chave
    }
    const novo = lerEstado(JSON.parse(new TextDecoder().decode(bytes)))
    mudar((x) => { Object.assign(x, novo) })
    dizer('Cópia aberta.', true)
    return Object.keys(novo.meses).sort().at(-1)
  } catch (x) {
    console.error(x)
    dizer('Não deu para abrir este ficheiro. Escolhe uma cópia ou um PDF feito por esta app.')
  }
}

export function guardarCopia() {
  const hoje = paraIso(new Date())
  mudar((x) => { x.ultimaCopia = hoje })
  guardar(new Blob([JSON.stringify(estadoAtual())], { type: 'application/json' }), `Saídas ao campo, cópia de ${hoje}.saidas.json`)
  dizer('Cópia guardada nas transferências.')
}

export function Copias({ abriu }: { abriu: (chave?: string) => void }) {
  const e = useEstado()
  const [certeza, setCerteza] = useState(false)
  const u = e.ultimaCopia ? deIso(e.ultimaCopia) : undefined
  const meses = Object.keys(e.meses).sort().reverse()
  return (
    <div className="pagina estreita">
      <header className="cabeca-pagina"><h1>Cópias</h1><p>Os nomes ficam só neste aparelho. Não há contas nem nada vai para a internet. Por isso convém guardar uma cópia de vez em quando.</p></header>
      <section className="bloco">
        <h2>Guardar</h2>
        <p>{u ? `A última cópia é de ${u.getDate()} de ${MESES[u.getMonth()]} de ${u.getFullYear()}.` : 'Ainda não guardaste nenhuma cópia.'} Leva tudo, com dirigentes, ausências, meses e o aspeto da folha.</p>
        <Botao tipo="forte" icone="guardar" onClick={guardarCopia}>Guardar uma cópia</Botao>
      </section>
      <section className="bloco">
        <h2>Abrir</h2>
        <p>Abre uma cópia para passar tudo para outro aparelho. Se abrires um PDF feito por esta app, entra só esse mês.</p>
        <EscolherFicheiro icone="copias" aceita=".json,.pdf,application/json,application/pdf" escolher={(f) => abrirFicheiro(f).then(abriu)}>Abrir cópia ou PDF</EscolherFicheiro>
      </section>
      {meses.length > 0 && (
        <section className="bloco">
          <h2>Meses guardados</h2>
          <div className="atalhos">{meses.map((m) => <button type="button" key={m} onClick={() => abriu(m)}>{tituloMes(m)}</button>)}</div>
        </section>
      )}
      <section className="bloco">
        <h2>Recomeçar</h2>
        {certeza ? (
          <><p>Isto apaga os dirigentes e todos os meses deste aparelho. Guarda uma cópia antes, se quiseres voltar atrás.</p>
            <div className="botoes"><Botao tipo="perigo" icone="lixo" onClick={() => { mudar((x) => { Object.assign(x, estadoVazio()); delete x.ultimaCopia }); setCerteza(false); dizer('Está tudo limpo.', true); abriu() }}>Apagar tudo</Botao><Botao onClick={() => setCerteza(false)}>Cancelar</Botao></div></>
        ) : (
          <><p>Limpa a app e volta ao início.</p><Botao onClick={() => setCerteza(true)}>Recomeçar do zero</Botao></>
        )}
      </section>
    </div>
  )
}
