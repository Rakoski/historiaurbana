import * as T from 'three'

// The light of the scene. It is always the same afternoon, except while a time-lapse runs: then days and nights pass.
// They pass over a set number of whole days and end in the afternoon where they began.

const afternoon = 2.239
const midnight = 1.45 * Math.PI
const noonish = new T.Vector3()
/** The sun rises in the east, stands in the north at noon and sets in the west. `angle` is 0 at sunrise and π at sunset. */
const towards = (angle: number, out: T.Vector3) => out.set(Math.cos(angle), .835 * Math.sin(angle), -.53 * Math.sin(angle)).normalize()
/** Nights go by faster than days. */
const hurry = (u: number) => u + .5 * Math.cos(u)
let start = afternoon
for (let i = 0; i < 40; i++) start = afternoon - .5 * Math.cos(start)

const air = { day: new T.Color('#d5dcd0'), dusk: new T.Color('#dfa57c'), night: new T.Color('#27364f') }
const beam = { day: new T.Color('#fff0d6'), dusk: new T.Color('#ff9a4d'), night: new T.Color('#9db8e8') }
const sky = { day: new T.Color('#e4eef2'), night: new T.Color('#6f8cc4') }, earth = { day: new T.Color('#a89f78'), night: new T.Color('#3d4a66') }
const smooth = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t) }

export class Daylight {
  readonly sunward = towards(afternoon, new T.Vector3())
  readonly hemisphere = new T.HemisphereLight(sky.day, earth.day, 2.7)
  readonly sun = new T.DirectionalLight(beam.day, 2.9)
  readonly air = air.day.clone()
  /** 0 by day, 1 in the middle of the night. */
  night = 0
  /** How far the time-lapse has taken over from the ordinary afternoon. */
  private hold = 0

  /** `done` is how far the time-lapse is, or null without one, and `days` how many whole days pass in it. Without one it can be
      kept `dark`. Returns whether the light changed. */
  update(seconds: number, done: number | null, days = 1, dark = false) {
    if (done === null && (dark ? this.last === midnight && this.hold === 1 : this.hold === 0)) return false
    if (done === null && dark && this.hold === 0) this.last = midnight
    this.hold = done !== null ? 1 : dark && this.last === midnight ? Math.min(1, this.hold + seconds) : Math.max(0, this.hold - seconds * 1.5)
    const angle = done === null ? this.last : hurry(start + done * days * 2 * Math.PI), high = Math.sin(angle), k = this.hold
    this.last = angle
    const day = smooth(-.12, .3, high), dusk = smooth(-.3, .02, high) * (1 - smooth(.08, .5, high)), up = high >= 0
    this.night = (1 - smooth(-.25, .08, high)) * k
    // By night the same lamp is the moon, opposite the sun. It is dark when the one takes over from the other.
    towards(up ? angle : angle + Math.PI, this.sunward)
    this.sunward.setY(Math.max(.2, this.sunward.y)).normalize()
    this.sunward.lerp(towards(afternoon, noonish), 1 - k).normalize()
    const strong = up ? 3.1 * smooth(0, .28, high) : 1.3 * smooth(0, .3, -high)
    this.sun.intensity = 2.9 + (strong - 2.9) * k
    this.sun.color.copy(beam.day).lerp(up ? this.mix.copy(beam.dusk).lerp(beam.day, smooth(.1, .55, high)) : beam.night, k)
    this.hemisphere.intensity = 2.7 + (1.45 + 1.25 * day - 2.7) * k
    this.hemisphere.color.copy(sky.day).lerp(this.mix.copy(sky.night).lerp(sky.day, day), k)
    this.hemisphere.groundColor.copy(earth.day).lerp(this.mix.copy(earth.night).lerp(earth.day, day), k)
    this.air.copy(air.day).lerp(this.mix.copy(air.night).lerp(air.day, day).lerp(air.dusk, dusk), k)
    return true
  }
  private last = afternoon
  private readonly mix = new T.Color()
}
