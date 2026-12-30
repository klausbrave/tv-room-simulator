import * as T from 'three'
import { clamp, rad, screenFrame, local } from './study.mjs'
import { coveringsFor, daylightOpenings, glazed } from './window-light.js'
import { panelOpticsFor, solarAttenuation, contentFrame } from './photometry.mjs'

const MAX_PANES = 24
const MAX_BLOCKERS = 16

const VERTEX_SHADER = /* glsl */ `
uniform vec2 uRoomSize;
varying vec3 vWorldPos;

void main() {
  vec3 world = vec3(uv.x * uRoomSize.x, 0.004000, (1.0 - uv.y) * uRoomSize.y);
  vWorldPos = world;
  vec4 clip = projectionMatrix * viewMatrix * vec4(world, 1.000000);
  // Bias depth slightly above 12 mm floor rugs while remaining occluded by all 3D furniture.
  vec4 lifted = projectionMatrix * viewMatrix * vec4(world.x, 0.018000, world.z, 1.000000);
  clip.z = lifted.z * (clip.w / max(lifted.w, 0.000100));
  gl_Position = clip;
}
`

const FRAGMENT_SHADER = /* glsl */ `
varying vec3 vWorldPos;

uniform vec2 uRoomSize;
uniform vec3 uTvOrigin;
uniform vec3 uTvRight;
uniform vec3 uTvUp;
uniform vec3 uTvNormal;
uniform vec2 uActiveSize;
uniform float uEyeY;
uniform float uHorizontalPixels;
uniform float uOffAxisExp;
uniform float uLInf;
uniform float uVaGammaShift;
uniform float uFresnelR0;
uniform float uCoatingRough;
uniform float uAngularBlurRad;
uniform float uRhoDiff;
uniform float uPanelNits;
uniform float uSkyExposure;
uniform float uSolarAtten;
uniform vec3 uSolarRay;
uniform vec2 uFovBand;

uniform int uNumGlass;
uniform vec4 uPaneBounds[${MAX_PANES}];
uniform vec2 uMullion[${MAX_PANES}];
uniform float uPaneSide[${MAX_PANES}];

uniform int uNumBlockers;
uniform vec4 uBlockers[${MAX_BLOCKERS}];

float throughPane(vec3 p, vec3 ray, float angularBlur) {
  float tx = abs(ray.x) < 0.000001 ? 1000000.0 : ((ray.x < 0.0 ? 0.0 : uRoomSize.x) - p.x) / ray.x;
  float tz = abs(ray.z) < 0.000001 ? 1000000.0 : ((ray.z < 0.0 ? 0.0 : uRoomSize.y) - p.z) / ray.z;
  float t = min(tx, tz);
  if (t <= 0.000100) return 0.0;
  vec3 q = p + t * ray;
  float side = tx < tz ? (ray.x < 0.0 ? 4.0 : 2.0) : (ray.z < 0.0 ? 1.0 : 3.0);
  float u = tx < tz ? (side > 3.5 ? uRoomSize.y - q.z : q.z) : (side > 2.5 ? uRoomSize.x - q.x : q.x);
  float blur = max(0.012000, t * angularBlur);
  float vis = 0.0;
  for (int i = 0; i < ${MAX_PANES}; i++) {
    if (i >= uNumGlass) break;
    if (abs(side - uPaneSide[i]) > 0.25) continue;
    vec4 rect = uPaneBounds[i];
    float edge = min(min(u - rect.x, rect.y - u), min(q.y - rect.z, rect.w - q.y));
    if (uMullion[i].x >= 0.0 && uMullion[i].y > 0.0) {
      edge = min(edge, abs(u - uMullion[i].x) - uMullion[i].y);
    }
    vis = max(vis, smoothstep(-blur, blur, edge));
  }
  return vis;
}

float segmentCircleOcclusion(vec2 a, vec2 b, vec2 c, float r) {
  vec2 ab = b - a;
  float len2 = dot(ab, ab);
  if (len2 < 0.000100) return 1.0;
  float t = clamp(dot(c - a, ab) / len2, 0.060000, 0.940000);
  vec2 closest = a + t * ab;
  float d = length(closest - c) - r;
  return smoothstep(-0.060000, 0.140000, d);
}

float isoline(float val, float target, float widthPx) {
  float fw = max(fwidth(val), 0.000100);
  return 1.0 - smoothstep((widthPx - 0.650000) * fw, (widthPx + 0.650000) * fw, abs(val - target));
}

void main() {
  vec3 eye = vec3(vWorldPos.x, uEyeY, vWorldPos.z);
  vec3 toEye = eye - uTvOrigin;
  float perpDist = dot(toEye, uTvNormal);
  if (perpDist <= 0.080000) discard;

  float dist3D = length(toEye);
  float flatDist = max(length(toEye.xz), 0.001000);
  float cosTheta = clamp(perpDist / max(dist3D, 0.001000), 0.000000, 1.000000);
  float thetaDeg = acos(cosTheta) * 57.295780;

  // True 3D horizontal subtended FOV using 3D active picture corners.
  float halfW = 0.500000 * uActiveSize.x;
  vec3 leftEdge = uTvOrigin - uTvRight * halfW;
  vec3 rightEdge = uTvOrigin + uTvRight * halfW;
  vec3 vL = normalize(leftEdge - eye);
  vec3 vR = normalize(rightEdge - eye);
  float fovDeg = acos(clamp(dot(vL, vR), -1.000000, 1.000000)) * 57.295780;

  // Oblique Pixels-Per-Degree (PPD) across 3D viewing distance and foreshortening.
  float ppd = (uHorizontalPixels * dist3D / max(uActiveSize.x, 0.100000))
    * 0.01745329 / max(cosTheta * cosTheta, 0.080000);

  // Vertical neck-tilt ergonomics (asymmetric comfort around resting gaze).
  float tiltDeg = atan(uTvOrigin.y - uEyeY, flatDist) * 57.295780;
  float sTilt = 1.000000 - 0.550000 * smoothstep(14.000000, 26.000000, max(tiltDeg, -tiltDeg * 0.820000));

  // Immersion band score (peaks smoothly across target FOV band, e.g. 30-40 deg).
  float lowRamp = smoothstep(uFovBand.x - 10.000000, uFovBand.x - 0.400000, fovDeg);
  float highRamp = 1.000000 - smoothstep(uFovBand.y + 0.400000, uFovBand.y + 13.000000, fovDeg);
  float sFov = lowRamp * highRamp;

  // Retina acuity penalty when sitting close enough to resolve pixel structure (< 55 PPD).
  float sPpd = smoothstep(32.000000, 56.000000, ppd);

  // Panel-technology off-axis retention (wide for QD-OLED/WOLED, narrow cone for Mini-LED VA).
  float lumRetention = uLInf + (1.000000 - uLInf) * pow(max(cosTheta, 0.001000), uOffAxisExp);
  float vaWashout = 1.000000 - uVaGammaShift * pow(1.000000 - cosTheta, 1.600000);
  float geomEnvelope = 1.000000 - smoothstep(36.000000, 56.000000, thetaDeg);
  float sOffAxis = clamp(lumRetention * vaWashout, 0.000000, 1.000000) * (0.250000 + 0.750000 * geomEnvelope);

  // Specular window & solar glare corridor check across 3 points on the TV glass.
  float glareNits = 0.0;
  if (uSkyExposure > 0.001000 && uNumGlass > 0) {
    float angularBlur = max(0.004500, uAngularBlurRad);
    for (int k = -1; k <= 1; k++) {
      vec3 samplePt = uTvOrigin + uTvRight * (float(k) * 0.360000 * uActiveSize.x);
      vec3 inc = normalize(samplePt - eye);
      float cInc = clamp(dot(-inc, uTvNormal), 0.000000, 1.000000);
      vec3 refl = reflect(inc, uTvNormal);
      float fresnel = uFresnelR0 + (1.000000 - uFresnelR0) * pow(1.000000 - cInc, 5.000000);
      float paneHit = throughPane(samplePt, refl, angularBlur);
      float specScale = mix(2600.000000, 680.000000, uCoatingRough);
      float sunGlint = 0.0;
      if (length(uSolarRay) > 0.500000) {
        float sep = acos(clamp(dot(refl, normalize(uSolarRay)), -1.000000, 1.000000));
        float sunCone = 0.004650 + uAngularBlurRad;
        sunGlint = (1.000000 - smoothstep(sunCone * 0.600000, sunCone * 2.400000, sep)) * 14000.000000 * uSolarAtten;
      }
      glareNits += (paneHit * (specScale + sunGlint) * fresnel) / 3.000000;
    }
    glareNits *= uSkyExposure;
  }
  float diffuseFloor = (uRhoDiff / 3.141593) * (uSkyExposure * 420.000000);
  float acr = (uPanelNits * max(lumRetention, 0.150000) + glareNits + diffuseFloor)
    / max(0.050000 + glareNits + diffuseFloor, 0.050000);
  float sAcr = smoothstep(2.200000, 18.000000, acr);
  float glareSeverity = clamp(glareNits / max(uPanelNits * 0.320000, 28.000000), 0.000000, 1.000000);

  // Tall obstacle sightline occlusion in XZ.
  float sVis = 1.0;
  for (int b = 0; b < ${MAX_BLOCKERS}; b++) {
    if (b >= uNumBlockers) break;
    sVis *= segmentCircleOcclusion(eye.xz, uTvOrigin.xz, uBlockers[b].xy, uBlockers[b].z);
  }

  float quality = clamp(sFov * sPpd * sOffAxis * sTilt * (0.380000 + 0.620000 * sAcr) * sVis, 0.000000, 1.000000);

  // Subtle room boundary feathering so edges blend cleanly into baseboards.
  float wallMargin = min(
    min(vWorldPos.x, uRoomSize.x - vWorldPos.x),
    min(vWorldPos.z, uRoomSize.y - vWorldPos.z)
  );
  float edgeFade = smoothstep(0.010000, 0.120000, wallMargin) * smoothstep(0.080000, 0.300000, perpDist);

  // Perceptually distinct palette: emerald sweet-spot, teal good zone, amber glare corridor.
  vec3 colPoor = vec3(0.180000, 0.240000, 0.340000);
  vec3 colFair = vec3(0.090000, 0.560000, 0.540000);
  vec3 colPrime = vec3(0.070000, 0.740000, 0.500000);
  vec3 colGlare = vec3(0.930000, 0.490000, 0.110000);

  vec3 baseCol = mix(colPoor, colFair, smoothstep(0.160000, 0.520000, quality));
  baseCol = mix(baseCol, colPrime, smoothstep(0.520000, 0.840000, quality));
  baseCol = mix(baseCol, colGlare, 0.680000 * glareSeverity * smoothstep(0.080000, 0.750000, sFov));

  float alpha = (0.045000 + 0.255000 * pow(quality, 0.850000) + 0.140000 * glareSeverity * sFov) * edgeFade;

  // Crisp anti-aliased fwidth() isoline contours: SMPTE 30 deg, THX 40 deg, and 4K 60 PPD Retina limit.
  float inCone = smoothstep(54.000000, 42.000000, thetaDeg) * edgeFade;
  float line30 = isoline(fovDeg, 30.000000, 1.350000) * inCone;
  float line40 = isoline(fovDeg, 40.000000, 1.350000) * inCone;
  // Dashed pattern along arc for 60 PPD Retina acuity contour.
  float dashPattern = smoothstep(-0.150000, 0.150000, sin(thetaDeg * 1.450000));
  float line60Ppd = isoline(ppd, 60.000000, 1.250000) * dashPattern * inCone;
  float lineGlare = glareSeverity > 0.080000 ? isoline(glareSeverity, 0.350000, 1.150000) * inCone * 0.750000 : 0.0;

  float contourMask = max(max(line30, line40), max(line60Ppd, lineGlare));
  vec3 contourCol = vec3(0.040000, 0.540000, 0.380000);
  if (line40 > line30) contourCol = vec3(0.050000, 0.640000, 0.440000);
  if (line60Ppd > max(line30, line40)) contourCol = vec3(0.140000, 0.580000, 0.860000);
  if (lineGlare > max(max(line30, line40), line60Ppd)) contourCol = vec3(0.950000, 0.530000, 0.120000);

  vec3 finalCol = mix(baseCol, contourCol, contourMask);
  float finalAlpha = clamp(max(alpha, 0.680000 * contourMask), 0.000000, 0.820000);
  if (finalAlpha < 0.004000) discard;

  gl_FragColor = vec4(finalCol, finalAlpha);
}
`

function panelParameters(spec = {}, state = {}) {
  const optics = panelOpticsFor(state.panelClass ? { ...spec, panelClass: state.panelClass } : spec)
  const level = clamp((state.tvBrightness ?? 65) / 65, 0.08, 1.54)
  const panelNits = Math.max(25, optics.sdrNits * level * level)
  return {
    offAxisExp: optics.cosPower,
    lInf: optics.lInf,
    vaGammaShift: 1 - optics.gammaShift45,
    coatingRough: optics.haze,
    angularBlurRad: optics.angularBlurRad,
    fresnelR0: optics.R0,
    rhoDiff: optics.rhoDiff,
    panelNits,
  }
}

function activeContentSize(spec = {}, aspect = '16:9') {
  const w = spec.active ?? (spec.w ? Math.max(0.5, spec.w - 0.012) : 1.439)
  const h16x9 = (w * 9) / 16
  const cf = contentFrame(w, h16x9, aspect || '16:9')
  return [cf.activeW, cf.activeH]
}

function windowWorldSample(side, u, y, W, D) {
  if (side === 'back') return [u, y, 0]
  if (side === 'right') return [W, y, u]
  if (side === 'front') return [W - u, y, D]
  return [0, y, D - u]
}

export function createSweetSpotField() {
  const geometry = new T.PlaneGeometry(1, 1, 1, 1)
  geometry.rotateX(-Math.PI / 2)
  geometry.translate(0.5, 0, 0.5)

  const uniforms = {
    uRoomSize: { value: new T.Vector2(4.9, 5.34) },
    uTvOrigin: { value: new T.Vector3(2.45, 1.05, 0.08) },
    uTvRight: { value: new T.Vector3(1, 0, 0) },
    uTvUp: { value: new T.Vector3(0, 1, 0) },
    uTvNormal: { value: new T.Vector3(0, 0, 1) },
    uActiveSize: { value: new T.Vector2(1.44, 0.81) },
    uEyeY: { value: 1.06 },
    uHorizontalPixels: { value: 3840 },
    uOffAxisExp: { value: 1.05 },
    uLInf: { value: 0.12 },
    uVaGammaShift: { value: 0 },
    uFresnelR0: { value: 0.015 },
    uCoatingRough: { value: 0.0 },
    uAngularBlurRad: { value: 0.0045 },
    uRhoDiff: { value: 0.0015 },
    uPanelNits: { value: 355 },
    uSkyExposure: { value: 0.65 },
    uSolarAtten: { value: 1.0 },
    uSolarRay: { value: new T.Vector3(0, 0, 0) },
    uFovBand: { value: new T.Vector2(30, 40) },
    uNumGlass: { value: 0 },
    uPaneBounds: { value: Array.from({ length: MAX_PANES }, () => new T.Vector4()) },
    uMullion: { value: Array.from({ length: MAX_PANES }, () => new T.Vector2(-1, 0)) },
    uPaneSide: { value: new Float32Array(MAX_PANES) },
    uNumBlockers: { value: 0 },
    uBlockers: { value: Array.from({ length: MAX_BLOCKERS }, () => new T.Vector4()) },
  }

  const material = new T.ShaderMaterial({
    uniforms,
    vertexShader: VERTEX_SHADER,
    fragmentShader: FRAGMENT_SHADER,
    transparent: true,
    depthTest: true,
    depthWrite: false,
    side: T.DoubleSide,
    toneMapped: false,
  })

  const mesh = new T.Mesh(geometry, material)
  mesh.name = 'sweet-spot-field'
  mesh.position.set(0, 0, 0)
  mesh.renderOrder = 4
  mesh.frustumCulled = false
  mesh.visible = false
  mesh.userData.sweetSpot = true
  mesh.userData.audioPreview = true
  mesh.raycast = () => {}

  // Optional 3D specular glare ray tubes/lines (Window Aperture -> TV Bounce -> Active Eye).
  const maxRaySegments = 48
  const rayPositions = new Float32Array(maxRaySegments * 6)
  const rayColors = new Float32Array(maxRaySegments * 6)
  const rayGeo = new T.BufferGeometry()
  rayGeo.setAttribute('position', new T.BufferAttribute(rayPositions, 3))
  rayGeo.setAttribute('color', new T.BufferAttribute(rayColors, 3))
  rayGeo.setDrawRange(0, 0)

  const rayMat = new T.LineBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.78,
    depthTest: true,
    depthWrite: false,
    toneMapped: false,
  })
  const glareLines = new T.LineSegments(rayGeo, rayMat)
  glareLines.name = 'sweet-spot-glare-rays'
  glareLines.renderOrder = 5
  glareLines.frustumCulled = false
  glareLines.raycast = () => {}

  let lastW = -1,
    lastD = -1

  function rebuildFloorQuad(W, D) {
    if (Math.abs(W - lastW) < 1e-4 && Math.abs(D - lastD) < 1e-4) return
    lastW = W
    lastD = D
    mesh.scale.set(W, 1, D)
    uniforms.uRoomSize.value.set(W, D)
  }

  function updateGlareRays(state, dims, face, activeW, activeH, light, glass, eyePos, skyExposure) {
    if (state.glareRays === false || skyExposure <= 0.01 || !glass.length) {
      glareLines.visible = false
      rayGeo.setDrawRange(0, 0)
      return
    }
    const { W, D } = dims
    const o = face.origin,
      n = face.normal,
      r = face.right,
      u = face.up
    const eyeToOrigin = [eyePos[0] - o[0], eyePos[1] - o[1], eyePos[2] - o[2]]
    const eyePerp = eyeToOrigin[0] * n[0] + eyeToOrigin[1] * n[1] + eyeToOrigin[2] * n[2]
    if (eyePerp <= 0.08) {
      glareLines.visible = false
      rayGeo.setDrawRange(0, 0)
      return
    }
    // Mirror the active viewer eye across the TV plane to find exact specular bounce points.
    const mirroredEye = [
      eyePos[0] - 2 * eyePerp * n[0],
      eyePos[1] - 2 * eyePerp * n[1],
      eyePos[2] - 2 * eyePerp * n[2],
    ]

    let segCount = 0
    const pushSeg = (ax, ay, az, bx, by, bz, cr, cg, cb) => {
      if (segCount >= maxRaySegments) return
      const idx = segCount * 6
      rayPositions[idx] = ax
      rayPositions[idx + 1] = ay
      rayPositions[idx + 2] = az
      rayPositions[idx + 3] = bx
      rayPositions[idx + 4] = by
      rayPositions[idx + 5] = bz
      rayColors[idx] = cr
      rayColors[idx + 1] = cg
      rayColors[idx + 2] = cb
      rayColors[idx + 3] = cr
      rayColors[idx + 4] = cg
      rayColors[idx + 5] = cb
      segCount++
    }

    for (let i = 0; i < glass.length; i++) {
      const g = glass[i]
      const pane = light.panes?.[g.i] ?? g
      if (pane.blocked || light.closed?.includes(g.i)) continue
      const clear = pane.clear ?? pane
      const midY = 0.5 * ((clear.bottom ?? 0) + clear.top)
      for (const frac of [0.22, 0.5, 0.78]) {
        const uCoord = clear.near + (clear.far - clear.near) * frac
        if (clear.half > 0 && Math.abs(uCoord - clear.bar) < clear.half) continue
        const winPt = windowWorldSample(g.side, uCoord, midY, W, D)
        const dir = [
          winPt[0] - mirroredEye[0],
          winPt[1] - mirroredEye[1],
          winPt[2] - mirroredEye[2],
        ]
        const denom = dir[0] * n[0] + dir[1] * n[1] + dir[2] * n[2]
        if (denom <= 1e-5) continue
        const tHit =
          ((o[0] - mirroredEye[0]) * n[0] +
            (o[1] - mirroredEye[1]) * n[1] +
            (o[2] - mirroredEye[2]) * n[2]) /
          denom
        if (tHit <= 0.01 || tHit >= 0.99) continue
        const hit = [
          mirroredEye[0] + tHit * dir[0],
          mirroredEye[1] + tHit * dir[1],
          mirroredEye[2] + tHit * dir[2],
        ]
        const rel = [hit[0] - o[0], hit[1] - o[1], hit[2] - o[2]]
        const su = rel[0] * r[0] + rel[1] * r[1] + rel[2] * r[2]
        const sv = rel[0] * u[0] + rel[1] * u[1] + rel[2] * u[2]
        if (Math.abs(su) > activeW * 0.5 || Math.abs(sv) > activeH * 0.5) continue

        // Window aperture -> TV specular bounce patch (warm amber) -> Viewer eye (golden highlight).
        const liftHit = [hit[0] + n[0] * 0.008, hit[1] + n[1] * 0.008, hit[2] + n[2] * 0.008]
        pushSeg(winPt[0], winPt[1], winPt[2], liftHit[0], liftHit[1], liftHit[2], 0.96, 0.62, 0.14)
        pushSeg(
          liftHit[0],
          liftHit[1],
          liftHit[2],
          eyePos[0],
          eyePos[1],
          eyePos[2],
          0.99,
          0.78,
          0.24,
        )
        // Small specular reticle cross on the TV glass at the reflection patch.
        const d = 0.045
        pushSeg(
          liftHit[0] - r[0] * d,
          liftHit[1] - r[1] * d,
          liftHit[2] - r[2] * d,
          liftHit[0] + r[0] * d,
          liftHit[1] + r[1] * d,
          liftHit[2] + r[2] * d,
          1.0,
          0.86,
          0.38,
        )
        pushSeg(
          liftHit[0] - u[0] * d,
          liftHit[1] - u[1] * d,
          liftHit[2] - u[2] * d,
          liftHit[0] + u[0] * d,
          liftHit[1] + u[1] * d,
          liftHit[2] + u[2] * d,
          1.0,
          0.86,
          0.38,
        )
      }
    }

    rayGeo.setDrawRange(0, segCount * 2)
    if (segCount > 0) {
      rayGeo.attributes.position.needsUpdate = true
      rayGeo.attributes.color.needsUpdate = true
    }
    glareLines.visible = segCount > 0
  }

  function update(state, room, spec = {}, sunFrame = null, visible = true) {
    // Keep glareLines parented beside mesh in world space so mesh.scale (W, 1, D) does not distort 3D rays.
    if (mesh.parent && glareLines.parent !== mesh.parent) {
      mesh.parent.add(glareLines)
    }
    if (!visible || !state?.points?.tv || !room) {
      mesh.visible = false
      glareLines.visible = false
      return
    }
    const dims = room.dims ?? room
    const W = dims.W || 4.9,
      D = dims.D || 5.34
    const openings = dims.openings || []
    rebuildFloorQuad(W, D)

    const face = screenFrame(state)
    uniforms.uTvOrigin.value.fromArray(face.origin)
    uniforms.uTvRight.value.fromArray(face.right)
    uniforms.uTvUp.value.fromArray(face.up)
    uniforms.uTvNormal.value.fromArray(face.normal)

    const [activeW, activeH] = activeContentSize(spec, state.contentAspect)
    uniforms.uActiveSize.value.set(activeW, activeH)
    uniforms.uEyeY.value = Number.isFinite(state.eye) ? state.eye : 1.06
    uniforms.uHorizontalPixels.value = state.sourcePixels || 3840

    const tier = state.immersionTier || 'mixed'
    if (tier === 'casual') uniforms.uFovBand.value.set(25, 34)
    else if (tier === 'cinema') uniforms.uFovBand.value.set(36, 48)
    else uniforms.uFovBand.value.set(30, 40)

    const optics = panelParameters(spec, state)
    uniforms.uOffAxisExp.value = optics.offAxisExp
    uniforms.uLInf.value = optics.lInf
    uniforms.uVaGammaShift.value = optics.vaGammaShift
    uniforms.uFresnelR0.value = optics.fresnelR0
    uniforms.uCoatingRough.value = optics.coatingRough
    uniforms.uAngularBlurRad.value = optics.angularBlurRad
    uniforms.uRhoDiff.value = optics.rhoDiff
    uniforms.uPanelNits.value = optics.panelNits

    // Resolve window apertures & solar lighting whether or not Sun tab has been opened.
    const rawLight = sunFrame?.light ?? sunFrame
    const coverings =
      rawLight?.coverings ?? coveringsFor({ openings }, state.coverings, !room.plan && !dims.custom)
    const fallbackOpenings = daylightOpenings({ openings }, coverings)
    const light = rawLight?.panes ? rawLight : fallbackOpenings

    const glass = openings
      .map((o, i) => ({ ...o, i }))
      .filter((o) => glazed(o))
      .slice(0, MAX_PANES)

    uniforms.uNumGlass.value = glass.length
    for (let i = 0; i < MAX_PANES; i++) {
      const o = glass[i]
      if (!o) {
        uniforms.uPaneSide.value[i] = 0
        continue
      }
      const pane = light.panes?.[o.i] ?? o
      const bounds = pane.clear ?? pane
      uniforms.uPaneBounds.value[i].set(
        bounds.near ?? 0,
        bounds.far ?? 0,
        bounds.bottom ?? 0,
        bounds.top ?? 2.1,
      )
      uniforms.uMullion.value[i].set(bounds.bar ?? -1, bounds.half ?? 0)
      uniforms.uPaneSide.value[i] =
        pane.blocked || light.closed?.includes(o.i)
          ? 0
          : 1 + ['back', 'right', 'front', 'left'].indexOf(o.side)
    }

    let skyExposure = 0.55
    let solarAtten = 0
    if (rawLight && typeof rawLight.alt === 'number') {
      skyExposure = rawLight.mode === 'night' ? 0 : clamp((rawLight.alt + 6) / 14, 0, 1)
      if (rawLight.mode === 'sun' && rawLight.alt > 0) {
        const az = rawLight.az * rad,
          alt = rawLight.alt * rad
        solarAtten = solarAttenuation(rawLight.alt)
        uniforms.uSolarRay.value.set(
          Math.sin(az) * Math.cos(alt),
          Math.sin(alt),
          -Math.cos(az) * Math.cos(alt),
        )
      } else {
        uniforms.uSolarRay.value.set(0, 0, 0)
      }
    } else {
      uniforms.uSolarRay.value.set(0, 0, 0)
    }
    uniforms.uSkyExposure.value = skyExposure
    uniforms.uSolarAtten.value = solarAtten

    // Tall non-seating cabinets/bookcases that cast a sightline shadow across the floor.
    let blockerCount = 0
    const eyeY = uniforms.uEyeY.value
    if (state.points) {
      for (const [id, p] of Object.entries(state.points)) {
        if (blockerCount >= MAX_BLOCKERS) break
        if (id === 'tv' || p.hide || p.kind || id === state.sofa) continue
        if ((p.y || 0) + (p.h || 0) < eyeY - 0.08) continue
        if ((p.w || 0) < 0.18 || (p.d || 0) < 0.18) continue
        const radius = 0.42 * Math.min(p.w, p.d)
        uniforms.uBlockers.value[blockerCount].set(p.x, p.z, radius, p.h)
        blockerCount++
      }
    }
    uniforms.uNumBlockers.value = blockerCount

    // Determine active viewer eye for 3D specular glare rays.
    let eyePos = sunFrame?.eye
    if (!Array.isArray(eyePos) || eyePos.length < 3) {
      const chair = state.points[state.sofa]
      const xy = chair ? local(chair, state.offset || 0, -0.09) : [W * 0.5, D * 0.65]
      eyePos = [xy[0], eyeY, xy[1]]
    }

    mesh.visible = true
    updateGlareRays(state, { W, D }, face, activeW, activeH, light, glass, eyePos, skyExposure)
  }

  function dispose() {
    glareLines.removeFromParent()
    mesh.removeFromParent()
    geometry.dispose()
    material.dispose()
    rayGeo.dispose()
    rayMat.dispose()
  }

  return { mesh, glareLines, update, dispose }
}
