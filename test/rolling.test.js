import test from 'node:test'
import assert from 'node:assert/strict'
import { byModel, resizeTV } from '../src/models.js'
import {
  cartSpec,
  cartHeight,
  cartWarning,
  supportCode,
  heightKey,
  cartLink,
  switchFloor,
  centreFor,
  travel,
  roll,
} from '../src/rolling.js'
import { groupLayout, analyse } from '../src/sightlines.js'
import { hostLayout } from '../src/gatherings.js'
import { span, intersects, screenFrame } from '../src/study.mjs'
import room from '../src/showcase.json' with { type: 'json' }
const { dims } = room,
  { W, D } = dims
const near = (x, y) => assert.ok(Math.abs(x - y) < 1e-7, x + ' vs ' + y)
function sample(name) {
  const points = Object.fromEntries(room.pieces.map((p) => [p.id, { ...p }]))
  points.tv = { y: 0, w: 1.8, d: 0.42, h: 1.52 }
  Object.assign(points.emerald, { cushion: 0.42, places: 3 })
  Object.assign(points.coral, { cushion: 0.48, places: 2 })
  const s = hostLayout({ points, people: [], freeEye: 1.06, north: 90 }, name, dims)
  s.centre = centreFor(s, byModel(s.model))
  return s
}
function apply(s, query) {
  const p = byModel(s.model)
  const result = cartLink(s, new URLSearchParams(query), p, W, D)
  s.centre = centreFor(s, p)
  return result
}
test('Console, rolling stand and wall use independent height settings', () => {
  const s = sample('pair'),
    p = byModel(s.model)
  near(centreFor(s, p), 1.107)
  assert.equal(supportCode(s), '0')
  assert.equal(heightKey(s), 'base')
  assert.equal(apply(s, 'support=cart&centre=121'), true)
  assert.equal(heightKey(s), 'cartHeight')
  assert.equal(supportCode(s), '2')
  near(s.centre, 1.21)
  near(s.points.tv.x, 0.289)
  near(s.points.tv.w, p.w)
  near(s.points.tv.d, cartSpec.depth)
  resizeTV(s, 55)
  near(centreFor(s, byModel(s.model)), 1.21)
  switchFloor(s, false, p, W, D)
  near(s.points.tv.x, 0.21)
  near(s.points.tv.w, 1.8)
  near(centreFor(s, p), 1.107)
  s.wall = true
  s.height = 1.4
  assert.equal(apply(s, 'support=cart'), false)
  assert.equal(heightKey(s), 'height')
  assert.equal(supportCode(s), '1')
  near(s.centre, 1.4)
})
test('The same 30 cm roll changes the nearest cushion and sofa by different amounts', () => {
  for (const [name, row, before, after, azBefore, azAfter] of [
    ['pair', 1, '33.4', '37.8', '33.4', '37.8'],
    ['ten', 7, '39.4', '45.3', '39.8', '46.1'],
  ]) {
    const s = sample(name),
      p = byModel(s.model)
    assert.equal(analyse(s, p).rows[row].m.fov.toFixed(1), before)
    assert.equal(analyse(s, p).rows[row].m.azimuthFov.toFixed(1), azBefore)
    const initial = screenFrame(s).origin
    assert.ok(apply(s, 'support=cart&advance=30'))
    near(screenFrame(s).origin[0] - initial[0], 0.3)
    near(s.centre, 1.16)
    assert.equal(analyse(s, p).rows[row].m.fov.toFixed(1), after)
    assert.equal(analyse(s, p).rows[row].m.azimuthFov.toFixed(1), azAfter)
    near(roll(s.points.tv, -0.1, W, D, s.points), -0.1)
    near(roll(s.points.tv, 0.1, W, D, s.points), 0.1)
    near(roll(s.points.tv, -0.5, W, D, s.points), -0.221)
    near(s.points.tv.x, 0.289)
  }
})
test('Roll steps stop at angled furniture and at walls without lateral drift', () => {
  const t = { x: 1, z: 2, a: 90, w: 1.44, d: 0.578 }
  const chair = { x: 2.4, z: 2.08, a: 30, d: 0.8, w: 0.8, h: 1 }
  const points = { tv: t, chair }
  const limit = 2.4 - 1 - span(chair, [1, 0]) - t.d / 2
  near(travel(t, 5, 5, points)[1], limit)
  near(roll(t, 3, 5, 5, points), limit)
  near(roll(t, 1, 5, 5, points), 0)
  assert.ok(!intersects(t, chair, 1e-6))
  near(t.z, 2)
  near(roll(t, -0.1, 5, 5, points), -0.1)
  chair.hide = true
  assert.ok(roll(t, 8, 5, 5, points) > 2)
  near(t.x, 5 - t.d / 2)
  const angled = { ...t, a: 43, x: 2, z: 1.75 }
  const moved = roll(angled, 10, 6, 3)
  near(angled.z, 3 - span(angled, [0, 1]))
  near(angled.x, 2 + Math.sin((43 * Math.PI) / 180) * moved)
})
test('Untrusted links and presets respect support bounds', () => {
  const s = sample('ten')
  assert.equal(apply(s, 'support=other&advance=300'), false)
  assert.equal(apply(s, 'support=cart&advance=-42&centre=200'), true)
  near(s.points.tv.x, 0.289)
  near(s.centre, 1.16)
  near(cartHeight(0), 1.1)
  near(cartHeight(2), 1.3)
  near(cartHeight(Infinity), 1.16)
  assert.ok(cartWarning(42))
  assert.equal(cartWarning(65), '')
  assert.ok(cartWarning(98))
  groupLayout(s, 8, 'audience')
  assert.equal(s.cart, false)
})
