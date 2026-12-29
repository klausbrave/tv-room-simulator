import * as T from 'three'
import { units } from './units.js'
import { bindUnitControls, lengthSlider, readSlider } from './unit-controls.js'
import { finishesForRoom } from './surfaces.js'
import { installGlass } from './glass-blocks.js'
import { bindSun } from './sun-panel.js'
import { bindPlan } from './plan-panel.js'
import { bindOptions } from './options-panel.js'
import { blockedDoors } from './layout-options.js'
import { bindSound } from './acoustic-panel.js'
import { normalise as finishes } from './acoustics.js'
import { sunRoom } from './sun-room.js'
import { photographic } from './ambient.js'
import { roomRadiance } from './radiance.js'
import { readLighting, readLightStudy, standardBrightness } from './lighting.js'
import { lookingGlass } from './looking-glass.js'
import { dressSeating } from './upholstery.js'
import { dressFloor } from './floorcraft.js'
import { dressGarden } from './garden.js'
import { installKitchenDoors } from './kitchen-doors.js'
import { doorPlan, planLeaf, readDoors, toggleDoor } from './door-pair.js'
import { roomDetails } from './still-life.js'
import { dressTablecloth } from './tablecloth.js'
import { dressConsole } from './console.js'
import { cameraBearing, coveringsFor, daylightOpenings } from './window-light.js'
import { bearingText } from './solar.js'
import { bindMovement, turnHead, walkDelta, walkObstacles, walkStep } from './navigation.js'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import '@fontsource-variable/manrope/wght.css'
import {
  createIcons,
  Ruler,
  ChevronDown,
  Move,
  MoveHorizontal,
  MoveVertical,
  RotateCw,
  Check,
  Box,
  Scan,
  Sofa,
  Footprints,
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
import { loadRoom, room, demo, pieces, sofas as originalSeats, dims, solids } from './room.js'
import { Users } from 'lucide'
import {
  furniture,
  placeFurniture,
  setEye,
  removeFurniture,
  seatIds,
  useSeat,
  occupant,
  restoreSeating,
  seatCount,
  seatOffset,
} from './seats.js'
import { seatModel, sizeModel, viewerModels } from './seat-models.js'
import { bindSeating } from './seating-panel.js'
import './seating.css'
import { sizes, panel } from './geometry.js'
import { soundScene, registerSpeakers, speakers, positionPair } from './sound.js'
import { sceneTaps, slideDistance, heightChange, wallDirection } from './gestures.js'
import { placementTools } from './placement.js'
import {
  aimAtSeat,
  mountBearing,
  mountShape,
  wallPose,
  readAim,
  swivelLimit,
  tiltLimit,
} from './mount.js'
import { pointerNDC, startLook, dragLook } from './pointer.mjs'
import { groupLayout, groupExamples, fitAtAngle } from './sightlines.js'
import { device, byModel, resizeTV } from './models.js'
import {
  roll,
  travel as standTravel,
  switchFloor,
  floorSize,
  cartHeight,
  centreFor,
  cartWarning,
  cartLink,
  supportCode,
  heightKey,
  cartSpec,
} from './rolling.js'
import { rollingModel } from './cart-model.js'
import { gathering, gatherings, hostLayout } from './gatherings.js'
import { bindComparison } from './comparison.js'
import { bindTape } from './tape-panel.js'
import { artIds, artSettings, setAside } from './wall-art.js'
import { viewingPanel, drawViews } from './sight-panel.js'
import { player } from './player.js'
createIcons({
  icons: {
    Ruler,
    ChevronDown,
    Move,
    MoveHorizontal,
    MoveVertical,
    RotateCw,
    Check,
    Users,
    Box,
    Scan,
    Sofa,
    Footprints,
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
  screenFrame,
  compass,
  paths,
  snapWallAngle,
} from './study.mjs'
const kit = { specs: Object.fromEntries(sizes.map((n) => [n, panel(n)])) }

const $ = (id) => document.getElementById(id),
  all = (q) => [...document.querySelectorAll(q)]
const V = (p, h) => new T.Vector3(p[0], h, p[1]),
  round = (x) => Math.round(x * 10000) / 10000
const distanceText = (n) => units.distance(n),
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
  ...readLighting(),
  size: 65,
  preset: 'lounge',
  audio: 'off',
  finishes: finishes(),
  waves: true,
  reflect: true,
  gap: 2.06,
  forward: 0.12,
  wall: false,
  cart: false,
  cartHeight: cartSpec.centre,
  swivel: 0,
  tvTilt: 0,
  side: 'left',
  height: 1.06,
  base: 0.54,
  cabinet: 1.6,
  sofa: originalSeats[0],
  people: [],
  freeEye: 1.06,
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
import { position, frameSpot, hasView, daylight, planPosition, planViews } from './walkthrough.js'
import './walkthrough.css'
export async function start() {
  let browse
  const query = new URLSearchParams(location.search)
  const privateRoom =
    demo &&
    (document.querySelector('meta[name=collection]')?.content === 'local' ||
      (import.meta.env.DEV && query.has('local')))
  let tour = '',
    previousMode = '3d',
    showTV = false
  const { W, D, H, openings } = dims,
    mid = [W / 2, D / 2]
  const [wallStart, wallEnd] = solids.front
  const wallWidth = wallEnd - wallStart,
    wallMid = (wallStart + wallEnd) / 2
  const { model, ceiling, sets, objects } = await loadRoom()
  const spec = () => device(s, kit.specs),
    screenKey = () => (s.wall || s.cart ? 'wall' : 'pedestal')
  function optionSpec(n) {
    const alternate = { model: s.model }
    resizeTV(alternate, n)
    return device(alternate, kit.specs)
  }
  const orig = clone(defaults)
  orig.points.tv = { x: 0.27, z: 1.77, a: 90, w: 1.6, h: 1, d: 0.42, y: 0, ...room.tv }
  for (const { id, label, w, h, d, x, y, z, a, hide = false } of pieces) {
    orig.points[id] = { x, y, z, w, h, d, a, hide, seating: originalSeats.includes(id) }
    if (originalSeats.includes(id)) {
      orig.points[id].editable = true
      orig.points[id].cushion = id === 'emerald' ? 0.42 : id === 'coral' ? 0.48 : 0.45
      orig.points[id].places = w < 1.15 ? 1 : 3
    }
    if (!demo || !names[id]) names[id] = label
  }
  if (privateRoom) {
    orig.points.mat.z = 0.93
    orig.points.medallion.z = 2.37
  }
  registerSpeakers(model, objects, orig.points)
  if (demo) {
    const group = document.createElement('optgroup')
    group.label = 'One TV position · different occasions'
    for (const [id, { title }] of Object.entries(gatherings)) group.append(new Option(title, id))
    $('preset').options[0].after(group)
  } else {
    $('preset').innerHTML = '<option value="lounge">My room</option>'
    $('traditions').hidden = true
    for (const op of $('which').options)
      op.textContent = op.value.charAt(0).toUpperCase() + op.value.slice(1) + ' wall'
  }
  let sofas = [...originalSeats],
    actors = [],
    inspection = false
  $('allSizes').replaceChildren(...sizes.map((n) => new Option('All sizes · ' + n + '″', n)))
  let keys = Object.keys(orig.points),
    other = keys.filter((k) => k !== 'tv')
  const P = (id) => s.points[id],
    tv = () => P('tv')
  function preset(name) {
    const a = clone(orig),
      p = a.points
    if (!demo) return a
    a.preset = name
    a.kitchenDoors = 'closed'
    Object.assign(a, artSettings(a))
    if (gathering(name)) return hostLayout(a, name, dims)
    const move = (id, x, z, yaw) => Object.assign(p[id], { x, z, a: yaw, hide: false })
    const hide = (...ids) => ids.forEach((id) => (p[id].hide = true))
    if (Object.hasOwn(groupExamples, name)) return groupLayout(a, 8, name)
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
      hide(
        'desk',
        'chest',
        'ottoman',
        'cushions',
        'pine-table',
        'marble',
        'cantilever',
        'corner-books',
      )
      move('tv', 1.39, 3.68, 178)
      move('emerald', 1.55, 0.47, 0)
      move('coral', 0.54, 1.82, 90)
    } else if (name === 'feng') {
      hide(
        'desk',
        'chest',
        'ottoman',
        'cushions',
        'pine-table',
        'marble',
        'cantilever',
        'corner-books',
      )
      move('tv', 2.46, 3.01, 212)
      move('emerald', 1.18, 0.42, 0)
      move('coral', 0.48, 1.92, 90)
      a.seat = -1
    } else {
      hide('desk', 'chest', 'pine-table', 'cushions', 'ottoman', 'corner-books')
      move('emerald', 2.94, 1.79, 270)
      move('coral', 1.39, 0.49, 0)
      if (acrossRoom(name)) move('runner', 1.55, 2.01, 0)
    }
    if (name === 'night') {
      placeFurniture(a, 'leaf', W, D)
      a.people = [
        { profile: 'mum', height: 165, sofa: 'emerald', seat: 1 },
        { profile: 'dad', height: 180, sofa: 'emerald', seat: -1 },
      ]
      a.seat = 1
    }
    return a
  }
  function validate(v) {
    if (
      !v ||
      !sizes.includes(v.size) ||
      typeof v.wall !== 'boolean' ||
      !['left', 'back', 'front', 'right'].includes(v.side)
    )
      throw Error('Invalid layout')
    const a = Object.assign(clone(orig), readLighting(v))
    restoreSeating(a, v, originalSeats, W, D)
    for (const k of ['size', 'wall', 'side', 'sofa', 'selected']) a[k] = v[k]
    if (v.wall) Object.assign(a, readAim(v))
    a.cart = !v.wall && v.cart === true
    a.cartHeight = cartHeight(v.cartHeight)
    if (byModel(v.model)?.diagonal === a.size) a.model = v.model
    if ([...$('preset').options].some((o) => o.value === v.preset)) a.preset = v.preset
    if (demo) {
      Object.assign(a, artSettings({ ...v, preset: a.preset }))
      a.kitchenDoors = readDoors(v.kitchenDoors)
    }
    if (['pair', 'bar'].includes(v.audio)) a.audio = v.audio
    a.finishes = finishes(v.finishes ?? {}, W * D)
    if (Array.isArray(v.coverings)) a.coverings = coveringsFor(dims, v.coverings)
    a.reflect = v.reflect !== false
    a.waves = v.waves !== false
    if (Number.isFinite(v.forward)) a.forward = clamp(v.forward, 0, 2)
    if (Number.isFinite(v.gap)) a.gap = clamp(v.gap, 0.5, 3.9)
    if ([1.3, 1.6, 1.8, 1.9, 2.2].includes(v.cabinet)) a.cabinet = v.cabinet
    for (const [k, l, h] of [
      ['height', 0.55, 2.3],
      ['base', 0.32, 0.86],
      ['seat', -1, 1],
      ['north', 0, 359],
      ['eye', 0.7, 1.65],
      ['aisle', 0.45, 0.8],
    ]) {
      if (!Number.isFinite(v[k])) throw Error('Invalid measurement')
      a[k] = clamp(v[k], l, h)
    }
    for (const k of Object.keys(a.points)) {
      const o = v.points[k],
        p = a.points[k]
      if (![o.x, o.z, o.a].every(Number.isFinite)) throw Error('Invalid placement')
      Object.assign(p, { x: o.x, z: o.z, a: norm(o.a), hide: k !== 'tv' && !!o.hide })
      if (p.editable && o.editable) {
        for (const [field, min, max] of [
          ['w', 0.5, Math.min(3.5, W, D)],
          ['d', 0.45, 1.6],
          ['h', 0.65, 1.65],
          ['cushion', 0.3, Math.min(0.65, (o.h || 0.85) - 0.2)],
        ])
          if (Number.isFinite(o[field])) p[field] = clamp(o[field], min, max)
      }
      if (k !== 'tv') constrain(p, W, D)
    }
    a.points[a.sofa].hide = false
    a.people = a.people.filter((person) => !a.points[person.sofa].hide)
    return a
  }
  let s = preset('lounge')
  if (room.id === 'my-room' && Number.isFinite(read('north')))
    s.north = clamp(read('north'), 0, 359)
  try {
    if (read('draft')) s = validate(read('draft'))
  } catch {}
  if ([...$('preset').options].some((o) => o.value === query.get('layout')))
    s = preset(query.get('layout'))
  if (sizes.includes(+query.get('size'))) {
    resizeTV(s, +query.get('size'))
  }
  if (demo && query.has('doors')) s.kitchenDoors = readDoors(query.get('doors'))
  const cartStudy = cartLink(s, query, spec(), W, D)
  const studyLight = readLightStudy(query)
  if (studyLight) {
    s.roomLights = studyLight.roomLights ?? s.roomLights
    s.tvBrightness = studyLight.tvBrightness ?? s.tvBrightness
    if (studyLight.open !== undefined) {
      s.coverings = coveringsFor(dims, s.coverings, privateRoom)
      for (const c of s.coverings) if (c) c.open = studyLight.open
    }
  }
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
    lightingView = false,
    sideAngle = 0,
    pitch = 0,
    planScale = 1
  let pan = [0, 0],
    viewData
  const canvas = $('stageGL'),
    area = $('space')
  let snap = true,
    yawEditing = false,
    shiftHeld = false,
    keyboardYaw = false
  function confirmTurn() {
    if (!inside() && !inspection && !placement.active) placement.select(s.selected)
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
    seat = new T.PerspectiveCamera(55, 1, 0.015, 42)
  const controls = new OrbitControls(orbit, canvas)
  seat.rotation.order = 'YXZ'
  const inside = () => mode === 'seat' || mode === 'walk'
  let northReference = false,
    walkReturn = '3d',
    barriers = []
  const taps = sceneTaps()
  const placement = placementTools({
    limits() {
      const [start, finish] = solids[s.side]
      const [min, max] = heightLimits()
      const value = ['left', 'right'].includes(s.side) ? tv().z : tv().x
      const { width, toFace } = mountShape(s, spec())
      return {
        toFace,
        incidence: metrics.incidence,
        room: finish - start - width,
        near: value - start - width / 2,
        far: finish - value - width / 2,
        low: s.height <= min / 100 + 1e-7,
        high: s.height >= max / 100 - 1e-7,
      }
    },
    refresh() {
      placement.update(s, label(s.selected), !inspection && !inside())
      movementHint()
      schedule()
    },
    done() {
      placement.select(null)
      canvas.focus({ preventScroll: true })
    },
    inspect,
    books: demo ? () => $('books').click() : null,
    start: startEdit,
    move: dragEdit,
    end: endEdit,
    turn: (by, free) => act(() => rotate(P(s.selected).a + by, free)),
    step: nudge,
    aim: adjustAim,
  })
  const fittedEye = new T.Vector3()
  function travel(step) {
    walkStep(seat.position, step, dims, barriers)
    schedule()
  }
  const stopMovement = bindMovement(
    (start) => {
      if (mode === '2d' || (drag && !drag.look && !drag.walk)) return null
      if (start && mode !== 'walk') setMode('walk')
      return mode === 'walk' ? seat : null
    },
    travel,
    $('walkPad'),
  )

  // The two TV-first arrangements move the green sofa across the room.
  // Compose the entrance view from the passage behind its free end.
  function acrossRoom(name = s.preset) {
    return demo && (name === 'lounge' || name === 'night')
  }
  function walkStart() {
    if (tour) {
      if (!demo) {
        if (tour === 'television') return placeAtSeat()
        return planPosition(
          seat,
          tour,
          dims,
          walkObstacles(s, spec(), showTV),
          tv(),
          V(metrics.eye, s.eye),
        )
      }
      position(seat, tour, acrossRoom())
      if (tour === 'television') {
        if (
          s.preset === 'original' &&
          Math.abs(tv().x - 1.55) < 0.05 &&
          Math.abs(tv().z - 3.91) < 0.05 &&
          tv().a === 180
        )
          return
        placeAtSeat()
      }
      if (showTV && tour === 'interior') {
        const face = screenFrame(s)
        const delta = seat.position.clone().sub(new T.Vector3(...face.origin))
        const n = new T.Vector3(...face.normal)
        if (delta.dot(n) < 0.12 && delta.length() < 1.7) position(seat, 'hearth')
      }
      return
    }
    if (walkReturn === 'seat') return placeAtSeat()
    // Start facing the set. If the overview has been framed by hand,
    // keep its heading and focal point as we step through the cutaway.
    const p = seat.position
    if (
      (orbit.position.distanceToSquared(fittedEye) < 1e-6 && Math.abs(orbit.zoom - 1) < 0.01) ||
      walkReturn === '2d'
    ) {
      p.copy(V(metrics.eye, Math.min(H - 0.25, 1.46)))
      seat.lookAt(V(metrics.target, s.centre))
    } else {
      const focus = controls.target
        .clone()
        .clamp(new T.Vector3(0.2, 0.2, 0.2), new T.Vector3(W - 0.2, H - 0.2, D - 0.2))
      const back = orbit.position.clone().sub(controls.target).setY(0).normalize()
      const space = (d, x, w) =>
        Math.abs(d) < 1e-5 ? Infinity : ((d > 0 ? w - 0.38 : 0.38) - x) / d
      const range = Math.min(
        space(back.x, focus.x, W),
        space(back.z, focus.z, D),
        2.7 / Math.sqrt(orbit.zoom),
      )
      p.copy(focus).addScaledVector(back, Math.max(0.45, range))
      p.set(clamp(p.x, 0.2, W - 0.2), Math.min(1.48, H - 0.25), clamp(p.z, 0.2, D - 0.2))
      seat.lookAt(focus)
    }
  }
  function movementHint() {
    const locked = document.pointerLockElement === canvas
    $('enterTour').hidden = mode !== 'walk' || locked || !!tour
    $('mouseLook').hidden =
      mode !== 'walk' ||
      !canvas.requestPointerLock ||
      locked ||
      matchMedia('(pointer: coarse)').matches
    if (tour) {
      const touch = matchMedia('(pointer: coarse)').matches
      $('hint2').textContent = tour === 'doors'
        ? (touch ? 'Tap' : 'Click') + ' either door to swing it · Drag to look around'
        : touch
          ? 'Drag to look · Hold the arrows to walk'
          : 'Drag to look  ·  WASD to walk  ·  Q down  ·  E up  ·  Shift faster  ·  Esc to exit'
      return
    }
    if (mode === 'walk') {
      $('fit').textContent =
        walkReturn === 'seat'
          ? 'Back to seat'
          : walkReturn === '2d'
            ? 'Back to plan'
            : 'Back to room'
      $('hint2').textContent = matchMedia('(pointer: coarse)').matches
        ? 'Drag to look · Hold the arrows to walk'
        : (locked ? 'Esc to release mouse' : 'Drag to look') +
          '  ·  WASD to walk  ·  Q down  ·  E up  ·  Shift faster'
      return
    }
    if (inspection) {
      $('fit').textContent = 'Fit'
      $('hint2').textContent = 'Drag to orbit  ·  Scroll to zoom  ·  Esc to return'
      return
    }
    $('fit').textContent = 'Fit'
    $('hint2').textContent =
      mode === 'seat'
        ? 'Drag to look · WASD to walk'
        : placement.active
          ? 'Drag the room to ' +
            (mode === '2d' ? 'pan' : 'orbit') +
            ' · Select empty space to finish'
          : mode === '2d'
            ? tab === 'study'
              ? 'Select a seat or TV · Drag to pan'
              : 'Drag to pan · Select an item to edit'
            : 'Drag to orbit · Select an item to edit · WASD to walk'
  }
  function resetWalk() {
    northReference = false
    lightingView = false
    stopMovement()
    sideAngle = pitch = 0
    if (mode === 'walk' && metrics) walkStart()
    movementHint()
  }
  $('mouseLook').onclick = async () => {
    canvas.focus({ preventScroll: true })
    try {
      await canvas.requestPointerLock()
    } catch {
      movementHint()
    }
  }
  document.addEventListener('pointerlockchange', () => {
    stopMovement()
    movementHint()
  })
  document.addEventListener('mousemove', (e) => {
    if (document.pointerLockElement !== canvas || mode !== 'walk') return
    turnHead(seat, e.movementX, e.movementY, canvas.clientHeight)
    schedule()
  })
  controls.rotateSpeed = 0.52
  controls.screenSpacePanning = true
  canvas.addEventListener('contextmenu', (e) => e.preventDefault())
  controls.maxPolarAngle = Math.PI * 0.483
  controls.minZoom = 0.65
  controls.maxZoom = 45
  controls.zoomToCursor = true
  controls.addEventListener('change', schedule)
  const syncCart = rollingModel(sets)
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
  // The shadow atlas is in light space. Zoom, film playback and camera-only
  // moves can reuse it while the sun, blockers and cutaway stay the same.
  sun.shadow.autoUpdate = false
  let lastShadowView, lastShadowFrame
  const fill = new T.HemisphereLight(0xfffcf5, 0xf2e6d5, 1.52)
  scene.add(sun, sun.target, fill)

  // The photo model bakes contact shadows into fixed positions. Supply a clean
  // carpet and plain plaster here so shadows follow the moved furniture instead.
  const c = document.createElement('canvas')
  c.width = c.height = 512
  const ctx = c.getContext('2d'),
    pixels = ctx.createImageData(512, 512)
  let carpetSeed = 142043
  const fleck = () =>
    (carpetSeed = (Math.imul(carpetSeed, 1664525) + 1013904223) >>> 0) / 4294967296
  for (let i = 0; i < pixels.data.length; i += 4) {
    const x = (i / 4) % 512,
      z = Math.floor(i / 2048)
    const t =
      (fleck() + fleck() - 1) * 96 +
      4 * Math.sin(x * 0.23 + Math.sin(z * 0.035)) * Math.sin(z * 0.19) +
      5 * Math.sin(x * 0.085) * Math.sin(z * 0.027)
    pixels.data.set(
      privateRoom ? [162 + t, 148 + t, 136 + t, 255] : [170 + t, 154 + t, 139 + t, 255],
      i,
    )
  }
  ctx.putImageData(pixels, 0, 0)
  const carpet = new T.CanvasTexture(c)
  carpet.wrapS = carpet.wrapT = T.RepeatWrapping
  carpet.repeat.set(5, 5)
  carpet.colorSpace = T.SRGBColorSpace
  scene.traverse((o) => {
    if (!o.isMesh) return
    let m = o.material
    if (m.name === 'Warm grey loop pile') {
      m.map = carpet
      if (privateRoom) {
        m.bumpMap = carpet
        m.bumpScale = 0.0025
      }
    }
    if (m.name.includes('• ivory plaster')) {
      m.map = null
      m.color.set('#ece6d9')
    }
    if (m.name === 'OLED landscape') {
      // The imported panel cleared the bezel by less than 0.1 mm. Give it
      // real separation and a small depth bias even on 16-bit depth buffers.
      o.position.z += 0.002
      o.material = new T.MeshBasicMaterial({
        name: m.name,
        map: m.map,
        toneMapped: false,
        polygonOffset: true,
        polygonOffsetUnits: -2,
        polygonOffsetFactor: -0.5,
      })
      o.castShadow = o.receiveShadow = false
      return
    }
    o.castShadow =
      !m.transparent && !/plaster|skirting|edging|glass|sill|frame reveal|joinery/i.test(m.name)
    o.receiveShadow = !m.transparent
    if (m.map) m.map.anisotropy = 4
  })
  for (const [id, obj] of Object.entries(objects))
    if (id.startsWith('wall-')) obj.traverse((o) => (o.castShadow = false))
  ceiling.traverse((o) => (o.castShadow = false))
  const outside = daylight(scene)
  outside.children[0].position.set(W / 2, 1.15, D / 2)
  let interiorGlass
  if (privateRoom) {
    const { installInterior } = await import('./interior.js')
    interiorGlass = await installInterior(objects, model, dims)
  }
  const doors = demo && installKitchenDoors(objects, model, dims, interiorGlass)
  let wasMovingDoors = false
  const quietMotion = matchMedia('(prefers-reduced-motion: reduce)')
  if (doors) {
    $('kitchenPanel').hidden = false
    $('kitchenDoors').onchange = () => act(() => (s.kitchenDoors = $('kitchenDoors').value))
    $('seeDoors').onclick = () => visit('doors')
    $('tourDoors').onclick = () => act(() => {
      s.kitchenDoors = s.kitchenDoors === 'closed' ? 'both' : 'closed'
    })
  }
  function tapDoor(key) {
    act(() => (s.kitchenDoors = toggleDoor(s.kitchenDoors, key)))
  }
  const syncGlass = installGlass(objects, model, dims, renderer, scene, outside, carpet)
  const drawSun = sunRoom({ scene, sun, fill, objects, dims })
  const syncSurfaces = finishesForRoom(scene, objects, dims, schedule, outside)
  dressSeating({ objects })
  dressTablecloth(objects)
  const syncFloor = dressFloor({ scene, objects, dims, sets })
  const syncConsole = dressConsole({ sets })
  const reflect = lookingGlass({ scene, renderer, objects, sets, schedule, sun })
  const look = { bounce: true, styled: true, picture: true, quality: 'balanced' }
  const dress = roomDetails({ objects, dims, ceiling, demo, look })
  const pictures = new Map()
  if (demo) {
    $('artPanel').hidden = false
    for (const id of artIds) {
      // The public and private scenes use different parents and scales.
      // Move the whole glazed frame by the desired distance in world space.
      const obj = objects[id]
      if (!obj) continue
      obj.updateWorldMatrix(true, true)
      const box = new T.Box3().setFromObject(obj, true)
      const centre = box.getCenter(new T.Vector3()), size = box.getSize(new T.Vector3())
      const side = obj.userData.side, lateral = side === 'left' || side === 'right'
      const up = obj.parent.worldToLocal(new T.Vector3(0, 1, 0))
        .sub(obj.parent.worldToLocal(new T.Vector3()))
      pictures.set(id, {
        side, at: lateral ? centre.z : centre.x, w: lateral ? size.z : size.x, h: size.y,
        height: centre.y, start: obj.position.clone(), up,
      })
    }
  }
  function hangPictures() {
    if (!demo) return
    const reasons = new Set()
    let visible = 0
    for (const [id, frame] of pictures) {
      const y = s.artMode === 'eye' ? s.artHeight : frame.height
      objects[id].position.copy(frame.start).addScaledVector(frame.up, y - frame.height)
      const reason = setAside(frame, y, s, dims, spec(), !tour || showTV)
      frame.hidden = s.artMode === 'clear' || !!reason
      if (reason) reasons.add(reason)
      if (!frame.hidden) visible++
    }
    $('artStatus').textContent = s.artMode === 'clear' ? 'All pictures set aside.' :
      visible === pictures.size ? 'All pictures shown.' :
      visible + ' of ' + pictures.size + ' shown. The rest would overlap ' +
        new Intl.ListFormat('en', {type:'disjunction'}).format([...reasons]) + '.'
  }
  const illuminate = roomRadiance({
    scene,
    sun,
    fill,
    renderer,
    objects,
    dims,
    schedule,
    privateRoom,
    look,
    ceiling,
    screenLight: syncSurfaces.screenLight,
  })
  const syncGarden = dressGarden({ scene, objects, dims, schedule, outside, renderer, doors })
  const composite = photographic(renderer, scene, look, illuminate.air)
  const originalScale = Object.fromEntries(
    originalSeats.map((id) => [id, objects[id].scale.clone()]),
  )
  const plinth = new T.Mesh(new T.PlaneGeometry(30, 30), new T.ShadowMaterial({ opacity: 0.18 }))
  plinth.rotation.x = -Math.PI / 2
  plinth.position.set(W / 2, -0.002, D / 2)
  plinth.receiveShadow = true
  plinth.visible = false
  scene.add(plinth)
  // Resize only the bottom of the example pedestal to the measured gap.
  // Scaling the whole 65-inch model otherwise makes small TVs float and large ones sink.
  // The imported mesh has a very thin bezel. Resize its image independently
  // of the case so a wider frame doesn't increase the simulated field of view.
  const apertures = []
  for (const stand of [true, false]) {
    const root = stand ? sets.pedestal : sets.wall
    root.updateMatrixWorld(true)
    root.traverse((mesh) => {
      if (mesh.material?.name !== 'OLED landscape') return
      const box = new T.Box3().setFromObject(mesh, true),
        mid = box.getCenter(new T.Vector3())
      const size = box.getSize(new T.Vector3()),
        scale = mesh.scale.clone(),
        pos = mesh.position.clone()
      const parent = mesh.parent.matrixWorld.elements
      const localMid = mesh.worldToLocal(mid.clone())
      apertures.push((sp, x, y) => {
        const sw = sp.active / (size.x * x),
          sh = (sp.active * 9) / (16 * size.y * y)
        mesh.scale.set(scale.x * sw, scale.y * sh, scale.z)
        const centre = (stand ? kit.specs[65].lift : 0) + kit.specs[65].h / 2
        mesh.position.set(
          pos.x + (1 - sw) * scale.x * localMid.x - mid.x / parent[0],
          pos.y + (1 - sh) * scale.y * localMid.y + (centre - mid.y) / parent[5],
          pos.z,
        )
      })
    })
  }
  const footVertices = []
  sets.pedestal.updateMatrixWorld(true)
  sets.pedestal.traverse((mesh) => {
    if (!mesh.isMesh) return
    const attr = mesh.geometry.attributes.position,
      scale = mesh.matrixWorld.elements[5]
    const vertices = []
    for (let i = 0; i < attr.count; i++) {
      const y = attr.getY(i),
        above = mesh.matrixWorld.elements[13] + scale * y
      if (above < kit.specs[65].lift)
        vertices.push([i, y, clamp(1 - above / kit.specs[65].lift, 0, 1) / scale])
    }
    if (vertices.length) footVertices.push({ mesh, attr, vertices })
  })
  let lastSize
  function fitFeet(sp, scale) {
    if (lastSize === sp.model) return
    lastSize = sp.model
    for (const fit of apertures) fit(sp, sp.w / kit.specs[65].w, scale)
    const shift = kit.specs[65].lift - sp.lift / scale
    for (const { mesh, attr, vertices } of footVertices) {
      for (const [i, y, weight] of vertices) attr.setY(i, y + shift * weight)
      attr.needsUpdate = true
      mesh.geometry.computeBoundingBox()
      mesh.geometry.computeBoundingSphere()
    }
  }
  const peopleModels = viewerModels(scene)
  const sound = soundScene(scene, W, D),
    playing = player(sets, schedule)
  function heightLimits() {
    if (s.cart) return [cartSpec.min * 100, cartSpec.max * 100].map(Math.round)
    if (!s.wall) return [32, 86]
    // Keep the centre fixed when tilting. The 2 cm allowance covers the
    // swept rear edge at either limit for every supported panel size.
    const half = spec().h / 2
    return [
      Math.max(55, Math.ceil(half * 100) + 2),
      Math.min(230, Math.floor((H - half - 0.02) * 100)),
    ]
  }
  function align(wallChange = false) {
    const t = tv(),
      sp = spec()
    if (s.wall) {
      const [low, high] = heightLimits()
      s.height = clamp(s.height, low / 100, high / 100)
    }
    if (s.cart) s.cartHeight = cartHeight(s.cartHeight)
    s.centre = centreFor(s, sp)
    s.offset = seatOffset(P(s.sofa), s.seat)
    if (s.wall) {
      Object.assign(t, wallPose(s, sp, dims, solids[s.side], wallChange))
    } else {
      Object.assign(t, { ...floorSize(s, sp.w), h: s.centre + sp.h / 2, y: 0 })
      constrain(t, W, D)
    }
  }
  let catalogKey
  const additions = new Map()
  function refreshSeats() {
    const extra = Object.keys(s.points).filter((id) => s.points[id].kind)
    const signature = JSON.stringify(extra.map((k) => [k, P(k).kind]))
    if (signature !== catalogKey) {
      catalogKey = signature
      for (const [id, g] of additions) {
        model.remove(g)
        delete objects[id]
        delete names[id]
      }
      additions.clear()
      const counts = {}
      for (const k of extra) {
        const kind = P(k).kind,
          group = seatModel(kind)
        counts[kind] = (counts[kind] || 0) + 1
        names[k] = furniture[kind].label + (counts[kind] > 1 ? ' ' + counts[kind] : '')
        group.userData.move = k
        additions.set(k, group)
        objects[k] = group
        model.add(group)
      }
      keys = Object.keys(s.points)
      other = keys.filter((k) => k !== 'tv')
      $('object').replaceChildren(...keys.map((k) => new Option(label(k), k)))
    }
    for (const [id, g] of additions) sizeModel(g, P(id))
    sofas = seatIds(s, originalSeats)
    if (!sofas.includes(s.sofa)) s.sofa = sofas[0]
    useSeat(s, s.sofa, s.seat)
    actors = peopleModels(s, inside() && !tour)
    if (inspection && (inspection !== s.selected || P(s.selected).hide || mode !== '3d')) fit()
  }
  function sync() {
    sun.shadow.needsUpdate = true
    if (tab === 'study' && s.people.length && !occupant(s))
      useSeat(s, s.people[0].sofa, s.people[0].seat)
    refreshSeats()
    align()
    for (const id of speakers) P(id).hide = s.audio !== 'pair'
    if (s.audio !== 'pair' && speakers.includes(s.selected)) s.selected = 'tv'
    for (const k of other) {
      const p = P(k),
        o = objects[k]
      o.visible = !p.hide
      if (p.editable) {
        const a = orig.points[k],
          initial = originalScale[k]
        o.scale.set((initial.x * p.w) / a.w, (initial.y * p.h) / a.h, (initial.z * p.d) / a.d)
      }
      o.position.set(p.x, p.y, p.z)
      o.rotation.set(0, p.a * rad, 0)
    }
    const t = tv()
    for (const [id, o] of Object.entries(sets)) {
      if (id === 'cart') {
        o.visible = !!s.cart
        if (o.visible) {
          o.position.set(t.x, 0, t.z)
          o.rotation.set(0, t.a * rad, 0)
          syncCart(s, spec())
        }
        continue
      }
      const stand = id === 'console'
      o.visible = stand ? !s.wall && !s.cart : id === screenKey()
      const sp = spec(),
        scale = sp.h / kit.specs[65].h
      if (id === 'pedestal') fitFeet(sp, scale)
      o.position.set(
        t.x,
        stand ? 0 : s.wall ? t.y : s.base + sp.lift - kit.specs[65].lift * scale,
        t.z,
      )
      o.scale.set(stand ? s.cabinet / 1.6 : sp.w / kit.specs[65].w, stand ? s.base / 0.5 : scale, 1)
      if (id === 'wall' && (s.wall || s.cart)) {
        const face = screenFrame(s)
        o.rotation.set(face.pitch, t.a * rad, 0, 'YXZ')
        // The GLB origin is on its bottom rail, behind the image plane.
        o.position.fromArray(face.point(0, -sp.h / 2, -0.04))
      } else o.rotation.set(0, t.a * rad, 0)
    }
    syncConsole(s, spec())
    hangPictures()
    visible = keys.filter((k) => !P(k).hide && P(k).h > 0.04)
    metrics = sight(s, P(s.sofa), t, spec())
    if (mode === 'walk') barriers = walkObstacles(s, spec(), !tour || showTV)
    sound.sync(s, metrics)
    syncSurfaces(s)
    scene.updateMatrixWorld(true)
    report()
    schedule()
  }
  function schedule() {
    if (!raf) raf = requestAnimationFrame(render)
  }
  function fit() {
    if (placement.active) placement.select(null)
    inspection = false
    resetWalk()
    planScale = 1
    pan = [0, 0]
    orbit.zoom = 1
    controls.target.set(W / 2, H * 0.4, D / 2)
    const facing = s.wall ? mountBearing[s.side] : tv().a
    const yaw = (facing + (facing % 180 === 0 ? -36 : -39)) * rad
    orbit.position
      .copy(controls.target)
      .add(new T.Vector3(12.8 * Math.sin(yaw), 9.6, 12.8 * Math.cos(yaw)))
    controls.update()
    fittedEye.copy(orbit.position)
    resize()
  }
  function inspect() {
    if (inspection) {
      fit()
      sync()
      return
    }
    if (mode !== '3d') setMode('3d')
    inspection = s.selected
    if (sofas.includes(inspection)) useSeat(s, inspection, s.sofa === inspection ? s.seat : 0)
    const p = P(s.selected),
      yaw = (p.a + 24) * rad
    if (inspection === 'tv' && s.wall) controls.target.fromArray(screenFrame(s).origin)
    else controls.target.set(p.x, p.y + p.h / 2, p.z)
    orbit.position
      .copy(controls.target)
      .add(new T.Vector3(8 * Math.sin(yaw), 3.9, 8 * Math.cos(yaw)))
    orbit.zoom = clamp(
      (orbit.top - orbit.bottom) /
        Math.max(p.h * 1.9, (p.w * 1.6 * height) / width, p.d * 1.65, 1.8),
      1.25,
      5,
    )
    controls.update()
    resize()
    sync()
  }
  let width, height
  function resize() {
    width = area.clientWidth
    height = area.clientHeight
    if (!height || !width) return
    const ratio = width / height
    const budget =
      look.quality === 'native' ? 8294400 : look.quality === 'light' ? 1100000 : 3550000
    const pixelRatio = Math.min(
      devicePixelRatio,
      look.quality === 'native' ? 4 : 2,
      Math.sqrt(budget / (width * height)),
    )
    if (renderer.getPixelRatio() !== pixelRatio) renderer.setPixelRatio(pixelRatio)
    renderer.setSize(width, height, false)
    // Include the swing beyond the front wall in the initial plan framing.
    const extension = doors ? doors.pair.reach : 0
    const centreZ = (D + extension) / 2 + pan[1]
    for (const [camera, size] of [
      [orbit, Math.max((Math.hypot(W, D) + 0.94) / ratio, Math.hypot(W, D) * 0.78 + H * 0.98)],
      [
        top,
        Math.max((W + 0.91) / ratio, (D + extension + 0.55) / Math.max(0.56, 1 - 107 / height)) / planScale,
      ],
    ]) {
      Object.assign(camera, {
        left: (-size * ratio) / 2,
        right: (size * ratio) / 2,
        top: size / 2,
        bottom: -size / 2,
      })
      camera.updateProjectionMatrix()
    }
    top.position.set(W / 2 + pan[0], 10, centreZ)
    top.up.set(0, 0, -1)
    top.lookAt(W / 2 + pan[0], 0, centreZ)
    seat.aspect = ratio
    if (tour) frameSpot(seat, tour, acrossRoom())
    else if (mode === 'seat' && lightingView)
      seat.fov = Math.max(70, 2 * Math.atan(Math.tan(37 * rad) / ratio) * deg)
    else if (mode === 'walk' && northReference)
      seat.fov = clamp(2 * Math.atan(1.07 / ratio) * deg, 63, 95)
    else if (mode === 'walk' && walkReturn !== 'seat')
      seat.fov = clamp(2 * Math.atan(Math.tan(43 * rad) / ratio) * deg, 53, 95)
    else seat.fov = 2 * Math.atan(Math.tan(37 * rad) / Math.min(2, ratio)) * deg
    seat.updateProjectionMatrix()
    schedule()
  }
  const ray = new T.Raycaster()
  function placeAtSeat() {
    seat.position.copy(V(metrics.eye, s.eye))
    seat.lookAt(
      straight ? V(add(metrics.eye, vec(P(s.sofa).a)), s.eye) : V(metrics.target, s.centre),
    )
    seat.rotation.y += sideAngle
    seat.rotation.x = clamp(seat.rotation.x + pitch, -1.48, 1.48)
    seat.rotation.z = 0
  }
  let lastHeading
  function compassOverlay(dir, light) {
    const heading = cameraBearing(dir, s.north, mode === '2d')
    const key = [heading.toFixed(2), light?.mode, light?.bearing, mode, inspection].join('/')
    if (key === lastHeading) return
    lastHeading = key
    $('roomCompass').hidden = !!inspection
    $('dialNeedle').setAttribute('transform', 'rotate(' + -heading + ')')
    Array.from($('dialLetters').children).forEach((el, i) => {
      const angle = (i * 90 - heading) * rad
      el.setAttribute(
        'transform',
        'translate(' + 22 * Math.sin(angle) + ',' + (3.4 - 22 * Math.cos(angle)) + ')',
      )
    })
    $('dialSun').setAttribute('opacity', light?.mode === 'sun' ? 1 : 0)
    $('dialSun').setAttribute(
      'transform',
      'rotate(' + ((light?.bearing ?? 0) - heading) + ') translate(0,-29)',
    )
    const text = bearingText(heading)
    $('dialBearing').textContent = text
    $('roomCompass').setAttribute(
      'aria-label',
      (mode === '2d' ? 'Plan top faces ' : 'Looking ') + text,
    )
  }
  function render() {
    raf = 0
    cam = mode === '3d' ? orbit : mode === '2d' ? top : seat
    const roomView = inside() ? 'seat' : mode
    const movingDoors = doors && doors.update(s.kitchenDoors, performance.now(), quietMotion.matches)
    if (movingDoors) schedule()
    if (mode === 'seat') placeAtSeat()
    cam.updateMatrixWorld()
    const dir = cam.getWorldDirection(new T.Vector3())
    const cut = inside()
      ? {}
      : mode === '2d'
        ? { left: true, right: true, front: true, back: true }
        : { left: dir.x > 0.03, right: dir.x < -0.03, back: dir.z > 0.03, front: dir.z < -0.03 }
    for (const [k, o] of Object.entries(objects)) {
      const u = o.userData
      if (u.side && !P(k)) o.visible = !cut[u.side]
      if (pictures.get(k)?.hidden) o.visible = false
      if (k === 'mirror' && demo)
        o.visible =
          !P(k).hide && (!cut.right || mode === '2d' || s.selected === k || P(k).x < W - 0.23)
      if (k.startsWith('curtain-'))
        o.visible = !P(k).hide && (!cut[u.side] || mode === '2d' || s.selected === k)
    }
    ceiling.visible = inside()
    scene.background = inside() ? new T.Color(0xdbe6d7) : null
    const sunFrame = inspection ? null : tour ? previewSun : daylightUI.frame
    if (tour && sunFrame) sunFrame.eye = cam.position.toArray()
    compassOverlay(dir, sunFrame?.light)
    outside.visible = inside() && sunFrame?.light.mode !== 'night'
    const picture = !tour || (showTV && look.picture)
    const pictureDirty = syncSurfaces.glass(s, spec(), mode, sunFrame?.light, picture)
    const inRoom = inside() && privateRoom
    if (inRoom) {
      sun.position.set(7.3, 4.85, 4.5)
      sun.target.position.set(1, 0.45, 2.5)
    } else {
      sun.position.set(7.1, 10, 1.5)
      sun.target.position.set(W / 2, 0, D / 2)
    }
    sun.intensity = inRoom ? 1.38 : inside() ? 1.05 : 1.64
    fill.intensity = inRoom ? 1.08 : 1.52
    renderer.toneMappingExposure = tour ? 1.07 : 0.97
    const lightingState = tour && previewCovers ? { ...s, coverings: previewCovers } : s
    drawSun(lightingState, spec(), cut, roomView, sunFrame, inspection)
    syncFloor(s, cam, mode, !!tour && !showTV)
    const shadowView = [
      mode,
      inspection,
      tour,
      showTV,
      cut.back,
      cut.right,
      cut.front,
      cut.left,
      s.kitchenDoors,
    ].join('|')
    if (lastShadowView !== shadowView || lastShadowFrame !== sunFrame) {
      sun.shadow.needsUpdate = true
      lastShadowView = shadowView
      lastShadowFrame = sunFrame
    }
    const bulb = dress(mode, inspection, s.roomLights, !!gathering(s.preset))
    const bounced = illuminate.update(
      lightingState,
      cam,
      mode,
      sunFrame?.light,
      inspection,
      sun.shadow.needsUpdate,
      bulb,
      !tour || showTV,
    )
    const lightingDirty = bounced || pictureDirty || movingDoors || wasMovingDoors
    wasMovingDoors = movingDoors
    const removed = tour && !showTV ? Object.values(sets).filter((g) => g.visible) : []
    for (const g of removed) g.visible = false
    syncGarden(lightingState, cam, mode, sunFrame?.light, lightingDirty, picture)
    if (sunFrame && mode === '3d') {
      const l = sunFrame.light
      const t = clamp((l.alt + 7) / 17, 0, 1)
      area.style.background =
        'radial-gradient(ellipse at 48% 42%,hsl(' +
        (217 - 177 * t) +
        ' 28% ' +
        (27 + 70 * t) +
        '%),hsl(' +
        (220 - 180 * t) +
        ' 23% ' +
        (16 + 75 * t) +
        '%))'
    } else area.style.removeProperty('background')
    const wavesOn = !inspection && sound.update(roomView, performance.now())
    if (inspection) {
      // Temporarily isolate the piece. Restore the full scene before the next hit test.
      const hidden = []
      const hide = (g) => {
        if (g.visible) {
          hidden.push(g)
          g.visible = false
        }
      }
      for (const [id, g] of Object.entries(objects)) if (id !== inspection) hide(g)
      for (const g of Object.values(sets)) if (inspection !== 'tv') hide(g)
      for (const a of actors) if (a.userData.move !== inspection) hide(a)
      for (const g of scene.children) if (g.userData.audioPreview) hide(g)
      plinth.visible = true
      renderer.render(scene, cam)
      plinth.visible = false
      for (const g of hidden) g.visible = true
    } else if (tour) {
      reflect(
        cam,
        sun.shadow.needsUpdate || lightingDirty || playing(),
        !tour || look.picture,
        look.quality === 'light',
      )
      syncGlass(cam, sunFrame?.light, sun.shadow.needsUpdate || lightingDirty)
      composite(width, height, cam)
      for (const g of removed) g.visible = true
    } else {
      if (mode !== '2d')
        reflect(
          cam,
          sun.shadow.needsUpdate || lightingDirty || playing(),
          !tour || look.picture,
          look.quality === 'light',
        )
      syncGlass(cam, sunFrame?.light, sun.shadow.needsUpdate || lightingDirty)
      if (mode === '2d') renderer.render(scene, cam)
      else composite(width, height, cam)
    }
    if (wavesOn || playing()) schedule()
    if (tour && !$('roomPhoto').hidden) {
      const label = (look.pixels || canvas.width + ' × ' + canvas.height) + ' px rendered'
      if ($('tourPixels').textContent !== label) $('tourPixels').textContent = label
    }
    overlay()
  }

  const green = '#2849c8',
    amber = '#b64d10',
    ink = '#242e43'
  function overlay() {
    if (inspection || mode === 'walk' || (mode === 'seat' && (!versus || metrics.behind))) {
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
        sp = optionSpec(n),
        z = centreFor(s, sp)
      const compareFace = screenFrame(
        { ...s, centre: z },
        s.wall ? wallPose(s, sp, dims, solids[s.side]) : t,
      )
      const corners = [
        [-1, 1],
        [1, 1],
        [1, -1],
        [-1, -1],
      ].map(([a, b]) =>
        new T.Vector3().fromArray(compareFace.point((a * sp.w) / 2, (b * sp.h) / 2)),
      )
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
          if (op.type !== 'portal' && op.type !== 'hall')
            line(at(op.near), at(op.far), '#60a9b2', 4)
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
        if (doors) {
          content += doorPlan(doors.pair, doors.amount, xy)
          const [tx, ty] = xy([doors.pair.centre, D + doors.pair.reach])
          content += `<text x="${tx}" y="${ty + 14}" font-size="11" font-weight="600" text-anchor="middle"
            stroke="#f6f5f1" stroke-width="4" stroke-linejoin="round" paint-order="stroke" fill="${ink}">Kitchen</text>`
        }
        text(xy([W - 0.65, D + 0.19]), 'Deck', ink, 11, false)
        text(xy([-0.23, D - 0.5]), 'Hall', ink, 10, false)
      }
      text(xy([W / 2, -0.19]), distanceText(W), ink, 11, false)
      text(xy([W + 0.24, D * 0.31]), distanceText(D), ink, 10, false)
    }
    if (flat && atBookcaseWall()) {
      line(xy([wallStart, D]), xy([wallEnd, D]), fitsWall() ? green : amber, 7)
      text(xy([wallMid, D + 0.19]), units.length(wallWidth), fitsWall() ? green : amber, 11)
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
    if (placement.active) {
      const mounted = s.selected === 'tv' && s.wall
      const corners = [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ].map(([u, v]) => local(sel, u * (sel.w / 2 + 0.025), v * (sel.d / 2 + 0.025)))
      const floor = corners.map((q) => xy(q, sel.y + 0.015))
      const above = corners.map((q) => xy(q, mounted ? sel.h : sel.y + sel.h))
      const front = mounted ? screenFrame(s) : null
      const pts =
        mounted && !flat
          ? [
              [-1, -1],
              [1, -1],
              [1, 1],
              [-1, 1],
            ].map(([u, v]) => {
              const [x, y, z] = front.point(u * (spec().w / 2 + 0.018), v * (spec().h / 2 + 0.018))
              return xy([x, z], y)
            })
          : floor
      shape(pts, green, 0.035, green, 2)
      for (const pt of pts) dotAt(pt, green, 3)
      if (s.selected !== 'tv' && sofas.includes(s.selected))
        line(xy(pos(sel), 0.54), xy(local(sel, 0, 0.62), 0.54), green, 3)
      const project = floor.concat(above)
      const x = project.map((q) => q[0]),
        y = project.map((q) => q[1])
      const leader = placement.place(
        {
          left: Math.min(...x),
          right: Math.max(...x),
          top: Math.min(...y),
          bottom: Math.max(...y),
          highAnchor: project.reduce((a, b) => (a[1] < b[1] ? a : b)),
          lowAnchor: project.reduce((a, b) => (a[1] > b[1] ? a : b)),
        },
        width,
        height,
        mounted ? wallAxis().axis : null,
      )
      if (leader) {
        line(...leader, green, 1.5, '', 0.85)
        dotAt(leader[1], green, 3)
      }
      if (mounted && !flat && placement.visible) {
        // Measure to the centre of the panel from the same point on the floor.
        const marks = [-1, 1]
          .map((dir) => {
            const q = local(sel, (dir * sel.w) / 2, front.forward)
            return [xy(q, s.centre), xy(q, 0)]
          })
          .sort((a, b) => a[0][0] - b[0][0])
        const dir = marks[1][0][0] < width - 100 ? 1 : -1
        const [edge, base] = marks[dir === 1 ? 1 : 0]
        const x = edge[0] + dir * 13
        if (base[1] - edge[1] > 15 && x > 0 && x < width) {
          for (const [stroke, w] of [
            ['#ffffff', 3.5],
            [green, 1.5],
          ]) {
            line([x, base[1]], [x, edge[1]], stroke, w)
            line(edge, [x + dir * 5, edge[1]], stroke, w)
            line([x - 5, base[1]], [x + 5, base[1]], stroke, w)
          }
          text([x + dir * 39, (edge[1] + base[1]) / 2], units.length(s.centre, 1), green)
        }
      }
      if (flat && drag?.kind === 'turn' && aligned(sel)) {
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
    if (flat) {
      const depth = screenFrame(s).forward
      line(xy(local(t, -spec().w / 2, depth)), xy(local(t, spec().w / 2, depth)), '#e9924f', 5)
      const q = xy(local(t, 0, 0.18))
      text([q[0], q[1] - 12], s.size + '″', ink)
    }
    const eye = xy(m.eye, s.eye),
      a = xy(m.target, s.centre),
      color = m.behind ? amber : green
    if (showLines && viewData && !['sound', 'vastu', 'feng'].includes(tab)) {
      content += drawViews(s, viewData, spec(), xy, flat)
    } else if (showLines) {
      const end = (v) => xy(add(m.target, vec(t.a + 90), (v * spec().active) / 2), s.centre)
      shape([eye, end(-1), end(1)], color, 0.14, color, 1.1)
      line(eye, a, color, 1.8, '4 4')
      line(eye, xy(add(m.eye, vec(p.a), 0.45), s.eye), amber, 2)
      dotAt(a, color, 3)
      dotAt(eye, color)
      text([(a[0] + eye[0]) / 2, (a[1] + eye[1]) / 2], distanceText(m.dist), color, 12)
    }
    $('guides').innerHTML = content
  }
  const entries = [
    [0, D - 0.48],
    [1.525, D],
  ]
  let routes = [],
    backed = false
  // Three's raycaster includes meshes under hidden parents, including a
  // folded arm. Let presses and sightlines through those invisible groups.
  function visibleHit({ object }) {
    for (let node = object; node; node = node.parent) if (!node.visible) return false
    return true
  }
  function rayBlock(target, h, includeTV = false) {
    const start = V(metrics.eye, s.eye),
      d = V(target, h).sub(start)
    ray.near = 0.01
    ray.far = d.length() - 0.012
    ray.set(start, d.normalize())
    const candidates = visible.filter((k) => k !== s.sofa && k !== 'tv').map((k) => objects[k])
    candidates.push(
      ...actors.filter((a) => a.userData.move !== s.sofa || a.userData.seat !== s.seat),
    )
    if (includeTV) candidates.push(...Object.values(sets).filter((o) => o.visible))
    const hits = ray.intersectObjects(candidates, true)
    ray.far = Infinity
    ray.near = 0
    let o = hits.find(visibleHit)?.object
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
    return (s.wall ? mountShape(s, spec()).width : tv().w) <= wallWidth
  }
  function report() {
    const p = P(s.sofa),
      m = metrics,
      t = tv(),
      sp = spec()
    if (compareSize === s.size) compareSize = s.size === 55 ? 65 : 55
    const social =
      gathering(s.preset) &&
      !gathering(s.preset).film &&
      s.tvBrightness === 0 &&
      !['setup', 'study'].includes(tab) &&
      !showLines &&
      !versus
    const issues = []
    const pair = (a, b) => issues.push(label(a) + ' overlaps ' + label(b).toLowerCase())
    for (let i = 0; i < visible.length; i++) {
      const a = visible[i],
        u = P(a)
      if (s.wall && a === 'tv') {
        const [lo, hi] = solids[s.side]
        const required = mountShape(s, sp).width
        if (hi - lo < required && (!demo || s.side !== 'front'))
          issues.push('Panel exceeds the solid wall section by ' + units.space(required - hi + lo))
        if (demo) {
          if (s.side === 'left' && Math.abs(u.z - 3.216) < u.w / 2 + 0.106 && u.h > 1.55)
            issues.push('Check wall light clearance')
          if (s.side === 'right' && u.h > 1.91) issues.push('Check heat pump clearance')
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
      if (!demo) {
        if (blockedDoors(u, dims)) issues.push(label(a) + ' near doorway')
        continue
      }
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
    if (s.cart && cartWarning(s.size)) issues.push(cartWarning(s.size))
    if (!s.wall && !s.cart && sp.footWidth > s.cabinet)
      issues.push('TV feet are wider than the console. Choose a wider console.')
    else if (!s.wall && !s.cart && sp.w > s.cabinet) issues.push('Screen overhangs the console')
    if (t.h > H || t.y < 0) issues.push('Check vertical clearance')
    if (!social && m.behind) issues.unshift('You are behind the screen. Rotate or move the TV')
    if (!social && m.turn > 70) issues.unshift('Seat faces away from the screen. Rotate the seat')
    const face = screenFrame(s)
    const hits = [0, 0.42, -0.42]
      .flatMap((u) =>
        [0, -0.44, 0.44].map((v) => {
          const [x, y, z] = face.point(sp.w * u, sp.h * v)
          return rayBlock([x, z], y)
        }),
      )
      .filter(Boolean)
    if (!social && hits.length)
      issues.unshift([...new Set(hits)].map(label).join(' / ') + ' obstructs part of the screen')
    const fit = $('wallFit')
    fit.hidden = !atBookcaseWall()
    if (!fit.hidden) {
      const gap = wallWidth - (s.wall ? mountShape(s, sp).width : sp.w)
      const curtain = P('curtain-front')
      fit.classList.toggle('tight', !fitsWall())
      fit.querySelector('b').textContent = 'Bookcase wall · about ' + units.length(wallWidth)
      fit.querySelector('div').textContent =
        s.size +
        '″ ' +
        (gap < 0
          ? 'is about ' + units.space(-gap) + ' wider than the modelled wall.'
          : 'leaves ' + units.length(gap / 2, 1) + ' per side if centred.') +
        (!s.wall && !s.cart && s.cabinet > wallWidth
          ? ' Console is ' + units.space(s.cabinet - wallWidth) + ' too wide.'
          : '')
      fit.querySelector('span').textContent =
        (curtain.x > wallEnd + 0.27 ? 'Curtain shown at the far end. ' : '') +
        'Measure between the trims and check curtain and door clearance.'
    }
    $('issue').textContent = issues.join(' · ')
    const dining = sofas.filter((k) => P(k).kind === 'dining').length
    const total = sofas.reduce((sum, k) => sum + seatCount(P(k)), 0)
    $('readings').innerHTML = (
      social
        ? [
            ['Seated', s.people.length + ' / ' + total],
            ['Lounge seats', total - dining - sofas.filter((k) => P(k).kind === 'floor').length],
            ['Dining chairs', dining],
            ['Seat faces', compass(mid, add(mid, vec(p.a)), s.north)],
            ['TV picture', 'Off'],
          ]
        : [
            [mode === 'walk' ? 'Seat to TV' : 'Eye to TV', distanceText(m.dist)],
            ['Screen angle', m.behind ? '—' : angle(m.fov)],
            ['Off-axis', angle(m.off), m.off > 35],
            ['Head turn', angle(m.turn), m.turn > 35],
            ['Vertical angle', signed(m.tilt), Math.abs(m.tilt) > 15],
          ]
    )
      .map(
        ([k, v, hot]) =>
          '<div class="' + (hot ? 'hot' : '') + '"><span>' + k + '</span><b>' + v + '</b></div>',
      )
      .join('')
    $('allSizes').value = s.size
    tape.update()
    $('hardware').innerHTML = !sp.link
      ? 'Approximate dimensions with a small bezel. Check the foot, VESA pattern and cabinet size for your model.'
      : sp.model +
        ' · ' +
        units.dimensions(sp.w, sp.h) +
        ' panel<br>' +
        (s.wall
          ? 'VESA ' +
            sp.vesa +
            ' mm · estimated ' +
            units.length(mountShape(s, sp).toFace, 1) +
            ' to face'
          : s.cart
            ? 'VESA ' +
              sp.vesa +
              ' mm · ' +
              units.dimensions(cartSpec.width, cartSpec.depth) +
              ' rolling base'
            : units.dimensions(s.cabinet, 0.42) +
              ' oak console · ' +
              units.weight(sp.weight) +
              ' TV<br>' +
              units.dimensions(sp.footWidth, sp.footDepth) +
              ' base · ' +
              units.length(sp.lift, 1) +
              ' lift')
    movementHint()
    const y = (h) => 92 - h * 33
    const b = s.centre - (sp.h * face.up[1]) / 2,
      h = s.centre + (sp.h * face.up[1]) / 2
    const lean = ((33 * sp.h) / 2) * Math.sin(face.pitch)
    $('sectionView').innerHTML =
      '<svg viewBox="0 0 290 116" role="img" aria-label="Viewing height profile"><path d="M 8 92 H 283 M 12 ' +
      y(s.eye) +
      ' H 211" stroke="#b6beba" stroke-dasharray="3 3"/><path d="M 16 ' +
      y(s.eye) +
      ' L ' +
      (212 - lean) +
      ' ' +
      y(h) +
      ' L ' +
      (212 + lean) +
      ' ' +
      y(b) +
      ' Z" fill="#dfe9dd"/><path d="M16 ' +
      y(s.eye) +
      ' L212 ' +
      y(s.centre) +
      '" stroke="#21624e" stroke-width="1.6"/><path d="M' +
      (212 - lean) +
      ' ' +
      y(h) +
      ' L' +
      (212 + lean) +
      ' ' +
      y(b) +
      '" stroke="#19382e" stroke-width="5"/><circle cx="16" cy="' +
      y(s.eye) +
      '" r="4" fill="#21624e"/><text x="7" y="' +
      (y(s.eye) - 10) +
      '">Eye</text><text x="216" y="' +
      (y(h) - 4) +
      '">' +
      units.length(h) +
      '</text><text x="219" y="' +
      (y(s.centre) + 4) +
      '" font-weight="700">' +
      units.length(s.centre) +
      '</text><text x="216" y="' +
      (y(b) + 12) +
      '">' +
      units.length(b) +
      '</text><text x="9" y="108">Top ' +
      signed(m.top) +
      ' · bottom ' +
      signed(m.bottom) +
      ' · floor ' +
      distanceText(m.flat) +
      '</text></svg>'
    $('comparison').innerHTML =
      '<table><tr><th>Panel</th><th>Angle here</th><th>30°</th><th>40°</th></tr>' +
      sizes
        .map((n) => {
          const spec = optionSpec(n),
            q = sight(s, p, s.wall ? wallPose(s, spec, dims, solids[s.side]) : t, spec)
          const field = q.behind ? '—' : angle(q.fov)
          if ($('angle' + n)) $('angle' + n).textContent = field + ' view'
          return (
            '<tr><td>' +
            n +
            '″</td><td>' +
            field +
            '</td>' +
            [30, 40]
              .map(
                (a) => '<td>' + distanceText(spec.active / (2 * Math.tan((a * rad) / 2))) + '</td>',
              )
              .join('') +
            '</tr>'
          )
        })
        .join('') +
      '</table><p>30° and 40° show example straight-on viewing distances. The orange flags draw attention to turns or offsets over 35° and vertical angles over 15°. Adjust to taste.</p><p>Perpendicular distance ' +
      distanceText(m.perp) +
      ' · sideways offset ' +
      distanceText(Math.abs(m.shift)) +
      '</p>'
    if (tab === 'feng') {
      routes = paths(W, D, visible.filter((k) => !(k === 'tv' && s.wall)).map(P), s.aisle / 2)
      backed = Array.from({ length: 7 }, (_, i) =>
        local(p, (i / 6 - 0.5) * p.w * 0.96, -p.d / 2),
      ).every(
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
            (r, i) =>
              (i ? 'Deck' : 'Hall') + ' · ' + (r.length ? 'path found' : 'try moving furniture'),
          )
          .join('<br>') +
        '</p><p>Approximate floor clearance on a grid of ' +
        units.length(0.08) +
        ', assuming open doors. For arrangement only.</p><a href="https://www.anjiecho.com/holistic-spaces-blog/2016/6/feng-shui-for-beginners" target="_blank" rel="noreferrer">Feng shui background ↗</a>'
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
      ['wall', supportCode(s)],
    ])
      for (const b of all('[data-' + id + ']'))
        b.setAttribute('aria-pressed', String(b.dataset[id] === String(attr)))
    refreshPanel()
    viewData = refreshStudy(tab, mode)
    daylightUI.refresh(tab)
    $('tourBulbs').checked = s.roomLights
    updateBrightness()
    $('people').hidden = tab !== 'people'
    $('inspect').textContent = inspection ? 'Back to room' : 'Inspect'
    $('sofa').value = s.sofa
    $('object').value = s.selected
    $('which').value = s.side
    $('which').parentElement.hidden = !s.wall
    $('aimLine').hidden = !s.wall
    if (s.wall) {
      const yaw = s.swivel,
        pitch = s.tvTilt
      $('aimSummary').textContent =
        yaw || pitch
          ? (yaw ? Math.abs(yaw) + '° ' + (yaw < 0 ? 'left' : 'right') : 'Straight') +
            ' · ' +
            (pitch ? Math.abs(pitch) + '° ' + (pitch < 0 ? 'up' : 'down') : 'level')
          : 'Swivel & tilt'
      $('aimDistance').textContent =
        yaw || pitch
          ? 'Screen centre about ' +
            units.length(mountShape(s, spec()).toFace, 1) +
            ' from wall. Check arm reach and clearance.'
          : 'Try an adjustable wall mount.'
    }
    $('cabinet').hidden = s.wall || !!s.cart
    $('cartPanel').hidden = !s.cart
    if (s.cart) {
      const [gap] = standTravel(tv(), W, D)
      const [back, front] = standTravel(tv(), W, D, s.points)
      $('cartSummary').textContent =
        units.dimensions(cartSpec.width, cartSpec.depth) +
        ' base · ' +
        units.length(gap) +
        ' to wall behind'
      for (const [id, limit, text] of [
        ['backCart', back, 'Back'],
        ['forwardCart', front, 'Forward'],
      ]) {
        const b = $(id)
        b.disabled = limit < 0.001
        b.textContent = text + (b.disabled ? '' : ' ' + units.length(Math.min(0.1, limit), 1))
      }
    }
    $('consoleWidth').value = String(s.cabinet)
    $('setup').hidden = tab !== 'setup'
    $('guide').hidden = !['feng', 'vastu'].includes(tab)
    $('audio').hidden = tab !== 'sound'
    if (tab === 'sound') refreshSound()
    $('room').hidden = tab !== 'room'
    if (doors) {
      $('kitchenDoors').value = s.kitchenDoors
      $('doorAction').textContent = {
        closed: 'Open both doors', both: 'Close both doors', left: 'Close left door', right: 'Close right door',
      }[s.kitchenDoors]
    }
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
      .forEach((b) => (b.hidden = inside()))
    $('backRoom').hidden = !inspection
    $('topbar').hidden = !!inspection
    $('lines').hidden = !!inspection || inside()
    $('lines').setAttribute('aria-pressed', String(showLines))
    $('spin').hidden = $('snap').hidden = inside() || wall || o.hide
    $('snap').setAttribute('aria-pressed', String(snap))
    placement.update(s, label(s.selected), !inspection && !inside())
    $('rotateHelp').hidden = wall
    $('look').hidden = $('versus').hidden = mode !== 'seat'
    $('versus').setAttribute('aria-pressed', String(versus))
    $('look').textContent = straight ? 'Look at TV' : 'Look straight'
    $('labelHeight').textContent = s.wall || s.cart ? 'Screen centre' : 'Console height'
    const height = s[heightKey(s)]
    $('heightVal').textContent = lengthSlider(
      $('height2'),
      height,
      units.length(height, 1),
      ...heightLimits(),
    )
    $('eyeVal').textContent = lengthSlider($('eye'), s.eye, units.length(s.eye))
    if (demo) {
      $('artMode').value = s.artMode
      $('artAdjust').hidden = s.artMode !== 'eye'
      $('artHeightVal').textContent = lengthSlider($('artHeight'), s.artHeight, units.length(s.artHeight))
    }
    $('aisleVal').textContent = lengthSlider($('aisle'), s.aisle, units.length(s.aisle))
    $('north').value = s.north
    $('northVal').textContent = s.north + '°'
    if (!yawEditing) $('yaw').value = Math.round(norm(-o.a)) % 360
    for (const slider of all('input[type="range"]'))
      slider.style.setProperty(
        '--pct',
        (100 * (slider.value - slider.min)) / (slider.max - slider.min) + '%',
      )
    $('yawVal').textContent = angleLabel(o)
    $('yawVal').classList.toggle('aligned', aligned(o))
    $('yaw').setAttribute('aria-valuetext', angleLabel(o))
    $('hide2').hidden = s.selected === 'tv' || speakers.includes(s.selected)
    $('hide2').disabled = sofas.length === 1 && s.selected === s.sofa
    $('hide2').title = $('hide2').disabled ? 'Keep one viewing seat in the room' : ''
    $('hide2').textContent = o.hide ? 'Restore' : 'Remove'
    $('rotation').hidden = $('turn').hidden = wall
    $('moves').hidden = !!o.hide
    $('xx').disabled = wall && ['left', 'right'].includes(s.side)
    $('zz').disabled = wall && !$('xx').disabled
    for (const [id, v] of [
      ['xx', o.x],
      ['zz', o.z],
    ])
      if (document.activeElement !== $(id)) $(id).value = units.shortNumber(v, 1)
    $('undo').disabled = !undo.length
    $('redo').disabled = !redo.length
    for (const b of all('[data-vis]')) {
      b.checked = !P(b.dataset.vis).hide
      b.disabled = sofas.length === 1 && s.sofa === b.dataset.vis
    }
  }
  function saveDraft() {
    write('draft', s)
    // A shared preset starts a study once. Refreshes after edits should restore the draft.
    const overrides = studyLight
      ? ['layout', 'size', 'lamps', 'brightness', 'shades']
      : ['layout', 'size']
    if (cartStudy) overrides.push('support', 'advance', 'centre')
    if (doors) overrides.push('doors')
    if (
      storeOK &&
      (overrides.some((key) => query.has(key)) || ['chair', 'measure'].includes(query.get('view'))) &&
      location.protocol !== 'file:'
    ) {
      for (const key of overrides) query.delete(key)
      query.delete('viewer')
      if (!studyLight) query.delete('camera')
      if (['chair', 'measure'].includes(query.get('view'))) query.delete('view')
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
    if (lightingView) {
      lightingView = false
      resize()
    }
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
      if (s.cart) s.cartHeight = cartHeight(s.eye)
      else if (s.wall) s.height = s.eye
      else s.base = clamp(Math.round((s.eye - spec().lift - spec().h / 2) * 100) / 100, 0.32, 0.86)
    })
  for (const target of [30, 40])
    $('aim' + target).onclick = () => {
      const result = fitAtAngle(s, spec(), target, W, D)
      if (!result.p) {
        $('tuning').textContent =
          result.error ||
          'No move. The sofa would overlap ' +
            label(result.hit) +
            '. Try Views for a smaller adjustment.'
        return
      }
      act(() => {
        Object.assign(P(s.sofa), result.p)
        s.selected = s.sofa
      })
      $('tuning').textContent = 'Seat fitted to ' + target + '°. Check doorways and walking space.'
    }
  function setMode(name) {
    if (drag?.kind) return
    taps.cancel()
    if (name !== mode) placement.select(null)
    if (document.pointerLockElement === canvas) document.exitPointerLock()
    if (name === 'walk' && mode !== 'walk' && !tour) walkReturn = mode
    const fromSofa = name === 'walk' && mode === 'seat' && !tour
    if (fromSofa) placeAtSeat()
    if (drag?.look || drag?.walk) {
      if (canvas.hasPointerCapture(drag.id)) canvas.releasePointerCapture(drag.id)
      drag = null
      canvas.style.cursor = 'grab'
    }
    mode = name
    if (name === 'walk') inspection = false
    if (
      name === '2d' &&
      tab !== 'sound' &&
      (!gathering(s.preset) || gathering(s.preset).film || tab === 'study')
    )
      showLines = true
    if (fromSofa) {
      stopMovement()
      sideAngle = pitch = 0
    } else resetWalk()
    straight = name === 'seat' && !!gathering(s.preset) && !gathering(s.preset).film
    controls.enabled = name === '3d'
    resize()
    sync()
    if (name === 'walk') canvas.focus({ preventScroll: true })
  }
  let previewSun = null,
    previewCovers = null
  const lightToggle = {
    tourBounce: 'bounce',
    tourPicture: 'picture',
    tourStyle: 'styled',
  }
  $('tourBulbs').onchange = () => act(() => (s.roomLights = $('tourBulbs').checked))
  function refreshLight() {
    sun.shadow.needsUpdate = true
    schedule()
  }
  function setSceneTime() {
    const local = $('tourLight').value === 'solar'
    $('tourClock').hidden = !local
    previewSun = local ? daylightUI.preview(Number($('tourMinutes').value)) : null
    const shade = $('tourShades').value
    previewCovers =
      shade === 'room'
        ? null
        : daylightUI.windows.coverings.map((c) => (c ? { ...c, open: Number(shade) } : null))
    if (previewSun && previewCovers)
      Object.assign(previewSun.light, daylightOpenings(dims, previewCovers))
    if (previewSun) {
      $('tourPlace').textContent = previewSun.location + ' · ' + previewSun.date
      $('tourLocal').textContent = previewSun.light.time
      $('tourMinutes').setAttribute('aria-valuetext', previewSun.light.time)
    }
    refreshLight()
  }
  function photoMenu(open) {
    $('roomPhoto').hidden = !open
    $('tourSettings').setAttribute('aria-expanded', String(open))
    if (open) schedule()
    else if (tour) canvas.focus({ preventScroll: true })
  }
  $('tourSettings').onclick = () => photoMenu($('roomPhoto').hidden)
  $('photoDone').onclick = () => photoMenu(false)
  canvas.addEventListener('pointerdown', () => {
    if (tour && !$('roomPhoto').hidden) photoMenu(false)
  })
  for (const [id, key] of Object.entries(lightToggle)) {
    $(id).onchange = () => {
      look[key] = $(id).checked
      updateBrightness()
      refreshLight()
    }
  }
  $('tourQuality').onchange = () => {
    look.quality = $('tourQuality').value
    resize()
  }
  $('tourLight').onchange = $('tourShades').onchange = $('tourMinutes').oninput = setSceneTime
  for (const btn of $('tourClock').querySelectorAll('[data-minute]')) {
    btn.onclick = () => {
      $('tourMinutes').value = btn.dataset.minute
      setSceneTime()
    }
  }
  const requestedClock = query.get('clock')
  if (query.get('picture') === 'off') look.picture = $('tourPicture').checked = false
  if (!demo) {
    $('tourSpot').replaceChildren(
      ...Object.entries(planViews).map(([value, name]) => new Option(name, value)),
    )
    $('tourBooks').hidden = true
    $('tourStyle').parentElement.hidden = true
    $('tourShades').parentElement.hidden = !openings.some(
      (o) => o.type === 'window' || o.type === 'deck',
    )
  }
  if (query.get('quality') === 'native' || query.get('quality') === 'light') {
    look.quality = $('tourQuality').value = query.get('quality')
  }
  let beforeTV = ''
  function visit(spot) {
    beforeTV = ''
    if (!tour) {
      previousMode = mode
      if (inspection) fit()
      showTV = !demo || s.preset !== 'original'
      daylightUI.pause()
      const localTime = daylightUI.frame?.light.time
      const start = /^([01]\d|2[0-3]):[0-5]\d$/.test(requestedClock) ? requestedClock : localTime
      $('tourLight').value = start ? 'solar' : 'studio'
      $('tourShades').value = ['100', '50', '0'].includes(query.get('shades'))
        ? query.get('shades')
        : 'room'
      if (start) {
        const [h, m] = start.split(':').map(Number)
        $('tourMinutes').value = 60 * h + m
      }
      setSceneTime()
    }
    if (spot === 'television') showTV = true
    if (spot === 'lamp' && s.points['pine-table']?.hide) spot = 'hearth'
    if (spot === 'desk' && s.points.desk?.hide) spot = 'window'
    if (spot === 'tea' && s.points.cantilever?.hide) spot = 'settee'
    if (demo)
      $('tourSpot').querySelector('[value="window"]').textContent =
        s.north === 90 ? 'North window' : 'Window'
    if (demo)
      for (const [v, id] of [
        ['lamp', 'pine-table'],
        ['tea', 'cantilever'],
        ['desk', 'desk'],
      ]) {
        $('tourSpot').querySelector('[value="' + v + '"]').disabled = !!s.points[id]?.hide
      }
    tour = spot
    $('tourDoors').hidden = !doors || spot !== 'doors'
    $('tourTV').textContent = showTV ? 'Hide TV' : 'Show TV'
    $('tourPicture').parentElement.hidden = !showTV
    $('tourSpot').value = spot
    $('tour').hidden = false
    document.body.classList.add('touring')
    versus = false
    setMode('walk')
    canvas.focus({ preventScroll: true })
  }
  function exitTour() {
    photoMenu(false)
    tour = ''
    document.body.classList.remove('touring')
    $('tour').hidden = true
    setMode(previousMode)
    canvas.focus({ preventScroll: true })
  }
  $('tourExit').onclick = exitTour
  $('tourTV').onclick = () => {
    showTV = !showTV
    hangPictures()
    if (showTV) {
      // The wide lounge photograph is taken from just behind the stand.
      // Reveal the screen from a seat if it would be hidden from this angle.
      const face = screenFrame(s)
      const onScreen = new T.Vector3(...face.origin)
      const fromScreen = seat.position.clone().sub(onScreen)
      const facing = new T.Vector3(...face.normal)
      onScreen.project(seat)
      if (
        fromScreen.dot(facing) < 0.08 ||
        Math.max(Math.abs(onScreen.x), Math.abs(onScreen.y), Math.abs(onScreen.z)) > 1
      ) {
        const from = tour
        visit('television')
        beforeTV = from
        return
      }
    } else if (beforeTV && beforeTV !== 'television') return visit(beforeTV)
    barriers = walkObstacles(s, spec(), showTV)
    $('tourTV').textContent = showTV ? 'Hide TV' : 'Show TV'
    $('tourPicture').parentElement.hidden = !showTV
    updateBrightness()
    schedule()
  }
  $('tourSpot').onchange = (e) => visit(e.target.value)
  $('enterTour').onclick = () => visit('interior')
  $('tourBooks').onclick = () => $('books').click()
  $('walkIn').hidden = false
  $('walkIn').onclick = () => visit('interior')
  function loadGroup(name = 'audience', viewer = 0, camera = '2d') {
    tab = 'study'
    showLines = true
    $('scroll').scrollTop = 0
    act(() => {
      const { north, coverings, artMode, artHeight, kitchenDoors } = s
      s = preset(name)
      Object.assign(s, { artMode, artHeight, kitchenDoors })
      s.north = north
      s.coverings = coverings
      const person = s.people[viewer - 1]
      if (person) {
        useSeat(s, person.sofa, person.seat)
        s.selected = s.sofa
      }
    })
    fit()
    setMode(camera)
  }
  const refreshStudy = viewingPanel({
    state: () => s,
    label,
    chairs: () => sofas,
    act,
    screen: spec,
    view: setMode,
    showTab: (name) => document.querySelector('[data-tab="' + name + '"]').click(),
    loadGroup,
    reset: () => {
      resetWalk()
      sync()
    },
    resizeTV: changeSize,
    sizes,
    mount: (wall) => document.querySelector('[data-wall="' + wall + '"]').click(),
    limit: heightLimits,
    change(fn) {
      if (fn) {
        editStart ??= clone(s)
        fn()
        sync()
      } else {
        if (editStart) record(editStart)
        editStart = null
      }
    },
    sample: demo,
    W,
    D,
  })
  const refreshSound = bindSound({ dims, state: () => s, act })
  const { open: openPlan, refreshUnits: planUnits } = bindPlan({
    dims,
    room,
    state: () => s,
  })
  // The north reference is a standing view from the hall side toward
  // the pump and corner glazing. In a custom plan turn in place instead.
  function faceNorth() {
    if (mode !== 'walk') setMode('walk')
    northReference = demo && s.north === 90 && s.preset === 'original'
    if (northReference) {
      seat.position.set(2.42, 1.56, 3.78)
      resize()
    }
    seat.rotation.set(-0.17, -s.north * rad, 0, 'YXZ')
    schedule()
  }
  const daylightUI = bindSun({
    state: () => s,
    privateRoom: privateRoom || !!document.querySelector('meta[name=daylight-origin]'),
    dims,
    screen: spec,
    getViews: () => viewData,
    startAtNoon: query.get('time') === 'noon',
    initialTime: query.get('view') === 'sun' ? requestedClock : undefined,
    faceNorth,
    editCoverings(next) {
      if (next) {
        editStart ??= clone(s)
        s.coverings = next
      } else {
        if (editStart) record(editStart)
        editStart = null
      }
    },
    schedule,
    act,
    showSeat: () => {
      resetWalk()
      setMode('seat')
    },
  })
  // One value across the TV panel, daylight study and walkthrough. A drag
  // is one undo step, even when it previews dozens of levels.
  const levels = all('[data-brightness]').map((row) => {
    const id = row.dataset.brightness
    row.classList.add('slider', 'tvLevel')
    row.innerHTML = `<label for="${id}">TV brightness</label>
      <div><button type="button" aria-label="Reset TV brightness to ${standardBrightness}%" title="Reset to ${standardBrightness}%">Reset</button>
      <output aria-hidden="true" for="${id}"></output></div>
      <input type="range" min="0" max="100" step="1" id="${id}" title="Relative picture brightness">`
    const input = $(id),
      output = row.querySelector('output'),
      reset = row.querySelector('button')
    let before
    input.oninput = () => {
      before ??= clone(s)
      s.tvBrightness = input.valueAsNumber
      updateBrightness()
      schedule()
    }
    input.onchange = () => {
      if (before) record(before)
      before = null
    }
    reset.onclick = () => act(() => (s.tvBrightness = standardBrightness))
    return { row, input, output, reset }
  })
  function updateBrightness() {
    const label = s.tvBrightness + '%'
    for (const { row, input, output, reset } of levels) {
      const walkthrough = input.id === 'tourBrightness'
      if (walkthrough) row.hidden = !showTV || !look.picture
      input.value = s.tvBrightness
      input.setAttribute('aria-valuetext', label)
      input.style.setProperty('--pct', label)
      output.textContent = label
      reset.disabled = s.tvBrightness === standardBrightness
    }
  }
  function applyModel(tv) {
    if (!tv || tv.model === spec().model) return
    if (s.size !== tv.diagonal) compareSize = s.size
    act(() => {
      s.size = tv.diagonal
      s.model = tv.brand ? tv.model : undefined
    })
  }
  const tape = bindTape({ state: () => s, spec, changeSize, applyModel })
  const openComparison = bindComparison({
    getSolar: () => {
      daylightUI.pause()
      // A saved room can open directly in Compare, before Sun has drawn a frame.
      return (
        daylightUI.frame?.light ?? (s.coverings || privateRoom ? daylightUI.windows : undefined)
      )
    },
    state: () => s,
    dims,
    solids,
    spec,
    apply: applyModel,
  })
  const { open: openOptions, refreshUnits: optionUnits } = bindOptions({
    dims,
    room,
    state: () => s,
    label,
    demo,
    privateRoom,
    solids,
    screen: spec,
    openPlan,
    openComparison,
    daylightUI,
    select: (tab) => document.querySelector('[data-tab="' + tab + '"]').click(),
    apply: (option) => {
      act(() => {
        s = clone(option.state)
        s.selected = 'tv'
      })
      fit()
      tab = 'sun'
      $('scroll').scrollTop = 0
      setMode('3d')
    },
  })
  $('comparePlacement').onclick = openOptions
  const refreshPanel = bindSeating({
    state: () => s,
    act,
    chairIds: () => sofas,
    label,
    focus: inspect,
    screen: spec,
    W,
    D,
    tab: (name) => document.querySelector('[data-tab="' + name + '"]').click(),
    view(name) {
      if (name === 'reset') {
        resetWalk()
        sync()
      } else if (name === 'room') {
        if (inside()) setMode('3d')
        if (inspection) fit()
      } else setMode(name)
    },
  })
  for (const k of other.filter((k) => !speakers.includes(k))) {
    const item = document.createElement('label'),
      box = document.createElement('input')
    box.type = 'checkbox'
    box.dataset.vis = k
    item.append(box, label(k))
    $('visibility').append(item)
  }
  function togglePiece(k) {
    act(() => {
      if (P(k).hide) P(k).hide = false
      else removeFurniture(s, k, originalSeats)
    })
  }
  for (const b of all('[data-vis]')) b.onchange = () => togglePiece(b.dataset.vis)
  for (const b of all('[data-mode]')) b.onclick = () => setMode(b.dataset.mode)
  function changeSize(n) {
    if (n === s.size) return
    compareSize = s.size
    act(() => {
      resizeTV(s, n)
    })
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
        if (inside()) setMode('3d')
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
      s[id] = readSlider($(id))
      positionPair(s, W, D)
      sync()
    }
    $(id).onchange = () => {
      if (editStart) record(editStart)
      editStart = null
    }
  }
  $('cartSpec').href = cartSpec.source
  for (const [id, step] of [
    ['backCart', -0.1],
    ['forwardCart', 0.1],
  ])
    $(id).onclick = () =>
      act(() => {
        if (!s.cart) return
        s.selected = 'tv'
        roll(tv(), step, W, D, s.points)
      })
  for (const b of all('[data-wall]'))
    b.onclick = () =>
      act(() => {
        const next = b.dataset.wall
        s.selected = 'tv'
        if (next === supportCode(s)) return
        if (next === '1') {
          s.wall = true
          s.cart = false
          const t = tv()
          s.side = Object.entries({ back: t.z, right: W - t.x, left: t.x, front: D - t.z }).sort(
            (a, b) => a[1] - b[1],
          )[0][0]
          align()
        } else {
          if (s.wall) {
            const t = tv()
            t.a = mountBearing[s.side]
            if (s.swivel || s.tvTilt) {
              Object.assign(s, { swivel: 0, tvTilt: 0 })
              Object.assign(t, wallPose(s, spec(), dims, solids[s.side]))
            }
            ;[t.x, t.z] = local(t, 0, 0.24)
          }
          switchFloor(s, next === '2', spec(), W, D)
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
      if (inspection && tab !== 'room' && tab !== 'people') fit()
      if (tab === 'people' && sofas.includes(s.selected) && s.sofa !== s.selected)
        useSeat(s, s.selected, 0)
      if (tab === 'study') {
        showLines = true
        if (s.people.length && !s.people.some((v) => v.sofa === s.sofa && v.seat === s.seat))
          useSeat(s, s.people[0].sofa, s.people[0].seat)
        if (inside()) setMode('2d')
        else sync()
      } else if (['feng', 'vastu'].includes(tab)) setMode('2d')
      else if (tab === 'sound') {
        showLines = false
        if (s.audio === 'off') act(() => (s.audio = 'bar'))
        if (inside()) setMode('3d')
        else sync()
      } else sync()
    }
  $('guidePlan').onclick = () => setMode('2d')
  $('sofa').onchange = () =>
    act(() => {
      useSeat(s, $('sofa').value, 0)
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
      s.tvTilt = s.swivel = 0
      s.selected = 'tv'
      align(true)
      if (mode === '3d') fit()
    })
  function editSelected() {
    if (!inside() && !inspection && !P(s.selected).hide) placement.select(s.selected)
  }
  $('editAim').onclick = () => {
    if (!s.wall || drag) return
    if (tour) exitTour()
    if (inside()) setMode('3d')
    // The panel shortcut is reachable while zoomed in on another item.
    // Preserve the current view whenever the screen is already in frame.
    const camera = mode === '2d' ? top : orbit
    const centre = new T.Vector3(...screenFrame(s).origin).project(camera)
    if (inspection || Math.abs(centre.x) > 0.93 || Math.abs(centre.y) > 0.85) fit()
    s.selected = 'tv'
    sync()
    placement.select('tv', true)
    canvas.focus({ preventScroll: true })
  }
  $('object').onchange = () => {
    s.selected = $('object').value
    sync()
    editSelected()
  }
  for (const b of all('[data-furnish], [data-wall]')) b.addEventListener('click', editSelected)
  $('which').addEventListener('change', editSelected)
  $('hide2').onclick = () => togglePiece(s.selected)
  $('artMode').onchange = () => act(() => (s.artMode = $('artMode').value))
  $('preset').onchange = (e) => {
    if (!e.target.value) return
    if (Object.hasOwn(groupExamples, e.target.value)) return loadGroup(e.target.value)
    const occasion = gathering(e.target.value)
    act(() => {
      let before = s
      s = preset(e.target.value)
      if (doors) s.kitchenDoors = before.kitchenDoors
      if (demo && e.target.value !== 'original') {
        s.artMode = before.artMode
        s.artHeight = before.artHeight
      }
      if (occasion) {
        for (const k of ['north', 'freeEye', 'aisle', 'finishes']) s[k] = before[k]
        if (gathering(before.preset))
          for (const k of ['size', 'base', 'model', 'cabinet', 'cart', 'cartHeight'])
            s[k] = before[k]
        return
      }
      for (const k of [
        'north',
        'coverings',
        'freeEye',
        'aisle',
        'size',
        'base',
        'height',
        'model',
        'finishes',
      ])
        s[k] = before[k]
    })
    if (occasion) {
      tab = occasion.film ? 'study' : 'room'
      showLines = !!occasion.film
      straight = !occasion.film
      $('scroll').scrollTop = 0
    } else if (tab === 'sound') tab = 'setup'
    fit()
    sync()
    canvas.focus({ preventScroll: true })
  }
  $('reset').onclick = () => {
    if (Object.hasOwn(groupExamples, s.preset)) return loadGroup(s.preset)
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
      const field = $(id)
      if (Number.isFinite(field.valueAsNumber))
        act(() => {
          const point = P(s.selected)
          const value = units.fromShort(field.valueAsNumber)
          // Preserve the full precision of the unedited axis.
          move(id === 'xx' ? value : point.x, id === 'zz' ? value : point.z)
        })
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
    eye: (n) => setEye(s, n),
    personEye: (n) => setEye(s, n),
    personHeight: (n) => {
      const v = occupant(s)
      if (v) {
        v.height = Math.round(n * 1e6) / 1e4
        delete v.eye
      }
    },
    north: (n) => (s.north = n),
    aisle: (n) => (s.aisle = n),
    height2: (n) => (s[heightKey(s)] = n),
    artHeight: (n) => (s.artHeight = n),
  })) {
    $(id).oninput = () => {
      editStart ??= clone(s)
      fn(id === 'north' ? +$(id).value : readSlider($(id)))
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
    if (showLines && ['setup', 'people'].includes(tab)) {
      tab = 'study'
      $('scroll').scrollTop = 0
      sync()
      return
    }
    updateFields()
    schedule()
  }
  $('fit').onclick = $('backRoom').onclick = () => {
    if (mode === 'walk') return setMode(walkReturn)
    fit()
    sync()
  }
  function zoom(f) {
    if (mode === '2d') planScale = clamp(planScale * f, 0.72, 2.8)
    else orbit.zoom = clamp(orbit.zoom * f, 0.65, controls.maxZoom)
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
      } else if (mode === 'walk' && !e.ctrlKey) {
        e.preventDefault()
        const pixels = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? height : 1)
        travel(walkDelta(seat, -Math.sign(pixels), 0, 0, Math.min(0.19, Math.abs(pixels) * 0.001)))
      }
    },
    { passive: false },
  )
  window.onkeydown = (e) => {
    if (
      tour &&
      e.key === 'Escape' &&
      !$('roomPhoto').hidden &&
      !document.querySelector('dialog[open]')
    ) {
      e.preventDefault()
      photoMenu(false)
      return
    }
    if (
      document.querySelector('dialog[open]') ||
      ['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName)
    )
      return
    if (inside() && e.code === 'KeyG' && !(e.metaKey || e.ctrlKey || e.altKey || e.repeat)) {
      look.bounce = !look.bounce
      $('tourBounce').checked = look.bounce
      sun.shadow.needsUpdate = true
      schedule()
      return
    }
    if (tour && (e.key === 'Escape' || e.key === 'Home')) {
      if (e.key === 'Escape') exitTour()
      else {
        e.preventDefault()
        visit(tour)
      }
      return
    }
    if (tour && !e.key.startsWith('Arrow')) return
    if (mode === 'walk' && (e.key === 'Escape' || e.key === 'Home')) {
      e.preventDefault()
      setMode(walkReturn)
      return
    }
    if (drag?.kind) {
      if (e.key === 'Escape') placement.cancel()
      return
    }
    if (e.key === 'Escape' && placement.active) {
      placement.select(null)
      canvas.focus({ preventScroll: true })
      return
    }
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault()
      $(e.shiftKey ? 'redo' : 'undo').click()
      return
    }
    if (inspection && e.key === 'Escape') {
      fit()
      sync()
      return
    }
    if (mode !== '2d' && e.key === 'Home') {
      e.preventDefault()
      fit()
      sync()
      return
    }
    const direction = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' }[
      e.key
    ]
    if (direction && (mode === 'walk' || placement.visible)) {
      e.preventDefault()
      if (mode === 'walk') {
        const step = e.shiftKey ? 180 : 18
        turnHead(
          seat,
          direction === 'left' ? -step : direction === 'right' ? step : 0,
          direction === 'up' ? -step : direction === 'down' ? step : 0,
          height,
        )
        schedule()
      } else placement.nudge(direction, e.shiftKey)
    }
  }
  const plane = new T.Plane(new T.Vector3(0, 1, 0), 0)
  function intersect(e, y = 0) {
    plane.constant = -y
    ray.setFromCamera(pointerNDC(e, canvas.getBoundingClientRect()), cam)
    return ray.ray.intersectPlane(plane, new T.Vector3())
  }
  // All object writes start on an explicit handle. Ray casting on the
  // canvas chooses a target only after the pointer has been released.
  function wallAxis() {
    const along = ['left', 'right'].includes(s.side) ? 'z' : 'x'
    const from = V(pos(tv()), s.centre),
      to = from.clone()
    to[along] += 1
    from.project(cam)
    to.project(cam)
    const axis = [((to.x - from.x) * width) / 2, ((from.y - to.y) * height) / 2]
    return { along, axis }
  }
  function adjustAim(action, large = false) {
    if (!s.wall || s.selected !== 'tv' || drag || inside() || inspection) return
    const step = large ? 5 : 1
    act(() => {
      if (action === 'seat')
        Object.assign(s, aimAtSeat(s, spec(), dims, solids[s.side], metrics.eye))
      else if (action === 'flat') s.swivel = s.tvTilt = 0
      else {
        const dx = action === 'left' ? -step : action === 'right' ? step : 0
        const dy = action === 'up' ? -step : action === 'down' ? step : 0
        Object.assign(s, readAim({ swivel: s.swivel + dx, tvTilt: s.tvTilt + dy }))
      }
    })
  }
  function nudge(direction, large) {
    if (!placement.active || inside() || inspection || drag) return
    const horizontal = direction === 'right' ? 1 : direction === 'left' ? -1 : 0
    const vertical = direction === 'up' ? 1 : direction === 'down' ? -1 : 0
    const d = units.nudge(large)
    act(() => {
      const p = P(s.selected)
      if (s.selected === 'tv' && s.wall) {
        if (vertical) s.height += d * vertical
        if (horizontal) {
          const { along, axis } = wallAxis()
          p[along] += d * horizontal * wallDirection(axis).sign
        }
      } else {
        const right = new T.Vector3().setFromMatrixColumn(cam.matrixWorld, 0).setY(0).normalize()
        move(
          p.x + d * (right.x * horizontal + right.z * vertical),
          p.z + d * (right.z * horizontal - right.x * vertical),
        )
      }
    })
  }
  function startEdit(kind, e) {
    if (drag || !placement.visible || inside() || inspection) return false
    const origin = intersect(e)
    if (!origin && kind === 'move' && !(s.wall && s.selected === 'tv')) return false
    stopMovement()
    taps.cancel()
    const scale = (height * cam.zoom) / (cam.top - cam.bottom)
    const wall = s.wall && s.selected === 'tv'
    drag = {
      id: e.pointerId,
      kind,
      before: clone(s),
      origin,
      scale,
      wall: wall ? wallAxis() : null,
      x: e.clientX,
      y: e.clientY,
      vertical: Math.abs(cam.matrixWorld.elements[5]) * scale,
    }
    controls.enabled = false
    return true
  }
  function dragEdit(e) {
    if (!drag?.kind || drag.id !== e.pointerId) return
    const dx = e.clientX - drag.x,
      dy = e.clientY - drag.y
    if (!drag.moved && Math.hypot(dx, dy) < (e.pointerType === 'touch' ? 6 : 3)) return
    const { before, kind, wall, scale } = drag,
      origin = before.points[before.selected]
    drag.moved = true
    if (kind === 'turn') {
      // A screen-space dial remains usable even with the camera edge-on.
      const delta = Math.round(dx * (e.pointerType === 'touch' ? 1.5 : 1))
      rotate(origin.a - delta, e.shiftKey, origin)
    } else if (kind === 'swivel' || kind === 'tilt') {
      const speed = e.pointerType === 'touch' ? 2 : 3
      s.swivel = clamp(
        before.swivel + (kind === 'swivel' ? Math.round(dx / speed) : 0),
        -swivelLimit,
        swivelLimit,
      )
      s.tvTilt = clamp(
        before.tvTilt + (kind === 'tilt' ? Math.round(dy / speed) : 0),
        -tiltLimit,
        tiltLimit,
      )
      // Recompute from the grab position to avoid creeping when the
      // projected width brushes the end of the wall.
      tv()[wall.along] = origin[wall.along]
      s.height = before.height
    } else if (kind === 'lift') {
      const next = before.height + heightChange(dy, drag.vertical, scale)
      s.height = dy === 0 ? before.height : units.fromShort(units.shortNumber(next))
    } else if (wall) {
      const next = origin[wall.along] + slideDistance(dx, dy, wall.axis, scale)
      tv()[wall.along] = round(next)
    } else {
      const q = intersect(e)
      if (!q) return
      move(round(origin.x + q.x - drag.origin.x), round(origin.z + q.z - drag.origin.z))
    }
    sync()
  }
  function endEdit(e) {
    if (!drag?.kind || drag.id !== e.pointerId) return false
    const { before, moved } = drag
    drag = null
    controls.enabled = mode === '3d'
    if (e.type !== 'pointerup') {
      s = before
      sync()
      return false
    }
    if (moved) {
      record(before)
      placement.update(s, label(s.selected), true)
      schedule()
    }
    return !moved
  }
  function selectAt(e) {
    const q = intersect(e)
    if (mode === '2d') {
      if (!q) return
      const leaf = doors && planLeaf(doors.pair, q.x, q.z)
      if (leaf) return tapDoor(leaf)
    }
    const hits = ray.intersectObjects(
      [
        ...(doors && doors.group.visible ? [doors.group] : []),
        ...actors,
        ...other.filter((k) => !P(k).hide && objects[k].visible).map((k) => objects[k]),
        ...Object.values(sets).filter((o) => o.visible),
      ],
      true,
    )
    let k, actor
    for (const hit of hits) {
      if (!visibleHit(hit)) continue
      if (hit.object.userData.door) return tapDoor(hit.object.userData.door)
      let obj = hit.object
      while (obj && !obj.userData.move) obj = obj.parent
      if (obj) {
        if (obj.userData.person) actor = obj.userData
        k = obj.userData.move
        break
      }
    }
    if (mode === '2d' && distance([q.x, q.z], tv()) < 0.085) {
      k = 'tv'
      actor = undefined
    }
    // The overlay is transparent to pointer capture. A pin selects its occupant even above another object.
    const hitPin = all('#guides .eyePin')
      .reverse()
      .find((pin) => {
        const box = pin.getBoundingClientRect()
        return (
          Math.hypot(e.clientX - box.left - box.width / 2, e.clientY - box.top - box.height / 2) <=
          Math.max(box.width / 2, e.pointerType === 'touch' ? 16 : 12)
        )
      })
    if (hitPin) {
      actor = viewData.rows[+hitPin.dataset.eye - 1]
      k = actor.sofa
      tab = 'study'
    }
    if (!k) {
      placement.select(null)
      return
    }
    s.selected = k
    if (actor) {
      useSeat(s, k, actor.seat)
      if (tab !== 'study') tab = 'people'
      $('scroll').scrollTop = 0
    } else if (tab === 'people' && sofas.includes(k)) useSeat(s, k, 0)
    else if (tab === 'study' && sofas.includes(k) && s.sofa !== k) {
      const onSeat = s.people.find((v) => v.sofa === k)
      if (!s.people.length || onSeat) useSeat(s, k, onSeat?.seat ?? 0)
    }
    placement.select(k)
    sync()
  }
  canvas.addEventListener(
    'pointermove',
    (e) => {
      if (taps.pending(e)) e.stopImmediatePropagation()
    },
    true,
  )
  canvas.addEventListener(
    'pointerup',
    (e) => {
      if (taps.finish(e) && !inside() && !inspection) selectAt(e)
    },
    true,
  )
  for (const event of ['pointercancel', 'lostpointercapture', 'wheel'])
    canvas.addEventListener(event, taps.cancel)
  window.addEventListener('blur', () => {
    taps.cancel()
    placement.cancel()
  })
  canvas.addEventListener(
    'pointerdown',
    (e) => {
      if (drag || !e.isPrimary) taps.cancel()
      if (
        drag ||
        inspection ||
        document.pointerLockElement === canvas ||
        (e.button !== 0 && e.button !== 2)
      )
        return
      const secondary = e.button === 2 || (e.ctrlKey && e.pointerType === 'mouse')
      if (secondary && mode === '3d') {
        taps.cancel()
        return
      }
      canvas.focus({ preventScroll: true })
      if (tab === 'sun') intersect(e)
      const shade =
        !secondary &&
        !tour &&
        tab === 'sun' &&
        mode !== '2d' &&
        daylightUI.frame &&
        drawSun.grab(ray, daylightUI.frame.light)
      if (
        shade &&
        !tourTVBlocking(shade.distance) &&
        !ray
          .intersectObjects(
            [...actors, ...other.filter((k) => objects[k].visible).map((k) => objects[k])],
            true,
          )
          .some(
            (hit) =>
              hit.distance < shade.distance && visibleHit(hit) && !hit.object.material.transparent,
          )
      ) {
        stopMovement()
        drag = { shade }
      } else if (mode === 'walk')
        drag = { walk: true, lastX: e.clientX, lastY: e.clientY, secondary }
      else if (mode === 'seat')
        drag = {
          look: startLook(pointerNDC(e, canvas.getBoundingClientRect()), seat, sideAngle, pitch),
          secondary,
        }
      else {
        taps.begin(e)
        // OrbitControls owns all 3D drags, even over a selected object.
        if (mode === '3d') return
        drag = { pan: [...pan] }
      }
      drag.id = e.pointerId
      drag.x = e.clientX
      drag.y = e.clientY
      controls.enabled = false
      canvas.setPointerCapture(e.pointerId)
      canvas.style.cursor = drag.shade?.cursor ?? 'grabbing'
      e.stopImmediatePropagation()
    },
    true,
  )
  canvas.onpointermove = (e) => {
    if (!drag || drag.id !== e.pointerId) return
    const dx = e.clientX - drag.x,
      dy = e.clientY - drag.y
    if (Math.hypot(dx, dy) >= 5) drag.travelled = true
    if (drag.shade) {
      ray.setFromCamera(pointerNDC(e, canvas.getBoundingClientRect()), cam)
      const open = drag.shade.at(ray.ray)
      if (open != null) daylightUI.adjustCover(drag.shade.id, open)
    } else if (drag.pan) {
      const box = canvas.getBoundingClientRect()
      const step = (top.top - top.bottom) / box.height
      pan = [
        clamp(drag.pan[0] - (dx * (top.right - top.left)) / box.width, -W / 2, W / 2),
        clamp(drag.pan[1] - dy * step, -D / 2, D / 2),
      ]
      resize()
    } else if (drag.walk) {
      turnHead(seat, e.clientX - drag.lastX, e.clientY - drag.lastY, height)
      drag.lastX = e.clientX
      drag.lastY = e.clientY
      schedule()
    } else if (drag.look) {
      const look = dragLook(pointerNDC(e, canvas.getBoundingClientRect()), seat, drag.look)
      sideAngle = look.yaw
      pitch = look.pitch
      schedule()
    }
  }
  function tourTVBlocking(d) {
    if (tour && !showTV) return false
    const tvHit = ray
      .intersectObjects(
        Object.values(sets).filter((o) => o.visible),
        true,
      )
      .find(visibleHit)
    return tvHit && tvHit.distance < d
  }
  function release(e) {
    if (!drag || drag.id !== e.pointerId) return
    if (drag.shade) daylightUI.finishCover()
    if (
      !drag.shade &&
      inside() &&
      e.type === 'pointerup' &&
      (browse || doors) &&
      !drag.secondary &&
      !drag.travelled &&
      Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 5
    ) {
      const rect = canvas.getBoundingClientRect()
      ray.setFromCamera(
        {
          x: (2 * (e.clientX - rect.left)) / rect.width - 1,
          y: 1 - (2 * (e.clientY - rect.top)) / rect.height,
        },
        cam,
      )
      // Check the closest visible surface first, including furniture that
      // may have been moved between the viewer and the doors.
      const hit = ray.intersectObjects([model, ...actors], true).find(visibleHit)
      if (hit && !tourTVBlocking(hit.distance)) {
        if (hit.object.userData.door) tapDoor(hit.object.userData.door)
        else if (browse) {
          for (let node = hit.object; node; node = node.parent)
            if (node === objects.bookshelf) {
              browse(hit.object.userData.slot)
              break
            }
        }
      }
    }
    drag = null
    canvas.style.cursor = 'grab'
    controls.enabled = mode === '3d'
  }
  canvas.onpointerup = canvas.onpointercancel = canvas.onlostpointercapture = release
  function download(name, data) {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(
      new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }),
    )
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
            (v.wall ? 'wall' : v.cart ? 'wheels' : 'console') +
            ' · ' +
            distanceText(sight(v, v.points[v.sofa], v.points.tv, device(v, kit.specs)).dist)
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
    download('TV-Room-' + s.size + '.json', {
      studio: 1,
      room: demo ? 'showcase' : room.id,
      layout: s,
    })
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
      $('storage').textContent =
        'Choose a layout made with Save file. The file must match this room.'
    }
  }
  new ResizeObserver(resize).observe(area)

  bindUnitControls(() => {
    planUnits()
    optionUnits()
    sound.sync(s, metrics)
    report()
    schedule()
  })
  optionUnits()
  const initial = query.get('view')
  if (!initial && gathering(s.preset) && !gathering(s.preset).film) tab = 'room'
  if (demo && ['feng', 'vastu'].includes(initial)) {
    tab = initial
    mode = '2d'
  }
  if (initial === 'plan') mode = '2d'
  if (
    initial === 'seat' ||
    (studyLight && (studyLight.fittings || query.get('camera') === 'seat'))
  ) {
    const visitor = s.people[Number(query.get('viewer')) - 1]
    if (visitor) useSeat(s, visitor.sofa, visitor.seat)
    mode = 'seat'
  }
  if (initial === 'sound') {
    tab = 'sound'
    s.audio = 'pair'
    positionPair(s, W, D)
  }
  if (initial === 'compare') {
    mode = 'seat'
    versus = true
  }
  if (initial === 'chair') {
    tab = 'room'
    s.selected =
      Object.keys(s.points).find((k) => P(k).kind === 'leaf') || placeFurniture(s, 'leaf', W, D)
    useSeat(s, s.selected, 0)
  }
  if (initial === 'people') tab = 'people'
  if (['sun', 'room', 'dimensions'].includes(initial)) tab = initial === 'sun' ? 'sun' : 'room'
  if (
    initial === 'sightlines' ||
    initial === 'views' ||
    (!initial && Object.hasOwn(groupExamples, s.preset))
  ) {
    tab = 'study'
    mode = query.get('camera') === '3d' ? '3d' : '2d'
    showLines = true
    const visitor = s.people[Number(query.get('viewer')) - 1]
    if (visitor) {
      useSeat(s, visitor.sofa, visitor.seat)
      s.selected = s.sofa
      if (query.get('camera') === 'seat') mode = 'seat'
    }
  }
  controls.enabled = mode === '3d'
  fit()
  if (
    mode === 'seat' &&
    (query.get('look') === 'forward' || (gathering(s.preset) && !gathering(s.preset).film))
  )
    straight = true
  if (studyLight?.fittings) {
    // Show the lights over the TV and the wall beside it in one view.
    // "Look at TV" returns to the normal viewing angle for size comparisons.
    lightingView = straight = true
    pitch = 16 * rad
    resize()
  }
  sync()
  if (initial === 'chair') inspect()
  if (demo ? hasView(initial) : Object.hasOwn(planViews, initial)) visit(initial)
  else if (query.get('camera') === 'north') faceNorth()
  else if (initial === 'walk' || query.get('camera') === 'walk') setMode('walk')
  render()
  $('loading').hidden = true
  canvas.dataset.ready = 'true'
  if (initial === 'picker' || query.get('compare') === 'tv') openComparison()
  if (initial === 'dimensions') openPlan()
  if (initial === 'measure') tape.open()
  if (initial === 'options') openOptions()
  if (demo && objects.bookshelf) {
    const direct = ['books', 'covers', 'reading'].includes(initial) || query.has('book')
    const button = $('books')
    button.hidden = false
    let opening = false
    button.onclick = () => {
      if (browse) browse()
      else {
        opening = true
        button.disabled = true
      }
    }
    const pending = import('./library.js').then(({ library }) =>
      library(objects.bookshelf, privateRoom, schedule),
    )
    try {
      browse = await pending
      button.disabled = false
      if (direct || opening)
        browse(
          query.has('book') ? Number(query.get('book')) : -1,
          initial === 'covers' ? 'covers' : initial === 'reading' ? 'saved' : 'spines',
        )
    } catch (err) {
      console.error(err)
      button.disabled = true
      button.title = 'Could not load the collection'
    }
  }
}
start().catch((error) => {
  console.error(error)
  $('loading').textContent = 'The 3D room could not start. Enable WebGL 2 and reload.'
})
