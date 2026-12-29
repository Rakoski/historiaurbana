import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { Line2 } from 'three/addons/lines/Line2.js'
import { LineGeometry } from 'three/addons/lines/LineGeometry.js'
import { LineMaterial } from 'three/addons/lines/LineMaterial.js'
import type { LonLat } from './city'
import type { Text } from './i18n'
import { canoe, ship } from './landmarks'
import { Troop } from './people'

// A wider map around a city, as a relief model: railways that grow year by year, mule trails, sea routes, seats of government.
// One unit is 100 metres. Whatever moves keeps its size on the screen, so it is far larger than life.

type LonLatYear = [number, number, number]
interface Way { name: Text; from: number; to?: number; by: number; along: LonLat[]; gold?: boolean; back?: boolean; canoe?: boolean }
export interface RegionDefinition {
  id: string; name: Text; bounds: { west: number; east: number; south: number; north: number }; n: number; steep: number; kx: number; kz: number
  /** lon, lat, distance in kilometres, bearing, degrees above the horizon */
  home: number[]
  places: { name: Text; at: LonLat; from: number; to?: number; major?: boolean }[]
  rails?: { id: string; name: Text; line: LonLatYear[] }[]
  trails?: Way[]; seas?: Way[]
  rivers?: { name: Text; line: LonLat[]; label: LonLat; wide?: number }[]
  /** Where a government sat; one that `came` from elsewhere crosses the map. */
  seats?: { name: Text; at: LonLat; from: number; to?: number; came?: { at: LonLat; by: number } }[]
}
/** A name on the map; `top` may move. */
export interface Sign { mark: { name: Text; from: number; to?: number }; top: T.Vector3; major?: boolean }

const UNIT = 100
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v))
const luck = (seed: number) => Math.abs(Math.sin(seed * 127.1 + 11.7) * 43758.5453) % 1
const lands: [number, string][] = [[0, '#c3bd82'], [60, '#a9b568'], [350, '#8ea75a'], [700, '#a3ab63'], [1000, '#b8ab70'], [1500, '#a78e68'], [2300, '#8d8378']]
const seas: [number, string][] = [[-3000, '#4d7a80'], [-200, '#5b898c'], [-40, '#6a9896'], [0, '#8fb3a5']]
const edge = '#d5dcd0'

/** A line over the ground of which the part up to a year is drawn. */
class Route {
  readonly ends: number[] = [0]
  private readonly lines: Line2[]
  constructor(readonly points: T.Vector3[], readonly years: number[], group: T.Group, looks: ConstructorParameters<typeof LineMaterial>[0][]) {
    points.slice(1).forEach((p, i) => this.ends.push(this.ends[i] + Math.max(1e-3, Math.hypot(p.x - points[i].x, p.z - points[i].z))))
    const geometry = new LineGeometry()
    geometry.setPositions(points.flatMap(p => p.toArray()))
    this.lines = looks.map((look, i) => {
      const line = new Line2(geometry, new LineMaterial(look))
      line.computeLineDistances(); line.renderOrder = i + 1; line.frustumCulled = false
      group.add(line)
      return line
    })
  }
  /** How far the route was open, as a distance along it. */
  open(year: number) {
    const { years, ends } = this, k = years.findIndex(y => y > year)
    if (k === 0) return 0
    return k < 0 ? ends.at(-1)! : ends[k - 1] + (ends[k] - ends[k - 1]) * (year - years[k - 1]) / (years[k] - years[k - 1])
  }
  show(open: number) {
    const k = this.ends.findIndex(e => e > open + 1e-6)
    this.lines[0].geometry.instanceCount = k < 0 ? this.points.length - 1 : Math.max(0, k - 1)
    for (const l of this.lines) l.visible = open > 0
  }
  at(distance: number, to = new T.Vector3()) {
    const { ends, points } = this, d = clamp(distance, 0, ends.at(-1)!)
    let a = 0, b = ends.length - 1
    while (b - a > 1) { const m = (a + b) >> 1; if (ends[m] <= d) a = m; else b = m }
    return to.lerpVectors(points[a], points[b], (d - ends[a]) / (ends[b] - ends[a]))
  }
}

export class Region {
  readonly scene = new T.Scene()
  readonly signs: Sign[] = []
  readonly home: number[]
  private readonly updates: ((year: number, time: number, far: number) => void)[] = []
  private time = 0

  static async load(city: string, id: string) {
    const get = async (file: string) => { const r = await fetch(`${import.meta.env.BASE_URL}cities/${city}/${file}`); if (!r.ok) throw Error(`${file}: ${r.status}`); return r }
    const [def, heights] = await Promise.all([get(`region-${id}.json`).then(r => r.json() as Promise<RegionDefinition>), get(`region-${id}.bin`).then(r => r.arrayBuffer())])
    return new Region(def, new Int16Array(heights))
  }

  constructor(readonly def: RegionDefinition, private readonly heights: Int16Array) {
    this.home = def.home
    this.scene.background = new T.Color(edge)
    const sun = new T.DirectionalLight('#fff0d6', 2.9)
    sun.position.set(-.62, .66, -.42)
    this.scene.add(new T.HemisphereLight('#e4eef2', '#a89f78', 2.1), sun, this.land())
    for (const p of def.places) this.signs.push({ mark: p, top: this.point(p.at, 4), major: p.major })
    def.places.forEach(p => this.town(p))
    def.rivers?.forEach(r => this.river(r))
    def.rails?.forEach((r, i) => this.rail(r.line, i))
    def.trails?.forEach((t, i) => this.trail(t, i))
    def.seas?.forEach((s, i) => s.canoe ? this.convoy(s, i) : this.sea(s, i))
    def.seats?.forEach(s => this.seat(s))
  }

  flat([lon, lat]: number[]): [number, number] {
    const { bounds: b, kx, kz } = this.def
    return [(lon - (b.west + b.east) / 2) * kx / UNIT, ((b.north + b.south) / 2 - lat) * kz / UNIT]
  }
  round([x, z]: number[]): [number, number] {
    const { bounds: b, kx, kz } = this.def
    return [x * UNIT / kx + (b.west + b.east) / 2, (b.north + b.south) / 2 - z * UNIT / kz]
  }
  private get half(): [number, number] { return this.flat([this.def.bounds.east, this.def.bounds.south]) }

  ground(x: number, z: number) {
    const { n, steep } = this.def, [x1, z1] = this.half
    const u = clamp((x / x1 + 1) / 2) * (n - 1), v = clamp((z / z1 + 1) / 2) * (n - 1), i = Math.min(n - 2, Math.floor(u)), j = Math.min(n - 2, Math.floor(v)), s = u - i, t = v - j, h = this.heights, k = j * n + i
    const m = (Math.max(0, h[k]) * (1 - s) + Math.max(0, h[k + 1]) * s) * (1 - t) + (Math.max(0, h[k + n]) * (1 - s) + Math.max(0, h[k + n + 1]) * s) * t
    return m * steep / UNIT
  }
  private point(at: number[], above: number) { const [x, z] = this.flat(at); return new T.Vector3(x, this.ground(x, z) + above, z) }

  private land() {
    const { n, steep } = this.def, [x1, z1] = this.half, h = this.heights, place = new Float32Array(n * n * 3), tint = new Float32Array(n * n * 3), index = new Uint32Array((n - 1) ** 2 * 6)
    const ramp = (stops: [number, string][]) => { const c = stops.map(([, s]) => new T.Color(s)); return (v: number, out: T.Color) => { let i = 1; while (i < stops.length - 1 && v > stops[i][0]) i++; out.lerpColors(c[i - 1], c[i], clamp((v - stops[i - 1][0]) / (stops[i][0] - stops[i - 1][0]))) } }
    const land = ramp(lands), sea = ramp(seas), c = new T.Color(), air = new T.Color(edge)
    for (let j = 0, k = 0; j < n; j++) for (let i = 0; i < n; i++, k++) {
      const u = i / (n - 1), v = j / (n - 1), m = h[k]
      place.set([(u * 2 - 1) * x1, Math.max(0, m) * steep / UNIT, (v * 2 - 1) * z1], k * 3)
      if (m > 0) { land(m, c); c.multiplyScalar(.94 + .12 * luck(k)) } else sea(m, c)
      // The model fades out at its borders.
      c.lerp(air, 1 - clamp(Math.min(u, v, 1 - u, 1 - v) / .07))
      c.toArray(tint, k * 3)
    }
    for (let j = 0, k = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++, k += 6) { const a = j * n + i; index.set([a, a + n, a + 1, a + 1, a + n, a + n + 1], k) }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.BufferAttribute(place, 3)); g.setAttribute('color', new T.BufferAttribute(tint, 3)); g.setIndex(new T.BufferAttribute(index, 1)); g.computeVertexNormals()
    return new T.Mesh(g, new T.MeshLambertMaterial({ vertexColors: true }))
  }

  private town(p: RegionDefinition['places'][number]) {
    const at = this.point(p.at, .5), dot = new T.Mesh(new T.CylinderGeometry(1, 1, .5, 20), new T.MeshBasicMaterial({ color: p.major ? '#a4472c' : '#f6f3ea' })), rim = new T.Mesh(new T.CylinderGeometry(1.4, 1.4, .4, 20), new T.MeshBasicMaterial({ color: '#26302c' }))
    dot.position.y = .3; const group = new T.Group(); group.add(dot, rim); group.position.copy(at); this.scene.add(group)
    this.updates.push((year, _, far) => { group.visible = year >= p.from && year < (p.to ?? Infinity); group.scale.setScalar(far * (p.major ? .0052 : .0036)) })
  }

  /** Points close enough together to follow the ground. */
  private over(line: number[][], years: number[], above: number) {
    const points: T.Vector3[] = [], when: number[] = []
    line.forEach((p, i) => {
      if (!i) { points.push(this.point(p, above)); when.push(years[0]); return }
      const [x0, z0] = this.flat(line[i - 1]), [x1, z1] = this.flat(p), parts = Math.max(1, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 12))
      for (let k = 1; k <= parts; k++) { const t = k / parts, x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t; points.push(new T.Vector3(x, this.ground(x, z) + above, z)); when.push(years[i - 1] + (years[i] - years[i - 1]) * t) }
    })
    return { points, when }
  }
  private group() { const g = new T.Group(); this.scene.add(g); return g }

  private rail(line: LonLatYear[], seed: number) {
    const group = this.group(), { points, when } = this.over(line, line.map(p => p[2]), 2.5), last = when.at(-1)!
    const route = new Route(points, when, group, [{ color: '#2b2522', linewidth: 5 }, { color: '#f4ead2', linewidth: 2.2, dashed: true, dashSize: 14, gapSize: 14 }])
    const moving = this.group(), engine = new Troop(moving, 'engine', 1), wagons = new Troop(moving, 'wagon', 3), smoke = new Troop(moving, 'puff', 8, undefined, .55)
    const gang = this.group(), n = 12, body = new Troop(gang, 'body', n, ['#e6dcc4', '#d8c9a4', '#9b6b4a', '#efe8d8', '#7d9069']), head = new Troop(gang, 'head', n, ['#5b3a28', '#8a5d42', '#a87556']), load = new Troop(gang, 'load', n)
    const a = new T.Vector3(), b = new T.Vector3()
    this.updates.push((year, time, far) => {
      const open = route.open(year), size = far * .0038, car = 13 * size
      route.show(open)
      // Workers at the end of the track while it is being laid.
      gang.visible = open > 0 && year < last
      if (gang.visible) for (let i = 0; i < n; i++) {
        const s = far * .0075, carrier = i % 3 === 0, walk = (time * .16 + luck(i + seed)) % 1, there = walk < .5, k = there ? walk * 2 : 2 - walk * 2
        route.at(open, a); route.at(open - far * .02, b)
        const way = Math.atan2(a.z - b.z, a.x - b.x), back = carrier ? far * .055 * (1 - k) : far * (.012 * luck(i * 7) - .008), side = (i % 2 ? 1 : -1) * far * (.008 + .009 * luck(i * 3))
        const x = a.x - Math.cos(way) * back - Math.sin(way) * side, z = a.z - Math.sin(way) * back + Math.cos(way) * side, y = this.ground(x, z) + 1, turn = carrier ? way + (there ? 0 : Math.PI) : way + (i % 2 ? -Math.PI / 2 : Math.PI / 2), lean = carrier ? 0 : .3 + .35 * Math.sin(time * 5 + i * 2)
        body.put(i, x, y, z, turn, s, lean); head.put(i, x, y, z, turn, s, lean); load.put(i, x, y, z, turn, carrier && there ? s : 0)
      }
      // One train runs up and down the part that is open.
      moving.visible = open > car * 6
      if (!moving.visible) return
      const run = open - car * 4, d = (time * far * .035 + luck(seed) * run * 2) % (run * 2), back = d > run, front = back ? run * 2 - d : d + car * 4, sense = back ? -1 : 1
      const put = (troop: Troop, i: number, behind: number) => { const m = front - sense * behind; route.at(m + car * .5, a); route.at(m - car * .5, b); const way = Math.atan2(a.z - b.z, a.x - b.x) + (back ? Math.PI : 0); troop.put(i, (a.x + b.x) / 2, Math.max(a.y, b.y), (a.z + b.z) / 2, way, size); return a }
      put(engine, 0, 0)
      for (let i = 0; i < 3; i++) put(wagons, i, car * (i + 1))
      for (let i = 0; i < 8; i++) { const age = (time * .5 + i / 8) % 1; route.at(front - sense * age * car * 2.4, a); smoke.put(i, a.x, a.y + size * (8 + age * 22), a.z, 0, size * (1.6 + age * 5) * (1 - age ** 3)) }
    })
  }

  private trail(t: Way, seed: number) {
    const group = this.group(), { points, when } = this.over(t.along, t.along.map((_, i) => t.from + (t.by - t.from) * i / (t.along.length - 1)), 2.5)
    const route = new Route(points, when, group, [{ color: '#6b3f22', linewidth: 3.4, dashed: true, dashSize: 26, gapSize: 13 }]), n = 5, mules = new Troop(group, 'mule', n), men = new Troop(group, 'body', 1, ['#a5483a']), heads = new Troop(group, 'head', 1, ['#6d4630']), a = new T.Vector3(), b = new T.Vector3()
    this.updates.push((year, time, far) => {
      group.visible = year >= t.from && year < (t.to ?? Infinity)
      if (!group.visible) return
      const open = route.open(year), size = far * .0062, gap = 3.6 * size
      route.show(open)
      // Gold comes down from the end of the trail, which begins at the coast.
      for (let i = 0; i <= n; i++) {
        const d = open - (time * far * .012 + luck(seed + 4) * open) % Math.max(1, open) + i * gap, hidden = open < gap * 8 || d > open
        route.at(d - size, a); route.at(d + size, b)
        const way = Math.atan2(a.z - b.z, a.x - b.x), x = (a.x + b.x) / 2, y = Math.max(a.y, b.y) - 1.5 + Math.abs(Math.sin(time * 5 + i)) * size * .12, z = (a.z + b.z) / 2, s = hidden ? 0 : size
        if (i) mules.put(i - 1, x, y, z, way, s); else { men.put(0, x, y, z, way, s * 1.1); heads.put(0, x, y, z, way, s * 1.1) }
      }
    })
  }

  private river(r: NonNullable<RegionDefinition['rivers']>[number]) {
    const { points, when } = this.over(r.line, r.line.map(() => 0), 1.2), wide = r.wide ?? 3
    new Route(points, when, this.group(), [{ color: '#4f8791', linewidth: wide + 1.6 }, { color: '#7fb4ba', linewidth: wide }])
    this.signs.push({ mark: { name: r.name, from: -Infinity }, top: this.point(r.label, 4) })
  }

  /** Canoes in file along the rivers, up and down with the ground. */
  private convoy(s: Way, seed: number) {
    const group = this.group(), { points, when } = this.over(s.along, s.along.map((_, i) => s.from + (s.by - s.from) * i / (s.along.length - 1)), 2.5)
    const route = new Route(points, when, group, [{ color: '#f3d27a', linewidth: 2, dashed: true, dashSize: 60, gapSize: 60 }])
    const files = 4, n = 4, hull = mergeGeometries(canoe(40)); hull.computeVertexNormals()
    const look = new T.MeshLambertMaterial({ vertexColors: true, flatShading: true }), boats = Array.from({ length: files * n }, () => { const m = new T.Mesh(hull, look); group.add(m); return m }), a = new T.Vector3(), b = new T.Vector3()
    this.updates.push((year, time, far) => {
      group.visible = year >= s.from && year < (s.to ?? Infinity)
      if (!group.visible) return
      const open = route.open(year), full = far * .0009, gap = full * 62
      route.show(open)
      boats.forEach((m, i) => {
        const lead = (time * far * .02 + (Math.floor(i / n) + luck(seed)) / files * open) % Math.max(1, open), d = lead - i % n * gap, size = full * clamp(d / (gap * .5)) * clamp((open - d) / (gap * .5))
        // The way ahead over a longer stretch, so that a canoe does not spin in every bend.
        route.at(d - gap * .4, a); route.at(d + gap * .4, b); m.rotation.y = -Math.atan2(b.z - a.z, b.x - a.x)
        route.at(d, a); m.position.copy(a).setY(a.y + (1 + Math.sin(time * 1.6 + i) * .5) * size); m.scale.setScalar(Math.max(1e-4, size)); m.visible = size > 1e-3
      })
    })
  }

  private sea(s: Way, seed: number) {
    const group = this.group(), line = s.along.map(p => { const [x, z] = this.flat(p); return new T.Vector3(x, 1.5, z) }), curve = new T.CatmullRomCurve3(line, false, 'centripetal'), points = curve.getSpacedPoints(160)
    const route = new Route(points, points.map((_, i) => s.from + (s.by - s.from) * i / 160), group, [{ color: s.gold ? '#f3d27a' : '#eef3e6', linewidth: 2.2, dashed: true, dashSize: 22, gapSize: 22, transparent: true, opacity: .85 }])
    const n = Math.max(1, Math.min(4, Math.round(route.ends.at(-1)! / 3000) + 1)), hull = mergeGeometries(ship(40)); hull.computeVertexNormals()
    const ships = Array.from({ length: n }, () => { const m = new T.Mesh(hull, new T.MeshLambertMaterial({ vertexColors: true, flatShading: true })); group.add(m); return m }), a = new T.Vector3(), b = new T.Vector3()
    this.updates.push((year, time, far) => {
      group.visible = year >= s.from && year < (s.to ?? Infinity)
      if (!group.visible) return
      const open = route.open(year)
      route.show(open)
      ships.forEach((m, i) => {
        const d = (time * far * .014 + (i + luck(seed)) / n * open) % Math.max(1, open), size = far * .0016 * clamp(d / (far * .03)) * clamp((open - d) / (far * .03))
        route.at(d, a); route.at(d + 5, b)
        m.position.copy(a).setY(Math.sin(time * 1.6 + i) * size); m.rotation.y = -Math.atan2(b.z - a.z, b.x - a.x); m.scale.setScalar(Math.max(1e-4, size)); m.visible = size > 1e-3
      })
    })
  }

  private seat(s: NonNullable<RegionDefinition['seats']>[number]) {
    const group = this.group(), gold = new T.MeshLambertMaterial({ color: '#f0b93a', emissive: '#7a4d08' }), star = new T.Shape()
    for (let i = 0; i < 10; i++) { const r = i % 2 ? .45 : 1, q = i * Math.PI / 5 + Math.PI / 2; star[i ? 'lineTo' : 'moveTo'](Math.cos(q) * r, Math.sin(q) * r) }
    const sign = new T.Mesh(new T.ExtrudeGeometry(star, { depth: .3, bevelEnabled: false }).translate(0, 0, -.15), gold), pole = new T.Mesh(new T.CylinderGeometry(.09, .09, 3, 6).translate(0, 1.5, 0), new T.MeshLambertMaterial({ color: '#26302c' }))
    sign.position.y = 3.8; group.add(sign, pole)
    const to = this.point(s.at, 0), start = s.came && this.point(s.came.at, 0), top = new T.Vector3()
    this.signs.push({ mark: s, top, major: true })
    this.updates.push((year, time, far) => {
      group.visible = year >= s.from && year < (s.to ?? Infinity)
      if (!group.visible) return
      const k = s.came ? clamp((year - s.from) / (s.came.by - s.from)) : 1, e = k * k * (3 - 2 * k)
      if (start) group.position.lerpVectors(start, to, e).setY(to.y + Math.sin(e * Math.PI) * far * .09); else group.position.copy(to)
      group.scale.setScalar(far * .013); sign.rotation.y = Math.sin(time * .9) * .7; pole.visible = k === 1
      top.copy(group.position).setY(group.position.y + far * .013 * 5.2)
    })
  }

  /** Moves everything on, `far` being the distance of the camera. Returns whether the picture must be drawn again. */
  update(seconds: number, year: number, far: number, still: boolean) {
    this.time = still ? 7 : this.time + seconds
    for (const u of this.updates) u(year, this.time, far)
    return !still
  }
}
