import { sizes, panel } from './geometry.js'
import { models } from './models.js'
import { mountShape } from './mount.js'
import { units, tapeMeasure } from './units.js'
import { tapeMarks, clearance } from './tape.js'
import './tape.css'

const $ = (id) => document.getElementById(id)
const length = (n) => units.length(n, 1)
const tape = (n) => tapeMeasure(n, units.system)
const series = (tv) =>
  (tv.brand || 'Samsung') + ' ' + tv.series + (tv.series === 'S90H' ? ' · Glare Free' : '')
const fields = ['spaceWidth', 'spaceHeight']

function parseVesa(tv) {
  const match = String(tv?.vesa || '300 × 200').match(/(\d+)\s*[×xX]\s*(\d+)/)
  return match ? [+match[1] / 1000, +match[2] / 1000] : [0.3, 0.2]
}

function defaultVesaOffset(tv, vesaH) {
  if (Number.isFinite(tv?.vesaOffsetCm) && tv.vesaOffsetCm > 0) return tv.vesaOffsetCm / 100
  const tag = [tv?.series, tv?.model, tv?.tech].filter(Boolean).join(' ').toUpperCase()
  const lowerChassis = tag.includes('OLED') || tag.includes('C6') || tag.includes('S90')
  const raw = lowerChassis
    ? Math.max(0.08, tv.h * 0.34 - vesaH / 2)
    : Math.max(0.08, (tv.h - vesaH) / 2)
  return Math.round(raw * 1000) / 1000
}

// Show a front elevation with actual proportions, including VESA bolt holes
// and outside tape dimensions. The diagonal describes the active picture.
function elevation(tv, vesaBottomM, showHoles) {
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
  const [vesaW, vesaH] = parseVesa(tv)
  const vw = (vesaW / tv.w) * w,
    vh = (vesaH / tv.h) * h
  const vLowY = b - (Math.min(tv.h - vesaH, Math.max(0, vesaBottomM)) / tv.h) * h
  const vHighY = vLowY - vh
  const holes = [
    [cx - vw / 2, vHighY],
    [cx + vw / 2, vHighY],
    [cx - vw / 2, vLowY],
    [cx + vw / 2, vLowY],
  ]
  const width = tape(tv.w),
    height = tape(tv.h)
  return `<svg viewBox="0 0 350 ${b + 16}" role="img" aria-label="${tv.diagonal} inch TV, width ${width}, height ${height}, VESA ${tv.vesa || '300 × 200'} mm">
    <g fill="none" stroke="#4560ca" stroke-width="1.25">
      <path d="M${x} 22v9 M${a} 22v9 M${x} 26.5H${a} M${x + 5} 23.5l-5 3 5 3 M${a - 5} 23.5l5 3-5 3"/>
      <path d="M43 ${y}h9 M43 ${b}h9 M47.5 ${y}V${b} M44.5 ${y + 5}l3-5 3 5 M44.5 ${b - 5}l3 5 3-5"/>
    </g>
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="4" fill="#1c3157"/>
    <rect x="${cx - aw / 2}" y="${cy - ah / 2}" width="${aw}" height="${ah}" rx="2" fill="#dce6ff" stroke="#1c3157" stroke-width="1.5"/>
    <g visibility="${showHoles ? 'visible' : 'hidden'}">
    <rect x="${cx - vw / 2}" y="${vHighY}" width="${vw}" height="${vh}" fill="none" stroke="#3c5499" stroke-width="1.1" stroke-dasharray="3 2.5"/>
    ${holes.map(([hx, hy]) => `<circle cx="${hx}" cy="${hy}" r="3.1" fill="#203dae" stroke="#fff" stroke-width="1.1"/>`).join('')}
    </g>
    <path d="M${cx - aw / 2 + 2} ${cy + ah / 2 - 2} L${cx + aw / 2 - 2} ${cy - ah / 2 + 2}" fill="none" stroke="#6d81bb" stroke-dasharray="4 4"/>
    <g text-anchor="middle" fill="#203dae" font-size="13.5" font-weight="800">
      <text x="${cx}" y="17">Width ${width}</text>
      <text transform="translate(35,${cy}) rotate(-90)">Height ${height}</text>
      <rect x="${cx - 44}" y="${cy - 24}" width="88" height="48" rx="8" fill="#dce6ffeb"/>
      <text x="${cx}" y="${cy + 2}" font-size="24" fill="#18294a">${tv.diagonal}″</text>
      <text x="${cx}" y="${cy + 16}" font-size="10.5" font-weight="700" fill="#3a4c68">VESA ${tv.vesa || '300 × 200'}</text>
    </g>
  </svg>`
}

export function bindTape({ state, spec, changeSize, applyModel }) {
  const dialog = $('tapeGuide')
  let choices,
    marks,
    lastUnit,
    lastModelKey = '',
    vesaBottomM = null,
    waitingForOffset = false,
    bracketDropM = 0
  // Keep the entered clearances in metres even when the header switches units.
  const available = [null, null]

  // Inject VESA Wall-Drilling & Soundbar Blueprint section + 1-Page Print action
  // dynamically so index.html stays untouched.
  const blueprint = document.createElement('section')
  blueprint.id = 'vesaBlueprint'
  blueprint.innerHTML = `
    <div class="row blueprintHead">
      <h3>Wall drilling &amp; soundbar</h3>
      <button type="button" id="printBlueprint" class="printBtn">Print 1-page blueprint</button>
    </div>
    <div class="tapePick vesaInputs">
      <label>Lower VESA from bottom (<span data-short-unit>cm</span>)
        <input id="vesaOffsetInput" type="number" inputmode="decimal" min="2" max="120" step="any" />
      </label>
      <label>Bracket rail drop (<span data-short-unit>cm</span>)
        <input id="bracketDropInput" type="number" inputmode="decimal" min="-40" max="60" step="any" value="0" />
      </label>
    </div>
    <div id="drillMarks" aria-live="polite" aria-atomic="true">
      <span>Lower drill <b id="drillLower"></b></span>
      <span>Upper drill <b id="drillUpper"></b></span>
      <span>Soundbar gap <b id="soundbarGap"></b></span>
    </div>
    <p id="vesaMeta"></p>
    <div id="torqueAlert" role="status" hidden></div>`
  dialog.insertBefore(blueprint, $('spaceCheck'))

  const bEl = (id) => blueprint.querySelector('#' + id)

  bEl('vesaOffsetInput').oninput = () => {
    const val = bEl('vesaOffsetInput').valueAsNumber
    const tv = spec()
    const [, vesaH] = parseVesa(tv)
    const offset = units.fromShort(val)
    waitingForOffset = !(Number.isFinite(offset) && offset >= 0.02 && offset <= tv.h - vesaH)
    if (!waitingForOffset) vesaBottomM = offset
    update()
  }
  bEl('bracketDropInput').oninput = () => {
    const val = bEl('bracketDropInput').valueAsNumber
    bracketDropM = Number.isFinite(val) ? Math.min(0.6, Math.max(-0.4, units.fromShort(val))) : 0
    update()
  }
  bEl('printBlueprint').onclick = () => {
    document.body.classList.add('printing-blueprint')
    const cleanup = () => {
      document.body.classList.remove('printing-blueprint')
      window.removeEventListener('afterprint', cleanup)
    }
    window.addEventListener('afterprint', cleanup)
    window.print()
    setTimeout(cleanup, 1500)
  }

  function checkSpace() {
    const [w, h] = available
    const msg = $('spaceResult')
    const height = $('includeFeet').checked ? spec().withStand : marks.height
    $('spaceHelp').textContent =
      'Allow ' +
      tape(marks.width) +
      ' wide × ' +
      tape(height) +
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
    const [, vesaH] = parseVesa(tv)
    if (lastModelKey !== tv.model) {
      lastModelKey = tv.model
      waitingForOffset = !!tv.estimatedOffset
      vesaBottomM = defaultVesaOffset(tv, vesaH)
      if (dialog.open) {
        bEl('vesaOffsetInput').value = waitingForOffset ? '' : units.shortNumber(vesaBottomM, 1)
      }
    }
    if (choices?.[0].diagonal !== tv.diagonal) {
      choices = [panel(tv.diagonal), ...models.filter((m) => m.diagonal === tv.diagonal)]
      for (const id of ['tvModel', 'tapeModel']) {
        $(id).replaceChildren(...choices.map((m) => new Option(series(m), m.model)))
        $(id).disabled = choices.length === 1
      }
    }
    for (const id of ['tvModel', 'tapeModel']) $(id).value = tv.model
    const write = (id, text) => {
      const node = $(id) || bEl(id)
      if (node && node.textContent !== text) node.textContent = text
    }
    write('caseWidth', length(tv.w))
    write('caseHeight', length(tv.h))
    $('spec').textContent = tv.link ? tv.model + ' ↗' : '16∶9 estimate'
    if (tv.link) $('spec').href = tv.link
    else $('spec').removeAttribute('href')
    if (!dialog.open) return

    const activeVesaBottom = vesaBottomM ?? defaultVesaOffset(tv, vesaH)
    marks = tapeMarks(s, tv, { vesaOffset: activeVesaBottom, railDrop: bracketDropM })
    $('tapeSize').value = tv.diagonal
    $('tapeDrawing').innerHTML = elevation(tv, activeVesaBottom, !waitingForOffset)
    write('tvBottom', tape(marks.bottom))
    write('tvCentre', tape(marks.centre))
    write('tvTop', tape(marks.top))

    const lowerDrill = marks.bottom + activeVesaBottom - bracketDropM
    const upperDrill = lowerDrill + vesaH
    const barGap = marks.stand ? tv.lift : Math.max(0, marks.bottom - (s.base || 0.54))
    write('drillLower', waitingForOffset ? '—' : tape(lowerDrill))
    write('drillUpper', waitingForOffset ? '—' : tape(upperDrill))
    write('soundbarGap', tape(barGap))

    const barFits = barGap >= 0.068
    const support = s.wall ? 'Wall mount' : s.cart ? 'Wheeled stand' : tape(s.base) + ' console'
    write('tapeSupport', support + ' · Measure up from the finished floor.')
    const angled = s.wall && (s.tvTilt || s.swivel)
    write(
      'tapeSteps',
      'Mark the centre line, then measure ' +
        tape(marks.halfWidth) +
        ' left and right. Tape the outer rectangle between Bottom and Top before drilling.' +
        (angled ? ' Outline shows the TV folded flat before tilt or swivel.' : ''),
    )
    write(
      'vesaMeta',
      'VESA ' +
        (tv.vesa || '300 × 200') +
        ' mm · Weight ' +
        units.weight(marks.stand ? tv.weight : (tv.caseWeight ?? tv.weight)) +
        (waitingForOffset
          ? ' · Measure from the bottom of the TV to the lower VESA holes and enter that distance to estimate the bracket marks.'
          : '') +
        ' · ' +
        (barFits
          ? 'Clears a standard ' + length(0.065) + ' Dolby Atmos soundbar.'
          : 'Tight soundbar clearance (< ' +
            length(0.068) +
            (marks.stand ? ' under stand).' : ' above ' + tape(s.base || 0.54) + ' console).')),
    )

    const torqueBox = bEl('torqueAlert')
    if (s.wall) {
      const shape = mountShape(s, tv)
      const torqueNm = Number.isFinite(shape.torqueNm)
        ? shape.torqueNm
        : (tv.caseWeight ?? tv.weight) * 9.80665 * shape.toFace
      const highTorque = Boolean(shape.torqueWarning) || torqueNm > 200
      torqueBox.hidden = false
      torqueBox.className = highTorque ? 'torqueWarn hot' : 'torqueWarn'
      torqueBox.textContent = highTorque
        ? 'High cantilever torque: ' +
          Math.round(torqueNm) +
          ' N·m at ' +
          tape(shape.toFace) +
          ' reach — anchor into two structural wall studs; never use drywall anchors.'
        : 'Wall-arm static moment: ' +
          Math.round(torqueNm) +
          ' N·m at ' +
          tape(shape.toFace) +
          ' wall-to-screen reach. Confirm stud fixings and bracket load rating.'
    } else {
      torqueBox.hidden = true
    }

    write(
      'tapeBase',
      marks.stand
        ? 'With its stand, the TV is ' +
            tape(tv.withStand) +
            ' tall. The feet require ' +
            units.dimensions(tv.footWidth, tv.footDepth) +
            ' (width × depth).'
        : s.cart
          ? 'Verify VESA hole height on the rolling column, load rating and wheel locks.'
          : 'OLED VESA patterns often sit in the lower chassis. Measure your actual TV backplate and bracket rail drop before drilling.',
    )

    if (lastUnit !== units.system) {
      fields.forEach((id, i) => {
        $(id).value = Number.isFinite(available[i]) ? units.shortNumber(available[i], 2) : ''
      })
      if (document.activeElement !== bEl('vesaOffsetInput'))
        bEl('vesaOffsetInput').value = waitingForOffset
          ? ''
          : units.shortNumber(activeVesaBottom, 1)
      if (document.activeElement !== bEl('bracketDropInput'))
        bEl('bracketDropInput').value = units.shortNumber(bracketDropM, 1)
      for (const node of blueprint.querySelectorAll('[data-short-unit]'))
        node.textContent = units.shortUnit
      lastUnit = units.system
    }
    checkSpace()
  }
  function open() {
    const s = state()
    const tv = spec()
    const [, vesaH] = parseVesa(tv)
    vesaBottomM ??= defaultVesaOffset(tv, vesaH)
    bEl('vesaOffsetInput').value = waitingForOffset ? '' : units.shortNumber(vesaBottomM, 1)
    bEl('bracketDropInput').value = units.shortNumber(bracketDropM, 1)
    for (const node of blueprint.querySelectorAll('[data-short-unit]'))
      node.textContent = units.shortUnit
    lastUnit = units.system
    $('includeFeet').checked = !s.wall && !s.cart
    dialog.showModal()
    update()
    dialog.scrollTop = 0
  }
  $('markTv').onclick = open
  if ($('studyMeasure')) $('studyMeasure').onclick = open
  $('closeTape').onclick = () => dialog.close()
  return { update, open }
}
