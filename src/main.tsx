import '@fontsource-variable/atkinson-hyperlegible-next'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { ligarNuvem } from './dados/nuvem'
import { carregarLetras } from './folha/letras'
import { entrada } from './ui/entrada'
import { seguirTeclado } from './ui/teclado'
import { validarNaApp } from './ui/validar'
import './estilo.css'

validarNaApp()
seguirTeclado()
entrada()
const raiz = createRoot(document.getElementById('raiz')!)
// Mesmo que uma letra falhe, a app abre. A folha usa então a letra do sistema no ecrã.
carregarLetras().catch(console.error).finally(() => { raiz.render(<App />); ligarNuvem() })

// Pede ao navegador para não apagar os dados quando faltar espaço.
navigator.storage?.persist?.().catch(() => {})
if (import.meta.env.PROD && 'serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(console.error)
