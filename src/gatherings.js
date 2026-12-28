import { chairPlaces, furniture, useSeat } from './seats.js'
import { coveringsFor } from './window-light.js'

// Shared reference points in the example lounge. The TV, mirror and bookshelf
// stay put. x runs north, z runs east. Yaw is measured from east towards north.
const anchor = { tv: [0.21, 2.14, 90], bookshelf: [2.66, 5.17, 180], mirror: [4.81, 2.71, 270] }
const windows = { leaf1: [3.57, 0.63, 86], leaf2: [3.57, 1.95, 94], marble: [3.74, 1.29, 90] }
const daytime = {
  ...anchor,
  ...windows,
  emerald: [2.54, 2.14, 270],
  coral: [0.97, 0.49, 0],
  'pine-table': [1.33, 2.15, 90],
  ottoman: [3.57, 2.73, 90],
  stool1: [3.57, 3.34, 90],
  cantilever: [2.56, 3.58, 270],
}
const pair = {
  ...daytime,
  'pine-table': [0.34, 3.6, 90],
  ottoman: [1.62, 2.72, 90],
  stool1: [1.62, 1.58, 90],
}
const circle = {
  ...anchor,
  emerald: [4.09, 2.39, 268],
  coral: [2.5, 0.53, 0],
  leaf1: [0.8, 0.69, 49],
  leaf2: [0.67, 3.55, 124],
  dining1: [2.43, 3.85, 180],
  dining2: [3.21, 3.76, 207],
}
const sofas = ['emerald', 'coral']
const chairs = ['leaf1', 'leaf2']
const lounge = [...sofas, ...chairs]
const ring = [...lounge, 'dining1', 'dining2', 'dining3']

export const gatherings = {
  daytime: { title: 'Reading by the window', places: daytime, seated: chairs },
  readDesk: {
    title: 'Reading with a desk',
    places: {
      ...daytime,
      desk: [3.55, 3.25, 0],
      ottoman: [0.32, 3.39, 90],
      stool1: [0.32, 3.87, 90],
    },
    seated: chairs,
  },
  coffee: {
    title: 'Coffee for six',
    places: { ...daytime, leaf2: [1.04, 3.73, 163], marble: [0.34, 3.67, 0] },
    seated: [...sofas, 'leaf2'],
  },
  pair: { title: 'Film · main sofa', places: pair, seated: ['emerald'], film: true },
  four: {
    title: 'Film · four seats',
    places: { ...pair, leaf2: [1.81, 3.66, 244], cantilever: [3.53, 3.92, 0] },
    seated: ['emerald', 'leaf2'],
    film: true,
  },
  five: {
    title: 'Film · both sofas',
    places: {
      ...anchor,
      ...windows,
      emerald: [2.46, 3.04, 264],
      coral: [2.07, 0.97, 280],
      'pine-table': [0.34, 0.65, 90],
      cantilever: [0.37, 3.48, 90],
      ottoman: [1.52, 2.55, 90],
      stool1: [1.1, 1.16, 90],
    },
    seated: sofas,
    film: true,
  },
  eight: {
    title: 'Film · eight with a cushion',
    places: {
      ...anchor,
      emerald: [3.34, 2.06, 257],
      coral: [1.9, 1, 309],
      leaf1: [2.94, 3.57, 253],
      leaf2: [1.51, 3.37, 212],
      floor1: [2.15, 2.47, 267],
    },
    seated: [...lounge, 'floor1'],
    film: true,
  },
  ten: {
    title: 'Film · ten with cushions',
    places: {
      ...anchor,
      emerald: [3.17, 3.01, 270],
      coral: [3.16, 1.05, 270],
      leaf1: [1.72, 0.66, 305],
      leaf2: [1.72, 3.62, 235],
      floor1: [2.13, 2.14, 270],
      floor2: [2.13, 1.52, 270],
      floor3: [2.13, 2.76, 270],
    },
    seated: [...lounge, 'floor1', 'floor2', 'floor3'],
    film: true,
  },
  extra: {
    title: 'Film · nine on furniture',
    places: {
      ...anchor,
      emerald: [2.76, 3.09, 270],
      coral: [3.9, 1.83, 270],
      love: [2.73, 0.98, 270],
      leaf1: [1.44, 0.9, 340],
      leaf2: [1.49, 3.42, 204],
    },
    seated: [...lounge, 'love'],
    film: true,
  },
  circle10: {
    title: 'Conversation · ten',
    places: { ...circle, dining3: [0.9, 2.11, 90] },
    seated: ring,
  },
  circle12: {
    title: 'Conversation · twelve',
    places: {
      ...circle,
      dining3: [0.92, 1.75, 78],
      dining4: [0.91, 2.53, 105],
      dining5: [3.95, 0.7, 315],
    },
    seated: [...ring, 'dining4', 'dining5'],
  },
  yoga: {
    title: 'Space for yoga',
    places: { ...daytime, 'pine-table': [0.34, 3.6, 90], yoga: [1.34, 2.4, 0] },
    seated: [],
  },
}

export function gathering(name) {
  return Object.hasOwn(gatherings, name) ? gatherings[name] : undefined
}
export function hostLayout(s, name, dims) {
  const { places, seated, film } = gathering(name)
  Object.assign(s, {
    preset: name,
    wall: false,
    side: 'left',
    base: 0.64,
    cabinet: 1.8,
    size: 65,
    model: 'OLED65C66LA.ANR',
    people: [],
    coverings: coveringsFor(dims),
    roomLights: name.startsWith('circle'),
    tvBrightness: film ? 65 : 0,
  })
  if (film) for (const c of s.coverings) if (c) c.open = 0
  for (const [id, p] of Object.entries(s.points))
    if (p.h > 0.05 && !id.startsWith('curtain-')) p.hide = true
  const ids = {}
  let count = 0
  for (const [alias, [x, z, a]] of Object.entries(places)) {
    let id = alias
    if (!s.points[id]) {
      id = 'added_' + ++count
      const kind = alias.replace(/\d+$/, '')
      const { w, d, h, cushion } = furniture[kind]
      s.points[id] = { kind, w, d, h, cushion, y: 0 }
    }
    ids[alias] = id
    Object.assign(s.points[id], { x, z, a, hide: false })
  }
  s.points.coral.places = 2
  s.points.emerald.places = 3
  // Fixed sample heights make the same seat comparable across film layouts.
  const heights = [172, 171, 177, 169, 178, 174, 169, 170, 166, 165, 179, 167]
  for (const alias of seated) {
    const sofa = ids[alias]
    for (const seat of chairPlaces(s.points[sofa]))
      s.people.push({ sofa, seat, height: heights[s.people.length], profile: 'guest' })
  }
  useSeat(s, ids[seated[0]] || 'emerald', 0)
  s.selected = film ? 'tv' : s.sofa
  return s
}
