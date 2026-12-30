import { centreFor } from './rolling.js'
import { clamp, screenFrame, rad } from './study.mjs'
import {
  cols,
  gridRows,
  analyse,
  screenSamples,
  crossesBody,
  crossesBox,
  furnitureBoxes,
} from './sightlines.js'
import { wallPose } from './mount.js'
import { computeACR, panelOpticsFor, schlickFresnel, solarAttenuation } from './photometry.mjs'

const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

function rayOccluded(start, end, boxes, rows, skipRow) {
  for (const box of boxes) {
    const t = crossesBox(start, end, box)
    if (t > 1e-4 && t < 0.999) return true
  }
  if (rows) {
    for (const other of rows) {
      if (other === skipRow || !other.person || !other.body) continue
      const t = crossesBody(start, end, other)
      if (t > 1e-4 && t < 0.999) return true
    }
  }
  return false
}

// Project a ray from a point on the display to the first room boundary.
// Coordinates on each wall run clockwise, as in room.js.
// Optional blockers = { boxes, rows, skipRow } tests 3D interior occlusion.
export function openingAt({ W, D, openings }, x, y, z, dx, dy, dz, blockers = null) {
  const tx = dx === 0 ? Infinity : ((dx < 0 ? 0 : W) - x) / dx
  const tz = dz === 0 ? Infinity : ((dz < 0 ? 0 : D) - z) / dz
  const t = Math.min(tx, tz)
  if (!Number.isFinite(t) || t < 0) return -1
  const hitX = x + t * dx,
    hitY = y + t * dy,
    hitZ = z + t * dz
  const side = tx < tz ? (dx < 0 ? 'left' : 'right') : dz < 0 ? 'back' : 'front'
  const a = tx < tz ? hitZ : hitX
  const u = side === 'front' ? W - a : side === 'left' ? D - a : a
  const h = hitY
  const idx = openings.findIndex(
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
  if (idx < 0) return -1
  if (
    blockers &&
    rayOccluded([x, y, z], [hitX, hitY, hitZ], blockers.boxes, blockers.rows, blockers.skipRow)
  )
    return -1
  return idx
}

function activeRoomLuminaires(s, { W, D, H = 2.72 }) {
  const points = s?.points || {}
  const lamps = [
    // Wall sconce on left wall and ceiling downlight grid matching lighting.js
    { id: 'sconce', pos: [0.06, 1.57, D * 0.43], radiusRad: 0.055, nits: 4200 },
    { id: 'down-1', pos: [W * 0.3, H - 0.02, D * 0.28], radiusRad: 0.04, nits: 6500 },
    { id: 'down-2', pos: [W * 0.7, H - 0.02, D * 0.28], radiusRad: 0.04, nits: 6500 },
    { id: 'down-3', pos: [W * 0.3, H - 0.02, D * 0.54], radiusRad: 0.04, nits: 6500 },
    { id: 'down-4', pos: [W * 0.7, H - 0.02, D * 0.54], radiusRad: 0.04, nits: 6500 },
    { id: 'down-5', pos: [W * 0.3, H - 0.02, D * 0.8], radiusRad: 0.04, nits: 6500 },
    { id: 'down-6', pos: [W * 0.7, H - 0.02, D * 0.8], radiusRad: 0.04, nits: 6500 },
  ]
  const desk = points['window-table'] || points.desk || points['pine-table']
  if (desk && !desk.hide) {
    lamps.push({
      id: 'table-lamp',
      pos: [desk.x, (desk.h || 0.7) + 0.36, desk.z],
      radiusRad: 0.065,
      nits: 3600,
    })
  }
  return lamps
}

// The same window, sun and lamp rays reach both sides of an in-room
// comparison. Apply each panel's coating and emission to those rays once.
export function viewerContrast(panel, brightness, { cosTheta3D, ambientLux, sourceNits = 0 }) {
  const optics = panelOpticsFor(panel)
  const gain = Number.isFinite(brightness) ? Math.pow(clamp(brightness / 65, 0, 1.54), 1.35) : 1
  const specularNits = sourceNits * schlickFresnel(cosTheta3D, optics.R0) * (1 - 0.72 * optics.haze)
  return computeACR({
    sdrNits: Math.max(1, optics.sdrNits * gain),
    ambientLux,
    specularNits,
    cosTheta3D,
    modelOrClass: panel,
  })
}

export function lighting(
  s,
  panel,
  dims,
  analysis,
  { mode = 'day', closed = [], panes, openArea, az = 135, alt = 10, roomLights } = {},
) {
  if (panes) dims = { ...dims, openings: panes }
  const face = screenFrame(s, s.points.tv, analysis.focus.m.target)
  const { origin, right, up, normal: n } = face
  const w = panel.active,
    h = panel.activeHeight ?? (w * 9) / 16
  const sun = [Math.sin(az * rad), Math.tan(alt * rad), -Math.cos(az * rad)],
    front = dot3(sun, n)
  const lit = mode === 'sun' && alt > 0 && front > 1e-6
  const isOpen = (id) => id >= 0 && !closed.includes(id) && mode !== 'night'
  const boxes = s?.points ? furnitureBoxes(s.points, analysis.rows) : []
  const sceneBlockers = { boxes, rows: analysis.rows, skipRow: null }
  const cells = screenSamples(panel, face).map(([x, y, z]) => {
    const id = lit ? openingAt(dims, x, y, z, ...sun, sceneBlockers) : -1
    return { x, y, z, lit: isOpen(id) }
  })
  const lampsOn = roomLights ?? Boolean(s?.roomLights)
  const luminaires = lampsOn ? activeRoomLuminaires(s, dims) : []
  const optics = panelOpticsFor(panel)
  const glazedCount = Math.max(
    1,
    dims.openings.filter((o) => o.type === 'window' || o.type === 'deck').length,
  )
  const openFrac = Number.isFinite(openArea)
    ? openArea
    : clamp(1 - closed.length / glazedCount, 0, 1)
  const skyFactor = mode === 'night' ? 0 : clamp((alt + 6) / 24, 0, 1)
  const sunDni = mode === 'sun' ? solarAttenuation(alt) : 0
  const sunHitFrac = cells.filter((c) => c.lit).length / Math.max(1, cells.length)
  const ambientLux =
    (mode === 'night' ? 0 : openFrac * (85 + 340 * skyFactor + 420 * sunDni)) +
    sunHitFrac * 1800 * sunDni +
    (lampsOn ? 45 : 0) +
    (s?.biasLight ? 8 : 0)

  const rows = analysis.rows.map((rowObj) => {
    const { m, eye, block } = rowObj
    const sources = new Set()
    const rowBlockers = { boxes, rows: analysis.rows, skipRow: rowObj }
    // Reflect the viewer once across the actual plane, then trace from
    // that virtual eye through the same points used for seat occlusion.
    const r = [m.eye[0] - origin[0], eye - origin[1], m.eye[1] - origin[2]]
    const depth = dot3(r, n)
    const window = [],
      lampGlare = [],
      lampSources = new Set(),
      masked = new Set(block.mask)
    if (!m.behind) {
      cells.forEach(({ x, y, z }, i) => {
        if (masked.has(i)) return
        const rx = 2 * depth * n[0] - (m.eye[0] - x)
        const ry = 2 * depth * n[1] + y - eye
        const rz = 2 * depth * n[2] - (m.eye[1] - z)
        if (mode !== 'night') {
          const a = openingAt(dims, x, y, z, rx, ry, rz, rowBlockers)
          if (isOpen(a)) {
            sources.add(a)
            window.push(i)
          }
        }
        if (luminaires.length) {
          const rLen = Math.hypot(rx, ry, rz)
          if (rLen > 1e-6) {
            const ux = rx / rLen,
              uy = ry / rLen,
              uz = rz / rLen
            const lobe = luminaires[0].radiusRad + optics.angularBlurRad * 0.65
            for (const lamp of luminaires) {
              const lx = lamp.pos[0] - x,
                ly = lamp.pos[1] - y,
                lz = lamp.pos[2] - z
              if (lx * n[0] + ly * n[1] + lz * n[2] <= 0) continue
              const lDist = Math.hypot(lx, ly, lz)
              if (lDist < 1e-4) continue
              const cosAng = clamp((ux * lx + uy * ly + uz * lz) / lDist, -1, 1)
              if (Math.acos(cosAng) <= Math.max(lamp.radiusRad, lobe)) {
                if (!rayOccluded([x, y, z], lamp.pos, boxes, analysis.rows, rowObj)) {
                  lampGlare.push(i)
                  lampSources.add(lamp.id)
                  break
                }
              }
            }
          }
        }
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
        const id = openingAt(dims, ...face.point(a, y), ...sun, rowBlockers)
        if (isOpen(id)) {
          glint = [fx, fy]
          sources.add(id)
        }
      }
    }
    const cosTheta3D = m.behind ? 0 : Math.cos(clamp(m.incidence ?? m.off ?? 0, 0, 89) * rad)
    const skyLuminance = mode === 'night' ? 0 : 1200 + 3400 * skyFactor
    const winFrac = window.length / Math.max(1, cells.length)
    const lampFrac = lampGlare.length / Math.max(1, cells.length)
    const sourceNits =
      (winFrac > 0 ? skyLuminance * (0.35 + 0.65 * winFrac) : 0) +
      (glint ? 28000 * sunDni : 0) +
      (lampFrac > 0 ? 2400 * Math.min(1, lampFrac * 6) : 0)
    const incidence = { cosTheta3D, ambientLux, sourceNits }
    const acr = viewerContrast(panel, s?.tvBrightness, incidence)
    return {
      window,
      glint,
      sources: [...sources],
      blocked: block.mask,
      lampGlare,
      lamps: [...lampSources],
      ambientLux,
      specularNits: acr.specularNits,
      incidence,
      acr,
    }
  })
  const focusIdx = Math.max(0, analysis.rows.indexOf(analysis.focus))
  return {
    rows,
    sun: cells.flatMap((c, i) => (c.lit ? [i] : [])),
    exposed: rows.filter((v) => v.window.length || v.glint).length,
    glints: rows.filter((v) => v.glint).length,
    lampExposed: rows.filter((v) => v.lampGlare.length > 0).length,
    ambientLux,
    focusACR: rows[focusIdx]?.acr ?? rows[0]?.acr,
  }
}

// Compare without moving the actual layout. An angled mount has to extend
// farther for a wider case, so each option gets its own screen plane.
export function evaluate(s, panel, dims, light, solids) {
  const centre = centreFor(s, panel)
  const state = { ...s, centre, panelClass: panel.panelClass, abSplit: 0 }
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
