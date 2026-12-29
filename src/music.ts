// The sound of the site: files only, all made by scripts/snes.py in the manner of a 16-bit game and listed in `recordings`. "Brejeiro" plays in the background, others in
// place of it at some of the events (`music` in cities/<id>/events.json), during a time-lapse (`timelapse.tune`) or in a fight (`sound`).

import type { CityEvent } from './city'
import type { Text } from './i18n'

export interface Recording { title: Text; by: string; licence: string; terms?: string; url: string }
const free = 'https://creativecommons.org/publicdomain/zero/1.0/'
/** Files in public/sound, each <name>.mp3. */
export const recordings = {
  brejeiro: { title: 'Ernesto Nazareth, “Brejeiro” (1893)', by: 'Arranged for this site in the manner of a 16-bit game', licence: 'public domain', url: 'https://ernestonazareth150anos.com.br/works/view/31' },
  turcs: { title: 'Jean-Baptiste Lully, “Marche pour la cérémonie des Turcs” (1670)', by: 'Played from its notes in the manner of a 16-bit game, drums added; edition by Nicolas Sceaux, Mutopia Project', licence: 'CC BY 2.5', terms: 'https://creativecommons.org/licenses/by/2.5/', url: 'https://www.mutopiaproject.org/ftp/LullyJB/LWV43/lwv43/' },
  corte: { title: 'George Frideric Handel, “La Réjouissance” (1749)', by: 'Played from its notes in the manner of a 16-bit game, drums added; edition by Cyprien Lecourt, Mutopia Project', licence: 'public domain', url: 'https://www.mutopiaproject.org/ftp/HandelGF/BWV351/LaRej/' },
  imperial: { title: 'Gustav Holst, “Mars” (1914–16)', by: 'London Symphony Orchestra, Gustav Holst, Columbia, 1926, sent through the sound of a 16-bit game', licence: 'public domain', url: 'https://archive.org/details/1926-the-planets-holst-conducting-uk-columbia-13-sides-electric' },
  cristo: { title: '“Großer Gott, wir loben dich” (1774)', by: 'Played from its notes in the manner of a 16-bit game; Open Hymnal Project', licence: 'public domain', url: 'https://openhymnal.org/' },
} satisfies Record<string, Recording>

/** The sounds of the fights: the recordings that the 16-bit blows and shots were made from. */
const noises: Recording[] = [
  { title: { en: 'Muskets', pt: 'Mosquetes' }, by: 'craigsmith', licence: 'CC0', terms: free, url: 'https://freesound.org/s/675624/' },
  { title: { en: 'Swords', pt: 'Espadas' }, by: 'Fenodyrie', licence: 'CC0', terms: free, url: 'https://freesound.org/s/568790/' },
  { title: { en: 'Charge', pt: 'Investida' }, by: 'florianreichelt', licence: 'CC0', terms: free, url: 'https://freesound.org/s/563011/' },
  { title: { en: 'Cannon', pt: 'Canhões' }, by: 'Thimras', licence: 'CC0', terms: free, url: 'https://opengameart.org/content/battle-at-sea' },
]

/** Everything heard, for the page about the site. */
export const credited: Recording[] = [...Object.values(recordings), ...noises]

/** What an event or a time-lapse can ask for. The Maracanã has no file here, only one's own. */
export type TuneName = keyof typeof recordings | 'maracana'
/** How a fight sounds. */
export type Fight = 'swords' | 'muskets' | 'guns'

/** Sound files of one's own in local/music, named after a tune: maracana-music.mp3, brejeiro-music.ogg. One takes the place of the file of the site. The folder is not part of the repository. */
const own = Object.fromEntries(Object.entries(import.meta.glob<string>('/local/music/*-music.{mp3,ogg,m4a,wav,flac}', { eager: true, query: '?url', import: 'default' })).map(([path, url]) => [path.split('/').pop()!.split('-music.')[0], url]))
const file = (name: string) => `${import.meta.env.BASE_URL}sound/${name}.mp3`
const address = (name: TuneName): string | undefined => own[name] ?? (name in recordings ? file(name) : undefined)

/** How loud each plays; the background stays behind. */
const loudness = (name: TuneName) => name === 'brejeiro' ? .34 : .75
/** Short sounds of a fight: [file, second it begins, loudness]. */
const fights: Record<Fight, [string, number, number][]> = {
  swords: [['cry', 0, .8], ['swords', 1, .8], ['cry', 5.2, .4]],
  muskets: [['volley', 0, .9], ['muskets', 1.6, .7], ['cry', 2.4, .5], ['swords', 4.6, .4]],
  guns: [['cannon1', 0, .8], ['cannon2', 1.5, .6], ['cannon1', 2.7, .9], ['cannon2', 4.4, .8], ['cannon1', 6, .5], ['cannon2', 7.6, .4]],
}

export class Music {
  private ctx: AudioContext | null = null
  /** Short sounds and those of time-lapses, decoded. One that fails is tried again the next time. */
  private readonly read = new Map<string, AudioBuffer | 'coming' | 'failed'>()
  /** Their bytes, fetched along with the page, so that they still play when the server has gone in the meantime. */
  private readonly bytes = new Map<string, Promise<ArrayBuffer>>()

  /** Longer pieces play from their file, which keeps its place while another is on. */
  private readonly pieces = new Map<TuneName, HTMLAudioElement>()
  private cue: CityEvent | null = null
  private theme: TuneName | null = null
  /** The piece that the event on show asks for in its year. */
  private asked: TuneName | null = null
  /** How loud each piece is now. Phones of Apple do not let a page set the volume of a player, nor read it back, so it is kept here and goes through a gain. */
  private readonly levels = new Map<TuneName, number>()
  private readonly gains = new Map<TuneName, GainNode>()
  private readonly settable = (() => { const p = new Audio(); p.volume = .5; return p.volume === .5 })()
  /** The time before which the background stays silent, and that of the last picture, in seconds. */
  private calm = 0
  private last = 0

  private heard = false
  private clip: { source: AudioBufferSourceNode; gain: GainNode } | null = null
  private fight: { event: CityEvent; out: GainNode | null; until: number } | null = null
  private shot = 0

  constructor(public on: boolean) {
    for (const name of ['maracana', 'cristo'] as const) { const url = address(name); if (on && url) this.load(url).catch(() => {}) }
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) { this.stop(); this.endFight(); for (const p of this.pieces.values()) p.pause(); void this.ctx?.suspend() } else if (this.on) void this.ctx?.resume()
    })
  }

  /** Browsers let a page sound only after a click or a key. */
  private get awake() { return this.on && !document.hidden && (navigator.userActivation?.hasBeenActive ?? true) }
  private wake() {
    if (!this.awake) return null
    this.ctx ??= new AudioContext()
    if (this.ctx.state !== 'running') void this.ctx.resume()
    return this.ctx.state === 'running' ? this.ctx : null
  }

  /** What sounds now, for checks. */
  get playing() { return this.clip ? 'clip' : [...this.pieces].find(([name, p]) => !p.paused && (this.levels.get(name) ?? 0) > .02)?.[0] ?? null }
  get fighting() { return !!this.fight?.out }

  /** Called for every picture: the event on show, whether this is its own year, whether one has got there, and whether a time-lapse wants the sound for itself. */
  tick(event: CityEvent | null, own: boolean, there: boolean, quiet: boolean) {
    const now = performance.now() / 1000, passed = Math.min(.25, now - this.last)
    this.last = now
    if (event !== this.cue) {
      this.cue = event
      this.endFight()
      if (event?.sound) for (const [name] of fights[event.sound]) this.fetch(file(name))
    }
    const next = own && event?.music || null
    // Two events in a row can share a piece; it then goes on.
    if (next !== this.asked) { this.asked = this.theme = next; if (next) { const p = this.piece(next); if (p) p.currentTime = 0 } }
    if (event?.sound && there && !quiet && this.fight?.event !== event) this.begin(event, now)
    if (this.theme) { const p = this.piece(this.theme); if (!p || p.ended || p.error) { this.theme = null; this.calm = now + 1 } }
    if (quiet || this.clip) this.calm = now + 2
    const wanted = !this.awake || quiet || this.clip ? null : this.theme ?? (now > this.calm ? 'brejeiro' : null)
    if (wanted) this.piece(wanted)
    for (const [name, p] of this.pieces) {
      // Under a fight the music steps back.
      const to = name === wanted ? loudness(name) * (this.fight && now < this.fight.until ? .3 : 1) : 0
      if (to && p.paused) { if (!this.level(name, p, 0)) continue; p.play().catch(() => {}) }
      if (p.paused) continue
      const old = this.levels.get(name) ?? 0, level = Math.min(1, Math.max(0, old + Math.min(passed * .9, Math.max(-passed * 2.7, to - old))))
      this.level(name, p, level)
      if (!to && (level === 0 || !this.on)) p.pause()
    }
  }
  /** Sets how loud a piece is; false while the page may not sound yet. */
  private level(name: TuneName, p: HTMLAudioElement, level: number) {
    this.levels.set(name, level)
    if (this.settable) { p.volume = level; return true }
    let gain = this.gains.get(name)
    if (!gain) {
      const ctx = this.wake()
      if (!ctx) return false
      gain = ctx.createGain(); gain.connect(ctx.destination)
      ctx.createMediaElementSource(p).connect(gain)
      this.gains.set(name, gain)
    }
    gain.gain.value = level
    return true
  }
  private piece(name: TuneName) {
    const old = this.pieces.get(name), url = address(name)
    if (old || !url) return old
    const p = new Audio(url)
    p.preload = 'auto'; p.loop = name === 'brejeiro'
    this.pieces.set(name, p)
    return p
  }

  /** The clash itself, once, when one gets there. */
  private begin(event: CityEvent, now: number) {
    const ctx = this.wake(), parts = fights[event.sound!]
    const sounds = parts.map(([name]) => this.read.get(file(name)))
    if (!ctx || sounds.some(s => !s || s === 'coming')) { for (const [name] of parts) this.fetch(file(name)); return }
    const out = ctx.createGain(), at = ctx.currentTime + .05, long = 9
    out.connect(ctx.destination)
    out.gain.setValueAtTime(1, at + long - 3); out.gain.linearRampToValueAtTime(0, at + long)
    parts.forEach(([, from, loud], i) => { const s = sounds[i]; if (s instanceof AudioBuffer) this.short(ctx, s, at + from, loud, 0, out, 1, at + long) })
    this.fight = { event, out, until: now + long - 2 }
  }
  private short(ctx: AudioContext, sound: AudioBuffer, at: number, loud: number, side: number, out: AudioNode, rate = 1, end = Infinity) {
    const s = ctx.createBufferSource(), g = ctx.createGain(), p = ctx.createStereoPanner()
    s.buffer = sound; s.playbackRate.value = rate; g.gain.value = loud; p.pan.value = side
    s.connect(g).connect(p).connect(out); s.start(at); if (end < Infinity) s.stop(end)
  }
  private endFight() {
    if (this.fight?.out && this.ctx) { const { gain } = this.fight.out, now = this.ctx.currentTime; gain.cancelScheduledValues(now); gain.setTargetAtTime(0, now, .12) }
    this.fight = null
  }
  /** A gun that is seen to fire: how near it is, from 0 to 1, and where from left to right. */
  cannon(near: number, side: number) {
    const url = file(Math.random() < .5 ? 'cannon1' : 'cannon2'), sound = this.read.get(url), ctx = this.wake()
    if (!sound || sound === 'failed') this.fetch(url)
    // Of many shots at once only some are heard.
    if (!ctx || !(sound instanceof AudioBuffer) || ctx.currentTime < this.shot) return
    this.shot = ctx.currentTime + .3 + Math.random() * .5
    this.short(ctx, sound, ctx.currentTime, .65 * near, Math.max(-.8, Math.min(.8, side)), ctx.destination, .82 + Math.random() * .3)
  }

  /** Wakes the sound up and reads a file on the way to a time-lapse, so that both begin together. */
  prepare(name: TuneName) { this.wake(); const url = address(name); if (url) this.fetch(url) }
  /** Called for every picture of a time-lapse; `left` is how many seconds it still takes. */
  play(name: TuneName, left: number) {
    const url = address(name), ctx = this.wake()
    if (!url || !ctx || this.clip) return
    const sound = this.read.get(url)
    if (!sound) this.fetch(url)
    // Again and again while the building lasts, but not when only a scrap of it would fit.
    if (sound instanceof AudioBuffer && (!this.heard || left > sound.duration * .4)) this.whole(ctx, sound)
  }
  /** Ends the sound of a time-lapse. When the work is finished it may play to its end. */
  stop(finished = false) {
    this.heard = false
    for (const [url, sound] of this.read) if (sound === 'failed') this.read.delete(url)
    if (this.clip && this.ctx && !finished) { const { source, gain } = this.clip, now = this.ctx.currentTime; gain.gain.cancelScheduledValues(now); gain.gain.setTargetAtTime(0, now, .08); source.stop(now + .5); this.clip = null }
  }
  /** Silence at once, when the sound is switched off. */
  hush() { this.stop(); this.endFight(); for (const [name, p] of this.pieces) { p.pause(); if (this.levels.has(name)) this.level(name, p, 0) } }

  private load(url: string) {
    let bytes = this.bytes.get(url)
    if (!bytes) {
      bytes = fetch(url).then(r => { if (!r.ok) throw Error(`${r.status}`); return r.arrayBuffer() })
      this.bytes.set(url, bytes); bytes.catch(() => { if (this.bytes.get(url) === bytes) this.bytes.delete(url) })
    }
    return bytes
  }
  private fetch(url: string) {
    if (!this.on || this.read.has(url) || !this.wake()) return
    this.read.set(url, 'coming')
    this.load(url).then(b => this.ctx!.decodeAudioData(b.slice(0))).then(s => { this.read.set(url, s) }, e => { this.read.set(url, 'failed'); this.bytes.delete(url); console.warn(`${url} cannot be played`, e) })
  }
  /** A file from beginning to end, about as loud as the rest. */
  private whole(ctx: AudioContext, sound: AudioBuffer) {
    const now = ctx.currentTime, end = now + sound.duration, source = ctx.createBufferSource(), gain = ctx.createGain(), wave = sound.getChannelData(0)
    let sum = 0, peak = .01
    for (const v of wave) { sum += v * v; peak = Math.max(peak, Math.abs(v)) }
    const loud = Math.min(3, .95 / peak, .14 / Math.max(.01, Math.sqrt(sum / wave.length)))
    gain.gain.setValueAtTime(0, now); gain.gain.linearRampToValueAtTime(loud, now + .04); gain.gain.setValueAtTime(loud, Math.max(now + .04, end - .03)); gain.gain.linearRampToValueAtTime(0, end)
    source.buffer = sound; source.connect(gain).connect(ctx.destination); source.start(now)
    this.heard = true
    const clip = this.clip = { source, gain }
    source.onended = () => { if (this.clip === clip) this.clip = null }
  }
}

