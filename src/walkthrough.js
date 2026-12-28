import * as T from 'three'
const spots = {
  interior: [3.32, 1.34, 3.84, 1.03, 0.91, 1.14, 57],
  cushions: [1.9, 0.94, 1.88, 1.36, 0.595, 0.267, 45],
  settee: [2.12, 1.035, 2.15, 0.39, 0.707, 2.15, 44],
  doors: [3.17, 1.27, 2.39, 1.25, 1.07, 5.15, 56],
  glass: [1.08, 1.19, 3.59, 0, 1.14, 4.12, 53],
  shelves: [2.7, 1.06, 3.67, 2.62, 0.935, 5.13, 71],
  rugs: [3.67, 1.65, 3.52, 3.76, 0.07, 1.83, 66],
}
export const hasView = (id) => Object.hasOwn(spots, id)
export function position(cam, view) {
  const [x, y, z, u, v, w] = spots[view]
  cam.position.set(x, y, z)
  cam.lookAt(u, v, w)
  frameSpot(cam, view)
}
export function frameSpot(cam, view) {
  const fov = spots[view][6]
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
  const wash = new T.PointLight(0xfff7e8, 2.4, 6)
  wash.position.set(3.54, 1.72, 0.66)
  const bounce = new T.PointLight(0xfff0db, 1.1, 4.2)
  bounce.position.set(0.77, 2.2, 4.47)
  env.add(wash, bounce)
  env.visible = false
  scene.add(env)
  return env
}
