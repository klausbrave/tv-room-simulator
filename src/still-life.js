import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { detail } from './detail.js'

const tau = Math.PI * 2,
  vector = (...v) => new T.Vector3(...v)
function material(name, color, roughness = 0.62, metalness = 0, kind) {
  const m = new T.MeshStandardMaterial({ name, color, roughness, metalness })
  if (kind) detail(m, kind)
  return m
}
function put(parent, element, x = 0, y = 0, z = 0) {
  parent.add(element)
  element.position.set(x, y, z)
  return element
}
function item(p, g, m, ...v) {
  const obj = put(p, new T.Mesh(g, m), ...v)
  obj.castShadow = obj.receiveShadow = true
  return obj
}
function turn(p, mat, pts, n = 64, ...v) {
  const shape = pts.map(([r, y]) => new T.Vector2(r, y))
  return item(p, new T.LatheGeometry(shape, n), mat, ...v)
}
function ring(p, mat, r, gauge, y) {
  const m = item(p, new T.TorusGeometry(r, gauge, 8, 72), mat, 0, y, 0)
  m.rotation.x = -Math.PI / 2
  return m
}
function board(parent, m, w, h, d, x, y, z, r = 0.0014) {
  return item(parent, new RoundedBoxGeometry(w, h, d, 2, r), m, x, y, z)
}
function combine(parent, material, geos) {
  const geo = mergeGeometries(geos)
  geos.forEach((g) => g.dispose())
  return item(parent, geo, material)
}
function tube(pts, r, count = 15) {
  return new T.TubeGeometry(
    new T.CatmullRomCurve3(pts.map((p) => vector(...p))),
    count,
    r,
    8,
    false,
  )
}
function generator(seed) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
}
function glaze(color, roughness = 0.24) {
  const m = material('Speckled stoneware', color, roughness)
  m.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying vec3 kiln;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nkiln=position;',
      )
    shader.fragmentShader =
      'varying vec3 kiln;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
    #include <color_fragment>
    vec3 p=kiln*440.;
    vec3 q=fract(floor(p)*vec3(.1031,.2197,.1973));
    q+=dot(q,q.yzx+19.73);
    float t=fract((q.x+q.y)*q.z);
    float speck=(1.-smoothstep(.1,.32,length(fract(p)-.5)))*step(.83,t);
    float keep=1.-smoothstep(.35,1.8,max(length(dFdx(p)),length(dFdy(p))));
    diffuseColor.rgb*=1.-.66*speck*keep+.017*sin(1717.*kiln.y)*keep;
   `,
      )
  }
  return m
}

function lamp(parent, metal) {
  const base = glaze('#64867b', 0.27),
    rim = material('Unfired clay', '#bc916d')
  const socket = material('Bronzed brass', '#614229', 0.28, 0.57)
  turn(parent, socket, [
    [0, 0],
    [0.085, 0],
    [0.093, 0.006],
    [0.093, 0.01],
    [0.091, 0.013],
    [0.077, 0.016],
    [0, 0.016],
  ])
  turn(parent, rim, [
    [0.075, 0.014],
    [0.075, 0.023],
    [0.068, 0.026],
    [0, 0.026],
  ])
  turn(
    parent,
    base,
    [
      [0.069, 0.023],
      [0.074, 0.025],
      [0.08, 0.029],
      [0.088, 0.04],
      [0.098, 0.06],
      [0.103, 0.084],
      [0.104, 0.109],
      [0.102, 0.13],
      [0.095, 0.148],
      [0.083, 0.167],
      [0.058, 0.19],
      [0.042, 0.206],
      [0.038, 0.214],
      [0.037, 0.233],
      [0.041, 0.236],
      [0.04, 0.245],
      [0.03, 0.25],
      [0, 0.25],
    ],
    96,
  )
  for (const [r, y] of [
    [0.089, 0.013],
    [0.077, 0.028],
    [0.038, 0.235],
    [0.033, 0.246],
  ])
    ring(parent, metal, r, 0.002, y)
  turn(parent, metal, [
    [0.033, 0.248],
    [0.033, 0.252],
    [0.02, 0.254],
    [0.013, 0.257],
    [0.013, 0.345],
    [0.032, 0.35],
    [0.023, 0.37],
    [0.026, 0.4],
    [0, 0.4],
  ])
  const wire = []
  for (let i = 0; i < 3; i++) {
    const a = (i * tau) / 3
    wire.push(
      tube(
        [
          [0, 0.398, 0],
          [Math.sin(a) * 0.046, 0.445, Math.cos(a) * 0.046],
          [Math.sin(a) * 0.131, 0.507, Math.cos(a) * 0.131],
        ],
        0.0017,
      ),
    )
  }
  combine(parent, metal, wire)
  const linen = material('Accordion linen', '#efd0a5', 0.86, 0, 'fabric')
  linen.side = T.DoubleSide
  linen.vertexColors = true
  // Real radial pleats, two fabric-bound rings, and a visible harp. Shade
  // transmits more of the bulb where the fabric is closest to the source.
  const shade = new T.CylinderGeometry(0.117, 0.183, 0.225, 216, 14, true)
  const pos = shade.attributes.position,
    values = []
  for (let i = 0; i < pos.count; i++) {
    const d = (i % 217) % 3 === 0 ? 0.0055 : -0.003
    const y = pos.getY(i),
      r = Math.hypot(pos.getX(i), pos.getZ(i))
    pos.setXYZ(i, (pos.getX(i) * (r + d)) / r, y, (pos.getZ(i) * (r + d)) / r)
    const v = (0.88 + 15 * d) * (1 - 0.26 * (y / 0.112) ** 2)
    values.push(v, v * 0.994, v * 0.95)
  }
  shade.setAttribute('color', new T.Float32BufferAttribute(values, 3))
  shade.computeVertexNormals()
  const skirt = item(parent, shade, linen, 0, 0.398, 0)
  const binding = material('Bias binding', '#eda86b', 0.65)
  ring(parent, binding, 0.116, 0.005, 0.51)
  ring(parent, binding, 0.183, 0.005, 0.286)
  const porcelain = material('Opal diffuser', '#ffedd3')
  const bulb = item(parent, new T.SphereGeometry(0.044, 36, 24), porcelain, 0, 0.397, 0)
  bulb.castShadow = false
  const emission = { value: 1 }
  contact(parent, 0.264, 0.264, 0, 0.0004, 0, true)
  const hook = linen.onBeforeCompile
  linen.customProgramCacheKey = () => 'accordion-fabric'
  linen.onBeforeCompile = (shader, renderer) => {
    hook(shader, renderer)
    shader.uniforms.bulbPower = emission
    shader.fragmentShader =
      'uniform float bulbPower;\n' +
      shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `
      #include <emissivemap_fragment>
      totalEmissiveRadiance+=vec3(2.65,1.32,.36)*pow(vColor.r,2.)*bulbPower;
    `,
      )
  }
  return (active) => {
    emission.value = active
    porcelain.emissive.setRGB(4.5, 3.8, 2.1).multiplyScalar(active)
    binding.emissive.setRGB(0.56, 0.26, 0.096).multiplyScalar(active)
    return skirt.getWorldPosition(vector())
  }
}

// Smaller pieces are modelled in local coordinates. They move as a unit
// with the table surface rather than becoming new obstacles in the planner.
function contact(parent, w, d, x, y, z, round = false) {
  const m = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { soft: { value: round ? 1 : 0 } },
    vertexShader: `varying vec2 mark;void main(){mark=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec2 mark;uniform float soft;
     void main(){
       vec2 q=abs(mark);
       float r=mix(max(q.x,q.y),length(q),soft);
       gl_FragColor=vec4(.014,.007,.003,.63*(1.-smoothstep(.63,1.,r)));
       #include <tonemapping_fragment>
       #include <colorspace_fragment>
     }`,
  })
  const plane = item(parent, new T.PlaneGeometry(w, d), m, x, y, z)
  plane.castShadow = plane.receiveShadow = false
  plane.rotation.x = -Math.PI * 0.5
}
function readingGlasses(book) {
  const g = put(book, new T.Group(), -0.006, 0.034, -0.011)
  g.rotation.y = -0.23
  const steel = material('Wire frames', '#b5895b', 0.22, 0.73)
  const acetate = material('Tortoiseshell', '#3a1607', 0.27)
  const glass = new T.MeshPhysicalMaterial({
    color: '#96bfbe',
    roughness: 0.13,
    opacity: 0.13,
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
  })
  for (const side of [-1, 1]) {
    const x = side * 0.0297
    const rim = item(g, new T.TorusGeometry(0.024, 0.0019, 10, 48), acetate, x, 0, 0)
    rim.rotation.x = Math.PI / 2
    rim.scale.y = 0.84
    const lens = item(g, new T.CircleGeometry(0.0237, 36), glass, x, 0, 0)
    lens.rotation.x = Math.PI / 2
    lens.scale.y = 0.84
    lens.castShadow = false
    const bar = item(g, new T.TorusGeometry(0.0241, 0.00072, 6, 48), steel, x, 0.00165, 0)
    bar.rotation.x = Math.PI / 2
    bar.scale.y = 0.84
    board(g, steel, 0.007, 0.004, 0.004, side * 0.055, 0, -0.005)
    item(
      g,
      tube(
        [
          [side * 0.057, 0, -0.005],
          [side * 0.057, -0.005, -0.004],
          [side * 0.034, -0.007, -0.002],
          [-side * 0.026, -0.008, 0.007],
        ],
        0.0012,
      ),
      steel,
    )
    item(
      g,
      tube(
        [
          [-side * 0.026, -0.008, 0.007],
          [-side * 0.039, -0.008, 0.01],
          [-side * 0.054, -0.009, 0.019],
        ],
        0.0018,
      ),
      acetate,
    )
  }
  item(
    g,
    tube(
      [
        [-0.007, 0, -0.005],
        [0, 0.002, -0.009],
        [0.007, 0, -0.005],
      ],
      0.0012,
      10,
    ),
    steel,
  )
}
function coastalInk() {
  const c = document.createElement('canvas')
  c.width = 960
  c.height = 1200
  const ctx = c.getContext('2d'),
    rand = generator(92761)
  ctx.fillStyle = '#e2c598'
  ctx.fillRect(0, 0, 960, 1200)
  ctx.fillStyle = '#ce572b'
  ctx.beginPath()
  ctx.arc(612, 301, 187, 0, tau)
  ctx.fill()
  const tones = ['#ae8975', '#8b7170', '#697683', '#4e626c', '#435561', '#263c45', '#152d32']
  for (let layer = 0; layer < 7; layer++) {
    const yy = 433 + layer * 107
    ctx.fillStyle = tones[layer]
    ctx.beginPath()
    ctx.moveTo(0, 1200)
    let walk = 0
    for (let i = 0; i <= 960; i += 3) {
      walk = 0.992 * walk + rand() * 6 - 3
      const y =
        yy +
        Math.sin(0.0055 * i - layer * 5.89) * 59 +
        Math.sin(0.018 * i + layer * 1.917) * 16 +
        walk
      ctx.lineTo(i, y)
    }
    ctx.lineTo(960, 1200)
    ctx.closePath()
    ctx.fill()
    if (layer === 3 || layer === 5) {
      for (let k = 0; k < 460; k++) {
        const x = rand() * 960
        ctx.fillStyle = rand() > 0.5 ? '#dae7ee52' : '#27253c90'
        ctx.fillRect(x, yy + 130 * rand(), 4 + 28 * rand(), rand() * 3)
      }
    }
  }
  for (let n = 0; n < 5; n++) {
    const x = 159 + n * 44,
      y = 287 + rand() * 81
    ctx.strokeStyle = '#253d39'
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.moveTo(x - 24, y - 8)
    ctx.quadraticCurveTo(x - 9, y - 11, x, y)
    ctx.quadraticCurveTo(x + 5, y - 10, x + 26, y - 9)
    ctx.stroke()
  }
  const ink = ctx.getImageData(0, 0, 960, 1200)
  for (let i = 0; i < ink.data.length; i += 4) {
    const grain = (rand() - 0.5) * 28 + (rand() > 0.99 ? 48 : 0)
    for (let j = 0; j < 3; j++) ink.data[i + j] += grain
  }
  ctx.putImageData(ink, 0, 0)
  const map = new T.CanvasTexture(c)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 8
  return map
}
function jacket(p, w, d, y) {
  const c = document.createElement('canvas')
  c.width = 490
  c.height = 770
  const ctx = c.getContext('2d')
  ctx.fillStyle = '#9b492d'
  ctx.fillRect(0, 0, c.width, c.height)
  ctx.strokeStyle = '#c48e5d'
  ctx.lineWidth = 2
  ctx.strokeRect(18, 18, c.width - 36, c.height - 36)
  ctx.fillStyle = '#eddbac'
  ctx.textAlign = 'center'
  ctx.font = '60px Georgia, serif'
  ctx.fillText('FIELD NOTES', 245, 126)
  ctx.font = 'italic 31px Georgia, serif'
  ctx.fillText('a coastal journal', 245, 181)
  const rand = generator(55)
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = ['#c77e4b', '#cf9851', '#6b7e68', '#4a615a', '#243f39'][i]
    ctx.beginPath()
    ctx.moveTo(45, 710)
    for (let x = 45; x < 445; x += 3)
      ctx.lineTo(x, 389 + i * 54 + 49 * Math.sin(x * 0.013 + i) + rand() * 4)
    ctx.lineTo(444, 710)
    ctx.fill()
  }
  const tex = new T.CanvasTexture(c)
  tex.anisotropy = 4
  tex.colorSpace = T.SRGBColorSpace
  const m = material('Book cloth', '#ffffff', 0.65, 0, 'fabric')
  m.map = tex
  const ink = item(p, new T.PlaneGeometry(w - 0.003, d - 0.003), m, 0, y + 0.00025, 0)
  ink.rotation.x = -Math.PI * 0.5
}

function cup(p) {
  const mug = glaze('#e2dbbe'),
    glazeEdge = material('Glaze break', '#683b2e', 0.32)
  turn(p, mug, [
    [0, 0.004],
    [0.026, 0.004],
    [0.027, 0.001],
    [0.031, 0],
    [0.033, 0.001],
    [0.033, 0.006],
    [0.037, 0.009],
    [0.041, 0.018],
    [0.043, 0.033],
    [0.045, 0.081],
    [0.045, 0.089],
    [0.044, 0.09],
    [0.041, 0.09],
    [0.041, 0.087],
    [0.038, 0.04],
    [0, 0.04],
  ])
  ring(p, glazeEdge, 0.0432, 0.0016, 0.089)
  item(
    p,
    tube(
      [
        [0.042, 0.073, 0],
        [0.066, 0.075, 0],
        [0.075, 0.063, 0],
        [0.071, 0.043, 0],
        [0.058, 0.03, 0],
        [0.04, 0.023, 0],
      ],
      0.0053,
      28,
    ),
    mug,
  )
  const tea = material('Tea', '#441f0f', 0.085)
  turn(p, tea, [
    [0.042, 0.075],
    [0.041, 0.075],
    [0.04, 0.073],
    [0.036, 0.072],
    [0, 0.072],
  ])
  contact(p, 0.081, 0.081, 0, 0.0004, 0, true)
  p.rotation.y = -0.88
}
function book(g, name, w, d, th, x, y, z, yaw, colour) {
  const cover = material(name, colour, 0.72, 0, 'fabric'),
    paper = material('Uncoated paper', '#ecdfc7')
  const p = put(g, new T.Group(), x, y, z)
  p.rotation.y = yaw
  for (const h of [0.0014, th - 0.0014]) board(p, cover, w, 0.0028, d, 0, h, 0)
  board(p, paper, w - 0.005, th - 0.0048, d - 0.008, 0, th * 0.5, 0)
  board(p, cover, 0.008, th, d, -w * 0.5 + 0.004, th * 0.5, 0, 0.0036)
  contact(p, w * 1.13, d * 1.14, 0, 0.00031, 0)
  const stamp = material('Stamped type', '#e6bb7b', 0.48, 0.48)
  for (const a of [-0.4, -0.37, 0.37, 0.4])
    board(p, stamp, 0.0015, th - 0.005, 0.002, -w * 0.5, th * 0.5, d * a)
  return p
}

// The veins, margins and tip all follow the curved lamina. Keeping the blade
// in a single indexed surface gives highlights room to roll off the midrib.
function ficus(parent, seed, scale) {
  const pot = glaze('#b45939', 0.45),
    soil = material('Soil', '#352115', 0.98)
  const saucer = material('Terracotta', '#ae5632', 0.92, 0, 'paint')
  const random = generator(seed)
  parent.scale.setScalar(scale)
  turn(parent, saucer, [
    [0, 0],
    [0.093, 0],
    [0.103, 0.004],
    [0.111, 0.018],
    [0.11, 0.021],
    [0.107, 0.022],
    [0.1, 0.009],
    [0, 0.009],
  ])
  turn(parent, pot, [
    [0.069, 0.009],
    [0.075, 0.012],
    [0.103, 0.148],
    [0.108, 0.149],
    [0.108, 0.165],
    [0.106, 0.168],
    [0.1, 0.168],
    [0.097, 0.162],
    [0.095, 0.118],
  ])
  turn(parent, soil, [
    [0.097, 0.143],
    [0.073, 0.147],
    [0, 0.145],
  ])
  const stem = material('Ficus bark', '#5e4428', 0.86, 0, 'wood')
  const petiole = material('Ficus petioles', '#857538', 0.68)
  const leaf = material('Leaf cuticle', '#e0e39f', 0.41)
  leaf.vertexColors = true
  leaf.side = T.DoubleSide
  leaf.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <color_fragment>',
      `
    #include <color_fragment>
    float coord=abs(vUv.x-.5);
    float lobes=vUv.y-coord*.31-.024*sin(6.28*coord);
    float mid=1.-smoothstep(.002,.015+fwidth(vUv.x),coord);
    float keep=1.-smoothstep(.02,.09,fwidth(lobes));
    float ribs=pow(max(0.,cos(103.*lobes)),9.)*keep;
    diffuseColor.rgb*=1.+ribs*.2+.32*mid;
    diffuseColor.rgb+=vec3(.067,.041,.009)*mid;
    if(!gl_FrontFacing)diffuseColor.rgb*=1.27;
   `,
    )
  }
  // Three only declares vUv automatically for a texture or USE_UV.
  leaf.defines = { USE_UV: 1 }
  const woods = [],
    shoots = [],
    blades = []
  for (let k = 0; k < 4; k++) {
    const a = k * 2.4 + seed,
      reach = k === 0 ? 0.059 : 0.148
    const height = k === 0 ? 0.98 : 0.5 + k * 0.08
    const trunk = (t) => [
      Math.cos(a) * reach * t + 0.019 * Math.sin(6 * t + k),
      0.136 + t * height,
      Math.sin(a) * reach * t + 0.015 * Math.sin(8 * t + k),
    ]
    woods.push(tube([trunk(0), trunk(0.34), trunk(0.7), trunk(1)], k ? 0.0042 : 0.0065))
    for (let j = 0; j < 12; j++) {
      const t = 0.23 + j * 0.07
      const origin = trunk(t)
      const yaw = a + j * 2.4 + random() * 0.48
      const dx = Math.cos(yaw),
        dz = Math.sin(yaw)
      const st = 0.034 + random() * 0.074,
        sy = 0.032 + random() * 0.046
      const root = [origin[0] + dx * st, origin[1] + sy, origin[2] + dz * st]
      shoots.push(
        tube(
          [
            origin,
            [origin[0] + dx * st * 0.51, origin[1] + sy * 0.72, origin[2] + dz * st * 0.51],
            root,
          ],
          0.00185,
          6,
        ),
      )
      const length = 0.138 + random() * 0.116,
        w = length * (0.175 + random() * 0.115)
      const tilt = t * 0.66 + random() * 0.59 - 0.63,
        curl = 0.39 + random() * 0.46,
        twist = random() - 0.52
      const blade = new T.PlaneGeometry(1, 1, 8, 14)
      const { position, uv } = blade.attributes
      const tint = new T.Color('#32582b').lerp(new T.Color('#99aa43'), 0.47 * random() + 0.33 * t)
      const shades = []
      for (let i = 0; i < position.count; i++) {
        const v = uv.getY(i),
          u = uv.getX(i) * 2 - 1
        const side = u * w * Math.sin(Math.PI * v) ** 0.69
        const along = length * (v * (1 - 0.26 * tilt * tilt) - 0.19 * curl * v ** 4)
        const h =
          length * (tilt * v - curl * v ** 2 * 0.83) +
          Math.abs(side) * 0.22 +
          side * (twist + Math.sin(v * 7.2) * 0.13)
        position.setXYZ(
          i,
          root[0] + along * dx - side * dz,
          root[1] + h,
          root[2] + along * dz + side * dx,
        )
        const q = (0.51 + 0.49 * Math.sin(v * 1.96)) * (1 + 0.12 * u)
        shades.push(tint.r * q, tint.g * q, tint.b * q)
      }
      blade.setAttribute('color', new T.Float32BufferAttribute(shades, 3))
      blade.computeVertexNormals()
      blades.push(blade)
    }
  }
  combine(parent, stem, woods)
  combine(parent, petiole, shoots)
  combine(parent, leaf, blades)
}

function surrounds(objects, dims, ceiling, brass, demo) {
  const { W, D, H } = dims
  const trim = material('Satin enamel', '#faf3e5', 0.46, 0, 'paint')
  const shadow = material('Shadow gap', '#b4a492')
  const moulding = material('Waxed cherry', '#592c1c', 0.38, 0, 'wood')
  const slip = material('Rag mount', '#eee4c9', 0.9, 0, 'paint')
  const ebony = material('Ebony mitre', '#271e1b', 0.31, 0, 'wood')
  const edges = []
  // Cove profile is an actual section, including a quirk along each edge.
  const path = [
    [0, 0.001],
    [0.064, 0.001],
    [0.064, 0.008],
    [0.059, 0.011],
    [0.056, 0.011],
    [0.055, 0.016],
    [0.047, 0.018],
    [0.034, 0.021],
    [0.025, 0.029],
    [0.018, 0.041],
    [0.016, 0.051],
    [0.012, 0.054],
    [0.012, 0.062],
    [0.008, 0.064],
    [0, 0.064],
  ]
  const profile = new T.Shape(path.map(([x, y]) => new T.Vector2(x, -y)))
  for (const [x, z, a, len] of [
    [0, 0, 0, D],
    [W, D, Math.PI, D],
    [W, 0, -Math.PI / 2, W],
    [0, D, Math.PI / 2, W],
  ]) {
    const shape = new T.ExtrudeGeometry(profile, { depth: len, bevelEnabled: false })
    // Mitre at 45 degrees, so the same surface never overlaps at a corner.
    const p = shape.attributes.position
    for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) > 0.5 * len ? len - p.getX(i) : p.getX(i))
    shape.rotateY(a)
    shape.translate(x, H, z)
    edges.push(shape)
  }
  const cove = combine(ceiling, trim, edges)
  cove.castShadow = false
  // Hide the hairline between separate mesh-compressed wall panels.
  const corners = new T.Group()
  for (const x of [0, W])
    for (const z of [0, D]) {
      const edge = board(corners, shadow, 0.007, H, 0.007, x, H * 0.5, z, 0.001)
      edge.castShadow = false
    }
  ceiling.add(corners)
  if (!demo) {
    // Fit recessed lights to the custom ceiling using the same positions
    // for the light pools and the fittings. No extra floor area is reserved.
    const diffuser = material('Glazed biscuit', '#fdf6e3', 0.39)
    const rim = material('Recessed trim', '#f2ede4', 0.44, 0.16)
    const nx = W > 5 ? 3 : 2,
      nz = D > 3 ? 2 : 1
    for (let i = 0; i < nx; i++)
      for (let j = 0; j < nz; j++) {
        const spot = put(
          ceiling,
          new T.Group(),
          (W * (i + 0.5)) / nx,
          H - 0.006,
          (D * (j + 0.5)) / nz,
        )
        spot.name = 'Downlight'
        const lens = item(spot, new T.CylinderGeometry(0.045, 0.045, 0.004, 24), diffuser)
        lens.castShadow = false
        ring(spot, rim, 0.049, 0.005, -0.001).castShadow = false
      }
    return
  }
  for (const [id, x, y, z, angle, w, h, depth] of [
    ['autumn', 0.034, 1.728, 2.048, Math.PI / 2, 0.535, 0.675, 0.036],
    ['canvas', 1.488, 2.249, 0.027, 0, 0.398, 0.506, 0.027],
    ['runner-art', 4.28, 2.278, D - 0.039, Math.PI, 0.505, 0.389, 0.039],
  ]) {
    const obj = objects[id]
    if (!obj) continue
    const adjust = id === 'runner-art' ? 0.066 : 0
    obj.position.y += adjust
    obj.updateWorldMatrix(true, true)
    // The private cloth atlas is also used by rugs and pillows. Keep the
    // thin glazing finish on the print independent from those fabric surfaces.
    obj.traverse((o) => {
      if (!o.isMesh || !o.material.map || o.geometry.attributes.position.count > 8) return
      const m = o.material.clone()
      m.roughness = 0.386
      m.side = T.FrontSide
      o.material = m
    })
    const p = new T.Group()
    p.position.set(x, y + adjust, z)
    p.rotation.y = angle
    obj.attach(p)
    const dark = id === 'runner-art'
    const face = dark ? ebony : moulding
    // Each nested rabbet runs in both directions. Vertical strips meet the
    // inner sides of the horizontal rails instead of fighting at their corners.
    let inset = -0.001
    for (const [m, width, reach, th] of [
      [brass, 0.004, 0.004, 0.006],
      [slip, dark ? 0.016 : 0.034, 0.001, 0.005],
      [ebony, 0.004, 0.008, 0.012],
      [face, dark ? 0.017 : 0.023, 0.02, depth + 0.018],
      [brass, 0.0024, 0.019, 0.005],
    ]) {
      const outer = w + 2 * (inset + width)
      const inner = h + 2 * inset
      for (const side of [-1, 1]) {
        board(p, m, outer, width, th, 0, (side * (inner + width)) / 2, reach - th / 2)
        board(p, m, width, inner, th, (side * (outer - width)) / 2, 0, reach - th / 2)
      }
      inset += width
    }
  }
}
export function roomDetails({ objects, ceiling, dims, demo, look }) {
  const brass = material('Antiqued brass', '#c49656', 0.31, 0.59, 'metal')
  if (demo && !objects.autumn) {
    // A new illustration for the sample scene. No private atlas is needed.
    const mount = put(objects['wall-left'], new T.Group())
    mount.userData.side = 'left'
    const print = material('Coastal print', '#faf7ef')
    print.map = coastalInk()
    const g = new T.Group()
    g.rotation.y = Math.PI / 2
    g.position.set(0.033, 1.728, 2.048)
    mount.attach(g)
    item(g, new T.PlaneGeometry(0.535, 0.675), print)
    objects.autumn = mount
  }
  surrounds(objects, dims, ceiling, brass, demo)
  let shade, lens
  const dressed = []
  const pos = vector(),
    power = new T.Vector4()
  function group(id, ...xyz) {
    const g = put(objects[id], new T.Group(), ...xyz)
    g.name = 'Still life'
    dressed.push(g)
    return g
  }
  if (demo) {
    const g = group('pine-table', -0.035, 0.403, -0.032)
    shade = lamp(g, brass)
    cup(group('cantilever', 0.112, 0.433, 0.099))
    const reading = group('cantilever', -0.072, 0.425, -0.027)
    book(reading, 'Essays', 0.166, 0.236, 0.029, 0, 0, 0, 0.14, '#293732')
    const diary = book(reading, 'Travel diary', 0.141, 0.217, 0.023, 0, 0.029, 0, -0.078, '#a94b2b')
    jacket(diary, 0.141, 0.217, 0.023)
    readingGlasses(diary)
    ficus(group('marble', 0.0, 0.44, 0.0), 71, 1.05)
    objects.sconce.traverse((o) => {
      if (o.material?.name === 'Frosted lens') lens = o.material
    })
  }
  return function dress(mode, isolate, daylight) {
    const visible = look.styled && !isolate && mode !== '2d'
    const active = look.lamps && !isolate && mode !== '2d'
    const brightness = Number(active)
    for (const group of dressed) group.visible = visible
    if (lens) lens.emissive.setRGB(2.42, 1.22, 0.416).multiplyScalar(brightness * 0.67)
    if (shade && visible && objects['pine-table'].visible) {
      pos.copy(shade(brightness))
      return power.set(pos.x, pos.y, pos.z, brightness * 0.37)
    }
    return power.set(0, 0, 0, 0)
  }
}
