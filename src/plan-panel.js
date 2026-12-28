import { createPlan, readPlan, storageKey, walls, metres } from './planner.js'
import { units, splitFeet, joinFeet, exactMetres } from './units.js'
import './plan.css'

// Keep the original metres alongside each displayed pair. Switching back and
// forth must never move a window by the rounding error of the inch readout.
function fields(key, label, n, id) {
  const valid = Number.isFinite(n)
  const [feet, inches] = valid ? splitFeet(n, 2) : ['', '']
  const input = (value, suffix, name, secondary = false) =>
    `<label><input type="number" ${id ? `id="${id}${secondary ? 'In' : ''}"` : ''}
      ${secondary ? 'data-inch' : `data-m="${key}"`} value="${value}" min="0" step="any"
      aria-label="${label} in ${name}" inputmode="decimal"><span>${suffix}</span></label>`
  if (!units.imperial) return input(valid ? exactMetres(n) : '', 'm', 'metres')
  return input(feet, 'ft', 'feet') + input(inches, 'in', 'inches', true)
}
function number(key, label, n, id = '') {
  return `<div class="lengthField"><span class="fieldName">${label}</span>
    <div class="fieldValues" data-metres="${n}">${fields(key, label, n, id)}</div></div>`
}
function readLength(group) {
  const primary = group.querySelector('[data-m]')
  const secondary = group.querySelector('[data-inch]')
  const values = [...group.querySelectorAll('input')]
  if (values.every((el) => !el.value) || values.some((el) => !el.validity.valid)) return NaN
  if (values.every((el) => el.value === el.defaultValue)) return Number(group.dataset.metres)
  if (!secondary) return exactMetres(primary.valueAsNumber)
  return joinFeet(+primary.value, +secondary.value)
}
const wallLength = (p, w) => (['left', 'right'].includes(w) ? p.depth : p.width)
function preview(plan) {
  const { width: w, depth: d, openings } = plan
  const k = Math.min(248 / w, 138 / d)
  const X = 160 - (w * k) / 2,
    Y = 87 - (d * k) / 2
  const point = (wall, t) =>
    ({ back: [t, 0], right: [w, t], front: [w - t, d], left: [0, d - t] })[wall]
  const edges = openings
    .map(({ side, near, far, type }, i) => {
      const [x, z] = point(side, near),
        [u, v] = point(side, far)
      const col = type === 'window' ? '#1979b0' : '#bc5c24'
      return `<path d="M${x * k} ${z * k}L${u * k} ${v * k}" stroke="${col}" stroke-width="6"/>
    <circle cx="${((u + x) * k) / 2}" cy="${((v + z) * k) / 2}" r="9" fill="${col}"/><text x="${((u + x) * k) / 2}" y="${((v + z) * k) / 2 + 3.7}" fill="white" font-size="10">${i + 1}</text>`
    })
    .join('')
  return `<svg viewBox="0 0 320 180" text-anchor="middle" fill="#344259" font-weight="700" font-size="12" role="img" aria-label="Room outline with numbered openings">
 <g transform="translate(${X} ${Y})"><rect width="${w * k}" height="${d * k}" fill="#fff" stroke="#485775" stroke-width="3"/>
 ${edges}</g></svg><div class="planSize">${units.roomSize(w, d)} · ${units.area(w * d)}</div>`
}
export function bindPlan({ dims, room, state }) {
  const saved = readPlan(),
    custom = room.id === 'my-room'
  const dialog = document.createElement('dialog')
  dialog.id = 'planEditor'
  dialog.setAttribute('aria-labelledby', 'planTitle')
  document.body.append(dialog)
  const $ = (id) => document.getElementById(id)
  const change = $('switchPlan')
  if (custom || saved) {
    change.hidden = false
    change.href = custom ? './?view=sun' : '?custom&view=sun'
    change.textContent = custom ? 'Back to original room →' : 'Open saved room →'
  }
  const start = saved || {
    width: dims.W,
    depth: dims.D,
    height: dims.H,
    openings: [
      {
        type: 'window',
        side: 'right',
        near: metres(dims.D * 0.15),
        far: metres(dims.D * 0.62),
        bottom: 0.55,
        top: Math.min(2.12, dims.H),
      },
    ],
  }
  dialog.innerHTML = `<form id="planForm">
   <div class="row"><h2 id="planTitle">${saved ? 'Edit my room' : 'Build my room'}</h2><button type="button" id="planCancel">Cancel</button></div>
   <p>Measure inside the walls of a rectangular room. ${saved ? 'Your furniture stays in place where it fits. Check for overlaps after resizing.' : 'Start with a TV and a sofa, then add seats in Room.'} Your original room stays separate.</p>
   <div class="row planPreferences"><label for="planUnits">Units</label><select id="planUnits" aria-label="Measurement units"></select><span>TV sizes stay in inches.</span></div>
   <div id="planTop"><div class="planDims"></div><div id="planGrid"></div></div>
   <div class="row planExtras"><h3>Openings</h3><button type="button" id="addPane">+ Window</button><button type="button" id="addDoor">+ Door</button></div>
   <p>Measure from the corner shown on each row. Sill and top are heights above the floor. Doors lead indoors.</p>
   <div id="planOpenings"></div>
   <footer><div id="planError" role="alert"></div>
   <div class="row"><button type="button" id="planExport">Export room.json</button><button type="submit" id="planApply">Use this room →</button></div>
   <p>Stored in this browser. Measurements and location stay off the web.</p></footer></form>`
  const list = $('planOpenings')
  const inputs = (root) =>
    Object.fromEntries(
      [...root.querySelectorAll('[data-m]')].map((el) => [
        el.dataset.m,
        readLength(el.closest('.fieldValues')),
      ]),
    )
  const values = () => ({
    ...inputs($('planTop')),
    openings: Array.from(list.children, (el) => {
      const { near, size, bottom = 0, top } = inputs(el)
      return {
        near,
        far: exactMetres(near + size),
        bottom,
        top,
        type: el.dataset.type,
        side: el.querySelector('select').value,
      }
    }),
  })
  const validate = () => {
    const p = values()
    for (const [i, row] of Array.from(list.children).entries()) {
      row.querySelector('b').textContent =
        i + 1 + '. ' + (row.dataset.type === 'window' ? 'Window' : 'Door')
      const field = row.querySelector('[data-m="near"]').closest('.lengthField')
      const label =
        'From ' + { back: 'left', front: 'right', left: 'bottom', right: 'top' }[p.openings[i].side]
      field.querySelector('.fieldName').textContent = label
      for (const input of field.querySelectorAll('input')) {
        const suffix = input.hasAttribute('data-inch')
          ? 'inches'
          : units.imperial
            ? 'feet'
            : 'metres'
        input.setAttribute('aria-label', label + ' in ' + suffix)
      }
    }
    try {
      const plan = createPlan(p)
      $('planError').textContent = ''
      $('planGrid').innerHTML = preview(plan)
      return plan
    } catch (e) {
      $('planGrid').textContent = 'Check measurements'
      $('planError').textContent = e.message
      return null
    }
  }
  function append({ type, side, near, far, bottom, top }) {
    const el = document.createElement('div')
    el.dataset.type = type
    el.innerHTML = `<div class="row"><b></b><select aria-label="Wall">${Object.entries(walls)
      .map(([key, label]) => '<option value="' + key + '">' + label + ' wall</option>')
      .join('')}</select>
     <button type="button">Remove</button></div>
     <div class="planDims">${number('near', 'From corner', near)}${number('size', 'Width', exactMetres(far - near))}
     ${type === 'window' ? number('bottom', 'Sill', bottom) : ''}${number('top', 'Top', top)}</div>`
    el.querySelector('select').value = side
    el.querySelector('button').onclick = () => {
      el.remove()
      validate()
    }
    list.append(el)
  }
  function add(type) {
    const p = validate()
    if (!p) return
    const size = type === 'window' ? 1.2 : 0.85
    for (const side of ['front', 'left', 'right', 'back']) {
      const length = wallLength(p, side)
      let prev = 0
      for (const o of [
        ...p.openings.filter((o) => o.side === side).sort((a, b) => a.near - b.near),
        { near: length },
      ]) {
        if (o.near - prev > size + 0.15) {
          const near = metres((o.near + prev - size) / 2)
          append({
            side,
            type,
            near,
            far: metres(near + size),
            bottom: 0.55,
            top: Math.min(2.1, p.height),
          })
          validate()
          list.lastChild.scrollIntoView({ block: 'center' })
          return
        }
        prev = o.far
      }
    }
    $('planError').textContent = 'Make more space on a wall before adding another opening.'
  }
  $('addPane').onclick = () => add('window')
  $('addDoor').onclick = () => add('portal')
  $('planForm').oninput = (event) => {
    if (event.target.id !== 'planUnits') validate()
  }
  $('planCancel').onclick = () => dialog.close()
  $('planExport').onclick = () => {
    const p = validate()
    if (!p) return
    const a = document.createElement('a')
    a.href = URL.createObjectURL(
      new Blob([JSON.stringify(p, null, 2)], { type: 'application/json' }),
    )
    a.download = 'room.json'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 30000)
  }
  $('planForm').onsubmit = (e) => {
    e.preventDefault()
    const p = validate()
    if (!p) return
    try {
      localStorage.setItem(storageKey, JSON.stringify(p))
      if (!saved) localStorage.setItem('tv-room-v1/my-room/north', JSON.stringify(state().north))
      location.assign('?custom&view=sun')
    } catch {
      $('planError').textContent = 'Allow storage to save this room, or export room.json.'
    }
  }
  function open() {
    list.replaceChildren()
    $('planForm').reset()
    $('planUnits').value = units.system
    dialog.querySelector('#planTop .planDims').innerHTML =
      number('width', 'Width', start.width, 'planW') +
      number('depth', 'Depth', start.depth, 'planD') +
      number('height', 'Ceiling', start.height, 'planH')
    start.openings.forEach(append)
    validate()
    dialog.showModal()
    dialog.scrollTop = 0
  }
  function refreshUnits() {
    if (!dialog.open) return
    for (const group of dialog.querySelectorAll('.fieldValues')) {
      const n = readLength(group)
      const primary = group.querySelector('[data-m]')
      const label = group.previousElementSibling.textContent
      group.dataset.metres = n
      group.innerHTML = fields(primary.dataset.m, label, n, primary.id)
    }
    validate()
  }
  $('editPlan').onclick = open
  return { open, refreshUnits }
}
