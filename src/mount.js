import { clamp, deg, dot, norm, rad, vec } from './study.mjs'

// Travel for the illustrative arm. Neither figure is a rating for real hardware.
export const swivelLimit = 45,
  tiltLimit = 15
export const torqueLimitNm = 200
export const mountBearing = { back: 0, right: 270, front: 180, left: 90 }
export function readAim(s) {
  const bound = (n, limit) => (Number.isFinite(n) ? clamp(Math.round(n), -limit, limit) : 0)
  return { swivel: bound(s.swivel, swivelLimit), tvTilt: bound(s.tvTilt, tiltLimit) }
}

// Sweep an 80 mm deep panel and backplate about the centre of the picture.
// Extend the support only enough to clear the wall at the nearest corner.
// Keep at least the full, flat panel width available for folding it back.
// Compute static gravitational cantilever bending moment M = m * g * leverArm.
export function mountShape(s, panel) {
  const yaw = (s.swivel || 0) * rad,
    pitch = (s.tvTilt || 0) * rad
  const c = Math.cos(pitch),
    sn = Math.sin(pitch)
  const yawX = Math.abs(Math.sin(yaw)),
    yawZ = Math.cos(yaw)
  const depth = 0.08 * c + panel.h * Math.abs(sn)
  const inset = 0.002 + (panel.w * yawX + depth * yawZ) / 2
  const width = Math.max(panel.w, panel.w * yawZ + depth * yawX)
  const toFace = inset + 0.04 * c * yawZ
  const weight = panel.caseWeight ?? panel.weight
  const massKg = Number.isFinite(weight) ? weight : 0.0062 * (panel.diagonal || 65) ** 2
  const torqueNm = Math.round(massKg * 9.80665 * toFace * 10) / 10
  const torqueWarning = torqueNm > torqueLimitNm
  const torqueMessage = torqueWarning
    ? `High wall-stud torque (${Math.round(torqueNm)} N·m) — require dual-stud lag bolts and heavy-duty rated mount.`
    : ''
  return {
    inset,
    width,
    depth,
    toFace,
    above: (panel.h * c) / 2 + Math.max(0, 0.08 * sn),
    below: (panel.h * c) / 2 - Math.min(0, 0.08 * sn),
    torqueNm,
    torqueWarning,
    torqueMessage,
  }
}

export function wallPose(s, panel, { W, D }, run, centre = false) {
  const { side, height } = s
  const { inset, width, depth, below, above } = mountShape(s, panel)
  const along = side === 'left' || side === 'right' ? 'z' : 'x'
  const [lo, hi] = run
  const tv = s.points.tv
  const alongPos =
    centre || hi - lo < width ? (lo + hi) / 2 : clamp(tv[along], lo + width / 2, hi - width / 2)
  return {
    ...tv,
    x: along === 'x' ? alongPos : side === 'left' ? inset : W - inset,
    z: along === 'z' ? alongPos : side === 'back' ? inset : D - inset,
    a: norm(mountBearing[side] + (s.swivel || 0)),
    w: panel.w,
    d: depth,
    h: height + above,
    y: height - below,
  }
}

// Aiming changes how far the arm projects. Recompute the eye vector after
// each correction, retaining the best integer setting at travel limits.
export function aimAtSeat(s, panel, dims, run, eye) {
  const a = mountBearing[s.side],
    across = vec(a + 90),
    forward = vec(a)
  const rise = s.height - s.eye
  let aim = { swivel: 0, tvTilt: 0 },
    best = aim,
    error = Infinity
  const seen = new Set()
  for (let i = 0; i < 12; i++) {
    const id = aim.swivel + ',' + aim.tvTilt
    if (seen.has(id)) break
    seen.add(id)
    const p = wallPose({ ...s, ...aim }, panel, dims, run)
    const r = [eye[0] - p.x, eye[1] - p.z]
    const yaw = Math.atan2(dot(r, across), dot(r, forward)) * deg
    const pitch = Math.atan2(rise, Math.hypot(...r) - 0.04 * Math.cos(aim.tvTilt * rad)) * deg
    const miss = Math.hypot(yaw - aim.swivel, pitch - aim.tvTilt)
    if (miss < error) {
      best = aim
      error = miss
    }
    aim = readAim({ swivel: yaw, tvTilt: pitch })
  }
  return best
}
