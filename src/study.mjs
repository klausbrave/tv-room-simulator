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
export function sight(s, p, tv, spec) {
  const face = screenFrame(s, tv)
  const eye = local(p, s.offset, -0.09),
    target = [face.origin[0], face.origin[2]]
  const [u, v] = axis(tv),
    r = delta(eye, target),
    perp = dot(v, r),
    shift = dot(u, r)
  const flat = Math.hypot(...r),
    rise = s.centre - s.eye,
    dist = Math.hypot(flat, rise)
  const pitch = (h) => Math.atan2(h, flat) * deg
  const angle = (x, y) =>
    Math.acos(clamp(dot(x, y) / Math.max(0.000001, Math.hypot(...x) * Math.hypot(...y)), -1, 1)) *
    deg
  const half = (spec.active ?? spec.w - 0.012) / 2
  const normalDistance = perp * Math.cos(face.pitch) + rise * Math.sin(face.pitch)
  const edge = (v) => {
    const [x, y, z] = face.point(0, v)
    return Math.atan2(y - s.eye, Math.hypot(x - eye[0], z - eye[1])) * deg
  }
  return {
    eye,
    target,
    flat,
    dist,
    perp,
    shift,
    tilt: pitch(rise),
    top: edge(spec.h / 2),
    bottom: edge(-spec.h / 2),
    incidence: Math.acos(clamp(normalDistance / Math.max(1e-8, dist), -1, 1)) * deg,
    turn: angle(vec(p.a), delta(target, eye)),
    off: Math.atan2(Math.abs(shift), perp) * deg,
    fov: angle(add(r, u, half), add(r, u, -half)),
    behind: normalDistance <= 0,
  }
}
export function compass(centre, point, north) {
  const [x, z] = delta(point, centre)
  if (Math.hypot(x, z) < 0.35) return 'Centre'
  return ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][
    Math.round(norm(Math.atan2(x, -z) * deg - north) / 45) % 8
  ]
}
// Grid flood fill for an indicative route with clearance to both sides.
export function paths(W, D, furniture, r) {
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
  const at = (x, z) => Math.floor(x / stepX) + nx * Math.floor(z / stepZ)
  const start = at(1.525, D - r - 0.08),
    dest = [at(r + 0.065, D - 0.48), at(W - 0.65, D - r - 0.08)]
  let queue = []
  if (allowed[start] === -1) {
    allowed[start] = start
    queue = [start]
  }
  for (let k = 0; k < queue.length; k++) {
    const i = queue[k]
    for (let j of [i + 1, i - 1, i + nx, i - nx])
      if (allowed[j] === -1) {
        allowed[j] = i
        queue.push(j)
      }
  }
  return dest.map((i) => {
    if (allowed[i] < 0) return []
    const a = []
    while (i !== start) {
      a.push(point(i))
      i = allowed[i]
    }
    return [...a, point(start)]
  })
}
