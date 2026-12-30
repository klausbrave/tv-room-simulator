// Mid-band room acoustics (500 Hz and 1 kHz) using Kuttruff's discrete-absorber
// Eyring formulation, Fitzroy (1959) directional flutter analysis, Schroeder
// modal crossover frequency, and 3D rectangular standing-wave eigenmodes.
import { clamp } from './study.mjs'

const alpha = {
  board: [0.05, 0.04],
  glass: [0.18, 0.12],
  blocks: [0.03, 0.02],
  portal: [0.75, 0.75],
  curtains: [0.5, 0.75],
  timber: [0.1, 0.07],
  tile: [0.02, 0.02],
  carpet: [0.22, 0.36],
  rug: [0.45, 0.6],
  cloth: [0.55, 0.68],
  leather: [0.35, 0.42],
}

export const finishes = { floor: 'carpet', upholstery: 'cloth', rug: 0, curtains: 0 }

export function curtainCoverageFromState(openings = [], coverings) {
  if (!Array.isArray(coverings)) return null
  let total = 0,
    covered = 0
  openings.forEach((o, idx) => {
    if (!['window', 'deck'].includes(o.type)) return
    const area = (o.far - o.near) * (o.top - (o.bottom ?? 0))
    total += area
    const c = coverings[idx]
    const open = Number.isFinite(c?.open) ? clamp(c.open, 0, 100) : 100
    covered += area * (1 - open / 100)
  })
  return total > 0 ? Math.round((100 * covered) / total) : 0
}

export function normalise(f = {}, area = 144) {
  return {
    floor: ['timber', 'carpet', 'tile'].includes(f.floor) ? f.floor : finishes.floor,
    upholstery: f.upholstery === 'leather' ? 'leather' : 'cloth',
    rug: Number.isFinite(f.rug) ? Math.min(Math.max(0, f.rug), area) : 0,
    curtains: Number.isFinite(f.curtains) ? Math.min(Math.max(0, f.curtains), 100) : 0,
  }
}

export function computeRoomModes(W, D, H, maxHz = 220) {
  const c = 343
  const modes = []
  const maxOrder = 4
  for (let p = 0; p <= maxOrder; p++)
    for (let q = 0; q <= maxOrder; q++)
      for (let r = 0; r <= maxOrder; r++) {
        const nonZero = (p > 0 ? 1 : 0) + (q > 0 ? 1 : 0) + (r > 0 ? 1 : 0)
        if (nonZero === 0 || nonZero > 2) continue
        const f = 0.5 * c * Math.hypot(p / W, q / D, r / H)
        if (f > maxHz && !(nonZero === 1 && p + q + r === 1)) continue
        const axis =
          nonZero === 1
            ? p
              ? 'width'
              : q
                ? 'depth'
                : 'height'
            : !r
              ? 'horizontal'
              : !p
                ? 'depth-height'
                : 'width-height'
        modes.push({
          f,
          hz: Math.round(f * 10) / 10,
          indices: [p, q, r],
          kind: nonZero === 1 ? 'axial' : 'tangential',
          axis,
        })
      }
  modes.sort((a, b) => a.f - b.f)
  return modes.slice(0, 12)
}

export function acoustics({ W, D, H, openings = [] }, s, settings = s?.finishes) {
  const area = W * D,
    volume = area * H,
    S = 2 * (W + D) * H + 2 * area
  const liveCurtains =
    settings?.curtains == null ? curtainCoverageFromState(openings, s?.coverings) : null
  const merged = liveCurtains != null ? { ...settings, curtains: liveCurtains } : settings
  const f = normalise(merged, area)
  const opArea = (o) => Math.max(0, (o.far - o.near) * (o.top - (o.bottom ?? 0)))
  const glass = openings.reduce(
    (a, o) => a + (['window', 'deck'].includes(o.type) ? opArea(o) : 0),
    0,
  )
  const portalArea = openings.reduce(
    (a, o) => a + (['portal', 'hall'].includes(o.type) ? opArea(o) : 0),
    0,
  )
  const blocksArea = openings.reduce((a, o) => a + (o.type === 'blocks' ? opArea(o) : 0), 0)

  const points = s?.points ? Object.entries(s.points) : []
  const isSeat = (id, p) =>
    !p.hide && Boolean(p.kind || p.seating || p.places || id === 'emerald' || id === 'coral')
  const seatArea = Math.min(
    area,
    points.reduce((a, [id, p]) => a + (isSeat(id, p) ? p.w * p.d : 0), 0),
  )
  const rug = f.floor === 'carpet' ? 0 : Math.min(area - seatArea, f.rug)
  const drape = (glass * f.curtains) / 100
  const occupantCount = Array.isArray(s?.people) ? s.people.length : 0

  const wallArea = 2 * (W + D) * H
  const wallBoardArea = Math.max(0, wallArea - glass - portalArea - blocksArea)

  const sideOpenings = (sides, types) =>
    openings.reduce(
      (a, o) => a + (sides.includes(o.side) && types.includes(o.type) ? opArea(o) : 0),
      0,
    )
  const Sx = 2 * D * H,
    Sz = 2 * W * H,
    Sy = 2 * area
  const glassX = sideOpenings(['left', 'right'], ['window', 'deck']),
    portalX = sideOpenings(['left', 'right'], ['portal', 'hall']),
    blocksX = sideOpenings(['left', 'right'], ['blocks'])
  const glassZ = sideOpenings(['back', 'front'], ['window', 'deck']),
    portalZ = sideOpenings(['back', 'front'], ['portal', 'hall']),
    blocksZ = sideOpenings(['back', 'front'], ['blocks'])
  const drapeFrac = glass > 0 ? f.curtains / 100 : 0

  const bands = [0, 1].map((i) => {
    const A_surf_bare =
      alpha.board[i] * (wallBoardArea + area) +
      alpha.glass[i] * glass +
      alpha.blocks[i] * blocksArea +
      alpha.portal[i] * portalArea +
      alpha[f.floor][i] * area

    // Under-sofa raised-leg cavity only partially shadows floor incidence while
    // 3D cushions, backrests and armrests add ~3.4x footprint upholstered area.
    const floorShadow = 0.25 * seatArea * alpha[f.floor][i]
    const A_surf_room =
      A_surf_bare +
      drape * (alpha.curtains[i] - alpha.glass[i]) +
      rug * (alpha.rug[i] - alpha[f.floor][i]) -
      floorShadow

    const A_seats = points.reduce((a, [id, p]) => {
      if (!isSeat(id, p)) return a
      const surface3D = p.w * p.d + 2 * (p.w + p.d) * Math.max(0.15, (p.h || 0.85) - 0.12)
      return a + surface3D * 0.55 * alpha[f.upholstery][i]
    }, 0)
    const A_people = occupantCount * 0.46
    const A_obj = A_seats + A_people

    const eyring = (Asurf, Aobj = 0) => {
      const meanAlpha = clamp(Asurf / S, 1e-4, 0.98)
      return (0.161 * volume) / (-S * Math.log(1 - meanAlpha) + Aobj + 0.004 * volume)
    }

    // Fitzroy (1959) directional RT60 accounting for parallel bare wall flutter.
    const boardX = Math.max(0, Sx - glassX - portalX - blocksX)
    const Ax =
      alpha.board[i] * boardX +
      glassX * ((1 - drapeFrac) * alpha.glass[i] + drapeFrac * alpha.curtains[i]) +
      alpha.blocks[i] * blocksX +
      alpha.portal[i] * portalX
    const boardZ = Math.max(0, Sz - glassZ - portalZ - blocksZ)
    const Az =
      alpha.board[i] * boardZ +
      glassZ * ((1 - drapeFrac) * alpha.glass[i] + drapeFrac * alpha.curtains[i]) +
      alpha.blocks[i] * blocksZ +
      alpha.portal[i] * portalZ
    const Ay =
      alpha.board[i] * area +
      alpha[f.floor][i] * area +
      rug * (alpha.rug[i] - alpha[f.floor][i]) -
      floorShadow

    const axMean = clamp(Ax / Math.max(1e-4, Sx), 1e-4, 0.98)
    const azMean = clamp(Az / Math.max(1e-4, Sz), 1e-4, 0.98)
    const ayMean = clamp(Ay / Math.max(1e-4, Sy), 1e-4, 0.98)
    const fitzroySurf =
      ((0.161 * volume) / (S * S)) *
      (Sx / -Math.log(1 - axMean) + Sz / -Math.log(1 - azMean) + Sy / -Math.log(1 - ayMean))
    const objDamping = A_surf_room / Math.max(1e-4, A_surf_room + A_obj + 0.004 * volume)
    const fitzroy = fitzroySurf * objDamping

    return {
      bare: eyring(A_surf_bare, 0),
      room: eyring(A_surf_room, A_obj),
      fitzroy,
      axMean,
      azMean,
      ayMean,
    }
  })

  const mean = (bands[0].room + bands[1].room) / 2
  const bare = (bands[0].bare + bands[1].bare) / 2
  const fitzroy = (bands[0].fitzroy + bands[1].fitzroy) / 2
  const minHorizAlpha = Math.min(bands[1].axMean, bands[1].azMean)
  const flutterWarning = fitzroy > mean * 1.3 && minHorizAlpha < 0.11
  const flutterNote = flutterWarning
    ? `Parallel reflective walls raise horizontal flutter decay toward ${fitzroy.toFixed(2)} s (Fitzroy). Add curtains, shelving or wall panels.`
    : ''
  const schroederHz = Math.round(2000 * Math.sqrt(mean / Math.max(1, volume)))
  const roomModes = computeRoomModes(W, D, H, Math.max(160, Math.min(260, schroederHz * 1.2)))

  return {
    volume,
    area,
    glass,
    portalArea,
    blocksArea,
    seatArea,
    occupantCount,
    rug,
    curtains: f.curtains,
    bands,
    mean,
    bare,
    fitzroy,
    flutterWarning,
    flutterNote,
    schroederHz,
    roomModes,
  }
}
