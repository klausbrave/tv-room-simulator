import * as T from 'three'
import { clamp, rad, local } from './study.mjs'
import { bindDisplays } from './display.js'
import { windowFabric } from './window-fabric.js'
import { daylightOpenings, glassBounds, glazed } from './window-light.js'
import { solarAttenuation } from './photometry.mjs'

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
  const makeCovering = windowFabric(objects)
  const treatments = new T.Group()
  shell.add(treatments)
  const skin = (w, h, x, y, z, yaw, material = blocker) => {
    const plane = new T.Mesh(new T.PlaneGeometry(w, h), material)
    plane.rotation.y = yaw
    plane.position.set(x, y, z)
    plane.castShadow = true
    plane.receiveShadow = material !== blocker
    shell.add(plane)
    return plane
  }
  const roof = skin(W + 0.12, D + 0.12, W / 2, H, D / 2, 0)
  roof.rotation.x = Math.PI / 2
  for (const [side, len, x, z, a] of [
    ['back', W, 0, 0, 0],
    ['right', D, W, 0, 270],
    ['front', W, W, D, 180],
    ['left', D, 0, D, 90],
  ]) {
    const wall = new T.Group()
    wall.rotation.y = rad * a
    wall.position.set(x, 0, z)
    treatments.add(wall)
    const mask = () => {
      const mesh = new T.Mesh(new T.PlaneGeometry(1, 1), blocker)
      mesh.castShadow = true
      wall.add(mesh)
      return mesh
    }
    const add = (lo, hi, b, t) => {
      if (hi - lo <= 0.001 || t - b <= 0.001) return
      const [xx, zz] = local({ x, z, a }, (hi + lo) / 2, 0)
      return skin(hi - lo + 0.016, t - b + 0.016, xx, (t + b) / 2, zz, rad * a)
    }
    let prev = 0
    for (const o of openings
      .filter((q) => q.side === side && glazed(q))
      .sort((a, b) => a.near - b.near)) {
      const glass = glassBounds(o)
      add(prev, glass.near, 0, H)
      add(glass.near, glass.far, 0, glass.bottom)
      add(glass.near, glass.far, glass.top, H)
      add(glass.bar - glass.half, glass.bar + glass.half, glass.bottom, glass.top)
      const mount = new T.Group()
      mount.userData.windowIndex = openings.indexOf(o)
      wall.add(mount)
      shades.push({
        side,
        id: mount.userData.windowIndex,
        update: makeCovering(mount, o, len, H, mask),
      })
      prev = glass.far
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
  // Project the grab ray back to the fabric's plane on every move. The
  // point under the pointer stays put even in a very oblique perspective.
  draw.grab = (caster, light) => {
    const meshes = []
    treatments.traverseVisible((o) => {
      if (o.isMesh && o.material !== blocker) meshes.push(o)
    })
    const hit = caster.intersectObjects(meshes, false)[0]
    if (!hit) return
    const mount = hit.object.parent.parent
    const id = mount.userData.windowIndex
    const { kind, open } = light.coverings[id]
    const o = openings[id]
    const normal = mount.getWorldDirection(new T.Vector3())
    const plane = new T.Plane().setFromNormalAndCoplanarPoint(normal, hit.point)
    const roller = kind === 'roller'
    const axis = roller ? new T.Vector3(0, 1, 0) : new T.Vector3(normal.z, 0, -normal.x)
    const point = new T.Vector3()
    const left =
      kind === 'left' ||
      (kind === 'pair' && mount.worldToLocal(hit.point.clone()).x < (o.near + o.far) / 2)
    const length = roller ? o.top - (o.bottom ?? 0) : (o.far - o.near) / (kind === 'pair' ? 2 : 1)
    return {
      id,
      distance: hit.distance,
      cursor: roller ? 'ns-resize' : 'ew-resize',
      at(ray) {
        if (!ray.intersectPlane(plane, point)) return
        const delta = point.sub(hit.point).dot(axis) * (left ? -1 : 1)
        return clamp(Math.round(open + (100 * delta) / length), 0, 100)
      },
    }
  }
  return draw
  function draw(s, sp, cut, mode, frame, inspect = false) {
    const active = !!frame
    shell.visible = active || (!inspect && mode !== '2d')
    applyDisplay(s, sp, frame)
    // Leave the original photo furniture in place until Sun is used.
    treatments.visible = !!(active || s.coverings)
    if (treatments.visible && shell.visible) {
      const light = frame?.light ?? daylightOpenings(dims, s.coverings)
      for (const id of ['blind-back', 'blind-right', 'curtain-front', 'curtain-right'])
        if (objects[id]) objects[id].visible = false
      for (const { id, side, update } of shades)
        update(light.coverings[id], light.panes[id], cut[side])
    }
    if (!active) {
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
      } else {
        sun.target.position.set(W / 2, 0, D / 2)
        sun.position.set(7.1, 10, 1.5)
        sun.intensity = 1.64
        fill.intensity = 1.48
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
    const open = light.openArea
    const atten = light.mode === 'sun' && light.alt > 0 ? solarAttenuation(light.alt) : 0
    sun.intensity = open ? atten * 3.8 : 0
    const daylight = open > 0 ? day * (0.04 * Math.min(1, open * 10) + 0.96 * open) : 0
    fill.color.set('#ffd5ac').lerp(sky.set('#fff9ed'), daylight)
    fill.intensity = 0.94 * daylight
    scene.environmentIntensity = 0.22 * daylight
    if (mode === 'seat')
      scene.background.set('#05070d').lerp(sky.set('#ffe0b3'), day).lerp(sky.set('#d1e5ef'), warm)
  }
}
