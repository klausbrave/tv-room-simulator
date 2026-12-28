import test from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Vector3 } from 'three'
import { grid, transport, volumes } from '../src/transport.js'
import { aperture } from '../src/radiance.js'
import { planPosition } from '../src/walkthrough.js'

const dims = { W: 4, H: 2.5, D: 4 }
const clear = { near: 1, far: 3, bottom: 0.6, top: 2, bar: 2, half: 0.04 }
const room = {
  size: [dims.W, dims.H, dims.D],
  openings: [[0, 1.3, 2, 1, 0, 1.92, 1.4]],
  blocks: [],
  light: [-0.8, 0.6, 0, 4, 1, 0.72, 0.39],
  day: 1,
}
const [width, height, depth] = grid
const channel = (image, c) => {
  let sum = 0
  for (let z = 0; z < depth; z++)
    for (let j = 0; j < width * height; j++) sum += image[4 * (z * width * height * 2 + j) + c]
  return sum
}

test('Cardinal sunlight hits the floor or opposite wall without a parallel-ray singularity', () => {
  for (const [side, x, z] of [
    ['left', -1, 0],
    ['back', 0, -1],
    ['right', 1, 0],
    ['front', 0, 1],
  ]) {
    const point = new Vector3(x, 0.11, z).normalize()
    const sun = aperture(point, dims, { side, clear })
    assert.ok(Math.abs(sun.area - 1.92 * 1.4) < 1e-6)
    assert.ok(sun.hit.toArray().every(Number.isFinite))
    assert.ok(Math.abs(sun.hit.distanceTo(new Vector3(2 - 2 * x, 1.3 - 0.44, 2 - 2 * z))) < 1e-6)
    assert.ok(sun.direction.dot(new Vector3(x, 0, z)) > 0.999)
    const high = aperture(new Vector3(x, 3, z).normalize(), dims, { side, clear })
    assert.ok(Math.abs(high.hit.y) < 1e-6)
    assert.equal(aperture(point.negate(), dims, { side, clear }).hit, undefined)
  }
})
test('Closing a blind removes its source and a single exposed pane keeps its centroid', () => {
  assert.equal(aperture(null, dims, { side: 'back', clear: { ...clear, top: 0.6 } }), null)
  assert.equal(aperture(null, dims, { side: 'back', clear: { ...clear, far: 1 } }), null)
  const half = aperture(null, dims, { side: 'back', clear: { ...clear, near: 2.04 } })
  assert.ok(Math.abs(half.origin.x - 2.52) < 1e-6)
  assert.ok(Math.abs(half.width - 0.96) < 1e-6)
})
test('Irradiance is deterministic and responds to direct sunlight and occlusion', () => {
  const light = transport(room)
  assert.equal(light.length, 8 * width * height * depth)
  assert.deepEqual(transport(room), light)
  const shade = transport({ ...room, light: [0.8, 0.6, 0, 4, 1, 0.72, 0.39] })
  assert.ok(channel(light, 0) > channel(shade, 0))
  const blocks = volumes({ partition: { x: 0.47, z: 2, a: 0, w: 0.08, h: 2.48, d: 3.8 } })
  const blocked = transport({ ...room, blocks })
  assert.ok(channel(blocked, 3) < channel(light, 3) * 0.3)
  assert.equal(channel(transport({ ...room, openings: [] }), 0), 0)
})
test('A warm lamp contributes to a room at night with no exterior light', () => {
  const night = { ...room, day: 0, light: [0, -1, 0, 0, 0, 0, 0] }
  const unlit = transport(night)
  assert.equal(channel(unlit, 0) + channel(unlit, 1) + channel(unlit, 2), 0)
  const warm = transport({ ...night, practicals: [[2, 1, 2, 0.45]] })
  assert.ok(channel(warm, 0) > channel(warm, 1) && channel(warm, 1) > channel(warm, 2))
})
test('Hidden pieces, a hidden TV and the wall beneath a floating screen stay clear', () => {
  const tv = { x: 1.5, z: 2, h: 1.5, w: 1.4, d: 0.08, y: 0.7, a: 90 }
  const set = { tv, table: { ...tv, hide: true }, runner: { ...tv, h: 0.025 } }
  assert.equal(volumes(set, false).length, 0)
  const mounted = volumes(set, true, { wall: true, centre: 1.1 })
  assert.equal(mounted.length, 1)
  assert.ok(Math.abs(mounted[0].y - 1.1) < 1e-6)
  assert.ok(Math.abs(mounted[0].h - 0.4) < 1e-6)
})
test('A custom walkthrough finds a clear eye position and respects room bounds', () => {
  const camera = new PerspectiveCamera(),
    tv = { x: 0.2, z: 0.2, h: 1.5, a: 45 }
  const boxes = [{ x: 3.6, y: 1.53, z: 3.6, u: 0.45, v: 0.5, t: 0.45, s: 0, c: 1 }]
  for (const spot of ['interior', 'corner', 'hearth']) {
    planPosition(camera, spot, dims, boxes, tv, new Vector3(2, 1, 2))
    const { x, y, z } = camera.position
    assert.ok(x > 0 && x < dims.W && y > 0 && y < dims.H && z > 0 && z < dims.D)
    assert.ok(Math.abs(x - 3.6) > 0.45 || Math.abs(z - 3.6) > 0.45)
  }
})
