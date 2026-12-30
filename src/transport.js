import { cartSpec } from './rolling.js'
// Metres, linear RGB. Project a diffuse light field onto a regular grid so the
// live camera, glass, and mirror can all query the same lighting. Geometry for
// the diffuse pass is deliberately coarser than the rasterised primary scene.
export const grid = [13, 8, 14]
const wall = [0.717, 0.631, 0.509],
  ceiling = [0.78, 0.75, 0.697]
const floor = {
  carpet: [0.355, 0.27, 0.2],
  timber: [0.29, 0.135, 0.056],
  tile: [0.52, 0.475, 0.385],
}
const dye = {
  coral: [0.46, 0.102, 0.047],
  emerald: [0.13, 0.162, 0.073],
  chest: [0.423, 0.256, 0.114],
  desk: [0.042, 0.107, 0.071],
  cushions: [0.141, 0.084, 0.123],
  bookshelf: [0.34, 0.218, 0.173],
  tv: [0.051, 0.039, 0.028],
  mirror: [0.31, 0.31, 0.31],
}
export function volumes(points, showTV = true, state) {
  const solids = []
  for (const [key, p] of Object.entries(points)) {
    if (
      p.hide ||
      p.h < 0.15 ||
      p.w * p.d < 0.065 ||
      key.startsWith('curtain-') ||
      (!showTV && key === 'tv')
    )
      continue
    const a = (p.a * Math.PI) / 180,
      c = Math.cos(a),
      s = Math.sin(a)
    const box = (w, h, d, y, z = 0, pigment = dye[key] || [0.251, 0.177, 0.109]) => {
      solids.push({
        x: p.x + s * z,
        z: p.z + c * z,
        c,
        s,
        y: (p.y || 0) + y,
        w: w / 2,
        h: h / 2,
        d: d / 2,
        pigment,
      })
    }
    const { w, h, d } = p
    if (p.editable || p.kind || ['emerald', 'coral'].includes(key)) {
      box(w, h * 0.42, d, h * 0.33)
      box(w, h * 0.46, d * 0.29, h * 0.769, -d * 0.32)
    } else if (key === 'tv') {
      const top = state?.base || 0.45,
        mounted = state?.wall
      if (state?.cart) {
        box(cartSpec.width, 0.045, d, 0.125, 0, [0.2, 0.092, 0.045])
        box(0.39, 0.76, 0.046, 0.47, -0.22)
      } else if (!mounted) box(state?.cabinet || w, top, d, top / 2, 0, [0.32, 0.132, 0.065])
      const height = mounted
        ? h - p.y
        : state?.centre
          ? (h - state.centre) * 2
          : Math.max(0.12, h - top)
      box(
        mounted ? w : w * 0.86,
        height,
        mounted ? d : 0.06,
        mounted ? height * 0.5 : h - height * 0.5,
      )
    } else if (
      key === 'desk' ||
      key.includes('table') ||
      key.startsWith('chair-') ||
      key === 'cantilever'
    ) {
      const level = key.startsWith('chair-') ? 0.53 * h : h
      box(w, 0.095, d, level - 0.045)
      if (key === 'desk') box(w * 0.14, 0.37, d * 0.49, level + 0.295, 0, [0.028, 0.027, 0.026])
    } else box(w, h, d, h / 2)
  }
  return solids
}

// The axes of every coarse blocker are vertical or parallel to the floor.
// A local-space slab test returns the closest surface and its normal.
function trace(blocks, W, H, D, x, y, z, dx, dy, dz, bottom, limit) {
  const tx = dx ? ((dx > 0 ? W : 0) - x) / dx : Infinity
  const ty = dy ? ((dy > 0 ? H : 0) - y) / dy : Infinity
  const tz = dz ? ((dz > 0 ? D : 0) - z) / dz : Infinity
  let t = limit || Math.min(tx, ty, tz)
  let nx = tx === t ? -Math.sign(dx) : 0,
    ny = ty === t ? -Math.sign(dy) : 0,
    nz = tz === t ? -Math.sign(dz) : 0
  let colour = ny > 0 ? bottom : ny < 0 ? ceiling : wall
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i],
      oy = y - b.y
    const top = (b.h - oy) / dy,
      base = (-b.h - oy) / dy
    const j = Math.min(top, base),
      k = Math.max(top, base)
    if (j >= t || k <= 0.002) continue
    const u = x - b.x,
      v = z - b.z
    const a = b.c * u - b.s * v,
      e = b.s * u + b.c * v
    const da = b.c * dx - b.s * dz || 1e-9,
      de = b.s * dx + b.c * dz || 1e-9
    const ia = (-b.w - a) / da,
      ib = (b.w - a) / da,
      ic = (-b.d - e) / de,
      id = (b.d - e) / de
    const aa = Math.min(ia, ib),
      cc = Math.min(ic, id)
    const hit = Math.max(j, aa, cc)
    if (hit < 0.003 || hit >= t || hit >= Math.min(k, Math.max(ia, ib), Math.max(ic, id))) continue
    if (limit) return true
    t = hit
    colour = b.pigment
    nx = ny = nz = 0
    if (hit === j) ny = -Math.sign(dy)
    else if (hit === aa) {
      nx = -b.c * Math.sign(da)
      nz = b.s * Math.sign(da)
    } else {
      nx = -b.s * Math.sign(de)
      nz = -b.c * Math.sign(de)
    }
  }
  if (limit) return false
  return [
    x + t * dx + 0.004 * nx,
    y + t * dy + 0.004 * ny,
    z + t * dz + 0.004 * nz,
    nx,
    ny,
    nz,
    colour,
  ]
}

function diffuse(nx, ny, nz, u, v) {
  const a = 2 * Math.PI * v,
    r = Math.sqrt(u)
  const x = r * Math.cos(a),
    z = r * Math.sin(a),
    y = Math.sqrt(1 - u)
  if (ny !== 0) return [x, ny * y, z]
  return [nx * y + nz * x, z, nz * y - nx * x]
}
const fract = (x) => x - Math.floor(x)
const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v))

// Deterministic IEEE-754 binary16 (HalfFloatType) encoder for unclamped HDR GI probes.
// Maps 0.0 -> 0x0000 and preserves strict monotonicity across all non-negative radiances.
const f32Buf = new Float32Array(1)
const u32Buf = new Uint32Array(f32Buf.buffer)
export function toHalf(val) {
  if (!(val > 0) && !(val < 0)) return 0
  f32Buf[0] = val
  const x = u32Buf[0]
  const sign = (x >>> 16) & 0x8000
  let exp = ((x >>> 23) & 0xff) - 112
  let mant = x & 0x7fffff
  if (exp <= 0) {
    if (exp < -10) return sign
    mant = (mant | 0x800000) >>> (1 - exp)
    return sign | ((mant + 0x1000) >>> 13)
  }
  if (exp >= 31) return sign | 0x7bff
  return sign | (exp << 10) | ((mant + 0x1000) >>> 13)
}

function hemisphereBasis(nx, ny, nz, u, v) {
  const a = 2 * Math.PI * v,
    r = Math.sqrt(u)
  const lx = r * Math.cos(a),
    lz = r * Math.sin(a),
    ly = Math.sqrt(Math.max(0, 1 - u))
  if (Math.abs(ny) > 0.999) return [lx, Math.sign(ny) * ly, lz]
  const lenXZ = Math.hypot(nx, nz) || 1
  const tx = nz / lenXZ,
    tz = -nx / lenXZ
  const bx = -ny * tz,
    by = lenXZ,
    bz = ny * tx
  return [nx * ly + tx * lx + bx * lz, ny * ly + by * lz, nz * ly + tz * lx + bz * lz]
}

export function transport({
  size,
  openings,
  blocks,
  light,
  day,
  flooring,
  studio,
  practicals = [],
  emitters = [],
}) {
  const [W, H, D] = size
  const [gx, gy, gz] = grid,
    n = gx * gy * gz
  const under = floor[flooring] || floor.carpet
  const photons = []
  // Low-discrepancy rays start *inside* the uncovered area of each pane.
  // Cosine sampling accounts for the projected solid angle of the sky.
  for (const [x, y, z, nx, nz, width, height] of openings) {
    const incidence = Math.max(0, -nx * light[0] - nz * light[2])
    for (let kind = 0; kind < 2; kind++) {
      const N = kind ? 112 : 240
      const watts =
        ((kind ? (incidence * light[3] * (studio ? 0.52 : 1)) / Math.PI : 3.15 * day) *
          width *
          height) /
        N
      if (!watts) continue
      for (let i = 0; i < N; i++) {
        const a = width * ((i + 0.5) / N - 0.5)
        const b = height * (fract(0.61803398875 * i + 0.37) - 0.5)
        const dir = kind
          ? [-light[0], -light[1], -light[2]]
          : diffuse(nx, 0, nz, fract(0.41421356 * i + 0.19), fract(0.73205081 * i + 0.37))
        let orig = [x + nz * a + 0.002 * nx, y + b, z - nx * a + 0.002 * nz]
        let rgb = kind ? light.slice(4) : [0.96, 1.01, 1.13]
        let beam = dir
        for (let bounce = 0; bounce < 2; bounce++) {
          const h = trace(blocks, W, H, D, ...orig, ...beam, under)
          // Drop rays which escape back through a neighbouring opening.
          if (
            openings.some(
              ([cx, cy, cz, ax, az, w, hgt]) =>
                ax === h[3] &&
                az === h[5] &&
                Math.abs(h[1] - cy) < hgt * 0.5 &&
                Math.abs(az * (h[0] - cx) - ax * (h[2] - cz)) < w * 0.5,
            )
          )
            break
          rgb = rgb.map((c, i) => c * h[6][i])
          const energy = watts * (bounce ? 2 : 1)
          photons.push([...h.slice(0, 6), ...rgb.map((c) => c * energy)])
          if (i % 2) break
          orig = h.slice(0, 3)
          beam = diffuse(
            h[3],
            h[4],
            h[5],
            fract(0.322875655 * i + 0.323),
            fract(0.559016994 * i + 0.202),
          )
        }
      }
    }
  }
  // The practicals emit around a full sphere. Keep their warmer spectrum
  // separate from the daylight so that a wall can return either or both.
  for (const [x, y, z, watts] of practicals) {
    if (watts <= 0) continue
    const N = 144
    for (let i = 0; i < N; i++) {
      const phi = i * 2.39996323,
        dy = (2 * (i + 0.5)) / N - 1,
        r = Math.sqrt(1 - dy * dy)
      const h = trace(blocks, W, H, D, x, y, z, r * Math.cos(phi), dy, r * Math.sin(phi), under)
      const f = (4 * Math.PI * watts) / N
      photons.push([...h.slice(0, 6), h[6][0] * f, h[6][1] * f * 0.54, h[6][2] * f * 0.195])
    }
  }
  // Oriented diffuse area emitters (active TV screen tvGlow & D65 rear-wall bias light).
  for (const [ex, ey, ez, enx, eny, enz, ew, eh, er, eg, eb] of emitters) {
    const power = (er + eg + eb) / 3
    if (power <= 1e-5 || ew <= 0 || eh <= 0) continue
    const N = 96
    const lenXZ = Math.hypot(enx, enz) || 1
    const rx = enz / lenXZ,
      rz = -enx / lenXZ
    const areaWeight = (Math.PI * ew * eh) / N
    for (let i = 0; i < N; i++) {
      const uOff = ew * ((i + 0.5) / N - 0.5)
      const vOff = eh * (fract(0.61803398875 * i + 0.41) - 0.5)
      const ox = clamp(ex + rx * uOff + enx * 0.045, 0.005, W - 0.005)
      const oy = clamp(ey + vOff + eny * 0.045, 0.005, H - 0.005)
      const oz = clamp(ez + rz * uOff + enz * 0.045, 0.005, D - 0.005)
      const dir = hemisphereBasis(
        enx,
        eny,
        enz,
        fract(0.41421356 * i + 0.29),
        fract(0.73205081 * i + 0.53),
      )
      const h = trace(blocks, W, H, D, ox, oy, oz, dir[0], dir[1], dir[2], under)
      photons.push([
        ...h.slice(0, 6),
        h[6][0] * er * areaWeight,
        h[6][1] * eg * areaWeight,
        h[6][2] * eb * areaWeight,
      ])
    }
  }
  // Pack two trilinear HalfFloat RGBA16F volumes into one Uint16Array texture.
  // First RGB is unclamped linear HDR ambient radiance; Alpha is sky visibility.
  // Second RGB is the first angular moment encoded in [0..1].
  const words = new Uint16Array(8 * n)
  const probes = Float32Array.from(photons.flat())
  const windows = []
  for (const [x, y, z, nx, nz, width, height] of openings) {
    for (const a of [-0.28, 0.28])
      for (const b of [-0.28, 0.28]) {
        windows.push([x + nz * a * width, y + b * height, z - nx * a * width, width * height])
      }
  }
  for (let j = 0; j < n; j++) {
    const x = (((j % gx) + 0.5) * W) / gx,
      y = (((Math.floor(j / gx) % gy) + 0.5) * H) / gy,
      z = ((Math.floor(j / (gx * gy)) + 0.5) * D) / gz
    let r = 0,
      g = 0,
      b = 0,
      ux = 0,
      uy = 0,
      uz = 0
    for (let i = 0; i < probes.length; i += 9) {
      const dx = probes[i] - x,
        dy = probes[i + 1] - y,
        dz = probes[i + 2] - z
      const cos = -(dx * probes[i + 3] + dy * probes[i + 4] + dz * probes[i + 5])
      if (cos <= 0) continue
      const d = 1 / Math.sqrt(0.285 + dx * dx + dy * dy + dz * dz)
      const weight = (cos * d * d * d * 0.25) / Math.PI
      const L = (weight * (probes[i + 6] + probes[i + 7] + probes[i + 8]) * d) / 3
      r += weight * probes[i + 6]
      g += weight * probes[i + 7]
      b += weight * probes[i + 8]
      ux += L * dx
      uy += L * dy
      uz += L * dz
    }
    let sky = 0,
      total = 0
    for (const [a, b, c, area] of windows) {
      const dx = a - x,
        dy = b - y || 1e-8,
        dz = c - z
      const weight = area / (0.28 + dx * dx + dy * dy + dz * dz)
      total += weight
      if (!trace(blocks, W, H, D, x, y, z, dx, dy, dz, under, 0.997)) sky += weight
    }
    const m = Math.floor(j / (gx * gy)),
      offset = 4 * (j + m * gx * gy),
      k = offset + 4 * gx * gy
    const norm = 3 / Math.max(0.001, r + g + b)
    const skyVis = total ? sky / total : 1
    words[offset] = toHalf(Math.max(0, r * 1.6))
    words[offset + 1] = toHalf(Math.max(0, g * 1.6))
    words[offset + 2] = toHalf(Math.max(0, b * 1.6))
    words[offset + 3] = toHalf(skyVis)
    words[k] = toHalf(0.5 + 0.5 * clamp(ux * norm, -1, 1))
    words[k + 1] = toHalf(0.5 + 0.5 * clamp(uy * norm, -1, 1))
    words[k + 2] = toHalf(0.5 + 0.5 * clamp(uz * norm, -1, 1))
    words[k + 3] = toHalf(1)
  }
  return words
}
