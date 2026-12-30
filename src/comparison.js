import { floorSize, cartWarning } from './rolling.js'
import { sizes, panel as basePanel } from './geometry.js'
import {
  byModel,
  models,
  asOf,
  bench,
  oledTest,
  comparisonPartner,
  samsungS90H,
  lgC6,
} from './models.js'
import { picturePreview } from './picture-preview.js'
import { evaluate } from './daylight.js'
import { mountShape } from './mount.js'
import { cols, gridRows, grades } from './sightlines.js'
import { clamp, local, norm, rad, span, screenFrame } from './study.mjs'
import { bearingText } from './solar.js'
import { coveringsFor, daylightOpenings, glazed as glass } from './window-light.js'
import { units } from './units.js'
import {
  PANEL_CLASSES,
  panelOpticsFor,
  perceptualBrightnessDelta,
  computePPD,
} from './photometry.mjs'
import './comparison.css'

const CURRENCIES = {
  NZ$: { symbol: 'NZ$', locale: 'en-NZ', rate: 1 },
  $: { symbol: '$', locale: 'en-US', rate: 0.6 },
  '€': { symbol: '€', locale: 'de-DE', rate: 0.56 },
  '£': { symbol: '£', locale: 'en-GB', rate: 0.47 },
}
const CURRENCY_KEY = 'tv-room-simulator/currency'

const pct = (n) => Math.round((n * 100) / (cols * gridRows)) + '%'
const deg = (n) => n.toFixed(1) + '°'
const link = (url, title) =>
  url ? `<a href="${url}" rel="noreferrer" target="_blank">${title} ↗</a>` : ''
const name = (tv) =>
  tv.virtualClass
    ? `${tv.diagonal}″ ${tv.series}`
    : `${tv.brand || 'Samsung'} ${tv.series} ${tv.diagonal}″`
const lightName = { night: 'Night', day: 'Daylight', sun: 'Direct sun' }
export const openingName = (o, i) =>
  ({ side: 'Side window', back: 'Back window', deck: 'Front deck', return: 'Side deck' })[o.key] ||
  { back: 'Top', front: 'Bottom', left: 'Left', right: 'Right' }[o.side] + ' window ' + (i + 1)
const choices = ['A', 'B']
const pair = (f) => choices.map(f).join('')

// Build parameterized candidates across all 10 sizes (42″–98″) × all panel classes
// so any size and panel technology can be compared side-by-side.
const virtualCatalogue = sizes.flatMap((size) => {
  const ref = basePanel(size)
  return Object.values(PANEL_CLASSES).map((cls) => ({
    ...ref,
    diagonal: size,
    virtualClass: true,
    brand: undefined,
    series: cls.label,
    model: `CLASS:${size}:${cls.id}`,
    panelClass: cls.id,
    tech: cls.tech,
    panelFinish: cls.label,
    loss45: cls.loss45,
    nits: [cls.sdrNits, cls.hdrNits],
    fullNits: cls.fullNits,
    rhoDiff: cls.rhoDiff,
    R0: cls.R0,
    price: undefined,
    day:
      cls.id === 'woled-matte'
        ? 'The matte surface spreads reflected window light across a wider area.'
        : cls.id === 'qdoled-matte'
          ? 'Matte glare-free finish scatters mirror reflections; polarizer-free layer raises black floor under strong room light.'
          : cls.id === 'woled-glossy'
            ? 'Circular polarizer keeps ambient black levels deep; uncovered windows opposite the TV remain sharp mirror images.'
            : cls.id === 'miniled-va'
              ? 'High full-screen SDR output punches through bright daylight; satin finish softens window edges.'
              : cls.id === 'qdoled-glossy'
                ? 'High colour purity and wide off-axis brightness; lacks a circular polarizer so bright room light slightly lifts blacks.'
                : 'Matte coating diffuses window glare; lower native LCD contrast elevates dark scenes.',
    dark:
      cls.id === 'miniled-va'
        ? 'Local-dimming Mini-LED zones achieve dark blacks, with subtle blooming around subtitles on black bars.'
        : cls.id === 'ips-matte'
          ? 'Noticeable dark-room IPS glow and elevated black floor in dim cinema viewing.'
          : 'Self-emissive pixel-level true black (0 nits) with zero haloing around subtitles or starfields.',
    sides:
      cls.id === 'miniled-va'
        ? 'Narrow VA viewing cone (~83% luminance drop + gamma washout at 45°); keep primary seats near centreline.'
        : cls.id === 'ips-matte'
          ? 'Better off-axis colour than VA, with corner IPS contrast glow beyond 35°.'
          : `Wide self-emissive viewing cone (~${cls.loss45}% drop at 45°) ideal for multi-sofa rooms.`,
  }))
})

function findCandidate(id, current) {
  return (
    byModel(id) ||
    virtualCatalogue.find((v) => v.model === id) ||
    (current?.model === id ? current : null)
  )
}

function solarFeasibility(azWorld, altDeg, lat = -36.85) {
  const maxAlt = Math.min(90, Math.max(5, 90 - Math.abs(lat) + 23.44))
  if (altDeg > maxAlt + 0.5) {
    return `Sun cannot exceed ${Math.round(maxAlt)}° altitude at latitude ${Math.abs(lat).toFixed(1)}°${lat < 0 ? 'S' : 'N'}.`
  }
  // Polar-side azimuth impossibility check at mid/high latitudes
  const radLat = lat * rad
  const sinDec =
    Math.sin(altDeg * rad) * Math.sin(radLat) +
    Math.cos(altDeg * rad) * Math.cos(radLat) * Math.cos(azWorld * rad)
  if (Math.abs(sinDec) > Math.sin(23.45 * rad) + 0.03) {
    const poleDir = lat < 0 ? 'south' : 'north'
    return `Non-physical sun angle: at ${Math.abs(lat).toFixed(0)}°${lat < 0 ? 'S' : 'N'}, the sun never reaches ${Math.round(altDeg)}° high from the ${poleDir} (${Math.round(azWorld)}°).`
  }
  return ''
}

function lightingLabel(light, panes) {
  const clock = light.time || light.clock
  const moment = clock ? clock + ' · ' : ''
  if (light.mode === 'night') return moment + 'Night · no daylight'
  const n = light.closed.length
  if (!panes) return 'No glazed openings'
  return (
    moment +
    lightName[light.mode] +
    ' · ' +
    (n === panes ? 'all covered' : Math.round(light.openArea * 100) + '% glass clear')
  )
}
export function screenMap(row, sun) {
  const marks = (cells, colour) =>
    cells
      .map(
        (i) =>
          `<rect x="${i % cols}" y="${Math.floor(i / cols)}" height="1" width="1" fill="${colour}"/>`,
      )
      .join('')
  return `<svg class="tvRaster" viewBox="0 0 ${cols} ${gridRows}" aria-hidden="true">
 <g shape-rendering="crispEdges"><path fill="#1c2a40" d="M0 0h17v9H0z"/>${marks(sun, '#ffbf41')}${marks(
   row.window.filter((i) => !sun.includes(i)),
   '#83d3ea',
 )}${marks(
   row.window.filter((i) => sun.includes(i)),
   '#72c2a1',
 )}${marks(row.blocked, '#f17878')}</g>
 ${row.glint ? `<circle cx="${row.glint[0] * cols}" cy="${row.glint[1] * gridRows}" r=".44" stroke="#57310c" stroke-width=".15" fill="white"/>` : ''}</svg>`
}
export function plan(result, dims, index) {
  const { W, D } = dims,
    { state: s, analysis, light, panel } = result,
    tv = s.points.tv,
    { forward } = screenFrame(s)
  const point = (x, z) => x + ',' + z
  const line = (p, q, col, width) =>
    `<line x1="${p[0]}" y1="${p[1]}" x2="${q[0]}" y2="${q[1]}" stroke="${col}" stroke-width="${width}"/>`
  const openings = dims.openings
    .map((o, i) => {
      if (!glass(o)) return ''
      const onWall = (t) =>
        ({ back: [t, 0], left: [0, D - t], front: [W - t, D], right: [W, t] })[o.side]
      const pane = light.panes?.[i] ?? o
      let path = line(onWall(o.near), onWall(o.far), '#747e91', 0.12)
      if (!pane.blocked && !light.closed.includes(i) && light.mode !== 'night')
        path += line(
          onWall(pane.near),
          onWall(pane.far),
          '#27a2c2',
          (0.12 * (pane.top - (o.bottom ?? 0))) / (o.top - (o.bottom ?? 0)),
        )
      return path
    })
    .join('')
  const seats = Object.values(s.points).filter((p) => !p.hide && (p.kind || p.seating))
  const marks = analysis.rows
    .map((r, i) => {
      const c = grades[r.grade],
        [x, z] = r.m.eye
      return `${line([x, z], r.m.target, c, i === index ? 0.048 : 0.018)}
   <circle cx="${x}" cy="${z}" r=".201" fill="${c}" stroke="${i === index ? '#17243a' : 'white'}" stroke-width="${i === index ? 0.075 : 0.035}"/>
   <text x="${x}" y="${z + 0.096}" text-anchor="middle" font-weight="800" font-size=".27" fill="white">${i + 1}</text>`
    })
    .join('')
  return `<svg class="tvMini" viewBox="-.16 -.16 ${W + 0.32} ${D + 0.32}" role="img" aria-label="TV and seating plan">
 <rect width="${W}" height="${D}" fill="#f9f6ef" stroke="#bcb6aa" stroke-width=".06"/>${openings}
 ${seats
   .map(
     (p) =>
       `<polygon fill="#ddd7cb" points="${[
         [-1, 1],
         [1, 1],
         [1, -1],
         [-1, -1],
       ]
         .map(([x, z]) => point(...local(p, (x * p.w) / 2, (z * p.d) / 2)))
         .join(' ')}"/>`,
   )
   .join('')}
 ${marks}${line(local(tv, -panel.w / 2, forward), local(tv, panel.w / 2, forward), '#14243a', 0.14)}</svg>`
}
function fitNote(result, dims, solids) {
  const { state: s, panel: p } = result,
    tv = s.points.tv
  if (s.wall ? tv.h > dims.H || tv.y < 0 : s.centre + p.h / 2 > dims.H || s.centre - p.h / 2 < 0)
    return 'Check vertical clearance.'
  if (s.wall) {
    const [lo, hi] = solids[s.side],
      along = ['left', 'right'].includes(s.side) ? tv.z : tv.x
    const { width } = mountShape(s, p)
    if (width > hi - lo) return 'Too wide for this solid wall.'
    if (result.mountShifted || along - width / 2 < lo - 1e-7 || along + width / 2 > hi + 1e-7)
      return 'Applying this TV shifts the mount along the wall.'
  } else {
    const test = { ...tv, ...floorSize(s, p.w) }
    if (
      span(test, [1, 0]) > Math.min(tv.x, dims.W - tv.x) + 1e-5 ||
      span(test, [0, 1]) > Math.min(tv.z, dims.D - tv.z) + 1e-5
    )
      return 'Applying this size shifts the TV.'
    if (s.cart) return cartWarning(s.size)
    if (p.footWidth > s.cabinet) return 'Standard feet wider than console.'
    if (p.w > s.cabinet) return 'Screen wider than console.'
  }
  return ''
}

function computeSeatACR(result, index) {
  const r = result.analysis.rows[index]
  if (!r || r.m.behind) return null
  return result.lighting.rows[index]?.acr ?? null
}

function screenNote(result, index, dims) {
  const r = result.analysis.rows[index]
  if (!r) return '<p>Seat absent in this layout.</p>'
  if (r.m.behind) return '<p>Behind the screen</p>'
  const l = result.lighting.rows[index]
  const acr = computeSeatACR(result, index)
  const sources = l.sources.map((i) => openingName(dims.openings[i], i)).join(' · ')
  const acrText = acr
    ? `<p><b>ACR ${acr.acr >= 999 ? '1000+:1' : Math.round(acr.acr) + ':1'}</b> (${acr.rating} · black ${acr.blackNits.toFixed(2)} nits)</p>`
    : ''
  return `<div class="tvView">${screenMap(l, result.lighting.sun)}<div><strong>${l.glint ? 'Sun glint' : pct(l.window.length) + ' window'}</strong><p>${sources || 'No window path'}</p>${acrText}
 ${l.blocked.length ? `<b class="tvWarn">${pct(l.blocked.length)} blocked</b>` : ''}</div></div>`
}

export function bindComparison({ state, spec, dims, solids, apply, getSolar, renderer, outdoors }) {
  const dialog = document.createElement('dialog')
  dialog.id = 'tvLab'
  dialog.setAttribute('aria-labelledby', 'tvLabTitle')
  document.body.append(dialog)
  const $ = (id) => dialog.querySelector('#' + id)
  const preview = picturePreview(renderer, dims, dialog, outdoors)
  const panes = dims.openings.filter(glass).length
  const light = {
    mode: 'day',
    ...daylightOpenings(dims, coveringsFor(dims)),
    az: 148,
    alt: 25,
    lat: -36.85,
  }
  let currencyCode = 'NZ$'
  try {
    const savedCur = localStorage.getItem(CURRENCY_KEY)
    if (savedCur && Object.hasOwn(CURRENCIES, savedCur)) currencyCode = savedCur
  } catch {}
  const money = (n) => {
    const cur = CURRENCIES[currencyCode] || CURRENCIES.NZ$
    return cur.symbol + Math.round(n).toLocaleString(cur.locale)
  }
  let pinned = null,
    current,
    seat = 0,
    lastSeat,
    active = 'room',
    selection = {},
    quotes = {}
  const defaultConvertedPrice = (tv) => {
    if (!Number.isFinite(tv.price)) return undefined
    const cur = CURRENCIES[currencyCode] || CURRENCIES.NZ$
    return Math.round(tv.price * cur.rate)
  }
  const price = (tv) => quotes[currencyCode + ':' + tv.model] ?? defaultConvertedPrice(tv)

  dialog.innerHTML = `
 <div class="tvTop"><h2 id="tvLabTitle">Compare TVs</h2>
 <div class="tvHeadTools">
  <label class="tvCurrencyLabel" title="Display currency">Currency
   <select id="tvCurrency" aria-label="Currency">
    <option value="NZ$">NZ$</option>
    <option value="$">USD $</option>
    <option value="€">EUR €</option>
    <option value="£">GBP £</option>
   </select>
  </label>
  <button id="tvClose" aria-label="Close comparison">Done</button>
 </div></div>
 <div class="tvBody">
 <div class="tvPair">${pair((k) => `<label class="tvPick"><span>${k}</span><select id="tv${k}" aria-label="TV ${k}"></select></label>`)}</div>
 <div class="tvPair">${pair((k) => `<div id="cost${k}" class="tvCost"></div>`)}</div>
 <div id="tvDiff" role="status"></div>
 <div id="tvPages"><button id="tvRoom">Seats &amp; windows</button><button id="tvPicture">Picture &amp; price</button></div>
 <section id="tvPlan">
 <div class="tvControls"><div id="tvMode">${Object.entries(lightName)
   .map(([k, v]) => `<button data-light="${k}">${v}</button>`)
   .join('')}</div>
 <button id="tvFreeze" title="Keep A’s room and light fixed while adjusting B">Pin A</button></div>
 <p id="pinHint" hidden>A keeps its room and light. Adjust B below, or close this window and move the seats or TV.</p>
 <div id="tvBlinds"><button id="tvAll"></button><button id="tvShades" aria-controls="tvOpenings" aria-expanded="false">Blinds &amp; curtains</button><button id="tvAdjustSun" aria-controls="tvSun" aria-expanded="false">Sun angle</button><button id="tvSame" hidden>Match TV to A</button></div>
 <div id="tvSun" hidden>
 <label>Sun from <output id="tvFrom"></output><input type="range" min="0" max="359" id="tvAz" value="148"></label>
 <label>Above horizon <output id="tvHigh"></output><input type="range" min="1" max="89" id="tvAlt" value="25"></label>
 <p id="tvSolarWarn" class="tvWarn" hidden></p>
 <p>0° is north and 90° is east. Use Sun to set the room orientation, time and location. Moving these sliders overrides the time for this comparison.</p>
 </div>
 <div id="tvOpenings" hidden>${dims.openings.map((o, i) => (glass(o) ? `<label>${openingName(o, i)} <output></output><input type="range" min="0" max="100" data-opening="${i}" aria-label="${openingName(o, i)} opening"></label>` : '')).join('')}</div>
 <div class="tvControls tvSampleControls">
 <label><span>View from</span><select id="tvSeat" aria-label="Compare seat"></select></label>
 <select id="tvSample" aria-label="Example picture"><option value="dark">Dark scene</option><option value="landscape">Landscape</option></select>
 <button id="tvSplit" aria-controls="tvSamples" aria-pressed="false">Split view</button>
 </div>
 <div id="tvSamples" class="tvPair">${pair(
   (k) => `<div class="tvPreview">
 <canvas id="tvImage${k}" width="640" height="360" role="img" aria-describedby="tvCaption${k}"></canvas><span id="tvImageNote${k}" hidden></span></div>`,
 )}
 <div id="tvDivider" hidden>
 <input id="tvReveal" type="range" min="0" max="100" value="50" aria-label="Reveal TV A from the left">
 <span aria-hidden="true">↔</span></div></div>
 <div id="tvCaptions" class="tvPair">${pair((k) => `<div id="tvCaption${k}"></div>`)}</div>
 <p id="tvSampleHint"></p>
 <div id="tvPlans" class="tvPair"></div>
 <div class="tvPair" id="tvMaps"></div>
 <div class="tvLegend"><span>Window</span><span>Direct sun</span><span>Both</span><span>Blocked</span></div>
 <p>Blue shows where glass could appear in a flat mirror. ACR estimates Ambient Contrast Ratio combining 3D off-axis luminance, diffuse coating black rise and mirror reflections.</p>
 <p id="seatAdvice"></p>
 <div id="tvRows"></div>
 </section>
 <section id="tvPictures" hidden>
 <div class="tvPair" id="pictureGrid"></div>
 <p id="priceHint">NZ listings from Harvey Norman (${asOf}), Magness Benrow (29 Dec 2026) and PB Tech (30 Dec 2026). Currency conversions are approximate. Enter local quotes to compare prices.</p>
 <div class="tvPair">${pair((k) => `<label class="tvQuote">${k} · <span class="curSym">${currencyCode}</span><input type="number" min="0" max="999999" step="1" inputmode="numeric" id="quote${k}"></label>`)}</div>
 <button id="clearQuotes">Reset prices</button>
 </section>
 <div class="tvPair tvActions">${pair((k) => `<button id="try${k}">Use ${k} in room</button>`)}</div>
 <p id="applyHint">Applying A or B updates the room's TV size, panel class and any blind adjustments tested here.</p>
 <details id="tvMethod"><summary>How to read the results</summary>
 <p>Seat targets use horizontal field, 3D off-axis incidence, head turn, vertical angle and 153-ray blockage checks. Brightness comparisons use SMPTE ST.2084 PQ and Stevens power-law perceptual scaling alongside 10% window and 100% full-screen nits.</p>
 <p>Ambient Contrast Ratio (ACR) distinguishes circular-polarized glossy WOLED from polarizer-free matte QD-OLED, Mini-LED VA satin and IPS matte panels under ambient illuminance.</p>
 <p>The pictures use the room’s TV brightness setting, with reflections and angle loss from the selected seat. The maps below show obstructions separately. The samples omit reflections of furniture, lamp shapes and real outdoor obstructions. The matte spread is an illustration. The dark scene uses NASA Goddard’s Earth footage.</p>
 <p>Model dimensions come from NZ manufacturer sheets. The picture uses the nominal 16∶9 diagonal for the listed TVs. Cases and stands are approximate in 3D. The G6 uses the lower stand setting and the QN80H the standard leg spread. Verify included hardware before buying.</p>
 <p>${link(bench, 'Tom’s Guide lab comparison')} · ${link('https://www.rtings.com/tv/reviews/by-size/size-to-distance-relationship', 'Viewing distance')} · ${link('https://www.rtings.com/tv/tests/picture-quality/viewing-angle/', 'Side angles')}</p></details></div>`

  $('tvCurrency').value = currencyCode
  $('tvCurrency').onchange = (e) => {
    currencyCode = e.target.value
    try {
      localStorage.setItem(CURRENCY_KEY, currencyCode)
    } catch {}
    for (const sym of dialog.querySelectorAll('.curSym')) sym.textContent = currencyCode
    refreshQuotes()
    render()
  }

  function populate() {
    const extra = findCandidate(current.model) ? [] : [current]
    for (const k of choices) {
      const sel = $('tv' + k)
      sel.replaceChildren()
      if (extra.length) {
        const gRoom = document.createElement('optgroup')
        gRoom.label = 'Current room reference'
        extra.forEach((tv) => gRoom.append(new Option(name(tv) + ' · room', tv.model)))
        sel.append(gRoom)
      }
      const gRetail = document.createElement('optgroup')
      gRetail.label = 'Tested retail models (55″–77″)'
      models.forEach((tv) => gRetail.append(new Option(name(tv), tv.model)))
      sel.append(gRetail)

      for (const size of sizes) {
        const gSize = document.createElement('optgroup')
        gSize.label = `${size}″ · All panel technologies`
        virtualCatalogue
          .filter((v) => v.diagonal === size)
          .forEach((tv) => gSize.append(new Option(name(tv), tv.model)))
        sel.append(gSize)
      }
      sel.value = selection[k].model
    }
  }
  function compareSummary(A, B) {
    const a = A.panel,
      b = B.panel
    const pA = price(a),
      pB = price(b)
    const delta = pB - pA,
      textSize = Math.round(100 * (b.diagonal / a.diagonal - 1))
    const gap =
      Number.isFinite(pA) && Number.isFinite(pB)
        ? delta === 0
          ? 'Same price'
          : money(Math.abs(delta)) + (delta > 0 ? ' more' : ' less')
        : 'Enter quote to compare price'
    let note =
      textSize === 0
        ? 'Same text size at equal distance.'
        : Math.abs(textSize) +
          '% ' +
          (textSize > 0 ? 'larger' : 'smaller') +
          ' text at equal distance.'
    const optA = panelOpticsFor(a),
      optB = panelOpticsFor(b)
    if (a.model !== b.model && optA.sdrNits && optB.sdrNits) {
      const pDelta = perceptualBrightnessDelta(optB.sdrNits, optA.sdrNits)
      const stevens = Math.round(pDelta.stevensPct)
      if (Math.abs(stevens) >= 2) {
        note +=
          ' ' +
          (stevens > 0 ? '+' : '') +
          stevens +
          '% perceived SDR brightness (' +
          (pDelta.evStops >= 0 ? '+' : '') +
          pDelta.evStops.toFixed(2) +
          ' EV; ' +
          optB.sdrNits +
          ' vs ' +
          optA.sdrNits +
          ' nits 10% patch, ' +
          optB.fullNits +
          ' vs ' +
          optA.fullNits +
          ' nits full-screen).'
      }
    }
    const acrA = computeSeatACR(A, seat),
      acrB = computeSeatACR(B, seat)
    if (acrA && acrB && a.model !== b.model) {
      note += ` Seat ${seat + 1} ACR: ${Math.round(acrB.acr)}:1 vs ${Math.round(acrA.acr)}:1.`
    }
    if (a.model && b.model && comparisonPartner(a)?.model === b.model) {
      const dark = [A, B].every((r) => r.light.mode === 'night' || !r.light.openArea)
      note = dark
        ? 'With window light blocked, both OLEDs can show deep blacks. Try daylight to compare reflections.'
        : 'Glare Free softens window edges on the S90H. Look for a sharper reflection and darker blacks around it on the C6.'
    }
    $('tvDiff').innerHTML = `<b>B · ${gap}</b> ${note}`
    $('costA').innerHTML = cost(a)
    $('costB').innerHTML = cost(b)
  }
  function cost(tv) {
    const p = price(tv)
    const opt = panelOpticsFor(tv)
    return `<strong>${Number.isFinite(p) ? money(p) : 'Enter quote'}</strong><span>${tv.tech || opt.tech}</span>
    <span class="tvCaseLine">${units.length(tv.w, 1)} wide × ${units.length(tv.h, 1)} high</span>`
  }
  function refreshQuotes() {
    for (const sym of dialog.querySelectorAll('.curSym')) sym.textContent = currencyCode
    for (const k of choices) {
      const tv = selection[k]
      const key = currencyCode + ':' + tv.model
      $('quote' + k).value = quotes[key] ?? ''
      $('quote' + k).placeholder = defaultConvertedPrice(tv) || 'Enter price'
    }
  }
  function render() {
    const isRoom = active === 'room',
      night = light.mode === 'night',
      sun = light.mode === 'sun'
    $('tvRoom').setAttribute('aria-pressed', isRoom)
    $('tvPicture').setAttribute('aria-pressed', !isRoom)
    $('tvPictures').hidden = isRoom
    $('tvPlan').hidden = !isRoom
    $('tvAdjustSun').hidden = !sun
    $('tvSun').hidden = !sun || $('tvAdjustSun').getAttribute('aria-expanded') !== 'true'
    const maxAlt = Math.min(89, Math.max(5, Math.round(90 - Math.abs(light.lat ?? -36.85) + 23.5)))
    $('tvAlt').max = maxAlt
    if (light.alt > maxAlt) light.alt = maxAlt
    const bearing = norm(light.az - state().north)
    $('tvFrom').textContent = bearingText(bearing)
    $('tvAz').value = Math.round(bearing) % 360
    $('tvHigh').textContent = deg(light.alt)
    const solarIssue = sun ? solarFeasibility(light.az, light.alt, light.lat ?? -36.85) : ''
    $('tvSolarWarn').hidden = !solarIssue
    $('tvSolarWarn').textContent = solarIssue

    $('tvSame').hidden = !pinned || selection.A.model === selection.B.model
    $('tvAll').hidden = $('tvShades').hidden = night || !panes
    $('tvBlinds').hidden = !sun && (night || !panes) && $('tvSame').hidden
    $('tvOpenings').hidden = night || $('tvShades').getAttribute('aria-expanded') !== 'true'
    for (const el of dialog.querySelectorAll('[data-light]'))
      el.setAttribute('aria-pressed', el.dataset.light === light.mode)
    for (const el of dialog.querySelectorAll('[data-opening]')) {
      el.value = light.coverings[+el.dataset.opening].open
      el.previousElementSibling.textContent = el.value + '% open'
      el.style.setProperty('--pct', el.value + '%')
    }
    $('tvAll').textContent = light.closed.length === panes ? 'Open all' : 'Close all'
    $('tvFreeze').textContent = pinned ? 'Unpin A' : 'Pin A'
    $('pinHint').hidden = !pinned
    const room = state()
    const results = {
      A: evaluate(pinned?.room || room, selection.A, dims, pinned?.light || light, solids),
      B: evaluate(room, selection.B, dims, light, solids),
    }
    const { A, B } = results
    const count = Math.max(...[A, B].map((a) => a.analysis.rows.length))
    seat = Math.max(0, Math.min(seat, count - 1))
    compareSummary(A, B)
    if ($('tvSeat').options.length !== count)
      $('tvSeat').replaceChildren(
        ...Array.from({ length: count }, (_, i) => new Option('Seat ' + (i + 1), i)),
      )
    $('tvSeat').value = seat
    for (const k of choices) {
      const { panel, light: sampleLight } = results[k]
      const finish =
        panel.model === samsungS90H
          ? 'Glare Free'
          : {
              'woled-glossy': 'Glossy',
              'qdoled-glossy': 'Glossy',
              'woled-matte': 'Matte',
              'qdoled-matte': 'Matte',
              'miniled-va': 'Satin',
              'ips-matte': 'Matte',
            }[panelOpticsFor(panel).id]
      const caption = $('tvCaption' + k)
      caption.innerHTML = `<b>${k} · ${panel.series}${panel.virtualClass ? '' : ' · ' + finish}</b><span>${lightingLabel(sampleLight, panes)}</span>`
      $('tvImage' + k).setAttribute(
        'aria-label',
        `${name(panel)}, ${finish}, reflections from seat ${seat + 1}, ${lightingLabel(sampleLight, panes)}`,
      )
    }
    const bothDark = [A, B].every((r) => r.light.mode === 'night' || !r.light.openArea)
    const paths = [A, B].some((r) => r.lighting.rows[seat]?.window.length)
    const tip = !panes
      ? 'Add a window to test reflections.'
      : bothDark
        ? 'Try Daylight with the blinds open to see reflections.'
        : !paths
          ? 'No direct window reflection detected. Try another seat.'
          : 'Compare window edges and dark areas, then close the blinds.'
    $('tvSampleHint').textContent = tip + ' Equal picture setting · illustrative reflections.'
    if (isRoom) preview(results, seat)
    $('tvPlans').innerHTML = pair((k) => {
      const item = results[k],
        { analysis: a, lighting: l, light, state: s, panel: p } = item
      const issue = fitNote(item, dims, solids),
        r = a.rows[seat]
      const ppd =
        r && !r.m.behind
          ? Math.round(
              r.m.ppdCenter ??
                computePPD({ widthM: p.active, dist3D: r.m.dist, offAxisRad: r.m.off * rad }),
            )
          : null
      return `<div class="tvTile"><b>${k} · ${lightingLabel(light, panes)}</b>
     <div class="tvStats">${plan(item, dims, seat)}
      <div><strong>${a.good} / ${a.rows.length}</strong> in range<p>${l.exposed} with window paths</p>
       ${light.mode === 'sun' ? `<p>${pct(l.sun.length)} sunlit · ${l.glints} glint${l.glints === 1 ? '' : 's'}</p>` : ''}
       <p>Centre ${units.length(s.centre)}${ppd ? ` · ${ppd} PPD` : ''}</p></div></div>
      ${r ? `<b>${units.distance(r.m.dist)} · ${r.m.behind ? 'Behind TV' : deg(r.m.fov) + ' field'}</b><p>${deg(r.m.off)} off-axis · ${deg(r.m.turn)} turn</p>` : ''}
      ${issue ? `<p class="tvWarn">${issue}</p>` : ''}</div>`
    })
    $('tvMaps').innerHTML = pair((k) => screenNote(results[k], seat, dims))
    const focused = B.analysis.rows[seat],
      advice = []
    if (focused && !focused.m.behind) {
      const m = focused.m,
        hit = B.lighting.rows[seat]
      if (focused.block.covered) advice.push('Stagger the seats to clear the obstruction first.')
      if (m.off > 35)
        advice.push(
          'A wide-angle OLED panel preserves colour and contrast better than VA LCD off-axis.',
        )
      else if (m.fov < 30 && m.fov >= 12)
        advice.push('A bigger screen or a closer seat will make detail easier to see.')
      if (m.turn > 35) advice.push('Turn the seat towards the screen.')
      if (hit.sources.length)
        advice.push(
          'Try shading the ' +
            hit.sources.map((i) => openingName(dims.openings[i], i).toLowerCase()).join(' and ') +
            '.',
        )
    }
    const marginal = B.analysis.rows.filter(
      (r) => !r.m.behind && Math.min(Math.abs(r.m.fov - 30), Math.abs(r.m.fov - 40)) < 0.5,
    )
    if (marginal.length)
      advice.push(
        'Within 0.5° of a field limit at seat' +
          (marginal.length === 1 ? ' ' : 's ') +
          marginal.map((r) => r.number).join(', ') +
          '. Check your actual eye position.',
      )
    $('seatAdvice').hidden = !advice.length
    $('seatAdvice').textContent = 'B · ' + advice.join(' ')
    $('tvRows').innerHTML =
      `<div><b>Seat</b><b>A · field / view</b><b>B · field / view</b></div>` +
      Array.from(
        { length: count },
        (_, i) =>
          `<button data-viewer="${i}" aria-pressed="${seat === i}"><b>${i + 1}</b>${pair((k) => {
            const r = results[k].analysis.rows[i]
            return r
              ? `<span style="--grade:${grades[r.grade]}">${r.m.behind ? '' : deg(r.m.fov) + ' · '}${r.reason}</span>`
              : '<span>—</span>'
          })}</button>`,
      ).join('') +
      '<p>Each row uses the viewer number in its own layout. Reordering people can change who sits there.</p>'
    $('pictureGrid').innerHTML =
      pair((k) => {
        const { panel: p, analysis: a } = results[k]
        const opt = panelOpticsFor(p)
        const acr = computeSeatACR(results[k], seat)
        const wide = a.rows.filter((r) => !r.m.behind && r.m.off > 35).length
        const r = a.rows[seat],
          inc = r?.m.incidence ?? r?.m.off ?? 0
        const retained =
          r && !r.m.behind
            ? Math.round(
                (opt.lInf +
                  (1 - opt.lInf) * Math.pow(Math.max(0, Math.cos(inc * rad)), opt.cosPower)) *
                  100,
              )
            : null
        const sideView =
          retained == null
            ? ''
            : `Seat ${seat + 1} at ${deg(inc)} 3D incidence retains ~${retained}% of on-axis luminance (${opt.loss45}% drop at 45°).`
        return `<div class="tvTile">
    <b>${name(p)}</b>
    <p>${p.virtualClass ? opt.label : p.model}</p>
    <h3>Day · ambient contrast</h3><p>${p.day || 'Choose a listed model for a daylight comparison.'}${acr ? ` <b>Seat ${seat + 1} ACR: ${Math.round(acr.acr)}:1</b> (${acr.stops.toFixed(1)} stops, black floor ${acr.blackNits.toFixed(2)} nits).` : ''}</p>
    <h3>Night · black levels</h3><p>${p.dark || 'No test data.'}</p>
    ${p.hdr ? `<h3>HDR formats</h3><p>${p.hdr}</p>` : ''}
    <h3>${wide} seats beyond 35°</h3><p>${p.sides || 'No side-view test data.'}</p>
    <h3>Off-axis &amp; luminance</h3><p>${p.panelFinish || opt.label}<br>${p.angleUrl ? link(p.angleUrl, opt.loss45 + '% brightness loss at 45°') + '<br>' : ''}${sideView}</p>
    <h3>Luminance · 10% window / full-screen</h3><p>SDR ${opt.sdrNits} nits · HDR ${opt.hdrNits} nits${p.model === samsungS90H ? '' : '<br>Full screen ≈ ' + opt.fullNits + ' nits'}${[lgC6, samsungS90H].includes(p.model) ? '<br>' + link(oledTest, 'Brightness test') : ''}</p>
    <h3>TV with stand</h3><p>Height ${units.length(p.withStand, 1)}<br>Base ${units.dimensions(p.footWidth, p.footDepth, 2)}${p.weight ? '<br>Weight ' + units.weight(p.weight) : ''}${p.vesa ? '<br>VESA ' + p.vesa + ' mm' : ''}</p>
    ${[link(p.link, 'Specifications'), p.test ? link(p.test, p.diagonal === 77 ? 'C6H reference' : 'Lab review') : '', p.shop ? link(p.shop, 'NZ listing') : ''].filter(Boolean).join(' · ')}
    </div>`
      }) +
      `${[selection.A, selection.B].some((p) => p.model === samsungS90H) ? '<p class="tvSampleSource">Samsung NZ lists Glare Free OLED. Brightness and viewing angles use overseas samples. The NZ panel may differ. Matte spread and black levels are estimates.</p>' : ''}<p>${link(bench, 'Lab tests')} report 10% window luminance alongside full-screen ABL estimates. Human brightness perception follows a logarithmic/PQ curve (~2× nits ≈ +26% perceived Stevens brightness, +1 EV stop).</p>`
  }
  for (const k of choices) {
    $('tv' + k).onchange = (e) => {
      selection[k] = findCandidate(e.target.value, current) || current
      refreshQuotes()
      render()
    }
    $('quote' + k).oninput = (e) => {
      const tv = selection[k],
        n = e.target.valueAsNumber,
        key = currencyCode + ':' + tv.model
      if (Number.isFinite(n) && n >= 0 && n <= 999999) quotes[key] = Math.round(n)
      else delete quotes[key]
      if (selection.A.model === selection.B.model)
        $('quote' + (k === 'A' ? 'B' : 'A')).value = quotes[key] ?? ''
      render()
    }
    $('try' + k).onclick = () => {
      const chosen = selection[k]
      const chosenLight = k === 'A' && pinned ? pinned.light : light
      dialog.close()
      // Keep applying the TV and coverings in one undo step.
      apply(chosen, chosenLight?.coverings)
    }
  }
  $('clearQuotes').onclick = () => {
    quotes = {}
    refreshQuotes()
    render()
  }
  $('tvFreeze').onclick = () => {
    pinned = pinned ? null : structuredClone({ room: state(), light })
    render()
  }
  $('tvSame').onclick = () => {
    selection.B = selection.A
    populate()
    refreshQuotes()
    render()
  }
  $('tvClose').onclick = () => dialog.close()
  $('tvRoom').onclick = () => {
    active = 'room'
    render()
  }
  $('tvPicture').onclick = () => {
    active = 'picture'
    render()
  }
  $('tvMode').onclick = (e) => {
    if (e.target.dataset.light) {
      delete light.time
      delete light.clock
      light.mode = e.target.dataset.light
      light.alt = +$('tvAlt').value
      render()
    }
  }
  $('tvAz').oninput = (e) => {
    delete light.time
    delete light.clock
    light.az = norm(+e.target.value + state().north)
    render()
  }
  $('tvAlt').oninput = (e) => {
    delete light.time
    delete light.clock
    light.alt = +e.target.value
    render()
  }
  $('tvAll').onclick = () => {
    for (const c of light.coverings) if (c) c.open = light.closed.length === panes ? 100 : 0
    Object.assign(light, daylightOpenings(dims, light.coverings))
    render()
  }
  for (const button of [$('tvShades'), $('tvAdjustSun')])
    button.onclick = () => {
      button.setAttribute('aria-expanded', String(button.getAttribute('aria-expanded') !== 'true'))
      render()
    }
  $('tvOpenings').oninput = (e) => {
    if (!e.target.matches('[data-opening]')) return
    light.coverings[+e.target.dataset.opening].open = +e.target.value
    Object.assign(light, daylightOpenings(dims, light.coverings))
    render()
  }
  $('tvSeat').onchange = (e) => {
    seat = +e.target.value
    render()
  }
  $('tvSample').onchange = render
  const reveal = $('tvReveal')
  reveal.oninput = () => {
    $('tvSamples').style.setProperty('--split', reveal.value + '%')
    reveal.setAttribute('aria-valuetext', `A ${reveal.value}%, B ${100 - reveal.valueAsNumber}%`)
  }
  reveal.oninput()
  $('tvSplit').onclick = () => {
    const split = $('tvSamples').classList.toggle('split')
    $('tvSplit').setAttribute('aria-pressed', String(split))
    $('tvDivider').hidden = !split
    if (split) {
      reveal.focus({ preventScroll: true })
      $('tvSamples').scrollIntoView({ block: 'center' })
    }
  }
  $('tvRows').onclick = (e) => {
    const button = e.target.closest('[data-viewer]')
    if (!button) return
    seat = +button.dataset.viewer
    render()
    $('tvSeat').scrollIntoView({ block: 'center' })
    $('tvSeat').focus({ preventScroll: true })
  }
  function open() {
    const source = getSolar()
    if (source) {
      delete light.time
      delete light.clock
      Object.assign(light, { mode: 'day' }, structuredClone(source))
      $('tvAlt').value = clamp(Math.round(light.alt || 25), 1, 89)
    }
    const room = state(),
      next = room.people.findIndex((r) => r.sofa === room.sofa && r.seat === room.seat)
    if (lastSeat !== next) seat = Math.max(0, next)
    lastSeat = next
    if (
      !current ||
      (!pinned && (current.model !== spec().model || current.panelClass !== spec().panelClass))
    ) {
      current = spec()
      selection.A =
        (room.panelClass &&
          virtualCatalogue.find(
            (v) => v.diagonal === room.size && v.panelClass === room.panelClass,
          )) ||
        byModel(room.model) ||
        models.find((p) => p.diagonal === room.size && p.brand === 'LG') ||
        models.find((p) => p.diagonal === room.size) ||
        virtualCatalogue.find(
          (v) => v.diagonal === room.size && v.panelClass === (room.panelClass || 'woled-glossy'),
        ) ||
        current
      selection.B =
        comparisonPartner(selection.A) ||
        (selection.A.series === 'G6'
          ? byModel('QA65S95HASXNZ')
          : models.find(
              (m) => m.diagonal === selection.A.diagonal && m.model !== selection.A.model,
            ) ||
            virtualCatalogue.find(
              (v) => v.diagonal === selection.A.diagonal && v.panelClass === 'qdoled-matte',
            ) ||
            byModel('OLED65G66LW.ANR'))
      if ([55, 77].includes(selection.A.diagonal) && !selection.A.virtualClass)
        selection.B = byModel('OLED65C66LA.ANR') || selection.B
    }
    if (!pinned && room.abCompare && room.abModel && byModel(room.abModel))
      selection.B = byModel(room.abModel)
    populate()
    refreshQuotes()
    render()
    dialog.showModal()
    dialog.scrollTop = 0
  }
  for (const b of document.querySelectorAll('.openCompare')) b.onclick = open
  return open
}
