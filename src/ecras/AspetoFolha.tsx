import { useState } from 'react'
import { mesDe } from '../dados/calendario'
import { FOLHA_PADRAO } from '../dados/leitores'
import { mudar, useEstado } from '../dados/loja'
import type { ConfigFolha, Modelo } from '../dados/tipos'
import { soPorZoom } from '../dados/zoom'
import { Folha } from '../folha/Folha'
import { avisar, Bloco, Botao, Campo, dizer, EscolherFicheiro, Grupo, Interruptor, Opcoes, useLargo } from '../ui/base'

const MODELOS: { v: Modelo; t: string; d: string }[] = [
  { v: 'classico', t: 'Clássico', d: 'A tabela de sempre' },
  { v: 'semanas', t: 'Semanas', d: 'Leve e arejado' },
  { v: 'lista', t: 'Lista', d: 'Letra grande' },
]
const CORES = [{ v: '#215C98', t: 'Azul' }, { v: '#1E6B52', t: 'Verde' }, { v: '#7A3B2E', t: 'Tijolo' }, { v: '#5A3E85', t: 'Roxo' }, { v: '#222B33', t: 'Preto' }]
/** O número do dia fica um tom mais escuro do que a cor da folha. */
const escurecer = (hex: string) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * 0.72).toString(16).padStart(2, '0')).join('')

async function lerImagem(f: File): Promise<string> {
  const img = await createImageBitmap(f)
  const k = Math.min(1, 320 / Math.max(img.width, img.height))
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k))
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
  return c.toDataURL('image/png')
}

export function AspetoFolha({ chave }: { chave: string }) {
  const e = useEstado()
  const largo = useLargo(1000)
  const [vista, setVista] = useState<'ajustes' | 'folha'>('ajustes')
  const f = e.folha
  const mes = e.meses[chave] ?? mesDe(e, chave)
  const por = <K extends keyof ConfigFolha>(k: K, v: ConfigFolha[K], fusao = false) => mudar((x) => { x.folha[k] = v }, fusao ? `folha${k}` : '')
  const classico = f.modelo === 'classico', comZoom = e.regras.some((r) => soPorZoom(r.locais)) || mes.dias.some((d) => soPorZoom(d.locais))
  const folha = <Folha concelho={e.opcoes.feriado} eventos={e.eventos} mes={mes} pessoas={e.pessoas} cfg={f} />
  return (
    <div className="com-folha">
      <div className="lado-lista">
        <header className="cabeca-pagina"><h1>Aspeto do PDF</h1><p>O título, as cores e o modelo da folha das saídas. Fica guardado para todos os meses.</p></header>
        {!largo && (
          <div className="opcoes vista" role="group" aria-label="O que mostrar">
            <button type="button" aria-pressed={vista === 'ajustes'} onClick={() => setVista('ajustes')}>Ajustes</button>
            <button type="button" aria-pressed={vista === 'folha'} onClick={() => setVista('folha')}>Folha</button>
          </div>
        )}
        {(largo || vista === 'ajustes') && (
          <div className="ajustes">
            <Bloco titulo="Modelo">
            <div className="modelos" role="group" aria-label="Modelo">
              {MODELOS.map((m) => (
                <button type="button" key={m.v} aria-pressed={f.modelo === m.v} onClick={() => por('modelo', m.v)}>
                  <Folha concelho={e.opcoes.feriado} eventos={e.eventos} mes={mes} pessoas={e.pessoas} cfg={{ ...f, modelo: m.v }} />
                  <strong>{m.t}</strong><small>{m.d}</small>
                </button>
              ))}
            </div>
            </Bloco>
            <Bloco titulo="Título e textos">
            <Campo rotulo="Título" ajuda="{MÊS} e {ANO} mudam sozinhos. Escreve {mês} para sair em minúsculas."><input type="text" value={f.titulo} onChange={(ev) => por('titulo', ev.target.value, true)} /></Campo>
            {classico && (
              <div className="dois">
                <Campo rotulo="Primeira coluna"><input type="text" value={f.cabDia} onChange={(ev) => por('cabDia', ev.target.value, true)} /></Campo>
                <Campo rotulo="Segunda coluna"><input type="text" value={f.cabLocal} onChange={(ev) => por('cabLocal', ev.target.value, true)} /></Campo>
              </div>
            )}
            <Campo rotulo="Texto quando falta o dirigente" ajuda="Vazio deixa a casa em branco."><input type="text" value={f.textoPorAtribuir} placeholder="Por exemplo, a confirmar" onChange={(ev) => por('textoPorAtribuir', ev.target.value, true)} /></Campo>
            <Campo rotulo="Rodapé"><input type="text" value={f.rodape} placeholder="Por exemplo, o nome da congregação" onChange={(ev) => por('rodape', ev.target.value, true)} /></Campo>
            </Bloco>
            <Bloco titulo="Cores">
            <Grupo rotulo="Cor">
              <div className="cores">
                {CORES.map((c) => <button type="button" key={c.v} style={{ '--c': c.v } as React.CSSProperties} aria-label={c.t} title={c.t} aria-pressed={f.cor.toLowerCase() === c.v.toLowerCase()} onClick={() => mudar((x) => { x.folha.cor = c.v; x.folha.corDia = c.v === FOLHA_PADRAO.cor ? FOLHA_PADRAO.corDia : escurecer(c.v) })} />)}
                <label className="outra-cor">Outra<input type="color" value={f.cor} onChange={(ev) => { const v = ev.target.value; mudar((x) => { x.folha.cor = v; x.folha.corDia = escurecer(v) }, 'cor') }} /></label>
              </div>
            </Grupo>
            <Interruptor rotulo="Uma cor para a manhã e outra para a tarde" ajuda={comZoom ? 'Vê-se logo a que horas é cada saída. A do Zoom tem uma só dela.' : 'Vê-se logo a que horas é cada saída.'} valor={f.coresHora} mudar={(v) => por('coresHora', v)} />
            {f.coresHora && (
              <div className="cores-hora">
                {([['corManha', 'Manhã'], ['corTarde', 'Tarde'], ...(comZoom ? [['corZoom', 'Zoom'] as const] : [])] as const).map(([k, t]) => <label className="outra-cor" key={k}><input type="color" value={f[k]} onChange={(ev) => por(k, ev.target.value, true)} />{t}</label>)}
              </div>
            )}
            <Interruptor rotulo="Destacar o dia" ajuda="O dia da semana e o número ficam em fundo cheio." valor={f.destacarDia} mudar={(v) => por('destacarDia', v)} />
            <Interruptor rotulo="Destacar os feriados" ajuda="O dia aparece a vermelho, com a palavra feriado." valor={f.destacarFeriados} mudar={(v) => por('destacarFeriados', v)} />
            </Bloco>
            <Bloco titulo="Letra e símbolo">
            <Grupo rotulo="Letra"><Opcoes rotulo="Letra" opcoes={[{ v: 'serif', t: 'Times' }, { v: 'sans', t: 'Arial' }]} ativas={[f.letra]} escolher={(v) => por('letra', v as ConfigFolha['letra'])} /></Grupo>
            <Campo rotulo={`Tamanho da letra, ${f.tamanho}`}><input type="range" min={9} max={15} step={0.5} value={f.tamanho} onChange={(ev) => por('tamanho', Number(ev.target.value), true)} /></Campo>
            <Interruptor rotulo="Dias e locais em maiúsculas" valor={f.maiusculas} mudar={(v) => por('maiusculas', v)} />
            <Grupo rotulo="Símbolo">
              <Opcoes rotulo="Símbolo" opcoes={[{ v: 'conversa', t: 'Conversa' }, { v: 'nenhum', t: 'Nenhum' }, ...(f.imagem ? [{ v: 'proprio' as const, t: 'A minha imagem' }] : [])]} ativas={[f.icone]} escolher={(v) => por('icone', v as ConfigFolha['icone'])} />
              <EscolherFicheiro icone="imagem" aceita="image/png,image/jpeg,image/webp" escolher={(x) => lerImagem(x).then((i) => mudar((y) => { y.folha.imagem = i; y.folha.icone = 'proprio' })).catch(() => avisar('Não deu para abrir essa imagem.'))}>{f.imagem ? 'Trocar a imagem' : 'Usar uma imagem minha'}</EscolherFicheiro>
            </Grupo>
            </Bloco>
            <Bloco titulo="Papel e tabela">
            <Grupo rotulo="Papel"><Opcoes rotulo="Papel" opcoes={[{ v: 'a4', t: 'A4' }, { v: 'letter', t: 'Carta' }]} ativas={[f.papel]} escolher={(v) => por('papel', v as ConfigFolha['papel'])} /></Grupo>
            {classico && <Campo rotulo="Altura das linhas"><input type="range" min={14} max={26} step={0.24} value={f.alturaLinha} onChange={(ev) => por('alturaLinha', Number(ev.target.value), true)} /></Campo>}
            {classico && <Campo rotulo="Grossura dos traços"><input type="range" min={0.4} max={2.4} step={0.1} value={f.linhas} onChange={(ev) => por('linhas', Number(ev.target.value), true)} /></Campo>}
            {classico && <Interruptor rotulo="Faixa cinzenta entre semanas" valor={f.faixas} mudar={(v) => por('faixas', v)} />}
            {classico && <Interruptor rotulo="Linha vazia por baixo do cabeçalho" valor={f.linhaVazia} mudar={(v) => por('linhaVazia', v)} />}
            </Bloco>
            <Bloco titulo="O que aparece">
            <Interruptor rotulo="Mostrar os dias sem saída" valor={f.mostrarAnulados} mudar={(v) => por('mostrarAnulados', v)} />
            <Interruptor rotulo="Escrever os eventos do mês" ajuda="Visitas, campanhas e outros que há em Assembleias e eventos, por baixo da tabela." valor={f.mostrarEventos} mudar={(v) => por('mostrarEventos', v)} />
            </Bloco>
            <Botao tipo="leve" icone="repor" onClick={() => { mudar((x) => { x.folha = { ...FOLHA_PADRAO, imagem: x.folha.imagem } }); dizer('Folha como no início.', true) }}>Voltar ao aspeto do início</Botao>
          </div>
        )}
        {!largo && vista === 'folha' && <div className="mesa">{folha}</div>}
      </div>
      {largo && <aside className="lado-folha">{folha}</aside>}
    </div>
  )
}
