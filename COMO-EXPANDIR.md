# Como juntar coisas novas à app

## Sem programar

Muita coisa nova não precisa de código.

| Quero | Onde |
| --- | --- |
| Um cargo que não existe | Pessoas, "Dar cargos", "Mudar a lista" |
| Uma tarefa nova, por exemplo estacionamento | Outras tarefas, "Criar tarefa". Passa logo a haver essa marca em "Entra em", na ficha de cada pessoa |
| Algo que se repete todos os meses | Lembretes |
| Um evento que não é de nenhum dos tipos | Eventos, "Outro evento". Para ser um tipo de sempre, com o que costuma mudar, junta-se uma linha a `TIPOS_EVENTO`, em `src/dados/eventos.ts` |
| Uma parte nova numa reunião, só desta vez | Reuniões, "Juntar uma parte" |
| Mudar quem pode fazer uma parte | A ficha da pessoa, em "Partes nas reuniões" |
| Mudar quem faz o som, o palco, os microfones ou a porta | A ficha da pessoa, em "Som, vídeo e indicadores", ou a janela com o mesmo nome em Reuniões. Mexem as duas no mesmo (`postos.ts`) |
| Dizer o que um cargo vê | Contas e acessos, "O que cada cargo vê", ou a janela do próprio cargo |
| Dar uma parte da app a outra pessoa | A ficha dela, em Pessoas. Juntas o email e escolhes os acessos |

## As quatro ideias

- **Cargos** dizem o que a pessoa é (ancião, servo ministerial, publicador). São texto e não abrem portas.
- **Entra em** diz para que é que a app a pode escolher (saídas ao campo, som, indicadores). Vive em `Pessoa.entra`.
- **Acessos** dizem o que uma conta pode abrir e mudar. São as claims do Identity e vivem em `acessos.json`.
- **Vistas** dizem o que cada cargo lê, sem poder mexer. Contam para quem não trata de nada e recebe só a página dele.

## Uma vista nova

As vistas estão em `acessos.json`, no bloco `vistas`, com o nome, a explicação e os cargos que a têm de costume. O interruptor aparece sozinho em "O que cada cargo vê". Falta o servidor respeitá-la, em `Meu.cs`, onde se pergunta `Ve("…")` antes de enviar, e a página dela em `src/ecras/Meu.tsx`. O corte faz-se sempre no servidor, nunca só no ecrã. O que o administrador muda fica guardado à parte, com o tipo `vista`, e não vai na sincronização. Quem tem vários cargos vê a soma do que cada um deixa ver.

## Uma área nova, do princípio ao fim

O exemplo é quem convida para comer os irmãos que vêm de fora. São seis sítios, sempre por esta ordem, e não se mexe no servidor nem na base de dados.

### 1. `acessos.json`, quem pode

```json
"acessos":  { "refeicoes": { "nome": "Marcar as refeições", "ajuda": "Quem recebe os irmãos que vêm de fora" } },
"registos": { "refeicao": { "ler": ["refeicoes"], "escrever": ["refeicoes"] } }
```

O servidor e a app leem este mesmo ficheiro. O acesso novo aparece sozinho na ficha das pessoas. As contas que já existem não o recebem, quem administra as contas é que o dá.

Nas pessoas há ainda `soNome`. Quem só tem esse acesso recebe o nome e mais nada, e o servidor corta o resto antes de enviar. É assim que se pode dar a alguém só a gestão das contas, sem ver cargos, grupos ou disponibilidade.

Sobe também o número `formato`, no cimo do ficheiro, sempre que um registo ganhe um campo ou apareça um registo novo. Uma app antiga ainda aberta apagava o que não conhece, e com o número mudado o servidor manda-a atualizar primeiro. Há um teste que falha se isto ficar esquecido.

### 2. `src/dados/tipos.ts`, como é

```ts
export interface Refeicao { id: string; data: string; nota: string; casa: Nome }
// e em Estado
refeicoes: Refeicao[]
```

Para pessoas usa-se sempre o tipo `Nome`. Assim, juntar duas fichas ou tirar alguém da lista já conta com as refeições.

### 3. `src/dados/leitores.ts`, como se lê

```ts
export function lerRefeicao(x: unknown): Refeicao | undefined {
  const s = objeto(x) ? x : {}, d = data(s.data)
  return d ? { id: id(s.id), data: d, nota: curto(s.nota), casa: lerNome(s.casa) } : undefined
}
```

Tudo o que vem de fora passa por aqui. Aceita qualquer coisa e devolve só o que reconhece.

### 4. `src/dados/listas.ts`, uma linha

```ts
refeicao: { campo: 'refeicoes', ler: lerRefeicao },
```

A partir daqui já se guarda no aparelho, vai nas cópias, sincroniza, junta mudanças de duas pessoas e tem Desfazer. Se o campo for uma lista em que a ordem não interessa, como a dos cargos, junta-se o nome dele a `SEM_POSICAO`, em `src/dados/registos.ts`, para ficarem as duas coisas quando dois aparelhos a mudam ao mesmo tempo.

### 5. `src/rotas.ts`, onde aparece

```ts
{ v: 'refeicoes', t: 'Refeições', i: 'folha', zona: 'servico', ajuda: 'Quem recebe os irmãos que vêm de fora', precisa: ['refeicoes'] },
```

Entra no menu, e só para quem tem o acesso. O menu é um só, em `src/ui/Casca.tsx`. A partir de 1280 px fica ao lado da página e nos outros tamanhos abre nas três linhas do cimo.

### 6. `src/ecras/Refeicoes.tsx`, o ecrã, e a linha dele em `ECRAS`, no `App.tsx`

Lê-se com `useEstado()` e muda-se com `mudar((x) => { … })`. Os botões, os campos e as janelas estão em `src/ui/base.tsx` e o `EscolherPessoa` serve para qualquer lista. O ecrã mais simples para copiar é o `Lembretes.tsx`.

O mesmo ecrã serve três tamanhos. Abaixo de 720 px é o telemóvel, com as janelas a subir. Dali até 1279 px é o iPad, e a partir de 1000 px a folha aparece junto à lista. Daí para cima é o computador. O que se escreve com `:hover` só vale para quem tem rato.

### Para saber se falta alguma coisa

```bash
npx tsc --noEmit && npm test
```

Se faltar o ecrã ou o campo, o TypeScript diz qual. Se faltar a regra de acesso, falha o teste "cada lista do estado tem regras de acesso no servidor". Um registo sem regra é recusado pelo servidor, nunca fica aberto por esquecimento.

## Uma nova escolha automática

`src/dados/escalas.ts` tem a versão mais curta da distribuição justa. Conta os últimos seis meses, passa à frente quem fez menos e há mais tempo, e respeita ausências. Para outra área, copia-se `paraEscala` e muda-se o que pesa. Quando a vez é de um grupo inteiro e não de uma pessoa, o exemplo é `src/dados/limpeza.ts`. Para o que acontece uma vez por mês, com uma regra e meses que fogem dela, o exemplo é `src/dados/manutencao.ts`, que guarda só a regra e as exceções. Uma marca nova em "Entra em" junta-se em `src/dados/participa.ts`.

Uma parte de reunião que passe a haver sempre junta-se a `PAPEIS`, em `src/dados/papeis.ts`, com a secção, os minutos e quem a costuma fazer. O que pesa na escolha está todo em `avaliar`, em `src/dados/designar.ts`. Se a parte se puder juntar a outra na mesma reunião, ou tiver um leitor, escreve-se também em `partes`, no `acessos.json`, que o servidor lê quando alguém recusa.

Tudo o que nasce sozinho com uma reunião leva um id que sai de `idDe`, em `src/dados/calendario.ts`, e não um id ao acaso. Assim, se duas pessoas propuserem a mesma reunião ao mesmo tempo, as partes são as mesmas e juntam-se, em vez de aparecerem repetidas. Quem decide como se juntam é `juntarReuniao`, em `src/dados/registos.ts`.

Antes de uma conta demorada espera-se por `mostrarToque`, em `src/ui/movimento.ts`, para o botão mostrar logo que foi tocado. Depois da espera lê-se `estadoAtual()`, porque entretanto pode ter chegado alguma coisa de outro aparelho.

## Um campo de procura

A procura de uma janela vai na propriedade `procurar` da `Janela`, que a deixa presa em cima. Se for posta no meio do conteúdo, muda de sítio quando a lista encolhe e perde-se o que se está a escrever.

Um campo de texto leva sempre `maxLength` com o limite que o leitor dele tem em `src/dados/leitores.ts`, senão o que passa a mais desaparece quando a app volta a abrir. Quando uma janela não consegue guardar ao fechar, usa-se `useSairSemGuardar`, que diz porquê e deixa sair à segunda. Um aviso que fique por cima da página toda vai dentro de `Faixas`, no `App.tsx`, para o que está preso ao ecrã lhe dar lugar.

## A ave

O desenho está só em `src/ui/ave.ts`. Dali saem o símbolo da app e a ave que entra a voar, e um teste confirma que `public/icone.svg` é igual. Os PNG fazem-se a partir desse ficheiro. O voo está no `index.html`, para aparecer antes de tudo, e o fim dele em `src/ui/entrada.ts`.

## Regras da casa

- Nomes reais nunca entram no git.
- Os textos da app não levam ";" nem ":" (só nas horas).
- Guarda-se o mínimo. Nada de horas de serviço, motivos de ausência ou dados de moradores.
