import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { glazed, glassBounds } from './window-light.js'
import { kitchenView } from './door-glass.js'
import { beyondDoors } from './dining-return.js'

// This is scenery, never part of the surveyed shell, lighting masks or collision
// graph. Generate it locally so no street imagery or location has to be sent.
const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)
const yAxis = V(0, 1, 0)
const tau = Math.PI * 2

function gardenMesh(geometry, material, parent) {
  const mesh = new T.Mesh(geometry, material)
  mesh.raycast = () => {}
  parent.add(mesh)
  return mesh
}

// Daylight in the garden is independent of the room's blinds. All garden
// surfaces use the same sun vector as the ray test on the television.
const sky = `
uniform vec3 sunDir, beam;
uniform float daylight;
float random3(vec3 p) {
  p = fract(p*vec3(.1569,.2668,.3952));
  p += dot(p,p.yxz+32.454);
  return fract((p.x+p.y)*p.z);
}
float pattern(vec3 p) {
  vec3 i=floor(p), u=fract(p);
  u=u*u*(3.-2.*u);
  vec3 dx=vec3(1.,0.,0.),dy=dx.zxy,dz=dx.yzx;
  return mix(mix(mix(random3(i),random3(i+dx),u.x),mix(random3(i+dy),random3(i+dx+dy),u.x),u.y),
             mix(mix(random3(i+dz),random3(i+dz+dx),u.x),mix(random3(i+dz+dy),random3(i+1.),u.x),u.y),u.z);
}
vec3 lightFromSky(vec3 rgb, float distanceOut) {
  vec3 haze=mix(vec3(.35,.48,.5),vec3(1.,.92,.68),beam.r*.16);
  float mist=smoothstep(.4,14.,distanceOut)*.155+.009;
  return mix(rgb,haze,mist)*mix(vec3(.009,.018,.039),vec3(1.33,1.39,1.32),daylight);
}
`
const output = `
#include <tonemapping_fragment>
#include <colorspace_fragment>
`
function outdoorMaterial(uniforms, name, vertexShader, fragmentShader, options = {}) {
  return new T.ShaderMaterial({
    name,
    uniforms,
    vertexShader,
    fragmentShader: sky + fragmentShader + output + '}',
    ...options,
  })
}

const shootVertex = `
attribute vec3 root,tip,widthAxis,pigment;
attribute vec2 cover;
varying vec3 P,N,albedo;
varying vec2 blade,shade;
void main() {
  vec3 up = normalize(cross(widthAxis,tip));
  if(up.y<0.)up=-up;
  float u=position.x, v=position.y;
  float arch=v*(1.-v)*.29-.076*abs(u);
  P=root+tip*v+widthAxis*u+up*length(tip)*arch;
  N=normalize(up+.39*u*normalize(widthAxis)+(v*2.-1.)*.33*normalize(tip));
  albedo=pigment;
  shade=cover;
  blade=vec2(u,v);
  gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
}`
const shootPixel = `
varying vec3 P,N,albedo;
varying vec2 blade,shade;
void main(){
  vec3 n=normalize(N),v=normalize(cameraPosition-P);
  float t=blade.y, u=blade.x;
  float serration=.012*abs(fract(t*18.+u*.34)-.5);
  float leafWidth=1.11*sqrt(max(.0,1.-pow(abs(2.*t-1.),1.2)));
  if(abs(u)>.19&&abs(u)>leafWidth+serration)discard;
  float incident=dot(n,sunDir);
  float transmit=smoothstep(-.68,.36,-dot(v,sunDir));
  float tip=smoothstep(.32,1.,t);
  float canopy=mix(.19,1.,shade.x);
  float fleck=smoothstep(.34,.64,pattern((P-sunDir*dot(P,sunDir))*3.6+sunDir*1.57));
  float open=clamp(canopy*.61+fleck*.67-.178,0.,1.);
  vec3 subsurface=mix(vec3(.87,1.,.73),vec3(1.43,1.23,.644),transmit);
  vec3 azure=vec3(.78,.97,1.13)*(.61+.33*n.y);
  vec3 diffuse=azure*(.31+.96*canopy)+open*beam*subsurface*(.43+.72*abs(incident)+.14*tip);
  float fresnel=1.-abs(dot(v,n));
  float fade=1.-smoothstep(.056,.38,fwidth(t));
  float leafDots=pattern(P*187.6);
  float patches=pattern(P*52.1);
  float glint=pow(clamp(dot(reflect(-sunDir,n),v),0.,1.),26.);
  float rib=0.;
  if(fade>.0) {
    float mid=1.-smoothstep(.004,.052,abs(u));
    float line=abs(fract(8.*t-.82*abs(u)+.14*sin(u*3.))-.5);
    rib=.42*mid+.27*(1.-smoothstep(.012,.094,line))*(1.-abs(u));
    rib+=.26*(leafDots-.5)+.32*(patches-.5);
  }
  vec3 leaf=albedo*(.83+.22*tip+rib*fade+.1*abs(u)+.1*shade.y)*diffuse;
  leaf+=open*beam*glint*(.07+fresnel*.069)+vec3(.012,.028,.034)*fresnel*canopy;
  leaf+=diffuse*vec3(.031,.016,.002)*smoothstep(.64,.84,leafDots*.68+patches*.32)*fade;
  gl_FragColor=vec4(lightFromSky(leaf,distance(cameraPosition,P)),1.);
`
const stemVertex = `
attribute vec3 pigment;
varying vec3 P,N,bark;
varying vec2 grain;
void main(){
 P=position;
 N=normal;
 bark=pigment;
 grain=uv;
 gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
}`
const stemPixel = `
varying vec3 P,N,bark;
varying vec2 grain;
void main(){
  float d=pattern(P*vec3(3.,2.5,4.));
  float r=pattern(vec3(grain*vec2(84.,13.),d*4.6));
  float fine=pattern(P*86.);
  float lichen=smoothstep(.55,.69,d*.68+fine*.32);
  vec3 ink=mix(bark,vec3(.19,.24,.132),lichen*.61);
  vec3 n=normalize(N);
  float scatter=smoothstep(.27,.65,pattern((P-sunDir*dot(P,sunDir))*3.6+sunDir*1.57));
  vec3 col=ink*(.57+.51*r+.56*fine)*(vec3(.67,.76,.87)+scatter*beam*max(.0,dot(sunDir,n)));
  gl_FragColor=vec4(lightFromSky(col,distance(cameraPosition,P)),1.);
`

// Branches are tapered tubes. Every leaf is a small curved blade, with a
// persistent root, midrib vector and cross-grain across its width.
function trees(parent, dims, u, balcony, openKitchen) {
  const compact = matchMedia('(pointer:coarse)').matches
  let seed = 159974
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const span = (a, b) => a + (b - a) * random()
  const dir = (a, y, r = 1) => V(Math.cos(a) * r, y, Math.sin(a) * r)
  const leaves = outdoorMaterial(u, 'Canopy · living leaves', shootVertex, shootPixel, {
    side: T.DoubleSide,
  })
  const trunk = outdoorMaterial(u, 'Canopy · bark', stemVertex, stemPixel, { side: T.DoubleSide })
  const { W, D } = dims
  const positions = [],
    normals = [],
    barks = [],
    indices = [],
    uvs = []
  const roots = [],
    tips = [],
    colours = [],
    widths = [],
    shade = []
  function unobstructed(p) {
    if (openKitchen && p.x < W - 1.25 && p.z >= D && p.z < D + 4.95 && p.y < 2.85) return false
    if (p.x >= -0.38 && p.x <= W + 0.38 && p.z >= -0.38 && p.z <= D + 0.38) return false
    return (
      !balcony || p.x < W - 2.38 || p.z < D - 1.81 || p.x > W + 1.72 || p.z > D + 1.87 || p.y > 2.68
    )
  }
  function stem(start, end, r0, r1, tint) {
    const lead = end.clone().sub(start)
    const len = lead.length()
    lead.normalize()
    const a = V()
      .crossVectors(lead, Math.abs(lead.y) > 0.96 ? V(1, 0, 0) : yAxis)
      .normalize()
    const b = V().crossVectors(lead, a)
    const count = r0 > 0.028 ? 10 : r0 > 0.009 ? 6 : 3
    const first = positions.length / 3
    for (let i = 0; i <= count; i++) {
      const t = (tau * i) / count
      const n = a.clone().multiplyScalar(Math.cos(t)).addScaledVector(b, Math.sin(t))
      const radius = 1 + 0.08 * Math.cos(3 * t) + 0.057 * Math.sin(5 * t)
      for (let j = 0; j < 2; j++) {
        const p = (j === 0 ? start : end).clone().addScaledVector(n, radius * (j === 0 ? r0 : r1))
        positions.push(p.x, p.y, p.z)
        normals.push(n.x, n.y, n.z)
        barks.push(0.121 * tint, 0.089 * tint, 0.063 * tint)
        uvs.push(t * (j === 0 ? r0 : r1), j * len)
      }
      const k = first + i * 2
      if (i > 0) indices.push(k - 2, k - 1, k, k, k - 1, k + 1)
    }
  }
  const blade = (start, delta, axis, col, sun) => {
    roots.push(start.x, start.y, start.z)
    tips.push(delta.x, delta.y, delta.z)
    widths.push(axis.x, axis.y, axis.z)
    colours.push(...col)
    shade.push(sun, random())
  }
  const leaf = (base, a, sz, light, kind) => {
    const width = sz * span(0.162, 0.31)
    const delta = dir(a, span(-0.66, 0.89), 1).normalize().multiplyScalar(sz)
    const side = dir(a + Math.PI / 2, span(-0.81, 0.81))
      .normalize()
      .multiplyScalar(width)
    const g = span(0.068, 0.166) * (0.51 + light * 0.74)
    const col =
      kind === 1
        ? [g * span(0.32, 0.59), g, g * span(0.34, 0.53)]
        : kind === 2
          ? [g * span(0.48, 0.86), g, g * span(0.148, 0.27)]
          : [g * span(0.31, 0.75), g, g * span(0.11, 0.25)]
    blade(base, delta, side, col, light)
  }
  const bloom = (p, angle) => {
    for (let i = 0; i < 25; i++) {
      const a = angle + span(-1.25, 1.25)
      const size = span(0.029, 0.081)
      const axis = dir(a + Math.PI / 2, span(-1, 1), 1)
        .normalize()
        .multiplyScalar(span(0.003, 0.007))
      const color = span(0.38, 0.83)
      blade(
        p,
        dir(a, span(-0.54, 1.22), 1).normalize().multiplyScalar(size),
        axis,
        [color, 0.004 + random() * 0.034, 0.012 + random() * 0.028],
        0.9,
      )
    }
  }
  function twig(base, angle, extent, kind, light) {
    if (!unobstructed(base)) return
    const end = base.clone().add(dir(angle, span(-0.4, 1.56)).normalize().multiplyScalar(extent))
    if (!unobstructed(end)) return
    stem(base, end, 0.0045, 0.0016, 0.75)
    for (let i = 0; i < 9; i++) {
      const p = base.clone().lerp(end, 0.14 + 0.103 * i)
      leaf(p, angle + Math.cos(i * 3.07) * span(0.47, 1.56), span(0.098, 0.189), light, kind)
    }
    if (kind === 1 && random() > 0.935) bloom(end, angle)
  }
  function tree(x, z, height, spread, kind) {
    let base = V(x, -2.37, z)
    let curve = span(0, tau)
    const count = 11
    const trunkWidth = spread * span(0.063, 0.096)
    for (let h = 0; h < count; h++) {
      const f = h / count
      const next = base.clone().add(dir(curve, (height + 2.37) / count, span(0.075, 0.19)))
      curve += span(-1.3, 1.3)
      if (!unobstructed(next)) break
      stem(base, next, trunkWidth * (1 - f) * 1.05, trunkWidth * (1.01 - f - 1 / count), 0.95)
      if (f > 0.14) {
        const phi = curve + h * 2.38
        const width = spread * span(0.78, 1.13) * (1 - f * f * 0.97)
        const rad = trunkWidth * (1 - f) * 0.41
        let from = next
        for (let b = 0; b < 4; b++) {
          const p = from.clone().add(dir(phi + span(-0.39, 0.39), span(0.06, 0.42), width * 0.246))
          if (!unobstructed(p)) break
          stem(from, p, rad * (1 - 0.219 * b) + 0.006, rad * (0.79 - 0.219 * b) + 0.005, 0.83)
          for (let k = 0; k < 3; k++) {
            const a = phi + (k - 1) * 1.36 + span(-0.64, 0.64)
            const q = p.clone().add(dir(a, span(-0.16, 0.69), span(0.21, 0.51)))
            if (!unobstructed(q)) continue
            stem(p, q, 0.011, 0.004, span(0.7, 1.31))
            let exposure = span(0.06, 0.56) + (0.09 * b + 0.3 * f)
            if (k === 1 || f > 0.6) exposure += 0.09
            for (let j = 0; j < 5; j++) {
              const d = a + j * 2.4
              twig(
                p.clone().lerp(q, 0.25 + 0.187 * j),
                d,
                span(0.18, 0.4),
                kind,
                Math.min(1, exposure),
              )
            }
          }
          from = p
        }
      }
      base = next
    }
    flush()
  }

  if (balcony) {
    tree(W + 3.53, D + 0.67, 3.98, 2.03, 1)
    tree(W + 3.15, D - 1.05, 4.2, 1.94, 1)
    tree(W + 0.9, D + 3.11, 3.32, 1.53, 0)
    tree(W - 1.6, D + 3.82, 4.6, 2.2, 2)
    tree(W + 2.36, 1.48, 4.7, 1.84, 0)
    tree(W + 1.16, -0.89, 3.33, 1.41, 2)
    tree(3.47, -1.97, 4.48, 1.59, 0)
    tree(1.06, -2.98, 3.07, 1.96, 1)
    tree(W + 3.91, -1.31, 4.71, 2.01, 0)
    tree(W + 1.82, D + 4.15, 3.01, 1.87, 0)
  } else {
    for (const [i, o] of dims.openings.filter(glazed).slice(0, 6).entries()) {
      const { origin, u: along, inward } = wallBasis(o.side, dims)
      const p = origin
        .addScaledVector(along, (o.near + o.far) / 2 + 0.29)
        .addScaledVector(inward, -2.21)
      tree(p.x, p.z, 4, 1.6, i % 3)
    }
  }
  // Lower layer of climbing shrubs hides the foot of the trees.
  for (const o of dims.openings.filter(glazed).slice(0, 8)) {
    const { origin, u: along, inward } = wallBasis(o.side, dims)
    for (let k = 0; k < 28; k++) {
      const p = origin
        .clone()
        .addScaledVector(along, span(o.near - 0.52, o.far + 0.52))
        .addScaledVector(inward, -span(0.71, 1.83) - (o.type === 'deck' ? 1 : 0))
      p.y = -1.68
      const q = p.clone().add(dir(span(0, tau), span(1.36, 2.37), 0.16))
      if (!unobstructed(q)) continue
      stem(p, q, 0.017, 0.006, 0.62)
      for (let j = 0; j < 10; j++)
        twig(q.clone().lerp(p, j * 0.062), j * 2.397, 0.31, k % 2 === 0 ? 2 : 0, span(0.24, 0.87))
    }
    flush()
  }
  function flush() {
    if (!positions.length) return
    const wood = new T.BufferGeometry()
    for (const [key, values] of Object.entries({
      position: positions,
      normal: normals,
      pigment: barks,
      uv: uvs,
    }))
      wood.setAttribute(key, new T.Float32BufferAttribute(values, key === 'uv' ? 2 : 3))
    wood.setIndex(indices)
    gardenMesh(wood, trunk, parent)
    const bladeGeo = new T.InstancedBufferGeometry()
    bladeGeo.setAttribute(
      'position',
      new T.Float32BufferAttribute(
        [
          0, 0, 0, -0.76, 0.23, 0, 0, 0.23, 0, 0.76, 0.23, 0, -1, 0.54, 0, 0, 0.54, 0, 1, 0.54, 0,
          -0.64, 0.79, 0, 0, 0.79, 0, 0.64, 0.79, 0, 0, 1, 0,
        ],
        3,
      ),
    )
    // Keep the same planting and silhouette on a phone, using one fewer
    // cross-section on each side of the midrib.
    bladeGeo.setIndex(
      compact
        ? [0, 1, 2, 0, 2, 3, 1, 4, 5, 1, 5, 2, 2, 5, 6, 2, 6, 3, 4, 10, 5, 5, 10, 6]
        : [
            0, 1, 2, 0, 2, 3, 1, 4, 5, 1, 5, 2, 2, 5, 6, 2, 6, 3, 4, 7, 8, 4, 8, 5, 5, 8, 9, 5, 9,
            6, 7, 10, 8, 8, 10, 9,
          ],
    )
    for (const [key, values] of Object.entries({
      root: roots,
      tip: tips,
      widthAxis: widths,
      pigment: colours,
      cover: shade,
    }))
      bladeGeo.setAttribute(
        key,
        new T.InstancedBufferAttribute(new Float32Array(values), key === 'cover' ? 2 : 3),
      )
    bladeGeo.instanceCount = roots.length / 3
    wood.computeBoundingSphere()
    bladeGeo.boundingSphere = wood.boundingSphere.clone()
    bladeGeo.boundingSphere.radius += 0.34
    gardenMesh(bladeGeo, leaves, parent)
    for (const array of [
      positions,
      normals,
      barks,
      indices,
      uvs,
      roots,
      tips,
      colours,
      widths,
      shade,
    ])
      array.length = 0
  }
}
function wallBasis(side, { W, D }) {
  const [x, z, dx, dz] = {
    back: [0, 0, 1, 0],
    right: [W, 0, 0, 1],
    front: [W, D, -1, 0],
    left: [0, D, 0, -1],
  }[side]
  return { origin: V(x, 0, z), u: V(dx, 0, dz), inward: V(-dz, 0, dx) }
}

// The wraparound balcony is illustrative. Its origin and tracks follow the
// two door openings. The parapet and post sit outside the light-testing shell.
const porchVertex = `
varying vec3 P,N;
void main(){
 P=position;
 N=normal;
 gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
}`
const porchPixel = `
varying vec3 P,N;
uniform vec3 balconyCorner;
void main(){
  vec3 n=normalize(N),v=normalize(cameraPosition-P);
  vec3 q=P-balconyCorner;
  float face=max(0.,dot(sunDir,n));
  float e=max(.0,dot(v,n));
  float grain=pattern(q*6.);
  float noise=pattern(q*61.);
  float tooth=pattern(q*369.);
  float gi=.71+.11*n.y;
  float spec=pow(max(.0,dot(reflect(-sunDir,n),v)),36.);
  float edge=1.-e;
  float post=max(abs(q.x)-.109,abs(q.z)-.106);
  float pocket=1.-.42*exp(-max(0.,post)*14.);
  float soot=1.-.43*exp(-max(0.,P.y+.048)*17.);
  float skywell=1.-.22*exp(-max(.0,2.45-P.y)*8.);
  vec3 base;
  float weight;
  #ifdef PLANKS
    float plank=floor((q.x+.044)/.093);
    float cx=fract((q.x+.044)/.093);
    float wash=pattern(vec3(plank*3.7,q.z*.71,.94));
    float rings=pattern(vec3((q.x+wash*.014)*145.,q.z*1.9,plank*.3));
    float streak=pattern(vec3((q.x+grain*.0012+rings*.001)*900.,q.z*19.,plank*.63));
    float pore=smoothstep(.3,.8,streak)*smoothstep(.21,.84,noise);
    float joint=min(cx,1.-cx);
    float rim=1.-smoothstep(.0,.092,joint);
    float wood=(.51+.32*rings+.22*grain+.32*wash+.14*streak+.12*pore);
    base=mix(vec3(.173,.119,.087),vec3(.216,.19,.178),wash)*wood;
    base*=.61+.39*smoothstep(.0,.081,joint);
    base+=.025*rim;
    // Paired stainless heads along each joist, with dark pilot holes.
    vec2 holes=vec2((abs(cx-.5)-.255)*.093,(fract((q.z-.071)/.432)-.5)*.432);
    float d=length(holes),aa=max(.0002,fwidth(d));
    float screw=1.-smoothstep(.0022-aa*.71,.0025+aa*.71,d);
    base*=1.-.54*(1.-smoothstep(.002,.0046,d));
    base+=vec3(.185,.177,.134)*screw*step(.00045,min(abs(holes.x),abs(holes.y)));
    gi*=pocket*(1.-.61*exp(-abs(q.x)*12.))*(1.-.36*exp(-abs(q.z)*11.));
    float wallGap=min(q.x+2.615,q.z+1.499);
    gi*=1.-.54*exp(-max(.0,wallGap)*16.);
    // Gaps expose the dark drainage layer beneath the joists.
    base*=mix(.053,1.,smoothstep(-.165,-.087,P.y));
    weight=.43;
  #elif defined(ALLOY)
    base=vec3(.69,.7,.68)*(.87+.08*noise+.11*tooth);
    gi*=soot*pocket*skywell;
    weight=1.;
  #elif defined(GUARD)
    base=vec3(.26,.62,.58);
    gi*=.79;
    weight=.7;
  #else
    float dust=.86+.12*grain+.07*noise+.10*tooth;
    float render=mix(pattern(q*127.),.5,smoothstep(.0034,.012,length(fwidth(q))));
    float pock=mix(pattern(q*408.),.5,smoothstep(.0018,.006,length(fwidth(q))));
    float pore=smoothstep(.46,.8,render*.43+pock*.57);
    base=vec3(.731,.701,.627)*dust*(.77+.42*render+.13*tooth-.24*pore);
    float ground=1.-.128*exp(-abs(P.y+.04)*5.);
    float cornerOcclusion=1.-.23*exp(-max(.0,abs(q.z)-.104)*19.)*step(q.z,-.10);
    gi*=soot*skywell*ground*cornerOcclusion*mix(.89,1.04,smoothstep(-.2,1.75,P.y));
    weight=.18;
  #endif
  // Covered deck. Project the fascia and column towards the ground.
  vec3 top=q+sunDir*max(0.,2.47-P.y)/max(.06,sunDir.y);
  float fromEave=max(top.x-.22,top.z-1.39);
  float clear=smoothstep(-.075,.094,fromEave);
  vec2 horizontal=sunDir.xz/max(.0001,length(sunDir.xz));
  vec2 ray=q.xz+horizontal*max(.0,-dot(q.xz,horizontal));
  clear*=smoothstep(.089,.164,length(ray));
  float spray=smoothstep(.14,.8,pattern((P-sunDir*dot(P,sunDir))*4.1));
  vec3 sun=beam*clear*(.64+.36*spray);
  vec3 color=base*(gi*vec3(.986,1.046,1.18)+sun*face);
  color+=weight*(spec*sun*.16+pow(edge,4.)*vec3(.046,.063,.078));
  float alpha=1.;
  #ifdef GUARD
    alpha=.074+.33*pow(edge,4.);
  #endif
  gl_FragColor=vec4(lightFromSky(color,distance(P,cameraPosition)),alpha);
`
function terrace(parent, { W, D }, u, openKitchen) {
  const x = W + 1.42,
    z = D - 0.015
  const local = { ...u, balconyCorner: { value: V(x, 0, z) } }
  const bin = {}
  function box(key, w, h, d, X, Y, Z, bevel = 0.002) {
    const piece = bevel
      ? new RoundedBoxGeometry(w, h, d, 1, bevel)
      : new T.BoxGeometry(w, h, d).toNonIndexed()
    ;(bin[key] ??= []).push(piece.translate(X, Y, Z))
  }
  for (let i = openKitchen ? -29 : -28; i <= 1; i++) {
    const center = x + 0.093 * i + 0.0025,
      near = center < W + 0.098 ? D + 0.105 : D - 1.59
    const far = D + 1.48
    box('PLANKS', 0.089, 0.032, far - near, center, -0.065, (near + far) / 2, 0.0026)
  }
  // Joists in the gaps between the boards.
  for (let k = 0; k < 7; k++) {
    const s = z + 0.287 - 0.432 * (k - 3)
    box('PLANKS', s > D ? 2.63 : 1.44, 0.082, 0.064, x - (s > D ? 1.23 : 0.65), -0.121, s, 0)
  }
  box('PLANKS', 2.75, 0.022, 1.35, x - 1.242, -0.18, D + 0.787, 0)
  box('PLANKS', 1.43, 0.022, 1.7, x - 0.624, -0.18, D - 0.738, 0)
  box('STUCCO', 0.218, 2.72, 0.211, x, 1.114, z, 0.006)
  box('STUCCO', 0.129, 1.094, 1.62, x - 0.018, 0.422, z - 0.876, 0.005)
  box('STUCCO', 0.154, 0.045, 1.629, x - 0.018, 0.985, z - 0.876, 0.006)
  box('STUCCO', 0.195, 2.72, 0.198, x, 1.114, z + 1.416, 0.005)
  box('STUCCO', 1.52, 0.112, 3.39, x - 0.567, 2.519, z - 0.096, 0.004)
  box('STUCCO', 1.56, 0.112, 1.49, W - (openKitchen ? 0.545 : 0.679), 2.517, D + 0.857, 0.004)
  box('STUCCO', 0.19, 0.154, 3.35, x + 0.067, 2.417, z - 0.11, 0.003)
  for (let j = 0; j < 2; j++) {
    const right = j === 0
    const span = right ? 1.233 : 2.62
    const cx = right ? x : x - 1.41
    const cz = right ? z + 0.708 : z + 1.415
    const slab = (key, w, h, d, y, bevel = 0.002) =>
      box(key, right ? d : w, h, right ? w : d, cx, y, cz, bevel)
    slab('ALLOY', span + 0.056, 0.046, 0.061, 1.079, 0.009)
    slab('ALLOY', span, 0.077, 0.056, 0.051, 0.004)
    slab('GUARD', span, 1.002, 0.014, 0.554, 0)
    for (let k = 0; k <= (right ? 1 : 2); k++) {
      box(
        'ALLOY',
        0.055,
        1.12,
        0.051,
        right ? x : cx + ((k - 1) * span) / 2,
        0.498,
        right ? cz + (k - 0.5) * span : cz,
        0.005,
      )
    }
  }
  // Plastered return protects the open side of the balcony.
  box('STUCCO', 1.412, 1.08, 0.134, W + 0.781, 0.42, z - 1.566, 0.005)
  box('STUCCO', 1.42, 0.05, 0.154, W + 0.781, 0.981, z - 1.566, 0.007)
  if (!openKitchen) box('STUCCO', 0.148, 1.07, 1.33, x - 2.689, 0.42, z + 0.76, 0.005)
  for (const [key, pieces] of Object.entries(bin)) {
    const options = {
      defines: { [key]: 1 },
      transparent: key === 'GUARD',
      depthWrite: key !== 'GUARD',
    }
    const material = outdoorMaterial(local, 'Deck · ' + key, porchVertex, porchPixel, options)
    gardenMesh(mergeGeometries(pieces), material, parent)
  }
}

// A shallow dining area beyond the double doors, visible also through
// the patterned glass. Only the far glazing faces the garden.
function kitchen(parent, { W, H, D, openings }, u, doors) {
  const x = W - 1.34,
    w = x + 4.06,
    h = H - 0.083,
    d = 4.65
  const pieces = []
  function panel(X, Y, Z, a, b, c, swatch, radius = .002) {
    const piece = radius > .003
      ? new RoundedBoxGeometry(a, b, c, 1, radius)
      : new T.BoxGeometry(a, b, c).toNonIndexed()
    part(piece.translate(X, Y, Z), swatch)
  }
  function part(piece, swatch) {
    const values = new Float32Array(piece.attributes.position.count).fill(swatch)
    piece.setAttribute('swatch', new T.BufferAttribute(values, 1))
    pieces.push(piece)
  }
  panel(-w / 2, -0.022, d / 2, w + 0.09, 0.04, d + 0.04, 1)
  panel(-w / 2, h + 0.025, d / 2, w + 0.09, 0.05, d + 0.04, 0)
  panel(-w - 0.025, h / 2, d / 2, 0.05, h + 0.04, d + 0.09, 0)
  panel(-w / 2, h / 2, d + 0.025, w + 0.076, 0.07 + h, 0.05, 0)
  // Partial return, glazed to the deck.
  panel(0, h / 2, 0.107, 0.094, h, 0.214, 0)
  panel(0, h / 2, 1.36 + (d - 1.36) / 2, 0.094, h, d - 1.36, 0)
  panel(0, (1.97 + h) / 2, 0.787, 0.094, h - 1.964, 1.18, 0)
  for (const z of [0.214, 0.787, 1.36]) panel(-0.013, 0.985, z, 0.097, 1.982, 0.063, 3)
  for (const y of [0.046, 1.937]) panel(-0.013, y, 0.787, 0.086, 0.08, 1.13, 3)
  for (const y of [0.044, h - 0.032]) {
    panel(-w / 2, y, d - 0.009, w, 0.089, 0.02, 2)
    panel(-w + 0.009, y, d / 2, 0.02, 0.089, d, 2)
    const start = y > 1 ? 0.015 : 1.36
    panel(-0.054, y, (start + d) / 2, 0.02, 0.089, d - start, 2)
  }
  beyondDoors({ panel, part, w, d, h })
  // Aluminium threshold between the two rooms.
  const { near, far } = openings.find((o) => o.key === 'kitchen')
  panel(W - x - (near + far) / 2, 0.002, 0.116, far - near, 0.008, 0.033, 4)
  const material = outdoorMaterial(
    {
      ...u,
      limit: { value: V(w, h, d) },
      // Hinge position and vector along the current leaf, in dining coordinates.
      doorLeft: { value: new T.Vector4() },
      doorRight: { value: new T.Vector4() },
      roomLight: { value: 0 },
    },
    'Kitchen return',
    `
 attribute float swatch;
 varying float face;
 varying vec3 Q,N,ray;
 void main(){
    Q=position;
    N=normal;
    face=swatch;
    ray=(modelMatrix*vec4(position,1.)).xyz-cameraPosition;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
 }`,
    `
 varying float face;
 varying vec3 Q,N,ray;
 uniform vec3 limit;
 uniform vec4 doorLeft,doorRight;
 uniform float roomLight;
 float gapToLeaf(vec4 leaf) {
   vec2 p=Q.xz-leaf.xy;
   float t=clamp(dot(p,leaf.zw)/max(.001,dot(leaf.zw,leaf.zw)),0.,1.);
   return length(p-t*leaf.zw);
 }
 float aperture(vec2 hit,float b){
   vec2 d=abs(hit-vec2(.97,.787));
   vec2 pad=vec2(.885,.52);
   vec2 gate=1.-smoothstep(pad-b,pad+b,d);
   return gate.x*gate.y*smoothstep(.022-b,.044+b,d.y);
 }
 void main(){
    vec3 n=normalize(N);
    vec3 toLight=vec3(-Q.x,1.2-Q.y,.787-Q.z);
    vec3 fromSide=vec3(-Q.x-2.,1.-Q.y,-Q.z);
    float reach=max(.0,dot(n,normalize(toLight)))/(1.+.51*dot(toLight,toLight));
    float spill=max(.0,dot(n,normalize(fromSide)))/(1.+.66*dot(fromSide,fromSide));
    vec3 edges=min(Q+vec3(limit.x,0.,0.),vec3(.0,limit.yz)-Q);
    edges+=abs(n);
    float dist=min(edges.x,min(edges.y,edges.z));
    float ao=(1.-.35*exp(-16.*max(.0,dist)))*(.81+.19*smoothstep(.08,1.8,Q.y));
    float key=aperture(Q.yz-sunDir.yz*Q.x/max(.01,sunDir.x),.054)*smoothstep(.03,.18,sunDir.x);
    float rough=pattern(Q*354.)-.5;
    float grain=pattern(Q*vec3(15.,78.,11.))*.18+.045*rough;
    float grain2=pattern(Q*vec3(38.,7.,54.))*.14+.042*rough;
    vec3 color=vec3(.75,.665,.544)*(1.+.08*rough);
    float shine=.0;
    if(face>.5 && face<1.5){
      vec2 st=(Q.xz+.71)/.45;
      vec2 joint=abs(fract(st)-.5);
      float aa=clamp(length(fwidth(st)), .0007,.017);
      float edge=1.-smoothstep(.003-aa*.48,.003+.69*aa,min(joint.x,joint.y));
      vec3 p=vec3(Q.xz*5.,.87);
      float variation=pattern(p)*.1+pattern(p*8.)*.08+random3(vec3(floor(st+.5),1.))*.12;
      color=vec3(.43,.43,.414)*(.875+variation+.09*rough-.26*edge);
      vec3 reflected=reflect(normalize(ray),n);
      shine=aperture(Q.yz-reflected.yz*Q.x/max(.01,reflected.x),.21)*smoothstep(.02,.31,reflected.x)*.091*(1.-edge);
      if(Q.x > -3.75) color=vec3(.30,.223,.17)*(1.+.27*rough);
      vec2 base = max(abs(Q.xz-vec2(-limit.x+2.46,2.84))-vec2(.41,1.06),vec2(0.));
      ao*=1.-.64*exp(-9.*length(base));
    }
    if(face>1.5)color=vec3(.86,.81,.72);
    if(face>2.5)color=vec3(.039,.041,.043);
    if(face>3.5)color=vec3(.533,.547,.561);
    if(face>4.5)color=vec3(.119,.054,.024)*(.97+grain2);
    if(face>5.5)color=vec3(.435,.243,.132)*(.95+grain+grain2);
    if(face>6.5)color=vec3(.821,.799,.735);
    if(face>7.5)color=vec3(.626,.525,.394)*(1.+rough*.16);
    if(face>8.5)color=vec3(.663,.595,.498)*(1.+rough*.03);
    if(face>9.5)color=vec3(.186,.248,.126);
    if(face>10.5)color=vec3(.91,.184,.036);
    if(face>11.5 && face<12.5){
      vec3 p=vec3(Q.xy-normalize(ray).xy*1.4,5.);
      float plant=.54*pattern(p*3.)+.24*pattern(p*11.)+.22*pattern(p*32.);
      float foliage=plant+.13*pattern(p*97.);
      float sky=smoothstep(.49,.62,foliage*.54+.51*(Q.y-.97));
      color=mix(mix(vec3(.027,.084,.018),vec3(.21,.323,.129),foliage),
          vec3(.65,.85,1.03),sky);
      shine=.57*color.g;
      color=mix(vec3(.024,.044,.088)+color*.037,color*2.1,daylight);
    }
    if(face>12.5){
      vec2 patternUV=abs(Q.xz+vec2(1.66,-2.26));
      float band=min(.89-patternUV.x,1.18-patternUV.y);
      vec2 repeatUV=patternUV*vec2(2.75,2.57);
      float diamond=dot(abs(fract(repeatUV)-.5),vec2(1.));
      float border=abs(fract(band*14.)-.5);
      float motif=mix(abs(diamond-.33),border,1.-smoothstep(.12,.135,band));
      float aa=clamp(fwidth(motif),.01,.34);
      float weave=1.-smoothstep(.055-aa,.055+aa,motif);
      color=mix(vec3(.155,.048,.021),vec3(.439,.246,.138),weave*.63);
      color*=1.+.42*rough+.2*pattern(Q*41.);
      shine=0.;
    }
    // Contact shadows under the table, chair legs and vase. The annex is
    // drawn separately, outside the main room's ambient occlusion pass.
    if(Q.y<.024 && n.y>.9){
      vec2 pos=abs(Q.xz-vec2(-1.74,2.47));
      vec2 chair=abs(pos-vec2(.688,.347));
      float foot=min(length(abs(chair)-vec2(.18,.174)),length(pos-vec2(.419,.60)));
      float seat=length(max(chair-vec2(.19,.22),0.));
      float table=length(max(pos-vec2(.44,.64),0.));
      ao*=(1.-.64*exp(-31.*foot))*(1.-.30*exp(-7.*seat))*(1.-.54*exp(-4.4*table));
      ao*=.54+.46*smoothstep(.0,.23,limit.z-Q.z-.75);
      float gap=min(gapToLeaf(doorLeft),gapToLeaf(doorRight));
      ao*=1.-.72*exp(-18.*max(.0,gap-.018));
    }
    if(face>5.5 && face<6.5 && n.y>.9){
      vec2 vase=Q.xz-vec2(-1.76,2.22);
      ao*=1.-.68*exp(-17.*max(length(vase)-.076,.0));
      ao*=1.-.34*exp(-6.*length((vase+vec2(.03,.08))*vec2(1.,.5)));
    }
    if(face>4.5 && face<8.5 && Q.y<.69) ao*=.67+.33*smoothstep(.0,.61,Q.y);
    vec3 windowDir=vec3(-.94,1.59,limit.z)-Q;
    float rim=max(.0,dot(n,normalize(windowDir)))/(1.+.28*dot(windowDir,windowDir));
    float skylight=smoothstep(.01,.87,n.y)*.19+smoothstep(.0,2.19,Q.y)*.105;
    vec3 secondary=vec3(-2.05,1.23,limit.z-.26)-Q;
    ao*=1.-.28*exp(-6.*length(secondary*vec3(1.,.46,1.)));
    vec3 indirect=vec3(.235,.206,.175)+reach*vec3(1.33,1.35,1.42)+.57*spill+.92*rim+skylight;
    if(face<.5 && n.z<-.9) indirect*=.71+.46*smoothstep(.18,2.25,Q.y);
    vec3 day=indirect+beam*max(.0,dot(n,sunDir))*key;
    // A small pool of light on the other side travels through the open
    // half of the doorway. Keep the far windows dark at night.
    float middle=(doorLeft.x+doorRight.x)*.5;
    float left=smoothstep(middle-.27,middle+.27,Q.x);
    float ajar=mix(doorRight.w,doorLeft.w,left)/max(.01,length(doorLeft.zw));
    vec3 via=vec3(middle,1.25,0.)-Q;
    float bounce=(.08+ajar)*(.13+max(.0,dot(n,normalize(via))))/(1.+1.91*dot(via,via));
    vec3 radiance=mix(vec3(.055,.045,.04),day,daylight);
    radiance+=bounce*(daylight*vec3(.25,.24,.20)+roomLight*vec3(.7,.47,.24));
    gl_FragColor=vec4(ao*color*radiance+daylight*shine,1.);
 `,
  )
  const annex = gardenMesh(mergeGeometries(pieces), material, parent)
  annex.position.set(x, 0, D)
  const { doorLeft, doorRight, roomLight } = material.uniforms
  const updateThreshold = (lit) => {
    roomLight.value = Number(!!lit)
    for (const leaf of doors.pair.leaves) {
      const [tx, tz] = leaf.tip(doors.amount[leaf.key])
      const edge = leaf.key === 'left' ? doorLeft : doorRight
      edge.value.set(leaf.x - x, leaf.z - D, tx - leaf.x, tz - leaf.z)
    }
  }
  return { mesh: annex, updateThreshold }
}

// Replace the close, blurred environment only once the larger background is
// ready. The HDR stays in memory for lighting and reflective materials.
function horizon(parent, dims, u, outside, schedule) {
  const globe = outside.children[0]
  const viewGarden = { value: null }
  const skyReady = { value: 0 }
  const material = outdoorMaterial(
    { ...u, viewGarden },
    'Garden beyond the trees',
    `
 varying vec2 uv0;
 varying vec3 ray;
 void main(){
   uv0=uv;
   ray=position;
   gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
 }`,
    `
 varying vec2 uv0;
 varying vec3 ray;
 uniform sampler2D viewGarden;
 void main(){
   vec3 d=normalize(ray);
   vec3 tx=texture2D(viewGarden,uv0).rgb;
   vec3 skyHigh=vec3(.37,.655,1.24);
   vec3 skyLow=vec3(1.17,1.21,1.12);
   vec3 heavens=mix(skyLow,skyHigh,smoothstep(.1,.9,d.y));
   float glow=pow(max(0.,dot(sunDir,d)),19.);
   heavens+=beam*(.24*glow);
   float sunlit=smoothstep(.05,.52,length(beam));
   vec3 backlight=tx*mix(vec3(1.28,1.43,1.48),vec3(1.65,1.85,1.84),sunlit);
   backlight=mix(backlight,vec3(.29,.42,.41),.036);
   backlight=mix(backlight,heavens,smoothstep(.1,.86,d.y)*.56);
   backlight+=glow*vec3(.34,.3,.23)*smoothstep(-.31,.31,d.y);
   vec3 night=vec3(.004,.009,.024)*(.56+.44*d.y)+tx*vec3(.006,.011,.019);
   gl_FragColor=vec4(mix(night,backlight,daylight),1.);
 `,
    { side: T.BackSide, depthWrite: false },
  )
  const sphere = gardenMesh(new T.SphereGeometry(21, 80, 42), material, parent)
  sphere.position.set(dims.W / 2, 1.15, dims.D / 2)
  sphere.renderOrder = -42
  sphere.visible = false
  let requested = false
  const load = () => {
    if (requested) return
    requested = true
    new T.TextureLoader().load(
      import.meta.env.BASE_URL + 'surfaces/garden_nook_4k.jpg',
      (t) => {
        t.colorSpace = T.SRGBColorSpace
        t.wrapS = T.RepeatWrapping
        t.anisotropy = 2
        viewGarden.value = t
        skyReady.value = 1
        globe.visible = false
        sphere.visible = true
        schedule()
      },
      undefined,
      () => {
        /* retain the small HDR backdrop on an interrupted connection */
      },
    )
  }
  return { viewGarden, skyReady, load }
}

// An off-axis camera reflected through each wall, bounded by its window
// rectangle. Turning in place never invalidates these projections.
function paneViews({ objects, dims, renderer, scene, schedule }, garden, background) {
  const walls = [],
    panes = []
  const panelVisible = { value: 1 }
  const float = renderer.extensions.has('EXT_color_buffer_float')
  const frustum = new T.Frustum(),
    matrix = new T.Matrix4()
  const pos = V()
  for (const side of ['back', 'right', 'front', 'left']) {
    const object = objects['wall-' + side]
    if (!object) continue
    const openings = dims.openings.filter((o) => o.side === side && glazed(o))
    if (!openings.length) continue
    const basis = wallBasis(side, dims),
      { origin, u } = basis
    const l = Math.min(...openings.map((o) => o.near)),
      r = Math.max(...openings.map((o) => o.far)),
      b = Math.min(...openings.map((o) => o.bottom ?? 0)),
      t = Math.max(...openings.map((o) => o.top))
    const width = r - l,
      height = t - b
    const limit = renderer.domElement.width < 810 ? 690 : 1190
    const scale = Math.min(338, limit / Math.max(width, height))
    const lens = new T.PerspectiveCamera()
    const wall = {
      ...basis,
      l,
      r,
      b,
      t,
      object,
      lens,
      eye: V(1e3, 0, 0),
      bounds: [],
      key: null,
      target: null,
      pixels: [Math.max(32, Math.round(width * scale)), Math.max(32, Math.round(height * scale))],
      image: { value: null },
      enabled: { value: 0 },
    }
    const planeBounds = { value: new T.Vector4(l, b, r, t) }
    const track = { value: new T.Vector4(origin.x, origin.z, u.x, u.z) }
    object.updateWorldMatrix(true, true)
    object.traverse((mesh) => {
      const source = mesh.material
      if (!/^(Window glass|Low-iron glass)$/.test(source?.name)) return
      const bounds = new T.Box3().setFromObject(mesh)
      const centre = bounds.getCenter(V()).sub(origin).dot(u)
      const o = openings.find((o) => o.near <= centre && centre <= o.far)
      if (!o) return
      const a = glassBounds(o)
      const glass = source.clone()
      glass.onBeforeCompile = source.onBeforeCompile
      glass.customProgramCacheKey = source.customProgramCacheKey
      glass.windowLayer = {
        windowImage: wall.image,
        hasReflection: wall.enabled,
        panelVisible,
        track,
        planeBounds,
        paneBounds: { value: new T.Vector4(a.near, a.bottom, a.far, a.top) },
        divider: { value: new T.Vector2(a.bar, a.half) },
        skyReady: background.skyReady,
        viewGarden: background.viewGarden,
      }
      mesh.material = glass
      mesh.renderOrder = 5
      panes.push(mesh)
      wall.bounds.push({ bounds, index: dims.openings.indexOf(o) })
    })
    if (wall.bounds.length) walls.push(wall)
  }
  function reflect(w, eye) {
    const { inward, origin, lens, l, r, t, b } = w
    if (!w.target) {
      w.target = new T.WebGLRenderTarget(...w.pixels, {
        type: float ? T.HalfFloatType : T.UnsignedByteType,
        minFilter: T.LinearFilter,
        magFilter: T.LinearFilter,
        generateMipmaps: false,
      })
      w.image.value = w.target.texture
    }
    const delta = pos.copy(eye).sub(origin)
    const y = eye.y,
      x = delta.dot(w.u)
    const d = Math.max(0.032, delta.dot(inward) + 0.051)
    lens.position.copy(eye).addScaledVector(inward, -2 * d)
    lens.lookAt(pos.copy(lens.position).add(inward))
    lens.near = d
    lens.far = d + 45
    lens.projectionMatrix.makePerspective(x - r, x - l, t - y, b - y, d, d + 45)
    lens.projectionMatrixInverse.copy(lens.projectionMatrix).invert()
    lens.updateMatrixWorld()
    renderer.setRenderTarget(w.target)
    renderer.render(scene, lens)
    w.enabled.value = 1
    w.eye.copy(eye)
  }
  let last = -Infinity,
    timer = 0,
    pending = false
  return (s, camera, light, shadow, lightingDirty, showPanel) => {
    panelVisible.value = Number(showPanel)
    if (!camera.isPerspectiveCamera) {
      for (const w of walls) w.enabled.value = 0
      return
    }
    if (lightingDirty === true) for (const w of walls) w.key = null
    // Let Three update the comparison depth sampler in the primary pass
    // first. This also invalidates cached views when the room is edited.
    if (shadow && renderer.shadowMap.enabled && (!shadow.map || shadow.needsUpdate)) {
      if (!pending) for (const w of walls) w.key = null
      const defer = !pending || !shadow.map
      pending = true
      schedule()
      if (defer) return
    } else pending = false
    const eye = camera.position
    matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    frustum.setFromProjectionMatrix(matrix)
    const live = walls.filter(
      (w) =>
        w.object.visible &&
        w.bounds.some(
          ({ bounds, index }) => !light?.panes?.[index]?.blocked && frustum.intersectsBox(bounds),
        ),
    )
    if (!live.length) return
    const key = [
      light?.az,
      light?.alt,
      light?.openArea,
      showPanel,
      s.size,
      s.centre,
      s.tvTilt,
      s.wall,
      s.cabinet,
      s.base,
      s.audio,
      s.model,
      s.preset,
      background.skyReady.value,
      JSON.stringify(s.coverings),
      JSON.stringify(s.finishes),
      JSON.stringify(s.points),
      JSON.stringify(s.people),
    ].join('|')
    const dirty = live.filter((w) => w.key !== key || w.eye.distanceToSquared(eye) > 0.00027)
    for (const w of live) w.enabled.value = w.target ? 1 : 0
    if (!dirty.length) return
    const elapsed = performance.now() - last
    if (elapsed < 62 && dirty.every((w) => !!w.target)) {
      if (!timer)
        timer = window.setTimeout(() => {
          timer = 0
          schedule()
        }, 67 - elapsed)
      return
    }
    const oldTarget = renderer.getRenderTarget()
    const shadows = renderer.shadowMap.autoUpdate
    const active = panes.filter((m) => m.visible)
    const shown = garden.visible
    renderer.shadowMap.autoUpdate = false
    garden.visible = false
    for (const mesh of active) mesh.visible = false
    try {
      last = performance.now()
      for (const w of dirty.slice(0, 2)) {
        reflect(w, eye)
        w.key = key
      }
      if (dirty.length > 2) schedule()
    } finally {
      renderer.setRenderTarget(oldTarget)
      renderer.shadowMap.autoUpdate = shadows
      garden.visible = shown
      for (const mesh of active) mesh.visible = true
    }
  }
}

// Black aluminium glazing beads, rubber seals, drainage tracks and opening
// hardware. Work in the wall's own coordinates, then preserve its GLB pivot.
function metalwork(objects, dims) {
  const coated = new T.MeshStandardMaterial({
    name: 'Graphite bead',
    color: '#454b49',
    roughness: 0.41,
    metalness: 0.36,
  })
  const nickel = new T.MeshStandardMaterial({
    name: 'Satin window hardware',
    color: '#acafa8',
    roughness: 0.36,
    metalness: 0.68,
  })
  const rubber = new T.MeshStandardMaterial({
    name: 'Sash perimeter seals',
    color: '#1c201f',
    roughness: 0.83,
  })
  const enamel = new T.MeshStandardMaterial({
    name: 'High-build enamel',
    color: '#ede7d8',
    roughness: 0.47,
  })
  for (const side of ['back', 'right', 'front', 'left']) {
    const wall = objects['wall-' + side]
    const panes = dims.openings.filter((o) => o.side === side && glazed(o))
    if (!wall || !panes.length) continue
    wall.traverse((mesh) => {
      const m = mesh.material
      if (/^(Bronze window sections|Graphite powder coat)$/.test(m?.name)) {
        m.color.set('#3e4443')
        m.roughness = 0.35
        m.metalness = 0.27
      }
    })
    const { inward, origin } = wallBasis(side, dims)
    const group = new T.Group()
    group.name = 'Sash details'
    group.position.copy(origin)
    group.rotation.y = Math.atan2(inward.x, inward.z)
    const batch = new Map()
    const box = (material, x, y, z, w, h, d, r = 0.001, a = 0) => {
      if (w <= 0 || h <= 0 || d <= 0) return
      const geo = r
        ? new RoundedBoxGeometry(w, h, d, 1, r)
        : new T.BoxGeometry(w, h, d).toNonIndexed()
      if (!batch.has(material)) batch.set(material, [])
      batch.get(material).push(geo.rotateZ(a).translate(x, y, z))
    }
    for (const o of panes) {
      const a = glassBounds(o)
      const door = o.type === 'deck'
      const t = a.top,
        b = a.bottom
      const yc = (t + b) / 2
      const xc = (o.far + o.near) / 2,
        w = o.far - o.near
      // Tracks for both sliding leaves are staggered by 35 mm.
      for (let i = 0; i < 2; i++) {
        const l = i === 0 ? a.near : a.bar + a.half
        const r = i === 0 ? a.bar - a.half : a.far
        const z = door ? -0.071 + 0.035 * i : o.division ? -0.068 : -0.015
        for (const sign of [-1, 1]) {
          const x = sign === 1 ? r : l
          const y = sign === 1 ? t : b
          box(coated, x + sign * 0.002, yc, z + 0.016, 0.011, t - b, 0.018, 0.0017)
          box(rubber, x - sign * 0.0032, yc, z + 0.007, 0.006, t - b, 0.012, 0.002)
          box(coated, (l + r) / 2, y + sign * 0.002, z + 0.016, r - l, 0.011, 0.018, 0.0017)
          box(rubber, (l + r) / 2, y - sign * 0.0032, z + 0.007, r - l, 0.006, 0.012, 0.002)
        }
      }
      if (door) {
        for (const z of [-0.013, -0.051, -0.101]) {
          box(rubber, xc, 0.052, z, w - 0.04, 0.004, 0.016, 0)
          box(nickel, xc, 0.056, z - 0.004, w - 0.04, 0.008, 0.004)
        }
        for (const h of [0.858, 1.041]) {
          box(coated, xc + 0.027, h, 0.006, 0.03, 0.043, 0.01, 0.004)
          box(nickel, xc + 0.027, h + 0.014, 0.012, 0.004, 0.004, 0.002, 0.001)
          box(coated, xc + 0.027, h, 0.033, 0.021, 0.027, 0.019, 0.004)
        }
        box(coated, xc + 0.027, 0.9495, 0.034, 0.019, 0.184, 0.018, 0.006)
        box(rubber, xc + 0.027, 0.948, 0.044, 0.011, 0.144, 0.003)
        box(nickel, xc + 0.035, 0.95, 0.042, 0.002, 0.143, 0.002)
      } else if (o.division) {
        for (const side of [-1, 1]) {
          box(coated, a.bar + 0.026 * side, yc, -0.036, 0.008, t - b, 0.011, 0.0014)
          box(rubber, a.bar + 0.019 * side, yc, -0.038, 0.003, t - b, 0.004, 0.001)
        }
        box(rubber, xc, b - 0.011, -0.033, w - 0.057, 0.006, 0.017)
        box(enamel, xc, b - 0.012, -0.009, w - 0.056, 0.008, 0.032, 0.002)
        const direction = o.division < 0.5 ? -1 : 1
        const latch = a.bar + direction * 0.095
        box(coated, latch, b - 0.005, -0.023, 0.067, 0.022, 0.024, 0.004)
        box(rubber, latch, b + 0.003, -0.006, 0.03, 0.019, 0.044, 0.003)
        box(
          coated,
          latch + direction * 0.059,
          b + 0.012,
          0.012,
          0.116,
          0.014,
          0.026,
          0.005,
          0.04 * direction,
        )
        box(nickel, latch + direction * 0.005, b + 0.009, 0.025, 0.006, 0.006, 0.004, 0.002)
        box(nickel, latch + direction * 0.067, b + 0.017, 0.024, 0.082, 0.0014, 0.003)
      }
    }
    for (const [material, geometry] of batch) {
      const mesh = gardenMesh(mergeGeometries(geometry), material, group)
      mesh.receiveShadow = true
    }
    wall.attach(group)
  }
}

export function dressGarden({ scene, objects, dims, schedule, outside, renderer, doors }) {
  if (!dims.openings.some(glazed)) return () => {}
  const garden = new T.Group()
  garden.name = 'Balcony and canopy'
  garden.visible = false
  scene.add(garden)
  const u = { sunDir: { value: V() }, beam: { value: V() }, daylight: { value: 1 } }
  const balcony =
    dims.openings.some((o) => o.key === 'return' && o.side === 'right') &&
    dims.openings.some((o) => o.key === 'deck' && o.side === 'front')
  const openKitchen = balcony && !!doors
  const annex = openKitchen && kitchen(garden, dims, u, doors)
  const updateGlass = annex && kitchenView(renderer, doors.glass, outside)
  metalwork(objects, dims)
  const sun = scene.children.find((o) => o.isDirectionalLight && o.castShadow)
  const foreground = new T.Group()
  garden.add(foreground)
  const background = horizon(garden, dims, u, outside, schedule)
  // The reflection captures see the distant garden through the opposite
  // windows, without having to submit the leaves or deck again.
  const views = paneViews({ objects, dims, scene, renderer, schedule }, foreground, background)
  let populated = false
  return (s, cam, mode, light, lightingDirty, showPanel = true) => {
    garden.visible = cam.isPerspectiveCamera === true
    if (mode !== '2d') background.load()
    if (mode === '2d') return views(s, cam, light, null, false, showPanel)
    if (garden.visible && !populated) {
      trees(foreground, dims, u, balcony, openKitchen)
      if (balcony) terrace(foreground, dims, u, openKitchen)
      populated = true
    }
    const axis = u.sunDir.value
    if (sun) axis.subVectors(sun.position, sun.target.position).normalize()
    else axis.set(1, 0.155, -0.28).normalize()
    const elev = light ? (light.alt * Math.PI) / 180 : Math.asin(axis.y)
    u.daylight.value = light ? T.MathUtils.smoothstep(elev, -0.156, 0.176) : 1
    const high = T.MathUtils.smoothstep(elev, 0, 0.53)
    u.beam.value
      .set(3.6, 1.66 + 1.43 * high, 0.69 + 1.81 * high)
      .multiplyScalar(T.MathUtils.smoothstep(elev, -0.02, 0.18))
    if (updateGlass && doors.group.visible) {
      annex.updateThreshold(s.roomLights)
      updateGlass(annex.mesh, u, s.roomLights, doors.amount)
    }
    if (!garden.visible) return views(s, cam, light, null, false, showPanel)
    views(s, cam, light, sun?.shadow, lightingDirty, showPanel)
  }
}
