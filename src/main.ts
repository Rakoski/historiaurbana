import * as T from 'three'
import { MapControls } from 'three/addons/controls/MapControls.js'
import { assembled } from './assembled'
import { City } from './city'
import { houses, trees } from './crowd'
import { Daylight } from './daylight'
import { Effects } from './effects'
import { language, word } from './i18n'
import { Land, clock, lamps } from './land'
import { landmarks } from './landmarks'
import { Music, type TuneName } from './music'
import { People } from './people'
import { Region } from './region'
import { building, Interface, kept } from './ui'

const canvas = document.querySelector<HTMLCanvasElement>('#scene')!
const query = new URLSearchParams(location.search), still = matchMedia('(prefers-reduced-motion: reduce)').matches
document.querySelector('#loading')!.textContent = word('loading')

async function open() {
  const index: { id: string; name: string }[] = await (await fetch(`${import.meta.env.BASE_URL}cities/index.json`)).json()
  const phone = matchMedia('(max-width: 700px)').matches
  const city = await City.load(index.find(c => c.id === query.get('city'))?.id ?? index[0].id, phone ? 4096 : document.createElement('canvas').getContext('webgl2')?.getParameter(WebGL2RenderingContext.MAX_TEXTURE_SIZE)), { def } = city

  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
  renderer.setPixelRatio(Math.min(devicePixelRatio, phone ? 1.5 : 2))
  renderer.shadowMap.enabled = true
  renderer.localClippingEnabled = true // for buildings that rise, see `raise` in landmarks.ts
  renderer.shadowMap.type = T.PCFShadowMap
  renderer.shadowMap.autoUpdate = false
  const daylight = new Daylight(), { air, sun, sunward } = daylight, scene = new T.Scene()
  scene.background = air
  scene.fog = Object.assign(new T.Fog(air, 5000, 34000), { color: air })
  sun.castShadow = true
  sun.shadow.mapSize.setScalar(phone ? 2048 : 4096)
  scene.add(daylight.hemisphere, sun, sun.target)

  const camera = new T.PerspectiveCamera(38, 1, 10, 90000), controls = new MapControls(camera, canvas)
  Object.assign(controls, { enableDamping: !still, dampingFactor: .09, minDistance: 180, maxDistance: 15000, maxPolarAngle: 1.45, zoomToCursor: true })

  const land = new Land(city), forest = trees(city), homes = houses(city), crowd = [homes, forest], marks = landmarks(city), effects = new Effects(city, marks.placed), people = new People(city, marks.placed)
  scene.add(land.group, marks.group, effects.group, people.group, ...crowd.map(c => c.group))

  /** The regional map on screen, or null in the city. Each is loaded when it is first needed. */
  let region: Region | null = null, entering = 0
  const regions = new Map<string, Promise<Region>>(), veil = document.querySelector<HTMLElement>('#veil')!
  const load = (id: string) => { if (!regions.has(id)) regions.set(id, Region.load(def.id, id).catch(e => { regions.delete(id); throw e })); return regions.get(id)! }
  let year = NaN, dirty = true, shade = true, aside = 0
  let held = false
  const shotAt = new T.Vector3()
  const lit = { x: 0, z: 0, reach: 0, time: 0 }
  /** A journey of the camera, and with an event also through the years. `done` counts from 0 to 1. */
  let flight: { done: number; time: number; from: number[]; to: number[]; circle?: boolean } | null = null
  /** The event on show happened at night. */
  let dark = false
  let feast: [number, number, number] | undefined
  let journey: { done: number; time: number; from: number; to: number; lapse?: [number, number]; tune?: TuneName; days?: number; builds?: boolean; then: () => void } | null = null

  /** The address of a city in the year on screen. */
  const address = (id: string) => {
    const to = new URLSearchParams({ city: id, year: String(Math.floor(year * 100 + 1e-6) / 100) })
    if (query.has('lang')) to.set('lang', language())
    return `${location.pathname}?${to}`
  }
  /** The year is kept in the address, so that another city, a reload and the way back all open in it. */
  let noted = 0
  const note = () => { noted ||= window.setTimeout(() => { noted = 0; history.replaceState(null, '', address(def.id)) }, 400) }
  let opened = false

  const setYear = (value: number) => {
    value = Math.min(def.span[1], Math.max(def.span[0], value))
    if (value === year) return
    year = clock.value = value
    if (city.setYear(value)) land.update()
    for (const c of crowd) c.setYear(value)
    for (const p of marks.placed) if (p.object) { p.object.visible = value >= p.mark.from && value < (p.mark.to ?? Infinity); if (p.object.visible) p.live?.(value) }
    ui.setYear(value)
    if (opened) note()
    dirty = shade = true
  }

  // A view is [lon, lat, distance, bearing the camera looks, degrees above the horizon], in the city or on the regional map.
  const flat = (at: number[]) => region ? region.flat(at) : city.flat(at), ground = (x: number, z: number) => region ? region.ground(x, z) : city.ground(x, z)
  const pose = () => {
    const o = camera.position.clone().sub(controls.target), d = o.length()
    return [controls.target.x, controls.target.z, d, Math.atan2(-o.x, o.z) * 180 / Math.PI, Math.asin(o.y / d) * 180 / Math.PI]
  }
  const take = ([x, z, d, bearing, pitch]: number[]) => {
    const b = bearing * Math.PI / 180, p = pitch * Math.PI / 180
    controls.target.set(x, Math.max(0, ground(x, z)), z)
    camera.position.set(x - Math.sin(b) * Math.cos(p) * d, controls.target.y + Math.sin(p) * d, z + Math.cos(b) * Math.cos(p) * d)
    controls.update()
    dirty = true
  }
  const fly = (view: number[], now = false, time = 3) => {
    const [x, z] = flat(view), narrow = Math.max(1, 1.25 / camera.aspect), to = [x, z, view[2] * narrow * (region ? 10 : 1), view[3], view[4]]
    if (now || still) { flight = null; return take(to) }
    const from = pose()
    from[3] = to[3] + ((from[3] - to[3] + 540) % 360 - 180)
    flight = { done: 0, time, from, to }
  }
  const home = [...def.home.at, def.home.distance, def.home.bearing, def.home.pitch]

  /** Crosses between the city and a regional map behind a veil, starting a little above `view`. */
  const enter = async (id: string | undefined, view: number[], then: () => void, now = false) => {
    const turn = ++entering
    if ((region?.def.id) === id) return then()
    flight = journey = null
    const next = id ? load(id) : null
    if (!now) { veil.classList.add('shut'); await new Promise(r => setTimeout(r, still ? 0 : 420)) }
    let found: Region | null = null
    try { found = await next } catch (e) { console.error(e) }
    if (turn !== entering) return
    if (id && !found) { veil.classList.remove('shut'); return then() }
    region = found
    Object.assign(controls, region ? { minDistance: 120, maxDistance: 32000 } : { minDistance: 180, maxDistance: 15000 })
    ui.enter(region)
    fly([view[0], view[1], view[2] * (now ? 1 : 1.5), view[3], view[4]], true)
    dirty = shade = true
    veil.classList.remove('shut')
    then()
  }

  const music = new Music(kept('music', true))
  const ui = new Interface(city, marks.placed, {
    year: value => { journey = null; dark = false; music.stop(); setYear(value) },
    music: on => { music.on = on; if (!on) music.hush() },
    travel: (event, then, on) => {
      // Longer over a century than over a decade, but nobody should have to wait for the camera.
      const { since, timelapse, year: to } = event, time = Math.min(3.5, 2 + Math.abs(to - year) / 60)
      held = false
      dark = !!event.night; feast = event.lamps
      music.stop()
      if (event.timelapse?.tune) music.prepare(event.timelapse.tune)
      /** The years of building, from the first or from where they were stopped. */
      const build = (from: number) => {
        const seconds = building(event) * (to - from) / (to - since!)
        journey = { done: 0, time: seconds, from, to, builds: true, lapse: timelapse && [since!, to], tune: timelapse?.tune, days: timelapse && Math.max(1, Math.round(timelapse.seconds / 9)), then }
        // Someone who has taken hold of the camera on the way keeps it.
        if (!timelapse || held) return
        fly(event.view, false, seconds)
        if (!flight) return
        // Always round the same way.
        const turn = ((flight.to[3] - flight.from[3]) % 360 + 360) % 360
        if (turn < 200) flight.from[3] = flight.to[3] - turn
        flight.circle = true
      }
      void enter(event.region, event.view, () => {
        if (on && since !== undefined && year > since && year < to && !still) return build(year)
        // A time-lapse is met from the side where the camera starts to circle.
        fly(timelapse && !still ? [event.view[0], event.view[1], ...timelapse.from] : event.view, false, time)
        if (still) { journey = null; setYear(to); then() }
        else if (since === undefined) journey = { done: 0, time, from: year, to, then }
        // The work begins while the camera is still coming down, except where the camera then circles.
        else journey = { done: 0, time: timelapse ? time : time * .5, from: year, to: since, then: () => build(since) }
      })
    },
    home: () => fly(region ? region.home : home),
    region: id => { const view = id ? null : home; if (view) void enter(undefined, view, () => fly(view)); else void load(id!).then(r => enter(id, r.home, () => fly(r.home))).catch(console.error) },
    city: id => { clearTimeout(noted); noted = 0; history.replaceState(null, '', address(def.id)); location.assign(address(id)) },
    north: () => { const p = pose(), g = def.grid, at = region ? region.round(p) : [p[0] / g.kx + g.lon0, g.lat0 - p[1] / g.kz]; fly([...at, p[2] / (region ? 10 : 1) / Math.max(1, 1.25 / camera.aspect), 0, p[4]]) },
    stop: () => { if (flight?.circle) flight = null; journey = null; music.stop(); entering++; veil.classList.remove('shut') },
  }, index)

  const size = () => {
    renderer.setSize(innerWidth, innerHeight, false)
    camera.aspect = innerWidth / innerHeight
    effects.size(camera, renderer.domElement.height)
    aside = NaN
    dirty = true
  }
  addEventListener('resize', size)
  addEventListener('labels', () => { dirty = true })
  controls.addEventListener('change', () => { dirty = true })
  controls.addEventListener('start', () => { flight = null; held = true })
  size()

  /** Shadows lie still on the ground, so they are drawn again only for another year or when the view leaves the part they cover. */
  const light = (now: number) => {
    const { target } = controls, d = camera.position.distanceTo(target), wanted = Math.min(8200, Math.max(500, d * 1.25))
    const covered = Math.hypot(target.x - lit.x, target.z - lit.z) < lit.reach * .15 && wanted < lit.reach * 1.02 && wanted > lit.reach * .6
    if (covered && !shade) return
    // While something moves, no more than eight times a second; the frame after it stops catches up.
    if (now - lit.time < (journey?.lapse ? 90 : ui.running ? 450 : 120)) { shade = true; return }
    shade = false
    const reach = wanted * 1.12, pixel = reach * 2 / sun.shadow.mapSize.x * 8
    Object.assign(lit, { x: target.x, z: target.z, reach, time: now })
    sun.target.position.set(Math.round(target.x / pixel) * pixel, 0, Math.round(target.z / pixel) * pixel)
    sun.position.copy(sun.target.position).addScaledVector(sunward, 9000)
    Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 100, far: 19000 })
    sun.shadow.camera.updateProjectionMatrix()
    sun.shadow.normalBias = reach / 1100
    sun.shadow.bias = -.0005
    renderer.shadowMap.needsUpdate = true
  }

  // Without a year in the address, a city opens where its story begins.
  setYear(Number(query.get('year')) || def.span[0])
  const asked = query.get('view')?.split(',').map(Number)
  // Of two events in one year, the one nearest to the time asked for.
  const event = def.events.filter(e => Math.floor(e.year) === Math.floor(year)).sort((a, b) => Math.abs(a.year - year) - Math.abs(b.year - year))[0]
  if (event) setYear(event.year)
  if (asked?.length === 5 && asked.every(Number.isFinite)) fly(asked, true)
  else if (event?.region) await enter(event.region, event.view, () => {}, true)
  else fly(event ? event.view : home, true)
  if (event) { dark = !!event.night; feast = event.lamps; ui.show(event) }

  opened = true
  let before = performance.now()
  lit.time = -1e3
  const frame = (now: number) => {
    const passed = Math.min(1.5, Math.max(0, now - before) / 1000), step = Math.min(.1, passed)
    // A time-lapse keeps to the clock however slowly pictures come, because its music does.
    const pace = journey?.lapse ? passed : step
    before = now
    if (flight) {
      const t = flight.done = Math.min(1, flight.done + (flight.circle ? pace : step) * ui.speed / flight.time), e = t * t * (3 - 2 * t), { from, to } = flight
      take(from.map((v, i) => i === 2 ? v * (to[i] / v) ** e : v + (to[i] - v) * e))
      if (t === 1) flight = null
    }
    const on = ui.tick(passed)
    if (on) { dark = false; setYear(year + on); if (year >= def.span[1]) ui.stop() }
    if (journey) {
      const j = journey, t = j.done = Math.min(1, j.done + pace * ui.speed / j.time)
      setYear(t === 1 ? j.to : j.from + (j.to - j.from) * (j.lapse ? t : t * t * (3 - 2 * t)))
      if (j.tune && j.lapse) music.play(j.tune, (1 - t) * j.time / ui.speed)
      if (t === 1) { journey = null; if (j.tune) music.stop(true); j.then() }
    }
    // Silence before and during a time-lapse that has music of its own.
    // An event has its music only in its own year, and not while the years run past it.
    const own = !!ui.current && !ui.running && Math.floor(year + .001) === Math.floor(ui.current.year + .001)
    music.tick(ui.current, own, !journey, !!journey && !!ui.current?.timelapse?.tune)
    if (region) { if (region.update(step, year, camera.position.distanceTo(controls.target), still)) dirty = true }
    else {
      if (effects.update(step, year, still)) dirty = true
      for (const { at, since } of effects.fired) {
        const seen = shotAt.copy(at).project(camera), far = camera.position.distanceTo(at)
        // Louder at first, then behind the reading.
        music.cannon(Math.min(1, 700 / far) * (since < 10 ? 1 : .35), seen.z < 1 ? seen.x * .7 : 0)
      }
      if (people.update(step, year, still, journey?.builds ? undefined : journey?.to)) dirty = true
    }
    if (daylight.update(step, journey?.lapse && !region ? (year - journey.lapse[0]) / (journey.lapse[1] - journey.lapse[0]) : null, journey?.days, dark && !region)) {
      dirty = shade = true
      if (feast) lamps.value.set(...city.flat([feast[0], feast[1]]), feast[2], daylight.night)
      else lamps.value.w = 0
      for (const p of marks.placed) { const s = p.object && assembled.get(p.object); if (s && p.object!.visible) { s.lamps.value = daylight.night; if (journey?.lapse) lamps.value.set(p.object!.position.x, p.object!.position.z, p.mark.size![0] * (p.mark.exaggerate ?? 1) * .95, daylight.night) } }
    }
    // Keep the subject clear of the card.
    const wish = ui.covered / 2
    if (aside !== wish) {
      aside = Number.isNaN(aside) || Math.abs(wish - aside) < 1 ? wish : aside + (wish - aside) * Math.min(1, step * 5)
      camera.setViewOffset(innerWidth, innerHeight, -aside, 0, innerWidth, innerHeight)
      dirty = true
    }
    controls.update(step)
    // Do not go under the hills.
    const floor = Math.max(0, ground(camera.position.x, camera.position.z)) + 25
    if (camera.position.y < floor) { camera.position.y = floor; dirty = true }
    if (region && (dirty || shade)) {
      renderer.render(region.scene, camera)
      ui.place(camera, year)
      dirty = shade = false
    } else if (dirty || shade) {
      land.look(camera.position)
      forest.thin(camera.position, 3000, .22)
      homes.thin(camera.position, 7000, .4)
      light(now)
      renderer.render(scene, camera)
      ui.place(camera, year)
      dirty = false
    }
    requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)
  document.querySelector('#loading')!.remove()
  document.documentElement.dataset.ready = 'true'
  // Ready before the story gets there.
  setTimeout(() => { for (const r of def.regions ?? []) load(r.id).catch(() => {}) }, 4000)
  if (import.meta.env.DEV) Object.assign(window, { atlas: { city, renderer, scene, camera, setYear, fly, pose, year: () => year, music } })
}

open().catch(error => {
  console.error(error)
  document.querySelector('#loading')!.textContent = `${word('failed')} (${error.message}).`
})
