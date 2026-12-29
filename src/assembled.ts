import * as T from 'three'
import type { City, Landmark } from './city'

// Great works made of many pieces that can put themselves together. Every piece knows when its turn comes
// (aTurn: start, length, how far it falls or rises into place, end), and the graphics card does the rest from one number,
// `done`: 0 is the empty site and 1 the finished work. Scaffolding is a piece whose end comes before 1.

const ease = /* glsl */`
  attribute vec4 aTurn;uniform float uDone;
  vec3 settle(vec3 p){
    float k=clamp((uDone-aTurn.x)/aTurn.y,0.,1.),q=k-1.,over=1.+2.2*q*q*q+1.2*q*q;
    p.y+=aTurn.z*(1.-over);
    float gone=smoothstep(aTurn.w,aTurn.w+.03,uDone);
    p.y-=gone*46.;
    return k<=0.||gone>=1.?vec3(0.,-400.,0.):p;
  }
`

/** For each of them: how far it is built, and how brightly its working lamps shine. */
export const assembled = new WeakMap<T.Object3D, { done: { value: number }; lamps: { value: number } }>()

type Point = [number, number, number]
type Turn = [start: number, length: number, drop: number, end?: number]

class Pieces {
  private readonly at: number[] = []
  private readonly color: number[] = []
  private readonly turn: number[] = []
  private readonly c = new T.Color()
  /** A block between two four-sided faces with corners in the same order. */
  block(a: Point[], b: Point[], tone: string, t: Turn) {
    const { at, color, turn, c } = this
    c.set(tone)
    const quad = (p: Point, q: Point, r: Point, s: Point) => { for (const v of [p, q, r, p, r, s]) { at.push(...v); color.push(c.r, c.g, c.b); turn.push(t[0], t[1], t[2], t[3] ?? 9) } }
    quad(a[0], a[1], a[2], a[3]); quad(b[3], b[2], b[1], b[0])
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; quad(a[j], a[i], b[i], b[j]) }
  }
  /** A box standing on y. */
  bar(x: number, y: number, z: number, l: number, h: number, w: number, tone: string, t: Turn) {
    const face = (s: number): Point[] => [[x - l / 2, y, z + s * w / 2], [x + l / 2, y, z + s * w / 2], [x + l / 2, y + h, z + s * w / 2], [x - l / 2, y + h, z + s * w / 2]]
    this.block(face(1), face(-1), tone, t)
  }
  /** A straight beam of a square section between two points. */
  beam(a: Point, b: Point, thick: number, tone: string, t: Turn) {
    const d = new T.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(), u = new T.Vector3(0, 1, 0)
    if (Math.abs(d.y) > .9) u.set(1, 0, 0)
    const v = d.clone().cross(u).normalize().multiplyScalar(thick / 2); u.copy(v).cross(d).normalize().multiplyScalar(thick / 2)
    const end = (p: Point): Point[] => [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([i, j]) => [p[0] + u.x * i + v.x * j, p[1] + u.y * i + v.y * j, p[2] + u.z * i + v.z * j])
    this.block(end(a), end(b), tone, t)
  }
  /** A finished model that arrives as one piece. */
  whole(parts: T.BufferGeometry[], t: Turn) {
    for (const g of parts) { this.at.push(...g.attributes.position.array); this.color.push(...g.attributes.color.array); for (let i = g.attributes.position.count; i--;) this.turn.push(t[0], t[1], t[2], t[3] ?? 9) }
  }
  mesh() {
    const { at, color, turn } = this
    const g = new T.BufferGeometry(), done = { value: 1 }, lamps = { value: 0 }
    g.setAttribute('position', new T.Float32BufferAttribute(at, 3)); g.setAttribute('color', new T.Float32BufferAttribute(color, 3)); g.setAttribute('aTurn', new T.Float32BufferAttribute(turn, 4))
    g.computeVertexNormals()
    const patch = (shader: T.WebGLProgramParametersWithUniforms) => {
      shader.uniforms.uDone = done
      shader.vertexShader = ease + shader.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed=settle(position);')
    }
    const material = new T.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: T.DoubleSide }), depth = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking, side: T.DoubleSide })
    depth.onBeforeCompile = patch
    material.onBeforeCompile = shader => {
      patch(shader)
      shader.uniforms.uLamps = lamps
      shader.fragmentShader = 'uniform float uLamps;\n' + shader.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.66,.34)*uLamps*.62;')
    }
    const mesh = new T.Mesh(g, material)
    mesh.customDepthMaterial = depth
    assembled.set(mesh, { done, lamps })
    return mesh
  }
}

const sectors = 60
/** The Maracanã. */
export function stadium(m: Landmark) {
  const [L, W] = m.size!.map(v => v / 2), H = m.height, p = new Pieces()
  /** The point `inside` metres within the outer wall. */
  const point = (angle: number, inside: number, y: number): Point => [(L - inside) * Math.cos(angle), y, (W - inside) * Math.sin(angle)]
  const step = 2 * Math.PI / sectors
  /** A part of the ring with the given outline, [metres inside, height] four times. */
  const arc = (from: number, to: number, outline: [number, number][], tone: string, t: Turn) => p.block(outline.map(([d, y]) => point(from, d, y)), outline.map(([d, y]) => point(to, d, y)), tone, t)

  for (let i = 0; i < sectors; i++) {
    const a = i * step, b = a + step, mid = a + step / 2, thin = step * .09
    // Two gangs start opposite each other and go round the same way.
    const s = (i % (sectors / 2)) / (sectors / 2), light = i % 2 ? '#d9d3c5' : '#d2ccbd'
    // Foundations, and the two rows of pillars with their raking beams.
    arc(a, b, [[1, -5], [64, -5], [64, .5], [1, .5]], '#b7ab93', [.02 + s * .1, .04, -6])
    const pillars = .1 + s * .16
    arc(mid - thin, mid + thin, [[1.5, -3], [5, -3], [4, H - 1], [0, H - 1]], '#e4dfd2', [pillars, .05, -H - 6])
    arc(mid - thin, mid + thin, [[17, -3], [20, -3], [20, H * .56], [17, H * .64]], '#cfc8b8', [pillars + .015, .05, -H])
    arc(mid - thin, mid + thin, [[4, H * .72], [42, H * .27], [42, H * .33], [4, H * .8]], '#cfc8b8', [pillars + .05, .05, 18])
    // Floors of the gallery that runs round the outside.
    for (const [n, y] of [H * .27, H * .52].entries()) arc(a, b, [[3, y], [18, y], [18, y + 1], [3, y + 1]], '#bdb5a5', [pillars + .07 + n * .03, .045, 14])
    // Seats near the grass, then the great upper ring, step by step.
    for (let k = 0; k < 5; k++) { const d = 60 - k * 5, y = 1.2 + k * 1.4; arc(a, b, [[d, -1], [d - 5, -1], [d - 5, y + 1.4], [d, y + 1.4]], k % 2 ? '#8fa3b0' : '#a3b3bc', [.24 + s * .16 + k * .012, .04, 16]) }
    for (let k = 0; k < 9; k++) { const d = 43 - k * 4, y = H * .33 + k * H * .058; arc(a, b, [[d, y - 1], [d - 4, y - 1], [d - 4, y + H * .058], [d, y + H * .058]], k % 2 ? '#c4bdae' : light, [.38 + s * .2 + k * .01, .04, 22]) }
    arc(a, b, [[7, H * .84], [6, H * .84], [6, H * .92], [7, H * .92]], '#d5cfc2', [.52 + s * .16, .04, 16])
    // The roof hangs over the upper ring without a pillar in front of it.
    arc(mid - thin, mid + thin, [[0, H - 2.5], [31, H + .4], [31, H + 1.6], [0, H + 1.6]], '#b9b2a2', [.62 + s * .17, .045, 26])
    arc(a, b, [[-1, H], [32, H + 1], [32, H + 1.6], [-1, H + .9]], light, [.66 + s * .17, .05, 34])
    // Scaffolding outside and under the roof; it goes when the roof is on.
    const up = .06 + s * .14, down = .85 + s * .05
    for (const d of [-4, 34]) {
      for (const q of [a, mid]) { const [x, , z] = point(q, d, 0); p.bar(x, -3, z, .8, H + 4, .8, '#8a6440', [up, .04, -H - 8, down]) }
      for (let k = 1; k <= 4; k++) arc(a, b, [[d - .8, k * H / 4.3], [d + .8, k * H / 4.3], [d + .8, k * H / 4.3 + .7], [d - .8, k * H / 4.3 + .7]], '#a98258', [up + k * .012, .04, -H, down])
    }
  }
  // Grass is laid in strips, then the lines and goals.
  const field = 14, long = (L - 65) * 2, wide = (W - 65) * 2
  for (let i = 0; i < field; i++) {
    const x0 = (i / field - .5) * long, x1 = ((i + 1) / field - .5) * long, half = (x: number) => wide / 2 * Math.sqrt(Math.max(0, 1 - (2 * x / long) ** 2 * .985))
    const face = (x: number): Point[] => [[x, -1, -half(x)], [x, .8, -half(x)], [x, .8, half(x)], [x, -1, half(x)]]
    p.block(face(x0), face(x1), i % 2 ? '#5f9440' : '#6ca149', [.8 + i * .008, .03, 7])
  }
  const chalk = '#f4f2ea', px = 105, pz = 68, line = (x: number, z: number, l: number, w: number, n: number) => p.bar(x, .7, z, l, .35, w, chalk, [.92 + n * .004, .02, 5])
  ;[[0, -pz / 2, px, .7], [0, pz / 2, px, .7], [-px / 2, 0, .7, pz], [px / 2, 0, .7, pz], [0, 0, .7, pz]].forEach(([x, z, l, w], n) => line(x, z, l, w, n))
  for (const e of [-1, 1]) {
    line(e * (px / 2 - 16.5), 0, .7, 40, 6); for (const q of [-1, 1]) line(e * (px / 2 - 8.2), q * 20, 16.5, .7, 7)
    const goal: Turn = [.955, .025, 12]
    for (const q of [-1, 1]) p.bar(e * px / 2, .8, q * 4, .6, 3.6, .6, chalk, goal)
    p.bar(e * px / 2, 4.2, 0, .6, .6, 8.6, chalk, goal)
  }
  for (let i = 0; i < 24; i++) { const q = i / 24 * 2 * Math.PI; line(Math.cos(q) * 9.15, Math.sin(q) * 9.15, .9, .9, 8) }
  return p.mesh()
}

/** Christ the Redeemer, in metres: a pedestal of 8 and a figure of 30. The arms run along x and the face looks to -z. */
export function christ(m: Landmark) {
  const p = new Pieces(), base = 8, stone = ['#ece7da', '#e2dccd', '#e8e2d3'], concrete = '#aaa396', steel = '#80684c'
  const k = m.height / 38
  if (Math.abs(k - 1) > .01) throw Error('the figure is drawn for a height of 38 metres')
  // The terrace and the pedestal, course by course.
  const eight = (r: number, y: number, i: number): Point => [Math.cos((i + .5) * Math.PI / 4) * r, y, Math.sin((i + .5) * Math.PI / 4) * r]
  const course = (r: number, y0: number, y1: number, tone: string, start: number, drop: number) => { for (let i = 0; i < 8; i++) p.block([[0, y0, 0], eight(r, y0, i), eight(r, y1, i), [0, y1, 0]], [[0, y0, 0], eight(r, y0, i + 1), eight(r, y1, i + 1), [0, y1, 0]], tone, [start + i * .005, .035, drop]) }
  course(10, -12, .3, '#b9ab91', .01, -9); course(5.4, .3, 1.5, '#6f6a63', .06, 7)
  for (let i = 0; i < 4; i++) course(4.4 - i * .12, 1.5 + i * 1.625, 1.5 + (i + 1) * 1.625, i % 2 ? '#5d5a55' : '#66625c', .09 + i * .022, 7)
  // Inside: a frame of reinforced concrete, floor over floor, and the beams of the arms.
  for (let f = 0; f < 10; f++) {
    const y = base + f * 2.35, t: Turn = [.2 + f * .026, .035, 6]
    for (const x of [-1.5, 1.5]) for (const z of [-1, 1]) p.bar(x, y, z, .55, 2.35, .55, concrete, t)
    p.bar(0, y + 2.05, 0, 3.8, .3, 2.7, concrete, [t[0] + .012, .035, 6])
  }
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) for (const y of [20.6, 22.3]) p.bar(s * (2.6 + i * 1.95), base + y, 0, 2, .45, .9, concrete, [.46 + i * .013, .035, 6])
  p.bar(0, base + 23.4, 0, 1.1, 4.6, 1.1, concrete, [.49, .035, 6])
  // Outside: the robe in a mosaic of soapstone, from the feet up. [height, half width, half depth]
  const robe = [[0, 3.3, 2.6], [2, 3, 2.45], [5, 2.8, 2.3], [9, 2.65, 2.2], [13, 2.7, 2.15], [16.5, 2.95, 2.1], [19.5, 3.3, 2.05], [22, 3.45, 1.95], [23.6, 2.5, 1.65], [24.6, 1.25, 1.2]]
  const around = 20, shape = (y: number) => { const i = Math.max(1, robe.findIndex(r => r[0] >= y)), [a, b] = [robe[i - 1], robe[i]], t = (y - a[0]) / (b[0] - a[0]); return [a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t] }
  const skin = (i: number, y: number, inner: number): Point => {
    const a = i / around * 2 * Math.PI, [w, d] = shape(y), fold = 1 + (i % 2 ? .055 : -.035) * Math.min(1, (24 - y) / 10)
    return [Math.cos(a) * w * fold * inner, base + y, Math.sin(a) * d * fold * inner]
  }
  const rows = 16, top = 24.6
  for (let r = 0; r < rows; r++) for (let i = 0; i < around; i++) {
    const y0 = r / rows * top, y1 = (r + 1) / rows * top, side = (j: number): Point[] => [skin(j, y0, .8), skin(j, y0, 1), skin(j, y1, 1), skin(j, y1, .8)]
    p.block(side(i), side(i + 1), stone[(i * 2 + r) % 3], [.4 + r * .017 + i % (around / 2) * .004, .03, 5])
  }
  // The sleeves hang from the arms, from the shoulder to the hand. [x, top, bottom, half depth]
  const arm = [[2.6, 23.4, 18.2, 1.5], [4.6, 23.2, 18.9, 1.45], [6.6, 23, 19.5, 1.35], [8.6, 22.8, 20, 1.25], [10.6, 22.6, 20.3, 1.15], [12.2, 22.4, 20.5, 1.05], [12.3, 22, 20.9, .7], [14, 21.9, 21.1, .65]]
  for (const s of [-1, 1]) arm.slice(1).forEach((b, i) => {
    const a = arm[i], t: Turn = [.68 + i * .015, .035, 6]
    // An upper and a lower half, narrower at the edges than in the middle.
    const ring = ([x, up, low, d]: number[]) => { const mid = up - (up - low) * .38; return { x: s * x, up: base + up, mid: base + mid, low: base + low, d } }, A = ring(a), B = ring(b)
    const upper = (q: typeof A): Point[] => [[q.x, q.mid, -q.d], [q.x, q.mid, q.d], [q.x, q.up, q.d * .55], [q.x, q.up, -q.d * .55]], lower = (q: typeof A): Point[] => [[q.x, q.low, -q.d * .5], [q.x, q.low, q.d * .5], [q.x, q.mid, q.d], [q.x, q.mid, -q.d]]
    p.block(upper(A), upper(B), stone[i % 3], t); p.block(lower(A), lower(B), stone[(i + 1) % 3], [t[0] + .006, .035, 6])
  })
  // The head, bowed a little forward. [height, half width, half depth, forward]
  const head = [[24.2, .75, .8, 0], [25.4, .85, .95, .1], [26, 1.15, 1.2, .25], [27.2, 1.35, 1.45, .3], [28.6, 1.3, 1.45, .2], [29.6, .85, 1, .1], [30, .15, .2, .05]]
  head.slice(1).forEach((b, r) => { for (let i = 0; i < 12; i++) {
    const corner = ([y, w, d, f]: number[], j: number): Point => { const a = j / 12 * 2 * Math.PI; return [Math.cos(a) * w, base + y, Math.sin(a) * d - f] }, a = head[r], middle = ([y, , , f]: number[]): Point => [0, base + y, -f]
    const side = (j: number): Point[] => [middle(a), corner(a, j), corner(b, j), middle(b)]
    p.block(side(i), side(i + 1), stone[(i + r) % 3], [.8 + r * .009, .04, 13])
  } })
  // Scaffolding: a tower round the figure and a wing under each arm.
  const frame = (x0: number, x1: number, z: number, high: number, late: number) => {
    for (let x = x0; x <= x1 + .1; x += 2.6) for (const s of [-1, 1]) for (let y = -10; y < high; y += 4) p.bar(x, y, s * z, .28, Math.min(4, high - y), .28, steel, [.13 + late + (y + 10) * .0062, .03, -5, .88 + (high - y) * .0016])
    for (let y = 2; y <= high; y += 2.9) {
      const t: Turn = [.14 + late + (y + 10) * .0062, .03, -5, .88 + (high - y) * .0016]
      for (const s of [-1, 1]) p.bar((x0 + x1) / 2, y, s * z, x1 - x0, .24, .5, '#a98258', t)
      for (const x of [x0, x1]) p.bar(x, y, 0, .5, .24, z * 2, '#a98258', t)
    }
  }
  frame(-5.2, 5.2, 4.2, 38.5, 0); frame(5.6, 16, 2.6, 32, .06); frame(-16, -5.6, 2.6, 32, .06)
  return p.mesh()
}

const clamp = (v: number) => Math.min(1, Math.max(0, v)), smooth = (v: number) => { const t = clamp(v); return t * t * (3 - 2 * t) }
const timber = ['#8a6440', '#7a5636', '#98724a'], thatch = ['#a08a55', '#93804e'], fresh = ['#b98f5c', '#ac8351', '#c29a67']

/** How far the galleon of 1663 is on its way: keel, ribs, planks and castles on the slip, afloat at .78, then masts and sails.
    Known are only the first and the last year. */
export const afloat = (year: number) => {
  const steps = [[1659, 0], [1661, .1], [1663.3, .68], [1663.55, .78], [1663.9, 1]], i = Math.max(1, steps.findIndex(s => s[0] >= year)), [a, b] = [steps[i - 1], steps[i]]
  return year >= 1663.9 ? 1 : a[1] + (b[1] - a[1]) * clamp((year - a[0]) / (b[0] - a[0]))
}
/** The slip of the yard: its height above the sea `u` metres from the shore, less than 0 being inland, and where the hull stands on it. */
const slope = .085, slip = (u: number) => 1.9 - slope * u, stand = -34, size = 1.3, keel = 6.6

/** Where the ship is: stern first down the slip, then round to its mooring beside the beach. */
export function galleonPlace(object: T.Object3D, top: T.Vector3, year: number, yard: Landmark, city: City) {
  const done = afloat(year), a = (yard.angle ?? 0) * Math.PI / 180, [x, z] = city.flat(yard.at), run = clamp((done - .68) / .05) ** 1.7, round = smooth((done - .725) / .055)
  const u = stand + (62 - stand) * run, v = -62 * round, y = (slip(stand) + keel) * (1 - run) ** 1.25
  object.position.set(x + u * Math.cos(a) - v * Math.sin(a), y, z + u * Math.sin(a) + v * Math.cos(a))
  object.rotation.set(0, -(a + Math.PI * (1 + round / 2)), Math.atan(slope) * (1 - smooth(run)))
  top.set(object.position.x, y + (done > .8 ? 46 : 20), object.position.z)
}

/** The Padre Eterno, bow towards +x and the sea at y 0. The size is known, the form that of large ships of its time. */
export function galleon() {
  const p = new Pieces(), k = size, half = 26.5
  const wide = (t: number) => 7.1 * (t > .3 ? 1 - ((t - .3) / .7) ** 2.3 * .97 : t < -.3 ? 1 - ((-t - .3) / .7) ** 2 * .34 : 1)
  const low = (t: number) => -5 + 7.5 * Math.max(0, (t - .74) / .26) ** 2.2 + 1.6 * Math.max(0, (-t - .85) / .15) ** 2, rail = (t: number) => 4.6 + 1.9 * t * t + (t < 0 ? 2.2 * t * t : 0)
  /** A point of the skin: t from stern to bow, q from keel to rail, s the side. */
  const skin = (t: number, q: number, s: number, inner = 0): Point => {
    const full = q ** (.42 + 1.1 * Math.abs(t) ** 4) * (q > .72 ? 1 - (q - .72) * .45 : 1), b = Math.max(0, wide(t) * full - inner)
    return [(t * half + Math.max(0, t - .7) * 7 * q) * k, (low(t) + (rail(t) - low(t)) * q) * k, s * b * k]
  }
  const q8 = Array.from({ length: 10 }, (_, i) => i / 9)
  // Keel, stem and sternpost.
  for (let i = 0; i < 8; i++) { const x = (t: number) => t * half * .86 * k; p.bar(x((i * 2 - 7) / 8), -5.6 * k, 0, half * .86 * k / 4 + .3, 1.1 * k, .9 * k, timber[i % 3], [.004 + i * .009, .03, 9]) }
  for (let i = 0; i < 5; i++) { const at = (j: number): Point => { const v = skin(.8 + j * .04, 0, 1), top = skin(1, j / 5, 1); return j < 3 ? [v[0], v[1] - .3, 0] : [top[0] + .4, top[1], 0] }; p.beam(at(i), at(i + 1), 1.2 * k, timber[i % 3], [.07 + i * .006, .03, 9]) }
  p.beam([-half * .86 * k, -5.2 * k, 0], [-half * 1.03 * k, 7 * k, 0], 1.2 * k, timber[0], [.09, .03, 9])
  // Ribs, from the middle to both ends.
  const ribs = 30
  for (let i = 0; i <= ribs; i++) { const t = -.96 + i / ribs * 1.88, start = .1 + Math.abs(i - ribs / 2) / ribs * .3; for (const s of [-1, 1]) for (let j = 0; j < 9; j++) p.beam(skin(t, q8[j], s, .35), skin(t, q8[j + 1], s, .35), .62 * k, timber[(i + j) % 3], [start + j * .005, .025, 10]) }
  // Planks, row over row from the keel; white stuff against worm below the water, a painted band above the guns.
  const long = 26
  for (let r = 0; r < 9; r++) for (let i = 0; i < long; i++) for (const s of [-1, 1]) {
    const t0 = -1 + i / long * 2, t1 = t0 + 2 / long, side = (t: number): Point[] => [skin(t, q8[r], s, .3), skin(t, q8[r], s), skin(t, q8[r + 1], s), skin(t, q8[r + 1], s, .3)]
    p.block(side(t0), side(t1), r < 4 ? i % 2 ? '#c9bf9f' : '#c2b797' : r === 6 ? '#3f2f22' : r === 8 ? '#b7862f' : ['#7f5531', '#875c37', '#784f2c'][(i + r) % 3], [.3 + r * .024 + i % 13 * .0025, .03, 7])
  }
  for (let i = 0; i < 13; i++) for (const s of [-1, 1]) for (const q of [.66, .88]) { const [x, y, z] = skin(-.72 + i * .115, q, s); if (i % 2 || q < .8) p.bar(x, y - .6 * k, z, 1.15 * k, 1.1 * k, .5, '#7a2c1f', [.56 + i * .003, .02, 4]) }
  // Decks: the waist, a half deck and a poop aft, the forecastle.
  const deck = (t0: number, t1: number, up: number, tone: string, start: number) => { for (let i = 0; i < 6; i++) { const e = (t: number): Point[] => { const [x, y, z] = skin(t, .9, 1); return [[x, y + up * k, -z], [x, y + up * k, z], [x, y + (up - .4) * k, z], [x, y + (up - .4) * k, -z]] }; p.block(e(t0 + (t1 - t0) * i / 6), e(t0 + (t1 - t0) * (i + 1) / 6), tone, [start + i * .004, .025, 8]) } }
  deck(-.98, .94, 0, '#c4a273', .52)
  const castle = (t0: number, t1: number, base: number, high: number, start: number) => {
    for (let i = 0; i < 6; i++) for (const s of [-1, 1]) { const e = (t: number): Point[] => { const [x, y, z] = skin(t, 1, s), b = y + (base - .5) * k; return [[x, b, z], [x, b, z - s * .4], [x, b + high * k, (z - s * .4) * .95], [x, b + high * k, z * .95]] }; p.block(e(t0 + (t1 - t0) * i / 6), e(t0 + (t1 - t0) * (i + 1) / 6), i % 2 ? '#a5522f' : '#ad5a35', [start + i * .004, .025, 7]) }
    deck(t0, t1, base + high - .1, '#c4a273', start + .03)
    for (const t of [t0, t1]) { const [x, y, z] = skin(t, 1, 1); p.bar(x, y + (base - .5) * k, 0, .5, high * k, z * 1.9, '#8f4a2b', [start + .02, .025, 7]) }
  }
  castle(-1, -.34, 0, 2.7, .56); castle(-1, -.62, 2.6, 2.4, .6); castle(.56, .93, 0, 2.6, .57)
  // The stern with its gallery of windows and the lanterns.
  { const [x, y, z] = skin(-1, 1, 1); for (let r = 0; r < 3; r++) { p.bar(x - .7, y + (r * 2 - 2) * k, 0, 1, .5 * k, z * 2, '#c99a3a', [.62 + r * .008, .025, 6]); for (let i = 0; i < 5; i++) p.bar(x - .5, y + (r * 2 - 1.4) * k, (i - 2) * z * .36, .6, 1.1 * k, 1.1 * k, r === 1 ? '#e8c873' : '#2d3a42', [.635 + r * .008, .025, 6]) }
    for (const s of [-1, 0, 1]) p.bar(x - .6, y + 5 * k, s * z * .6, 1.1 * k, 1.9 * k, 1.1 * k, '#d9b14a', [.66, .02, 5]) }
  for (let i = 0; i < 3; i++) p.beam([skin(1, 1, 1)[0] + i * 1.5 * k, (5.2 + i * .5) * k, 0], [skin(1, 1, 1)[0] + (i + 1) * 1.7 * k, (5.7 + i * .5) * k, 0], (1.3 - i * .25) * k, i === 2 ? '#d9b14a' : '#7f5531', [.65, .02, 5])
  // Afloat: masts, yards, shrouds, and the sails last.
  const spar = '#8d6a45', cloth = '#ece4cd'
  p.beam([half * .8 * k, 6 * k, 0], [(half + 14) * k, 15.5 * k, 0], .8 * k, spar, [.8, .04, 12])
  for (const [n, [x, high, w]] of [[11.5, 34, 19], [-2, 39, 22], [-16, 29, 13]].entries()) {
    const X = x * k, t: Turn = [.8 + n * .02, .04, 26], foot = -1
    p.beam([X, foot, 0], [X, high * .56 * k, 0], 1.25 * k, spar, t); p.beam([X, high * .52 * k, 0], [X, high * .86 * k, 0], .8 * k, spar, [t[0] + .03, .04, 20]); p.beam([X, high * .84 * k, 0], [X, high * 1.04 * k, 0], .45 * k, spar, [t[0] + .045, .04, 16])
    for (const y of [.55, .85]) p.bar(X, high * y * k, 0, 3 * k, .7 * k, 3 * k, '#6b4a30', [t[0] + .035, .03, 14])
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) p.beam([X + (i * 1.5 - 3.6) * k, 5.2 * k, s * wide(x / half) * .96 * k], [X, high * .55 * k, s * .5], .17 * k, '#4a3b2a', [t[0] + .05, .03, 4])
    if (n === 2) { // A lateen yard behind.
      p.beam([X - 9 * k, 24 * k, 0], [X + 7 * k, 7 * k, 0], .45 * k, spar, [.89, .03, 12])
      const sail = (z: number): Point[] => [[X - 8.6 * k, 23.3 * k, z], [X + 6.4 * k, 7.5 * k, z], [X - 7.5 * k, 9 * k, z + .8 * k], [X - 8.4 * k, 19 * k, z + .5 * k]]; p.block(sail(.1), sail(.45), cloth, [.95, .04, 7])
    }
    for (const [at, share, set] of [[.5, 1, 0], [.8, .72, .24], [.99, .46, .13]] as const) {
      if (n === 2 && at === .5) continue
      const Y = high * at * k, W = w * share * k, X1 = X + 1 * k
      p.bar(X1, Y, 0, .55 * k, .55 * k, W, spar, [.88 + n * .006, .03, 10])
      // The great sails stay furled at the mooring; the upper ones hang loose to dry.
      if (!set) p.bar(X1, Y - .9 * k, 0, 1.1 * k, 1 * k, W * .9, '#ddd3b8', [.93 + n * .006, .03, 5])
      else for (let i = 0; i < 4; i++) { const row = (j: number): Point[] => { const y = Y - high * set * k * j / 4, belly = Math.sin(j / 4 * Math.PI) * 1.9 * k, b = W * (.88 + j * .05) / 2; return [[X1 + belly, y, -b], [X1 + belly, y, b], [X1 + belly + .3, y, b], [X1 + belly + .3, y, -b]] }; p.block(row(i), row(i + 1), i % 2 ? cloth : '#e6dcc3', [.95 + i * .004, .035, 8]) }
    }
    p.block([[X, high * 1.04 * k, 0], [X, high * 1.11 * k, 0], [X, high * 1.11 * k, .2], [X, high * 1.04 * k, .2]], [[X - 6 * k, high * 1.05 * k, 1.5], [X - 6 * k, high * 1.1 * k, 1.5], [X - 6 * k, high * 1.1 * k, 1.7], [X - 6 * k, high * 1.05 * k, 1.7]], n === 1 ? '#f7f4ea' : '#2f6b46', [.96, .03, 5])
  }
  return p.mesh()
}

/** The yard on the beach: x runs out to sea from the shore. An illustration; no plan or picture of it is known. */
export function shipyard(m: Landmark, city: City) {
  const p = new Pieces(), a = (m.angle ?? 0) * Math.PI / 180, [x0, z0] = city.flat(m.at), base = Math.max(.8, city.ground(x0, z0))
  // Heights above the sea become heights above the origin of the model.
  const g = (u: number, v: number) => Math.max(-7, city.ground(x0 + u * Math.cos(a) - v * Math.sin(a), z0 + u * Math.sin(a) + v * Math.cos(a))) - base, way = (u: number) => slip(u) - base, still: Turn = [0, .01, 0]
  // Two ways of heavy timber on sleepers and posts, from behind the bow to under the water.
  for (let i = 0; i < 24; i++) {
    const u = -76 + i * 5.2, top = way(u)
    p.bar(u, top - 1.9, 0, 1.1, 1, 15, timber[i % 3], still)
    for (const s of [-1, 1]) { const f = g(u, s * 6.2); if (top - 1.9 > f - .5) p.bar(u, f - 1, s * 6.2, 1.1, top - .9 - f, 1.1, timber[1], still); if (i < 23) p.beam([u, top - .5, s * 3.4], [u + 5.3, way(u + 5.3) - .5, s * 3.4], 1.2, '#9a7850', still) }
  }
  for (let i = 0; i < 38; i++) { const u = -76 + i * 2.6; p.bar(u, way(u) - .9, 0, 2.2, .4, 13, ['#b08a5c', '#a37d50', '#ba9466'][i % 3], still) }
  // Blocks under the keel and slanting props under the bilges, knocked away for the launch.
  const free = .66
  for (let i = 0; i < 12; i++) {
    const u = stand - 29 + i * 5.2, top = way(u)
    p.bar(u, top - 1, 0, 2, 1.2, 1.8, timber[(i + 1) % 3], [.01, .02, 3])
    for (const s of [-1, 1]) if (i) { const f = g(u, s * 14); p.beam([u, Math.max(f, -1.5), s * 14], [u, top + 5.4, s * 7.3], .75, timber[i % 3], [.2 + i * .004, .03, -8, free + i * .001]) }
  }
  // Scaffolds along both sides, with ramps, and a pair of sheerlegs astride the hull.
  for (const s of [-1, 1]) {
    for (let i = 0; i < 13; i++) { const u = stand - 38 + i * 6.3; for (const v of [11.6, 14.6]) { const f = Math.max(-5, g(u, s * v)) - 1; p.bar(u, f, s * v, .55, way(u) + 17.5 - f, .55, '#8a6440', [.13 + i * .004, .03, -20, free - .012 + i * .001]) } }
    for (const [n, y] of [5.5, 11, 16.5].entries()) for (let i = 0; i < 12; i++) { const u = stand - 38 + i * 6.3; p.beam([u, way(u) + y, s * 13.1], [u + 6.4, way(u + 6.3) + y, s * 13.1], .5, '#b08a5c', [.16 + n * .06 + i * .003, .03, -18, free - .02 + i * .001]); p.bar(u + 3.1, way(u + 3.1) + y - .1, s * 13.1, 6.4, .35, 3.2, i % 2 ? '#b8925f' : '#ab8553', [.16 + n * .06 + i * .003, .03, -18, free - .02 + i * .001]) }
    p.beam([stand - 62, g(stand - 62, s * 13), s * 13], [stand - 38, way(stand - 38) + 5.5, s * 13.1], 1.9, '#b08a5c', [.18, .03, -10, free])
    p.beam([stand + 12, g(stand + 12, s * 17), s * 17], [stand + 6, 40, 0], .95, timber[0], [.1, .04, -44, free - .01])
  }
  p.beam([stand + 6, 39, 0], [stand + 6, 24, 0], .25, '#3f3a33', [.12, .03, -30, free - .01])
  // Logs in stacks that the ship uses up, the one great trunk for its main mast on trestles, sawn planks.
  const log = (u: number, v: number, l: number, r: number, up: number, turn: number, tone: string, t: Turn) => { const y = g(u, v) + up + r, c = Math.cos(turn) * l / 2, s = Math.sin(turn) * l / 2; p.beam([u - c, y, v - s], [u + c, y, v + s], r * 1.8, tone, t) }
  for (const [n, [u, v, turn, end]] of [[-42, 33, .1, .3], [-66, 37, .15, .45], [-40, -34, -.1, .58], [-64, -36, 0, 9], [-88, 30, .3, 9]].entries()) for (let row = 0, k = 0; row < 3; row++) for (let i = 0; i < 5 - row; i++, k++) log(u, v + (i - (4 - row) / 2) * 2.1, 17 + (n + k) % 3 * 2, 1.05, row * 1.75, turn, timber[(k + n) % 3], [0, .01, 0, end - k * .006])
  for (const s of [-13, 0, 13]) p.bar(-21 + s * .1, g(-21, 30) - 1, 27 + s, 3, 3.6, 1.2, timber[1], [0, .01, 0, .84])
  p.beam([-22, g(-22, 11) + 3.6, 21 - 7], [-20, g(-20, 47) + 3.4, 48], 1.9, fresh[0], [.05, .02, 5, .8])
  for (let i = 0; i < 9; i++) p.bar(-24 - i % 3 * 7, g(-28, -28) + Math.floor(i / 3) * .9, -26, 6, .8, 5, fresh[i % 3], [.08 + i * .01, .02, 5, i > 2 ? .5 + i * .01 : 9])
  // Saw pits: a log over a hole, a man above and one below.
  for (const [u, v] of [[-58, -56], [-42, -58], [-60, 58]]) {
    const y = g(u, v); p.bar(u, y - .3, v, 13, .55, 4.4, '#3a2d20', still); for (const s of [-1, 1]) { p.bar(u, y, v + s * 2.5, 14, .8, .7, timber[0], still); p.bar(u + s * 5, y, v, .8, 3, 6, timber[1], still) }
    p.beam([u - 8, y + 3.7, v], [u + 8, y + 3.7, v], 1.6, fresh[1], still); p.bar(u + 1, y + .5, v, .25, 6, 1.2, '#9aa0a2', still)
  }
  // Sheds on posts, the smithy with its chimney, and the huts of the workmen.
  const roof = (u: number, v: number, l: number, w: number, y: number, h: number, n: number) => { for (const s of [-1, 1]) p.block([[u - l / 2, y, v + s * w / 2], [u - l / 2, y + h, v], [u - l / 2, y + h - .8, v], [u - l / 2, y - .8, v + s * w / 2]], [[u + l / 2, y, v + s * w / 2], [u + l / 2, y + h, v], [u + l / 2, y + h - .8, v], [u + l / 2, y - .8, v + s * w / 2]], thatch[n % 2], still) }
  const hut = (u: number, v: number, l: number, w: number, n: number) => { const y = g(u, v); p.bar(u, y - 1.5, v, l, 6.4, w, ['#c9b48c', '#bfa77c', '#d6c7a2'][n % 3], still); p.bar(u + l / 2, y, v, .3, 3.9, 2.2, '#4a3826', still); roof(u, v, l + 2, w + 2.4, y + 4.7, w * .55, n); for (const s of [-1, 1]) p.block([[u + s * l * .5, y + 4.7, v - w / 2], [u + s * l * .5, y + 4.7, v + w / 2], [u + s * l * .5, y + 4.7 + w * .5, v + .1], [u + s * l * .5, y + 4.7 + w * .5, v - .1]], [[u + s * l * .47, y + 4.7, v - w / 2], [u + s * l * .47, y + 4.7, v + w / 2], [u + s * l * .47, y + 4.7 + w * .5, v + .1], [u + s * l * .47, y + 4.7 + w * .5, v - .1]], '#c9b48c', still) }
  for (const [u, v, l, w] of [[-90, -40, 34, 13], [-93, 52, 30, 12]]) { const y = g(u, v); for (let i = 0; i < 5; i++) for (const s of [-1, 1]) p.bar(u + (i / 4 - .5) * (l - 2), y - 1.5, v + s * (w / 2 - .6), .8, 8.4, .8, timber[i % 3], still); roof(u, v, l + 2, w + 3, y + 6.8, 5, 0); for (let i = 0; i < 4; i++) p.bar(u - 9 + i * 6, y, v, 4.5, 1.2 + i % 2, 5, fresh[i % 3], still) }
  hut(-30, -80, 13, 9, 0); { const y = g(-30, -80); p.bar(-36, y, -85, 3, 12.5, 3, '#8d8378', still) }
  for (const [n, [u, v]] of [[-112, -18], [-116, 6], [-110, 30], [-62, 82], [-80, 78], [-66, -84], [-86, -78]].entries()) hut(u, v, 10 + n % 3, 7.6, n)
  // Barrels of pitch, and a pot over the fire.
  for (let i = 0; i < 9; i++) p.bar(-14 + i % 3 * 2.4, g(-12, 36), 34 + Math.floor(i / 3) * 2.4, 1.7, 2.3, 1.7, i % 2 ? '#5b4632' : '#6b5239', still)
  // The jetty.
  for (let i = 0; i < 10; i++) { const u = -9 + i * 5.6; for (const s of [-1, 1]) p.bar(u, -8, 62 + s * 2, .8, 9.6, .8, timber[1], still); p.bar(u + 1, 1.1, 62, 5.4, .5, 5, i % 2 ? '#a5835a' : '#997850', still) }
  p.bar(45, 1.1, 62, 7, .5, 13, '#a5835a', still); for (const s of [-1, 1]) for (const e of [-1, 1]) p.bar(45 + e * 3, -8, 62 + s * 6, .8, 10.6, .8, timber[0], still)
  return p.mesh()
}

/** The level of a terminal: the usual height of the ground under its ring, not that in its middle. */
export const footing = (m: Landmark, city: City) => { const [x, z] = city.flat(m.at), r = (m.size![0] - m.size![1]) / 2; return Math.max(.8, Array.from({ length: 24 }, (_, i) => { const q = ((m.angle ?? 0) + 180 + (i / 23 - .5) * (m.arc ?? 170)) * Math.PI / 180; return city.ground(x + Math.cos(q) * r, z + Math.sin(q) * r) }).sort((a, b) => a - b)[12]) }

/** An airport building in the shape of a wide horseshoe, open towards +x to the road and the car park, with a gate for an aeroplane
    all along its outer side. `size` is the diameter and the depth of the building, `arc` how far it reaches round in degrees. */
export function terminal(m: Landmark, plane: (tone: string) => T.BufferGeometry[], city: City) {
  const p = new Pieces(), R = m.size![0] / 2, D = m.size![1], H = m.height, n = 44, reach = (m.arc ?? 170) * Math.PI / 180, turned = (m.angle ?? 0) * Math.PI / 180, [x0, z0] = city.flat(m.at), base = footing(m, city)
  const g = (x: number, z: number) => city.ground(x0 + x * Math.cos(turned) - z * Math.sin(turned), z0 + x * Math.sin(turned) + z * Math.cos(turned)) - base
  const at = (q: number, d: number, y: number): Point => [-Math.cos(q) * (R - d), y, Math.sin(q) * (R - d)]
  const arc = (from: number, to: number, outline: [number, number][], tone: string, t: Turn) => p.block(outline.map(([d, y]) => at(from, d, y)), outline.map(([d, y]) => at(to, d, y)), tone, t)
  const concrete = ['#cbc6b9', '#c4bfb1'], glass = '#46545d', slab = '#dedacd', f1 = H * .3, f2 = H * .62
  const ring = (a: number, b: number, d0: number, d1: number, y0: number, y1: number, tone: string, t: Turn) => arc(a, b, [[d0, y0], [d1, y0], [d1, y1], [d0, y1]], tone, t)
  for (let i = 0; i < n; i++) {
    const a = (i / n - .5) * reach, b = a + reach / n, s = Math.abs(i - (n - 1) / 2) / n, tone = concrete[i % 2]
    // Ground floor, then two storeys of glass between slabs that stand out, and the roof.
    ring(a, b, 7, D - 5, -9, f1, '#8b8d88', [.02 + s * .1, .05, -9])
    ring(a, b, 1, D, f1, f1 + 1.5, slab, [.14 + s * .16, .05, 14]); ring(a, b, 5, D - 6, f1 + 1.5, f2, glass, [.6 + s * .16, .05, 10])
    ring(a, b, 1, D, f2, f2 + 1.5, slab, [.28 + s * .16, .05, 14]); ring(a, b, 5, D - 6, f2 + 1.5, H, glass, [.66 + s * .16, .05, 10])
    ring(a, b, -1.5, D + 2, H, H + 1.8, slab, [.42 + s * .16, .05, 16]); ring(a, b, 24, D - 24, H + 1.8, H + 4.6, i % 4 === 1 ? glass : tone, [.54 + s * .14, .05, 12])
    // Pillars in front of the glass on both sides and beams over the roof.
    const thin = reach / n * .07; for (const [d0, d1] of [[0, 3.4], [D - 3, D + .6]]) ring(a - thin, a + thin, d0, d1, -9, H + 1.8, '#e2ddcf', [.1 + s * .2, .05, -H])
    ring(a - thin, a + thin, 3, D - 3, H + 1.8, H + 2.7, tone, [.6 + s * .1, .05, 8])
    // The raised road for departures along the inner side.
    if (i > 1 && i < n - 2) { ring(a, b, D + 5, D + 15, f1 - .4, f1 + .7, '#77797a', [.7 + s * .1, .05, 9]); if (i % 2) ring(a - thin, a + thin, D + 8, D + 12, -7, f1 - .4, '#b9b5a9', [.68 + s * .1, .04, -9]) }
  }
  for (const e of [-1, 1]) { const q = e * reach / 2; ring(q - .006, q + .006, 1, D, -9, H + 1.8, '#cbc6b9', [.5, .06, 14]) }
  const gates = m.count ?? 12, tones = ['#2d5a8c', '#b5493a', '#2d5a8c', '#2f6b52', '#c08a2c']
  for (let i = 0; i < gates; i++) {
    const q = ((i + .5) / gates - .5) * reach * .96, aside = 9 / R, t: Turn = [.86 + i * .006, .04, 8], [gx, , gz] = at(q, -40, 0)
    // The bridge leaves the building beside the nose of the aeroplane and turns to its door.
    ring(q + aside - .008, q + aside + .008, -19, 4, f1 - .6, f1 + 2.6, '#d5d2c8', t); ring(q + aside * .35, q + aside + .008, -21.5, -18, f1 - .6, f1 + 2.6, '#c2c0b8', t); ring(q + aside - .004, q + aside + .004, -18.5, -17, -6, f1 - .6, '#777b7d', t)
    if (i % 4 !== 2) p.whole(plane(tones[i % tones.length]).map(v => v.scale(1.15, 1.15, 1.15).rotateY(q).translate(gx, Math.max(-2, g(gx, gz)) + 1, gz)), [.955 + i * .002, .015, 0])
  }
  return p.mesh()
}
