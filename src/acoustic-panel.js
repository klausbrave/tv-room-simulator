import { acoustics, normalise } from './acoustics.js'
import { foot, units } from './units.js'
export function bindSound({ state, dims, act }) {
  const $ = (id) => document.getElementById(id)
  const el = $('roomTone')
  el.innerHTML = `<h2>How live will it sound?</h2>
 <p>Try the same lounge with different finishes. A shorter decay means less lingering sound.</p>
 <div id="toneGraph"></div>
 <div class="row"><label for="floorFinish">Floor</label><select id="floorFinish"><option value="carpet">Padded carpet</option><option value="timber">Timber</option><option value="tile">Terrazzo</option></select></div>
 <div id="rugRow" class="slider"><label for="softArea">Padded rug</label><output id="rugVal"></output><input type="range" id="softArea" min="0" max="24" step=".5"></div>
 <div class="row"><label for="upholstery">Seating</label><select id="upholstery"><option value="cloth">Fabric</option><option value="leather">Leather</option></select></div>
 <div class="slider" id="drapeRow"><label for="drapes">Glass behind heavy curtains</label><output id="drapeVal"></output><input id="drapes" type="range" min="0" max="100" step="5"></div>
 <p id="toneTip"></p><details><summary>What the estimate includes</summary><p id="toneMath"></p>
 <p>Sabine estimate of a 60 dB decay, averaged at 500 Hz and 1 kHz. Assumes a closed box with gypsum walls and ceiling. Bare keeps the chosen floor. Seat footprints replace floor area. Curtains replace glass and padded rug replaces uncovered hard flooring. Assumes unoccupied seats.</p>
 <p>Floor changes are visible. Fabric, curtains and rug coverage here are sound estimates, independent of blinds in Sun. Room shape, openings into other spaces, bass and real materials can change the result substantially.</p>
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
    const s = state(),
      a = acoustics(dims, s),
      f = normalise(s.finishes, a.area)
    const step = units.imperial ? 1 : 0.5
    $('softArea').step = step
    $('softArea').max = Math.floor(Math.min(24, a.area - a.seatArea) / rugUnit() / step) * step
    for (const [id, k] of Object.entries(fields))
      $(id).value = k === 'rug' ? f.rug / rugUnit() : f[k]
    $('rugRow').hidden = f.floor === 'carpet'
    $('drapeRow').hidden = !a.glass
    $('rugVal').textContent = units.area(a.rug)
    $('softArea').setAttribute('aria-valuetext', $('rugVal').textContent)
    $('drapeVal').textContent = f.curtains + '%'
    const fmt = (t) => t.toFixed(2) + ' s'
    const bar = (label, t, color) =>
      `<div class="decayRow"><span>${label}</span><div><i style="background:${color};width:${(100 * t) / Math.max(a.mean, a.bare, 1)}%"></i></div><b>${fmt(t)}</b></div>`
    $('toneGraph').innerHTML = bar('Bare', a.bare, '#8295b4') + bar('Furnished', a.mean, '#146e65')
    const options = [
      ['covering glass with lined curtains', { curtains: 100 }],
      ['a ' + units.roomSize(2, 3) + ' padded rug', { rug: 6 }],
      ['cloth upholstery', { upholstery: 'cloth' }],
    ]
      .map(([label, v]) => [label, acoustics(dims, s, { ...f, ...v }).mean])
      .sort((a, b) => a[1] - b[1])
    const [what, t] = options[0]
    $('toneTip').textContent =
      t < a.mean - 0.015
        ? 'Try ' + what + ' for an estimated ' + fmt(t) + ' decay.'
        : 'Compare with a hard floor to see the effect of the soft surfaces.'
    $('toneMath').textContent =
      units.volume(a.volume) +
      ' · ' +
      units.area(a.glass) +
      ' glazing · ' +
      units.area(a.seatArea) +
      ' seating. ' +
      fmt(a.bands[0].room) +
      ' at 500 Hz and ' +
      fmt(a.bands[1].room) +
      ' at 1 kHz.'
  }
}
