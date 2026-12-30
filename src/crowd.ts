import * as T from 'three'
import type { City } from './city'
import { clock } from './land'

// Houses and trees: many thousands of copies of one small shape. Each carries the years of its life, and the graphics card
// raises or sinks it from the year on the clock, so moving through time costs nothing on the processor.

const life = /* glsl */`
  attribute vec4 aPlace;attribute vec4 aSize;attribute vec2 aLife;uniform float uYear;
  float alive(){return smoothstep(aLife.x,aLife.x+1.2,uYear)*(1.-smoothstep(aLife.y-1.,aLife.y,uYear));}
`
interface Kind { geometry: T.BufferGeometry; vertex: string; colors: string; flat: boolean }

const house: Kind = {
  geometry: houseShape(), flat: true,
  // position.y: 0 foundation, deep enough for a slope, 1 eaves, 2 ridge
  vertex: /* glsl */`
    // Walls first, up to nearly their height at once, then the roof: a year may stop at any moment of it.
    float up_=alive(),wall_=aSize.y*smoothstep(-.6,.5,up_),c_=cos(aPlace.w),s_=sin(aPlace.w);
    vec3 b_=vec3(position.x*aSize.x,position.y<.5?-4.-.5*max(aSize.x,aSize.z):position.y<1.5?wall_:wall_+aSize.w*smoothstep(.3,1.,up_),position.z*aSize.z);
    vec3 transformed=up_<=0.?vec3(0.,-1e4,0.):aPlace.xyz+vec3(b_.x*c_-b_.z*s_,b_.y,b_.x*s_+b_.z*c_);`,
  colors: 'vTint=mix(aWall,aRoof,aPart);',
}
const tree: Kind = {
  geometry: treeShape(), flat: false,
  vertex: /* glsl */`
    // A young tree takes a generation to grow up.
    float up_=alive()*mix(.5,1.,smoothstep(aLife.x,aLife.x+15.,uYear));
    vec3 transformed=up_<=0.?vec3(0.,-1e4,0.):aPlace.xyz+vec3(position.x*aSize.x,position.y*aSize.y-1.,position.z*aSize.x)*up_;`,
  colors: 'vTint=dot(position.xz,position.xz)<.01&&position.y<.9?vec3(.36,.29,.21):aWall*(.72+.4*position.y);',
}

function houseShape() {
  const [a, b, c, d] = [[-.5, -.5], [.5, -.5], [.5, .5], [-.5, .5]], p: number[] = [], part: number[] = []
  const at = (q: number[], y: number) => [q[0], y, q[1]], L = [-.5, 2, 0], R = [.5, 2, 0]
  const add = (kind: number, ...points: number[][]) => { for (const q of points) { p.push(...q); part.push(kind) } }
  for (const [u, v] of [[a, b], [b, c], [c, d], [d, a]]) add(0, at(u, 0), at(u, 1), at(v, 1), at(u, 0), at(v, 1), at(v, 0))
  add(0, at(b, 1), R, at(c, 1), at(d, 1), L, at(a, 1))
  add(1, at(a, 1), L, R, at(a, 1), R, at(b, 1), at(c, 1), R, L, at(c, 1), L, at(d, 1))
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  g.setAttribute('aPart', new T.Float32BufferAttribute(part, 1))
  return g
}
/** A crown of five sides, hollow underneath where nobody looks, on a trunk of three that goes into the ground. */
function treeShape() {
  const p: number[] = [], normal: number[] = []
  const ring = (i: number, sides: number, r: number, y: number) => { const a = i / sides * 2 * Math.PI; return [Math.cos(a) * r, y, Math.sin(a) * r] }
  const add = (...points: number[][]) => { for (const v of points) { p.push(...v); normal.push(...new T.Vector3(v[0] * 1.6, v[1] - .3, v[2] * 1.6).normalize().toArray()) } }
  for (let i = 0; i < 5; i++) add([0, 1, 0], ring(i + 1, 5, .5, .24), ring(i, 5, .5, .24))
  for (let i = 0; i < 3; i++) add(ring(i, 3, .07, .5), ring(i + 1, 3, .07, .5), ring(i, 3, .07, -.25))
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  g.setAttribute('normal', new T.Float32BufferAttribute(normal, 3))
  return g
}

function materials(kind: Kind) {
  const patch = (shader: T.WebGLProgramParametersWithUniforms, colors: boolean) => {
    shader.uniforms.uYear = clock
    shader.vertexShader = life + (colors ? 'attribute vec3 aWall,aRoof;attribute float aPart;varying vec3 vTint;\n' : '') +
      shader.vertexShader.replace('#include <begin_vertex>', kind.vertex + (colors ? kind.colors : ''))
    if (colors) shader.fragmentShader = 'varying vec3 vTint;\n' + shader.fragmentShader.replace('#include <map_fragment>', 'diffuseColor.rgb=pow(vTint,vec3(2.2));')
  }
  const color = new T.MeshLambertMaterial({ flatShading: kind.flat, side: kind.flat ? T.DoubleSide : T.FrontSide })
  color.onBeforeCompile = s => patch(s, true)
  color.customProgramCacheKey = () => 'color' + kind.flat
  const depth = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking, side: T.DoubleSide })
  depth.onBeforeCompile = s => patch(s, false)
  depth.customProgramCacheKey = () => 'depth' + kind.flat
  return { color, depth }
}

interface Block { mesh: T.Mesh; geometry: T.InstancedBufferGeometry; count: number; first: number; last: number }
export class Crowd {
  readonly group = new T.Group()
  private readonly blocks: Block[] = []

  /** `cell` groups neighbours into one draw call, so that what lies outside the view is skipped. */
  constructor(kind: Kind, count: number, cell: number, place: Float32Array, size: Float32Array, lives: Float32Array, wall: Uint8Array, roof: Uint8Array) {
    const cells = new Map<string, number[]>()
    for (let i = 0; i < count; i++) {
      // Kept apart by era too, so that what is not yet built or long gone is not drawn at all.
      const born = lives[i * 2], era = born < 1870 ? 0 : born < 1905 ? 1 : born < 1940 ? 2 : 3, gone = lives[i * 2 + 1] < 2100 ? 'x' : ''
      const key = `${Math.floor(place[i * 4] / cell)},${Math.floor(place[i * 4 + 2] / cell)},${era}${gone}`
      let list = cells.get(key); if (!list) cells.set(key, list = []); list.push(i)
    }
    const { color, depth } = materials(kind), next = (i: number) => (i * 2654435761 >>> 0)
    for (const list of cells.values()) list.sort((a, b) => next(a) - next(b))
    const pick = <A extends Float32Array | Uint8Array>(from: A, width: number, list: number[]) => {
      const out = new (from.constructor as new (n: number) => A)(list.length * width)
      list.forEach((i, k) => { for (let c = 0; c < width; c++) out[k * width + c] = from[i * width + c] })
      return out
    }
    for (const list of cells.values()) {
      const g = new T.InstancedBufferGeometry(), box = new T.Box3(), v = new T.Vector3()
      Object.assign(g.attributes, kind.geometry.attributes)
      g.instanceCount = list.length
      g.setAttribute('aPlace', new T.InstancedBufferAttribute(pick(place, 4, list), 4))
      g.setAttribute('aSize', new T.InstancedBufferAttribute(pick(size, 4, list), 4))
      g.setAttribute('aLife', new T.InstancedBufferAttribute(pick(lives, 2, list), 2))
      g.setAttribute('aWall', new T.InstancedBufferAttribute(pick(wall, 3, list), 3, true))
      g.setAttribute('aRoof', new T.InstancedBufferAttribute(pick(roof, 3, list), 3, true))
      let first = Infinity, last = -Infinity
      for (const i of list) {
        box.expandByPoint(v.set(place[i * 4], place[i * 4 + 1], place[i * 4 + 2]))
        box.expandByPoint(v.setY(v.y + size[i * 4 + 1]))
        first = Math.min(first, lives[i * 2]); last = Math.max(last, lives[i * 2 + 1])
      }
      g.boundingSphere = box.expandByScalar(40).getBoundingSphere(new T.Sphere())
      const mesh = new T.Mesh(g, color)
      mesh.castShadow = mesh.receiveShadow = true
      mesh.customDepthMaterial = depth
      this.blocks.push({ mesh, geometry: g, count: list.length, first, last })
      this.group.add(mesh)
    }
  }

  /** Draws only part of the copies in far blocks. They are in no order, so the rest stays evenly spread. */
  thin(camera: T.Vector3, full: number, least: number) {
    for (const b of this.blocks) b.geometry.instanceCount = Math.ceil(b.count * Math.min(1, Math.max(least, full / camera.distanceTo(b.geometry.boundingSphere!.center))))
  }

  setYear(year: number) { for (const b of this.blocks) b.mesh.visible = year >= b.first && year <= b.last }
}

const hex = (list: string[]) => list.map(c => { const n = parseInt(c, 16); return [n >> 16, n >> 8 & 255, n & 255] })
const lime = hex(['ece3cf', 'e6dabf', 'f0e9da', 'dcc9a4', 'd9c3b0', 'c9d0cc', 'e3cf9c'])
const concrete = hex(['d9d5cb', 'cfcac0', 'e4e0d6', 'c2beb6', 'd6c8b4', 'b9bcbd', 'dcd3c5'])
const tiles = hex(['a4573a', '9a4d33', 'b0654a', '8f4a35', 'a86043', '95583f'])
/** Planks, bare or painted. */
const planks = hex(['b48a5c', 'a87c50', 'c9b38a', '8fa9a6', 'c58f62', '9db08a', 'd6c9a2'])
const brick = hex(['b5674a', 'a95d43', 'bf7352', 'b06a50', 'c9b9a2', '9fb0b4', 'c98b63'])
const flatRoofs = hex(['b5b0a6', 'a5a19a', 'c4bfb4', '989691', 'aca69a'])
const greens = hex(['6a8447', '5f7942', '748c4c', '597240', '7b8f52', '688045'])

/** Heights of the ground under each copy, taken from the land as it was when the copy first stood there. */
function settle(city: City, count: number, place: Float32Array, lives: Float32Array) {
  city.eras((from, until) => {
    for (let i = 0; i < count; i++) if (lives[i * 2] >= from && lives[i * 2] < until) place[i * 4 + 1] = Math.max(.5, city.ground(place[i * 4], place[i * 4 + 2]))
  })
}
const year = (v: number, last: boolean) => last && v === 32767 ? 1e5 : v
/** The data has whole years. Each copy gets a moment of its own within the year, so that a town grows steadily and not once a year. */
const moment = (i: number) => (i * .6180339887) % 1

export function houses(city: City) {
  const d = city.houses, n = d.length / 10
  const place = new Float32Array(n * 4), size = new Float32Array(n * 4), lives = new Float32Array(n * 2), wall = new Uint8Array(n * 3), roof = new Uint8Array(n * 3)
  for (let i = 0; i < n; i++) {
    const [x, z, turn, l, w, h, first, last, kind, tint] = d.subarray(i * 10, i * 10 + 10)
    const wooden = kind === 0 && city.def.wooden && first >= city.def.wooden[0] && first < city.def.wooden[1]
    // Half the low buildings of today keep a tiled roof; everything high is flat.
    const low = h < 95, pitched = kind === 0 || kind !== 3 && low && tint % 10 < 6 && !(city.def.wooden && l * w > 60000)
    place.set([x / 2, 0, z / 2, turn / 10000], i * 4)
    size.set([l / 10, h / 10, w / 10, pitched ? Math.min(4.2, w / 10 * .24) : 0], i * 4)
    lives.set([first + moment(i), year(last, true) - moment(i + 7)], i * 2)
    wall.set((wooden ? planks : kind === 3 ? brick : kind === 0 || low ? lime : concrete)[tint % 7], i * 3)
    roof.set(pitched ? tiles[tint % 6] : flatRoofs[tint % 5], i * 3)
  }
  settle(city, n, place, lives)
  return new Crowd(house, n, 1500, place, size, lives, wall, roof)
}

export function trees(city: City) {
  const d = city.trees, n = d.length / 5
  const place = new Float32Array(n * 4), size = new Float32Array(n * 4), lives = new Float32Array(n * 2), tint = new Uint8Array(n * 3)
  for (let i = 0; i < n; i++) {
    const [x, z, h, first, last] = d.subarray(i * 5, i * 5 + 5)
    place.set([x / 2, 0, z / 2, 0], i * 4)
    size.set([h / 10 * (1.15 + i % 7 * .08), h / 10, 0, 0], i * 4)
    lives.set([first + moment(i), year(last, true) - moment(i + 7)], i * 2)
    tint.set(greens[(i * 7 + (i >> 3)) % 6], i * 3)
  }
  settle(city, n, place, lives)
  // Nothing grows where there is water at the time.
  for (let i = 0; i < n; i++) if (place[i * 4 + 1] <= .5) lives[i * 2 + 1] = -1
  return new Crowd(tree, n, 1500, place, size, lives, tint, tint)
}
