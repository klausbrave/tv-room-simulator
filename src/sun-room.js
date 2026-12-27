import * as T from 'three'
import { clamp, rad, local } from './study.mjs'
import { bindDisplays } from './display.js'

// Keep a light-tight shell even when the wall in front of the camera is cut away.
export function sunRoom({ scene, sun, fill, objects, dims }) {
  const { W, D, H, openings } = dims
  const shell = new T.Group(),
    shades = []
  const blocker = new T.MeshBasicMaterial({
    side: T.DoubleSide,
    colorWrite: false,
    depthWrite: false,
  })
  const blind = new T.MeshStandardMaterial({ side: T.DoubleSide, color: '#d9c7af', roughness: 1 })
  const skin = (w, h, x, y, z, yaw, material = blocker) => {
    const plane = new T.Mesh(new T.PlaneGeometry(w, h), material)
    plane.rotation.y = yaw
    plane.position.set(x, y, z)
    plane.castShadow = true
    plane.receiveShadow = material !== blocker
    shell.add(plane)
    return plane
  }
  const roof = skin(W + 0.04, D + 0.04, W / 2, H, D / 2, 0)
  roof.rotation.x = Math.PI / 2
  for (const [side, len, x, z, a] of [
    ['back', W, 0, 0, 0],
    ['right', D, W, 0, 270],
    ['front', W, W, D, 180],
    ['left', D, 0, D, 90],
  ]) {
    const add = (lo, hi, b, t, material) => {
      if (hi - lo <= 0.001 || t - b <= 0.001) return
      const [xx, zz] = local({ x, z, a }, (hi + lo) / 2, material ? 0.057 : 0)
      return skin(hi - lo + 0.004, t - b + 0.004, xx, (t + b) / 2, zz, rad * a, material)
    }
    let prev = 0
    for (const o of openings
      .filter((q) => q.side === side && ['window', 'deck'].includes(q.type))
      .sort((a, b) => a.near - b.near)) {
      add(prev, o.near, 0, H)
      add(o.near, o.far, 0, o.bottom || 0)
      add(o.near, o.far, o.top, H)
      const mesh = add(o.near, o.far, o.bottom || 0, o.top, blind)
      const shadow = add(o.near, o.far, o.bottom || 0, o.top)
      if (mesh && shadow) shades.push({ side, mesh, shadow, id: openings.indexOf(o) })
      prev = o.far
    }
    add(prev, len, 0, H)
  }
  scene.add(shell)
  shell.visible = false
  const applyDisplay = bindDisplays(scene, dims)
  const sky = new T.Color()
  const dist = Math.hypot(W, D, H)
  const extent = Math.max(4, dist * 0.56)
  Object.assign(sun.shadow.camera, {
    left: -extent,
    right: extent,
    top: extent,
    bottom: -extent,
    far: 3 * dist + 16,
  })
  sun.shadow.camera.updateProjectionMatrix()
  return function draw(s, sp, cut, mode, frame, inspect = false) {
    const active = !!frame
    shell.visible = active || (!inspect && mode !== '2d')
    applyDisplay(s, sp, frame)
    if (!active) {
      for (const { mesh, shadow } of shades) mesh.visible = shadow.visible = false
      sun.color.set(0xfff2db)
      fill.color.set(0xfffcf5)
      scene.environmentIntensity = 0.31
      if (shell.visible) {
        sun.target.position.set(W / 2, H / 2, D / 2)
        sun.position
          .set(0.82, 0.47, -0.65)
          .normalize()
          .multiplyScalar(dist + 3)
          .add(sun.target.position)
        sun.color.set('#ffe0ac')
        sun.intensity = 3.85
        fill.intensity = 1.04
        scene.environmentIntensity = 0.29
      }
      return
    }
    const { light } = frame
    const az = light.az * rad,
      alt = Math.max(0, light.alt) * rad
    const warm = clamp(light.alt / 22, 0, 1)
    const day = clamp((light.alt + 7) / 16, 0, 1)
    sun.target.position.set(W / 2, H / 2, D / 2)
    sun.position
      .set(Math.sin(az) * Math.cos(alt), Math.sin(alt), -Math.cos(az) * Math.cos(alt))
      .multiplyScalar(dist + 3)
      .add(sun.target.position)
    sun.color.set('#ff9d50').lerp(sky.set('#fff2d9'), warm)
    const glass = openings.filter((o) => o.type === 'window' || o.type === 'deck').length
    const open = glass ? 1 - light.closed.length / glass : 0
    sun.intensity = light.mode === 'sun' && open ? Math.min(1, light.alt / 5) * 3.8 : 0
    const daylight = day * (0.09 + 0.91 * open)
    fill.color.set('#ffd5ac').lerp(sky.set('#fff9ed'), daylight)
    fill.intensity = 0.35 + 0.94 * daylight
    scene.environmentIntensity = 0.095 + 0.18 * daylight
    if (mode === 'seat')
      scene.background.set('#243051').lerp(sky.set('#ffe0b3'), day).lerp(sky.set('#d1e5ef'), warm)
    for (const id of ['blind-back', 'blind-right']) if (objects[id]) objects[id].visible = false
    for (const { id, mesh, side, shadow } of shades) {
      const shut = light.closed.includes(id)
      mesh.visible = shut && !cut[side]
      shadow.visible = shut && !mesh.visible
    }
  }
}
