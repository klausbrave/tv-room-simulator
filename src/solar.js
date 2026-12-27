import { getPosition, getTimes } from 'suncalc'
import { clamp, norm } from './study.mjs'

const minute = 60000,
  day = 1440 * minute
const formatters = new Map()
function parts(t, zone) {
  if (!formatters.has(zone))
    formatters.set(
      zone,
      new Intl.DateTimeFormat('en-GB', {
        timeZone: zone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
      }),
    )
  return Object.fromEntries(
    formatters
      .get(zone)
      .formatToParts(t)
      .map((p) => [p.type, p.value]),
  )
}
function offset(t, zone) {
  const p = parts(t, zone)
  return (
    Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute) / minute - Math.floor(t / minute)
  )
}
export function localDate(t, zone) {
  const p = parts(t, zone)
  return p.year + '-' + p.month + '-' + p.day
}
export function clockTime(t, zone, rounded = false) {
  if (t == null) return '—'
  const p = parts(+t + (rounded ? 30000 : 0), zone)
  return p.hour + ':' + p.minute
}
// Anchor the day in the selected time zone. Measure elapsed real minutes across DST.
export function solarDay(date, { lat, lon, zone }) {
  const local = Date.parse(date + 'T00:00:00Z')
  const midnight = (t) => {
    let u = t
    for (let i = 0; i < 4; i++) u = t - offset(u, zone) * minute
    return u
  }
  const start = midnight(local),
    end = midnight(local + day)
  const noon = (end + start) / 2
  const times = getTimes(new Date(noon), lat, lon, 0, offset(noon, zone))
  return {
    start,
    end,
    rise: times.sunrise?.getTime(),
    set: times.sunset?.getTime(),
    peak: +times.solarNoon,
    date,
    lat,
    lon,
    zone,
  }
}
export function solarLight(d, t, north, closed = []) {
  const { altitude, azimuth } = getPosition(new Date(t), d.lat, d.lon)
  return {
    mode: altitude > 0 ? 'sun' : altitude > -6 ? 'day' : 'night',
    alt: altitude,
    az: norm(azimuth + north),
    bearing: azimuth,
    closed: [...closed],
    time: clockTime(t, d.zone),
    date: d.date,
  }
}
export function atClock(d, time) {
  const [hour, min] = time.split(':').map(Number)
  const local = Date.parse(d.date + 'T00:00:00Z') + (hour * 60 + min) * minute
  const t = local - offset(local - offset(local, d.zone) * minute, d.zone) * minute
  return clamp(t, d.start, d.end - minute)
}
// Most of the arc is devoted to the daylight hours. Keep a short night
// segment on each side, with a full-day fallback at extreme latitudes.
function stops(d) {
  return d.rise > d.start && d.set > d.rise && d.set < d.end - minute
    ? [
        [0, d.start],
        [0.105, d.rise],
        [0.895, d.set],
        [1, d.end - minute],
      ]
    : [
        [0, d.start],
        [1, d.end - minute],
      ]
}
function interpolate(d, value, axis) {
  const points = stops(d)
  const target = 1 - axis
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1],
      b = points[i]
    if (value <= b[axis]) {
      const ratio = clamp((value - a[axis]) / (b[axis] - a[axis]), 0, 1)
      return a[target] + ratio * (b[target] - a[target])
    }
  }
  return points.at(-1)[target]
}
export const arcFraction = (d, t) => interpolate(d, t, 1)
export const arcTime = (d, u) => Math.round(interpolate(d, u, 0))
export function bearingText(a) {
  return (
    ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(norm(a) / 45) % 8] +
    ' ' +
    (Math.round(norm(a)) % 360) +
    '°'
  )
}
