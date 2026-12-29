import { cartSpec } from './rolling.js'
import * as T from 'three'
import { local, rad, clamp } from './study.mjs'
import { arrivals, stereo } from './geometry.js'
import { units } from './units.js'
import { lengthSlider } from './unit-controls.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
const $ = (id) => document.getElementById(id)
export const speakers = ['speakerL', 'speakerR']
export function registerSpeakers(model, objects, points) {
  for (const id of speakers) {
    const obj = new T.Group()
    model.add(obj)
    objects[id] = obj
    points[id] = { x: 1, z: 1, a: 0, d: 0.24, w: 0.19, h: 1.02, y: 0, hide: true }
    const body = new T.Mesh(
      new RoundedBoxGeometry(0.19, 1.02, 0.24, 3, 0.016),
      new T.MeshStandardMaterial({ color: 0x202129 }),
    )
    body.position.y = 0.51
    obj.add(body)
    for (const [y, r] of [
      [0.91, 0.035],
      [0.755, 0.073],
      [0.43, 0.073],
      [0.24, 0.073],
    ]) {
      for (const [k, z, c] of [
        [1, 0.12, 0x73777b],
        [0.92, 0.126, 0x121419],
        [0.42, 0.129, 0x393638],
      ]) {
        const disc = new T.Mesh(
          new T.CylinderGeometry(k * r, k * r, 0.008, 32),
          new T.MeshStandardMaterial({ color: c }),
        )
        disc.rotation.x = rad * 90
        disc.position.set(0, y, z)
        obj.add(disc)
      }
    }
  }
}
export function soundScene(scene, W, D) {
  const bar = new T.Mesh(
    new RoundedBoxGeometry(0.98, 0.06, 0.095, 4, 0.018),
    new T.MeshStandardMaterial({ color: 0x21232a }),
  )
  bar.castShadow = true
  bar.userData.audioPreview = true
  scene.add(bar)
  bar.visible = false
  const waves = new T.Group()
  waves.userData.audioPreview = true
  scene.add(waves)
  const lines = []
  // A pulse expands at 2.5 m/s for visibility. Time readouts use 343 m/s.
  for (let n = 0; n < 10; n++) {
    const positions = new T.BufferAttribute(new Float32Array(241 * 6), 3)
    const geo = new T.BufferGeometry().setAttribute('position', positions)
    const index = []
    for (let i = 0; i < 480; i += 2) index.push(i, i + 1, i + 2, i + 2, i + 1, i + 3)
    geo.setIndex(index)
    const mat = new T.ShaderMaterial({
      side: T.DoubleSide,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      uniforms: {
        opacity: { value: 0.7 },
        tint: { value: new T.Color() },
        bounds: { value: new T.Vector2(W, D) },
      },
      vertexShader:
        'varying vec2 uvWorld; void main(){ uvWorld=position.xz; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.0); }',
      fragmentShader: `varying vec2 uvWorld;
    uniform float opacity; uniform vec3 tint; uniform vec2 bounds;
    void main(){
     if(any(lessThan(uvWorld,vec2(0.0)))||any(greaterThan(uvWorld,bounds))) discard;
     gl_FragColor=vec4(tint,opacity);
     #include <colorspace_fragment>
    }`,
    })
    const line = new T.Mesh(geo, mat)
    line.frustumCulled = false
    line.renderOrder = 10
    waves.add(line)
    lines.push(line)
  }
  const routes = new T.Group()
  waves.add(routes)
  function clear() {
    for (const x of [...routes.children]) {
      routes.remove(x)
      x.geometry.dispose()
      x.material.dispose()
    }
  }
  let rays = [],
    timeOrigin = 0,
    period = 1
  const pt = (p, y) => new T.Vector3(p[0], y, p[1])
  function sync(s, m) {
    const t = s.points.tv
    const active = s.audio !== 'off'
    bar.visible = s.audio === 'bar'
    // The tapered shelf only has room for a compact soundbar between the rails.
    bar.scale.x = s.cart ? 0.44 / 0.98 : 1
    const h = s.wall ? Math.max(0.06, t.y - 0.092) : (s.cart ? cartSpec.shelf : s.base) + 0.032
    const q = local(t, 0, s.wall ? 0.068 : s.cart ? -0.07 : 0.154)
    bar.position.copy(pt(q, h))
    bar.rotation.y = t.a * rad
    waves.visible = active && s.waves
    for (const b of document.querySelectorAll('[data-audio]'))
      b.setAttribute('aria-pressed', String(b.dataset.audio === s.audio))
    $('waveOptions').hidden = !active
    $('pairOptions').hidden = s.audio !== 'pair'
    $('waves').checked = s.waves
    $('reflections').checked = s.reflect
    $('gapVal').textContent = lengthSlider($('gap'), s.gap, units.distance(s.gap))
    $('forwardVal').textContent = lengthSlider($('forward'), s.forward, units.length(s.forward))
    if (!active) return
    clear()
    const src =
      s.audio === 'bar'
        ? [[q, h, 'Soundbar']]
        : speakers.map((id, i) => [[s.points[id].x, s.points[id].z], 0.91, i ? 'Right' : 'Left'])
    rays = []
    const messages = []
    const rows = src.map(([origin, y, label], i) => {
      const paths = arrivals(origin, m.eye, W, D, y, s.eye)
      const first = paths.slice(1).sort((a, b) => a.ms - b.ms)[0]
      const color = i ? 0xd65b24 : 0x134fff
      const pathLine = (vertices, tint, alpha) => {
        const mat = new T.LineBasicMaterial({
          color: tint,
          transparent: true,
          opacity: alpha,
          depthTest: false,
          depthWrite: false,
        })
        const l = new T.Line(new T.BufferGeometry().setFromPoints(vertices), mat)
        l.renderOrder = 11
        routes.add(l)
      }
      pathLine([pt(origin, y), pt(m.eye, s.eye)], color, 0.9)
      if (s.reflect) {
        const b = first.bounce
        pathLine([pt(origin, y), pt(b, b[2]), pt(m.eye, s.eye)], 0x9036bd, 0.94)
      }
      for (const p of paths)
        if (s.reflect || !p.bounce) rays.push({ ...p, y, color: p.bounce ? 0x9132c5 : color })
      messages.push(paths[0].ms)
      return (
        '<tr><td>' +
        label +
        '</td><td>' +
        paths[0].ms.toFixed(1) +
        ' ms</td><td>+' +
        (first.ms - paths[0].ms).toFixed(1) +
        ' ms</td></tr>'
      )
    })
    $('arrival').innerHTML =
      '<table><tr><th>Source</th><th>Direct</th><th>First echo</th></tr>' +
      rows.join('') +
      '</table>'
    $('balance').textContent =
      src.length === 2
        ? 'Left / right arrival difference · ' +
          Math.abs(messages[0] - messages[1]).toFixed(1) +
          ' ms'
        : 'Measured from the middle of the bar to your selected seat.'
    period = Math.hypot(W, D) * 1.15
    timeOrigin = performance.now()
  }
  function update(mode, now) {
    if (!waves.visible) return false
    const r = ((now - timeOrigin) * 0.0025) % period
    for (const [i, line] of lines.entries()) {
      const p = rays[i]
      line.visible = !!p && mode !== 'seat'
      if (!line.visible) continue
      const a = line.geometry.attributes.position
      for (let j = 0; j < a.count / 2; j++) {
        const theta = (j * 2 * Math.PI) / (a.count / 2 - 1)
        for (let k = 0; k < 2; k++) {
          const radius = r + k * (p.bounce ? 0.024 : 0.038)
          a.setXYZ(
            2 * j + k,
            p.image[0] + Math.cos(theta) * radius,
            mode === '2d' ? 0.06 : p.y,
            p.image[1] + Math.sin(theta) * radius,
          )
        }
      }
      a.needsUpdate = true
      line.material.uniforms.tint.value.set(p.color)
      line.material.uniforms.opacity.value = clamp((period - r) * 0.6, 0, p.bounce ? 0.57 : 0.83)
    }
    routes.visible = mode !== 'seat'
    return mode !== 'seat'
  }
  return { sync, update }
}
export function positionPair(s, W, D) {
  const t = s.points.tv
  const pts = stereo(t, s.gap, s.forward, W, D)
  speakers.forEach((id, i) => {
    const [x, z] = pts[i]
    Object.assign(s.points[id], { x, z, a: t.a })
  })
}
