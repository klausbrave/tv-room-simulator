import { acoustics, normalise } from './acoustics.js'
import { coveringsFor, daylightOpenings } from './window-light.js'
import { foot, units } from './units.js'

function computeAxialModes(dims) {
  const c = 343
  return [
    { axis: 'Length', hz: Math.round((c / (2 * dims.D)) * 10) / 10 },
    { axis: 'Width', hz: Math.round((c / (2 * dims.W)) * 10) / 10 },
    { axis: 'Ceiling', hz: Math.round((c / (2 * dims.H)) * 10) / 10 },
  ].sort((a, b) => a.hz - b.hz)
}

export function bindSound({ state, dims, act }) {
  const $ = (id) => document.getElementById(id)
  const el = $('roomTone')
  el.innerHTML = `<h2>How live will it sound?</h2>
 <p>Try the same lounge with different finishes. A shorter decay means less lingering sound.</p>
 <div id="toneGraph"></div>
 <div id="toneModes" class="toneModes"></div>
 <div class="row"><label for="floorFinish">Floor</label><select id="floorFinish"><option value="carpet">Loop-pile carpet</option><option value="timber">Timber</option><option value="tile">Terrazzo</option></select></div>
 <div id="rugRow" class="slider"><label for="softArea">Padded rug</label><output id="rugVal"></output><input type="range" id="softArea" min="0" max="24" step=".5"></div>
 <div class="row"><label for="upholstery">Seating</label><select id="upholstery"><option value="cloth">Fabric</option><option value="leather">Leather</option></select></div>
 <div class="slider" id="drapeRow"><label for="drapes">Glass behind curtains &amp; shades</label><output id="drapeVal"></output><input id="drapes" type="range" min="0" max="100" step="5"></div>
 <p id="toneTip"></p><details><summary>What the estimate includes</summary><p id="toneMath"></p>
 <p>Discrete-object Eyring 60 dB decay averaged at 500 Hz and 1 kHz, including 3D upholstered furniture, seated viewers, open doorways and window coverings synced with Sun.</p>
 <p>Below the Schroeder crossover frequency, discrete standing-wave room modes govern bass peaks and nulls rather than diffuse reverberation.</p>
 <a href="https://www.montana.edu/rmaher/eele217_sp13/reverberation_time.pdf#page=3" target="_blank" rel="noreferrer">Absorption data and method ↗</a></details>`
  const fields = {
    floorFinish: 'floor',
    upholstery: 'upholstery',
    softArea: 'rug',
    drapes: 'curtains',
  }
  const rugUnit = () => (units.imperial ? foot ** 2 : 1)
  for (const [id, key] of Object.entries(fields)) {
    const input = $(id)
    input.onchange = () =>
      act(() => {
        const s = state()
        const value = input.tagName === 'SELECT' ? input.value : input.valueAsNumber
        s.finishes = normalise(
          {
            ...s.finishes,
            [key]: key === 'rug' ? value * rugUnit() : value,
          },
          dims.W * dims.D,
        )
        if (key === 'curtains' && Array.isArray(s.coverings)) {
          const openPct = Math.max(0, Math.min(100, 100 - Math.round(value)))
          s.coverings = coveringsFor(dims, s.coverings).map((c) =>
            c ? { ...c, open: openPct } : null,
          )
        }
      })
    if (input.tagName === 'INPUT')
      input.oninput = () => {
        if (key !== 'rug') $('drapeVal').textContent = input.value + '%'
        else {
          $('rugVal').textContent = units.area(input.valueAsNumber * rugUnit())
          input.setAttribute('aria-valuetext', $('rugVal').textContent)
        }
      }
  }
  return () => {
    const s = state()
    const coverClosedPct = s.coverings
      ? Math.round(
          Math.max(
            0,
            Math.min(1, 1 - daylightOpenings(dims, coveringsFor(dims, s.coverings)).openArea),
          ) * 100,
        )
      : null
    const baseFinishes = normalise(s.finishes, dims.W * dims.D)
    const syncedFinishes =
      coverClosedPct != null && (!s.finishes || s.finishes.curtains == null)
        ? { ...baseFinishes, curtains: coverClosedPct }
        : baseFinishes
    const a = acoustics(dims, s, syncedFinishes),
      f = normalise(syncedFinishes, a.area)
    const effectiveCurtains = Number.isFinite(a.curtains) ? Math.round(a.curtains) : f.curtains

    const step = units.imperial ? 1 : 0.5
    $('softArea').step = step
    $('softArea').max = Math.max(
      0,
      Math.floor(Math.min(24, a.area - a.seatArea) / rugUnit() / step) * step,
    )
    for (const [id, k] of Object.entries(fields))
      $(id).value = k === 'rug' ? f.rug / rugUnit() : k === 'curtains' ? effectiveCurtains : f[k]
    $('rugRow').hidden = f.floor === 'carpet'
    $('drapeRow').hidden = !a.glass
    $('rugVal').textContent = units.area(a.rug)
    $('softArea').setAttribute('aria-valuetext', $('rugVal').textContent)
    $('drapeVal').textContent = effectiveCurtains + '%'

    const fmt = (t) => t.toFixed(2) + ' s'
    const fitzroy = Number.isFinite(a.fitzroy) ? a.fitzroy : null
    const maxBar = Math.max(a.mean, a.bare, fitzroy || 0, 1)
    const bar = (label, t, color) =>
      `<div class="decayRow"><span>${label}</span><div><i style="background:${color};width:${Math.min(100, (100 * t) / maxBar)}%"></i></div><b>${fmt(t)}</b></div>`
    $('toneGraph').innerHTML =
      bar('Bare', a.bare, '#8295b4') +
      bar('Furnished', a.mean, '#146e65') +
      (fitzroy && fitzroy > a.mean * 1.3 ? bar('Flutter', fitzroy, '#b8681f') : '')

    const schroeder = Number.isFinite(a.schroederHz)
      ? Math.round(a.schroederHz)
      : Math.round(2000 * Math.sqrt(a.mean / Math.max(1, a.volume)))
    const modes =
      Array.isArray(a.roomModes) && a.roomModes.length
        ? a.roomModes
            .slice(0, 3)
            .map((m) =>
              typeof m === 'number' ? m.toFixed(1) + ' Hz' : (m.hz ?? m.freq).toFixed(1) + ' Hz',
            )
        : computeAxialModes(dims).map((m) => `${m.hz.toFixed(1)} Hz (${m.axis.toLowerCase()})`)
    $('toneModes').innerHTML =
      `<small><b>Schroeder crossover:</b> ${schroeder} Hz · <b>Axial bass modes:</b> ${modes.join(', ')}</small>` +
      (a.flutterWarning || (fitzroy && fitzroy > a.mean * 1.45)
        ? `<small style="display:block;color:#8f3d0b;margin-top:3px">Parallel bare walls can sustain horizontal flutter (${fmt(fitzroy || a.mean * 1.6)}). Wall art, shelves or drapes break up reflections.</small>`
        : '')

    const options = [
      ['closing lined curtains', { curtains: 100 }],
      ['a ' + units.roomSize(2, 3) + ' padded rug', { rug: 6 }],
      ['cloth upholstery', { upholstery: 'cloth' }],
    ]
      .map(([label, v]) => [label, acoustics(dims, s, { ...f, ...v }).mean])
      .sort((x, y) => x[1] - y[1])
    const [what, t] = options[0]
    $('toneTip').textContent =
      t < a.mean - 0.015
        ? 'Try ' + what + ' for an estimated ' + fmt(t) + ' decay.'
        : 'Compare with a hard floor to see the effect of soft furnishings.'
    $('toneMath').textContent =
      units.volume(a.volume) +
      ' · ' +
      units.area(a.glass) +
      ' glazing · ' +
      units.area(a.seatArea) +
      ' seating footprint. ' +
      fmt(a.bands[0].room) +
      ' at 500 Hz and ' +
      fmt(a.bands[1].room) +
      ' at 1 kHz.'
  }
}
