import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { NOME } from '../src/nome'
import { AVE } from '../src/ui/ave'

it('o nome da app é o mesmo na página, no telemóvel e dentro da app', () => {
  const pagina = readFileSync('index.html', 'utf8'), m = JSON.parse(readFileSync('public/app.webmanifest', 'utf8'))
  expect([pagina.match(/<title>(.*)<\/title>/)?.[1], pagina.match(/web-app-title" content="(.*?)"/)?.[1], m.name, m.short_name]).toEqual([NOME, NOME, NOME, NOME])
  const sw = readFileSync('vite.config.ts', 'utf8')
  for (const i of m.icons) { expect(readFileSync(`public/${i.src}`).length).toBeGreaterThan(300); expect(sw).toContain(i.src) }
})

it('a ave é a mesma no menu, na entrada e no ícone do navegador', () => {
  const icone = readFileSync('public/icone.svg', 'utf8')
  expect(icone).toContain(AVE.corpo)
  expect(icone.split(AVE.asa)).toHaveLength(3)
  // O desenho da entrada entra aqui quando a página é feita.
  expect(readFileSync('index.html', 'utf8')).toContain('<!--voo-->')
})
