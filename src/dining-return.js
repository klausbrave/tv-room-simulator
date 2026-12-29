import * as T from 'three'

// A small piece of scenery for the view through the door. These shapes
// are merged into the same draw as the return walls. They don't change
// the lounge measurements, editing bounds or exterior window calculations.
export function beyondDoors({ panel, part, w, h, d }) {
  const wood = 5,
    oak = 6,
    ceramic = 7,
    linen = 8,
    enamel = 9,
    leaf = 10,
    warm = 11,
    glass = 12
  function rod(x, y, z, r, len, swatch, top = r) {
    part(new T.CylinderGeometry(top, r, len, 12).toNonIndexed().translate(x, y, z), swatch)
  }
  function oval(x, y, z, a, b, c, swatch, tilt = 0) {
    part(
      new T.SphereGeometry(1, 12, 9).toNonIndexed().scale(a, b, c).rotateZ(tilt).translate(x, y, z),
      swatch,
    )
  }
  function window(mid, width) {
    const sill = 0.97,
      top = 2.07
    panel(mid, (sill + top) / 2, d - 0.014, width, top - sill, 0.018, glass)
    for (const t of [-0.5, 0, 0.5])
      panel(mid + t * width, (sill + top) / 2, d - 0.034, 0.036, top - sill + 0.045, 0.062, 3)
    for (const y of [sill, top]) panel(mid, y, d - 0.033, width + 0.044, 0.038, 0.062, 3)
    panel(mid, sill - 0.025, d - 0.078, width + 0.094, 0.04, 0.168, 2)
    panel(mid, top + 0.079, d - 0.07, width + 0.094, 0.114, 0.072, 2)
    panel(mid, top - 0.074, d - 0.092, width + 0.052, 0.207, 0.013, linen)
    panel(mid, top - 0.182, d - 0.094, width + 0.055, 0.014, 0.017, 2)
  }
  window(-0.94, 1.54)
  window(-w + 1.27, 2.08)
  // Window seat, cushion and a small lamp on the end shelf.
  panel(-0.94, 0.177, d - 0.42, 1.73, 0.35, 0.73, 0.0)
  panel(-0.94, 0.392, d - 0.42, 1.71, 0.093, 0.72, leaf, 0.035)
  panel(-1.12, 0.567, d - 0.32, 0.44, 0.293, 0.23, linen, 0.086)
  panel(-0.49, 0.598, d - 0.29, 0.406, 0.36, 0.195, oak, 0.08)
  panel(-2.03, 0.461, d - 0.253, 0.465, 0.918, 0.48, oak)
  rod(-2.06, 1.029, d - 0.27, 0.026, 0.214, wood)
  rod(-2.06, 1.225, d - 0.27, 0.145, 0.21, linen, 0.105)
  // A simple rug and dining setting beyond the swing of the doors.
  panel(-1.66, 0.005, 2.26, 1.78, 0.013, 2.36, 13)
  panel(-1.74, 0.749, 2.47, 1.02, 0.044, 1.4, oak, 0.009)
  panel(-1.74, 0.683, 2.47, 0.911, 0.102, 1.26, wood)
  for (const side of [-1, 1]) {
    for (const edge of [-1, 1]) {
      const x = -1.74 + side * 0.419
      rod(x, 0.348, 2.47 + edge * 0.6, 0.024, 0.697, wood, 0.035)
    }
    const x = -1.74 + side * 0.688
    for (const z of [2.124, 2.818]) {
      panel(x, 0.457, z, 0.407, 0.066, 0.43, linen, 0.024)
      for (const r of [-1, 1]) {
        rod(x + side * 0.185, 0.473, z + r * 0.174, 0.017, 0.93, wood)
        rod(x - side * 0.172, 0.22, z + r * 0.174, 0.014, 0.42, wood, 0.021)
      }
      panel(x + side * 0.185, 0.904, z, 0.04, 0.077, 0.38, wood, 0.016)
      for (const r of [-1, 0, 1])
        panel(x + side * 0.185, 0.666, z + 0.088 * r, 0.021, 0.448, 0.03, wood)
    }
  }
  rod(-1.76, 0.828, 2.22, 0.075, 0.128, ceramic, 0.09)
  rod(-1.76, 0.923, 2.22, 0.09, 0.062, ceramic, 0.039)
  rod(-1.76, 0.97, 2.22, 0.039, 0.036, ceramic)
  // Stems radiating from the rim of the small stoneware vase.
  const neck = new T.Vector3(-1.76, 0.975, 2.22)
  for (let i = 0; i < 20; i++) {
    const a = i * 2.4,
      r = 0.13 + 0.082 * Math.cos(2.755 * i)
    const dir = new T.Vector3(Math.cos(a) * r, 0.236 + 0.127 * Math.cos(2.22 * i), Math.sin(a) * r)
    const tip = neck.clone().add(dir)
    const stem = new T.CylinderGeometry(0.0018, 0.0029, dir.length(), 5).toNonIndexed()
    const mid = neck.clone().lerp(tip, 0.5)
    stem.applyQuaternion(
      new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), dir.normalize()),
    )
    part(stem.translate(...mid.toArray()), leaf)
    const spread = Math.sign(dir.x)
    const sprig = neck.clone().lerp(tip, 0.61)
    oval(sprig.x - 0.032 * spread, sprig.y, sprig.z, 0.062, 0.014, 0.021, leaf, -spread * 0.54)
    if (i % 3 === 0) {
      for (let j = 0; j < 5; j++) {
        const b = j * 1.257
        oval(
          tip.x + 0.022 * Math.cos(b),
          tip.y + 0.008 * Math.cos(b + 0.66),
          tip.z + 0.022 * Math.sin(b),
          0.027,
          0.016,
          0.017,
          warm,
          0.55 * Math.cos(b),
        )
      }
    } else oval(tip.x + 0.02 * spread, tip.y, tip.z, 0.049, 0.016, 0.02, leaf, spread * 0.72)
  }
  // A benchtop, cupboards, sink and slim island pendants on the other side.
  const run = 2.86
  panel(-w + run / 2, 0.434, d - 0.338, run, 0.765, 0.571, 5)
  for (let i = 0; i < 6; i++) {
    const x = -w + ((i + 0.5) * run) / 6
    panel(x, 0.449, d - 0.643, run / 6 - 0.003, 0.78, 0.028, enamel)
    panel(x, 0.772, d - 0.668, 0.18, 0.012, 0.026, 4)
  }
  panel(-w + run / 2, 0.865, d - 0.37, run + 0.06, 0.05, 0.7, ceramic)
  rod(-w + 1.3, 1, d - 0.216, 0.014, 0.26, 4)
  panel(-w + 1.3, 1.12, d - 0.328, 0.024, 0.024, 0.223, 4)
  panel(-w + 0.328, 0.442, 2.153, 0.622, 0.784, d - 0.77, enamel)
  panel(-w + 0.335, 0.859, 2.156, 0.661, 0.043, d - 0.743, ceramic)
  panel(-w + 0.185, 1.76, 2.0, 0.344, 0.796, 3.43, enamel)
  panel(-w + 2.456, 0.455, 2.84, 0.79, 0.817, 2.138, oak)
  panel(-w + 2.51, 0.877, 2.84, 1.046, 0.044, 2.263, enamel)
  for (let i = 0; i < 3; i++) {
    const z = 2.137 + i * 0.68
    const x = -w + 3.09
    rod(x, 0.632, z, 0.171, 0.056, wood)
    for (const t of [-1, 1])
      for (const s of [-1, 1]) rod(x + t * 0.109, 0.315, z + s * 0.093, 0.022, 0.612, wood)
    rod(-w + 2.55, (h + 1.94) / 2, z, 0.003, h - 1.94, 3)
    rod(-w + 2.55, 1.877, z, 0.055, 0.208, ceramic)
  }
  rod(-w + 2.59, 0.939, 2.439, 0.088, 0.075, ceramic, 0.157)
  for (const [x, z] of [
    [2.62, 2.38],
    [2.66, 2.46],
    [2.52, 2.477],
    [2.56, 2.398],
  ])
    oval(-w + x, 1, z, 0.044, 0.043, 0.044, warm)
}
