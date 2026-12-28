import { units } from './units.js'
import {
  add,
  axis,
  clamp,
  dot,
  norm,
  rad,
  sight,
  vec,
  intersects,
  constrain,
  local,
} from './study.mjs'
import {
  profiles,
  chairPlaces,
  furniture,
  seatedEye,
  seatOffset,
  occupant,
  useSeat,
  cushionHeight,
} from './seats.js'

export const grades = ['#087557', '#ad5806', '#bc3347']
export const angleLimit = 35
export const tiltLimit = 15
export const FOV_MIN = 30,
  FOV_MAX = 40
export function imageRadius(panel, field, off = 0) {
  // The locus of an angle subtended by the screen endpoints is a circular arc.
  const k = Math.cos(off * rad) / Math.tan(field * rad)
  return 0.5 * panel.active * (k + Math.hypot(k, 1))
}
export function idealHeight(eyes, panel) {
  const values = [...eyes].sort((a, b) => a - b)
  const mid = Math.floor(values.length / 2)
  const centre = (values[mid] + values[Math.floor((values.length - 1) / 2)]) / 2
  return { centre, edge: centre - panel.h / 2, stand: centre - panel.h / 2 - panel.lift }
}

// All references seat the same people on the same furniture. Coordinates
// are x, z in metres and yaw in degrees, in the order used by the sample room.
export const groupExamples = {
  audience: {
    size: 65,
    base: 0.7,
    cabinet: 1.6,
    layout: [
      [2.45, 2.72, 180],
      [0.67, 1.85, 106],
      [4.23, 1.85, 254],
      [0.76, 3.44, 151],
      [4.14, 3.44, 209],
    ],
  },
  staggered: {
    size: 65,
    base: 0.7,
    cabinet: 1.6,
    layout: [
      [1.76, 2.3, 161],
      [1.35, 3.29, 159],
      [3.92, 1.83, 217],
      [2.85, 3.64, 187],
      [3.79, 3.29, 192],
    ],
  },
  arc: {
    size: 77,
    base: 0.62,
    cabinet: 1.9,
    layout: [
      [2.68, 3.28, 188],
      [1, 2.13, 136],
      [3.91, 1.86, 196],
      [1.21, 3.59, 188],
      [4.23, 3.21, 191],
    ],
  },
}
// Preserve the viewer numbers when comparing seat 8 in the chair and on the loveseat.
groupExamples.clear = {
  ...groupExamples.arc,
  layout: groupExamples.arc.layout.map((position, i) => (i === 2 ? [3.91, 1.91, 196] : position)),
}
export function groupLayout(s, count = 8, name = 'audience') {
  const p = s.points
  const place = (id, x, z, a) => Object.assign(p[id], { x, z, a, hide: false })
  for (const k of [
    'desk',
    'chest',
    'pine-table',
    'ottoman',
    'cushions',
    'marble',
    'corner-books',
    'cantilever',
    'chair-one',
    'chair-two',
    'chair-three',
    'window-table',
  ])
    if (p[k]) p[k].hide = true
  const { size, base, cabinet, layout } = groupExamples[name]
  Object.assign(s, {
    size,
    wall: false,
    base,
    cabinet,
    height: 1.19,
    side: 'back',
    sofa: 'emerald',
    seat: 0,
    selected: 'tv',
    preset: name,
    people: [],
  })
  place('tv', 2.45, 0.3, 0)
  p.coral.places = 2
  const chairs = ['emerald', 'coral', 'added_1', 'added_2', 'added_3']
  for (const [index, kind] of ['love', 'high', 'leaf'].entries()) {
    const { w, d, h, cushion } = furniture[kind]
    p[chairs[index + 2]] = { w, d, h, cushion, kind, y: 0 }
  }
  chairs.forEach((id, i) => place(id, ...layout[i]))
  const list = chairs.flatMap((sofa) => chairPlaces(p[sofa]).map((seat) => ({ sofa, seat })))
  // Leave the outer place on the second two-seat sofa free for the eight-person study.
  const last = list.splice(6, 1)[0]
  list.splice(name === 'clear' ? 7 : 8, 0, last)
  const heights = [165, 180, 171, 158, 177, 174, 182, 162, 169]
  s.people = list
    .slice(0, count)
    .map((v, i) => ({
      ...v,
      profile: i === 0 ? 'mum' : i === 1 ? 'dad' : 'guest',
      height: heights[i],
    }))
  useSeat(s, 'emerald', 0)
  return s
}
export function audienceSize(s, ids, n) {
  if (s.people.length > n) s.people.length = n
  for (const id of ids)
    for (const seat of chairPlaces(s.points[id])) {
      if (s.people.length >= n) break
      if (!occupant(s, id, seat)) s.people.push({ profile: 'guest', sofa: id, seat, height: 170 })
    }
  if (!occupant(s) && s.people.length) useSeat(s, s.people[0].sofa, s.people[0].seat)
}
// Head and shoulders turn with their seat. Keep the sightline volumes in
// the same frame as the rendered mannequin, including a custom eye height.
function crossesBody(a, b, other) {
  const [right, forward] = other.axes,
    [ox, oz] = other.m.eye
  const ax = a[0] - ox,
    az = a[2] - oz,
    dx = b[0] - a[0],
    dz = b[2] - a[2]
  const x0 = ax * right[0] + az * right[1],
    z0 = ax * forward[0] + az * forward[1]
  const vx = dx * right[0] + dz * right[1],
    vz = dx * forward[0] + dz * forward[1]
  let best = Infinity
  for (const [cy, rx, ry, rz] of other.body) {
    const X = x0 / rx,
      Y = (a[1] - cy) / ry,
      Z = z0 / rz
    const x = vx / rx,
      y = (b[1] - a[1]) / ry,
      z = vz / rz
    const u = clamp(-(X * x + Y * y + Z * z) / (x * x + y * y + z * z || 1), 0, 1)
    if ((X + u * x) ** 2 + (Y + u * y) ** 2 + (Z + u * z) ** 2 < 1) best = Math.min(best, u)
  }
  return best
}
function crossesBox(a, b, box) {
  const { p, axes } = box
  if (Math.min(a[1], b[1]) > p.y + p.h || Math.max(a[1], b[1]) < p.y) return Infinity
  let lo = 0,
    hi = 1
  for (let i = 0; i < 3; i++) {
    const d = i === 2 ? b[1] - a[1] : dot([b[0] - a[0], b[2] - a[2]], axes[i])
    const x = i === 2 ? a[1] - p.y - p.h / 2 : dot([a[0] - p.x, a[2] - p.z], axes[i])
    const extent = (i === 0 ? p.w : i === 1 ? p.d : p.h) / 2
    if (Math.abs(d) < 1e-8) {
      if (Math.abs(x) > extent) return Infinity
      continue
    }
    const r = (-extent - x) / d,
      t = (extent - x) / d
    lo = Math.max(lo, Math.min(r, t))
    hi = Math.min(hi, Math.max(r, t))
    if (lo > hi) return Infinity
  }
  return lo
}
// Include the exact centre, plus samples through the interior. Five rays
// alone can miss a head partway between the centre and a corner.
export const cols = 17,
  gridRows = 9
function screenSamples(panel, s, m) {
  const along = vec(s.points.tv.a + 90)
  return Array.from({ length: cols * gridRows }, (_, i) => {
    const u = ((i % cols) + 0.5) / cols - 0.5,
      v = 0.5 - (Math.floor(i / cols) + 0.5) / gridRows
    const end = add(m.target, along, u * panel.active)
    return [end[0], s.centre + (v * panel.active * 9) / 16, end[1]]
  })
}
function occlusion(row, rows, boxes, samples) {
  const m = row.m,
    start = [m.eye[0], row.eye, m.eye[1]],
    mask = []
  let centre = false,
    blocker = ''
  for (const [i, target] of samples.entries()) {
    let nearest = Infinity,
      id = ''
    for (const other of rows) {
      if (other === row || !other.person) continue
      const t = crossesBody(start, target, other)
      if (t < nearest) {
        nearest = t
        id = 'Seat ' + other.number
      }
    }
    for (const box of boxes) {
      if (box.id === row.sofa) continue
      const t = crossesBox(start, target, box)
      if (t < nearest) {
        nearest = t
        id = box.id
      }
    }
    if (id) {
      mask.push(i)
      if (i === (samples.length - 1) / 2) centre = true
      if (!blocker || i === (samples.length - 1) / 2) blocker = id
    }
  }
  return { covered: mask.length, centre, blocker, mask, total: samples.length }
}
export function rate(m, blocks = {}) {
  const fov = m.fov
  const angle = Math.max(m.off, m.turn)
  const tilt = Math.abs(m.tilt)
  const distance =
    fov < FOV_MIN - 1e-6 ? 'Too far' : fov > FOV_MAX + 1e-6 ? 'Too close' : 'In range'
  const reasons = []
  if (m.behind) return { grade: 2, reason: 'Behind TV', distance: 'Behind TV' }
  if (blocks.covered) reasons.push(blocks.centre ? 'Blocked' : 'Partial view')
  if (m.off > angleLimit) reasons.push('Side angle')
  if (m.turn > angleLimit) reasons.push('Turn seat')
  if (tilt > tiltLimit) reasons.push(m.tilt > 0 ? 'TV too high' : 'TV too low')
  if (distance !== 'In range') reasons.push(distance)
  const severe = blocks.centre || angle > 50 || tilt > 22 || fov < 22 || fov > 50
  return { grade: severe ? 2 : reasons.length ? 1 : 0, reason: reasons[0] || 'In range', distance }
}
export function analyse(s, panel) {
  const people = s.people.length ? s.people : [null]
  const rows = people.map((person, i) => {
    const { sofa, seat } = person || s,
      p = s.points[sofa]
    const eye = person ? seatedEye(person, p) : s.eye
    const m = sight({ ...s, eye, offset: seatOffset(p, seat) }, p, s.points.tv, panel)
    const h = person ? person.height / 175 : 1
    return {
      person,
      axes: axis(p),
      body: [
        [eye - 0.024 * h, 0.082 * h, 0.109 * h, 0.095 * h],
        [eye - 0.348 * h, 0.228 * h, 0.236 * h, 0.125 * h],
      ],
      number: i + 1,
      name: person ? profiles[person.profile].name : 'Viewer',
      sofa,
      seat,
      eye,
      m,
    }
  })
  const boxes = Object.entries(s.points)
    .filter(([id, p]) => id !== 'tv' && !p.hide && p.h + p.y > 0.25)
    .flatMap(([id, p]) => {
      const axes = axis(p)
      const box = (z, d, h) => {
        const [x, depth] = local(p, 0, z)
        return { id, p: { ...p, x, z: depth, d, h }, axes }
      }
      // Keep the shape of a chair fixed when its viewer leaves.
      if (!(
        p.kind ||
        p.seat ||
        p.places ||
        p.seating ||
        id === 'emerald' ||
        id === 'coral' ||
        rows.some((r) => r.sofa === id)
      ))
        return [{ id, p, axes }]
      // Above the cushion a seat has a high back and an open front.
      return [box(0, p.d, cushionHeight(id, p) + 0.1), box(-0.36 * p.d, 0.28 * p.d, p.h)]
    })
  const samples = screenSamples(panel, s, rows[0].m)
  for (const r of rows) {
    r.block = occlusion(r, rows, boxes, samples)
    Object.assign(r, rate(r.m, r.block))
  }
  const focus = rows.find((r) => r.sofa === s.sofa && r.seat === s.seat) || rows[0]
  const heights = idealHeight(
    rows.map((r) => r.eye),
    panel,
  )
  const near = imageRadius(panel, FOV_MAX),
    far = imageRadius(panel, FOV_MIN)
  return { rows, focus, heights, near, far, good: rows.filter((r) => !r.grade).length }
}
export function advice(row, panel) {
  const { m } = row
  if (m.behind) return 'Move the seat in front of the TV.'
  const length = units.length
  const result = []
  if (row.block.covered) result.push('Stagger the seats to clear the sightline.')
  if (m.off > angleLimit)
    result.push(
      'Move ' +
        length(Math.abs(m.shift) - m.perp * Math.tan(30 * rad)) +
        ' towards the TV centreline.',
    )
  if (m.turn > angleLimit) result.push('Turn the seat ' + Math.round(m.turn) + '° towards the TV.')
  if (Math.abs(m.tilt) > tiltLimit)
    result.push((m.tilt > 0 ? 'Lower' : 'Raise') + ' the screen towards eye level.')
  if (m.off <= angleLimit && row.distance !== 'In range') {
    const near = m.fov > FOV_MAX
    const d = imageRadius(panel, near ? 39 : 31, m.off)
    result.push('Move ' + length(Math.abs(m.flat - d)) + (near ? ' back.' : ' closer.'))
  }
  return result.join(' ') || 'The screen fits the target range. No obstructions detected.'
}
// A single-seat target can put the rest of a couch through other furniture.
export function fitAtAngle(s, panel, target, W, D) {
  const piece = s.points[s.sofa],
    tv = s.points.tv
  const [x, z] = local(
    tv,
    seatOffset(piece, s.seat),
    (s.wall ? 0.04 : 0.02) + imageRadius(panel, target) - 0.09,
  )
  const p = { ...piece, x, z, a: norm(tv.a + 180) }
  constrain(p, W, D)
  if (Math.hypot(p.x - x, p.z - z) > 1e-6)
    return { error: 'That angle would put the seat outside the room. Try another wall or size.' }
  for (const [id, q] of Object.entries(s.points)) {
    if (id === s.sofa || q.hide || q.h <= 0.04 || (id === 'tv' && s.wall && q.y > p.h)) continue
    if (intersects(p, q, 0)) return { hit: id }
  }
  const first = analyse(s, panel)
  const next = analyse({ ...s, points: { ...s.points, [s.sofa]: p } }, panel)
  if (
    next.rows.some(
      (r, i) => r.block.covered > first.rows[i].block.covered || r.grade > first.rows[i].grade,
    )
  )
    return { error: 'That move would worsen another view. Try a better position in Views.' }
  return { p }
}

// Swap the eighth person without touching custom measurements or the TV.
// Preserve the showcase’s small loveseat adjustment relative to its current position.
export function switchEighth(s, W, D) {
  const clear = s.preset === 'clear'
  const current = s.people[7]
  const sofa = clear ? 'added_3' : 'added_1',
    seat = clear ? 0 : -1
  const love = s.points.added_1
  if (
    !['clear', 'arc'].includes(s.preset) ||
    !love ||
    !s.points[sofa] ||
    !current ||
    current.sofa !== (clear ? 'added_1' : 'added_3') ||
    current.seat !== (clear ? -1 : 0) ||
    s.points[sofa].hide ||
    occupant(s, sofa, seat) ||
    !chairPlaces(s.points[sofa]).includes(seat)
  )
    return false
  const after = { ...love, z: love.z + (clear ? -0.05 : 0.05) },
    bounded = { ...after }
  constrain(bounded, W, D)
  if (
    Math.hypot(bounded.x - after.x, bounded.z - after.z) > 1e-6 ||
    Object.entries(s.points).some(
      ([id, q]) => id !== 'added_1' && !q.hide && q.h > 0.04 && intersects(after, q, 0),
    )
  )
    return false
  Object.assign(current, { sofa, seat })
  s.points.added_1.z = after.z
  s.preset = clear ? 'arc' : 'clear'
  s.selected = sofa
  useSeat(s, sofa, seat)
  return true
}
// Compare candidate placements for the entire sofa. Keep walls and occupied footprints clear.
export function suggest(s, panel, sofa, W, D) {
  const piece = s.points[sofa],
    t = s.points.tv,
    analysis = analyse(s, panel)
  const target = analysis.focus.m.target
  const penalty = (r) =>
    r.grade * 30 +
    r.block.covered * 0.6 +
    Math.abs(r.m.fov - 35) * 0.65 +
    Math.max(0, r.m.off - 20) +
    r.m.turn * 0.19 +
    Math.abs(r.m.tilt) * 0.24
  const score = (rows) => rows.reduce((sum, r) => sum + penalty(r) * (r.sofa === sofa ? 1.1 : 1), 0)
  const old = score(analysis.rows)
  let best = old,
    suggestion = null
  const others = Object.entries(s.points).filter(([id, p]) => id !== sofa && !p.hide && p.h > 0.08)
  const candidates = []
  // A nearby nudge is often more useful than moving the furniture to a different row.
  for (const step of [0.08, 0.16, 0.25, 0.4, 0.6])
    for (let a = 0; a < 360; a += 30) {
      const [x, z] = add([piece.x, piece.z], vec(a), step)
      candidates.push({ x, z, a: piece.a })
      candidates.push({ x, z, a: norm((Math.atan2(target[0] - x, target[1] - z) * 180) / Math.PI) })
    }
  for (let ang = -50; ang <= 50; ang += 5)
    for (let radius of [0.91, 0.95, 1, 1.06, 1.13, 1.21, 1.3, 1.4, 1.5]) {
      const d = imageRadius(panel, 36, ang) * radius - 0.09
      const [x, z] = add(target, vec(t.a + ang), d)
      candidates.push({ x, z, a: norm(t.a + ang + 180) })
    }
  for (const candidate of candidates) {
    const p = { ...piece, ...candidate }
    constrain(p, W, D)
    if (others.some(([, item]) => intersects(p, item, -0.02))) continue
    const next = analyse({ ...s, points: { ...s.points, [sofa]: p } }, panel)
    if (
      next.good < analysis.good ||
      next.rows.some(
        (r, i) =>
          r.grade > analysis.rows[i].grade || r.block.covered > analysis.rows[i].block.covered,
      )
    )
      continue
    const moved = Math.hypot(p.x - piece.x, p.z - piece.z)
    if (moved > 1.25 && next.good === analysis.good) continue
    const cost = score(next.rows) + moved * 6
    if (cost + 0.5 < best) {
      best = cost
      suggestion = { p, good: next.good }
    }
  }
  return suggestion
}
