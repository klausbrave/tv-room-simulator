import { MathUtils, Vector3, Euler } from 'three'

// Use the displayed canvas, including any fractional size or CSS scaling.
export function pointerNDC(e, rect) {
  return {
    x: (2 * (e.clientX - rect.left)) / rect.width - 1,
    y: 1 - (2 * (e.clientY - rect.top)) / rect.height,
  }
}

export function viewRay(p, camera) {
  const t = Math.tan(MathUtils.degToRad(camera.fov / 2)) / camera.zoom
  return new Vector3(p.x * camera.aspect * t, p.y * t, -1).normalize()
}
export function startLook(p, camera, yaw, pitch) {
  const rotation = new Euler().setFromQuaternion(camera.quaternion, 'YXZ')
  return {
    direction: viewRay(p, camera).applyQuaternion(camera.quaternion),
    basePitch: rotation.x - pitch,
    baseYaw: rotation.y - yaw,
  }
}
// Keep the world direction under the cursor fixed, with a level horizon. The
// pitch solves the vertical component first, then yaw aligns the horizontal ray.
export function dragLook(p, camera, grab) {
  const { direction: d, basePitch, baseYaw } = grab
  const ray = viewRay(p, camera)
  const pitch = MathUtils.clamp(
    Math.asin(MathUtils.clamp(d.y / Math.hypot(ray.y, ray.z), -1, 1)) - Math.atan2(ray.y, -ray.z),
    -1.48,
    1.48,
  )
  const z = ray.y * Math.sin(pitch) + ray.z * Math.cos(pitch)
  const yaw = Math.atan2(-d.x, -d.z) - Math.atan2(-ray.x, -z) - baseYaw
  return { yaw: Math.atan2(Math.sin(yaw), Math.cos(yaw)), pitch: pitch - basePitch }
}
