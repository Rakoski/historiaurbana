import * as T from 'three'
import type { City } from './city'

export const clock = { value: 1808 }
/** Working lamps on the ground at night: x, z, how far they reach and how bright they are. */
export const lamps = { value: new T.Vector4(0, 0, 1, 0) }

const noise = /* glsl */`
  float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
  uniform sampler2D uNoise;
  float noise(vec2 p){vec2 i=floor(p),f=p-i;f=f*f*(3.-2.*f);return textureLod(uNoise,(i+f+.5)/256.,0.).r;}
  float cloud(vec2 p){return noise(p)*.5+noise(p*2.1+7.)*.3+noise(p*4.3+3.)*.2;}
`
/** Random numbers for the noise. Looking them up is several times faster than working them out for every pixel. */
const grain = (() => {
  let seed = 1530
  const t = new T.DataTexture(Uint8Array.from({ length: 256 * 256 }, () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) >>> 24), 256, 256, T.RedFormat)
  Object.assign(t, { wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping, minFilter: T.LinearFilter, magFilter: T.LinearFilter, needsUpdate: true })
  return { value: t }
})()
const heights = /* glsl */`
  uniform sampler2D uHeights;uniform vec4 uGrid;
  float heightAt(vec2 p){
    vec2 q=clamp((p/uGrid.xy+1.)*.5,0.,1.)*(uGrid.zw-1.),i=min(floor(q),uGrid.zw-2.),f=q-i;ivec2 k=ivec2(i);
    return mix(mix(texelFetch(uHeights,k,0).r,texelFetch(uHeights,k+ivec2(1,0),0).r,f.x),
               mix(texelFetch(uHeights,k+ivec2(0,1),0).r,texelFetch(uHeights,k+ivec2(1,1),0).r,f.x),f.y);
  }
`

export class Land {
  readonly group = new T.Group()
  private readonly tiles: { mesh: T.Mesh; nets: T.BufferAttribute[] }[] = []
  private readonly heights: T.DataTexture

  constructor(private readonly city: City) {
    const { n, m, x1, z1 } = city.def.grid
    this.heights = new T.DataTexture(city.current, n, m, T.RedFormat, T.FloatType)
    this.heights.needsUpdate = true
    const surface = new T.Texture(city.surface as unknown as HTMLImageElement)
    Object.assign(surface, { flipY: false, generateMipmaps: false, minFilter: T.NearestFilter, magFilter: T.NearestFilter, colorSpace: T.NoColorSpace, premultiplyAlpha: false, needsUpdate: true })
    const wood = city.def.replanted?.[0], uniforms = {
      uNoise: grain, uLamps: lamps, uHeights: { value: this.heights }, uGrid: { value: new T.Vector4(x1, z1, n, m) }, uSurface: { value: surface },
      uYear: clock, uSpan: { value: new T.Vector2(...city.def.span) },
      uWood: { value: wood ? new T.Vector4(...wood.cut, wood.from, wood.by) : new T.Vector4(9e3, 9e3, 9e3, 9e3) },
      uGrounds: { value: Array.from({ length: 10 }, (_, i) => { const g = city.def.grounds?.[i]; return new T.Vector3(g?.from ?? 0, g?.until ?? -1, g ? ['garden', 'graves', 'stream', 'yard'].indexOf(g.kind) : 0) }) },
      uFront: { value: new T.Vector3(...city.def.frontier ? [city.def.frontier.from, city.def.frontier.step, city.def.frontier.frost] : [0, 0, 0]) },
      uLie: { value: new T.Vector2(city.def.high ?? 1, city.def.inland ? 0 : 1) },
    }
    const floor = this.floor(uniforms), country = this.country(), sea = this.sea(uniforms)
    // Drawn after everything that stands on them, the sea last: hidden pixels then cost nothing.
    for (const { mesh } of this.tiles) mesh.renderOrder = 1
    country.renderOrder = 2; sea.renderOrder = 3
    this.group.add(floor, country, sea)
  }

  update() { this.heights.needsUpdate = true }

  /** Far tiles of ground take every second point, the farthest every fourth. */
  look(camera: T.Vector3) {
    for (const { mesh, nets } of this.tiles) { const d = camera.distanceTo(mesh.geometry.boundingSphere!.center); mesh.geometry.setIndex(nets[d > 6500 ? 2 : d > 2600 ? 1 : 0]) }
  }

  private floor(uniforms: Record<string, T.IUniform>) {
    const { n, m, x1, z1 } = this.city.def.grid, across = Math.round(n / 96), down = Math.round(m / 96), group = new T.Group()
    const lift = (shader: T.WebGLProgramParametersWithUniforms) => {
      Object.assign(shader.uniforms, uniforms)
      shader.vertexShader = heights + 'varying vec2 vAt;varying vec3 vUp;varying float vHigh;\n' + shader.vertexShader.replace('#include <begin_vertex>', /* glsl */`
        vAt=position.xz;vHigh=heightAt(vAt);
        float e_=uGrid.x*2./(uGrid.z-1.);
        vUp=vec3(heightAt(vAt-vec2(e_,0.))-heightAt(vAt+vec2(e_,0.)),2.*e_,heightAt(vAt-vec2(0.,e_))-heightAt(vAt+vec2(0.,e_)));
        vec3 transformed=vec3(vAt.x,vHigh,vAt.y);`)
    }
    const material = new T.MeshLambertMaterial()
    material.onBeforeCompile = shader => {
      lift(shader)
      shader.fragmentShader = noise + /* glsl */`
        varying vec2 vAt;varying vec3 vUp;varying float vHigh;uniform vec4 uGrid;uniform sampler2D uSurface;uniform float uYear;uniform vec2 uSpan;uniform vec2 uLie;uniform vec4 uLamps,uWood;uniform vec3 uFront;uniform vec3 uGrounds[10];
        vec3 paint(float r,float g,float b){return pow(vec3(r,g,b),vec3(2.2));}
        vec2 made(ivec2 k,float now){vec3 s=floor(texelFetch(uSurface,clamp(k,ivec2(0),textureSize(uSurface,0)-1),0).rgb*255.+.5);
          return vec2(step(s.r,now)*step(s.r,254.),step(s.g,now)*step(s.g,254.));}
        float blue(ivec2 k){return floor(texelFetch(uSurface,clamp(k,ivec2(0),textureSize(uSurface,0)-1),0).b*255.+.5);}
        // What a farm has on its land: yard and tracks, cane, cassava, stubble, turned earth.
        vec3 crop(float k){return k<.5?paint(.77,.68,.49):k<1.5?paint(.59,.67,.35):k<2.5?paint(.44,.55,.28):k<3.5?paint(.73,.69,.43):paint(.59,.50,.35);}
        // Red earth, with coffee in rows until the frost; then soya and wheat in wide fields. "age" is years since the clearing.
        vec3 planted(float k,vec2 p,float age,float year,float wide){
          vec3 earth=paint(.55,.35,.26),burnt=paint(.33,.28,.23),grass=mix(paint(.52,.56,.34),paint(.44,.50,.29),noise(p/30.));
          float near=clamp(1.7-wide/2.2,0.,1.),bush=smoothstep(.28,.62,abs(fract(dot(p,vec2(.09,.24))+5.*noise(p/260.))-.5)*2.)*smoothstep(.12,.4,noise(p/3.1));
          float frost=smoothstep(-.05,0.,year-uFront.z);vec2 plot_=floor(p/vec2(310.,240.)+noise(p/900.)*2.);float gone=smoothstep(.0,1.,(year-uFront.z-1.-4.5*noise(plot_+9.))/.8);
          vec3 leaf=mix(paint(.22,.34,.18),paint(.40,.30,.21),frost),coffee=mix(earth,leaf,mix(.86,bush*.95,near)*smoothstep(1.,5.,age));
          float field=noise(plot_);
          vec3 wide_=field<.55?paint(.43,.54,.29):field<.75?paint(.69,.63,.41):earth*1.05;
          vec3 land=k<2.5?mix(coffee,wide_,gone):k<3.5?mix(grass,wide_,gone*.35):mix(paint(.53,.57,.32),wide_,gone);
          return mix(burnt,k<.5?mix(earth,wide_*.92,gone*.8):land,smoothstep(.2,1.1,age));
        }
        // Coffee in rows along the slope, worn-out pasture and bare red earth.
        vec3 stripped(float up,vec2 p,float wide){
          float t=cloud(p/170.+2.),row=smoothstep(.3,.7,abs(fract(up/3.2+.5*noise(p/40.))-.5)*2.)*smoothstep(.2,.5,noise(p/7.))*clamp(2.-wide/2.5,0.,1.);
          vec3 dry=mix(paint(.64,.62,.40),paint(.55,.57,.36),noise(p/23.)),earth=paint(.60,.48,.34);
          return mix(mix(dry,mix(earth,paint(.37,.45,.24),.5+.35*row),smoothstep(.52,.6,t)),earth,smoothstep(.40,.29,t)*.7);
        }
      ` + shader.fragmentShader
        .replace('#include <normal_fragment_begin>', /* glsl */`
          vec3 normal=normalize((viewMatrix*vec4(vUp,0.)).xyz);vec3 nonPerturbedNormal=normal;`)
        .replace('#include <map_fragment>', /* glsl */`
          // "up" is the height for what grows and is tilled: an inland plain lies higher than a coastal one.
          float h=vHigh,up=h/uLie.x,slope=length(vUp.xz)/vUp.y,
            c1=cloud(vAt/420.),c2=cloud(vAt/38.),now=1.+(uYear-uSpan.x)/(uSpan.y-uSpan.x)*253.;
          vec3 wild=mix(paint(.43,.52,.27),paint(.58,.62,.36),smoothstep(.35,.65,c1));
          wild=mix(wild,paint(.45,.47,.31),smoothstep(5.,2.5,h)*smoothstep(.4,.6,c1));
          wild=mix(wild,paint(.36,.45,.25),smoothstep(25.,70.,up)*.85);
          if(uFront.x>0.)wild=mix(paint(.19,.29,.15),paint(.26,.36,.19),c1*.6+c2*.4);
          vec2 size=vec2(textureSize(uSurface,0));vec2 at=(vAt/uGrid.xy+1.)*.5*size-.5,i=floor(at),f=at-i;ivec2 k=ivec2(i);
          vec2 m=mix(mix(made(k,now),made(k+ivec2(1,0),now),f.x),mix(made(k+ivec2(0,1),now),made(k+ivec2(1,1),now),f.x),f.y);
          // What most of the four nearest pixels say, so that edges run smoothly.
          vec4 four=vec4(blue(k),blue(k+ivec2(1,0)),blue(k+ivec2(0,1)),blue(k+ivec2(1,1))),near_=vec4((1.-f.x)*(1.-f.y),f.x*(1.-f.y),(1.-f.x)*f.y,f.x*f.y);
          float had=four.x,most=dot(near_,vec4(equal(four,four.xxxx))),many=dot(near_,vec4(equal(four,four.yyyy)));
          if(many>most){most=many;had=four.y;}
          many=dot(near_,vec4(equal(four,four.zzzz)));if(many>most){most=many;had=four.z;}
          if(near_.w>most)had=four.w;
          float cover=had,modern=smoothstep(1890.,1955.,uYear);
          float pond=step(10.,cover)*step(cover,25.)*m.y,park=step(79.5,cover)*step(cover,130.5),sand=dot(near_,step(155.,four)*step(four,vec4(200.)));
          // The beaches of today end where a street or wall does; before those they ran out raggedly.
          if(modern<1.){vec2 d=vec2(noise(vAt/16.)-.5,noise(vAt/16.+30.)-.5)*9.,e=vec2(4.5,-3.);vec4 wide=vec4(blue(ivec2(at+d+e)),blue(ivec2(at+d-e)),blue(ivec2(at+d+e.yx)),blue(ivec2(at+d-e.yx)));sand=mix(dot(step(155.,wide)*step(wide,vec4(200.)),vec4(.25)),sand,modern);}
          // Numbers as in scripts/build_city.py: 30 and 81 begin the farms, five for each of ten times in which they start; 130 the felled wood.
          float farm=had>29.&&had<80.?had-30.:had>80.&&had<131.?had-81.:-1.;
          if(farm>=0.){
            float kind=mod(farm,5.);
            if(uFront.x>0.){
              float age=uYear-uFront.x-uFront.y*floor(farm/5.)-noise(vAt/80.)*1.2,wide=max(fwidth(vAt.x),fwidth(vAt.y));
              wild=mix(wild,planted(kind,vAt,age,uYear,wide)*(.9+.2*c2),smoothstep(-.3,.2,age));
            }else{
            float begun=1570.+30.*floor(farm/5.),n=kind<.5?0.:noise(vAt/70.)*18.;
            wild=mix(wild,crop(kind)*(.9+.2*c2),.9*smoothstep(begun+n+2.,begun+n+4.,uYear)*(1.-smoothstep(1935.+n,1960.+n,uYear)));}
          }
          if(had>130.&&had<140.){
            float n=noise(vAt/60.)*.5+noise(vAt/19.)*.2,cut=smoothstep(n,n+.3,(uYear-uWood.x)/(uWood.y-uWood.x)),grown=smoothstep(n,n+.3,(uYear-uWood.z)/(uWood.w-uWood.z+4.));
            wild=mix(wild,stripped(vHigh,vAt,max(fwidth(vAt.x),fwidth(vAt.y))),smoothstep(.1,.55,(had-130.)/9.+c2*.3-.15)*cut*(1.-grown));
          }
          wild=mix(wild,paint(.60,.57,.51),smoothstep(.95,1.35,slope+c2*.2));
          vec3 yard=mix(paint(.70,.65,.49),paint(.66,.64,.58),modern)*(.88+.24*c2);
          if(uFront.x>0.)yard=mix(paint(.62,.43,.33),mix(paint(.51,.57,.37),paint(.68,.62,.54),smoothstep(.35,.6,c2)),smoothstep(1958.,1985.,uYear))*(.88+.24*c2);
          float town=m.y*smoothstep(.75,.45,slope)*(1.-park*modern)*(1.-sand)*(1.-pond);
          vec3 tone=mix(wild,yard,town*.86);
          tone=mix(tone,paint(.47,.57,.30)*(.85+.3*c2),park*smoothstep(.5,.3,slope)*.8*(uFront.x>0.?m.y:modern*smoothstep(40.,20.,up)));
          tone=mix(tone,paint(.89,.82,.64),max(sand,smoothstep(1.7,.5,h)*(1.-m.y)*smoothstep(.45,.2,slope)*.8*uLie.y));
          if(had>139.&&had<150.){
            vec3 g=uGrounds[int(had)-140];
            tone=mix(tone,g.z<.5?paint(.44,.56,.28)*(.85+.3*c2):g.z<1.5?paint(.62,.66,.50):g.z<2.5?paint(.40,.54,.52):yard,.9*smoothstep(g.x-.5,g.x+1.,uYear)*(1.-smoothstep(g.y-1.,g.y,uYear)));
          }
          // On their way from pale earth to asphalt the streets pass the tone of the yards: kerbs keep them apart.
          if(uFront.x>0.)tone=mix(tone,mix(paint(.66,.44,.33),paint(.44,.44,.44),smoothstep(0.,1.,(uYear-1956.-14.*c1)/6.)*step(.5,town)+smoothstep(1965.,1980.,uYear)*step(town,.5)*.45),m.x*.92);
          else tone=mix(tone,mix(paint(.84,.77,.61),paint(.44,.44,.44),smoothstep(1908.,1936.,uYear)),m.x*.9);
          if(uFront.x<=0.)tone*=1.-1.3*m.x*(1.-m.x)*smoothstep(1890.,1912.,uYear)*smoothstep(1945.,1925.,uYear);
          tone=mix(tone,paint(.45,.58,.55),pond);
          tone=mix(tone,paint(.40,.44,.36),step(h,0.));
          diffuseColor.rgb=tone*(.93+.14*c2);`)
        .replace('#include <emissivemap_fragment>', 'if(uLamps.w>0.)totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.66,.34)*uLamps.w*.7*smoothstep(1.,.3,distance(vAt,uLamps.xy)/uLamps.z);')
    }
    const depth = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking })
    depth.onBeforeCompile = lift
    const along = (n - 1) / across, up = (m - 1) / down
    for (let pj = 0; pj < down; pj++) for (let pi = 0; pi < across; pi++) {
      const i0 = Math.round(pi * along), i1 = Math.round((pi + 1) * along), j0 = Math.round(pj * up), j1 = Math.round((pj + 1) * up)
      const w = i1 - i0 + 1, d = j1 - j0 + 1, position = new Float32Array(w * d * 3)
      for (let j = 0, k = 0; j < d; j++) for (let i = 0; i < w; i++, k += 3) {
        position[k] = ((i + i0) / (n - 1) * 2 - 1) * x1; position[k + 2] = ((j + j0) / (m - 1) * 2 - 1) * z1
      }
      // The rim keeps every point in all three, or the sea would show through cracks between a fine tile and a coarse one.
      const net = (skip: number) => {
        const index: number[] = [], at = (i: number, j: number) => j * w + i
        for (let j = 0; j < d - 1; j += skip) for (let i = 0; i < w - 1; i += skip) {
          const right = Math.min(i + skip, w - 1), down = Math.min(j + skip, d - 1), rim: number[] = []
          for (let y = j; y < down; y += i ? down - j : 1) rim.push(at(i, y))
          for (let x = i; x < right; x += down < d - 1 ? right - i : 1) rim.push(at(x, down))
          for (let y = down; y > j; y -= right < w - 1 ? down - j : 1) rim.push(at(right, y))
          for (let x = right; x > i; x -= j ? right - i : 1) rim.push(at(x, j))
          // From the corner that lies farthest inside.
          const from = rim.indexOf(at(i ? i : right, j ? j : down))
          for (let k = 1; k < rim.length - 1; k++) index.push(rim[from], rim[(from + k) % rim.length], rim[(from + k + 1) % rim.length])
        }
        return new T.BufferAttribute(new Uint16Array(index), 1)
      }
      const nets = [net(1), net(2), net(4)]
      const g = new T.BufferGeometry()
      g.setAttribute('position', new T.BufferAttribute(position, 3))
      g.setIndex(nets[0])
      const mx = (position[0] + position[position.length - 3]) / 2, mz = (position[2] + position[position.length - 1]) / 2
      g.boundingSphere = new T.Sphere(new T.Vector3(mx, 200, mz), Math.hypot(x1 / across, z1 / down, 450))
      const mesh = new T.Mesh(g, material)
      mesh.receiveShadow = mesh.castShadow = true
      mesh.customDepthMaterial = depth
      this.tiles.push({ mesh, nets })
      group.add(mesh)
    }
    return group
  }

  /** The mountains around, much coarser. */
  private country() {
    const front = this.city.def.frontier, lift = this.city.def.high ?? 1, { far: n, reach, x1, z1 } = this.city.def.grid, g = new T.PlaneGeometry(reach * 2, reach * 2, n - 1, n - 1).rotateX(-Math.PI / 2)
    const p = g.attributes.position as T.BufferAttribute, color = new Float32Array(p.count * 3), low = new T.Color('#97a269'), high = new T.Color('#5c6d48'), c = new T.Color()
    for (let i = 0; i < p.count; i++) {
      const h = this.city.far[i], edge = reach * 2 / n, inside = Math.abs(p.getX(i)) < x1 - edge && Math.abs(p.getZ(i)) < z1 - edge
      const over = Math.abs(p.getX(i)) < x1 + edge && Math.abs(p.getZ(i)) < z1 + edge
      p.setY(i, inside ? -90 : h <= 1 ? -12 : over ? Math.max(.4, h * .8 - 6) : h)
      c.lerpColors(low, high, Math.min(1, h / 160 / lift)).toArray(color, i * 3)
    }
    g.setAttribute('color', new T.BufferAttribute(color, 3))
    g.computeVertexNormals()
    const material = new T.MeshLambertMaterial({ vertexColors: true })
    material.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, { uYear: clock, uNoise: grain })
      shader.vertexShader = 'varying vec3 vPlace;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvPlace=position;')
      // The suburbs of the twentieth century, only as a texture of roofs.
      shader.fragmentShader = noise + 'varying vec3 vPlace;uniform float uYear;\n' + shader.fragmentShader.replace('#include <color_fragment>', /* glsl */`#include <color_fragment>
        vec2 p_=vPlace.xz;float c_=cloud(p_/700.);
        diffuseColor.rgb*=.84+.32*cloud(p_/330.);
        float town=smoothstep(1900.,1965.,uYear)*smoothstep(${(75 * lift).toFixed(1)},${(35 * lift).toFixed(1)},vPlace.y)*smoothstep(26000.,9000.,length(p_))*smoothstep(.3,.45,c_);
        float t_=hash(floor(p_/26.)),wide=max(fwidth(p_.x),fwidth(p_.y));
        vec3 roofs=mix(pow(vec3(.66,.61,.53),vec3(2.2)),t_<.4?pow(vec3(.66,.40,.30),vec3(2.2)):pow(vec3(.72,.70,.66),vec3(2.2)),.6*clamp(1.6-wide/22.,0.,1.));
        ${front ? /* glsl */`
        // Forest until the companies cleared it, coffee until the frost, then soya, wheat and maize.
        float cut_=smoothstep(0.,2.,uYear-${front.from.toFixed(1)}-22.*cloud(p_/2600.)+vPlace.x*.0004),bare_=smoothstep(1.,6.,uYear-${front.frost.toFixed(1)}),plot_=hash(floor(p_/vec2(420.,330.)+cloud(p_/1500.)*3.));
        vec3 woods_=pow(vec3(.22,.34,.17),vec3(2.2))*(.8+.4*c_),coffee_=pow(vec3(.40,.38,.23),vec3(2.2)),field_=pow(plot_<.5?vec3(.47,.60,.30):plot_<.75?vec3(.72,.66,.38):vec3(.60,.40,.28),vec3(2.2));
        diffuseColor.rgb=mix(woods_,mix(coffee_,field_,bare_)*(.85+.3*c_),cut_*smoothstep(.2,.34,noise(p_/900.)+.25));
        town=smoothstep(1965.,2010.,uYear)*smoothstep(.62,.7,cloud(p_/1900.+4.))*smoothstep(26000.,9000.,length(p_));` : ''}
        diffuseColor.rgb=mix(diffuseColor.rgb,roofs,town*.85);`)
    }
    return new T.Mesh(g, material)
  }

  private sea(uniforms: Record<string, T.IUniform>) {
    const material = new T.MeshLambertMaterial()
    material.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, uniforms)
      shader.vertexShader = 'varying vec2 vAt;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt=position.xz;')
      shader.fragmentShader = noise + heights + 'varying vec2 vAt;\n' + shader.fragmentShader.replace('#include <map_fragment>', /* glsl */`
        float near=max(abs(vAt.x/uGrid.x),abs(vAt.y/uGrid.y))<1.?smoothstep(-6.,-.2,heightAt(vAt)):0.;
        vec3 deep=pow(vec3(.33,.48,.50),vec3(2.2)),shore=pow(vec3(.52,.64,.57),vec3(2.2));
        float wide=max(fwidth(vAt.x),fwidth(vAt.y));
        float ripple=(cloud(vAt/vec2(26.,11.))-.5)*clamp(1.4-wide/9.,0.,1.)*.16+(cloud(vAt/900.)-.5)*.22;
        diffuseColor.rgb=mix(deep,shore,near)*(1.+ripple);`)
    }
    const { inland, grid: { reach, x1, z1 } } = this.city.def
    const mesh = new T.Mesh(new T.PlaneGeometry(...inland ? [x1 * 2, z1 * 2] as const : [reach * 2, reach * 2] as const).rotateX(-Math.PI / 2), material)
    mesh.receiveShadow = true
    return mesh
  }
}
