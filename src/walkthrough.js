import * as T from 'three'
const spots = {
  interior: [2.23, 1.02, 4.46, 0.68, 0.947, 1.15, 51],
  hearth: [2.26, 1.14, 3.39, 0.52, 0.98, 1.28, 55],
  window: [2.42, 1.56, 3.78, 4.87, 1.13, 3.78, 65],
  corner: [0.81, 0.94, 0.93, 3.52, 1.06, 4.51, 58],
  desk: [1.51, 1.23, 2.68, 4.79, 1.19, 1.46, 54],
  lamp: [1.72, 1.04, 1.87, 0.41, 0.77, 1.05, 46],
  mirror: [3.4, 1.16, 2.74, 4.8, 0.87, 2.69, 51],
  tea: [1.45, 0.92, 3.44, 0.35, 0.755, 2.58, 47],
  television: [2.52, 1.05, 0.85, 1.55, 1.13, 4.1, 55],
  cushions: [1.9, 0.94, 1.88, 1.36, 0.595, 0.267, 45],
  settee: [2.12, 1.035, 2.15, 0.39, 0.707, 2.15, 44],
  doors: [3.17, 1.27, 2.39, 1.25, 1.07, 5.15, 56],
  glass: [1.08, 1.19, 3.59, 0, 1.14, 4.12, 53],
  shelves: [2.7, 1.06, 3.67, 2.62, 0.935, 5.13, 71],
  rugs: [2.1, 0.59, 3.5, 3.46, 0.02, 4.35, 45],
  deck: [2.48, 1.49, 2.3, 4.46, 1.18, 4.91, 57],
}
export const hasView = (id) => Object.hasOwn(spots, id)
// Fixed photographic viewpoints only apply to the furnished sample. For a
// measured room, pick a clear eye position near one of its actual corners.
export const planViews = {
  interior: 'Room',
  corner: 'Opposite corner',
  television: 'Your seat',
  hearth: 'From TV',
}
export function planPosition(cam, view, { W, D, H }, boxes, tv, eye) {
  const y = Math.min(H * 0.68, 1.53)
  const floorTarget = new T.Vector3(W / 2, Math.min(0.87, H * 0.44), D / 2)
  if (view === 'hearth') {
    const a = (tv.a * Math.PI) / 180,
      margin = Math.min(0.09, W / 4, D / 4)
    cam.position.set(
      T.MathUtils.clamp(tv.x + Math.sin(a) * 0.19, margin, W - margin),
      Math.min(H - 0.05, tv.h + 0.08),
      T.MathUtils.clamp(tv.z + Math.cos(a) * 0.19, margin, D - margin),
    )
    cam.lookAt(eye)
    return
  }
  const clear = (x, z) =>
    boxes.every((b) => {
      if (Math.abs(y - b.y) > b.v + 0.09) return true
      const dx = x - b.x,
        dz = z - b.z
      return (
        Math.abs(b.c * dx - b.s * dz) > b.u + 0.15 || Math.abs(b.s * dx + b.c * dz) > b.t + 0.15
      )
    })
  const corners = [
    [0, 0],
    [0, 1],
    [1, 0],
    [1, 1],
  ]
  const distance = ([x, z]) => Math.hypot(tv.x - x * W, tv.z - z * D)
  corners.sort((a, b) => distance(b) - distance(a))
  const sign = view === 'corner' ? -1 : 1
  for (const [x, z] of corners) {
    for (const [p, q] of [
      [0.09, 0.1],
      [0.17, 0.1],
      [0.12, 0.24],
      [0.24, 0.18],
      [0.09, 0.37],
      [0.37, 0.1],
    ]) {
      const u = W * (0.5 + sign * (x - 0.5) * (1 - 2 * p)),
        v = D * (0.5 + sign * (z - 0.5) * (1 - 2 * q))
      cam.position.set(u, y, v)
      cam.lookAt(floorTarget)
      if (clear(u, v)) return
    }
  }
}
const tvLounge = [3.44, 1.45, 4.28, 0.72, 0.92, 1.28, 46]
const pose = (view, arranged) => (arranged && view === 'interior' ? tvLounge : spots[view])
export function position(cam, view, arranged = false) {
  const [x, y, z, u, v, w] = pose(view, arranged)
  cam.position.set(x, y, z)
  cam.lookAt(u, v, w)
  frameSpot(cam, view, arranged)
}
export function frameSpot(cam, view, arranged = false) {
  const fov = pose(view, arranged)[6]
  cam.fov = Math.min(
    91,
    Math.max(
      fov,
      (2 * Math.atan((Math.tan((fov * Math.PI) / 360) * 1.32) / cam.aspect) * 180) / Math.PI,
    ),
  )
  cam.updateProjectionMatrix()
}
// Only draw the unmeasured exterior beyond the cutaway in sofa view.
export function daylight(scene) {
  const env = new T.Group()
  const c = document.createElement('canvas')
  c.width = 1536
  c.height = 768
  const ctx = c.getContext('2d')
  const g = ctx.createLinearGradient(0, 0, 0, 768)
  for (const [p, v] of [
    [0, '#a2d1ef'],
    [0.34, '#e9f9ff'],
    [0.43, '#eff3ec'],
    [0.47, '#bfcc93'],
    [0.51, '#88a06d'],
    [0.55, '#bab6a5'],
    [1, '#706759'],
  ])
    g.addColorStop(p, v)
  ctx.fillStyle = g
  ctx.fillRect(0, 0, c.width, c.height)
  // The gradient is a fallback until the small HDR panorama arrives.
  const tex = new T.CanvasTexture(c)
  tex.colorSpace = T.SRGBColorSpace
  tex.wrapS = T.RepeatWrapping
  const globe = new T.Mesh(
    new T.SphereGeometry(24, 64, 48),
    new T.MeshBasicMaterial({
      map: tex,
      color: new T.Color(1.52, 1.55, 1.58),
      side: T.BackSide,
      depthWrite: false,
    }),
  )
  globe.renderOrder = -50
  globe.position.set(2.5, -0.9, 2.6)
  env.add(globe)
  env.visible = false
  scene.add(env)
  return env
}
