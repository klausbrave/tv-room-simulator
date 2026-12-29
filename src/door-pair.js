// Viewed from the lounge, increasing X is to the left on the front wall.
// The wall survey measures this opening from the right-hand end of the plan.
const leafKeys = ['left', 'right']
export const doorStates = ['closed', 'left', 'right', 'both']

export function readDoors(value) {
  return doorStates.includes(value) ? value : 'closed'
}

export function isOpen(value, leaf) {
  return value === 'both' || value === leaf
}

export function toggleDoor(value, leaf) {
  const other = leaf === 'left' ? 'right' : 'left'
  if (value === 'both') return other
  if (value === leaf) return 'closed'
  return value === other ? 'both' : leaf
}

export function kitchenPair({ W, D, openings }) {
  const op = openings.find((o) => o.side === 'front' && o.type === 'portal' && o.key === 'kitchen')
  if (!op) return null
  const centre = W - (op.near + op.far) / 2
  const half = (op.far - op.near) / 2 - 0.028
  const width = half - 0.002
  const height = op.top - 0.031
  // The butt hinges sit on the kitchen side of the jamb. Leave a narrow
  // meeting gap between the two sashes and clearance under the head.
  const z = D + 0.115
  const leaves = leafKeys.map((key, i) => {
    const sign = i === 0 ? 1 : -1
    const x = centre + sign * half
    const angle = (amount) => (sign * amount * Math.PI) / 2
    const tip = (amount) => [
      x - sign * width * Math.cos(angle(amount)),
      z + sign * width * Math.sin(angle(amount)),
    ]
    return { key, sign, x, z, angle, tip }
  })
  return { centre, width, height, leaves, wall: D, reach: z + width - D }
}

// The quarter circle is a stable tap target even during the swing.
// Never steal a tap from furniture on the lounge side of the wall.
export function planLeaf(pair, x, z) {
  if (z < pair.wall) return
  const leaf = pair.leaves[x > pair.centre ? 0 : 1]
  if ((x - leaf.x) * leaf.sign > 0.045) return
  if (Math.hypot(x - leaf.x, Math.max(0, z - leaf.z)) <= pair.width + 0.045) return leaf.key
}

// Draw the same hinge centres and leaf lengths as the 3D model. Dashed
// quadrants show the travel. The navy strokes show the current position.
export function doorPlan(pair, amounts, xy) {
  const point = (q) =>
    xy(q)
      .map((v) => v.toFixed(2))
      .join(',')
  const lines = pair.leaves.map(({ key, x, z, tip }) => {
    const arc = Array.from({ length: 21 }, (_, i) => point(tip(i / 20))).join(' ')
    const hinge = point([x, z])
    const [ex, ey] = xy(tip(amounts[key]))
    const edge = [ex, ey].join(',')
    const [cx, cy] = xy([x, z])
    return `<g data-door="${key}">
      <polyline points="${arc}" stroke="#75809a" stroke-dasharray="3 2" stroke-width="1.15"/>
      <polyline points="${point([x, pair.wall])} ${hinge} ${edge}" stroke="#242e43" stroke-width="3.4" stroke-linejoin="round"/>
      <line x1="${cx}" y1="${cy}" x2="${ex}" y2="${ey}" stroke="#b0d8e7" stroke-width="1.3"/>
      <circle cx="${cx}" cy="${cy}" r="2.3" fill="#242e43"/>
    </g>`
  })
  return (
    '<g id="kitchenPlan" fill="none" aria-label="Kitchen double doors">' + lines.join('') + '</g>'
  )
}
