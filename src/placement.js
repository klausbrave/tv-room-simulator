import { units } from './units.js'
import { wallDirection } from './gestures.js'
import './placement.css'

const $ = (id) => document.getElementById(id)
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n))

// Selection is transient UI. A loaded plan can have an active item for the
// inspector without enabling any placement controls on the scene.
export function placementTools({
  refresh,
  done,
  inspect,
  books,
  start,
  move,
  end,
  turn,
  step,
  limits,
}) {
  const el = $('itemTools')
  const handles = { move: $('moveGrip'), turn: $('grip'), lift: $('liftGrip') }
  const steps = $('itemSteps')
  const arrow = Object.fromEntries(
    [...steps.children].map((button) => [button.dataset.step, button]),
  )
  let target = null,
    expanded = null,
    mount = false,
    current = null,
    side
  function select(item) {
    target = item
    expanded = null
    side = null
    if (!target) el.hidden = true
    refresh()
  }
  $('itemDone').onclick = done
  $('itemInspect').onclick = () => (target === 'bookshelf' && books ? books() : inspect())
  function press(kind, e) {
    if (kind === 'turn') return turn(-90, e.shiftKey)
    expanded = expanded === kind ? null : kind
    refresh()
  }
  function finish(e) {
    if (current?.id !== e.pointerId) return
    const { kind } = current
    current = null
    handles[kind].classList.remove('holding')
    if (end(e)) press(kind, e)
  }
  function cancel() {
    if (!current) return
    const { id, kind } = current
    const handle = handles[kind]
    // A lostpointercapture event can wait until the next mouse movement.
    // Roll back immediately, including while the user is still holding down.
    finish({ type: 'pointercancel', pointerId: id })
    if (handle.hasPointerCapture(id)) handle.releasePointerCapture(id)
  }
  for (const [kind, button] of Object.entries(handles)) {
    button.onpointerdown = (e) => {
      if (current || e.button !== 0 || !e.isPrimary || e.ctrlKey || e.metaKey || !start(kind, e))
        return
      current = { kind, id: e.pointerId }
      button.setPointerCapture(e.pointerId)
      button.classList.add('holding')
    }
    button.onpointermove = (e) => {
      if (current?.id === e.pointerId) move(e)
    }
    button.onpointerup = button.onpointercancel = button.onlostpointercapture = finish
    // Native Enter/Space and assistive clicks have no pointer sequence.
    button.onclick = (e) => {
      if (e.detail === 0 && !current) press(kind, e)
    }
  }
  handles.turn.onkeydown = (e) => {
    if (!['ArrowRight', 'ArrowLeft'].includes(e.key)) return
    e.preventDefault()
    e.stopPropagation()
    turn((e.key === 'ArrowRight' ? -1 : 1) * (e.shiftKey ? 15 : 1), true)
  }
  for (const button of steps.children) button.onclick = (e) => step(button.dataset.step, e.shiftKey)

  function tip(s, p, locked) {
    if (current?.kind === 'move') {
      if (!mount) return 'X ' + units.length(p.x, 1) + '  ·  Z ' + units.length(p.z, 1)
      return ['left', 'right'].includes(s.side)
        ? 'From top ' + units.distance(p.z)
        : 'From left ' + units.distance(p.x)
    }
    if (current?.kind === 'turn')
      return Math.round(p.a) % 90 === 0 ? 'Aligned with wall' : 'Drag left or right to turn'
    if (current?.kind === 'lift') return 'Screen centre above floor'
    if (expanded) return 'Tap to move ' + units.length(units.nudge(false)) + ' at a time'
    if (locked) return locked
    return mount
      ? 'Drag to slide or lift · Tap for steps'
      : 'Drag either handle · Tap Rotate for 90°'
  }

  function update(s, name, eligible) {
    const p = s.points[s.selected]
    if (!eligible || target !== s.selected || p.hide) {
      if (target) select(null)
      return
    }
    const wall = target === 'tv' && s.wall
    if (mount !== wall) expanded = null
    mount = wall
    const bounds = wall ? limits() : null
    const fixed = wall && bounds.room < 0.0001
    handles.move.disabled = fixed
    if (fixed && expanded === 'move') expanded = null
    el.classList.toggle('mounted', wall)
    $('itemName').textContent = name
    $('itemInspect').textContent = target === 'bookshelf' && books ? 'Books' : 'Inspect'
    handles.turn.hidden = wall
    handles.lift.hidden = !wall
    handles.move.querySelector('span').textContent = wall ? 'Slide' : 'Move'
    const angle = (((Math.round(-p.a) % 360) + 360) % 360) + '°'
    $('turnAngle').textContent = angle
    $('liftValue').textContent = units.length(s.height, 1)
    handles.move.setAttribute('aria-expanded', String(expanded === 'move'))
    handles.lift.setAttribute('aria-expanded', String(expanded === 'lift'))
    handles.move.title = wall
      ? 'Drag along the wall or click for small steps'
      : 'Drag to place or click for small steps'
    steps.hidden = !expanded
    for (const button of steps.children) {
      const vertical = ['up', 'down'].includes(button.dataset.step)
      button.hidden = wall && vertical !== (expanded === 'lift')
      button.disabled =
        wall && vertical && (button.dataset.step === 'up' ? bounds.high : bounds.low)
    }
    let locked = ''
    if (fixed) {
      locked =
        bounds.room < -1e-6
          ? 'Slide locked · needs ' + units.space(-bounds.room) + ' more wall'
          : 'Slide locked · no wall space left'
      handles.move.title = locked
    }
    $('handleTip').textContent = tip(s, p, locked)
    $('handleTip').classList.toggle('locked', fixed && !expanded && !current)
  }

  function place(bounds, width, height, axis) {
    const { left, right, top, bottom } = bounds
    if (!target || (!current && (right < 0 || left > width || bottom < 0 || top > height))) {
      el.hidden = true
      return
    }
    if (axis) {
      const { angle, vertical, sign } = wallDirection(axis)
      el.style.setProperty('--slide-angle', angle + 'deg')
      if (expanded) {
        const { near, far } = limits()
        arrow.left.disabled = (sign > 0 ? near : far) <= 1e-7
        arrow.right.disabled = (sign > 0 ? far : near) <= 1e-7
        arrow.left.setAttribute(
          'aria-label',
          vertical ? 'Slide up along wall' : 'Slide left along wall',
        )
        arrow.right.setAttribute(
          'aria-label',
          vertical ? 'Slide down along wall' : 'Slide right along wall',
        )
        arrow.up.setAttribute('aria-label', 'Raise TV')
        arrow.down.setAttribute('aria-label', 'Lower TV')
      }
    } else if (expanded) {
      for (const button of steps.children)
        button.setAttribute('aria-label', 'Move ' + button.dataset.step)
    }
    el.hidden = false
    const w = el.offsetWidth,
      h = el.offsetHeight
    const x = clamp((left + right) / 2, 9 + w / 2, width - w / 2 - 9)
    const before = top - h - 14
    const after = bottom + 14
    const free = height - h
    const minY = free >= 107 ? 57 : 5
    const maxY = free - (free >= 107 ? 50 : 5)
    if (!side || (!current && (side === 'above' ? before < minY - 10 : after > maxY + 10)))
      side = before >= minY || (after > maxY && top > height - bottom) ? 'above' : 'below'
    const y = clamp(side === 'above' ? before : after, minY, maxY)
    el.style.left = Math.round(x - w / 2) + 'px'
    el.style.top = Math.round(y) + 'px'
    // Connect the card to its actual target even when the viewport clips it.
    return [
      [x, side === 'above' ? y + h : y],
      side === 'above' ? bounds.highAnchor : bounds.lowAnchor,
    ]
  }

  return {
    select,
    cancel,
    update,
    place,
    get active() {
      return !!target
    },
    get visible() {
      return !!target && !el.hidden
    },
  }
}
