import { sizes, panel } from './geometry.js'
import { models } from './models.js'
import { units } from './units.js'
import { tapeMarks, clearance } from './tape.js'
import './tape.css'

const $ = (id) => document.getElementById(id)
const length = (n) => units.length(n, 1)
const series = (tv) => (tv.brand || 'Samsung') + ' ' + tv.series
const fields = ['spaceWidth', 'spaceHeight']

// Show a front elevation with actual proportions, including a decorative frame.
// Dimension lines touch the outside edges. The diagonal describes the picture.
function elevation(tv) {
  const x = 57,
    y = 36,
    w = 237,
    h = (w * tv.h) / tv.w
  const a = x + w,
    b = y + h,
    cx = x + w / 2,
    cy = y + h / 2
  const aw = (tv.active / tv.w) * w,
    ah = (aw * 9) / 16
  const width = length(tv.w),
    height = length(tv.h)
  return `<svg viewBox="0 0 350 ${b + 14}" role="img" aria-label="${tv.diagonal} inch TV, width ${width}, height ${height}, without stand">
    <g fill="none" stroke="#4560ca" stroke-width="1.25">
      <path d="M${x} 22v9 M${a} 22v9 M${x} 26.5H${a} M${x + 5} 23.5l-5 3 5 3 M${a - 5} 23.5l5 3-5 3"/>
      <path d="M43 ${y}h9 M43 ${b}h9 M47.5 ${y}V${b} M44.5 ${y + 5}l3-5 3 5 M44.5 ${b - 5}l3 5 3-5"/>
    </g>
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="4" fill="#1c3157"/>
    <rect x="${cx - aw / 2}" y="${cy - ah / 2}" width="${aw}" height="${ah}" rx="2" fill="#dce6ff" stroke="#1c3157" stroke-width="1.5"/>
    <path d="M${cx - aw / 2 + 2} ${cy + ah / 2 - 2} L${cx + aw / 2 - 2} ${cy - ah / 2 + 2}" fill="none" stroke="#6d81bb" stroke-dasharray="4 4"/>
    <g text-anchor="middle" fill="#203dae" font-size="14" font-weight="800">
      <text x="${cx}" y="17">Width ${width}</text>
      <text transform="translate(35,${cy}) rotate(-90)">Height ${height}</text>
      <rect x="${cx - 42}" y="${cy - 24}" width="84" height="48" rx="8" fill="#dce6ff"/>
      <text x="${cx}" y="${cy + 2}" font-size="25" fill="#18294a">${tv.diagonal}″</text>
      <text x="${cx}" y="${cy + 17}" font-size="11" font-weight="650" fill="#465772">diagonal</text>
    </g>
  </svg>`
}

export function bindTape({ state, spec, changeSize, applyModel }) {
  const dialog = $('tapeGuide')
  let choices, marks, lastUnit
  // Keep the entered clearances in metres even when the header switches units.
  const available = [null, null]

  function checkSpace() {
    const [w, h] = available
    const msg = $('spaceResult')
    const height = $('includeFeet').checked ? spec().withStand : marks.height
    $('spaceHelp').textContent =
      'Allow ' +
      units.length(marks.width, 2) +
      ' wide × ' +
      units.length(height, 2) +
      ' high for the TV. Enter the clear space available.'
    msg.textContent = [clearance('width', w, marks.width), clearance('height', h, height)]
      .filter(Boolean)
      .join(' ')
    msg.classList.toggle(
      'short',
      [marks.width, height].some(
        (needed, i) => available[i] != null && !(available[i] >= needed - 1e-7),
      ),
    )
  }
  $('includeFeet').onchange = checkSpace
  $('spaceCheck').ontoggle = () => {
    if (dialog.open && $('spaceCheck').open) $('spaceCheck').scrollIntoView({ block: 'nearest' })
  }
  fields.forEach((id, i) => {
    const field = $(id)
    field.oninput = () => {
      available[i] = field.validity.badInput
        ? NaN
        : field.value === ''
          ? null
          : units.fromShort(field.valueAsNumber)
      checkSpace()
    }
  })

  $('tapeSize').replaceChildren(...sizes.map((n) => new Option(n + '″', n)))
  $('tapeSize').onchange = (e) => changeSize(+e.target.value)
  for (const id of ['tvModel', 'tapeModel']) {
    $(id).onchange = (e) => applyModel(choices.find((tv) => tv.model === e.target.value))
  }

  function update() {
    const tv = spec()
    const s = state()
    if (choices?.[0].diagonal !== tv.diagonal) {
      choices = [panel(tv.diagonal), ...models.filter((m) => m.diagonal === tv.diagonal)]
      for (const id of ['tvModel', 'tapeModel']) {
        $(id).replaceChildren(...choices.map((m) => new Option(series(m), m.model)))
        $(id).disabled = choices.length === 1
      }
    }
    for (const id of ['tvModel', 'tapeModel']) $(id).value = tv.model
    // Don't keep announcing the same measurements when a chair or light changes.
    const write = (id, text) => {
      if ($(id).textContent !== text) $(id).textContent = text
    }
    write('caseWidth', length(tv.w))
    write('caseHeight', length(tv.h))
    $('spec').textContent = tv.link ? tv.model + ' ↗' : '16∶9 estimate'
    if (tv.link) $('spec').href = tv.link
    else $('spec').removeAttribute('href')
    if (!dialog.open) return
    marks = tapeMarks(s, tv)
    $('tapeSize').value = tv.diagonal
    $('tapeDrawing').innerHTML = elevation(tv)
    write('tvBottom', length(marks.bottom))
    write('tvCentre', length(marks.centre))
    write('tvTop', length(marks.top))
    const support = s.wall ? 'Wall mount' : s.cart ? 'Wheeled stand' : length(s.base) + ' console'
    write('tapeSupport', support + ' · Measure up from the floor.')
    const angled = s.wall && (s.tvTilt || s.swivel)
    write(
      'tapeSteps',
      'Mark the centre, then measure ' +
        units.length(marks.halfWidth, 2) +
        ' left and right. Tape the rectangle between the bottom and top marks.' +
        (angled ? ' This outline shows the TV flat against the wall before tilt or swivel.' : ''),
    )
    write(
      'tapeBase',
      marks.stand
        ? 'With its stand, the TV is ' +
            length(tv.withStand) +
            ' tall. The base needs ' +
            units.dimensions(tv.footWidth, tv.footDepth) +
            ' (width × depth).'
        : s.cart
          ? 'Check the actual screen centre on the stand. The mounting holes may be off-centre.'
          : 'Use the bracket template for drill holes. The screen centre is a viewing reference.',
    )
    if (lastUnit !== units.system) {
      fields.forEach((id, i) => {
        $(id).value = Number.isFinite(available[i]) ? units.shortNumber(available[i], 2) : ''
      })
      lastUnit = units.system
    }
    checkSpace()
  }
  function open() {
    const s = state()
    $('includeFeet').checked = !s.wall && !s.cart
    dialog.showModal()
    update()
    dialog.scrollTop = 0
  }
  $('markTv').onclick = open
  $('studyMeasure').onclick = open
  $('closeTape').onclick = () => dialog.close()
  return { update, open }
}
