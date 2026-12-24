import test from 'node:test'
import assert from 'node:assert/strict'
import {
  addViewer,
  moveViewer,
  occupant,
  placeFurniture,
  removeFurniture,
  restoreSeating,
  seatCount,
  seatIds,
  setEye,
  useSeat,
} from '../src/seats.js'

const initial = () => ({
  sofa: 'main',
  seat: 0,
  selected: 'tv',
  people: [],
  freeEye: 1.06,
  eye: 1.06,
  points: {
    main: { x: 2, y: 0, z: 0.66, w: 2.1, d: 0.95, h: 0.9, a: 0, cushion: 0.42 },
    tv: { x: 2, y: 0, z: 4.4, w: 1.5, d: 0.42, h: 1, a: 180 },
  },
})
test('single chairs and a three-place sofa have independent occupancy', () => {
  const s = initial()
  const chair = placeFurniture(s, 'leaf', 5, 5)
  const ids = seatIds(s, ['main'])
  useSeat(s, chair, -1)
  assert.equal(s.seat, 0)
  const a = addViewer(s, 'mum', ids),
    b = addViewer(s, 'dad', ids)
  assert.equal(a.sofa, chair)
  assert.equal(b.sofa, 'main')
  moveViewer(s, b, chair, 0)
  assert.equal(occupant(s, chair, 0), a)
  moveViewer(s, a, 'main', -1)
  assert.equal(s.eye, 1.14)
  setEye(s, 1.12)
  useSeat(s, chair, 0)
  assert.equal(s.eye, 1.06)
  useSeat(s, 'main', -1)
  assert.equal(s.eye, 1.12)
  for (let i = 0; i < 3; i++) addViewer(s, 'guest', ids)
  assert.equal(s.people.length, 4)
  assert.equal(addViewer(s, 'guest', ids), undefined)
})
test('removing an occupied piece reassigns the camera and never removes the last seat', () => {
  const s = initial(),
    chair = placeFurniture(s, 'high', 5, 5)
  useSeat(s, chair, 0)
  addViewer(s, 'guest', seatIds(s, ['main']))
  removeFurniture(s, chair, ['main'])
  assert.equal(s.sofa, 'main')
  assert.equal(s.people.length, 0)
  assert.ok(!s.points[chair])
  removeFurniture(s, 'main', ['main'])
  assert.ok(!s.points.main.hide)
})
test('extra sofa and saved viewer restore with the chosen seat and eye height', () => {
  const s = initial(),
    id = placeFurniture(s, 'couch', 5, 5)
  assert.equal(seatCount(s.points[id]), 3)
  useSeat(s, id, 1)
  addViewer(s, 'dad', seatIds(s, ['main']))
  setEye(s, 1.23)
  const next = initial()
  restoreSeating(next, JSON.parse(JSON.stringify(s)), ['main'], 5, 5)
  assert.equal(next.points[id].kind, 'couch')
  assert.equal(next.people[0].seat, 1)
  assert.equal(next.people[0].eye, 1.23)
  s.people.push({ ...s.people[0] })
  assert.throws(() => restoreSeating(initial(), s, ['main'], 5, 5))
})
test('one-person high backs reject a saved side position and invalid furniture', () => {
  const s = initial(),
    id = placeFurniture(s, 'high', 5, 5)
  s.people = [{ profile: 'dad', height: 174, sofa: id, seat: -1 }]
  assert.throws(() => restoreSeating(initial(), s, ['main'], 5, 5))
  s.points[id].kind = 'invalid'
  assert.throws(() => restoreSeating(initial(), s, ['main'], 5, 5))
})
