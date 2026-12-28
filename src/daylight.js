import { axis, dot, rad } from './study.mjs'
import { cols, gridRows, analyse } from './sightlines.js'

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
  const [u, n] = axis(s.points.tv)
  const [tx, tz] = analysis.focus.m.target
  const w = panel.active,
    h = (w * 9) / 16
  const sun = [Math.sin(az * rad), -Math.cos(az * rad)],
    front = dot(sun, n)
  const elevation = Math.tan(alt * rad)
  const lit = mode === 'sun' && front > 1e-6
  const isOpen = (id) => id >= 0 && !closed.includes(id) && mode !== 'night'
  const cells = Array.from({ length: cols * gridRows }, (_, i) => {
    const a = (((i % cols) + 0.5) / cols - 0.5) * w
    const y = s.centre + (0.5 - (Math.floor(i / cols) + 0.5) / gridRows) * h
    const x = tx + u[0] * a,
      z = tz + u[1] * a
    const id = lit ? openingAt(dims, x, y, z, sun[0], elevation, sun[1]) : -1
    return { x, y, z, lit: isOpen(id) }
  })
  const rows = analysis.rows.map(({ m, eye, block }) => {
    const sources = new Set()
    // Trace the reflected eye ray towards the opening, with the screen as a vertical mirror.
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
          2 * m.perp * n[0] - (m.eye[0] - x),
          y - eye,
          2 * m.perp * n[1] - (m.eye[1] - z),
        )
        if (!isOpen(a)) return
        sources.add(a)
        window.push(i)
      })
    }
    let glint = null
    if (lit && !m.behind) {
      // From the eye reflected behind the panel, intersect the sun direction with the plane.
      const scale = m.perp / front
      const a = m.shift + dot(sun, u) * scale
      const y = eye + elevation * scale
      const fx = 0.5 + a / w,
        fy = 0.5 - (y - s.centre) / h
      if (
        fx >= 0 &&
        fx < 1 &&
        fy >= 0 &&
        fy < 1 &&
        !masked.has(Math.floor(fy * gridRows) * cols + Math.floor(fx * cols))
      ) {
        const id = openingAt(dims, tx + u[0] * a, y, tz + u[1] * a, sun[0], elevation, sun[1])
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

// Keep TV centre in plan fixed across the two comparisons. The selected stand
// changes the screen height. Only the explicit Apply button moves a real object.
export function evaluate(s, panel, dims, light) {
  const centre = s.wall ? s.height : s.base + panel.lift + panel.h / 2
  const state = { ...s, centre }
  const analysis = analyse(state, panel)
  const lightingData = lighting(state, panel, dims, analysis, light)
  return { panel, state, light, analysis, lighting: lightingData }
}
