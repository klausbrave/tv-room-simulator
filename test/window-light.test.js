import test from 'node:test'
import assert from 'node:assert/strict'
import { Scene, DirectionalLight, HemisphereLight, Raycaster, Vector3 } from 'three'
import {
  cameraBearing,
  wallBearing,
  coveringsFor,
  daylightOpenings,
  openingLength,
} from '../src/window-light.js'
import { openingAt, lighting } from '../src/daylight.js'
import { solarDay, solarLight } from '../src/solar.js'
import { sunRoom } from '../src/sun-room.js'
import { scanDay } from '../src/sun-scan.js'
import room from '../src/showcase.json' with { type: 'json' }

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, a + ' ≠ ' + b)
const dims = {
  W: 5,
  D: 4,
  H: 2.6,
  openings: [{ type: 'window', side: 'back', near: 1, far: 4, bottom: 0.5, top: 2.1 }],
}
const setting = (kind, open) => daylightOpenings(dims, coveringsFor(dims, [{ kind, open }]))
const ray = (l, x, y) => openingAt({ ...dims, openings: l.panes }, x, y, 2, 0, 0, -1)
const place = { lat: -36.85, lon: 174.76, zone: 'Pacific/Auckland' }

test('The heat pump and side deck wall face north. Walking and plan headings agree with solar noon', () => {
  const north = 90
  const { openings } = room.dims
  assert.deepEqual(
    openings.slice(0, 4).map((o) => wallBearing(o.side, north)),
    [270, 0, 0, 90],
  )
  assert.equal(cameraBearing({ x: 1, z: 0 }, north), 0)
  assert.equal(cameraBearing({ x: 0, z: 0 }, north, true), 270)
  assert.equal(cameraBearing({ x: -1, z: 0 }, north), 180)
  assert.equal(cameraBearing({ x: 1, z: -1 }, 45), 0)
  for (const date of ['2026-06-21', '2026-12-28']) {
    const day = solarDay(date, place)
    const light = solarLight(day, day.peak, north)
    assert.ok(Math.abs(light.az - 90) < 0.1)
    assert.ok(Math.min(light.bearing, 360 - light.bearing) < 0.1)
  }
})

test('Roller hems clear the sill, closing blocks even grazing rays and the centre frame casts a shadow', () => {
  const half = setting('roller', 50)
  near(half.panes[0].top, 1.3)
  near(half.openArea, 0.5)
  assert.equal(openingLength(dims.openings[0], half.coverings[0]), 80)
  assert.equal(ray(half, 1.8, 1.29), 0)
  assert.equal(ray(half, 1.8, 1.31), -1)
  assert.equal(ray(half, 2.5, 1), -1)
  assert.equal(ray(half, 1.01, 1), -1)
  assert.equal(ray(setting('roller', 0), 1.8, 0.5), -1)
  near(setting('roller', 100).openArea, 1)
})
test('Left, right and centre split curtains keep the correct side of the opening clear', () => {
  const left = setting('left', 40),
    right = setting('right', 40),
    pair = setting('pair', 40)
  for (const [x, expected] of [
    [1.3, [-1, 0, -1]],
    [2.3, [-1, -1, 0]],
    [3.4, [0, -1, -1]],
  ])
    assert.deepEqual(
      [left, right, pair].map((l) => ray(l, x, 1.9)),
      expected,
    )
  near(pair.panes[0].far - pair.panes[0].near, 1.208)
  near(pair.openArea, 0.4)
  assert.equal(openingLength(dims.openings[0], pair.coverings[0]), 120)
  for (const kind of ['left', 'right', 'pair']) {
    assert.equal(setting(kind, 0).openArea, 0)
    assert.equal(setting(kind, 100).openArea, 1)
  }
})
test('Covering settings are bounded and indexed through unglazed walls, without modifying room dimensions', () => {
  const d = structuredClone(room.dims),
    original = structuredClone(d)
  const c = coveringsFor(
    d,
    [{ kind: 'invalid', open: -1 }, { open: 110 }, { kind: 'pair', open: 35.6 }],
    true,
  )
  assert.deepEqual(c.slice(0, 5), [
    { kind: 'roller', open: 0 },
    { kind: 'roller', open: 100 },
    { kind: 'pair', open: 36 },
    { kind: 'right', open: 100 },
    null,
  ])
  const light = daylightOpenings(d, c)
  assert.deepEqual(light.closed, [0])
  assert.deepEqual(d, original)
  assert.equal(daylightOpenings({ openings: [] }, []).openArea, 0)
})
test('An opening constrains direct screen sun, reflection paths and the full-day peak scan together', () => {
  const s = { centre: 1.22, north: 0, points: { tv: { a: 180 } } }
  const panel = { active: 1.6 }
  const m = { target: [2.5, 3.8], perp: 2, shift: 0, eye: [2.5, 1.8] }
  const analysis = { focus: { m }, rows: [{ m, eye: 1.18, block: { mask: [] } }] }
  const day = solarDay('2026-06-21', place)
  const result = (c) => lighting(s, panel, dims, analysis, { mode: 'sun', az: 0, alt: 1, ...c })
  const full = result(setting('roller', 100)),
    half = result(setting('roller', 50)),
    shut = result(setting('roller', 0))
  for (const values of [
    [full.sun.length, half.sun.length, shut.sun.length],
    [full.rows[0].window.length, half.rows[0].window.length, shut.rows[0].window.length],
  ]) {
    assert.ok(values[0] > values[1] && values[1] > 0)
    assert.equal(values[2], 0)
  }
  // Move the TV within reach of midwinter sun from this north-facing window.
  m.target = [2.5, 0.8]
  const peak = (c) => scanDay(day, s, panel, dims, analysis, c.closed, c.panes)
  assert.ok(peak(setting('roller', 100)).count > 0)
  assert.equal(peak(setting('roller', 5)).count, 0)
})

test('Dragging the cloth keeps its world plane, including when the cutaway wall hides the fabric', () => {
  const scene = new Scene(),
    sun = new DirectionalLight(),
    fill = new HemisphereLight()
  const draw = sunRoom({ scene, sun, fill, objects: {}, dims })
  const state = { points: { tv: { a: 0 } } }
  const drawAt = (kind, cut = false) => {
    const light = { mode: 'sun', alt: 28, az: 0, ...setting(kind, 50) }
    draw(state, {}, { back: cut }, '3d', { light, eye: [0, 1, 2] })
    scene.updateMatrixWorld(true)
    return light
  }
  const at = (x, y) => new Raycaster(new Vector3(x, y, 3), new Vector3(0, 0, -1))
  const roller = draw.grab(at(2, 1.55), drawAt('roller'))
  assert.equal(roller.at(at(2, 1.95).ray), 75)
  assert.equal(roller.at(at(2, -1).ray), 0)
  const left = draw.grab(at(1.5, 1.35), drawAt('left'))
  assert.equal(left.at(at(2.25, 1.35).ray), 25)
  const before = fill.intensity
  assert.equal(draw.grab(at(1.5, 1.35), drawAt('left', true)), undefined)
  assert.equal(fill.intensity, before)
  let count = 0
  scene.traverseVisible((m) => {
    if (m.castShadow && m.material?.colorWrite === false && m.scale.x > 1.49) count++
  })
  assert.equal(count, 1)
})
