import { deIso, DIAS, diasNoMes, feriado, maiuscula, MESES, novoId, ordenar } from '../dados/calendario'
import { mudar, useEstado } from '../dados/loja'
import type { Dia } from '../dados/tipos'
import { Botao, BotaoIcone, Campo, dizer, Grupo, Interruptor, Janela } from '../ui/base'

const MOTIVOS = ['Assembleia de circuito', 'Congresso', 'Visita do superintendente de circuito', 'Celebração']

export function ListaLocais({ locais, por, tirar, juntar }: { locais: string[]; por: (i: number, v: string) => void; tirar: (i: number) => void; juntar: () => void }) {
  const e = useEstado()
  const conhecidos = [...new Set([...e.regras.flatMap((r) => r.locais), ...Object.values(e.meses).flatMap((m) => m.dias.flatMap((d) => d.locais))])].filter(Boolean)
  return (
    <>
      <datalist id="locais">{conhecidos.map((l) => <option key={l} value={l} />)}</datalist>
      {locais.map((l, i) => (
        <div className="linha-campo" key={i}>
          <input type="text" list="locais" value={l} placeholder="Nome do local" aria-label={`Local ${i + 1}`} onChange={(ev) => por(i, ev.target.value)} />
          {locais.length > 1 && <BotaoIcone icone="fechar" rotulo={`Tirar o local ${l || i + 1}`} onClick={() => tirar(i)} />}
        </div>
      ))}
      {locais.length < 4 && <Botao tipo="leve" icone="mais" onClick={juntar}>Outro grupo em paralelo</Botao>}
    </>
  )
}

export function EditarDia({ chave, diaId, fechar }: { chave: string; diaId: string; fechar: () => void }) {
  const e = useEstado()
  const dia = e.meses[chave]?.dias.find((d) => d.id === diaId)
  if (!dia) return null
  const alterar = (f: (d: Dia) => void, fusao = '') => mudar((x) => f(x.meses[chave].dias.find((d) => d.id === diaId)!), fusao && `${diaId}${fusao}`)
  const data = deIso(dia.data)
  const f = feriado(dia.data, e.opcoes.feriado)
  const sair = () => {
    const certo = [...dia.saidas].sort((a, b) => a.hora.localeCompare(b.hora))
    if (certo.some((s, i) => s !== dia.saidas[i])) mudar((x) => { const m = x.meses[chave]; m.dias.find((d) => d.id === diaId)!.saidas.sort((a, b) => a.hora.localeCompare(b.hora)); m.dias = ordenar(m.dias) }, 'ordem')
    fechar()
  }
  return (
    <Janela
      titulo={`${maiuscula(DIAS[data.getDay()])}, ${data.getDate()} de ${MESES[data.getMonth()]}`} sub={f && `É ${f}.`} fechar={sair}
      rodape={<Botao tipo="perigo" icone="lixo" onClick={() => { mudar((x) => { x.meses[chave].dias = x.meses[chave].dias.filter((d) => d.id !== diaId) }); dizer('Dia tirado do programa.', true); fechar() }}>Tirar o dia</Botao>}
    >
      <Interruptor
        rotulo="Não há saída neste dia" ajuda="O dia continua na folha, com o motivo escrito." valor={!!dia.anulado}
        mudar={(v) => alterar((d) => { if (v) d.anulado = { motivo: '' }; else delete d.anulado })}
      />
      {dia.anulado ? (
        <>
          <Campo rotulo="Motivo">
            <input type="text" value={dia.anulado.motivo} placeholder="Por exemplo, Assembleia de circuito" onChange={(ev) => alterar((d) => { d.anulado = { motivo: ev.target.value } }, 'motivo')} />
          </Campo>
          <div className="atalhos">{MOTIVOS.map((m) => <button type="button" key={m} onClick={() => alterar((d) => { d.anulado = { motivo: m } })}>{m}</button>)}</div>
        </>
      ) : (
        <>
          <Campo rotulo="Data">
            <input type="date" value={dia.data} min={`${chave}-01`} max={`${chave}-${diasNoMes(chave)}`} onChange={(ev) => { const v = ev.target.value; if (v.startsWith(chave)) mudar((x) => { const m = x.meses[chave]; m.dias.find((d) => d.id === diaId)!.data = v; m.dias = ordenar(m.dias) }, `${diaId}data`) }} />
          </Campo>
          <Grupo rotulo="Horas">
            {dia.saidas.map((s, i) => (
              <div className="linha-campo" key={s.id}>
                <input type="time" value={s.hora} aria-label={`Hora ${i + 1}`} onChange={(ev) => { const v = ev.target.value; if (v) alterar((d) => { d.saidas[i].hora = v }, `hora${s.id}`) }} />
                {dia.saidas.length > 1 && <BotaoIcone icone="fechar" rotulo={`Tirar as ${s.hora}`} onClick={() => alterar((d) => { d.saidas.splice(i, 1) })} />}
              </div>
            ))}
            <Botao tipo="leve" icone="mais" onClick={() => alterar((d) => { d.saidas.push({ id: novoId(), hora: d.saidas.length ? '14:30' : '09:30', nomes: d.locais.map(() => ({})) }) })}>Outra hora</Botao>
          </Grupo>
          <Grupo rotulo="Local">
            <ListaLocais
              locais={dia.locais}
              por={(i, v) => alterar((d) => { d.locais[i] = v }, `local${i}`)}
              tirar={(i) => alterar((d) => { d.locais.splice(i, 1); d.saidas.forEach((s) => s.nomes.splice(i, 1)) })}
              juntar={() => alterar((d) => { d.locais.push(''); d.saidas.forEach((s) => s.nomes.push({})) })}
            />
          </Grupo>
        </>
      )}
      <Campo rotulo="Nota para a folha" ajuda="Aparece por baixo deste dia. Podes deixar vazio.">
        <input type="text" value={dia.nota ?? ''} placeholder="Por exemplo, levar convites" onChange={(ev) => alterar((d) => { d.nota = ev.target.value || undefined }, 'nota')} />
      </Campo>
    </Janela>
  )
}
