import * as T from 'three'
import { clamp, rad, screenFrame } from './study.mjs'
import { coveringsFor, daylightOpenings, glazed } from './window-light.js'
import { panelOpticsFor, solarAttenuation } from './photometry.mjs'
import { pictureGain, REFERENCE_PANEL_NITS } from './lighting.js'

// Unified camera-synchronized physical panel BRDF & active display shader.
// Drives 3D off-axis luminance, VA shadow-gamma shift, Schlick Fresnel window
// & 0.533-deg solar disc glare (with distance-scaled t * angularBlurRad),
// diffuse ambient black-level elevation (rhoDiff / pi * E_panel), UHD/PPD
// pixel structure, and live A/B split-screen panel comparison directly from
// the active camera ray on every frame (eliminating Sun-tab jumps and Walk desync).
const header = /* glsl */ `
varying vec3 roomPos;
varying vec2 panelPixel;
varying vec2 panelNormUv;

#ifdef TV_COMPARISON
uniform vec3 sampleEye;
uniform sampler2D sampleGarden;
#endif
uniform vec3 displayNormal;
uniform vec3 displayRight;
uniform vec3 displayOrigin;
uniform vec3 solarRay;
uniform vec2 boundsXZ;
uniform vec4 paneBounds[24];
uniform vec2 mullion[24];
uniform float paneSide[24];
uniform int numGlass;

uniform float skyExposure;
uniform float solarAtten;
uniform float openFraction;
uniform float roomLampFlux;
uniform float tvPowered;
uniform float sourcePixels;
uniform float acuityPreview;

// optics1: (cosPower, lInf, gammaShift45, displayNitsScale)
// optics2: (R0, rhoDiff, angularBlurRad, haze)
// optics3: (nativeBlackLinear, ipsGlowLinear, haloFactor, polarizerFlag)
uniform vec4 optics1, optics2, optics3;
uniform float abSplit;
uniform vec4 abOptics1, abOptics2, abOptics3;

// Integrate over a finite opening. A matte reflection softens both edges and
// fades away as the blind closes, even when the blur exceeds the aperture.
float stripCoverage(float q, float lo, float hi, float blur) {
  return max(0.0, smoothstep(-blur, blur, q - lo) - smoothstep(-blur, blur, q - hi));
}
float throughPaneDist(vec3 p, vec3 ray, float angularBlur, out float hitDist) {
  float tx = abs(ray.x) < 0.000001 ? 1000000.0 : ((ray.x < 0.0 ? 0.0 : boundsXZ.x) - p.x) / ray.x;
  float tz = abs(ray.z) < 0.000001 ? 1000000.0 : ((ray.z < 0.0 ? 0.0 : boundsXZ.y) - p.z) / ray.z;
  float t = min(tx, tz);
  hitDist = max(t, 0.000000);
  if (t <= 0.000100) return 0.000000;
  vec3 q = p + t * ray;
  float side = tx < tz ? (ray.x < 0.0 ? 4.0 : 2.0) : (ray.z < 0.0 ? 1.0 : 3.0);
  float u = tx < tz ? (side > 3.5 ? boundsXZ.y - q.z : q.z) : (side > 2.5 ? boundsXZ.x - q.x : q.x);
  float blur = max(0.008000, t * angularBlur);
  float visible = 0.000000;
  for (int i = 0; i < 24; i++) {
    if (i >= numGlass) break;
    if (abs(side - paneSide[i]) > 0.250000) continue;
    vec4 rect = paneBounds[i];
    vec2 bar = mullion[i];
    float left = stripCoverage(u, rect.x, min(rect.y, bar.x - bar.y), blur);
    float right = stripCoverage(u, max(rect.x, bar.x + bar.y), rect.y, blur);
    visible += (left + right) * stripCoverage(q.y, rect.z, rect.w, blur);
  }
  return min(visible, 1.0);
}

vec3 panelDiffuseIrradiance(vec3 p, vec3 n) {
  vec3 E = vec3(0.000000);
  if (skyExposure > 0.000100) {
    for (int i = 0; i < 24; i++) {
      if (i >= numGlass) break;
      float side = paneSide[i];
      if (side < 0.500000) continue;
      vec4 rect = paneBounds[i];
      vec2 bar = mullion[i];
      float blocked = max(0.0, min(rect.y, bar.x + bar.y) - max(rect.x, bar.x - bar.y));
      float w = max(0.0, rect.y - rect.x - blocked);
      float h = max(0.000000, rect.w - rect.z);
      float area = w * h;
      if (area <= 0.000100) continue;
      float uMid = 0.500000 * (rect.x + rect.y);
      float yMid = 0.500000 * (rect.z + rect.w);
      vec3 winPos;
      vec3 winAxis;
      if (side < 1.500000) {
        winPos = vec3(uMid, yMid, 0.000000);
        winAxis = vec3(0.000000, 0.000000, 1.000000);
      } else if (side < 2.500000) {
        winPos = vec3(boundsXZ.x, yMid, uMid);
        winAxis = vec3(-1.000000, 0.000000, 0.000000);
      } else if (side < 3.500000) {
        winPos = vec3(boundsXZ.x - uMid, yMid, boundsXZ.y);
        winAxis = vec3(0.000000, 0.000000, -1.000000);
      } else {
        winPos = vec3(0.000000, yMid, boundsXZ.y - uMid);
        winAxis = vec3(1.000000, 0.000000, 0.000000);
      }
      vec3 toWin = winPos - p;
      float d2 = dot(toWin, toWin) + area * 0.180000 + 0.020000;
      float invD = inversesqrt(d2);
      float outCos = max(0.000000, dot(-toWin, winAxis) * invD);
      float inCos = max(0.000000, dot(toWin, n) * invD);
      // Direct window sky view factor + room multi-bounce diffuse sky equilibrium.
      float directFactor = outCos * (0.220000 + 0.780000 * inCos) * area / (3.141593 * d2 + area);
      float roomBounce = 0.115000 * area / (boundsXZ.x * boundsXZ.y + 4.000000);
      E += skyExposure * (directFactor * 36.000000 + roomBounce * 28.000000) * vec3(0.860000, 0.930000, 1.040000);
    }
    if (solarAtten > 0.000100 && openFraction > 0.000100) {
      E += solarAtten * openFraction * 5.200000 * vec3(1.050000, 0.940000, 0.800000);
    }
  }
  if (roomLampFlux > 0.000100) {
    E += roomLampFlux * 1.450000 * vec3(1.000000, 0.740000, 0.460000);
  }
  return E;
}
`

const opticsChunk = /* glsl */ `
// PANEL_EMISSION_START
bool usePanelB = (abSplit > 0.001000 && abSplit < 0.999000 && panelNormUv.x >= abSplit);
vec4 op1 = usePanelB ? abOptics1 : optics1;
vec4 op2 = usePanelB ? abOptics2 : optics2;
vec4 op3 = usePanelB ? abOptics3 : optics3;
float panelActiveR0 = op2.x;
float panelActiveHaze = op2.w;

// Resolution-scaled pixel grid & acuity preview.
vec2 activeGrid = panelNormUv * vec2(sourcePixels, sourcePixels * 0.562500);
vec2 pxFoot = max(abs(dFdx(activeGrid)), abs(dFdy(activeGrid)));
float resolvable = 1.000000 - smoothstep(0.160000, 0.480000, max(pxFoot.x, pxFoot.y));
if (acuityPreview > 0.500000) {
  resolvable = max(resolvable, 0.650000 * (1.000000 - smoothstep(0.450000, 1.350000, max(pxFoot.x, pxFoot.y))));
}
if (resolvable > 0.000100) {
  vec2 gap = abs(fract(activeGrid) - 0.500000);
  outgoingLight *= 1.000000 - 0.220000 * resolvable * smoothstep(0.410000, 0.500000, max(gap.x, gap.y));
}

// Active camera ray in both perspective (Seat, Walk, Tour) and orthographic (3D room) modes.
#ifdef TV_COMPARISON
vec3 incident = normalize(roomPos - sampleEye);
#else
vec3 incident = isOrthographic
  ? normalize(-vec3(viewMatrix[0].z, viewMatrix[1].z, viewMatrix[2].z))
  : normalize(roomPos - cameraPosition);
#endif
float facing = dot(-incident, displayNormal);
float cosTheta3D = clamp(facing, 0.000000, 1.000000);

// Scale active emission by real panel SDR luminance ratio.
outgoingLight *= op1.w;

// Off-axis VA shadow-gamma washout & LCD native black / IPS glow when panel backlight is powered.
if (tvPowered > 0.000100) {
  if (op1.z < 0.995000) {
    float offT = clamp((1.000000 - cosTheta3D) / 0.292893, 0.000000, 1.350000);
    float gammaExp = clamp(1.000000 + (op1.z - 1.000000) * min(1.000000, offT * 0.850000 + offT * offT * 0.150000), 0.480000, 1.000000);
    outgoingLight = pow(max(outgoingLight, vec3(0.000000)), vec3(gammaExp));
  }
  float offOne = 1.000000 - cosTheta3D;
  float lcdLeak = op3.x * (1.000000 + 2.200000 * pow(offOne, 1.500000)) + op3.y * offOne * offOne;
  // Subtle local-dimming halo lift around bright regions on Mini-LED / LCD panels.
  float localHalo = op3.z * dot(outgoingLight, vec3(0.212600, 0.715200, 0.072200)) * 0.018000;
  outgoingLight += vec3(0.880000, 0.920000, 1.040000) * (lcdLeak + localHalo) * min(tvPowered, 1.000000);
}

// True 3D polar off-axis luminance curve: lInf + (1 - lInf) * cos^p(theta3D).
float offAxisGain = op1.y + (1.000000 - op1.y) * pow(max(cosTheta3D, 0.000100), op1.x);
outgoingLight *= offAxisGain;

if (facing > 0.000100) {
  // Energy-conserving Schlick Fresnel for front optical coating.
  float fresnel = panelActiveR0 + (1.000000 - panelActiveR0) * pow(1.000000 - cosTheta3D, 5.000000);

  // Specular window & true 0.533-deg (0.00465 rad half-angle) solar disc reflection.
  if (skyExposure > 0.000100) {
    vec3 mirrored = reflect(incident, displayNormal);
    float hitT = 0.000000;
    float pane = throughPaneDist(roomPos, mirrored, max(0.004500, op2.z), hitT);
    // Broadened anti-glare coatings spread peak specular luminance over a wider solid angle.
    float peakSpread = 1.000000 / (1.000000 + 18.000000 * op2.z);
    vec3 windowSky = vec3(0.720000, 0.860000, 1.020000) * (1.450000 * skyExposure);
    #ifdef TV_COMPARISON
      // The room has a live mirror pass. The isolated sample can reuse the same
      // outdoor panorama and soften the reflected detail with the coating.
      vec2 skyUV = vec2(.5 + atan(mirrored.z,mirrored.x)*.159155, .5 + asin(clamp(mirrored.y,-1.,1.))*.31831);
      vec3 garden = textureLod(sampleGarden, skyUV, .6 + 5.6 * op2.w).rgb;
      windowSky *= mix(vec3(1.), clamp(garden*2.8, .06, 1.65), .72 - .43*op2.w);
    #endif
    outgoingLight += windowSky * pane * fresnel * (0.320000 + 0.680000 * peakSpread);

    if (solarAtten > 0.000100 && length(solarRay) > 0.500000) {
      float sunHitT = 0.000000;
      float sunCos = max(0.000000, dot(solarRay, displayNormal));
      float directLit = sunCos > 0.000000 ? throughPaneDist(roomPos, solarRay, 0.008000, sunHitT) : 0.000000;
      float angSep = acos(clamp(dot(normalize(mirrored), normalize(solarRay)), -1.000000, 1.000000));
      float discRadius = 0.004650 + op2.z * 0.650000;
      float gleam = (1.000000 - smoothstep(discRadius * 0.720000, discRadius * 1.850000, angSep)) * pane;
      vec3 sunTint = mix(vec3(1.000000, 0.640000, 0.340000), vec3(1.000000, 0.910000, 0.740000), solarAtten);
      outgoingLight += sunTint * solarAtten * (
        directLit * sunCos * (op2.y / 3.141593) * 18.000000 +
        gleam * fresnel * mix(85.000000, 8.500000, panelActiveHaze)
      );
    }
  }

  // Diffuse ambient black-level backscatter: (rhoDiff / pi) * E_panel(p, n_TV).
  // Polarizer-free QD-OLED (polarizerFlag < 0.5) exhibits characteristic faint magenta-neutral quantum-dot backscatter.
  vec3 Epanel = panelDiffuseIrradiance(roomPos, displayNormal);
  vec3 substrateTint = mix(vec3(1.065000, 0.955000, 1.045000), vec3(0.980000, 0.990000, 1.020000), op3.w);
  outgoingLight += (op2.y / 3.141593) * Epanel * substrateTint;
}

// Crisp A/B split-screen comparison wipe divider line on the 3D TV.
if (abSplit > 0.001000 && abSplit < 0.999000) {
  float uvFw = max(fwidth(panelNormUv.x), 0.000800);
  float splitLine = 1.000000 - smoothstep(uvFw * 0.850000, uvFw * 2.100000, abs(panelNormUv.x - abSplit));
  outgoingLight = mix(outgoingLight, vec3(0.920000, 0.950000, 1.000000), splitLine * 0.880000);
}
#include <opaque_fragment>`

function packOptics(modelOrClass, v1, v2, v3) {
  const op = panelOpticsFor(modelOrClass)
  const nitsScale = clamp(op.sdrNits / REFERENCE_PANEL_NITS, 0.58, 2.45)
  v1.set(op.cosPower, op.lInf, op.gammaShift45, nitsScale)
  v2.set(op.R0, op.rhoDiff, op.angularBlurRad, op.haze)
  v3.set(op.nativeBlackNits / 200, op.ipsGlowNits / 200, op.haloFactor, op.polarizer ? 1 : 0)
  return op
}

export function bindDisplays(scene, dims, previewGarden = null) {
  const { W, D, openings } = dims
  const glass = openings
    .map((o, i) => ({ ...o, i }))
    .filter((o) => glazed(o))
    .slice(0, 24)

  const U = {
    displayNormal: { value: new T.Vector3(0, 0, 1) },
    displayRight: { value: new T.Vector3(1, 0, 0) },
    displayOrigin: { value: new T.Vector3() },
    solarRay: { value: new T.Vector3() },
    boundsXZ: { value: new T.Vector2(W, D) },
    numGlass: { value: glass.length },
    paneBounds: {
      value: Array.from({ length: 24 }, (_, i) => {
        const o = glass[i]
        return o ? new T.Vector4(o.near, o.far, o.bottom ?? 0, o.top) : new T.Vector4()
      }),
    },
    paneSide: { value: new Float32Array(24) },
    mullion: { value: Array.from({ length: 24 }, () => new T.Vector2(-1, 0)) },
    skyExposure: { value: 1 },
    solarAtten: { value: 0 },
    openFraction: { value: 0.65 },
    roomLampFlux: { value: 1 },
    tvPowered: { value: 1 },
    sourcePixels: { value: 3840 },
    acuityPreview: { value: 0 },
    optics1: { value: new T.Vector4(1.0, 0.12, 1.0, 1.0) },
    optics2: { value: new T.Vector4(0.015, 0.0015, 0.0045, 0.0) },
    optics3: { value: new T.Vector4(0.0, 0.0, 0.0, 1.0) },
    abSplit: { value: -1 },
    abOptics1: { value: new T.Vector4(1.0, 0.12, 1.0, 1.0) },
    abOptics2: { value: new T.Vector4(0.015, 0.0015, 0.0045, 0.0) },
    abOptics3: { value: new T.Vector4(0.0, 0.0, 0.0, 1.0) },
    // Retained for backward compatibility with external uniform readers.
    abOptics: { value: new T.Vector4(0.015, 0.0015, 0.0045, 0.0) },
  }
  if (previewGarden) {
    U.sampleEye = { value: new T.Vector3() }
    U.sampleGarden = previewGarden
  }
  scene.userData.displayUniforms = U

  const defaultCoverings = coveringsFor(dims, null, !dims.custom)

  scene.traverse((o) => {
    const m = o.material
    if (m?.name !== 'OLED landscape') return
    if (previewGarden) m.defines = { ...m.defines, TV_COMPARISON: 1 }
    m.customProgramCacheKey = () => (previewGarden ? 'comparison-brdf-3' : 'room-display-brdf-3')
    m.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, U)
      shader.vertexShader =
        'varying vec3 roomPos; varying vec2 panelPixel; varying vec2 panelNormUv;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
    roomPos = (modelMatrix * vec4(transformed, 1.000000)).xyz;
    panelNormUv = uv;
    panelPixel = uv * vec2(3840.000000, 2160.000000);`,
        )
      shader.fragmentShader =
        header + shader.fragmentShader.replace('#include <opaque_fragment>', opticsChunk)
    }
    m.needsUpdate = true
  })

  return (state, p = {}, frame = null) => {
    if (!state?.points?.tv) return
    const face = screenFrame(state)
    if (previewGarden) U.sampleEye.value.fromArray(frame.eye)
    U.displayNormal.value.fromArray(face.normal)
    U.displayRight.value.fromArray(face.right)
    U.displayOrigin.value.fromArray(face.origin)
    U.boundsXZ.value.set(W, D)

    const primarySpec = state.panelClass ? { ...p, panelClass: state.panelClass } : p
    const opA = packOptics(primarySpec, U.optics1.value, U.optics2.value, U.optics3.value)

    // Support live 3D A/B split-screen comparison across any state convention.
    const rawSplit =
      typeof state.abSplit === 'number'
        ? state.abSplit
        : typeof state.splitWipe === 'number'
          ? state.splitWipe
          : typeof state.compareWipe === 'number'
            ? state.compareWipe
            : state.abCompare || state.abEnabled
              ? 0.5
              : -1
    const splitActive = rawSplit > 0.001 && rawSplit < 0.999
    U.abSplit.value = splitActive ? rawSplit : -1
    if (splitActive) {
      const altTarget =
        state.abOptics ||
        state.abModel ||
        state.abPanelClass ||
        state.modelB ||
        state.compareModel ||
        (opA.id === 'woled-glossy' ? 'qdoled-matte' : 'woled-glossy')
      packOptics(altTarget, U.abOptics1.value, U.abOptics2.value, U.abOptics3.value)
      U.abOptics.value.copy(U.abOptics2.value)
    }

    U.tvPowered.value = pictureGain(state.tvBrightness ?? 65)
    U.roomLampFlux.value = state.roomLights !== false ? 1 : 0
    U.sourcePixels.value = state.sourcePixels || (state.contentMode === '1080p' ? 1920 : 3840)
    U.acuityPreview.value =
      state.acuityPreview || state.contentMode === 'acuity' || state.contentAspect === 'acuity'
        ? 1
        : 0

    const light =
      frame?.light ??
      daylightOpenings(
        dims,
        state.coverings ? coveringsFor(dims, state.coverings, !dims.custom) : defaultCoverings,
      )
    U.openFraction.value = light.openArea ?? 0

    if (frame?.light) {
      const l = frame.light
      const az = l.az * rad,
        alt = l.alt * rad
      U.skyExposure.value =
        l.mode === 'night' ? 0 : l.mode === 'day' ? 1 : clamp(((l.alt ?? 30) + 6) / 12, 0, 1)
      if (l.mode === 'sun' && l.alt > 0) {
        U.solarRay.value.set(
          Math.sin(az) * Math.cos(alt),
          Math.sin(alt),
          -Math.cos(az) * Math.cos(alt),
        )
        U.solarAtten.value = solarAttenuation(l.alt)
      } else {
        U.solarRay.value.set(0, 0, 0)
        U.solarAtten.value = 0
      }
    } else {
      // Match daytime diffuse window exposure prior to opening Sun tab so zero brightness jump occurs.
      U.skyExposure.value = 1
      U.solarRay.value.set(0, 0, 0)
      U.solarAtten.value = 0
    }

    glass.forEach((o, i) => {
      const pane = light.panes?.[o.i] ?? o
      const bounds = pane.clear ?? pane
      U.paneBounds.value[i].set(
        bounds.near ?? 0,
        bounds.far ?? 0,
        bounds.bottom ?? 0,
        bounds.top ?? 2.1,
      )
      U.mullion.value[i].set(bounds.bar ?? -1, bounds.half ?? 0)
      U.paneSide.value[i] =
        pane.blocked || light.closed?.includes(o.i)
          ? 0
          : 1 + ['back', 'right', 'front', 'left'].indexOf(o.side)
    })
  }
}
