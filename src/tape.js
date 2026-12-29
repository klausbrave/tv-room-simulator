import { centreFor } from './rolling.js'
import { units } from './units.js'

// A tape outline is always the flat outside case. A tilted screen projects a
// shorter rectangle. Its pitched height would be misleading on a bare wall.
export function tapeMarks(state, panel) {
  const centre = centreFor(state, panel)
  const stand = !state.wall && !state.cart
  return {
    stand,
    centre,
    bottom: centre - panel.h / 2,
    top: centre + panel.h / 2,
    halfWidth: panel.w / 2,
    width: panel.w,
    height: panel.h,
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
