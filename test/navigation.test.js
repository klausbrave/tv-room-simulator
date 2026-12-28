import test from 'node:test'
import assert from 'node:assert/strict'
import { Group, Matrix4, Mesh, PerspectiveCamera, Vector3 } from 'three'
import { glassPanel, installGlass } from '../src/glass-blocks.js'
import { walkDelta, turnHead, walkObstacles, walkStep } from '../src/navigation.js'
import { frameSpot, position } from '../src/walkthrough.js'
import { panel } from '../src/geometry.js'
import room from '../src/showcase.json' with { type: 'json' }

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, a + ' ≠ ' + b)
const camera = () => {
  const c = new PerspectiveCamera(60)
  c.rotation.order = 'YXZ'
  return c
}

test('Walking follows yaw at any pitch and normalises simultaneous movement', () => {
  const c = camera()
  for (const yaw of [0, 1.21, Math.PI, -Math.PI / 2]) {
    for (const pitch of [0, 1.49, -1.49]) {
      c.rotation.set(pitch, yaw, 0)
      const heading = c.getWorldDirection(new Vector3()).setY(0).normalize()
      const forward = walkDelta(c, 1, 0, 0, 1)
      const right = walkDelta(c, 0, 1, 0, 1)
      const up = walkDelta(c, 0, 0, 1, 1)
      near(forward.dot(heading), 1.4)
      near(right.dot(heading), 0)
      near(right.clone().cross(up).dot(heading), -(1.4 ** 2))
      near(up.y, 1.4)
      near(walkDelta(c, -1, 0, 0, 1).add(forward).length(), 0)
      near(walkDelta(c, 0, -1, 0, 1).add(right).length(), 0)
      near(walkDelta(c, 0, 0, -1, 1).add(up).length(), 0)
      near(walkDelta(c, 1, 1, 1, 1).length(), 1.4)
      near(walkDelta(c, 0, 0, 0, 1).length(), 0)
    }
  }
})

test('Mouse right turns right, down looks down, without flipping at the poles', () => {
  const c = camera()
  turnHead(c, 120, 1e4, 720)
  assert.ok(walkDelta(c, 1, 0, 0, 1).x > 0)
  assert.ok(c.rotation.x < 0 && c.rotation.x > -Math.PI / 2)
  turnHead(c, -120, -2e4, 720)
  near(c.rotation.y, 0)
  assert.ok(c.rotation.x > 0 && c.rotation.x < Math.PI / 2)
  near(c.rotation.z, 0)
})

test('Walking up to a rotated TV cannot tunnel through it, slide is possible and a low cabinet remains accessible', () => {
  const spec = panel(65)
  for (const a of [0, 60, 90, 180, 270]) {
    const tv = { x: 2.4, z: 2.6, a, y: 0, h: 1.45 }
    const s = { points: { tv }, centre: 1, base: 0.5, cabinet: 1.6 }
    const boxes = walkObstacles(s, spec)
    const normal = new Vector3(Math.sin((a * Math.PI) / 180), 0, Math.cos((a * Math.PI) / 180))
    const side = new Vector3(normal.z, 0, -normal.x)
    const centre = new Vector3(tv.x, s.centre, tv.z)
    const eye = centre.clone().add(normal)
    walkStep(eye, normal.clone().multiplyScalar(-2), room.dims, boxes)
    near(eye.distanceTo(centre), 0.1)
    walkStep(eye, side.clone().multiplyScalar(0.4).sub(normal), room.dims, boxes)
    const rel = eye.clone().sub(centre)
    near(rel.dot(normal), 0.1)
    near(rel.dot(side), 0.4)
    eye.copy(centre).add(normal).setY(0.25)
    walkStep(eye, normal.clone().multiplyScalar(-1), room.dims, boxes)
    near(eye.clone().sub(centre).dot(normal), 0.265)
    assert.equal(walkObstacles({ ...s, wall: true }, spec).length, 1)
    assert.equal(walkObstacles(s, spec, false).length, 0)
  }
})

test('Eye clearance keeps even fast movement inside the room', () => {
  const p = new Vector3(1, 1, 1)
  walkStep(p, new Vector3(-10, -10, -10), room.dims, [])
  assert.ok(p.x > 0 && p.y > 0 && p.z > 0)
  walkStep(p, new Vector3(10, 10, 10), room.dims, [])
  const { W, H, D } = room.dims
  assert.ok(p.x < W && p.y < H && p.z < D)
})

test('Thirty individually placed glass blocks fill the measured opening with recessed joints and no backing', () => {
  const opening = room.dims.openings.find((o) => o.type === 'blocks')
  const { group, blocks, uniforms } = glassPanel(opening)
  assert.equal(blocks.count, 30)
  assert.equal(group.children.length, 2)
  const m = new Matrix4(),
    x = new Set(),
    y = new Set()
  for (let i = 0; i < blocks.count; i++) {
    blocks.getMatrixAt(i, m)
    const p = new Vector3().setFromMatrixPosition(m)
    assert.ok(Math.abs(p.x) + uniforms.halfSize.value.x < (opening.far - opening.near) / 2)
    assert.ok(p.y > uniforms.halfSize.value.y && p.y + uniforms.halfSize.value.y < opening.top)
    x.add(p.x)
    y.add(p.y)
  }
  assert.equal(x.size, 3)
  assert.equal(y.size, 10)
  blocks.geometry.computeBoundingBox()
  assert.ok(blocks.geometry.boundingBox.getSize(new Vector3()).z > 0.08)
  const c = camera()
  position(c, 'glass')
  const pos = c.position.clone()
  c.aspect = 0.56
  frameSpot(c, 'glass')
  near(c.position.distanceTo(pos), 0)
  assert.ok(c.fov > 53)
})

test('The glass probe is cached across camera motion and skipped for unrelated rooms', () => {
  const model = new Group()
  const wall = new Group()
  for (const name of ['Glass mortar', 'Prismatic glass block', 'Trim']) {
    const m = new Mesh()
    m.material.name = name
    wall.add(m)
  }
  const root = { 'wall-left': wall }
  const outside = { children: [{ material: { map: {} } }] }
  let draws = 0,
    active = null
  const renderer = {
    extensions: { has: () => false },
    getRenderTarget: () => active,
    setRenderTarget: (t) => {
      active = t
    },
    render: () => {
      draws++
      assert.equal(root['wall-blocks'].visible, false)
    },
  }
  const c = camera()
  position(c, 'glass')
  c.updateMatrixWorld()
  installGlass({}, model, { openings: [] }, renderer, model, outside)(c, null, true)
  assert.equal(model.children.length, 0)
  const sync = installGlass(root, model, room.dims, renderer, model, outside)
  model.updateMatrixWorld(true)
  assert.deepEqual(
    wall.children.map((x) => x.visible),
    [false, false, true],
  )
  sync(c, null, true)
  assert.equal(active, null)
  assert.equal(draws, 1)
  c.position.y += 0.2
  c.updateMatrixWorld()
  sync(c, null, false)
  assert.equal(draws, 1)
  sync(c, { alt: -10, closed: [] }, true)
  assert.equal(draws, 2)
  assert.equal(root['wall-blocks'].children[1].material.uniforms.daylight.value, 0)
})
