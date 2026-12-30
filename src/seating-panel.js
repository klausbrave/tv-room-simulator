import {
  furniture,
  seatCount,
  occupant,
  profiles,
  placeName,
  chairPlaces,
  seatOffset,
  addViewer,
  moveViewer,
  placeFurniture,
  useSeat,
  setEye,
  seatedEye,
  sizeLimits,
} from './seats.js'
import { clamp, constrain, sight } from './study.mjs'
import { units } from './units.js'
import { lengthSlider } from './unit-controls.js'

const $ = (id) => document.getElementById(id)
const all = (selector) => [...document.querySelectorAll(selector)]
const dims = { pieceWidth: 'w', pieceDepth: 'd', pieceHeight: 'h', pieceCushion: 'cushion' }
const postureLabels = { upright: 'Upright', lounging: 'Lounging', reclined: 'Reclined' }

export function bindSeating({ state, act, chairIds, label, view, tab, focus, screen, W, D }) {
  const limits = (p, key) => sizeLimits(p, W, D)[key]
  const current = () => occupant(state())
  const sit = (s, id, slot) => {
    useSeat(s, id, slot)
    s.selected = id
  }
  const chooseSeat = (id, slot) => {
    act(() => sit(state(), id, slot))
    view('reset')
  }

  // Ensure Priority (★ Primary / Guest) and Posture (Upright / Lounging / Reclined)
  // controls exist inside #personControls even if index.html is minimal.
  const personControls = $('personControls')
  if (personControls && !$('personRoleControls')) {
    const roleBox = document.createElement('div')
    roleBox.id = 'personRoleControls'
    roleBox.innerHTML = `
      <div class="row roleRow">
        <span>Seat priority</span>
        <button type="button" id="personPriority" aria-pressed="false" title="Prioritise this seat when matching TV height and ranking wall options">☆ Guest seat</button>
      </div>
      <div class="postureGroup">
        <span class="postureLabel">Posture</span>
        <div class="seg" id="personPosture" role="group" aria-label="Seated posture">
          <button type="button" data-posture="upright" aria-pressed="true">Upright</button>
          <button type="button" data-posture="lounging" aria-pressed="false">Lounging</button>
          <button type="button" data-posture="reclined" aria-pressed="false">Reclined</button>
        </div>
      </div>`
    const firstSlider = personControls.querySelector('.slider')
    if (firstSlider) personControls.insertBefore(roleBox, firstSlider)
    else personControls.prepend(roleBox)
  }

  const priorityBtn = $('personPriority')
  if (priorityBtn) {
    priorityBtn.onclick = () => {
      if (!current()) return
      act(() => {
        const v = current()
        if (v) v.primary = !v.primary
      })
    }
  }

  for (const btn of all('#personPosture [data-posture]')) {
    btn.onclick = () => {
      if (!current()) return
      const nextPosture = btn.dataset.posture
      act(() => {
        const s = state(),
          v = current()
        if (!v) return
        v.posture = nextPosture
        delete v.eye
        useSeat(s, v.sofa, v.seat)
      })
      view('reset')
    }
  }

  $('personSeat').onchange = (e) => chooseSeat(e.target.value, 0)
  $('movePerson').onchange = (e) => {
    if (!e.target.value || !current()) return
    const [id, slot] = e.target.value.split('/')
    act(() => moveViewer(state(), current(), id, +slot))
    view('reset')
  }
  $('removePerson').onclick = () =>
    act(() => {
      const s = state()
      s.people = s.people.filter((v) => v !== current())
    })
  $('seePerson').onclick = () => view('seat')
  $('toRoom').onclick = () => tab('room')
  $('sitHere').onclick = () => {
    const s = state()
    chooseSeat(s.selected, s.selected === s.sofa ? s.seat : 0)
    tab('people')
  }
  $('viewHere').onclick = () => {
    const s = state()
    chooseSeat(s.selected, s.selected === s.sofa ? s.seat : 0)
    view('seat')
  }
  $('inspect').onclick = focus
  $('movieNight').onclick = () =>
    act(() => {
      const s = state()
      for (const [index, profile] of ['mum', 'dad'].entries()) {
        const existing = s.people.find((p) => p.profile === profile)
        if (existing) continue
        if (seatCount(s.points[s.sofa]) > 1) s.seat = index ? -1 : 1
        const added = addViewer(s, profile, chairIds())
        if (added && index === 0 && !s.people.some((p) => p.primary)) added.primary = true
      }
    })
  for (const b of all('[data-profile]'))
    b.onclick = () => {
      act(() => addViewer(state(), b.dataset.profile, chairIds()))
      view('reset')
    }
  for (const b of all('[data-furnish]'))
    b.onclick = () => {
      view('room')
      act(() => placeFurniture(state(), b.dataset.furnish, W, D))
    }
  for (const [id, name] of Object.entries(dims)) {
    const input = $(id)
    input.onchange = () => {
      if (!input.value) {
        input.value = units.shortNumber(state().points[state().selected][name], 1)
        return
      }
      act(() => {
        const s = state(),
          p = s.points[s.selected]
        if (!p.kind && !p.editable) return
        p[name] = clamp(units.fromShort(input.valueAsNumber), ...limits(p, name))
        if (name === 'cushion') {
          for (const v of s.people) if (v.sofa === s.selected) delete v.eye
        }
        constrain(p, W, D)
        input.value = units.shortNumber(p[name], 1)
      })
    }
  }

  let listKey = '',
    viewerKey = '',
    moveKey = ''
  const selection = (id, slot) =>
    label(id) + (seatCount(state().points[id]) === 1 ? '' : ' · ' + placeName(slot))
  return function refresh() {
    const s = state(),
      ids = chairIds()
    const o = s.points[s.selected],
      viewer = current()
    const key = JSON.stringify(ids.map((id) => [id, label(id)]))
    if (key !== listKey) {
      listKey = key
      for (const select of [$('personSeat'), $('sofa')])
        select.replaceChildren(...ids.map((id) => new Option(label(id), id)))
    }
    $('sofa').value = $('personSeat').value = s.sofa
    $('seatActions').hidden = !ids.includes(s.selected)
    $('measure').hidden = !o.kind && !o.editable
    $('pieceCushion').closest('label').hidden = seatCount(o) === 0
    $('inspect').hidden = o.hide
    if (o.kind || o.editable)
      for (const [id, name] of Object.entries(dims)) {
        const input = $(id)
        const [min, max] = limits(o, name)
        input.min = units.shortNumber(min, 1)
        input.max = units.shortNumber(max, 1)
        if (document.activeElement !== input) input.value = units.shortNumber(o[name], 1)
      }
    const single = seatCount(s.points[s.sofa]) === 1
    $('places').hidden = $('seating').querySelector('.seg').hidden = single
    for (const b of all('[data-seat]'))
      b.hidden = !chairPlaces(s.points[s.sofa]).includes(+b.dataset.seat)
    for (const b of all('[data-seat]'))
      b.classList.toggle('occupied', !!occupant(s, s.sofa, +b.dataset.seat))
    const positions = ids.flatMap((id) =>
      chairPlaces(s.points[id])
        .filter((i) => !occupant(s, id, i))
        .map((i) => [id, i]),
    )
    $('where').textContent = viewer
      ? positions.length
        ? 'Add someone to another free seat.'
        : 'All seats are occupied.'
      : 'Add someone to this seat.'
    for (const b of all('[data-profile]')) b.disabled = !positions.length
    $('movieNight').hidden = s.people.length > 0 || positions.length < 2
    $('personControls').hidden = !viewer
    if (viewer) {
      const k = JSON.stringify(positions) + key
      if (moveKey !== k) {
        moveKey = k
        $('movePerson').replaceChildren(
          new Option(positions.length ? 'Choose seat…' : 'All seats taken', ''),
          ...positions.map(([id, slot]) => new Option(selection(id, slot), id + '/' + slot)),
        )
      }
      $('movePerson').value = ''
      $('movePerson').disabled = !positions.length
      const name = profiles[viewer.profile].name
      $('who').textContent = name
      $('seePerson').textContent = 'See ' + name + '’s view'
      const isPrimary = Boolean(viewer.primary)
      const posture = viewer.posture || 'upright'
      if ($('personPriority')) {
        $('personPriority').setAttribute('aria-pressed', String(isPrimary))
        $('personPriority').textContent = isPrimary ? '★ Primary seat' : '☆ Guest seat'
      }
      for (const b of all('#personPosture [data-posture]')) {
        b.setAttribute('aria-pressed', String(b.dataset.posture === posture))
      }
      const height = viewer.height / 100
      $('personEyeVal').textContent = lengthSlider($('personEye'), s.eye, units.length(s.eye))
      $('personHeightVal').textContent = lengthSlider(
        $('personHeight'),
        height,
        units.stature(height),
      )
      $('eyeNote').textContent =
        viewer.eye != null
          ? 'Custom eye height. Change standing height or posture to estimate again.'
          : 'Biomechanical estimate (' +
            (postureLabels[posture] || 'Upright').toLowerCase() +
            ', foam compression included).'
    }
    const rows = s.people.map((p) => {
      const sofa = s.points[p.sofa]
      const m = sight(
        { ...s, offset: seatOffset(sofa, p.seat), eye: seatedEye(p, sofa) },
        sofa,
        s.points.tv,
        screen(),
      )
      const posture = p.posture && p.posture !== 'upright' ? ' · ' + postureLabels[p.posture] : ''
      const star = p.primary ? '★ ' : ''
      return [
        p.sofa,
        p.seat,
        star + profiles[p.profile].name,
        selection(p.sofa, p.seat) + posture,
        m.behind ? 'Behind TV' : m.fov.toFixed(1) + '°',
        p === viewer,
        Boolean(p.primary),
      ]
    })
    const next = JSON.stringify(rows)
    if (viewerKey !== next) {
      viewerKey = next
      $('viewerList').replaceChildren(
        ...rows.map(([id, seat, name, position, angle, selected, isPrimary]) => {
          const b = document.createElement('button'),
            sub = document.createElement('span'),
            a = document.createElement('b')
          b.setAttribute('aria-pressed', String(selected))
          if (isPrimary) b.classList.add('isPrimary')
          a.textContent = angle
          sub.textContent = position
          b.append(name, sub, a)
          b.onclick = () => chooseSeat(id, seat)
          return b
        }),
      )
    }
  }
}
