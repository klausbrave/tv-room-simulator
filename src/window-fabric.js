import * as T from 'three'
import { clamp } from './study.mjs'

// Each panel retains its amount of cloth. As the runners draw together the
// pleats deepen. The hem drifts slightly under the gathered heading.
function drape(parent, fabric, span, height, sign) {
  const folds = clamp(Math.round(span / 0.14), 5, 26)
  const geo = new T.PlaneGeometry(1, 1, folds * 14, 48)
  const { position, uv } = geo.attributes
  const colours = new T.BufferAttribute(new Float32Array(3 * uv.count), 3)
  geo.setAttribute('color', colours)
  const weave = uv.clone()
  for (let i = 0; i < uv.count; i++)
    weave.setXY(i, uv.getX(i) * span * 2.9, uv.getY(i) * height * 1.85)
  geo.setAttribute('uv1', weave)
  const mesh = new T.Mesh(geo, fabric)
  mesh.receiveShadow = true
  parent.add(mesh)
  return (from, to, raised) => {
    const width = to - from
    mesh.visible = width > 0.003
    if (!mesh.visible) return
    const depth = Math.min((width / folds) * 1.8, 0.044 + 0.017 * raised)
    const step = Math.PI * 2 * folds
    for (let i = 0; i < uv.count; i++) {
      const u = uv.getX(i),
        v = uv.getY(i),
        hem = 1 - v
      const gather = Math.exp(-hem * 28)
      const wave =
        step * u +
        sign * 0.78 * Math.sin(14 * u + 3 * v) +
        hem * (0.94 * Math.sin(10 * u + 6 * v) + 0.56 * Math.cos(17 * u + 5 * v))
      const crease = Math.cos(wave)
      const curl = Math.sin(wave * 2 + 0.8 * sign) * (0.19 + gather * 0.19)
      const lip = 0.004 * (1 - crease) + 0.005 * Math.sin(19 * u)
      const spread = Math.min(0.085, width * 0.35) * Math.pow(hem, 5) * raised
      const x =
        from +
        width * u +
        spread * (u - 0.5) +
        Math.sin(u * Math.PI) *
          Math.min(0.033, width * 0.077) *
          (hem * Math.sin(5 * v + 4 * u) + 0.22 * Math.sin(wave) * gather)
      const z =
        0.119 +
        depth * (crease + curl) +
        0.012 * Math.sin(u * 23 + 4 * v) +
        0.019 * Math.pow(hem, 5)
      position.setXYZ(
        i,
        x,
        0.012 + height * v + lip * Math.pow(hem, 6) - 0.006 * crease * gather,
        z,
      )
      const seam = v < 0.036 || v > 0.945 || u === 0 || u === 1 ? 0.79 : 1
      const tint = seam * (0.82 + 0.17 * crease) * (1 - 0.17 * gather)
      colours.setXYZ(i, tint, tint, tint)
    }
    colours.needsUpdate = position.needsUpdate = true
    geo.computeVertexNormals()
    geo.computeBoundingSphere()
  }
}

export function windowFabric() {
  const linen = new T.MeshStandardMaterial({
    name: 'Pleated curtain linen',
    color: '#eee4d4',
    vertexColors: true,
    roughness: 0.93,
    side: T.DoubleSide,
  })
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
    const left = drape(curtains, linen, w, head - 0.016, 1)
    const right = drape(curtains, linen, w, head - 0.016, -1)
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
        left(trackL, a ? pane.near + (b ? 0.001 : 0) : trackL, f)
        right(b ? pane.far - (a ? 0.001 : 0) : trackR, trackR, f)
      }
    }
  }
}
