import { clamp, local, constrain, vec, span, axis, delta, pos, dot } from './study.mjs'

// Planning proxy based on the published footprint and nominal centre range of
// the Eiffel V2 FT88. The panel-to-post offset and shelf positions are estimates.
// Verify actual mounting-hole offsets and bracket travel for the chosen TV.
export const cartSpec = Object.freeze({
  width: 0.999,
  depth: 0.578,
  min: 1.1,
  max: 1.3,
  centre: 1.16,
  shelf: 0.433,
  minTV: 55,
  maxTV: 88,
  source: 'https://fitueyes.com/products/eiffel-v2-ft88-tv-stand?variant=41140399013949',
})
export const supportCode = (s) => (s.wall ? '1' : s.cart ? '2' : '0')
export const heightKey = (s) => (s.wall ? 'height' : s.cart ? 'cartHeight' : 'base')
export function cartHeight(value) {
  return Number.isFinite(value) ? clamp(value, cartSpec.min, cartSpec.max) : cartSpec.centre
}
export const centreFor = (s, panel) =>
  s.wall ? s.height : s.cart ? cartHeight(s.cartHeight) : s.base + panel.lift + panel.h / 2
export const cartWarning = (diagonal) =>
  diagonal < cartSpec.minTV || diagonal > cartSpec.maxTV
    ? 'Outside the example stand’s 55–88″ range. Check a different stand.'
    : ''
export function floorSize(s, w) {
  return { w: Math.max(w, s.cart ? cartSpec.width : s.cabinet), d: s.cart ? cartSpec.depth : 0.42 }
}
// Shift the whole assembly along its facing. Stop at the first wall so that
// an angled stand cannot slide sideways on contact.
export function travel(tv, W, D, points) {
  const away = vec(tv.a)
  let back = Infinity,
    front = Infinity
  for (const [i, mid, length] of [
    [0, tv.x, W],
    [1, tv.z, D],
  ]) {
    const edge = span(tv, i ? [0, 1] : [1, 0])
    const f = away[i]
    if (Math.abs(f) < 1e-7) continue
    const low = (mid - edge) / Math.abs(f),
      high = (length - mid - edge) / Math.abs(f)
    back = Math.min(back, f > 0 ? low : high)
    front = Math.min(front, f > 0 ? high : low)
  }
  // Sweep the assembly against every visible piece, including angled sofas.
  // A drag can leave a pre-existing overlap. Allow a roll out of that overlap.
  for (const [id, p] of Object.entries(points || {})) {
    if (id === 'tv' || p.hide || p.h <= 0.04) continue
    const offset = delta(pos(p), pos(tv))
    let enter = -Infinity,
      leave = Infinity
    for (const a of [...axis(tv), ...axis(p)]) {
      const gap = dot(offset, a),
        extent = span(tv, a) + span(p, a),
        speed = dot(away, a)
      if (Math.abs(speed) < 1e-7) {
        if (Math.abs(gap) >= extent - 1e-7) {
          enter = Infinity
          break
        }
      } else {
        const left = (gap - extent) / speed,
          right = (gap + extent) / speed
        enter = Math.max(enter, Math.min(left, right))
        leave = Math.min(leave, Math.max(left, right))
      }
    }
    if (enter >= leave - 1e-7) continue
    if (enter >= -1e-7) front = Math.min(front, enter)
    if (leave <= 1e-7) back = Math.min(back, -leave)
  }
  return [Math.max(0, back), Math.max(0, front)]
}
export function roll(tv, metres, W, D, points) {
  const [back, front] = travel(tv, W, D, points)
  const amount = clamp(metres, -back, front)
  ;[tv.x, tv.z] = local(tv, 0, amount)
  constrain(tv, W, D)
  return amount
}
export function switchFloor(s, cart, panel, W, D) {
  const t = s.points.tv
  const fromWall = s.wall
  const flush = !fromWall && travel(t, W, D)[0] < 0.001
  s.wall = false
  s.cart = cart
  if (cart) s.cartHeight = cartHeight(s.cartHeight)
  Object.assign(t, floorSize(s, panel.w))
  constrain(t, W, D)
  if (flush) roll(t, -Math.max(W, D), W, D)
}
// The query distance is measured from the original console, before allowing
// for a deeper base. The same link gives the same screen plane on reload.
export function cartLink(s, query, panel, W, D) {
  if (query.get('support') !== 'cart' || s.wall) return false
  const t = s.points.tv
  const orig = [t.x, t.z]
  const shift = query.get('advance')
  const delta = /^(?:[1-9]?\d|100)$/.test(shift) ? Number(shift) / 100 : 0
  const elevation = query.get('centre')
  if (/^1[1-3]\d$/.test(elevation)) s.cartHeight = cartHeight(Number(elevation) / 100)
  switchFloor(s, true, panel, W, D)
  const v = vec(t.a)
  const correction = (t.x - orig[0]) * v[0] + (t.z - orig[1]) * v[1]
  if (delta > 0) roll(t, Math.max(0, delta - correction), W, D, s.points)
  return true
}
