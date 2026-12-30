// Uses the running page like a visitor: node tests/use.mjs OUT [story|map|small|region|lapse|plain|cities|sound|donate]
import { chromium } from 'playwright-core'
import { readFileSync } from 'node:fs'
const events = JSON.parse(readFileSync(new URL('../cities/rio/events.json', import.meta.url))).filter(e => e.show !== false).length
const out = process.argv[2], url = process.env.URL ?? 'http://localhost:5199'
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/chromium', args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=gl'] })
const errors = [], check = (name, ok, more = '') => { console.log(ok ? 'ok  ' : 'FAIL', name, more); if (!ok) process.exitCode = 1 }
const open = async (query, viewport) => {
  const page = await browser.newPage({ viewport })
  page.on('pageerror', e => errors.push(e.message)); page.on('console', m => m.type() === 'error' && errors.push(m.text()))
  await page.goto(`${url}/?${query}`); await page.waitForSelector('html[data-ready]'); return page
}
const story = async () => {
  const page = await open('year=1560&lang=en', { width: 1280, height: 800 }), text = id => page.locator(id).textContent()
  const at = async (name, year, ms) => { const began = Date.now(); const ok = await page.waitForFunction(([n, y]) => document.querySelector('#card h2')?.textContent === n && document.querySelector('#year').textContent === y, [name, year], { timeout: ms }).then(() => true, () => false); return [ok, (Date.now() - began) / 1000] }
  for (let i = 0; i < 3; i++) await page.click('#faster')
  check('faster', await text('#speed') === '4×' && await page.locator('#faster').isDisabled(), await text('#speed'))
  await page.waitForTimeout(8000); check('an event stays until one moves on, even at 4×', await text('#card h2') === 'Mem de Sá destroys Fort Coligny' && await text('#play') === 'Play')
  await page.click('#play'); const [ok, s] = await at('Estácio de Sá founds the city', '1565', 15000); check('play goes to the next event', ok, `${s.toFixed(1)} s at 4×`)
  await page.waitForTimeout(6000); check('and halts there', await text('#card h2') === 'Estácio de Sá founds the city' && await text('#play') === 'Play')
  for (let i = 0; i < 5; i++) await page.keyboard.press('-')
  check('slower', await text('#speed') === '0.25×' && await page.locator('#slower').isDisabled(), await text('#speed'))
  await page.click('#next'); await page.waitForTimeout(2500); check('a slow journey is still under way', Number(await text('#year')) < 1567, await text('#year'))
  await page.selectOption('#language', 'pt')
  check('Portuguese', await text('#card h2') === 'A batalha de Uruçumirim' && await text('#play') === 'Pausar' && await page.evaluate(() => document.documentElement.lang) === 'pt-BR')
  await page.click('#events-open'); await page.screenshot({ path: `${out}/events.png` })
  check('list of events', await page.locator('#events li').count() === events)
  for (let i = 0; i < 5; i++) await page.click('#faster')
  await page.locator('#events button', { hasText: 'Cristo Redentor' }).click()
  await page.waitForFunction(() => Number(document.querySelector('#year').textContent) >= 1922, null, { timeout: 9000 }).catch(() => {}); const rising = Number(await text('#year')); check('the years of building pass on arrival', rising >= 1920 && rising < 1931, rising)
  const [there] = await at('Cristo Redentor', '1931', 9000); check('go to an event from the list', there)
  await page.close()
}
const map = async () => {
const page = await open('year=1809&lang=en', { width: 1280, height: 800 }), year = () => page.locator('#year').textContent()
await page.click('#next'); await page.waitForFunction(() => document.querySelector('#year').textContent === '1811', null, { timeout: 22000 }).catch(() => {})
check('next event', await year() === '1811' && await page.locator('#card h2').textContent() === 'Valongo Wharf', await year())
await page.click('#previous'); await page.waitForTimeout(9000)
check('previous event', await year() === '1808' && /Botanical/.test(await page.locator('#card h2').textContent()), await year())
await page.fill('#slider', '1600'); check('slider', await year() === '1600' && await page.locator('#card').isHidden(), await year())
// A year a second at 1×, four at 4×, also past the event of 1648 (a second of leeway for a slow computer).
await page.fill('#slider', '1638'); await page.click('#years'); check('by year the years run at once', await page.locator('#play').textContent() === 'Pause' && await page.locator('#years').getAttribute('aria-pressed') === 'true')
const first = Number(await year()); await page.waitForTimeout(5000); const fifth = Number(await year()) - first; check('one year a second at 1×', fifth >= 4 && fifth <= 6, fifth)
for (let i = 0; i < 3; i++) await page.click('#faster')
const fast = Number(await year()); await page.waitForTimeout(4000); const far = Number(await year()) - fast; check('four years a second at 4×', far >= 13 && far <= 18, far)
await page.click('#play'); const stopped = await year(); await page.waitForTimeout(400); check('by year it can be paused', stopped === await year(), stopped)
await page.click('#story'); await page.waitForFunction(() => document.querySelector('#play').textContent === 'Play', null, { timeout: 15000 }).catch(() => {})
check('by event goes to the last event before', await page.locator('#card').isVisible() && await page.locator('#card .when').evaluate(p => parseInt(p.firstChild.textContent)) === Number(await year()) && Number(await year()) <= Number(stopped), `${stopped} to ${await year()}`)
await page.click('#about-open'); check('about opens', await page.locator('#about').isVisible()); await page.screenshot({ path: `${out}/about.png` }); await page.keyboard.press('Escape')
const before = await page.evaluate(() => window.atlas?.pose()); await page.mouse.move(700, 350); await page.mouse.wheel(0, -600); await page.waitForTimeout(900)
if (before) check('wheel zooms in', (await page.evaluate(() => window.atlas.pose()))[2] < before[2])
if (before) for (const [name, y, view] of [['1560 fire', 1560, [-43.1583, -22.9133, 1050, -60, 28]], ['1888 crowd', 1888.4, [-43.1736, -22.9033, 360, -70, 30]], ['1808 town', 1808, [-43.1775, -22.9085, 4300, -62, 34]], ['2026 whole city', 2026, [-43.18, -22.918, 6500, -50, 30]]]) {
  // Each step forces a full redraw with shadows; readPixels waits for the graphics card.
  const ms = await page.evaluate(async ([y, view]) => {
    const { atlas } = window, g = atlas.renderer.getContext(); atlas.setYear(y); atlas.fly(view, true)
    const times = []; for (let i = 0; i < 40; i++) { await new Promise(requestAnimationFrame); const t = performance.now(); atlas.fly([view[0] + i * 1e-5, ...view.slice(1)], true); await new Promise(requestAnimationFrame); g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, new Uint8Array(4)); times.push(performance.now() - t) }
    return times.sort((a, b) => a - b)[20]
  }, [y, view]); console.log('     frame while moving,', name, ms.toFixed(0), 'ms')
}
if (before) console.log('     landfill year change', (await page.evaluate(() => { const a = window.atlas; a.setYear(1961); const t = performance.now(); for (let y = 1961.1; y < 1962.05; y += .1) a.setYear(y); return (performance.now() - t) / 10 })).toFixed(0), 'ms')
await page.close()
}
const plain = async () => {
  const page = await open('year=1889&lang=en', { width: 1280, height: 800 }), year = async () => Number(await page.locator('#year').textContent()), card = () => page.locator('#card').isVisible()
  check('an event is shown', await card())
  for (let i = 0; i < 3; i++) await page.click('#faster')
  await page.click('#show-events'); check('without events the card goes', !await card() && await page.locator('#ticks').isHidden() && await page.locator('#next').isDisabled())
  await page.click('#play'); const began = await year(), seen = []
  for (let i = 0; i < 10; i++) { await page.waitForTimeout(500); seen.push([await year(), await card()]) }
  check('the years run on without a stop', seen.every(([y, c], i) => !c && (!i || y >= seen[i - 1][0])) && seen.at(-1)[0] - began >= 16, seen.map(s => s[0]).join(' '))
  await page.screenshot({ path: `${out}/plain.png` })
  await page.reload(); await page.waitForSelector('html[data-ready]'); check('the choice is remembered', !await page.locator('#show-events').isChecked() && !await card())
  await page.click('#story'); check('By event brings them back', await page.locator('#show-events').isChecked())
  await page.close()
}
const lapse = async () => {
  const page = await open('year=1944.67&lang=en', { width: 1280, height: 800 }), year = () => page.locator('#year').textContent()
  const reach = (y, ms) => page.waitForFunction(y => document.querySelector('#year').textContent === y, y, { timeout: ms }).then(() => true, () => false)
  for (let i = 0; i < 3; i++) await page.click('#faster')
  await page.click('#events-open'); await page.locator('#events button', { hasText: '1950' }).click(); await page.click('#events-open')
  check('the time-lapse begins', await reach('1949', 12000)); await page.click('#play'); const y = await year(); await page.waitForTimeout(1200); check('it can be stopped', await year() === y, y)
  await page.click('#play'); check('Play goes on with the building', await reach('1950', 9000) && await page.locator('#card h2').textContent() === 'Maracanã')
  await page.screenshot({ path: `${out}/lapse.png` }); await page.close()
}
const region = async () => {
  const page = await open('year=1868.8&lang=en', { width: 1280, height: 800 }), text = id => page.locator(id).textContent()
  check('begins in the city', await text('#city') === 'Rio de Janeiro')
  await page.click('#next'); await page.waitForFunction(() => document.querySelector('#city').textContent !== 'Rio de Janeiro', null, { timeout: 8000 }).catch(() => {})
  check('an event beyond the city opens its map', await text('#city') === 'Rio, São Paulo and Minas' && await text('#card h2') === 'The railway into Minas Gerais')
  await page.waitForTimeout(5500); const laying = Number(await text('#year')); check('the track is laid year by year', laying >= 1869 && laying < 1875, laying)
  check('towns have names', await page.locator('#labels span:visible', { hasText: 'Barra do Piraí' }).count() === 1)
  await page.waitForFunction(() => document.querySelector('#year').textContent === '1875', null, { timeout: 15000 }).catch(() => {}); await page.waitForTimeout(400); await page.screenshot({ path: `${out}/region.png` })
  await page.selectOption('#language', 'pt'); check('the map speaks Portuguese', await text('#city') === 'Rio, São Paulo e Minas' && await text('#region') === 'Voltar à cidade')
  const ms = await page.evaluate(async () => { const times = []; let t = performance.now(); for (let i = 0; i < 60; i++) { await new Promise(requestAnimationFrame); const n = performance.now(); times.push(n - t); t = n } return times.sort((a, b) => a - b)[30] }); console.log('     time between frames on the map', ms.toFixed(0), 'ms')
  await page.click('#region'); await page.waitForTimeout(1500); check('back to the city', await text('#city') === 'Rio de Janeiro' && await page.locator('#labels span:visible', { hasText: 'Barra do Piraí' }).count() === 0)
  // Two steps in a row: only the last one counts.
  await page.fill('#slider', '1874'); await page.click('#next'); await page.click('#next'); await page.click('#previous'); await page.click('#previous'); await page.waitForTimeout(3000)
  check('quick steps end at the last one', await text('#card h2') === 'Os bondes mudam a cidade' && await text('#city') === 'Rio de Janeiro', `${await text('#card h2')} / ${await text('#city')}`)
  await page.close()
}
const small = async () => {
const phone = await open('year=1922&lang=pt', { width: 390, height: 844 }); await phone.waitForTimeout(700); await phone.screenshot({ path: `${out}/phone.png` })
check('no sideways scroll on a phone', await phone.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
const card = await phone.locator('#card').boundingBox(), foot = await phone.locator('#time').boundingBox()
check('a small card low on the left of a phone', card.x < 20 && card.width < 250 && card.height < 160 && foot.y - card.y - card.height < 20, JSON.stringify(card))
check('the card can be scrolled', await phone.locator('#card').evaluate(c => { c.scrollTop = 60; const x = c.querySelector('.close').getBoundingClientRect(), r = c.getBoundingClientRect(); return c.scrollTop > 0 && x.top >= r.top - 1 && x.bottom <= r.bottom }))
await phone.click('#menu'); check('the other buttons are behind one', await phone.locator('#language').isVisible() && await phone.locator('#home').isVisible())
await phone.screenshot({ path: `${out}/phone-menu.png` })
for (const id of ['play', 'slower', 'faster', 'story', 'years', 'language', 'show-events', 'show-card', 'music', 'cities']) check(`${id} is within reach on a phone`, await phone.evaluate(id => { const r = document.getElementById(id).getBoundingClientRect(); return r.width > 14 && r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight }, id))
}
const cities = async () => {
  const page = await open('year=1711&lang=en', { width: 1280, height: 800 }), text = id => page.locator(id).textContent(), ready = () => page.waitForSelector('html[data-ready]')
  const other = async id => { await Promise.all([page.waitForURL(u => u.searchParams.get('city') === id), page.selectOption('#cities', id)]); await ready(); await page.waitForTimeout(500) }
  for (const id of ['rio', 'saopaulo']) { await page.goto(`${url}/?city=${id}&lang=en`); await ready(); check(`${id} opens in 1530`, await text('#year') === '1530' && await page.locator('#card').isVisible(), await text('#year')) }
  await page.goto(`${url}/?year=1711&lang=en`); await ready()
  check('three cities to choose from', await page.locator('#cities option').count() === 3 && await page.locator('#cities').inputValue() === 'rio')
  await page.fill('#slider', '1903'); await other('saopaulo')
  check('the other city opens in the same year', await text('#city') === 'São Paulo' && await text('#year') === '1903' && await page.locator('#cities').inputValue() === 'saopaulo', `${await text('#city')} ${await text('#year')}`)
  await page.screenshot({ path: `${out}/cities.png` })
  await page.fill('#slider', '1938'); await page.waitForTimeout(900); await page.reload(); await ready(); check('a reload keeps city and year', await text('#city') === 'São Paulo' && await text('#year') === '1938', await text('#year'))
  await other('rio'); check('and back in the year reached there', await text('#city') === 'Rio de Janeiro' && await text('#year') === '1938', await text('#year'))
  await page.goBack(); await page.waitForURL(u => u.searchParams.get('city') === 'saopaulo'); await ready(); await page.waitForTimeout(500)
  check('the Back button returns to the city before', await text('#city') === 'São Paulo' && await text('#year') === '1938' && await page.locator('#cities').inputValue() === 'saopaulo', `${await text('#city')} ${await text('#year')}`)
  await page.goto(`${url}/?city=rio&year=1711&lang=en`); await ready(); await other('maringa'); check('a younger city opens in its first year', await text('#city') === 'Maringá' && await text('#year') === '1920', await text('#year'))
  await page.goto(`${url}/?city=saopaulo&year=1974.7&lang=en`); await ready(); check('of two events in a year the right one opens', await text('#card h2') === 'The first metro in Brazil', await text('#card h2'))
  await page.selectOption('#language', 'pt'); await other('rio'); check('the language comes along', await page.evaluate(() => document.documentElement.lang) === 'pt-BR')
  await page.close()
}
const sound = async () => {
  // Apple's phones do not let a page set the volume of a player: it always reads 1.
  for (const fixed of [false, true]) {
    const page = await browser.newPage({ viewport: { width: 1000, height: 700 } }), kind = fixed ? 'with a fixed volume' : 'on a computer'
    page.on('pageerror', e => errors.push(e.message))
    await page.addInitScript(fixed => {
      const Own = window.Audio; window.players = []; window.Audio = function (...a) { const p = new Own(...a); window.players.push(p); return p }
      if (fixed) Object.defineProperty(HTMLMediaElement.prototype, 'volume', { get: () => 1, set() {} })
    }, fixed)
    const plays = () => page.evaluate(() => window.players.filter(p => p.src && !p.paused).map(p => p.src.split('/').pop().split(/[-.]/)[0]).sort().join()), until = (want, ms) => page.waitForFunction(w => window.players.filter(p => p.src && !p.paused).map(p => p.src.split('/').pop().split(/[-.]/)[0]).sort().join() === w, want, { timeout: ms }).then(() => true, () => false)
    await page.goto(`${url}/?year=1808.19&lang=en`); await page.waitForSelector('html[data-ready]'); await page.mouse.click(700, 300)
    check(`the march of 1808 plays in 1808, ${kind}`, await until('imperial', 6000), await plays())
    await page.fill('#slider', '1530'); check('and stops in 1530', await until('', 1500) || !/imperial/.test(await plays()), await plays())
    check('only the background is left', await until('brejeiro', 5000), await plays())
    await page.fill('#slider', '1807'); await page.click('#years'); const heard = new Set(); for (let i = 0; i < 12; i++) { await page.waitForTimeout(250); for (const p of (await plays()).split(',')) heard.add(p) }
    check('no march while the years run past', !heard.has('imperial'), [...heard].join())
    await page.close()
  }
  const page = await open('year=1808.19&lang=en', { width: 1280, height: 800 }), card = () => page.locator('#card').isVisible()
  await page.click('#show-card'); check('the event card can be switched off', !await card())
  await page.click('#next'); await page.waitForTimeout(3500); check('and stays off at the next event', !await card() && await page.locator('#ticks').isVisible())
  await page.reload(); await page.waitForSelector('html[data-ready]'); check('and after a reload', !await card() && !await page.locator('#show-card').isChecked())
  await page.click('#show-card'); check('and comes back', await card()); await page.close()
}
const donate = async () => {
  const page = await open('year=1922&lang=pt', { width: 390, height: 844 }), code = () => page.locator('#donate textarea').inputValue(), pressed = () => page.locator('#donate [aria-pressed=true]').allTextContents()
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.click('#menu'); await page.click('#donate-open'); await page.waitForTimeout(200)
  check('six amounts', (await page.locator('.amounts button').allTextContents()).join().replace(/\s/g, '') === 'R$1,R$2,R$5,R$10,R$20,R$50')
  for (const reais of [1, 2, 5, 10, 20, 50]) { await page.click(`.amounts [data-value="${reais}"]`); const text = `${reais}.00`; check(`a Pix of R$ ${reais}`, (await code()).includes(`54${String(text.length).padStart(2, '0')}${text}5802BR`)); await page.locator('#donate img').screenshot({ path: `${out}/pix-${reais}.png` }) }
  await page.click('#donate .main'); check('the code is copied', await page.locator('#donate .main').textContent() === 'Copiado' && await page.evaluate(() => navigator.clipboard.readText()) === await code())
  check('the donation card fits a phone', await page.locator('#donate').evaluate(d => { const r = d.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight && d.scrollHeight <= d.clientHeight }))
  await page.screenshot({ path: `${out}/donate-pix.png` })
  // Pages of the test account are offered only under npm run dev, those of the live account everywhere.
  if (await page.locator('.ways').count()) {
    const links = new Set(); await page.click('.ways [data-value=card]')
    for (const reais of [1, 2, 5, 10, 20, 50]) { await page.click(`.amounts [data-value="${reais}"]`); links.add(await page.locator('#donate a').getAttribute('href')) }
    check('a page of Stripe for each amount', links.size === 6 && [...links].every(l => l.startsWith('https://donate.stripe.com/') && l.endsWith('locale=pt-BR')))
    check('the choice stays marked', (await pressed()).length === 2, (await pressed()).join()); await page.screenshot({ path: `${out}/donate-card.png` })
  } else console.log('     no card payment here')
  await page.keyboard.press('Escape'); check('the donation card closes', !await page.locator('#donate').isVisible()); await page.close()
  const wide = await open('year=1922&lang=en', { width: 1100, height: 700 }); await wide.screenshot({ path: `${out}/donate-bar.png` }); await wide.click('#donate-open'); await wide.waitForTimeout(200); check('the copy button is in sight on a low screen', await wide.locator('#donate .main').evaluate(b => b.getBoundingClientRect().bottom <= b.closest('dialog').getBoundingClientRect().bottom)); await wide.screenshot({ path: `${out}/donate-wide.png` }); await wide.close()
}
// Parts can be run apart: node tests/use.mjs OUT story
for (const part of { story: [story], map: [map], small: [small], region: [region], lapse: [lapse], plain: [plain], cities: [cities], sound: [sound], donate: [donate] }[process.argv[3]] ?? [story, map, small, region, lapse, plain, cities, sound, donate]) await part()
check('no errors', !errors.length, errors.join(' | ').slice(0, 400))
await browser.close()
