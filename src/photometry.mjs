// Shared physical optics, photometry, atmospheric extinction, perceptual
// tone-transfer (SMPTE ST.2084 PQ / Stevens / CIELAB L*) and retinal acuity
// primitives across WebGL shaders, room daylight analysis, and UI comparisons.

const DEG_TO_RAD = Math.PI / 180

const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x))

function fitCosPower(loss45Pct, lInf) {
  const target45 = clamp(1 - loss45Pct / 100, lInf + 0.005, 0.999)
  const ratio = (target45 - lInf) / Math.max(1e-6, 1 - lInf)
  return Math.max(0.05, Math.log(ratio) / Math.log(Math.SQRT1_2))
}

function makePanelClass(spec) {
  const cosPower = fitCosPower(spec.loss45, spec.lInf)
  return Object.freeze({ ...spec, panelClass: spec.id, cosPower })
}

export const PANEL_CLASSES = Object.freeze({
  'woled-glossy': makePanelClass({
    id: 'woled-glossy',
    label: 'WOLED · Glossy (Polarized)',
    tech: 'WOLED · glossy',
    polarizer: true,
    R0: 0.015,
    rhoDiff: 0.0015,
    angularBlurRad: 0.0045,
    haze: 0.0,
    loss45: 30,
    lInf: 0.12,
    nativeBlackNits: 0.0,
    ipsGlowNits: 0.0,
    gammaShift45: 1.0,
    haloFactor: 0.0,
    sdrNits: 480,
    fullNits: 240,
    hdrNits: 1800,
  }),
  // Matte polarized OLED proxy. Share the matte lobe with the existing
  // Glare Free class. Diffuse lift and full-field limit are estimates, not
  // a measurement or a claim about the panel supplied in a particular market.
  'woled-matte': makePanelClass({
    id: 'woled-matte',
    label: 'WOLED · Matte (estimate)',
    tech: 'OLED · matte',
    polarizer: true,
    R0: 0.004,
    rhoDiff: 0.0065,
    angularBlurRad: 0.115,
    haze: 1,
    loss45: 31,
    lInf: 0.12,
    nativeBlackNits: 0,
    ipsGlowNits: 0,
    gammaShift45: 1,
    haloFactor: 0,
    sdrNits: 226,
    fullNits: 195,
    hdrNits: 1497,
  }),
  'qdoled-matte': makePanelClass({
    id: 'qdoled-matte',
    label: 'QD-OLED · Matte (Glare-Free)',
    tech: 'QD-OLED · matte',
    polarizer: false,
    R0: 0.004,
    rhoDiff: 0.018,
    angularBlurRad: 0.115,
    haze: 1.0,
    loss45: 10,
    lInf: 0.12,
    nativeBlackNits: 0.0,
    ipsGlowNits: 0.0,
    gammaShift45: 1.0,
    haloFactor: 0.0,
    sdrNits: 253,
    fullNits: 210,
    hdrNits: 2721,
  }),
  'qdoled-glossy': makePanelClass({
    id: 'qdoled-glossy',
    label: 'QD-OLED · Glossy',
    tech: 'QD-OLED · glossy',
    polarizer: false,
    R0: 0.013,
    rhoDiff: 0.011,
    angularBlurRad: 0.005,
    haze: 0.04,
    loss45: 12,
    lInf: 0.12,
    nativeBlackNits: 0.0,
    ipsGlowNits: 0.0,
    gammaShift45: 1.0,
    haloFactor: 0.0,
    sdrNits: 340,
    fullNits: 245,
    hdrNits: 2400,
  }),
  'miniled-va': makePanelClass({
    id: 'miniled-va',
    label: 'Mini-LED · VA Satin',
    tech: 'Mini-LED · VA LCD',
    polarizer: true,
    R0: 0.018,
    rhoDiff: 0.0065,
    angularBlurRad: 0.032,
    haze: 0.38,
    loss45: 83,
    lInf: 0.05,
    nativeBlackNits: 0.025,
    ipsGlowNits: 0.0,
    gammaShift45: 0.62,
    haloFactor: 0.18,
    sdrNits: 850,
    fullNits: 720,
    hdrNits: 2200,
  }),
  'ips-matte': makePanelClass({
    id: 'ips-matte',
    label: 'IPS / ADS LCD · Matte',
    tech: 'IPS LCD · matte',
    polarizer: true,
    R0: 0.008,
    rhoDiff: 0.012,
    angularBlurRad: 0.085,
    haze: 0.78,
    loss45: 48,
    lInf: 0.08,
    nativeBlackNits: 0.18,
    ipsGlowNits: 0.45,
    gammaShift45: 0.88,
    haloFactor: 0.3,
    sdrNits: 420,
    fullNits: 400,
    hdrNits: 650,
  }),
})

function inferClassKey(modelOrClass) {
  if (!modelOrClass) return 'woled-glossy'
  if (typeof modelOrClass === 'string') {
    if (Object.hasOwn(PANEL_CLASSES, modelOrClass)) return modelOrClass
    const s = modelOrClass.toUpperCase()
    if (s.includes('S90H')) return 'woled-matte'
    if (s.includes('S95')) return 'qdoled-matte'
    if (s.includes('S90') || s.includes('A95')) return 'qdoled-glossy'
    if (s.includes('IPS') || s.includes('QN85') || s.includes('QN90B')) return 'ips-matte'
    if (
      s.includes('QN') ||
      s.includes('Q7') ||
      s.includes('DU9') ||
      s.includes('MINI') ||
      s.includes('VA')
    )
      return 'miniled-va'
    return 'woled-glossy'
  }
  if (modelOrClass.panelClass && Object.hasOwn(PANEL_CLASSES, modelOrClass.panelClass))
    return modelOrClass.panelClass
  const tag = [modelOrClass.series, modelOrClass.model, modelOrClass.tech, modelOrClass.panelFinish]
    .filter(Boolean)
    .join(' ')
    .toUpperCase()
  if (tag.includes('S90H') || (tag.includes('WOLED') && tag.includes('MATTE'))) return 'woled-matte'
  if (tag.includes('S95') || (tag.includes('QD-OLED') && tag.includes('MATTE')))
    return 'qdoled-matte'
  if (tag.includes('S90') || tag.includes('QD-OLED')) return 'qdoled-glossy'
  if (tag.includes('IPS')) return 'ips-matte'
  if (
    tag.includes('MINI') ||
    tag.includes('VA') ||
    tag.includes('LCD') ||
    tag.includes('QN') ||
    tag.includes('Q7') ||
    tag.includes('DU9')
  )
    return 'miniled-va'
  return 'woled-glossy'
}

export function panelOpticsFor(modelOrClass) {
  const key = inferClassKey(modelOrClass)
  const base = PANEL_CLASSES[key]
  if (!modelOrClass || typeof modelOrClass === 'string') return base
  if (
    modelOrClass.nativePanelClass &&
    modelOrClass.panelClass &&
    modelOrClass.panelClass !== modelOrClass.nativePanelClass
  )
    return base
  const loss45 = Number.isFinite(modelOrClass.loss45) ? modelOrClass.loss45 : base.loss45
  const sdrNits = Number.isFinite(modelOrClass.nits?.[0])
    ? modelOrClass.nits[0]
    : Number.isFinite(modelOrClass.sdrNits)
      ? modelOrClass.sdrNits
      : base.sdrNits
  const hdrNits = Number.isFinite(modelOrClass.nits?.[1])
    ? modelOrClass.nits[1]
    : Number.isFinite(modelOrClass.hdrNits)
      ? modelOrClass.hdrNits
      : base.hdrNits
  const fullNits = Number.isFinite(modelOrClass.fullNits)
    ? modelOrClass.fullNits
    : Math.min(sdrNits, base.fullNits)
  const rhoDiff = Number.isFinite(modelOrClass.rhoDiff) ? modelOrClass.rhoDiff : base.rhoDiff
  const R0 = Number.isFinite(modelOrClass.R0) ? modelOrClass.R0 : base.R0
  const lInf = Number.isFinite(modelOrClass.lInf) ? modelOrClass.lInf : base.lInf
  return {
    ...base,
    loss45,
    lInf,
    cosPower: fitCosPower(loss45, lInf),
    sdrNits,
    fullNits,
    hdrNits,
    rhoDiff,
    R0,
  }
}

// Kasten & Young (1989) relative optical air mass AM(alpha).
// Horizon AM(0 deg) ~ 37.92; zenith AM(90 deg) ~ 1.00.
export function airMass(altDeg) {
  if (!Number.isFinite(altDeg) || altDeg <= 0) return 37.9196
  const a = Math.min(90, altDeg)
  const denom = Math.sin(a * DEG_TO_RAD) + 0.50572 * Math.pow(a + 6.07995, -1.6364)
  return 1 / Math.max(1e-4, denom)
}

// Meinel clear-sky Direct Normal Irradiance attenuation normalized to 1.0 at zenith (AM = 1).
// At 5 deg solar altitude (AM = 10.32), attenuation is 0.2521 (25.2% of zenith).
export function solarAttenuation(altDeg) {
  if (!Number.isFinite(altDeg) || altDeg <= 0) return 0
  const am = airMass(altDeg)
  const meinel = Math.pow(0.7, Math.pow(am, 0.678)) / 0.7
  const horizonRamp = altDeg < 0.25 ? altDeg / 0.25 : 1
  return clamp(meinel * horizonRamp, 0, 1)
}

// Schlick's Fresnel reflectance R(theta) = R0 + (1 - R0) * (1 - cosTheta)^5.
export function schlickFresnel(cosTheta, R0 = 0.015) {
  const c = clamp(Number.isFinite(cosTheta) ? cosTheta : 1, 0, 1)
  const r0 = clamp(Number.isFinite(R0) ? R0 : 0.015, 0, 1)
  const oneMinusC = 1 - c
  const p5 = oneMinusC * oneMinusC * oneMinusC * oneMinusC * oneMinusC
  return r0 + (1 - r0) * p5
}

// 3D polar off-axis relative luminance L(theta_3D) / L_0.
export function offAxisLuminance(cosTheta3D, modelOrClass) {
  const optics = panelOpticsFor(modelOrClass)
  const c = clamp(Number.isFinite(cosTheta3D) ? cosTheta3D : 1, 0, 1)
  return optics.lInf + (1 - optics.lInf) * Math.pow(c, optics.cosPower)
}

// Off-axis shadow gamma multiplier (1.0 on-axis; drops toward gammaShift45 on VA LCDs).
export function offAxisGamma(cosTheta3D, modelOrClass) {
  const optics = panelOpticsFor(modelOrClass)
  const c = clamp(Number.isFinite(cosTheta3D) ? cosTheta3D : 1, 0, 1)
  const t = clamp((1 - c) / (1 - Math.SQRT1_2), 0, 1.35)
  return clamp(1 + (optics.gammaShift45 - 1) * Math.min(1, t * 0.85 + t * t * 0.15), 0.45, 1)
}

// SMPTE ST.2084 Perceptual Quantizer (PQ) electro-optical transfer inverse [0..1] for L in nits.
export function nitsToPQ(nits) {
  const y = clamp((Number.isFinite(nits) ? nits : 0) / 10000, 0, 1)
  if (y <= 0) return 0
  const m1 = 2610 / 16384
  const m2 = (2523 / 4096) * 128
  const c1 = 3424 / 4096
  const c2 = (2413 / 4096) * 32
  const c3 = (2392 / 4096) * 32
  const ym = Math.pow(y, m1)
  return Math.pow((c1 + c2 * ym) / (1 + c3 * ym), m2)
}

// CIELAB perceptual lightness L* [0..100] relative to an adaptation white luminance.
export function nitsToLstar(nits, whiteNits = 203) {
  const yn = clamp(
    (Number.isFinite(nits) ? Math.max(0, nits) : 0) / Math.max(1e-4, whiteNits),
    0,
    50,
  )
  const eps = 216 / 24389
  const kappa = 24389 / 27
  const f = yn > eps ? Math.cbrt(yn) : (kappa * yn + 16) / 116
  return Math.max(0, 116 * f - 16)
}

// Photometric Ambient Contrast Ratio:
// ACR = (L_peak(APL, theta3D) + L_refl) / (L_black0(theta3D) + (rho_diff / pi) * E_v + L_spec)
export function computeACR({
  sdrNits,
  ambientLux = 0,
  specularNits = 0,
  cosTheta3D = 1,
  apl,
  modelOrClass,
} = {}) {
  const optics = panelOpticsFor(modelOrClass)
  const c = clamp(Number.isFinite(cosTheta3D) ? cosTheta3D : 1, 0, 1)
  const windowNits = Number.isFinite(sdrNits) && sdrNits > 0 ? sdrNits : optics.sdrNits
  let baseNits = windowNits
  if (Number.isFinite(apl)) {
    const t = clamp((apl - 0.1) / 0.9, 0, 1)
    baseNits = windowNits + (Math.min(windowNits, optics.fullNits) - windowNits) * t
  }
  const peakNits = baseNits * offAxisLuminance(c, optics)
  const off = 1 - c
  const nativeBlack =
    optics.nativeBlackNits * (1 + (optics.id === 'miniled-va' ? 2.2 : 0) * Math.pow(off, 1.5)) +
    optics.ipsGlowNits * off * off
  const diffuseBlackNits = (optics.rhoDiff / Math.PI) * Math.max(0, ambientLux)
  const specNits = Math.max(0, Number.isFinite(specularNits) ? specularNits : 0)
  const reflectedNits = diffuseBlackNits + specNits
  const blackNits = nativeBlack + reflectedNits
  const denom = Math.max(1e-4, blackNits)
  const acr = (peakNits + reflectedNits) / denom
  const pqContrast = nitsToPQ(peakNits + reflectedNits) - nitsToPQ(blackNits)
  const stops = Math.log2(Math.max(1, acr))
  const rating =
    acr >= 1000
      ? 'Reference'
      : acr >= 200
        ? 'High'
        : acr >= 50
          ? 'Moderate'
          : acr >= 15
            ? 'Washed out'
            : 'Severe glare'
  const result = {
    acr,
    peakNits,
    blackNits,
    nativeBlackNits: nativeBlack,
    diffuseBlackNits,
    specularNits: specNits,
    reflectedNits,
    pqContrast,
    stops,
    rating,
    panelClass: optics.id,
  }
  Object.defineProperty(result, 'valueOf', { value: () => acr })
  return result
}

// Human psychophysical brightness difference comparing nitsA against nitsB.
export function perceptualBrightnessDelta(nitsA, nitsB) {
  const a = Math.max(1e-4, Number.isFinite(nitsA) ? nitsA : 100)
  const b = Math.max(1e-4, Number.isFinite(nitsB) ? nitsB : 100)
  const pqA = nitsToPQ(a)
  const pqB = nitsToPQ(b)
  const pqDelta = pqA - pqB
  const pqPct = pqB > 1e-6 ? (pqDelta / pqB) * 100 : 0
  const stevensRatio = Math.pow(a / b, 0.33)
  const stevensPct = (stevensRatio - 1) * 100
  const evStops = Math.log2(a / b)
  const linearPct = ((a - b) / b) * 100
  const lStarDelta = nitsToLstar(a, b) - 100
  return {
    pqA,
    pqB,
    pqDelta,
    pqPct,
    stevensRatio,
    stevensPct,
    evStops,
    linearPct,
    lStarDelta,
  }
}

// Differential Pixels Per Degree: PPD(phi) = (Nx * d / W) * (pi / 180) * sec^2(phi).
export function computePPD({ widthM, dist3D, offAxisRad = 0, horizontalPixels = 3840 } = {}) {
  if (!Number.isFinite(widthM) || widthM <= 1e-6 || !Number.isFinite(dist3D) || dist3D <= 0)
    return 0
  const nx = Number.isFinite(horizontalPixels) && horizontalPixels > 0 ? horizontalPixels : 3840
  const cosPhi = Math.max(0.08, Math.cos(Number.isFinite(offAxisRad) ? offAxisRad : 0))
  return (((nx * dist3D) / widthM) * DEG_TO_RAD) / (cosPhi * cosPhi)
}

// Active picture rectangle and letterbox/pillarbox geometry for '16:9', '2.39:1', '1.85:1'.
export function contentFrame(widthM, heightM = (widthM * 9) / 16, aspect = '16:9') {
  const w = Math.max(0, Number.isFinite(widthM) ? widthM : 0)
  const h = Math.max(0, Number.isFinite(heightM) ? heightM : (w * 9) / 16)
  const ratio =
    typeof aspect === 'number' && aspect > 0
      ? aspect
      : aspect === '2.39:1' || aspect === '2.40:1' || aspect === 'scope'
        ? 2.39
        : aspect === '1.85:1' || aspect === 'flat'
          ? 1.85
          : aspect === '4:3'
            ? 4 / 3
            : 16 / 9
  const screenRatio = h > 1e-8 ? w / h : 16 / 9
  const activeW = ratio >= screenRatio ? w : h * ratio
  const activeH = ratio >= screenRatio ? w / Math.max(1e-6, ratio) : h
  const barTopM = Math.max(0, (h - activeH) / 2)
  const barSideM = Math.max(0, (w - activeW) / 2)
  const area = w * h
  const subtitleBottom = -h / 2 + barTopM * 0.25
  const subtitleTop = -activeH / 2 + activeH * 0.18
  return {
    aspect: typeof aspect === 'string' ? aspect : ratio.toFixed(2) + ':1',
    ratio,
    widthM: w,
    heightM: h,
    activeW,
    activeH,
    barTopM,
    barSideM,
    letterboxFraction: h > 1e-8 ? 1 - activeH / h : 0,
    areaFraction: area > 1e-8 ? (activeW * activeH) / area : 1,
    subtitleZoneY: [Math.min(subtitleBottom, -activeH / 2), Math.max(subtitleTop, -activeH * 0.32)],
  }
}
