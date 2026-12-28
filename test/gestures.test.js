import test from 'node:test'
import assert from 'node:assert/strict'
import { sceneTaps, slideDistance, heightChange, wallDirection } from '../src/gestures.js'

const mouse = {
  pointerId: 1,
  button: 0,
  isPrimary: true,
  pointerType: 'mouse',
  clientX: 300,
  clientY: 200,
}
const touch = { ...mouse, pointerType: 'touch' }
const release = (p) => ({ ...p, type: 'pointerup' })

test('an orbit can return over the bookshelf without selecting it', () => {
  const tap = sceneTaps()
  tap.begin(mouse)
  assert.equal(tap.pending({ ...mouse, clientX: 311 }), false)
  assert.equal(tap.pending(mouse), false)
  assert.equal(tap.finish(release(mouse)), false)
  tap.begin(mouse)
  assert.equal(tap.finish({ ...release(mouse), clientX: 311 }), false)
})

test('one slightly unsteady tap selects once. Secondary, modified and cancelled gestures never select', () => {
  const tap = sceneTaps()
  for (const p of [mouse, touch]) {
    tap.begin(p)
    const shaken = { ...p, clientX: p.clientX + (p === touch ? 7 : 3) }
    assert.equal(tap.pending(shaken), true)
    assert.equal(tap.finish(release(shaken)), true)
    assert.equal(tap.finish(release(shaken)), false)
    for (const extra of [
      { button: 2 },
      { ctrlKey: true },
      { shiftKey: true },
      { altKey: true },
      { metaKey: true },
    ]) {
      tap.begin({ ...p, ...extra })
      assert.equal(tap.finish(release(p)), false)
    }
    tap.begin(p)
    assert.equal(tap.finish({ ...p, type: 'pointercancel' }), false)
    tap.begin(p)
    tap.cancel()
    assert.equal(tap.finish(release(p)), false)
  }
})

test('a pinch invalidates the primary tap and cannot retarget an object', () => {
  const tap = sceneTaps()
  tap.begin(touch)
  const other = { ...touch, pointerId: 5, isPrimary: false }
  tap.begin(other)
  assert.equal(tap.finish(release(other)), false)
  assert.equal(tap.finish(release(touch)), false)
})

test('wall motion follows the rendered direction and rejects motion across its axis', () => {
  assert.equal(slideDistance(60, 12, [80, 0], 80), 0.75)
  assert.equal(slideDistance(60, 12, [-80, 0], 80), -0.75)
  assert.equal(slideDistance(60, 12, [0, 80], 80), 0.15)
  assert.equal(slideDistance(30, 40, [60, 80], 100), 0.5)
  assert.equal(slideDistance(40, -30, [60, 80], 100), 0)
  assert.equal(slideDistance(25, 20, [0, 0], 100), 0.25)
  assert.equal(wallDirection([-60, 80]).sign, -1)
  assert.equal(wallDirection([0, 80]).angle, 90)
  assert.equal(wallDirection([0, 80]).vertical, true)
})

test('height drag uses the projected vertical scale and stays bounded in plan', () => {
  assert.equal(heightChange(-25, 50, 100), 0.5)
  assert.equal(heightChange(25, 50, 100), -0.5)
  assert.equal(heightChange(-25, 0, 100), 0.25)
})
