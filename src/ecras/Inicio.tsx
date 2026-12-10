import { useMemo } from 'react'
import { diasEntre, feriado, maiuscula, nomeMes, numeroDia, paraIso, quandoE } from '../dados/calendario'
import { ausenteEm, textoNome, vazio, verificar } from '../dados/distribuir'
import { mudar, useEstado } from '../dados/loja'
import { entra, SAIDAS } from '../dados/participa'
import { useNuvem } from '../dados/nuvem'
import { diferencas, situacao } from '../dados/publicar'
import { dataParaVisita, grupoSeguinte, marcarTarefa, mesATratar, proximaVisita, proximos, situacaoTerritorio, tarefasDoMes } from '../dados/servico'
import { podeVer, ROTAS, ir, usePode, type Ecra } from '../rotas'
import { Botao, dizer } from '../ui/base'
import { Icone } from '../ui/Icone'
import { NoInicio } from './Meu'
import { novoId } from '../dados/calendario'

export function Inicio({ abrirMes }: { abrirMes: (chave: string) => void }) {
  const e = useEstado()
  const n = useNuvem()
  const servico = usePode('servico')
  const hoje = paraIso(new Date())
  const ve = (v: Ecra) => podeVer(ROTAS.find((r) => r.v === v)!, n)
  const chave = mesATratar(e)
  const mes = e.meses[chave]
  const avisos = useMemo(() => verificar(e, chave), [e, chave])
  const faltas = avisos.filter((a) => a.nivel === 'falta').length, erros = avisos.filter((a) => a.nivel === 'erro')
  const fora = e.pessoas.filter((p) => entra(p, SAIDAS) && p.ativo && Array.from({ length: 31 }, (_, i) => `${chave}-${String(i + 1).padStart(2, '0')}`).some((d) => ausenteEm(p, d)))
  const como = mes && situacao(mes)
  const mudancas = mes && como === 'mudado' ? diferencas(mes, e.pessoas).length : 0
  // O que correu mal num mês já entregue é mais urgente do que preparar o seguinte.
  const urgentes = useMemo(() => (podeVer(ROTAS.find((r) => r.v === 'programa')!, n) ? Object.values(e.meses).filter((m) => m.chave >= hoje.slice(0, 7) && m.chave !== chave).sort((a, b) => a.chave.localeCompare(b.chave)).flatMap((m) => [
    ...verificar(e, m.chave).filter((a) => a.nivel !== 'atencao' && (m.dias.find((d) => d.id === a.diaId)?.data ?? '') >= hoje).map((a) => ({ mes: m.chave, texto: a.texto, ajuda: 'Escolher outra pessoa' })),
    ...(m.publicado && situacao(m) === 'mudado' ? [{ mes: m.chave, texto: `Há mudanças em ${nomeMes(m.chave)} por publicar`, ajuda: 'Quem tem o programa ainda não sabe' }] : []),
  ]) : []), [e, chave, hoje, n])
  const eu = n.sessao?.eu?.pessoa
  const dias = proximos(e.meses, hoje, 4)

  const passos: { feito: boolean; texto: string; mau?: boolean }[] = [
    { feito: !!mes, texto: mes ? `${mes.dias.length} dias criados pelo horário` : 'Criar os dias pelo horário' },
    { feito: !!mes && !faltas, texto: !mes ? 'Escolher quem dirige' : faltas ? (faltas === 1 ? 'Falta 1 dirigente' : `Faltam ${faltas} dirigentes`) : 'Todas as saídas têm dirigente' },
    ...erros.slice(0, 3).map((a) => ({ feito: false, texto: a.texto, mau: true })),
    { feito: como === 'publicado', texto: como === 'publicado' ? 'Publicado' : como === 'mudado' ? `${mudancas === 1 ? '1 mudança' : `${mudancas} mudanças`} por publicar` : 'Publicar e enviar' },
  ]
  const pronto = passos.every((p) => p.feito)
  const tarefas = ve('lembretes') ? tarefasDoMes(e, hoje.slice(0, 7)).filter((t) => !t.feita && (t.atrasada || diasEntre(hoje, t.data) <= 7)) : []
  const parados = ve('territorios') ? e.territorios.filter((t) => situacaoTerritorio(t).parado) : []
  const visita = servico ? e.visitas.filter((v) => !v.feita && e.grupos.some((g) => g.id === v.grupo)).sort((a, b) => a.data.localeCompare(b.data))[0] : undefined
  const semVisita = servico && !visita ? grupoSeguinte(e) : undefined

  return (
    <div className="pagina inicio">
      {ve('programa') && (
        <section className="destaque">
          <h1>{pronto ? `${maiuscula(nomeMes(chave))} está tratado` : `Programa de ${nomeMes(chave)}`}</h1>
          <ul className="passos">
            {passos.map((p, i) => <li key={i} className={p.feito ? 'feito' : p.mau ? 'mau' : ''}><Icone n={p.feito ? 'certo' : p.mau ? 'aviso' : 'direita'} t={20} />{p.texto}</li>)}
          </ul>
          {fora.length > 0 && !pronto && <p>{fora.length === 1 ? `${fora[0].nome} vai estar fora alguns dias.` : `${fora.length} pessoas vão estar fora alguns dias. A app já conta com isso.`}</p>}
          <Botao tipo={pronto ? 'normal' : 'forte'} onClick={() => abrirMes(chave)}>{pronto ? 'Ver o programa' : mes ? 'Continuar' : 'Começar'}</Botao>
        </section>
      )}
      <div className="duas">
        {ve('programa') && dias.length > 0 && (
          <section>
            <h2>A seguir</h2>
            <ul className="proximas">
              {dias.map((d) => (
                <li key={d.id} className={d.anulado ? 'anulado' : ''}>
                  <strong>{quandoE(d.data)}{feriado(d.data, e.opcoes.feriado) && <small className="marca-feriado"><Icone n="estrela" t={14} />Feriado</small>}</strong>
                  {d.anulado ? <p>Sem saída{d.anulado.motivo ? `, ${d.anulado.motivo}` : ''}</p> : d.saidas.map((s) => (
                    <p key={s.id}><time>{s.hora}</time> {s.nomes.map((x, i) => <span key={i} className={eu && x.d === eu ? 'sou-eu' : ''}>{vazio(x) ? 'Por atribuir' : textoNome(x, e.pessoas)}{d.locais.length > 1 && d.locais[i] ? <small> {d.locais[i]}</small> : null}</span>)}{d.locais.length === 1 && d.locais[0] && <small>{d.locais[0]}</small>}</p>
                  ))}
                </li>
              ))}
            </ul>
          </section>
        )}
        {(ve('programa') || ve('lembretes') || ve('territorios')) && <section>
          <h2>A tratar</h2>
          <ul className="tratar">
            {urgentes.slice(0, 5).map((u, i) => <li key={`u${i}`}><button type="button" className="urgente" onClick={() => abrirMes(u.mes)}><Icone n="aviso" t={20} /><span>{u.texto}<small>{u.ajuda}</small></span><Icone n="direita" t={18} /></button></li>)}
            {tarefas.map((t) => (
              <li key={t.tarefa.id}>
                <label><input type="checkbox" checked={false} onChange={() => { mudar((x) => marcarTarefa(x.tarefas.find((y) => y.id === t.tarefa.id)!, hoje.slice(0, 7), true)); dizer('Feito.', true) }} /><span>{t.tarefa.titulo}<small>{t.atrasada ? `Era para dia ${numeroDia(t.data)}` : quandoE(t.data)}</small></span></label>
              </li>
            ))}
            {visita && <li><a href="#grupos"><span>Visita ao {e.grupos.find((g) => g.id === visita.grupo)?.nome ?? 'grupo'}<small>{visita.data < hoje ? 'Já passou. Diz se foi feita.' : quandoE(visita.data)}</small></span><Icone n="direita" t={18} /></a></li>}
            {semVisita && !proximaVisita(e, semVisita.id) && (
              <li><span>Marcar a visita ao {semVisita.nome}<small>É o que espera há mais tempo</small></span>
                <Botao onClick={() => { const data = dataParaVisita(e, hoje.slice(0, 7)); mudar((x) => { x.visitas.push({ id: novoId(), grupo: semVisita.id, data, feita: false }) }); dizer(`Visita marcada para ${quandoE(data).toLowerCase()}.`, true) }}>Marcar</Botao></li>
            )}
            {parados.length > 0 && <li><a href="#territorios"><span>{parados.length === 1 ? 'Um território parado' : `${parados.length} territórios parados`}<small>Há mais de quatro meses com a mesma pessoa</small></span><Icone n="direita" t={18} /></a></li>}
            {!urgentes.length && !tarefas.length && !visita && !semVisita && !parados.length && <li className="nada">Nada por tratar esta semana.</li>}
          </ul>
        </section>}
      </div>
      {n.ligacao === 'dentro' && eu && <NoInicio veOPrograma={ve('programa')} />}
    </div>
  )
}

/** No telemóvel e no tablet, a porta para os ecrãs que não cabem em baixo. */
export function Porta({ zonas, titulo }: { zonas: string[]; titulo: string }) {
  const n = useNuvem()
  return (
    <div className="pagina estreita">
      <header className="cabeca-pagina"><h1>{titulo}</h1></header>
      <ul className="porta">
        {ROTAS.filter((r) => zonas.includes(r.zona) && podeVer(r, n)).map((r) => (
          <li key={r.v}><a href={`#${r.v}`}><Icone n={r.i} /><span><strong>{r.t}</strong><small>{r.ajuda}</small></span><Icone n="direita" t={18} /></a></li>
        ))}
      </ul>
    </div>
  )
}
export { ir }
