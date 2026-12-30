import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { City, Landmark } from './city'
import { afloat, assembled, christ, footing, galleon, galleonPlace, shipyard, stadium, terminal } from './assembled'

// Simple models, one builder per `kind` in the city definition. Inside a model x runs along its length and y is up.

type Part = T.BufferGeometry
const paint = (g: Part, color: string) => {
  const plain = g.index ? g.toNonIndexed() : g, c = new T.Color(color), n = plain.attributes.position.count, a = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) c.toArray(a, i * 3)
  plain.setAttribute('color', new T.BufferAttribute(a, 3)); plain.deleteAttribute('uv')
  return plain
}
const box = (l: number, h: number, w: number, x: number, y: number, z: number, color: string) => paint(new T.BoxGeometry(l, h, w).translate(x, y + h / 2, z), color)
const tube = (r1: number, r2: number, h: number, x: number, y: number, z: number, color: string, sides = 16) => paint(new T.CylinderGeometry(r1, r2, h, sides).translate(x, y + h / 2, z), color)
const dome = (r: number, h: number, x: number, y: number, z: number, color: string) => paint(new T.SphereGeometry(r, 18, 9, 0, 2 * Math.PI, 0, Math.PI / 2).scale(1, h / r, 1).translate(x, y, z), color)
const gable = (l: number, h: number, w: number, x: number, y: number, z: number, color: string) => {
  const s = new T.Shape([new T.Vector2(-w / 2, 0), new T.Vector2(w / 2, 0), new T.Vector2(0, h)])
  return paint(new T.ExtrudeGeometry(s, { depth: l, bevelEnabled: false }).rotateY(Math.PI / 2).translate(x - l / 2, y, z), color)
}
/** A wall along a line of corners. */
const wall = (corners: [number, number][], h: number, thick: number, color: string) => corners.map(([x, z], i) => {
  const [u, v] = corners[(i + 1) % corners.length], l = Math.hypot(u - x, v - z)
  return paint(new T.BoxGeometry(l + thick, h + 6, thick).rotateY(-Math.atan2(v - z, u - x)).translate((x + u) / 2, h / 2 - 3, (z + v) / 2), color)
})
const white = '#efe8d8', stone = '#b9ab91', tile = '#a4573a', slate = '#6f7a80', wood = '#6b4a30', thatch = '#a08a55', sail = '#e9e2cf'

export function ship(size: number) {
  const s = size / 40, parts = [
    paint(new T.CylinderGeometry(1, .55, 1, 10).scale(19 * s, 6 * s, 5 * s).translate(0, 2 * s, 0), wood),
    box(10 * s, 4 * s, 8 * s, -13 * s, 4 * s, 0, wood), paint(new T.CylinderGeometry(.3 * s, .5 * s, 16 * s, 5).rotateZ(-1.15).translate(23 * s, 8 * s, 0), wood),
  ]
  for (const [x, h] of [[-11, 24], [0, 32], [11, 27]]) {
    parts.push(tube(.3 * s, .5 * s, h * s, x * s, 4 * s, 0, wood, 5))
    for (const [at, high, wide] of [[.25, .3, 15], [.6, .24, 11]]) parts.push(box(1 * s, h * high * s, wide * s, (x + 1) * s, (4 + h * at) * s, 0, sail))
  }
  return parts
}

/** A battleship of about 1910, `size` metres long: turrets fore and aft and on the sides, two funnels, masts. */
export function dreadnought(size: number) {
  const s = size / 100, grey = '#8d9496', deck = '#a99a7c', dark = '#5d6568', parts = [
    paint(new T.CylinderGeometry(1, .82, 1, 14).scale(50 * s, 8 * s, 7.6 * s).translate(0, 1 * s, 0), grey), paint(new T.CylinderGeometry(1, 1, 1, 14).scale(48.5 * s, .5 * s, 7 * s).translate(0, 5.1 * s, 0), deck),
    box(34 * s, 4 * s, 9 * s, 0, 5 * s, 0, grey), box(9 * s, 4 * s, 7 * s, 11 * s, 9 * s, 0, grey),
  ]
  for (const x of [2, -7]) parts.push(tube(1.5 * s, 1.7 * s, 11 * s, x * s, 9 * s, 0, dark, 10))
  for (const [x, h] of [[13, 27], [-13, 20]]) parts.push(tube(.35 * s, .7 * s, h * s, x * s, 6 * s, 0, dark, 6), box(3 * s, 1.6 * s, 3 * s, x * s, (h * .72 + 6) * s, 0, grey))
  for (const [x, y, z, way] of [[32, 5.3, 0, 1], [24, 8, 0, 1], [6, 5.3, 6, 1], [-6, 5.3, -6, -1], [-24, 8, 0, -1], [-32, 5.3, 0, -1]]) {
    parts.push(tube(3 * s, 3.2 * s, (y > 6 ? 5.4 : 2.7) * s, x * s, (y > 6 ? 5.3 : y) * s, z * s, grey, 10))
    for (const g of [-1, 1]) parts.push(box(8 * s, .7 * s, .7 * s, (x + way * 6) * s, (y + 1.2) * s, (z + g) * s, dark))
  }
  return parts
}

/** A long dugout with a tilt over its load and men at the oars. */
export function canoe(size: number) {
  const s = size / 40, parts = [paint(new T.CylinderGeometry(1, .5, 1, 8).scale(21 * s, 3.4 * s, 3.2 * s).translate(0, 1.4 * s, 0), wood),
    paint(new T.CylinderGeometry(3.1 * s, 3.1 * s, 13 * s, 10, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).translate(-8 * s, 3 * s, 0), thatch)]
  for (let i = 0; i < 5; i++) for (const z of [-1, 1]) parts.push(box(1.4 * s, 4.4 * s, 1.4 * s, (2 + i * 3.4) * s, 2.6 * s, z * 1.2 * s, '#8a5a3c'), paint(new T.BoxGeometry(.4 * s, .4 * s, 7 * s).rotateX(z * .45).translate((2.8 + i * 3.4) * s, 3.4 * s, z * 4.4 * s), '#c9a36b'))
  return parts
}

/** Where the ships of a fleet lie, turned with it, in metres. Those that would stand on land are left out. */
export function shipPlaces(m: Landmark, city: City) {
  const n = m.count ?? 5, [l, w] = m.size!, a = (m.angle ?? 0) * Math.PI / 180, [x0, z0] = city.flat(m.at)
  return Array.from({ length: n }, (_, i) => {
    // A loose double line.
    const u = ((i + .5) / n - .5) * l, v = (i % 2 ? .3 : -.3) * w + Math.sin(i * 12.9) * w * .16
    return { i, u, v, x: x0 + u * Math.cos(a) - v * Math.sin(a), z: z0 + u * Math.sin(a) + v * Math.cos(a) }
  }).filter(s => city.ground(s.x, s.z) <= -3)
}

/** A flat shape that lies on the ground, cut up so that it can follow it. */
function sheet(corners: [number, number][], up: (x: number, z: number) => number, color: string, finest = 26) {
  const at: number[] = [], v = corners.map(c => new T.Vector2(...c))
  const lay = (a: T.Vector2, b: T.Vector2, c: T.Vector2) => {
    const [ab, bc, ca] = [a.distanceTo(b), b.distanceTo(c), c.distanceTo(a)], most = Math.max(ab, bc, ca)
    if (most <= finest) return void at.push(a.x, up(a.x, a.y), a.y, c.x, up(c.x, c.y), c.y, b.x, up(b.x, b.y), b.y)
    if (most === ab) { const m = a.clone().lerp(b, .5); lay(a, m, c); lay(m, b, c) } else if (most === bc) { const m = b.clone().lerp(c, .5); lay(a, b, m); lay(a, m, c) } else { const m = c.clone().lerp(a, .5); lay(a, b, m); lay(m, b, c) }
  }
  if (!T.ShapeUtils.isClockWise(v)) for (const [i, j, k] of T.ShapeUtils.triangulateShape(v, [])) lay(v[i], v[j], v[k])
  else { v.reverse(); for (const [i, j, k] of T.ShapeUtils.triangulateShape(v, [])) lay(v[i], v[j], v[k]) }
  return paint(new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(at, 3)).setAttribute('normal', new T.Float32BufferAttribute(at.length, 3)), color)
}

/** What lies around the runways: concrete aprons, taxiways with their yellow line, roads, car parks, hangars and parked aeroplanes. In metres of the city. */
function airfield(m: Landmark, city: City) {
  const parts: Part[] = [], plan = m.plan!, flat = (g: [number, number][]) => g.map(p => city.flat(p)), over = (up: number) => (x: number, z: number) => Math.max(.8, city.ground(x, z)) + up
  const strip = (line: [number, number][], wide: number, up: number, tone: string) => line.forEach(([x, z], i) => {
    if (wide > 4) parts.push(sheet(Array.from({ length: 10 }, (_, k): [number, number] => [x + Math.cos(k * .6283) * wide / 2, z + Math.sin(k * .6283) * wide / 2]), over(up), tone))
    if (!i) return
    const [px, pz] = line[i - 1], d = Math.hypot(x - px, z - pz), u = -(z - pz) / d * wide / 2, v = (x - px) / d * wide / 2, n = Math.ceil(d / 24)
    for (let k = 0; k < n; k++) { const [ax, az, bx, bz] = [px + (x - px) * k / n, pz + (z - pz) * k / n, px + (x - px) * (k + 1) / n, pz + (z - pz) * (k + 1) / n]; parts.push(sheet([[ax + u, az + v], [bx + u, bz + v], [bx - u, bz - v], [ax - u, az - v]], over(up), tone)) }
  })
  for (const g of plan.aprons ?? []) parts.push(sheet(flat(g), over(.6), '#b4b3ab'))
  for (const g of plan.taxiways ?? []) { const l = flat(g); strip(l, 24, .72, '#7b7c79'); strip(l, 1.3, .95, '#d6b443') }
  for (const g of plan.roads ?? []) strip(flat(g), 9, .8, '#55585a')
  for (const g of plan.parks ?? []) {
    const q = flat(g), up = over(.7), inside = (x: number, z: number) => q.reduce((hit, [ax, az], i) => { const [bx, bz] = q[(i + 1) % q.length]; return az > z !== bz > z && x < (bx - ax) * (z - az) / (bz - az) + ax ? !hit : hit }, false)
    parts.push(sheet(q, up, '#6a6c6c'))
    const [x0, z0] = q[0], a = Math.atan2(q.at(-1)![1] - z0, q.at(-1)![0] - x0), tones = ['#d3d1ca', '#8f4f45', '#56697c', '#bdb08a', '#8b9090', '#e3e1da']
    for (let i = -60; i < 60; i++) for (let j = -24; j < 24; j++) { const u = i * 4.2, v = j * 9 + (j & 1) * 2.4, x = x0 + u * Math.cos(a) - v * Math.sin(a), z = z0 + u * Math.sin(a) + v * Math.cos(a); if (inside(x, z) && Math.abs(Math.sin(i * 12.9 + j * 78.2) * 43758.5) % 1 < .5) parts.push(paint(new T.BoxGeometry(2.2, 1.9, 5).rotateY(-a).translate(x, up(x, z) + 1, z), tones[(i * 7 + j * 3 + 900) % 6])) }
  }
  /** Walls round an outline and a flat roof. */
  const block = (q: [number, number][], y: number, h: number, tone: string, top: string) => { const n = q.length; for (let i = 0; i < n; i++) { const [ax, az] = q[i], [bx, bz] = q[(i + 1) % n], g = new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute([ax, y - 6, az, bx, y - 6, bz, bx, y + h, bz, ax, y - 6, az, bx, y + h, bz, ax, y + h, az], 3)); g.setAttribute('normal', new T.Float32BufferAttribute(18, 3)); parts.push(paint(g, tone)) } parts.push(sheet(q, () => y + h, top, 1e4)) }
  const middle = (q: [number, number][]): [number, number] => [q.reduce((s, p) => s + p[0], 0) / q.length, q.reduce((s, p) => s + p[1], 0) / q.length], swell = (q: [number, number][], k: number) => { const [cx, cz] = middle(q); return q.map(([x, z]): [number, number] => [cx + (x - cx) * k, cz + (z - cz) * k]) }
  for (const g of plan.hangars ?? []) {
    const q = flat(g), y = over(0)(...middle(q))
    if (q.length !== 4) { block(q, y, 14, '#b9b6ab', '#8f9698'); continue }
    // A round roof over the shorter side, and doors at one end.
    const [a, b, c, d] = Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]) < Math.hypot(q[2][0] - q[1][0], q[2][1] - q[1][1]) ? q : [q[1], q[2], q[3], q[0]], wide = Math.hypot(b[0] - a[0], b[1] - a[1]), long = Math.hypot(c[0] - b[0], c[1] - b[1]), [cx, cz] = middle(q), turn = -Math.atan2(c[1] - b[1], c[0] - b[0])
    block([a, b, c, d], y, 11, '#c3bfb3', '#8f9698')
    parts.push(paint(new T.CylinderGeometry(wide / 2, wide / 2, long, 16, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).scale(1, .24, 1).rotateY(turn).translate(cx, y + 11, cz), '#9aa3a5'), paint(new T.BoxGeometry(long + .8, 9, wide * .8).rotateY(turn).translate(cx, y + 4.5, cz), '#59666d'))
  }
  for (const g of plan.buildings ?? []) { const q = flat(g), y = over(0)(...middle(q)); block(q, y, m.height, '#c4bfb1', '#dedacd'); for (const h of [.32, .72]) { const s = swell(q, 1.004); s.forEach(([ax, az], i) => { const [bx, bz] = s[(i + 1) % s.length], d = Math.hypot(bx - ax, bz - az); if (d > 6) parts.push(paint(new T.BoxGeometry(d - 2, m.height * .2, 1.6).rotateY(-Math.atan2(bz - az, bx - ax)).translate((ax + bx) / 2, y + m.height * h, (az + bz) / 2), '#46545d')) }) } }
  for (const [i, [lon, lat, a]] of (plan.planes ?? []).entries()) { const [x, z] = city.flat([lon, lat]); for (const p of jet(['#2d5a8c', '#b5493a', '#c08a2c', '#2f6b52'][i % 4])) parts.push(p.scale(1.15, 1.15, 1.15).rotateY(-a * Math.PI / 180).translate(x, over(1)(x, z), z)) }
  return parts
}

/** A point on a cable that hangs from `a` to `b`. */
export const hang = (a: T.Vector3, b: T.Vector3, t: number) => { const p = a.clone().lerp(b, t); p.y -= a.distanceTo(b) * .12 * t * (1 - t); return p }

/** A bridge or cable through points of [x, height, z]. */
function along(points: T.Vector3[], wide: number, thick: number, color: string) {
  return points.slice(1).map((b, i) => {
    const a = points[i], d = b.clone().sub(a), g = new T.BoxGeometry(thick === wide ? d.length() : d.length() + 4, thick, wide)
    g.rotateZ(Math.atan2(d.y, Math.hypot(d.x, d.z))).rotateY(-Math.atan2(d.z, d.x)).translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2)
    return paint(g, color)
  })
}

const kinds: Record<string, (m: Landmark, l: number, w: number, city: City) => Part[]> = {
  fort(m, l, w) {
    const q: [number, number][] = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, z]) => [x * l / 2, z * w / 2]), b = Math.min(l, w) * .17
    return [...wall(q, m.height, 5, stone), ...q.map(([x, z]) => tube(b * .8, b, m.height + 7.5, x, -6, z, stone, 5)),
      box(l * .92, m.height * .55 + 4, w * .92, 0, -4, 0, '#c9bd98'),
      // Guns under domes of steel in a fort of the twentieth century, a house in an older one.
      ...m.dome ? [[-.24, .15], [.18, .22]].flatMap(([x, r]) => [dome(w * r, w * r * .5, l * x, m.height * .55, 0, '#8d9496'), ...[-1, 1].map(s => box(w * r * 1.4, 1.1, 1.1, l * x + w * r * 1.5, m.height * .55 + 2, s * 2, '#5d6568'))]) : [box(l * .4, 5, w * .22, -l * .1, m.height * .55, 0, white), gable(l * .42, 3, w * .25, -l * .1, m.height * .55 + 5, 0, tile)]]
  },
  village(m, l, _w, city) {
    const parts: Part[] = [], [x0, z0] = city.flat(m.at), here = (x: number, z: number) => city.ground(x0 + x, z0 + z) - city.ground(x0, z0)
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * 2 * Math.PI, half = new T.CylinderGeometry(5.5, 5.5, 26, 10, 1, false, 0, Math.PI).rotateX(-Math.PI / 2).rotateZ(Math.PI / 2 + Math.PI / 2)
      parts.push(paint(half.rotateY(Math.PI / 2 - a + Math.PI / 2).translate(Math.cos(a) * l * .42, here(Math.cos(a) * l * .42, Math.sin(a) * l * .42) - .5, Math.sin(a) * l * .42), thatch))
    }
    for (let i = 0; i < 40; i++) { const a = i / 40 * 2 * Math.PI; parts.push(tube(.35, .45, m.height - 1, Math.cos(a) * l * .68, here(Math.cos(a) * l * .68, Math.sin(a) * l * .68) - 1.5, Math.sin(a) * l * .68, wood, 4)) }
    return parts
  },
  camp(m, l, w) {
    // A single hut, open under the eaves, with a yard of stakes.
    if (m.count === 1) return [box(l, 5, w, 0, -2.4, 0, '#c9b48c'), box(1.8, 2.1, .3, 0, 0, w / 2 + .1, '#3a2c22'), gable(l + 2.4, m.height * .62, w + 2.6, 0, 2.5, 0, thatch), box(.6, .6, 3, l / 2 + 4, 1.9, 0, wood), box(.6, 6, .6, l / 2 + 4, -2, 0, wood)]
    const q: [number, number][] = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, z]) => [x * l / 2, z * w / 2]), parts = wall(q, 3.5, .8, wood)
    for (let i = 0; i < 9; i++) { const x = (i % 3 - 1) * l * .28, z = (Math.floor(i / 3) - 1) * w * .29; parts.push(box(11, 6, 6, x, -3, z, '#c9b48c'), gable(12.5, m.height * .7, 8, x, 3, z, thatch)) }
    return parts
  },
  church(m, l, w) {
    const white = m.tone ?? '#efe8d8', h = m.height, parts = [box(l, h + 5, w * .72, 0, -5, 0, white), gable(l, h * .4, w * .76, 0, h, 0, m.tone ? slate : tile)]
    for (let i = 0; i < (m.towers ?? 1); i++) {
      const z = (m.towers === 1 ? 1 : i ? 1 : -1) * w * .36, t = w * .24
      parts.push(box(t, h * 1.65 + 5, t, l / 2 - t / 2, -5, z, white), paint(new T.ConeGeometry(t * .72, h * .4, 4, 1).rotateY(Math.PI / 4).translate(l / 2 - t / 2, h * 1.85, z), slate))
    }
    // The front: a door, a window over it, a cross; long windows along both sides.
    parts.push(box(.5, h * .42, w * .13, l / 2 + .1, 0, 0, '#4a3324'), box(.5, h * .2, w * .1, l / 2 + .1, h * .62, 0, '#46545d'), box(.5, 3.4, .5, l / 2 - .6, h * 1.38, 0, '#d9c58a'), box(.5, .5, 2, l / 2 - .6, h * 1.38 + 1.9, 0, '#d9c58a'))
    for (let i = 0, n = Math.max(2, Math.floor(l / 8)); i < n; i++) for (const s of [-1, 1]) parts.push(box(1.5, h * .34, .4, ((i + .5) / n - .5) * l * .84 - l * .06, h * .46, s * w * .36, '#46545d'))
    if (m.dome) {
      const r = w * .28, top = m.dome - r * 1.9
      parts.push(tube(r, r, top - h + 4, -l * .12, h - 2, 0, white), dome(r * 1.05, r * 1.35, -l * .12, top + 2, 0, '#a9b0ac'), tube(r * .16, r * .2, r * .5, -l * .12, top + r * 1.3, 0, white, 8))
    }
    return parts
  },
  palace(m, l, w) {
    const h = m.height, small = Math.min(l, w) < 32, t = Math.min(l, w) * .26, parts: Part[] = [], white = m.tone ?? '#efe8d8', trim = '#fbf5e6'
    // Round a court, or if small under one roof.
    if (small) { const r = Math.min(l, w) / 2, k = r * .45, long = l >= w; parts.push(box(l, h + 5, w, 0, -5, 0, white), ...[[l + 1, w + 1, long ? l - w + 1 : 1, long ? 1 : w - l + 1]].map(([a, b, c, d]) => { const p = [[-a, 0, -b], [a, 0, -b], [a, 0, b], [-a, 0, b], [-c, k, -d], [c, k, -d], [c, k, d], [-c, k, d]], v = [0, 4, 5, 0, 5, 1, 1, 5, 6, 1, 6, 2, 2, 6, 7, 2, 7, 3, 3, 7, 4, 3, 4, 0, 4, 7, 6, 4, 6, 5]; return paint(new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(v.flatMap(q => [p[q][0] / 2, h + p[q][1], p[q][2] / 2]), 3)).setAttribute('normal', new T.Float32BufferAttribute(v.length * 3, 3)), tile) })) }
    else {
      for (const [a, b, x, z] of [[l, t, 0, -w / 2 + t / 2], [l, t, 0, w / 2 - t / 2]]) parts.push(box(a, h + 5, b, x, -5, z, white), gable(a, t * .3, b * 1.06, x, h, z, tile))
      for (const s of [-1, 1]) parts.push(box(t, h + 5, w - 1, s * (l - t) / 2, -5, 0, white), paint(gable(w, t * .3, t * 1.06, 0, h, 0, tile).rotateY(Math.PI / 2).translate(s * (l - t) / 2, 0, 0), tile))
    }
    parts.push(box(l + 1, .7, w + .6, 0, h - .8, 0, trim))
    if (!small) parts.push(box(l - t * 2, .75, w - t * 2, 0, h - .82, 0, '#b8ad97'))
    // Rows of windows on every side, a door in the middle of the front, which looks to +z.
    if (m.gate) parts.push(box(t * 1.5, h * 1.08 + 5, 3, 0, -5, w / 2 + .6, white), paint(gable(4, h * .5, t * 1.6, 0, h * 1.08, 0, white).rotateY(Math.PI / 2).translate(0, 0, w / 2 + .4), white), box(5, 6, .6, 0, 0, w / 2 + 2.2, '#3a2c22'))
    else parts.push(box(4.4, Math.min(6, h * .5), .6, 0, 0, w / 2 + .2, '#3a2c22'), box(l * .24, .7, 1.4, 0, Math.min(6.6, h * .55), w / 2 + .4, trim))
    const floors = Math.max(1, Math.round(h / 5.4)), high = h / floors
    for (let k = 0; k < floors; k++) for (const [long, deep, turned] of [[l, w, false], [w, l, true]] as const) for (const s of [-1, 1]) { const n = Math.floor(long / 5.6); for (let i = 0; i < n; i++) { const u = (i + .5) / n * long - long / 2, v = s * deep / 2; if (!turned && s > 0 && Math.abs(u) < (m.gate ? t * .8 : k ? 0 : 3.4)) continue; parts.push(turned ? box(.5, high * .5, 1.7, v, k * high + high * .24, u, '#4a4038') : box(1.7, high * .5, .5, u, k * high + high * .24, v, '#4a4038')) } }
    if (m.towers) parts.push(box(t, h * 1.9, t, 0, 0, 0, white), paint(new T.ConeGeometry(t * .72, h, 8).translate(0, h * 2.4, 0), '#7fa08e'))
    if (m.dome) parts.push(box(l * .5, h, w * .7, 0, 0, 0, white), dome(w * .24, m.dome - h, l * .1, h, 0, '#7fa08e'))
    return parts
  },
  aqueduct(m, l, w, city) {
    // The top is level; the arches reach down to the ground, whatever its height.
    const parts: Part[] = [], n = Math.round(l / 15.2), step = l / n, a = (m.angle ?? 0) * Math.PI / 180, [x0, z0] = city.flat(m.at), base = city.ground(x0, z0)
    for (let i = 0; i <= n; i++) {
      const x = -l / 2 + i * step, y = Math.min(m.height - 3, city.ground(x0 + x * Math.cos(a), z0 + x * Math.sin(a)) - base)
      parts.push(box(step * .28, m.height - Math.min(y, 0) + 5, w, x, Math.min(y, 0) - 5, 0, white))
    }
    for (const y of [m.height * .42, m.height - 2]) parts.push(box(l, 1.7, w, 0, y, 0, white))
    // At both ends it runs into solid walls.
    for (const s of [-1, 1]) parts.push(box(step * 1.1, m.height + 14, w, s * (l - step * 1.1) / 2, -14, 0, white))
    return parts
  },
  pier: (m, l, w) => [box(l, m.height + 4, w, 0, -4, 0, stone)],
  /** Two rows of stands along the avenue, and the arch over the square at its end. */
  sambadrome(m, l, w) {
    const parts: Part[] = [box(l, 1, 14, 0, -.6, 0, '#dcd8cf')], pale = '#eceae3', n = 5, pitch = l * .141, long = pitch * .72, first = -l / 2 + pitch * .5
    const bank = (x: number, s: number, long: number) => { for (let k = 0; k < 6; k++) parts.push(box(long, 2, 4.2, x, m.height * (.22 + k * .13), s * (13 + k * 4), k % 2 ? pale : '#d6d3ca')); for (const e of [-.4, 0, .4]) parts.push(box(2.4, m.height * .95, 3, x + e * long, -2, s * 31, pale), box(2.4, m.height * .5, 3, x + e * long, -2, s * 17, pale)) }
    for (const s of [-1, 1]) { for (let i = 0; i < n; i++) bank(first + i * pitch, s, long); bank(first + n * pitch + pitch * .32, s, pitch * 1.25) }
    const arch = (s: number) => along(Array.from({ length: 11 }, (_, i) => { const t = i / 10; return new T.Vector3(l / 2, 34 * Math.sin(Math.PI * (.08 + t * .92)) ** .8, s * (24 * (1 - t))) }), 3, 3, '#ffffff')
    parts.push(...arch(-1), ...arch(1), box(26, 1, w * .8, l / 2 - 10, -.6, 0, '#dcd8cf'))
    return parts
  },
  cone: (m, l) => [tube(l * .15, l * .5, m.height + 4, 0, -4, 0, '#a39c8f', 28), ...[0, 1].map(i => box(i ? 5 : l * .32, 1, i ? l * .32 : 5, 0, m.height, 0, '#dfe6e6')),
    // The four strips of stained glass of the cathedral.
    ...m.height > 60 ? [0, 1, 2, 3].flatMap(i => along([new T.Vector3(Math.cos((i + .5) * Math.PI / 2) * l * .485, 6, Math.sin((i + .5) * Math.PI / 2) * l * .485), new T.Vector3(Math.cos((i + .5) * Math.PI / 2) * l * .152, m.height - 1, Math.sin((i + .5) * Math.PI / 2) * l * .152)], 7, 2.4, '#3f6a86')) : []],
  /** The cathedral of Maringá: a steep cone on a flaring foot with chapels between its ribs, and a cross on top. */
  spire(m, l) {
    const h = m.height, r = l / 2, pale = '#cfcabf', dark = '#7f8587', parts = [tube(1.1, r * .72, h - 5, 0, 5, 0, pale, 32), tube(r * .74, r, 13, 0, -4, 0, '#bdb7aa', 32), box(.9, 10, .9, 0, h, 0, '#e9e6dc'), box(.9, .9, 5, 0, h + 6, 0, '#e9e6dc')]
    for (let i = 0; i < 16; i++) {
      const a = (i + .5) / 16 * 2 * Math.PI, c = Math.cos(a), s = Math.sin(a), at = (y: number, out = 0) => { const q = y < 9 ? r - (r * .28) * y / 9 : r * .72 * (h - y) / (h - 9); return new T.Vector3(c * (q + out), y, s * (q + out)) }
      parts.push(...along([at(-2, .8), at(9, .5), at(h * .86, .3)], 1.3, 1.3, '#dedacf'))
      if (i % 2) parts.push(...along([at(12, .25), at(h * .62, .2)], 1.5, .5, i % 4 === 1 ? '#4f7a94' : '#8a6a56')); else parts.push(paint(new T.BoxGeometry(5.4, 7, .8).rotateY(-a + Math.PI / 2).translate(c * r * .93, 2.6, s * r * .93), dark))
    }
    parts.push(box(1, 8, 9, r + .2, 0, 0, '#4a3a2e'), box(7, 1.2, 16, r + 3, -.4, 0, pale))
    return parts
  },
  /** A long low building with a flat canopy along both sides: a station of the 1950s. */
  depot(m, l, w) {
    const h = m.height, tone = m.tone ?? '#e3d3ae', parts = [box(l, h + 4, w * .5, 0, -4, 0, tone), box(l * 1.02, .8, w * .54, 0, h, 0, '#8d877b'), box(l * .2, h * 1.45, w * .56, 0, 0, 0, tone), box(l * .21, .8, w * .6, 0, h * 1.45, 0, '#8d877b')]
    for (const s of [-1, 1]) {
      parts.push(box(l * 1.02, .6, w * .26, 0, h * .58, s * w * .37, '#cfc8b8'))
      for (let i = 0, n = Math.round(l / 9); i <= n; i++) parts.push(box(.5, h * .6 + 1, .5, (i / n - .5) * l, -1, s * w * .47, '#9a9384'))
      for (let i = 0, n = Math.round(l / 6); i < n; i++) parts.push(box(2.6, h * .3, .3, ((i + .5) / n - .5) * l, h * .16, s * (w * .25 + .1), '#4a4038'))
    }
    return parts
  },
  /** An oil mill and grain store: a row of silos, sheds and a stack. */
  plant(m, l, w) {
    const h = m.height, parts: Part[] = []
    for (let i = 0; i < 8; i++) for (const s of [0, 1]) parts.push(tube(l * .032, l * .032, h, l * (-.42 + i * .068), -1, w * (-.3 + s * .13), '#d5d2c8', 14), paint(new T.ConeGeometry(l * .034, 4, 14).translate(l * (-.42 + i * .068), h + 1, w * (-.3 + s * .13)), '#a9adab'))
    parts.push(box(l * .5, 4, 5, -l * .18, h + 3, -w * .235, '#c2bfb5'), box(9, h * 1.35, 9, l * .1, -1, -w * .235, '#c9c5b9'))
    for (const [x, z, a] of [[-.25, .12, .42], [-.25, .34, .42], [.27, .2, .4]]) parts.push(box(l * a, 11, w * .17, l * x, -2, w * z, '#d9d4c6'), gable(l * a, 4, w * .18, l * x, 9, w * z, '#9aa3a3'))
    parts.push(tube(1.3, 2, h * 1.6, l * .3, -1, -w * .2, '#b8afa2', 10), box(l * .2, h * .7, w * .2, l * .3, -1, -w * .08, '#c8b9a0'))
    return parts
  },
  calatrava(m, l, w) {
    const parts = [box(l, 3, w, 0, -1, 0, '#d9d7cf'), box(l * .7, m.height * .55, w * .32, 0, 1, 0, '#f1efe8')]
    for (let i = 0; i < 18; i++) parts.push(box(2, 1.2, w * (.4 + .5 * Math.sin((i + 1) / 19 * Math.PI)), (i / 17 - .5) * l * .85, m.height * .72 + 3 * Math.sin(i / 17 * Math.PI), 0, '#ffffff'))
    parts.push(box(l * .9, 2, 3, 0, m.height * .74, 0, '#ffffff'))
    return parts
  },
  fountain: (_m, l, w) => [box(l, 3, w, 0, -2.2, 0, stone), box(l * .34, 9, w * .3, 0, 0, 0, white), gable(l * .4, 3, w * .36, 0, 9, 0, white), ...[-1, 1].map(s => box(l * .8, .3, w * .2, 0, 1, s * w * .3, '#6fa3ad'))],
  tents(_m, l, w) {
    return Array.from({ length: 24 }, (_, i) => paint(new T.ConeGeometry(9, 8, 4).rotateY(Math.PI / 4).translate((i % 8 / 7 - .5) * l, 3, (Math.floor(i / 8) / 2 - .5) * w), i % 5 ? '#f4f1ea' : '#7fa08e'))
  },
  /** Long slabs of a modern campus, side by side and joined by bridges, with rows of windows. */
  slabs(m, l, w) {
    const n = m.count ?? 3, parts: Part[] = [], h = m.height, deep = w / n * .52, tone = m.tone ?? '#b9b4a8'
    for (let i = 0; i < n; i++) {
      const z = (i - (n - 1) / 2) * w / n, along_ = l * (i % 2 ? .82 : 1)
      parts.push(box(along_, h + 4, deep, 0, -4, z, tone))
      for (let y = 4; y < h - 1; y += 4) parts.push(box(along_ * .97, 1.7, deep + .5, 0, y, z, '#525c60'))
      if (i) for (const x of [-.25, .25]) parts.push(box(7, 3, w / n - deep, x * l, h * .55, z - w / n / 2, '#cfcabd'), box(7, 3, w / n - deep, x * l, h * .2, z - w / n / 2, '#cfcabd'))
    }
    return parts
  },
  /** The public flame of 2016: a small fire in a turning sun of mirrors. */
  cauldron(m) {
    const h = m.height, parts = [box(1, h, 1, 0, 0, 0, '#c8c8c4'), dome(1.6, 2.6, 0, h - 1, 0, '#ffb52e')]
    for (let i = 0; i < 26; i++) for (const r of [3.4, 5.4, 7.2]) { const a = i / 26 * 2 * Math.PI + r; parts.push(paint(new T.BoxGeometry(.9, .9, .25).rotateZ(a).translate(Math.cos(a) * r, h + Math.sin(a) * r, Math.sin(i * 2.4) * 1.2), i % 2 ? '#ffe9a8' : '#f6f2e4')) }
    return parts
  },
  /** A high building that steps back `count` times, with bands of windows; `towers` puts a mast on its roof. */
  tower(m, l, w) {
    const n = m.count ?? 1, h = m.height, parts: Part[] = [], tone = m.tone ?? '#d8cfbd'
    for (let i = 0, y = 0; i < n; i++) {
      const s = 1 - i * .62 / n, high = h * (n === 1 ? 1 : i ? .48 / (n - 1) : .52), a = l * s, b = w * s
      parts.push(box(a, high + (i ? 0 : 6), b, 0, y - (i ? 0 : 6), 0, tone))
      for (let k = 3.4; k < high - 2; k += 6.8) parts.push(box(a * .94, 1.7, b + .5, 0, y + k, 0, '#5a6266'), box(a + .5, 1.7, b * .94, 0, y + k, 0, '#5a6266'))
      y += high
    }
    if (m.towers) parts.push(tube(.4, 1.1, h * .2, 0, h, 0, '#c8c8c4', 6))
    return parts
  },
  oval(m, l, w) {
    const parts = [tube(.5, .5, m.height + 6, 0, -6, 0, m.tone ?? '#b9aa94', 28).scale(l, 1, w)]
    for (let y = 4; y < m.height - 4; y += 6.6) parts.push(tube(.5, .5, 2, 0, y, 0, '#5d6467', 28).scale(l * 1.02, 1, w * 1.02))
    return [...parts, tube(.5, .5, 5, 0, m.height, 0, '#8d8474', 20).scale(l * .5, 1, w * .5)]
  },
  /** A long building bent like a wave, with a sun-break at every floor. */
  wave(m, l, w) {
    const at = (t: number, up: number) => new T.Vector3((t - .5) * l, up, Math.sin(t * 2 * Math.PI) * w * .32), line = (up: number) => Array.from({ length: 21 }, (_, i) => at(i / 20, up)), parts: Part[] = [], deep = w * .4
    for (let y = -4; y < m.height; y += 4) parts.push(...along(line(y + 1), deep, 2.1, '#6f7476'), ...along(line(y + 3), deep + 2.4, 1.9, '#e2ded3'))
    return parts
  },
  /** A glass box hung from two red beams on four legs. */
  museum(m, l, w) {
    const h = m.height, red = '#b3312a', parts = [box(l, h * .46, w, 0, h * .42, 0, '#59666c'), box(l * 1.01, .9, w * 1.02, 0, h * .42, 0, '#d9d5cb'), box(l * 1.01, .9, w * 1.02, 0, h * .86, 0, '#d9d5cb')]
    for (const z of [-1, 1]) { parts.push(box(l * 1.1, h * .12, 2.6, 0, h * .9, z * w * .36, red)); for (const x of [-1, 1]) parts.push(box(4, h + 8, 2.6, x * l * .53, -6, z * w * .36, red)) }
    for (let i = 1; i < 12; i++) parts.push(box(.35, h * .44, w + .4, (i / 12 - .5) * l, h * .43, 0, '#8b979c'))
    return parts
  },
  /** A railway station: the head building with corner turrets and a clock tower towards +z, the train shed behind it. */
  station(m, l, w) {
    const h = m.height, tone = m.tone ?? '#b77b58', pale = '#e4d3b4', d = w * .36, z = w * .5 - d / 2, parts = [box(l, h + 5, d, 0, -5, z, tone), gable(l, h * .3, d, 0, h, z, slate), box(l * 1.005, 1, d * 1.03, 0, h * .5, z, pale), box(l * 1.005, 1, d * 1.03, 0, h - 1, z, pale)]
    for (const x of [-1, 0, 1]) parts.push(box(l * .1, h * 1.3, d * 1.12, x * l * .43, 0, z, tone), paint(new T.ConeGeometry(l * .075, h * .5, 4).rotateY(Math.PI / 4).translate(x * l * .43, h * 1.55, z), slate))
    const n = Math.floor(l / 7)
    for (let i = 0; i < n; i++) for (const y of [2, h * .58]) parts.push(box(2.4, h * .3, .4, ((i + .5) / n - .5) * l, y, w / 2 + .1, '#4a4038'))
    parts.push(paint(new T.CylinderGeometry(w * .3, w * .3, l * .9, 18, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).scale(1, .75, 1).translate(0, 2, -w * .2), '#9aa3a3'))
    if (m.dome) parts.push(box(7.5, m.dome * .8, 7.5, l * .2, 0, z, tone), box(8, 5, 8, l * .2, m.dome * .66, z, pale), paint(new T.ConeGeometry(6, m.dome * .22, 4).rotateY(Math.PI / 4).translate(l * .2, m.dome * .91, z), slate))
    return parts
  },
  /** A horseshoe of terraces set into a valley, open towards +x. */
  arena(m, l, w) {
    const parts: Part[] = [box(l * .8, 7, w * .56, l * .06, -5.6, 0, '#6d8f48'), ...[[0, 1, 58], [0, -1, 58]].map(([x, s, long]) => box(long * 1.8, .1, .6, x + l * .02, 1.45, s * w * .2, '#f4f2ea')), ...[-1, 0, 1].map(s => box(.6, .1, w * .4, s * 52 + l * .02, 1.45, 0, '#f4f2ea'))], r = w / 2, straight = l - r * 1.2
    for (let k = 0; k < 6; k++) {
      const d = r * (.58 + k * .075), h = m.height * (k + 1) / 6, tone = k % 2 ? '#d9d3c4' : '#c9c2b1', points: T.Vector3[] = [new T.Vector3(l / 2, h / 2 - 2, -d)]
      for (let i = 0; i <= 12; i++) { const a = Math.PI / 2 + i / 12 * Math.PI; points.push(new T.Vector3(l / 2 - straight + Math.cos(a) * d, h / 2 - 2, -Math.sin(a) * d)) }
      points.push(new T.Vector3(l / 2, h / 2 - 2, d))
      for (const [i, b] of points.slice(1).entries()) { const a = points[i], long = a.distanceTo(b) + 3; parts.push(paint(new T.BoxGeometry(long, h + 4, r * .08).rotateY(-Math.atan2(b.z - a.z, b.x - a.x)).translate((a.x + b.x) / 2, h / 2 - 2, (a.z + b.z) / 2), tone)) }
    }
    return parts
  },
  /** A round shaft with a glazed room on top. */
  control: (m, l) => [tube(l * .24, l * .3, m.height * .82, 0, -1, 0, '#d8d3c7', 12), tube(l * .5, l * .3, m.height * .06, 0, m.height * .78, 0, '#e6e2d8', 12), tube(l * .46, l * .4, m.height * .08, 0, m.height * .84, 0, '#46545d', 12), tube(l * .5, l * .5, 1.4, 0, m.height * .92, 0, '#e6e2d8', 12), tube(.3, .5, m.height * .07, 0, m.height * .93, 0, '#b5493a', 5), box(l * 1.5, 7, l * 1.1, 0, -1, 0, '#cbc6b9')],
  oca: (m, l) => [dome(l / 2, m.height, 0, -.5, 0, '#f3f1ea'), ...Array.from({ length: 30 }, (_, i) => { const a = i / 30 * 2 * Math.PI; return box(2.6, 2.2, 2.6, Math.cos(a) * l * .485, .6, Math.sin(a) * l * .485, '#59666c') })],
  /** A level deck over a valley on piers that reach down to its floor. */
  viaduct(m, l, w, city) {
    const a = (m.angle ?? 0) * Math.PI / 180, [x0, z0] = city.flat(m.at), low = Math.max(.8, city.ground(x0, z0)), under = (x: number) => city.ground(x0 + x * Math.cos(a), z0 + x * Math.sin(a)) - low, tone = m.tone ?? '#d9d3c4'
    const parts = [box(l, 2, w, 0, m.height - 2, 0, tone), ...[-1, 1].map(s => box(l, 1.2, .6, 0, m.height, s * w / 2, tone))], n = m.count ?? 6
    for (let i = 0; i <= n; i++) { const x = (i / n - .5) * l * .96, y = Math.min(m.height - 2, under(x)); parts.push(box(3, m.height - y, w * .8, x, y - 2, 0, tone)) }
    return parts
  },
  /** A bridge hung on yellow cables from one mast shaped like an X. */
  stayed(m, _l, w, city) {
    const h = m.height, parts: Part[] = [], [x0, z0] = city.flat(m.at), base = Math.max(.8, city.ground(x0, z0)), legs = (s: number) => along([new T.Vector3(0, -4, s * w), new T.Vector3(0, h * .42, s * w * .28), new T.Vector3(0, h, s * w * .75)], 7, 7, '#dcd9d0')
    parts.push(...legs(1), ...legs(-1), box(6, 5, w * 1.1, 0, h * .4, 0, '#dcd9d0'))
    for (const [n, line] of (m.decks ?? []).entries()) {
      const road = new T.CatmullRomCurve3(line.map(([lon, lat, up]) => { const [x, z] = city.flat([lon, lat]); return new T.Vector3(x - x0, up, z - z0) })), count = Math.round(road.getLength() / 16), points = road.getSpacedPoints(count)
      // The ramps come down to the ground, whatever its height.
      for (const p of points) p.y = Math.max(p.y, Math.max(.8, city.ground(x0 + p.x, z0 + p.z)) - base + .4)
      parts.push(...along(points, 14, 1.8, '#bdb9ae'))
      const mid = points.reduce((a, p, i) => Math.hypot(p.x, p.z) < Math.hypot(points[a].x, points[a].z) ? i : a, 0)
      points.forEach((p, i) => {
        const far = Math.abs(i - mid), low = city.ground(x0 + p.x, z0 + p.z) - base
        if (far > 0 && far < 10) { const t = far / 9, s = n ? 1 : -1; parts.push(...along([p, new T.Vector3(0, h * (.5 + .46 * t), s * w * (.34 + .36 * t))], .8, .8, '#e8b92e')) }
        else if (far && i % 3 === 0 && p.y - low > 4) parts.push(box(4, p.y - low + 5, 7, p.x, low - 5, p.z, '#b8b4aa'))
      })
    }
    return parts
  },
  /** A building of upright blocks with tall windows, as mapped; the last but one carries the clock. */
  blocks(m, _l, _w, city) {
    const [x0, z0] = city.flat(m.at), a = (m.angle ?? 0) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), parts: Part[] = []
    const local = (p: [number, number]): [number, number] => { const [x, z] = city.flat(p); return [(x - x0) * c + (z - z0) * s, (z - z0) * c - (x - x0) * s] }
    /** A box on the side from a to b, `u` metres along it from the middle. */
    const on = ([ax, az]: [number, number], [bx, bz]: [number, number], u: number, l: number, h: number, w: number, y: number, tone: string) => { const d = Math.hypot(bx - ax, bz - az); parts.push(box(l, h, w, u, y, 0, tone).rotateY(-Math.atan2(bz - az, bx - ax)).translate((ax + bx) / 2, 0, (az + bz) / 2)); return d }
    for (const [n, b] of m.blocks!.entries()) {
      const q = b.at.map(local), low = b.from || -5, h = b.to - b.from
      parts.push(paint(new T.ExtrudeGeometry(new T.Shape(q.map(([x, z]) => new T.Vector2(x, -z))), { depth: b.to - low, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, low, 0), b.tone))
      if (h > 6) q.forEach((p, i) => {
        const r = q[(i + 1) % q.length], d = Math.hypot(r[0] - p[0], r[1] - p[1]), many = Math.floor(d / 4.6)
        if (n < m.blocks!.length - 2 || !m.clock) for (let k = 0; k < many; k++) on(p, r, ((k + .5) / many - .5) * d, 1.9, h * (b.from ? .84 : .6), .5, b.from + h * .08, '#525a5c')
        else if (n === m.blocks!.length - 2 && d > 9) {
          // A white face as wide as the tower, with its two hands.
          parts.push(paint(new T.CylinderGeometry(5, 5, .9, 24).rotateX(Math.PI / 2).translate(0, m.clock, 0), '#f6f3e8').rotateY(-Math.atan2(r[1] - p[1], r[0] - p[0])).translate((p[0] + r[0]) / 2, 0, (p[1] + r[1]) / 2))
          on(p, r, 0, .7, 4.2, 1.5, m.clock, '#26282a'); on(p, r, 1.3, 3, .7, 1.5, m.clock - .3, '#26282a')
        }
      })
    }
    for (const [e, f] of (m.platforms ?? []).map(l => l.map(local))) {
      const d = Math.hypot(f[0] - e[0], f[1] - e[1])
      on(e, f, 0, d, 2.2, 5, -1, '#bdb8ac'); on(e, f, 0, d, .5, 6.4, 6, '#8d8f8c')
      for (let k = 0; k <= 12; k++) on(e, f, (k / 12 - .5) * (d - 4), .5, 5, .5, 1, '#7a7a74')
    }
    return parts
  },
  /** A flat roof with a curving outline, on round columns. */
  canopy(m, _l, _w, city) {
    const [x0, z0] = city.flat(m.at), base = city.ground(x0, z0), q = m.outline!.map(p => { const [x, z] = city.flat(p); return [x - x0, z - z0] as [number, number] })
    const inside = (x: number, z: number) => q.reduce((hit, [ax, az], i) => { const [bx, bz] = q[(i + 1) % q.length]; return (az > z) !== (bz > z) && x < (bx - ax) * (z - az) / (bz - az) + ax ? !hit : hit }, false)
    const parts: Part[] = [paint(new T.ExtrudeGeometry(new T.Shape(q.map(([x, z]) => new T.Vector2(x, -z))), { depth: 1.1, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, m.height - 1.1, 0), '#f1efe8')], xs = q.map(p => p[0]), zs = q.map(p => p[1])
    for (let x = Math.min(...xs); x < Math.max(...xs); x += 16) for (let z = Math.min(...zs); z < Math.max(...zs); z += 16) if (inside(x, z)) { const y = city.ground(x0 + x, z0 + z) - base; parts.push(tube(.6, .6, m.height - y, x, y - 1, z, '#d8d5cc', 6)) }
    return parts
  },
  /** A walled garden or graveyard: wall and gate, a terrace with two pavilions over the sea, or rows of graves. */
  garden(m, _l, _w, city) {
    const [x0, z0] = city.flat(m.at), base = city.ground(x0, z0), local = (p: [number, number]): [number, number] => { const [x, z] = city.flat(p); return [x - x0, z - z0] }, low = (x: number, z: number) => city.ground(x0 + x, z0 + z) - base
    const q = m.outline!.map(local), parts: Part[] = [], e = m.entry && local(m.entry), plaster = '#eee6d3'
    let way = 0
    q.forEach(([x, z], i) => {
      const [u, v] = q[(i + 1) % q.length], long = Math.hypot(u - x, v - z), n = Math.max(1, Math.ceil(long / 7)), a = Math.atan2(v - z, u - x)
      for (let k = 0; k < n; k++) {
        const t = (k + .5) / n, px = x + (u - x) * t, pz = z + (v - z) * t, y = low(px, pz)
        if (e && Math.hypot(px - e[0], pz - e[1]) < 7) { way = a; continue }
        parts.push(paint(new T.BoxGeometry(long / n + .3, 5, .7).rotateY(-a).translate(px, y, pz), plaster), box(1, 5.6, 1, x + (u - x) * k / n, y - 2.5, z + (v - z) * k / n, stone))
      }
    })
    if (e) {
      const y = low(...e), put = (g: Part) => parts.push(g.rotateY(-way).translate(e[0], y, e[1]))
      for (const s of [-1, 1]) put(box(2.4, 9, 2.4, s * 4.6, -2, 0, plaster))
      put(box(12.5, 1.2, 3, 0, 7, 0, stone)); put(gable(10, 2.6, 2.4, 0, 8.2, 0, plaster)); for (const s of [-1, 1]) put(box(3, 5, .2, s * 1.7, 0, 0, '#3b4a40'))
    }
    if (m.terrace) {
      const [a, b] = m.terrace.map(local), long = Math.hypot(b[0] - a[0], b[1] - a[1]), turn = Math.atan2(b[1] - a[1], b[0] - a[0]), mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2, y = low(mx, mz), put = (g: Part) => parts.push(g.rotateY(-turn).translate(mx, y, mz))
      put(box(long, 7, 11, 0, -5, 0, '#d9cfb8')); for (const s of [-1, 1]) { put(box(long, 1, .5, 0, 2, s * 5.2, plaster)); put(box(8, 6, 8, s * (long / 2 - 5), 2, 0, plaster)); put(paint(new T.ConeGeometry(6.6, 4, 4).rotateY(Math.PI / 4).translate(s * (long / 2 - 5), 10, 0), tile)) }
      put(box(9, 1, 5, 0, .6, -7.5, stone)); put(box(9, 1, 3, 0, -.3, -10, stone))
    }
    if (m.graves) {
      const inside = (x: number, z: number) => q.reduce((hit, [ax, az], i) => { const [bx, bz] = q[(i + 1) % q.length]; return (az > z) !== (bz > z) && x < (bx - ax) * (z - az) / (bz - az) + ax ? !hit : hit }, false)
      const c = Math.cos(way), s = Math.sin(way)
      for (let i = -48; i <= 48; i++) for (let k = -48; k <= 48; k++) {
        if (i % 6 === 0 || k % 9 === 0) continue
        const u = i * 5 + (e?.[0] ?? 0), v = k * 4.6 + (e?.[1] ?? 0), dx = i * 5, dz = k * 4.6, x = (e?.[0] ?? 0) + dx * c - dz * s, z = (e?.[1] ?? 0) + dx * s + dz * c, luck = Math.abs(Math.sin(u * 12.9 + v * 78.2) * 43758.5) % 1
        if (luck > .42 || !inside(x, z)) continue
        const y = low(x, z), put = (g: Part) => parts.push(g.rotateY(-way).translate(x, y, z)), tone = luck > .2 ? '#d9d5ca' : '#c3bdb0'
        put(box(1.4, 1.6, 2.6, 0, -1, 0, tone)); if (luck > .12) { put(box(.3, 2, .3, 0, .5, -1, tone)); put(box(1.2, .3, .3, 0, 1.7, -1, tone)) }
      }
    }
    return parts
  },
  obelisk: (m, l) => [box(l * 3, 3, l * 3, 0, -1.5, 0, '#cfcabd'), paint(new T.CylinderGeometry(l * .36, l * .7, m.height, 4).rotateY(Math.PI / 4).translate(0, m.height / 2, 0), '#ece7da')],
  /** Steps, a broad base and a group of figures. */
  monument: (m, l, w) => [box(l, 3, w, 0, -1.5, 0, stone), box(l * .7, m.height * .35, w * .6, 0, 1.5, 0, m.tone ?? '#cfc5b0'), box(l * .24, m.height * .7, w * .34, 0, 1.5, 0, m.tone ?? '#cfc5b0'),
    ...Array.from({ length: 9 }, (_, i) => box(l * .03, m.height * (.16 + .05 * (i % 3)), l * .03, (i / 8 - .5) * l * .56, m.height * .35 + 1.5, w * .1 * (i % 2 ? 1 : -1), '#6d6252'))],
  /** Two rows of stands along an avenue. */
  stands: (m, l, w) => [box(l, .8, w * .3, 0, -.4, 0, '#dcd8cf'), ...[-1, 1].flatMap(s => Array.from({ length: 7 }, (_, i) => i).flatMap(i => Array.from({ length: 5 }, (_, k) => box(l / 7 * .86, 2 + m.height * .9 * (k + 1) / 5, w * .06, ((i + .5) / 7 - .5) * l, -2, s * w * (.19 + k * .06), k % 2 ? '#eceae3' : '#d6d3ca'))))],
  /** The mouths of a road tunnel: `size` is the width of one bore and the distance between the two. */
  portal: (m, l, w) => [-1, 1].flatMap(s => [box(6, m.height + 6, 3, 0, -4, s * w / 2 - l / 2 - 1.5, '#cfc9bc'), box(6, m.height + 6, 3, 0, -4, s * w / 2 + l / 2 + 1.5, '#cfc9bc'), box(7, 4, l + 9, 0, m.height, s * w / 2, '#d9d3c6'), box(3, m.height + 3, l, 2, -3, s * w / 2, '#1d1f20')]),
  /** Niemeyer's museum: a saucer on a stem, with a band of windows and the ramp that winds up to it. */
  saucer: (m, l) => [tube(l * .1, l * .09, m.height + 6, 0, -6, 0, white, 20), tube(l * .5, l * .2, m.height * .42, 0, m.height * .35, 0, '#f4f2ec', 36), tube(l * .47, l * .5, m.height * .16, 0, m.height * .77, 0, '#39434a', 36), tube(l * .36, l * .49, m.height * .12, 0, m.height * .93, 0, '#f4f2ec', 36),
    ...Array.from({ length: 16 }, (_, i) => { const a = i / 16 * 4.4 - 1, r = l * (.62 - .1 * i / 16); return paint(new T.BoxGeometry(l * .2, .8, 3).rotateY(-a - Math.PI / 2).translate(Math.cos(a) * r, m.height * .5 * (1 - i / 16) + .6, Math.sin(a) * r), '#b5493a') })],
  /** Asphalt that follows the ground, with the marks of a runway: bars at the thresholds, numbers, the middle and the edges. */
  runway(m, l, w, city) {
    const a = (m.angle ?? 0) * Math.PI / 180, [x0, z0] = city.flat(m.at), base = Math.max(.8, city.ground(x0, z0)), y = (x: number, z: number) => Math.max(.8, city.ground(x0 + x * Math.cos(a) - z * Math.sin(a), z0 + x * Math.sin(a) + z * Math.cos(a))) - base
    const parts: Part[] = [], mark = (x: number, z: number, long: number, wide: number, tone = '#f0efe9', up = 1.1) => { const n = Math.ceil(long / 24); for (let i = 0; i < n; i++) { const p = x - long / 2 + (i + .5) * long / n; parts.push(sheet([[p - long / n / 2, z - wide / 2], [p + long / n / 2, z - wide / 2], [p + long / n / 2, z + wide / 2], [p - long / n / 2, z + wide / 2]], (u, v) => y(u, v) + up, tone)) } }
    // An airstrip of trodden earth.
    if (m.tone) { mark(0, 0, l, w, m.tone, .6); mark(0, 0, l * .97, w * .3, '#c79a80', .8); return parts }
    mark(0, 0, l, w + 12, '#6f6f69', .55); for (const s of [-1, 0, 1]) mark(0, s * w / 3, l, w / 3 + .1, '#4b4d4e', .8)
    for (let x = -l / 2 + 130; x < l / 2 - 130; x += 60) mark(x, 0, 32, 1.4)
    // Seven strokes of a figure: which of them each number has.
    const strokes: Record<string, string> = { 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 5: 'afgcd', 8: 'abcdefg' }, stroke: Record<string, number[]> = { a: [16, 0, 2.4, 8], b: [12, 3, 9, 2.4], c: [4, 3, 9, 2.4], d: [0, 0, 2.4, 8], e: [4, -3, 9, 2.4], f: [12, -3, 9, 2.4], g: [8, 0, 2.4, 8] }
    for (const e of [-1, 1]) {
      mark(0, e * (w / 2 - 1.2), l, 1)
      for (let i = 0; i < 8; i++) mark(e * (l / 2 - 24), (i - 3.5) * w * .105, 32, w * .055)
      for (const s of [-1, 1]) { mark(e * (l / 2 - 330), s * w * .2, 48, 7); for (const d of [180, 480]) mark(e * (l / 2 - d), s * w * .2, 24, 5) }
      for (const [i, c] of [...m.numbers?.[e < 0 ? 0 : 1] ?? ''].entries()) for (const k of strokes[c]) { const [u, v, long, wide] = stroke[k]; mark(e * (l / 2 - 58 - u), -e * (v + (i - .5) * 12), long, wide) }
    }
    return parts
  },
  fleet(m, _l, _w, city) {
    const parts: Part[] = []
    for (const { i, u, v } of shipPlaces(m, city)) {
      for (const p of m.steam ? dreadnought((i % 2 ? 135 : 165) * m.height / 40) : ship(m.height * (.8 + .25 * Math.abs(Math.sin(i * 7.3))))) parts.push(p.rotateY(Math.sin(i * 4.1) * .25).translate(u, 0, v))
    }
    return parts
  },
}

/** An airliner of 40 metres, looking along x. */
export const jet = (tail = '#2d5a8c') => [paint(new T.CylinderGeometry(2.1, 2.1, 32, 10).rotateZ(Math.PI / 2).translate(0, 4.2, 0), '#f3f1ec'), paint(new T.ConeGeometry(2.1, 5, 10).rotateZ(-Math.PI / 2).translate(18.5, 4.2, 0), '#f3f1ec'), paint(new T.ConeGeometry(2.1, 7, 10).rotateZ(Math.PI / 2).translate(-19.5, 4.6, 0), '#f3f1ec'),
  ...[-1, 1].flatMap(s => [paint(new T.BoxGeometry(6, .5, 19).applyMatrix4(new T.Matrix4().makeShear(0, 0, 0, 0, -s * .55, 0)).translate(-1 - s * 0, 3.6, s * 10), '#dcdad4'), paint(new T.CylinderGeometry(.9, .8, 4, 8).rotateZ(Math.PI / 2).translate(1.5, 2.3, s * 7), '#7d858a'), paint(new T.BoxGeometry(3, .35, 6.5).translate(-20, 5.4, s * 3.6), '#dcdad4')]),
  paint(new T.BoxGeometry(4.5, 7.5, .5).translate(-20, 9, 0), tail), paint(new T.BoxGeometry(30, .7, 4.3).translate(0, 4.9, 0), tail), box(.5, 2.6, .5, 11, 0, 0, '#555'), box(1, 2.6, 5, -2, 0, 0, '#555')]

/** `live` keeps something that is built or moves in step with the year. */
export interface Placed { mark: Landmark; object?: T.Mesh; top: T.Vector3; live?(year: number): void; raise?(done: number): void }

/** Lets a building rise: it is cut off at a height that goes up with `done`, so that the roof comes last. */
function riser(object: T.Mesh) {
  object.geometry.computeBoundingBox()
  const plane = new T.Plane(new T.Vector3(0, -1, 0), 1e6), top = object.geometry.boundingBox!.max.y
  let cut = false
  return (done: number) => {
    // Its own material from the first time on; the others share theirs.
    if (!cut) { if (done >= 1) return; cut = true; object.material = Object.assign((object.material as T.Material).clone(), { clippingPlanes: [plane], clipShadows: true }) }
    plane.constant = done >= 1 ? 1e6 : object.position.y + (.02 + .98 * done) * top * object.scale.y
  }
}
/** People on the stands of a full stadium: symbols, not a count. */
function spectators(m: Landmark) {
  const [l, w] = m.size!, H = m.height, n = m.kind === 'stadium' ? 3600 : 2400, folk = new T.InstancedMesh(new T.BoxGeometry(1.3, 2.4, 1.3), new T.MeshLambertMaterial(), n), d = new T.Object3D(), tone = new T.Color(), coats = ['#f2efe6', '#2f3b52', '#e2c04a', '#8a3b2e', '#4f7a5a', '#6d8fb0', '#3a332c', '#d8b9a0']
  for (let i = 0; i < n; i++) {
    const a = i * 2.39996, luck = Math.abs(Math.sin(i * 91.7) * 9301) % 1
    if (m.kind === 'stadium') { // the lower seats, and the upper ring out to where the roof hides it
      const upper = i % 4 > 0, k = Math.floor(luck * (upper ? 6 : 5)), inside = upper ? 41 - k * 4 : 57.5 - k * 5
      d.position.set((l / 2 - inside) * Math.cos(a), upper ? H * (.33 + (k + 1) * .058) + 1.2 : 1.2 + k * 1.4 + 2.6, (w / 2 - inside) * Math.sin(a))
    } else {
      const k = i % 6, r = w / 2, far = r * (.58 + k * .075), straight = l - r * 1.2, y = H * (k + 1) / 6 + 1.1, t = luck * (2 * straight + Math.PI * far), q = Math.PI / 2 + (t - straight) / far
      if (t < straight) d.position.set(l / 2 - t, y, -far); else if (t < straight + Math.PI * far) d.position.set(l / 2 - straight + Math.cos(q) * far, y, -Math.sin(q) * far); else d.position.set(l / 2 - (t - straight - Math.PI * far), y, far)
    }
    d.updateMatrix(); folk.setMatrixAt(i, d.matrix); folk.setColorAt(i, tone.set(coats[i * 7 % coats.length]))
  }
  folk.visible = false; folk.frustumCulled = false
  return folk
}
export function landmarks(city: City) {
  const group = new T.Group(), material = new T.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: T.DoubleSide })
  const placed: Placed[] = [], founded = ['fort', 'camp', 'church', 'palace', 'cone', 'fountain', 'slabs', 'tower', 'oval', 'wave', 'museum', 'station', 'monument', 'saucer', 'arena', 'control', 'blocks', 'spire', 'depot', 'plant'], yard = city.def.landmarks.find(k => k.kind === 'shipyard')
  // What lies on the ground is drawn as if a little nearer, so that the ground does not show through.
  const ground = material.clone(); Object.assign(ground, { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -8 })
  // Each stands on the ground of its first year.
  for (const m of city.def.landmarks) {
    city.setYear(Math.max(m.from + .01, city.def.span[0]))
    const [x, z] = city.flat(m.at), y = m.kind === 'fleet' || m.plan ? 0 : m.kind === 'terminal' ? footing(m, city) : Math.max(.8, city.ground(x, z)), [l, w] = m.size ?? [0, 0], grow = m.exaggerate ?? 1
    const top = new T.Vector3(x, y + m.height * grow + 12, z)
    let parts: Part[] = [], ways: [T.Vector3, T.Vector3][] = []
    if (m.line) {
      const points = m.line.map(([lon, lat, up]) => {
        const [px, pz] = city.flat([lon, lat])
        return new T.Vector3(px, m.kind === 'bridge' ? up : Math.max(0, city.ground(px, pz)) + up, pz)
      })
      if (m.kind === 'bridge') {
        // The deck of concrete, and the asphalt on it.
        parts = [...along(points, 27, 5, '#c9c6bd'), ...along(points.map(p => p.clone().setY(p.y + 2.5)), 21, .7, '#8b8a87')]
        for (let i = 1; i < points.length; i++) for (let n = Math.max(1, Math.min(14, Math.round(points[i].distanceTo(points[i - 1]) / 90))), k = 0; k < n; k++) {
          const p = points[i - 1].clone().lerp(points[i], (k + .5) / n)
          parts.push(box(6, p.y + 4, 16, p.x, -6, p.z, '#b8b4aa'))
        }
      } else {
        // One line for a single car, or two side by side for two that pass each other. src/people.ts hangs the cars on them.
        ways = points.slice(1).flatMap((b, i) => { const a = points[i], d = Math.hypot(b.x - a.x, b.z - a.z), side = new T.Vector3((a.z - b.z) / d, 0, (b.x - a.x) / d); return (m.count === 2 ? [-7, 7] : [0]).map((s): [T.Vector3, T.Vector3] => [a.clone().addScaledVector(side, s), b.clone().addScaledVector(side, s)]) })
        parts = [...ways.flatMap(([a, b]) => along(Array.from({ length: 25 }, (_, k) => hang(a, b, k / 24)), 1.1, 1.1, '#3f4346')), ...points.map(p => box(22, 30, 22, p.x, p.y - 28, p.z, white))]
      }
    } else parts = m.plan ? airfield(m, city) : kinds[m.kind]?.(m, l, w, city) ?? []
    let object: T.Mesh | undefined
    const whole = m.kind === 'stadium' ? stadium(m) : m.kind === 'statue' ? christ(m) : m.kind === 'galleon' ? galleon() : m.kind === 'shipyard' ? shipyard(m, city) : m.kind === 'terminal' ? terminal(m, jet, city) : undefined
    if (parts.length || whole) {
      object = whole ?? new T.Mesh(mergeGeometries(parts.map(p => { p.computeVertexNormals(); return p })), m.plan || m.kind === 'runway' ? ground : material)
      if (ways.length) object.userData.ways = ways
      if (!m.line && !m.plan) { object.position.set(x, y, z); object.rotation.y = -(m.angle ?? 0) * Math.PI / 180; object.scale.setScalar(grow) }
      // On a slope the foundations go down to the ground.
      if (founded.includes(m.kind)) {
        const at = object.geometry.attributes.position as T.BufferAttribute, a = (m.angle ?? 0) * Math.PI / 180, c = Math.cos(a) * grow, s = Math.sin(a) * grow
        for (let i = 0; i < at.count; i++) if (at.getY(i) < -1) at.setY(i, Math.min(at.getY(i), (city.ground(x + at.getX(i) * c - at.getZ(i) * s, z + at.getX(i) * s + at.getZ(i) * c) - y) / grow - 1))
      }
      object.castShadow = object.receiveShadow = true
      group.add(object)
    }
    const raise = !object || whole || m.line || m.plan || m.kind === 'runway' || m.kind === 'fleet' ? undefined : riser(object)
    const watching = object && m.full ? spectators(m) : undefined
    if (watching) object!.add(watching)
    const work = whole && assembled.get(whole), live = watching ? (year: number) => { watching.visible = m.full!.some(([a, b]) => year >= a && year <= b) } : !work ? undefined : m.kind === 'galleon' ? (year: number) => { work.done.value = afloat(year); galleonPlace(whole, top, year, yard!, city) } : m.kind === 'shipyard' ? (year: number) => { work.done.value = Math.max(.02, afloat(year)) }
      : m.ready ? (year: number) => { work.done.value = Math.min(1, (year - m.from) / (m.ready! - m.from)) } : undefined
    placed.push({ mark: m, object, top, live, raise })
  }
  return { group, placed }
}
