// Copy examples/studio.json to src/room.json for a measured, custom room.
export function checkRoom(room) {
  if (room?.showcase === true) return
  const check = (condition, message) => {
    if (!condition) throw new Error(message)
  }
  const { id, width, depth, height, openings = [], items, tv } = room
  const validKey = (k) =>
    typeof k === 'string' && /^[a-zA-Z][\w-]{0,59}$/.test(k) && !(k in Object.prototype)
  const inside = (p) =>
    p &&
    Number.isFinite(p.a) &&
    p.x >= 0 &&
    p.x <= width &&
    p.z >= 0 &&
    p.z <= depth &&
    Number.isFinite(p.x) &&
    Number.isFinite(p.z)
  check(validKey(id), 'Choose an id for this room.')
  check(
    [width, depth, height].every((n) => Number.isFinite(n) && n > 0),
    'Room dimensions must be positive numbers in metres.',
  )
  check(inside(tv), 'The TV needs x, z and a rotation inside the room.')
  check(
    Array.isArray(items) && items.some((i) => i.seat && !i.hide),
    'Mark at least one visible sofa as a seat.',
  )
  const keys = new Set([
    'tv',
    'speakerL',
    'speakerR',
    'floor',
    'wall-left',
    'wall-right',
    'wall-front',
    'wall-back',
  ])
  for (const item of items) {
    check(
      validKey(item.id) && !keys.has(item.id),
      'Choose a unique, non-reserved id for each piece of furniture.',
    )
    keys.add(item.id)
    check(inside({ a: 0, ...item }), 'Check the position of ' + item.id + '.')
    check(
      ['w', 'd', 'h'].every((k) => item[k] === undefined || (Number.isFinite(item[k]) && item[k] > 0)),
      'Check the dimensions of ' + item.id + '.',
    )
    check(
      !item.glb || (/^[\w/-]+$/.test(item.glb) && !item.glb.startsWith('/')),
      'Use a relative model path without .glb.',
    )
  }
  const end = { back: 0, front: 0, left: 0, right: 0 }
  for (const op of [...openings].sort((a, b) => a.near - b.near)) {
    const { side, near, far, top, bottom = 0 } = op
    const size = side === 'left' || side === 'right' ? depth : width
    check(
      [near, far, top, bottom].every(Number.isFinite) &&
        near >= end[side] &&
        near < far &&
        far <= size &&
        bottom >= 0 &&
        bottom < top &&
        top <= height,
      'Openings must fit on the specified wall without overlapping.',
    )
    end[side] = far
  }
}
