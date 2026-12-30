import qrcode from 'qrcode-generator'
import { language, word } from './i18n'
import { pix } from './pix'
import stripe from './stripe.json'

const amounts = [1, 2, 5, 10, 20, 50]
/** Addresses of Stripe's payment pages, by amount (scripts/stripe_links.mjs). Those of the test account take no money, so visitors never get them. */
const live: Record<string, string> = stripe.live, test: Record<string, string> = stripe.test
const pages = amounts.every(a => live[a]) ? live : import.meta.env.DEV && amounts.every(a => test[a]) ? test : null

let amount = 5, way: 'pix' | 'card' = 'pix'

const element = <K extends keyof HTMLElementTagNameMap>(tag: K, text = '', className = '') => Object.assign(document.createElement(tag), { textContent: text, className })
const reais = (value: number) => value.toLocaleString(language() === 'pt' ? 'pt-BR' : 'en', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 })

/** Buttons of which one is chosen. `chosen` is called with the new choice, after which the card is written again. */
function choice<V extends string | number>(className: string, name: string, values: [V, string][], now: V, chosen: (value: V) => void) {
  const group = element('div', '', className)
  group.setAttribute('role', 'group')
  group.setAttribute('aria-label', name)
  for (const [value, text] of values) {
    const button = element('button', text)
    button.dataset.value = String(value)
    button.setAttribute('aria-pressed', String(value === now))
    button.onclick = () => {
      chosen(value); donation()
      document.querySelector<HTMLElement>(`#donate [data-value="${value}"]`)?.focus()
    }
    group.append(button)
  }
  return group
}

function byPix() {
  const code = pix(amount), qr = qrcode(0, 'M'), text = element('textarea'), copy = element('button', word('copyPix'), 'main')
  qr.addData(code); qr.make()
  const picture = Object.assign(element('img'), { src: qr.createDataURL(6, 24), alt: word('pixPicture') })
  Object.assign(text, { value: code, readOnly: true, rows: 3, onfocus: () => text.select() })
  text.setAttribute('aria-label', word('pixCode'))
  copy.onclick = async () => {
    // Without https the clipboard is closed to the page, and the older way remains.
    const done = await navigator.clipboard?.writeText(code).then(() => true, () => false) ?? false
    if (!done) text.select()
    if (done || document.execCommand('copy')) copy.textContent = word('copied')
  }
  copy.setAttribute('aria-live', 'polite')
  return [element('p', word('pixHow')), picture, copy, text]
}

function byCard() {
  const page = new URL(pages![amount])
  page.searchParams.set('locale', language() === 'pt' ? 'pt-BR' : language())
  const link = Object.assign(element('a', `${word('toCard')} (${reais(amount)})`, 'main'), { href: page.href, target: '_blank', rel: 'noopener' })
  return [element('p', word('cardHow')), link, ...pages === test ? [element('p', 'Stripe test account: no money moves. Not shown on the public site.', 'credits')] : []]
}

/** Writes the donation card, for the first time, after a choice or in another language. */
export function donation() {
  const dialog = document.getElementById('donate') as HTMLDialogElement, close = element('button', '×', 'close')
  close.setAttribute('aria-label', word('close'))
  close.onclick = () => dialog.close()
  dialog.setAttribute('aria-label', word('donate'))
  dialog.replaceChildren(close, element('h2', word('donate')), element('p', word('donateText')),
    choice('amounts', word('amount'), amounts.map(a => [a, reais(a)]), amount, a => { amount = a }),
    ...pages ? [choice('group ways', word('payBy'), [['pix', 'Pix'], ['card', word('card')]], way, w => { way = w })] : [],
    ...pages && way === 'card' ? byCard() : byPix())
}
