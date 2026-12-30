// A city as the viewer sees it: the definition from cities/<id>/city.json and the grids from scripts/build_city.py.
// Coordinates are metres from the middle of the bounds: x east, y up, z south.

import type { Fight, TuneName } from './music'
import type { Text } from './i18n'

export type LonLat = [number, number]
/** Water that became land in `year`, or with `dug` land that became water. */
export interface Fill { name: string; year: number; dug?: boolean }
export interface Hill { name: string; at: LonLat; radius: [number, number]; angle: number; height: number; gone: [number, number] }
export interface Landmark {
  id: string; name: Text; kind: string; at: LonLat; size?: [number, number]; height: number; angle?: number
  from: number; to?: number; towers?: number; dome?: number; count?: number; exaggerate?: number
  line?: [number, number, number][]; certainty?: Text; quiet?: boolean
  /** What the place is, in a few sentences: shown in the card when its label's icon is pressed. */
  info?: Text
  /** Colour of the walls, and a gate with rows of windows, for a palace. */
  tone?: string; gate?: boolean
  /** The year in which something that puts itself together is finished. */
  ready?: number
  /** How far round a terminal reaches, in degrees. */
  arc?: number
  /** The outlines and lines of an airfield, and the numbers at the two ends of a runway. */
  plan?: { aprons?: LonLat[][]; taxiways?: LonLat[][]; roads?: LonLat[][]; parks?: LonLat[][]; hangars?: LonLat[][]; buildings?: LonLat[][]; planes?: [number, number, number][] }
  numbers?: [string, string]
  /** The outline of a garden or a flat roof, with the middle of the gate, a terrace over the sea, or graves. */
  outline?: LonLat[]; entry?: LonLat; terrace?: [LonLat, LonLat]; graves?: boolean
  /** A building put together from upright blocks, in metres above the ground, a clock on four sides at some height, and railway platforms with roofs. */
  blocks?: { at: LonLat[]; from: number; to: number; tone: string }[]; clock?: number; platforms?: [LonLat, LonLat][]
  /** The roads of a hung bridge, with metres above the ground at its mast. */
  decks?: [number, number, number][][]
  /** Years between which a stadium is full. */
  full?: [number, number][]
  /** Warships of steel in place of sailing ships, for a fleet. */
  steam?: boolean
}
export interface Source { title: string; url: string; primary?: boolean }
/** With `since`, the years from then to the event pass on arrival, so that its building or demolition can be seen. */
export interface CityEvent { year: number; since?: number
  /** false keeps it in the file but off the site. */
  show?: boolean
  /** What plays when one gets there, in place of the music of the background: a name from `recordings` in src/music.ts. */
  music?: TuneName
  /** The noise of a fight on arrival. Cannon that are seen to fire are heard in any case. */
  sound?: Fight
  /** Seconds for the years since `since` as a time-lapse with days and nights, and the bearing the camera circles from. */
  timelapse?: { seconds: number; from: [distance: number, bearing: number, pitch: number]; tune?: TuneName }
  /** It happened at night, and is shown so. */
  night?: boolean
  /** Where the ground is lit then: a place and how many metres the light reaches. */
  lamps?: [number, number, number]
  title: Text; text: Text; view: [number, number, number, number, number]; sources: Source[]; review?: Text
  /** The regional map it is shown on, if not in the city. The distance of its view is then in kilometres. */
  region?: string }
/** Something that happens between two years: fire, battle and dust in src/effects.ts, the others in src/people.ts */
export interface Effect {
  kind: 'fire' | 'battle' | 'dust' | 'build' | 'timelapse' | 'parade' | 'crowd' | 'march' | 'boats' | 'train' | 'tram' | 'rails' | 'road' | 'flights' | 'fireworks' | 'barricade' | 'metro' | 'cars' | 'cable' | 'sail'; from: number; to: number; until?: number
  /** For a fire in a high building: how far above the ground each place of `at` lies. */
  up?: number[]
  landmark?: string; at?: [number, number, number][]; along?: LonLat[]; width?: number; count?: number; guns?: string[]; uniform?: boolean; troops?: boolean
  /** On horseback. */
  mounted?: boolean
  /** The streets with cars, each with the years of its traffic. */
  /** Streets with traffic; `over` names the bridges they cross. */
  roads?: { from: number; until?: number; width?: number; over?: string[]; along: LonLat[] }[]
  /** Colour of the edges of a road, or of the clothes of a crowd or march. */
  tone?: string
  /** People who only stand and watch. */
  quiet?: boolean
  /** The year in which a fleet weighs anchor, for one whose departure is the event. It is out of sight at `to`. */
  away?: number
}
export interface Definition {
  id: string; name: Text; span: [number, number]
  /** Year of the first streets; no invented house is older. */
  founded: number
  regions?: { id: string; name: Text }[]
  /** Far from the sea: heights are metres above the rivers, there are no beaches, and the plain reaches `high` times as far up as on a coast. */
  inland?: boolean; high?: number
  home: { at: LonLat; distance: number; bearing: number; pitch: number }
  fills: Fill[]; hills: Hill[]; landmarks: Landmark[]; events: CityEvent[]; effects?: Effect[]; credits: Text
  /** Gardens, graveyards and streams that the ground shows from one year to another, in the order of their numbers in surface.png. */
  grounds?: { kind: 'garden' | 'graves' | 'stream' | 'yard'; from: number; until: number }[]
  /** A wood cut down during `cut` and planted again between two years. */
  replanted?: { cut: [number, number]; from: number; by: number }[]
  /** A land of forest cut into lots: the first of the ten waves of clearing, the years between two, and the frost that killed the coffee. */
  frontier?: { from: number; step: number; frost: number }
  /** Between which years the invented houses are of planks. */
  wooden?: [number, number]
  /** n points of the ground from west to east, m from north to south. */
  grid: { n: number; m: number; far: number; reach: number; x1: number; z1: number; lon0: number; lat0: number; kx: number; kz: number }
  counts: { mapped: number; withHeight: number; invented: number; trees: number }
}

/** The events of each city, read from its events.json. While `npm run dev` runs, the page follows every change to the file. */
const stories = import.meta.glob<CityEvent[]>('/cities/*/events.json', { import: 'default' })

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v))

export class City {
  /** Ground height for the year last given to setYear, in metres. Below 0 is under water. */
  readonly current: Float32Array
  private readonly bumps: { cells: Int32Array; rise: Float32Array; gone: [number, number] }[]
  /** What the ground was last worked out for; not yet for anything. */
  private state?: string

  constructor(
    readonly def: Definition, private readonly base: Float32Array, private readonly land: Uint8Array,
    private readonly fill: Uint8Array, private readonly cover: Uint8Array,
    readonly far: Int16Array, readonly houses: Int16Array, readonly trees: Int16Array, readonly surface: ImageBitmap,
  ) {
    this.current = new Float32Array(base.length)
    this.bumps = def.hills.map(h => this.bump(h))
    this.setYear(def.span[0])
  }

  /** `widest` is the largest picture the graphics card takes; the surface is made smaller for it if need be. */
  static async load(id: string, widest = 8192) {
    const get = async (file: string) => {
      const answer = await fetch(`${import.meta.env.BASE_URL}cities/${id}/${file}`)
      if (!answer.ok) throw Error(`${file}: ${answer.status}`)
      return answer
    }
    const bytes = async (file: string) => (await get(file)).arrayBuffer()
    const [plan, events, ground, far, houses, trees, surface] = await Promise.all([
      get('city.json').then(r => r.json() as Promise<Omit<Definition, 'events'>>), stories[`/cities/${id}/events.json`](), bytes('ground.bin'), bytes('far.bin'), bytes('houses.bin'), bytes('trees.bin'),
      get('surface.png').then(r => r.blob()).then(b => createImageBitmap(b, { colorSpaceConversion: 'none', premultiplyAlpha: 'none', ...widest < 8192 ? { resizeHeight: 4096, resizeQuality: 'pixelated' as const } : {} })),
    ])
    const def: Definition = { ...plan, events: events.filter(e => e.show !== false) }
    const cells = def.grid.n * def.grid.m
    return new City(def, Float32Array.from(new Int16Array(ground, 0, cells), v => v / 10), new Uint8Array(ground, cells * 2, cells),
      new Uint8Array(ground, cells * 3, cells), new Uint8Array(ground, cells * 4, cells), new Int16Array(far), new Int16Array(houses), new Int16Array(trees), surface)
  }

  flat([lon, lat]: LonLat | number[]): [number, number] {
    const g = this.def.grid
    return [(lon - g.lon0) * g.kx, (g.lat0 - lat) * g.kz]
  }

  private bump(hill: Hill) {
    const { n, m, x1, z1 } = this.def.grid, [cx, cz] = this.flat(hill.at), a = hill.angle * Math.PI / 180
    const cells: number[] = [], rise: number[] = []
    for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) {
      const x = (i / (n - 1) * 2 - 1) * x1 - cx, z = (j / (m - 1) * 2 - 1) * z1 - cz
      const u = (x * Math.cos(a) + z * Math.sin(a)) / hill.radius[0], v = (z * Math.cos(a) - x * Math.sin(a)) / hill.radius[1]
      const d = u * u + v * v
      // Steep sides and a rounded top, as in the photographs of these hills.
      if (d < 1) { cells.push(j * n + i); rise.push(hill.height * (1 - d) ** .8 * (1 + .1 * Math.sin(x / 37) * Math.cos(z / 29))) }
    }
    return { cells: Int32Array.from(cells), rise: Float32Array.from(rise), gone: hill.gone }
  }

  /** Raises and lowers the ground. Returns whether anything changed. */
  setYear(year: number) {
    const filled = this.def.fills.map(f => clamp((year - f.year + 2) / 2))
    const left = this.bumps.map(b => 1 - clamp((year - b.gone[0]) / (b.gone[1] - b.gone[0])))
    const state = [...filled, ...left].map(v => v.toFixed(2)).join()
    if (state === this.state) return false
    this.state = state
    const { base, land, fill, cover, current } = this
    for (let i = 0; i < base.length; i++) {
      const k = fill[i] - 1, sunk = k < 0 ? 0 : cover[i] * (1 - filled[k])
      current[i] = k >= 0 && this.def.fills[k].dug ? this.level(Math.min(255, land[i] + sunk), 0, base[i]) : this.level(land[i], sunk, base[i])
    }
    this.bumps.forEach((b, k) => { if (left[k]) b.cells.forEach((cell, i) => { if (current[cell] > 0) current[cell] = Math.max(current[cell], 2) + b.rise[i] * left[k] }) })
    return true
  }

  private level(land: number, sunk: number, height: number) {
    const share = land / 255 * (1 - sunk / 255)
    return share < .5 ? (share - .5) * 12 : height * clamp((share - .5) * 2.4)
  }

  ground(x: number, z: number) {
    const { n, m, x1, z1 } = this.def.grid
    const u = clamp((x / x1 + 1) / 2) * (n - 1), v = clamp((z / z1 + 1) / 2) * (m - 1)
    const i = Math.min(n - 2, Math.floor(u)), j = Math.min(m - 2, Math.floor(v)), s = u - i, t = v - j, h = this.current, k = j * n + i
    return (h[k] * (1 - s) + h[k + 1] * s) * (1 - t) + (h[k + n] * (1 - s) + h[k + n + 1] * s) * t
  }

  /** Runs `use` with the ground as it was in each of the years in which it changed shape, oldest first. */
  eras(use: (from: number, until: number) => void) {
    const cuts = [-Infinity, ...new Set([...this.def.fills.map(f => f.year), ...this.def.hills.map(h => h.gone[1])].sort((a, b) => a - b)), Infinity]
    for (let i = 1; i < cuts.length; i++) {
      this.setYear(cuts[i - 1] === -Infinity ? this.def.span[0] - 100 : cuts[i - 1])
      use(cuts[i - 1], cuts[i])
    }
  }
}
