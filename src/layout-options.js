import { cartHeight, cartSpec, cartWarning } from './rolling.js'
import { imageRadius, analyse } from './sightlines.js'
import { clamp, intersects, local, norm, span } from './study.mjs'
import { walls } from './planner.js'
import { lighting } from './daylight.js'
import { scanDay } from './sun-scan.js'
import { units } from './units.js'

export function wallPoint(side, offset, { W, D }, inset = 0) {
  return {
    back: [offset, inset],
    right: [W - inset, offset],
    front: [W - offset, D - inset],
    left: [inset, D - offset],
  }[side]
}
export function blockedDoors(p, { W, D, openings }) {
  return openings
    .filter((o) => ['portal', 'deck', 'hall'].includes(o.type))
    .some((o) => {
      const [x, z] = wallPoint(o.side, (o.near + o.far) / 2, { W, D }, 0.3)
      return intersects(
        p,
        { x, z, a: ['left', 'right'].includes(o.side) ? 90 : 0, w: o.far - o.near, d: 0.6 },
        0,
      )
    })
}
export function plugDistance(tv, dims, socket) {
  if (!socket) return null
  const [x, z] = wallPoint(socket.side, socket.offset, dims)
  return Math.hypot(tv.x - x, tv.z - z)
}

// Ceiling-clamped support height bounds in centimetres (max >= min guaranteed).
export function heightLimits(state, panel, H = 2.72) {
  if (state?.cart) return [Math.round(cartSpec.min * 100), Math.round(cartSpec.max * 100)]
  if (!state?.wall) {
    const standH = panel?.withStand ?? (panel ? (panel.lift || 0) + panel.h : 0.9)
    const hi = Math.max(32, Math.min(86, Math.floor((H - standH - 0.02) * 100)))
    return [32, hi]
  }
  const half = (panel?.h ?? 0.83) / 2
  const lo = Math.max(55, Math.ceil(half * 100) + 2)
  const hi = Math.max(lo, Math.min(230, Math.floor((H - half - 0.02) * 100)))
  return [lo, hi]
}
const isSeat = (p) => p.kind || p.seating
const inside = (p, { W, D }) =>
  Math.min(p.x, W - p.x) >= span(p, [1, 0]) - 1e-6 &&
  Math.min(p.z, D - p.z) >= span(p, [0, 1]) - 1e-6
export function inspectOption(state, panel, dims, setting) {
  const analysis = analyse(state, panel)
  const light = {
    mode: 'day',
    closed: setting.closed,
    panes: setting.panes,
    coverings: setting.coverings,
  }
  const hits = lighting(state, panel, dims, analysis, light)
  const clear = analysis.rows.filter((r) => !r.m.behind && !r.block.covered).length
  const maxBlock = Math.max(
    ...analysis.rows.map((r) => (r.m.behind ? 1 : r.block.covered / r.block.total)),
  )
  return { state, analysis, panel, light, hits, clear, maxBlock }
}
function order(a, b) {
  const score = (o) => [
    o.clear,
    o.analysis.good,
    -o.maxBlock,
    -o.hits.exposed,
    -o.hits.rows.reduce((n, r) => n + r.window.length, 0),
    -Math.abs(o.analysis.focus.m.fov - 35),
    -o.analysis.focus.m.off,
  ]
  const l = score(a),
    r = score(b)
  for (let i = 0; i < l.length; i++) if (Math.abs(r[i] - l[i]) > 1e-6) return r[i] - l[i]
  return 0
}
// Search bounded positions on each wall. Only the chosen sofa may move.
// Keep all other items and occupants. Recheck circulation in the real room.
export function optionsForRoom(s, panel, dims, solids, setting, mount, move) {
  const { W, D, H } = dims
  const baseline = inspectOption(s, panel, dims, setting)
  const { stand, centre } = baseline.analysis.heights
  const cart = mount === 'cart'
  mount = mount === true || mount === 'wall'
  const wheelCentre = cartHeight(Math.round(centre * 100) / 100)
  const [minBaseCm, maxBaseCm] = heightLimits({ wall: false, cart: false }, panel, H)
  const [minWallCm, maxWallCm] = heightLimits({ wall: true, cart: false }, panel, H)
  const base = clamp(Math.round(stand * 100) / 100, minBaseCm / 100, maxBaseCm / 100)
  const height = clamp(Math.round(centre * 100) / 100, minWallCm / 100, maxWallCm / 100)
  const cabinet = [1.3, 1.6, 1.8, 1.9, 2.2].find((w) => w >= Math.max(panel.w, panel.footWidth))
  const w = mount ? panel.w : cart ? Math.max(panel.w, cartSpec.width) : cabinet
  const excluded = [],
    winners = []
  const focus = s.points[s.sofa]
  const fixed = Object.entries(s.points).filter(([id, p]) => id !== 'tv' && !p.hide && p.h > 0.045)
  const peak = (o) =>
    (o.peak = scanDay(setting.d, o.state, panel, dims, o.analysis, setting.closed, setting.panes))
  peak(baseline)
  for (const [side, label] of Object.entries(walls)) {
    const [lo, hi, a] = solids[side]
    const reject = (reason) => excluded.push(label + ' wall · ' + reason)
    if (cart && cartWarning(s.size)) {
      reject(cartWarning(s.size))
      continue
    }
    if (!mount && !cart && (!w || panel.footDepth > 0.42)) {
      reject('check the console footprint')
      continue
    }
    if (hi - lo < w) {
      reject('only ' + units.distance(hi - lo) + ' of continuous wall')
      continue
    }
    let best,
      hasTV = false,
      hasSeat = false
    for (const ratio of [0.5, 0, 1, 0.25, 0.75]) {
      const mid = lo + w / 2 + (hi - lo - w) * ratio
      const inset = mount ? 0.042 : cart ? cartSpec.depth / 2 + 0.06 : 0.27
      const x = side === 'back' || side === 'front' ? mid : side === 'left' ? inset : W - inset
      const z = side === 'left' || side === 'right' ? mid : side === 'back' ? inset : D - inset
      const c = mount ? height : cart ? wheelCentre : base + panel.lift + panel.h / 2
      const tv = {
        ...s.points.tv,
        x,
        z,
        a,
        w,
        y: mount ? c - panel.h / 2 : 0,
        h: c + panel.h / 2,
        d: mount ? 0.08 : cart ? cartSpec.depth : 0.42,
      }
      if (tv.h > H || !inside(tv, dims) || blockedDoors(tv, dims)) continue
      if (fixed.some(([id, p]) => !(move && id === s.sofa) && intersects(tv, p, 0))) continue
      hasTV = true
      for (const angle of move ? [0, 35, 31, 39, 30] : [0]) {
        let seat = focus
        if (angle) {
          const [sx, sz] = local(tv, 0, imageRadius(panel, angle) + (mount ? 0.04 : 0.02) - 0.09)
          seat = { ...focus, x: sx, z: sz, a: norm(a + 180) }
        }
        if (!inside(seat, dims) || blockedDoors(seat, dims) || intersects(tv, seat, 0)) continue
        if (fixed.some(([id, p]) => id !== s.sofa && intersects(seat, p, 0))) continue
        if (fixed.some(([id, p]) => id !== s.sofa && isSeat(p) && blockedDoors(p, dims))) continue
        hasSeat = true
        const state = {
          ...s,
          points: { ...s.points, tv, [s.sofa]: seat },
          wall: mount,
          cart,
          cartHeight: cart ? wheelCentre : s.cartHeight,
          // New positions are evaluated with the screen parallel to the wall.
          swivel: 0,
          tvTilt: 0,
          side,
          height,
          base,
          cabinet: cabinet || s.cabinet,
          centre: c,
        }
        const option = inspectOption(state, panel, dims, setting)
        if (option.analysis.rows.some((r) => r.m.behind)) continue
        if (!best || order(option, best) < 0) best = option
      }
    }
    if (best) {
      peak(best)
      winners.push(best)
    } else
      reject(
        !hasTV
          ? 'TV footprint conflicts with furniture or a door'
          : !hasSeat
            ? 'check seating space and doorways'
            : 'a viewer would be behind the TV',
      )
  }
  winners.sort(order)
  return { baseline, winners, excluded }
}
