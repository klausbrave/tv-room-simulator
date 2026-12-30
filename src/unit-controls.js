import { units, setUnits, preferenceKey } from './units.js'
import { profiles } from './seats.js'
import './units.css'

const $ = (id) => document.getElementById(id)

// Range limits come from the planner in centimetres. Keep the physical bounds
// independent from the rounded numbers used by the browser's slider.
const limits = new WeakMap()
export function lengthSlider(input, metres, text, minCm, maxCm) {
  const [lo, hi] = limits.get(input) || [+input.min, +input.max]
  const bounds = [minCm ?? lo, maxCm ?? hi]
  limits.set(input, bounds)
  input.min = units.shortNumber(bounds[0] / 100)
  input.max = units.shortNumber(bounds[1] / 100)
  input.step = units.imperial ? 0.1 : 1
  input.value = units.shortNumber(metres)
  input.setAttribute('aria-valuetext', text)
  return text
}

export function readSlider(input) {
  const [lo, hi] = limits.get(input)
  return Math.max(lo / 100, Math.min(hi / 100, units.fromShort(input.valueAsNumber)))
}

export function bindUnitControls(redraw) {
  const header = $('units')
  const builder = $('planUnits')
  if (builder && header)
    builder.replaceChildren(...Array.from(header.options, (option) => option.cloneNode(true)))
  try {
    setUnits(localStorage.getItem(preferenceKey))
  } catch {
    // Private browsing can deny access. The selector still works for this visit.
  }

  function reflect() {
    header.value = builder.value = units.system
    $('unitLabel').textContent = units.imperial ? 'Feet & inches' : 'Metric'
    $('unitSymbol').textContent = units.imperial ? 'ft/in' : 'm/cm'
    document.documentElement.dataset.units = units.system
    for (const node of document.querySelectorAll('[data-short-unit]'))
      node.textContent = units.shortUnit
    for (const input of document.querySelectorAll('#measure input, #xy input')) {
      input.dataset.name ??= input.getAttribute('aria-label')
      input.setAttribute('aria-label', input.dataset.name + ' in ' + units.shortName)
      input.step = 'any'
    }
    for (const opt of $('consoleWidth').options) opt.textContent = units.length(+opt.value)
    for (const btn of document.querySelectorAll('[data-profile]'))
      btn.querySelector('span').textContent = units.stature(
        profiles[btn.dataset.profile].height / 100,
      )
    $('nudgeHelp').textContent = units.imperial
      ? 'Select the item in the scene. Arrow keys move it 1 in or Shift for 1 ft.'
      : 'Select the item in the scene. Arrow keys move it 1 cm or Shift for 10 cm.'
    $('soundSpeed').textContent = units.imperial ? '1,125 ft/s' : '343 m/s'
    $('eyeInset').textContent = units.length(0.09)
    $('bezelWidth').textContent = units.length(0.012, 1)
  }
  reflect()
  header.disabled = false
  header.onchange = builder.onchange = (event) => {
    setUnits(event.target.value)
    try {
      localStorage.setItem(preferenceKey, units.system)
    } catch {
      // Session only.
    }
    reflect()
    redraw()
  }
}
