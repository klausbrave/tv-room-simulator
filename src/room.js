import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { checkRoom } from './validate.js'
import sample from './showcase.json'
import config from './room.json'
import studio from '../examples/studio.json'
import { rad, constrain } from './study.mjs'
const base = import.meta.env.BASE_URL
import { readPlan } from './planner.js'
const params = new URLSearchParams(location.search)
export const room = params.has('custom')
  ? readPlan() || studio
  : params.has('example')
    ? studio
    : config
try {
  checkRoom(room)
} catch (e) {
  document.getElementById('loading').textContent = e.message
  throw e
}
export const demo = !!room.showcase
export const dims = demo
  ? sample.dims
  : { W: room.width, D: room.depth, H: room.height, openings: room.openings || [] }
const { W, D, H, openings } = dims
export const sofas = demo
  ? ['emerald', 'coral']
  : room.items
      .filter((x) => x.seat)
      .sort((a, b) => Number(!!a.hide) - Number(!!b.hide))
      .map((x) => x.id)
const children = { 'chest-books': 'chest', tabletop: 'pine-table', computer: 'desk' }
export const pieces = demo
  ? sample.pieces
  : room.items.map((x) => {
      const { id, label, model } = x
      const ref = sample.pieces.find((f) => f.id === model)
      return {
        w: ref?.w ?? 0.5,
        d: ref?.d ?? 0.5,
        h: ref?.h ?? 0.5,
        y: 0,
        a: 0,
        label: label || id,
        ...x,
      }
    })
export const sides = { back: [0, W, 0], right: [0, D, 270], front: [0, W, 180], left: [0, D, 90] }
// Report the longest continuous wall run in world coordinates.
export const solids = Object.fromEntries(
  Object.entries(sides).map(([side, [, len, a]]) => {
    let last = 0,
      best = [0, 0]
    const reverse = side === 'left' || side === 'front'
    for (const op of [
      ...openings.filter((o) => o.side === side).sort((a, b) => a.near - b.near),
      { near: len },
    ]) {
      if (op.near - last > best[1] - best[0]) best = [last, op.near]
      last = op.far
    }
    return [side, reverse ? [len - best[1], len - best[0], a] : [...best, a]]
  }),
)

function box(w, h, d, color, round = 0) {
  const geo = round ? new RoundedBoxGeometry(w, h, d, 3, round) : new T.BoxGeometry(w, h, d)
  const mesh = new T.Mesh(geo, new T.MeshStandardMaterial({ color, roughness: 0.85 }))
  mesh.castShadow = mesh.receiveShadow = true
  return mesh
}
// A shallow, neutral return outside an interior opening. Keep it out of
// the floor plan and cutaway, and never count a doorway as an exterior light.
function doorway(g, ceiling, near, far, bottom, top) {
  const centre = (near + far) * 0.5,
    w = far - near,
    h = top - bottom
  const paint = 0xfcf6ea,
    shade = 0xd0c3af
  const beyond = new T.Group()
  beyond.position.copy(g.position)
  beyond.rotation.copy(g.rotation)
  ceiling.add(beyond)
  function part(parent, x, y, z, width, height, depth, tint) {
    const m = box(width, height, depth, tint, 0.002)
    m.position.set(x, y, z)
    m.castShadow = false
    parent.add(m)
    return m
  }
  for (const k of [-1, 1]) {
    const x = centre + (k * w) / 2
    part(g, x - k * 0.006, (bottom + top) / 2, -0.05, 0.018, h, 0.118, paint)
    part(g, x + k * 0.026, (bottom + top) / 2, 0.01, 0.064, h, 0.015, paint)
    part(g, x + k * 0.047, (bottom + top) / 2, 0.018, 0.005, h, 0.005, shade)
    part(beyond, x + k * 0.175, (bottom + top) / 2, -0.76, 0.07, h + 0.26, 1.38, shade)
  }
  part(g, centre, top + 0.026, 0.01, w + 0.116, 0.064, 0.015, paint)
  part(g, centre, top - 0.006, -0.05, w, 0.018, 0.118, paint)
  part(beyond, centre, top + 0.048, -0.79, w + 0.41, 0.096, 1.42, paint)
  part(beyond, centre, bottom - 0.022, -0.8, w + 0.41, 0.04, 1.43, 0x997458)
  part(beyond, centre, (bottom + top) / 2, -1.46, w + 0.41, h + 0.22, 0.1, shade)
  part(beyond, centre, bottom + 0.05, -1.4, w + 0.31, 0.1, 0.027, paint)
  for (let i = 0; i < w / 0.15 + 1; i++)
    part(beyond, near + i * 0.15, bottom - 0.0017, -0.76, 0.0016, 0.001, 1.33, 0x634832)
}

function shell() {
  const root = new T.Group(),
    ceiling = new T.Group()
  const lid = box(W, 0.08, D, 0xfffbef)
  lid.material.name = 'Ceiling'
  lid.position.set(W / 2, H + 0.04, D / 2)
  ceiling.add(lid)
  const floor = box(W + 0.2, 0.12, D + 0.2, 0xede2ce)
  floor.material.name = 'Warm grey loop pile'
  floor.material.color.set(0xffffff)
  floor.position.set(W / 2, -0.06, D / 2)
  floor.userData.id = 'floor'
  root.add(floor)
  for (const [side, [, len, a]] of Object.entries(sides)) {
    const g = new T.Group()
    g.userData = { id: 'wall-' + side, side }
    g.position.set(
      ...{ back: [0, 0, 0], right: [W, 0, 0], front: [W, 0, D], left: [0, 0, D] }[side],
    )
    g.rotation.y = rad * a
    const panel = (l, r, b, t, color = 0xeee7d8, th = 0.1) => {
      if (t <= b || r <= l) return
      const m = box(r - l, t - b, th, color)
      if (th === 0.1) m.material.name = 'Ivory painted plaster'
      m.position.set((r + l) / 2, (b + t) / 2, -th / 2)
      g.add(m)
      return m
    }
    const skirt = (l, r) => {
      if (r <= l + 0.02) return
      const m = box(r - l, 0.082, 0.014, 0xf7f2e7, 0.002)
      m.position.set((l + r) / 2, 0.041, 0.0065)
      g.add(m)
    }
    let prev = -0.05
    for (const { near, far, bottom = 0, top, type } of openings
      .filter((o) => o.side === side)
      .sort((a, b) => a.near - b.near)) {
      panel(prev, near, 0, H)
      skirt(Math.max(0, prev), near)
      if (bottom > 0.082) skirt(near, far)
      panel(near, far, 0, bottom)
      panel(near, far, top, H)
      if (type === 'portal') doorway(g, ceiling, near, far, bottom, top)
      if (type === 'window') {
        const glass = panel(near, far, bottom, top, 0xaad6e6, 0.03)
        glass.material.name = 'Window glass'
        glass.castShadow = false
        glass.material.transparent = true
        glass.material.opacity = 0.46
        for (const u of [near, (near + far) / 2, far])
          panel(u - 0.02, u + 0.02, bottom, top, 0x444348, 0.07)
      }
      prev = far
    }
    panel(prev, len + 0.05, 0, H)
    skirt(Math.max(0, prev), len)
    root.add(g)
  }
  return { root, ceiling }
}

function coffeeTable({ w, d, h, color }) {
  const group = new T.Group()
  const top = Math.min(h * 0.19, 0.044)
  const add = (width, height, depth, x, y, z, r, finish = color || '#99512c') => {
    const piece = box(width, height, depth, finish, r)
    piece.material.name = 'Oiled walnut'
    piece.material.roughness = 0.39
    piece.position.set(x, y, z)
    group.add(piece)
    return piece
  }
  add(w, top, d, 0, h - top / 2, 0, 0.018)
  add(w * 0.87, top * 0.65, d * 0.82, 0, h - 1.29 * top, 0, 0.01, '#613823')
  const side = Math.min(w, d) * 0.093
  for (const i of [-1, 1])
    for (const j of [-1, 1]) {
      const leg = add(
        side,
        h - top * 1.5,
        side,
        w * 0.372 * i,
        (h - top * 1.5) * 0.5,
        d * 0.325 * j,
        0.012,
      )
      const p = leg.geometry.attributes.position
      for (let n = 0; n < p.count; n++) {
        const t = p.getY(n) / (h - top * 1.5) + 0.5
        p.setXYZ(
          n,
          p.getX(n) * (0.57 + 0.43 * t) + i * side * (0.5 - t) * 0.94,
          p.getY(n),
          p.getZ(n) * (0.57 + 0.43 * t) + j * side * (0.5 - t) * 0.81,
        )
      }
      leg.geometry.computeVertexNormals()
    }
  return group
}

export async function loadRoom() {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const load = async (file) => (await loader.loadAsync(base + file + '.glb')).scene
  const [library, lid, pedestal, wall, consoleUnit] = await Promise.all([
    load('room'),
    demo ? load('ceiling') : null,
    load('pedestal'),
    load('wall'),
    load('console'),
  ])
  const refs = Object.fromEntries(library.children.map((x) => [x.userData.id, x]))
  // Mesh compression changes mesh origins. Restore floor-centred pivots for drag and rotation.
  for (const ref of sample.pieces) {
    const group = new T.Group()
    const old = refs[ref.id]
    group.position.set(ref.x, ref.y, ref.z)
    group.rotation.y = ref.a * rad
    group.userData = { ...old.userData }
    library.add(group)
    group.attach(old)
    refs[ref.id] = group
  }
  for (const [k, p] of Object.entries(children)) refs[p].attach(refs[k])
  let root = library,
    ceiling = lid
  if (!demo) {
    ;({ root, ceiling } = shell())
    for (const item of pieces) {
      const ref = sample.pieces.find((f) => f.id === item.model)
      const g = ref ? refs[ref.id].clone() : new T.Group()
      g.userData = { id: item.id }
      if (ref) g.scale.set(item.w / ref.w, item.h / ref.h, item.d / ref.d)
      else if (room === studio && item.id === 'table') g.add(coffeeTable(item))
      else {
        const shape = item.glb
          ? await load(item.glb)
          : box(item.w, item.h, item.d, item.color || '#ba9873', 0.025)
        if (!item.glb) shape.position.y = item.h / 2
        g.add(shape)
      }
      constrain(item, W, D)
      root.add(g)
    }
  }
  const objects = Object.fromEntries(root.children.map((x) => [x.userData.id, x]))
  return { objects, model: root, ceiling, sets: { pedestal, wall, console: consoleUnit } }
}
