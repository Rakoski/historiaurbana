import * as T from 'three'
import type { City, Effect } from './city'
import { shipPlaces, type Placed } from './landmarks'

// Fire, gunfire and dust. All are clouds of soft dots that the graphics card moves from the time alone.
// A dot belongs to a source (aAt), and its luck (aLuck) decides when it starts and where it goes.

const vertex = /* glsl */`
  attribute vec3 aAt;attribute vec4 aLuck;attribute float aSpread;
  uniform float uTime,uScale,uPower;uniform int uKind;varying vec4 vColor;varying float vHard;
  const vec3 wind=vec3(-.55,0.,-.35);
  void main(){
    vec3 p=aAt;float size=1.,t;vec4 c=vec4(0.);vHard=0.;
    vec2 round_=vec2(cos(aLuck.y*6.283),sin(aLuck.y*6.283))*sqrt(aLuck.z);
    if(uKind==0){ // flames
      t=fract(uTime*(.55+.5*aLuck.w)+aLuck.x);
      p.xz+=round_*aSpread*(1.-.55*t);p.y+=t*aSpread*(.8+1.1*aLuck.w)+sin(uTime*9.+aLuck.x*40.)*aSpread*.02;
      size=aSpread*.62*(1.-t*.75)*(.6+.6*aLuck.w);
      c=vec4(mix(vec3(1.,.66,.16),vec3(.86,.16,.03),smoothstep(.05,.6,t)),smoothstep(0.,.08,t)*(1.-t)*.95);
    }else if(uKind==1){ // smoke of a fire
      t=fract(uTime*.075*(.7+.6*aLuck.w)+aLuck.x);
      p.xz+=round_*aSpread*(.5+1.1*t);p+=wind*t*aSpread*4.5;p.y+=aSpread*(.35+4.2*pow(t,.8));
      size=aSpread*(.45+2.1*t);
      c=vec4(mix(vec3(.13,.12,.11),vec3(.45,.44,.42),t),smoothstep(0.,.06,t)*pow(1.-t,1.3)*.6);
    }else if(uKind==2){ // a gun: flash, then a puff that drifts away
      float beat=5.+5.*fract(aLuck.x*7.7);t=fract(uTime/beat+aLuck.x)*beat/3.4;
      vec3 way=vec3(cos(aLuck.x*50.),.12,sin(aLuck.x*50.));
      if(aLuck.w<.12){p+=way*aSpread*.3;size=aSpread*1.1;c=vec4(1.,.82,.42,step(t,.045));vHard=1.;}
      else{p+=way*aSpread*(.3+1.7*aLuck.z*(1.-exp(-t*4.)))+vec3(round_.x,aLuck.w,round_.y)*aSpread*.35*t+wind*aSpread*t*1.5;
        size=aSpread*(.5+1.5*t);c=vec4(vec3(.90,.89,.85),t<1.?smoothstep(0.,.03,t)*pow(1.-t,1.6)*.6:0.);}
    }else{ // dust of demolition
      t=fract(uTime*.11*(.6+.8*aLuck.w)+aLuck.x);
      p.xz+=round_*aSpread;p+=wind*t*38.;p.y+=3.+t*30.*aLuck.w;
      size=26.+46.*t;c=vec4(.80,.70,.54,smoothstep(0.,.15,t)*(1.-t)*.34);
    }
    c.a*=uPower;vColor=c;
    vec4 view=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*view;
    gl_PointSize=c.a<.004?0.:min(size*uScale/-view.z,600.);
    if(c.a<.004)gl_Position=vec4(2.,2.,2.,1.);
  }
`
const fragment = /* glsl */`
  varying vec4 vColor;varying float vHard;
  void main(){
    float d=length(gl_PointCoord-.5)*2.,soft=smoothstep(1.,.0,d);
    gl_FragColor=vec4(vColor.rgb,vColor.a*mix(soft,pow(soft,.5),vHard));if(gl_FragColor.a<.004)discard;
    #include <colorspace_fragment>
  }
`
const sorts = { flames: 0, smoke: 1, guns: 2, dust: 3 } as const
interface Source { x: number; y: number; z: number; spread: number }
interface Live { effect: Effect; shots: { at: T.Vector3; luck: number; beat: number }[]; clouds: T.Points<T.BufferGeometry, T.ShaderMaterial>[]; burns: Placed[]; tops: number[]; fleets: Placed[] }

/** The luck that the dots of one gunshot share. */
const shared = (gun: number, shot: number) => Math.abs(Math.sin((gun + 1) * 78.233 + shot * 3.7) * 43758.5453) % 1

/** How long a burning building takes to fall while the year stands still, in seconds. */
const fall = 14

export class Effects {
  readonly group = new T.Group()
  private readonly live: Live[]
  private readonly time = { value: 0 }
  private readonly scale = { value: 1 }
  /** Guns that fired since the last picture, and for how many seconds the year has stood still. */
  fired: { at: T.Vector3; since: number }[] = []
  private held = 0
  private year = 0

  constructor(private readonly city: City, private readonly placed: Placed[]) {
    this.live = (city.def.effects ?? []).filter(e => ['fire', 'battle', 'dust'].includes(e.kind)).map(effect => this.make(effect))
  }

  private find(id: string) {
    const p = this.placed.find(q => q.mark.id === id)
    if (!p) throw Error(`effect names an unknown landmark: ${id}`)
    return p
  }

  private make(effect: Effect): Live {
    const { city } = this, burns = effect.kind === 'fire' && effect.landmark ? [this.find(effect.landmark)] : []
    const places: Source[] = [], put = (x: number, z: number, up: number, spread: number) => places.push({ x, y: Math.max(0, city.ground(x, z)) + up, z, spread })
    // The ground as it is at the time.
    city.setYear(effect.from + .01)
    for (const p of burns) {
      const { mark } = p, [x, z] = city.flat(mark.at), [l, w] = mark.size!, a = (mark.angle ?? 0) * Math.PI / 180, s = Math.min(l, w) * .45
      for (const [u, v] of [[-.3, 0], [.05, .2], [.32, -.15]]) put(x + u * l * Math.cos(a) - v * w * Math.sin(a), z + u * l * Math.sin(a) + v * w * Math.cos(a), mark.height * .3, s)
    }
    for (const [i, [lon, lat, spread]] of (effect.at ?? []).entries()) put(...city.flat([lon, lat]), effect.up?.[i] ?? 2, spread)
    if (effect.along) {
      const points = effect.along.map(p => city.flat(p)), width = effect.width ?? 30
      points.slice(1).forEach(([x1, z1], i) => {
        const [x0, z0] = points[i], n = Math.max(1, Math.round(Math.hypot(x1 - x0, z1 - z0) / 60))
        for (let k = 0; k < n; k++) put(x0 + (x1 - x0) * (k + .5) / n, z0 + (z1 - z0) * (k + .5) / n, 0, width)
      })
    }
    for (const id of effect.guns ?? []) {
      const { mark } = this.find(id)
      if (mark.kind === 'fleet') for (const s of shipPlaces(mark, city)) places.push({ x: s.x, y: mark.height * .2, z: s.z, spread: mark.height * .55 })
      else {
        const [x, z] = city.flat(mark.at), [l, w] = mark.size!
        for (const [u, v] of [[-.45, -.45], [.45, -.45], [.45, .45], [-.45, .45]]) put(x + u * l, z + v * w, mark.height, 24)
      }
    }
    const clouds = effect.kind === 'fire' ? [this.cloud('smoke', places, 46), this.cloud('flames', places, 60)]
      : effect.kind === 'battle' ? [this.cloud('guns', places, 26)] : [this.cloud('dust', places, 26)]
    for (const c of clouds) this.group.add(c)
    // Two shots for each gun, at the moments that the graphics card shows their flash.
    const shots = effect.kind === 'battle' ? places.flatMap((p, i) => [0, 1].map(k => { const luck = shared(i, k); return { at: new T.Vector3(p.x, p.y, p.z), luck, beat: 5 + 5 * (luck * 7.7 % 1) } })) : []
    return { effect, shots, clouds, burns, tops: burns.map(p => p.top.y), fleets: (effect.guns ?? []).map(id => this.find(id)).filter(p => p.mark.kind === 'fleet') }
  }

  private cloud(sort: keyof typeof sorts, places: Source[], each: number) {
    const n = places.length * each, at = new Float32Array(n * 3), luck = new Float32Array(n * 4), spread = new Float32Array(n)
    // Dots of one gunshot share their start, so the luck of x is drawn once for each gun and shot.
    places.forEach((p, i) => {
      for (let k = 0; k < each; k++) {
        const j = i * each + k, one = shared(i, Math.floor(k / 13))
        at.set([p.x, p.y, p.z], j * 3); spread[j] = p.spread
        luck.set([sort === 'guns' ? one : Math.random(), Math.random(), Math.random(), sort === 'guns' ? (k % 13 ? .15 + .85 * Math.random() : 0) : Math.random()], j * 4)
      }
    })
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.BufferAttribute(at, 3)); g.setAttribute('aAt', new T.BufferAttribute(at, 3))
    g.setAttribute('aLuck', new T.BufferAttribute(luck, 4)); g.setAttribute('aSpread', new T.BufferAttribute(spread, 1))
    const material = new T.ShaderMaterial({
      vertexShader: vertex, fragmentShader: fragment, transparent: true, depthWrite: false, 
      uniforms: { uTime: this.time, uScale: this.scale, uPower: { value: 1 }, uKind: { value: sorts[sort] } },
    })
    const points = new T.Points(g, material)
    points.frustumCulled = false; points.visible = false; points.renderOrder = sort === 'flames' ? 3 : 2
    return points
  }

  size(camera: T.PerspectiveCamera, pixels: number) { this.scale.value = pixels / (2 * Math.tan(camera.fov * Math.PI / 360)) }

  /** Moves everything on. Returns whether something is alight, so that the picture must be drawn again. */
  update(seconds: number, year: number, still: boolean) {
    this.held = Math.abs(year - this.year) < 1e-6 ? this.held + seconds : 0
    this.year = year
    this.time.value = still ? 20 : this.time.value + seconds
    let busy = false
    const before = still ? this.time.value : this.time.value - seconds
    this.fired = []
    for (const { effect: e, shots, clouds, burns, tops, fleets } of this.live) {
      // Ships that are still coming in, see sail in src/people.ts, do not fire yet.
      const on = year >= e.from && year < e.to && !fleets.some(p => p.object?.userData.sailing)
      // Fades in and out over the edges of its time, except at the very start, where an event may stop.
      const power = on ? Math.min(1, (e.to - year) / Math.min(.4, (e.to - e.from) / 3)) : 0
      for (const c of clouds) { c.visible = on; c.material.uniforms.uPower.value = power }
      if (year >= e.from && year < e.to) busy = true
      if (power > .2) for (const { at, luck, beat } of shots) if (Math.floor(this.time.value / beat + luck) > Math.floor(before / beat + luck)) this.fired.push({ at, since: this.held })
      // The name rises clear of the flames.
      burns.forEach(({ mark, top }, i) => { top.y = tops[i] + (on ? Math.min(...mark.size!) : 0) })
      for (const { object } of burns) if (object) {
        const past = year >= e.from ? Math.max((year - e.from) / (e.to - e.from), still ? .5 : this.held / fall) : 0
        object.scale.y = object.scale.x * (1 - .72 * Math.min(1, past) ** 1.5)
      }
    }
    return busy && !still
  }
}
