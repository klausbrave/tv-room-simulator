import { centreFor } from './rolling.js'
import { screenFrame, rad } from './study.mjs'
import { cols, gridRows, analyse, screenSamples } from './sightlines.js'
import { wallPose } from './mount.js'
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

// Project a ray from a point on the display to the first room boundary.
// Coordinates on each wall run clockwise, as in room.js.
export function openingAt({ W, D, openings }, x, y, z, dx, dy, dz) {
  const tx = dx === 0 ? Infinity : ((dx < 0 ? 0 : W) - x) / dx
  const tz = dz === 0 ? Infinity : ((dz < 0 ? 0 : D) - z) / dz
  const t = Math.min(tx, tz)
  if (!Number.isFinite(t) || t < 0) return -1
  const side = tx < tz ? (dx < 0 ? 'left' : 'right') : dz < 0 ? 'back' : 'front'
  const a = tx < tz ? z + t * dz : x + t * dx
  const u = side === 'front' ? W - a : side === 'left' ? D - a : a
  const h = y + t * dy
  return openings.findIndex(
    (o) =>
      o.side === side &&
      (o.type === 'window' || o.type === 'deck') &&
      u >= o.near &&
      u <= o.far &&
      h >= (o.bottom ?? 0) &&
      h <= o.top &&
      (!o.clear ||
        (!o.blocked &&
          u >= o.clear.near &&
          u <= o.clear.far &&
          h >= o.clear.bottom &&
          h <= o.clear.top &&
          Math.abs(u - o.clear.bar) > o.clear.half)),
  )
}

export function lighting(
  s,
  panel,
  dims,
  analysis,
  { mode = 'day', closed = [], panes, az = 135, alt = 10 } = {},
) {
  if (panes) dims = { ...dims, openings: panes }
  const face = screenFrame(s, s.points.tv, analysis.focus.m.target)
  const { origin, right, up, normal: n } = face
  const w = panel.active,
    h = (w * 9) / 16
  const sun = [Math.sin(az * rad), Math.tan(alt * rad), -Math.cos(az * rad)],
    front = dot3(sun, n)
  const lit = mode === 'sun' && front > 1e-6
  const isOpen = (id) => id >= 0 && !closed.includes(id) && mode !== 'night'
  const cells = screenSamples(panel, face).map(([x, y, z]) => {
    const id = lit ? openingAt(dims, x, y, z, ...sun) : -1
    return { x, y, z, lit: isOpen(id) }
  })
  const rows = analysis.rows.map(({ m, eye, block }) => {
    const sources = new Set()
    // Reflect the viewer once across the actual plane, then trace from
    // that virtual eye through the same points used for seat occlusion.
    const r = [m.eye[0] - origin[0], eye - origin[1], m.eye[1] - origin[2]]
    const depth = dot3(r, n)
    const window = [],
      masked = new Set(block.mask)
    if (!m.behind && mode !== 'night') {
      cells.forEach(({ x, y, z }, i) => {
        if (masked.has(i)) return
        const a = openingAt(
          dims,
          x,
          y,
          z,
          2 * depth * n[0] - (m.eye[0] - x),
          2 * depth * n[1] + y - eye,
          2 * depth * n[2] - (m.eye[1] - z),
        )
        if (!isOpen(a)) return
        sources.add(a)
        window.push(i)
      })
    }
    let glint = null
    if (lit && !m.behind) {
      // From the eye reflected behind the panel, intersect the sun direction with the plane.
      const scale = depth / front
      const a = dot3(r, right) + dot3(sun, right) * scale
      const y = dot3(r, up) + dot3(sun, up) * scale
      const fx = 0.5 + a / w,
        fy = 0.5 - y / h
      if (
        fx >= 0 &&
        fx < 1 &&
        fy >= 0 &&
        fy < 1 &&
        !masked.has(Math.floor(fy * gridRows) * cols + Math.floor(fx * cols))
      ) {
        const id = openingAt(dims, ...face.point(a, y), ...sun)
        if (isOpen(id)) {
          glint = [fx, fy]
          sources.add(id)
        }
      }
    }
    return { window, glint, sources: [...sources], blocked: block.mask }
  })
  return {
    rows,
    sun: cells.flatMap((c, i) => (c.lit ? [i] : [])),
    exposed: rows.filter((v) => v.window.length || v.glint).length,
    glints: rows.filter((v) => v.glint).length,
  }
}

// Compare without moving the actual layout. An angled mount has to extend
// farther for a wider case, so each option gets its own screen plane.
export function evaluate(s, panel, dims, light, solids) {
  const centre = centreFor(s, panel)
  const state = { ...s, centre }
  let mountShifted = false
  if (s.wall && solids) {
    const tv = wallPose(s, panel, dims, solids[s.side])
    const along = ['left', 'right'].includes(s.side) ? 'z' : 'x'
    mountShifted = Math.abs(tv[along] - s.points.tv[along]) > 1e-7
    state.points = { ...s.points, tv }
  }
  const analysis = analyse(state, panel)
  const lightingData = lighting(state, panel, dims, analysis, light)
  return { panel, state, light, analysis, lighting: lightingData, mountShifted }
}
