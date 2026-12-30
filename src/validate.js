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
  check(height >= 1.8, 'Ceiling height must be at least 1.8 m.')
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
      ['w', 'd', 'h'].every(
        (k) => item[k] === undefined || (Number.isFinite(item[k]) && item[k] > 0),
      ),
      'Check the dimensions of ' + item.id + '.',
    )
    check(
      !item.glb || (/^[\w/-]+$/.test(item.glb) && !item.glb.startsWith('/')),
      'Use a relative model path without .glb.',
    )
  }
  const validSides = new Set(['back', 'front', 'left', 'right'])
  const end = { back: 0, front: 0, left: 0, right: 0 }
  const indexed = openings.map((op, index) => ({ op, index }))
  for (const { op, index } of indexed.sort((a, b) => a.op.near - b.op.near)) {
    const { side, near, far, top, bottom = 0, type = 'opening', key } = op
    const label =
      (key ? '"' + key + '" ' : '#' + (index + 1) + ' ') +
      (type === 'window' ? 'window' : type === 'portal' ? 'doorway' : type)
    check(
      validSides.has(side),
      'Opening ' + label + ' must specify back, right, front or left wall.',
    )
    const size = side === 'left' || side === 'right' ? depth : width
    check(
      [near, far, top, bottom].every(Number.isFinite) &&
        near >= 0 &&
        near < far &&
        bottom >= 0 &&
        bottom < top,
      'Opening ' +
        label +
        ' on ' +
        side +
        ' wall has invalid bounds (check offset, width, sill and top).',
    )
    check(
      far <= size + 1e-7,
      'Opening ' +
        label +
        ' extends past the ' +
        side +
        ' wall (' +
        Number(far.toFixed(3)) +
        ' m > ' +
        Number(size.toFixed(3)) +
        ' m).',
    )
    check(
      top <= height + 1e-7,
      'Opening ' +
        label +
        ' top (' +
        Number(top.toFixed(3)) +
        ' m) exceeds the ceiling height (' +
        Number(height.toFixed(3)) +
        ' m).',
    )
    check(
      near >= end[side] - 1e-7,
      'Opening ' + label + ' overlaps an adjacent opening on the ' + side + ' wall.',
    )
    end[side] = far
  }
}
