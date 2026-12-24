import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { NOME } from '../src/nome'

it('o nome da app é o mesmo na página, no telemóvel e dentro da app', () => {
  const pagina = readFileSync('index.html', 'utf8'), m = JSON.parse(readFileSync('public/app.webmanifest', 'utf8'))
  expect([pagina.match(/<title>(.*)<\/title>/)?.[1], pagina.match(/web-app-title" content="(.*?)"/)?.[1], m.name, m.short_name]).toEqual([NOME, NOME, NOME, NOME])
  const sw = readFileSync('vite.config.ts', 'utf8')
  for (const i of m.icons) { expect(readFileSync(`public/${i.src}`).length).toBeGreaterThan(300); expect(sw).toContain(i.src) }
})
