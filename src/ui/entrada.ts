import { parado, SUAVE } from './movimento'

/**
 * A ave que entra a voar quando se abre a app. O desenho está no index.html, para aparecer antes de tudo o resto, e a app vai
 * abrindo por baixo. No fim o azul encolhe até ao símbolo que já lá está. Quem tocar no ecrã passa à frente.
 */
const VOO = 1450, ESPERA = 2600, MUITO_TEMPO = 30 * 60_000
const FUNDO = '#FFFFFF'

const raiz = () => document.getElementById('raiz')!
const cor = (c: string) => document.querySelector('meta[name=theme-color]')?.setAttribute('content', c)
/** Enquanto só se vê que está a abrir, a ave fica no ar em vez de mostrar outro ecrã de espera. */
const pronta = () => !!raiz().firstElementChild && !raiz().querySelector('.a-abrir')
const esperar = (ms: number) => new Promise<void>((f) => setTimeout(f, ms))

let molde: HTMLElement | undefined

type Caixa = { left: number; top: number; width: number }
const recorte = (c: Caixa) => `inset(${c.top}px ${innerWidth - c.left - c.width}px ${innerHeight - c.top - c.width}px ${c.left}px round ${c.width * 14 / 64}px)`

/** O azul fecha-se num ícone à volta da ave, e o ícone voa para o símbolo da página. Se não houver nenhum à vista, desaparece ali. */
async function abrir(v: HTMLElement) {
  const ave = v.querySelector<HTMLElement>('.voo-ave')!, a: Caixa = ave.getBoundingClientRect()
  raiz().inert = false
  // O Safari pinta as barras dele com a cor do que está preso ao ecrã. O azul passa para dentro, e elas vão logo mudando também.
  const ceu = document.createElement('div')
  ceu.style.cssText = 'position:absolute;inset:0;z-index:-1;background:#1F5C9E'
  v.prepend(ceu)
  Object.assign(v.style, { pointerEvents: 'none', background: 'none', position: 'absolute', inset: `${scrollY}px 0 auto`, height: `${innerHeight}px` })
  cor(FUNDO)
  const simbolo = [...raiz().querySelectorAll<SVGElement>('.simbolo')].find((x) => { const q = x.getBoundingClientRect(); return q.width > 0 && q.left >= 0 && q.top >= 0 && q.bottom <= innerHeight && q.right <= innerWidth })
  const r = simbolo?.getBoundingClientRect()
  const sitio: Caixa = r ?? { left: a.left + a.width * .3, top: a.top + a.width * .3, width: a.width * .4 }
  const x = sitio.left + sitio.width / 2 - a.left - a.width / 2, y = sitio.top + sitio.width / 2 - a.top - a.width / 2
  for (const c of v.querySelectorAll('.voo-nome, .voo-nuvem')) c.animate({ opacity: 0 }, { duration: 200, fill: 'forwards' })
  // Só a cor. Com um tamanho a mudar, o que está preso ao ecrã saía do sítio.
  raiz().animate([{ opacity: 0 }, { opacity: 1 }], { duration: 420, delay: 60, easing: SUAVE, fill: 'backwards' })
  // O lugar do símbolo fica vazio até a ave lá pousar.
  const guardar = simbolo?.animate([{ opacity: 0 }, { opacity: 0 }], { duration: 20_000 })
  // Primeiro fecha-se, e depois o ícone e a ave viajam juntos, numa animação só. Em duas, uma ficava para trás da outra.
  await ceu.animate([{ clipPath: 'inset(0px 0px 0px 0px round 0px)' }, { clipPath: recorte(a) }], { duration: 420, easing: 'cubic-bezier(.6, 0, .15, 1)', fill: 'forwards' }).finished.catch(() => {})
  v.style.transformOrigin = `${a.left + a.width / 2}px ${a.top + a.width / 2}px`
  await v.animate([{ transform: 'none', opacity: 1 }, { opacity: 1, offset: .5 }, { transform: `translate(${x}px, ${y}px) scale(${sitio.width / a.width})`, opacity: r ? 1 : 0 }], { duration: 480, easing: 'cubic-bezier(.5, 0, .2, 1)', fill: 'forwards' }).finished.catch(() => {})
  guardar?.cancel()
  v.remove()
}

async function voar(v: HTMLElement) {
  raiz().inert = true
  try { await aVoar(v) } finally { raiz().inert = false; v.remove() }
}

async function aVoar(v: HTMLElement) {
  let saltar = () => {}
  const tocou = new Promise<void>((f) => { saltar = f })
  const eventos = ['pointerdown', 'keydown'] as const
  eventos.forEach((e) => addEventListener(e, saltar))
  await Promise.race([esperar(VOO), tocou])
  for (let falta = ESPERA; !pronta() && falta > 0; falta -= 50) await esperar(50)
  eventos.forEach((e) => removeEventListener(e, saltar))
  // Dois quadros, para a página já estar arrumada quando se mede onde está o símbolo.
  await new Promise((f) => requestAnimationFrame(() => requestAnimationFrame(f)))
  await abrir(v)
}

export function entrada() {
  const v = document.getElementById('voo')
  if (!v || parado()) { v?.remove(); cor(FUNDO); return }
  molde = v.cloneNode(true) as HTMLElement
  void voar(v)
  // Instalada no telemóvel, a app fica aberta atrás das outras. Quem volta muito depois também está a entrar.
  let saiu = 0
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { saiu = Date.now(); return }
    const aMeio = document.querySelector('dialog[open], .painel') || document.activeElement?.matches('input, textarea, select')
    if (!saiu || Date.now() - saiu < MUITO_TEMPO || !matchMedia('(display-mode: standalone)').matches || aMeio || document.getElementById('voo')) return
    const outra = molde!.cloneNode(true) as HTMLElement
    document.body.append(outra)
    void voar(outra)
  })
}
