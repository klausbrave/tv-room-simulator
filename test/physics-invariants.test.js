import test from 'node:test'
import assert from 'node:assert/strict'
import {
  PANEL_CLASSES,
  airMass,
  solarAttenuation,
  schlickFresnel,
  offAxisLuminance,
  offAxisGamma,
  computeACR,
  perceptualBrightnessDelta,
  computePPD,
  contentFrame,
  panelOpticsFor,
} from '../src/photometry.mjs'
import { sight, paths, rad } from '../src/study.mjs'
import {
  panel,
  sizes,
  arrivals,
  firstReflection,
  stereo,
  stereoAngle,
  boundaryGainDb,
} from '../src/geometry.js'
import { acoustics } from '../src/acoustics.js'
import {
  POSTURES,
  seatedEye,
  restingGaze,
  cushionDeflection,
  restoreSeating,
} from '../src/seats.js'
import {
  IMMERSION_TIERS,
  analyse,
  rate,
  advice,
  imageRadius,
  idealHeight,
  fitAtAngle,
  crossesBody,
  crossesBox,
} from '../src/sightlines.js'
import { coveringsFor, daylightOpenings } from '../src/window-light.js'
import { lighting } from '../src/daylight.js'
import { mountShape, wallPose } from '../src/mount.js'
import { tapeMarks } from '../src/tape.js'
import { byModel, models, virtualModel, modelsForSize, device } from '../src/models.js'
import showcase from '../src/showcase.json' with { type: 'json' }

const near = (a, b, eps = 1e-3) =>
  assert.ok(Math.abs(a - b) <= eps, `Expected ${a} ≈ ${b} (±${eps})`)

test('Atmospheric air mass (Kasten-Young 1989), Meinel DNI, and Schlick Fresnel invariants', () => {
  near(airMass(90), 1.0, 0.002)
  near(airMass(5), 10.31, 0.03)
  assert.ok(airMass(0) > 37 && Number.isFinite(airMass(-15)) && Number.isFinite(airMass(NaN)))
  near(solarAttenuation(90), 1.0, 0.002)
  near(solarAttenuation(5), 0.2522, 0.002)
  assert.equal(solarAttenuation(0), 0)
  assert.equal(solarAttenuation(-5), 0)
  for (let a = 1; a <= 90; a++) {
    assert.ok(solarAttenuation(a) >= solarAttenuation(a - 1))
  }
  near(schlickFresnel(1, 0.026), 0.026, 1e-9)
  near(schlickFresnel(0, 0.026), 1.0, 1e-9)
  near(schlickFresnel(Math.cos(75 * rad), 0.026), 0.2439, 0.001)
})

test('Panel classes, 3D off-axis luminance/gamma, QD-OLED vs WOLED ambient blacks, PQ & PPD', () => {
  for (const key of ['woled-glossy', 'qdoled-matte', 'qdoled-glossy', 'miniled-va', 'ips-matte']) {
    const opt = panelOpticsFor(key)
    assert.equal(opt.id, key)
    near(offAxisLuminance(1, opt), 1, 1e-9)
    near(offAxisLuminance(Math.SQRT1_2, opt), 1 - opt.loss45 / 100, 1e-6)
    assert.ok(offAxisLuminance(Math.cos(65 * rad), opt) < offAxisLuminance(Math.SQRT1_2, opt))
  }
  assert.ok(offAxisGamma(Math.SQRT1_2, 'miniled-va') < 0.7)
  assert.equal(offAxisGamma(Math.SQRT1_2, 'woled-glossy'), 1)

  // At 250 lux diffuse daylight, polarizer-free matte QD-OLED (S95H) has ~12x higher black floor than polarized WOLED (G6)
  const g6 = computeACR({ sdrNits: 658, ambientLux: 250, modelOrClass: byModel('OLED65G66LW.ANR') })
  const s95h = computeACR({ sdrNits: 253, ambientLux: 250, modelOrClass: byModel('QA65S95HASXNZ') })
  near(s95h.diffuseBlackNits, 1.4324, 0.005)
  near(g6.diffuseBlackNits, 0.1194, 0.005)
  assert.ok(s95h.blackNits > g6.blackNits * 10)
  assert.ok(g6.acr > 5000 && s95h.acr < 200)

  // Psychophysical perceptual brightness vs raw linear nits
  const delta = perceptualBrightnessDelta(658, 355)
  assert.ok(delta.linearPct > 84 && delta.linearPct < 86)
  near(delta.stevensPct, 22.6, 0.4)
  near(delta.pqPct, 10.8, 0.5)

  // Differential center vs edge PPD & 2.39:1 scope content frame
  const w65 = panel(65).active
  const d40 = w65 / (2 * Math.tan(20 * rad))
  near(computePPD({ widthM: w65, dist3D: d40, offAxisRad: 0 }), 92.07, 0.1)
  near(computePPD({ widthM: w65, dist3D: d40, offAxisRad: 20 * rad }), 104.27, 0.15)
  const scope = contentFrame(w65, (w65 * 9) / 16, '2.39:1')
  near(scope.areaFraction, 16 / 9 / 2.39, 0.001)

  // Parameterized virtual models & explicit panelClass override on retail SKUs
  for (const sz of sizes) {
    assert.equal(modelsForSize(sz).length >= 5, true)
    const vm = virtualModel(sz, 'qdoled-matte')
    assert.equal(device({ size: sz, model: vm.model }, {}), vm)
  }
  const s95hSku = byModel('QA65S95HASXNZ')
  const overridden = device({ size: 65, model: 'QA65S95HASXNZ', panelClass: 'woled-glossy' }, {})
  assert.equal(overridden.panelClass, 'woled-glossy')
  assert.equal(overridden.rhoDiff, PANEL_CLASSES['woled-glossy'].rhoDiff)
  assert.equal(overridden.w, s95hSku.w)
  const spreadOptics = panelOpticsFor({ ...s95hSku, panelClass: 'woled-glossy' })
  assert.equal(spreadOptics.id, 'woled-glossy')
  assert.equal(spreadOptics.rhoDiff, PANEL_CLASSES['woled-glossy'].rhoDiff)
})

test('3D subtended FOV, framed S95H active height, tilted perp<=0 off-axis fix, and paths() wall guard', () => {
  const sp77 = panel(77)
  // High fireplace mount: 3D FOV must be strictly smaller than 2D floor azimuth FOV
  const high = sight(
    { eye: 1.02, centre: 1.85, offset: 0, wall: true, tvTilt: 0 },
    { x: 2.45, z: 2.6, a: 180 },
    { x: 2.45, z: 0.04, a: 0 },
    sp77,
  )
  assert.ok(high.fov < high.azimuthFov - 1.5)
  assert.ok(high.solidAngle > 0.1 && high.ppdCenter > 60 && high.ppdEdge > high.ppdCenter)

  // Framed S95H uses active image height rather than outer decorative frame for vertical picture subtense
  const s95h = byModel('QA65S95HASXNZ')
  const framed = sight(
    { eye: 1.1, centre: 1.1, offset: 0, wall: false },
    { x: 2, z: 2.09, a: 180 },
    { x: 2, z: 0, a: 0 },
    s95h,
  )
  assert.ok(framed.caseTop - framed.caseBottom > framed.top - framed.bottom + 2)

  // Downward-tilted high mount with viewer slightly behind vertical top projection (perp < 0, normalDistance > 0)
  const tilted = sight(
    { eye: 0.75, centre: 2.0, offset: 0, wall: true, tvTilt: 15 },
    { x: 2.05, z: -0.08, a: 180 },
    { x: 2.0, z: 0, a: 0 },
    panel(65),
  )
  assert.equal(tilted.behind, false)
  assert.ok(tilted.perp < 0 && tilted.normalDistance > 0)
  assert.ok(tilted.off < 15, `Expected small lateral off-axis angle, got ${tilted.off}`)

  // 1D BFS row-wraparound regression: a full-depth wall partition at x = 6 m in a 12 m wide room must block routes
  const partition = [{ x: 6, z: 3, w: 0.3, d: 6.2, a: 0 }]
  const routes = paths(12, 6, partition, 0.05)
  assert.equal(routes[1].length, 0, 'Route must not wrap horizontally across x=0 <-> x=12')
})

test('Ergonomics: foam deflection, posture kinematics, primary weighting, RP22 tiers, subtitles & wingbacks', () => {
  const sofa = { y: 0, cushion: 0.45, kind: 'couch', w: 2.04, d: 0.91, h: 0.89 }
  const dining = { y: 0, cushion: 0.45, kind: 'dining', w: 0.5, d: 0.52, h: 0.88 }
  assert.ok(cushionDeflection('couch', sofa) > cushionDeflection('dining', dining) * 4)
  const pUp = { profile: 'dad', height: 180, sofa: 's', seat: 0, posture: 'upright' }
  const pLounge = { ...pUp, posture: 'lounging' }
  const pRec = { ...pUp, posture: 'reclined' }
  assert.ok(seatedEye(pUp, sofa) > seatedEye(pLounge, sofa))
  assert.ok(seatedEye(pLounge, sofa) > seatedEye(pRec, sofa))
  assert.ok(restingGaze(pUp) < restingGaze(pLounge) && restingGaze(pLounge) < restingGaze(pRec))

  // Primary-seat double weighting in idealHeight prevents low floor cushions from dragging TV down
  const sp = panel(65)
  const unweighted = idealHeight([1.14, 1.14, 0.81, 0.81, 0.81], sp)
  const weighted = idealHeight([1.14, 1.14, 0.81, 0.81, 0.81], sp, [2, 2, 1, 1, 1])
  assert.ok(weighted.centre > unweighted.centre + 0.2)

  // Asymmetric vertical strain & top-edge limit + RP22 tiers
  assert.equal(rate({ off: 0, turn: 0, tilt: -16.5, top: 0, fov: 35 }).grade, 0)
  assert.equal(rate({ off: 0, turn: 0, tilt: 12, top: 32, fov: 35 }).reason, 'TV too high')
  assert.equal(
    rate({ off: 0, turn: 0, tilt: 0, fov: 28 }, {}, { immersionTier: 'casual' }).grade,
    0,
  )
  assert.equal(
    rate({ off: 0, turn: 0, tilt: 0, fov: 44 }, {}, { immersionTier: 'cinema' }).grade,
    0,
  )

  // 3D elevation-aware fitAtAngle lands exact target 3D FOV on a high wall mount
  const roomState = {
    wall: true,
    side: 'back',
    height: 1.85,
    centre: 1.85,
    swivel: 0,
    tvTilt: 0,
    sofa: 'main',
    seat: 0,
    eye: 1.08,
    freeEye: 1.08,
    people: [
      { profile: 'mum', height: 165, sofa: 'main', seat: 0, primary: true, posture: 'lounging' },
    ],
    points: {
      tv: { x: 2.5, z: 0.042, y: 1.4, w: sp.w, d: 0.08, h: 2.25, a: 0 },
      main: { x: 2.5, z: 3.2, y: 0, w: 2.0, d: 0.9, h: 0.88, cushion: 0.42, a: 180, kind: 'couch' },
    },
  }
  const fitted = fitAtAngle(roomState, sp, 36, 5, 5)
  assert.ok(fitted.p)
  const mAfter = sight(
    { ...roomState, eye: roomState.eye, offset: 0, eyeBack: POSTURES.lounging.backShift },
    fitted.p,
    roomState.points.tv,
    sp,
  )
  near(mAfter.fov, 36, 0.05)

  // Low ottoman/pedestal clipping bottom of screen triggers subtitlesBlocked without blocking centre
  roomState.points.table = { x: 2.5, z: 1.5, y: 0, w: 1.1, d: 0.5, h: 1.32, a: 0 }
  const subCheck = analyse(roomState, sp).focus
  assert.equal(subCheck.block.centre, false)
  assert.equal(subCheck.subtitlesBlocked, true)

  // crossesBody returns surface entry parameter (< chord midpoint) matching crossesBox ordering
  const dummy = {
    axes: [
      [1, 0],
      [0, 1],
    ],
    m: { eye: [0, 2] },
    body: [[1, 0.2, 0.2, 0.2]],
  }
  const entryT = crossesBody([0, 1, 0], [0, 1, 4], dummy)
  near(entryT, (2 - 0.2) / 4, 1e-6)
})

test('Window aperture dead-zone elimination across asymmetric mullions & 3D glare/lamp ACR', () => {
  for (const kind of ['roller', 'left', 'right', 'pair']) {
    for (let idx = 0; idx < 4; idx++) {
      const cov1 = coveringsFor(showcase.dims)
      cov1.forEach((c, i) => {
        if (c) {
          c.kind = kind
          c.open = i === idx ? 1 : 0
        }
      })
      const d1 = daylightOpenings(showcase.dims, cov1)
      assert.equal(d1.panes[idx].blocked, false, `${kind} 1% on opening ${idx} must expose glass`)
      assert.ok(d1.openArea > 0)
    }
    const cov100 = coveringsFor(showcase.dims)
    cov100.forEach((c) => {
      if (c) {
        c.kind = kind
        c.open = 100
      }
    })
    near(daylightOpenings(showcase.dims, cov100).openArea, 1.0, 1e-6)
  }

  // Tall bookcase placed between back window and front-wall TV blocks reflected window rays; roomLights add lampGlare
  const dims = {
    W: 5,
    D: 5,
    H: 2.72,
    openings: [{ type: 'window', side: 'front', near: 1.5, far: 3.5, bottom: 0.6, top: 2.1 }],
  }
  const sp = byModel('OLED65G66LW.ANR')
  const baseState = {
    centre: 1.15,
    eye: 1.15,
    sofa: 's',
    seat: 0,
    roomLights: true,
    people: [],
    points: {
      tv: { x: 2.5, z: 0.2, y: 0, w: sp.w, d: 0.2, h: 1.5, a: 0 },
      s: { x: 2.5, z: 2.8, y: 0, w: 1.8, d: 0.85, h: 0.85, cushion: 0.42, a: 180, kind: 'couch' },
    },
  }
  const a0 = analyse(baseState, sp)
  const unoccluded = lighting(baseState, sp, dims, a0, { mode: 'day' })
  assert.ok(unoccluded.rows[0].window.length > 20)
  assert.ok(unoccluded.focusACR.acr > 10)
  baseState.points.bookcase = { x: 2.5, z: 4.2, y: 0, w: 2.2, d: 0.35, h: 2.2, a: 0 }
  const occluded = lighting(baseState, sp, dims, analyse(baseState, sp), { mode: 'day' })
  assert.ok(occluded.rows[0].window.length < unoccluded.rows[0].window.length)
})

test('6-surface image-source arrivals, NaN guard, TV/portal occlusion, BS.775 stereo & Kuttruff/Fitzroy acoustics', () => {
  // Degenerate ear[0] === image[0] (-0.04 === -0.04) must never produce NaN/Infinity
  const degen = arrivals([0.04, 1.2], [-0.04, 2.5], 4.9, 5.338, 0.91, 1.06, 2.72)
  assert.equal(degen.length, 7)
  for (const p of degen) {
    assert.ok(Number.isFinite(p.ms) && Number.isFinite(p.metres))
    if (p.bounce) assert.ok(p.bounce.every(Number.isFinite), `Invalid bounce: ${p.bounce}`)
  }

  // Speaker in front of TV on z=0 wall: back-wall reflection pierces TV (occluded), floor bounce (+1.98 ms) wins
  const tv = { x: 2.45, z: 0.25, a: 0, w: 1.45, y: 0.65, h: 1.5 }
  const paths6 = arrivals([2.45, 0.42], [2.45, 2.92], 4.9, 5.338, 0.91, 1.06, 2.72, {
    tv,
    openings: showcase.dims.openings,
  })
  const backWall = paths6.find((p) => p.surface === 'back')
  const floorBounce = paths6.find((p) => p.surface === 'floor')
  assert.equal(backWall.occluded, true)
  assert.equal(backWall.occluder, 'tv')
  assert.ok(backWall.directivity < 0.3)
  assert.equal(firstReflection(paths6).surface, 'floor')
  near(floorBounce.ms - paths6[0].ms, 1.98, 0.05)

  // ITU-R BS.775-4 stereo triangle & boundary bass loading
  const pair = stereo({ x: 2.45, z: 0.3, a: 0 }, 2.4, 0.1, 4.9, 5.338)
  const st = stereoAngle(pair, [2.45, 0.4 + 1.2 / Math.tan(30 * rad)])
  near(st.angle, 60, 0.1)
  assert.equal(st.inRange, true)
  assert.ok(
    boundaryGainDb([0.15, 0.15], 4.9, 5.338, 0.2) >
      boundaryGainDb([2.45, 2.6], 4.9, 5.338, 1.2) + 8,
  )

  // Kuttruff Eyring invariant: adding cloth OR leather sofas + people ALWAYS lowers RT60 even on carpet!
  const pts = Object.fromEntries(showcase.pieces.map((p) => [p.id, { ...p }]))
  for (const floor of ['carpet', 'timber', 'tile']) {
    for (const upholstery of ['cloth', 'leather']) {
      const ac = acoustics(
        showcase.dims,
        { points: pts, people: [{}, {}, {}, {}] },
        { floor, upholstery, rug: 4, curtains: 0 },
      )
      assert.ok(
        ac.mean < ac.bare,
        `Furnished (${ac.mean}) must be < Bare (${ac.bare}) for ${floor}/${upholstery}`,
      )
      assert.ok(ac.schroederHz > 80 && ac.roomModes.length >= 6)
    }
  }
  const showcaseAc = acoustics(showcase.dims, { points: pts, people: [] }, { floor: 'carpet' })
  near(showcaseAc.roomModes[0].f, 32.1, 0.2)
  near(showcaseAc.roomModes[1].f, 35.0, 0.2)
})

test('Articulated wall-mount cantilever torque & VESA drill-hole blueprint marks', () => {
  const sp98 = panel(98)
  const flat98 = mountShape({ wall: true, swivel: 0, tvTilt: 0 }, sp98)
  const ext98 = mountShape({ wall: true, swivel: 45, tvTilt: 15 }, sp98)
  assert.equal(flat98.torqueWarning, false)
  assert.equal(ext98.torqueWarning, true)
  near(ext98.torqueNm, 493, 2)

  const c6 = byModel('OLED65C66LA.ANR')
  const marks = tapeMarks({ wall: true, height: 1.15, swivel: 0, tvTilt: 0, base: 0.58 }, c6, {
    railDrop: 0.025,
  })
  near(marks.vesaOffset, 0.165, 1e-6)
  near(marks.vesaH, 0.2, 1e-6)
  near(marks.drillLowerHeight, marks.bottom + 0.165 - 0.025, 1e-6)
  near(marks.drillUpperHeight, marks.drillLowerHeight + 0.2, 1e-6)
  assert.equal(marks.soundbarFits, true)
})
