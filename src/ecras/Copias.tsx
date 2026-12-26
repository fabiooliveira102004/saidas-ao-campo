import { useState } from 'react'
import { deIso, MESES, paraIso, tituloMes } from '../dados/calendario'
import { estadoVazio, lerEstado } from '../dados/inicial'
import { estadoAtual, mudar, useEstado } from '../dados/loja'
import { ANTES, nuvemAtual, podeTudo, useNuvem } from '../dados/nuvem'
import { abrirCopia } from '../dados/pessoas'
import { guardar } from '../folha/exportar'
import { avisar, Botao, dizer, EscolherFicheiro } from '../ui/base'

const simples = (t: string) => t.trim().toLocaleLowerCase('pt')

/** Abre uma cópia completa ou um PDF feito pela app. Devolve o mês a mostrar. */
export async function abrirFicheiro(f: File): Promise<string | undefined> {
  try {
    const bytes = new Uint8Array(await f.arrayBuffer())
    if (bytes[0] === 0x25 && bytes[1] === 0x50) {
      const { lerPdf } = await import('../folha/pdf')
      const lido = await lerPdf(bytes)
      if (!lido) { avisar('Este PDF não foi feito por esta app. Para trazer programas antigos vai a Programas antigos.'); return }
      const primeira = !estadoAtual().regras.length && !Object.keys(estadoAtual().meses).length
      mudar((x) => {
        if (primeira) x.folha = lido.folha
        for (const d of lido.mes.dias) for (const s of d.saidas) s.nomes = s.nomes.map((n) => { const q = n.t && x.pessoas.find((y) => simples(y.nome) === simples(n.t!)); return q ? { d: q.id } : n })
        const { publicado: tinha, foram } = x.meses[lido.mes.chave] ?? {}
        x.meses[lido.mes.chave] = { chave: lido.mes.chave, dias: lido.mes.dias, ...(foram && { foram }), ...(tinha && { publicado: tinha }) }
      })
      dizer(`${tituloMes(lido.mes.chave)} aberto do PDF.`, true)
      return lido.mes.chave
    }
    if (!podeTudo()) { avisar('Uma cópia troca tudo. Só a pode abrir quem tem todos os acessos.'); return }
    const novo = lerEstado(JSON.parse(new TextDecoder().decode(bytes)))
    const n = nuvemAtual()
    mudar((x) => abrirCopia(x, novo, n.ligacao === 'dentro' ? [...new Set([...n.comConta, n.sessao!.eu!.pessoa])] : []))
    dizer('Cópia aberta.', true)
    return Object.keys(novo.meses).sort().at(-1)
  } catch (x) {
    console.error(x)
    avisar('Não deu para abrir este ficheiro. Escolhe uma cópia ou um PDF feito por esta app.')
  }
}

export function guardarCopia() {
  const hoje = paraIso(new Date())
  mudar((x) => { x.ultimaCopia = hoje })
  // Um ficheiro anda de mão em mão. As indicações dos anciãos ficam na conta e não vão nele.
  const tudo = estadoAtual(), copia = nuvemAtual().ligacao === 'dentro' ? { ...tudo, limites: [] } : tudo
  guardar(new Blob([JSON.stringify(copia)], { type: 'application/json' }), `Saídas ao campo, cópia de ${hoje}.saidas.json`)
  dizer('Cópia guardada nas transferências.')
}

export function Copias({ abriu }: { abriu: (chave?: string) => void }) {
  const e = useEstado()
  const [certeza, setCerteza] = useState(false)
  const u = e.ultimaCopia ? deIso(e.ultimaCopia) : undefined
  const ligada = useNuvem().ligacao === 'dentro'
  const [antigo, setAntigo] = useState(() => localStorage.getItem(ANTES))
  return (
    <div className="pagina estreita">
      <header className="cabeca-pagina"><h1>Cópias de segurança</h1><p>{ligada ? 'Está tudo guardado no servidor. Uma cópia tua serve para teres os dados contigo, sem depender de ninguém.' : 'Os nomes ficam só neste aparelho e nada vai para a internet. Por isso convém guardar uma cópia de vez em quando.'}</p></header>
      <section className="bloco">
        <h2>Guardar</h2>
        <p>{u ? `A última cópia é de ${u.getDate()} de ${MESES[u.getMonth()]} de ${u.getFullYear()}.` : 'Ainda não guardaste nenhuma cópia.'} Leva tudo, com pessoas, cargos, meses, territórios e o aspeto da folha.</p>
        <Botao tipo="forte" icone="guardar" onClick={guardarCopia}>Guardar uma cópia</Botao>
      </section>
      <section className="bloco">
        <h2>Abrir</h2>
        <p>{ligada ? 'Abrir uma cópia troca tudo o que está na conta pelo que está na cópia. Quem já tem conta continua a poder entrar.' : 'Abre uma cópia para passar tudo para outro aparelho.'} Se abrires um PDF feito por esta app, entra só esse mês.</p>
        <EscolherFicheiro icone="copias" aceita=".json,.pdf,application/json,application/pdf" escolher={(f) => abrirFicheiro(f).then(abriu)}>Abrir cópia ou PDF</EscolherFicheiro>
      </section>
      {antigo && (
        <section className="bloco">
          <h2>De antes de entrares</h2>
          <p>Este aparelho tinha um programa guardado antes de entrares na conta. Ficou à parte e não se misturou.</p>
          <div className="botoes">
            <Botao icone="guardar" onClick={() => guardar(new Blob([antigo], { type: 'application/json' }), 'Saídas ao campo, antes de entrar.saidas.json')}>Guardar num ficheiro</Botao>
            <Botao tipo="perigo" icone="lixo" onClick={() => { localStorage.removeItem(ANTES); setAntigo(null); dizer('Apagado deste aparelho.') }}>Apagar</Botao>
          </div>
        </section>
      )}
      {!ligada && <section className="bloco">
        <h2>Recomeçar</h2>
        {certeza ? (
          <><p>Isto apaga as pessoas e todos os meses deste aparelho. Guarda uma cópia antes, se quiseres voltar atrás.</p>
            <div className="botoes"><Botao tipo="perigo" icone="lixo" onClick={() => { mudar((x) => { Object.assign(x, estadoVazio()); delete x.ultimaCopia }); setCerteza(false); dizer('Está tudo limpo.', true); abriu() }}>Apagar tudo</Botao><Botao onClick={() => setCerteza(false)}>Cancelar</Botao></div></>
        ) : (
          <><p>Limpa a app e volta ao início.</p><Botao onClick={() => setCerteza(true)}>Recomeçar do zero</Botao></>
        )}
      </section>}
    </div>
  )
}
