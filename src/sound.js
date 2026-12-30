import { cartSpec } from './rolling.js'
import * as T from 'three'
import { local, rad, clamp } from './study.mjs'
import { arrivals, firstReflection, stereo } from './geometry.js'
import { units } from './units.js'
import { lengthSlider } from './unit-controls.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
const $ = (id) => document.getElementById(id)
export const speakers = ['speakerL', 'speakerR']

let sharedGrilleMap = null
function acousticGrilleTexture() {
  if (sharedGrilleMap) return sharedGrilleMap
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const ctx = c.getContext('2d')
  ctx.fillStyle = '#1b1d22'
  ctx.fillRect(0, 0, 128, 128)
  for (let y = 0; y < 128; y += 4) {
    for (let x = 0; x < 128; x += 4) {
      const even = ((x + y) >> 2) & 1
      ctx.fillStyle = even ? '#292c34' : '#14161a'
      ctx.fillRect(x, y, 3, 3)
      ctx.fillStyle = '#363a44'
      ctx.fillRect(x + (even ? 1 : 0), y + 1, 1, 1)
    }
  }
  const tex = new T.CanvasTexture(c)
  tex.colorSpace = T.SRGBColorSpace
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.repeat.set(6, 22)
  tex.anisotropy = 4
  sharedGrilleMap = tex
  return tex
}

export function registerSpeakers(model, objects, points) {
  const walnutMat = new T.MeshStandardMaterial({
    name: 'Oiled walnut',
    color: 0x6d4730,
    roughness: 0.44,
    metalness: 0.03,
  })
  const baffleMat = new T.MeshStandardMaterial({
    name: 'Anodised graphite',
    color: 0x1d1f25,
    roughness: 0.42,
    metalness: 0.34,
  })
  const grilleMat = new T.MeshStandardMaterial({
    name: 'Acoustic grille cloth',
    map: acousticGrilleTexture(),
    color: 0xd8dce4,
    roughness: 0.92,
    metalness: 0.02,
  })
  const trimRingMat = new T.MeshStandardMaterial({
    name: 'Machined aluminium',
    color: 0x8a8f98,
    roughness: 0.32,
    metalness: 0.72,
  })
  const coneMat = new T.MeshStandardMaterial({
    color: 0x15171c,
    roughness: 0.52,
    metalness: 0.18,
  })
  const brassMat = new T.MeshStandardMaterial({
    color: 0xc99b56,
    roughness: 0.34,
    metalness: 0.68,
  })

  const cabinetGeo = new RoundedBoxGeometry(0.19, 0.976, 0.232, 4, 0.016)
  const baffleGeo = new RoundedBoxGeometry(0.174, 0.946, 0.018, 3, 0.008)
  const plinthGeo = new RoundedBoxGeometry(0.204, 0.022, 0.252, 3, 0.006)
  const grilleGeo = new RoundedBoxGeometry(0.166, 0.575, 0.014, 3, 0.01)
  const spikeGeo = new T.ConeGeometry(0.01, 0.022, 16)
  const badgeGeo = new RoundedBoxGeometry(0.024, 0.005, 0.003, 1, 0.001)

  for (const id of speakers) {
    const obj = new T.Group()
    model.add(obj)
    objects[id] = obj
    points[id] = { x: 1, z: 1, a: 0, d: 0.24, w: 0.19, h: 1.02, y: 0, hide: true }

    const addPart = (geo, mat, x, y, z, rx = 0) => {
      const m = new T.Mesh(geo, mat)
      m.position.set(x, y, z)
      if (rx) m.rotation.x = rx
      m.castShadow = m.receiveShadow = true
      obj.add(m)
      return m
    }

    // Plinth & brass isolation spikes
    addPart(plinthGeo, baffleMat, 0, 0.026, 0)
    for (const sx of [-0.082, 0.082]) {
      for (const sz of [-0.104, 0.104]) {
        addPart(spikeGeo, brassMat, sx, 0.011, sz, Math.PI)
      }
    }

    // Chamfered walnut cabinet & inset graphite acoustic baffle
    addPart(cabinetGeo, walnutMat, 0, 0.524, -0.004)
    addPart(baffleGeo, baffleMat, 0, 0.524, 0.114)

    // Upper tweeter waveguide + precision midrange driver above woven lower woofer grille
    for (const [y, r, phaseBrass] of [
      [0.905, 0.033, true],
      [0.768, 0.066, false],
    ]) {
      addPart(new T.CylinderGeometry(r, r * 1.03, 0.007, 32), trimRingMat, 0, y, 0.123, rad * 90)
      addPart(new T.CylinderGeometry(r * 0.86, r * 0.42, 0.012, 32), coneMat, 0, y, 0.121, rad * 90)
      addPart(
        new T.SphereGeometry(r * (phaseBrass ? 0.34 : 0.24), 20, 14),
        phaseBrass ? brassMat : trimRingMat,
        0,
        y,
        0.125,
      ).scale.z = 0.55
    }

    // Tailored lower magnetic woven acoustic grille + brass emblem
    addPart(grilleGeo, grilleMat, 0, 0.358, 0.125)
    addPart(badgeGeo, brassMat, 0, 0.108, 0.133)
  }
}

export function soundScene(scene, W, D, H = 2.72) {
  const bar = new T.Group()
  bar.userData.audioPreview = true
  const barShell = new T.Mesh(
    new RoundedBoxGeometry(0.98, 0.058, 0.094, 4, 0.016),
    new T.MeshStandardMaterial({
      name: 'Anodised graphite',
      color: 0x20232a,
      roughness: 0.38,
      metalness: 0.45,
    }),
  )
  barShell.castShadow = barShell.receiveShadow = true
  const barGrille = new T.Mesh(
    new RoundedBoxGeometry(0.944, 0.044, 0.016, 3, 0.008),
    new T.MeshStandardMaterial({
      name: 'Acoustic grille cloth',
      map: acousticGrilleTexture(),
      color: 0xd0d5de,
      roughness: 0.92,
    }),
  )
  barGrille.position.z = 0.042
  barGrille.castShadow = barGrille.receiveShadow = true
  bar.add(barShell, barGrille)
  scene.add(bar)
  bar.visible = false

  const waves = new T.Group()
  waves.userData.audioPreview = true
  scene.add(waves)
  const lines = []
  // 16 rings support stereo speakers across all 7 paths (direct + 6 room surfaces).
  for (let n = 0; n < 16; n++) {
    const positions = new T.BufferAttribute(new Float32Array(241 * 6), 3)
    const geo = new T.BufferGeometry().setAttribute('position', positions)
    const index = []
    for (let i = 0; i < 480; i += 2) index.push(i, i + 1, i + 2, i + 2, i + 1, i + 3)
    geo.setIndex(index)
    const mat = new T.ShaderMaterial({
      side: T.DoubleSide,
      transparent: true,
      depthWrite: false,
      depthTest: true,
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
      const paths = arrivals(origin, m.eye, W, D, y, s.eye, H, {
        tv: t,
        tvCentre: s.centre,
      })
      const first = firstReflection(paths) || paths.slice(1).sort((a, b) => a.ms - b.ms)[0]
      const color = i ? 0xd65b24 : 0x134fff
      const pathLine = (vertices, tint, alpha, dashed = false) => {
        const geo = new T.BufferGeometry().setFromPoints(vertices)
        const mat = dashed
          ? new T.LineDashedMaterial({
              color: tint,
              transparent: true,
              opacity: alpha,
              dashSize: 0.09,
              gapSize: 0.06,
              depthTest: true,
              depthWrite: false,
            })
          : new T.LineBasicMaterial({
              color: tint,
              transparent: true,
              opacity: alpha,
              depthTest: true,
              depthWrite: false,
            })
        const l = new T.Line(geo, mat)
        if (dashed) l.computeLineDistances()
        l.renderOrder = 11
        routes.add(l)
      }
      pathLine([pt(origin, y), pt(m.eye, s.eye)], color, 0.9)
      if (s.reflect && first?.bounce) {
        const b = first.bounce
        const by = clamp(b[2], 0.015, H - 0.015)
        pathLine([pt(origin, y), pt(b, by), pt(m.eye, s.eye)], 0x9036bd, 0.94)
        // Render secondary non-occluded 6-surface reflections subtly so floor/ceiling/wall paths are legible.
        for (const cand of paths.slice(1)) {
          if (cand === first || !cand.bounce) continue
          const cb = cand.bounce
          const cby = clamp(cb[2], 0.015, H - 0.015)
          pathLine(
            [pt(origin, y), pt(cb, cby), pt(m.eye, s.eye)],
            cand.occluded ? 0x6c7385 : 0x9036bd,
            cand.occluded ? 0.22 : 0.34,
            true,
          )
        }
      }
      for (const p of paths) {
        if (p.occluded) continue
        if (s.reflect || !p.bounce) {
          rays.push({ ...p, y, eyeY: s.eye, color: p.bounce ? 0x9132c5 : color })
        }
      }
      messages.push(paths[0].ms)
      const surfTag = first?.surface ? ` (${first.surface})` : ''
      return (
        '<tr><td>' +
        label +
        '</td><td>' +
        paths[0].ms.toFixed(1) +
        ' ms</td><td>+' +
        (first.ms - paths[0].ms).toFixed(1) +
        ' ms' +
        surfTag +
        '</td></tr>'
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
    period = Math.hypot(W, D, H * 0.6) * 1.15
    timeOrigin = performance.now()
  }
  function update(mode, now) {
    if (!waves.visible) return false
    const r = ((now - timeOrigin) * 0.0025) % period
    for (const [i, line] of lines.entries()) {
      const p = rays[i]
      if (!p || mode === 'seat') {
        line.visible = false
        continue
      }
      const imgY = Number.isFinite(p.image[2]) ? p.image[2] : p.y
      const planeY = mode === '2d' ? 0.06 : p.plane === 'vertical' ? p.eyeY : p.y
      const dy = mode === '2d' || p.plane !== 'vertical' ? 0 : planeY - imgY
      if (Math.abs(dy) >= r - 0.02) {
        line.visible = false
        continue
      }
      line.visible = true
      const horizR = Math.sqrt(Math.max(0.0001, r * r - dy * dy))
      const a = line.geometry.attributes.position
      for (let j = 0; j < a.count / 2; j++) {
        const theta = (j * 2 * Math.PI) / (a.count / 2 - 1)
        for (let k = 0; k < 2; k++) {
          const radius = horizR + k * (p.bounce ? 0.024 : 0.038)
          a.setXYZ(
            2 * j + k,
            p.image[0] + Math.cos(theta) * radius,
            planeY,
            p.image[1] + Math.sin(theta) * radius,
          )
        }
      }
      a.needsUpdate = true
      line.material.uniforms.tint.value.set(p.color)
      line.material.uniforms.opacity.value = clamp((period - r) * 0.6, 0, p.bounce ? 0.54 : 0.82)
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
