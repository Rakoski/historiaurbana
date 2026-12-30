import * as T from 'three'
import type { City, CityEvent, Landmark } from './city'
import { donation } from './donate'
import { language, languages, say, setLanguage, word, type Lang, type Word } from './i18n'
import type { Placed } from './landmarks'
import { credited } from './music'
import type { Region, Sign } from './region'

interface Actions {
  year(value: number): void
  music(on: boolean): void
  /** Goes to an event; `then` runs on arrival. */
  travel(event: CityEvent, then: () => void, on: boolean): void
  /** Shows a regional map, or the city again. */
  region(id?: string): void
  home(): void; north(): void; stop(): void
  /** Opens another city in the year on screen. */
  city(id: string): void
}
const $ = <E extends HTMLElement>(id: string) => document.getElementById(id) as E
const element = <K extends keyof HTMLElementTagNameMap>(tag: K, text = '', className = '') => Object.assign(document.createElement(tag), { textContent: text, className })

/** Seconds for the years that pass on arrival at an event: a little more for many years than for a few months. */
export const building = (e: CityEvent) => e.since === undefined ? 0 : e.timelapse?.seconds ?? 5 + Math.min(4, (e.year - e.since) * .6)
/** A choice of the visitor's that outlives the visit. */
export const kept = (name: string, usual: boolean) => { try { return (localStorage.getItem(name) ?? String(usual)) === 'true' } catch { return usual } }
const keep = (name: string, value: boolean) => { try { localStorage.setItem(name, String(value)) } catch { /* private window */ } }

const speeds = [.25, .5, 1, 2, 3, 4]
/** Years that pass in a second at normal speed. */
const pace = 1

export class Interface {
  playing = false
  private mode: 'story' | 'years' = 'story'
  private gear = 2
  /** Without events the years run on by themselves, with no cards and no stops. */
  private told = true
  /** Whether the events have their card. Without it they are still visited. */
  private cards = kept('card', true)
  /** `name` holds the text; `info` is the icon that opens the place's card, and `extra` the room it takes beside the text. */
  private readonly labels: { node: HTMLElement; name: HTMLElement; info?: HTMLButtonElement; extra: number; placed: Sign }[]
  private signs: { node: HTMLElement; name: HTMLElement; extra: number; placed: Sign }[] | null = null
  private region: Region | null = null
  private readonly slider = $<HTMLInputElement>('slider')
  private readonly ticks: HTMLButtonElement[]
  private shown: CityEvent | null = null
  private year = 0

  constructor(private readonly city: City, placed: Placed[], private readonly act: Actions, cities: { id: string; name: string }[]) {
    const { def } = city, [a, b] = def.span
    Object.assign(this.slider, { min: String(a), max: String(b) })
    this.slider.addEventListener('input', () => { this.stop(); this.hide(); act.year(Number(this.slider.value)) })
    this.ticks = def.events.map(event => {
      const tick = element('button')
      tick.style.left = `${(event.year - a) / (b - a) * 100}%`
      tick.onclick = () => this.go(event)
      $('ticks').append(tick)
      return tick
    })
    $('play').onclick = () => this.playing ? this.stop() : this.play()
    $('previous').onclick = () => this.step(-1)
    $('next').onclick = () => this.step(1)
    $('slower').onclick = () => this.shift(-1)
    $('faster').onclick = () => this.shift(1)
    for (const mode of ['story', 'years'] as const) $(mode).onclick = () => {
      if (mode === this.mode) return
      this.stop(); this.mode = mode
      if (mode === 'years') {
        // The years begin to run at once, over the city.
        this.play()
        if (this.region) this.act.region()
      } else {
        // The story takes up the event on screen, or the last one before this year.
        this.tell(true)
        this.go(this.shown ?? this.events.findLast(e => e.year <= this.year + .001) ?? this.events[0])
      }
    }
    const card = $<HTMLInputElement>('show-card'), menu = (open: boolean) => { document.body.classList.toggle('menu', open); $('menu').setAttribute('aria-expanded', String(open)) }
    card.checked = this.cards
    card.onchange = () => { keep('card', this.cards = card.checked); if (this.shown) $('card').hidden = !this.cards }
    // On a small screen the other buttons wait behind one.
    $('menu').onclick = () => menu(!document.body.classList.contains('menu'))
    $('more').addEventListener('click', e => { if (e.target instanceof HTMLButtonElement) menu(false) })
    $('scene').addEventListener('pointerdown', () => menu(false))
    // The card and the list stand on the controls, however high these are.
    new ResizeObserver(() => document.body.style.setProperty('--foot', `${$('time').offsetHeight}px`)).observe($('time'))
    const events = $<HTMLInputElement>('show-events'), music = $<HTMLInputElement>('music')
    events.onchange = () => { this.tell(events.checked) }
    music.checked = kept('music', true)
    music.onchange = () => { keep('music', music.checked); act.music(music.checked) }
    $('home').onclick = act.home
    $('region').hidden = !def.regions?.length
    $('region').onclick = () => { this.stop(); this.hide(); act.region(this.region ? undefined : def.regions![0].id) }
    $('north').onclick = act.north
    $('events-open').onclick = () => { $('events').hidden = !$('events').hidden; this.controls() }
    $('about-open').onclick = () => $<HTMLDialogElement>('about').showModal()
    $('donate-open').onclick = () => $<HTMLDialogElement>('donate').showModal()
    const other = $<HTMLSelectElement>('cities')
    other.hidden = cities.length < 2
    for (const { id, name } of cities) other.append(new Option(name, id, false, id === def.id))
    other.onchange = () => { this.stop(); act.city(other.value) }
    // Coming back with the browser's button may bring the page as it was left.
    addEventListener('pageshow', () => { other.value = def.id })
    const choose = $<HTMLSelectElement>('language')
    for (const [code, name] of Object.entries(languages)) choose.append(new Option(name, code, false, code === language()))
    choose.onchange = () => { setLanguage(choose.value as Lang); this.translate() }
    addEventListener('keydown', e => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement || document.querySelector('dialog[open]')) return
      if (e.key === '[' && this.told) this.step(-1)
      if (e.key === ']' && this.told) this.step(1)
      if (e.key === '-') this.shift(-1)
      if (e.key === '+' || e.key === '=') this.shift(1)
    })
    this.labels = placed.filter(p => !p.mark.quiet).map(p => {
      const node = element('span'), name = element('b')
      node.append(name)
      let info: HTMLButtonElement | undefined
      if (p.mark.info) {
        info = element('button', 'i', 'info')
        info.onclick = () => this.explain(p.mark)
        node.append(info)
      }
      $('labels').append(node)
      return { node, name, info, extra: info ? 22 : 0, placed: p }
    })
    this.translate()
    if (!kept('events', true)) this.tell(false)
  }

  /** Changes to the names of a regional map, or back to those of the city. */
  enter(region: Region | null) {
    for (const { node } of this.signs ?? []) node.remove()
    for (const { node } of this.labels) node.style.display = 'none'
    this.region = region
    document.body.classList.toggle('away', !!region)
    this.signs = region && region.signs.map(placed => { const node = element('span', say(placed.mark.name), placed.major ? 'major' : ''); $('labels').append(node); return { node, name: node, extra: 0, placed } })
    this.translate()
  }

  private tell(on: boolean) {
    if (on === this.told) return
    this.told = on
    keep('events', on)
    if (!on) {
      // The city itself is the subject now, so leave the place of the last event.
      const running = this.playing, near = !!this.shown || !!this.region
      this.stop(); this.hide(); this.mode = 'years'
      if (running) this.play()
      if (this.region) this.act.region(); else if (near) this.act.home()
    }
    this.controls()
  }

  /** The years run on by themselves. */
  get running() { return this.playing && this.mode === 'years' }
  get speed() { return speeds[this.gear] }
  private get events() { return this.city.def.events }

  /** Writes every text again, for the first time or in another language. */
  private translate() {
    const { def } = this.city
    document.documentElement.lang = language() === 'pt' ? 'pt-BR' : language()
    document.title = `${say(def.name)} ${word('through')}`
    for (const node of document.querySelectorAll<HTMLElement>('[data-say]')) node.textContent = word(node.dataset.say as Word)
    for (const node of document.querySelectorAll<HTMLElement>('[data-name]')) { const name = word(node.dataset.name as Word); node.setAttribute('aria-label', name); if (node.tagName === 'BUTTON') node.title = name }
    this.events.forEach((event, i) => { this.ticks[i].title = `${Math.floor(event.year)}: ${say(event.title)}`; this.ticks[i].setAttribute('aria-label', this.ticks[i].title) })
    $('city').textContent = say(this.region?.def.name ?? def.name)
    $('region').textContent = word(this.region ? 'city' : 'region')
    $('home').textContent = word(this.region ? 'whole' : 'home')
    for (const { name, placed: { mark } } of [...this.labels, ...this.signs ?? []]) name.textContent = say(mark.name)
    for (const { info, placed: { mark } } of this.labels) if (info) { info.setAttribute('aria-label', `${say(mark.name)}. ${word('info')}`); info.title = word('info') }
    $('events').replaceChildren(...this.events.map(event => {
      const item = element('li'), button = element('button')
      button.append(element('b', String(Math.floor(event.year))), element('span', say(event.title)))
      button.onclick = () => { if (innerWidth < 700) $('events').hidden = true; this.go(event) }
      item.append(button)
      return item
    }))
    this.about()
    donation()
    this.controls()
    if (this.shown) this.show(this.shown)
    dispatchEvent(new Event('labels'))
  }

  private controls() {
    $('play').textContent = word(this.playing ? 'pause' : 'play')
    $('speed').textContent = `${this.speed.toLocaleString(language() === 'pt' ? 'pt-BR' : 'en')}×`
    $<HTMLButtonElement>('slower').disabled = this.gear === 0
    $<HTMLButtonElement>('faster').disabled = this.gear === speeds.length - 1
    for (const mode of ['story', 'years']) $(mode).setAttribute('aria-pressed', String(this.mode === mode))
    $<HTMLInputElement>('show-events').checked = this.told
    $('ticks').hidden = !this.told
    $<HTMLInputElement>('show-card').disabled = !this.told
    for (const id of ['previous', 'next']) $<HTMLButtonElement>(id).disabled = !this.told
    $('events-open').setAttribute('aria-expanded', String(!$('events').hidden))
  }
  private shift(way: number) { this.gear = Math.min(speeds.length - 1, Math.max(0, this.gear + way)); this.controls() }

  private play() {
    this.act.stop()
    this.playing = true
    this.controls()
    if (this.mode === 'years') { if (this.year >= this.city.def.span[1]) this.act.year(this.city.def.span[0]); return }
    // Finish the way to the event on screen, or go to the next one; from the end, begin again.
    const { shown } = this
    if (shown && Math.abs(shown.year - this.year) >= .01) return this.visit(shown, true)
    const next = (shown ? this.events[this.events.indexOf(shown) + 1] : this.events.find(e => e.year >= this.year - .05)) ?? this.events[0]
    if (next) this.visit(next); else this.stop()
  }
  stop() {
    this.playing = false
    this.controls()
    this.act.stop()
  }

  /** The story halts on arrival and stays until the visitor moves on. With `on`, a building that was stopped half-way goes on from there. */
  private visit(event: CityEvent, on = false) {
    this.show(event)
    this.act.travel(event, () => { if (this.shown === event) { this.playing = false; this.controls() } }, on)
  }
  private go(event: CityEvent) {
    this.tell(true)
    if (this.mode === 'story') { this.playing = true; this.controls() } else this.stop()
    this.visit(event)
  }
  private step(way: number) {
    const now = this.shown?.year ?? this.year
    const next = way > 0 ? this.events.find(e => e.year > now + .001) : this.events.findLast(e => e.year < now - .001)
    if (next) this.go(next)
  }

  /** Called for every frame; returns the years to move on. */
  tick(seconds: number) {
    return this.running ? seconds * pace * this.speed : 0
  }

  /** The event on the card, if there is one. */
  get current() { return this.shown }
  hide() { this.shown = null; $('card').hidden = true; this.mark() }
  show(event: CityEvent) {
    if (!this.told) return
    this.shown = event
    const card = $('card'), close = element('button', '×', 'close')
    close.setAttribute('aria-label', word('close'))
    close.onclick = () => { this.stop(); this.hide() }
    const when = element('p', String(Math.floor(event.year)), 'when')
    when.append(element('span', `${this.events.indexOf(event) + 1} ${word('of')} ${this.events.length}`))
    card.replaceChildren(close, when, element('h2', say(event.title)), element('p', say(event.text)))
    if (event.review) card.append(element('p', say(event.review), 'review'))
    if (event.sources.length) {
      const list = element('ul', '', 'sources')
      for (const { title, url, primary } of event.sources) {
        const item = element('li')
        item.append(Object.assign(element('a', title), { href: url, target: '_blank', rel: 'noopener' }), primary ? ` (${word('primary')})` : '')
        list.append(item)
      }
      card.append(element('p', word('sources'), 'review'), list)
    }
    card.scrollTop = 0
    card.hidden = !this.cards
    this.mark()
  }
  private mark() {
    const i = this.shown ? this.events.indexOf(this.shown) : -1
    this.ticks.forEach((t, k) => t.classList.toggle('now', k === i))
    ;[...$('events').children].forEach((item, k) => {
      if (k === i) { item.firstElementChild!.setAttribute('aria-current', 'true'); if (!$('events').hidden) item.scrollIntoView({ block: 'nearest' }) }
      else item.firstElementChild!.removeAttribute('aria-current')
    })
  }

  setYear(value: number) {
    this.year = value
    $('year').textContent = String(Math.floor(value + .001))
    this.slider.value = String(value)
    if (!this.playing || this.mode === 'story' || !this.told) return
    // While the years run, the last event stays on screen for a while.
    const event = this.events.findLast(e => e.year <= value + 1e-6 && value - e.year < 14)
    if (event && event !== this.shown) this.show(event)
    if (!event && this.shown) this.hide()
  }

  /** Room the card takes from the left of the picture, so that the subject can be moved clear of it. */
  get covered() { return !$('card').hidden && innerWidth > 900 ? $('card').offsetWidth + 20 : 0 }

  /** Says what a named place is, in the card, in place of an event. Playing stops, as it does for the card's own close button. */
  explain(mark: Landmark) {
    if (this.playing) this.stop()
    this.shown = null
    const card = $('card'), close = element('button', '×', 'close'), { from, to } = mark
    close.setAttribute('aria-label', word('close'))
    close.onclick = () => this.hide()
    const years = to === undefined ? `${word('since')} ${Math.floor(from)}` : `${Math.floor(from)}–${Math.floor(to)}`
    card.replaceChildren(close, element('p', years, 'when'), element('h2', say(mark.name)), element('p', say(mark.info!)))
    if (mark.certainty) card.append(element('p', say(mark.certainty), 'review'))
    card.hidden = false
    this.mark()
  }

  /** Writes the names, nearest first, and leaves out those that would cover another. */
  place(camera: T.PerspectiveCamera, year: number) {
    const taken: [number, number, number, number][] = [], v = new T.Vector3()
    // On a regional map the greater places come first, whatever their distance.
    const list = [...this.signs ?? this.labels].map(l => ({ ...l, distance: camera.position.distanceTo(l.placed.top) })).sort((a, b) => Number(!!b.placed.major) - Number(!!a.placed.major) || a.distance - b.distance)
    for (const { node, name, extra, placed: { mark, top }, distance } of list) {
      v.copy(top).project(camera)
      const x = (v.x + 1) / 2 * innerWidth, y = (1 - v.y) / 2 * innerHeight, w = name.textContent!.length * 3.9 + 8 + extra
      const seen = year >= mark.from && year < (mark.to ?? Infinity) && v.z < 1 && (this.signs || distance < 14000) && x > 0 && x < innerWidth && y > 60 && y < innerHeight - 90 &&
        !taken.some(t => Math.abs(t[0] - x) < t[2] + w && Math.abs(t[1] - y) < 20)
      node.style.display = seen ? '' : 'none'
      if (seen) { taken.push([x, y, w, 20]); node.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-100%)` }
    }
  }

  private about() {
    const dialog = $<HTMLDialogElement>('about'), { counts, credits } = this.city.def, table = element('dl'), heard = element('ul', '', 'sources'), close = element('button', word('close'))
    close.onclick = () => dialog.close()
    for (const key of ['mapped', 'interpreted', 'invented', 'simplified'] as const) table.append(element('dt', word(key)), element('dd', word(`${key}Text`, { ...counts })))
    for (const { title, by, licence, terms, url } of credited) {
      const item = element('li'), link = (text: string, href: string) => Object.assign(element('a', text), { href, target: '_blank', rel: 'noopener' })
      item.append(link(say(title), url), `. ${by}. `, terms ? link(licence, terms) : licence)
      heard.append(item)
    }
    dialog.replaceChildren(element('h2', word('about')), table, element('p', say(credits), 'credits'), element('p', word('heard'), 'credits'), heard, close)
  }
}
