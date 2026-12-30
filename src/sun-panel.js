import {
  solarDay,
  solarLight,
  clockTime,
  localDate,
  arcTime,
  arcFraction,
  atClock,
  bearingText,
} from './solar.js'
import { lighting } from './daylight.js'
import { byModel, comparisonPartner, lgC6, samsungS90H } from './models.js'
import { useSeat } from './seats.js'
import { clamp, norm } from './study.mjs'
import { openingName, screenMap } from './comparison.js'
import { scanDay } from './sun-scan.js'
import {
  coveringsFor,
  coveringTypes,
  daylightOpenings,
  openingMetres,
  wallBearing,
} from './window-light.js'
import { cols, gridRows } from './sightlines.js'
import './sun.css'
import { units } from './units.js'

const cities = [
  ['Auckland', -36.85, 174.76, 'Pacific/Auckland'],
  ['Wellington', -41.29, 174.78, 'Pacific/Auckland'],
  ['Christchurch', -43.53, 172.64, 'Pacific/Auckland'],
  ['Dunedin', -45.87, 170.5, 'Pacific/Auckland'],
  ['Sydney', -33.87, 151.21, 'Australia/Sydney'],
  ['Melbourne', -37.81, 144.96, 'Australia/Melbourne'],
  ['Perth', -31.95, 115.86, 'Australia/Perth'],
  ['Singapore', 1.29, 103.85, 'Asia/Singapore'],
  ['Tokyo', 35.68, 139.69, 'Asia/Tokyo'],
  ['London', 51.51, -0.13, 'Europe/London'],
  ['Paris', 48.86, 2.35, 'Europe/Paris'],
  ['New York', 40.71, -74.01, 'America/New_York'],
  ['Los Angeles', 34.05, -118.24, 'America/Los_Angeles'],
  ['Vancouver', 49.28, -123.12, 'America/Vancouver'],
]
const $ = (id) => document.getElementById(id)
// Some browsers fall back to plain text for time and date controls.
// Only feed complete local times to the solar calculations.
const validTime = (value) => /^([01]\d|2[0-3]):[0-5]\d$/.test(value)
function colour(a, b, t) {
  return 'rgb(' + a.map((n, i) => Math.round(n + (b[i] - n) * t)).join(',') + ')'
}
function sky(d, t, light) {
  const u = arcFraction(d, t),
    x = 14 + 292 * u,
    q = (u - 0.105) / 0.79
  const height = (q) =>
    q < 0 || q > 1 ? 94 + 7 * Math.sin((q < 0 ? -q : q - 1) * 23) : 94 - 63 * Math.sin(q * Math.PI)
  const y = height(q)
  const twilight = clamp((light.alt + 9) / 11, 0, 1),
    day = clamp(light.alt / 24, 0, 1)
  const upper = day
    ? colour([137, 112, 149], [61, 131, 192], day)
    : colour([12, 21, 52], [137, 112, 149], twilight)
  const lower = day
    ? colour([255, 173, 101], [209, 233, 238], day)
    : colour([47, 66, 113], [255, 173, 101], twilight)
  const night = light.alt < -0.8,
    body = night ? '#f4f5ff' : '#fff8ce'
  const track = (f) =>
    'M' +
    Array.from({ length: 61 }, (_, i) => {
      const u = (f * i) / 60
      return (14 + 292 * u).toFixed(1) + ',' + height((u - 0.105) / 0.79).toFixed(1)
    }).join('L')
  const path = track(1)
  const stars = Array.from(
    { length: 36 },
    (_, i) =>
      `<circle cx="${(i * 107.921 + 11) % 320}" cy="${(i * 53.211 + 16) % 93}" r="${0.38 + (i % 5) * 0.16}" />`,
  ).join('')
  return `<svg viewBox="0 0 320 142" aria-hidden="true" style="display:block;width:100%">
 <defs>
 <linearGradient id="skyFade" x1="0" y1="0" x2="0" y2="1"><stop stop-color="${upper}"/><stop offset=".77" stop-color="${lower}"/></linearGradient>
 <radialGradient id="sunGlow"><stop stop-color="${body}" stop-opacity=".86"/><stop offset="1" stop-color="${body}" stop-opacity="0"/></radialGradient>
 </defs>
 <path d="M0 0H320V142H0z" fill="url(#skyFade)"/>
 <g fill="#fff" opacity="${1 - twilight}">${stars}</g>
 <circle cx="${x}" cy="${y}" r="${night ? 25 : 54}" fill="url(#sunGlow)"/>
 <path d="M0 83L19 78L35 90L61 85L89 97L108 93L131 99L155 95L176 102L195 99L224 86L251 97L276 88L289 89L307 81L320 84V142H0Z" fill="#192f58" opacity=".32"/>
 <path d="M0 94L17 91L51 102L91 99L129 105L175 103L191 98L211 101L239 96L268 103L285 94L310 89L320 87V142H0Z" fill="#1c3851" opacity=".63"/>
 <path d="M0 97Q30 108 64 108T147 109T216 103T285 104L320 91V142H0Z" fill="#152941"/>
 <path d="${path}" fill="none" stroke="#fff" stroke-dasharray="2 4" stroke-width="1.25" opacity=".82"/>
 <path d="${track(u)}" fill="none" stroke="#fff5d6" stroke-width="1.45"/>
 <g transform="translate(${x},${y})">
 <circle r="14" fill="none" stroke="#fff" stroke-opacity=".8" />
 ${night ? '<path d="M4 -9A10 10 0 1 0 8 6 A10 10 0 0 1 4 -9Z" fill="#fffced"/>' : '<circle fill="#fff8ce" r="10"/>'}
 </g>
 <g fill="white" font-size="10.2" font-family="inherit" text-anchor="middle" font-weight="650">
 <text x="45" y="128">↑ ${clockTime(d.rise, d.zone, true)}</text>
 <text x="160" y="131" font-size="20" font-weight="800">${light.time}</text>
 <text x="275" y="128">↓ ${clockTime(d.set, d.zone, true)}</text></g>
 </svg>`
}

export function bindSun({
  state,
  applyModel,
  refreshContrast,
  toggleFinishSplit,
  privateRoom,
  dims,
  screen,
  getViews,
  schedule,
  act,
  showSeat,
  faceNorth,
  editCoverings,
  startAtNoon,
  initialTime,
}) {
  const root = $('solarPanel')
  const options = [...cities]
  const home = document.querySelector('meta[name=daylight-origin]')?.content.split('|')
  if (privateRoom && home?.length === 4) options.unshift([home[0], +home[1], +home[2], home[3]])
  const prefix = 'tv-room-sun/' + (privateRoom ? 'local' : 'demo')
  let saved
  try {
    saved = JSON.parse(localStorage.getItem(prefix))
  } catch {}
  const locations = dims.openings.flatMap((o, i) =>
    ['window', 'deck'].includes(o.type) ? [i] : [],
  )
  const name = (i) => openingName(dims.openings[i], i)
  const controls = locations
    .map(
      (i) => `
    <div class="shadeControl">
      <button type="button" data-shade="${i}" aria-label="Close ${name(i)}"><span></span></button>
      <div>
        <label for="raise${i}">${name(i)} <b id="side${i}"></b><output id="pct${i}" for="raise${i}"></output></label>
        <input type="range" min="0" max="100" step="1" id="raise${i}" data-raise="${i}">
        <div class="shadeDim"><span id="type${i}"></span><span id="length${i}"></span></div>
      </div>
    </div>`,
    )
    .join('')
  const styles = locations
    .map(
      (i) =>
        `<label>${name(i)}<select data-cover="${i}">${Object.entries(coveringTypes)
          .map(([k, label]) => `<option value="${k}">${label}</option>`)
          .join('')}</select></label>`,
    )
    .join('')
  root.innerHTML = `
 <div class="row"><h2>Sun path</h2>
 <button id="sunPower" type="button" aria-pressed="true" aria-label="Room lights">
 <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M9 16c0-2.8-4-3-4-8a7 7 0 0 1 14 0c0 5-4 5.2-4 8ZM9.5 19h5M11 22h2"/></svg>
 Room lights <b id="lightState" aria-hidden="true">On</b></button></div>
 <button id="useLocalSun" class="wide" hidden>Studio lighting · Restore sun path</button>
 <div id="sunArc" tabindex="0" aria-label="Time of day" role="slider" aria-valuemin="0" aria-valuemax="1439"></div>
 <div class="sunTime"><button id="sunPlay">▶ Day</button><input type="time" id="sunHour" aria-label="Local time"><button id="sunNow">Now</button></div>
 <div class="sunHeading"><div id="sunReadout"></div><button id="faceNorth">Face north</button></div>
 <div id="sunFinish" class="seg" role="group" aria-label="Compare 65-inch screen finishes" hidden>
   <button type="button" data-finish="${lgC6}">LG C6 <span>Glossy</span></button>
   <button type="button" data-finish="${samsungS90H}">Samsung S90H <span>Glare Free</span></button>
   <button id="sunSplit" type="button" aria-controls="sunDivider">Split<span>On TV</span></button>
 </div>
 <div id="sunDivider" class="slider" hidden><label for="sunWipe">Split position</label><output id="sunWipeLabel" for="sunWipe"></output><input id="sunWipe" type="range" min="5" max="95" step="1" value="50"></div>
 <div data-brightness="sunBrightness"></div>
 <div id="sunGlass"><div class="row"><h2>Blinds &amp; curtains</h2><button id="sunOpen">Open all</button><button id="sunAll">Close all</button></div>
 <small>Drag fabric in the room or use the sliders.</small>
 <div id="sunWindows">${controls}</div>
 <div class="shadeStats"><b id="exposedArea"></b><details id="coverStyles"><summary>Change coverings</summary>${styles}</details></div>
 </div>
 <button id="peakSun" type="button"></button>
 <div class="sunPlace"><select id="sunCity" aria-label="Location"></select><input type="date" id="sunDate" min="1900-01-01" max="2100-12-31" aria-label="Local date"></div>
 <div id="sunCustom" hidden>
  <label>Latitude<input id="sunLat" type="number" step="any" min="-90" max="90" required></label>
  <label>Longitude<input id="sunLon" type="number" step="any" min="-180" max="180" required></label>
  <label>Time zone<select id="sunZone"></select></label><button id="sunSave">Set location</button>
 </div>
 <div class="sunCompass">
 <svg viewBox="-29 -29 58 58" width="54" aria-hidden="true"><circle r="28" fill="#e9edf5"/><path d="M-16-15H16V16H-16Z" fill="white" stroke="#91a0b4"/>
 <g id="northArrow"><path d="M0-15L4 0H-4Z" fill="#b84c35"/><path d="M0 14L4 0H-4Z" fill="#8b98ac"/><text fill="#843625" x="0" y="-17" font-size="10" font-weight="800" text-anchor="middle">N</text></g><circle id="sunDot" r="4" fill="#ed9c19"/></svg>
 <div><label for="sunFacing">Top wall faces <b id="facingLabel"></b></label><input id="sunFacing" type="range" min="0" max="359" step="1"></div>
 </div>
 <small>Set the direction you face looking out through the top wall of the plan. On the room compass, red points north and the gold dot tracks the sun.</small>
 <div id="sunStatus"><div class="row"><b>Screen check</b><select id="sunViewer" aria-label="View from seat"></select></div>
 <div id="sunPreview"></div><div id="sunResult"></div><button class="wide" id="sunVisit">View from this seat</button></div>
 <small>The 3D screen illustrates reflections from the chosen seat. Brightness is an estimate. Select a tested 65″ TV to preview its side view.</small>
 <button class="wide" id="comparePlacement">Compare walls &amp; seating →</button>
 <button class="openCompare" type="button">Compare TVs &amp; daylight <span>↗</span></button>
 <small>Amber shows sun on the screen, blue a possible window reflection, green both and red a blocked view. A white dot marks a possible sun glint. The moon symbol means night.</small>
 <details><summary>How lighting works</summary>
 <p>Room lights switch the fittings together. TV brightness changes the picture and the light it casts, leaving reflections on the glass. The percentage is an illustrative setting. Actual output varies by TV.</p>
 <p>SunCalc uses the selected date, location and time zone. The arc is a timeline, with sunrise on the left and sunset on the right. Drag beyond them for night. The compass shows the direction of sunlight relative to the floor plan.</p>
 <button type="button" id="studioPreview">Preview studio lighting</button>
 <p>Blinds roll down from the top. Curtain sides are named as you look outside. Sliders measure the gap above the sill or between curtains. The total clear area excludes frames. Tap a window picture to open or close it fully.</p>
 <p>Peak sun checks every ten minutes and can miss short exposures. The screen map samples 17 × 9 points. Percentages describe area, not brightness. The model assumes clear skies, a flat horizon, no outdoor obstacles and opaque fabric at the glass. Diffuse light is an estimate. Location stays in this browser.</p></details>`
  const city = $('sunCity'),
    zone = $('sunZone'),
    date = $('sunDate'),
    arc = $('sunArc')
  options.forEach(([name], i) => city.add(new Option(name, i)))
  city.add(new Option('Custom…', 'other'))
  const zones = [
    ...new Set([
      'UTC',
      ...options.map((c) => c[3]),
      ...(Intl.supportedValuesOf?.('timeZone') || []),
    ]),
  ].sort()
  zones.forEach((z) => zone.add(new Option(z, z)))
  const loc = (i) => ({ lat: options[i][1], lon: options[i][2], zone: options[i][3] })
  let place = loc(0),
    d,
    t,
    enabled = true,
    solarActivated = Boolean(initialTime || startAtNoon),
    timer = 0,
    frame = null,
    lastTab
  if (
    saved &&
    Number.isFinite(saved.lat) &&
    Number.isFinite(saved.lon) &&
    Math.abs(saved.lat) <= 90 &&
    Math.abs(saved.lon) <= 180 &&
    zones.includes(saved.zone)
  ) {
    place = { lat: saved.lat, lon: saved.lon, zone: saved.zone }
    const found = options.findIndex(
      (c) => c[1] === place.lat && c[2] === place.lon && c[3] === place.zone,
    )
    city.value = found < 0 ? 'other' : String(found)
  }
  function changeDay(value, time) {
    const today = localDate(Date.now(), place.zone)
    date.value =
      /^\d{4}-\d\d-\d\d$/.test(value) &&
      value >= '1900-01-01' &&
      value <= '2100-12-31' &&
      Number.isFinite(Date.parse(value)) &&
      new Date(value).toISOString().startsWith(value)
        ? value
        : today
    d = solarDay(date.value, place)
    t = atClock(d, validTime(time) ? time : '16:30')
  }
  changeDay(undefined, initialTime)
  if (startAtNoon && Number.isFinite(d.peak)) t = d.peak
  const current = () => coveringsFor(dims, state().coverings, privateRoom)
  let scanKey, peak
  $('peakSun').onclick = () => {
    if (peak?.t) {
      stop()
      setTime(peak.t)
    }
  }
  function paint() {
    if (!d || !getViews()) return
    const s = state(),
      a = getViews(),
      sp = screen(),
      covers = current(),
      l = {
        ...solarLight(d, t, s.north),
        ...daylightOpenings(dims, covers),
        lat: place.lat,
        lon: place.lon,
        maxAlt: Math.min(90, Math.max(5, 90 - Math.abs(place.lat) + 23.44)),
      }
    const { closed, panes } = l
    const data = lighting(s, sp, dims, a, l),
      focus = a.focus.number - 1,
      r = data.rows[focus]
    const frameLight = solarActivated ? l : { ...l, time: undefined, clock: l.time }
    frame = enabled
      ? { light: frameLight, data, focus, eye: [a.focus.m.eye[0], a.focus.eye, a.focus.m.eye[1]] }
      : null
    $('useLocalSun').hidden = enabled
    $('studioPreview').hidden = !enabled
    $('sunHour').value = l.time
    arc.innerHTML = sky(d, t, l)
    arc.setAttribute('aria-valuetext', l.time + ' local')
    arc.setAttribute('aria-valuenow', +l.time.slice(0, 2) * 60 + +l.time.slice(3))
    const heading = Math.round(norm(-s.north)) % 360
    $('sunFacing').value = heading
    $('sunFacing').style.setProperty('--pct', (heading / 359) * 100 + '%')
    $('facingLabel').textContent = bearingText(heading)
    $('northArrow').setAttribute('transform', 'rotate(' + s.north + ')')
    $('sunDot').setAttribute('transform', 'rotate(' + l.az + ') translate(0,-21)')
    $('sunDot').setAttribute('opacity', l.alt > 0 ? 1 : 0)
    $('sunReadout').textContent =
      l.mode === 'night'
        ? 'Night · no direct sunlight'
        : l.mode === 'day'
          ? 'Twilight · no direct sunlight'
          : 'Sun ' + bearingText(l.bearing) + ' · ' + Math.round(l.alt) + '° high'
    const key = [
      s.points.tv.x,
      s.points.tv.z,
      s.points.tv.a,
      s.tvTilt,
      sp.active,
      s.centre,
      s.wall,
      d.date,
      d.lat,
      d.lon,
      d.zone,
      s.north,
      ...locations.map((i) => covers[i].kind + covers[i].open),
    ].join('|')
    if (key !== scanKey) {
      peak = scanDay(d, s, sp, dims, a, closed, panes)
      scanKey = key
      $('peakSun').textContent = peak.count
        ? 'Peak sun · ' + peak.time + ' · ' + peak.percent + '% of screen →'
        : !locations.length
          ? 'Add a window in Room'
          : closed.length === locations.length
            ? 'All glass covered'
            : 'No direct sun on the TV for this date'
      $('peakSun').disabled = !peak.count
    }
    $('sunGlass').hidden = !locations.length
    $('exposedArea').textContent = Math.round(l.openArea * 100) + '% of glass clear'
    for (const b of root.querySelectorAll('[data-shade]')) {
      const i = +b.dataset.shade,
        o = dims.openings[i],
        c = covers[i]
      const roller = c.kind === 'roller'
      const label = roller ? 'Blind' : c.kind === 'pair' ? 'Curtains' : 'Curtain'
      const value = c.open + '% open'
      const length = units.length(openingMetres(o, c)) + (roller ? ' above sill' : ' wide')
      b.dataset.kind = c.kind
      b.style.setProperty('--clear', c.open + '%')
      b.setAttribute('aria-pressed', !c.open)
      b.title = (c.open ? 'Close ' : 'Open ') + name(i) + ' ' + label.toLowerCase()
      b.setAttribute('aria-label', b.title)
      $('side' + i).textContent = bearingText(wallBearing(o.side, s.north)).split(' ')[0]
      $('pct' + i).textContent = c.open === 0 ? 'Closed' : value
      $('type' + i).textContent = label
      $('length' + i).textContent = length
      const slider = $('raise' + i)
      slider.value = c.open
      slider.style.setProperty('--pct', slider.value + '%')
      slider.setAttribute('aria-label', name(i) + ' ' + label.toLowerCase() + ' opening')
      slider.setAttribute('aria-valuetext', value + ', ' + length)
      root.querySelector('[data-cover="' + i + '"]').value = c.kind
    }
    const v = $('sunViewer')
    if (v.options.length !== a.rows.length)
      v.replaceChildren(...a.rows.map((r, i) => new Option('Seat ' + (i + 1), i)))
    v.value = focus
    const pc = (c) => Math.round((c.length / (cols * gridRows)) * 100) + '%'
    $('sunPreview').innerHTML =
      screenMap(r, data.sun) +
      '<div><strong>' +
      pc(data.sun) +
      '</strong> sunlit<br><strong>' +
      pc(r.window) +
      '</strong> window</div>'
    $('sunResult').textContent = a.focus.m.behind
      ? 'This seat is behind the TV.'
      : (r.glint ? 'Possible sun glint. ' : '') +
        (r.sources.length
          ? r.sources.map((i) => openingName(dims.openings[i], i)).join(' · ') + '. '
          : '') +
        data.exposed +
        ' of ' +
        a.rows.length +
        ' with a window reflection path.'
    refreshContrast()
    schedule()
  }
  function stop() {
    clearInterval(timer)
    timer = 0
    $('sunPlay').textContent = '▶ Day'
  }
  function setTime(value) {
    t = clamp(value, d.start, d.end - 60000)
    enabled = true
    solarActivated = true
    paint()
  }
  function adjust(e) {
    const box = arc.getBoundingClientRect()
    setTime(arcTime(d, clamp((((e.clientX - box.left) * 320) / box.width - 14) / 292, 0, 1)))
  }
  arc.onpointerdown = (e) => {
    stop()
    arc.setPointerCapture(e.pointerId)
    adjust(e)
  }
  arc.onpointermove = (e) => {
    if (arc.hasPointerCapture(e.pointerId)) adjust(e)
  }
  arc.onkeydown = (e) => {
    if (!['ArrowRight', 'ArrowLeft', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key)) return
    e.preventDefault()
    e.stopPropagation()
    stop()
    setTime(
      e.key === 'Home'
        ? d.start
        : e.key === 'End'
          ? d.end - 60000
          : t +
            (['ArrowUp', 'ArrowRight'].includes(e.key) ? 1 : -1) * (e.shiftKey ? 60 : 5) * 60000,
    )
  }
  $('sunPlay').onclick = () => {
    if (timer) return stop()
    const start = performance.now()
    $('sunPlay').textContent = 'Ⅱ Pause'
    timer = setInterval(() => {
      const u = (performance.now() - start) / 18000
      setTime(arcTime(d, Math.min(u, 1)))
      if (u >= 1) stop()
    }, 65)
  }
  $('sunNow').onclick = () => {
    stop()
    changeDay()
    setTime(Date.now())
  }
  $('sunHour').oninput = (e) => {
    if (validTime(e.target.value)) {
      stop()
      setTime(atClock(d, e.target.value))
    }
  }
  $('sunHour').onblur = (e) => {
    if (!validTime(e.target.value)) e.target.value = clockTime(t, d.zone)
  }
  $('sunPower').onclick = () =>
    act(() => {
      const s = state()
      s.roomLights = !s.roomLights
    })
  $('studioPreview').onclick = $('useLocalSun').onclick = (event) => {
    stop()
    enabled = event.currentTarget.id === 'useLocalSun'
    if (enabled) solarActivated = true
    paint()
  }
  date.onchange = () => {
    stop()
    changeDay(date.value, $('sunHour').value)
    enabled = true
    solarActivated = true
    paint()
  }
  function choose(p) {
    stop()
    place = p
    try {
      localStorage.setItem(prefix, JSON.stringify(place))
    } catch {}
    changeDay(date.value, $('sunHour').value)
    enabled = true
    solarActivated = true
    paint()
  }
  city.onchange = () => {
    $('sunCustom').hidden = city.value !== 'other'
    if (city.value === 'other') {
      $('sunLat').value = place.lat
      $('sunLon').value = place.lon
      zone.value = place.zone
    } else choose(loc(city.value))
  }
  if (city.value === 'other') city.onchange()
  $('sunSave').onclick = () => {
    if (!$('sunLat').reportValidity() || !$('sunLon').reportValidity()) return
    choose({ lat: +$('sunLat').value, lon: +$('sunLon').value, zone: zone.value })
  }
  $('sunFacing').oninput = (e) => {
    enabled = true
    solarActivated = true
    $('north').value = norm(-+e.target.value)
    $('north').dispatchEvent(new Event('input'))
  }
  $('sunFacing').onchange = () => $('north').dispatchEvent(new Event('change'))
  $('faceNorth').onclick = faceNorth
  const setCover = (i, patch, commit = true) => {
    enabled = true
    solarActivated = true
    const next = current()
    for (const index of i === -1 ? locations : [i]) Object.assign(next[index], patch)
    editCoverings(next)
    const closedPct = Math.round(clamp(1 - daylightOpenings(dims, next).openArea, 0, 1) * 100)
    const s = state()
    s.finishes = { ...s.finishes, curtains: closedPct }
    paint()
    if (commit) editCoverings()
  }
  $('sunOpen').onclick = () => setCover(-1, { open: 100 })
  $('sunAll').onclick = () => setCover(-1, { open: 0 })
  for (const el of root.querySelectorAll('[data-raise]')) {
    el.oninput = () => setCover(+el.dataset.raise, { open: +el.value }, false)
    el.onchange = () => editCoverings()
  }
  for (const el of root.querySelectorAll('[data-cover]'))
    el.onchange = () => setCover(+el.dataset.cover, { kind: el.value })
  for (const b of root.querySelectorAll('[data-shade]'))
    b.onclick = () => {
      const i = +b.dataset.shade
      setCover(i, { open: current()[i].open ? 0 : 100 })
    }
  $('sunViewer').onchange = (e) => {
    const r = getViews().rows[+e.target.value]
    act(() => {
      useSeat(state(), r.sofa, r.seat)
      state().selected = r.sofa
    })
  }
  $('sunVisit').onclick = () => showSeat()
  $('sunSplit').onclick = toggleFinishSplit
  const finishes = root.querySelectorAll('[data-finish]')
  for (const button of finishes) button.onclick = () => applyModel(byModel(button.dataset.finish))
  return {
    pause: stop,
    adjustCover(i, open) {
      if (open !== frame?.light.coverings[i].open) setCover(i, { open }, false)
    },
    finishCover: () => editCoverings(),
    get windows() {
      return daylightOpenings(dims, current())
    },
    get setting() {
      return {
        d,
        t,
        ...this.windows,
        location: city.value === 'other' ? 'Custom' : options[city.value][0],
      }
    },
    get frame() {
      return frame
    },
    // Previewing a time in the walkthrough must not change the user's
    // saved study, dashboard results, or selected seat.
    preview(minute) {
      const local =
        String(Math.floor(minute / 60)).padStart(2, '0') +
        ':' +
        String(minute % 60).padStart(2, '0')
      const light = { ...solarLight(d, atClock(d, local), state().north), ...this.windows }
      return {
        light,
        date: date.value,
        location: city.value === 'other' ? 'Custom' : options[city.value][0],
      }
    },
    refresh(tab) {
      root.hidden = tab !== 'sun'
      const tv = screen(),
        other = comparisonPartner(tv),
        s = state()
      const split = !!(other && !s.panelClass && s.abCompare && s.abModel === other.model)
      $('sunFinish').hidden = !other
      $('sunSplit').setAttribute('aria-pressed', String(split))
      $('sunDivider').hidden = !split
      if (split) {
        const pct = Math.round(s.abSplitPos * 100)
        const label = tv.series + ' ' + pct + '% · ' + other.series + ' ' + (100 - pct) + '%'
        $('sunWipe').value = pct
        $('sunWipe').setAttribute('aria-valuetext', label)
        $('sunWipeLabel').textContent = label
      }
      for (const button of finishes)
        button.setAttribute(
          'aria-pressed',
          String(!s.abCompare && !s.panelClass && button.dataset.finish === tv.model),
        )
      const on = state().roomLights
      $('sunPower').setAttribute('aria-pressed', String(on))
      $('lightState').textContent = on ? 'On' : 'Off'
      if (tab === 'sun' && lastTab !== 'sun') {
        enabled = true
        solarActivated = true
      }
      if (tab !== 'sun') stop()
      lastTab = tab
      if (enabled || tab === 'sun') paint()
    },
  }
}
