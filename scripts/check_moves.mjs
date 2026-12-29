// node scripts/check_moves.mjs [rio|saopaulo ..] [--routes] : lets every scene of src/people.ts run on the built city and looks
// whether people, trams, trains, cars or boats go through houses, landmarks, water or land. Ends with an error if they do.
// Also that cars drive only where a street is drawn in that year. With --routes, each march that does is led round the houses first: its `along` is rewritten in cities/<id>/city.json and in the
// built copy, and nothing else. Run it after every scripts/build_city.py, which may put houses elsewhere.
import { readFileSync, writeFileSync } from 'node:fs'
import { inflateSync } from 'node:zlib'
import { createServer } from 'vite'

const root = new URL('../', import.meta.url), routes = process.argv.includes('--routes'), asked = process.argv.slice(2).filter(a => !a.startsWith('--'))
/** So many of the tens of thousands of steps of a scene may brush a corner or a bank before it counts. */
const few = 50
const vite = await createServer({ root: root.pathname, server: { middlewareMode: true, ws: false, watch: null }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true } })
const [{ City }, { People }, { landmarks }, { covers, solid, Site }] = await Promise.all(['city', 'people', 'landmarks', 'plan'].map(f => vite.ssrLoadModule(`/src/${f}.ts`)))
globalThis.document ??= { createElement: () => ({ getContext: () => null }) }

function load(id) {
  const read = f => { const b = readFileSync(new URL(`public/cities/${id}/${f}`, root)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length) }
  const def = { ...JSON.parse(readFileSync(new URL(`public/cities/${id}/city.json`, root))), events: [] }, cells = def.grid.n * def.grid.m, ground = read('ground.bin')
  const city = new City(def, Float32Array.from(new Int16Array(ground, 0, cells), v => v / 10), ...[2, 3, 4].map(k => new Uint8Array(ground, cells * k, cells)), new Int16Array(read('far.bin')), new Int16Array(read('houses.bin')), new Int16Array(0), null)
  const { placed } = landmarks(city), h = city.houses, wide = 40, near = new Map()
  for (let k = 0; k < h.length; k += 10) {
    const x = h[k] / 2, z = h[k + 1] / 2, r = Math.hypot(h[k + 3], h[k + 4]) / 20 + 2
    for (let i = Math.floor((x - r) / wide); i <= Math.floor((x + r) / wide); i++) for (let j = Math.floor((z - r) / wide); j <= Math.floor((z + r) / wide); j++) { const q = i * 4096 + j; if (!near.has(q)) near.set(q, []); near.get(q).push(k) }
  }
  const turned = (x, z, cx, cz, a) => [(x - cx) * Math.cos(a) + (z - cz) * Math.sin(a), (z - cz) * Math.cos(a) - (x - cx) * Math.sin(a)]
  /** What stands at a place, `out` metres of room included. A house that is just being built or
      pulled down does not count, nor for a train (`rail`) a station. */
  const stands = (x, z, year, out, but, rail) => {
    for (const k of near.get(Math.floor(x / wide) * 4096 + Math.floor(z / wide)) ?? []) if (h[k + 6] + 1 <= year && h[k + 7] - 1 >= year) { const [u, v] = turned(x, z, h[k] / 2, h[k + 1] / 2, h[k + 2] / 1e4); if (Math.abs(u) < h[k + 3] / 20 + out && Math.abs(v) < h[k + 4] / 20 + out) return 'house' }
    for (const { mark: m } of placed) if (solid(m) && m.id !== but && !(m.kind === 'station' && rail) && m.from <= year && (m.to ?? Infinity) > year) { const [cx, cz] = city.flat(m.at), g = m.exaggerate ?? 1; if (Math.abs(x - cx) + Math.abs(z - cz) < 900 && covers(m, m.size[0] * g, m.size[1] * g, ...turned(x, z, cx, cz, (m.angle ?? 0) * Math.PI / 180), out)) return m.id }
  }
  return { id, def, city, placed, stands, all: def.effects }
}

/** Runs one scene as visitors meet it: found in full swing, begun before their eyes, and ended. Returns how often something was where it cannot be. */
function watch({ def, city, placed, stands }, e) {
  def.effects = [e]
  const people = new People(city, placed), faults = new Map(), begin = city.flat((e.along ?? [e.at?.[0] ?? [0, 0]])[0])
  // A gang comes out of the station where its line begins, and trams come out of a shed beside theirs.
  const own = e.kind === 'rails' ? placed.find(({ mark: m }) => solid(m) && m.from <= e.from && Math.hypot(...city.flat(m.at).map((v, i) => v - begin[i])) < m.size[0])?.mark.id : undefined
  const step = (dt, year, look = true) => {
    city.setYear(year)
    for (const p of placed) p.live?.(year)
    people.update(dt, year, false)
    if (look) for (const group of people.group.children) if (group.visible) for (const mesh of group.children) {
      const foot = /^(body|soldier|gunner|horse|cannon)/.test(mesh.name), wheels = /^(tram|electric|engine|wagon|car$)/.test(mesh.name), boat = mesh.name === 'boat', a = mesh.instanceMatrix?.array
      if (mesh.visible && (foot || wheels || boat)) for (let o = 0; o < mesh.count * 16; o += 16) {
        const x = a[o + 12], y = a[o + 13], z = a[o + 14]
        if (Math.hypot(a[o], a[o + 1], a[o + 2]) < .05 || y < -3 || e.kind === 'tram' && Math.hypot(x - begin[0], z - begin[1]) < 140) continue
        const ground = city.ground(x, z), what = boat ? ground > .4 && 'land' : wheels ? y > ground - 3 && stands(x, z, year, e.kind === 'cars' ? 0 : 1.2, own, e.kind === 'train') : stands(x, z, year, .45, own) || ground <= .4 && 'water'
        if (what) { const at = `${(x / def.grid.kx + def.grid.lon0).toFixed(5)}, ${(def.grid.lat0 - z / def.grid.kz).toFixed(5)} in ${year.toFixed(2)}`, f = faults.get(what) ?? { n: 0, at }; f.n++; faults.set(what, f) }
      }
    }
  }
  if (e.kind === 'cars') for (let year = 1932; year < 2026; year += 6) { step(.02, year, false); for (let t = 0; t < 8; t++) step(.5, year + t / 100, t > 1) }
  else {
    const long = e.to - e.from, mid = e.from + long * .4, slow = Math.min(1, long / 3), rounds = ['tram', 'boats', 'march', 'train', 'metro'].includes(e.kind) ? 260 : 24
    step(.02, mid - 300, false); step(.02, mid, false)
    for (let t = 0; t < rounds; t += .25) step(.25, mid + long * .58 * t / rounds)
    step(.02, e.from - 400, false); step(.05, e.from - .02 * slow, false)
    for (let t = 0; t < 1.5; t += .05) step(.05, e.from + Math.min(3 * t, (mid - e.from) * t / 1.5))
    for (let t = 0, year = e.from + Math.min(4.5, mid - e.from); t < 30; t += .1) step(.1, year)
    step(.05, e.to - .06 * slow, false)
    for (let t = 0; t < 14; t += .1) step(.1, e.to + (t - 1) * .05 * slow)
  }
  people.group.traverse(o => o.geometry?.dispose())
  return [...faults].map(([what, f]) => ({ what, ...f }))
}

/** The years of the streets, from the red of surface.png: 8 bits, three colours, not interlaced. */
function streets(id, span) {
  const b = readFileSync(new URL(`public/cities/${id}/surface.png`, root)), w = b.readUInt32BE(16), h = b.readUInt32BE(20), parts = []
  if (b[24] !== 8 || b[25] !== 2 || b[28]) throw Error(`${id}: surface.png is of another kind`)
  for (let p = 8; p < b.length; p += 12 + b.readUInt32BE(p)) if (b.toString('latin1', p + 4, p + 8) === 'IDAT') parts.push(b.subarray(p + 8, p + 8 + b.readUInt32BE(p)))
  const d = inflateSync(Buffer.concat(parts)), row = w * 3, out = new Uint8Array(w * h)
  let last = new Uint8Array(row)
  for (let j = 0; j < h; j++) {
    const kind = d[j * (row + 1)], line = d.subarray(j * (row + 1) + 1, (j + 1) * (row + 1))
    for (let i = 0; i < row; i++) {
      const a = i < 3 ? 0 : line[i - 3], u = last[i], c = i < 3 ? 0 : last[i - 3], q = a + u - c, [x, y, z] = [Math.abs(q - a), Math.abs(q - u), Math.abs(q - c)]
      line[i] += kind === 1 ? a : kind === 2 ? u : kind === 3 ? (a + u) >> 1 : kind === 4 ? x <= y && x <= z ? a : y <= z ? u : c : 0
    }
    for (let i = 0; i < w; i++) out[j * w + i] = line[i * 3]
    last = line
  }
  return { w, h, year: v => v === 255 ? Infinity : span[0] + (v - 1) / 253 * (span[1] - span[0]), out }
}

/** The stretches of the roads of `cars` where no street is drawn when they begin, but for the bridges that they cross. */
function astray({ id, def, city }, e) {
  const map = streets(id, def.span), g = def.grid, faults = []
  e.roads.forEach((r, k) => {
    const flat = r.along.map(p => city.flat(p)), decks = (r.over ?? []).map(o => def.landmarks.find(m => m.id === o).line.map(p => city.flat(p))), off = []
    let all = 0
    flat.slice(1).forEach(([x1, z1], i) => {
      const [x0, z0] = flat[i], n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 8)
      for (let t = 0; t < n; t++) {
        const x = x0 + (x1 - x0) * t / n, z = z0 + (z1 - z0) * t / n, a = Math.round((x / g.x1 + 1) / 2 * map.w), b = Math.round((z / g.z1 + 1) / 2 * map.h), near = Math.ceil(9 / (2 * g.x1 / map.w))
        let year = Infinity
        for (let v = -near; v <= near; v++) for (let u = -near; u <= near; u++) year = Math.min(year, map.year(map.out[(b + v) * map.w + a + u] ?? 255))
        all++
        if (year > r.from + 2 && !decks.some(l => l.slice(1).some(([c, d], q) => { const [p, s] = l[q], f = Math.max(0, Math.min(1, ((x - p) * (c - p) + (z - s) * (d - s)) / ((c - p) ** 2 + (d - s) ** 2))); return Math.hypot(p + (c - p) * f - x, s + (d - s) * f - z) < 14 }))) off.push([x, z, year])
      }
    })
    if (off.length > 4) { const [x, z] = off[0], late = off.map(o => o[2]).filter(isFinite); faults.push(`road ${k}, from ${r.from}: ${off.length} of ${all} places without a street, first at ${(x / g.kx + g.lon0).toFixed(5)}, ${(g.lat0 - z / g.kz).toFixed(5)}; ${late.length} of them get one by ${late.length ? Math.max(...late).toFixed(0) : '-'}`) }
  })
  return faults
}

/** Metres from every cell to the nearest of the cells that `is` names, by two passes. */
function distance(n, m, cell, is) {
  const d = Float32Array.from({ length: n * m }, (_, k) => is(k) ? 0 : 1e6), far = cell * Math.SQRT2
  const pass = (s, j0, i0) => { for (let q = 0, j = j0; q < m; q++, j += s) for (let p = 0, i = i0; p < n; p++, i += s) for (const [a, b, c] of [[-s, 0, cell], [0, -s, cell], [-s, -s, far], [s, -s, far]]) if (i + a >= 0 && i + a < n && j + b >= 0 && j + b < m) d[j * n + i] = Math.min(d[j * n + i], d[(j + b) * n + i + a] + c) }
  pass(1, 0, 0); pass(-1, m - 1, n - 1)
  return d
}

/** A way for a march from the old first point to the last, on open ground and as near to the old way as the houses allow. */
function lead({ def, city, placed }, e, room) {
  const flat = e.along.map(p => city.flat(p)); city.setYear(e.from + .01)
  const site = new Site(city, placed, flat, 80, e.from, e.to), { n, m, cell, x0, z0 } = site, cellAt = ([x, z]) => Math.floor((z - z0) / cell) * n + Math.floor((x - x0) / cell), at = k => [x0 + (k % n + .5) * cell, z0 + (Math.floor(k / n) + .5) * cell]
  const old = new Set(flat.slice(1).flatMap(([x, z], i) => { const [a, b] = flat[i], l = Math.ceil(Math.hypot(x - a, z - b)) || 1; return Array.from({ length: l + 1 }, (_, t) => cellAt([a + (x - a) * t / l, b + (z - b) * t / l])) }))
  const free = distance(n, m, cell, k => site.cells[k]), off = distance(n, m, cell, k => old.has(k)), cost = k => free[k] < 1.3 ? Infinity : 1 + 5 * Math.max(0, 1 - free[k] / room) ** 2 + Math.min(4, off[k] / 8)
  const open = p => { const [x, z] = p; let best = -1, least = Infinity; for (let k = 0; k < n * m; k++) if (free[k] > 2) { const [a, b] = at(k), d = Math.hypot(a - x, b - z); if (d < least) { least = d; best = k } } return best }
  const [start, end] = [open(flat[0]), open(flat.at(-1))], so = new Float64Array(n * m).fill(Infinity), from = new Int32Array(n * m).fill(-1), queue = [[0, start]]
  if (start < 0 || end < 0) return
  // The cheapest first, from a heap.
  const less = (i, j) => queue[i][0] < queue[j][0], swap = (i, j) => { [queue[i], queue[j]] = [queue[j], queue[i]] }
  const push = v => { let i = queue.push(v) - 1; while (i && less(i, (i - 1) >> 1)) { swap(i, (i - 1) >> 1); i = (i - 1) >> 1 } }
  const pop = () => { swap(0, queue.length - 1); const v = queue.pop(); for (let i = 0; ;) { let c = 2 * i + 1; if (c >= queue.length) return v; if (c + 1 < queue.length && less(c + 1, c)) c++; if (!less(c, i)) return v; swap(i, c); i = c } }
  so[start] = 0
  while (queue.length) {
    const [d, k] = pop()
    if (k === end) break
    if (d > so[k]) continue
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const i = k % n + a, j = Math.floor(k / n) + b, q = j * n + i
      if (i < 0 || j < 0 || i >= n || j >= m) continue
      const v = d + Math.hypot(a, b) * cell * cost(q)
      if (v < so[q]) { so[q] = v; from[q] = k; push([v, q]) }
    }
  }
  if (from[end] < 0) return
  const way = [end]; while (way[0] !== start) way.unshift(from[way[0]])
  /** Fewer points, none of the others more than 1.2 metres off. */
  const thin = p => { const [[a, b], [c, d]] = [p[0], p.at(-1)], l = Math.hypot(c - a, d - b) || 1, w = p.map(([x, z]) => Math.abs((c - a) * (z - b) - (d - b) * (x - a)) / l), i = w.indexOf(Math.max(...w)); return p.length < 3 || w[i] < 1.2 ? [p[0], p.at(-1)] : [...thin(p.slice(0, i + 1)).slice(0, -1), ...thin(p.slice(i))] }
  const line = thin(way.map(at)), g = def.grid
  // A gate stays where it is.
  if (site.at(...flat[0]) === 1) line.unshift(flat[0])
  if (site.at(...flat.at(-1)) === 1) line.push(flat.at(-1))
  return line.map(([x, z]) => [+(x / g.kx + g.lon0).toFixed(5), +(g.lat0 - z / g.kz).toFixed(5)])
}

/** Puts a new line in place of the old one and leaves every other letter of the file as it is. */
function rewrite(id, e) {
  for (const file of [`cities/${id}/city.json`, `public/cities/${id}/city.json`]) {
    const url = new URL(file, root), text = readFileSync(url, 'utf8'), found = [...text.matchAll(new RegExp(`("kind": "march", "from": ${String(e.from).replace('.', '\\.')}(?:\\.0)?, [^{}]*?"along": )\\[\\[.*?\\]\\]`, 'g'))]
    if (found.length !== 1) throw Error(`${file}: ${found.length} marches from ${e.from}`)
    const [{ index, 0: all, 1: head }] = found, next = text.slice(0, index) + head + `[${e.along.map(p => `[${p.join(', ')}]`).join(', ')}]` + text.slice(index + all.length)
    JSON.parse(next); writeFileSync(url, next)
  }
}

let wrong = 0
for (const id of asked.length ? asked : JSON.parse(readFileSync(new URL('public/cities/index.json', root))).map(c => c.id)) {
  const world = load(id)
  for (const e of world.all) {
    if (['fire', 'battle', 'dust', 'fireworks', 'flights', 'road', 'cable', 'sail'].includes(e.kind)) continue
    const bad = () => watch(world, e).filter(f => f.n > few)
    let faults = bad()
    if (faults.length && routes && e.kind === 'march') {
      const before = e.along
      for (const room of [(e.width ?? 9) / 2 + 1, 4, 2.5]) { const along = lead(world, { ...e, along: before }, room); if (along) { e.along = along; faults = bad(); if (!faults.length) break } }
      if (faults.length) e.along = before
      else { rewrite(id, e); console.log(`${id}: march of ${e.from} led round the houses`) }
    }
    if (e.kind === 'cars') for (const f of astray(world, e)) { wrong++; console.log(`${id}: cars on ${f}`) }
    for (const f of faults) { wrong++; console.log(`${id}: ${e.kind} of ${e.from} goes through ${f.what}, ${f.n} times, first at ${f.at}`) }
  }
  console.log(`${id}: ${world.all.length} effects looked at`)
}
await vite.close()
process.exit(wrong ? 1 : 0)
