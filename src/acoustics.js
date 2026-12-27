// Sabine coefficients at 500 Hz and 1 kHz from the EELE 217 example table.
// https://www.montana.edu/rmaher/eele217_sp13/reverberation_time.pdf#page=3
const alpha = {
  board: [0.05, 0.04],
  glass: [0.18, 0.12],
  curtains: [0.5, 0.75],
  timber: [0.1, 0.07],
  tile: [0.02, 0.02],
  carpet: [0.55, 0.7],
  rug: [0.55, 0.7],
  cloth: [0.55, 0.65],
  leather: [0.35, 0.4],
}
export const finishes = { floor: 'carpet', upholstery: 'cloth', rug: 0, curtains: 0 }
export function normalise(f = {}, area = 144) {
  return {
    floor: ['timber', 'carpet', 'tile'].includes(f.floor) ? f.floor : finishes.floor,
    upholstery: f.upholstery === 'leather' ? 'leather' : 'cloth',
    rug: Number.isFinite(f.rug) ? Math.min(Math.max(0, f.rug), area) : 0,
    curtains: Number.isFinite(f.curtains) ? Math.min(Math.max(0, f.curtains), 100) : 0,
  }
}
export function acoustics({ W, D, H, openings }, s, settings = s.finishes) {
  const area = W * D,
    volume = area * H
  const f = normalise(settings, area)
  const glass = openings.reduce(
    (a, o) =>
      a + (['window', 'deck'].includes(o.type) ? (o.far - o.near) * (o.top - (o.bottom ?? 0)) : 0),
    0,
  )
  const seatArea = Math.min(
    area,
    Object.values(s.points).reduce(
      (a, p) => a + (!p.hide && (p.kind || p.seating) ? p.w * p.d : 0),
      0,
    ),
  )
  const rug = f.floor === 'carpet' ? 0 : Math.min(area - seatArea, f.rug)
  const drape = (glass * f.curtains) / 100
  const a = [0, 1].map((i) => {
    const sum =
      alpha.board[i] * (2 * (W + D) * H - glass + area) +
      alpha.glass[i] * glass +
      alpha[f.floor][i] * area
    const extra =
      drape * (alpha.curtains[i] - alpha.glass[i]) +
      rug * (alpha.rug[i] - alpha[f.floor][i]) +
      seatArea * (alpha[f.upholstery][i] - alpha[f.floor][i])
    return { bare: (0.161 * volume) / sum, room: (0.161 * volume) / (sum + extra) }
  })
  return {
    volume,
    area,
    glass,
    seatArea,
    rug,
    bands: a,
    mean: (a[0].room + a[1].room) / 2,
    bare: (a[0].bare + a[1].bare) / 2,
  }
}
