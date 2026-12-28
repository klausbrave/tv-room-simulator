import test from 'node:test'
import assert from 'node:assert/strict'
import { byModel, resizeTV } from '../src/models.js'
import { analyse } from '../src/sightlines.js'
import { chairPlaces, restoreSeating, seatIds, seatedEye } from '../src/seats.js'
import { gatherings, hostLayout } from '../src/gatherings.js'
import { readLightStudy } from '../src/lighting.js'
import { intersects, span, paths, local } from '../src/study.mjs'
import { daylightOpenings, coveringsFor } from '../src/window-light.js'
import { lighting } from '../src/daylight.js'
import room from '../src/showcase.json' with { type: 'json' }

const { dims } = room,
  { W, D } = dims
function start() {
  const points = Object.fromEntries(room.pieces.map((p) => [p.id, { ...p }]))
  points.tv = { y: 0, w: 1.8, d: 0.42, h: 1.52 }
  Object.assign(points.emerald, { cushion: 0.42, places: 3 })
  Object.assign(points.coral, { cushion: 0.48, places: 3 })
  return { points, people: [], freeEye: 1.06, north: 90 }
}
function roomAt(k, inch = 65) {
  const s = hostLayout(start(), k, dims)
  resizeTV(s, inch)
  const sp = byModel(s.model)
  s.centre = s.base + sp.lift + sp.h / 2
  return s
}
test('The two C6 sizes keep their own case, foot, image centre and price', () => {
  const s = roomAt('pair'),
    a = analyse(s, byModel(s.model))
  assert.equal(s.centre, 1.107)
  assert.equal(a.good, 3)
  assert.equal(a.focus.m.dist.toFixed(2), '2.40')
  assert.equal(a.focus.m.fov.toFixed(1), '33.4')
  const b = roomAt('pair', 55),
    small = byModel(b.model)
  assert.equal(small.diagonal, 55)
  assert.equal(small.w, 1.222)
  assert.equal(small.footDepth, 0.23)
  assert.equal(small.nits, undefined)
  assert.equal(byModel(s.model).price - small.price, 200)
  assert.equal(analyse(b, small).good, 0)
  assert.equal(analyse(b, small).focus.m.fov.toFixed(1), '28.5')
  resizeTV(b, 65)
  assert.equal(b.model, s.model)
  resizeTV(b, 50)
  assert.equal(b.model, undefined)
})
test('Example occasions leave the TV fixed, furniture inside the room and a route to each door', () => {
  for (const key of Object.keys(gatherings)) {
    const s = roomAt(key)
    const tv = s.points.tv
    assert.deepEqual([tv.x, tv.z, tv.a, s.cabinet, s.base], [0.21, 2.14, 90, 1.8, 0.64])
    const pieces = Object.entries(s.points).filter(
      ([id, p]) => !p.hide && (p.h > 0.05 || p.kind === 'yoga') && !id.startsWith('curtain'),
    )
    const footprints = pieces.map(([, p]) => {
      const length =
        p.kind === 'floor'
          ? 0.17
          : p.places || ['leaf', 'love', 'dining'].includes(p.kind)
            ? 0.31
            : 0
      const [x, z] = local(p, 0, length / 2)
      return { ...p, x, z, d: p.d + length }
    })
    for (const [i, [id, p]] of pieces.entries()) {
      assert.ok(Math.min(p.x, W - p.x) + 0.001 >= span(p, [1, 0]), key + ' ' + id + ' W')
      assert.ok(Math.min(p.z, D - p.z) + 0.001 >= span(p, [0, 1]), key + ' ' + id + ' D')
      for (const [j, [other, q]] of pieces.slice(0, i).entries()) {
        const what = key + ' ' + id + ' / ' + other
        assert.ok(!intersects(p, q, 0), what)
        assert.ok(!intersects(footprints[i], footprints[j], 0), what + ' knee space')
      }
    }
    assert.ok(
      paths(
        W,
        D,
        pieces.filter(([, p]) => p.h > 0.05).map(([, p]) => p),
        0.325,
      ).every((r) => r.length),
      key + ' door route',
    )
  }
})
test('Film seats stay clear in the sample, and retesting with taller guests can reveal blocking', () => {
  for (const [k, n] of Object.entries({ pair: 3, four: 4, five: 5, eight: 8, ten: 10, extra: 9 })) {
    const s = roomAt(k)
    assert.equal(s.people.length, n)
    assert.ok(s.coverings.every((c) => !c || !c.open))
    assert.ok(s.people.every((p) => s.points[p.sofa].kind !== 'dining'))
    const a = analyse(s, byModel(s.model))
    assert.ok(
      a.rows.every((r) => r.block.total === 153 && !r.block.covered),
      k,
    )
    if (k === 'ten') {
      assert.equal(a.good, 3)
      s.people.forEach((v, i) => (v.height = i < 5 ? 155 : 190))
      assert.ok(analyse(s, byModel(s.model)).rows.some((r) => r.block.covered))
    }
  }
})
test('Reading opens the room and conversation seats 10 or 12 using only three or five dining chairs', () => {
  for (const [k, n] of Object.entries({
    daytime: 2,
    readDesk: 2,
    coffee: 6,
    circle10: 10,
    circle12: 12,
    yoga: 0,
  })) {
    const s = roomAt(k)
    assert.equal(s.people.length, n)
    assert.equal(s.tvBrightness, 0)
    assert.ok(s.coverings.every((c) => !c || c.open === 100))
    assert.equal(
      s.people.filter((v) => s.points[v.sofa].kind === 'dining').length,
      Math.max(0, n - 7),
    )
  }
})
test('The north blind removes the centre-seat window reflection, while outer seats see other panes', () => {
  const s = roomAt('pair'),
    sp = byModel(s.model),
    a = analyse(s, sp)
  const c = coveringsFor(dims)
  const sample = () => lighting(s, sp, dims, a, { mode: 'day', ...daylightOpenings(dims, c) })
  assert.deepEqual(
    sample().rows.map((r) => r.window.length),
    [71, 54, 49],
  )
  c[1].open = 0
  assert.deepEqual(
    sample().rows.map((r) => r.window.length),
    [26, 0, 24],
  )
})
test('Import preserves low seat heights and excludes footrests and mats from seating', () => {
  for (const k of Object.keys(gatherings)) {
    const s = roomAt(k),
      t = start(),
      original = ['emerald', 'coral']
    restoreSeating(t, s, original, W, D)
    assert.equal(t.people.length, s.people.length)
    for (const [id, p] of Object.entries(s.points).filter(([, p]) => p.kind)) {
      const q = t.points[id]
      assert.deepEqual([q.w, q.d, q.h, q.cushion], [p.w, p.d, p.h, p.cushion])
      if (['stool', 'yoga'].includes(p.kind)) {
        assert.deepEqual(chairPlaces(q), [])
        assert.ok(!seatIds(t, original).includes(id))
      }
      if (p.kind === 'floor')
        assert.ok(
          seatedEye(
            t.people.find((v) => v.sofa === id),
            q,
          ) < 0.9,
        )
    }
  }
})
test('Lighting links preserve zero brightness and ignore malformed values', () => {
  const parse = (s) => readLightStudy(new URLSearchParams(s))
  assert.equal(parse('lamps=on&brightness=100'), null)
  assert.deepEqual(parse('view=sun&camera=lights&lamps=off&brightness=0&shades=100'), {
    roomLights: false,
    tvBrightness: 0,
    open: 100,
    fittings: true,
  })
  assert.deepEqual(parse('view=sun&lamps=1&brightness=105&shades=-1'), {
    roomLights: undefined,
    tvBrightness: undefined,
    open: undefined,
    fittings: false,
  })
})
