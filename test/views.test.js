import test from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera } from 'three'
import { panel, sizes } from '../src/geometry.js'
import { sight, rad, intersects, span } from '../src/study.mjs'
import {
  groupExamples,
  groupLayout,
  analyse,
  rate,
  idealHeight,
  imageRadius,
  audienceSize,
  suggest,
} from '../src/sightlines.js'
import { chairPlaces, seatIds, setEye, restoreSeating, useSeat } from '../src/seats.js'
import { pointerNDC, startLook, dragLook, viewRay } from '../src/pointer.mjs'
import room from '../src/showcase.json' with { type: 'json' }
const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, a + ' ≠ ' + b)
const orig = ['emerald', 'coral']
function sample(name = 'audience', count = 8) {
  const points = {
    tv: { d: 0.42, y: 0, h: 1.55 },
    ...Object.fromEntries(room.pieces.map((p) => [p.id, { ...p }])),
  }
  const s = groupLayout({ points, freeEye: 1.06 }, count, name),
    spec = panel(s.size)
  points.tv.w = Math.max(spec.w, s.cabinet)
  s.centre = s.base + spec.lift + spec.h / 2
  return s
}
test('Ten real screen references give consistent height and distance targets at different angles', () => {
  for (const size of sizes) {
    const spec = panel(size)
    assert.match(spec.link, /^https:\/\/www\.samsung\.com\/nz\//)
    near(spec.h + spec.lift, spec.withStand)
    assert.ok(spec.weight > 0 && spec.footWidth <= spec.w && spec.footDepth <= 0.42)
    const h = idealHeight([1.29, 1.14, 1.22, 1.19], spec)
    near(h.centre, 1.205)
    near(h.stand + spec.lift, h.edge)
    near(h.stand + spec.withStand - spec.h / 2, h.centre)
    for (const degrees of [30, 35, 40])
      for (const angle of [-35, -22, 0, 17, 35]) {
        const d = imageRadius(spec, degrees, angle)
        const seat = { x: d * Math.sin(angle * rad), z: d * Math.cos(angle * rad) - 0.09, a: 180 }
        const m = sight(
          { offset: 0, eye: 1.19, centre: 1.19 },
          seat,
          { x: 0, z: -0.02, a: 0 },
          spec,
        )
        near(m.flat, d)
        near(m.off, Math.abs(angle))
        near(m.fov, degrees)
      }
  }
})
test('All sample plans have three sofas, two chairs and nine non-overlapping places for eight people', () => {
  const { W, D } = room.dims
  for (const name of Object.keys(groupExamples)) {
    const s = sample(name),
      ids = seatIds(s, orig)
    assert.deepEqual(
      ids.map((id) => chairPlaces(s.points[id]).length),
      [3, 2, 2, 1, 1],
    )
    const solid = Object.values(s.points).filter((p) => !p.hide && p.h > 0.06)
    for (const [i, p] of solid.entries()) {
      assert.ok(Math.min(p.x, W - p.x) + 0.0001 >= span(p, [1, 0]))
      assert.ok(Math.min(p.z, D - p.z) + 0.0001 >= span(p, [0, 1]))
      for (const q of solid.slice(i + 1)) assert.equal(intersects(p, q, 0), false)
    }
    const spec = panel(s.size),
      a = analyse(s, spec)
    assert.equal(a.good, { audience: 3, staggered: 4, arc: 5, clear: 5 }[name])
    assert.equal(a.rows.length, 8)
    assert.ok(a.rows.every((r) => !r.block.centre && r.block.total === 153))
    assert.deepEqual(
      a.rows.filter((r) => r.block.covered).map((r) => r.number),
      { audience: [], staggered: [4, 5], arc: [8], clear: [] }[name],
    )
    if (name === 'clear') {
      assert.equal(a.rows[7].sofa, 'added_1')
      assert.equal(a.rows[7].person.height, 162)
      assert.equal(a.rows[7].reason, 'Side angle')
      assert.ok(a.rows.every((r) => r.grade < 2))
    }
    if (name === 'arc') assert.equal(a.rows[7].block.blocker, 'Seat 6')
    near(a.heights.centre, 1.135)
    assert.ok(Math.abs(s.centre - a.heights.centre) < 0.065)
    if (name === 'audience') {
      near(a.near, 1.977, 0.005)
      near(a.far, 2.685, 0.005)
      near(a.focus.m.dist, 2.49, 0.01)
      near(a.heights.stand, 0.65415)
    }
    audienceSize(s, ids, 9)
    assert.equal(new Set(s.people.map((v) => v.sofa + '/' + v.seat)).size, 9)
    assert.equal(analyse(s, spec).rows.length, 9)
    const target = {
      points: {
        tv: { ...s.points.tv },
        emerald: { ...s.points.emerald },
        coral: { ...s.points.coral },
      },
      people: [],
    }
    delete target.points.coral.places
    restoreSeating(target, s, orig, W, D)
    assert.equal(target.people.length, 9)
    assert.deepEqual(chairPlaces(target.points.coral), [1, -1])
    audienceSize(s, ids, 8)
    assert.equal(analyse(s, spec).good, a.good)
  }
})
test('A moving TV, eye measurement and display size change the actual rays and ratings', () => {
  const s = sample(),
    spec = panel(65),
    a = analyse(s, spec)
  useSeat(s, 'emerald', 1)
  setEye(s, 1.42)
  const changed = analyse(s, spec)
  near(changed.focus.eye, 1.42)
  assert.notEqual(changed.heights.centre, a.heights.centre)
  assert.ok(changed.focus.m.tilt < 0)
  s.points.tv.x += 0.72
  const b = analyse(s, spec)
  assert.ok(b.rows.every((r, i) => Math.abs(r.m.fov - changed.rows[i].m.fov) > 0.001))
  assert.ok(analyse(s, panel(77)).focus.m.fov > b.focus.m.fov)
  s.points.tv.a = 180
  assert.ok(analyse(s, spec).rows.every((r) => r.reason === 'Behind TV' && r.grade === 2))
})
test('Distance, side angle, turn, tilt, and blocked rays have distinct warnings', () => {
  const m = { off: 0, turn: 0, tilt: 0, fov: 35 }
  assert.equal(rate(m).grade, 0)
  for (const [edit, reason] of [
    [{ off: 43 }, 'Side angle'],
    [{ turn: 36 }, 'Turn seat'],
    [{ fov: 44 }, 'Too close'],
    [{ fov: 20 }, 'Too far'],
    [{ tilt: -18 }, 'TV too low'],
    [{ tilt: 17 }, 'TV too high'],
  ])
    assert.equal(rate({ ...m, ...edit }).reason, reason)
  const s = sample()
  s.points.obstacle = { x: 2.45, z: 1.565, h: 1.4, y: 0, d: 0.08, w: 0.18, a: 0 }
  let r = analyse(s, panel(65)).focus
  assert.equal(r.reason, 'Blocked')
  assert.equal(r.block.blocker, 'obstacle')
  assert.equal(r.grade, 2)
  s.points.obstacle.x = 2.45 + 0.337
  r = analyse(s, panel(65)).focus
  assert.equal(r.reason, 'Partial view')
  assert.equal(r.block.centre, false)
  assert.equal(r.grade, 1)
  delete s.points.obstacle
  Object.assign(s.points.added_2, { x: 2.45, z: 1.565, a: 180 })
  r = analyse(s, panel(65)).focus
  assert.equal(r.block.blocker, 'Seat 7')
  assert.equal(r.block.centre, true)
})
test('Position suggestions improve a misplaced sofa without moving anyone until accepted', () => {
  const s = sample(),
    spec = panel(65)
  s.points.emerald.z = 3.5
  const before = JSON.stringify(s),
    next = suggest(s, spec, 'emerald', room.dims.W, room.dims.D)
  assert.equal(JSON.stringify(s), before)
  assert.ok(next)
  assert.ok(next.good > analyse(s, spec).good)
  s.points.emerald = next.p
  assert.equal(analyse(s, spec).good, next.good)
})
test('Grabbing an off-centre point on a scaled canvas keeps its world direction under the pointer', () => {
  const rect = { left: 147.4, top: 209.33, width: 818.3, height: 487.4 }
  const p = (x, y) =>
    pointerNDC({ clientX: rect.left + x * rect.width, clientY: rect.top + y * rect.height }, rect)
  near(p(0.5, 0.5).x, 0)
  near(p(0.5, 0.5).y, 0)
  for (const fov of [41, 61, 84])
    for (const yaw of [-3.11, 1.5, 3.09]) {
      const camera = new PerspectiveCamera(fov, rect.width / rect.height, 0.045, 42)
      camera.zoom = 1.18
      camera.rotation.set(0.18, yaw, 0, 'YXZ')
      const grab = startLook(p(0.62, 0.45), camera, 0.11, -0.04)
      for (const point of [p(0.37, 0.55), p(0.74, 0.31), p(0.5, 0.5)]) {
        const look = dragLook(point, camera, grab)
        camera.rotation.set(0.22 + look.pitch, yaw - 0.11 + look.yaw, 0, 'YXZ')
        near(
          viewRay(point, camera).applyQuaternion(camera.quaternion).distanceTo(grab.direction),
          0,
        )
      }
    }
})
