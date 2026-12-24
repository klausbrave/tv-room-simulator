import { local, clamp } from './study.mjs'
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
  // Manufacturer dimensions include the bezel. The model allows about six millimetres on each side.
  return { ...ref, diagonal: n, active: ref.w - 0.012 }
}
export function stereo(tv, span, forward, W, D) {
  return [-1, 1].map((sign) => {
    const [x, z] = local(tv, (sign * span) / 2, forward)
    return [clamp(x, 0.13, W - 0.13), clamp(z, 0.13, D - 0.13)]
  })
}
// Geometric image-source construction. A ray to the mirrored source crosses
// the boundary where the reflection occurs. Coordinates are in metres.
export function arrivals(source, ear, W, D, sourceHeight, eyeHeight) {
  const [x, z] = source
  const path = (p, axis, boundary) => {
    const direct = axis === undefined
    const h = Math.hypot(p[0] - ear[0], p[1] - ear[1], eyeHeight - sourceHeight)
    const u = direct ? 0 : (boundary - p[axis]) / (ear[axis] - p[axis])
    const bounce = direct
      ? null
      : [
          p[0] + (ear[0] - p[0]) * u,
          p[1] + (ear[1] - p[1]) * u,
          sourceHeight + u * (eyeHeight - sourceHeight),
        ]
    return { image: p, bounce, ms: (1000 * h) / 343, metres: h }
  }
  return [
    path(source),
    path([-x, z], 0, 0),
    path([2 * W - x, z], 0, W),
    path([x, -z], 1, 0),
    path([x, 2 * D - z], 1, D),
  ]
}
