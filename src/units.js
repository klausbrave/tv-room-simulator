// The scene, plans, saved layouts, angles and sightline maths never change units.
// Length arguments here are metres. A TV diagonal is always specified in inches.
export const inch = 0.0254
export const foot = 12 * inch
const compact = (value, digits) => Number(value.toFixed(digits))
export const exactMetres = (value) => compact(value, 7)

export function joinFeet(feet, inches) {
  if (![feet, inches].every((n) => Number.isFinite(n) && n >= 0)) return NaN
  return exactMetres(feet * foot + inches * inch)
}

export function splitFeet(metres, digits = 1) {
  // Round the total first, so e.g. 11.9999 inches carries into the next foot.
  const scale = 10 ** digits
  const ticks = Math.round((metres * scale) / inch)
  return [Math.floor(ticks / (12 * scale)), (ticks % (12 * scale)) / scale]
}

function feetAndInches(value) {
  const [feet, inches] = splitFeet(Math.abs(value))
  const label = feet ? feet + '′ ' + inches + '″' : inches + '″'
  return value < 0 && (feet || inches) ? '−' + label : label
}

const EIGHTHS = ['', '⅛', '¼', '⅜', '½', '⅝', '¾', '⅞']

// Architectural painter's-tape & stud-drilling readout: nearest 1/8″ with total
// decimal inches in imperial (e.g. "7′ 1⅞″ (85.9″)"), or 0.1 cm in metric.
export function tapeMeasure(value, system = units?.system || 'metric') {
  if (!Number.isFinite(value)) return '—'
  if (system !== 'imperial') return compact(value * 100, 1) + ' cm'
  const abs = Math.abs(value)
  const eighths = Math.round((abs / inch) * 8)
  const sign = value < 0 && eighths > 0 ? '−' : ''
  const wholeInches = Math.floor(eighths / 8)
  const rem = eighths % 8
  const ft = Math.floor(wholeInches / 12)
  const ins = wholeInches % 12
  const frac = EIGHTHS[rem]
  const inPart = (ins || !rem ? ins : ft ? '0' : '') + frac + '″'
  if (!ft) return sign + inPart
  return sign + ft + '′ ' + inPart + ' (' + compact(abs / inch, 1) + '″)'
}

// Round the limits towards the allowed interval so entering either one
// exactly as printed also passes validation.
function roomRange(min, max) {
  const bound = (m, rounding) => {
    const hundredths = rounding((100 * m) / inch)
    return Math.floor(hundredths / 1200) + ' ft ' + (hundredths % 1200) / 100 + ' in'
  }
  return bound(min, Math.ceil) + '–' + bound(max, Math.floor)
}

export function measures(system) {
  const imperial = system === 'imperial'
  const shortUnit = imperial ? 'in' : 'cm'
  const small = imperial ? inch : 0.01
  const distance = (n) => (imperial ? feetAndInches(n) : n.toFixed(2) + ' m')
  const number = (n, digits = 0) =>
    compact(imperial ? n / inch : n * 100, imperial ? Math.max(1, digits) : digits)
  const length = (n, digits = 0) => number(n, digits) + ' ' + shortUnit
  const dimensions = (w, h, digits = 1) =>
    number(w, digits) + ' × ' + number(h, digits) + ' ' + shortUnit
  return {
    imperial,
    system: imperial ? 'imperial' : 'metric',
    shortUnit,
    shortName: imperial ? 'inches' : 'centimetres',
    shortNumber: number,
    fromShort: (value) => exactMetres(value * small),
    distance,
    roomRange: (min, max) => (imperial ? roomRange(min, max) : min + '–' + max + ' m'),
    length,
    tapeMeasure: (n) => tapeMeasure(n, imperial ? 'imperial' : 'metric'),
    dimensions,
    stature: (n) => (imperial ? distance(n) : length(n)),
    roomSize: (w, d) =>
      imperial ? distance(w) + ' × ' + distance(d) : w.toFixed(2) + ' × ' + d.toFixed(2) + ' m',
    // Never round down minimum clearances or shopping footprints.
    space: (n) => Math.ceil((n / small - 1e-9) * 10) / 10 + ' ' + shortUnit,
    footprint: (w, d) =>
      Math.ceil(w / small - 1e-9) + ' × ' + Math.ceil(d / small - 1e-9) + ' ' + shortUnit,
    weight: (kg) => (imperial ? compact(kg / 0.45359237, 1) + ' lb' : kg + ' kg'),
    area: (m2) => (imperial ? compact(m2 / foot ** 2, 1) + ' ft²' : compact(m2, 2) + ' m²'),
    volume: (m3) => (imperial ? compact(m3 / foot ** 3, 1) + ' ft³' : compact(m3, 1) + ' m³'),
    nudge: (large) => (imperial ? (large ? foot : inch) : large ? 0.1 : 0.01),
  }
}

export const preferenceKey = 'tv-room-simulator/units'
export let units = measures('metric')

export function setUnits(system) {
  units = measures(system)
}
