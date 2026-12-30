// Makes the Stripe payment page of each donation and writes its address to src/stripe.json. The secret key stays here:
//   STRIPE_API_KEY=sk_... node scripts/stripe_links.mjs
// A test key fills "test" (seen only under npm run dev), a live key fills "live" (the public site).
// It can be run again: pages that exist are found by their mark and kept.
import { readFileSync, writeFileSync } from 'node:fs'

const amounts = [1, 2, 5, 10, 20, 50], site = 'historiaurbana', product = 'historiaurbana_donation'
const key = process.env.STRIPE_API_KEY ?? '', mode = /^[sr]k_(test|live)_/.exec(key)?.[1]
if (!mode) { console.error('STRIPE_API_KEY is missing or is not a secret key'); process.exit(1) }

async function stripe(path, body) {
  const answer = await fetch(`https://api.stripe.com/v1/${path}`, { method: body ? 'POST' : 'GET', headers: { Authorization: `Bearer ${key}` }, body: body && new URLSearchParams(body) })
  const json = await answer.json()
  if (!answer.ok) throw Object.assign(new Error(`${path}: ${json.error?.message}`), { code: json.error?.code })
  return json
}

const found = {}
for (let after = ''; ;) {
  const { data, has_more } = await stripe(`payment_links?active=true&limit=100${after && `&starting_after=${after}`}`)
  for (const link of data) if (link.metadata.site === site) found[link.metadata.reais] = link.url
  if (!has_more) break
  after = data.at(-1).id
}
if (amounts.some(a => !found[a])) await stripe('products', { id: product, name: 'Doação: historiaurbana', 'metadata[site]': site }).catch(e => { if (e.code !== 'resource_already_exists') throw e })
for (const reais of amounts) {
  const kept = !!found[reais]
  if (!kept) {
    const price = await stripe('prices', { product, currency: 'brl', unit_amount: String(reais * 100) })
    found[reais] = (await stripe('payment_links', {
      'line_items[0][price]': price.id, 'line_items[0][quantity]': '1', submit_type: 'donate',
      'metadata[site]': site, 'metadata[reais]': String(reais), 'payment_intent_data[metadata][site]': site,
    })).url
  }
  console.log(`${mode} R$ ${reais}: ${found[reais]}${kept ? ' (was there)' : ''}`)
}
const file = new URL('../src/stripe.json', import.meta.url)
writeFileSync(file, JSON.stringify({ ...JSON.parse(readFileSync(file)), [mode]: Object.fromEntries(amounts.map(a => [a, found[a]])) }, null, 2) + '\n')
