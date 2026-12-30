// NZ references. Price is a dated retail listing, never a live quote.
// mm = case width, height, height on feet, stand width/depth, then kg on feet and VESA.
// Use the basic leg spread on QN80H and the lower stand setting on G6.
import { PANEL_CLASSES, panelOpticsFor } from './photometry.mjs'
import samsung from './screens.json' with { type: 'json' }

export const asOf = '28 Dec 2026'
export const bench = 'https://www.tomsguide.com/tvs/oled-tvs/lg-g6-oled-tv-review'
export const oledTest =
  'https://www.tomsguide.com/tvs/oled-tvs/lg-c6-vs-samsung-s90h-after-testing-both-heres-the-oled-tv-to-buy'
export const lgC6 = 'OLED65C66LA.ANR'
export const samsungS90H = 'QA65S90HASXNZ'
export const panelClasses = PANEL_CLASSES

const profiles = {
  QN80H: {
    panelClass: 'miniled-va',
    tech: 'Mini LED · LCD',
    test: 'samsung/qn80h',
    fullNits: 720,
    day: 'Bright daytime TV. A window opposite the screen can still give a distinct reflection.',
    dark: 'Local dimming gives dark blacks. Bright details can cast a faint halo into a dark scene.',
    sides: 'Colour and contrast drop as you move sideways. Favour a tighter seating arc.',
  },
  C6: {
    panelClass: 'woled-glossy',
    tech: 'OLED',
    hdr: 'Dolby Vision, HDR10, HLG',
    test: 'lg/c6-oled-2026',
    nits: [355, 1355],
    fullNits: 195,
    day: 'Good in room light. Direct window reflections can still distract during darker scenes.',
    dark: 'Pixels switch off individually. Deep blacks and clean edges around subtitles.',
    sides: 'Very wide viewing angle. A strong option when people spread out on the sofas.',
  },
  S90H: {
    tech: 'OLED · Glare Free',
    panelClass: 'woled-matte',
    hdr: 'HDR10+, HDR10, HLG. No Dolby Vision.',
    test: 'samsung/s90h-oled',
    nits: [226, 1497],
    day: 'The matte finish softens reflected windows. Scattered daylight can make a wider area of the picture look grey. Lower the blind for dark scenes.',
    dark: 'Deep OLED blacks without halos. With the room dark, the benefit of the matte finish is small.',
    sides: 'Very wide viewing angle. Try the outer seats to check which windows they pick up.',
  },
  G6: {
    panelClass: 'woled-glossy',
    tech: 'OLED · tandem',
    test: 'lg/g6-oled',
    nits: [658, 2932],
    fullNits: 380,
    day: 'Strong brightness and reflection control. Blacks stay deeper in ambient light than on the S95H.',
    dark: 'Deep blacks without halos. Bright highlights stand out in HDR films.',
    sides: 'Very wide viewing angle. Most of the gain over C6 is daylight performance.',
  },
  S95H: {
    panelClass: 'qdoled-matte',
    tech: 'OLED · matte',
    test: 'samsung/s95h-oled',
    nits: [253, 2721],
    fullNits: 210,
    day: 'The matte finish disperses sharp reflections very well. In a bright room blacks can look greyer than on the G6.',
    dark: 'Deep blacks without halos. Bright, saturated highlights in HDR.',
    sides: 'Very wide viewing angle for a wraparound arrangement.',
  },
  C677: {
    panelClass: 'woled-glossy',
    tech: 'OLED',
    test: 'lg/c6h-oled',
    fullNits: 205,
    day: 'LG lists Brightness Booster Pro. Check direct glare on the NZ 77″ model before buying.',
    dark: 'Individually lit pixels keep dark scenes free of local-dimming halos.',
    sides: 'OLED is a good candidate for side seats. Test the NZ panel from your widest seat.',
  },
}
// These are individual 65-inch test samples. Neither the substrate nor
// the angular response is guaranteed across markets or diagonals.
const panels = {
  QN80H: ['VA LCD · Mini LED backlight · satin', 83, 'samsung/samsung-qn80h_AIW/65'],
  C6: ['WRGB OLED · glossy', 33, 'lg/lg-oled-c6-woled_AJK/65'],
  S90H: ['WOLED sample · matte', 31, 'samsung/samsung-s90h-woled_AJI/65'],
  G6: ['Tandem WRGB OLED · glossy', 28, 'lg/lg-oled-g6-g64lw-g66ls_AIN/65'],
  S95H: ['QD-OLED · matte', 10, 'samsung/samsung-s95h_AKN/65'],
}

// Distance in cm from bottom case edge to lower VESA M6/M8 mounting holes.
// LG C-series houses electronics in the lower chassis bump, shifting VESA holes low.
function estimateVesaOffsetCm(series, hMetres, vesaStr) {
  const parts = String(vesaStr || '300 × 200')
    .split(/[×x]/)
    .map((s) => parseFloat(s))
  const vesaHm = Number.isFinite(parts[1]) ? parts[1] / 1000 : 0.2
  if (series === 'C6') return Math.round(Math.max(0.11, hMetres * 0.2) * 1000) / 10
  return Math.round(Math.max(0.08, (hMetres - vesaHm) / 2) * 1000) / 10
}

export const models = [
  {
    diagonal: 65,
    brand: 'Samsung',
    series: 'QN80H',
    model: 'QA65QN80HASXNZ',
    price: 1875,
    vesaOffsetCm: 26.6,
    mm: [1442.9, 831.2, 867.1, 1209.5, 256.8, 17.6, '400 × 300'],
    link: 'https://www.samsung.com/nz/tvs/qled-tv/qn80h-65-inch-neo-qled-4k-mini-led-smart-tv-qa65qn80hasxnz/',
    shop: 'https://www.harveynorman.co.nz/tv-and-audio/televisions/samsung-65-qn80h-smart-4k-neo-qled-mini-led-ai-tv-2026-with-tizen-os.html',
  },
  {
    diagonal: 75,
    brand: 'Samsung',
    series: 'QN80H',
    model: 'QA75QN80HASXNZ',
    price: 2488,
    vesaOffsetCm: 32.9,
    mm: [1666.6, 957.8, 993.8, 1403.2, 319.8, 23.5, '400 × 300'],
    link: 'https://www.samsung.com/nz/tvs/qled-tv/qn80h-75-inch-neo-qled-4k-mini-led-smart-tv-qa75qn80hasxnz/',
    shop: 'https://www.harveynorman.co.nz/tv-and-audio/televisions/samsung-75-qn80h-smart-4k-neo-qled-mini-led-ai-tv-2026-with-tizen-os.html',
  },
  {
    diagonal: 65,
    brand: 'LG',
    series: 'C6',
    model: lgC6,
    price: 3185,
    vesaOffsetCm: 16.5,
    mm: [1441, 826, 880, 470, 230, 18.4, '300 × 200'],
    link: 'https://www.lg.com/nz/tv-soundbars/oled-evo/oled65c66la/',
    shop: 'https://magnessbenrow.co.nz/lg-65-c6-4k-uhd-oled-evo-smart-tv-oled65c66la/',
  },
  {
    diagonal: 65,
    brand: 'Samsung',
    series: 'S90H',
    model: samsungS90H,
    price: 2989,
    depth: 0.0399,
    caseWeight: 21.2,
    estimatedOffset: true,
    mm: [1444.3, 831.7, 896.7, 366, 265.2, 22.5, '300 × 200'],
    link: 'https://www.samsung.com/nz/tvs/oled-tv/s90h-65-inch-4k-smart-tv-qa65s90hasxnz/',
    shop: 'https://www.pbtech.co.nz/product/TVSAM726565/Samsung-S90H-65-OLED-Glare-Free-4K-Vision-AI-Smart',
  },
  {
    diagonal: 65,
    brand: 'LG',
    series: 'G6',
    model: 'OLED65G66LW.ANR',
    price: 4588,
    vesaOffsetCm: 26.3,
    mm: [1441, 826, 865, 485, 263, 27.3, '300 × 300'],
    link: 'https://www.lg.com/nz/tv-soundbars/oled-evo/oled65g66lw/',
    shop: 'https://www.harveynorman.co.nz/tv-and-audio/televisions/lg-65-g6-smart-4k-oled-evo-ai-tv-2026-with-webos-26.html',
  },
  {
    diagonal: 65,
    brand: 'Samsung',
    series: 'S95H',
    model: 'QA65S95HASXNZ',
    price: 4641,
    vesaOffsetCm: 29.7,
    mm: [1509.5, 894.9, 933.7, 1094.2, 256.8, 21.3, '400 × 300'],
    link: 'https://www.samsung.com/nz/tvs/oled-tv/s95h-65-inch-4k-samsung-vision-ai-smart-tv-qa65s95hasxnz/',
    shop: 'https://www.harveynorman.co.nz/tv-and-audio/televisions/samsung-65-s95h-smart-4k-oled-ai-tv-2026-with-tizen-os.html',
  },
  {
    diagonal: 77,
    brand: 'LG',
    series: 'C6',
    model: 'OLED77C66LA.ANR',
    price: 4975,
    vesaOffsetCm: 19.8,
    mm: [1711, 982, 1035, 520, 267, 27, '300 × 200'],
    link: 'https://www.lg.com/nz/tv-soundbars/oled-evo/oled77c66la/',
    shop: 'https://www.harveynorman.co.nz/tv-and-audio/televisions/lg-77-c6-smart-4k-oled-evo-ai-tv-2026-with-webos-26.html',
  },
  {
    diagonal: 55,
    brand: 'LG',
    series: 'C6',
    model: 'OLED55C66LA.ANR',
    price: 2985,
    vesaOffsetCm: 14.2,
    mm: [1222, 703, 757, 470, 230, 15.9, '300 × 200'],
    link: 'https://www.lg.com/nz/tv-soundbars/oled-evo/oled55c66la/',
    shop: 'https://magnessbenrow.co.nz/lg-55-c6-4k-uhd-oled-evo-smart-tv-oled55c66la/',
  },
].map(({ mm, ...tv }) => {
  const [w, h, withStand, footWidth, footDepth, weight, vesa] = mm
  const { diagonal, series } = tv
  const profile = profiles[diagonal === 77 ? 'C677' : series]
  const [panelFinish, loss45, path] = diagonal === 65 ? panels[series] : []
  const optics = panelOpticsFor(profile.panelClass)
  const active = Math.min(w / 1000, (diagonal * 0.0254 * 16) / Math.hypot(16, 9))
  return {
    panelFinish,
    loss45,
    angleUrl: path && 'https://www.choose.tv/us/tv/reviews/' + path,
    ...tv,
    ...profile,
    nativePanelClass: profile.panelClass,
    rhoDiff: optics.rhoDiff,
    R0: optics.R0,
    angularBlurRad: optics.angularBlurRad,
    nits: diagonal === 65 ? profile.nits : undefined,
    w: w / 1000,
    h: h / 1000,
    withStand: withStand / 1000,
    lift: (withStand - h) / 1000,
    footWidth: footWidth / 1000,
    footDepth: footDepth / 1000,
    weight,
    vesa,
    vesaOffsetCm: tv.vesaOffsetCm ?? estimateVesaOffsetCm(series, h / 1000, vesa),
    // Use the same nominal picture width at a given size, regardless of decorative frames.
    active,
    activeHeight: (active * 9) / 16,
    test: 'https://www.rtings.com/tv/reviews/' + profile.test,
  }
})

const virtualCache = new Map()

// Parameterized panel-class TV reference across all 10 supported sizes (42"-98").
export function virtualModel(diagonal, classKey = 'woled-glossy', baseRef) {
  const cacheKey = !baseRef ? `${diagonal}:${classKey}` : null
  if (cacheKey && virtualCache.has(cacheKey)) return virtualCache.get(cacheKey)
  const unit = (diagonal * 0.0254) / Math.hypot(16, 9)
  const ref = baseRef ||
    samsung[diagonal] || {
      w: 16 * unit + 0.012,
      h: 9 * unit + 0.015,
      withStand: 9 * unit + 0.08,
      lift: 0.065,
      footWidth: Math.min(1.4, 8 * unit),
      footDepth: 0.28,
      vesa: diagonal >= 85 ? '600 × 400' : diagonal >= 65 ? '400 × 300' : '300 × 200',
      weight: Math.round(0.0062 * diagonal * diagonal * 10) / 10,
    }
  const optics = panelOpticsFor(classKey)
  const active = Math.min(ref.w, 16 * unit)
  const entry = {
    ...ref,
    diagonal,
    brand: 'Reference',
    series: optics.id,
    model: `class:${optics.id}:${diagonal}`,
    label: `${diagonal}″ ${optics.label}`,
    panelClass: optics.id,
    nativePanelClass: optics.id,
    panelFinish: optics.label,
    tech: optics.tech,
    loss45: optics.loss45,
    nits: [optics.sdrNits, optics.hdrNits],
    sdrNits: optics.sdrNits,
    fullNits: optics.fullNits,
    hdrNits: optics.hdrNits,
    rhoDiff: optics.rhoDiff,
    R0: optics.R0,
    angularBlurRad: optics.angularBlurRad,
    active,
    activeHeight: (active * 9) / 16,
    vesaOffsetCm:
      ref.vesaOffsetCm ??
      estimateVesaOffsetCm(optics.id === 'woled-glossy' ? 'C6' : '', ref.h, ref.vesa),
    isVirtual: true,
  }
  if (cacheKey) virtualCache.set(cacheKey, entry)
  return entry
}

export function modelsForSize(diagonal, fallback) {
  const retail = models.filter((m) => m.diagonal === diagonal)
  const base = fallback?.[diagonal]
  const classes = Object.keys(PANEL_CLASSES).map((k) => virtualModel(diagonal, k, base))
  return [...retail, ...classes]
}

export const byModel = (id) => {
  if (!id) return undefined
  const found = models.find((m) => m.model === id)
  if (found) return found
  if (typeof id === 'string' && id.startsWith('class:')) {
    const [, cls, diagStr] = id.split(':')
    const d = Number(diagStr)
    if (Object.hasOwn(PANEL_CLASSES, cls) && Number.isFinite(d) && d > 0)
      return virtualModel(d, cls)
  }
  return undefined
}

export function comparisonPartner(tv) {
  if (tv?.model === lgC6) return byModel(samsungS90H)
  if (tv?.model === samsungS90H) return byModel(lgC6)
}

// A retail selection restores the measured characteristics of the model.
// Do not leave a simulated panel override, or an accidental comparison with itself.
export function chooseTV(s, tv) {
  s.size = tv.diagonal
  s.model = tv.brand ? tv.model : undefined
  s.panelClass = tv.brand ? '' : tv.panelClass || ''
  const partner = comparisonPartner(tv)
  if (partner && (!s.abCompare || s.abModel === tv.model || !s.abModel)) {
    s.abModel = partner.model
    s.abPanelClass = partner.panelClass
  }
}

export function resizeTV(s, size) {
  const family = byModel(s.model)
  if (family?.isVirtual) {
    s.size = size
    s.model = `class:${family.panelClass}:${size}`
    return
  }
  const match =
    family &&
    models.find(
      (tv) => tv.brand === family.brand && tv.series === family.series && tv.diagonal === size,
    )
  s.size = size
  if (match) s.model = match.model
  else delete s.model
}

export function device(s, fallback) {
  const picked = byModel(s.model)
  const target = picked?.diagonal === s.size ? picked : fallback?.[s.size]
  if (
    s.panelClass &&
    Object.hasOwn(PANEL_CLASSES, s.panelClass) &&
    target &&
    typeof target === 'object'
  ) {
    const optics = panelOpticsFor(s.panelClass)
    return {
      ...target,
      panelClass: optics.id,
      nativePanelClass: optics.id,
      panelFinish: optics.label,
      tech: optics.tech,
      loss45: optics.loss45,
      nits: [optics.sdrNits, optics.hdrNits],
      sdrNits: optics.sdrNits,
      fullNits: optics.fullNits,
      hdrNits: optics.hdrNits,
      rhoDiff: optics.rhoDiff,
      R0: optics.R0,
      angularBlurRad: optics.angularBlurRad,
    }
  }
  return target
}
