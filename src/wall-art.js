import { span, pos, clamp } from './study.mjs'

export const artIds = ['autumn', 'canvas', 'runner-art', 'landscape']

export function artSettings(s) {
  const artMode = ['original', 'eye', 'clear'].includes(s.artMode)
    ? s.artMode
    : s.preset === 'original'
      ? 'original'
      : 'eye'
  const artHeight = Number.isFinite(s.artHeight) ? clamp(s.artHeight, 1, 1.85) : 1.5
  return { artMode, artHeight }
}

// The frame centres stay at their original horizontal positions. A work that
// would land over an opening or behind a tall object can live in another room.
export function setAside(frame, centre, s, dims, panel, tvVisible = true) {
  const { side, at, w, h } = frame
  const lateral = side === 'left' || side === 'right'
  const end = side === 'front' || side === 'right'
  const run = lateral ? dims.D : dims.W
  const normal = lateral ? [1, 0] : [0, 1]
  const across = lateral ? [0, 1] : [1, 0]
  const lower = centre - h / 2,
    upper = centre + h / 2
  const overlaps = (low, high, start, finish) =>
    high > lower - 0.04 &&
    low < upper + 0.04 &&
    start < at + w / 2 + 0.04 &&
    finish > at - w / 2 - 0.04
  const point = (p) => {
    const [x, z] = pos(p)
    const depth = lateral ? x : z
    return [lateral ? z : x, end ? (lateral ? dims.W : dims.D) - depth : depth]
  }
  if (tvVisible) {
    const tv = s.points.tv
    const [along, depth] = point(tv)
    if (s.wall ? s.side === side : depth < 0.75) {
      const half = panel.w / 2
      if (overlaps(s.centre - panel.h / 2, s.centre + panel.h / 2, along - half, along + half))
        return 'the TV'
    }
  }
  if (s.artMode !== 'eye') return ''
  for (const o of dims.openings) {
    if (o.side !== side) continue
    const start = side === 'left' || side === 'front' ? run - o.far : o.near
    if (overlaps(o.bottom || 0, o.top, start, start + o.far - o.near)) return 'an opening'
  }
  for (const [id, p] of Object.entries(s.points)) {
    if (id === 'tv' || p.hide || (p.y || 0) + p.h < lower - 0.04) continue
    const [along, depth] = point(p)
    if (depth - span(p, normal) > 0.12) continue
    const half = span(p, across)
    if (overlaps(p.y || 0, (p.y || 0) + p.h, along - half, along + half)) return 'furniture'
  }
  return ''
}
