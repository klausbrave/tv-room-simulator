import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { isOpen, kitchenPair } from './door-pair.js'
import { patternedGlass } from './door-glass.js'

const paint = (name, color, roughness = 0.55, metalness = 0) =>
  new T.MeshStandardMaterial({ name, color, roughness, metalness })

// Batch the mitres, beads and mouldings by finish on each moving leaf.
// The wall model already supplies the outer architrave and jambs.
function joiner(group, key) {
  const batches = new Map()
  function add(mat, geo, x, y, z) {
    if (!batches.has(mat)) batches.set(mat, [])
    batches.get(mat).push((geo.index ? geo.toNonIndexed() : geo).translate(x, y, z))
  }
  function box(mat, x, y, z, w, h, d, r = 0.001) {
    add(mat, r ? new RoundedBoxGeometry(w, h, d, 1, r) : new T.BoxGeometry(w, h, d), x, y, z)
  }
  function finish() {
    for (const [material, parts] of batches) {
      const mesh = new T.Mesh(mergeGeometries(parts), material)
      mesh.name = material.name
      if (key) mesh.userData.door = key
      mesh.receiveShadow = true
      group.add(mesh)
      for (const g of parts) g.dispose()
    }
  }
  return { box, add, finish }
}

function hardware(batch, m, far, rail, sign) {
  const { chrome, reveal } = m
  const axis = (mat, x, z, r, length) =>
    batch.add(mat, new T.CylinderGeometry(r, r, length, 28).rotateX(Math.PI / 2), x, rail, z)
  const x = far + sign * 0.068
  for (const face of [-1, 1]) {
    const depth = (z) => -0.022 + z * face
    // Spun backplate, shadow line, collar, stem, round nickel knob.
    axis(reveal, x, depth(0.0205), 0.035, 0.003)
    axis(chrome, x, depth(0.023), 0.034, 0.004)
    axis(chrome, x, depth(0.026), 0.029, 0.005)
    axis(reveal, x, depth(0.0285), 0.018, 0.002)
    axis(chrome, x, depth(0.031), 0.0165, 0.006)
    axis(chrome, x, depth(0.046), 0.012, 0.031)
    batch.add(chrome, new T.SphereGeometry(0.029, 32, 20).scale(1, 1, 0.9), x, rail, depth(0.077))
  }
  // Hinge barrels on the kitchen side are visible when you open a door.
  for (const y of [0.216, 0.967, 1.735]) {
    batch.box(chrome, -sign * 0.013, y, -0.002, 0.023, 0.083, 0.002)
    for (let j = -2; j <= 2; j++)
      batch.add(chrome, new T.CylinderGeometry(0.0043, 0.0043, 0.016, 12), 0, y + j * 0.017, 0)
  }
  batch.box(chrome, far, rail, -0.022, 0.0018, 0.06, 0.024, 0.0006)
  batch.box(reveal, far - sign * 0.001, rail, -0.022, 0.0018, 0.017, 0.011, 0.0005)
}

function buildLeaf(leaf, pair, m, atlas) {
  const { key, sign, x, z } = leaf
  const sash = new T.Group()
  sash.name = 'Kitchen door · ' + key
  sash.position.set(x, 0, z)
  const { width: w, height: h } = pair
  const batch = joiner(sash, key)
  const { box } = batch
  const { enamel, panel, reveal } = m
  const bottom = 0.01,
    top = bottom + h,
    center = (-sign * w) / 2
  const stile = 0.091,
    muntin = 0.054,
    aperture = (w - 2 * stile - muntin) / 2
  const low = bottom + 0.115,
    lowTop = 0.662,
    high = 0.787,
    highTop = top - 0.091
  const rail = (lowTop + high) / 2

  // Paint-grade frame and panel construction, leaving four real apertures
  // across the pair instead of putting an image over a solid slab.
  for (const d of [-1, 1])
    box(enamel, center + (d * (w - stile)) / 2, bottom + h / 2, -0.022, stile, h, 0.04, 0.002)
  for (const [a, b] of [
    [bottom, low],
    [lowTop, high],
    [highTop, top],
  ])
    box(enamel, center, (a + b) / 2, -0.022, w - 2 * stile + 0.0005, b - a, 0.04, 0.0015)
  for (const [a, b] of [
    [low, lowTop],
    [high, highTop],
  ])
    box(enamel, center, (a + b) / 2, -0.022, muntin, b - a + 0.0005, 0.04, 0.0015)
  for (const d of [-1, 1]) {
    const u = center + (d * (aperture + muntin)) / 2
    const height = lowTop - low
    box(panel, u, (low + lowTop) / 2, -0.022, aperture + 0.001, height + 0.001, 0.018, 0.003)
    for (const [a, b] of [
      [low, lowTop],
      [high, highTop],
    ]) {
      const y = (a + b) / 2
      for (const side of [-1, 1]) {
        // Rebated mouldings, a hairline shadow and a small rounded bead
        // on each side. The glass sits between the two timber stops.
        const band = (mat, width, offset, depth, thick, radius) => {
          const dz = -0.022 + side * depth
          for (const dir of [-1, 1]) {
            box(
              mat,
              u + dir * (aperture / 2 - offset),
              y,
              dz,
              width,
              b - a - 2 * offset + width,
              thick,
              radius,
            )
            box(
              mat,
              u,
              y + dir * ((b - a) / 2 - offset),
              dz,
              aperture - 2 * offset - width,
              width,
              thick,
              radius,
            )
          }
        }
        band(reveal, 0.003, 0.011, 0.006, 0.008, 0.0005)
        band(enamel, 0.01, 0.004, 0.011, 0.018, 0.002)
        band(enamel, 0.006, 0.009, 0.012, 0.008, 0.0026)
        band(enamel, 0.007, 0.001, 0.02, 0.006, 0.0025)
      }
    }
    const slot = (sign > 0 ? 0 : 2) + (d > 0 ? 0 : 1)
    const pane = new T.Mesh(new T.PlaneGeometry(aperture - 0.017, highTop - high - 0.017), m.glass)
    pane.name = 'Patterned glass ' + (slot + 1)
    pane.userData.door = key
    pane.rotation.y = Math.PI
    pane.position.set(u, (high + highTop) / 2, -0.022)
    const uv = pane.geometry.attributes.uv
    const region = atlas?.regions[slot] || [0, 0, 1, 1]
    const ref = new T.BufferAttribute(new Float32Array(12), 3)
    for (let i = 0; i < 4; i++)
      ref.setXYZ(
        i,
        region[0] + region[2] * uv.getX(i),
        1 - region[1] - region[3] * (1 - uv.getY(i)),
        slot,
      )
    pane.geometry.setAttribute('imageCoord', ref)
    sash.add(pane)
  }
  hardware(batch, m, -sign * w, rail, sign)
  batch.finish()
  return sash
}

export function installKitchenDoors(objects, model, dims, atlas) {
  const pair = kitchenPair(dims)
  if (!pair) return null
  const group = new T.Group()
  group.name = 'Double doors to kitchen'
  group.userData = { id: 'wall-pair', side: 'front' }
  const m = {
    enamel: paint('Hall joinery · enamel', 0xf4efe6, 0.47),
    panel: paint('Hall joinery · recessed panels', 0xe5dfd5, 0.6),
    reveal: paint('Rebates', 0x75695b),
    chrome: paint('Polished nickel', 0xf4f7ff, 0.145, 0.94),
    glass: patternedGlass(pair, atlas),
  }
  const batch = joiner(group)
  const parts = pair.leaves.map((leaf) => {
    const door = buildLeaf(leaf, pair, m, atlas)
    group.add(door)
    batch.box(
      m.enamel,
      leaf.x - leaf.sign * 0.004,
      pair.height / 2 + 0.01,
      pair.wall + 0.064,
      0.015,
      pair.height,
      0.017,
      0.002,
    )
    return { ...leaf, door }
  })
  batch.box(
    m.enamel,
    pair.centre,
    pair.height + 0.014,
    pair.wall + 0.064,
    pair.width * 2,
    0.014,
    0.017,
    0.002,
  )
  batch.finish()
  objects['wall-pair'] = group
  model.add(group)
  const amount = { left: 0, right: 0 }
  let lastTime
  function update(value, now, instant = false) {
    const dt = lastTime === undefined || instant ? 1 : Math.min(0.065, (now - lastTime) / 1000)
    lastTime = now
    let moving = false
    // Ease each hinge independently. A second tap reverses in place.
    for (const leaf of parts) {
      const target = +isOpen(value, leaf.key)
      const progress = T.MathUtils.clamp(
        (leaf.progress || 0) + (Math.sign(target - (leaf.progress || 0)) * dt) / 0.62,
        0,
        1,
      )
      leaf.progress = progress
      amount[leaf.key] = T.MathUtils.smoothstep(progress, 0, 1)
      leaf.door.rotation.y = leaf.angle(amount[leaf.key])
      moving ||= progress !== target
    }
    return moving
  }
  return { pair, group, amount, update, glass: m.glass.uniforms }
}
