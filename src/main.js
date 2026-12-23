import * as T from 'three'
import { bindMovement } from './navigation.js'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import '@fontsource-variable/manrope/wght.css'
import {
  createIcons,
  Box,
  Scan,
  Sofa,
  Undo2,
  Redo2,
  FolderOpen,
  PanelsTopLeft,
  View,
  Minus,
  Plus,
  Play,
  Pause,
  Square,
  Upload,
  Monitor,
  Armchair,
  AudioLines,
  RotateCcw,
} from 'lucide'
import { loadRoom, room, demo, pieces, sofas, dims, solids } from './room.js'
import { sizes, panel } from './geometry.js'
import { soundScene, registerSpeakers, speakers, positionPair } from './sound.js'
import { player } from './player.js'
createIcons({
  icons: {
    Box,
    Scan,
    Sofa,
    Undo2,
    Redo2,
    FolderOpen,
    PanelsTopLeft,
    View,
    Minus,
    Plus,
    Play,
    Pause,
    Square,
    Upload,
    Monitor,
    Armchair,
    AudioLines,
    RotateCcw,
  },
})
import {
  rad,
  deg,
  clamp,
  vec,
  delta,
  dot,
  add,
  pos,
  local,
  norm,
  span,
  constrain,
  intersects,
  distance,
  sight,
  compass,
  paths,
  snapWallAngle,
} from './study.mjs'
const kit = { specs: Object.fromEntries(sizes.map((n) => [n, panel(n)])) }

const $ = (id) => document.getElementById(id),
  all = (q) => [...document.querySelectorAll(q)]
const V = (p, h) => new T.Vector3(p[0], h, p[1]),
  cm = (n) => Math.round(100 * n),
  round = (x) => Math.round(x * 10000) / 10000
const meter = (n) => n.toFixed(2) + ' m',
  angle = (n) => n.toFixed(1) + '°',
  signed = (n) => (n > 0 ? '+' : '') + angle(n)
const names = {
  speakerL: 'Left speaker',
  speakerR: 'Right speaker',
  tv: 'TV',
  emerald: 'Green sofa',
  coral: 'Coral sofa',
  desk: 'Desk + computer',
  chest: 'Pine chest',
  mat: 'Chair mat',
  medallion: 'Blue rug',
  runner: 'Persian runner',
  braided: 'Round rug',
  cushions: 'Floor cushions',
  cantilever: 'Sled table',
  bookshelf: 'Bookcase',
}
const label = (id) => names[id] || id
const key = 'tv-room-v1/' + (demo ? 'demo' : room.id) + '/',
  clone = (x) => JSON.parse(JSON.stringify(x)),
  encode = (x) => JSON.stringify(x)
const defaults = {
  size: 65,
  preset: 'lounge',
  audio: 'off',
  waves: true,
  reflect: true,
  gap: 2.06,
  forward: 0.12,
  wall: false,
  side: 'left',
  height: 1.06,
  base: 0.54,
  cabinet: 1.6,
  sofa: sofas[0],
  seat: 0,
  eye: 1.06,
  aisle: 0.65,
  north: 90,
  selected: 'tv',
  aim: 0,
  points: {},
}
let storeOK = true
function read(k) {
  try {
    return JSON.parse(localStorage.getItem(key + k))
  } catch {
    storeOK = false
  }
}
function write(k, val) {
  try {
    localStorage.setItem(key + k, encode(val))
  } catch {
    storeOK = false
  }
}
export async function start() {
  const query = new URLSearchParams(location.search)
  const { W, D, H, openings } = dims,
    mid = [W / 2, D / 2]
  const [wallStart, wallEnd] = solids.front
  const wallWidth = wallEnd - wallStart,
    wallMid = (wallStart + wallEnd) / 2
  const { model, ceiling, sets, objects } = await loadRoom()
  const spec = () => kit.specs[s.size],
    screenKey = () => (s.wall ? 'wall' : 'pedestal')
  const orig = clone(defaults)
  orig.points.tv = { x: 0.27, z: 1.77, a: 90, w: 1.6, h: 1, d: 0.42, y: 0, ...room.tv }
  for (const { id, label, w, h, d, x, y, z, a, hide = false } of pieces) {
    orig.points[id] = { x, y, z, w, h, d, a, hide }
    if (!demo || !names[id]) names[id] = label
  }
  registerSpeakers(model, objects, orig.points)
  if (!demo) {
    $('preset').innerHTML = '<option value="lounge">My room</option>'
    $('traditions').hidden = true
    for (const op of $('which').options)
      op.textContent = op.value.charAt(0).toUpperCase() + op.value.slice(1) + ' wall'
  }
  $('sofa').replaceChildren(...sofas.map((k) => new Option(label(k), k)))
  $('allSizes').replaceChildren(...sizes.map((n) => new Option('All sizes · ' + n + '″', n)))
  const keys = Object.keys(orig.points),
    other = keys.filter((k) => k !== 'tv')
  const P = (id) => s.points[id],
    tv = () => P('tv')
  function preset(name) {
    const a = clone(orig),
      p = a.points
    if (!demo) return a
    a.preset = name
    const move = (id, x, z, yaw) => Object.assign(p[id], { x, z, a: yaw, hide: false })
    const hide = (...ids) => ids.forEach((id) => (p[id].hide = true))
    if (name === 'original') {
      move('tv', 1.55, 3.91, 180)
    } else if (name === 'bookcase') {
      hide('desk', 'chest', 'pine-table', 'cushions', 'ottoman', 'corner-books')
      a.wall = true
      a.side = 'front'
      a.cabinet = 1.3
      a.size = 55
      move('tv', wallMid, D - 0.042, 180)
      move('emerald', wallMid, 2.7, 0)
      move('bookshelf', 0.68, 0.16, 0)
      move('bin', 1.18, 0.15, 0)
      move('curtain-front', W - 0.29, p['curtain-front'].z, 180)
    } else if (name === 'corner') {
      hide('desk', 'chest', 'ottoman', 'cushions')
      move('tv', 3.63, 3.4, 225)
    } else if (name === 'cinema') {
      a.wall = true
      a.side = 'back'
      hide('desk', 'pine-table', 'corner-books', 'cushions', 'ottoman')
      move('tv', 1.49, 0.04, 0)
      move('emerald', 1.55, 2.87, 180)
      move('coral', 0.49, 1.46, 90)
      move('cantilever', 0.31, 3.68, 0)
    } else if (name === 'flow') {
      hide('desk', 'chest', 'ottoman', 'cushions', 'pine-table', 'marble', 'cantilever', 'corner-books')
      move('tv', 1.39, 3.68, 178)
      move('emerald', 1.55, 0.47, 0)
      move('coral', 0.54, 1.82, 90)
    } else if (name === 'feng') {
      hide('desk', 'chest', 'ottoman', 'cushions', 'pine-table', 'marble', 'cantilever', 'corner-books')
      move('tv', 2.46, 3.01, 212)
      move('emerald', 1.18, 0.42, 0)
      move('coral', 0.48, 1.92, 90)
      a.seat = -1
    } else {
      hide('desk', 'chest', 'pine-table', 'cushions', 'ottoman', 'corner-books')
      move('emerald', 2.94, 1.79, 270)
      move('coral', 1.39, 0.49, 0)
    }
    return a
  }
  function validate(v) {
    if (
      !v ||
      !sizes.includes(v.size) ||
      typeof v.wall !== 'boolean' ||
      !sofas.includes(v.sofa) ||
      !keys.includes(v.selected) ||
      !['left', 'back', 'front', 'right'].includes(v.side)
    )
      throw Error('Invalid layout')
    const a = clone(orig)
    for (const k of ['size', 'wall', 'side', 'sofa', 'selected']) a[k] = v[k]
    if ([...$('preset').options].some((o) => o.value === v.preset)) a.preset = v.preset
    if (['pair', 'bar'].includes(v.audio)) a.audio = v.audio
    a.reflect = v.reflect !== false
    a.waves = v.waves !== false
    if (Number.isFinite(v.forward)) a.forward = clamp(v.forward, 0, 2)
    if (Number.isFinite(v.gap)) a.gap = clamp(v.gap, 0.5, 3.9)
    if (v.cabinet === 1.3) a.cabinet = 1.3
    for (const [k, l, h] of [
      ['height', 0.55, 2.3],
      ['base', 0.32, 0.86],
      ['seat', -1, 1],
      ['north', 0, 359],
      ['eye', 0.7, 1.45],
      ['aisle', 0.45, 0.8],
    ]) {
      if (!Number.isFinite(v[k])) throw Error('Invalid measurement')
      a[k] = clamp(v[k], l, h)
    }
    for (const k of keys) {
      const o = v.points[k],
        p = a.points[k]
      if (![o.x, o.z, o.a].every(Number.isFinite)) throw Error('Invalid placement')
      Object.assign(p, { x: o.x, z: o.z, a: norm(o.a), hide: k !== 'tv' && !!o.hide })
      if (k !== 'tv') constrain(p, W, D)
    }
    a.points[a.sofa].hide = false
    return a
  }
  let s = preset('lounge')
  try {
    if (read('draft')) s = validate(read('draft'))
  } catch {}
  if ([...$('preset').options].some((o) => o.value === query.get('layout')))
    s = preset(query.get('layout'))
  if (sizes.includes(+query.get('size'))) s.size = +query.get('size')
  let compareSize = s.size === 55 ? 65 : 55
  const focusItem = query.get('item')
  if (keys.includes(focusItem) && !P(focusItem).hide) s.selected = focusItem
  let versus = false,
    straight = false,
    mode = '3d',
    tab = 'setup',
    showLines = query.get('view') === 'plan',
    undo = [],
    redo = [],
    drag,
    editStart,
    raf = 0,
    cam,
    metrics,
    visible = [],
    sideAngle = 0,
    pitch = 0,
    planScale = 1
  let pan = [0, 0]
  const canvas = $('stageGL'),
    area = $('space'),
    grip = $('grip'),
    turnAngle = $('turnAngle')
  let snap = true,
    yawEditing = false,
    shiftHeld = false,
    keyboardYaw = false
  let flashedItem, flashTimer
  function confirmTurn() {
    flashedItem = s.selected
    clearTimeout(flashTimer)
    flashTimer = setTimeout(() => {
      flashedItem = null
      schedule()
    }, 850)
    schedule()
  }
  const aligned = (o) => Math.abs(o.a - Math.round(o.a / 90) * 90) < 1e-7
  const angleLabel = (o) => (Math.round(norm(-o.a)) % 360) + '°' + (aligned(o) ? ' · Aligned' : '')
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    powerPreference: 'high-performance',
  })
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
  renderer.toneMapping = T.NeutralToneMapping
  renderer.toneMappingExposure = 0.97
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  const scene = new T.Scene(),
    orbit = new T.OrthographicCamera(-4, 4, 4, -4, 0.02, 60),
    top = new T.OrthographicCamera(-4, 4, 4, -4, 0.02, 60),
    seat = new T.PerspectiveCamera(55, 1, 0.018, 55)
  const controls = new OrbitControls(orbit, canvas)
  // Seat comparison stays anchored at the selected viewer's eye position.
  // Keep the camera offset separate from furniture and the sofa used for readings.
  const walk = new T.Vector3()
  const stopMovement = bindMovement(
    () => (mode === 'seat' ? seat : mode === '3d' && !drag ? orbit : null),
    controls,
    (camera, step) => {
      if (camera === seat) {
        const atSeat = walk.lengthSq() === 0
        walk.add(step)
        if (atSeat || walk.lengthSq() === 0) movementHint()
      }
      schedule()
    },
  )
  function movementHint() {
    const away = mode === 'seat' && walk.lengthSq() > 0
    $('fit').textContent = away ? 'Back to seat' : 'Fit'
    $('hint2').textContent =
      mode === '2d'
        ? 'Drag to move  ·  Scroll to zoom'
        : (away
            ? 'Readings from ' + label(s.sofa)
            : mode === 'seat'
              ? 'Drag to look'
              : 'Drag to orbit or move furniture') + '  ·  WASD to move  ·  Q / E for height'
  }
  function resetWalk() {
    stopMovement()
    walk.set(0, 0, 0)
    sideAngle = pitch = 0
    movementHint()
  }
  controls.maxPolarAngle = Math.PI * 0.483
  controls.minZoom = 0.65
  controls.maxZoom = 5
  controls.addEventListener('change', schedule)
  scene.add(model, ceiling, ...Object.values(sets))
  for (const [id, n] of Object.entries(objects)) n.userData.move = id
  for (const n of Object.values(sets)) n.userData.move = 'tv'
  const env = new RoomEnvironment(),
    pm = new T.PMREMGenerator(renderer)
  scene.environment = pm.fromScene(env, 0.035).texture
  scene.environmentIntensity = 0.31
  pm.dispose()
  env.dispose()
  const sun = new T.DirectionalLight(0xfff2db, 1.69)
  sun.position.set(7.1, 10, 1.5)
  sun.target.position.set(W / 2, 0, D / 2)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  Object.assign(sun.shadow.camera, { left: -4, right: 4, bottom: -4, top: 4, near: 0.05, far: 22 })
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.normalBias = 0.004
  sun.shadow.bias = -0.00008
  sun.shadow.radius = 4
  const fill = new T.HemisphereLight(0xfffcf5, 0xf2e6d5, 1.52)
  scene.add(sun, sun.target, fill)
  // The photo model bakes contact shadows into fixed positions. Supply a clean
  // carpet and plain plaster here so shadows follow the moved furniture instead.
  const c = document.createElement('canvas')
  c.width = c.height = 512
  const ctx = c.getContext('2d'),
    pixels = ctx.createImageData(512, 512)
  for (let i = 0; i < pixels.data.length; i += 4) {
    let t = (Math.random() + Math.random() - 1) * 43
    pixels.data.set([170 + t, 154 + t, 139 + t, 255], i)
  }
  ctx.putImageData(pixels, 0, 0)
  const carpet = new T.CanvasTexture(c)
  carpet.wrapS = carpet.wrapT = T.RepeatWrapping
  carpet.repeat.set(5, 5)
  carpet.colorSpace = T.SRGBColorSpace
  scene.traverse((o) => {
    if (!o.isMesh) return
    let m = o.material
    if (m.name === 'Warm grey loop pile') m.map = carpet
    if (m.name.includes('• ivory plaster')) {
      m.map = null
      m.color.set('#ece6d9')
    }
    if (m.name === 'OLED landscape')
      o.material = new T.MeshBasicMaterial({ name: m.name, map: m.map, toneMapped: false })
    o.castShadow =
      !m.transparent && !/plaster|skirting|edging|glass|sill|frame reveal|joinery/i.test(m.name)
    o.receiveShadow = !m.transparent
    if (m.map) m.map.anisotropy = 4
  })
  for (const [id, obj] of Object.entries(objects))
    if (id.startsWith('wall-')) obj.traverse((o) => (o.castShadow = false))
  ceiling.traverse((o) => (o.castShadow = false))
  const sound = soundScene(scene, W, D),
    playing = player(sets, schedule)
  function align(wallChange = false) {
    const t = tv(),
      sp = spec()
    if (s.wall)
      s.height = clamp(
        s.height,
        Math.max(0.55, Math.ceil(sp.h * 50) / 100 + 0.02),
        Math.min(2.3, Math.floor((H - sp.h / 2 - 0.02) * 100) / 100),
      )
    s.centre = s.wall ? s.height : s.base + 0.065 + sp.h / 2
    s.offset = s.seat * P(s.sofa).w * 0.23
    Object.assign(t, {
      w: s.wall ? sp.w : Math.max(s.cabinet, sp.w),
      d: s.wall ? 0.08 : 0.42,
      h: s.centre + sp.h / 2,
      y: s.wall ? s.centre - sp.h / 2 : 0,
    })
    if (s.wall) {
      const [lo, hi, a] = solids[s.side],
        along = s.side === 'left' || s.side === 'right' ? 'z' : 'x'
      t.a = a
      t[along] =
        wallChange || hi - lo < t.w ? (lo + hi) / 2 : clamp(t[along], lo + t.w / 2, hi - t.w / 2)
      if (along === 'z') t.x = s.side === 'left' ? 0.042 : W - 0.042
      else t.z = s.side === 'back' ? 0.042 : D - 0.042
    } else constrain(t, W, D)
  }
  function sync() {
    align()
    for (const id of speakers) P(id).hide = s.audio !== 'pair'
    if (s.audio !== 'pair' && speakers.includes(s.selected)) s.selected = 'tv'
    for (const k of other) {
      const p = P(k),
        o = objects[k]
      o.visible = !p.hide
      o.position.set(p.x, p.y, p.z)
      o.rotation.set(0, p.a * rad, 0)
    }
    const t = tv()
    for (const [id, o] of Object.entries(sets)) {
      const stand = id === 'console'
      o.visible = stand ? !s.wall : id === screenKey()
      const sp = spec(),
        scale = sp.h / kit.specs[65].h
      o.position.set(t.x, stand ? 0 : s.wall ? t.y : s.base + 0.065 * (1 - scale), t.z)
      o.scale.set(stand ? s.cabinet / 1.6 : sp.w / kit.specs[65].w, stand ? s.base / 0.5 : scale, 1)
      o.rotation.y = t.a * rad
    }
    visible = keys.filter((k) => !P(k).hide && P(k).h > 0.04)
    metrics = sight(s, P(s.sofa), t, spec())
    sound.sync(s, metrics)
    scene.updateMatrixWorld(true)
    report()
    schedule()
  }
  function schedule() {
    if (!raf) raf = requestAnimationFrame(render)
  }
  function fit() {
    resetWalk()
    planScale = 1
    pan = [0, 0]
    orbit.zoom = 1
    controls.target.set(W / 2, H * 0.4, D / 2)
    const yaw = (tv().a + (tv().a % 180 === 0 ? -36 : -39)) * rad
    orbit.position
      .copy(controls.target)
      .add(new T.Vector3(12.8 * Math.sin(yaw), 9.6, 12.8 * Math.cos(yaw)))
    controls.update()
    resize()
  }
  let width, height
  function resize() {
    width = area.clientWidth
    height = area.clientHeight
    if (!height || !width) return
    const ratio = width / height
    renderer.setSize(width, height, false)
    for (const [camera, size] of [
      [orbit, Math.max((Math.hypot(W, D) + 0.94) / ratio, Math.hypot(W, D) * 0.78 + H * 0.98)],
      [top, Math.max((W + 0.91) / ratio, (D + 0.55) / Math.max(0.56, 1 - 107 / height)) / planScale],
    ]) {
      Object.assign(camera, {
        left: (-size * ratio) / 2,
        right: (size * ratio) / 2,
        top: size / 2,
        bottom: -size / 2,
      })
      camera.updateProjectionMatrix()
    }
    top.position.set(W / 2 + pan[0], 10, D / 2 + pan[1])
    top.up.set(0, 0, -1)
    top.lookAt(W / 2 + pan[0], 0, D / 2 + pan[1])
    seat.aspect = ratio
    seat.fov = 2 * Math.atan(Math.tan(37 * rad) / Math.min(2, ratio)) * deg
    seat.updateProjectionMatrix()
    schedule()
  }
  const ray = new T.Raycaster()
  function render() {
    raf = 0
    cam = mode === '3d' ? orbit : mode === '2d' ? top : seat
    const t = tv(),
      m = metrics
    if (mode === 'seat') {
      seat.position.copy(V(m.eye, s.eye))
      seat.lookAt(straight ? V(add(m.eye, vec(P(s.sofa).a)), s.eye) : V(m.target, s.centre))
      seat.rotateY(sideAngle)
      seat.rotateX(pitch)
      seat.position.add(walk)
    }
    cam.updateMatrixWorld()
    const dir = cam.getWorldDirection(new T.Vector3())
    const cut =
      mode === 'seat'
        ? {}
        : mode === '2d'
          ? { left: true, right: true, front: true, back: true }
          : { left: dir.x > 0.03, right: dir.x < -0.03, back: dir.z > 0.03, front: dir.z < -0.03 }
    for (const [k, o] of Object.entries(objects)) {
      const u = o.userData
      if (u.side && !P(k)) o.visible = !cut[u.side]
      if (k === 'mirror' && demo)
        o.visible = !P(k).hide && (!cut.right || mode === '2d' || s.selected === k || P(k).x < W - 0.23)
      if (k.startsWith('curtain-'))
        o.visible = !P(k).hide && (!cut[u.side] || mode === '2d' || s.selected === k)
    }
    ceiling.visible = mode === 'seat'
    scene.background = mode === 'seat' ? new T.Color(0xdbe6d7) : null
    sun.intensity = mode === 'seat' ? 1.05 : 1.64
    const wavesOn = sound.update(mode, performance.now())
    renderer.render(scene, cam)
    if (wavesOn || playing()) schedule()
    overlay()
  }

  const green = '#2849c8',
    amber = '#b64d10',
    ink = '#242e43'
  function overlay() {
    const selected = P(s.selected)
    grip.hidden = mode === 'seat' || selected.hide || (s.selected === 'tv' && s.wall)
    turnAngle.hidden = grip.hidden || !(drag?.turn || yawEditing || flashedItem === s.selected)
    if (mode === 'seat' && (!versus || metrics.behind)) {
      $('guides').innerHTML = ''
      return
    }
    const flat = mode === '2d',
      m = metrics,
      t = tv(),
      sel = P(s.selected),
      p = P(s.sofa)
    let content = ''
    const xy = (q, y = 0) => {
      const v = V(q, y).project(cam)
      return [((v.x + 1) * width) / 2, ((1 - v.y) * height) / 2]
    }
    const line = (q, r, color = ink, w = 1.8, dash = '', al = 1) =>
      (content +=
        '<line x1="' +
        q[0] +
        '" y1="' +
        q[1] +
        '" x2="' +
        r[0] +
        '" y2="' +
        r[1] +
        '" stroke="' +
        color +
        '" stroke-width="' +
        w +
        '" opacity="' +
        al +
        '" stroke-dasharray="' +
        dash +
        '"/>')
    const shape = (qs, c, opacity = 0.15, stroke = 'none', sw = 1) =>
      (content +=
        '<polygon points="' +
        qs.map((q) => q.join(',')).join(' ') +
        '" fill="' +
        c +
        '" fill-opacity="' +
        opacity +
        '" stroke="' +
        stroke +
        '" stroke-width="' +
        sw +
        '"/>')
    const text = (q, name, c = ink, sz = 11, filled = true) => {
      const w = name.length * sz * 0.58 + 13
      if (filled)
        content +=
          '<rect rx="6" fill="' +
          c +
          '" x="' +
          (q[0] - w / 2) +
          '" y="' +
          (q[1] - 11) +
          '" width="' +
          w +
          '" height="22"/>'
      content +=
        '<text x="' +
        q[0] +
        '" y="' +
        (q[1] + 4) +
        '" font-size="' +
        sz +
        '" font-weight="600" text-anchor="middle" fill="' +
        (filled ? 'white' : c) +
        '">' +
        name +
        '</text>'
    }
    const dotAt = (q, c, r = 5) =>
      (content +=
        '<circle cx="' +
        q[0] +
        '" cy="' +
        q[1] +
        '" r="' +
        r +
        '" fill="' +
        c +
        '" stroke="white" stroke-width="2"/>')
    if (mode === 'seat') {
      const n = compareSize,
        sp = kit.specs[n],
        z = s.wall ? s.height : s.base + 0.065 + sp.h / 2
      const corners = [
        [-1, 1],
        [1, 1],
        [1, -1],
        [-1, -1],
      ].map(([a, b]) => V(add(m.target, vec(t.a + 90), (a * sp.w) / 2), z + (b * sp.h) / 2))
      if (corners.every((q) => q.clone().applyMatrix4(cam.matrixWorldInverse).z < -0.01)) {
        const pts = corners.map((q) => xy([q.x, q.z], q.y))
        for (let j = 0; j < 4; j++) {
          line(pts[j], pts[(j + 1) % 4], ink, 3)
          line(pts[j], pts[(j + 1) % 4], '#fff4c9', 2, '7 4')
        }
        text([pts[0][0] + 41, pts[0][1] - 14], n + '″ outline', ink, 11)
      }
      $('guides').innerHTML = content
      return
    }
    if (flat) {
      for (const [side, a, b] of [
        ['back', [0, 0], [W, 0]],
        ['right', [W, 0], [W, D]],
        ['front', [W, D], [0, D]],
        ['left', [0, D], [0, 0]],
      ]) {
        const l = Math.hypot(...delta(a, b)),
          at = (x) => xy(add(a, delta(b, a), x / l))
        let u = 0
        for (const op of openings.filter((o) => o.side === side).sort((a, b) => a.near - b.near)) {
          line(at(u), at(op.near), ink, 6)
          if (op.type !== 'portal' && op.type !== 'hall') line(at(op.near), at(op.far), '#60a9b2', 4)
          if (op.type === 'hall' && demo) {
            line(at(op.near), xy([0.803, D - op.near]), ink)
            for (let i = 1; i <= 18; i++) {
              let point = (k) =>
                xy([0.803 * Math.sin(k * 5 * rad), D - op.near - 0.803 * Math.cos(k * 5 * rad)])
              line(point(i - 1), point(i), ink, 1, '3 2')
            }
          }
          u = op.far
        }
        line(at(u), at(l), ink, 6)
      }
      if (demo) {
        text(xy([1.525, D + 0.19]), 'Kitchen', ink, 11, false)
        text(xy([W - 0.65, D + 0.19]), 'Deck', ink, 11, false)
        text(xy([-0.23, D - 0.5]), 'Hall', ink, 10, false)
      }
      text(xy([W / 2, -0.19]), meter(W), ink, 11, false)
      text(xy([W + 0.24, D * 0.31]), meter(D), ink, 10, false)
    }
    if (flat && atBookcaseWall()) {
      line(xy([wallStart, D]), xy([wallEnd, D]), fitsWall() ? green : amber, 7)
      text(xy([wallMid, D + 0.19]), cm(wallWidth) + ' cm', fitsWall() ? green : amber, 11)
    }
    if (tab === 'vastu') {
      const point = (a, r) => add(mid, [Math.sin(a * rad), -Math.cos(a * rad)], r)
      for (let i = 0; i < 8; i++) {
        const a = s.north + 45 * i,
          c = i === 3 ? amber : i === 5 || i === 6 ? green : '#4d6570'
        const q = [xy(mid)]
        for (let j = -5; j <= 5; j++) q.push(xy(point(a + j * 4.5, 2.27)))
        shape(q, c, i === 3 || i === 5 || i === 6 ? 0.18 : 0.04, c, 0.7)
        text(xy(point(a, 2.08)), ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][i], c)
      }
      dotAt(xy(mid), ink)
    }
    if (tab === 'feng') {
      for (const path of routes) {
        for (let i = 1; i < path.length; i++) line(xy(path[i]), xy(path[i - 1]), green, 5, '', 0.63)
      }
      for (const dest of entries) {
        line(xy(m.eye, s.eye), xy(dest, 0.75), amber, 1.8, '5 5')
        dotAt(xy(dest, 0.75), amber)
      }
      const edge = (x) => xy(local(p, x, -p.d / 2), p.h)
      line(edge(-p.w * 0.5), edge(p.w * 0.5), backed ? green : amber, 5)
    }
    if (!sel.hide) {
      let y = s.selected === 'tv' && s.wall ? s.centre : sel.y + 0.03
      const pts = [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ].map(([u, w]) => xy(local(sel, u * (sel.w / 2 + 0.04), w * (sel.d / 2 + 0.04)), y))
      shape(pts, green, 0.035, green, 2)
      for (const pt of pts) dotAt(pt, green, 3)
      if (s.selected !== 'tv' && sofas.includes(s.selected))
        line(xy(pos(sel), 0.54), xy(local(sel, 0, 0.62), 0.54), green, 3)
    }
    if (flat) {
      line(xy(local(t, -spec().w / 2, 0.02)), xy(local(t, spec().w / 2, 0.02)), '#e9924f', 5)
      const q = xy(local(t, 0, 0.18))
      text([q[0], q[1] - 12], s.size + '″', ink)
    }
    const eye = xy(m.eye, s.eye),
      a = xy(m.target, s.centre),
      color = m.behind ? amber : green
    if (showLines) {
      const end = (v) => xy(add(m.target, vec(t.a + 90), (v * (spec().w - 0.012)) / 2), s.centre)
      shape([eye, end(-1), end(1)], color, 0.14, color, 1.1)
      line(eye, a, color, 1.8, '4 4')
      line(eye, xy(add(m.eye, vec(p.a), 0.45), s.eye), amber, 2)
      dotAt(a, color, 3)
      dotAt(eye, color)
      text([(a[0] + eye[0]) / 2, (a[1] + eye[1]) / 2], meter(m.dist), color, 12)
    }
    if (!grip.hidden) {
      // Extend a stem from the front edge, keeping the grip a usable size at any zoom.
      const y = turnPlane(sel),
        centre = xy(pos(sel), y),
        edge = xy(local(sel, 0, sel.d / 2), y)
      const d = delta(edge, centre),
        len = Math.hypot(...d)
      const out = add(edge, d, 32 / Math.max(0.001, len))
      const x = clamp(out[0], 20, width - 20),
        z = clamp(out[1], 20, height - 20)
      grip.hidden = centre[0] < 0 || centre[0] > width || centre[1] < 0 || centre[1] > height
      if (!grip.hidden) {
        line(edge, [x, z], ink, 2)
        grip.style.left = x + 'px'
        grip.style.top = z + 'px'
      }
      if (!turnAngle.hidden) {
        turnAngle.textContent = angleLabel(sel)
        turnAngle.classList.toggle('aligned', aligned(sel))
        turnAngle.style.left = clamp(centre[0], 65, width - 65) + 'px'
        const pad = (Math.hypot(sel.w, sel.d) * height * cam.zoom) / (2 * (cam.top - cam.bottom)) + 27
        const above = Math.min(centre[1] - pad, z - 39)
        const below = Math.max(centre[1] + pad, z + 39)
        turnAngle.style.top =
          clamp(above >= 65 || below > height - 20 ? above : below, 65, height - 20) + 'px'
        if (flat && aligned(sel)) {
          const vertical = Math.abs(vec(sel.a)[0]) > 0.5
          const ends = vertical
            ? [
                [sel.x, 0],
                [sel.x, D],
              ]
            : [
                [0, sel.z],
                [W, sel.z],
              ]
          line(xy(ends[0]), xy(ends[1]), green, 1.6, '5 5', 0.85)
        }
      }
    }
    $('guides').innerHTML = content
  }
  const entries = [
    [0, D - 0.48],
    [1.525, D],
  ]
  let routes = [],
    backed = false
  function rayBlock(target, h, includeTV = false) {
    const start = V(metrics.eye, s.eye),
      d = V(target, h).sub(start)
    ray.near = 0.01
    ray.far = d.length() - 0.012
    ray.set(start, d.normalize())
    const candidates = visible.filter((k) => k !== s.sofa && k !== 'tv').map((k) => objects[k])
    if (includeTV) candidates.push(...Object.values(sets).filter((o) => o.visible))
    const hits = ray.intersectObjects(candidates, true)
    ray.far = Infinity
    ray.near = 0
    if (!hits.length) return
    let o = hits[0].object
    while (o && !o.userData.move) o = o.parent
    return o?.userData.move
  }
  function atBookcaseWall() {
    if (!demo) return false
    const t = tv()
    return s.wall
      ? s.side === 'front'
      : t.z > D - 0.66 && Math.abs(t.x - wallMid) < wallWidth / 2 && Math.abs(norm(t.a) - 180) < 12
  }
  function fitsWall() {
    return tv().w <= wallWidth
  }
  function report() {
    const p = P(s.sofa),
      m = metrics,
      t = tv(),
      sp = spec()
    if (compareSize === s.size) compareSize = s.size === 55 ? 65 : 55
    const issues = []
    const pair = (a, b) => issues.push(label(a) + ' overlaps ' + label(b).toLowerCase())
    for (let i = 0; i < visible.length; i++) {
      const a = visible[i],
        u = P(a)
      if (s.wall && a === 'tv') {
        const [lo, hi] = solids[s.side]
        if (hi - lo < u.w && (!demo || s.side !== 'front'))
          issues.push(
            'Panel exceeds the solid wall section by ' + Math.ceil((u.w - hi + lo) * 1000) + ' mm',
          )
        if (demo) {
          if (s.side === 'front' && u.h > 1.74) issues.push('Check framed picture above TV')
          if (s.side === 'left' && Math.abs(u.z - 3.216) < u.w / 2 + 0.106 && u.h > 1.55)
            issues.push('Check wall light clearance')
          if (s.side === 'right' && u.h > 1.91) issues.push('Check heat pump clearance')
          if (s.side === 'back' && Math.abs(u.x - 1.49) < u.w / 2 + 0.2 && u.h > 1.995)
            issues.push('Check wall art')
        }
      }
      for (const b of visible.slice(i + 1)) {
        const q = P(b)
        if (a === 'tv' && s.wall && q.h < t.y) continue
        // In the source arrangement the cloth overhang sits above the low chest.
        if (
          a === 'chest' &&
          b === 'desk' &&
          [a, b].every(
            (k) =>
              Math.hypot(...delta(pos(P(k)), pos(orig.points[k]))) < 0.015 &&
              Math.abs(Math.sin((P(k).a - orig.points[k].a) * rad)) < 0.02,
          )
        )
          continue
        if (intersects(u, q, 0.023)) pair(a, b)
      }
      if (!demo) continue
      if (distance([0, D - 0.08], u) < 0.8 && u.z < D - 0.08 + span(u, [0, 1]))
        issues.push(label(a) + ' in hall door swing')
      if (a.startsWith('curtain-')) continue
      if (
        (u.z + span(u, [0, 1]) > D - 0.42 &&
          ((u.x + span(u, [1, 0]) > 0.84 && u.x - span(u, [1, 0]) < 2.21) ||
            u.x + span(u, [1, 0]) > W - 1.25)) ||
        (u.x + span(u, [1, 0]) > W - 0.4 && u.z + span(u, [0, 1]) > D - 1.26)
      )
        issues.push(label(a) + ' near doorway')
    }
    if (!s.wall && sp.w > s.cabinet) issues.push('Screen overhangs the console')
    if (t.h > H || t.y < 0) issues.push('Check vertical clearance')
    if (m.behind) issues.unshift('You are behind the screen. Rotate or move the TV')
    if (m.turn > 70) issues.unshift('Sofa faces away from the screen. Rotate the sofa')
    const hits = [
      m.target,
      add(m.target, vec(t.a + 90), sp.w * 0.42),
      add(m.target, vec(t.a + 90), -sp.w * 0.42),
    ]
      .flatMap((q) =>
        [s.centre, s.centre - sp.h * 0.44, s.centre + sp.h * 0.44].map((h) => rayBlock(q, h)),
      )
      .filter(Boolean)
    if (hits.length)
      issues.unshift([...new Set(hits)].map(label).join(' / ') + ' obstructs part of the screen')
    const fit = $('wallFit')
    fit.hidden = !atBookcaseWall()
    if (!fit.hidden) {
      const gap = wallWidth - sp.w
      const curtain = P('curtain-front')
      fit.classList.toggle('tight', !fitsWall())
      fit.querySelector('b').textContent = 'Bookcase wall · about ' + cm(wallWidth) + ' cm'
      fit.querySelector('div').textContent =
        s.size +
        '″ ' +
        (gap < 0
          ? 'is about ' + Math.round(-gap * 1000) + ' mm wider than the modelled wall.'
          : 'leaves ' + (gap * 50).toFixed(1) + ' cm per side if centred.') +
        (!s.wall && s.cabinet > wallWidth
          ? ' Console is ' + cm(s.cabinet - wallWidth) + ' cm too wide.'
          : '')
      fit.querySelector('span').textContent =
        (curtain.x > wallEnd + 0.27 ? 'Curtain shown at the far end. ' : '') +
        'Measure between the trims and check curtain and door clearance.'
    }
    $('issue').textContent = issues.join(' · ')
    $('readings').innerHTML = [
      ['Eye to TV', meter(m.dist)],
      ['Screen angle', m.behind ? '—' : angle(m.fov)],
      ['Off-axis', angle(m.off), m.off > 35],
      ['Head turn', angle(m.turn), m.turn > 35],
      ['Vertical angle', signed(m.tilt), Math.abs(m.tilt) > 15],
    ]
      .map(
        ([k, v, hot]) =>
          '<div class="' + (hot ? 'hot' : '') + '"><span>' + k + '</span><b>' + v + '</b></div>',
      )
      .join('')
    $('allSizes').value = s.size
    $('spec').textContent = sp.link ? 'Samsung S90F ↗' : '16∶9 estimate'
    if (sp.link) $('spec').href = sp.link
    else $('spec').removeAttribute('href')
    $('physical').textContent = (sp.w * 100).toFixed(1) + ' × ' + (sp.h * 100).toFixed(1) + ' cm'
    $('hardware').innerHTML = !sp.link
      ? 'Approximate dimensions with a small bezel. Check the foot, VESA pattern and cabinet size for your model.'
      : sp.model +
        ' · ' +
        (sp.w * 100).toFixed(1) +
        ' × ' +
        (sp.h * 100).toFixed(1) +
        ' cm panel<br>' +
        (s.wall
          ? 'VESA ' + sp.vesa + ' mm · assumed 8 cm to face'
          : cm(s.cabinet) +
            ' × 42 cm oak console · ' +
            sp.weight +
            ' kg TV<br>36.6 × 26.52 cm Samsung pedestal')
    movementHint()
    const y = (h) => 92 - h * 33
    const b = s.centre - sp.h / 2,
      h = b + sp.h
    $('sectionView').innerHTML =
      '<svg viewBox="0 0 290 116" role="img" aria-label="Viewing height profile"><path d="M 8 92 H 283 M 12 ' +
      y(s.eye) +
      ' H 211" stroke="#b6beba" stroke-dasharray="3 3"/><path d="M 16 ' +
      y(s.eye) +
      ' L 212 ' +
      y(h) +
      ' V ' +
      y(b) +
      ' Z" fill="#dfe9dd"/><path d="M16 ' +
      y(s.eye) +
      ' L212 ' +
      y(s.centre) +
      '" stroke="#21624e" stroke-width="1.6"/><path d="M212 ' +
      y(h) +
      ' V' +
      y(b) +
      '" stroke="#19382e" stroke-width="5"/><circle cx="16" cy="' +
      y(s.eye) +
      '" r="4" fill="#21624e"/><text x="7" y="' +
      (y(s.eye) - 10) +
      '">Eye</text><text x="216" y="' +
      (y(h) - 4) +
      '">' +
      cm(h) +
      ' cm</text><text x="219" y="' +
      (y(s.centre) + 4) +
      '" font-weight="700">' +
      cm(s.centre) +
      ' cm</text><text x="216" y="' +
      (y(b) + 12) +
      '">' +
      cm(b) +
      ' cm</text><text x="9" y="108">Top ' +
      signed(m.top) +
      ' · bottom ' +
      signed(m.bottom) +
      ' · floor ' +
      meter(m.flat) +
      '</text></svg>'
    $('comparison').innerHTML =
      '<table><tr><th>Panel</th><th>Angle here</th><th>30°</th><th>40°</th></tr>' +
      sizes
        .map((n) => {
          const spec = kit.specs[n],
            q = sight(s, p, t, spec)
          const field = q.behind ? '—' : angle(q.fov)
          if ($('angle' + n)) $('angle' + n).textContent = field + ' view'
          return (
            '<tr><td>' +
            n +
            '″</td><td>' +
            field +
            '</td>' +
            [30, 40]
              .map((a) => '<td>' + meter((spec.w - 0.012) / (2 * Math.tan((a * rad) / 2))) + '</td>')
              .join('') +
            '</tr>'
          )
        })
        .join('') +
      '</table><p>30° and 40° show example straight-on viewing distances. The orange flags draw attention to turns or offsets over 35° and vertical angles over 15°. Adjust to taste.</p><p>Perpendicular distance ' +
      meter(m.perp) +
      ' · sideways offset ' +
      meter(Math.abs(m.shift)) +
      '</p>'
    if (tab === 'feng') {
      routes = paths(W, D, visible.filter((k) => !(k === 'tv' && s.wall)).map(P), s.aisle / 2)
      backed = Array.from({ length: 7 }, (_, i) => local(p, (i / 6 - 0.5) * p.w * 0.96, -p.d / 2)).every(
        ([x, z]) =>
          (x < 0.24 && z < solids.left[1]) ||
          (z < 0.24 && x < 2.57) ||
          (x > W - 0.24 && z > 2.4 && z < 4.078) ||
          (z > D - 0.24 && (x < 0.84 || (x > 2.21 && x < 3.65))),
      )
      const entry = entries
        .map((e, i) => {
          const along = i ? 1 : 0,
            facing = vec(p.a),
            scale = (e[along] - m.eye[along]) / facing[along]
          const inline =
            scale > 0 &&
            Number.isFinite(scale) &&
            Math.abs(add(m.eye, facing, scale)[1 - along] - e[1 - along]) <= (i ? 0.685 : 0.4015)
          const d = delta(e, m.eye),
            forward = dot(d, vec(p.a)),
            a = Math.acos(clamp(forward / Math.hypot(...d), -1, 1)) * deg,
            block = rayBlock(e, 1.24, true)
          return (
            '<p><b>' +
            (i ? 'Kitchen' : 'Hall') +
            ' · ' +
            angle(a) +
            '</b><br>' +
            (block
              ? 'View interrupted by ' + label(block)
              : a > 90
                ? 'Behind the seated view'
                : inline
                  ? 'Directly in line with this seat'
                  : 'In front and off the centre line') +
            '</p>'
          )
        })
        .join('')
      $('advice').innerHTML =
        '<h2>Feng shui · seat & flow</h2><p>Try a solid back, a view of the entry without sitting directly in line, and open walking routes. Amber lines point towards the entrances.</p><b>' +
        (backed ? 'Solid wall behind this sofa' : 'Sofa back is open or near glass') +
        '</b>' +
        entry +
        '<p>Green routes from the kitchen<br>' +
        routes
          .map(
            (r, i) => (i ? 'Deck' : 'Hall') + ' · ' + (r.length ? 'path found' : 'try moving furniture'),
          )
          .join('<br>') +
        '</p><p>Approximate floor clearance on an 8 cm grid, assuming open doors. For arrangement only.</p><a href="https://www.anjiecho.com/holistic-spaces-blog/2016/6/feng-shui-for-beginners" target="_blank" rel="noreferrer">Feng shui background ↗</a>'
    } else if (tab === 'vastu') {
      const where = (q) => compass(mid, q, s.north)
      $('advice').innerHTML =
        '<h2>Vastu · room sectors</h2><p>One traditional approach places the TV in the south-east and heavy seating in the west or south-west. Try the South-east TV layout.</p><table><tr><th>Item</th><th>Sector</th><th>Target</th></tr>' +
        ['tv', ...sofas]
          .map(
            (k) =>
              '<tr><td>' +
              label(k) +
              '</td><td>' +
              (P(k).hide ? 'Hidden' : where(pos(P(k)))) +
              '</td><td>' +
              (k === 'tv' ? 'SE' : 'W / SW') +
              '</td></tr>',
          )
          .join('') +
        '</table><p>From this seat you face <b>' +
        where(add(mid, vec(p.a))) +
        '</b>. Sectors use room centre and object centres. Amber indicates SE and green indicates W and SW.</p><p>Set the north direction below to explore different orientations.</p><a href="https://www.architecturaldigest.in/content/vastu-tips-entrance-living-room-bedroom/" target="_blank" rel="noreferrer">Vastu reference ↗</a>'
    }
    updateFields()
  }

  function updateFields() {
    const o = P(s.selected),
      wall = s.selected === 'tv' && s.wall
    for (const [id, attr] of [
      ['mode', mode],
      ['tab', tab],
      ['size', s.size],
      ['seat', s.seat],
      ['wall', +s.wall],
    ])
      for (const b of all('[data-' + id + ']'))
        b.setAttribute('aria-pressed', String(b.dataset[id] === String(attr)))
    $('sofa').value = s.sofa
    $('object').value = s.selected
    $('which').value = s.side
    $('which').parentElement.hidden = !s.wall
    $('cabinet').hidden = s.wall
    $('consoleWidth').value = String(s.cabinet)
    $('setup').hidden = tab !== 'setup'
    $('guide').hidden = !['feng', 'vastu'].includes(tab)
    $('audio').hidden = tab !== 'sound'
    $('room').hidden = tab !== 'room'
    $('preset').value = s.preset
    $('compareLabel').textContent =
      mode === 'seat' && versus
        ? 'Hide ' + compareSize + '″ outline'
        : 'Compare with ' + compareSize + '″ from sofa'
    $('compareNow').setAttribute('aria-pressed', String(mode === 'seat' && versus))
    $('versus').textContent = compareSize + '″ outline'
    for (const opt of $('object').options)
      opt.hidden = speakers.includes(opt.value) && s.audio !== 'pair'
    document.body.dataset.view = mode
    $('northBox').hidden = tab !== 'vastu'
    $('pathBox').hidden = tab !== 'feng'
    $('guidePlan').hidden = mode === '2d'
    $('tools2')
      .querySelectorAll('button:not(#fit)')
      .forEach((b) => (b.hidden = mode === 'seat'))
    $('lines').hidden = mode === 'seat'
    $('lines').setAttribute('aria-pressed', String(showLines))
    $('spin').hidden = $('snap').hidden = mode === 'seat' || wall || o.hide
    $('snap').setAttribute('aria-pressed', String(snap))
    grip.setAttribute('aria-label', 'Rotate ' + label(s.selected) + ' · ' + angleLabel(o))
    $('look').hidden = $('versus').hidden = mode !== 'seat'
    $('versus').setAttribute('aria-pressed', String(versus))
    $('look').textContent = straight ? 'Look at TV' : 'Look straight'
    $('height2').min = s.wall ? Math.max(55, Math.ceil(spec().h * 50) + 2) : 32
    $('height2').max = s.wall ? Math.min(230, Math.floor((H - spec().h / 2 - 0.02) * 100)) : 86
    $('labelHeight').textContent = s.wall ? 'Screen centre' : 'Console height'
    for (const [id, v, suffix, out] of [
      ['eye', cm(s.eye), ' cm'],
      ['north', s.north, '°'],
      ['aisle', cm(s.aisle), ' cm'],
      ['height2', cm(s.wall ? s.height : s.base), ' cm', 'heightVal'],
      ['yaw', Math.round(norm(-o.a)) % 360, '°'],
    ]) {
      if (id !== 'yaw' || !yawEditing) $(id).value = v
      $(out || id + 'Val').textContent = v + suffix
    }
    for (const slider of all('input[type="range"]'))
      slider.style.setProperty(
        '--pct',
        (100 * (slider.value - slider.min)) / (slider.max - slider.min) + '%',
      )
    $('yawVal').textContent = angleLabel(o)
    $('yawVal').classList.toggle('aligned', aligned(o))
    $('yaw').setAttribute('aria-valuetext', angleLabel(o))
    $('hide2').hidden = s.selected === 'tv' || s.selected === s.sofa || speakers.includes(s.selected)
    $('hide2').textContent = o.hide ? 'Show' : 'Hide'
    $('rotation').hidden = $('turn').hidden = wall
    $('moves').hidden = !!o.hide
    $('xx').disabled = wall && ['left', 'right'].includes(s.side)
    $('zz').disabled = wall && !$('xx').disabled
    for (const [id, v] of [
      ['xx', o.x],
      ['zz', o.z],
    ])
      if (document.activeElement !== $(id)) $(id).value = cm(v)
    $('undo').disabled = !undo.length
    $('redo').disabled = !redo.length
    for (const b of all('[data-vis]')) {
      b.checked = !P(b.dataset.vis).hide
      b.disabled = s.sofa === b.dataset.vis
    }
  }
  function saveDraft() {
    write('draft', s)
    // A shared preset starts a study once. Refreshes after edits should restore the draft.
    if (storeOK && (query.has('layout') || query.has('size')) && location.protocol !== 'file:') {
      query.delete('layout')
      query.delete('size')
      window.history.replaceState(null, '', location.pathname + '?' + query + location.hash)
    }
  }
  function record(before) {
    if (encode(before) === encode(s)) return
    undo.push(before)
    if (undo.length > 75) undo.shift()
    redo = []
    saveDraft()
    updateFields()
  }
  function act(fn) {
    const old = clone(s)
    fn()
    sync()
    record(old)
  }
  function history(from, to) {
    if (!from.length) return
    to.push(clone(s))
    s = from.pop()
    sync()
    saveDraft()
  }
  $('versus').onclick = () => {
    versus = !versus
    updateFields()
    schedule()
  }
  $('look').onclick = () => {
    straight = !straight
    sideAngle = pitch = 0
    sync()
  }
  $('snap').onclick = () => {
    snap = !snap
    updateFields()
  }
  $('align').onclick = () => {
    act(() => rotate(snapWallAngle(P(s.selected).a, 45)))
    confirmTurn()
  }
  $('level').onclick = () =>
    act(() => {
      if (s.wall) s.height = s.eye
      else s.base = clamp(Math.round((s.eye - 0.065 - spec().h / 2) * 100) / 100, 0.32, 0.86)
    })
  for (const target of [30, 40])
    $('aim' + target).onclick = () =>
      act(() => {
        const q = local(
          tv(),
          s.offset,
          (s.wall ? 0.04 : 0.02) + (spec().w - 0.012) / (2 * Math.tan((target * rad) / 2)) - 0.09,
        )
        const o = P(s.sofa)
        s.selected = s.sofa
        o.a = norm(tv().a + 180)
        move(...q)
      })
  function setMode(name) {
    mode = name
    straight = false
    if (name === '2d' && tab !== 'sound') showLines = true
    resetWalk()
    controls.enabled = name === '3d'
    resize()
    sync()
  }
  $('object').replaceChildren(...keys.map((k) => new Option(label(k), k)))
  for (const k of other.filter((k) => !speakers.includes(k))) {
    const item = document.createElement('label'),
      box = document.createElement('input')
    box.type = 'checkbox'
    box.dataset.vis = k
    item.append(box, label(k))
    $('visibility').append(item)
  }
  for (const b of all('[data-vis]')) b.onchange = () => act(() => (P(b.dataset.vis).hide = !b.checked))
  for (const b of all('[data-mode]')) b.onclick = () => setMode(b.dataset.mode)
  function changeSize(n) {
    if (n === s.size) return
    compareSize = s.size
    act(() => (s.size = n))
  }
  for (const b of all('[data-size]')) b.onclick = () => changeSize(+b.dataset.size)
  $('allSizes').onchange = (e) => changeSize(+e.target.value)
  $('compareNow').onclick = () => {
    if (mode === 'seat' && versus) {
      versus = false
      sync()
    } else {
      versus = true
      setMode('seat')
    }
  }
  for (const b of all('[data-audio]'))
    b.onclick = () =>
      act(() => {
        s.audio = b.dataset.audio
        if (s.audio === 'pair') positionPair(s, W, D)
        if (mode === 'seat') setMode('3d')
      })
  $('soundPlan').onclick = () => setMode('2d')
  for (const [id, field] of [
    ['waves', 'waves'],
    ['reflections', 'reflect'],
  ])
    $(id).onchange = () => act(() => (s[field] = $(id).checked))
  for (const id of ['gap', 'forward']) {
    $(id).oninput = () => {
      editStart ??= clone(s)
      s[id] = +$(id).value / 100
      positionPair(s, W, D)
      sync()
    }
    $(id).onchange = () => {
      if (editStart) record(editStart)
      editStart = null
    }
  }
  for (const b of all('[data-wall]'))
    b.onclick = () =>
      act(() => {
        const will = b.dataset.wall === '1'
        s.selected = 'tv'
        if (will === s.wall) return
        s.wall = will
        if (s.wall) {
          const t = tv()
          s.side = Object.entries({ back: t.z, right: W - t.x, left: t.x, front: D - t.z }).sort(
            (a, b) => a[1] - b[1],
          )[0][0]
          align()
        } else {
          const t = tv()
          ;[t.x, t.z] = local(t, 0, 0.24)
        }
      })
  for (const b of all('[data-seat]'))
    b.onclick = () =>
      act(() => {
        s.seat = +b.dataset.seat
        resetWalk()
      })
  for (const b of all('[data-tab]'))
    b.onclick = () => {
      tab = b.dataset.tab
      $('scroll').scrollTop = 0
      if (['feng', 'vastu'].includes(tab)) setMode('2d')
      else if (tab === 'sound') {
        showLines = false
        if (s.audio === 'off') act(() => (s.audio = 'bar'))
        if (mode === 'seat') setMode('3d')
        else sync()
      } else sync()
    }
  $('guidePlan').onclick = () => setMode('2d')
  $('sofa').onchange = () =>
    act(() => {
      s.sofa = $('sofa').value
      P(s.sofa).hide = false
      s.selected = s.sofa
      resetWalk()
    })
  $('consoleWidth').onchange = () =>
    act(() => {
      s.cabinet = +$('consoleWidth').value
      s.selected = 'tv'
    })
  $('which').onchange = () =>
    act(() => {
      s.side = $('which').value
      s.selected = 'tv'
      align(true)
      if (mode === '3d') fit()
    })
  $('object').onchange = () => {
    s.selected = $('object').value
    sync()
  }
  $('hide2').onclick = () => act(() => (P(s.selected).hide = !P(s.selected).hide))
  $('preset').onchange = (e) => {
    if (!e.target.value) return
    act(() => {
      let before = s
      s = preset(e.target.value)
      for (const k of ['north', 'eye', 'aisle', 'size', 'base', 'height']) s[k] = before[k]
    })
    if (tab === 'sound') tab = 'setup'
    fit()
    sync()
    canvas.focus({ preventScroll: true })
  }
  $('reset').onclick = () => {
    tab = 'setup'
    act(() => (s = preset(s.preset)))
    fit()
  }
  function move(x, z) {
    const p = P(s.selected)
    p.x = x
    p.z = z
    if (s.selected !== 'tv' || !s.wall) constrain(p, W, D)
  }
  function rotate(degrees, free = false, origin) {
    if (s.selected === 'tv' && s.wall) return
    const o = P(s.selected)
    // Recompute from the grab position so turning by a wall cannot walk the
    // object further into the room on every intermediate angle.
    if (origin) {
      o.x = origin.x
      o.z = origin.z
    }
    o.a = norm(snap && !free ? snapWallAngle(degrees) : degrees)
    constrain(o, W, D)
  }
  for (const [id, d] of [
    ['spin', -15],
    ['quarter', -90],
    ['cw', -15],
    ['ccw', 15],
  ]) {
    $(id).onclick = (e) => {
      act(() => rotate(P(s.selected).a + d, e.shiftKey))
      confirmTurn()
    }
  }
  for (const id of ['xx', 'zz']) {
    $(id).onchange = () => {
      if ($(id).value !== '') act(() => move(+$('xx').value / 100, +$('zz').value / 100))
      $(id).blur()
      updateFields()
    }
    $(id).onblur = updateFields
  }
  // Keep the raw slider position until release, including near the 360° seam.
  // Single-degree arrow keys are always precise, even inside the snap window.
  window.addEventListener('keydown', (e) => {
    shiftHeld = e.shiftKey
  })
  window.addEventListener('keyup', (e) => {
    shiftHeld = e.shiftKey
    keyboardYaw = false
  })
  window.addEventListener('blur', () => {
    shiftHeld = keyboardYaw = false
  })
  $('yaw').onkeydown = (e) => {
    keyboardYaw = e.key.startsWith('Arrow')
  }
  $('yaw').onpointerdown = (e) => {
    shiftHeld = e.shiftKey
    keyboardYaw = false
  }
  $('yaw').oninput = (e) => {
    editStart ??= clone(s)
    yawEditing = true
    rotate(-Number(e.target.value), shiftHeld || keyboardYaw, editStart.points[s.selected])
    sync()
  }
  $('yaw').onchange = () => {
    yawEditing = false
    if (editStart) record(editStart)
    editStart = null
    updateFields()
    confirmTurn()
  }
  for (const [id, fn] of Object.entries({
    eye: (n) => (s.eye = n / 100),
    north: (n) => (s.north = n),
    aisle: (n) => (s.aisle = n / 100),
    height2: (n) => (s[s.wall ? 'height' : 'base'] = n / 100),
  })) {
    $(id).oninput = () => {
      editStart ??= clone(s)
      fn(+$(id).value)
      sync()
    }
    $(id).onchange = () => {
      if (editStart) record(editStart)
      editStart = null
    }
  }
  $('undo').onclick = () => history(undo, redo)
  $('redo').onclick = () => history(redo, undo)
  $('lines').onclick = () => {
    showLines = !showLines
    updateFields()
    schedule()
  }
  $('fit').onclick = fit
  function zoom(f) {
    if (mode === '2d') planScale = clamp(planScale * f, 0.72, 2.8)
    else orbit.zoom = clamp(orbit.zoom * f, 0.65, 5)
    resize()
  }
  $('plus').onclick = () => zoom(1.15)
  $('minus').onclick = () => zoom(1 / 1.15)
  canvas.addEventListener(
    'wheel',
    (e) => {
      if (mode === '2d') {
        e.preventDefault()
        zoom(Math.exp(-e.deltaY * 0.0015))
      }
    },
    { passive: false },
  )
  window.onkeydown = (e) => {
    if ($('layouts').open || ['INPUT', 'SELECT'].includes(e.target.tagName)) return
    if (drag?.turn) {
      if (e.key === 'Escape') grip.releasePointerCapture(drag.id)
      return
    }
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault()
      $(e.shiftKey ? 'redo' : 'undo').click()
      return
    }
    if (mode !== '2d' && e.key === 'Home') {
      e.preventDefault()
      fit()
      return
    }
    const shift = e.shiftKey ? 0.1 : 0.01
    const q = {
      ArrowLeft: [-shift, 0],
      ArrowRight: [shift, 0],
      ArrowUp: [0, -shift],
      ArrowDown: [0, shift],
    }[e.key]
    if (q) {
      e.preventDefault()
      const p = P(s.selected)
      act(() => move(p.x + q[0], p.z + q[1]))
    }
  }
  const plane = new T.Plane(new T.Vector3(0, 1, 0), 0)
  function intersect(e, y = 0) {
    plane.constant = -y
    let rect = canvas.getBoundingClientRect()
    ray.setFromCamera(
      new T.Vector2(
        ((e.clientX - rect.left) * 2) / width - 1,
        1 - ((e.clientY - rect.top) * 2) / height,
      ),
      cam,
    )
    return ray.ray.intersectPlane(plane, new T.Vector3())
  }
  const turnPlane = (o) => (mode === '2d' ? 0 : o.y + o.h / 2)
  function bearing(e, o) {
    const hit = intersect(e, turnPlane(o))
    if (!hit || Math.hypot(hit.x - o.x, hit.z - o.z) < 0.025) return null
    return Math.atan2(hit.x - o.x, hit.z - o.z) * deg
  }
  grip.onpointerdown = (e) => {
    if (drag || e.button !== 0) return
    const start = bearing(e, P(s.selected))
    if (start === null) return
    stopMovement()
    drag = { id: e.pointerId, turn: true, before: clone(s), x: e.clientX, y: e.clientY, start }
    controls.enabled = false
    grip.setPointerCapture(e.pointerId)
    schedule()
  }
  grip.onpointermove = (e) => {
    if (!drag?.turn || drag.id !== e.pointerId) return
    if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 4) return
    const origin = drag.before.points[drag.before.selected],
      now = bearing(e, origin)
    if (now === null) return
    drag.moved = true
    rotate(origin.a + now - drag.start, e.shiftKey, origin)
    sync()
  }
  grip.onpointerup =
    grip.onpointercancel =
    grip.onlostpointercapture =
      (e) => {
        if (!drag?.turn || drag.id !== e.pointerId) return
        const { before, moved } = drag
        drag = null
        controls.enabled = mode === '3d'
        if (e.type !== 'pointerup') {
          s = before
          sync()
          return
        }
        if (!moved) rotate(P(s.selected).a - 90, e.shiftKey)
        sync()
        record(before)
        confirmTurn()
      }
  grip.onclick = (e) => {
    if (e.detail === 0) $('quarter').click()
  }
  canvas.addEventListener(
    'pointerdown',
    (e) => {
      if (drag || e.button !== 0) return
      canvas.focus({ preventScroll: true })
      const q = intersect(e)
      if (mode === 'seat') drag = { sideAngle, pitch }
      else {
        if (!q) return
        let hits = ray.intersectObjects(
          [
            ...other.filter((k) => !P(k).hide && objects[k].visible).map((k) => objects[k]),
            ...Object.values(sets).filter((o) => o.visible),
          ],
          true,
        )
        let k
        for (const hit of hits) {
          let obj = hit.object
          while (obj && !obj.userData.move) obj = obj.parent
          if (obj) {
            k = obj.userData.move
            break
          }
        }
        if (mode === '2d' && distance([q.x, q.z], tv()) < 0.085) k = 'tv'
        if (!k) {
          if (mode !== '2d') return
          drag = { pan: [...pan] }
        } else {
          s.selected = k
          const o = P(k)
          drag = { before: clone(s), offset: [o.x - q.x, o.z - q.z] }
          sync()
        }
      }
      drag.id = e.pointerId
      drag.x = e.clientX
      drag.y = e.clientY
      controls.enabled = false
      canvas.setPointerCapture(e.pointerId)
      canvas.style.cursor = 'grabbing'
      e.stopImmediatePropagation()
    },
    true,
  )
  canvas.onpointermove = (e) => {
    if (!drag || drag.id !== e.pointerId) return
    const dx = e.clientX - drag.x,
      dy = e.clientY - drag.y
    if (drag.pan) {
      const step = (top.top - top.bottom) / height
      pan = [
        clamp(drag.pan[0] - dx * step, -W / 2, W / 2),
        clamp(drag.pan[1] - dy * step, -D / 2, D / 2),
      ]
      resize()
    } else if (mode === 'seat') {
      sideAngle = drag.sideAngle + dx * 0.004
      pitch = clamp(drag.pitch + dy * 0.004, -1.25, 1.25)
      schedule()
    } else if (Math.hypot(dx, dy) > 2) {
      const q = intersect(e)
      if (q) {
        move(round(q.x + drag.offset[0]), round(q.z + drag.offset[1]))
        sync()
      }
    }
  }
  function release(e) {
    if (!drag || drag.id !== e.pointerId) return
    if (drag.before) record(drag.before)
    drag = null
    canvas.style.cursor = 'grab'
    controls.enabled = mode === '3d'
  }
  canvas.onpointerup = canvas.onpointercancel = canvas.onlostpointercapture = release
  function download(name, data) {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }))
    a.download = name
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 10000)
  }
  function slots() {
    $('storage').textContent = storeOK
      ? 'Your current layout autosaves in this browser. Save alternatives below.'
      : 'Browser storage unavailable. Use Save file to keep a copy.'
    $('slots').innerHTML = ''
    for (const k of ['A', 'B', 'C']) {
      const v = read(k),
        row = document.createElement('div')
      row.className = 'slot'
      const desc = document.createElement('span')
      desc.textContent =
        k +
        '  ·  ' +
        (v
          ? v.size +
            '″ ' +
            (v.wall ? 'wall' : 'console') +
            ' · ' +
            meter(sight(v, v.points[v.sofa], v.points.tv, kit.specs[v.size]).dist)
          : 'Empty')
      row.appendChild(desc)
      for (const kind of ['Save', 'Load']) {
        const b = document.createElement('button')
        b.textContent = kind === 'Save' && v ? 'Replace' : kind
        b.disabled = kind === 'Save' ? !storeOK : !v
        b.onclick = () => {
          if (kind === 'Save') {
            write(k, s)
            slots()
          } else {
            act(() => (s = validate(v)))
            $('layouts').close()
            fit()
          }
        }
        row.appendChild(b)
      }
      $('slots').appendChild(row)
    }
  }
  $('save').onclick = () => {
    slots()
    $('layouts').showModal()
  }
  $('close2').onclick = () => $('layouts').close()
  $('download2').onclick = () =>
    download('TV-Room-' + s.size + '.json', { studio: 1, room: demo ? 'showcase' : room.id, layout: s })
  $('load2').onclick = () => $('upload2').click()
  $('upload2').onchange = async (e) => {
    const file = e.target.files[0]
    if (!file) return
    e.target.value = ''
    try {
      if (file.size > 1000000) throw Error()
      const data = JSON.parse(await file.text())
      if (data.room !== (demo ? 'showcase' : room.id)) throw Error()
      const next = validate(data.layout)
      act(() => (s = next))
      $('layouts').close()
      fit()
    } catch {
      $('storage').textContent = 'Choose a layout made with Save file. The file must match this room.'
    }
  }
  new ResizeObserver(resize).observe(area)
  const initial = query.get('view')
  if (demo && ['feng', 'vastu'].includes(initial)) {
    tab = initial
    mode = '2d'
  }
  if (initial === 'plan') mode = '2d'
  if (initial === 'seat') mode = 'seat'
  if (initial === 'sound') {
    tab = 'sound'
    s.audio = 'pair'
    positionPair(s, W, D)
  }
  if (initial === 'compare') {
    mode = 'seat'
    versus = true
  }
  controls.enabled = mode === '3d'
  fit()
  sync()
  render()
  $('loading').hidden = true
  canvas.dataset.ready = 'true'
}
start().catch((error) => {
  console.error(error)
  $('loading').textContent = 'The 3D room could not start. Enable WebGL 2 and reload.'
})
