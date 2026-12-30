import { clamp, constrain, intersects, norm, deg, rad } from './study.mjs'

// All shop dimensions are starting estimates, in metres, including the arms.
export const furniture = {
  leaf: { label: 'Coral wingback', w: 0.82, d: 0.9, h: 1.1, cushion: 0.45, places: 1 },
  high: { label: 'High-back chair', w: 0.78, d: 0.85, h: 1.06, cushion: 0.44, places: 1 },
  love: { label: 'Sand loveseat', w: 1.66, d: 0.86, h: 0.88, cushion: 0.45, places: 2 },
  couch: { label: 'Sand sofa', w: 2.04, d: 0.91, h: 0.89, cushion: 0.45, places: 3 },
  dining: { label: 'Dining chair', w: 0.5, d: 0.52, h: 0.88, cushion: 0.45, places: 1 },
  floor: { label: 'Floor cushion', w: 0.58, d: 0.56, h: 0.41, cushion: 0.09, places: 1 },
  stool: { label: 'Footstool', w: 0.42, d: 0.37, h: 0.35, cushion: 0, places: 0 },
  yoga: { label: 'Yoga mat', w: 0.7, d: 1.85, h: 0.01, cushion: 0, places: 0 },
}

// Biomechanical posture kinematics: torso recline angle, resting downward gaze
// line-of-sight (ISO 9241-5 / Menozzi -12 deg upright), and head back-shift.
export const POSTURES = Object.freeze({
  upright: { id: 'upright', label: 'Upright', reclineDeg: 6, restingGazeDeg: -12, backShift: 0 },
  lounging: {
    id: 'lounging',
    label: 'Lounging',
    reclineDeg: 18,
    restingGazeDeg: -4,
    backShift: 0.045,
  },
  reclined: {
    id: 'reclined',
    label: 'Reclined',
    reclineDeg: 30,
    restingGazeDeg: 6,
    backShift: 0.11,
  },
})

export function postureFor(person) {
  const key = person?.posture
  return key && Object.hasOwn(POSTURES, key) ? POSTURES[key] : POSTURES.upright
}

export function restingGaze(person) {
  return postureFor(person).restingGazeDeg
}

// Static foam / seat cushion deflection under ~500 N seated ischial load.
export function cushionDeflection(id, chair = {}) {
  const kind = chair.kind
  if (kind === 'yoga') return 0
  if (kind === 'dining' || (typeof id === 'string' && id.startsWith('chair-'))) return 0.008
  if (kind === 'stool') return 0.015
  if (kind === 'floor' || id === 'cushions' || (chair.cushion != null && chair.cushion <= 0.2))
    return 0.02
  return 0.048
}

// Share limits between editing and import. Low cushions change eye height.
export function sizeLimits(p, W, D) {
  const floor = p.kind === 'floor',
    mat = p.kind === 'yoga',
    stool = p.kind === 'stool'
  return {
    w: [stool ? 0.25 : p.kind ? 0.45 : 0.5, Math.min(3.5, W, D)],
    d: [stool ? 0.25 : p.kind ? 0.4 : 0.45, Math.min(mat ? 2.4 : 1.6, W, D)],
    h: mat
      ? [0.005, 0.03]
      : stool
        ? [0.15, 0.65]
        : [Math.max(floor ? 0.26 : 0.65, p.cushion + 0.2), 1.65],
    cushion: mat || stool ? [0, 0] : [floor ? 0.05 : 0.3, Math.min(floor ? 0.25 : 0.65, p.h - 0.2)],
  }
}
export const profiles = {
  mum: { name: 'Mum', height: 165 },
  dad: { name: 'Dad', height: 180 },
  guest: { name: 'Guest', height: 170 },
}
export const places = [1, 0, -1]
export const placeName = (seat) => ['Left', 'Centre', 'Right'][1 - seat]
export const seatCount = (p) => p.places ?? furniture[p.kind]?.places ?? (p.w < 1.15 ? 1 : 3)
export function chairPlaces(p) {
  const count = seatCount(p)
  return count === 0 ? [] : count === 1 ? [0] : count === 2 ? [1, -1] : places
}
export const seatOffset = (chair, seat) => chair.w * (seatCount(chair) === 3 ? 0.27 : 0.213) * seat
export const occupant = (s, sofa = s.sofa, seat = s.seat) =>
  s.people.find((p) => p.sofa === sofa && p.seat === seat)
export const cushionHeight = (id, p) =>
  p.cushion ?? (id === 'coral' ? 0.48 : id === 'emerald' ? 0.42 : 0.45)

// Anthropometric seated eye height: compressed seat reference point + erect
// sitting eye height (0.435 * stature) foreshortened by cos(reclineAngle).
export function seatedEye(person, chair) {
  if (person.eye != null) return person.eye
  const crown = cushionHeight(person.sofa, chair)
  const compressed = Math.max(0, crown - cushionDeflection(person.sofa, chair))
  const { reclineDeg } = postureFor(person)
  const torsoEye = (person.height / 100) * 0.435 * Math.cos(reclineDeg * rad)
  return Math.round((compressed + (chair.y || 0) + torsoEye) * 100) / 100
}

export function useSeat(s, sofa, seat) {
  s.sofa = sofa
  const slots = chairPlaces(s.points[sofa])
  s.seat = slots.includes(seat) ? seat : (slots.find((i) => occupant(s, sofa, i)) ?? slots[0])
  const viewer = occupant(s)
  s.eye = viewer ? seatedEye(viewer, s.points[sofa]) : s.freeEye
}
export function setEye(s, metres) {
  const viewer = occupant(s)
  if (viewer) viewer.eye = metres
  else s.freeEye = metres
  s.eye = metres
}
export const seatIds = (s, original) =>
  [...original, ...Object.keys(s.points).filter((k) => s.points[k].kind)].filter(
    (k) => !s.points[k].hide && seatCount(s.points[k]) > 0,
  )
export function addViewer(s, profile, ids) {
  // Try the highlighted seat, then the same sofa, then the other available seats.
  const order = [s.sofa, ...ids.filter((id) => id !== s.sofa)]
  for (const id of order) {
    const chair = s.points[id]
    const options = [...new Set([s.seat, 0, 1, -1])].filter((i) => chairPlaces(chair).includes(i))
    for (const seat of options) {
      if (occupant(s, id, seat)) continue
      const p = { profile, height: profiles[profile].height, sofa: id, seat }
      s.people.push(p)
      useSeat(s, id, seat)
      s.selected = id
      return p
    }
  }
}
export function moveViewer(s, viewer, id, seat) {
  if (!s.points[id] || s.points[id].hide || occupant(s, id, seat)) return
  if (!chairPlaces(s.points[id]).includes(seat)) return
  Object.assign(viewer, { sofa: id, seat, eye: undefined })
  useSeat(s, id, seat)
  s.selected = id
}
export function removeFurniture(s, id, original) {
  const ids = seatIds(s, original).filter((k) => k !== id)
  if (!ids.length || id === 'tv') return
  s.people = s.people.filter((p) => p.sofa !== id)
  if (id === s.sofa) useSeat(s, ids[0], 0)
  if (s.points[id].kind) {
    delete s.points[id]
    if (s.selected === id) s.selected = 'tv'
  } else s.points[id].hide = true
}
export function placeFurniture(s, kind, W, D) {
  const ref = furniture[kind]
  const t = s.points.tv
  const taken = Object.values(s.points).filter((p) => !p.hide && p.h > 0.05)
  let id = 1
  while (s.points['added_' + id]) id++
  const key = 'added_' + id
  const p = {
    x: W * 0.5,
    y: 0,
    z: D * 0.65,
    a: 0,
    w: ref.w,
    d: ref.d,
    h: ref.h,
    cushion: ref.cushion,
    kind,
    hide: false,
  }
  // Search on the room plane. Prefer a free spot with the TV in front of the seat.
  let best = Infinity,
    chosen
  for (let i = 1; i < 26; i++)
    for (let j = 1; j < 26; j++) {
      const x = (W * i) / 26,
        z = (D * j) / 26
      const facing = norm(Math.round((Math.atan2(t.x - x, t.z - z) * deg) / 5) * 5)
      for (const a of [facing, norm(t.a + 180)]) {
        const candidate = { ...p, x, z, a }
        constrain(candidate, W, D)
        let score =
          (candidate.x - W * 0.48) ** 2 + (candidate.z - D * 0.65) ** 2 + (a === facing ? 0 : 0.28)
        if (score >= best) continue
        for (const q of taken) {
          if (intersects(candidate, q, -0.045)) score += intersects(candidate, q) ? 200 : 2
        }
        if (score < best) {
          best = score
          chosen = candidate
        }
      }
    }
  s.points[key] = chosen
  s.selected = key
  return key
}

export function restoreSeating(target, saved, original, W, D) {
  for (const [id, p] of Object.entries(saved.points)) {
    if (!/^added_[1-9]\d*$/.test(id) || target.points[id]) continue
    if (
      !p ||
      !Object.hasOwn(furniture, p.kind) ||
      ![p.w, p.h, p.d, p.cushion].every(Number.isFinite)
    )
      throw Error('Invalid furniture')
    const chair = {
      kind: p.kind,
      x: 0,
      y: 0,
      z: 0,
      a: 0,
      cushion: 0,
      hide: false,
    }
    const limits = sizeLimits(chair, W, D)
    for (const key of ['w', 'd', 'h']) chair[key] = clamp(p[key], ...limits[key])
    chair.cushion = clamp(p.cushion, ...sizeLimits(chair, W, D).cushion)
    target.points[id] = chair
  }
  if (target.points.coral && saved.points.coral?.places === 2) target.points.coral.places = 2
  const ids = seatIds(target, original)
  if (
    !ids.includes(saved.sofa) ||
    !Object.hasOwn(target.points, saved.selected) ||
    !chairPlaces(target.points[saved.sofa]).includes(saved.seat)
  )
    throw Error('Invalid seating selection')
  target.freeEye = Number.isFinite(saved.freeEye)
    ? clamp(saved.freeEye, 0.7, 1.65)
    : clamp(saved.eye, 0.7, 1.65)
  for (const v of saved.people ?? []) {
    if (
      !v ||
      !ids.includes(v.sofa) ||
      !places.includes(v.seat) ||
      !Object.hasOwn(profiles, v.profile) ||
      !Number.isFinite(v.height) ||
      occupant(target, v.sofa, v.seat)
    )
      throw Error('Invalid viewer')
    if (!chairPlaces(target.points[v.sofa]).includes(v.seat)) throw Error('Invalid chair position')
    const restored = {
      profile: v.profile,
      sofa: v.sofa,
      seat: v.seat,
      height: clamp(v.height, 100, 210),
      eye: Number.isFinite(v.eye) ? clamp(v.eye, 0.7, 1.65) : undefined,
    }
    if (v.posture && Object.hasOwn(POSTURES, v.posture)) restored.posture = v.posture
    if (typeof v.primary === 'boolean') restored.primary = v.primary
    target.people.push(restored)
  }
}
