import { cartSpec, cartWarning } from './rolling.js'
import { optionsForRoom, plugDistance, wallPoint } from './layout-options.js'
import { plan } from './comparison.js'
import { walls } from './planner.js'
import { bearingText } from './solar.js'
import { acoustics } from './acoustics.js'
import { units, splitFeet, joinFeet, exactMetres, tapeMeasure } from './units.js'
import { mountShape } from './mount.js'
import './options.css'

const $ = (id) => document.getElementById(id)
const m = (x) => units.distance(x)
const length = (x) => units.length(x, 1)
const degrees = (x) => x.toFixed(1) + '°'
const from = (side) => ({ back: 'left', right: 'top', front: 'right', left: 'bottom' })[side]
export function bindOptions({
  dims,
  room,
  state,
  label,
  demo,
  privateRoom,
  solids,
  screen,
  openPlan,
  openComparison,
  daylightUI,
  select,
  apply,
}) {
  const { W, D, H } = dims
  const name = privateRoom
    ? 'My lounge'
    : demo
      ? 'Sample lounge'
      : room.id === 'my-room'
        ? 'My lounge'
        : 'Room'
  if (!demo) $('measureRoom').textContent = 'Room dimensions'
  const dialog = document.createElement('dialog')
  dialog.id = 'optionsPanel'
  dialog.setAttribute('aria-labelledby', 'optionsTitle')
  document.body.append(dialog)
  dialog.innerHTML = `<div class="row"><h2 id="optionsTitle">Where should the TV go?</h2><button id="optionsClose">Done</button></div>
 <p id="choicesAbout"></p>
 <div class="choiceTools"><button id="changeDims">Dimensions</button><button id="changeSeats">Furniture</button><button id="changeSun">Sun &amp; shades</button><button id="changeScreen">Compare TVs</button></div>
 <div class="choiceOptions"><label>Try a TV<select id="tryMount"><option value="stand">On a console</option><option value="cart">On wheels</option><option value="wall">Wall mounted</option></select></label>
 <label>Seating<select id="tryMove"></select></label></div>
 <details id="socketBox"><summary>Power point <span id="socketStatus">· optional</span></summary>
 <div class="choiceOptions"><label>Wall<select id="socketWall"><option value="">Unmarked</option>${Object.entries(
   walls,
 )
   .map(([k, v]) => '<option value="' + k + '">' + v + '</option>')
   .join('')}</select></label>
 <div class="socketOffsetGroup"><span id="socketCorner">From corner</span>
  <div class="socketInputs">
   <label id="socketFeetWrap" hidden><input id="socketFeet" type="number" step="1" min="0" inputmode="numeric" aria-label="Power point feet"><span>ft</span></label>
   <label><input id="socketPos" type="number" step="any" inputmode="decimal" min="0" required aria-label="Power point offset"><span id="socketUnit">m</span></label>
  </div>
 </div></div>
 <p>Power distances are straight lines across the plan. Allow for the real route, furniture, outlet height and cable slack.</p></details>
 <div id="choices"></div>
 <p id="excludedOptions"></p>
 <details><summary>How the shortlist works</summary><p>We test up to five TV positions along the longest solid part of each wall, with the current seat position and optionally four centred alternatives. We keep your current angles for the baseline and start each new option parallel to its wall. We exclude TV and selected seat conflicts, a <span id="doorClearance"></span> strip at doors and seats behind the screen. Other furniture stays put. Check full routes and door swings separately.</p>
 <p>Each wall shows one candidate, prioritising clear views, then seats in the target range, worst blockage, fewer window paths and a field near 35°. Peak sun is shown separately. Sunlight is sampled every ten minutes. The reflection count is a daytime possibility, independent of cloud or brightness. A different placement could still work.</p></details>
 <h3>Shopping note</h3><p>Choose a layout above to see its measurements before moving anything.</p><pre id="shoppingList"></pre>
 <div class="row"><button id="saveShopping">Save note</button><button id="copyShopping">Copy note</button></div>`
  const storage = 'tv-room-power/' + (demo ? 'sample' : room.id)
  let list = [],
    chosen = 0,
    offset = 1,
    socket = null
  try {
    const point = JSON.parse(localStorage.getItem(storage))
    if (point && Object.hasOwn(walls, point.side) && Number.isFinite(point.offset)) {
      $('socketWall').value = point.side
      offset = point.offset
    }
  } catch {}
  const actions = {
    optionsClose: () => {},
    changeDims: openPlan,
    changeSeats: () => select('room'),
    changeSun: () => select('sun'),
    changeScreen: openComparison,
  }
  for (const [id, fn] of Object.entries(actions))
    $(id).onclick = () => {
      dialog.close()
      fn()
    }
  function syncSocketFields() {
    const imp = units.imperial
    $('socketFeetWrap').hidden = !imp
    $('socketUnit').textContent = imp ? 'in' : 'm'
    if (!Number.isFinite(offset)) {
      $('socketFeet').value = ''
      $('socketPos').value = ''
      return
    }
    if (imp) {
      const [ft, ins] = splitFeet(Math.max(0, offset), 1)
      $('socketFeet').value = ft
      $('socketPos').value = ins
    } else {
      $('socketPos').value = exactMetres(offset)
    }
  }
  function readSocketOffset() {
    if (units.imperial) {
      const ft = $('socketFeet').value === '' ? 0 : $('socketFeet').valueAsNumber
      const ins = $('socketPos').value === '' ? 0 : $('socketPos').valueAsNumber
      return joinFeet(ft, ins)
    }
    return $('socketPos').valueAsNumber
  }
  function note(i) {
    chosen = i
    const o = list[i],
      { state: s, analysis: a, panel: p, peak } = o,
      t = s.points.tv,
      seat = s.points[s.sofa]
    const power = plugDistance(t, dims, socket)
    const location = daylightUI.setting
    const worst =
      a.rows.find((r) => r.m.behind) ||
      a.rows.reduce((b, r) => (r.block.covered > b.block.covered ? r : b))
    const shape = s.wall ? mountShape(s, p) : null
    const torqueNm = shape
      ? Math.round(
          Number.isFinite(shape.torqueNm) ? shape.torqueNm : p.weight * 9.80665 * shape.toFace,
        )
      : 0
    const copy = [
      'TV Room Simulator · ' + (i ? walls[s.side] + ' wall' : 'Current room'),
      m(W) + ' wide × ' + m(D) + ' deep × ' + m(H) + ' ceiling',
      s.size +
        '″ ' +
        p.model +
        ' · ' +
        length(p.w) +
        ' wide × ' +
        length(p.h) +
        ' high without stand',
      'Weight on feet · ' + units.weight(p.weight) + '. VESA · ' + p.vesa + ' mm.',
      s.wall
        ? 'Wall mount · centre ' +
          tapeMeasure(s.centre, units.system) +
          ' (bottom ' +
          tapeMeasure(s.centre - p.h / 2, units.system) +
          ') above floor. ' +
          (s.swivel || s.tvTilt
            ? 'Swivel ' +
              Math.abs(s.swivel) +
              '°' +
              (s.swivel ? (s.swivel > 0 ? ' right' : ' left') : '') +
              ', tilt ' +
              Math.abs(s.tvTilt) +
              '°' +
              (s.tvTilt ? (s.tvTilt > 0 ? ' down' : ' up') : '') +
              '. Reach ' +
              length(shape.toFace) +
              ', static torque ~' +
              torqueNm +
              ' N·m. '
            : '') +
          (torqueNm > 200
            ? 'WARNING: High cantilever torque — anchor into two wall studs. '
            : 'Verify bracket, fixings and wall.')
        : s.cart
          ? 'Rolling stand · ' +
            units.dimensions(cartSpec.width, cartSpec.depth) +
            ' base. Screen centre ' +
            tapeMeasure(s.centre, units.system) +
            ' above floor. Verify VESA offset, load and brakes.'
          : 'Console · ' +
            length(s.cabinet) +
            ' wide × ' +
            length(0.42) +
            ' deep × ' +
            length(s.base) +
            ' high. Feet span ' +
            units.footprint(p.footWidth, p.footDepth) +
            ' (rounded up).',
      s.cart
        ? cartWarning(s.size)
        : !s.wall && (s.cabinet < p.footWidth || p.footDepth > 0.42)
          ? 'Warning · standard feet exceed console.'
          : !s.wall && s.cabinet < p.w
            ? 'Screen extends beyond the console.'
            : '',
      'Eye-level target · centre ' +
        tapeMeasure(a.heights.centre, units.system) +
        ', console top ' +
        tapeMeasure(a.heights.stand, units.system) +
        ' with these feet.',
      'Centres measured from left and top walls',
      'TV · ' + m(t.x) + ' across, ' + m(t.z) + ' down, yaw ' + Math.round(t.a) + '°',
      label(s.sofa) + ' · ' + m(seat.w) + ' wide × ' + m(seat.d) + ' deep × ' + m(seat.h) + ' high',
      'Seat · ' + m(seat.x) + ' across, ' + m(seat.z) + ' down, yaw ' + Math.round(seat.a) + '°',
      'Yaw 0° faces down the plan, 90° points right.',
      a.rows.length + ' viewing positions · ' + o.clear + ' clear · ' + a.good + ' in range',
      'Seat ' +
        a.focus.number +
        ' · ' +
        m(a.focus.m.dist) +
        ' to TV · ' +
        degrees(a.focus.m.fov) +
        ' field · ' +
        degrees(a.focus.m.off) +
        ' off-axis',
      o.maxBlock
        ? 'Most obstructed · seat ' +
          worst.number +
          ' · up to ' +
          Math.round(o.maxBlock * 100) +
          '% out of view'
        : '',
      location.d.date +
        ' · top wall faces ' +
        bearingText(-s.north) +
        ' · ' +
        Math.round(100 * location.openArea) +
        '% of glass exposed',
      o.hits.exposed +
        ' possible window reflections by seat · ' +
        (peak.count
          ? peak.percent + '% peak sunlit area at ' + peak.time
          : 'no direct sun found in 10-minute samples'),
      'Room decay estimate · ' + acoustics(dims, s).mean.toFixed(2) + ' s, mid frequencies.',
      power === null
        ? 'Confirm where power and data connect.'
        : 'At least ' + m(power) + ' to power in plan. Measure the actual route.',
      'Verify TV weight, console rating, door swings, delivery access, paths and reflections before purchase.',
      p.link || '',
    ]
    $('shoppingList').textContent = copy.filter(Boolean).join('\n')
    $('copyShopping').textContent = 'Copy note'
    for (const b of dialog.querySelectorAll('[data-note]'))
      b.setAttribute('aria-pressed', +b.dataset.note === chosen)
  }
  function display() {
    $('choices').innerHTML = list
      .map((o, i) => {
        const { state: s, analysis: a, clear, peak, hits } = o,
          n = a.rows.length
        const dist = plugDistance(s.points.tv, dims, socket)
        let map = plan(o, dims, a.focus.number - 1)
        if (socket) {
          const [x, z] = wallPoint(socket.side, socket.offset, dims)
          map = map.replace(
            '</svg>',
            `<circle cx="${x}" cy="${z}" r=".13" fill="#734bc3" stroke="white" stroke-width=".028"/></svg>`,
          )
        }
        const worst =
          a.rows.find((r) => r.m.behind) ||
          [...a.rows].sort(
            (a, b) => b.block.covered - a.block.covered || b.grade - a.grade || b.m.off - a.m.off,
          )[0]
        const weak = worst.grade
          ? 'Seat ' +
            worst.number +
            ' · ' +
            (worst.block.covered
              ? Math.round((100 * worst.block.covered) / worst.block.total) + '% blocked'
              : worst.reason)
          : 'All seats meet the targets'
        return `<article><div class="miniPlan">${map}</div><div class="choiceInfo">
    <h3>${i ? walls[s.side] + ' wall' : 'Current layout'} · ${s.wall ? 'mount' : s.cart ? 'wheels' : 'console'}</h3>
    <b>${clear}/${n} clear · ${a.good}/${n} in range</b>
    <p>${weak}<br>${hits.exposed} with window paths · ${peak.count ? peak.percent + '% sunlit at ' + peak.time : 'no direct sun found'}<br>
    ${s.wall || s.cart ? 'Centre ' + length(s.centre) : 'Console ' + length(s.cabinet) + ' wide × ' + length(s.base) + ' high'}${dist === null ? '' : ' · ≥ ' + m(dist) + ' to power'}</p>
    <div class="choiceActions"><button data-note="${i}">Shopping note</button>${i ? '<button data-arrange="' + i + '">Try layout</button>' : ''}</div>
    </div></article>`
      })
      .join('')
    note(chosen)
  }
  function refreshUnits() {
    $('roomIdentity').textContent = name + ' · ' + units.roomSize(W, D)
    $('doorClearance').textContent = units.length(0.6)
    syncSocketFields()
    if (dialog.open) render()
  }
  function point() {
    const side = $('socketWall').value,
      input = $('socketPos'),
      feetInput = $('socketFeet'),
      limit = side === 'left' || side === 'right' ? D : W
    input.disabled = !side
    feetInput.disabled = !side
    if (units.imperial) {
      const [maxFt] = splitFeet(limit, 1)
      feetInput.max = maxFt + 1
      input.max = 11.99
    } else {
      input.max = exactMetres(limit)
    }
    $('socketCorner').textContent = 'From ' + (side ? from(side) : 'corner')
    const valid =
      side &&
      input.validity.valid &&
      (!units.imperial || feetInput.validity.valid) &&
      Number.isFinite(offset) &&
      offset >= 0 &&
      offset <= limit + 1e-6
    socket = valid ? { side, offset: Math.min(limit, offset) } : null
    $('socketStatus').textContent = socket
      ? '· ' + walls[side] + ' wall, ' + m(socket.offset)
      : side
        ? '· enter 0 to ' + m(limit)
        : '· optional'
    try {
      if (socket || !side) localStorage.setItem(storage, JSON.stringify(socket))
    } catch {}
  }
  function render() {
    point()
    const s = state(),
      setting = daylightUI.setting
    $('choicesAbout').textContent =
      name +
      ' · ' +
      s.size +
      '″ · ' +
      setting.location +
      ' · ' +
      setting.d.date +
      ' · top faces ' +
      bearingText(-s.north) +
      ' · ' +
      Math.round(100 * setting.openArea) +
      '% of glass exposed'
    const { baseline, winners, excluded } = optionsForRoom(
      s,
      screen(),
      dims,
      solids,
      setting,
      $('tryMount').value,
      $('tryMove').value === 'move',
    )
    list = [baseline, ...winners]
    chosen = 0
    $('excludedOptions').textContent =
      (winners.length
        ? ''
        : 'No alternative passed. Try moving furniture or changing the screen size. ') +
      excluded.join('. ')
    display()
  }
  $('tryMount').onchange = $('tryMove').onchange = render
  $('socketWall').onchange =
    $('socketPos').oninput =
    $('socketFeet').oninput =
      (event) => {
        if (event.target.id === 'socketPos' || event.target.id === 'socketFeet') {
          offset = readSocketOffset()
        }
        point()
        display()
      }
  $('choices').onclick = (e) => {
    if (e.target.dataset.arrange) {
      dialog.close()
      apply(list[+e.target.dataset.arrange])
    } else if (e.target.dataset.note) {
      note(+e.target.dataset.note)
      $('shoppingList').scrollIntoView({ block: 'center' })
    }
  }
  $('saveShopping').onclick = () => {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(
      new Blob([$('shoppingList').textContent], { type: 'text/plain;charset=utf-8' }),
    )
    a.download = 'lounge-shopping-note.txt'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 5000)
  }
  $('copyShopping').onclick = async () => {
    try {
      await navigator.clipboard.writeText($('shoppingList').textContent)
      $('copyShopping').textContent = 'Copied'
    } catch {
      window.getSelection().selectAllChildren($('shoppingList'))
      $('copyShopping').textContent = 'Text selected'
    }
  }
  function open() {
    const s = state()
    daylightUI.pause()
    syncSocketFields()
    $('tryMove').replaceChildren(
      new Option('Move ' + label(s.sofa), 'move'),
      new Option('Keep seats fixed', 'keep'),
    )
    $('tryMount').value = s.wall ? 'wall' : s.cart ? 'cart' : 'stand'
    render()
    dialog.showModal()
    dialog.scrollTop = 0
  }
  $('measureRoom').onclick = openPlan
  $('arrangeRoom').onclick = $('roomLayouts').onclick = open
  return { open, refreshUnits }
}
