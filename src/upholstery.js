import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const { abs, max, min, exp, cos, sin, sqrt, PI } = Math
const tau = 2 * PI
const signs = [-1, 1]
const clip = (x) => min(1, max(0, x))

// A physical repeat of 96 mm. Keep the yarn, twill, nap and individual fibres
// in separate channels so each cloth can use the same mip pyramid at any zoom.
let swatch
function yarn() {
  if (swatch) return swatch
  const n = 384
  const pixels = new Uint8Array(n * n * 4)
  let seed = 44057
  const sample = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296 - 0.5
  }
  const slub = Array.from({ length: n }, sample)
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const i = (n * y + x) * 4
      const pick = (x / 6 + 0.037 * sin((y * tau) / 48) + 0.06 * sample()) * tau
      const warp = (y / 5.33333 + 0.06 * sin((x * tau) / 96) + 0.048 * sample()) * tau
      const rib = cos(pick / 2) * cos(warp / 2)
      const fibre = sample()
      const bias = 0.53 * slub[x] + 0.47 * slub[y]
      const diagonal = (((x + y) % 32) * tau) / 32
      const twill = cos(warp + 1.8 * abs(1 - (x % 48) / 24) * tau)
      pixels[i] = 128 + 37 * (cos(pick) + cos(warp)) + 22 * rib + 34 * fibre + 19 * bias
      pixels[i + 1] = 128 + 56 * twill + 28 * cos(diagonal) + 35 * fibre + 35 * bias
      pixels[i + 2] = 128 + 45 * cos(pick * 0.5 + sin(warp / 18) * 0.19) + 79 * slub[x] + 62 * fibre
      pixels[i + 3] = Math.floor((fibre + 0.5) * 255)
    }
  }
  swatch = new T.DataTexture(pixels, n, n)
  swatch.wrapS = swatch.wrapT = T.RepeatWrapping
  swatch.magFilter = T.LinearFilter
  swatch.minFilter = T.LinearMipmapLinearFilter
  swatch.generateMipmaps = true
  swatch.anisotropy = 4
  swatch.needsUpdate = true
  return swatch
}

// Cloth on curved surfaces has two length scales. Fine ribbing resolves when
// approaching the seat. Larger patches of brushed pile roll through the light
// with the eye. The sampled nap also drives the normal at grazing angles.
function cloth(color, pile, map = null, name = 'Upholstery', double = false) {
  const m = new T.MeshStandardMaterial({
    name,
    color,
    map,
    side: double ? T.DoubleSide : T.FrontSide,
    roughness: 0.86,
    metalness: 0,
  })
  m.customProgramCacheKey = () => 'woven-upholstery-1'
  m.onBeforeCompile = (shader) => {
    shader.uniforms.loom = { value: yarn() }
    shader.uniforms.tweedMix = { value: name === 'Rolled herringbone' && map ? 0.46 : 0 }
    shader.uniforms.velvet = { value: pile }
    shader.uniforms.herringbone = {
      value: name === 'Knitted throw' ? 0.116 : name === 'Rolled herringbone' && !map ? 0.14 : 0,
    }
    shader.vertexShader =
      'attribute vec4 fabric; varying vec4 tailoring;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\ntailoring=fabric;',
      )
    shader.fragmentShader =
      'uniform sampler2D loom; uniform float velvet, tweedMix, herringbone; varying vec4 tailoring;\n' +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
      vec2 bolt = tailoring.xy;
      float hem = step(.5,tailoring.w);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.622,.178,.097),tweedMix);
      vec4 yarnSample=texture2D(loom,bolt/.096)-.5;
      float marl=texture2D(loom,bolt*.39).a-.5;
      float brushed=texture2D(loom,bolt*vec2(.053,.037)).a-.5;
      float slubs=texture2D(loom,bolt*vec2(.15,.032)).a-.5;
      float cords=texture2D(loom,bolt*2.9).b-.5;
      float pileTone=.21*brushed+.14*slubs+.17*marl+.20*cords+.49*yarnSample.b;
      float clothTone=.09*brushed+.17*marl+.32*yarnSample.g+.47*yarnSample.r;
      float weaveShade=mix(clothTone,pileTone,velvet)+.36*yarnSample.a;
      float pitch=length(fwidth(bolt));
      float chevron=6.283185*bolt.y*167.+abs(fract(bolt.x*25.)-.5)*11.;
      weaveShade+=herringbone*cos(chevron)*(1.-smoothstep(.001,.005,pitch));
      float stitch=(.5-.5*cos(1320.*bolt.x))*(1.-smoothstep(.0006,.0025,pitch));
      weaveShade+=hem*(.09*stitch-.155);
      diffuseColor.rgb*=clamp(1.+weaveShade,.41,1.7);
      `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
      vec2 curl=vec2(dFdx(weaveShade),dFdy(weaveShade));
      normal=normalize(normal-vec3(.37*curl,.0));
      roughnessFactor=clamp(.855-.14*velvet-.15*weaveShade,.5,1.);
      `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
      vec3 napView=isOrthographic?vec3(0.,0.,1.):normalize(vViewPosition);
      float graz=1.-clamp(abs(dot(normal,napView)),0.,1.);
      float fuzz=pow(graz,2.4)*(.22+.75*velvet);
      // Keep the sheen in the same light as the underlying cloth.
      vec3 bounce = reflectedLight.directDiffuse+reflectedLight.indirectDiffuse;
      outgoingLight += fuzz * sqrt(max(vec3(0.),bounce*vec3(.20,.185,.16))) * (.91+weaveShade*.36);
      outgoingLight *= tailoring.z;
      #include <opaque_fragment>`,
        )
  }
  return m
}

// Interpolate the *whole* panel, including the flat faces. The regular
// rounded-box primitive has only four corners on the central seat surface.
function padGeometry(w, h, d, r, warp, spacing = 0.031) {
  const dims = [w, h, d],
    half = dims.map((v) => v / 2),
    points = [],
    index = [],
    uv = [],
    ids = new Map()
  r = min(r, ...half)
  const edge = r > 0.032 ? 3 : 2
  const axes = half.map((b) => {
    const a = b - r,
      n = max(1, Math.ceil((2 * a) / spacing))
    const arc = Array.from({ length: edge }, (_, i) => b - r * (i / edge))
    return [
      ...arc.map((v) => -v),
      ...(a > 1e-6 ? Array.from({ length: n + 1 }, (_, i) => a * ((2 * i) / n - 1)) : [0]),
      ...arc.reverse(),
    ]
  })
  const grid = [0, 0, 0],
    last = axes.map((a) => a.length - 1)
  function vertex() {
    const key = grid[0] + axes[0].length * (grid[1] + axes[1].length * grid[2])
    if (ids.has(key)) return ids.get(key)
    const raw = axes.map((a, i) => a[grid[i]])
    const c = half.map((b, i) => max(-b + r, min(b - r, raw[i])))
    const n = raw.map((v, i) => v - c[i])
    const len = Math.hypot(...n) || 1
    const p = c.map((v, i) => v + r * (n[i] /= len))
    const i = points.length / 3
    const [x, y, z] = p
    // Seat face yarn runs over the nose. On the back it runs over the crown.
    const shift = (v, q, drop) => {
      const a = abs(q)
      return v + Math.sign(v) * (r * (Math.asin(min(1, a)) - a) + a * max(0, drop))
    }
    if (h < d * 0.45 || w < d * 0.35)
      uv.push(shift(x, n[0], half[1] - r - y), shift(z, n[2], half[1] - r - y))
    else uv.push(shift(x, n[0], half[2] - r - z), shift(y, n[1], half[2] - r - z))
    points.push(...(warp ? warp(x, y, z, ...n) : p))
    ids.set(key, i)
    return i
  }
  for (let i = 0; i < 3; i++)
    for (const sign of signs) {
      const a = (i + 1) % 3,
        b = (i + 2) % 3,
        stride = last[a] + 1,
        ids = []
      grid[i] = sign < 0 ? 0 : last[i]
      for (let t = 0; t <= last[b]; t++)
        for (let s = 0; s <= last[a]; s++) {
          grid[a] = s
          grid[b] = t
          const k = ids.push(vertex()) - 1
          if (t && s) {
            const aa = ids[k - stride - 1],
              bb = ids[k - stride],
              cc = ids[k],
              dd = ids[k - 1]
            if (sign > 0) index.push(aa, bb, cc, aa, cc, dd)
            else index.push(aa, dd, cc, aa, cc, bb)
          }
        }
    }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}

// Bake the short range part of sky visibility in the furniture's own frame.
// Rounded volumes represent the foam beneath each fabric. This lets the
// shadow of a loose cushion travel with its sofa, even in the plan view.
function blocker(center, size, radius, tilt = 0, reach = 0.077, strength = 0.9) {
  const [a, b, c] = center,
    [w, h, d] = size.map((x) => max(0, 0.5 * x - radius))
  const co = cos(tilt),
    si = sin(tilt)
  return (x, y, z, nx, ny, nz) => {
    const X = a - x,
      Y = (b - y) * co + (c - z) * si,
      Z = (c - z) * co - (b - y) * si
    const u = max(0, X - w) + min(0, X + w),
      v = max(0, Y - h) + min(0, Y + h),
      t = max(0, Z - d) + min(0, Z + d)
    const len = sqrt(u * u + v * v + t * t)
    const gap = max(0, len - radius)
    if (gap > reach * 3) return 0
    // The visible part of the blocker falls away at the tangent direction.
    const towards = (nx * u + ny * (v * co - t * si) + nz * (t * co + v * si)) / (len + 0.00001)
    return strength * clip(0.48 + towards * 0.69) * exp(-gap / reach)
  }
}
function annotate(g, shadow, hem = 0, offset = 0) {
  const { position, normal, uv } = g.attributes
  const texels = new Float32Array(4 * position.count)
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i),
      y = position.getY(i),
      z = position.getZ(i)
    const nx = normal.getX(i),
      ny = normal.getY(i),
      nz = normal.getZ(i)
    let shade = 0
    for (const cast of shadow) shade += cast(x, y, z, nx, ny, nz)
    const j = 4 * i
    texels[j] = (uv?.getX(i) ?? x) + offset
    texels[j + 1] = (uv?.getY(i) ?? y) + offset * 0.37
    texels[j + 2] = 0.095 + 0.905 * exp(-1.25 * shade)
    texels[j + 3] = hem
  }
  g.setAttribute('fabric', new T.BufferAttribute(texels, 4))
  return g
}

function seam(points, radius = 0.00265, closed = true) {
  const curve = new T.CatmullRomCurve3(
    points.map((p) => new T.Vector3(...p)),
    closed,
  )
  const n = max(24, points.length)
  const tube = new T.TubeGeometry(curve, n, radius, 6, closed)
  const uv = tube.attributes.uv,
    len = curve.getLength()
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * len, uv.getY(i) * tau * radius)
  return tube
}

function rim(w, d, r, point) {
  const points = []
  for (let k = 0; k < 4; k++) {
    const a = (k * PI) / 2,
      sx = k === 0 || k === 3 ? 1 : -1,
      sz = k < 2 ? 1 : -1
    const count = Math.ceil(((k % 2 ? d : w) - 2 * r) / 0.026)
    for (let j = 0; j < 6; j++) {
      const t = a + (j * PI) / 12
      points.push(
        point(sx * (w / 2 - r) + r * cos(t), sz * (d / 2 - r) + r * sin(t), cos(t), sin(t)),
      )
    }
    for (let j = 0; j < count; j++) {
      const t = 1 - (j * 2) / count
      points.push(
        point(
          sx * (k % 2 ? w / 2 : (w / 2 - r) * t),
          sz * (k % 2 ? (d / 2 - r) * t : d / 2),
          k % 2 ? sx : 0,
          k % 2 ? 0 : sz,
        ),
      )
    }
  }
  return points
}

// The crown relaxes at the centre under a sitter. Cloth is pulled between
// the piping and the nearest corner, then gathers just inside the seam.
function cushion(w, h, d, r, phase) {
  const ripple = (x, z) =>
    0.0026 * sin(21 * x + 11 * z + phase) +
    0.0014 * cos(47 * x - 16 * z + phase) +
    0.001 * sin(27 * z + phase * 3)
  function warp(x, y, z, nx, ny, nz) {
    const u = (x * 2) / w,
      v = (z * 2) / d,
      j = (y * 2) / h
    const b = clip((1 - u * u) * (1 - v * v))
    const side = abs(u) ** 5,
      front = abs(v) ** 5
    const tuck =
      (0.0024 * sin(56 * x + phase + z * 22) + 0.0021 * sin(84 * x + phase * 3 - 17 * z)) *
        front *
        abs(u) ** 2 +
      0.003 * sin(51 * z + 17 * x + phase) * side
    const crown = 0.034 * b - 0.031 * exp(-u * u * 7 - (v + 0.1) * (v + 0.1) * 4)
    const puff =
      0.009 * (1 - j * j) +
      0.003 * sin(12 * x + 6 * z + phase) +
      0.0016 * sin(44 * x - 24 * z + phase)
    const irregular = ripple(x, z)
    return [
      x + nx * puff * 0.44,
      y + ny * (ny > 0 ? crown + tuck : -0.006 * b) + irregular,
      z + nz * (puff + 0.002 * cos(46 * x + 8 * j + phase) * abs(u)),
    ]
  }
  const lip = (y) => {
    const vn = (y - Math.sign(y) * (h * 0.5 - r)) / r,
      xn = sqrt(1 - vn * vn)
    const round = r * xn
    return rim(w - 2 * r + 2 * round, d - 2 * r + 2 * round, round, (x, z, nx, nz) =>
      warp(x, y, z, nx * xn, vn, nz * xn),
    )
  }
  return { warp, lip }
}

function add(parent, geometry, material) {
  const mesh = new T.Mesh(geometry, material)
  mesh.castShadow = mesh.receiveShadow = true
  parent.add(mesh)
  return mesh
}
function workshop() {
  const sections = [],
    occluders = []
  function piece(g, pos, tilt = 0, volume = null, hem = 0) {
    if (tilt) g.rotateX(tilt)
    if (pos) g.translate(...pos)
    if (volume && !occluders.includes(volume)) occluders.push(volume)
    sections.push({ g, volume, hem })
  }
  function panel(pos, size, r, warp, tilt = 0, res = 0.031, shade = 0.86) {
    const g = padGeometry(...size, r, warp, res)
    const volume = shade ? blocker(pos, size, r, tilt, 0.071, shade) : null
    piece(g, pos, tilt, volume)
    return volume
  }
  function pipe(points, pos, tilt, vol, rad, closed = true) {
    piece(seam(points, rad, closed), pos, tilt, vol, 1)
  }
  function seat(pos, w, h, d, phase) {
    const r = 0.043
    const { warp, lip } = cushion(w, h, d, r, phase)
    const vol = panel(pos, [w, h, d], r, warp, 0, 0.022)
    for (const sign of signs) {
      const points = lip(sign * (h * 0.5 - r * 0.36))
      pipe(points, pos, 0, vol, 0.0027)
    }
  }
  function assemble(parent, material) {
    const pieces = sections.map(({ g, volume, hem }, i) =>
      annotate(
        g,
        occluders.filter((x) => x !== volume),
        hem,
        i * 0.579,
      ),
    )
    const combined = mergeGeometries(pieces)
    for (const g of pieces) g.dispose()
    add(parent, combined, material)
  }
  return { panel, pipe, piece, seat, assemble, occluders }
}

function channels(body) {
  const { panel, pipe, seat } = body
  panel([0, 0.204, 0.002], [2.078, 0.156, 0.715], 0.033, (x, y, z, nx, ny, nz) => [
    x,
    y + 0.002 * sin(13 * x + 0.5),
    z + 0.004 * nz * cos(x * 9 + y * 6),
  ])
  panel([0, 0.516, -0.305], [1.965, 0.53, 0.103], 0.044, null, -0.13, 0.04, 0.46)
  const stride = 1.896 / 14
  for (let i = 0; i < 14; i++) {
    const x = (i - 6.5) * stride
    const phase = i * 18.278
    panel(
      [x, 0.531 + 0.003 * cos(phase), -0.268],
      [stride + 0.002, 0.499, 0.142],
      0.046,
      (x, y, z, nx, ny, nz) => {
        const u = (x * 2) / stride,
          v = y * 4
        const cap = clip(1 - v * v)
        const ridge = clip(1 - u * u)
        const gathering =
          abs(v) ** 7 *
          (0.0021 * sin(162 * x + phase + 16 * y) + 0.0016 * sin(93 * x - 23 * y + phase * 4))
        return [
          x + 0.002 * cos(12 * y + phase) * ridge + nx * 0.0015 * sin(19 * y + phase),
          y + 0.006 * ny * ridge - 0.003 * cos(x * 37 + phase),
          z + nz * (0.021 * ridge * cap + 0.002 * sin(13 * y + phase) + gathering),
        ]
      },
      -0.132,
      0.024,
      0.33,
    )
  }
  for (const s of signs) {
    const arm = [s * 0.994, 0.404, -0.006],
      r = 0.043
    const shape = (x, y, z, nx, ny, nz) => [
      x + nx * 0.002 * cos(22 * z + y * 8) + 0.002 * sin(21 * y + s),
      y -
        0.046 * z +
        0.003 * sin(z * 14 + s) +
        ny * (0.006 * cos(x * 25) + 0.002 * cos(z * 42 + 8 * x)) * clip(1 - 6 * z * z),
      z + nz * 0.004 * cos(y * 11),
    ]
    const v = panel(arm, [0.15, 0.385, 0.756], r, shape, 0, 0.022)
    pipe(
      rim(0.128, 0.363, 0.032, (x, y, nx, ny) => shape(x, y, 0.363, nx * 0.74, ny * 0.74, 0.68)),
      arm,
      0,
      v,
    )
    seat([s * 0.463, 0.342, 0.088], 0.922, 0.14, 0.598, 1.114 * s)
  }
}

function rolled(body) {
  const { panel, pipe, seat } = body
  panel([0, 0.242, 0.019], [1.512, 0.215, 0.748], 0.033, (x, y, z, nx, ny, nz) => [
    x,
    y + 0.0022 * sin(14 * x + 11 * z),
    z + 0.003 * cos(17 * x + 8 * y) * nz,
  ])
  const back = [0, 0.612, -0.266],
    tilt = -0.211
  const shape = (x, y, z, nx, ny, nz) => {
    const u = x / 0.736,
      v = y / 0.368,
      shoulder = clip(1 - u * u)
    return [
      x + 0.004 * nx * cos(9 * y - 2 * x),
      y + 0.012 * shoulder + 0.003 * cos(17 * x) + 0.004 * ny * sin(7 * x + 2),
      z +
        nz *
          (0.039 * shoulder * (1 - v * v) +
            0.003 * sin(16 * x + y * 6) +
            0.005 * sin(43 * x + 4 * y) * abs(v) ** 7),
    ]
  }
  const vol = panel(back, [1.472, 0.731, 0.175], 0.056, shape, tilt, 0.024)
  pipe(
    rim(1.438, 0.697, 0.039, (x, y, nx, ny) => shape(x, y, 0.072, nx * 0.7, ny * 0.7, 0.71)),
    back,
    tilt,
    vol,
    0.0029,
  )
  for (const s of signs) {
    const arm = [s * 0.749, 0.344, 0.02]
    const base = panel(arm, [0.135, 0.398, 0.765], 0.03, (x, y, z, nx, ny) => [
      x + 0.011 * s * sin(6 * y) + nx * 0.003 * cos(z * 17 + y * 7),
      y - z * 0.025,
      z,
    ])
    const roll = [s * 0.749, 0.55, 0.02]
    // Wrap the roll in a continuous bias-cut panel with a separate circular
    // end disc. The weave on the disc runs straight across the arm.
    const tube = new T.LatheGeometry(
      [
        [0.001, -0.385],
        [0.065, -0.385],
        [0.087, -0.375],
        [0.093, -0.346],
        ...Array.from({ length: 30 }, (_, i) => [
          0.093 + 0.002 * sin(i * 0.68 + s) + 0.002 * cos(0.23 * i + s),
          -0.325 + i * 0.023,
        ]),
        [0.097, 0.36],
        [0.096, 0.368],
        [0.093, 0.379],
        [0.086, 0.385],
        [0.078, 0.39],
        [0.064, 0.393],
        [0.039, 0.395],
        [0.001, 0.397],
      ].map(([r, z]) => new T.Vector2(r, z)),
      48,
    )
    tube.rotateX(PI / 2)
    const { position, uv } = tube.attributes
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i),
        y = position.getY(i),
        z = position.getZ(i)
      const flute = 0.003 * sin(18 * z + s) + 0.002 * sin(y * 38 + 14 * z)
      position.setY(i, y + flute)
      if (z > 0.382 || z < -0.377) uv.setXY(i, x, y)
      else uv.setXY(i, 0.093 * tau * uv.getX(i), z)
    }
    tube.computeVertexNormals()
    const cap = blocker(roll, [0.19, 0.19, 0.79], 0.093, 0, 0.058)
    body.piece(tube, roll, 0, cap)
    pipe(
      Array.from({ length: 72 }, (_, i) => {
        const t = (tau * i) / 72
        return [
          0.086 * cos(t),
          0.086 * sin(t) + 0.003 * sin(18 * 0.385 + s) + 0.002 * sin(3.27 * sin(t) + 5.39),
          0.387,
        ]
      }),
      roll,
      0,
      cap,
      0.0033,
    )
    pipe(
      [
        [-0.048, -0.171, 0.38],
        [-0.05, -0.097, 0.383],
        [-0.042, 0.02, 0.382],
        [-0.04, 0.12, 0.382],
        [-0.035, 0.143, 0.381],
      ].map(([x, y, z]) => [s * x, y, z]),
      arm,
      0,
      base,
      0.0026,
      false,
    )
    seat([s * 0.343, 0.404, 0.098], 0.685, 0.141, 0.63, 0.32 + s * 2.45)
  }
}

function tufts(body) {
  const { panel, piece, pipe } = body
  panel([0, 0.018, 0], [0.315, 0.036, 0.315], 0.013, null, 0, 0.055, 0.25)
  panel(
    [0, 0.153, 0],
    [0.349, 0.271, 0.349],
    0.026,
    (x, y, z, nx, ny, nz) => {
      const f = clip(1 - (y / 0.136) ** 2) * (0.003 + 0.0015 * sin(32 * (x + z) + 17 * y))
      return [x + nx * f, y, z + nz * f]
    },
    0,
    0.02,
  )
  const cap = [0, 0.296, 0],
    pits = [-0.086, 0, 0.086]
  const compress = (x, y, z, nx, ny, nz) => {
    let y1 = 0.005 * clip(1 - (x / 0.177) ** 2) * clip(1 - (z / 0.177) ** 2)
    for (const centre of pits) {
      const dx = x - centre,
        r = sqrt(dx * dx + z * z)
      const wrinkle = sin(Math.atan2(z, dx) * 3 + centre * 17 + r * 15)
      y1 -= 0.021 * exp(-r * r * 1114) + 0.005 * exp(-r * r * 490) * wrinkle ** 6
    }
    return [x, y + max(0, ny) * y1, z]
  }
  const volume = panel(cap, [0.354, 0.086, 0.354], 0.035, compress, 0, 0.009)
  pipe(
    rim(0.34, 0.34, 0.03, (x, z) => [x, -0.03, z]),
    cap,
    0,
    volume,
    0.0024,
  )
  for (const x of pits)
    piece(new T.SphereGeometry(0.0098, 20, 10).scale(1, 0.53, 1), [x, 0.322, 0], 0, volume, 1)
}

// A knitted throw follows the seat, rolls over the front lip and hangs
// towards the floor. Give the hem a little extra weight and a ribbed border.
function throwBlanket(parent, casters) {
  const { warp: seatSurface } = cushion(0.922, 0.14, 0.598, 0.043, 1.114)
  const at = (u, v) => {
    const bend = clip((v - 0.52) / 0.128)
    const fall = clip((v - 0.648) / 0.352)
    const warp = u + 0.051 * v * cos(tau * (u * 1.73 + v * 0.44)) + 0.017 * sin(10 * v + 7 * u)
    const folds =
      sin(27 * warp + 1.19 * sin(7 * warp + v * 4)) +
      0.31 * cos(41 * warp - 1.8 * sin(v * 6)) +
      0.19 * sin(89 * warp)
    const pinch = sin(11 * u + 4 * v + 0.29 * sin(52 * u))
    const pleat = 0.012 * folds + 0.006 * pinch + 0.005 * sin(21 * v + 2 * u) * (1 - fall)
    const twist = clip((v - 0.186) / 0.5)
    const x =
      0.454 -
      0.194 * v +
      u * (0.58 - 0.055 * v) -
      0.075 * sin(PI * v) -
      0.037 * cos(6 * v + 4 * u) +
      0.032 * fall * sin(u * 12 + v) -
      0.199 * twist * twist * (3 - 2 * twist)
    const s = clip((x - 0.768) / 0.174)
    const rise = s * s * (3 - 2 * s)
    const edge = clip((abs(u - 0.5) - 0.39) / 0.11)
    const scrunch = (1 - edge) * 0.025 * exp(-((v - 0.19) ** 2) * 27) * sin(28 * warp + 9 * v) ** 2
    const z = -0.132 + 0.47 * min(1, v / 0.52)
    const surface = 0.342 + seatSurface(min(0.43, x - 0.463), 0.07, z - 0.088, 0, 1, 0)[1]
    const aboveSeat =
      surface +
      0.005 +
      (1 - edge) *
        max(0, 0.421 + 0.005 * sin(5 * u + 1.7 * v) + 0.005 * pinch + 0.004 * folds - surface)
    const aboveArm =
      0.604 - 0.045 * z + 0.003 * sin(14 * z + 1) - 0.008 * clip((x - 1.02) / 0.04) ** 2
    const lift =
      (1 - 0.86 * edge) *
        (abs(pleat) + pleat) *
        (0.96 - 0.49 * bend + 0.25 * fall) *
        (0.97 - 0.69 * rise) +
      0.004
    const y = aboveSeat * (1 - rise) + aboveArm * rise + scrunch
    const a = (bend * PI) / 2
    const r = 0.067 + lift
    return new T.Vector3(
      x,
      y -
        0.067 +
        r * cos(a) -
        (0.212 + 0.073 * u) * fall -
        0.022 * fall * sin(8 * u + 2 * warp) -
        0.003 * edge * (1 - fall),
      z + r * sin(a) + 0.002 * fall + 0.009 * sin(9 * u + 2 * v) * fall,
    )
  }
  const grid = new T.PlaneGeometry(1, 1, 110, 64)
  const { position: p, uv } = grid.attributes
  const colors = []
  for (let i = 0; i < p.count; i++) {
    const u = uv.getX(i),
      v = 1 - uv.getY(i)
    const pos = at(u, v)
    p.setXYZ(i, ...pos)
    const hem = min(u, 1 - u, v, 1 - v)
    const tone = hem < 0.022 ? 0.68 : hem < 0.06 ? 0.92 : 1
    const shade =
      1 + (0.056 * sin(tau * 52 * u) + 0.042 * sin(tau * 38 * v)) - 0.08 * abs(sin(u * 9 - v))
    const stripe = (v > 0.882 && v < 0.901) || (v > 0.927 && v < 0.96)
    const color = new T.Color(stripe ? '#82786f' : '#d6c5a9').multiplyScalar(tone * shade)
    colors.push(...color)
    uv.setXY(i, u * 0.55, v * 0.85)
  }
  grid.computeVertexNormals()
  grid.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  const wool = cloth(0xffffff, 0.16, null, 'Knitted throw', true)
  wool.vertexColors = true
  add(parent, annotate(grid, casters), wool)
  const bound = []
  for (const s of [0, 1]) {
    bound.push(
      seam(
        Array.from({ length: 68 }, (_, i) => at(s, i / 67)),
        0.0035,
        false,
      ),
    )
    bound.push(
      seam(
        Array.from({ length: 88 }, (_, i) => at(i / 87, s)),
        0.0035,
        false,
      ),
    )
  }
  // Twisted pairs of yarn emerge from each knot on the lower edge.
  for (let i = 0; i < 37; i++) {
    for (const side of signs) {
      const path = []
      for (let j = 0; j <= 6; j++) {
        const t = j / 6
        const pt = at((i + 0.5) / 37, 1)
        pt.x += t * (0.004 * sin(i * 5) + 0.005) + side * 0.0016 * cos(t * 6 + i)
        pt.y -= t * (0.026 + 0.004 * cos(i * 4))
        pt.z += t * (0.003 * cos(i * 3) - 0.006) + side * 0.0016 * sin(t * 6 + i)
        path.push(pt)
      }
      bound.push(new T.TubeGeometry(new T.CatmullRomCurve3(path), 6, 0.00158, 4))
    }
  }
  add(
    parent,
    annotate(mergeGeometries(bound), casters, 1),
    cloth('#a8927b', 0.3, null, 'Blanket binding'),
  )
  casters.push(
    blocker([0.604, 0.47, -0.013], [0.53, 0.078, 0.261], 0.037, 0, 0.064, 1.45),
    blocker([0.458, 0.471, 0.204], [0.509, 0.078, 0.258], 0.037, 0, 0.058, 1.43),
    blocker([0.897, 0.541, -0.012], [0.07, 0.163, 0.228], 0.035, 0, 0.047, 1.21),
    blocker([0.964, 0.631, -0.047], [0.102, 0.055, 0.152], 0.027, 0, 0.057, 0.96),
    blocker([0.358, 0.312, 0.416], [0.501, 0.342, 0.049], 0.023, 0, 0.056, 1.07),
  )
}

// Imported cushion fronts and backs are separate pieces. Find each open cut
// edge using triangle adjacency rather than relying on GLB vertex ordering.
function hems(geo, mat, loops) {
  const position = geo.attributes.position,
    ix = geo.index
  if (!ix) return
  const edges = new Map()
  for (let i = 0; i < ix.count; i++) {
    const a = ix.getX(i),
      b = ix.getX(i % 3 === 2 ? i - 2 : i + 1)
    if (!edges.delete(b * position.count + a)) edges.set(a * position.count + b, [a, b])
  }
  const next = new Map(edges.values())
  for (const first of next.keys()) {
    const path = []
    let i = first
    do {
      path.push(new T.Vector3().fromBufferAttribute(position, i))
      const j = next.get(i)
      next.delete(i)
      i = j
    } while (next.has(i))
    if (i === first && path.length >= 30) loops.push({ path, mat })
  }
}

// Match opposite grain lines, then sew a narrow gusset behind the piping.
function closeHems(parent, loops, casters) {
  while (loops.length) {
    const { path, mat } = loops.pop()
    const n = path.length
    let best = 0.045 ** 2 * n,
      match,
      at
    for (const candidate of loops) {
      if (candidate.path.length !== n) continue
      for (let start = 0; start < n; start++) {
        const point = (i) => candidate.path[(start + n - i) % n]
        let error = 0
        for (let i = 0; i < n && error < best; i++) error += point(i).distanceToSquared(path[i])
        if (error < best) {
          best = error
          match = candidate
          at = point
        }
      }
    }
    if (!match) continue
    loops.splice(loops.indexOf(match), 1)
    const strip = new T.PlaneGeometry(1, 1, n, 1)
    const { position, uv } = strip.attributes
    for (let i = 0; i <= n; i++) {
      position.setXYZ(i, ...path[i % n])
      position.setXYZ(i + n + 1, ...at(i))
      uv.setXY(i, (1.44 * i) / n, 0)
      uv.setXY(i + n + 1, (1.44 * i) / n, 0.02)
    }
    strip.computeVertexNormals()
    add(parent, annotate(strip, casters, 1), mat.name === 'Stag print' ? match.mat : mat)
  }
}

function looseCover(root, mesh, casters, drop = 0, seatHeight = 0.415, loops = null) {
  const m = mesh.material
  const local = root.matrixWorld.clone().invert().multiply(mesh.matrixWorld)
  const geo = mesh.geometry
  // Convert the normalised integer attributes of the compressed furniture
  // before editing positions. Keep UVs from the private photo atlas intact.
  const g = new T.BufferGeometry()
  for (const key of ['position', 'normal', 'uv']) {
    const src = geo.attributes[key]
    if (!src) continue
    const values = new Float32Array(src.count * src.itemSize)
    for (let i = 0; i < src.count; i++) {
      const j = i * src.itemSize
      values[j] = src.getX(i)
      values[j + 1] = src.getY(i)
      if (src.itemSize === 3) values[j + 2] = src.getZ(i)
    }
    g.setAttribute(key, new T.BufferAttribute(values, src.itemSize))
  }
  if (geo.index) g.setIndex(geo.index)
  g.applyMatrix4(local)
  const { position: p } = g.attributes
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i)
    const gather = 0.0021 * sin(34 * x + 12 * y) + 0.0013 * sin(44 * y + 11 * z)
    const lap = mesh.parent === root ? 0.032 * clip((0.998 - y) / 0.048) : 0
    p.setXYZ(
      i,
      x + 0.0013 * sin(31 * y + 17 * z),
      y - drop + 0.0023 * sin(24 * x + 9 * z),
      z + gather + lap,
    )
  }
  const nap = /Peacock velvet|Ink blue velvet|Teal button/.test(m.name)
  const cover = cloth(m.color, nap ? 0.91 : 0.06, m.map, m.name || 'Scatter cushion', true)
  annotate(g, casters)
  const { fabric } = g.attributes
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i)
    fabric.setXY(i, x + 0.3 * z, y - 0.57 * z)
    const contact = clip((y - seatHeight) / 0.118)
    if (drop) fabric.setZ(i, fabric.getZ(i) * (0.6 + 0.4 * contact))
  }
  add(root, g, cover)
  if (loops && /Dark vermilion|Natural linen|Stag print|Blue damask|Ember linen/.test(m.name))
    hems(g, cover, loops)
}

function dress(root, kind) {
  const old = []
  root.updateWorldMatrix(true, true)
  root.traverse((o) => {
    if (o.isMesh) old.push(o)
  })
  const source = old.find((o) => o.material.isMeshPhysicalMaterial)
  const channel = kind === 'emerald'
  const coral = kind === 'coral'
  const body = workshop()
  const { occluders } = body
  if (channel) channels(body)
  else if (coral) rolled(body)
  else if (kind === 'ottoman') tufts(body)
  else {
    for (const o of old)
      if (
        /Floral tapestry|Ink blue velvet|Blue botanical print|Purple check|Natural linen/.test(
          o.material.name,
        )
      ) {
        const stack = kind === 'cushions' && o.material.name !== 'Purple check'
        looseCover(
          root,
          o,
          stack
            ? [blocker([0.015, 0.263, 0.009], [0.345, 0.115, 0.258], 0.051, 0, 0.045, 1.11)]
            : [],
        )
        o.removeFromParent()
      }
    return
  }
  const loops = []
  // Keep the stack, throw cushions and quilt that belong to this exact sofa.
  // Remove the replaced bodies from the pick tree as well as from rendering.
  for (const o of old) {
    const n = o.material.name
    if (
      !o.visible ||
      o.material.isMeshPhysicalMaterial ||
      /Deep fir|Bottle green|Terracotta|Faded brick|Apricot welt|Navy welt|Ink blue velvet|Cashmere|Glazed biscuit/.test(
        n,
      )
    ) {
      o.removeFromParent()
    } else if (!/Dark walnut|Antique brass|Ebony/.test(n)) {
      const quilt = /Patchwork quilt/.test(n) || o.parent === root
      looseCover(
        root,
        o,
        occluders,
        quilt ? 0 : source ? 0.027 : 0.01,
        coral ? 0.478 : 0.415,
        loops,
      )
      o.removeFromParent()
    }
  }
  closeHems(root, loops, occluders)
  if (channel) {
    throwBlanket(root, occluders)
    if (source)
      occluders.push(
        blocker([-0.7, 0.593, -0.04], [0.387, 0.346, 0.165], 0.077, -0.28, 0.069, 1.32),
        blocker([-0.226, 0.581, -0.042], [0.333, 0.342, 0.167], 0.075, -0.3, 0.068, 1.24),
      )
    else
      occluders.push(
        blocker([-0.66, 0.556, 0.094], [0.431, 0.353, 0.196], 0.086, -0.31, 0.063),
        blocker([0.077, 0.638, -0.16], [0.864, 0.337, 0.043], 0.022, -0.18, 0.041, 0.64),
      )
  }
  if (coral) {
    for (const x of [-0.49, -0.143, 0.171, 0.536])
      occluders.push(blocker([x, 0.611, -0.014], [0.344, 0.308, 0.183], 0.091, -0.31, 0.076, 1.27))
    if (source)
      occluders.push(blocker([0, 0.78, -0.169], [0.659, 0.441, 0.055], 0.025, -0.23, 0.064, 0.71))
  }
  if (coral) {
    const tweed = source?.material.map?.clone()
    if (tweed) tweed.repeat.set(5.2, 5.2)
    body.assemble(root, cloth(tweed ? '#fff6f2' : '#d47760', 0.05, tweed, 'Rolled herringbone'))
  } else if (channel)
    body.assemble(root, cloth(source ? '#5f6046' : '#30594f', 1, null, 'Channel velvet'))
  else body.assemble(root, cloth('#364e72', 0.94, null, 'Tufted velvet'))
}

export function dressSeating({ objects }) {
  // Custom rooms can assign arbitrary IDs. Look at the imported child to
  // distinguish our furniture from a user model or a dimension-only box.
  for (const root of Object.values(objects)) {
    const kind = root.children.find((o) => o.userData.id)?.userData.id
    if (
      ['emerald', 'coral', 'ottoman', 'cushions', 'chair-one', 'chair-two', 'chair-three'].includes(
        kind,
      )
    )
      dress(root, kind)
  }
}

// User-added seats have two independently scaled groups. Fit the cloth once
// per catalogue model and preserve this split when batching the panels.
export function paddedPanel(w, h, d, r, bend, phase) {
  const back = d < 0.25 && w > 0.3
  return padGeometry(
    w,
    h,
    d,
    r,
    (x, y, z, nx, ny, nz) => {
      const u = (x * 2) / w,
        v = (y * 2) / h,
        t = (z * 2) / d
      const c = clip(1 - u * u),
        centre = clip(1 - v * v),
        depth = clip(1 - t * t)
      const ripple = 0.0026 * sin(16 * x + 9 * y + phase) + 0.0013 * cos(37 * x - 27 * z + phase)
      const folds =
        abs(v) ** 6 *
          (0.004 * sin(61 * x + phase + 18 * y) + 0.002 * cos(94 * x - 24 * y - 0.5 * phase)) +
        abs(u) ** 5 * 0.003 * sin(54 * y + 17 * x + phase)
      const swell = (back ? 0.022 : 0.007) * c * centre
      const p = bend ? bend(x, y, z) : [x, y, z]
      return [
        p[0] + nx * (0.005 * centre * depth + ripple),
        p[1] + ny * (0.008 * depth * c + ripple) + 0.0017 * sin(19 * z - 14 * x + phase),
        p[2] + nz * (swell + ripple + folds),
      ]
    },
    back ? 0.018 : 0.029,
  )
}

export function pipedSeat(parent, mat, w, h, d, x, y, z) {
  const r = 0.046
  const { warp, lip } = cushion(w, h, d, r, x * 9.1)
  const seat = add(parent, padGeometry(w, h, d, r, warp, 0.022), mat)
  seat.position.set(x, y, z)
  for (const sign of signs) {
    const binding = add(parent, seam(lip(sign * (h / 2 - r * 0.36))), mat)
    binding.position.copy(seat.position)
    binding.userData.binding = true
  }
}

export function tailorSeat(group) {
  const pieces = [],
    occluders = []
  group.traverse((o) => {
    if (o.material?.name !== 'Woven linen') return
    o.updateMatrix()
    const g = o.geometry
    g.computeBoundingBox()
    const box = g.boundingBox
    const center = box.getCenter(new T.Vector3()).applyMatrix4(o.matrix)
    const size = box.getSize(new T.Vector3()).toArray()
    const volume = o.userData.binding
      ? null
      : blocker(
          center.toArray(),
          size,
          min(0.059, ...size.map((n) => n * 0.48)),
          o.rotation.x,
          0.061,
          0.89,
        )
    if (volume) occluders.push(volume)
    g.applyMatrix4(o.matrix)
    pieces.push({ o, g, volume })
  })
  const mat = cloth(0xffffff, 0.19, pieces[0].o.material.map, 'Woven linen', true)
  for (const part of group.children) {
    const panels = []
    for (const { o, g, volume } of pieces)
      if (o.parent === part) {
        const { uv } = g.attributes
        annotate(
          g,
          occluders.filter((v) => v !== volume),
          o.userData.binding ? 1 : 0,
          o.position.x * 3,
        )
        for (let i = 0; i < uv.count; i++) {
          if (o.userData.binding) uv.setXY(i, 0.032, 0.032)
          else
            uv.setXY(
              i,
              uv.getX(i) / 0.68 + o.position.x + 0.37,
              uv.getY(i) / 0.68 + o.position.y + 0.23,
            )
        }
        panels.push(g)
        o.removeFromParent()
      }
    if (panels.length) add(part, mergeGeometries(panels), mat)
    for (const g of panels) g.dispose()
  }
}
