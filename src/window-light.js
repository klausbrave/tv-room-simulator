import { clamp, norm, deg } from './study.mjs'

export const glazed = (o) => o.type === 'window' || o.type === 'deck'
export const coveringTypes = {
  roller: 'Roller blind',
  left: 'Curtain · stacks left',
  right: 'Curtain · stacks right',
  pair: 'Curtains · centre split',
}

// Cross-sections of the joinery in the room mesh, projected onto the wall.
// The custom-plan builder uses a simpler 40 mm frame with a central mullion.
export function glassBounds(o) {
  const w = o.far - o.near,
    bottom = o.bottom ?? 0
  const door = o.type === 'deck'
  const edge = door ? 0.096 : o.division ? 0.041 : 0.02
  return {
    near: o.near + edge,
    far: o.far - edge,
    bottom: bottom + (door ? 0.159 : o.division ? 0.041 : 0),
    top: o.top - (door ? 0.09 : o.division ? 0.041 : 0),
    bar: o.near + w * (o.division ?? 0.5),
    half: door ? 0.051 : o.division ? 0.031 : 0.02,
  }
}

function areaOf({ near, far, bottom, top, bar, half }) {
  const width =
    Math.max(0, Math.min(far, bar - half) - near) + Math.max(0, far - Math.max(near, bar + half))
  return width * Math.max(0, top - bottom)
}

// Looking out from the room, wall coordinates always increase to the right.
// A roller exposes the glass below its hem. Curtains expose a vertical strip.
export function coveringsFor({ openings }, saved, photo = false) {
  return openings.map((o, i) => {
    if (!glazed(o)) return null
    const c = saved?.[i]
    const kind = o.type === 'deck' ? (o.side === 'front' ? 'right' : 'left') : 'roller'
    const initial = photo ? ({ back: 31, side: 75 }[o.key] ?? 100) : 100
    return {
      kind: typeof c?.kind === 'string' && Object.hasOwn(coveringTypes, c.kind) ? c.kind : kind,
      open: Number.isFinite(c?.open) ? clamp(Math.round(c.open), 0, 100) : initial,
    }
  })
}

// Preserve array positions so the nearest-boundary rays, GLSL and the wall
// masks all use the same window numbers, even with a door between two windows.
// Scale roller and curtain openings across glassBounds (centering split pairs
// on the glass midpoint) so 1% immediately exposes clear glass and 100% opens
// 100% of glazed area even on asymmetric-mullion windows and framed deck doors.
export function daylightOpenings({ openings }, coverings) {
  let total = 0,
    exposed = 0
  const closed = []
  const panes = openings.map((o, i) => {
    if (!glazed(o)) return o
    const { open, kind } = coverings[i]
    const f = open / 100,
      bottom = o.bottom ?? 0
    const glass = glassBounds(o)
    total += areaOf(glass)
    if (!open) closed.push(i)
    const gW = glass.far - glass.near,
      gH = glass.top - glass.bottom
    const pane = { ...o, bottom }
    if (kind === 'roller') pane.top = f === 0 ? bottom : f === 1 ? o.top : glass.bottom + gH * f
    if (kind === 'left') pane.near = f === 0 ? o.far : f === 1 ? o.near : glass.near + gW * (1 - f)
    if (kind === 'right') pane.far = f === 0 ? o.near : f === 1 ? o.far : glass.far - gW * (1 - f)
    if (kind === 'pair') {
      const mid = (glass.near + glass.far) / 2
      const pad = Math.abs(glass.bar - mid) < 1e-6 ? glass.half : 0
      const halfSpan = f === 0 ? 0 : pad + (gW / 2 - pad) * f
      pane.near = f === 1 ? o.near : mid - halfSpan
      pane.far = f === 1 ? o.far : mid + halfSpan
    }
    pane.clear = {
      ...glass,
      near: Math.max(glass.near, pane.near),
      far: Math.min(glass.far, pane.far),
      top: Math.min(glass.top, pane.top),
    }
    pane.blocked = areaOf(pane.clear) <= 1e-8
    exposed += areaOf(pane.clear)
    return pane
  })
  return { panes, closed, openArea: total ? exposed / total : 0, coverings }
}

export function openingLength(o, c) {
  return Math.round(openingMetres(o, c) * 100)
}
export function openingMetres(o, c) {
  const roller = c.kind === 'roller'
  return (c.open * (roller ? o.top - (o.bottom ?? 0) : o.far - o.near)) / 100
}

// Bearings are clockwise on the plan, +X to the right, -Z to the top.
// The top-down camera points straight down, with plan top at screen top.
export function cameraBearing(dir, north, plan = false) {
  return norm((plan ? 0 : Math.atan2(dir.x, -dir.z) * deg) - north)
}
export const wallBearing = (side, north) =>
  norm({ back: 0, right: 90, front: 180, left: 270 }[side] - north)
