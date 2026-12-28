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
import { useSeat } from './seats.js'
import { clamp, norm } from './study.mjs'
import { openingName, screenMap } from './comparison.js'
import { scanDay } from './sun-scan.js'
import { cols, gridRows } from './sightlines.js'
import './sun.css'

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

export function bindSun({ state, privateRoom, dims, screen, getViews, schedule, act, showSeat }) {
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
  root.innerHTML = `
 <div class="row"><h2>Sun path</h2><button id="sunPower" aria-pressed="true">Light on</button></div>
 <div id="sunArc" tabindex="0" aria-label="Time of day" role="slider" aria-valuemin="0" aria-valuemax="1439"></div>
 <div class="sunTime"><button id="sunPlay">▶ Day</button><input type="time" id="sunHour" aria-label="Local time"><button id="sunNow">Now</button></div>
 <div id="sunReadout"></div><button id="peakSun" type="button"></button>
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
 <small>Drag the sky to change time. Set the direction you face looking out through the top wall of the floor plan.</small>
 <div id="sunGlass"><div class="row"><h2>Blinds</h2><button id="sunAll"></button></div>
 <div id="sunWindows">${locations.map((i) => `<button data-shade="${i}">${openingName(dims.openings[i], i)} <span></span></button>`).join('')}</div></div>
 <div id="sunStatus"><div class="row"><b>Screen check</b><select id="sunViewer" aria-label="View from seat"></select></div>
 <div id="sunPreview"></div><div id="sunResult"></div><button class="wide" id="sunVisit">View from this seat</button></div>
 <small>The 3D screen illustrates reflections from the chosen seat. Brightness is an estimate. Select a tested 65″ TV to preview its side view.</small>
 <button class="wide" id="comparePlacement">Compare walls &amp; seating →</button>
 <button class="openCompare" type="button">Compare TVs &amp; daylight <span>↗</span></button>
 <small>Amber shows sun on the screen, blue a possible window reflection, green both and red a blocked view. A white dot marks a possible sun glint. The moon symbol means night.</small>
 <details><summary>How daylight works</summary><p>SunCalc uses the selected date, location and time zone. The arc is a timeline, with sunrise on the left and sunset on the right. Drag beyond them for night. The compass shows the direction of sunlight relative to the floor plan.</p>
 <p>Peak sun compares the area receiving direct sun every ten minutes. A short exposure between samples can be missed. The screen map samples 17 × 9 points. Percentages describe area, not brightness. The model assumes clear skies, a flat horizon, no outdoor obstacles and opaque closed blinds. The lighting is illustrative. Location stays in this browser.</p></details>`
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
    enabled = false,
    closed = [],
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
  changeDay()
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
      l = solarLight(d, t, s.north, closed)
    const data = lighting(s, sp, dims, a, l),
      focus = a.focus.number - 1,
      r = data.rows[focus]
    frame = enabled
      ? { light: l, data, focus, eye: [a.focus.m.eye[0], a.focus.eye, a.focus.m.eye[1]] }
      : null
    $('sunPower').setAttribute('aria-pressed', enabled)
    $('sunPower').textContent = enabled ? 'Light on' : 'Light off'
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
      sp.active,
      s.centre,
      s.wall,
      d.date,
      d.lat,
      d.lon,
      d.zone,
      s.north,
      ...closed,
    ].join('|')
    if (key !== scanKey) {
      peak = scanDay(d, s, sp, dims, a, closed)
      scanKey = key
      $('peakSun').textContent = peak.count
        ? 'Peak sun · ' + peak.time + ' · ' + peak.percent + '% of screen →'
        : !locations.length
          ? 'Add a window in Room'
          : closed.length === locations.length
            ? 'Blinds block the sun'
            : 'No direct sun found on this date'
      $('peakSun').disabled = !peak.count
    }
    $('sunGlass').hidden = !locations.length
    $('sunAll').textContent = closed.length === locations.length ? 'Open all' : 'Shut all'
    for (const b of root.querySelectorAll('[data-shade]')) {
      const shut = closed.includes(+b.dataset.shade)
      b.setAttribute('aria-pressed', shut)
      b.lastElementChild.textContent = shut ? 'Shut' : 'Open'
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
  $('sunPower').onclick = () => {
    stop()
    enabled = !enabled
    paint()
  }
  date.onchange = () => {
    stop()
    changeDay(date.value, $('sunHour').value)
    enabled = true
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
    $('north').value = norm(-+e.target.value)
    $('north').dispatchEvent(new Event('input'))
  }
  $('sunFacing').onchange = () => $('north').dispatchEvent(new Event('change'))
  $('sunAll').onclick = () => {
    enabled = true
    closed = closed.length === locations.length ? [] : [...locations]
    paint()
  }
  for (const b of root.querySelectorAll('[data-shade]'))
    b.onclick = () => {
      const i = +b.dataset.shade
      closed = closed.includes(i) ? closed.filter((x) => x !== i) : [...closed, i]
      enabled = true
      paint()
    }
  $('sunViewer').onchange = (e) => {
    const r = getViews().rows[+e.target.value]
    act(() => {
      useSeat(state(), r.sofa, r.seat)
      state().selected = r.sofa
    })
  }
  $('sunVisit').onclick = () => showSeat()
  return {
    pause: stop,
    get setting() {
      return {
        d,
        t,
        closed: [...closed],
        location: city.value === 'other' ? 'Custom' : options[city.value][0],
      }
    },
    get frame() {
      return frame
    },
    refresh(tab) {
      root.hidden = tab !== 'sun'
      if (tab === 'sun' && lastTab !== 'sun') enabled = true
      if (tab !== 'sun') stop()
      lastTab = tab
      if (enabled || tab === 'sun') paint()
    },
  }
}
