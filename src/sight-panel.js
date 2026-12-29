import { heightKey, supportCode } from './rolling.js'
import {
  analyse,
  grades,
  imageRadius,
  cols,
  gridRows,
  advice,
  audienceSize,
  switchEighth,
  suggest,
} from './sightlines.js'
import { chairPlaces, placeName, useSeat, setEye, cushionHeight } from './seats.js'
import { clamp, add, vec, rad } from './study.mjs'
import { mountShape } from './mount.js'
import './sight-panel.css'
import { units } from './units.js'
import { lengthSlider, readSlider } from './unit-controls.js'

const $ = (id) => document.getElementById(id)
const length = (v) => units.length(v)
const heightText = (v) => units.length(v, 1)
const m = (v) => units.distance(v)
const angle = (v) => v.toFixed(1) + '°'

// Side elevation uses one scale for distance and height so the slope matches the actual vertical angle.
function sideProfile(s, r, panel) {
  const pitch = (s.wall ? s.tvTilt || 0 : 0) * rad
  const h = s.centre + (panel.h * Math.cos(pitch)) / 2,
    low = 2 * s.centre - h
  const x0 = 28,
    base = 101,
    scale = Math.min(
      206 / Math.max(0.01, r.m.flat + (s.wall ? mountShape(s, panel).toFace : 0)),
      78 / Math.max(h, r.eye + 0.15),
    )
  const lean = (panel.h / 2) * Math.sin(pitch) * scale
  const x = x0 + scale * r.m.flat,
    y = (v) => base - v * scale
  const eye = y(r.eye),
    centre = y(s.centre),
    tilt = r.m.tilt
  const color = grades[Math.abs(tilt) > 22 ? 2 : Math.abs(tilt) > 15 ? 1 : 0]
  const label =
    angle(Math.abs(tilt)) + (Math.abs(tilt) < 0.05 ? ' level' : tilt > 0 ? ' up' : ' down')
  const seat = y(s.points[r.sofa].y + cushionHeight(r.sofa, s.points[r.sofa]))
  return `<svg viewBox="0 0 300 121" role="img" aria-label="Seat ${r.number} at ${length(r.eye)}, screen centre at ${length(s.centre)}, ${label}">
  <text x="9" y="15" font-weight="750">Seat ${r.number} · ${label}</text>
  <text x="291" y="15" text-anchor="end" fill="${color}">${Math.abs(tilt) > 15 ? 'Adjust height' : 'Within ±15°'}</text>
  <path d="M9 101H291 M${x0} ${eye}H${x}" stroke="#94a4b1" stroke-dasharray="3 3"/>
  <path d="M${x0} ${eye} L${x - lean} ${y(h)} L${x + lean} ${y(low)} Z" fill="${color}" opacity=".09"/>
  <path d="M${x0} ${eye} L${x} ${centre}" stroke="${color}" stroke-width="1.75"/>
  <path d="M13 ${eye + 7}V${seat + 4}H40 M16 ${seat + 4}V98 M37 ${seat + 4}V98" fill="none" stroke="#728094" stroke-width="4" stroke-linecap="round"/>
  <path d="M24 ${eye + 6} V${seat - 3} H43 L47 98 h5" stroke="#27354e" stroke-width="5" stroke-linejoin="round" stroke-linecap="round" fill="none"/>
  <circle cx="24" cy="${eye}" r="6" fill="#27354e"/><circle cx="${x0}" cy="${eye}" r="2.5" fill="${color}" stroke="white"/>
  ${s.wall ? `<path d="M${x + Math.max(4, scale * mountShape(s, panel).toFace)} ${y(h) - 5}V101" stroke="#adbac6" stroke-width="3"/>` : s.cart ? `<path d="M${x} ${centre}h6V85l-12 13h13l-1-13" stroke="#3e4659" stroke-width="2.5" fill="none"/><g fill="#222e46"><circle cx="${x + 7}" cy="99" r="2"/><circle cx="${x - 6}" cy="99" r="2"/></g>` : `<path d="M${x} ${y(low)}V${y(s.base)}" stroke="#222e46" stroke-width="4"/><rect x="${x - 9}" y="${y(s.base)}" height="${s.base * scale}" width="18" fill="#c29b6b"/>`}
  <path d="M${x - lean} ${y(h)}L${x + lean} ${y(low)}" stroke="#1d3047" stroke-width="5" stroke-linecap="round"/>
  <circle cx="${x}" cy="${centre}" r="3.4" fill="${color}" stroke="white"/>
  <text x="${x + 10}" y="${centre + 4}" font-weight="750">${length(s.centre)}</text>
  <text x="9" y="116">Eyes at ${length(r.eye)}</text><text x="291" y="116" text-anchor="end">${m(r.m.flat)} along floor</text>
 </svg>`
}
const esc = (v) =>
  String(v).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
const fill = (id, t) => {
  const e = $(id)
  if (e.textContent !== t) e.textContent = t
}
const rowName = (s, r, label) =>
  label(r.sofa) + (chairPlaces(s.points[r.sofa]).length > 1 ? ' · ' + placeName(r.seat) : '')
function pin(i, k) {
  return '<span class="seatnum" style="--status:' + grades[k] + '">' + i + '</span>'
}
export function drawViews(s, data, panel, xy, flat) {
  const t = s.points.tv
  const { focus, rows } = data
  const dest = xy(focus.m.target, s.centre)
  const points = (list) => list.map((p) => p.join(',')).join(' ')
  const arc = (fov, limit = 35) =>
    Array.from({ length: 29 }, (_, i) => {
      const theta = (i / 14 - 1) * limit
      return xy(
        add(focus.m.target, vec(t.a + theta), imageRadius(panel, fov, theta)),
        flat ? 0 : 0.016,
      )
    })
  let out = '<g class="viewmap">'
  const polygon = (pts, col, alpha, stroke = 'none') =>
    (out +=
      '<polygon points="' +
      points(pts) +
      '" fill="' +
      col +
      '" fill-opacity="' +
      alpha +
      '" stroke="' +
      stroke +
      '" stroke-width="1.2" />')
  const line = (a, b, col, w, dash = '') =>
    (out +=
      '<line x1="' +
      a[0] +
      '" y1="' +
      a[1] +
      '" x2="' +
      b[0] +
      '" y2="' +
      b[1] +
      '" stroke="' +
      col +
      '" stroke-width="' +
      w +
      '" stroke-dasharray="' +
      dash +
      '" stroke-linecap="round"/>')
  const dot = (x, y, r, col, border = 1.6) =>
    (out +=
      '<circle cx="' +
      x +
      '" cy="' +
      y +
      '" r="' +
      r +
      '" fill="' +
      col +
      '" stroke="white" stroke-width="' +
      border +
      '"/>')
  const text = (x, y, txt, c, size) =>
    (out +=
      '<text x="' +
      x +
      '" y="' +
      y +
      '" font-size="' +
      size +
      '" text-anchor="middle" fill="' +
      c +
      '" font-weight="800">' +
      txt +
      '</text>')
  polygon([...arc(40), ...arc(30).reverse()], '#12ae7b', 0.24, '#057e5a')
  const ends = [-1, 1].map((v) =>
    xy(add(focus.m.target, vec(t.a + 90), (v * panel.active) / 2), s.centre),
  )
  line(...ends, '#233459', 5)
  const active = xy(focus.m.eye, focus.eye)
  if (!focus.m.behind) polygon([active, ...ends], grades[focus.grade], 0.085)
  for (const r of [...rows.filter((r) => r !== focus), focus]) {
    const start = xy(r.m.eye, r.eye),
      col = grades[r.grade]
    line(start, dest, '#ffffffb5', r === focus ? 5 : 3.4)
    line(start, dest, col, r === focus ? 3.4 : 2.2, r.grade === 2 ? '5 4' : '')
    if (r === focus) {
      for (const e of ends) line(start, e, col, 1, '4 4')
      line(start, xy(add(r.m.eye, vec(s.points[r.sofa].a), 0.27), r.eye), '#192238', 2.2)
    }
  }
  dot(...dest, 4, '#192238')
  for (const r of rows) {
    const [x, y] = xy(r.m.eye, r.eye),
      col = grades[r.grade]
    out +=
      '<g class="eyePin" data-eye="' +
      r.number +
      '" role="button" tabindex="0" aria-label="Select seat ' +
      r.number +
      '"><title>Seat ' +
      r.number +
      ' · ' +
      r.reason +
      ' · ' +
      m(r.m.dist) +
      ' · ' +
      angle(r.m.fov) +
      '</title>'
    if (r === focus) dot(x, y, 15, '#182a44', 1)
    dot(x, y, r === focus ? 12 : 10.8, col)
    text(x, y + 3.9, r.number, 'white', 11.4)
    out += '</g>'
  }
  return out + '</g>'
}

export function viewingPanel({
  state,
  label,
  chairs,
  act,
  screen,
  view,
  showTab,
  loadGroup,
  reset,
  resizeTV,
  sizes,
  mount,
  limit,
  change,
  sample,
  W,
  D,
}) {
  const panel = $('sightStudy')
  panel.innerHTML = `
  <div class="study-head"><h2>Seat check</h2><select id="studySize" aria-label="TV diagonal"></select></div>
  <button id="studyMeasure" type="button" aria-haspopup="dialog" aria-controls="tapeGuide"><span id="studyCase"></span><strong>Measure →</strong></button>
  <button class="openCompare" type="button">Compare TVs &amp; daylight <span>↗</span></button>
  <div id="layoutChoices" role="group" aria-label="Load an eight-person example">
    <button data-group="audience" title="Reset to eight viewers in a U-shape">65″ U-shape</button>
    <button data-group="staggered" title="Reset to two staggered rows">65″ rows</button>
    <button data-group="arc" title="Reset to a wider seating arc">77″ arc</button>
   </div>
  <div id="chairCompare"><button id="compareChair"></button><span id="chairCaption"></span></div>
  <div class="audience-top"><span id="audienceSummary"></span><button id="changeCount"></button></div>
  <div class="zoneGuide"><b id="targetRange"></b><span id="zoneAngle">30° – 40°</span></div>
  <div class="zoneBar"><i id="rangeTick"></i></div>
  <div class="zoneLabel"><span>Too close</span><strong>30° – 40° sweet spot</strong><span>Too far</span></div>
  <div id="groupInfo" class="groupInfo"></div>
  <div class="legendSeats"><span>In range</span><span>Adjust</span><span>Poor view</span></div>
  <div id="seatMap"></div>
  <div id="focusCard">
   <div class="study-head"><strong id="focusName"></strong><button id="eyesView">See view</button></div>
   <div id="anglesRow"></div>
   <div id="coveredView" hidden></div>
   <p id="whatNext"></p>
   <div class="seatActions"><button id="improve">Try a better position</button><button id="editViewer">Edit viewer</button></div>
   <div id="improveNote" role="status"></div>
  </div>
  <div class="mountCard">
    <div class="study-head"><h2>TV height</h2><button id="applyGroup">Match eyes</button></div>
    <div class="seg"><button data-mount="0">Console</button><button data-mount="2">Wheels</button><button data-mount="1">Wall</button></div>
    <div id="viewProfile"></div>
    <div class="idealLabel">Suggested heights from the floor</div><div id="heightGuide"></div>
    <div class="study-head"><label id="mountLabel" for="mountSlider"></label><strong id="mountValue"></strong></div>
    <input id="mountSlider" type="range" step="1"/>
    <div class="study-head"><label for="eyeSlider">Selected eye height</label><strong id="eyeReading"></strong></div>
    <input id="eyeSlider" type="range" min="70" max="165" step="1"/>
    <small id="centreHint"></small>
  </div>
  <button class="wide" id="groupReset">Load eight-person layout</button>
  <details id="studyNotes"><summary>How to read this plan</summary>
  <p>The shaded floor area is the straight-ahead viewing band, adjusted for side seats. The number on each line matches a person above. A pale triangle shows the active seat’s view. The short dark mark points straight ahead from the sofa.</p>
  <p><a href="https://www.rtings.com/tv/reviews/by-size/size-to-distance-relationship" target="_blank" rel="noreferrer">RTINGS</a> compares a 30° screen angle for everyday use with 40° for cinema. The green band uses these as its limits. The displayed distance range is for a centred seat. Angled seats see less of the picture.</p>
  <p id="makerTip"></p>
  <p>Off-axis measures your position relative to the screen. Turn measures how far you face away from it. Up or down measures the angle to its centre. Our starting limits are 35° for side angle and turn, and 15° for vertical tilt. These are planning choices. They do not describe a panel’s colour performance.</p>
  <p>Green means all checks pass. Amber flags a smaller miss or a partially obscured picture. Red means a blocked centre, a seat behind the TV, a screen angle outside 22°–50°, a turn or side angle above 50°, or a tilt over 22°.</p>
  <p>Visibility checks a 17 × 9 grid across the picture against approximate heads, shoulders and furniture. Red cells show blocked points. Small obstructions can fall between samples. Eye levels are estimated until measured. For a group, the target screen centre is the median seated eye height. <a href="https://www.samsung.com/us/support/answer/ANS10006945/" target="_blank" rel="noreferrer">Samsung placement guidance ↗</a></p>
  <p>Positions are suggestions. Check doors, walking space, stand capacity, actual feet and wall fixings before moving anything. The wall figure is the screen centre above the floor, not a drilling location.</p></details>`
  for (const n of sizes) $('studySize').add(new Option(n + '″ TV', n))
  $('studySize').onchange = (e) => resizeTV(+e.target.value)
  let data, signature, mode
  function pick(r) {
    const s = state()
    act(() => {
      useSeat(s, r.sofa, r.seat)
      s.selected = r.sofa
    })
    reset()
    $('improveNote').textContent = ''
  }
  const visit = (e) => {
    const idx = e.target.closest('[data-eye]')?.dataset.eye
    if (idx && data.rows[idx - 1]) {
      e.preventDefault()
      pick(data.rows[idx - 1])
    }
  }
  $('guides').addEventListener('click', visit)
  $('guides').addEventListener('keydown', (e) => {
    if (['Enter', ' '].includes(e.key)) visit(e)
  })
  $('seatMap').addEventListener('click', visit)
  $('groupReset').hidden = !sample
  $('groupReset').onclick = () => loadGroup()
  $('groupStudy').onclick = () => loadGroup()
  $('layoutChoices').hidden = !sample
  const choices = panel.querySelectorAll('[data-group]')
  for (const b of choices) b.onclick = () => loadGroup(b.dataset.group)
  $('groupStudy').hidden = !sample
  $('compareChair').onclick = () => {
    let moved = false
    act(() => {
      moved = switchEighth(state(), W, D)
    })
    if (moved) reset()
    else
      fill(
        'chairCaption',
        'The other place must be free, with space to shift the loveseat ' + length(0.05) + '.',
      )
  }
  $('openStudy').onclick = () => showTab('study')
  $('quickStudy').onclick = () => showTab('study')
  $('changeCount').onclick = () => {
    const s = state(),
      cap = chairs().reduce((n, id) => n + chairPlaces(s.points[id]).length, 0)
    if (s.people.length < 2 && sample && cap < 8) return loadGroup()
    act(() => audienceSize(s, chairs(), s.people.length === cap ? cap - 1 : cap))
  }
  $('eyesView').onclick = () => {
    if (mode === 'seat') view('2d')
    else {
      pick(data.focus)
      view('seat')
    }
  }
  $('editViewer').onclick = () => {
    pick(data.focus)
    showTab('people')
  }
  $('applyGroup').onclick = () => {
    const s = state(),
      target = s.wall || s.cart ? data.heights.centre : data.heights.stand
    act(() => {
      s[heightKey(s)] = clamp(target * 100, ...limit()) / 100
    })
  }
  $('improve').onclick = () => {
    const s = state(),
      r = data.focus,
      next = suggest(s, screen(), r.sofa, W, D)
    if (!next) {
      fill(
        'improveNote',
        'No better spot found for this piece alone. Try moving the TV or choose another layout.',
      )
      return
    }
    const p = s.points[r.sofa],
      shift = Math.hypot(next.p.x - p.x, next.p.z - p.z),
      dist = shift < 1 ? length(shift) : m(shift)
    const n = data.good
    act(() => {
      Object.assign(p, next.p)
      useSeat(s, r.sofa, r.seat)
      s.selected = r.sofa
    })
    fill(
      'improveNote',
      'Moved ' +
        label(r.sofa).toLowerCase() +
        ' ' +
        dist +
        '. ' +
        (data.good === n
          ? n + ' seats still in range.'
          : n + ' → ' + data.good + ' seats in range.') +
        ' Undo to compare.',
    )
  }
  $('mountSlider').oninput = (e) =>
    change(() => {
      const s = state()
      s[heightKey(s)] = readSlider(e.target)
    })
  $('eyeSlider').oninput = (e) =>
    change(() => {
      setEye(state(), readSlider(e.target))
    })
  $('eyeSlider').onchange = $('mountSlider').onchange = () => change(null)
  for (const b of panel.querySelectorAll('[data-mount]')) b.onclick = () => mount(b.dataset.mount)
  return function refresh(tab, newMode) {
    const s = state(),
      spec = screen()
    fill('improveNote', '')
    mode = newMode
    panel.hidden = tab !== 'study'
    data = analyse(s, spec)
    const { focus: r, heights: h, rows, good, near, far } = data
    const range = m(near) + ' – ' + m(far)
    const chosen = rows.find((a) => s.sofa === a.sofa && s.seat === a.seat)
    fill(
      'openStudy',
      s.people.length > 1
        ? good + ' of ' + rows.length + ' seats in range  →'
        : 'Check seats  ·  ' + range + '  →',
    )
    $('openStudy').style.setProperty('--status', grades[chosen?.grade ?? 1])
    if (panel.hidden) return data
    const count = s.people.length,
      cap = chairs().reduce((n, id) => n + chairPlaces(s.points[id]).length, 0)
    $('studySize').value = s.size
    fill('studyCase', units.length(spec.w, 1) + ' wide × ' + units.length(spec.h, 1) + ' high')
    for (const b of choices)
      b.setAttribute(
        'aria-pressed',
        String(
          (s.preset === 'clear' ? 'arc' : s.preset) === b.dataset.group &&
            +b.textContent.slice(0, 2) === s.size,
        ),
      )
    const clear = s.preset === 'clear'
    $('chairCompare').hidden = !sample || !(clear || s.preset === 'arc')
    fill('compareChair', clear ? 'Compare rear chair' : 'Try spare seat')
    fill(
      'chairCaption',
      clear
        ? 'Return viewer 8 to the rear chair and shift the loveseat ' + length(0.05) + ' forward.'
        : 'Move viewer 8 to the loveseat and shift it ' + length(0.05) + ' back.',
    )
    fill('audienceSummary', good + ' of ' + rows.length + ' in range')
    fill(
      'changeCount',
      count < 2 && sample && cap < 8
        ? 'Try 8 people'
        : count === cap
          ? 'Seat ' + (cap - 1)
          : 'Fill all ' + cap,
    )
    $('changeCount').hidden = cap < 2 && !sample
    fill('targetRange', range)
    fill('zoneAngle', 'Seat ' + r.number + ' · ' + (r.m.behind ? 'Behind TV' : angle(r.m.fov)))
    $('rangeTick').hidden = r.m.behind
    $('rangeTick').style.left = clamp(50 + (35 - r.m.fov) * 4, 0, 100) + '%'
    $('rangeTick').style.background =
      grades[r.distance === 'In range' ? 0 : r.m.fov > 50 || r.m.fov < 22 ? 2 : 1]
    fill(
      'groupInfo',
      count
        ? count + ' seated · ' + (cap - count) + ' free · Range shown for centre seats'
        : 'Centred distance range · Preview from selected seat',
    )
    const key = JSON.stringify(
      rows.map((v) => [v.name, v.number, v.sofa, v.seat, v.reason, v.grade, v === r]),
    )
    if (signature !== key) {
      $('seatMap').innerHTML = rows
        .map(
          (v) =>
            '<button data-eye="' +
            v.number +
            '" aria-pressed="' +
            (v === r) +
            '" style="--status:' +
            grades[v.grade] +
            '">' +
            pin(v.number, v.grade) +
            '<span>' +
            esc(rowName(s, v, label)) +
            '</span><b>' +
            v.reason +
            '</b></button>',
        )
        .join('')
      signature = key
    }
    $('focusCard').style.setProperty('--status', grades[r.grade])
    fill('focusName', r.number + ' · ' + r.name + ' · ' + m(r.m.dist))
    fill('eyesView', mode === 'seat' ? 'Back to plan' : 'See view')
    $('eyeSlider').disabled = !chosen
    $('anglesRow').innerHTML = [
      ['Field', r.m.behind ? '—' : angle(r.m.fov), r.distance !== 'In range'],
      ['Off-axis', angle(r.m.off), r.m.off > 35],
      ['Turn', angle(r.m.turn), r.m.turn > 35],
      [r.m.tilt < 0 ? 'Down' : 'Up', angle(Math.abs(r.m.tilt)), Math.abs(r.m.tilt) > 15],
    ]
      .map(
        ([k, v, warn]) =>
          '<span>' + k + '<b class="' + (warn ? 'warn' : '') + '">' + v + '</b></span>',
      )
      .join('')
    const screenMask = $('coveredView')
    screenMask.hidden = !r.block.covered
    if (r.block.covered) {
      const cells = r.block.mask
        .map(
          (i) =>
            '<rect x="' +
            (i % cols) +
            '" y="' +
            Math.floor(i / cols) +
            '" width="1" height="1" fill="#bc3347"/>',
        )
        .join('')
      screenMask.innerHTML =
        '<svg viewBox="0 0 ' +
        cols +
        ' ' +
        gridRows +
        '" aria-hidden="true"><rect width="100%" height="100%" fill="#e1e7ee"/>' +
        cells +
        '</svg><span><strong>About ' +
        Math.round((r.block.covered * 100) / r.block.total) +
        '% blocked</strong><br>Red shows the hidden area</span>'
    }
    fill(
      'whatNext',
      (r.block.covered ? 'Obstruction at ' + label(r.block.blocker) + '. ' : '') + advice(r, spec),
    )
    for (const b of panel.querySelectorAll('[data-mount]'))
      b.setAttribute('aria-pressed', String(b.dataset.mount === supportCode(s)))
    const [min, max] = limit(),
      hgt = s[heightKey(s)]
    fill('eyeReading', lengthSlider($('eyeSlider'), r.eye, length(r.eye)))
    fill('mountLabel', s.wall || s.cart ? 'Centre above floor' : 'Console top')
    fill('mountValue', lengthSlider($('mountSlider'), hgt, heightText(hgt), min, max))
    const setHeight = s.wall || s.cart ? h.centre : h.stand,
      can = setHeight >= min / 100 && setHeight <= max / 100
    $('applyGroup').disabled = !can
    fill('applyGroup', can ? 'Match eyes' : 'Outside range')
    $('viewProfile').innerHTML = sideProfile(s, r, spec)
    $('heightGuide').innerHTML =
      '<div><strong>' +
      heightText(h.stand) +
      '</strong>Console top</div><div><strong>' +
      heightText(h.centre) +
      '</strong>Screen centre</div><div><strong>' +
      heightText(h.edge) +
      '</strong>Bottom edge</div>'
    fill(
      'centreHint',
      (count > 1 ? 'Median' : 'Selected') +
        ' eye level ' +
        heightText(h.centre) +
        ' · Current TV centre ' +
        heightText(s.centre) +
        (s.cart ? '. Verify the bracket offset.' : '. Feet add ' + heightText(spec.lift) + '.') +
        (can ? '' : ' Target is outside the adjustable range.'),
    )
    $('makerTip').innerHTML =
      '<a target="_blank" rel="noreferrer" href="' +
      spec.link +
      '">' +
      (spec.brand || 'Samsung') +
      ' ' +
      spec.model +
      ' ↗</a> · ' +
      units.dimensions(spec.w, spec.h) +
      ' excluding the feet. The <a target="_blank" rel="noreferrer" href="https://www.samsung.com/nz/tvs/tv-buying-guide/what-size-tv-should-i-get/">Samsung distance guide</a> uses 1.2 times the diagonal, about ' +
      m(s.size * 0.0254 * 1.2) +
      ' here.'
    return data
  }
}
