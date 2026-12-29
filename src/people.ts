import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { City, Effect } from './city'
import { dreadnought, hang, jet, ship, shipPlaces, type Placed } from './landmarks'
import { assembled } from './assembled'
import { luck, Site, type Spot } from './plan'

// People at work and on the move: builders with their scaffolding, crowds, rowing boats, railways, trains and trams.
// There are few of them, so the processor places each one for every frame. They are drawn larger than life to be seen.
// Nobody appears from nowhere: people come out of a door and go back into one, boats belong to a ship, ships come in from the
// open sea, trains from a station or from beyond the map. Where houses, walls and water leave no room, nobody walks.

const tall = 3.2
const clamp = (v: number) => Math.min(1, Math.max(0, v))
const mix = (a: number, b: number, t: number) => a + (b - a) * t
const toward = ([x, z]: number[], [a, b]: number[]) => Math.atan2(b - z, a - x)
/** What remains of `v` after whole rounds of `n`. */
const round = (v: number, n: number) => (v % n + n) % n

const paint = (g: T.BufferGeometry, color: string) => {
  const plain = g.index ? g.toNonIndexed() : g, c = new T.Color(color), n = plain.attributes.position.count, a = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) c.toArray(a, i * 3)
  plain.setAttribute('color', new T.BufferAttribute(a, 3)); plain.deleteAttribute('uv')
  return plain
}
const box = (l: number, h: number, w: number, x: number, y: number, z: number, color: string) => paint(new T.BoxGeometry(l, h, w).translate(x, y + h / 2, z), color)
const wheel = (r: number, x: number, z: number) => paint(new T.CylinderGeometry(r, r, .4, 10).rotateX(Math.PI / 2).translate(x, r, z), '#2e2a27')
const wood = '#8a6440'

interface Cloth { coat: string; legs: string; belt: string; cap: string; band: string }
const blue: Cloth = { coat: '#232a3f', legs: '#232a3f', belt: '#232a3f', cap: '#1d2438', band: '#9c2f28' }
const khaki: Cloth = { coat: '#a08a58', legs: '#8f7b4e', belt: '#5b4030', cap: '#5c5f50', band: '#4c4f42' }
const soldier = (c: Cloth) => [box(.26, .72, .4, 0, 0, 0, c.legs), box(.34, .16, .44, .04, 0, 0, '#1c1a19'), box(.34, .72, .52, 0, .7, 0, c.coat), box(.36, .07, .54, 0, .82, 0, c.belt), box(.24, .26, .24, .02, 1.42, 0, '#a87556'), box(.28, .16, .28, 0, 1.64, 0, c.cap), box(.3, .05, .3, 0, 1.62, 0, c.band), box(.14, .03, .26, .18, 1.62, 0, '#15151a'), box(.06, 1.3, .06, .14, .72, .3, '#5b4030'), box(.03, .42, .03, .14, 2.02, .3, '#c9ced2')]
const gunner = (c: Cloth) => [box(.28, .72, .4, 0, 0, 0, c.coat), box(.34, .72, .52, 0, .7, 0, c.coat), box(.03, .7, .42, -.02, 0, 0, c.band), box(.24, .26, .24, .02, 1.42, 0, '#8a5d42'), box(.28, .16, .28, 0, 1.64, 0, c.cap), box(.3, .05, .3, 0, 1.62, 0, c.band)]
const rider = (c: Cloth) => [box(.34, .74, .5, 0, 1.72, 0, c.coat), ...[-.36, .36].map(z => paint(new T.BoxGeometry(.22, .95, .16).rotateZ(.35).translate(.14, 1.4, z), c.coat)), box(.24, .26, .24, .02, 2.46, 0, '#a87556'), box(.28, .16, .28, 0, 2.68, 0, c.cap), box(.3, .05, .3, 0, 2.66, 0, c.band), box(.5, .12, .12, .3, 2, .2, c.coat)]

// Models look along x.
const models = {
  body: () => [paint(new T.CylinderGeometry(.2, .34, 1.35, 6).translate(0, .68, 0), '#ffffff')],
  head: () => [paint(new T.IcosahedronGeometry(.24, 0).translate(0, 1.56, 0), '#ffffff')],
  load: () => [box(.75, .5, .6, .1, 1.75, 0, '#cbbd9d')],
  boat: () => [paint(new T.CylinderGeometry(1, .6, 1, 8).scale(8, 1.7, 2.1).translate(0, .4, 0), '#6b4a30'), box(12, .3, 2.6, 0, 1.1, 0, '#a58055'),
    ...[-4, -1.5, 1, 3.5].flatMap(x => [paint(new T.CylinderGeometry(.5, .8, 2.6, 6).translate(x, 2.4, 0), x > 3 ? '#8d3b2c' : '#d9cfb8'), paint(new T.IcosahedronGeometry(.55, 0).translate(x, 4.2, 0), '#8a5d42'), box(.25, .25, 11, x + .8, 1.6, 0, wood)])],
  engine: () => [paint(new T.CylinderGeometry(1.5, 1.5, 9, 12).rotateZ(Math.PI / 2).translate(1.5, 3, 0), '#2f4a3c'), box(4, 5, 3.6, -4.6, 1.2, 0, '#7a2f24'), box(4.8, .5, 4.2, -4.6, 6.2, 0, '#2e2a27'),
    paint(new T.CylinderGeometry(.9, .5, 3, 8).translate(4.6, 5.6, 0), '#2e2a27'), ...[-4, 0, 3.5].flatMap(x => [wheel(1.3, x, 1.7), wheel(1.3, x, -1.7)])],
  wagon: () => [box(12, 4.2, 3.6, 0, 1.6, 0, '#8d4b2f'), box(12.6, .5, 4, 0, 5.8, 0, '#d8cfb9'), box(11, 1.3, 3.7, 0, 3.6, 0, '#39424a'), ...[-4, 4].flatMap(x => [wheel(1, x, 1.7), wheel(1, x, -1.7)])],
  tram: () => [box(9, .7, 3.4, -2, 1.1, 0, '#8d3b2c'), box(9.6, .4, 3.8, -2, 5.6, 0, '#efe6cf'), ...[-6.2, -2, 2.2].flatMap(x => [box(.3, 4, .3, x, 1.7, 1.5, wood), box(.3, 4, .3, x, 1.7, -1.5, wood)]),
    ...[-5, -2.8, -.6, 1.4].map(x => box(.9, 1.7, 2.8, x, 1.8, 0, '#4f6470')), ...[-5, 1].flatMap(x => [wheel(.8, x, 1.6), wheel(.8, x, -1.6)]),
    ...[-1, 1].flatMap(z => [box(3.4, 1.5, .9, 7.5, 1.8, z, '#5b4030'), box(.7, 1.8, .6, 9.2, 2.8, z, '#5b4030'), ...[6.2, 8.8].map(x => box(.35, 1.9, .6, x, 0, z, '#46321f'))])],
  // Without mules, with a pole up to the wire.
  electric: () => [...models.tram().slice(0, 14), box(3.4, 1.2, 3.4, 4.4, 1.1, 0, '#8d3b2c'), box(.2, 3, .2, -2, 6, 0, '#3a3a3a'), box(.8, .6, .8, 6.4, 2.6, 0, '#f2e3b0')],
  // Cabins of a cableway, below the point where they hang from the cable.
  cabin: () => [box(3, .8, 1, 0, -.6, 0, '#3f4346'), box(.5, 2, .5, 0, -2.2, 0, '#3f4346'), box(11, .7, 5.6, 0, -2.8, 0, '#8a6232'), box(10, 6, 5, 0, -8.8, 0, '#e2a840'), box(9, 2.2, 5.2, 0, -5.8, 0, '#3b3a36'), box(10.2, 2.2, 3.8, 0, -5.8, 0, '#3b3a36'), ...[-2.6, 0, 2.6].map(x => box(.6, 2.2, 5.3, x, -5.8, 0, '#e2a840'))],
  bubble: () => [box(3, .8, 1, 0, -.6, 0, '#3f4346'), box(.5, 2, .5, 0, -2.2, 0, '#3f4346'), paint(new T.SphereGeometry(1, 12, 8).scale(6.4, 3.6, 3.6).translate(0, -5.3, 0), '#b9e0ec'), paint(new T.SphereGeometry(1, 12, 3, 0, 6.2832, 2, 1.1416).scale(6.5, 3.7, 3.7).translate(0, -5.3, 0), '#f6f3ea'), box(6, .5, 3.4, 0, -2.3, 0, '#f6f3ea')],
  mule: () => [box(1.7, .8, .6, 0, .9, 0, '#6a4c36'), box(.5, .9, .35, 1, 1.35, 0, '#6a4c36'), box(.6, .35, .3, 1.35, 1.95, 0, '#59402d'), ...[-.65, .65].flatMap(x => [-.2, .2].map(z => box(.18, .95, .18, x, 0, z, '#46321f'))), ...[-.5, .5].map(z => box(1, .7, .45, -.05, 1.1, z, '#d9a52e')), box(1, .2, 1.1, -.05, 1.75, 0, '#b98a4e')],
  lorry: () => [box(2.4, 2.2, 2.4, 3, .9, 0, '#7a2f24'), box(1.5, 1.1, 2.3, 4.8, .9, 0, '#7a2f24'), box(5.6, 1.5, 2.6, -1.2, 1.2, 0, '#6b5a42'), box(4.8, .7, 2, -1.2, 2.7, 0, '#cbb48a'), ...[-2.8, 3.8].flatMap(x => [wheel(.8, x, 1.2), wheel(.8, x, -1.2)])],
  mast: () => [box(1.6, 58, 1.6, 0, 0, 0, '#c79a3a'), box(7, 2, 7, 0, 0, 0, '#8f8674')],
  jib: () => [box(46, 1.3, 1.3, 15, 0, 0, '#c79a3a'), box(5, 3, 2.6, -8, -1.6, 0, '#6f665a'), box(.3, 20, .3, 33, -20, 0, '#3f3a33'), box(6, 1.4, 4, 33, -21.4, 0, '#d2ccbd')],
  // Soldiers and horses of 1889, after the painting by Benedito Calixto. They look along x.
  soldier: () => soldier({ coat: '#27304a', legs: '#dcd8cc', belt: '#e8e2d2', cap: '#222a40', band: '#9c2f28' }),
  gunner: () => gunner(blue),
  horse: () => [box(1.7, .72, .56, 0, .95, 0, '#ffffff'), paint(new T.BoxGeometry(.95, .42, .34).rotateZ(.95).translate(.98, 1.82, 0), '#ffffff'), paint(new T.BoxGeometry(.62, .28, .26).rotateZ(-.5).translate(1.42, 2.1, 0), '#eeeeee'), box(.7, .1, .1, .82, 2, 0, '#5a5048'),
    ...[-.66, .66].flatMap(x => [-.19, .19].map(z => box(.17, 1, .17, x, 0, z, '#b9b2aa'))), paint(new T.BoxGeometry(.16, .85, .16).rotateZ(-.35).translate(-1, 1.15, 0), '#4b423b'), box(.72, .08, .66, -.05, 1.66, 0, '#2d4470'), box(.76, .3, .62, -.05, 1.36, 0, '#2d4470')],
  rider: () => rider(blue),
  // The same men in the khaki and steel helmets of 1932.
  soldier32: () => soldier(khaki),
  gunner32: () => gunner(khaki),
  rider32: () => rider(khaki),
  hail: () => [box(.34, .74, .5, 0, 1.72, 0, '#1f2536'), ...[-.36, .36].map(z => paint(new T.BoxGeometry(.22, .95, .16).rotateZ(.35).translate(.14, 1.4, z), '#1f2536')), box(.24, .26, .24, .02, 2.46, 0, '#c99a78'), box(.25, .1, .25, 0, 2.68, 0, '#d9d5cc'), box(.13, .8, .13, .06, 2.4, .3, '#1f2536'), box(.3, .16, .3, .06, 3.2, .3, '#1d2438')],
  cannon: () => [paint(new T.CylinderGeometry(.13, .2, 2.3, 10).rotateZ(-Math.PI / 2 + .1).translate(.75, 1.12, 0), '#b08d45'), box(2.1, .18, .3, -.9, .5, 0, '#5d7a55'), box(.5, .5, .5, 0, .62, 0, '#5d7a55'), ...[-.62, .62].flatMap(z => [paint(new T.TorusGeometry(.72, .07, 5, 16).translate(0, .78, z), '#6b8a60'), ...[0, 1, 2, 3].map(k => paint(new T.BoxGeometry(1.4, .06, .06).rotateZ(k * Math.PI / 4).translate(0, .78, z), '#6b8a60'))])],
  // A tram thrown on its side, and what people pile up across a street.
  wreck: () => models.tram().slice(0, 14).map((g): T.BufferGeometry => g.rotateX(Math.PI / 2 - .12).translate(0, 1.9, 0)),
  plank: () => [box(2.6, .22, .5, 0, 0, 0, '#8a6440')],
  crate: () => [box(1.1, .9, .9, 0, 0, 0, '#ffffff')],
  jet: () => jet(),
  ship: () => ship(40),
  steamer: () => dreadnought(100),
  // The mouth of a tunnel, into which the line sinks.
  mouth: () => [box(9, 11, 2, 0, -2, 7, '#b9b5aa'), box(9, 11, 2, 0, -2, -7, '#b9b5aa'), box(9, 2.5, 16, 0, 8, 0, '#cfcabd'), box(1, 10, 12, 4, -2, 0, '#1d1f20')],
  car: () => [box(1.9, .65, .85, 0, .25, 0, '#ffffff'), box(1, .45, .75, -.1, .9, 0, '#3b444b')],
  sleeper: () => [box(.45, .4, 3.4, 0, 1.75, 0, '#7a5638')],
  puff: () => [paint(new T.IcosahedronGeometry(1, 1), '#ffffff')],
}
type Model = keyof typeof models

const skins = ['#5b3a28', '#6d4630', '#8a5d42', '#a87556', '#c99a78', '#4a2f22']
const working = ['#e6dcc4', '#d8c9a4', '#b9a884', '#efe8d8', '#a98f6c', '#9b6b4a']
const soldiers = ['#2f3d5c', '#26324d', '#3a4866', '#2b3752']
const paints = ['#f0eee8', '#b8bcc0', '#2f3438', '#a5372c', '#3d5f8a', '#d9b13b', '#6e7478']
const coats = ['#7a4326', '#8f5230', '#5b3423', '#a8683c', '#d8d0c2', '#3f2a20', '#c08a56']
const dressed = ['#f0e8d4', '#4a5a70', '#a5483a', '#efe8d8', '#7d9069', '#b59a6e', '#55504c', '#c98f4a', '#7391b5', '#e6dcc4']

/** Copies of one model. */
export class Troop {
  readonly mesh: T.InstancedMesh
  private readonly dummy = new T.Object3D()
  constructor(group: T.Group, model: Model, readonly count: number, colors?: string[], clear = 1) {
    const g = mergeGeometries(models[model]()); g.computeVertexNormals()
    this.mesh = new T.InstancedMesh(g, new T.MeshLambertMaterial({ vertexColors: true, flatShading: true, transparent: clear < 1, opacity: clear, depthWrite: clear === 1 }), count)
    this.mesh.name = model
    // Nobody is seen before being put somewhere.
    this.mesh.instanceMatrix.array.fill(0)
    this.mesh.frustumCulled = false
    if (colors) for (let i = 0; i < count; i++) this.mesh.setColorAt(i, new T.Color(colors[Math.floor(luck(i * 3.1 + count) * colors.length)]))
    group.add(this.mesh)
  }
  put(i: number, x: number, y: number, z: number, way = 0, size = 1, lean = 0) {
    const d = this.dummy
    d.position.set(x, y, z); d.rotation.set(0, -way, -lean, 'YXZ'); d.scale.setScalar(Math.max(1e-4, size)); d.updateMatrix()
    this.mesh.setMatrixAt(i, d.matrix)
    this.mesh.instanceMatrix.needsUpdate = true
  }
}

/** A way through points in metres, walked by distance. */
class Path {
  readonly ends: number[] = [0]
  /** Bends are taken over `bend` metres before and after them. */
  constructor(readonly points: [number, number][], private readonly bend = 5) {
    points.slice(1).forEach(([x, z], i) => this.ends.push(this.ends[i] + Math.hypot(x - points[i][0], z - points[i][1])))
  }
  get length() { return this.ends.at(-1)! }
  private point(d: number): [number, number] {
    let i = 1
    while (i < this.ends.length - 1 && this.ends[i] < d) i++
    const [x0, z0] = this.points[i - 1], [x1, z1] = this.points[i], t = clamp((d - this.ends[i - 1]) / (this.ends[i] - this.ends[i - 1]))
    return [mix(x0, x1, t), mix(z0, z1, t)]
  }
  /** x, z and direction, `aside` metres to the right. */
  at(d: number, aside = 0): [number, number, number] {
    const [x, z] = this.point(d), way = toward(this.point(Math.min(d, this.length) - this.bend), this.point(Math.max(d, 0) + this.bend))
    return [x - Math.sin(way) * aside, z + Math.cos(way) * aside, way]
  }
}

/** To the end of a way of `long` metres and back on the other side, turning at both ends in a half circle of radius `r`.
    `u` is counted from the middle of the first turn. How far along, how far aside, and the direction against that of the way. */
function shuttle(u: number, long: number, r: number): [number, number, number] {
  const q = Math.PI * r / 2, straight = long - 2 * r, half = straight + 2 * q, v = round(u, 2 * half), back = v >= half, w = back ? v - half : v
  let d = r + w - q, aside = r, turn = 0
  if (w < q) { const a = w / r; d = r - r * Math.cos(a); aside = r * Math.sin(a); turn = Math.PI / 2 - a }
  else if (w > q + straight) { const a = (w - q - straight) / r; d = long - r + r * Math.sin(a); aside = r * Math.cos(a); turn = -a }
  return back ? [long - d, -aside, turn + Math.PI] : [d, aside, turn]
}
const lap = (long: number, r: number) => 2 * (long - 2 * r) + 2 * Math.PI * r

/** What a scene is told for each picture: seconds passed; whether its time is on, or over so that everyone leaves; whether all are
    there at once because the visitor has just arrived from another time, or none is there yet since it begins in this moment.
    `goal` is the year of the event the visitor is on the way to, or else the year itself.
    It answers in `left` whether anyone is still in sight. */
interface Stage { dt: number; year: number; goal: number; live: boolean; cut: boolean; begins: boolean; left: boolean }
interface Scene { effect: Effect; group: T.Group; draw(time: number, done: number, stage: Stage): void; leave?(): void; busy?(year: number): boolean; shown?: boolean; over?: number }
/** Who is already under way in the picture when the visitor comes to an event. */
const early = new Set(['sail', 'boats', 'tram'])
type Acting = Omit<Scene, 'effect' | 'group'>

/** Where no house is near, people come from afar: they grow while they come into sight. */
/** On the way from home over `corner` to a place `k` of the way on to `end`; `f` is how much of all that is still ahead. */
const trail = ([a, b]: number[], [p, q]: number[], home: number[], k: number, f: number): [number, number] => {
  const first = Math.hypot(home[0] - a, home[1] - b), then = Math.hypot(p - a, q - b) * k, rest = f * (first + then), t = rest < then ? k * (1 - rest / then) : 0, u = rest < then ? 0 : (rest - then) / (first || 1)
  return u ? [mix(a, home[0], u), mix(b, home[1], u)] : [mix(a, p, t), mix(b, q, t)]
}
const sight = (home: number[], f: number) => home[2] ? 1 : clamp((1 - f) * 6)

/** How far each of several people still is from the place where they belong: 1 at home and out of sight, 0 there. */
class Arrivals {
  readonly away: Float32Array
  constructor(n: number) { this.away = new Float32Array(n).fill(1) }
  ready(s: Stage) { if (s.begins) this.away.fill(1) }
  /** `metres` lie between the two. */
  step(i: number, wanted: boolean, metres: number, s: Stage, speed = 8) {
    const to = wanted ? 0 : 1, d = s.dt * speed * (s.live ? 1 : 2.5) / Math.max(4, metres), a = this.away
    a[i] = s.cut ? to : a[i] < to ? Math.min(to, a[i] + d) : Math.max(to, a[i] - d)
    if (a[i] < 1) s.left = true
    return a[i]
  }
}

/** A street with the room between its houses, and the doors beside it. */
class Street {
  private readonly room: Float32Array[]
  private readonly doors: Float32Array[]
  /** The part that lies in the open. A way that begins or ends in a building goes through its gate. */
  readonly from: number
  readonly to: number
  readonly gates: [boolean, boolean]
  constructor(readonly path: Path, site: Site, private readonly wide: number) {
    const n = Math.floor(path.length / 2) + 1, open: boolean[] = [], reach = 45
    const sides = [-1, 1].map(s => Array.from({ length: n }, (_, k): [number, number] => { const [x, z, way] = path.at(k * 2); open[k] = !site.at(x, z); return site.far(x, z, way + s * Math.PI / 2, reach) }))
    const first = Math.max(0, open.indexOf(true)), last = Math.max(first, open.lastIndexOf(true)), least = (k: number, of: (q: number) => number) => { let v = Infinity; for (let q = Math.max(0, k - 2); q <= Math.min(n - 1, k + 2); q++) v = Math.min(v, of(q)); return v }
    this.room = sides.map(s => Float32Array.from(s, (_, k) => least(k, q => s[q][0])))
    this.doors = sides.map((s, i) => Float32Array.from(s, ([far, what], k) => { const [a, b] = [s[Math.max(0, k - 1)][0], s[Math.min(n - 1, k + 1)][0]]; return what === 1 && Math.abs(a - far) < 4 && Math.abs(b - far) < 4 ? Math.min(a, b, far) : -1 }))
    const gate = (k: number) => { const [x, z] = path.at(k); return site.at(x, z) === 1 }
    this.gates = [gate(0), gate(path.length)]; this.from = first * 2; this.to = Math.min(path.length, last * 2)
  }
  /** Metres to the wall with a door on the left (-1) or right (1), or less than 0 if there is none. Beside a gate everyone uses that. */
  door(d: number, side: number) { return this.gates[0] && d < this.from + 14 || this.gates[1] && d > this.to - 14 ? -1 : this.doors[side < 0 ? 0 : 1][Math.max(0, Math.min(this.doors[0].length - 1, Math.round(d / 2)))] }
  /** Metres to whatever is in the way on one side. */
  free(d: number, side: number) { const r = this.room[side < 0 ? 0 : 1], k = Math.max(0, Math.min(r.length - 1.001, d / 2)), i = Math.floor(k); return mix(r[i], r[Math.min(r.length - 1, i + 1)], k - i) }
  /** Where someone goes who would like to walk at `u`, from -1 on the left to 1 on the right. */
  aside(d: number, u: number) {
    // In single file through a gate.
    const file = Math.min(this.gates[0] ? (d - this.from) / 14 : 1, this.gates[1] ? (this.to - d) / 14 : 1)
    return u * Math.min(this.wide / 2 * mix(.15, 1, clamp(file)), this.free(d, u))
  }
}

export class People {
  readonly group = new T.Group()
  private readonly scenes: Scene[]
  private time = 0
  private year = NaN
  /** The year has just jumped, or rushes past. */
  private leapt = true

  constructor(private readonly city: City, private readonly placed: Placed[]) {
    this.scenes = (city.def.effects ?? []).flatMap(effect => {
      const group = new T.Group(), make = { build: () => this.build(effect, group), timelapse: () => this.timelapse(effect, group), parade: () => this.parade(effect, group), road: () => this.road(effect, group), flights: () => this.flights(effect, group), fireworks: () => this.fireworks(effect, group), barricade: () => this.barricade(effect, group), cars: () => this.cars(effect, group), metro: () => this.metro(effect, group), crowd: () => this.crowd(effect, group), march: () => this.march(effect, group), boats: () => this.boats(effect, group),
        train: () => this.train(effect, group), tram: () => this.tram(effect, group), rails: () => this.rails(effect, group), cable: () => this.cable(effect, group), sail: () => this.sail(effect, group) }[effect.kind as string]
      if (!make) return []
      group.visible = false; this.group.add(group)
      city.setYear(effect.from + .01)
      return [{ effect, group, ...make() }]
    })
  }

  /** The surroundings of an effect. Made when it is first seen, on the ground of that year. */
  private site(e: Effect, points: [number, number][], around = 60, off = false) {
    this.city.setYear(e.from + .01)
    const s = new Site(this.city, this.placed, points, around, e.from, e.to)
    // A new channel, or land that is still to be made.
    this.city.setYear(e.to); s.flood(this.city)
    // Nobody stands on the tracks.
    if (off) for (const r of this.city.def.effects!) if (r.kind === 'rails' && r.from < e.to && (r.until ?? r.to) > e.from) s.bar(r.along!.map(p => this.city.flat(p)), 6)
    if (this.year === this.year) this.city.setYear(this.year)
    return s
  }
  private up(x: number, z: number) { return Math.max(.4, this.city.ground(x, z)) }
  private readonly decks = new Map<Effect, { path: Path; high: (d: number) => number; wide: number }>()
  private find(id: string) {
    const p = this.placed.find(q => q.mark.id === id)
    if (!p) throw Error(`effect names an unknown landmark: ${id}`)
    return p
  }
  private folk(group: T.Group, count: number, clothes: string[], mounted = false) {
    const body = new Troop(group, mounted ? 'horse' : 'body', count, mounted ? coats : clothes), head = new Troop(group, mounted ? 'rider' : 'head', count, mounted ? undefined : skins)
    // Clothes all of one colour keep it by night as well.
    if (clothes.length === 1 && !mounted) (body.mesh.material as T.MeshLambertMaterial).emissive = new T.Color(clothes[0]).multiplyScalar(.42)
    /** Without a place nobody is seen. `near` is 1 for someone close by, less for someone who is just coming into sight. */
    return (i: number, x = NaN, z = 0, way = 0, hop = 0, lean = 0, near = 1) => { const there = x === x, y = there ? this.up(x, z) + hop : 0, size = there ? tall * near : 0; body.put(i, there ? x : 0, y, z, way, size, lean); head.put(i, there ? x : 0, y, z, way, size, lean) }
  }
  /** Shows person `i` at `s`, on the way there from the door or back, or while strolling. Returns whether anyone is there. */
  private readonly meet = (stand: ReturnType<People['folk']>, here: Arrivals, i: number, s: Spot | undefined, time: number, stage: Stage, way: number, hop = 0, lean = 0) => {
    if (!s) return false
    const long = Math.max(s.home[2] ? 0 : 40, Math.hypot(s.home[0] - s.x, s.home[1] - s.z)) + (s.to ? Math.hypot(s.to[0] - s.x, s.to[1] - s.z) : 0), f = here.step(i, stage.live, long, stage)
    if (f === 1) { stand(i); return false }
    let { x, z } = s, k = 0, step = Math.abs(Math.sin(time * 6 + i)) * .45
    if (f > 0) way = toward([x, z], s.home) + (stage.live ? Math.PI : 0)
    else if (!s.to) step = hop
    if (s.to) {
      const d = Math.hypot(s.to[0] - x, s.to[1] - z), t = (time * 3.2 / (2 * d) + luck(i + 31)) % 1, on = t < .5
      k = on ? t * 2 : 2 - t * 2
      if (!f) way = toward([x, z], s.to) + (on ? 0 : Math.PI)
    }
    ;[x, z] = trail([x, z], s.to ?? [x, z], s.home, k, f)
    stand(i, x, z, way, step, f ? 0 : lean, sight(s.home, f))
    return true
  }

  /** The landmark grows from its foundations inside a scaffold, while people carry stone to its walls. */
  private build(effect: Effect, group: T.Group): Acting {
    const { city } = this, p = effect.landmark ? this.find(effect.landmark) : undefined
    const mark = p?.mark, grow = mark?.exaggerate ?? 1, [lon, lat, spread] = effect.at?.[0] ?? [0, 0, 0]
    const [cx, cz] = city.flat(mark ? mark.at : [lon, lat]), [l, w] = mark ? mark.size!.map(v => v * grow) : [spread, spread]
    const a = (mark?.angle ?? 0) * Math.PI / 180, h = (mark?.dome ?? mark?.height ?? 0) * grow * (mark?.towers ? 1.5 : mark?.kind === 'blocks' ? .4 : 1)
    const turn = (u: number, v: number): [number, number] => [cx + u * Math.cos(a) - v * Math.sin(a), cz + u * Math.sin(a) + v * Math.cos(a)]
    /** A point on the outline, `s` once around it, `out` metres outside. */
    const edge = (s: number, out: number): [number, number] => {
      const L = l + out * 2, W = w + out * 2, d = (s % 1) * 2 * (L + W)
      return d < L ? [d - L / 2, -W / 2] : d < L + W ? [L / 2, d - L - W / 2] : d < 2 * L + W ? [L / 2 - (d - L - W), W / 2] : [-L / 2, W / 2 - (d - 2 * L - W)]
    }
    let frame: T.Mesh | undefined, jib: T.Mesh | undefined, mast = 0
    if (p?.object) {
      const parts: T.BufferGeometry[] = [], around = 2 * (l + w), poles = Math.max(8, Math.min(90, Math.round(around / 9))), thick = Math.min(.9, .35 + h / 90)
      for (let i = 0; i < poles; i++) {
        const [x, z] = edge(i / poles, 3), [gx, gz] = turn(x, z), low = Math.max(-8, city.ground(gx, gz) - p.object.position.y - 1)
        parts.push(box(thick, h * 1.06 - low, thick, x, low, z, wood))
      }
      for (let y = Math.min(6, h * .5); y < h * 1.05; y += Math.max(5, h / 7)) for (const s of [-1, 1])
        parts.push(box(l + 7, thick * .8, 1.6, 0, y, s * (w / 2 + 3), '#a98258'), box(1.6, thick * .8, w + 7, s * (l / 2 + 3), y, 0, '#a98258'))
      const [jx, jz] = [l / 2 + 11, w / 2 + 9], [gx, gz] = turn(jx, jz), reach = Math.min(34, 12 + h * .5)
      mast = h * 1.1 + 9
      const material = new T.MeshLambertMaterial({ vertexColors: true, flatShading: true })
      parts.push(box(1.3, mast + 6, 1.3, jx, -6, jz, wood))
      frame = new T.Mesh(mergeGeometries(parts), material); frame.geometry.computeVertexNormals()
      frame.position.copy(p.object.position); frame.rotation.y = -a
      // The arm of the crane, with a stone on its rope.
      jib = new T.Mesh(mergeGeometries([box(reach, 1, 1, reach / 2 - 3, 0, 0, wood), box(3, 2, 2, -3, -1, 0, '#6f665a'), box(.25, mast * .4, .25, reach - 4, -mast * .4, 0, '#3f3a33'), box(2.6, 2, 2.2, reach - 4, -mast * .4 - 2, 0, '#cbbd9d')]), material)
      jib.geometry.computeVertexNormals(); jib.position.set(gx, p.object.position.y + mast, gz)
      group.add(frame, jib)
    }
    const n = effect.count ?? Math.round(Math.min(46, Math.max(14, (l + w) / 6))), stand = this.folk(group, n, working), load = new Troop(group, 'load', n), here = new Arrivals(n)
    // Each has a place at the work and one where the stones lie, with open ground between them.
    let gang: (Spot | undefined)[] | undefined
    const hire = () => {
      const site = this.site(effect, [[cx - l / 2, cz - w / 2], [cx + l / 2, cz + w / 2]], 130)
      return Array.from({ length: n }, (_, i): Spot | undefined => {
        if (!p) { const [lon, lat, wide] = effect.at![i % effect.at!.length], s = site.spot(i, ...city.flat([lon, lat]), wide, 30); const [x, z] = s?.to ?? []; return s && (x ? { ...s, x, z: z!, to: [s.x, s.z] } : { ...s, to: [s.x, s.z] }) }
        for (let t = 0; t < 60; t++) {
          const s = luck(i) + t * .137, [x, z] = turn(...edge(s, 5)), to: [number, number] = turn(...edge(s + .04, (24 + 14 * luck(i + 50)) * (1 - t / 80)))
          if (site.clear(x, z, ...to)) return { x, z, to, home: site.door(...to) }
        }
      })
    }
    return {
      draw: (time, done, stage) => {
        here.ready(stage); if (stage.cut || stage.begins) gang = undefined
        gang ??= hire()
        p?.raise?.(done)
        // The scaffold goes up before the walls and comes down at the end.
        if (frame && jib) { const up = clamp(done * 7 + .05) * clamp((1 - done) * 16 + .02); frame.scale.y = up; jib.position.y = frame.position.y + mast * up; jib.visible = up > .5; jib.rotation.y = Math.sin(time * .23) * 1.3 - a; frame.visible = stage.live; jib.visible &&= stage.live }
        for (let i = 0; i < n; i++) {
          const s = gang[i], carrier = i % 3 > 0
          if (!s?.to) continue
          const { to } = s, f = here.step(i, stage.live, Math.max(s.home[2] ? 0 : 40, Math.hypot(s.home[0] - to[0], s.home[1] - to[1])) + Math.hypot(s.x - to[0], s.z - to[1]), stage)
          if (f === 1) { stand(i); load.put(i, 0, -99, 0, 0, 0); continue }
          // There with a stone, back without.
          const t = (time * (.055 + .02 * luck(i + 5)) + luck(i + 31)) % 1, there = t < .5, k = carrier ? there ? t * 2 : 2 - t * 2 : 1
          const [x, z] = trail(to, [s.x, s.z], s.home, k, f), walks = carrier || f > 0, hop = walks ? Math.abs(Math.sin(time * 6 + i)) * .5 : 0
          const way = f ? toward(to, s.home) + (stage.live ? Math.PI : 0) : toward(to, [s.x, s.z]) + (carrier && !there ? Math.PI : 0)
          stand(i, x, z, way, hop, walks ? 0 : .28 + .28 * Math.sin(time * 5 + i * 2), sight(s.home, f)); load.put(i, x, this.up(x, z) + hop, z, way, carrier && there && !f ? tall : 0)
        }
      },
      leave: () => p?.raise?.(1),
    }
  }

  /** A great building goes up in pieces, as in a film where each picture is days after the last: cranes, lorries and many hands. */
  private timelapse(effect: Effect, group: T.Group): Acting {
    const { object, mark } = this.find(effect.landmark!), pieces = assembled.get(object!)
    if (!pieces) throw Error(`${effect.landmark} cannot be put together in pieces`)
    const [cx, cz] = this.city.flat(mark.at), a = (mark.angle ?? 0) * Math.PI / 180
    if (mark.kind === 'statue') {
      // On a narrow summit: a few hands around the foot, and one tall crane.
      const n = effect.count ?? 34, stand = this.folk(group, n, working), load = new Troop(group, 'load', n), mast = new Troop(group, 'mast', 1), jib = new Troop(group, 'jib', 1), grow = mark.exaggerate ?? 1, tall_ = mark.height * grow / 58 * 1.12
      const [mx, mz] = [cx - 11 * grow, cz + 7 * grow], foot = this.up(mx, mz)
      return {
        draw: (time, done) => {
          pieces.done.value = done
          const there = clamp(done / .04) * clamp((.97 - done) / .04), up = foot - 62 * tall_ * (1 - there)
          for (let i = 0; i < n; i++) {
            const t = (time * (.08 + .04 * luck(i + 5)) + luck(i + 31)) % 1, going = t < .5, k = going ? t * 2 : 2 - t * 2, q = luck(i) * 6.283, r = grow * (10.5 + (2 + 3.5 * luck(i + 9)) * (1 - k)), x = cx + Math.cos(q) * r, z = cz + Math.sin(q) * r, hop = Math.abs(Math.sin(time * 9 + i)) * .5
            const seen = there > luck(i + 3) * .9
            if (seen) stand(i, x, z, q + (going ? Math.PI : 0), hop); else stand(i, x, z, 0, -900)
            load.put(i, x, this.up(x, z) + hop, z, 0, seen && going ? tall : 0)
          }
          mast.put(0, mx, up, mz, 0, there ? tall_ : 0); jib.put(0, mx, up + 57 * tall_, mz, -.6 + Math.sin(time * .5) * .7, there ? tall_ * .8 : 0)
        },
        leave: () => { pieces.done.value = 1 },
      }
    }
    const [L, W] = mark.size!.map(v => v / 2)
    /** `out` metres outside the wall, or inside if negative. */
    const ring = (q: number, out: number): [number, number] => { const u = Math.cos(q) * (L + out), v = Math.sin(q) * (W + out); return [cx + u * Math.cos(a) - v * Math.sin(a), cz + u * Math.sin(a) + v * Math.cos(a)] }
    /** How far outside the wall there is open ground, for each of 72 directions. */
    let wide: number[] | undefined
    const around = (q: number) => wide![Math.floor(round(q / 6.2832, 1) * 72) % 72], survey = () => { const site = this.site(effect, [[cx, cz]], 270), d = Array.from({ length: 72 }, (_, k) => { let o = 14; while (o < 48 && [-4, 0, 6].every(e => !site.at(...ring((k + .5) / 72 * 6.2832, o + e)))) o += 2; return o }); return d.map((_, k) => Math.min(...[-3, -2, -1, 0, 1, 2, 3].map(e => d[(k + e + 72) % 72]))) }
    const n = effect.count ?? 150, stand = this.folk(group, n, working), load = new Troop(group, 'load', n), lorries = new Troop(group, 'lorry', 9), masts = new Troop(group, 'mast', 5), jibs = new Troop(group, 'jib', 5)
    return {
      draw: (time, done) => {
        pieces.done.value = done; wide ??= survey()
        const there = clamp(done / .05) * clamp((.985 - done) / .05)
        for (let i = 0; i < n; i++) {
          // Most are outside, where the gangs are; the others in the bowl until the grass is laid.
          const inner = i % 3 === 0, gang = luck(i) * 6.283 + done * 5, t = (time * (.09 + .05 * luck(i + 5)) + luck(i + 31)) % 1, going = t < .5, k = going ? t * 2 : 2 - t * 2
          const q = gang + (k - .5) * .16, [x, z] = ring(q, inner ? -72 - 26 * luck(i + 9) : 8 + (around(q) - 12) * luck(i + 9) * (1 - k * .8)), [x1, z1] = ring(q + (going ? .02 : -.02), inner ? -80 : 12)
          const seen = inner ? done > .02 && done < .8 : there > luck(i + 3) * .9, hop = Math.abs(Math.sin(time * 9 + i)) * .5
          if (seen) stand(i, x, z, Math.atan2(z1 - z, x1 - x), hop); else stand(i, x, z, 0, -500)
          load.put(i, x, this.up(x, z) + hop, z, 0, seen && going && i % 2 ? tall : 0)
        }
        for (let i = 0; i < 9; i++) {
          const q = i / 9 * 6.283 + time * .16, [x, z] = ring(q, around(q)), [x1, z1] = ring(q + .05, around(q + .05))
          lorries.put(i, x, this.up(x, z), z, Math.atan2(z1 - z, x1 - x), there > .5 ? 1.7 : 0)
        }
        for (let i = 0; i < 5; i++) {
          // Three outside, two on the field, which leave first.
          const inner = i > 2, up = inner ? clamp(done / .05) * clamp((.8 - done) / .05) : there, [x, z] = inner ? ring(i * Math.PI, -92) : ring(i / 3 * 6.283 + .5, 17), y = this.up(x, z) - 62 * (1 - up)
          masts.put(i, x, y, z, 0, up > 0 ? 1 : 0); jibs.put(i, x, y + 57, z, Math.sin(time * .45 + i * 1.9) * 1.5 + i * 2.1, up > 0 ? 1 : 0)
        }
      },
      leave: () => { pieces.done.value = 1 },
    }
  }

  /** The morning of the Republic as Benedito Calixto painted it: ranks along the front of the headquarters, guns firing a
      salute, cavalry, and in the middle a marshal on horseback who raises his cap. Everything is placed from the building. */
  private parade(effect: Effect, group: T.Group): Acting {
    const { mark } = this.find(effect.landmark!), [cx, cz] = this.city.flat(mark.at), a = (mark.angle ?? 0) * Math.PI / 180, front = mark.size![1] / 2
    /** `u` metres along the front, `v` metres out into the square; `way` 0 looks along the front, a quarter turn out of it. */
    const put = (troop: Troop, i: number, u: number, v: number, way: number, hop = 0, lean = 0, size = tall, f = 0) => { if (f) { way = Math.atan2(v - front, u) + (stage!.live ? 0 : Math.PI); hop = Math.abs(Math.sin(this.time * 6 + i)) * .4; u *= 1 - f; v = mix(v, front, f); size = f < 1 ? size : 0 } const [x, z] = turn(u, v); if (troop !== smoke && plan!.at(x, z)) size = 0; troop.put(i, x, this.up(x, z) + hop, z, way + a, size, lean) }
    let stage: Stage | undefined, plan: Site | undefined
    const turn = (u: number, v: number): [number, number] => [cx + u * Math.cos(a) - v * Math.sin(a), cz + u * Math.sin(a) + v * Math.cos(a)]
    const south = Math.PI / 2, ranks: [number, number, number][] = [], crew: [number, number, number][] = [], riders: [number, number, number][] = [], guns: [number, number][] = []
    for (let row = 0; row < 3; row++) for (let i = 0; i < 48; i++) { const u = (i - 23.5) * 2.75; if (Math.abs(u) > 5) ranks.push([u, front + 7 + row * 3.6, south]) }
    for (let row = 0; row < 3; row++) for (let i = 0; i < 30; i++) ranks.push([-82 - row * 3.6, front + 18 + i * 2.9, 0])
    for (let g = 0; g < 7; g++) {
      const u = -58 + g * 15, v = front + 84 - g * 2.5
      guns.push([u, v])
      for (const [x, y, w] of [[-4.4, -3.4, south], [4.4, -3.4, south], [-5, 1.5, 0], [5, 1.5, Math.PI], [0, -9.5, south]]) crew.push([u + x, v + y, w])
      riders.push([u - 3.4, v - 19, south], [u + 3.4, v - 19, south])
    }
    for (let i = 0; i < 14; i++) riders.push([44 + i % 4 * 7.5 + luck(i) * 2, front + 27 + Math.floor(i / 4) * 8 + luck(i + 5) * 2, Math.PI + (luck(i + 9) - .5) * .9])
    for (let i = 0; i < 6; i++) riders.push([-50 + i * 14, front + 26 + luck(i) * 5, luck(i + 2) * 6.283])
    const staff: [number, number, number][] = [[16, front + 45, Math.PI * .8], [8, front + 38, Math.PI * .62], [7, front + 51, Math.PI * .9], [25, front + 40, Math.PI * .75], [24, front + 53, Math.PI]]
    const steeds = [...riders, ...staff]
    const soldiers_ = new Troop(group, 'soldier', ranks.length), gunners = new Troop(group, 'gunner', crew.length), horses = new Troop(group, 'horse', steeds.length, coats), men = new Troop(group, 'rider', riders.length), chiefs = new Troop(group, 'hail', staff.length)
    const cannon = new Troop(group, 'cannon', guns.length), smoke = new Troop(group, 'puff', guns.length * 9, undefined, .5), people = this.folk(group, 22, dressed), crowd = new Arrivals(22)
    const here = [ranks, guns, crew, steeds].map(l => new Arrivals(l.length)), come = (k: number, i: number, u: number, v: number) => here[k].step(i, stage!.live, Math.hypot(u, v - front), stage!, 16)
    let spots: (Spot | undefined)[] | undefined
    return {
      draw: (time, _done, now) => {
        // The gates are opened, and they march out to their places.
        stage = now; crowd.ready(now); here.forEach(h => h.ready(now)); if (now.cut || now.begins) spots = undefined
        plan ??= this.site(effect, [turn(-110, front), turn(110, front), turn(0, front + 110)])
        ranks.forEach(([u, v, w], i) => put(soldiers_, i, u + (luck(i) - .5) * .3, v + (luck(i + 7) - .5) * .3, w, 0, 0, tall, come(0, i, u, v)))
        guns.forEach(([u, v], i) => put(cannon, i, u, v, south, 0, 0, tall * 1.15, come(1, i, u, v)))
        crew.forEach(([u, v, w], i) => put(gunners, i, u, v, w + Math.sin(time * .7 + i) * .15, Math.max(0, Math.sin(time * 2.2 + i * 1.7)) ** 8 * .7, 0, tall, come(2, i, u, v)))
        steeds.forEach(([u, v, w], i) => {
          // Horses shift and toss; the staff turn towards the ranks and back.
          const way = w + Math.sin(time * .5 + i * 2.1) * .12, toss = Math.sin(time * 1.6 + i * 1.3) * .035, f = come(3, i, u, v)
          put(horses, i, u, v, way, 0, toss, tall, f)
          put(i < riders.length ? men : chiefs, i < riders.length ? i : i - riders.length, u, v, way, i < riders.length ? 0 : Math.max(0, Math.sin(time * 2.4 + i)) * .5, toss, tall, f)
        })
        guns.forEach(([u, v], g) => {
          const t = (time / 7 + g / guns.length) % 1 * 7
          for (let k = 0; k < 9; k++) { const age = t / 5 - k * .02, s = luck(g * 9 + k); put(smoke, g * 9 + k, u + (s - .5) * 9 * age - age * 16, v + 9 + 13 * (1 - Math.exp(-age * 5)) * (.4 + .6 * luck(k + 40)), 0, 4 + age * 11 * (.5 + s), 0, age > 0 && age < 1 && !here[1].away[g] ? (2 + 7 * Math.sqrt(age)) * (1 - age ** 2) : 0) }
        })
        const [x, z] = [cx + 81 * Math.cos(a) - (front + 68) * Math.sin(a), cz + 81 * Math.sin(a) + (front + 68) * Math.cos(a)]
        spots ??= (site => Array.from({ length: 22 }, (_, i) => site.spot(i, x, z, 12)))(this.site(effect, [[x, z]], 130))
        for (let i = 0; i < 22; i++) this.meet(people, crowd, i, spots[i], time, stage, Math.PI + a, Math.max(0, Math.sin(time * 4 + i)) * 1.8)
      },
    }
  }

  private crowd(effect: Effect, group: T.Group): Acting {
    const places = effect.at!.map(([lon, lat, spread]) => [...this.city.flat([lon, lat]), spread]), all = effect.count ?? 90, stand = this.folk(group, all, effect.uniform ? soldiers : effect.tone ? [effect.tone] : dressed, effect.mounted), here = new Arrivals(all)
    let spots: (Spot | undefined)[] | undefined
    return {
      draw: (time, _done, stage) => {
        // Most face the middle and cheer, some walk around.
        here.ready(stage); if (stage.cut || stage.begins) spots = undefined
        spots ??= (site => Array.from({ length: all }, (_, i) => { const [x, z, spread] = places[i % places.length]; return site.spot(i, x, z, spread, !effect.quiet && !effect.mounted && i % 4 === 0 ? 20 : 0) }))(this.site(effect, places.map(([x, z]) => [x, z]), 150 + 2 * Math.max(...places.map(p => p[2])), true))
        for (let i = 0; i < all; i++) { const s = spots[i]; if (s) this.meet(stand, here, i, s, time, stage, toward([s.x, s.z], places[i % places.length]), effect.quiet ? 0 : Math.max(0, Math.sin(time * (2 + luck(i + 8)) + i)) ** 4 * 1.6) }
      },
    }
  }

  /** People on the move along a street, over and over: they come out of the doors beside its beginning and go in at its end, or
      through a gate where it begins or ends in a building. `one` says for each how far ahead it goes and where, from -1 on the
      left to 1 on the right; `put` shows it, or hides it if there is no place. In open country they come into sight little by little. */
  private stream(effect: Effect, wide: number, count: (length: number) => [number, number][], speed: number, put: (i: number, x?: number, z?: number, way?: number, near?: number) => void): Acting {
    const path = new Path(effect.along!.map(p => this.city.flat(p))), long = path.length, all = count(long), here = new Arrivals(all.length)
    // What each is doing, the place of the door on the way, and how far aside it is; 0 where there is none.
    const does = new Uint8Array(all.length), door = new Float32Array(all.length), out = new Float32Array(all.length), [gone, comes, walks, goes] = [0, 1, 2, 3]
    let street: Street | undefined, span: [number, number][] = []
    return {
      draw: (time, _done, stage) => {
        here.ready(stage)
        if (!street || stage.cut || stage.begins) {
          const s = street = new Street(path, this.site(effect, path.points), wide), some = Math.min(45, long * .22), far = Math.min(120, long * .3), any = (d: number) => s.door(d, -1) >= 0 || s.door(d, 1) >= 0
          span = all.map((_, i) => {
            let a = s.from, b = s.to
            // Not all at the same door.
            if (!s.gates[0]) { a += luck(i + 3) * some; let k = a; while (k < a + far && !any(k)) k += 2; if (k < a + far) a = k }
            if (!s.gates[1]) { b -= luck(i + 5) * some + 8; let k = b; while (k > b - far && !any(k)) k -= 2; if (k > b - far) b = k; else b -= 14 }
            return [a, b]
          })
          does.fill(gone)
        }
        const s = street
        all.forEach(([ahead, u], i) => {
          const own = u < 0 ? -1 : 1, now = round(ahead + time * speed, long), [a, b] = span[i], within = now >= a && now <= b
          if (does[i] === gone) {
            here.away[i] = 1
            if (!stage.live || now > b) return put(i)
            if (within && (stage.cut || s.gates[0] && now < a + 6)) { does[i] = walks; here.away[i] = 0 }
            else {
              // Out of the door from which one reaches the street just when the own place in the row passes there.
              for (let d = Math.ceil(Math.max(now, a) / 2) * 2; d <= Math.min(b, now + 45) && !does[i]; d += 2) for (const side of [own, -own]) {
                const w = s.door(d, side)
                if (!does[i] && w >= 0 && Math.abs(side * w - s.aside(d, u)) <= d - now) { does[i] = comes; door[i] = d; out[i] = side * w }
              }
              if (!does[i] && within && now < a + 12) { does[i] = comes; out[i] = 0 }
              if (!does[i]) return put(i)
            }
          }
          if (does[i] === comes) {
            if (!stage.live) { does[i] = goes; if (!out[i]) door[i] = now - here.away[i] * 12 }
            else if (out[i]) here.away[i] = clamp((door[i] - now) / Math.max(1, Math.abs(out[i] - s.aside(door[i], u))))
            else here.step(i, true, 12, stage, speed)
            if (!here.away[i]) does[i] = walks
          }
          if (does[i] === walks && !(stage.live && within)) {
            if (s.gates[1] && now > b) { does[i] = gone; here.away[i] = 1; return put(i) }
            const d = now > b && now < b + 6 ? b : now, side = s.door(d, own) >= 0 ? own : -own, w = s.door(d, side)
            // To the next door, or out of sight at the end.
            if (w >= 0 || d < a || d >= b) { does[i] = goes; door[i] = d; out[i] = w >= 0 ? side * w : 0 }
          }
          stage.left = true
          if (does[i] === goes && here.step(i, false, out[i] ? Math.abs(out[i] - s.aside(door[i], u)) : 12, stage, speed) === 1) { does[i] = gone; return put(i) }
          const f = here.away[i], d = does[i] === walks || does[i] === comes && !out[i] ? now : out[i] ? door[i] : Math.min(door[i] + f * 12, long), near = s.aside(d, u), [x, z, way] = path.at(d, out[i] ? mix(near, out[i], f) : near)
          put(i, x, z, way + (f && out[i] ? Math.sign(out[i] - near) * (does[i] === comes ? -1 : 1) * Math.PI / 2 : 0), out[i] ? 1 : 1 - f)
        })
      },
    }
  }

  /** Troops on the march: horsemen, companies in ranks with their rifles, and guns drawn by horses. */
  private column(effect: Effect, group: T.Group): Acting {
    const wide = effect.width ?? 12, files = 6, size = 2.4
    // One detachment: what walks at which distance behind its head, and how far to the side.
    const riders: [number, number][] = [], ranks: [number, number][] = [], crew: [number, number][] = [], teams: [number, number][] = [], guns: [number, number][] = []
    const side = (k: number, n: number) => (k / (n - 1) - .5) * 2
    for (let r = 0; r < 2; r++) for (let k = 0; k < 3; k++) riders.push([r * 9, side(k, 3) * .8])
    for (let company = 0; company < 2; company++) for (let r = 0; r < 8; r++) for (let k = 0; k < files; k++) ranks.push([20 + company * 40 + r * 4, side(k, files)])
    for (let g = 0; g < 2; g++) {
      const d = 100 + g * 26
      teams.push([d, -3 / wide], [d, 3 / wide]); guns.push([d + 8, 0]); crew.push([d + 5, -.8], [d + 5, .8], [d + 11, -.8], [d + 11, .8])
    }
    const steeds = [...riders, ...teams], kinds: [Model, [number, number][], (i: number, time: number) => number, string[]?][] = [['soldier32', ranks, (_, t) => Math.abs(Math.sin(t * 5)) * .3], ['gunner32', crew, (_, t) => Math.abs(Math.sin(t * 5)) * .3],
      ['horse', steeds, (i, t) => Math.abs(Math.sin(t * 6 + i % steeds.length * 1.3)) * .35, coats], ['rider32', riders, (i, t) => Math.abs(Math.sin(t * 6 + i % riders.length * 1.3)) * .35], ['cannon', guns, () => 0]]
    const troops: { troop: Troop; first: number; hop: (i: number, time: number) => number; turned: number }[] = [], whose: number[] = []
    return this.stream(effect, wide, long => {
      const times = Math.max(1, Math.floor(long / 155)), all: [number, number][] = []
      for (const [model, one, hop, colors] of kinds) {
        // A gun on the road is drawn with its barrel to the back.
        troops.push({ troop: new Troop(group, model, one.length * times, colors), first: all.length, hop, turned: model === 'cannon' ? Math.PI : 0 })
        for (let n = 0; n < times; n++) for (const [back, u] of one) { all.push([n * long / times - back, u]); whose.push(troops.length - 1) }
      }
      return all
    }, 4, (i, x, z = 0, way = 0, near = 1) => { const { troop, first, hop, turned } = troops[whose[i]], k = i - first; if (x === undefined) troop.put(k, 0, -99, 0, 0, 0); else troop.put(k, x, this.up(x, z) + hop(k, this.time), z, way + turned, size * near) })
  }

  private march(effect: Effect, group: T.Group): Acting {
    if (effect.troops) return this.column(effect, group)
    const all = effect.count ?? 40, stand = this.folk(group, all, effect.uniform ? soldiers : effect.tone ? [effect.tone] : dressed, effect.mounted)
    return this.stream(effect, effect.width ?? 9, long => Array.from({ length: all }, (_, i) => [i / all * long, (luck(i) - .5) * 2]), 5, (i, x, z, way, near) => stand(i, x, z, way, Math.abs(Math.sin(this.time * 6 + i)) * .45, 0, near))
  }

  /** Rowing boats go to and fro between a ship at anchor and the shore. The nearest ship to the first point of the way is theirs. */
  private boats(effect: Effect, group: T.Group): Acting {
    const { city } = this, r = 9, boats = new Troop(group, 'boat', effect.count ?? 6), here = new Arrivals(boats.count), size = 1.25
    let path: Path, home: [number, number] | undefined, all = 0, clock = 0, long = 0, fleets: Placed[] = []
    const plan = () => {
      const way = effect.along!.map(p => city.flat(p)), [x, z] = way[0], afloat = ([x, z]: number[]) => city.ground(x, z) < -.5
      fleets = this.placed.filter(({ mark }) => mark.kind === 'fleet' && mark.from <= effect.from && (mark.to ?? Infinity) >= effect.to)
      const ships = fleets.flatMap(({ mark }) => shipPlaces(mark, city)).map((s): [number, number] => [s.x, s.z]).filter(s => Math.hypot(s[0] - x, s[1] - z) < 450)
      if (ships.length) { const shore = way.at(-1)!, far = (s: number[]) => Math.hypot(s[0] - shore[0], s[1] - shore[1]); home = ships.reduce((a, b) => far(b) < far(a) ? b : a); const a = toward(home, way[1]); way[0] = [home[0] + Math.cos(a) * 26, home[1] + Math.sin(a) * 26] }
      path = new Path(way, r); long = path.length
      // The bow touches the shore.
      while (long > 40 && !(afloat(path.at(long + 7)) && afloat(path.at(long - r, r)) && afloat(path.at(long - r, -r)))) long -= 2
      all = Math.min(boats.count, Math.max(1, Math.floor(lap(long, r) / 32)))
    }
    return {
      draw: (time, _done, stage) => {
        here.ready(stage); if (!path || stage.cut || stage.begins) { home = undefined; plan() }
        // Not before the ships are at anchor.
        if (home && stage.live && !stage.cut && here.away.every(a => a === 1) && fleets.some(f => f.object?.userData.sailing)) { clock = 0; for (let i = 0; i < boats.count; i++) boats.put(i, 0, -99, 0, 0, 0); return }
        if (stage.begins) clock = 0
        const whole = lap(long, r), slow = Math.min(.85, Math.max(0, 1 - 30 / (whole / all)))
        if (stage.cut) clock = whole * .3
        clock += stage.dt * 9 * (stage.live && here.away.every(a => a > 0) ? 4 : 1)
        for (let i = 0; i < boats.count; i++) {
          if (i >= all) { boats.put(i, 0, -99, 0, 0, 0); continue }
          // They lie a while at each end.
          const t = round(clock / whole - i / all, 1), u = (t - Math.sin(t * 4 * Math.PI) / (4 * Math.PI) * slow) * whole, [d, aside, turn] = shuttle(u, long, r), [x, z, way] = path.at(d, aside)
          const f = here.away[i] === 1 && stage.live && !stage.cut && t > .06 ? 1 : here.step(i, stage.live, home ? Math.hypot(home[0] - x, home[1] - z) : 12, stage, stage.live || !home ? 6 : 24)
          const a = home ? mix(x, home[0], f) : x, b = home ? mix(z, home[1], f) : z
          boats.put(i, a, Math.sin(time * 1.7 + i) * .3, b, f && home && !stage.live ? toward([x, z], home) : way + turn, f < 1 ? home ? size : size * clamp((1 - f) * 1.5) : 0, Math.sin(time * 1.3 + i) * .04)
        }
      },
    }
  }

  /** The height of a railway along its way: on the ground, and level on a bridge over water. */
  private bed(path: Path) {
    const step = 4, n = Math.ceil(path.length / step) + 1, over = Array.from({ length: n }, (_, k) => { const [x, z] = path.at(k * step); return this.city.ground(x, z) < .6 ? 5 : 0 })
    const y = over.map((_, k) => { const [x, z] = path.at(k * step); let v = this.up(x, z); for (let q = -14; q <= 14; q++) v = Math.max(v, (over[k + q] ?? 0) - Math.abs(q) * .36); return v })
    return (d: number) => { const k = Math.max(0, Math.min(n - 1.001, d / step)), i = Math.floor(k); return mix(y[i], y[Math.min(n - 1, i + 1)], k - i) }
  }

  /** A train comes and goes: at each end of the line it is out of sight in a station, beyond the map or in a tunnel. */
  private train(effect: Effect, group: T.Group): Acting {
    const path = new Path(effect.along!.map(p => this.city.flat(p)), 9), long = path.length, wagons = effect.count ?? 5, engine = new Troop(group, 'engine', 1), cars = new Troop(group, 'wagon', wagons), smoke = new Troop(group, 'puff', 16, undefined, .5), mouths = new Troop(group, 'mouth', 2), size = 1.8, behind = (wagons + 1) * 24, trip = long + behind, { x1, z1 } = this.city.def.grid
    const tunnel = [0, 1].map(e => { const [x, z] = path.points.at(-e)!; return Math.abs(x) < x1 - 80 && Math.abs(z) < z1 - 80 && !this.placed.some(({ mark: m }) => m.size && ['palace', 'station'].includes(m.kind) && m.from <= effect.from && (m.to ?? Infinity) > effect.from && Math.hypot(...this.city.flat(m.at).map((v, i) => v - [x, z][i])) < m.size[0] * .6 + 40) })
    let bed: ReturnType<People['bed']> | undefined, clock = 0
    return {
      draw: (_time, _done, stage) => {
        bed ??= this.bed(path)
        if (stage.cut || stage.begins) clock = stage.cut ? long * .45 : 0
        const s = round(clock, 2 * trip), back = s > trip, d = back ? long - (s - trip) : s, sign = back ? -1 : 1, sunk = (d: number) => tunnel.reduce((v, t, e) => t ? v - 22 * clamp(1 - (e ? long - d : d) / 90) : v, 0)
        const place = (troop: Troop, i: number, d: number) => { const [x, z, way] = path.at(d), there = d >= 0 && d <= long, tilt = there ? (bed!(d + 6) + sunk(d + 6) - bed!(d - 6) - sunk(d - 6)) / 12 : 0; if (there) stage.left = true; troop.put(i, x, bed!(d) + sunk(d), z, back ? way + Math.PI : way, there ? size : 0, -Math.atan(tilt) * sign) }
        const waits = !stage.live && (s < 1 || Math.abs(s - trip) < 1)
        // The first one is soon in the picture.
        if (!waits) clock += stage.dt * (stage.live ? 20 + 45 * clamp(1.5 - clock / 400) : 110)
        place(engine, 0, d)
        for (let i = 0; i < wagons; i++) place(cars, i, d - sign * (i + 1) * 24)
        for (let i = 0; i < 16; i++) {
          const age = (clock / 40 + i / 16) % 1, then = d - sign * age * 60, [x, z] = path.at(then)
          smoke.put(i, x - age * 14, bed(then) + 18 + age * 34, z - age * 8, 0, then < 0 || then > long || sunk(then) < -4 || d < 0 || d > long ? 0 : (2.5 + age * 9) * (1 - age ** 3))
        }
        tunnel.forEach((t, e) => { const [x, z, way] = path.at(e ? long - 46 : 46); mouths.put(e, x, bed!(e ? long - 46 : 46), z, e ? way : way + Math.PI, t ? 1.5 : 0) })
      },
    }
  }

  /** The cars of a cableway go from station to station along the cable as it hangs, and wait a little at each end. Where the line
      is double, one goes up while the other comes down. */
  private cable(effect: Effect, group: T.Group): Acting {
    const ways: [T.Vector3, T.Vector3][] = this.find(effect.landmark!).object!.userData.ways, cars = new Troop(group, effect.from < 1972 ? 'cabin' : 'bubble', ways.length), [a, b] = ways[0], long = a.distanceTo(b), wait = 7, trip = long / 12 + wait
    let clock = 0, seen = false
    // They move only while they are in the picture.
    cars.mesh.frustumCulled = true; cars.mesh.boundingSphere = new T.Sphere(a.clone().lerp(b, .5), long / 2 + 40)
    cars.mesh.onBeforeRender = (_r, _s, camera) => { seen = camera.position.distanceTo(a) < 6000 }
    return {
      busy: () => { const now = seen; seen = false; return now },
      draw: (_time, _done, stage) => {
        clock = stage.begins ? 0 : stage.cut ? trip * .45 : clock + stage.dt
        ways.forEach(([a, b], i) => {
          const t = round(clock + i * trip, 2 * trip), k = clamp((t % trip - wait) / (trip - wait)), go = k * k * (3 - 2 * k) * .3 + k * .7, dock = 22 / long, p = hang(a, b, mix(dock, 1 - dock, t < trip ? go : 1 - go))
          cars.put(i, p.x, p.y, p.z, Math.atan2(b.z - a.z, b.x - a.x), 1.6)
        })
      },
    }
  }

  /** A railway is laid from its first point: the finished part, and the gang at its end. It stays until `until`. */
  private rails(effect: Effect, group: T.Group): Acting {
    const path = new Path(effect.along!.map(p => this.city.flat(p)), 9), track: T.BufferGeometry[] = [], piece = 5, bed = this.bed(path)
    for (let d = 0; d < path.length; d += piece) {
      const [x, z, way] = path.at(d + piece / 2)
      // Over water, a deck with a pier now and then.
      const y = bed(d + piece / 2), high = Math.max(0, y - this.up(x, z)), pier = high > 1.5 && Math.round(d / piece) % 4 === 0
      track.push(mergeGeometries([box(1.4, .5, 8, 0, 0, 0, wood), box(5.2, .8, .5, 0, .1, -2.4, '#4c4a48'), box(5.2, .8, .5, 0, .1, 2.4, '#4c4a48'), box(5.2, Math.max(.01, Math.min(1.6, high)), 9, 0, -Math.min(1.6, high), 0, '#8f8674'), box(2, pier ? high + 6 : .01, 8, 0, pier ? -high - 6 : -.1, 0, '#b9b5aa')]).applyMatrix4(new T.Matrix4().makeRotationZ(Math.atan((bed(d + piece) - bed(d)) / piece))).applyMatrix4(new T.Matrix4().makeRotationY(-way).setPosition(x, y, z)))
    }
    const each = track[0].attributes.position.count, rails = new T.Mesh(mergeGeometries(track), new T.MeshLambertMaterial({ vertexColors: true, flatShading: true }))
    rails.geometry.computeVertexNormals(); group.add(rails)
    const n = effect.count ?? 40, stand = this.folk(group, n, working), load = new Troop(group, 'sleeper', n), here = new Arrivals(n), doors: Spot['home'][] = []
    let site: Site | undefined, called = 0
    /** Where on the line each came out. */
    const start = new Float32Array(n)
    // Whoever has no room, for the works go fast, is soon gone from the last free place.
    const seen = new Float32Array(n), last: [number, number][] = []
    return {
      busy: year => year < effect.to + .3 && here.away.some(a => a < 1),
      draw: (time, done, stage) => {
        const end = done * path.length
        rails.geometry.setDrawRange(0, Math.ceil(end / piece) * each)
        if (done === 1 && here.away.every(a => a === 1)) { site = undefined; return }
        if (stage.begins) { here.ready(stage); doors.length = 0; called = 0 }
        site ??= this.site(effect, path.points, 95)
        for (let i = 0; i < n; i++) {
          // Sleepers are carried forward along the line; others level the ground ahead or drive in spikes.
          const carries = i % 2 === 1, ahead = !carries && i % 3 === 0, t = (time * (.06 + .02 * luck(i)) + luck(i + 31)) % 1, there = t < .5, k = there ? t * 2 : 2 - t * 2, side = carries ? (i % 4 === 1 ? 1 : -1) * (7 + 5 * luck(i + 3)) : (i % 4 ? 1 : -1) * (ahead ? 7 * luck(i + 5) : 5.5)
          const p = Math.min(path.length, carries ? Math.max(0, end - 75 * (1 - k)) : ahead ? end + 4 + 34 * luck(i) : Math.max(0, end - 26 * luck(i))), put = (d: number): [number, number, number] => { const [x, z, way] = path.at(d, side); return site!.at(x, z) ? [...path.at(d).slice(0, 2), way] as [number, number, number] : [x, z, way] }
          // Beside a wall or a ditch they keep to the track.
          let [x, z, way] = put(p)
          const turn = carries ? way + (there ? 0 : Math.PI) : way + (i % 4 ? -1 : 1) * Math.PI / 2
          // The nearest door is looked for again when the work begins and when it is over.
          if (!doors[i] || done === 1 && called < i + 1) { doors[i] = site.door(x, z); start[i] = p; if (done === 1) called = i + 1 }
          // From the door to the track, and along it after the works.
          const [cx, cz] = put(start[i]), first = Math.hypot(doors[i][0] - cx, doors[i][1] - cz), then = Math.abs(p - start[i])
          const f = here.step(i, done < 1, first + then, stage, 8 + then), rest = f * (first + then), hop = carries || f ? Math.abs(Math.sin(time * 6 + i)) * .5 : 0
          const gone = f === 1 || (f ? site.at(x, z) === 2 : site.at(x, z) > 0) || this.city.ground(x, z) < .5
          seen[i] = stage.cut ? +!gone : clamp(seen[i] + stage.dt * (gone ? -4 : 4))
          if (!seen[i]) { stand(i); load.put(i, 0, -99, 0, 0, 0); continue }
          if (gone) [x, z] = last[i] ?? [x, z]
          else if (f) if (rest < then) [x, z] = put(p + Math.sign(start[i] - p) * rest); else { const u = (rest - then) / (first || 1); x = mix(cx, doors[i][0], u); z = mix(cz, doors[i][1], u) }
          if (!gone) last[i] = [x, z]
          stand(i, x, z, f ? toward([x, z], doors[i]) + (done < 1 ? Math.PI : 0) : turn, hop, carries || f ? 0 : .3 + .35 * Math.sin(time * 5 + i * 2), sight(doors[i], f) * seen[i]); load.put(i, x, this.up(x, z) + hop, z, turn, carries && there && !f ? tall * seen[i] : 0)
        }
      },
    }
  }

  /** An expressway on pillars grows from its first point; when it is finished the traffic begins. Stretches that carry on from one
      another have their traffic in common, which turns back only at the last end. */
  private road(effect: Effect, group: T.Group): Acting {
    const path = new Path(effect.along!.map(p => this.city.flat(p)), 9), piece = 14, up = 7, wide = effect.width ?? 24, edge = effect.tone ?? '#d5d1c6', parts: T.BufferGeometry[] = []
    // The deck is even: it follows the ground only over long distances.
    const count = Math.ceil(path.length / piece) + 1, rough = Array.from({ length: count }, (_, i) => { const [x, z] = path.at(i * piece); return Math.max(0, this.city.ground(x, z)) })
    const deck = rough.map((_, i) => { let s = 0, n = 0; for (let k = -9; k <= 9; k++) { const v = rough[Math.min(count - 1, Math.max(0, i + k))]; s += v; n++ } return s / n + up })
    const join = (a: Effect, b: Effect) => a !== b && b.kind === 'road' && Math.hypot(...this.city.flat(a.along!.at(-1)!).map((v, i) => v - this.city.flat(b.along![0])[i])) < 30, roads = this.city.def.effects!
    // The deck ends at the ground, unless another stretch carries on.
    deck.forEach((_, i) => { for (const [k, more] of [[i, roads.some(e => e.kind === 'road' && join(e, effect))], [count - 1 - i, roads.some(e => join(effect, e))]] as const) if (!more && k < 9) deck[i] = mix(rough[i] + 1.6, deck[i], k / 9) })
    const high = (d: number) => { const i = Math.min(count - 2, Math.max(0, Math.floor(d / piece))), t = Math.min(1, d / piece - i); return deck[i] * (1 - t) + deck[i + 1] * t }
    for (let i = 0; i < count - 1; i++) {
      const [x, z, way] = path.at((i + .5) * piece), y = (deck[i] + deck[i + 1]) / 2, tilt = Math.atan2(deck[i + 1] - deck[i], piece), low = Math.min(y - 1, y - rough[i] + 6)
      const g = [box(piece + 1.5, 1.4, wide, 0, -1.4, 0, '#8b8c8a'), box(piece + 1.5, 1.6, 1.2, 0, -.6, wide / 2, edge), box(piece + 1.5, 1.6, 1.2, 0, -.6, -wide / 2, edge), box(piece + 1.5, .8, .6, 0, 0, 0, '#d5d1c6'), box(2.2, i % 3 ? .1 : low, wide * .45, 0, i % 3 ? -1.5 : -1.4 - low, 0, '#b9b5aa')]
      parts.push(mergeGeometries(g).applyMatrix4(new T.Matrix4().makeRotationZ(tilt)).applyMatrix4(new T.Matrix4().makeRotationY(-way).setPosition(x, y, z)))
    }
    const each = parts[0].attributes.position.count, body = new T.Mesh(mergeGeometries(parts), new T.MeshLambertMaterial({ vertexColors: true, flatShading: true }))
    body.geometry.computeVertexNormals(); body.castShadow = body.receiveShadow = true; group.add(body)
    this.decks.set(effect, { path, high, wide })
    const crane = new Troop(group, 'mast', 1), arm = new Troop(group, 'jib', 1), chain: Effect[] = []
    // The first stretch looks after the traffic of all that follow.
    if (!roads.some(e => e.kind === 'road' && join(e, effect))) for (let e: Effect | undefined = effect; e; e = roads.find(n => join(e!, n))) chain.push(e)
    const total = chain.reduce((s, e) => s + new Path(e.along!.map(p => this.city.flat(p))).length, 0), all = effect.count ?? Math.round(total / 55), cars = chain.length ? new Troop(group, 'car', all, paints) : undefined
    // Out of a tunnel they come and into it they go; elsewhere they turn round at the end.
    const tunnel = chain.length > 0 && this.placed.some(({ mark }) => mark.kind === 'portal' && Math.hypot(...this.city.flat(mark.at).map((v, i) => v - path.points[0][i])) < 30)
    let open = 0
    const along = new Float32Array(all).fill(-1), turning = new Float32Array(all), back = new Uint8Array(all)
    return {
      busy: year => chain.some(e => year >= e.from && year < e.to + .4),
      draw: (time, done, stage) => {
        body.geometry.setDrawRange(0, Math.ceil(done * parts.length) * each)
        const [x, z, way] = path.at(done * path.length, wide), y = this.up(x, z), size = done < 1 ? .7 : 0
        crane.put(0, x, y, z, 0, size); arm.put(0, x, y + 57 * size, z, way - 1.6 + Math.sin(time * .5) * .6, size)
        if (!cars) return
        const ready = chain.reduce((s, e) => s + (stage.year >= e.to ? this.decks.get(e)!.path.length : 0), 0) - 25
        open = stage.cut || ready < open ? ready : Math.min(ready, open + stage.dt * 160)
        for (let i = 0; i < all; i++) {
          const lane = (i % 4 < 2 ? .16 : .36) * wide, own = (i + .5) / all * total
          if (own > open - lane) { along[i] = -1; cars.put(i, 0, -99, 0, 0, 0); continue }
          // New cars join where the road has just been opened; at the ends they turn round.
          if (along[i] < 0) { along[i] = own; back[i] = i % 2; turning[i] = 0 }
          const go = stage.dt * (17 + 7 * luck(i + 4))
          let d = along[i], aside = back[i] ? -lane : lane, turn = back[i] ? Math.PI : 0
          if (tunnel && back[i] && d <= 1) { back[i] = 0; along[i] = d = 1; aside = lane; turn = 0 }
          const end = back[i] ? tunnel ? 0 : lane : open - lane
          if (turning[i] || (back[i] ? d <= end : d >= end)) {
            const q = turning[i] += go / lane, s = back[i] ? -1 : 1
            d = end + s * lane * Math.sin(Math.min(Math.PI, q)); aside = s * lane * Math.cos(Math.min(Math.PI, q)); turn -= q
            if (q >= Math.PI) { turning[i] = 0; back[i] = 1 - back[i]; along[i] = end }
          } else along[i] += back[i] ? -go : go
          let k = 0, rest = d
          while (k < chain.length - 1 && rest > this.decks.get(chain[k])!.path.length) rest -= this.decks.get(chain[k++])!.path.length
          const { path: p, high: h, wide: w } = this.decks.get(chain[k])!, [x, z, way] = p.at(rest, aside * w / wide)
          cars.put(i, x, h(rest), z, way + turn, 3.1 * Math.min(clamp((open - own) / 60), tunnel ? clamp(d / 12) : 1))
        }
      },
    }
  }

  /** Ordinary traffic on the main streets: ever more cars, which turn in at one end and off at the other. While people gather or
      march in a street, no car comes. They move while one is near enough to see it. */
  private cars(effect: Effect, group: T.Group): Acting {
    const { effects = [] } = this.city.def, roads = effect.roads!.map(r => {
      const path = new Path(r.along.map(p => this.city.flat(p)), 9), stops = Array.from({ length: Math.ceil(path.length / 25) }, (_, k) => path.at(k * 25)), taken = effects.filter(e => ['crowd', 'march', 'parade', 'barricade'].includes(e.kind) && [...e.at ?? [], ...e.along ?? []].some(p => { const [x, z] = this.city.flat(p); return stops.some(([a, b]) => Math.hypot(a - x, b - z) < 45) }))
      // Where the road goes over bridges, the cars drive on them: metres above the sea every four metres.
      const spans = (r.over ?? []).flatMap(id => { const line = this.city.def.landmarks.find(m => m.id === id)!.line!.map(([lon, lat, up]) => [...this.city.flat([lon, lat]), up]); return line.slice(1).map((b, i) => [line[i], b]) })
      const deck = spans.length ? Array.from({ length: Math.ceil(path.length / 4) + 1 }, (_, k) => { const [x, z] = path.at(Math.min(k * 4, path.length)); return spans.reduce((top, [[a, b, u], [c, d, v]]) => { const t = clamp(((x - a) * (c - a) + (z - b) * (d - b)) / ((c - a) ** 2 + (d - b) ** 2)); return Math.hypot(a + (c - a) * t - x, b + (d - b) * t - z) < 14 ? Math.max(top, u + (v - u) * t + 2.6) : top }, -9) }) : undefined
      return { ...r, path, taken, deck, n: Math.ceil(path.length / 65), full: 1 }
    })
    const troop = new Troop(group, 'car', roads.reduce((s, r) => s + r.n, 0), paints), on = new Uint8Array(troop.count), along = new Float32Array(troop.count)
    let high = Infinity
    troop.mesh.onBeforeRender = (_r, _s, camera) => { high = camera.position.y }
    return {
      busy: () => high < 700,
      draw: (_time, _done, stage) => {
        let i = 0
        for (const road of roads) {
          // Before people take the street, the cars on it are quickly gone.
          const { path, taken, n, from, until, width = 10 } = road, year = stage.goal, free = stage.year >= from && stage.year < (until ?? Infinity) && !taken.some(e => year >= e.from - 1 && year < e.to), share = .3 + .7 * clamp((stage.year - 1930) / 45), long = path.length
          road.full = stage.cut || stage.begins ? 1 : clamp(road.full + stage.dt * (free ? 2 : -2))
          for (let k = 0; k < n; k++, i++) {
            if (!road.full) on[i] = 0
            // Each has its place in the stream; one that has reached the end comes back only if the street is open.
            const wanted = free && luck(k * 1.7 + n) < share
            if (stage.cut || stage.begins) { on[i] = wanted ? 1 : 0; along[i] = (k + luck(i)) / n * long }
            const next = along[i] + stage.dt * (11 + 3 * luck(n + k % 2))
            if (next >= long) on[i] = wanted ? 1 : 0
            along[i] = next % long
            const d = along[i], back = k % 2, near = clamp(Math.min(d, long - d) / 14)
            if (!on[i] || !near) { troop.put(i, 0, -99, 0, 0, 0); continue }
            const s = back ? long - d : d, [x, z, way] = path.at(s, (back ? -1 : 1) * width * (width > 12 && k % 4 > 1 ? .4 : .22))
            const f = s / 4 | 0, level = road.deck ? road.deck[f] + (road.deck[f + 1] - road.deck[f]) * (s / 4 - f) : -9
            troop.put(i, x, Math.max(this.up(x, z), level) + .3, z, back ? way + Math.PI : way, 3 * near * road.full)
          }
        }
      },
    }
  }

  /** An underground railway built from the street: an open trench is dug along it, then covered from its first point on. Under
      the covered part the line and its trains show through the city; `at` are the stations. */
  private metro(effect: Effect, group: T.Group): Acting {
    const path = new Path(effect.along!.map(p => this.city.flat(p)), 9), site = this.site(effect, path.points), piece = 12, count = Math.ceil(path.length / piece), wide = effect.width ?? 24, cut: T.BufferGeometry[] = [], tube: T.BufferGeometry[] = []
    for (let i = 0; i < count; i++) {
      const [x, z, way] = path.at((i + .5) * piece), y = this.up(x, z), put = new T.Matrix4().makeRotationY(-way).setPosition(x, y, z)
      // Where houses stand, the tunnel is driven below them instead.
      const under = [-.5, -.25, 0, .25, .5].some(k => site.at(...path.at((i + .5) * piece, k * wide).slice(0, 2) as [number, number]) % 2)
      cut.push(mergeGeometries([box(piece + 2, .5, wide, 0, 0, 0, '#3b2f26'), ...[-1, 1].flatMap(s => [box(piece + 2, 2, 1.2, 0, 0, s * wide / 2, '#b98f55'), box(4, 1.8, 4, i % 2 * 4 - 2, 0, s * (wide / 2 + 4), '#8f6b47')]), box(1.2, 1.2, wide, 0, 1, 0, i % 2 ? '#c79a3a' : '#8f8674')]).applyMatrix4(under ? new T.Matrix4().makeScale(0, 0, 0) : put))
      tube.push(box(piece + 3, 1, 24, 0, 0, 0, '#ffffff').applyMatrix4(put))
    }
    const each = cut[0].attributes.position.count, flat = tube[0].attributes.position.count, trench = new T.Mesh(mergeGeometries(cut), new T.MeshLambertMaterial({ vertexColors: true, flatShading: true }))
    trench.geometry.computeVertexNormals(); group.add(trench)
    // What lies below the ground is drawn last and over everything else.
    const through = (g: T.BufferGeometry, color: string, opacity: number, order: number, n: number) => {
      const m = new T.InstancedMesh(g, new T.MeshBasicMaterial({ color, opacity, transparent: true, depthTest: false, depthWrite: false }), n)
      m.renderOrder = order; m.frustumCulled = false; group.add(m); return m
    }
    const still = new T.Matrix4(), line = through(mergeGeometries(tube), '#f08a24', .62, 10, 1); line.setMatrixAt(0, still)
    const stops = (effect.at ?? []).map(([lon, lat, size]) => { const [x, z] = this.city.flat([lon, lat]); return { x, z, size, d: Array.from({ length: count }, (_, i) => i * piece).reduce((a, b) => { const [p, q] = path.at(a), [r, s] = path.at(b); return Math.hypot(r - x, s - z) < Math.hypot(p - x, q - z) ? b : a }, 0) } })
    const disc = (r: number) => new T.CylinderGeometry(r, r, 1, 28), rim = through(disc(1), '#b9560f', 1, 12, stops.length), face = through(disc(.68), '#ffffff', 1, 13, stops.length)
    const trains = effect.count ?? 4, wagons = 4, car = new T.BoxGeometry(23, 4, 11), cars = through(car, '#ffffff', 1, 11, trains * wagons)
    const n = 60, stand = this.folk(group, n, working), here = new Arrivals(n), own = {} as Stage, crane = new Troop(group, 'mast', 3), arm = new Troop(group, 'jib', 3), dummy = new T.Object3D()
    const gang = Array.from({ length: n }, (_, i): Spot | undefined => { for (let k = 0; k < 9; k++) { const [x, z] = path.at((i + .5) / n * path.length, (i % 2 ? 1 : -1) * (wide / 2 + 2 + k)); if (!site.at(x, z)) return { x, z, home: site.door(x, z, 90) } } })
    const set = (m: T.InstancedMesh, i: number, x: number, z: number, way: number, size: number) => { dummy.position.set(x, this.up(x, z) + 1, z); dummy.rotation.y = -way; dummy.scale.setScalar(Math.max(1e-4, size)); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix); m.instanceMatrix.needsUpdate = true }
    return {
      draw: (time, done, stage) => {
        here.ready(stage)
        // Half of the time the trench grows; in the last fifth the street closes over it.
        const dug = Math.ceil(clamp(done * 2) * count), shut = Math.floor(clamp((done - .78) / .2) * count), working = shut < count
        trench.geometry.setDrawRange(shut * each, Math.max(0, dug - shut) * each); trench.visible = working
        line.geometry.setDrawRange(0, shut * flat); line.visible = shut > 0
        stops.forEach((s, i) => { const on = s.d <= shut * piece && shut > 0 ? s.size : 0; set(rim, i, s.x, s.z, 0, on); set(face, i, s.x, s.z, 0, on) })
        for (let t = 0; t < trains; t++) for (let k = 0; k < wagons; k++) {
          // To the end of the line and back, on the right-hand track.
          const [d, aside, turn] = shuttle(time * 62 + t * lap(path.length, 5.6) / trains - k * 25, path.length, 5.6), [x, z, way] = path.at(d, aside)
          set(cars, t * wagons + k, x, z, way + turn, working ? 0 : 1)
        }
        const from = shut * piece, to = dug * piece
        // Each has a place beside the trench, and comes and goes with it.
        for (let i = 0; i < n; i++) { const s = gang[i], d = (i + .5) / n * path.length; if (s) this.meet(stand, here, i, s, time, Object.assign(own, stage, { live: working && d > from && d < to }), path.at(d)[2] + (i % 2 ? -1 : 1) * Math.PI / 2, 0, .25 + .3 * Math.sin(time * 5 + i)) }
        for (let i = 0; i < 3; i++) { const [x, z, way] = path.at(from + (i + .5) / 3 * (to - from), wide), size = working ? .7 : 0, y = this.up(x, z); crane.put(i, x, y, z, 0, size); arm.put(i, x, y + 57 * size, z, way - 1.6 + Math.sin(time * .5 + i) * .6, size) }
      },
    }
  }

  /** Aeroplanes come in from afar, land, roll along the taxiways to the terminal and wait, then go on to the runway and take off.
      `along` leads from where they leave the runway, past the terminal, to its beginning; `at` is where the first one waits. When
      the time of the effect is over, those on the ground stay parked until `until`. */
  private flights(effect: Effect, group: T.Group): Acting {
    const { city } = this, { mark } = this.find(effect.landmark!), [cx, cz] = city.flat(mark.at), a = (mark.angle ?? 0) * Math.PI / 180, half = mark.size![0] / 2, all = effect.count ?? 4, planes = new Troop(group, 'jet', all), size = 1.15, afar = 15000
    const taxi = new Path(effect.along!.map(p => city.flat(p)), 34), [px, pz] = city.flat(effect.at![0]), stop = Array.from({ length: Math.ceil(taxi.length / 10) }, (_, k) => k * 10).reduce((b, d) => { const [x, z] = taxi.at(d), [p, q] = taxi.at(b); return Math.hypot(x - px, z - pz) < Math.hypot(p - px, q - pz) ? d : b }, 0)
    /** Metres along the runway from its middle. */
    const on = ([x, z]: [number, number]) => (x - cx) * Math.cos(a) + (z - cz) * Math.sin(a), leaves = on(taxi.points[0]), enters = on(taxi.points.at(-1)!), touch = -half + 330
    const fly = 34, wait = 30, off = 12, climb = 28, speed = 36, whole = fly + taxi.length / speed + wait + off + climb, clock = Float32Array.from({ length: all }, (_, i) => -i / all * whole), stay = new Int8Array(all).fill(-1)
    let parked = 0
    return {
      busy: () => clock.some((c, i) => c >= 0 && stay[i] < 0),
      draw: (_time, _done, stage) => {
        if (stage.live && (parked || stage.cut || stage.begins)) { parked = 0; stay.fill(-1); for (let i = 0; i < all; i++) clock[i] = stage.cut ? i / all * whole + 14 : 10 - i / all * whole }
        for (let i = 0; i < all; i++) {
          const before = clock[i], t0 = fly + stop / speed
          if (stay[i] < 0) clock[i] += stage.dt
          if (clock[i] >= whole) clock[i] = stage.live ? clock[i] - whole : -1e9
          if (before < 0 && !stage.live) clock[i] = -1e9
          let t = clock[i]
          // Those that arrive when all is over line up, one behind the other.
          if (!stage.live && before < t0 && t >= fly && stay[i] < 0 && t >= t0 - parked * 60 / speed) stay[i] = parked++
          if (stay[i] >= 0) t = t0 - stay[i] * 60 / speed
          if (t < 0) { planes.put(i, 0, -999, 0, 0, 0); continue }
          let u = 0, y = 0, lean = 0, taxied = -1
          if (t < fly) {
            // Down to the runway, then slower and slower to the way out.
            const land = fly - 12
            if (t < land) { u = touch - afar * (1 - t / land) ** 1.25; y = Math.max(0, (touch - u) * .055 - 2); lean = y > 0 ? .05 : 0 } else { const k = (t - land) / 12; u = mix(touch, leaves, 1 - (1 - k) ** 2) }
          } else if (t < fly + taxi.length / speed + wait) taxied = Math.min(t < t0 ? (t - fly) * speed : Math.max(stop, (t - fly - wait) * speed), taxi.length)
          else { const k = t - fly - taxi.length / speed - wait; u = enters + 14 * k ** 2 * (1 + k / 60); const from = enters + half * 1.15; y = u > from ? (u - from) * .12 * clamp((u - from) / 900) : 0; lean = -.14 * clamp((u - from) / 300) }
          const [x, z, way] = taxied >= 0 ? taxi.at(taxied) : [cx + u * Math.cos(a), cz + u * Math.sin(a), a], ground = taxied >= 0 || y < 1 ? Math.max(.8, city.ground(x, z)) + 1 : this.up(cx, cz) + 1
          planes.put(i, x, ground + y, z, way, size, lean)
        }
      },
    }
  }

  /** Rockets rise from the given places and burst into balls of coloured sparks. */
  private fireworks(effect: Effect, group: T.Group): Acting {
    const places = effect.at!, shells = effect.count ?? 9, sparks = 46, colors = ['#ffd84a', '#ff5a4a', '#4ad07a', '#58b4ff', '#ff8ad0', '#fff4c8']
    const balls = colors.map(c => { const t = new Troop(group, 'puff', Math.ceil(shells / colors.length) * sparks, [c]); (t.mesh.material as T.MeshLambertMaterial).emissive = new T.Color(c).multiplyScalar(.75); return t })
    return {
      draw: time => {
        for (let s = 0; s < shells; s++) {
          const beat = time / 4.2 + s / shells, turn = Math.floor(beat), t = beat - turn, seed = s * 17 + turn * 5, [lon, lat, size] = places[(s + turn) % places.length], [cx, cz] = this.city.flat([lon, lat])
          const x = cx + (luck(seed) - .5) * size, z = cz + (luck(seed + 3) - .5) * size, top = this.up(cx, cz) + size * (.75 + .5 * luck(seed + 7)), troop = balls[s % colors.length], first = Math.floor(s / colors.length) * sparks
          for (let k = 0; k < sparks; k++) {
            const a = luck(k + 1) * 6.283, b = Math.acos(2 * luck(k + 90) - 1), age = (t - .28) / .72, far = size * .34 * (1 - Math.exp(-Math.max(0, age) * 4))
            // First one point that climbs, then all of them flying apart and sinking.
            if (age < 0) troop.put(first + k, x, top - size * .75 * (1 - t / .28) ** 1.6, z, 0, k ? 0 : size * .012)
            else troop.put(first + k, x + Math.cos(a) * Math.sin(b) * far, top + Math.cos(b) * far - size * .2 * age * age, z + Math.sin(a) * Math.sin(b) * far, 0, size * .013 * (1 - age))
          }
        }
      },
    }
  }

  /** A street barred with an overturned tram, crates and planks, and the people who hold it. */
  private barricade(effect: Effect, group: T.Group): Acting {
    const path = new Path(effect.along!.map(p => this.city.flat(p))), long = path.length, crates = new Troop(group, 'crate', Math.round(long * 1.5), ['#8a6440', '#a98258', '#6f665a', '#9b6b4a', '#7d7466']), planks = new Troop(group, 'plank', Math.round(long * .8)), wreck = new Troop(group, 'wreck', 1)
    const pile = (troop: Troop, high: number, size: number, seed: number) => { for (let i = 0; i < troop.count; i++) { const [x, z, way] = path.at(luck(i + seed) * long, (luck(i + seed + 40) - .5) * 4.5), up = luck(i + seed + 80) ** 1.6 * high; troop.put(i, x, this.up(x, z) + up, z, way + luck(i + seed + 9) * 6.283, size * (.7 + .6 * luck(i + seed + 5)), (luck(i + seed + 3) - .5) * (troop === planks ? 1.7 : .7)) } }
    pile(crates, 4.4, 2.1, 1); pile(planks, 5.5, 2.4, 300)
    const [wx, wz, way] = path.at(long * .5, 6); wreck.put(0, wx, this.up(wx, wz), wz, way + .25, 1.55)
    const n = effect.count ?? 40, stand = this.folk(group, n, working), here = new Arrivals(n)
    let spots: Spot[] | undefined
    return {
      draw: (time, _done, stage) => {
        here.ready(stage); if (stage.cut || stage.begins) spots = undefined
        spots ??= (site => Array.from({ length: n }, (_, i) => { for (let t = 0; t < 60; t++) { const [x, z] = path.at(luck(i + t * 3.7) * long, 9 + luck(i + 20 + t * 5.3) ** 2 * 26); if (!site.at(x, z)) return { x, z, home: site.door(x, z) } } return undefined as never }))(this.site(effect, path.points, 120))
        for (let i = 0; i < n; i++) {
          // Some throw stones over it, others come and go behind.
          const [, , w] = path.at(long / 2), throwing = i % 3 === 0, beat = time * (1.6 + luck(i + 6)) + i
          this.meet(stand, here, i, spots[i], time, stage, w - Math.PI / 2 + (throwing ? 0 : Math.sin(time * .4 + i) * .9), throwing ? Math.max(0, Math.sin(beat)) ** 3 * 1.3 : 0, throwing ? -.35 * Math.max(0, Math.sin(beat)) : 0)
        }
      },
    }
  }

  /** Trams go to the end of the line and back, on the right-hand side of the street. They come out of a shed beside its beginning. */
  private tram(effect: Effect, group: T.Group): Acting {
    const path = new Path(effect.along!.map(p => this.city.flat(p)), 8), long = path.length, r = 2.7, whole = lap(long, r), all = effect.count ?? 4, trams = new Troop(group, effect.from < 1900 ? 'tram' : 'electric', all), here = new Arrivals(all)
    let street: Street | undefined, shed: Spot['home'] = [0, 0, 0], clock = 0
    return {
      draw: (_time, _done, stage) => {
        here.ready(stage)
        if (!street) { const site = this.site(effect, path.points, 95), [x, z] = path.at(12); street = new Street(path, site, 2 * r); shed = site.door(x, z) }
        if (stage.cut || stage.begins) clock = stage.cut ? whole * .1 : 0
        clock += stage.dt * (stage.live ? 11 : 44)
        for (let i = 0; i < all; i++) {
          const u = round(clock - i / all * whole, whole), [d, aside, turn] = shuttle(u, long, r), [x, z, way] = path.at(d, Math.sign(aside) * Math.min(Math.abs(aside), Math.max(0, street.aside(d, Math.sign(aside)) * Math.sign(aside)))), far = Math.hypot(shed[0] - x, shed[1] - z)
          const f = here.away[i] === 1 && stage.live && !stage.cut && u > 30 ? 1 : here.away[i] < 1 && !stage.live && far > 60 ? here.step(i, true, 9, stage) : here.step(i, stage.live, far, stage, stage.live ? 11 : 18)
          trams.put(i, mix(x, shed[0], f), this.up(x, z) + .3, mix(z, shed[1], f), way + turn, f < 1 ? 1.25 * sight(shed, f) : 0)
        }
      },
    }
  }

  /** The ships of a fleet come in one behind the other along a way from the open sea, each goes to its place, and when their time is
      over they leave as they came. From the year `away` on their leaving keeps step with the calendar. A single galleon only leaves. */
  private sail(effect: Effect, group: T.Group): Acting {
    const { city } = this, { object, mark, top } = this.find(effect.landmark!), way = effect.along!.map(p => city.flat(p)), a = (mark.angle ?? 0) * Math.PI / 180, own = mark.kind === 'galleon', name = top.clone(), seconds = 9, apart = mark.steam ? 260 : 170
    const troop = own ? undefined : new Troop(group, mark.steam ? 'steamer' : 'ship', mark.count ?? 5)
    if (troop) troop.mesh.castShadow = true
    let ships: { path: Path; x: number; z: number; turn: number; size: number }[] | undefined, away = 1
    return {
      busy: () => away > 0,
      draw: (time, _done, stage) => {
        if (!ships) {
          const end = way.at(-1)!
          ships = (own ? [{ i: 0, x: city.flat(mark.at)[0], z: city.flat(mark.at)[1] }] : shipPlaces(mark, city)).sort((p, q) => Math.hypot(q.x - end[0], q.z - end[1]) - Math.hypot(p.x - end[0], p.z - end[1])).map(({ i, x, z }) => ({
            path: new Path([...way, [x, z]], 45), x, z, turn: own ? a : a - Math.sin(i * 4.1) * .25, size: mark.steam ? (i % 2 ? 1.35 : 1.65) : mark.height * (.8 + .25 * Math.abs(Math.sin(i * 7.3))) / 40,
          }))
          if (own) away = 0
        }
        const gone = effect.away !== undefined ? clamp((stage.year - effect.away) / (effect.to - effect.away)) : 0
        // On the way to an event, a fleet is met just before its anchorage; or at anchor, if boats go to it or it is about to leave.
        if (stage.cut || stage.begins) away = !stage.cut && !own ? 1 : stage.goal !== stage.year && !own && !effect.away && !city.def.effects!.some(e => e.kind === 'boats' && stage.goal >= e.from && stage.goal < e.to) ? .4 : 0
        else away = clamp(away + stage.dt / seconds * (stage.live ? -1 : 1))
        const k = Math.max(away, gone), leaving = gone > 0 || !stage.live
        if (away < 1) stage.left = true
        // In the frame of the year, this comes after main.ts has shown the fleet at anchor.
        object!.visible = own ? k < 1 : k === 0
        object!.userData.sailing = k > 0
        if (own && !k) return
        const lead = (1 - k ** (gone ? 1.6 : 2.2)) * (Math.max(...ships.map(s => s.path.length)) + ships.length * apart + 60)
        ships.forEach(({ path, x, z, turn, size }, n) => {
          // Slower over the last hundred metres.
          const u = path.length - (lead - n * apart), rest = u <= -60 ? 0 : u < 60 ? (u + 60) ** 2 / 240 : u, d = path.length - rest, [px, pz, w] = path.at(d), course = w + (leaving ? Math.PI : 0), t = clamp(rest / 110), diff = round(course - turn + Math.PI, 2 * Math.PI) - Math.PI, way = turn + diff * t * t * (3 - 2 * t), y = Math.sin(time * 1.1 + n) * .4 * Math.min(1, rest / 9)
          if (own) { object!.position.set(px, y, pz); object!.rotation.set(0, -way, 0); top.set(px, top.y, pz) } else { troop!.put(n, px, y, pz, way, k > 0 && d > 0 ? size : 0); if (!n) top.set(name.x + px - x, name.y, name.z + pz - z) }
        })
      },
    }
  }

  /** Moves everything on; `goal` is the year that a journey leads to. Returns whether something moves, so that the picture must be drawn again. */
  update(seconds: number, year: number, still: boolean, goal?: number) {
    this.time = still ? 7 : this.time + seconds
    // While the years rush past, only what lasts is shown; after that everyone is there already.
    const leap = !(Math.abs(year - this.year) < 15 * Math.max(seconds, .016)), cut = still || this.leapt
    this.year = year; this.leapt = leap
    let busy = leap
    for (const s of this.scenes) {
      const { from, to, until, kind } = s.effect, soon = goal !== undefined && early.has(kind) && goal >= from && goal < to, on = soon || year >= from && year < (until ?? to), stage: Stage = { dt: still ? 0 : seconds, year, goal: goal ?? year, live: on && (kind !== 'flights' || year < to), cut: (cut || soon) && !s.shown, begins: !cut && !soon && !s.shown, left: false }
      let seen = on && (still || !leap || until !== undefined)
      if (!on && s.shown && !s.over) s.leave?.()
      if (seen) { s.over = 0; s.draw(this.time, clamp((year - from) / (to - from)), stage); busy ||= s.busy ? s.busy(year) : year < to }
      // When its time is over, everyone still goes home.
      else if (!on && s.shown && !leap && !still && (s.over = (s.over ?? 0) + Math.max(seconds, .001)) < 120) { s.draw(this.time, clamp((year - from) / (to - from)), stage); busy ||= seen = stage.left }
      s.group.visible = s.shown = seen
    }
    return busy && !still
  }
}
