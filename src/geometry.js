import { local, clamp, rad, deg, vec, dot } from './study.mjs'
import samsung from './screens.json' with { type: 'json' }

export const sizes = [42, 48, 50, 55, 65, 75, 77, 83, 85, 98]
export function panel(n) {
  const unit = (n * 0.0254) / Math.hypot(16, 9)
  const ref = samsung[n] || {
    w: 16 * unit + 0.012,
    h: 9 * unit + 0.015,
    lift: 0.065,
    model: '16:9 estimate',
  }
  // Unify active 16:9 picture dimensions across geometry.js and models.js.
  const active = Math.min(ref.w, 16 * unit)
  return { ...ref, diagonal: n, active, activeHeight: (active * 9) / 16 }
}

export function stereo(tv, span, forward, W, D) {
  return [-1, 1].map((sign) => {
    const [x, z] = local(tv, (sign * span) / 2, forward)
    return [clamp(x, 0.13, W - 0.13), clamp(z, 0.13, D - 0.13)]
  })
}

// ITU-R BS.775-4 subtended stereo triangle angle (target 44°-60°, reference 60°).
export function stereoAngle(speakersXZ, earXZ) {
  const [left, right] = speakersXZ
  const lx = left[0] - earXZ[0],
    lz = left[1] - earXZ[1]
  const rx = right[0] - earXZ[0],
    rz = right[1] - earXZ[1]
  const dL = Math.hypot(lx, lz),
    dR = Math.hypot(rx, rz)
  const angle =
    dL < 1e-6 || dR < 1e-6 ? 0 : Math.acos(clamp((lx * rx + lz * rz) / (dL * dR), -1, 1)) * deg
  const asymmetryMs = (Math.abs(dL - dR) / 343) * 1000
  const inRange = angle >= 44 && angle <= 60
  const status =
    angle < 44
      ? 'Narrow (<44° ITU-R BS.775)'
      : angle > 60
        ? 'Wide (>60° centre-image hole risk)'
        : 'ITU-R BS.775 reference (44°–60°)'
  return { angle, dL, dR, asymmetryMs, inRange, ideal: 60, status }
}

// Low-frequency boundary loading gain (+6 dB half-space, +12 dB edge, +18 dB tri-corner).
export function boundaryGainDb(pointXZ, W, D, sourceHeight = 0.91, H = 2.72, cutoffHz = 100) {
  const [x, z] = pointXZ
  const quarterWave = 343 / (4 * Math.max(20, cutoffHz))
  const scale = quarterWave * 0.85
  const dists = [x, W - x, z, D - z, sourceHeight, H - sourceHeight]
  let coherent = 0
  for (const d of dists) {
    if (d >= 0) coherent += Math.exp(-((d / scale) ** 2))
  }
  return clamp(20 * Math.log10(1 + Math.min(7, coherent * 1.15)), 0, 18)
}

function hitsOpenPortal(surface, bounce, W, D, openings) {
  if (!Array.isArray(openings) || !bounce) return false
  if (!['left', 'right', 'back', 'front'].includes(surface)) return false
  const [bx, bz, by] = bounce
  const u =
    surface === 'back' ? bx : surface === 'front' ? W - bx : surface === 'right' ? bz : D - bz
  return openings.some(
    (o) =>
      o.side === surface &&
      ['portal', 'hall'].includes(o.type) &&
      u >= o.near &&
      u <= o.far &&
      by >= (o.bottom ?? 0) &&
      by <= o.top,
  )
}

function segmentCrossesTV(a3, b3, tv, tvCentre = 1.1) {
  if (!tv || !Number.isFinite(tv.x) || !Number.isFinite(tv.z)) return false
  const halfW = (tv.w || 1.44) / 2
  const halfH = (tv.h && tv.y != null ? tv.h - tv.y : 0.85) / 2
  const cy = tv.y != null && tv.h ? (tv.y + tv.h) / 2 : tvCentre
  const n2 = vec(tv.a || 0)
  const u2 = vec((tv.a || 0) + 90)
  const d0 = dot([a3[0] - tv.x, a3[2] - tv.z], n2)
  const d1 = dot([b3[0] - tv.x, b3[2] - tv.z], n2)
  if ((d0 > 0.03 && d1 > 0.03) || (d0 < -0.05 && d1 < -0.05)) return false
  const denom = d1 - d0
  if (Math.abs(denom) < 1e-8) return false
  const t = clamp(-d0 / denom, 0, 1)
  if (t <= 1e-4 || t >= 0.9999) return false
  const ix = a3[0] + (b3[0] - a3[0]) * t
  const iy = a3[1] + (b3[1] - a3[1]) * t
  const iz = a3[2] + (b3[2] - a3[2]) * t
  const lat = Math.abs(dot([ix - tv.x, iz - tv.z], u2))
  return lat <= halfW && Math.abs(iy - cy) <= halfH
}

// 3D geometric image-source construction across all 6 room surfaces
// (direct + 4 walls + floor + ceiling) with NaN guard, portal/TV occlusion,
// and forward-firing speaker polar directivity.
export function arrivals(
  source,
  ear,
  W,
  D,
  sourceHeight = 1,
  eyeHeight = 1,
  H = 2.72,
  options = {},
) {
  const [x, z] = source
  const roomH = Number.isFinite(H) && H > 0 ? H : 2.72
  const { openings, tv, tvCentre = 1.1, speakerYaw } = options || {}
  const yaw = Number.isFinite(speakerYaw) ? speakerYaw : Number.isFinite(tv?.a) ? tv.a : null
  const fwd = yaw != null ? [Math.sin(yaw * rad), 0, Math.cos(yaw * rad)] : null
  const src3 = [x, sourceHeight, z]
  const ear3 = [ear[0], eyeHeight, ear[1]]

  const makePath = (imgXZ, imgY, surface, axisIdx, boundary) => {
    const direct = surface === 'direct'
    const h = Math.hypot(imgXZ[0] - ear[0], imgXZ[1] - ear[1], eyeHeight - imgY)
    let bounce = null
    if (!direct) {
      if (axisIdx === 2) {
        const denom = eyeHeight - imgY
        const u = Math.abs(denom) < 1e-9 ? 0.5 : clamp((boundary - imgY) / denom, 0, 1)
        bounce = [imgXZ[0] + (ear[0] - imgXZ[0]) * u, imgXZ[1] + (ear[1] - imgXZ[1]) * u, boundary]
      } else {
        const denom = ear[axisIdx] - imgXZ[axisIdx]
        const u = Math.abs(denom) < 1e-9 ? 0.5 : clamp((boundary - imgXZ[axisIdx]) / denom, 0, 1)
        bounce = [
          imgXZ[0] + (ear[0] - imgXZ[0]) * u,
          imgXZ[1] + (ear[1] - imgXZ[1]) * u,
          imgY + u * (eyeHeight - imgY),
        ]
      }
    }
    let occluder = ''
    if (bounce) {
      const b3 = [bounce[0], bounce[2], bounce[1]]
      if (hitsOpenPortal(surface, bounce, W, D, openings)) occluder = 'portal'
      else if (segmentCrossesTV(src3, b3, tv, tvCentre) || segmentCrossesTV(b3, ear3, tv, tvCentre))
        occluder = 'tv'
    }
    let directivity = 1
    if (fwd) {
      const aimTarget = bounce ? [bounce[0], bounce[2], bounce[1]] : ear3
      const dx = aimTarget[0] - src3[0],
        dy = aimTarget[1] - src3[1],
        dz = aimTarget[2] - src3[2]
      const len = Math.hypot(dx, dy, dz)
      const cosDep = len > 1e-6 ? (dx * fwd[0] + dz * fwd[2]) / len : 1
      directivity = 0.25 + 0.75 * ((1 + cosDep) / 2)
    }
    const reflLossDb = direct ? 0 : surface === 'floor' ? -2.2 : -0.4
    const distLossDb = h > 1e-4 ? -20 * Math.log10(Math.max(0.25, h)) : 0
    const gainDb = 20 * Math.log10(Math.max(0.05, directivity)) + reflLossDb + distLossDb
    return {
      image: [imgXZ[0], imgXZ[1], imgY],
      bounce,
      surface,
      plane: direct ? 'direct' : axisIdx === 2 ? 'vertical' : 'lateral',
      occluded: Boolean(occluder),
      occluder,
      valid: !occluder,
      directivity,
      gainDb,
      ms: (1000 * h) / 343,
      metres: h,
    }
  }

  return [
    makePath(source, sourceHeight, 'direct'),
    makePath([-x, z], sourceHeight, 'left', 0, 0),
    makePath([2 * W - x, z], sourceHeight, 'right', 0, W),
    makePath([x, -z], sourceHeight, 'back', 1, 0),
    makePath([x, 2 * D - z], sourceHeight, 'front', 1, D),
    makePath([x, z], -sourceHeight, 'floor', 2, 0),
    makePath([x, z], 2 * roomH - sourceHeight, 'ceiling', 2, roomH),
  ]
}

export function firstReflection(paths) {
  const candidates = paths.slice(1)
  const unoccluded = candidates.filter((p) => p.valid !== false && !p.occluded)
  const pool = unoccluded.length ? unoccluded : candidates
  return [...pool].sort((a, b) => a.ms - b.ms)[0] || null
}
