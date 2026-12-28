import { checkRoom } from './validate.js'
import { units } from './units.js'
export const storageKey = 'tv-room-custom-v1'
export const walls = { back: 'Top', right: 'Right', front: 'Bottom', left: 'Left' }
export const metres = (n) => Math.round(n * 1000) / 1000

// Reconstruct the room from dimensions only. Ignore arbitrary scene assets,
// labels and HTML in browser storage.
export function createPlan({ width, depth, height, openings }) {
  if (
    ![width, depth, height].every(Number.isFinite) ||
    width < 2.4 ||
    depth < 2.4 ||
    width > 12 ||
    depth > 12 ||
    height < 2 ||
    height > 5
  )
    throw new Error(
      'Use ' +
        units.roomRange(2.4, 12) +
        ' for each wall and ' +
        units.roomRange(2, 5) +
        ' for the ceiling.',
    )
  if (!Array.isArray(openings) || openings.length > 24) throw new Error('Use up to 24 openings.')
  const plan = {
    id: 'my-room',
    width,
    depth,
    height,
    openings: openings.map(({ type, side, near, far, bottom = 0, top }, i) => {
      if (
        !['window', 'portal'].includes(type) ||
        !Object.hasOwn(walls, side) ||
        far - near < 0.09999 ||
        top - bottom < 0.09999
      )
        throw new Error(
          'Check opening ' +
            (i + 1) +
            '. Width and height must be at least ' +
            units.space(0.1) +
            '.',
        )
      return {
        side,
        type,
        near,
        far,
        bottom: type === 'portal' ? 0 : bottom,
        top,
      }
    }),
    tv: { x: width / 2, z: 0.27, a: 0 },
    items: [
      {
        id: 'main',
        model: 'emerald',
        label: 'Main sofa',
        seat: true,
        x: width / 2,
        z: Math.min(depth - 0.55, 3.16),
        a: 180,
        w: Math.min(2.24, width - 0.35),
        h: 0.86,
        d: 0.9,
      },
    ],
  }
  checkRoom(plan)
  return plan
}
export function readPlan() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey))
    return saved ? createPlan(saved) : null
  } catch {
    return null
  }
}
