import { cartSpec } from './rolling.js'
import { MathUtils, Vector3 } from 'three'

// In YXZ order, yaw alone gives a level walking direction even at a steep pitch.
export function walkDelta(camera, forward, right, up, seconds) {
  const yaw = camera.rotation.y
  const c = Math.cos(yaw),
    s = Math.sin(yaw)
  return new Vector3(c * right - s * forward, up, -s * right - c * forward)
    .normalize()
    .multiplyScalar(1.4 * seconds)
}

export function turnHead(camera, dx, dy, height) {
  const rate = (MathUtils.degToRad(camera.fov) * 1.6) / Math.max(240, height)
  camera.rotation.y -= dx * rate
  camera.rotation.x = MathUtils.clamp(camera.rotation.x - dy * rate, -1.545, 1.545)
}

// Keep a small, eye-sized clearance. A low table can pass below the eye,
// and a wall-mounted screen needn't block the space underneath it.
export function walkObstacles(state, panel, showTV = true) {
  const boxes = []
  function add(p, w = p.w, h = p.h, d = p.d, y = p.y) {
    const a = MathUtils.degToRad(p.a)
    boxes.push({
      x: p.x,
      y: y + h / 2,
      z: p.z,
      c: Math.cos(a),
      s: Math.sin(a),
      u: w / 2 + 0.055,
      v: h / 2 + 0.055,
      t: d / 2 + 0.055,
    })
  }
  for (const [id, p] of Object.entries(state.points)) {
    if (p.hide || p.h < 0.04) continue
    if (id !== 'tv') add(p)
    else if (showTV) {
      if (state.cart) add(p, cartSpec.width, state.centre, cartSpec.depth, 0)
      else if (!state.wall) add(p, state.cabinet, state.base, 0.42, 0)
      if (state.wall && state.tvTilt) add(p, panel.w, p.h - p.y, p.d, p.y)
      else add(p, panel.w, panel.h, 0.09, state.centre - panel.h / 2)
    }
  }
  return boxes
}

export function walkStep(eye, delta, { W, D, H }, boxes) {
  // Subdivide boosted frames so the camera can't tunnel through a thin panel.
  const count = Math.ceil(delta.length() / 0.035)
  const next = new Vector3()
  for (let i = 0; i < count; i++) {
    next.copy(eye).addScaledVector(delta, 1 / count)
    for (const b of boxes) {
      const y = next.y - b.y
      if (Math.abs(y) >= b.v) continue
      const x = next.x - b.x,
        z = next.z - b.z
      const u = b.c * x - b.s * z,
        t = b.s * x + b.c * z
      if (Math.abs(u) >= b.u || Math.abs(t) >= b.t) continue
      // Remove only the component into the surface. Starting inside a loose
      // furniture bound (e.g. a high-backed seat) must still allow an exit.
      const dx = eye.x - b.x,
        dz = eye.z - b.z
      const oldU = b.c * dx - b.s * dz,
        oldT = b.s * dx + b.c * dz
      if (Math.abs(eye.y - b.y) >= b.v - 1e-8) next.y = b.y + Math.sign(y) * b.v
      else if (Math.abs(oldU) >= b.u - 1e-8) {
        const shift = Math.sign(u) * b.u - u
        next.x += b.c * shift
        next.z -= b.s * shift
      } else if (Math.abs(oldT) >= b.t - 1e-8) {
        const shift = Math.sign(t) * b.t - t
        next.x += b.s * shift
        next.z += b.c * shift
      }
    }
    eye.set(
      MathUtils.clamp(next.x, 0.085, W - 0.085),
      MathUtils.clamp(next.y, 0.075, H - 0.08),
      MathUtils.clamp(next.z, 0.085, D - 0.085),
    )
  }
}

export function bindMovement(currentCamera, move, pad) {
  return bindCameraKeys(
    currentCamera,
    ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE'],
    (camera, axis, seconds) =>
      move(
        walkDelta(
          camera,
          axis('KeyW', 'KeyS'),
          axis('KeyD', 'KeyA'),
          axis('KeyE', 'KeyQ'),
          seconds,
        ),
      ),
    undefined,
    pad,
  )
}

// Stop movement while typing, using a dialog or switching away.
export function bindCameraKeys(currentCamera, codes, move, signal, pad) {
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
  function press(e, code) {
    if (!keys.has(code) || e.defaultPrevented || editing(e.target) || blocked()) return
    if (e.repeat || held.has(code)) return
    // Only a fresh press can enter the room. Frame checks must never switch views.
    const camera = currentCamera(true)
    if (!camera) return
    e.preventDefault()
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
  }
  function release(code) {
    if (!held.has(code)) return
    if (currentCamera() === runningCamera && !blocked()) advance(performance.now())
    held.delete(code)
    if (!held.size) stop()
  }
  for (const button of pad?.querySelectorAll('[data-move]') || []) {
    const code = button.dataset.move
    button.onpointerdown = (e) => {
      if (e.button !== 0) return
      button.focus({ preventScroll: true })
      button.setPointerCapture(e.pointerId)
      press(e, code)
    }
    button.onlostpointercapture = button.onpointerup = button.onpointercancel = () => release(code)
    button.onclick = (e) => {
      if (e.detail === 0) {
        press(e, code)
        release(code)
      }
    }
  }
  window.addEventListener(
    'keydown',
    (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.isComposing || e.key === 'Escape') return stop()
      if (e.key === 'Shift') {
        fast = true
        return
      }
      press(e, key(e))
    },
    { signal },
  )
  window.addEventListener(
    'keyup',
    (e) => {
      if (e.key === 'Shift') fast = false
      release(key(e))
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
