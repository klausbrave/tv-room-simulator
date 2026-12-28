import { solarLight } from './solar.js'
import { lighting } from './daylight.js'
import { cols, gridRows } from './sightlines.js'

// Precompute the ephemeris once for each date and location. A scan needs only
// rays from the physical screen, so it is independent of the number of viewers.
const cache = new WeakMap()
export function scanDay(d, s, sp, dims, analysis, closed = [], panes) {
  if (!cache.has(d)) {
    const path = []
    for (let t = d.start; t < d.end; t += 10 * 60000) {
      const l = solarLight(d, t, 0)
      if (l.mode === 'sun') path.push({ t, l })
    }
    cache.set(d, path)
  }
  const peak = { count: 0, hits: 0 }
  if (dims.openings.every((o, i) => !['window', 'deck'].includes(o.type) || closed.includes(i)))
    return peak
  for (const { t, l } of cache.get(d)) {
    const { sun } = lighting(
      s,
      sp,
      dims,
      { focus: analysis.focus, rows: [] },
      { ...l, az: l.az + s.north, closed, panes },
    )
    if (sun.length) peak.hits++
    if (sun.length > peak.count)
      Object.assign(peak, {
        count: sun.length,
        t,
        time: l.time,
        percent: Math.round((100 * sun.length) / (cols * gridRows)),
      })
  }
  return peak
}
