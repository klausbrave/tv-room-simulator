import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { panel, sizes, arrivals, stereo } from '../src/geometry.js'
import { sight, constrain, snapWallAngle, intersects } from '../src/study.mjs'
import { checkRoom } from '../src/validate.js'
import example from '../examples/studio.json' with { type: 'json' }
import current from '../src/room.json' with { type: 'json' }
import showcase from '../src/showcase.json' with { type: 'json' }
const near = (a, b, eps = 0.001) => assert.ok(Math.abs(a - b) < eps, a + ' ≠ ' + b)
test('active room and the independent measured room template are valid', () => {
  checkRoom(current)
  checkRoom(example)
  assert.throws(() =>
    checkRoom({ ...example, openings: [...example.openings, ...example.openings] }),
  )
  assert.throws(() => checkRoom({ ...example, items: [] }))
  assert.throws(() => checkRoom({ ...example, items: [...example.items, ...example.items] }))
})
test('55 and 65 inch panel dimensions and the narrow opening', () => {
  const { W, openings } = showcase.dims
  const wall =
    W -
    openings.find((o) => o.key === 'deck').far -
    (W - openings.find((o) => o.key === 'kitchen').near)
  near(wall, 1.44)
  near(1000 * (panel(65).w - wall), 4.3)
  near((1000 * (wall - panel(55).w)) / 2, 107.3)
})
test('larger diagonals increase the horizontal screen angle from a fixed seat', () => {
  const a = { x: 2.94, z: 1.79, a: 270 },
    t = { x: 0.27, z: 1.77, a: 90 }
  const fields = sizes.map((n) =>
    sight({ eye: 1.06, offset: 0, centre: 1.06, wall: false }, a, t, panel(n)),
  )
  assert.ok(fields.every((v, i) => !v.behind && (!i || v.fov > fields[i - 1].fov)))
  near(fields[0].dist, 2.74)
  near(fields[sizes.indexOf(55)].fov, 25.05, 0.05)
  near(fields[sizes.indexOf(65)].fov, 29.42, 0.04)
})
test('align a piece to either side of the angle seam and constrain its footprint', () => {
  assert.equal(snapWallAngle(88), 90)
  assert.equal(snapWallAngle(358), 360)
  assert.equal(snapWallAngle(-4), 0)
  assert.equal(snapWallAngle(83), 83)
  const box = { w: 1, d: 0.4, x: -1, z: -1, a: 90 }
  constrain(box, 4, 5)
  near(box.x, 0.2)
  near(box.z, 0.5)
  assert.ok(intersects(box, { ...box, z: 0.8 }))
  assert.ok(!intersects(box, { ...box, x: 1 }))
})
test('mirror-source reflections reach a room boundary and arrive after the direct path', () => {
  const paths = arrivals([1, 2], [3, 2], 4, 4, 1, 1)
  near(paths[0].ms, 2000 / 343)
  assert.deepEqual(paths[1].bounce, [0, 2, 1])
  near(paths[1].ms, 4000 / 343)
  assert.ok(paths.slice(1).every((p) => p.ms > paths[0].ms))
  const pair = stereo({ x: 2, z: 0.3, a: 0 }, 2, 0.1, 4, 4)
  const delay = (pt) => arrivals(pt, [2, 3], 4, 4, 0.9, 1.05)[0].ms
  near(delay(pair[0]), delay(pair[1]))
})
test('model assets contain their textures and buffers, with no external files', () => {
  for (const key of ['room', 'ceiling', 'console', 'pedestal', 'wall']) {
    const bytes = readFileSync(new URL('../public/' + key + '.glb', import.meta.url))
    assert.equal(bytes.readUInt32LE(8), bytes.length)
    const json = JSON.parse(bytes.toString('utf8', 20, 20 + bytes.readUInt32LE(12)))
    for (const ref of [...json.buffers, ...(json.images ?? [])]) assert.ok(!ref.uri)
  }
})
