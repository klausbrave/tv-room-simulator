// NZ references. Price is a dated retail listing, never a live quote.
// mm = case width, height, height on feet, stand width/depth, then kg on feet and VESA.
// Use the basic leg spread on QN80H and the lower stand setting on G6.
export const asOf = '28 Dec 2026'
export const bench = 'https://www.tomsguide.com/tvs/oled-tvs/lg-g6-oled-tv-review'
const profiles = {
  QN80H: {
    tech: 'Mini LED · LCD',
    test: 'samsung/qn80h',
    day: 'Bright daytime TV. A window opposite the screen can still give a distinct reflection.',
    dark: 'Local dimming gives dark blacks. Bright details can cast a faint halo into a dark scene.',
    sides: 'Colour and contrast drop as you move sideways. Favour a tighter seating arc.',
  },
  C6: {
    tech: 'OLED',
    test: 'lg/c6-oled-2026',
    nits: [355, 1355],
    day: 'Good in room light. Direct window reflections can still distract during darker scenes.',
    dark: 'Pixels switch off individually. Deep blacks and clean edges around subtitles.',
    sides: 'Very wide viewing angle. A strong option when people spread out on the sofas.',
  },
  G6: {
    tech: 'OLED · tandem',
    test: 'lg/g6-oled',
    nits: [658, 2932],
    day: 'Strong brightness and reflection control. Blacks stay deeper in ambient light than on the S95H.',
    dark: 'Deep blacks without halos. Bright highlights stand out in HDR films.',
    sides: 'Very wide viewing angle. Most of the gain over C6 is daylight performance.',
  },
  S95H: {
    tech: 'OLED · matte',
    test: 'samsung/s95h-oled',
    nits: [253, 2721],
    day: 'The matte finish disperses sharp reflections very well. In a bright room blacks can look greyer than on the G6.',
    dark: 'Deep blacks without halos. Bright, saturated highlights in HDR.',
    sides: 'Very wide viewing angle for a wraparound arrangement.',
  },
  C677: {
    tech: 'OLED',
    test: 'lg/c6h-oled',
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
  G6: ['Tandem WRGB OLED · glossy', 28, 'lg/lg-oled-g6-g64lw-g66ls_AIN/65'],
  S95H: ['QD-OLED · matte', 10, 'samsung/samsung-s95h_AKN/65'],
}
export const models = [
  {
    diagonal: 65,
    brand: 'Samsung',
    series: 'QN80H',
    model: 'QA65QN80HASXNZ',
    price: 1875,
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
    mm: [1666.6, 957.8, 993.8, 1403.2, 319.8, 23.5, '400 × 300'],
    link: 'https://www.samsung.com/nz/tvs/qled-tv/qn80h-75-inch-neo-qled-4k-mini-led-smart-tv-qa75qn80hasxnz/',
    shop: 'https://www.harveynorman.co.nz/tv-and-audio/televisions/samsung-75-qn80h-smart-4k-neo-qled-mini-led-ai-tv-2026-with-tizen-os.html',
  },
  {
    diagonal: 65,
    brand: 'LG',
    series: 'C6',
    model: 'OLED65C66LA.ANR',
    price: 3185,
    mm: [1441, 826, 880, 470, 230, 18.4, '300 × 200'],
    link: 'https://www.lg.com/nz/tv-soundbars/oled-evo/oled65c66la/',
    shop: 'https://magnessbenrow.co.nz/lg-65-c6-4k-uhd-oled-evo-smart-tv-oled65c66la/',
  },
  {
    diagonal: 65,
    brand: 'LG',
    series: 'G6',
    model: 'OLED65G66LW.ANR',
    price: 4588,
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
    mm: [1222, 703, 757, 470, 230, 15.9, '300 × 200'],
    link: 'https://www.lg.com/nz/tv-soundbars/oled-evo/oled55c66la/',
    shop: 'https://magnessbenrow.co.nz/lg-55-c6-4k-uhd-oled-evo-smart-tv-oled55c66la/',
  },
].map(({ mm, ...tv }) => {
  const [w, h, withStand, footWidth, footDepth, weight, vesa] = mm
  const { diagonal, series } = tv
  const profile = profiles[diagonal === 77 ? 'C677' : series]
  const [panelFinish, loss45, path] = diagonal === 65 ? panels[series] : []
  return {
    panelFinish,
    loss45,
    angleUrl: path && 'https://www.choose.tv/us/tv/reviews/' + path,
    ...tv,
    ...profile,
    nits: diagonal === 65 ? profile.nits : undefined,
    w: w / 1000,
    h: h / 1000,
    withStand: withStand / 1000,
    lift: (withStand - h) / 1000,
    footWidth: footWidth / 1000,
    footDepth: footDepth / 1000,
    weight,
    vesa,
    // Use the same nominal picture width at a given size, regardless of decorative frames.
    active: Math.min(w / 1000, (diagonal * 0.0254 * 16) / Math.hypot(16, 9)),
    test: 'https://www.rtings.com/tv/reviews/' + profile.test,
  }
})
export const byModel = (id) => models.find((m) => m.model === id)
export function resizeTV(s, size) {
  const family = byModel(s.model)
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
  return picked?.diagonal === s.size ? picked : fallback[s.size]
}
