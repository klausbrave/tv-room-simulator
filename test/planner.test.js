import test from 'node:test'
import assert from 'node:assert/strict'
import { panel } from '../src/geometry.js'
import { groupLayout, analyse, switchEighth } from '../src/sightlines.js'
import { createPlan } from '../src/planner.js'
import { byModel, chooseTV, comparisonPartner, models, device, resizeTV } from '../src/models.js'
import { panelOpticsFor, offAxisLuminance } from '../src/photometry.mjs'
import { solarDay, solarLight, clockTime, atClock, arcTime, arcFraction } from '../src/solar.js'
import { openingAt, evaluate, viewerContrast } from '../src/daylight.js'
import { scanDay } from '../src/sun-scan.js'
import { plugDistance, blockedDoors, optionsForRoom } from '../src/layout-options.js'
import { acoustics } from '../src/acoustics.js'
import room from '../src/showcase.json' with { type: 'json' }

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

const place = { lat: -36.85, lon: 174.76, zone: 'Pacific/Auckland' }
const d = solarDay('2026-12-28', place)
test('Auckland arc keeps local times across opposite seasons and clock changes', () => {
  assert.match(clockTime(d.rise, place.zone, true), /^06:0[123]$/)
  assert.match(clockTime(d.set, place.zone, true), /^20:4[123]$/)
  for (const [date, hours] of [
    ['2026-04-05', 25],
    ['2026-09-27', 23],
    ['2026-12-28', 24],
  ]) {
    const day = solarDay(date, place)
    assert.equal((day.end - day.start) / 3600000, hours)
    for (const t of [day.start, day.rise, day.peak, day.set, day.end - 60000])
      assert.equal(arcTime(day, arcFraction(day, t)), t)
    assert.equal(solarLight(day, atClock(day, '23:05'), 0).mode, 'night')
    const l = solarLight(day, atClock(day, '12:05'), 90)
    assert.equal(l.time, '12:05')
    assert.equal(l.mode, 'sun')
    assert.ok(Math.abs(((l.az - l.bearing + 360) % 360) - 90) < 1e-6)
  }
})
test('Panel tests stay tied to the listed diagonal and stand geometry', () => {
  assert.equal(models.length, 8)
  assert.equal(models.filter((p) => p.loss45 != null).length, 5)
  for (const p of models) {
    assert.ok(p.footWidth <= p.w && p.footDepth > 0 && p.weight > 0 && p.active <= p.w)
    assert.ok(Math.abs(p.lift + p.h - p.withStand) < 1e-6)
    assert.ok(p.diagonal === 65 || p.loss45 == null)
    assert.equal(device({ model: p.model, size: p.diagonal }, {}), p)
    assert.equal(device({ model: p.model, size: 42 }, { 42: 42 }), 42)
  }
})
test('NZ 65″ S90H has its own pedestal, pricing, panel and comparison partner', () => {
  const tv = byModel('QA65S90HASXNZ')
  const lg = byModel('OLED65C66LA.ANR')
  assert.equal(tv.diagonal, 65)
  assert.equal(tv.price, 2989)
  assert.match(tv.shop, /TVSAM726565/)
  assert.match(tv.link, /qa65s90hasxnz/)
  assert.deepEqual(
    [tv.w, tv.h, tv.withStand, tv.footWidth, tv.footDepth, tv.weight, tv.vesa],
    [1.4443, 0.8317, 0.8967, 0.366, 0.2652, 22.5, '300 × 200'],
  )
  assert.deepEqual(tv.nits, [226, 1497])
  assert.equal(comparisonPartner(tv), lg)
  assert.equal(comparisonPartner(lg), tv)
  const matte = panelOpticsFor(tv)
  assert.equal(panelOpticsFor(tv.model).id, matte.id)
  assert.equal(panelOpticsFor({ series: 'S90H' }).id, matte.id)
  assert.notEqual(panelOpticsFor('QA65S90FAEXNZ').id, matte.id)
  assert.notEqual(panelOpticsFor('QA65S95HASXNZ').id, matte.id)
  assert.ok(Math.abs(offAxisLuminance(Math.SQRT1_2, tv) - 0.69) < 1e-6)
  assert.ok(matte.angularBlurRad > panelOpticsFor(lg).angularBlurRad)
  const s = { size: 55, panelClass: 'ips-matte', abModel: tv.model }
  chooseTV(s, tv)
  assert.equal(device(s, {}), tv)
  assert.equal(s.abModel, lg.model)
  assert.equal(s.panelClass, '')
  resizeTV(s, 55)
  assert.equal(s.model, undefined)
  assert.equal(device(s, { 55: panel(55) }).diagonal, 55)
})
test('Glare Free disperses sharp reflections but lifts diffuse black in daylight', () => {
  const tv = byModel('QA65S90HASXNZ'),
    lg = byModel('OLED65C66LA.ANR')
  const s = sample('clear')
  s.roomLights = false
  s.tvBrightness = 65
  s.panelClass = 'miniled-va'
  s.abSplit = 0.35
  const day = evaluate(s, tv, room.dims, { mode: 'day' })
  const hit = day.lighting.rows.find((row) => row.window.length)
  assert.ok(hit.specularNits > 0)
  const glossy = viewerContrast(lg, 65, hit.incidence)
  assert.ok(hit.specularNits < glossy.specularNits)
  assert.ok(hit.acr.diffuseBlackNits > glossy.diffuseBlackNits)
  assert.equal(day.state.panelClass, tv.panelClass)
  assert.equal(day.state.abSplit, 0)
  assert.equal(s.abSplit, 0.35)
  assert.equal(s.panelClass, 'miniled-va')
  assert.equal(viewerContrast(tv, 65, hit.incidence).acr, hit.acr.acr)
  assert.ok(viewerContrast(tv, 35, hit.incidence).acr < hit.acr.acr)
  for (const light of [{ mode: 'night' }, { mode: 'day', closed: [0, 1, 2, 3], openArea: 0 }]) {
    const rows = evaluate(s, tv, room.dims, light).lighting.rows
    assert.ok(rows.every((row) => row.acr.blackNits === 0 && !row.window.length))
  }
})
test('Individual blinds remove the correct reflected ray paths for eight actual positions', () => {
  const s = sample('clear'),
    sp = models.find((m) => m.diagonal === 77)
  const result = (closed) => evaluate(s, sp, room.dims, { mode: 'day', closed }).lighting
  const open = result([])
  assert.equal(open.exposed, 5)
  assert.equal(open.rows[1].window.length, 6)
  assert.equal(result([3]).rows[1].window.length, 0)
  assert.equal(result([2, 3]).exposed, 2)
  assert.equal(result([1]).rows[3].window.length, 8)
  assert.equal(result([0, 1, 2, 3]).exposed, 0)
  assert.equal(evaluate(s, sp, room.dims, { mode: 'night' }).lighting.exposed, 0)
})
test('Rays hit the nearest boundary and respect reversed front coordinates and sill height', () => {
  const dims = {
    W: 5,
    D: 4,
    H: 2.6,
    openings: [{ type: 'window', side: 'front', near: 0.1, far: 1.5, bottom: 0.5, top: 2 }],
  }
  assert.equal(openingAt(dims, 4, 1, 2, 0, 0, 1), 0)
  assert.equal(openingAt(dims, 4, 0.4, 2, 0, 0, 1), -1)
  assert.equal(openingAt(dims, 4, 1, 2, 1, 0, 1), -1)
  assert.equal(openingAt(dims, 1, 1, 2, 0, 0, 1), -1)
  const s = sample('clear'),
    sp = panel(77)
  const a = analyse(s, sp)
  assert.equal(scanDay(d, { ...s, north: 180 }, sp, room.dims, a).hits, 0)
  const direct = scanDay(d, { ...s, north: 0 }, sp, room.dims, a)
  assert.ok(direct.hits > 0)
  assert.equal(scanDay(d, { ...s, north: 0 }, sp, room.dims, a, [0, 1, 2, 3]).count, 0)
})
test('Changing the spare seat retains user eye data, screen size and other furniture', () => {
  const s = sample('arc')
  s.size = 65
  s.people[7].eye = 1.21
  const sofa = structuredClone(s.points.emerald)
  assert.ok(switchEighth(s, room.dims.W, room.dims.D))
  assert.equal(s.people[7].eye, 1.21)
  assert.equal(s.size, 65)
  assert.deepEqual(s.points.emerald, sofa)
  assert.equal(s.people[7].sofa, 'added_1')
})
test('Reject impossible openings, report a door conflict and estimate the socket distance', () => {
  const input = {
    width: 4.6,
    depth: 4.2,
    height: 2.4,
    openings: [{ type: 'window', side: 'left', near: 1, far: 4.7, top: 2.1 }],
  }
  assert.throws(() => createPlan(input))
  input.openings[0].far = 2
  const plan = createPlan(input)
  assert.equal(plan.id, 'my-room')
  const dims = {
    W: 4.6,
    D: 4.2,
    H: 2.4,
    openings: [{ type: 'portal', side: 'back', near: 1, far: 2 }],
  }
  assert.ok(blockedDoors({ x: 1.5, z: 0.4, a: 0, d: 0.3, w: 0.6 }, dims))
  assert.equal(plugDistance({ x: 1, z: 1 }, dims, { side: 'back', offset: 1 }), 1)
  const s = sample('clear')
  s.points = { tv: s.points.tv, emerald: { ...s.points.emerald, x: 2.3, z: 3, a: 180 } }
  s.people = s.people.slice(0, 3)
  s.sofa = 'emerald'
  s.seat = 0
  s.north = 0
  const original = structuredClone(s)
  const walls = {
    back: [2, 4.6, 0],
    right: [0, 4.2, 270],
    front: [0, 4.6, 180],
    left: [0, 4.2, 90],
  }
  const { winners } = optionsForRoom(s, panel(77), dims, walls, { d, closed: [] }, false, true)
  assert.ok(winners.length >= 2)
  for (const w of winners) {
    assert.equal(blockedDoors(w.state.points.tv, dims), false)
    assert.equal(w.analysis.rows.length, 3)
  }
  const rolling = optionsForRoom(s, panel(77), dims, walls, { d, closed: [] }, 'cart', true)
  assert.ok(rolling.winners.length >= 2)
  for (const { state } of rolling.winners) {
    assert.equal(state.wall, false)
    assert.equal(state.cart, true)
    assert.equal(state.centre, state.cartHeight)
    assert.equal(state.points.tv.d, 0.578)
    assert.equal(blockedDoors(state.points.tv, dims), false)
  }
  assert.deepEqual(s, original)
})
test('Soft finishes change midband decay and a rug cannot cover more than the free floor', () => {
  const s = sample('clear')
  const empty = acoustics(room.dims, s, { floor: 'tile' })
  const soft = acoustics(room.dims, s, { floor: 'tile', rug: 100, curtains: 100 })
  assert.ok(soft.mean < empty.mean)
  assert.ok(soft.rug <= soft.area - soft.seatArea)
  assert.equal(acoustics(room.dims, s, { floor: 'carpet', rug: 20 }).rug, 0)
})
