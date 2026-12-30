import { cartSpec } from './rolling.js'
import * as T from 'three'
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js'
import { detail, glazing } from './detail.js'
import { screenFrame } from './study.mjs'
import { pictureGain, pictureMeter, panelLuminanceScale } from './lighting.js'

// Imported meshes have mixed texture coordinates and some have none.
// Project in metres on the dominant plane once, before any furniture moves.
function project(mesh, key, scale) {
  const geo = mesh.geometry,
    { position, normal } = geo.attributes
  if (!position || !normal) return
  const values = new Float32Array(2 * position.count)
  const normalMatrix = new T.Matrix3().getNormalMatrix(mesh.matrixWorld),
    v = new T.Vector3(),
    n = new T.Vector3()
  for (let i = 0; i < position.count; i++) {
    v.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld)
    n.fromBufferAttribute(normal, i).applyMatrix3(normalMatrix)
    const y = Math.abs(n.y) > Math.max(Math.abs(n.x), Math.abs(n.z))
    values[i * 2] = (y || Math.abs(n.z) > Math.abs(n.x) ? v.x : v.z) / scale
    values[i * 2 + 1] = (y ? v.z : v.y) / scale
  }
  geo.setAttribute(key, new T.BufferAttribute(values, 2))
}

export function finishesForRoom(scene, objects, { W, H, D }, schedule, outside) {
  const backdrop = outside.children[0].material.map
  const panes = {
    panoramaOrigin: { value: new T.Vector3(W / 2, 1, D / 2) },
    outdoors: { value: backdrop },
    roomPicture: { value: backdrop },
    pictureLevel: { value: 1 },
    tvPos: { value: new T.Vector3() },
    tvNormal: { value: new T.Vector3() },
    tvWidth: { value: 1 },
    roomDay: { value: 1 },
    panoramaMix: { value: 0 },
  }
  // Decorative, kept out of sun calculations and shadow maps. Reuse the
  // same sky for the cutaway glass and the seated view.
  const globe = outside.children[0]
  new HDRLoader().load(import.meta.env.BASE_URL + 'surfaces/garden_nook_1k.hdr', (texture) => {
    texture.wrapS = T.RepeatWrapping
    texture.minFilter = T.LinearMipmapLinearFilter
    texture.generateMipmaps = true
    globe.material.map = texture
    panes.outdoors.value = texture
    backdrop.dispose()
    schedule()
  })
  const displays = new Set()
  const meter = pictureMeter()
  const loader = new T.TextureLoader()
  function texture(key, channel = 0) {
    const t = loader.load(import.meta.env.BASE_URL + 'surfaces/' + key + '.jpg', (loaded) => {
      // WebGL texture storage has immutable dimensions. Release the small
      // placeholder, including the floor copy, before the full image uploads.
      for (const map of [loaded, floor?.userData.timber]) {
        if (map?.source === loaded.source) {
          map.dispose()
          map.needsUpdate = true
        }
      }
      schedule()
    })
    // A flat normal or neutral colour renders immediately on a slow connection.
    const initial = document.createElement('canvas')
    initial.width = initial.height = 1
    const ctx = initial.getContext('2d')
    ctx.fillStyle = key.endsWith('diff') ? '#bc9872' : '#8080ff'
    ctx.fillRect(0, 0, 1, 1)
    t.image = initial
    t.needsUpdate = true
    if (key.endsWith('diff')) t.colorSpace = T.SRGBColorSpace
    t.wrapS = t.wrapT = T.RepeatWrapping
    t.anisotropy = 4
    t.channel = channel
    return t
  }
  let pile
  const loops = texture('wool_boucle_nor_gl'),
    weave = texture('poly_wool_herringbone_nor_gl', 1)
  const plaster = texture('white_plaster_02_nor_gl', 1),
    wood = texture('wood_floor_diff')
  const c = document.createElement('canvas')
  c.width = c.height = 512
  const ctx = c.getContext('2d')
  const ambient = new T.CanvasTexture(c)
  ambient.flipY = false
  const shade = { value: ambient },
    box = { value: new T.Vector3(W, H, D) }
  function grounding(m, wall = false) {
    m.customProgramCacheKey = () => (wall ? 'plaster-grounded' : 'floor-grounded')
    m.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, { contactMap: shade, roomExtent: box })
      shader.vertexShader =
        'varying vec3 roomP;\n' +
        shader.vertexShader.replace(
          '#include <worldpos_vertex>',
          '#include <worldpos_vertex>\nroomP=(modelMatrix*vec4(transformed,1.)).xyz;',
        )
      shader.fragmentShader =
        'uniform sampler2D contactMap;uniform vec3 roomExtent;varying vec3 roomP;\n' +
        shader.fragmentShader.replace(
          '#include <opaque_fragment>',
          `
       vec2 edgeRoom=min(roomP.xz,roomExtent.xz-roomP.xz);
       float floorRoom=texture2D(contactMap,clamp(roomP.xz/roomExtent.xz,0.,1.)).r;
       ${
         wall
           ? `
        float vEdge=max(0.,min(roomP.y,roomExtent.y-roomP.y));
        float corner=max(0.,max(edgeRoom.x,edgeRoom.y));
        float fall=(.72+.28*smoothstep(0.,.38,vEdge))*(.72+.28*smoothstep(.0,.48,corner));
        outgoingLight *= fall * mix(floorRoom,1.,smoothstep(.015,.28,roomP.y));
        outgoingLight *= mix(vec3(1.04,.95,.87),vec3(1.),smoothstep(0.,.42,roomP.y));`
           : `
        outgoingLight *= floorRoom * (.7+.30*smoothstep(.0,.36,min(edgeRoom.x,edgeRoom.y)));`
       }
       #include <opaque_fragment>`,
        )
    }
  }
  let floor, last, key
  const floorMode = { value: 0 }
  const done = new WeakSet()
  function finish(o) {
    if (!o.isMesh) return
    const m = o.material
    if (m?.name === 'OLED landscape') displays.add(m)
    if (!m?.isMeshStandardMaterial) return
    const n = m.name
    const wall = /ivory plaster|ivory painted plaster|ceiling/i.test(n)
    const textile =
      /velvet|linen|curtain|cloth|Cashmere|herringbone|damask|quilt|tapestry|yarn|medallion|burgundy field|drapery|purple check/i.test(
        n,
      )
    const painted = /Hall joinery|Recessed mortar/.test(n)
    const timber = !painted && /oak|pine|walnut|mahogany|joinery|bookcase/i.test(n)
    if (!done.has(m) && /^(Window glass|Low-iron glass)$/.test(n)) glazing(m, panes)
    if (n === 'Warm grey loop pile') {
      project(o, 'uv', 1)
      floor = m
      pile = m.map
      grounding(m)
      m.bumpMap = null
    } else if (wall) {
      project(o, 'uv1', 1.55)
      if (!done.has(m)) grounding(m, true)
      m.normalMap = plaster
      m.normalScale.set(0.2, 0.2)
      m.roughness = 0.88
    } else if (textile) {
      if (!o.geometry.attributes.uv1) project(o, 'uv1', 0.57)
      m.normalMap = weave
      m.normalScale.set(0.48, 0.48)
      m.roughness = 0.87
      if (!done.has(m) && n === 'Bottle green velvet') m.color.multiplyScalar(1.6)
    } else if (/Slatted oak|Honey oak|Honey pine|Waxed pine|Pale pine/i.test(n) && !m.map) {
      project(o, 'uv', 1.8)
      m.map = wood
      m.color.setRGB(1.85, 1.63, 1.48)
      m.roughness = 0.63
    }
    if (!done.has(m)) {
      const kind =
        m === floor
          ? 'floor'
          : wall || painted
            ? 'paint'
            : textile
              ? 'fabric'
              : timber
                ? 'wood'
                : /graphite|steel|aluminium/i.test(n)
                  ? 'metal'
                  : null
      if (kind) detail(m, kind, floorMode)
    }
    done.add(m)
  }
  scene.updateMatrixWorld(true)
  scene.traverse(finish)
  function surface(name) {
    if (last === name || !floor) return
    last = name
    const timber = name === 'timber',
      tile = name === 'tile'
    floorMode.value = timber ? 1 : tile ? 2 : 0
    const repeat = timber ? 1 / 3.4 : tile ? 0.44 : 1 / 0.82
    floor.map = timber ? wood : pile
    if (!timber) floor.map.repeat.set(repeat, repeat)
    else {
      if (!floor.userData.timber) {
        const t = wood.clone()
        t.repeat.setScalar(repeat)
        t.needsUpdate = true
        floor.userData.timber = t
      }
      floor.map = floor.userData.timber
    }
    floor.normalMap = timber || tile ? null : loops
    loops.repeat.setScalar(repeat)
    floor.normalScale.set(0.54, 0.54)
    if (timber) floor.color.setRGB(1.49, 1.64, 1.84)
    else if (tile) floor.color.setRGB(1.3, 1.37, 1.45)
    else floor.color.setRGB(1.04, 1.05, 1.04)
    floor.roughness = timber ? 0.54 : tile ? 0.36 : 0.95
    floor.needsUpdate = true
  }
  function sync(s) {
    surface(s.finishes?.floor || 'carpet')
    const points = Object.entries(s.points).filter(
      ([id, p]) => !p.hide && p.h > 0.055 && p.y < 0.14 && !(id === 'tv' && s.wall),
    )
    for (const [id, p] of points) {
      if (p.kind && objects[id] && !objects[id].userData.hasFinish) {
        objects[id].updateWorldMatrix(true, true)
        objects[id].traverse(finish)
        objects[id].userData.hasFinish = true
      }
    }
    const q = (v) => Math.round((v || 0) * 500)
    const next =
      (s.cart ? '1:' : '0:') +
      points
        .map(([id, p]) =>
          [id, q(p.x), q(p.z), Math.round((p.a || 0) * 10), q(p.w), q(p.d)].join(','),
        )
        .join('|')
    if (next === key) return
    key = next
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, 512, 512)
    ctx.save()
    ctx.scale(512 / W, 512 / D)
    for (const [id, p] of points) {
      ctx.save()
      ctx.translate(p.x, p.z)
      ctx.rotate((-p.a * Math.PI) / 180)
      for (let i = 0; i < 12; i++) {
        const f = i / 11
        const margin = 0.24 * f * f - 0.06
        const w = Math.max(0.035, (id === 'tv' && s.cart ? cartSpec.width : p.w) + margin * 2),
          d = Math.max(0.035, p.d + margin * 2)
        ctx.fillStyle = 'rgba(0,0,0,' + (1 - f) * 0.115 * (p.h > 0.45 ? 1 : 0.58) + ')'
        ctx.beginPath()
        ctx.roundRect(-w / 2, -d / 2, w, d, 0.065 + f * 0.22)
        ctx.fill()
      }
      ctx.restore()
    }
    ctx.restore()
    ambient.needsUpdate = true
  }
  const emission = new T.Color(0, 0, 0)
  let lastNitsOverRef = -1
  sync.outdoors = panes.outdoors
  sync.screenLight = {
    tvGlow: { value: emission },
    tvPos: panes.tvPos,
    tvNormal: panes.tvNormal,
    tvWidth: panes.tvWidth,
  }
  sync.glass = (s, sp, mode, light, picture) => {
    const face = screenFrame(s)
    panes.tvNormal.value.fromArray(face.normal)
    panes.tvPos.value.fromArray(face.origin)
    panes.tvWidth.value = sp.active
    // Scale the panel's linear RGB before the display shaders add glass,
    // window reflections and sun glare, and scale room-illuminating tvGlow
    // by physical panel SDR nits relative to L_ref = 200 cd/m².
    const level = picture ? pictureGain(s.tvBrightness) : 0
    const { nitsOverRef, displayScale } = panelLuminanceScale(sp, s)
    const oldLevel = panes.pictureLevel.value
    const oldMap = panes.roomPicture.value
    const oldNits = lastNitsOverRef
    lastNitsOverRef = nitsOverRef
    panes.pictureLevel.value = level * displayScale
    for (const display of displays) {
      display.color.setScalar(level)
      panes.roomPicture.value = display.map || panes.outdoors.value
    }
    if (level && mode !== '2d' && displays.size) {
      emission
        .copy(meter(panes.roomPicture.value, performance.now()))
        .multiplyScalar(level * nitsOverRef * 0.62)
    } else emission.setRGB(0, 0, 0)
    panes.roomDay.value = light ? Math.max(0, Math.min(1, (light.alt + 6) / 16)) : 1
    panes.panoramaMix.value = mode === '3d' ? 1 : 0
    outside.children[0].material.color
      .setRGB(2.7, 2.9, 3.1)
      .multiplyScalar(0.004 + 0.996 * panes.roomDay.value)
    return (
      oldLevel !== panes.pictureLevel.value ||
      oldNits !== nitsOverRef ||
      oldMap !== panes.roomPicture.value
    )
  }
  return sync
}
