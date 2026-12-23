import { Vector3 } from 'three'

// One keyboard controller per viewer. The caller returns null outside navigable 3D views.
export function bindMovement(currentCamera, controls, redraw) {
  const right = new Vector3(),
    forward = new Vector3(),
    step = new Vector3()
  return bindCameraKeys(
    currentCamera,
    ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE'],
    (camera, axis, seconds) => {
      // Project onto the floor using the right vector, even when looking straight down.
      right.set(1, 0, 0).applyQuaternion(camera.quaternion)
      right.y = 0
      right.normalize()
      forward.set(right.z, 0, -right.x)
      step
        .copy(forward)
        .multiplyScalar(axis('KeyW', 'KeyS'))
        .addScaledVector(right, axis('KeyD', 'KeyA'))
      step.y = axis('KeyE', 'KeyQ')
      if (!step.lengthSq()) return
      const speed = camera.isOrthographicCamera
        ? ((camera.top - camera.bottom) * 0.34) / camera.zoom
        : 1.45
      step.normalize().multiplyScalar(speed * seconds)
      camera.position.add(step)
      // Keep the orbit pivot with the camera so the next mouse drag retains the new framing.
      if (camera === controls.object) controls.target.add(step)
      camera.updateMatrixWorld()
      redraw(camera, step)
    },
  )
}

// Stop movement while typing, using a dialog or switching away.
export function bindCameraKeys(currentCamera, codes, move, signal) {
  const held = new Set(),
    keys = new Set(codes)
  let frame = 0,
    previous = 0,
    fast = false,
    runningCamera = null
  const editing = (el) =>
    el?.isContentEditable || el?.matches?.('input, textarea, select, [role="textbox"]')
  const blocked = () =>
    document.hidden ||
    editing(document.activeElement) ||
    document.querySelector('dialog[open],[role="dialog"][aria-modal="true"]')
  const key = (e) => e.code || 'Key' + e.key.toUpperCase()
  const axis = (a, b) => Number(held.has(a)) - Number(held.has(b))
  function stop() {
    held.clear()
    if (frame) cancelAnimationFrame(frame)
    frame = 0
    fast = false
    runningCamera = null
  }
  function advance(now) {
    const camera = runningCamera
    const dt = Math.min(0.08, Math.max(0, (now - previous) / 1000))
    previous = now
    if (camera && dt) move(camera, axis, dt * (fast ? 2.5 : 1))
  }
  function tick() {
    frame = 0
    if (blocked() || currentCamera() !== runningCamera) return stop()
    advance(performance.now())
    frame = requestAnimationFrame(tick)
  }
  window.addEventListener(
    'keydown',
    (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.isComposing || e.key === 'Escape') return stop()
      if (e.key === 'Shift') {
        fast = true
        return
      }
      const code = key(e)
      if (!keys.has(code) || e.defaultPrevented || editing(e.target) || blocked()) return
      const camera = currentCamera()
      if (!camera) return
      e.preventDefault()
      if (e.repeat || held.has(code)) return
      if (camera !== runningCamera) stop()
      const now = performance.now()
      if (held.size) advance(now)
      else {
        runningCamera = camera
        previous = now - 1000 / 60
      }
      fast = e.shiftKey
      held.add(code)
      if (!frame) tick()
    },
    { signal },
  )
  window.addEventListener(
    'keyup',
    (e) => {
      if (e.key === 'Shift') fast = false
      const code = key(e)
      if (!held.has(code)) return
      if (currentCamera() === runningCamera && !blocked()) advance(performance.now())
      held.delete(code)
      if (!held.size) stop()
    },
    { signal },
  )
  window.addEventListener('blur', stop, { signal })
  window.addEventListener('pagehide', stop, { signal })
  document.addEventListener('visibilitychange', stop, { signal })
  document.addEventListener(
    'focusin',
    (e) => {
      if (editing(e.target) || e.target.closest?.('dialog')) stop()
    },
    { signal },
  )
  signal?.addEventListener('abort', stop, { once: true })
  return stop
}
