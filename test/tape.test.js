import test from 'node:test'
import assert from 'node:assert/strict'
import { sizes, panel } from '../src/geometry.js'
import { models, byModel, device, resizeTV } from '../src/models.js'
import { tapeMarks, clearance } from '../src/tape.js'
import { artSettings, setAside } from '../src/wall-art.js'
import { units, setUnits } from '../src/units.js'

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-8, a + ' should be ' + b)
const lg = byModel('OLED65C66LA.ANR')
const kit = Object.fromEntries(sizes.map((n) => [n, panel(n)]))

test('the taped outline uses the whole case, and the stand lifts it off the console', () => {
  const m = tapeMarks({ base: 0.64 }, lg)
  near(m.width, 1.441)
  near(m.halfWidth, 0.7205)
  near(m.height, 0.826)
  near(m.bottom, 0.694)
  near(m.centre, 1.107)
  near(m.top, 1.52)
  assert.equal(m.stand, true)
  assert.equal(units.length(m.halfWidth, 2), '72.05 cm')
})

test('10 sizes and all specific models retain their outer dimensions across supports', () => {
  for (const tv of [...Object.values(kit), ...models]) {
    const c = tapeMarks({ base: 0.54 }, tv)
    near(c.top, 0.54 + tv.withStand)
    near(c.bottom, 0.54 + tv.lift)
    assert.ok(c.width >= tv.active)
    for (const [s, centre] of [
      [{ wall: true, height: 1.12, cartHeight: 1.3, swivel: 42, tvTilt: 15 }, 1.12],
      [{ cart: true, cartHeight: 1.17 }, 1.17],
    ]) {
      const m = tapeMarks(s, tv)
      near(m.centre, centre)
      near(m.top - m.bottom, tv.h)
      near(m.halfWidth * 2, tv.w)
      assert.equal(m.stand, false)
    }
  }
})

test('the same diagonal can mean different outer measurements', () => {
  const state = { size: 65, model: lg.model, base: 0.64 }
  const pick = () => tapeMarks(state, device(state, kit))
  resizeTV(state, 55)
  near(pick().width, 1.222)
  near(pick().height, 0.703)
  resizeTV(state, 65)
  near(pick().width, 1.441)
  state.model = 'QA65S95HASXNZ'
  near(pick().width, 1.5095)
  near(pick().height, 0.8949)
  delete state.model
  near(pick().width, 1.4443)
  resizeTV(state, 98)
  near(pick().height, 1.2441)
})

test('check a space handles missing entries, tiny shortfalls, and international units', () => {
  assert.equal(clearance('width', null, 1.441), '')
  assert.equal(clearance('width', NaN, 1.441), 'Enter a positive width.')
  assert.equal(clearance('height', 0.88, lg.withStand), 'No extra height.')
  assert.equal(clearance('width', 1.4, lg.w), '4.1 cm short in width.')
  assert.equal(clearance('width', 1.444, kit[65].w), 'Less than 0.1 cm short in width.')
  setUnits('imperial')
  try {
    assert.equal(units.length(lg.w, 1), '56.7 in')
    assert.equal(clearance('width', lg.w + 0.0254, lg.w), '1 in spare in width.')
  } finally {
    setUnits('metric')
  }
})

test('wall art can be set aside without changing a TV position or overwriting heights', () => {
  assert.deepEqual(artSettings({}), { artMode: 'eye', artHeight: 1.5 })
  assert.equal(artSettings({ preset: 'original' }).artMode, 'original')
  assert.equal(artSettings({ artMode: 'clear', artHeight: 1.6 }).artHeight, 1.6)
  assert.deepEqual(artSettings({ artHeight: 99, artMode: 'invalid' }), {
    artMode: 'eye',
    artHeight: 1.85,
  })
  const dims = { W: 4.9, D: 5.338, openings: [{ side: 'front', top: 1.93, near: 0.04, far: 1.25 }] }
  const s = {
    artMode: 'eye',
    centre: 1.107,
    points: {
      tv: { x: 0.21, z: 2.14 },
      shelf: { x: 2.66, z: 5.17, w: 0.58, d: 0.26, h: 1.63, a: 180 },
    },
  }
  const a = { side: 'left', at: 2.05, w: 0.66, h: 0.8 }
  assert.equal(setAside(a, 1.5, s, dims, lg), 'the TV')
  assert.equal(setAside(a, 1.5, s, dims, lg, false), '')
  assert.equal(setAside({ ...a, side: 'front', at: 4.28 }, 1.5, s, dims, lg), 'an opening')
  const small = { side: 'front', at: 2.722, w: 0.41, h: 0.33 }
  assert.equal(setAside(small, 1.5, s, dims, lg), 'furniture')
  Object.assign(s.points.shelf, { y: 1.24, h: 0.2 })
  assert.equal(setAside(small, 1.5, s, dims, lg), 'furniture')
  s.points.shelf.hide = true
  assert.equal(setAside(small, 1.5, s, dims, lg), '')
  assert.deepEqual(s.points.tv, { x: 0.21, z: 2.14 })
})
