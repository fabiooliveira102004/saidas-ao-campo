import { avisar } from './base'

type Campo = Pick<HTMLInputElement, 'type' | 'minLength' | 'validationMessage'> & { validity: Partial<ValidityState> }
/** O que falta ou está mal num campo, dito como a app fala. */
export function oQueFalta(c: Campo, nome: string): string {
  const campo = nome ? `“${nome}”` : 'este campo'
  if (c.validity.valueMissing) return `Falta preencher ${campo}.`
  if (c.validity.typeMismatch && c.type === 'email') return 'Esse email não está completo. Tem de ser como nome@exemplo.pt.'
  if (c.validity.tooShort) return `${nome ? campo : 'Este campo'} precisa de pelo menos ${c.minLength} letras ou números.`
  return c.validationMessage || `Vê o que está escrito em ${campo}.`
}

/** O navegador mostrava um balão dele, às vezes noutra língua. Assim diz-se no aviso da app, e o cursor vai para o primeiro campo que falta. */
export function validarNaApp() {
  let jaDisse = false
  document.addEventListener('invalid', (ev) => {
    ev.preventDefault()
    const c = ev.target as HTMLInputElement
    c.setAttribute('aria-invalid', 'true')
    c.addEventListener('input', () => c.removeAttribute('aria-invalid'), { once: true })
    if (jaDisse) return
    jaDisse = true
    setTimeout(() => { jaDisse = false })
    c.focus()
    avisar(oQueFalta(c, c.closest('.campo')?.firstElementChild?.textContent?.trim() || c.getAttribute('aria-label') || ''))
  }, true)
}
