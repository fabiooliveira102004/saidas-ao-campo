const ESCREVE = 'input:not([type=checkbox], [type=radio], [type=range], [type=color], [type=file]), textarea'

/** Se o campo onde se está a escrever ficou fora do que se vê da janela, corre-a até ele. */
function mostrarCampo() {
  const c = document.activeElement, corpo = c?.closest('.janela-corpo')
  if (!c || !corpo || !c.matches(ESCREVE)) return
  const r = c.getBoundingClientRect(), v = corpo.getBoundingClientRect(), folga = 28
  if (r.top < v.top + folga) corpo.scrollTop -= v.top + folga - r.top
  else if (r.bottom > v.bottom - folga) corpo.scrollTop += r.bottom - v.bottom + folga
}

/**
 * No telemóvel e no tablet o teclado abre por cima da página, que não encolhe. Uma janela presa em baixo ficava atrás dele,
 * e não se via o que se escrevia. Aqui diz-se ao estilo que parte do ecrã ficou à vista, e as janelas passam a caber nela.
 */
export function seguirTeclado() {
  const v = window.visualViewport, raiz = document.documentElement
  if (!v) return
  const ver = () => {
    // Com um teclado de fora só aparece uma barra pequena, e com a página ampliada as contas são outras.
    const aberto = v.scale < 1.05 && raiz.clientHeight - v.height > 130 && !!document.activeElement?.matches(ESCREVE)
    raiz.toggleAttribute('data-teclado', aberto)
    if (!aberto) return
    raiz.style.setProperty('--vista-topo', `${Math.max(0, v.offsetTop)}px`)
    raiz.style.setProperty('--vista-altura', `${v.height}px`)
    requestAnimationFrame(mostrarCampo)
  }
  v.addEventListener('resize', ver)
  v.addEventListener('scroll', ver)
  document.addEventListener('focusin', ver)
  // Ao passar de um campo para outro o foco sai e volta a entrar. Espera-se, para a janela não crescer e encolher.
  document.addEventListener('focusout', () => setTimeout(ver, 80))
}
