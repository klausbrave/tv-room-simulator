import * as T from 'three'

// A half-metre repeat. Draw the little sprays in millimetres so the dye
// follows the same scale over the tabletop, its skirt and folded corners.
function botanical() {
  const tile = 468,
    canvas = document.createElement('canvas')
  canvas.width = canvas.height = 1536
  const g = canvas.getContext('2d')
  let seed = 91873
  const rnd = () => (seed = (1664525 * seed + 1013904223) >>> 0) / 4294967296
  const span = (a, b) => a + (b - a) * rnd()
  const pick = (a) => a[Math.floor(rnd() * a.length)]
  const tau = Math.PI * 2
  g.scale(canvas.width / tile, canvas.height / tile)
  g.fillStyle = '#095937'
  g.fillRect(0, 0, tile, tile)
  g.lineCap = 'round'
  g.lineJoin = 'round'

  function stroke(x, y, a, b, c, d, ink, w) {
    g.beginPath()
    g.moveTo(x, y)
    g.quadraticCurveTo(a, b, c, d)
    g.strokeStyle = ink
    g.lineWidth = w
    g.stroke()
  }
  function spot(x, y, r, ink) {
    g.beginPath()
    g.ellipse(x, y, 1.12 * r, r, 0.2, 0, tau)
    g.fillStyle = ink
    g.fill()
  }
  function leaf(x, y, a, h, ink) {
    g.save()
    g.translate(x, y)
    g.rotate(a)
    g.scale(h, h)
    g.beginPath()
    g.moveTo(0, 0)
    g.bezierCurveTo(-0.25, -0.29, -0.06, -0.78, 0.27, -1)
    g.quadraticCurveTo(0.31, -0.4, 0, 0)
    g.fillStyle = ink
    g.fill()
    stroke(0, 0, -0.06, -0.4, 0.21, -0.84, '#164c35', 0.047)
    g.restore()
  }
  function flower(x, y, r, family) {
    // Cream daisies, scarlet poppies, buttercups and blue florets.
    const palette = [
      ['#fff9dd', '#dfdedd', '#c9c7b2', '#cf781d'],
      ['#f12842', '#fb9285', '#9d1734', '#481329'],
      ['#ffdf68', '#fff2af', '#e58c32', '#9f6626'],
      ['#779ccf', '#bbd9f9', '#4565ac', '#f6d581'],
    ][family]
    g.save()
    g.translate(x, y)
    g.rotate(rnd() * tau)
    g.scale(r, r * span(0.72, 1))
    const count = family === 0 ? 9 : 5,
      d = family === 0 ? 0.17 : 0.38
    for (let i = 0; i < count; i++) {
      g.rotate(tau / count)
      const l = span(0.77, 1.1)
      g.beginPath()
      g.moveTo(0, -0.08)
      g.bezierCurveTo(-d, -0.21, -1.49 * d, -l, -0.42 * d, -l)
      g.lineTo(0.03, -l * 0.926)
      g.bezierCurveTo(1.1 * d, -1.2 * l, 1.78 * d, -0.45, 0, -0.08)
      g.fillStyle = palette[i % 3 === 1 ? 1 : 0]
      g.fill()
      stroke(0, -0.17, d * 0.3, -0.38, -0.13 * d, -0.61 * l, palette[2], 0.069)
    }
    spot(0, 0, 0.24, palette[3])
    for (let i = 0; i < 5; i++) spot(span(-0.21, 0.21), span(-0.23, 0.22), 0.073, '#fedc83')
    g.restore()
  }
  function spray(type) {
    const leafInk = pick(['#729665', '#a2ae70', '#73a78c', '#468468', '#d2cd84'])
    const stalk = pick(['#9fb57a', '#e1cc92', '#75ad8c'])
    const side = pick([-1, 1])
    stroke(-2, 12, side * 6, -3, 0, -12, stalk, 0.58)
    for (let i = 0; i < 5; i++) {
      const a = (i % 2 ? 1 : -1) * side
      leaf(
        side * 2 - i * 0.16,
        9 - 4 * i,
        a * span(0.72, 1.36),
        span(6.8, 12),
        i % 2 ? leafInk : '#57937b',
      )
    }
    stroke(1, 5, side * 11, 1, side * 9, -2, stalk, 0.49)
    flower(side * 9, -3, span(2.2, 4.5), type === 0 ? 2 : 0)
    if (type === 3) {
      flower(-5, -8, 4.5, 3)
      flower(4, -14, 4.7, 3)
    }
    flower(0, -10, span(4.55, 7.7), type)
  }
  // Replaying the exact random sequence across the boundary prevents a
  // straight seam when a stem or blossom crosses a repeat.
  function stamp(x, y, margin, draw) {
    const initial = seed
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++) {
        const X = x + tile * i,
          Y = y + tile * j
        if (X < -margin || X > tile + margin || Y < -margin || Y > tile + margin) continue
        g.save()
        g.translate(X, Y)
        seed = initial
        g.rotate(rnd() * tau)
        draw()
        g.restore()
      }
  }
  for (let i = 0; i < 960; i++)
    stamp(rnd() * tile, rnd() * tile, 16, () => {
      leaf(0, 0, 0.3, span(4, 12), pick(['#196345', '#347251', '#3b775f', '#386b43']))
    })
  const n = 14
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      const x = ((i + 0.5 + span(-0.23, 0.23)) * tile) / n,
        y = ((j + 0.5 + span(-0.26, 0.26)) * tile) / n
      stamp(x, y, 33, () => {
        const f = span(0.72, 1.22)
        g.scale(f, f)
        spray(pick([0, 0, 0, 0, 1, 1, 1, 2, 2, 3]))
      })
      stamp(((i + span(-0.21, 0.21)) * tile) / n, ((j + span(-0.21, 0.21)) * tile) / n, 14, () => {
        const ink = pick(['#c6b574', '#f7dfc1', '#b9cdc6'])
        stroke(1, 4, -2, 0, 1, -5, ink, 0.4)
        for (let k = 0; k < 5; k++) {
          spot((k % 2 ? 1 : -1) * span(1.1, 2.1), 3.5 - k * 2.1, span(0.56, 1.38), ink)
        }
      })
    }
  const t = new T.CanvasTexture(canvas)
  t.colorSpace = T.SRGBColorSpace
  t.wrapS = t.wrapT = T.RepeatWrapping
  t.repeat.setScalar(1000 / tile)
  t.anisotropy = 8
  return t
}

// Coordinates are distances on the uncut fabric. The two overhangs meet
// in a single continuous skirt, carried through the corners by three flutes.
const halfX = 0.246,
  halfZ = 0.589,
  round = 0.0115
const dropX = [0.196, 0.159],
  dropZ = [0.17, 0.206]
const { PI, abs, sin, cos, sqrt, exp, min, max } = Math
function stations(half, negative, positive) {
  const samples = []
  const fold = [0.001, 0.003, 0.006, 0.009, 0.012, 0.015, 0.018, 0.022]
  const side = (length) => [
    ...fold,
    ...Array.from({ length: 20 }, (_, i) => 0.022 + ((i + 1) * (length - 0.038)) / 20),
    ...[0.011, 0.008, 0.006, 0.004, 0.002, 0.001, 0].map((i) => length - i),
  ]
  const n = Math.ceil((2 * half) / 0.0115)
  for (const d of side(negative).reverse()) samples.push(-half - d)
  for (let i = 0; i <= n; i++) samples.push(half * ((2 * i) / n - 1))
  for (const d of side(positive)) samples.push(half + d)
  return samples
}
function drape() {
  const xs = stations(halfX, ...dropX),
    zs = stations(halfZ, ...dropZ)
  const pos = [],
    uv = [],
    idx = [],
    dye = []
  for (let j = 0; j < zs.length; j++)
    for (let i = 0; i < xs.length; i++) {
      const x = xs[i],
        z = zs[j],
        ax = abs(x),
        az = abs(z),
        sx = Math.sign(x),
        sz = Math.sign(z)
      const u = max(0, ax - halfX),
        v = max(0, az - halfZ)
      const r = Math.hypot(u, v)
      const a = Math.atan2(v, u)
      const turned = min(r / round, PI / 2)
      const length = max(0, r - (round * PI) / 2)
      const m = length / 0.187
      const pinch = sin(2 * a)
      const side = x + 1.13 * z
      const phase = side * 34 + 1.52 * sin(19.3 * side + m * 0.34)
      const loose = 0.071 + 0.052 * sin(phase) + 0.016 * sin(side * 68 + 1.24 * m)
      const billow = 0.225 - 0.15 * cos(a * 12 + 0.54 * m * sx) + 0.054 * cos(a * 6 + 0.42 * m)
      const flutter = (1 - pinch) * loose + sqrt(max(0, pinch)) * billow
      // Limit the flare to the photographed desk footprint as the excess
      // material folds under itself, preserving the length of each fold.
      const slack = 0.049 * Math.tanh((length * flutter * (1 - 0.15 * sin(m * 4.1))) / 0.049)
      const flare = slack / max(0.0001, length)
      const seam = min(x - xs[0], xs.at(-1) - x, z - zs[0], zs.at(-1) - z)
      const curl = 0.0009 * exp(-seam * 410) - 0.00026 * exp(-abs(seam - 0.006) * 900)
      const reach = round * sin(turned) + slack + curl
      const skew = a - 0.24 * pinch * cos(a * 2 + m) * m
      const px = min(ax, halfX) + reach * cos(skew),
        pz = min(az, halfZ) + reach * sin(skew)
      const fall = round * (1 - cos(turned)) + length * sqrt(max(0.1, 1 - flare * flare))
      const top = sin(43 * x + 6 * cos(z * 9.4)) * 0.00054 + 0.0004 * sin(29 * z + 6 * sin(x * 13))
      const ridge =
        0.00055 * cos(side * 134 + sin(12 * x)) * exp(-abs(max(ax - halfX, az - halfZ)) * 12)
      const sag = length * (0.023 * cos(18 * side + 0.32) + 0.018 * sin(34 * side))
      const h = 0.71661 + top + ridge - fall - sag
      pos.push(sx * px, h, sz * pz)
      uv.push(x, z)
      const ambient =
        1 - max(0, m) * (0.021 + 0.372 * pinch * (0.5 + 0.5 * cos(a * 12 + 0.54 * m * sx)))
      dye.push(max(0, ambient), seam)
      if (i && j) {
        const f = j * xs.length + i,
          e = f - xs.length
        idx.push(e - 1, f - 1, e, f - 1, f, e)
      }
    }
  const fabric = new T.BufferGeometry()
  fabric.setIndex(idx)
  fabric.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  fabric.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  fabric.setAttribute('tailoring', new T.Float32BufferAttribute(dye, 2))
  fabric.computeVertexNormals()
  return fabric
}

// The monitor foot, keyboard, pad, case and speaker are fixed to this
// desk in the model. Their small contact patches move with it.
const printShader = `
varying vec4 cotton;
uniform sampler2D fleck;
float gap(vec2 p, vec2 box, float r){
  return length(max(abs(p)-box+r,vec2(0.)))-r;
}
`
const weave = `
 vec2 d=cotton.xy;
 float mm=length(fwidth(d))*1000.;
 float nearYarn=1.-smoothstep(.21,.93,mm);
 vec3 fibres=texture2D(fleck,d*11.).rgb-.5;
 float variation=texture2D(fleck,d*.391).b-.5;
 vec2 dyeDrift=fibres.xy*.00056+vec2(variation*.00036);
 diffuseColor*=texture2D(map,vMapUv+dyeDrift);
 if(!gl_FrontFacing) diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.11,.124,.073),.3);
 float yarnX=cos(10710.*d.x+fibres.b*.88);
 float yarnY=cos(11750.*d.y+fibres.r*.94);
 float weave=.215*(yarnX+yarnY)+.12*sin(5355.*d.x)*sin(5875.*d.y);
 float slub=texture2D(fleck,d*vec2(.64,3.65)).r-.5;
 float textureHeight=slub*.26+nearYarn*weave+.47*fibres.b+.182*fibres.g+.123*fibres.r;
 float seam=cotton.w;
 float hem=1.-smoothstep(.0059,.0066,seam);
 float crease=exp(-abs(seam-.0062)*1400.);
 float line=exp(-abs(seam-.0048)*3600.);
 float thread=1.-smoothstep(.25,.48,abs(fract((d.x+d.y)*299.)-.5));
 float stitch=line*thread*(1.-smoothstep(.5,2.8,mm));
 diffuseColor.rgb*=1.+textureHeight+.12*variation-.33*hem-.34*crease;
 float end=max(d.y-${halfZ + dropZ[1]},-d.y-${halfZ + dropZ[0]});
 float border=smoothstep(-.009,-.008,end);
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.76,.667,.49)*(1.+textureHeight-.32*crease),border);
 diffuseColor.rgb+=vec3(.29,.215,.124)*stitch;
 textureHeight+=.36*stitch-.49*crease;
 float contact=min(
   min(gap(d-vec2(.1107,.0192),vec2(.081,.109),.004),
       gap(d-vec2(-.095,-.022),vec2(.053,.146),.004)),
   min(min(gap(d-vec2(-.069,.2105),vec2(.078,.071),.002),
       gap(d-vec2(.0297,-.367),vec2(.066,.067),.014)),
       length(d-vec2(.061,.407))-.05)
 );
 float dist=max(0.,contact);
 float cottonAo=cotton.z*(1.-.56*exp(-dist*280.)-.26*exp(-dist*41.));
`
function calico() {
  const bits = new Uint8Array(256 * 256 * 4)
  let seed = 1990
  for (let k = 0; k < bits.length; k++) {
    seed = (1664525 * seed + 1013904223) >>> 0
    bits[k] = seed >>> 24
  }
  const fleck = new T.DataTexture(bits, 256, 256)
  fleck.wrapS = fleck.wrapT = T.RepeatWrapping
  fleck.magFilter = T.LinearFilter
  fleck.minFilter = T.LinearMipmapLinearFilter
  fleck.generateMipmaps = true
  fleck.needsUpdate = true
  const mat = new T.MeshStandardMaterial({
    map: botanical(),
    side: T.DoubleSide,
    roughness: 0.887,
    name: 'Green botanical cotton',
  })
  mat.customProgramCacheKey = () => 'botanical-cotton-1'
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.fleck = { value: fleck }
    shader.vertexShader =
      'attribute vec2 tailoring; varying vec4 cotton;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n cotton=vec4(uv,tailoring);',
      )
    shader.fragmentShader =
      printShader +
      shader.fragmentShader
        .replace('#include <map_fragment>', weave)
        .replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
    vec2 knot=vec2(dFdx(textureHeight),dFdy(textureHeight));
    normal=normalize(normal-vec3(.37*knot,0.));`,
        )
        .replace(
          '#include <opaque_fragment>',
          `
    vec3 eye=isOrthographic?vec3(0.,0.,1.):normalize(vViewPosition);
    float rim=pow(1.-clamp(abs(dot(eye,normal)),0.,1.),4.);
    outgoingLight=(outgoingLight+rim*.13*sqrt(max(vec3(.0),outgoingLight)))*cottonAo;
    #include <opaque_fragment>`,
        )
  }
  return mat
}

export function dressTablecloth(objects) {
  let material, geometry
  for (const object of Object.values(objects)) {
    const old = []
    let includesComputer = false
    object.traverse((child) => {
      if (child.material?.name === 'Green floral cloth') old.push(child)
      if (child.userData.id === 'computer') includesComputer = true
    })
    if (!old.length || !includesComputer) continue
    for (const mesh of old) {
      const edge = mesh.parent.children.find((o) => o.material?.name === 'Natural linen')
      edge?.removeFromParent()
      mesh.removeFromParent()
    }
    geometry ??= drape()
    material ??= calico()
    const cloth = new T.Mesh(geometry, material)
    cloth.castShadow = cloth.receiveShadow = true
    object.add(cloth)
  }
}
