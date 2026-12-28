import test from 'node:test'
import assert from 'node:assert/strict'
import { foot, inch, joinFeet, splitFeet, units, setUnits, measures } from '../src/units.js'
import { createPlan } from '../src/planner.js'
import { panel } from '../src/geometry.js'

const metric = measures('metric')
const us = measures('imperial')

test('a new visit and unrecognised preferences use metric dimensions', () => {
  assert.equal(units.system, 'metric')
  assert.equal(measures('unrecognised').system, 'metric')
  assert.equal(metric.distance(1.967), '1.97 m')
  assert.equal(metric.length(0.48), '48 cm')
  assert.equal(metric.dimensions(1.445, 0.856), '144.5 × 85.6 cm')
  assert.equal(metric.nudge(true), 0.1)
  assert.equal(us.nudge(true), foot)
  assert.equal(us.nudge(false), inch)
})

test('feet and inches handle carry, small values and negative offsets', () => {
  assert.deepEqual(splitFeet(foot - 0.00001), [1, 0])
  assert.equal(us.distance(2 * foot + 0.01 * inch), '2′ 0″')
  assert.equal(us.distance(0), '0″')
  assert.equal(us.distance(-7.5 * inch), '−7.5″')
  assert.equal(joinFeet(12, 6), 3.81)
  assert.equal(joinFeet(0, 150), 3.81)
  assert.ok(Number.isNaN(joinFeet(-1, 12)))
  for (const metres of [0, 0.09, 0.1, 0.8, 1.365, 2.4, 5.338, 9.8, 12]) {
    assert.ok(Math.abs(joinFeet(...splitFeet(metres, 2)) - metres) <= 0.005001 * inch)
  }
})

test('dimensions, weight and acoustics use the same preference', () => {
  assert.equal(us.length(0.42), '16.5 in')
  assert.equal(us.stature(1.65), '5′ 5″')
  assert.equal(us.area(6 * foot ** 2), '6 ft²')
  assert.equal(us.volume(12 * foot ** 3), '12 ft³')
  assert.equal(us.weight(10), '22 lb')
  assert.equal(us.fromShort(57.5), 1.4605)
  assert.equal(metric.fromShort(146.05), 1.4605)
  assert.equal(us.footprint(0.421, 0.302), '17 × 12 in')
  assert.equal(metric.footprint(0.421, 0.302), '43 × 31 cm')
  assert.equal(us.space(0.1017), '4.1 in')
  assert.equal(metric.space(0.1017), '10.2 cm')
})

test('changing the units preserves the room and the exact same TV', () => {
  const room = { width: 3.81, depth: 4.572, height: 2.4384, openings: [] }
  const plan = createPlan(room)
  const tv = panel(65)
  setUnits('imperial')
  try {
    assert.deepEqual(panel(65), tv)
    assert.deepEqual(createPlan({ ...room, width: joinFeet(12, 6) }), plan)
    assert.equal(units.roomSize(plan.width, plan.depth), '12′ 6″ × 15′ 0″')
    assert.throws(() => createPlan({ ...room, width: 2 }), /ft/)
    for (const [lo, hi] of [
      [2.4, 12],
      [2, 5],
    ]) {
      const [low, high] = units
        .roomRange(lo, hi)
        .split('–')
        .map((v) => {
          const [, feet, inches] = v.match(/^(\d+) ft ([\d.]+) in$/)
          return joinFeet(+feet, +inches)
        })
      assert.ok(low >= lo && low - lo < inch / 100)
      assert.ok(high <= hi && hi - high < inch / 100)
    }
  } finally {
    setUnits('metric')
  }
  assert.deepEqual(createPlan(room), plan)
  assert.equal(units.roomSize(plan.width, plan.depth), '3.81 × 4.57 m')
})
