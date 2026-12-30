import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import room from '../src/showcase.json' with { type: 'json' }
import { doorPlan, isOpen, kitchenPair, planLeaf, readDoors, toggleDoor } from '../src/door-pair.js'
import { installKitchenDoors } from '../src/kitchen-doors.js'
import { kitchenView } from '../src/door-glass.js'
import { blockedDoors } from '../src/layout-options.js'
import { glazed } from '../src/window-light.js'

const { dims } = room
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-7, a + ' should be ' + b)
const pair = kitchenPair(dims)

test('older layouts start with both doors closed, and either leaf can be toggled independently', () => {
  for (const value of [null, undefined, true, 'open', '0', ['both']])
    assert.equal(readDoors(value), 'closed')
  for (const [a, b] of [
    ['left', 'right'],
    ['right', 'left'],
  ]) {
    let state = 'closed'
    for (const [tap, expect] of [
      [a, a],
      [b, 'both'],
      [a, b],
      [b, 'closed'],
      [a, a],
      [a, 'closed'],
    ]) {
      state = toggleDoor(state, tap)
      assert.equal(readDoors(state), expect)
      assert.equal(isOpen(state, a), expect === a || expect === 'both')
      assert.equal(isOpen(state, b), expect === b || expect === 'both')
    }
  }
})

test('the pair fits only the interior kitchen opening and leaves an approach for people', () => {
  const op = dims.openings.find((o) => o.key === 'kitchen')
  assert.equal(glazed(op), false)
  near(pair.centre, dims.W - (op.near + op.far) / 2)
  const [left, right] = pair.leaves
  near(left.x, dims.W - op.near - 0.028)
  near(right.x, dims.W - op.far + 0.028)
  near(left.tip(0)[0] - right.tip(0)[0], 0.004)
  assert.ok(pair.height < op.top)
  const point = { x: pair.centre, z: dims.D - 0.25, a: 0, w: 0.33, d: 0.24 }
  assert.equal(blockedDoors(point, dims), true)
  const custom = { ...dims, openings: [{ ...op, key: 'other' }] }
  assert.equal(kitchenPair(custom), null)
  assert.equal(installKitchenDoors({}, new T.Group(), custom), null)
  assert.equal(kitchenPair({ ...dims, openings: [{ ...op, type: 'deck' }] }), null)
})

test('both swing arcs stay on the kitchen side and match the tap targets at every angle', () => {
  for (const leaf of pair.leaves) {
    let previousZ = pair.wall
    for (let step = 0; step <= 20; step++) {
      const [x, z] = leaf.tip(step / 20)
      assert.ok(z >= previousZ)
      near(Math.hypot(x - leaf.x, z - leaf.z), pair.width)
      assert.equal(planLeaf(pair, x, z), leaf.key)
      previousZ = z
    }
    near(previousZ, pair.wall + pair.reach)
    near(leaf.tip(1)[0], leaf.x)
    assert.equal(planLeaf(pair, leaf.x, pair.wall - 0.01), undefined)
  }
  assert.equal(planLeaf(pair, pair.centre, pair.wall + pair.reach + 0.1), undefined)
  for (const amount of [
    { left: 0, right: 1 },
    { left: 1, right: 0.45 },
  ]) {
    const svg = doorPlan(pair, amount, ([x, z]) => [x * 150, z * 150])
    assert.doesNotMatch(svg, /NaN|undefined/)
    assert.equal(svg.match(/data-door=/g).length, 2)
    assert.equal(svg.match(/stroke-dasharray/g).length, 2)
    for (const leaf of pair.leaves) {
      const [x, z] = leaf.tip(amount[leaf.key])
      assert.ok(svg.includes('x2="' + x * 150 + '" y2="' + z * 150 + '"'))
    }
  }
})

test('the four panes are real openings, and the model swings to exactly the lines on the plan', () => {
  const objects = {}
  const model = new T.Group()
  const doors = installKitchenDoors(objects, model, dims)
  assert.equal(objects['wall-pair'], doors.group)
  const panes = []
  model.traverse((o) => {
    if (o.material?.name === 'Rippled privacy glass') panes.push(o)
  })
  assert.equal(panes.length, 4)
  assert.equal(doors.update('closed', 0), false)
  model.updateMatrixWorld(true)
  const rays = panes.map((pane) => {
    const { x, y } = pane.getWorldPosition(new T.Vector3())
    const ray = new T.Raycaster(new T.Vector3(x, y, dims.D - 1), new T.Vector3(0, 0, 1))
    const hits = ray.intersectObject(model, true)
    assert.equal(hits[0].object, pane)
    assert.ok(hits.every((hit) => hit.object === pane))
    return ray
  })
  function matchesPlan() {
    model.updateMatrixWorld(true)
    for (const leaf of pair.leaves) {
      const sash = model.getObjectByName('Kitchen door · ' + leaf.key)
      const pos = sash.localToWorld(new T.Vector3(-leaf.sign * pair.width, 0, 0))
      const [x, z] = leaf.tip(doors.amount[leaf.key])
      near(pos.x, x)
      near(pos.z, z)
      const bounds = new T.Box3().setFromObject(sash, true)
      assert.ok(bounds.min.z > pair.wall - 0.013)
    }
  }
  assert.equal(doors.update('left', 65), true)
  assert.ok(doors.amount.left > 0 && doors.amount.left < 1)
  assert.equal(doors.amount.right, 0)
  matchesPlan()
  const partway = doors.amount.left
  assert.equal(doors.update('closed', 81), true)
  assert.ok(doors.amount.left < partway && doors.amount.left > 0)
  for (let t = 150; t <= 1100; t += 60) doors.update('both', t)
  assert.deepEqual(doors.amount, { left: 1, right: 1 })
  matchesPlan()
  assert.ok(rays.every((ray) => !ray.intersectObject(model, true).length))
  assert.equal(doors.update('right', 1110, true), false)
  assert.deepEqual(doors.amount, { left: 0, right: 1 })
  matchesPlan()
  assert.deepEqual(
    rays.map((r) => r.intersectObject(model, true).length > 0),
    [true, true, false, false],
  )
})

test('one kitchen view serves all four panes, restores render state and caches unchanged frames', () => {
  const doors = installKitchenDoors({}, new T.Group(), dims)
  const annex = new T.Group()
  const initial = {}
  let target = initial,
    count = 0
  const renderer = {
    extensions: { has: () => false },
    shadowMap: { autoUpdate: true, needsUpdate: true },
    getRenderTarget: () => target,
    setRenderTarget: (v) => (target = v),
    render: (obj, cam) => {
      count++
      assert.equal(obj, annex)
      assert.ok(cam.getWorldDirection(new T.Vector3()).z > 0.99)
      assert.equal(renderer.shadowMap.needsUpdate, false)
      assert.notEqual(target, initial)
    },
  }
  const view = kitchenView(renderer, doors.glass, { children: [{ material: { map: {} } }] })
  const light = {
    sunDir: { value: new T.Vector3(0, 1, 0) },
    daylight: { value: 1 },
    beam: { value: new T.Vector3(1, 1, 1) },
  }
  view(annex, light, true, doors.amount)
  view(annex, light, true, doors.amount)
  assert.equal(doors.glass.lamps.value, 1)
  assert.equal(count, 1)
  light.daylight.value = 0
  view(annex, light, true, doors.amount)
  view(annex, light, false, doors.amount)
  doors.update('left', 0, true)
  view(annex, light, false, doors.amount)
  view(annex, light, false, doors.amount)
  assert.equal(doors.glass.day.value, 0)
  assert.equal(count, 4)
  assert.equal(target, initial)
  assert.deepEqual(renderer.shadowMap, { autoUpdate: true, needsUpdate: true })
})
