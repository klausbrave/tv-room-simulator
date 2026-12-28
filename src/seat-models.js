import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { furniture, cushionHeight, seatedEye, seatOffset } from './seats.js'
import { paddedPanel, pipedSeat, tailorSeat } from './upholstery.js'
import { local, rad } from './study.mjs'

const plain = (color, roughness = 0.86) => new T.MeshStandardMaterial({ color, roughness })
const timber = plain(0x513021, 0.56)
const recipes = new Map()
const tau = 2 * Math.PI
const vec = (x, y, z) => new T.Vector3(x, y, z)

// A repeat drawn from scratch. The chair uses coral leaves printed on oatmeal linen.
function weave(ground, leaves = false) {
  const c = document.createElement('canvas')
  c.width = c.height = 768
  const ctx = c.getContext('2d')
  ctx.fillStyle = ground
  ctx.fillRect(0, 0, 768, 768)
  if (leaves) {
    for (let i = -1; i < 4; i++)
      for (let j = -1; j < 3; j++) {
        ctx.save()
        ctx.translate(256 * i, 384 * j + ((i + 3) % 3) * 75)
        ctx.strokeStyle = '#bb4650'
        ctx.lineWidth = 7
        ctx.beginPath()
        ctx.moveTo(109, 385)
        ctx.bezierCurveTo(200, 232, 52, 178, 110, -3)
        ctx.stroke()
        for (const [x, y, angle, scale] of [
          [110, 352, 0.77, 0.98],
          [134, 275, -0.91, 0.89],
          [123, 195, 1.03, 0.97],
          [99, 115, -0.64, 0.87],
          [89, 31, 0.72, 0.8],
        ]) {
          ctx.save()
          ctx.translate(x, y)
          ctx.rotate(angle)
          ctx.scale(scale * 1.28, scale * 1.12)
          ctx.fillStyle = y === 195 ? '#c44c51' : '#bc3948'
          ctx.beginPath()
          ctx.moveTo(0, 0)
          ctx.bezierCurveTo(-42, -30, -62, -92, 0, -155)
          ctx.bezierCurveTo(49, -107, 76, -55, 0, 0)
          ctx.fill()
          ctx.strokeStyle = '#ebaa9260'
          ctx.lineWidth = 2
          for (let a = -28; a < 29; a += 5) {
            ctx.beginPath()
            ctx.moveTo(a, -28 - Math.abs(a) * 0.53)
            ctx.lineTo(a - 2, -122 + Math.abs(a) * 0.72)
            ctx.stroke()
          }
          ctx.restore()
        }
        ctx.restore()
      }
  }
  let seed = 4361
  const image = ctx.getImageData(0, 0, 768, 768)
  for (let i = 0; i < image.data.length; i += 4) {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    const variation =
      (seed / 4294967296 - 0.5) * 42 +
      ((i >> 2) % 3 === 0 ? 9 : 0) +
      (((i / 3072) | 0) % 3 === 0 ? -15 : 0)
    for (let k = 0; k < 3; k++) image.data[i + k] += variation
  }
  ctx.putImageData(image, 0, 0)
  const map = new T.CanvasTexture(c)
  map.colorSpace = T.SRGBColorSpace
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.anisotropy = 4
  return new T.MeshStandardMaterial({
    name: 'Woven linen',
    map,
    roughness: 0.97,
    side: T.DoubleSide,
  })
}

function mesh(g, geometry, material, x = 0, y = 0, z = 0) {
  const m = new T.Mesh(geometry, material)
  m.position.set(x, y, z)
  m.castShadow = m.receiveShadow = true
  g.add(m)
  return m
}
function soft(g, mat, w, h, d, x, y, z, r = 0.025, bend = null) {
  const geo =
    mat === timber
      ? new RoundedBoxGeometry(w, h, d, 3, r)
      : paddedPanel(w, h, d, r, bend, x * 17 + z * 11 + y * 21)
  return mesh(g, geo, mat, x, y, z)
}
function cord(g, mat, path, thickness = 0.004, cap = null) {
  const points = path.map((v) => vec(...v))
  if (cap) {
    // Lay the spiral on the stuffed end of the arm. A flat trim ring could
    // detach from raised edges or dip underneath the centre of the roll.
    cap.updateWorldMatrix(true, false)
    const probe = new T.Raycaster(vec(0, 0, 1), vec(0, 0, -1))
    for (const p of points) {
      probe.ray.origin.set(p.x, p.y, 1)
      const [hit] = probe.intersectObject(cap, false)
      if (hit) p.z = hit.point.z + 0.001
    }
  }
  const curve = new T.CatmullRomCurve3(points)
  return mesh(g, new T.TubeGeometry(curve, Math.max(24, path.length * 2), thickness, 7), mat)
}
function feet(parent, w, d) {
  const profile = [
    [0.019, 0],
    [0.032, 0.007],
    [0.035, 0.024],
    [0.03, 0.038],
    [0.02, 0.057],
    [0.027, 0.081],
    [0.042, 0.096],
    [0.043, 0.11],
    [0.038, 0.137],
  ].map(([x, y]) => new T.Vector2(x, y))
  const leg = new T.LatheGeometry(profile, 24)
  for (const x of [-1, 1])
    for (const z of [-1, 1]) {
      mesh(parent, leg, timber, (x * w) / 2, 0, (z * d) / 2).rotation.z = -x * 0.055
    }
}

// Loft rounded sections so the wings widen and curl out towards the top.
function wing(parent, mat, seam, s) {
  const stations = [
    [0.506, 0.296, -0.227, 0.052, 0.184],
    [0.575, 0.296, -0.239, 0.053, 0.19],
    [0.68, 0.301, -0.249, 0.055, 0.19],
    [0.835, 0.318, -0.254, 0.058, 0.173],
    [0.94, 0.343, -0.231, 0.061, 0.178],
    [1.006, 0.351, -0.235, 0.059, 0.171],
    [1.049, 0.349, -0.269, 0.054, 0.136],
    [1.07, 0.343, -0.316, 0.044, 0.081],
    [1.078, 0.342, -0.326, 0.022, 0.037],
    [1.079, 0.34, -0.326, 0.004, 0.008],
  ]
  const points = [],
    uv = [],
    indexes = [],
    piping = []
  const n = 40
  const shape = (x) => Math.sign(x) * Math.pow(Math.abs(x), 0.64)
  const path = new T.CatmullRomCurve3(
    stations.map(([y, x, z]) => vec(x, y, z)),
    false,
    'catmullrom',
  )
  const section = new T.CatmullRomCurve3(
    stations.map(([, , , rx, rz]) => vec(rx, rz, 0)),
    false,
    'catmullrom',
  )
  for (let j = 0; j <= 36; j++) {
    const { x, y, z } = path.getPoint(j / 36)
    const { x: rx, y: rz } = section.getPoint(j / 36)
    piping.push([s * x, y, z + rz])
    for (let i = 0; i <= n; i++) {
      const t = (i / n) * tau,
        zz = z + rz * shape(Math.sin(t)),
        xx = s * (x + rx * shape(Math.cos(t)))
      points.push(xx, y, zz)
      uv.push((i / n) * 0.88, y - 0.38)
      const k = j * (n + 1) + i
      if (i && j) {
        if (s > 0) indexes.push(k - n - 2, k - 1, k, k - n - 2, k, k - n - 1)
        else indexes.push(k - n - 2, k, k - 1, k - n - 2, k - n - 1, k)
      }
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setIndex(indexes)
  geo.computeVertexNormals()
  mesh(parent, geo, mat)
  cord(parent, seam, piping, 0.0034)
}

function wingback(base, top, leaf) {
  const cloth = weave(leaf ? '#c0b5ae' : '#496475', leaf),
    trim = plain(leaf ? 0xa25152 : 0x314954)
  feet(base, 0.62, 0.67)
  soft(base, cloth, 0.745, 0.195, 0.781, 0, 0.213, 0, 0.045)
  soft(base, timber, 0.7, 0.028, 0.732, 0, 0.118, 0, 0.012)
  pipedSeat(base, cloth, 0.585, 0.146, 0.654, 0, 0.377, 0.122)
  function drawButton(x, y, z) {
    if (leaf || z <= 0) return 0
    const dx = x - 0.143 * Math.round(x / 0.143)
    const r2 = dx * dx + y * y
    return (
      0.035 * Math.exp(-r2 * 510) + 0.004 * Math.cos(Math.atan2(y, dx) * 5) * Math.exp(-r2 * 390)
    )
  }
  soft(top, cloth, 0.7, 0.91, 0.14, 0, 0.645, -0.333, 0.063, (x, y, z) => [
    x * (1 + 0.15 * y),
    y - 0.17 * x * x,
    z - 0.094 * y,
  ])
  soft(top, cloth, 0.557, 0.344, 0.173, 0, 0.61, -0.208, 0.062, (x, y, z) => [
    x,
    y,
    z - 0.16 * y - 0.095 * x * x - drawButton(x, y, z),
  ])
  soft(top, cloth, 0.602, 0.337, 0.198, 0, 0.923, -0.262, 0.066, (x, y, z) => [
    x * (1 + y * 0.28),
    y - 0.22 * x * x,
    z - 0.153 * y + 0.19 * x * x - drawButton(x, y - 0.024, z),
  ])
  for (const side of [-1, 1]) {
    wing(top, cloth, trim, side)
    const front = soft(
      base,
      cloth,
      0.102,
      0.353,
      0.77,
      side * 0.334,
      0.305,
      0,
      0.035,
      (x, y, z) => [x + side * 0.011 * Math.cos(y * 19), y, z],
    )
    soft(top, cloth, 0.111, 0.182, 0.723, side * 0.334, 0.51, 0.024, 0.044)
    const roll = soft(
      top,
      cloth,
      0.148,
      0.153,
      0.662,
      side * 0.337,
      0.592,
      0.084,
      0.068,
      (x, y, z) => [x + side * 0.01 * z, y + 0.04 * z * z, z],
    )
    const curve = []
    for (let j = 0; j <= 30; j++) {
      const t = -1.69 + (j / 30) * 6.4,
        r = 0.06 - (j / 30) * 0.045
      curve.push([side * (0.339 + r * Math.cos(t)), 0.596 + r * Math.sin(t), 0.416])
    }
    cord(top, trim, curve, 0.0032, roll)
    cord(
      base,
      trim,
      [
        [side * 0.295, 0.167, 0.383],
        [side * 0.302, 0.32, 0.391],
        [side * 0.295, 0.41, 0.391],
        [side * 0.306, 0.451, 0.387],
      ],
      0.003,
      front,
    )
  }
  if (!leaf)
    for (const y of [0.61, 0.947])
      for (const x of [-0.143, 0, 0.143]) {
        mesh(
          top,
          new T.SphereGeometry(0.015, 18, 12).scale(1, 1, 0.62),
          trim,
          x,
          y,
          y > 0.8 ? -0.177 : -0.135 - 0.24 * x * x,
        )
      }
}
function sofa(base, top, two = false) {
  const fabric = weave('#d0b99b')
  feet(base, 1.85, 0.735)
  soft(base, fabric, 2.015, 0.205, 0.875, 0, 0.215, 0, 0.044)
  soft(top, fabric, 1.98, 0.639, 0.163, 0, 0.532, -0.366, 0.052)
  for (const side of [-1, 1]) soft(top, fabric, 0.18, 0.429, 0.883, side * 0.928, 0.425, 0, 0.068)
  for (const x of two ? [-0.41, 0.41] : [-0.547, 0, 0.547]) {
    pipedSeat(base, fabric, two ? 0.815 : 0.55, 0.166, 0.69, x, 0.367, 0.109)
    soft(top, fabric, two ? 0.826 : 0.568, 0.508, 0.219, x, 0.626, -0.247, 0.072).rotation.x = -0.18
  }
}
function occasional(base, top, kind) {
  if (kind === 'yoga') {
    const pad = plain(0x466d70),
      mark = plain(0xb8cfc3)
    mesh(base, new RoundedBoxGeometry(0.7, 0.009, 1.85, 3, 0.004), pad, 0, 0.0045, 0)
    for (const sign of [-1, 1]) {
      mesh(base, new T.BoxGeometry(0.54, 0.001, 0.003), mark, 0, 0.0095, sign * 0.79)
      mesh(base, new T.BoxGeometry(0.003, 0.001, 0.22), mark, 0, 0.0095, sign * 0.68)
    }
    return
  }
  if (kind === 'dining') {
    const flax = weave('#c5ac83')
    for (const side of [-1, 1]) {
      for (const end of [-1, 1]) {
        const leg = mesh(
          base,
          new T.CylinderGeometry(0.022, 0.014, 0.406, 18),
          timber,
          side * 0.195,
          0.204,
          end * 0.192,
        )
        leg.rotation.z = side * 0.063
        leg.rotation.x = -end * 0.048
      }
      soft(top, timber, 0.034, 0.48, 0.036, side * 0.198, 0.624, -0.211, 0.01).rotation.x = -0.113
      soft(base, timber, 0.028, 0.046, 0.381, side * 0.184, 0.372, 0, 0.006)
    }
    soft(base, timber, 0.477, 0.037, 0.439, 0, 0.391, 0, 0.014)
    soft(base, flax, 0.49, 0.074, 0.446, 0, 0.42, 0.036, 0.032)
    soft(top, timber, 0.476, 0.093, 0.042, 0, 0.824, -0.229, 0.017).rotation.x = -0.11
    for (let i = -2; i <= 2; i++)
      soft(
        top,
        timber,
        0.028,
        0.399,
        0.017,
        i * 0.065,
        0.611,
        -0.201 - 0.004 * i * i,
        0.006,
      ).rotation.x = -0.11
    return
  }
  if (kind === 'stool') {
    feet(base, 0.302, 0.248)
    const cloth = weave('#b59570')
    soft(base, cloth, 0.41, 0.116, 0.36, 0, 0.165, 0, 0.034)
    pipedSeat(base, cloth, 0.42, 0.14, 0.37, 0, 0.275, 0)
    return
  }
  const cloth = weave('#6c8790')
  pipedSeat(base, cloth, 0.572, 0.102, 0.55, 0, 0.053, 0)
  soft(top, cloth, 0.555, 0.363, 0.118, 0, 0.232, -0.198, 0.054).rotation.x = -0.126
  for (const side of [-1, 1])
    soft(top, cloth, 0.067, 0.148, 0.265, side * 0.249, 0.127, -0.098, 0.031).rotation.x = -0.24
}
export function seatModel(kind) {
  if (!recipes.has(kind)) {
    const g = new T.Group(),
      base = new T.Group(),
      top = new T.Group()
    g.add(base, top)
    if (kind === 'couch' || kind === 'love') sofa(base, top, kind === 'love')
    else if (kind === 'leaf' || kind === 'high') wingback(base, top, kind === 'leaf')
    else occasional(base, top, kind)
    if (kind !== 'yoga') tailorSeat(g)
    const box = new T.Box3().setFromObject(g, true)
    const { x, y, z } = box.getSize(new T.Vector3())
    for (const part of g.children) part.position.z = -(box.min.z + box.max.z) / 2
    g.userData.extent = [x, y, z]
    recipes.set(kind, g)
  }
  return recipes.get(kind).clone()
}
export function sizeModel(group, p) {
  // Seat and back scale separately, so changing seated height keeps the feet on the floor.
  const [base, top] = group.children
  const [w, tall, d] = group.userData.extent
  if (furniture[p.kind]?.places === 0) {
    group.scale.set(p.w / w, p.h / tall, p.d / d)
    // Keep the leading edge above the pile of the sample rugs.
    base.position.y = p.kind === 'yoga' ? 0.022 / group.scale.y : 0
    return
  }
  const split = furniture[p.kind]?.cushion ?? 0.45
  group.scale.set(p.w / w, 1, p.d / d)
  base.scale.y = p.cushion / split
  top.scale.y = (p.h - p.cushion) / (tall - split)
  top.position.y = p.cushion - split * top.scale.y
}

const skin = plain(0xbebfbe),
  shirt = plain(0x939ca3),
  trousers = plain(0x626e7b),
  shoe = plain(0x444e55)
const unitBox = new RoundedBoxGeometry(1, 1, 1, 4, 0.32)
const unitOval = new T.SphereGeometry(1, 24, 18)
function block(g, mat, size, xyz) {
  const m = mesh(g, unitBox, mat, ...xyz)
  m.scale.set(...size)
  return m
}
function limb(g, mat, width, depth, from, to) {
  const a = vec(...from),
    b = vec(...to),
    v = b.clone().sub(a)
  const m = block(g, mat, [width, v.length() + 0.035, depth], a.lerp(b, 0.5).toArray())
  m.quaternion.setFromUnitVectors(vec(0, 1, 0), v.normalize())
}
function figure(viewer, p) {
  const g = new T.Group(),
    h = viewer.height / 175
  const floor = p.y + cushionHeight(viewer.sofa, p)
  const eye = seatedEye(viewer, p) - floor
  const width = Math.min(h, p.w < 1.15 ? p.w / 0.69 : (p.w * 0.26) / 0.45, 1.12)
  const shoulder = eye - 0.19 * h
  const kneeZ = Math.max(0.265, p.d * 0.5 + 0.045)
  const knee = Math.min(0.515 * h, floor + 0.086) - floor
  const foot = Math.max(-floor + 0.042, knee - 0.424 * h)
  const depth = (eye - 0.24 * h - 0.113) / 2
  block(g, trousers, [0.334 * width, 0.156 * h, 0.242 * h], [0, 0.066 * h, -0.048])
  block(
    g,
    shirt,
    [0.339 * width, Math.max(0.125, 2 * depth + 0.118), 0.196 * h],
    [0, shoulder - depth - 0.02, -0.085],
  ).rotation.x = -0.09
  block(g, skin, [0.102 * h, 0.125 * h, 0.105 * h], [0, eye - 0.134 * h, -0.09])
  const head = mesh(g, unitOval, skin, 0, eye - 0.024 * h, -0.09)
  head.scale.set(0.081 * h, 0.108 * h, 0.094 * h)
  head.rotation.x = 0.04
  const shoulders = mesh(g, unitOval, shirt, 0, shoulder - 0.036 * h, -0.096)
  shoulders.scale.set(0.216 * width, 0.078 * h, 0.101 * h)
  for (const side of [-1, 1]) {
    const x = side * 0.1 * width
    if (p.kind === 'floor') {
      const bent = [side * 0.21, 0.109 * h, 0.201 * h]
      const ankle = [-side * 0.063, 0.046 * side + 0.04, 0.315 * h]
      limb(g, trousers, 0.138 * width, 0.125 * h, [x, 0.063, -0.034], bent)
      limb(g, trousers, 0.1 * width, 0.11 * h, bent, ankle)
      block(g, shoe, [0.16, 0.078, 0.09], [-side * 0.121, ankle[1], ankle[2] - 0.022]).rotation.y =
        -side * 0.31
    } else {
      limb(g, trousers, 0.139 * width, 0.149 * h, [x, 0.074 * h, -0.03], [x * 1.13, knee, kneeZ])
      limb(
        g,
        trousers,
        0.108 * width,
        0.112 * h,
        [x * 1.13, knee, kneeZ],
        [x * 1.25, foot, kneeZ + 0.065 * h],
      )
      block(g, shoe, [0.118 * width, 0.084 * h, 0.237 * h], [x * 1.25, foot, kneeZ + 0.114 * h])
    }
    const elbow = [side * 0.187 * width, 0.221 * h, 0.038]
    limb(g, shirt, 0.097 * width, 0.112 * h, [side * 0.168 * width, shoulder - 0.01, -0.092], elbow)
    limb(g, skin, 0.078 * width, 0.079 * h, elbow, [x, 0.176 * h, 0.24])
    block(g, skin, [0.079 * width, 0.056 * h, 0.119 * h], [x, 0.17 * h, 0.27])
  }
  return g
}
export function viewerModels(scene) {
  const actors = new Map()
  const discard = (actor) => {
    scene.remove(actor)
    actor.traverse((x) => {
      if (x.isMesh && x.geometry !== unitBox && x.geometry !== unitOval) x.geometry.dispose()
    })
  }
  return (state, fromSeat) => {
    const used = new Set()
    for (const viewer of state.people) {
      const { sofa, seat } = viewer,
        chair = state.points[sofa]
      if (!chair || chair.hide || (fromSeat && state.sofa === sofa && state.seat === seat)) continue
      const id = sofa + '/' + seat
      const shape = [
        viewer.height,
        seatedEye(viewer, chair),
        chair.kind,
        chair.w,
        chair.d,
        chair.cushion,
      ].join('/')
      let actor = actors.get(id)
      if (actor?.userData.shape !== shape) {
        if (actor) discard(actor)
        actor = figure(viewer, chair)
        actor.userData = { shape, move: sofa, person: viewer.profile, seat }
        actors.set(id, actor)
        scene.add(actor)
      }
      const [x, z] = local(chair, seatOffset(chair, seat), 0)
      actor.position.set(x, cushionHeight(sofa, chair) + chair.y, z)
      actor.rotation.y = chair.a * rad
      used.add(id)
    }
    for (const [id, actor] of actors)
      if (!used.has(id)) {
        discard(actor)
        actors.delete(id)
      }
    return [...actors.values()]
  }
}
