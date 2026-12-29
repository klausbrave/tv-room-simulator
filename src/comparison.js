import { floorSize, cartWarning } from './rolling.js'
import { byModel, models, asOf, bench } from './models.js'
import { evaluate } from './daylight.js'
import { mountShape } from './mount.js'
import { cols, gridRows, grades } from './sightlines.js'
import { local, norm, span, screenFrame } from './study.mjs'
import { bearingText } from './solar.js'
import { coveringsFor, daylightOpenings, glazed as glass } from './window-light.js'
import { units } from './units.js'
import './comparison.css'

const money = (n) => 'NZ$' + n.toLocaleString('en-NZ')
const pct = (n) => Math.round((n * 100) / (cols * gridRows)) + '%'
const deg = (n) => n.toFixed(1) + '°'
const link = (url, title) => `<a href="${url}" rel="noreferrer" target="_blank">${title} ↗</a>`
const name = (tv) => `${tv.brand || 'Samsung'} ${tv.series} ${tv.diagonal}″`
const lightName = { night: 'Night', day: 'Daylight', sun: 'Direct sun' }
export const openingName = (o, i) =>
  ({ side: 'Side window', back: 'Back window', deck: 'Front deck', return: 'Side deck' })[o.key] ||
  { back: 'Top', front: 'Bottom', left: 'Left', right: 'Right' }[o.side] + ' window ' + (i + 1)
const choices = ['A', 'B']
const pair = (f) => choices.map(f).join('')
function lightingLabel(light, panes) {
  const moment = light.time ? light.time + ' · ' : ''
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
function screenNote(result, index, dims) {
  const r = result.analysis.rows[index]
  if (!r) return '<p>Seat absent in this layout.</p>'
  if (r.m.behind) return '<p>Behind the screen</p>'
  const l = result.lighting.rows[index]
  const sources = l.sources.map((i) => openingName(dims.openings[i], i)).join(' · ')
  return `<div class="tvView">${screenMap(l, result.lighting.sun)}<div><strong>${l.glint ? 'Sun glint' : pct(l.window.length) + ' window'}</strong><p>${sources || 'No window path'}</p>
 ${l.blocked.length ? `<b class="tvWarn">${pct(l.blocked.length)} blocked</b>` : ''}</div></div>`
}
export function bindComparison({ state, spec, dims, solids, apply, getSolar }) {
  const dialog = document.createElement('dialog')
  dialog.id = 'tvLab'
  dialog.setAttribute('aria-labelledby', 'tvLabTitle')
  document.body.append(dialog)
  const $ = (id) => dialog.querySelector('#' + id)
  const panes = dims.openings.filter(glass).length
  const light = { mode: 'day', ...daylightOpenings(dims, coveringsFor(dims)), az: 148, alt: 5 }
  let pinned = null,
    current,
    seat = 0,
    lastSeat,
    active = 'room',
    selection = {},
    quotes = {}
  const price = (tv) => quotes[tv.model] ?? tv.price
  dialog.innerHTML = `
 <div class="tvTop"><h2 id="tvLabTitle">Compare TVs</h2><button id="tvClose" aria-label="Close comparison">Done</button></div>
 <div class="tvBody">
 <div class="tvPair">${pair((k) => `<label class="tvPick"><span>${k}</span><select id="tv${k}" aria-label="TV ${k}"></select></label>`)}</div>
 <div class="tvPair">${pair((k) => `<div id="cost${k}" class="tvCost"></div>`)}</div>
 <div id="tvDiff" role="status"></div>
 <div id="tvPages"><button id="tvRoom">Seats &amp; windows</button><button id="tvPicture">Picture &amp; price</button></div>
 <section id="tvPlan">
 <div class="tvControls"><div id="tvMode">${Object.entries(lightName)
   .map(([k, v]) => `<button data-light="${k}">${v}</button>`)
   .join('')}</div>
 <button id="tvFreeze">Pin A</button></div>
 <p id="pinHint"></p>
 <div id="tvSun" hidden>
 <label>Sun from <output id="tvFrom"></output><input type="range" min="0" max="359" id="tvAz" value="148"></label>
 <label>Above horizon <output id="tvHigh"></output><input type="range" min="1" max="89" id="tvAlt" value="5"></label>
 <p>0° is north and 90° is east. Use Sun to set the room orientation, time and location. Moving these sliders overrides the time for this comparison.</p>
 </div>
 <div id="tvBlinds"><button id="tvAll"></button><button id="tvShades" aria-expanded="false">Blinds &amp; curtains</button><button id="tvSame" hidden>Match TV to A</button></div>
 <div id="tvOpenings" hidden>${dims.openings.map((o, i) => (glass(o) ? `<label>${openingName(o, i)} <output></output><input type="range" min="0" max="100" data-opening="${i}" aria-label="${openingName(o, i)} opening"></label>` : '')).join('')}</div>
 <div id="tvPlans" class="tvPair"></div>
 <div class="tvControls"><b>View from</b><select id="tvSeat" aria-label="Compare seat"></select></div>
 <div class="tvPair" id="tvMaps"></div>
 <div class="tvLegend"><span>Window</span><span>Direct sun</span><span>Both</span><span>Blocked</span></div>
 <p>Blue shows where glass could appear in a flat mirror. The percentage is screen area sampled, not glare intensity. A white dot marks a possible sun glint.</p>
 <p id="seatAdvice"></p>
 <div id="tvRows"></div>
 </section>
 <section id="tvPictures" hidden>
 <div class="tvPair" id="pictureGrid"></div>
 <p id="priceHint">NZ listings · Harvey Norman ${asOf} · Magness Benrow 29 Dec 2026. Edit prices to compare quotes. Check stock, delivery and installation.</p>
 <div class="tvPair">${pair((k) => `<label class="tvQuote">${k} · NZ$<input type="number" min="0" max="999999" step="1" inputmode="numeric" id="quote${k}"></label>`)}</div>
 <button id="clearQuotes">Reset prices</button>
 </section>
 <div class="tvPair tvActions">${pair((k) => `<button id="try${k}">Use ${k} in room</button>`)}</div>
 <p id="applyHint">Use a TV to apply its dimensions to the current room. The pin, daylight settings and price edits last until you reload.</p>
 <details id="tvMethod"><summary>How to read the results</summary>
 <p>Seat targets use a 30–40° horizontal field, up to 35° sideways or turned, up to 15° up or down and no detected blockage. These are planning preferences. The same limits apply to every display. Screen size controls text size at a fixed distance and subtitle setting.</p>
 <p>We trace 17 × 9 points from each eye to a vertical flat screen, then out to the first wall. Direct sun uses a separate parallel ray test. Both checks count only exposed glass. Frames, blinds and curtains block light. Night removes exterior light. The 3D render remains illustrative.</p>
 <p>Frames, furnishings on the reflected path, weather, interior lamps, outdoor obstructions, coating scatter and actual room brightness are outside the estimate. Check the real room at your usual viewing time.</p>
 <p>Model dimensions come from NZ manufacturer sheets. The picture uses the nominal 16∶9 diagonal for the listed TVs. Cases and stands are approximate in 3D. The G6 uses the lower stand setting and the QN80H the standard leg spread. Verify included hardware before buying.</p>
 <p>${link(bench, 'Tom’s Guide lab comparison')} · ${link('https://www.rtings.com/tv/reviews/by-size/size-to-distance-relationship', 'Viewing distance')} · ${link('https://www.rtings.com/tv/tests/picture-quality/viewing-angle/', 'Side angles')}</p></details></div>`

  function populate() {
    const extra = byModel(current.model) ? [] : [current]
    for (const k of choices) {
      $('tv' + k).replaceChildren(
        ...[...extra, ...models].map(
          (tv) => new Option(name(tv) + (tv.price ? '' : ' · room'), tv.model),
        ),
      )
      $('tv' + k).value = selection[k].model
    }
  }
  function compareSummary(A, B) {
    const a = A.panel,
      b = B.panel
    const delta = price(b) - price(a),
      textSize = Math.round(100 * (b.diagonal / a.diagonal - 1))
    const gap = Number.isFinite(delta)
      ? delta === 0
        ? 'Same price'
        : money(Math.abs(delta)) + (delta > 0 ? ' more' : ' less')
      : 'Price unavailable for room reference'
    let note =
      textSize === 0
        ? 'Same text size at equal distance.'
        : Math.abs(textSize) +
          '% ' +
          (textSize > 0 ? 'larger' : 'smaller') +
          ' text at equal distance.'
    if (a.nits && b.nits && a.model !== b.model) {
      const brightness = Math.round(100 * (b.nits[0] / a.nits[0] - 1))
      note +=
        ' ' +
        Math.abs(brightness) +
        '% ' +
        (brightness > 0 ? 'higher' : 'lower') +
        ' SDR in the 10% patch test.'
    }
    $('tvDiff').innerHTML = `<b>B · ${gap}</b> ${note}`
    $('costA').innerHTML = cost(a)
    $('costB').innerHTML = cost(b)
  }
  function cost(tv) {
    return `<strong>${Number.isFinite(price(tv)) ? money(price(tv)) : 'No quote'}</strong><span>${tv.tech || 'Room reference'}</span>
    <span class="tvCaseLine">${units.length(tv.w, 1)} wide × ${units.length(tv.h, 1)} high</span>`
  }
  function refreshQuotes() {
    for (const k of choices) {
      const tv = selection[k]
      $('quote' + k).value = quotes[tv.model] ?? ''
      $('quote' + k).placeholder = tv.price || 'Enter price'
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
    $('tvSun').hidden = !sun
    const bearing = norm(light.az - state().north)
    $('tvFrom').textContent = bearingText(bearing)
    $('tvAz').value = Math.round(bearing) % 360
    $('tvHigh').textContent = deg(light.alt)
    $('tvSame').hidden = !pinned || selection.A.model === selection.B.model
    $('tvAll').hidden = $('tvShades').hidden = night || !panes
    $('tvBlinds').hidden = (night || !panes) && $('tvSame').hidden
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
    $('pinHint').textContent = pinned
      ? 'A holds its room and light. Adjust B below or close, move seats or TV and reopen.'
      : 'Both use your TV position. Pin A to test a second layout or change the light for B alone.'
    const room = state()
    const results = {
      A: evaluate(pinned?.room || room, selection.A, dims, pinned?.light || light, solids),
      B: evaluate(room, selection.B, dims, light, solids),
    }
    const { A, B } = results
    compareSummary(A, B)
    const count = Math.max(...[A, B].map((a) => a.analysis.rows.length))
    seat = Math.max(0, Math.min(seat, count - 1))
    if ($('tvSeat').options.length !== count)
      $('tvSeat').replaceChildren(
        ...Array.from({ length: count }, (_, i) => new Option('Seat ' + (i + 1), i)),
      )
    $('tvSeat').value = seat
    $('tvPlans').innerHTML = pair((k) => {
      const item = results[k],
        { analysis: a, lighting: l, light, state: s } = item
      const issue = fitNote(item, dims, solids),
        r = a.rows[seat]
      return `<div class="tvTile"><b>${k} · ${lightingLabel(light, panes)}</b>
     <div class="tvStats">${plan(item, dims, seat)}
      <div><strong>${a.good} / ${a.rows.length}</strong> in range<p>${l.exposed} with window paths</p>
       ${light.mode === 'sun' ? `<p>${pct(l.sun.length)} sunlit · ${l.glints} glint${l.glints === 1 ? '' : 's'}</p>` : ''}
       <p>Centre ${units.length(s.centre)}</p></div></div>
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
          'A wide-angle panel can preserve colour. Move towards the centreline for a wider view of the picture.',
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
        const wide = a.rows.filter((r) => !r.m.behind && r.m.off > 35).length
        const lab = p.nits
        const r = a.rows[seat],
          off = r?.m.off
        const sideView =
          !r || r.m.behind || !p.panelFinish
            ? ''
            : off > 45
              ? 'Seat ' + (seat + 1) + ' is at ' + deg(off) + ', beyond the test angle.'
              : 'Seat ' +
                (seat + 1) +
                ' at ' +
                deg(off) +
                ' · about ' +
                Math.round(100 - p.loss45 * (off / 45) ** 2) +
                '% of front brightness in the preview.'
        return `<div class="tvTile">
    <b>${name(p)}</b>
    <p>${p.model}</p>
    <h3>Day · blinds open</h3><p>${p.day || 'Choose a listed model for a daylight comparison.'}</p>
    <h3>Night · black levels</h3><p>${p.dark || 'No test data.'}</p>
    <h3>${wide} seats beyond 35°</h3><p>${p.sides || 'No side-view test data.'}</p>
    ${p.panelFinish ? `<h3>Panel tested overseas · 65″</h3><p>${p.panelFinish}<br>${link(p.angleUrl, p.loss45 + '% brightness loss at 45°')}</p><p>${sideView}</p>` : ''}
    <h3>10% patch · nits</h3><p>${lab ? 'SDR ' + lab[0] + ' · HDR ' + lab[1] : 'No matching lab figures'}</p>
    <h3>TV with stand</h3><p>Height ${units.length(p.withStand, 1)}<br>Base ${units.dimensions(p.footWidth, p.footDepth)}</p>
    ${link(p.link, 'Specifications')}${p.test ? ' · ' + link(p.test, p.diagonal === 77 ? 'C6H reference' : 'Lab review') : ''}${p.shop ? ' · ' + link(p.shop, 'NZ listing') : ''}
    </div>`
      }) +
      `<p>${link(bench, 'Lab tests')} use a bright patch covering 10% of the screen. Nits measure luminance. They cannot tell you how much glare you will see or how bright a whole sports field looks. SDR is standard video, HDR allows brighter highlights. ChooseTV compares brightness at 45° with the view straight ahead. Reviews use overseas samples. NZ panels and coatings may vary. In Sun, the 65″ preview uses a simple quadratic estimate up to 45° and holds that value beyond. The finish illustrates how reflections spread. Colour shift, coating composition and room luminance are unknown. 75″ QN80H notes draw on 65″ testing. The 77″ C6 has no matching NZ lab result here.</p>`
  }
  for (const k of choices) {
    $('tv' + k).onchange = (e) => {
      selection[k] = byModel(e.target.value) || current
      refreshQuotes()
      render()
    }
    $('quote' + k).oninput = (e) => {
      const tv = selection[k],
        n = e.target.valueAsNumber
      if (Number.isFinite(n) && n >= 0 && n <= 999999) quotes[tv.model] = Math.round(n)
      else delete quotes[tv.model]
      if (selection.A === selection.B)
        $('quote' + (k === 'A' ? 'B' : 'A')).value = quotes[tv.model] ?? ''
      render()
    }
    $('try' + k).onclick = () => {
      dialog.close()
      apply(selection[k])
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
      light.mode = e.target.dataset.light
      light.alt = +$('tvAlt').value
      render()
    }
  }
  $('tvAz').oninput = (e) => {
    delete light.time
    light.az = norm(+e.target.value + state().north)
    render()
  }
  $('tvAlt').oninput = (e) => {
    delete light.time
    light.alt = +e.target.value
    render()
  }
  $('tvAll').onclick = () => {
    for (const c of light.coverings) if (c) c.open = light.closed.length === panes ? 100 : 0
    Object.assign(light, daylightOpenings(dims, light.coverings))
    render()
  }
  $('tvShades').onclick = () => {
    $('tvShades').setAttribute(
      'aria-expanded',
      String($('tvShades').getAttribute('aria-expanded') !== 'true'),
    )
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
      Object.assign(light, structuredClone(source))
      $('tvAlt').value = Math.round(light.alt)
    }
    const room = state(),
      next = room.people.findIndex((r) => r.sofa === room.sofa && r.seat === room.seat)
    if (lastSeat !== next) seat = Math.max(0, next)
    lastSeat = next
    if (!current || (!pinned && current.model !== spec().model)) {
      current = spec()
      selection.A =
        byModel(room.model) ||
        models.find((p) => p.diagonal === room.size && p.brand === 'LG') ||
        models.find((p) => p.diagonal === room.size) ||
        current
      selection.B = selection.A.series === 'G6' ? models[4] : models[3]
      if ([55, 77].includes(selection.A.diagonal)) selection.B = byModel('OLED65C66LA.ANR')
      if (selection.A.model === 'OLED65C66LA.ANR') selection.B = byModel('OLED55C66LA.ANR')
    }
    populate()
    refreshQuotes()
    render()
    dialog.showModal()
    dialog.scrollTop = 0
  }
  for (const b of document.querySelectorAll('.openCompare')) b.onclick = open
  return open
}
