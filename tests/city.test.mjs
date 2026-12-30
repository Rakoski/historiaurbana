// Checks on every built city: npm test (after npm run city:build <id>)
import test from 'node:test'
import assert from 'node:assert/strict'
import { pix } from '../src/pix.ts'
import { readFileSync, readdirSync, existsSync } from 'node:fs'

const languages = readFileSync(new URL('../src/i18n.ts', import.meta.url), 'utf8').match(/languages = \{(.+?)\}/)[1].match(/\w+(?=:)/g)
const spoken = t => typeof t === 'string' ? t.length > 0 : languages.every(l => t?.[l]?.length)
const tunes = readFileSync(new URL('../src/music.ts', import.meta.url), 'utf8').match(/^  \w+(?=: \{ title)/gm).map(s => s.trim())
const root = new URL('../', import.meta.url)
const read = path => { const b = readFileSync(new URL(path, root)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length) }
for (const { id } of JSON.parse(readFileSync(new URL('public/cities/index.json', root)))) {
  // Every event counts here, also those with "show": false, so that hiding one never breaks the checks.
  const def = { ...JSON.parse(readFileSync(new URL(`public/cities/${id}/city.json`, root))), events: JSON.parse(readFileSync(new URL(`cities/${id}/events.json`, root))) }, g = def.grid, cells = g.n * g.m
  const houses = new Int16Array(read(`public/cities/${id}/houses.bin`)), trees = new Int16Array(read(`public/cities/${id}/trees.bin`)), ground = read(`public/cities/${id}/ground.bin`)
  const land = new Uint8Array(ground, cells * 2, cells), fill = new Uint8Array(ground, cells * 3, cells), cover = new Uint8Array(ground, cells * 4, cells)
  const cell = (x, z) => Math.round((z / g.z1 + 1) / 2 * (g.m - 1)) * g.n + Math.round((x / g.x1 + 1) / 2 * (g.n - 1))

  test(`${id}: files have the sizes the definition promises`, () => {
    assert.equal(ground.byteLength, cells * 5)
    assert.equal(houses.length / 10, def.counts.mapped + def.counts.invented)
    assert.equal(trees.length / 5, def.counts.trees)
  })
  test(`${id}: events are in order, inside the span, and cite a source or ask for review`, () => {
    def.events.forEach((e, i) => {
      assert.ok(e.year >= def.span[0] && e.year <= def.span[1], e.title.en)
      assert.ok(!i || def.events[i - 1].year < e.year, e.title.en)
      assert.ok(e.sources.length || e.review, `${e.title.en} has neither source nor review note`)
    })
  })
  test(`${id}: no more than 25 years pass without an event`, () => {
    def.events.slice(1).forEach((e, i) => assert.ok(Math.floor(e.year) - Math.floor(def.events[i].year) <= 25, `${def.events[i].year} to ${e.year}`))
    // Recent times are better known, so they are told more closely.
    def.events.slice(1).forEach((e, i) => assert.ok(def.events[i].year < 1944 || e.year - def.events[i].year < 16, `${def.events[i].year} to ${e.year}`))
    for (const e of def.events) assert.ok((e.show === undefined || typeof e.show === 'boolean') && (!e.music || tunes.includes(e.music)) && (!e.sound || ['swords', 'muskets', 'guns'].includes(e.sound)), `${e.year}: ${e.show}, ${e.music}, ${e.sound}`)
    for (const e of def.events) assert.ok(e.since === undefined || e.since < e.year, `${e.year}`)
  })
  test(`${id}: every text exists in every language, every source has a title and a link`, () => {
    for (const e of def.events) {
      for (const t of [e.title, e.text, ...e.review ? [e.review] : []]) assert.ok(typeof t === 'object' && spoken(t), `${e.year}: ${JSON.stringify(t)}`)
      for (const s of e.sources) assert.ok(s.title && URL.canParse(s.url), `${e.year}: ${JSON.stringify(s)}`)
    }
    for (const m of def.landmarks) assert.ok(spoken(m.name) && (!m.certainty || spoken(m.certainty)), m.id)
    // Every place that carries a label has its icon, and so its text.
    for (const m of def.landmarks) assert.ok(m.quiet || spoken(m.info), `${m.id} has a label but no info`)
    assert.ok(spoken(def.name) && spoken(def.credits))
  })
  test(`${id}: effects name landmarks that stand at the time`, () => {
    for (const e of def.effects ?? []) {
      assert.ok(e.from < e.to && ['fire', 'battle', 'dust', 'build', 'timelapse', 'parade', 'crowd', 'march', 'boats', 'train', 'tram', 'rails', 'road', 'flights', 'fireworks', 'barricade', 'metro', 'cars', 'cable', 'sail'].includes(e.kind))
      for (const name of [e.landmark, ...e.guns ?? []].filter(Boolean)) {
        const m = def.landmarks.find(m => m.id === name)
        assert.ok(m && m.from <= e.from && (m.to ?? Infinity) >= e.to, `${name} in ${e.from}`)
      }
    }
  })
  test(`${id}: regional maps hold what the events and railways need`, () => {
    for (const e of def.events) assert.ok(!e.region || def.regions.some(r => r.id === e.region), `${e.year}: ${e.region}`)
    for (const { id: name } of def.regions ?? []) {
      const r = JSON.parse(readFileSync(new URL(`public/cities/${id}/region-${name}.json`, root))), b = r.bounds
      assert.equal(read(`public/cities/${id}/region-${name}.bin`).byteLength, r.n ** 2 * 2)
      const inside = ([lon, lat]) => lon >= b.west && lon <= b.east && lat >= b.south && lat <= b.north
      for (const t of [r, ...r.places, ...r.rails ?? [], ...r.trails ?? [], ...r.seas ?? [], ...r.seats ?? []]) assert.ok(spoken(t.name), JSON.stringify(t.name))
      for (const p of [...r.places, ...r.seats ?? []]) assert.ok(inside(p.at), JSON.stringify(p.name))
      for (const w of [...r.trails ?? [], ...r.seas ?? []]) assert.ok(w.along.every(inside) && w.from < w.by, JSON.stringify(w.name))
      for (const l of r.rails ?? []) l.line.forEach((p, i) => assert.ok(inside(p) && (!i || p[2] >= l.line[i - 1][2]), `${l.id}, point ${i}`))
    }
  })
  test(`${id}: landmarks have a valid life`, () => { for (const m of def.landmarks) assert.ok(!m.to || m.to > m.from, m.id) })
  test(`${id}: houses live forwards, and none stands in water that was not yet filled`, () => {
    let wet = 0, early = Infinity
    for (let i = 6; i < houses.length; i += 10) early = Math.min(early, houses[i])
    if (def.founded) assert.ok(early >= def.founded, `a house of ${early}, before the town of ${def.founded}`)
    for (let i = 0; i < houses.length; i += 10) {
      const x = houses[i] / 2, z = houses[i + 1] / 2, first = houses[i + 6], last = houses[i + 7]
      assert.ok(first < last, `house ${i / 10}`)
      const c = cell(x, z)
      if (land[c] < 60 || (fill[c] && cover[c] > 200 && first < def.fills[fill[c] - 1].year)) wet++
    }
    // Piers and jetties of today reach over the water.
    assert.ok(wet / (houses.length / 10) < .005, `${wet} houses in the water`)
  })
  test(`${id}: every raw definition is listed`, () => assert.ok(readdirSync(new URL('cities/', root)).every(d => existsSync(new URL(`public/cities/${d}/city.json`, root)))))
}

test('the Pix code is that of the Banco Central', () => {
  // The example of its manual.
  assert.equal(pix(undefined, { key: '123e4567-e12b-12d1-a456-426655440000', name: 'Fulano de Tal', city: 'BRASILIA' }),
    '00020126580014br.gov.bcb.pix0136123e4567-e12b-12d1-a456-4266554400005204000053039865802BR5913Fulano de Tal6008BRASILIA62070503***63041D3D')
  assert.match(pix(5), /^00020126410014br\.gov\.bcb\.pix0119msrakoski@gmail\.com52040000530398654045\.005802BR/)
})

test('visitors are never sent to a test payment', () => {
  for (const url of Object.values(JSON.parse(readFileSync(new URL('src/stripe.json', root))).live)) assert.match(url, /^https:\/\/donate\.stripe\.com\/(?!test_)/)
})

test('a shared link has its picture', () => {
  const page = readFileSync(new URL('index.html', root), 'utf8'), [, file] = page.match(/og:image" content="https:\/\/historiaurbana\.com\.br\/(.+?)"/)
  // WhatsApp leaves out pictures that are too heavy.
  assert.ok(readFileSync(new URL(`public/${file}`, root)).length < 300_000)
})
