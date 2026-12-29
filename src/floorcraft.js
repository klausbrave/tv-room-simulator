import * as T from 'three'
import sample from './showcase.json'

const tau = 2 * Math.PI
const clamp = T.MathUtils.clamp
function randomSequence(seed) {
  return () => ((seed = (Math.imul(seed, 1664525) + 1013904223) | 0) >>> 0) / 4294967296
}

// A small tile of curled loops. Store *linear* slopes, relief and dyed tips
// separately so the texture filters to an even soft pile in the wide view.
function wool() {
  const size = 512,
    mask = size - 1,
    count = size * size,
    random = randomSequence(8455)
  const height = new Float32Array(count),
    dye = new Float32Array(count)
  const bytes = new Uint8Array(count * 4)
  height.fill(0.37)
  dye.fill(0.44)
  for (let j = 0; j < 39; ++j)
    for (let i = 0; i < 51; ++i) {
      const x = ((i + random() * 0.56) * size) / 51,
        y = ((j + random() * 0.62) * size) / 39
      const a = random() * 1.3 - 0.65,
        ca = Math.cos(a),
        sa = Math.sin(a)
      const tone = 0.35 + random() * 0.29 + random() * 0.06,
        depth = 0.76 + random() * 0.23
      const rx = 6.3 + 2.8 * random(),
        ry = 8.8 + 2.4 * random()
      const bend = random() - 0.5
      for (let v = Math.floor(y) - 12; v <= y + 12; ++v)
        for (let u = Math.floor(x) - 12; u <= x + 12; ++u) {
          const b = ((u - x) * sa + (v - y) * ca) / ry
          const l = ((u - x) * ca - (v - y) * sa) / rx + b * b * bend
          const r = 1 - l * l - b * b
          if (r <= 0) continue
          const k = (u & mask) + (v & mask) * size
          const h =
            depth *
            Math.sqrt(r) *
            (0.93 + 0.05 * Math.cos(13 * l + 2 * b) + 0.02 * Math.cos(23 * l + 4 * b))
          if (h > height[k]) {
            height[k] = h
            dye[k] = tone + (random() - 0.5) * 0.24
          }
        }
    }
  // Short, curling strands link neighbouring tufts. Rasterise into both dye
  // and slope channels, wrapping each tap so no seam survives at close range.
  for (let i = 0; i < 7900; i++) {
    let x = random() * size,
      y = random() * size,
      angle = random() * tau
    const bend = (random() - 0.5) * 0.3,
      steps = 6 + Math.floor(random() * 18)
    const fibre = (random() - 0.5) * 0.72
    for (let j = 0; j <= steps; j++) {
      const u = Math.floor(x),
        v = Math.floor(y)
      const strength = Math.min(1, j * 0.28, (steps - j) * 0.33)
      for (let a = 0; a <= 1; a++)
        for (let b = 0; b <= 1; b++) {
          const k = ((u + a) & mask) + ((v + b) & mask) * size
          const weight = (1 - Math.abs(x - u - a)) * (1 - Math.abs(y - v - b)) * strength
          dye[k] += fibre * weight
          height[k] = Math.min(1, height[k] + 0.129 * weight)
        }
      angle += bend
      x += Math.cos(angle) * 0.74
      y += Math.sin(angle) * 0.74
    }
  }
  for (let i = 0; i < count; i++) {
    const u = i & mask,
      row = i - u
    const du = height[row + ((u - 1) & mask)] - height[row + ((u + 1) & mask)]
    const dv = height[(i - size) & (count - 1)] - height[(i + size) & (count - 1)]
    bytes[4 * i] = clamp(128 + du * 241, 0, 255)
    bytes[4 * i + 1] = clamp(128 + dv * 241, 0, 255)
    bytes[4 * i + 2] = height[i] * 255
    bytes[4 * i + 3] = clamp(dye[i] * 255, 53, 214)
  }
  const tex = new T.DataTexture(bytes, size, size)
  tex.name = 'Looped wool • slope, height, tips'
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.generateMipmaps = true
  tex.anisotropy = 4
  tex.magFilter = T.LinearFilter
  tex.minFilter = T.LinearMipmapLinearFilter
  tex.needsUpdate = true
  return tex
}

// Project the real lower outline of each object onto a small local heightfield.
// In particular, empty space between the legs of a table casts no contact shadow.
// A cached stamp can subsequently move and rotate without tracing any triangles.
function imprint(object, p, rug) {
  const w = p.w + 0.42,
    d = p.d + 0.42
  const scale = Math.min(185, 544 / Math.max(w, d))
  const canvas = document.createElement('canvas')
  const cols = (canvas.width = Math.ceil(w * scale)),
    rows = (canvas.height = Math.ceil(d * scale))
  const field = new Uint8Array(cols * rows)
  object.updateWorldMatrix(true, true)
  const relative = new T.Matrix4()
    .compose(
      new T.Vector3(object.position.x, 0, object.position.z),
      object.quaternion,
      new T.Vector3(1, 1, 1),
    )
    .invert()
  const point = new T.Vector3()
  object.traverseVisible((mesh) => {
    if (!mesh.isMesh || mesh.material?.transparent || mesh.isInstancedMesh) return
    const geom = mesh.geometry,
      attr = geom.attributes.position,
      tris = geom.index?.array
    if (!attr) return
    const m = new T.Matrix4().multiplyMatrices(relative, mesh.matrixWorld)
    if (!geom.boundingBox) geom.computeBoundingBox()
    if (geom.boundingBox.clone().applyMatrix4(m).min.y > 0.33) return
    const coords = new Float32Array(attr.count * 3)
    for (let i = 0; i < attr.count; ++i) {
      point.fromBufferAttribute(attr, i).applyMatrix4(m)
      coords[3 * i] = point.x * scale + cols / 2
      coords[3 * i + 1] = point.z * scale + rows / 2
      coords[3 * i + 2] = point.y
    }
    const end = tris?.length ?? attr.count
    for (let i = 0; i < end; i += 3) {
      const a = 3 * (tris ? tris[i] : i),
        b = 3 * (tris ? tris[i + 1] : i + 1),
        c = 3 * (tris ? tris[i + 2] : i + 2)
      const ay = coords[a + 2],
        by = coords[b + 2],
        cy = coords[c + 2]
      if (Math.min(ay, by, cy) > 0.33) continue
      const x = coords[a],
        y = coords[a + 1],
        u = coords[b] - x,
        v = coords[b + 1] - y,
        l = coords[c] - x,
        n = coords[c + 1] - y
      const det = u * n - l * v
      if (Math.abs(det) < 0.00001) continue
      const x0 = Math.max(0, Math.ceil(x + Math.min(0, u, l))),
        x1 = Math.min(cols - 1, Math.floor(x + Math.max(0, u, l)))
      const y0 = Math.max(0, Math.ceil(y + Math.min(0, v, n))),
        y1 = Math.min(rows - 1, Math.floor(y + Math.max(0, v, n)))
      for (let Y = y0; Y <= y1; ++Y)
        for (let X = x0; X <= x1; ++X) {
          const f = ((X - x) * n - (Y - y) * l) / det,
            g = ((Y - y) * u - (X - x) * v) / det
          if (f < 0 || g < 0 || f + g > 1) continue
          const h = ay + f * (by - ay) + g * (cy - ay)
          const k = X + Y * cols
          if (h < 0.33) field[k] = Math.max(field[k], 255 - clamp(h * 765, 0, 255))
        }
    }
  })
  // Record a small, evenly sampled set of feet before the penumbra pass.
  const anchors = []
  if (!rug && p.y <= 0.015) {
    const hits = []
    for (let k = 0; k < field.length; k++) if (field[k] > 232) hits.push(k)
    for (let i = 0; i < hits.length; i += Math.max(1, hits.length >> 8)) {
      const k = hits[i]
      anchors.push([((k % cols) - cols / 2) / scale, (Math.floor(k / cols) - rows / 2) / scale])
    }
  }
  const ctx = canvas.getContext('2d')
  const im = ctx.createImageData(cols, rows)
  const tmp = new Uint8Array(field.length)
  // Separable running sums keep the cost independent of the filter radius.
  const pass = (src, dst, offset, stride, len, r) => {
    let sum = 0
    for (let j = 0; j < r; ++j) sum += src[offset + stride * j]
    for (let j = 0; j < len; ++j) {
      if (j + r < len) sum += src[offset + stride * (j + r)]
      if (j > r) sum -= src[offset + stride * (j - r - 1)]
      dst[offset + stride * j] = Math.round(sum / (2 * r + 1))
    }
  }
  const soften = (radius, strength) => {
    const r = Math.max(1, Math.round(scale * radius))
    for (let y = 0; y < rows; ++y) pass(field, tmp, y * cols, 1, cols, r)
    for (let x = 0; x < cols; ++x) pass(tmp, field, x, cols, rows, r)
    for (let i = 0; i < field.length; i++) im.data[4 * i + 3] += field[i] * strength
  }
  for (let i = 0; i < field.length; i++) {
    if (rug) im.data[4 * i + 1] = 255
    im.data[4 * i + 3] = Math.max(0, field[i] - 207) * 2.1
  }
  soften(0.009, rug ? 0.42 : 0.35)
  soften(0.027, rug ? 0.15 : 0.13)
  if (!rug) {
    // A raised sofa still occludes most of the sky from the floor beneath
    // it. Broaden the low-frequency contact without giving a table a skirt.
    soften(0.073, 0.155)
    soften(0.14, 0.31)
  }
  ctx.putImageData(im, 0, 0)
  return { canvas, w: cols / scale, d: rows / scale, anchors }
}

// Touch the floor when the rug moves away. A loaded rug compresses slightly.
// Only the displayed height changes, keeping the saved room plan intact.
function support(p, anchors, pads) {
  const a = (p.a * Math.PI) / 180,
    s = Math.sin(a),
    c = Math.cos(a)
  let total = 0,
    supported = 0
  for (const [x, z] of anchors) {
    let depth = 0
    for (const pad of pads) {
      const dx = p.x + c * x + s * z - pad.x,
        dz = p.z - s * x + c * z - pad.z
      const u = (pad.c * dx - pad.s * dz) / pad.rx,
        v = (pad.s * dx + pad.c * dz) / pad.rz
      if (pad.round ? u * u + v * v <= 1 : Math.max(Math.abs(u), Math.abs(v)) <= 1)
        depth = Math.max(depth, pad.height)
    }
    if (depth > 0) supported++
    total += depth
  }
  // Compress the edge when only part of a piece sits on soft pile.
  return (total / anchors.length) * Math.min(1, (supported / anchors.length) ** 2 * 1.16)
}

function contacts(dims, objects, sets, rugs) {
  const { W, D } = dims
  const paper = document.createElement('canvas')
  paper.width = paper.height = 1024
  const ctx = paper.getContext('2d')
  const map = new T.CanvasTexture(paper)
  map.name = 'Leg and rug contact'
  map.flipY = false
  const stamps = new WeakMap()
  let last,
    fitted = []
  function place() {
    for (const [object, y] of fitted)
      if (object.position.y !== y) {
        object.position.y = y
        object.updateMatrixWorld(true)
      }
  }
  function sync(s, cam, mode, hideTV = false) {
    const entries = Object.entries(s.points).filter(
      ([id, p]) =>
        !p.hide &&
        !id.startsWith('curtain-') &&
        p.y < 0.33 &&
        (id === 'tv'
          ? !s.wall && !hideTV && sets?.[s.cart ? 'cart' : 'console']?.visible
          : objects[id]?.visible),
    )
    const key = [
      s.cart,
      s.cabinet,
      s.base,
      ...entries.map(([id, p]) => [id, objects[id]?.id, p.kind, p.w, p.d, p.h, p.x, p.y, p.z, p.a]),
    ].join('|')
    if (key === last) return place()
    last = key
    fitted = []
    const pads = []
    ctx.save()
    ctx.fillStyle = 'white'
    ctx.fillRect(0, 0, 1024, 1024)
    ctx.scale(1024 / W, 1024 / D)
    // Red records everything on the floor, green is furniture only.
    for (const rug of [true, false])
      for (const [id, p] of entries) {
        const g = id === 'tv' ? sets[s.cart ? 'cart' : 'console'] : objects[id]
        if (rugs.has(g) !== rug) continue
        let stamp = stamps.get(g)
        const size = [p.w, p.d, p.h, p.y, g.scale.x, g.scale.y, g.scale.z].join('/')
        if (!stamp || stamp.size !== size) {
          stamp = imprint(g, p, rug)
          stamp.size = size
          stamps.set(g, stamp)
        }
        if (rug) {
          const round = rugs.get(g) === 'braided',
            a = (p.a * Math.PI) / 180
          pads.push({
            x: p.x,
            z: p.z,
            c: Math.cos(a),
            s: Math.sin(a),
            round,
            rx: p.w / 2,
            rz: p.d / 2 - (round ? 0 : Math.min(0.046, p.d * 0.065)),
            height: p.h * 0.81,
          })
          fitted.push([g, 0])
        } else if (id !== 'tv' && stamp.anchors.length)
          fitted.push([g, support(p, stamp.anchors, pads)])
        ctx.save()
        ctx.translate(p.x, p.z)
        ctx.rotate((-p.a * Math.PI) / 180)
        ctx.drawImage(stamp.canvas, -stamp.w / 2, -stamp.d / 2, stamp.w, stamp.d)
        ctx.restore()
      }
    ctx.restore()
    place()
    map.needsUpdate = true
  }
  return { map, sync }
}

// Preserve the colour layers from the installed model. The photograph in a
// private room lives on a sub-rectangle of the atlas, with the opposite V axis.
function pattern(top) {
  const m = top.material
  const uv = top.geometry.attributes.uv,
    rect = new T.Box2()
  const p = new T.Vector2()
  for (let i = 0; i < uv.count; i++) rect.expandByPoint(p.fromBufferAttribute(uv, i))
  const from = rect.min,
    to = rect.max
  const dx = m.map?.flipY ? 2 / m.map.image.width : 0,
    dy = m.map?.flipY ? 2 / m.map.image.height : 0
  return (u, v) => [
    from.x + dx + u * (to.x - from.x - 2 * dx),
    from.y + dy + (m.map?.flipY ? 1 - v : v) * (to.y - from.y - 2 * dy),
  ]
}

function clothMesh() {
  const pos = [],
    uv = [],
    stitch = [],
    rgb = [],
    triangles = []
  return {
    vertex(x, y, z, st, thread, c) {
      pos.push(x, y, z)
      uv.push(...st)
      stitch.push(...thread)
      rgb.push(...c)
      return pos.length / 3 - 1
    },
    quad(i, j, k, l) {
      triangles.push(i, j, k, k, j, l)
    },
    mesh(group, m) {
      const g = new T.BufferGeometry()
      g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
      g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
      g.setAttribute('stitch', new T.Float32BufferAttribute(stitch, 2))
      g.setAttribute('color', new T.Float32BufferAttribute(rgb, 3))
      g.setIndex(triangles)
      g.computeVertexNormals()
      const o = new T.Mesh(g, m)
      o.castShadow = o.receiveShadow = true
      group.add(o)
      return o
    },
  }
}

// Actual rounded courses keep a scalloped profile even when viewed at seat
// height. Whole twists per course ensure the two ends of the seam coincide.
function coiled(g, r, h, uv) {
  const bands = Math.round(r / 0.0182)
  const tuck = [0, 0, 0, 0, 0, 0.00014, 0.00014, 0.00023, 0.00068, 0.00235]
  const lower = [0.47, 0.23, 0.065],
    ambient = [0.76, 0.61, 0.38]
  for (let ring = 0; ring < bands; ring++) {
    const circumference = (tau * r * (ring + 0.5)) / bands
    const repeats = Math.max(6, Math.round(circumference / 0.017))
    // A tapered hem rolls over the last course and tucks back underneath.
    const hem = ring === bands - 1,
      rows = hem ? 9 : 6
    const cols = hem ? repeats * 6 : Math.max(36, Math.ceil(circumference / 0.019))
    for (let i = 0; i <= cols; i++) {
      const u = i / cols,
        a = tau * u,
        ca = Math.cos(a),
        sa = Math.sin(a)
      for (let j = 0; j <= rows; j++) {
        const v = Math.min(1, j / 6),
          t = (ring + v) / bands
        const wave =
          0.0007 * Math.sin(8 * a + 4 * t) +
          0.00091 * Math.sin(17 * a - 14 * t) +
          0.00047 * Math.sin(29 * a + 57 * t)
        const wrap = hem
          ? Math.cos(tau * (u * repeats - 0.62 * Math.abs(2 * v - 1) + (v > 0.5 ? 0.39 : 0)))
          : 0
        const taper = hem ? tuck[j] : 0
        const lap = ring > 0 && j === 0 ? -0.00019 : 0
        const radius = t * (r + wave) - taper + 0.00056 * wrap * v + lap
        const x = radius * ca,
          z = radius * sa
        const ridge = Math.sin(Math.PI * v)
        const profile = j > 6 ? lower[j - 7] : 0.67 + 0.32 * Math.sqrt(Math.max(0, ridge))
        const y = h * profile + 0.00039 * Math.sin(6 * a + 8 * t) * t + 0.00046 * wrap * ridge
        const shade = j > 6 ? ambient[j - 7] : 0.65 + 0.35 * Math.sqrt(Math.max(0, ridge))
        const k = g.vertex(
          x,
          y,
          z,
          uv(0.5 + x / (2 * r), 0.5 + z / (2 * r)),
          [u * repeats, j / 6],
          [shade, shade, shade],
        )
        if (i && j) g.quad(k - rows - 2, k - 1, k - rows - 1, k)
      }
    }
  }
}

// End knots are not a printed gradient. Each fan has its own direction, length,
// splay, rolling twist and irregular tapered tips resting on the floor.
function tassels(g, w, d, h, length, seed) {
  const rand = randomSequence(seed)
  const tan = new T.Vector3(),
    side = new T.Vector3(),
    up = new T.Vector3(),
    axis = new T.Vector3(0, 1, 0)
  const tube = (points, radii, colour, sides = 3) => {
    const c = new T.Color(colour)
    const tone = 0.71 + 0.35 * rand()
    for (let j = 0; j < points.length; j++) {
      const p = points[j]
      tan
        .subVectors(points[Math.min(points.length - 1, j + 1)], points[Math.max(0, j - 1)])
        .normalize()
      side.crossVectors(axis, tan).normalize()
      up.crossVectors(tan, side)
      const light = tone * (0.66 + 0.34 * Math.min(1, j / 2))
      for (let i = 0; i < sides; i++) {
        const a = (tau * i) / sides + 0.42 * j
        const dx = radii[j] * Math.cos(a),
          dy = radii[j] * Math.sin(a) * 0.8
        const q = p.clone().addScaledVector(side, dx).addScaledVector(up, dy)
        const k = g.vertex(q.x, q.y, q.z, [0, 0], [i, j], [c.r * light, c.g * light, c.b * light])
        if (!j) continue
        const next = k + (i === sides - 1 ? 1 - sides : 1)
        g.quad(k - sides, next - sides, k, next)
      }
    }
  }
  const strands = Math.floor(w / 0.0088)
  for (const sign of [-1, 1]) {
    const start = (sign * (d - 0.004)) / 2
    tube(
      [
        new T.Vector3(-w / 2 + 0.004, h * 0.42, start),
        new T.Vector3(w / 2 - 0.004, h * 0.42, start),
      ],
      [0.0038, 0.0038],
      0xb7a287,
      8,
    )
    for (let i = 0; i < strands; i++) {
      const group = (i + 0.5) / strands
      const x = (group - 0.5) * (w - 0.01)
      const sweep =
        Math.sin(group * 32 + sign) * 0.004 + Math.sin(group * 69) * 0.004 + (rand() - 0.5) * 0.008
      const reach = length * (0.73 + 0.09 * Math.sin(i * 0.21) + 0.15 * rand())
      const lift = 0.001 + 0.002 * rand()
      for (let j = 0; j < 4; j++) {
        const s = (j - 1.5) / 1.5
        const end = (reach - 0.0035 + 0.0067 * rand()) * sign,
          twist = rand() * 0.004 - 0.002
        const startY = h * 0.37 + 0.001 * rand()
        const size = j < 3 ? 0.00105 : 0.00068
        const angle = s * 0.0045
        const tip = x + angle + sweep + twist
        tube(
          [
            new T.Vector3(x + s * 0.003, startY, start - 0.001 * sign),
            new T.Vector3(x + s * 0.0021, startY + 0.0007 + twist, start + end * 0.24),
            new T.Vector3(x + s * 0.002 + sweep * 0.45 + twist, lift + 0.0012, start + end * 0.6),
            new T.Vector3(
              x + angle * 0.86 + sweep * 0.91 + twist,
              0.00075 + rand() * 0.00068,
              start + end * 0.91,
            ),
            new T.Vector3(tip, 0.00016 + rand() * 0.0005, start + end),
          ],
          [0.00154, 0.00142, size, size * 0.89, 0.00019],
          rand() < 0.22 ? 0xd0baa0 : 0xeadccd,
        )
        if (j === 1 || rand() < 0.13) {
          const drift = 0.006 * (rand() - 0.5),
            curl = 0.57 + 0.34 * rand()
          tube(
            [
              new T.Vector3(tip - angle * 0.32 - sweep * 0.29, 0.0029, start + end * 0.69),
              new T.Vector3(tip + drift, 0.0014 + rand() * 0.0019, start + end * 0.87),
              new T.Vector3(
                tip + drift * 1.6 + twist,
                0.00021 + rand() * 0.0006,
                start + end + sign * curl * 0.003,
              ),
            ],
            [0.00047, 0.00031, 0.00011],
            0xeadecf,
          )
        }
      }
    }
  }
}
function woven(body, fringe, w, total, h, uv, seed) {
  const length = Math.min(0.046, total * 0.065),
    d = total - 2 * length,
    nx = 46,
    nz = Math.ceil(d / 0.024)
  const axis = (i, n, len) => {
    if (i === 0) return -len / 2
    if (i === n) return len / 2
    if (i === 1) return -len / 2 + 0.0022
    if (i === n - 1) return len / 2 - 0.0022
    return ((i - 2) / (n - 4) - 0.5) * (len - 0.012)
  }
  for (let j = 0; j <= nz; ++j)
    for (let i = 0; i <= nx; ++i) {
      const u = axis(i, nx, w),
        v = axis(j, nz, d)
      const x = u + 0.0013 * Math.sin(13 * v + seed) + 0.00068 * Math.sin(38 * v)
      const z = v + 0.00085 * Math.sin(18 * u + seed) + 0.001 * Math.sin(42 * u)
      const edge = Math.min(w / 2 - Math.abs(u), d / 2 - Math.abs(v))
      const roll = Math.sqrt(Math.max(0, 1 - Math.pow(1 - Math.min(1, edge / 0.0048), 2)))
      const rise =
        0.00065 * Math.sin(24 * x + 7 * z) * Math.sin(13 * z) + 0.00031 * Math.sin(44 * z - 23 * x)
      const curl =
        0.0028 * Math.exp(-340 * ((w / 2 - Math.abs(u)) ** 2 + (d / 2 - Math.abs(v)) ** 2))
      const y = h * (0.09 + 0.89 * roll) + rise + curl
      const shade = 0.49 + 0.51 * roll
      const k = body.vertex(x, y, z, uv(0.5 + u / w, 0.5 + v / d), [u, v], [shade, shade, shade])
      if (i && j) body.quad(k - nx - 2, k - 1, k - nx - 1, k)
    }
  tassels(fringe, w, d, h, length, seed)
}

// Coordinates are material metres, not screen pixels. The same mip chain holds
// both the slopes and the dye, keeping threads aligned while moving the camera.
const woolShader = `
uniform sampler2D loomWool;
vec4 napAt(vec2 q, vec2 eye, float grazing){
  vec2 gradX=dFdx(q),gradY=dFdy(q);
  vec4 cover=textureGrad(loomWool,q,gradX,gradY);
  // Short parallax of the raised tips relative to the darker backing.
  // Cap the offset at the length of one loop at steep angles.
  vec2 relief=eye * (cover.b-.60)*(.004+.007*grazing);
  vec4 tips=textureGrad(loomWool,q+relief,gradX,gradY);
  return mix(cover,tips,.58);
}
float threadLOD(float period,float width){
  return 1.-smoothstep(.16,.55,width/period);
}
`

const pileShader = `
uniform int loomBraid;
uniform sampler2D loomGround;
uniform vec2 loomRoom;
varying vec4 loomST;
varying vec2 loomFloor;
varying vec3 loomX, loomZ;
`

const pileNormal = `
vec2 q=loomST.xy;
float weavePx=max(length(dFdx(q)),length(dFdy(q)));
vec3 woolEye=isOrthographic?vec3(0.,0.,1.):normalize(vViewPosition);
float skim=1.-clamp(dot(woolEye,normal),0.,1.);
vec2 lookAlong=vec2(dot(woolEye,loomX),dot(woolEye,loomZ));
float tuftHeight=.66;
if(loomBraid==1) {
  vec2 stitchUV=loomST.zw;
  float row=stitchUV.y*2.-1.;
  vec2 radial=normalize(q+vec2(.000009,0.));
  vec2 side=vec2(-radial.y,radial.x);
  vec2 around=q+max(stitchUV.y-1.,0.)*.013*radial;
  vec4 fluff=napAt(around*13.,lookAlong,skim);
  tuftHeight=fluff.b;
  // Stagger the returning strand on the other side of a rounded course.
  float hand=smoothstep(-.09,.09,row);
  float angle=6.283185*(stitchUV.x-.62*sqrt(.009+row*row)+.39*hand)+.14*(fluff.a-.5);
  float width=threadLOD(.016,weavePx);
  float cord=cos(angle);
  float strand=sin(6.*angle+row*4.)*threadLOD(.0028,weavePx);
  vec2 incline=(side-radial*.78*sign(row))*(.34*sin(angle)+.112*strand)*width;
  incline+=(fluff.rg-.5)*.41;
  normal=normalize(normal+loomX*incline.x+loomZ*incline.y);
  diffuseColor.rgb*=(.985+width*(.14*cord-.27*pow(max(0.,-cord),4.))+.074*strand);
  diffuseColor.rgb*=1.+.61*(fluff.b-.685)+1.23*(fluff.a-.54)+.52*(texture2D(loomWool,around*31.).a-.535);
} else if(loomBraid==0) {
  vec4 tips=napAt(q*vec2(7.7,8.8),lookAlong,skim);
  tuftHeight=tips.b;
  float pick=6.283185*(q.y*320.+tips.r*.22);
  float warp=6.283185*(q.x*413.+tips.g*.16);
  float row=sin(pick)*threadLOD(.0031,weavePx);
  float knot=cos(warp)*threadLOD(.0024,weavePx);
  // Warp channels and little deviations in the direction of the brushed nap.
  float drift=sin(q.x*15.+sin(q.y*18.))+.46*sin(q.x*32.-q.y*7.);
  normal=normalize(normal+loomX*((tips.r-.5)*.58+.093*knot)
         +loomZ*((tips.g-.5)*.64+.112*row+.023*drift));
  diffuseColor.rgb*=1.+.69*(tips.b-.685)+1.17*(tips.a-.536)+.56*(texture2D(loomWool,q*23.).a-.535)
    +.064*row+.043*knot+.049*drift*lookAlong.y;
} else {
  vec4 twist=texture2D(loomWool,q*24.);
  float thread=6.283185*(loomST.z*1.2+loomST.w*.63);
  float twistMask=threadLOD(.0017,weavePx);
  diffuseColor.rgb*=1.+.52*(twist.b-.685)+1.15*(twist.a-.54)+.143*cos(thread)*twistMask;
  normal=normalize(normal+loomX*((twist.r-.5)*.4+.152*sin(thread)*twistMask)+loomZ*(twist.g-.5)*.4);
}
roughnessFactor=.94;
`

function wovenMaterial(m, kind, texture, ground, dims) {
  const material = new T.MeshStandardMaterial({
    map: m?.map || null,
    color: m?.color || 0xffffff,
    vertexColors: true,
    roughness: 0.92,
    side: T.DoubleSide,
  })
  material.name = ['Knotted wool', 'Braided yarn', 'Cotton tassels'][kind]
  if (material.map) material.map.anisotropy = 8
  material.customProgramCacheKey = () => 'woven'
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      loomWool: { value: texture },
      loomBraid: { value: kind },
      loomGround: { value: ground },
      loomRoom: { value: new T.Vector2(dims.W, dims.D) },
    })
    shader.vertexShader =
      `
    attribute vec2 stitch;
    varying vec4 loomST;
    varying vec2 loomFloor;
    varying vec3 loomX,loomZ;
    ` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      loomX=normalize(modelViewMatrix[0].xyz);
      loomZ=normalize(modelViewMatrix[2].xyz);
      loomST=vec4(position.xz,stitch);
      loomFloor=(modelMatrix*vec4(position,1.)).xz;
    `,
      )
    shader.fragmentShader =
      woolShader +
      pileShader +
      shader.fragmentShader
        .replace(
          '#include <normal_fragment_maps>',
          '#include <normal_fragment_maps>\n' + pileNormal,
        )
        .replace(
          '#include <opaque_fragment>',
          `
      float compact=texture2D(loomGround,loomFloor/loomRoom).g;
      // Raised tips soften the falloff to a satin, slightly warm grazing sheen.
      float edge=skim*skim*(.08+.23*tuftHeight);
      outgoingLight=(outgoingLight+edge*sqrt(max(outgoingLight,vec3(0.)))*vec3(.71,.65,.59))*compact;
      #include <opaque_fragment>
    `,
        )
  }
  return material
}

const floorNormal = `
// Replace the generic bump response with relief specific to the floor finish.
vec2 floorQ=roomP.xz;
float floorPx=max(length(dFdx(floorQ)),length(dFdy(floorQ)));
vec3 floorEye=isOrthographic?vec3(0.,0.,1.):normalize(vViewPosition);
vec3 corridorX=viewMatrix[0].xyz, corridorZ=viewMatrix[2].xyz;
float edgeOn=1.-abs(dot(floorEye,normalize(vNormal)));
vec2 floorView=vec2(dot(floorEye,corridorX),dot(floorEye,corridorZ));
float floorFuzz=0.;
if(floorMode==0){
  vec2 slub=vec2(roomGrain(vec3(floorQ*25.,.2)),roomGrain(vec3(floorQ*31.,4.)))*.0019;
  vec4 tuft=napAt((floorQ+slub)*vec2(7.1,7.4),floorView,edgeOn);
  vec4 speck=texture2D(loomWool,vec2(floorQ.y,-floorQ.x)*16.7);
  // Subtle variation in pile direction from foot traffic and brushing.
  float brush=roomGrain(vec3(floorQ*vec2(4.1,1.27),1.9))+.57*roomGrain(vec3(floorQ*7.2,2.2));
  float painted=roomGrain(vec3(floorQ*vec2(21.,18.),.2));
  vec3 oatmeal=vec3(.363,.298,.253);
  float tone=.995+.093*brush+.11*painted+.065*brush*floorView.y;
  tone+=.65*(tuft.b-.685)+1.19*(tuft.a-.539)+.47*(speck.b-.685)+.81*(speck.a-.535);
  // Keep only a small amount of the original mottling and normal scan.
  diffuseColor.rgb=mix(oatmeal*tone,diffuseColor.rgb,.095);
  vec2 tilt=(tuft.rg-.5)*.61+(speck.rg-.5)*.36;
  tilt.y+=.044*brush;
  normal=normalize(mix(normalize(vNormal),normal,.48)+corridorX*tilt.x+corridorZ*tilt.y);
  roughnessFactor=.935;
  floorFuzz=edgeOn*edgeOn*(.055+.21*tuft.b);
} else if(floorMode==1) {
  // This particular scan contains nine ~18 cm boards. Stagger each run by
  // a different amount without taking derivatives across the discontinuity.
  vec2 metres=floorQ/1.62;
  vec2 ddx=dFdx(metres),ddy=dFdy(metres);
  float plank=floor(metres.x*9.);
  float edge=fract(metres.x*9.)-.5;
  vec2 woodUV=metres+vec2(0.,roomHash(vec3(plank,3.,7.)));
  vec3 wood=textureGrad(map,woodUV,ddx,ddy).rgb;
  vec3 luma=vec3(.26,.65,.09);
  float value=dot(wood,luma);
  vec2 df=vec2(value-dot(textureGrad(map,woodUV-vec2(.001,0.),ddx,ddy).rgb,luma),
               value-dot(textureGrad(map,woodUV-vec2(0.,.001),ddx,ddy).rgb,luma));
  float pore=roomGrain(vec3(floorQ*vec2(580.,31.),7.))*threadLOD(.0024,floorPx);
  float growth=roomGrain(vec3(floorQ*vec2(109.,4.3),3.));
  float seam=1.-smoothstep(.001,.003+floorPx*.3,(.5-abs(edge))*.18);
  seam*=threadLOD(.014,floorPx);
  float weight=.94+.12*roomHash(vec3(plank,4.,5.));
  diffuseColor.rgb=wood*vec3(1.22,1.10,.94)*(1.+.22*pore+.072*growth)*weight*(1.-.22*seam);
  normal=normalize(normalize(vNormal)+corridorX*(.22*sign(edge)*seam-.27*df.x+.07*pore)-corridorZ*.23*df.y);
  roughnessFactor=clamp(.49-.32*value+.06*growth+.11*seam+.1*pore,.32,.68);
} else {
  // Honed stone. A 2.6 mm grout line and a shallow rolled bevel, softened by
  // actual pixel coverage rather than drawing a dark outline at all distances.
  vec2 tiles=floorQ/.61;
  vec2 gap=fract(tiles)-.5;
  vec2 border=(.5-abs(gap))*.61;
  vec2 aa=max(vec2(.00028),fwidth(floorQ)*.48);
  vec2 mortar=(1.-smoothstep(vec2(.0013)-aa,vec2(.0013)+aa,border))*min(vec2(1.),.0013/aa);
  vec2 roll=(1.-smoothstep(.001,.0037,border))*threadLOD(.016,floorPx);
  float grout=max(mortar.x,mortar.y);
  vec3 block=vec3(floor(tiles),3.);
  vec2 sampleQ=floorQ+roomHash(block)*8.;
  float cloud=roomGrain(vec3(sampleQ*6.,1.3))+.56*roomGrain(vec3(sampleQ*14.,6.1));
  float soft=roomGrain(vec3(sampleQ*39.,6.));
  float grain=roomGrain(vec3(sampleQ*287.,3.))*threadLOD(.004,floorPx);
  float vein=1.-smoothstep(.003,.027+floorPx*6.,abs(cloud+.12*soft-.15));
  vec3 stone=vec3(.558,.484,.41)*(1.+.14*cloud+.05*soft+.22*grain+.034*vein+.092*(roomHash(block)-.5));
  diffuseColor.rgb=mix(stone,vec3(.209,.18,.149),grout);
  vec2 slope=roll*.38*sign(gap)+vec2(grain,soft)*.047;
  normal=normalize(normalize(vNormal)+corridorX*slope.x+corridorZ*slope.y);
  roughnessFactor=mix(.34+.1*cloud+.09*soft,.9,grout);
}
`

function installGround(m, texture, ground) {
  const before = m.onBeforeCompile,
    base = m.customProgramCacheKey()
  m.customProgramCacheKey = () => base + '-woven-floor'
  m.onBeforeCompile = function (shader, renderer) {
    before.call(this, shader, renderer)
    shader.uniforms.loomWool = { value: texture }
    shader.uniforms.contactMap = { value: ground }
    shader.fragmentShader =
      woolShader +
      shader.fragmentShader
        .replace(
          '#include <clearcoat_normal_fragment_begin>',
          floorNormal + '\n#include <clearcoat_normal_fragment_begin>',
        )
        .replace(
          '#include <opaque_fragment>',
          `
       outgoingLight+=floorFuzz*sqrt(max(outgoingLight,vec3(0.)))*vec3(.66,.61,.58);
       #include <opaque_fragment>`,
        )
  }
}

export function dressFloor({ scene, objects, dims, sets }) {
  const rugs = new Map(),
    cover = contacts(dims, objects, sets, rugs),
    texture = wool()
  let floor
  scene.traverse((o) => {
    if (o.material?.name === 'Warm grey loop pile') floor = o.material
  })
  if (floor) installGround(floor, texture, cover.map)
  const sources = {
    runner: 'Burgundy field',
    medallion: 'Blue medallion',
    mat: 'Natural linen',
    braided: 'Braided yarn',
  }
  const fringe = wovenMaterial(null, 2, texture, cover.map, dims)
  for (const group of Object.values(objects)) {
    // Custom room IDs need not be the same as the source furniture IDs.
    const id = group.children.find((o) => Object.hasOwn(sources, o.userData.id))?.userData.id
    if (!id) continue
    let base, photo
    group.traverse((mesh) => {
      if (mesh.material?.name === sources[id]) base = mesh
      if (mesh.parent === group && mesh.material?.map) photo = mesh
    })
    if (!base) continue
    const top = photo || base,
      uv = pattern(top)
    const { w, d, h } = sample.pieces.find((p) => p.id === id)
    const body = clothMesh(),
      braid = id === 'braided'
    const surface = wovenMaterial(top.material, braid ? 1 : 0, texture, cover.map, dims)
    group.clear()
    if (braid) coiled(body, w * 0.5, h, uv)
    else {
      const edge = clothMesh()
      woven(body, edge, w, d, h, uv, Math.round(w * 10000))
      edge.mesh(group, fringe)
    }
    body.mesh(group, surface)
    rugs.set(group, id)
  }
  return cover.sync
}
