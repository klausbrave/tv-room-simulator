// Pick on a clean release only. Record the whole path, not just where it
// ended, so an orbit that comes back to its starting point is never a tap.
export function sceneTaps() {
  let start = null
  function cancel() {
    start = null
  }
  function begin(e) {
    if (
      start ||
      e.isPrimary === false ||
      e.button !== 0 ||
      e.shiftKey ||
      e.altKey ||
      e.metaKey ||
      e.ctrlKey
    ) {
      cancel()
      return
    }
    start = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      radius: e.pointerType === 'touch' ? 9 : 5,
    }
  }
  function pending(e) {
    if (!start) return false
    if (
      start.id !== e.pointerId ||
      Math.hypot(e.clientX - start.x, e.clientY - start.y) >= start.radius
    )
      cancel()
    return !!start
  }
  function finish(e) {
    const tap = pending(e) && e.type === 'pointerup' && e.button === 0
    cancel()
    return tap
  }
  return { begin, pending, finish, cancel }
}

export function wallDirection([x, y]) {
  // Make a near-vertical track read downwards in a floor plan.
  const vertical = Math.abs(x) < Math.abs(y) * 0.1
  const sign = Math.sign(vertical ? y : x) || 1
  const angle = (Math.atan2(y * sign, x * sign) * 180) / Math.PI
  return { vertical, angle, sign }
}

// Sliding a wall-mounted screen follows the wall as it appears in the
// viewport. Project onto that axis, guarding against a nearly end-on view.
export function slideDistance(dx, dy, axis, scale) {
  const [x, y] = axis
  const length = Math.hypot(x, y)
  if (length < scale * 0.2) return dx / scale
  return (dx * x + dy * y) / (length * length)
}

// Orthographic metres per screen pixel for raising the screen. In a plan
// the vertical world axis collapses, so the scale comes from the floor grid.
export function heightChange(dy, projected, scale) {
  return -dy / (projected >= scale * 0.45 ? projected : scale)
}
