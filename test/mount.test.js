import test from 'node:test'
import assert from 'node:assert/strict'
import { Euler, Vector3 } from 'three'
import { panel, sizes } from '../src/geometry.js'
import { rad, screenFrame, sight, vec } from '../src/study.mjs'
import { mountBearing, readAim, wallPose, mountShape, aimAtSeat } from '../src/mount.js'
import { evaluate, lighting } from '../src/daylight.js'
import { screenSamples } from '../src/sightlines.js'

const near = (a, b, eps = 1e-8) => assert.ok(Math.abs(a - b) < eps, a + ' vs ' + b)
const dims = { W: 5, D: 5, H: 3, openings: [] },
  run = [0, 5],
  sp = panel(65)
function example(side = 'back', swivel = 0, tvTilt = 0, height = 1.35, spec = sp) {
  const s = {
    side,
    wall: true,
    swivel,
    tvTilt,
    height,
    centre: height,
    eye: 1.06,
    offset: 0,
    sofa: 'seat',
    seat: 0,
    people: [],
    points: {
      tv: { x: 2.5, z: 2.5 },
      seat: { x: 2.5, z: 2.91, w: 1.6, d: 0.78, h: 0.76, y: 0, a: 180, places: 3, seating: true },
    },
  }
  s.points.tv = wallPose(s, spec, dims, run)
  return s
}
test('A saved flat mount retains its original centre. Layout angles are finite and bounded', () => {
  const flat = example()
  near(flat.points.tv.z, 0.042)
  near(screenFrame(flat).origin[2], 0.082)
  near(flat.points.tv.d, 0.08)
  assert.deepEqual(readAim({}), { swivel: 0, tvTilt: 0 })
  assert.deepEqual(readAim({ swivel: -200, tvTilt: '5' }), { swivel: -45, tvTilt: 0 })
  assert.deepEqual(readAim({ swivel: Infinity, tvTilt: 96 }), { swivel: 0, tvTilt: 15 })
  const st = { ...flat, wall: false, tvTilt: 12 }
  screenFrame(st).normal.forEach((n, i) => near(n, i === 2 ? 1 : 0))
  near(screenFrame(st).origin[2] - flat.points.tv.z, 0.02)
})
test('All panel sizes clear the wall, even at a corner, at the tested swivel and tilt angles', () => {
  for (const size of sizes)
    for (const side of Object.keys(mountBearing))
      for (const yaw of [-45, -25, 0, 15, 45])
        for (const pitch of [-15, -8, 0, 9, 15]) {
          const spec = panel(size),
            s = example(side, yaw, pitch, 1.35, spec)
          const { inset, toFace, above, below } = mountShape(s, spec)
          assert.ok(Math.max(above, below) < spec.h / 2 + 0.02)
          assert.ok(inset >= 0.042 - 1e-9)
          for (const end of [0, 5]) {
            const along = side === 'left' || side === 'right' ? 'z' : 'x'
            s.points.tv[along] = end
            const tv = (s.points.tv = wallPose(s, spec, dims, run))
            const f = screenFrame(s)
            const distance = ([x, , z]) => ({ left: x, right: 5 - x, back: z, front: 5 - z })[side]
            near(distance(f.origin), toFace)
            let closest = Infinity
            for (const x of [-1, 1])
              for (const y of [-1, 1])
                for (const d of [0, -0.08]) {
                  const pt = f.point((x * spec.w) / 2, (y * spec.h) / 2, d)
                  closest = Math.min(closest, distance(pt))
                  assert.ok(Math.min(pt[0], pt[2], 5 - pt[0], 5 - pt[2]) >= -1e-7)
                  assert.ok(pt[1] >= tv.y - 1e-7 && pt[1] <= tv.h + 1e-7)
                }
            near(closest, 0.002)
            assert.deepEqual(wallPose(s, spec, dims, run), tv)
          }
        }
})
test('The rendered panel, sightline grid and sloped upper and lower edges agree', () => {
  const s = example('left', 33, 11)
  const tv = s.points.tv,
    f = screenFrame(s),
    rays = screenSamples(sp, f)
  const transform = new Euler(f.pitch, tv.a * rad, 0, 'YXZ')
  const pivot = new Vector3(...f.point(0, -sp.h / 2, -0.04))
  const fromMesh = (x, y) => new Vector3(x, sp.h / 2 + y, 0.04).applyEuler(transform).add(pivot)
  for (const y of [-sp.h / 2, 0, sp.h / 2])
    for (const x of [-sp.w / 2, 0, sp.w / 2]) {
      near(fromMesh(x, y).distanceTo(new Vector3(...f.point(x, y))), 0)
    }
  const normal = new Vector3(...f.normal)
  for (const sample of rays) near(new Vector3(...sample).sub(fromMesh(0, 0)).dot(normal), 0)
  assert.equal(rays.length, 153)
  const m = sight(s, s.points.seat, tv, sp)
  for (const [edge, h] of [
    [m.top, sp.activeHeight / 2],
    [m.bottom, -sp.activeHeight / 2],
    [m.caseTop, sp.h / 2],
    [m.caseBottom, -sp.h / 2],
  ]) {
    const q = fromMesh(0, h)
    near(edge, Math.atan2(q.y - s.eye, Math.hypot(q.x - m.eye[0], q.z - m.eye[1])) / rad)
  }
})
test('Face seat compensates for arm extension on every wall and respects the travel limits', () => {
  for (const side of Object.keys(mountBearing))
    for (const offset of [-1.05, -0.47, 0, 0.62, 1.15])
      for (const h of [0.8, 1.06, 1.5]) {
        const s = example(side, -34, 8, h),
          across = vec(mountBearing[side] + 90)
        const eye = [2.5 + across[0] * offset, 2.5 + across[1] * offset]
        const chair = { x: eye[0], z: eye[1] + 0.09, a: 0 }
        Object.assign(s, aimAtSeat(s, sp, dims, run, eye))
        const tv = (s.points.tv = wallPose(s, sp, dims, run))
        const m = sight(s, chair, tv, sp)
        assert.ok(
          m.incidence < 1,
          JSON.stringify([side, h, offset, s.swivel, s.tvTilt, m.incidence]),
        )
        near(m.tilt, Math.atan2(h - s.eye, m.flat) / rad)
        assert.equal(Math.sign(s.swivel) || 0, Math.sign(offset))
      }
  const s = example('back', 0, 0, 2.2)
  const aim = aimAtSeat(s, sp, dims, run, [4.5, 0.4])
  assert.equal(aim.swivel, 45)
  assert.equal(aim.tvTilt, 15)
})
test('Changing the tilt moves a solar reflection onto the screen and a closed blind removes it', () => {
  const room = {
    ...dims,
    openings: [{ type: 'window', side: 'front', near: 0, far: 5, bottom: 2.5, top: 3 }],
  }
  function trace(tilt, closed = []) {
    const s = example('back', 0, tilt, 1.06)
    const m = sight(s, s.points.seat, s.points.tv, sp)
    const v = { m, eye: s.eye, block: { mask: [] } }
    return lighting(s, sp, room, { focus: v, rows: [v] }, { mode: 'sun', az: 180, alt: 20, closed })
  }
  const upright = trace(0),
    angled = trace(-10),
    covered = trace(-10, [0])
  assert.equal(upright.glints, 0)
  assert.equal(angled.glints, 1)
  near(angled.rows[0].glint[0], 0.5)
  near(angled.rows[0].glint[1], 0.5)
  assert.ok(angled.rows[0].window.length > 0)
  assert.equal(covered.glints, 0)
  assert.equal(covered.exposed, 0)
  assert.equal(covered.sun.length, 0)
})
test('Alternative sizes extend an angled mount independently and leave the original layout intact', () => {
  const s = example('back', 30, 5),
    saved = structuredClone(s)
  const compare = (n) => evaluate(s, panel(n), dims, { mode: 'day' }, { back: run })
  const larger = compare(98),
    smaller = compare(42)
  assert.ok(larger.state.points.tv.z > smaller.state.points.tv.z)
  assert.ok(larger.analysis.focus.m.dist < smaller.analysis.focus.m.dist)
  assert.equal(larger.mountShifted, false, 'Extra arm extension keeps the same wall position')
  assert.deepEqual(s, saved)
  s.points.tv.x = sp.w / 2
  assert.equal(
    compare(98).mountShifted,
    true,
    'A wider set would need to move away from the corner',
  )
  assert.equal(compare(42).mountShifted, false)
  near(s.points.tv.x, sp.w / 2)
})
