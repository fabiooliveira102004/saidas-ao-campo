import react from '@vitejs/plugin-react'
import { createHash } from 'node:crypto'
import { defineConfig, type Plugin } from 'vite'
import type { AcceptedPlugin, Rule } from 'postcss'

/**
 * Faz o sw.js com a lista exata dos ficheiros, para a app abrir sem internet logo à segunda vez. O servidor adormece e demora
 * quase um minuto a acordar. Se não responder em três segundos, ou responder com a página de espera, abre a que já cá está.
 */
const semRede = (): Plugin => ({
  name: 'sem-rede',
  apply: 'build',
  generateBundle(_, pacote) {
    const ficheiros = ['./', ...Object.keys(pacote).filter((f) => f !== 'index.html').map((f) => `./${f}`), './icone.svg', './icone-180.png', './icone-512.png', './icone-mascara-512.png', './app.webmanifest']
    const versao = createHash('sha1').update(ficheiros.join()).update(String(Date.now())).digest('hex').slice(0, 10)
    this.emitFile({
      type: 'asset', fileName: 'sw.js',
      source: `const V='saidas-${versao}',F=${JSON.stringify(ficheiros)}
self.addEventListener('install',e=>e.waitUntil(caches.open(V).then(c=>c.addAll(F)).then(()=>self.skipWaiting())))
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('saidas-')&&x!==V).map(x=>caches.delete(x)))).then(()=>self.clients.claim())))
self.addEventListener('fetch',e=>{const r=e.request;const u=new URL(r.url);if(r.method!=='GET'||u.origin!==location.origin||u.pathname.startsWith(new URL('./api/',self.registration.scope).pathname)||u.pathname.endsWith('/saude'))return
const juntar=(k,x)=>{if(x.ok){const y=x.clone();e.waitUntil(caches.open(V).then(c=>c.put(k,y)))}return x}
if(r.mode==='navigate'){const daqui=()=>caches.match('./');let serviu=false;const rede=fetch(r).then(async x=>{if(serviu)return x;if(x.ok)return juntar('./',x);return(await daqui())||x});e.respondWith(Promise.race([rede,new Promise(f=>setTimeout(f,3000)).then(async()=>{const x=await daqui();if(x)serviu=true;return x||rede})]).catch(async()=>(await daqui())||Response.error()));return}
e.respondWith(caches.match(r,{ignoreVary:true,ignoreSearch:true}).then(x=>x||fetch(r).then(y=>juntar(r,y))))})
`,
    })
  },
})

/**
 * Num telemóvel ou num iPad, o que muda quando o rato passa por cima fica preso depois de um toque. Assim só vale para quem
 * tem rato, e no estilo escreve-se `:hover` como sempre.
 */
const soComRato: AcceptedPlugin = {
  postcssPlugin: 'so-com-rato',
  Once(raiz, { AtRule }) {
    const regras: Rule[] = []
    raiz.walkRules(/:hover/, (r) => { regras.push(r) })
    for (const r of regras) {
      const resto = r.selectors.filter((s) => !s.includes(':hover')), media = new AtRule({ name: 'media', params: '(hover: hover)' })
      media.append(r.clone({ selectors: r.selectors.filter((s) => s.includes(':hover')) }))
      r.after(media)
      if (resto.length) r.selectors = resto
      else r.remove()
    }
  },
}

export default defineConfig({
  base: './',
  css: { postcss: { plugins: [soComRato] } },
  server: { proxy: { '/api': process.env.SAIDAS_API ?? 'http://127.0.0.1:5290' } },
  plugins: [react(), semRede()],
  build: { target: 'es2022', assetsInlineLimit: 0, chunkSizeWarningLimit: 1500 },
})
