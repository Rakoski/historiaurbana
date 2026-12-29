import type { City, Landmark } from './city'
import type { Placed } from './landmarks'

// Where people can walk: a plan of one part of the city, in cells of a metre, with the houses, landmarks and water of some years.

/** Landmarks to walk on, under or through. Every other one with a size is solid. */
const airy = new Set(['label', 'pier', 'bridge', 'cable', 'viaduct', 'stayed', 'aqueduct', 'runway', 'fleet', 'galleon', 'airfield', 'portal', 'statue', 'museum', 'tents'])
const round = new Set(['oval', 'oca', 'cone', 'saucer', 'village', 'fountain'])
const oval = (u: number, v: number, l: number, w: number) => l > 0 && w > 0 && (u / l) ** 2 + (v / w) ** 2 < 1

/** Whether a landmark of `l` by `w` metres stands at the point `u` along and `v` across from its middle, or less than `out` metres from there. */
export function covers(m: Landmark, l: number, w: number, u: number, v: number, out: number): boolean {
  const a = l / 2, b = w / 2, x = Math.abs(u), y = Math.abs(v)
  if (m.kind === 'stadium') return oval(u, v, a + out, b + out) && !oval(u, v, a - 65 - out, b - 65 - out)
  if (m.kind === 'sambadrome') return x < a + out && y > 11 - out && y < 36 + out
  if (m.kind === 'stands') return x < a + out && y > w * .16 - out && y < w * .47 + out
  if (m.kind === 'arena') { const q = u > a - l + b * 1.2 ? y : Math.hypot(u - (a - l + b * 1.2), v); return u < a + out && q > b * .54 - out && q < b + out }
  if (m.kind === 'terminal') { const q = Math.hypot(u, v); return Math.atan2(y, -u) < (m.arc ?? 170) * Math.PI / 360 + .05 && q > a - w - 16 - out && q < a + out }
  // The slip with the ship on it, and the sheds. The rest of the yard is open.
  if (m.kind === 'shipyard') return u > -70 && u < 80 && y < 17 + out || u > -109 - out && u < -77 + out && (v > -48 - out && v < -32 + out || v > 45 - out && v < 59 + out)
  if (m.kind === 'village') return oval(u, v, l * .69 + out, l * .69 + out)
  return round.has(m.kind) ? oval(u, v, a + out, b + out) : x < a + out && y < b + out
}
export const solid = (m: Landmark) => !!m.size && !airy.has(m.kind)

export interface Spot { x: number; z: number; /** The door it is reached from, or 0 at the end if it is only a place far off. */ home: [x: number, z: number, house: number]; to?: [number, number] }
/** The same "random" number for the same seed, so that a scene looks alike every time. */
export const luck = (seed: number) => Math.abs(Math.sin(seed * 127.1 + 11.7) * 43758.5453) % 1

export class Site {
  private readonly cells: Uint8Array
  private readonly n: number
  private readonly m: number
  private readonly x0: number
  private readonly z0: number
  private readonly cell: number

  /** Everything around `points` that stands in some year between `from` and `to`. The ground is as it is at the moment. */
  constructor(city: City, placed: Placed[], points: [number, number][], around: number, from: number, to: number) {
    const xs = points.map(p => p[0]), zs = points.map(p => p[1]), x0 = this.x0 = Math.min(...xs) - around, z0 = this.z0 = Math.min(...zs) - around
    const l = Math.max(...xs) + around - x0, w = Math.max(...zs) + around - z0, cell = this.cell = Math.max(1, Math.sqrt(l * w / 5e6)), n = this.n = Math.ceil(l / cell), m = this.m = Math.ceil(w / cell), cells = this.cells = new Uint8Array(n * m)
    this.flood(city)
    const fill = (x: number, z: number, a: number, reach: number, what: number, within: (u: number, v: number) => boolean) => {
      const c = Math.cos(a), s = Math.sin(a), i1 = Math.min(n, Math.ceil((x + reach - x0) / cell)), j1 = Math.min(m, Math.ceil((z + reach - z0) / cell))
      for (let j = Math.max(0, Math.floor((z - reach - z0) / cell)); j < j1; j++) for (let i = Math.max(0, Math.floor((x - reach - x0) / cell)); i < i1; i++) {
        const p = x0 + (i + .5) * cell - x, q = z0 + (j + .5) * cell - z
        if (within(p * c + q * s, q * c - p * s)) cells[j * n + i] = what < 3 ? what : cells[j * n + i] || 3
      }
    }
    // A person is drawn a metre to each side.
    const out = 1 + cell / 2, h = city.houses
    for (let k = 0; k < h.length; k += 10) {
      if (h[k + 6] > to || h[k + 7] < from) continue
      const x = h[k] / 2, z = h[k + 1] / 2, a = h[k + 3] / 20 + out, b = h[k + 4] / 20 + out, r = a + b
      if (x < x0 - r || z < z0 - r || x > x0 + l + r || z > z0 + w + r) continue
      fill(x, z, h[k + 2] / 10000, Math.hypot(a, b), h[k + 6] <= from - 1 && h[k + 7] > to + 1 ? 1 : 3, (u, v) => u > -a && u < a && v > -b && v < b)
    }
    // Nobody stands below a viaduct with the head in its deck.
    for (const { mark } of placed) if ((solid(mark) || mark.kind === 'viaduct') && mark.from <= to && (mark.to ?? Infinity) > from) {
      const [x, z] = city.flat(mark.at), [l, w] = mark.size!.map(v => v * (mark.exaggerate ?? 1))
      fill(x, z, (mark.angle ?? 0) * Math.PI / 180, Math.max(l, w) + out, mark.kind === 'viaduct' ? 2 : mark.from <= from && (mark.to ?? Infinity) >= to ? 1 : 3, (u, v) => covers(mark, l, w, u, v, out))
    }
  }

  /** Closes what is under water at the moment. */
  flood(city: City) {
    const { n, m, x0, z0, cell, cells } = this
    for (let j = 0; j < m; j += 3) for (let i = 0; i < n; i += 3) if (city.ground(x0 + (i + 1.5) * cell, z0 + (j + 1.5) * cell) < .6) for (let q = j; q < Math.min(m, j + 3); q++) cells.fill(2, q * n + i, q * n + Math.min(n, i + 3))
  }
  /** Closes the ground up to `half` metres from a line. */
  bar(line: [number, number][], half: number) {
    for (let k = 1; k < line.length; k++) {
      const [[a, b], [p, q]] = [line[k - 1], line[k]], n = Math.ceil(Math.hypot(p - a, q - b) / this.cell) || 1, r = Math.ceil(half / this.cell)
      for (let t = 0; t <= n; t++) {
        const i = Math.floor((a + (p - a) * t / n - this.x0) / this.cell), j = Math.floor((b + (q - b) * t / n - this.z0) / this.cell)
        if (i > -r && j > -r && i < this.n + r && j < this.m + r) for (let v = Math.max(0, j - r); v <= Math.min(this.m - 1, j + r); v++) { const u0 = Math.max(0, i - r), u1 = Math.min(this.n, i + r + 1); if (u1 > u0) this.cells.fill(2, v * this.n + u0, v * this.n + u1) }
      }
    }
  }
  /** 0 open ground, 1 a building, 2 water or beyond the plan, 3 a building that comes or goes in the meantime: nobody lives there. */
  at(x: number, z: number) {
    const i = Math.floor((x - this.x0) / this.cell), j = Math.floor((z - this.z0) / this.cell)
    return i < 0 || j < 0 || i >= this.n || j >= this.m ? 2 : this.cells[j * this.n + i]
  }
  clear(x: number, z: number, a: number, b: number) {
    const n = Math.ceil(Math.hypot(a - x, b - z))
    for (let k = 0; k <= n; k++) if (this.at(x + (a - x) * k / (n || 1), z + (b - z) * k / (n || 1))) return false
    return true
  }
  /** How far one can go in a direction, and what is in the way: 0 nothing, 1 a building, 2 water. */
  far(x: number, z: number, way: number, reach: number): [number, number] {
    const c = Math.cos(way), s = Math.sin(way)
    for (let d = 0; d < reach; d += .8) { const what = this.at(x + c * d, z + s * d); if (what) return [Math.max(0, d - .8), what] }
    return [reach, 0]
  }
  /** The nearest door in a straight line. In open country, the farthest place in sight. */
  door(x: number, z: number, reach = 140): Spot['home'] {
    let best = Infinity, open = 0, at: Spot['home'] = [x, z, 0]
    for (let k = 0; k < 36; k++) {
      const way = k / 36 * 6.283 + x, [d, what] = this.far(x, z, way, reach)
      if (what === 1 ? d < best : best === Infinity && d > open) { if (what === 1) best = d; else open = d; at = [x + Math.cos(way) * d, z + Math.sin(way) * d, what === 1 ? 1 : 0] }
    }
    return at
  }
  /** An open place for person `i` within `spread` metres, or a little outside where it is narrow; with `walk` a second one to stroll to. */
  spot(i: number, x: number, z: number, spread: number, walk = 0): Spot | undefined {
    for (let t = 0; t < 90; t++) {
      const q = luck(i + 400 + t * 7.3) * 6.283, r = Math.sqrt(luck(i + t * 3.7)) * spread * (1 + t / 120), a = x + Math.cos(q) * r, b = z + Math.sin(q) * r
      if (this.at(a, b)) continue
      const s: Spot = { x: a, z: b, home: this.door(a, b) }
      for (let k = 0; k < 24 && walk && !s.to; k++) { const w = luck(i + 77 + k * 5.1) * 6.283, d = walk * (1 - k / 40), to: [number, number] = [a + Math.cos(w) * d, b + Math.sin(w) * d]; if (this.clear(a, b, ...to)) s.to = to }
      return s
    }
  }
}
