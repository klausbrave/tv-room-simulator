import { computePPD, contentFrame } from './photometry.mjs'

export const rad = Math.PI / 180,
  deg = 1 / rad
export const clamp = (x, l, h) => Math.min(h, Math.max(x, l))
export const vec = (a) => [Math.sin(a * rad), Math.cos(a * rad)]
export const axis = (p) => [vec(p.a + 90), vec(p.a)]
export const delta = (a, b) => [a[0] - b[0], a[1] - b[1]]
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1]
export const add = (p, d, t = 1) => [p[0] + t * d[0], p[1] + t * d[1]]
export const pos = (p) => [p.x, p.z]
export const local = (p, x, z) => add(add(pos(p), vec(p.a + 90), x), vec(p.a), z)
export const norm = (a) => ((a % 360) + 360) % 360
// The four lounge walls are parallel to the two plan axes. Retain the facing
// direction and leave the angle unwrapped so callers can cross 0° smoothly.
export function snapWallAngle(degrees, tolerance = 6) {
  const nearest = Math.round(degrees / 90) * 90 || 0
  return Math.abs(degrees - nearest) <= tolerance + 1e-9 ? nearest : degrees
}
export const span = (p, u) =>
  (Math.abs(dot(vec(p.a), u)) * p.d + Math.abs(dot(vec(p.a + 90), u)) * p.w) / 2
export function constrain(p, W, D) {
  const x = span(p, [1, 0]),
    z = span(p, [0, 1])
  p.x = clamp(p.x, x, W - x)
  p.z = clamp(p.z, z, D - z)
}
export function intersects(p, q, tol = 0.012) {
  const d = delta(pos(p), pos(q))
  return [...axis(p), ...axis(q)].every((u) => Math.abs(dot(u, d)) < span(p, u) + span(q, u) - tol)
}
export function distance(x, p) {
  const r = delta(x, pos(p)),
    [u, v] = axis(p)
  return Math.hypot(
    Math.max(0, Math.abs(dot(r, u)) - p.w / 2),
    Math.max(0, Math.abs(dot(r, v)) - p.d / 2),
  )
}
// Screen space in room coordinates. The pivot follows the centre of the
// picture. Positive pitch aims the face down and moves its top towards us.
export function screenFrame(s, tv = s.points.tv, target) {
  const pitch = s.wall ? (s.tvTilt || 0) * rad : 0
  const [x, z] = vec(tv.a),
    c = Math.cos(pitch),
    k = Math.sin(pitch)
  const forward = s.wall ? 0.04 * c : 0.02
  const origin = [target?.[0] ?? tv.x + x * forward, s.centre, target?.[1] ?? tv.z + z * forward]
  const right = [z, 0, -x],
    up = [x * k, c, z * k],
    normal = [x * c, -k, z * c]
  const point = (u, v, w = 0) => [
    origin[0] + right[0] * u + up[0] * v + normal[0] * w,
    origin[1] + up[1] * v + normal[1] * w,
    origin[2] + right[2] * u + up[2] * v + normal[2] * w,
  ]
  return { origin, right, up, normal, point, pitch, forward }
}

const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross3 = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]
function unit3(v) {
  const len = Math.hypot(v[0], v[1], v[2])
  return len > 1e-9 ? [v[0] / len, v[1] / len, v[2] / len] : [0, 0, 1]
}
function angle3(a, b) {
  const denom = Math.max(1e-9, Math.hypot(...a) * Math.hypot(...b))
  return Math.acos(clamp(dot3(a, b) / denom, -1, 1)) * deg
}
// Exact spherical triangle solid angle via van Oosterom & Strackee (1983).
function triangleSolidAngle(a, b, c) {
  const num = Math.abs(dot3(a, cross3(b, c)))
  const den = 1 + dot3(a, b) + dot3(b, c) + dot3(c, a)
  const omega = 2 * Math.atan2(num, den)
  return omega < 0 ? omega + 4 * Math.PI : omega
}

export function sight(s, p, tv, spec) {
  const face = screenFrame(s, tv)
  const eye = local(p, s.offset || 0, -0.09 - (s.eyeBack || 0)),
    target = [face.origin[0], face.origin[2]]
  const [u, v] = axis(tv),
    r = delta(eye, target),
    perp = dot(v, r),
    shift = dot(u, r)
  const flat = Math.hypot(...r),
    rise = s.centre - s.eye,
    dist = Math.hypot(flat, rise)
  const pitch = (h) => Math.atan2(h, Math.max(1e-8, flat)) * deg
  const angle = (x, y) =>
    Math.acos(clamp(dot(x, y) / Math.max(0.000001, Math.hypot(...x) * Math.hypot(...y)), -1, 1)) *
    deg
  const activeW169 = spec.active ?? spec.w - 0.012
  const activeH169 = spec.activeHeight ?? (activeW169 * 9) / 16
  const frame = contentFrame(activeW169, activeH169, s.contentAspect || '16:9')
  const halfW = frame.activeW / 2
  const halfH = frame.activeH / 2
  const normalDistance = perp * Math.cos(face.pitch) + rise * Math.sin(face.pitch)
  const behind = normalDistance <= 0
  const eye3 = [eye[0], s.eye, eye[1]]
  const edge = (vert) => {
    const [x, y, z] = face.point(0, vert)
    return Math.atan2(y - s.eye, Math.max(1e-8, Math.hypot(x - eye[0], z - eye[1]))) * deg
  }
  const pL = face.point(-halfW, 0),
    pR = face.point(halfW, 0),
    pT = face.point(0, halfH),
    pB = face.point(0, -halfH)
  const fov = angle3(sub3(pL, eye3), sub3(pR, eye3))
  const vfov = angle3(sub3(pT, eye3), sub3(pB, eye3))
  const azimuthFov = angle(add(r, u, halfW), add(r, u, -halfW))
  let solidAngle = 0
  if (!behind) {
    const c00 = unit3(sub3(face.point(-halfW, -halfH), eye3))
    const c10 = unit3(sub3(face.point(halfW, -halfH), eye3))
    const c11 = unit3(sub3(face.point(halfW, halfH), eye3))
    const c01 = unit3(sub3(face.point(-halfW, halfH), eye3))
    solidAngle = triangleSolidAngle(c00, c10, c11) + triangleSolidAngle(c00, c11, c01)
  }
  const offRad = Math.atan2(Math.abs(shift), normalDistance)
  const dPerp = Math.max(0, normalDistance)
  const nxPx = s.horizontalPixels || 3840
  const ppdCenter = behind
    ? 0
    : computePPD({
        widthM: activeW169,
        dist3D: dPerp,
        offAxisRad: offRad,
        horizontalPixels: nxPx,
      })
  const ppdEdge = behind
    ? 0
    : computePPD({
        widthM: activeW169,
        dist3D: dPerp,
        offAxisRad: Math.atan2(Math.abs(shift) + halfW, Math.max(1e-6, dPerp)),
        horizontalPixels: nxPx,
      })
  return {
    eye,
    target,
    flat,
    dist,
    perp,
    normalDistance,
    shift,
    tilt: pitch(rise),
    restingGaze: s.restingGaze ?? -12,
    top: edge(halfH),
    bottom: edge(-halfH),
    caseTop: edge((spec.h ?? activeH169) / 2),
    caseBottom: edge(-(spec.h ?? activeH169) / 2),
    incidence: Math.acos(clamp(normalDistance / Math.max(1e-8, dist), -1, 1)) * deg,
    turn: flat < 1e-6 ? 0 : angle(vec(p.a), delta(target, eye)),
    off: offRad * deg,
    fov,
    vfov,
    azimuthFov,
    solidAngle,
    ppdCenter,
    ppdEdge,
    contentAspect: frame.aspect,
    behind,
  }
}

export function compass(centre, point, north) {
  const [x, z] = delta(point, centre)
  if (Math.hypot(x, z) < 0.35) return 'Centre'
  return ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][
    Math.round(norm(Math.atan2(x, -z) * deg - north) / 45) % 8
  ]
}

function doorwayWaypoint(o, W, D, margin) {
  const mid = (o.near + o.far) / 2
  if (o.side === 'back') return [clamp(mid, margin, W - margin), margin]
  if (o.side === 'front') return [clamp(W - mid, margin, W - margin), D - margin]
  if (o.side === 'left') return [margin, clamp(D - mid, margin, D - margin)]
  return [W - margin, clamp(mid, margin, D - margin)]
}

// Grid flood fill for an indicative route with clearance to both sides.
// Includes strict 2D row/column boundary checks so paths never wrap across walls.
export function paths(W, D, furniture, r, openings) {
  const nx = 63,
    nz = 69,
    stepX = W / nx,
    stepZ = D / nz
  const point = (i) => [((i % nx) + 0.5) * stepX, (Math.floor(i / nx) + 0.5) * stepZ]
  const allowed = new Int32Array(nx * nz).fill(-1)
  for (let i = 0; i < allowed.length; i++) {
    const q = point(i)
    if (Math.min(...q, W - q[0], D - q[1]) < r || furniture.some((p) => distance(q, p) < r))
      allowed[i] = -2
  }
  const at = (x, z) =>
    clamp(Math.floor(x / stepX), 0, nx - 1) + nx * clamp(Math.floor(z / stepZ), 0, nz - 1)
  let start, dest
  const doors = Array.isArray(openings)
    ? openings.filter((o) => ['portal', 'hall', 'deck'].includes(o.type))
    : []
  if (doors.length >= 2) {
    const margin = Math.min(Math.min(W, D) * 0.45, r + 0.08)
    const pts = doors.map((o) => at(...doorwayWaypoint(o, W, D, margin)))
    start = pts[0]
    dest = pts.slice(1)
  } else {
    start = at(Math.min(W - r - 0.08, 1.525), D - r - 0.08)
    dest = [
      at(r + 0.065, Math.max(r + 0.08, D - 0.48)),
      at(Math.max(r + 0.08, W - 0.65), D - r - 0.08),
    ]
  }
  let queue = []
  if (allowed[start] === -1) {
    allowed[start] = start
    queue = [start]
  }
  for (let k = 0; k < queue.length; k++) {
    const i = queue[k]
    const col = i % nx,
      row = (i - col) / nx
    const neighbors = []
    if (col + 1 < nx) neighbors.push(i + 1)
    if (col > 0) neighbors.push(i - 1)
    if (row + 1 < nz) neighbors.push(i + nx)
    if (row > 0) neighbors.push(i - nx)
    for (const j of neighbors)
      if (allowed[j] === -1) {
        allowed[j] = i
        queue.push(j)
      }
  }
  return dest.map((i) => {
    if (allowed[i] < 0) return []
    const a = []
    let cur = i
    while (cur !== start) {
      a.push(point(cur))
      cur = allowed[cur]
    }
    return [...a, point(start)]
  })
}
