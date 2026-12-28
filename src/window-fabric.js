import * as T from 'three'
import { drape, linenFor } from './drapery.js'

export function windowFabric(objects = {}) {
  const canvas = new T.MeshStandardMaterial({
    name: 'Oyster cloth',
    color: '#e2d7c4',
    roughness: 0.93,
    side: T.DoubleSide,
  })
  const enamel = new T.MeshStandardMaterial({ color: '#e7dfd0', roughness: 0.51 })
  const pewter = new T.MeshStandardMaterial({ color: '#ac9f8d', roughness: 0.42, metalness: 0.48 })
  return (parent, o, len, height, mask) => {
    const w = o.far - o.near,
      centre = (o.far + o.near) / 2
    const linen = linenFor(parent, o)
    const parked = o.type === 'deck' ? objects['curtain-' + o.side] : null
    const original = parked?.children.find((node) => node.userData.id === 'curtain-' + o.side)
    if (original) {
      // Keep the selectable root and its saved placement. The fixed curtain
      // track is a separate part of the original wall joinery.
      parked.remove(original)
      const sign = o.side === 'front' ? -1 : 1
      drape(parked, linen, w, 2.022, sign, true)(-0.27, 0.27, 1)
    }
    const head = Math.min(height - 0.025, o.top + 0.11)
    const bottom = o.bottom ?? 0
    const trackL = Math.max(0.005, o.near - Math.min(w * 0.23, 0.28))
    const trackR = Math.min(len - 0.005, o.far + Math.min(w * 0.23, 0.28))
    const roller = new T.Group(),
      curtains = new T.Group()
    parent.add(roller, curtains)
    function hardware(group, geometry, material, x, y, z) {
      const part = new T.Mesh(geometry, material)
      part.position.set(x, y, z)
      part.receiveShadow = true
      group.add(part)
      return part
    }
    const bar = (group, width, radius, x, y, z, material) =>
      hardware(
        group,
        new T.CylinderGeometry(radius, radius, width, 24).rotateZ(Math.PI / 2),
        material,
        x,
        y,
        z,
      )

    // The visible fabrics sit just inside the glass. Only the corresponding
    // light masks cast shadows, on the same plane as the ray-tested opening.
    const shaft = Math.min(o.top + 0.026, height - 0.03)
    bar(roller, w, 0.025, centre, shaft, 0.052, enamel)
    for (const x of [o.near + 0.007, o.far - 0.007])
      hardware(roller, new T.BoxGeometry(0.014, 0.06, 0.07), pewter, x, shaft, 0.04)
    const overlap = Math.min(0.035, o.near, len - o.far)
    const sheet = hardware(
      roller,
      new T.PlaneGeometry(w + overlap * 2, 1),
      canvas,
      centre,
      0,
      0.053,
    )
    const hem = bar(roller, w + overlap * 2, 0.009, centre, 0, 0.053, enamel)
    const sill = bar(roller, w + overlap * 2, 0.0025, centre, 0, 0.054, pewter)
    hardware(
      curtains,
      new T.BoxGeometry(trackR - trackL, 0.024, 0.033),
      enamel,
      (trackL + trackR) / 2,
      head + 0.008,
      0.1,
    )
    bar(curtains, trackR - trackL, 0.005, (trackL + trackR) / 2, head - 0.006, 0.116, pewter)
    const left = drape(curtains, linen, w, head - 0.016, 1, false, bottom)
    const right = drape(curtains, linen, w, head - 0.016, -1, false, bottom)
    const masks = [mask(), mask()]
    function block(index, low, high, base) {
      const m = masks[index]
      m.visible = high - low > 0.00001 && o.top - base > 0.00001
      if (!m.visible) return
      m.position.set((low + high) / 2, (base + o.top) / 2, 0)
      m.scale.set(high - low + 0.003, o.top - base + 0.003, 1)
    }
    let last
    return (covering, pane, cut) => {
      const blind = covering.kind === 'roller'
      roller.visible = !cut && blind
      curtains.visible = !cut && !blind
      const key = covering.kind + covering.open
      if (last === key) return
      last = key
      if (blind) {
        block(0, o.near, o.far, pane.top)
        masks[1].visible = false
        const y = Math.min(shaft - 0.008, pane.top)
        sheet.scale.y = shaft - y
        sheet.position.y = (shaft + y) * 0.5
        hem.position.y = y
        sill.position.y = y + 0.009
      } else {
        block(0, o.near, pane.near, bottom)
        block(1, pane.far, o.far, bottom)
        const f = covering.open / 100
        const a = covering.kind !== 'right',
          b = covering.kind !== 'left'
        const lap = a && b && !f ? 0.001 : 0
        left(trackL, a ? pane.near + lap : trackL, f, a && b)
        right(b ? pane.far - lap : trackR, trackR, f, a && b)
      }
    }
  }
}
