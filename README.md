# Saídas ao Campo

App para fazer o programa mensal das saídas. Gera a folha em PDF, em imagem e em texto.

- **Programa** mostra o mês por semanas ao lado da folha. Toca-se num nome, na lista ou na própria folha, para o mudar.
- **Dirigentes** tem quem dirige, com ausências, dias em que pode e quantas vezes dirigiu.
- **Semana** é a semana-tipo, de onde nasce cada mês novo. Aceita horários só de alguns meses.
- **Folha** muda o aspeto do PDF. Há três modelos.
- **Cópias** guarda e abre tudo num ficheiro. Também abre os PDFs feitos pela app.

## Como funciona

React e Vite, sem servidor. Tudo fica no `localStorage` do aparelho e abre sem internet (`sw.js`, feito em `vite.config.ts`).

- `src/dados` tem o calendário, a distribuição, as verificações e o estado.
- `src/folha/compor.ts` desenha a folha numa lista de formas. O ecrã, o PDF e a imagem usam essa mesma lista, por isso saem iguais.
- O PDF leva o mês escondido no campo `SaidasAoCampo`, para voltar a ser editável.

## Regras

- **Nunca pôr nomes reais no git.** As cópias (`*.saidas.json`) estão no `.gitignore`.
- Os textos da app não levam ";" nem ":" (só nas horas).

## Comandos

`npm run dev` (porta 5190), `npm test`, `npm run build`, `npm run preview` (porta 5191), `./publicar.sh` (põe a versão nova no link).

As letras da folha são a Liberation Serif e a Liberation Sans (licença SIL OFL 1.1), reduzidas aos carateres latinos e cirílicos.
