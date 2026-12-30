import * as T from 'three'

const $ = (id) => document.getElementById(id)

const VALID_MODES = new Set(['16:9', '2.39:1', 'hud', 'acuity'])
function normaliseMode(raw) {
  if (!raw) return '16:9'
  const s = String(raw).toLowerCase().trim()
  if (s === '2.39:1' || s === '2.40:1' || s === 'scope' || s === 'cinema') return '2.39:1'
  if (s === 'hud' || s === 'gaming' || s === 'game') return 'hud'
  if (s === 'acuity' || s === '4k' || s === 'chart') return 'acuity'
  return '16:9'
}

function drawAcuityChart(ctx, W, H) {
  ctx.fillStyle = '#0f141e'
  ctx.fillRect(0, 0, W, H)

  // Outer & 2.39:1 active guides
  const barH = Math.round((H * (1 - 16 / 9 / 2.39)) / 2)
  ctx.strokeStyle = '#3c5582'
  ctx.lineWidth = 4
  ctx.strokeRect(6, 6, W - 12, H - 12)
  ctx.setLineDash([18, 12])
  ctx.strokeStyle = '#eab308'
  ctx.beginPath()
  ctx.moveTo(0, barH)
  ctx.lineTo(W, barH)
  ctx.moveTo(0, H - barH)
  ctx.lineTo(W, H - barH)
  ctx.stroke()
  ctx.setLineDash([])

  // Center Siemens resolution star
  const cx = W / 2,
    cy = H / 2,
    r = Math.round(H * 0.23)
  ctx.save()
  ctx.translate(cx, cy)
  const spokes = 36
  for (let i = 0; i < spokes; i++) {
    const a0 = (i * 2 * Math.PI) / spokes
    const a1 = ((i + 0.5) * 2 * Math.PI) / spokes
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.arc(0, 0, r, a0, a1)
    ctx.closePath()
    ctx.fillStyle = '#f8fafc'
    ctx.fill()
  }
  ctx.beginPath()
  ctx.arc(0, 0, r, 0, Math.PI * 2)
  ctx.strokeStyle = '#64748b'
  ctx.lineWidth = 3
  ctx.stroke()
  ctx.restore()

  // 4K 1-px & 1080p 2-px MTF line-pair grilles
  const drawGrille = (gx, gy, gw, gh, pitch, label) => {
    ctx.fillStyle = '#020617'
    ctx.fillRect(gx, gy, gw, gh)
    ctx.fillStyle = '#f8fafc'
    for (let x = gx; x < gx + gw; x += pitch * 2) {
      ctx.fillRect(x, gy, pitch, gh * 0.5)
    }
    for (let y = gy + Math.round(gh * 0.5); y < gy + gh; y += pitch * 2) {
      ctx.fillRect(gx, y, gw, pitch)
    }
    ctx.fillStyle = '#cbd5e1'
    ctx.font = '700 ' + Math.round(H * 0.022) + 'px system-ui, sans-serif'
    ctx.textAlign = 'left'
    ctx.fillText(label, gx, gy - 14)
  }
  const gw = Math.round(W * 0.19),
    gh = Math.round(H * 0.22)
  drawGrille(Math.round(W * 0.06), Math.round(H * 0.2), gw, gh, 1, '4K UHD · 1 px (60 PPD Retina)')
  drawGrille(Math.round(W * 0.06), Math.round(H * 0.56), gw, gh, 2, '1080p FHD · 2 px (30 PPD)')

  // Broadcast, UI & game-HUD typography acuity ladder
  ctx.textAlign = 'left'
  ctx.fillStyle = '#f8fafc'
  const tx = Math.round(W * 0.72)
  const rows = [
    [0.044, '4K UHD ACUITY · E F P T O Z'],
    [0.031, 'Broadcast Scoreboard · 36 pt'],
    [0.023, 'Cinema Subtitle · 26 pt · Clear Edge'],
    [0.017, 'Game HUD / RPG Inventory · 18 pt'],
    [0.012, 'Fine 4K Desktop Text · 12 pt · 60 PPD'],
  ]
  let ty = Math.round(H * 0.24)
  for (const [scale, text] of rows) {
    const px = Math.max(12, Math.round(H * scale))
    ctx.font = '700 ' + px + 'px system-ui, sans-serif'
    ctx.fillText(text, tx, ty)
    ty += Math.round(px * 2.15)
  }

  // Grayscale ramp along bottom inside 2.39:1 safe zone
  const steps = 11,
    sw = Math.round((W * 0.5) / steps),
    sh = Math.round(H * 0.048),
    sx = Math.round(W * 0.25),
    sy = H - barH - sh - 24
  for (let i = 0; i < steps; i++) {
    const v = Math.round((i / (steps - 1)) * 255)
    ctx.fillStyle = `rgb(${v},${v},${v})`
    ctx.fillRect(sx + i * sw, sy, sw - 2, sh)
  }

  ctx.textAlign = 'center'
  ctx.fillStyle = '#fde047'
  ctx.font = '700 ' + Math.round(H * 0.022) + 'px system-ui, sans-serif'
  ctx.fillText('2.39:1 SCOPE ACTIVE FRAME BOUNDARY', cx, barH + Math.round(H * 0.03))
}

function drawContentOverlay(ctx, W, H, mode) {
  if (mode === '2.39:1') {
    const barH = Math.round((H * (1 - 16 / 9 / 2.39)) / 2)
    ctx.fillStyle = '#000000'
    ctx.fillRect(0, 0, W, barH)
    ctx.fillRect(0, H - barH, W, barH)

    // Subtitle safe-zone (bottom 15% of active frame + top of lower letterbox bar)
    const activeH = H - 2 * barH
    const subTop = H - barH - Math.round(activeH * 0.15)
    ctx.save()
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.55)'
    ctx.lineWidth = Math.max(2, Math.round(H * 0.0022))
    ctx.setLineDash([12, 8])
    ctx.strokeRect(
      Math.round(W * 0.16),
      subTop,
      Math.round(W * 0.68),
      Math.round(activeH * 0.15 + barH * 0.42),
    )
    ctx.setLineDash([])
    const fontPx = Math.round(H * 0.036)
    ctx.font = '700 ' + fontPx + 'px system-ui, sans-serif'
    ctx.textAlign = 'center'
    ctx.lineWidth = Math.max(4, Math.round(fontPx * 0.18))
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.92)'
    ctx.fillStyle = '#ffffff'
    const line1Y = H - barH - Math.round(fontPx * 0.55)
    const line2Y = H - barH + Math.round(fontPx * 0.62)
    const t1 = '“Can everyone read subtitles clearly past the coffee table?”'
    const t2 = '2.39:1 Cinema Scope · Subtitle Safe Zone'
    ctx.strokeText(t1, W / 2, line1Y)
    ctx.fillText(t1, W / 2, line1Y)
    ctx.fillStyle = '#fde047'
    ctx.font = '650 ' + Math.round(fontPx * 0.72) + 'px system-ui, sans-serif'
    ctx.strokeText(t2, W / 2, line2Y)
    ctx.fillText(t2, W / 2, line2Y)
    ctx.restore()
  } else if (mode === 'hud') {
    ctx.save()
    const pad = Math.round(W * 0.032)
    // Top-left tactical minimap
    const mr = Math.round(H * 0.105)
    const mx = pad + mr,
      my = pad + mr
    ctx.fillStyle = 'rgba(11, 19, 34, 0.78)'
    ctx.beginPath()
    ctx.arc(mx, my, mr, 0, Math.PI * 2)
    ctx.fill()
    ctx.lineWidth = Math.max(3, Math.round(H * 0.0035))
    ctx.strokeStyle = '#38bdf8'
    ctx.stroke()
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)'
    ctx.beginPath()
    ctx.arc(mx, my, mr * 0.55, 0, Math.PI * 2)
    ctx.moveTo(mx - mr, my)
    ctx.lineTo(mx + mr, my)
    ctx.moveTo(mx, my - mr)
    ctx.lineTo(mx, my + mr)
    ctx.stroke()
    ctx.fillStyle = '#22c55e'
    ctx.beginPath()
    ctx.arc(mx, my, Math.max(5, mr * 0.09), 0, Math.PI * 2)
    ctx.fill()

    // Top-right telemetry badge
    const bw = Math.round(W * 0.19),
      bh = Math.round(H * 0.085)
    ctx.fillStyle = 'rgba(11, 19, 34, 0.78)'
    ctx.fillRect(W - pad - bw, pad, bw, bh)
    ctx.strokeStyle = '#38bdf8'
    ctx.strokeRect(W - pad - bw, pad, bw, bh)
    ctx.fillStyle = '#f8fafc'
    ctx.font = '700 ' + Math.round(H * 0.026) + 'px system-ui, sans-serif'
    ctx.textAlign = 'right'
    ctx.fillText('120 FPS · 16:9 HUD', W - pad - 16, pad + Math.round(bh * 0.46))
    ctx.fillStyle = '#7dd3fc'
    ctx.font = '600 ' + Math.round(H * 0.02) + 'px system-ui, sans-serif'
    ctx.fillText('Check corner eye saccade', W - pad - 16, pad + Math.round(bh * 0.8))

    // Bottom-left health & stamina bars
    const hw = Math.round(W * 0.22),
      hh = Math.round(H * 0.026)
    ctx.fillStyle = 'rgba(11, 19, 34, 0.8)'
    ctx.fillRect(pad, H - pad - hh * 2.7, hw, hh * 2.7)
    ctx.fillStyle = '#22c55e'
    ctx.fillRect(pad + 8, H - pad - hh * 2.35, Math.round((hw - 16) * 0.84), hh * 0.85)
    ctx.fillStyle = '#38bdf8'
    ctx.fillRect(pad + 8, H - pad - hh * 1.15, Math.round((hw - 16) * 0.68), hh * 0.75)

    // Bottom-right ammo / objective counter
    ctx.fillStyle = 'rgba(11, 19, 34, 0.8)'
    ctx.fillRect(W - pad - bw, H - pad - bh, bw, bh)
    ctx.strokeStyle = '#f59e0b'
    ctx.strokeRect(W - pad - bw, H - pad - bh, bw, bh)
    ctx.fillStyle = '#fde047'
    ctx.font = '800 ' + Math.round(H * 0.036) + 'px system-ui, sans-serif'
    ctx.fillText('30 / 120', W - pad - 16, H - pad - Math.round(bh * 0.32))

    // Center reticle
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)'
    ctx.beginPath()
    ctx.arc(W / 2, H / 2, Math.round(H * 0.014), 0, Math.PI * 2)
    ctx.stroke()
    ctx.restore()
  }
}

export function player(sets, draw) {
  const screen = []
  for (const root of [sets.wall, sets.pedestal])
    root.traverse((o) => {
      if (o.isMesh && o.material.name === 'OLED landscape')
        screen.push([o.material, o.material.map])
    })

  let posterImage = null
  let posterMap = null
  let contentMode = normaliseMode(
    document.body?.dataset?.contentMode || document.documentElement?.dataset?.contentMode,
  )

  const composite = document.createElement('canvas')
  composite.width = 1920
  composite.height = 1080
  const compCtx = composite.getContext('2d')
  const compositeTex = new T.CanvasTexture(composite)
  compositeTex.colorSpace = T.SRGBColorSpace
  compositeTex.flipY = false
  compositeTex.anisotropy = 8

  const acuityCanvas = document.createElement('canvas')
  acuityCanvas.width = 3840
  acuityCanvas.height = 2160
  let acuityReady = false
  const acuityTex = new T.CanvasTexture(acuityCanvas)
  acuityTex.colorSpace = T.SRGBColorSpace
  acuityTex.flipY = false
  acuityTex.anisotropy = 8

  // The landscape is shared between both mounts. Keep the full-height
  // original on disk and sample the central 16:9 region without stretching.
  new T.TextureLoader().load(import.meta.env.BASE_URL + 'mitre-peak.jpg', (map) => {
    map.colorSpace = T.SRGBColorSpace
    map.flipY = false
    map.anisotropy = 8
    map.repeat.y = map.image.width / map.image.height / (16 / 9)
    map.offset.y = (1 - map.repeat.y) / 2
    posterImage = map.image
    posterMap = map
    for (const item of screen) {
      if (item[0].map === item[1]) item[0].map = map
      item[1] = map
    }
    syncDisplay()
  })

  const video = document.createElement('video')
  video.playsInline = true
  video.loop = true
  video.muted = true
  video.preload = 'none'
  const texture = new T.VideoTexture(video)
  texture.colorSpace = T.SRGBColorSpace
  texture.flipY = false
  texture.generateMipmaps = true
  texture.minFilter = T.LinearMipmapLinearFilter
  texture.anisotropy = 4
  let userURL,
    playing = false,
    fallback = false,
    sample = 'earth',
    loaded = false,
    timer,
    overlayRaf = 0,
    request = 0
  const frames = document.createElement('canvas')
  frames.width = 640
  frames.height = 360
  const ctx = frames.getContext('2d')
  const motion = new T.CanvasTexture(frames)
  motion.colorSpace = T.SRGBColorSpace
  motion.flipY = false
  const stills = new Image()
  let frame = 0

  function renderCompositeFrame() {
    const W = composite.width,
      H = composite.height
    compCtx.fillStyle = '#070b12'
    compCtx.fillRect(0, 0, W, H)
    if (playing && !fallback && video.readyState >= 2) {
      compCtx.drawImage(video, 0, 0, W, H)
    } else if (fallback && stills.complete && stills.naturalWidth) {
      compCtx.drawImage(frames, 0, 0, W, H)
    } else if (posterImage) {
      const iw = posterImage.width,
        ih = posterImage.height
      const cropH = iw / (16 / 9)
      const sy = Math.max(0, (ih - cropH) / 2)
      compCtx.drawImage(posterImage, 0, sy, iw, Math.min(ih, cropH), 0, 0, W, H)
    }
    drawContentOverlay(compCtx, W, H, contentMode)
    compositeTex.needsUpdate = true
  }

  function stopOverlayLoop() {
    if (overlayRaf) {
      cancelAnimationFrame(overlayRaf)
      overlayRaf = 0
    }
  }

  function tickOverlayLoop() {
    overlayRaf = 0
    if (!playing || fallback || contentMode === '16:9' || contentMode === 'acuity') return
    renderCompositeFrame()
    draw()
    overlayRaf = requestAnimationFrame(tickOverlayLoop)
  }

  function activeMap() {
    if (contentMode === 'acuity') {
      if (!acuityReady) {
        drawAcuityChart(acuityCanvas.getContext('2d'), acuityCanvas.width, acuityCanvas.height)
        acuityTex.needsUpdate = true
        acuityReady = true
      }
      return acuityTex
    }
    if (contentMode !== '16:9') {
      renderCompositeFrame()
      return compositeTex
    }
    if (playing || loaded) return fallback ? motion : video.readyState >= 2 ? texture : posterMap
    return posterMap
  }

  function show(map) {
    const target = contentMode === '16:9' ? map : activeMap()
    for (const [mat, poster] of screen) {
      mat.map = target || poster
      mat.needsUpdate = true
    }
    draw()
  }

  function syncDisplay() {
    stopOverlayLoop()
    for (const b of document.querySelectorAll('[data-content-mode]')) {
      b.setAttribute('aria-pressed', String(normaliseMode(b.dataset.contentMode) === contentMode))
    }
    if (contentMode === '16:9') {
      show(loaded ? (fallback ? motion : texture) : undefined)
    } else {
      show(activeMap())
      if (playing && !fallback && contentMode !== 'acuity') {
        overlayRaf = requestAnimationFrame(tickOverlayLoop)
      }
    }
  }

  function setContentMode(next) {
    const mode = normaliseMode(next)
    if (!VALID_MODES.has(mode)) return
    if (contentMode === mode && mode !== '2.39:1' && mode !== 'hud') {
      draw()
      return
    }
    contentMode = mode
    syncDisplay()
  }

  // Inject compact Content Mode controls into the TV video drawer if none exist yet.
  const clipRow = document.querySelector('[data-clip]')?.parentElement
  if (clipRow && !document.querySelector('[data-content-mode]')) {
    const bar = document.createElement('div')
    bar.className = 'seg contentModes'
    bar.setAttribute('role', 'group')
    bar.setAttribute('aria-label', 'TV content framing and acuity test')
    bar.style.marginTop = '8px'
    for (const [mode, label] of [
      ['16:9', '16:9'],
      ['2.39:1', '2.39:1'],
      ['hud', 'HUD'],
      ['acuity', '4K test'],
    ]) {
      const btn = document.createElement('button')
      btn.type = 'button'
      btn.dataset.contentMode = mode
      btn.textContent = label
      btn.setAttribute('aria-pressed', String(mode === contentMode))
      bar.append(btn)
    }
    clipRow.after(bar)
  }

  document.addEventListener('click', (e) => {
    const btn = e.target.closest?.('[data-content-mode]')
    if (btn) setContentMode(btn.dataset.contentMode)
  })
  window.addEventListener('tv-content-mode', (e) => {
    setContentMode(e.detail?.mode ?? e.detail)
  })
  if (typeof MutationObserver !== 'undefined' && document.body) {
    const obs = new MutationObserver(() => {
      const attr = document.body.dataset.contentMode || document.documentElement.dataset.contentMode
      if (attr && normaliseMode(attr) !== contentMode) setContentMode(attr)
    })
    obs.observe(document.body, { attributes: true, attributeFilter: ['data-content-mode'] })
    obs.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-content-mode'],
    })
  }

  function state() {
    $('playLabel').textContent = playing ? 'Pause video' : loaded ? 'Resume video' : 'Play on TV'
    $('play').setAttribute('aria-pressed', String(playing))
    $('stop').hidden = !loaded
    $('credit').hidden = !!userURL || !loaded
    $('credit').href =
      'https://www.youtube.com/watch?v=' + (sample === 'earth' ? 'f-2F3QD_UyA' : 'wMnOo2zcjXA')
    $('credit').textContent =
      sample === 'earth' ? 'Earth · NASA Goddard ↗' : 'Mars · NASA/JPL-Caltech/ASU/MSSS ↗'
    draw()
  }
  function nextFrame() {
    const w = stills.naturalWidth / 10,
      h = stills.naturalHeight / 10
    ctx.drawImage(
      stills,
      (frame % 10) * w,
      Math.floor(frame / 10) * h,
      w,
      h,
      0,
      0,
      frames.width,
      frames.height,
    )
    motion.needsUpdate = true
    if (contentMode !== '16:9' && contentMode !== 'acuity') renderCompositeFrame()
    frame = (frame + 1) % 100
    draw()
  }
  function pause() {
    clearTimeout(timer)
    clearInterval(timer)
    stopOverlayLoop()
    playing = false
    video.pause()
    state()
  }
  function reset() {
    request++
    pause()
    fallback = false
    frame = 0
    loaded = false
    if (userURL) URL.revokeObjectURL(userURL)
    userURL = null
    video.removeAttribute('src')
    video.load()
    $('playerStatus').hidden = true
    syncDisplay()
    state()
  }
  function failed() {
    reset()
    $('playerStatus').textContent = 'This video could not play here. Try an H.264 MP4.'
    $('playerStatus').hidden = false
  }
  // A 10 fps contact sheet keeps the built-in clips working on browsers without H.264.
  async function useFrames() {
    if (fallback || !loaded) return
    if (userURL) return failed()
    fallback = true
    clearTimeout(timer)
    video.pause()
    const id = request
    stills.src = import.meta.env.BASE_URL + sample + '.webp'
    try {
      await stills.decode()
    } catch {
      if (id === request) failed()
      return
    }
    if (id === request) {
      show(motion)
      play()
    }
  }
  function play() {
    $('playerStatus').hidden = true
    if (fallback) {
      nextFrame()
      timer = setInterval(nextFrame, 100)
      playing = true
      state()
      return
    }
    loaded = true
    if (!video.hasAttribute('src'))
      video.src = userURL || import.meta.env.BASE_URL + sample + '.mp4'
    if (!userURL && !video.canPlayType('video/mp4; codecs="avc1.4d401f"')) {
      useFrames()
      return
    }
    const id = request
    clearTimeout(timer)
    if (!userURL) timer = setTimeout(useFrames, 6500)
    video.play().catch((e) => {
      if (id === request && e.name !== 'AbortError') useFrames()
    })
  }
  video.addEventListener('playing', () => {
    if (fallback || !loaded) return
    clearTimeout(timer)
    playing = true
    syncDisplay()
    state()
  })
  video.addEventListener('error', () => {
    if (video.hasAttribute('src')) useFrames()
  })
  $('play').onclick = () => (playing ? pause() : play())
  $('stop').onclick = reset
  for (const b of document.querySelectorAll('[data-clip]'))
    b.onclick = () => {
      reset()
      sample = b.dataset.clip
      play()
    }
  $('videoFile').onchange = (e) => {
    const file = e.target.files[0]
    if (!file) return
    reset()
    userURL = URL.createObjectURL(file)
    e.target.value = ''
    play()
  }
  const isLive = () => (playing && !fallback) || (playing && contentMode !== '16:9')
  isLive.setContentMode = setContentMode
  isLive.setMode = setContentMode
  isLive.getContentMode = () => contentMode
  return isLive
}
