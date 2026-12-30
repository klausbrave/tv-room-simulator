import { centreFor } from './rolling.js'
import { units } from './units.js'
import { mountShape } from './mount.js'

export function vesaPattern(vesaStr) {
  const parts = String(vesaStr || '300 × 200')
    .split(/[×x]/)
    .map((s) => parseFloat(s))
  return {
    vesaW: Number.isFinite(parts[0]) && parts[0] > 0 ? parts[0] / 1000 : 0.3,
    vesaH: Number.isFinite(parts[1]) && parts[1] > 0 ? parts[1] / 1000 : 0.2,
  }
}

// A tape outline is always the flat outside case. A tilted screen projects a
// shorter rectangle. Its pitched height would be misleading on a bare wall.
export function tapeMarks(state, panel, options = {}) {
  const centre = centreFor(state, panel)
  const stand = !state.wall && !state.cart
  const bottom = centre - panel.h / 2
  const top = centre + panel.h / 2
  const { vesaW, vesaH } = vesaPattern(panel.vesa)
  const defaultOffset = Number.isFinite(panel.vesaOffsetCm)
    ? panel.vesaOffsetCm / 100
    : Math.max(0.08, (panel.h - vesaH) / 2)
  const vesaOffset = Number.isFinite(options.vesaOffset)
    ? options.vesaOffset
    : Number.isFinite(state.vesaOffset)
      ? state.vesaOffset
      : defaultOffset
  const railDrop = Number.isFinite(options.railDrop)
    ? options.railDrop
    : Number.isFinite(state.railDrop)
      ? state.railDrop
      : 0
  const vesaLowerHole = bottom + vesaOffset
  const vesaUpperHole = vesaLowerHole + vesaH
  const vesaCentre = vesaLowerHole + vesaH / 2
  const drillLowerHeight = vesaLowerHole - railDrop
  const drillUpperHeight = vesaUpperHole - railDrop
  const soundbarHeight = Number.isFinite(options.soundbarHeight) ? options.soundbarHeight : 0.068
  const consoleTop = Number.isFinite(state.base) ? state.base : 0.54
  const soundbarGap = stand
    ? panel.lift || 0
    : state.cart
      ? Math.max(0, bottom - 0.62)
      : Math.max(0, bottom - consoleTop)
  const soundbarClearance = soundbarGap - soundbarHeight
  const soundbarFits = soundbarGap >= soundbarHeight
  const arm = state.wall ? mountShape(state, panel) : null
  return {
    stand,
    centre,
    bottom,
    top,
    halfWidth: panel.w / 2,
    width: panel.w,
    height: panel.h,
    vesaW,
    vesaH,
    vesaHalfSpanX: vesaW / 2,
    vesaOffset,
    railDrop,
    vesaLowerHole,
    vesaUpperHole,
    vesaCentre,
    drillLowerHeight,
    drillUpperHeight,
    soundbarGap,
    soundbarClearance,
    soundbarFits,
    torqueNm: arm ? arm.torqueNm : 0,
    torqueWarning: arm ? arm.torqueWarning : false,
  }
}

// Use the unrounded case size for a recess. Never promise room to spare
// because we rounded a TV down to the nearest millimetre on screen.
export function clearance(name, available, required) {
  if (available == null) return ''
  if (!Number.isFinite(available) || available <= 0) return 'Enter a positive ' + name + '.'
  const gap = available - required
  if (Math.abs(gap) < 1e-7) return 'No extra ' + name + '.'
  const amount =
    units.shortNumber(Math.abs(gap), 1) === 0
      ? 'Less than 0.1 ' + units.shortUnit
      : units.length(Math.abs(gap), 1)
  return amount + (gap < 0 ? ' short in ' : ' spare in ') + name + '.'
}
