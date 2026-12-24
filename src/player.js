import * as T from 'three'
const $ = (id) => document.getElementById(id)
export function player(sets, draw) {
  const screen = []
  for (const root of [sets.wall, sets.pedestal])
    root.traverse((o) => {
      if (o.isMesh && o.material.name === 'OLED landscape') screen.push([o.material, o.material.map])
    })
  // The landscape is shared between both mounts. Keep the full-height
  // original on disk and sample the central 16:9 region without stretching.
  new T.TextureLoader().load(import.meta.env.BASE_URL + 'mitre-peak.jpg', (map) => {
    map.colorSpace = T.SRGBColorSpace
    map.flipY = false
    map.anisotropy = 8
    map.repeat.y = map.image.width / map.image.height / (16 / 9)
    map.offset.y = (1 - map.repeat.y) / 2
    for (const item of screen) {
      if (item[0].map === item[1]) item[0].map = map
      item[1] = map
    }
    draw()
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
  function show(map) {
    for (const [mat, poster] of screen) {
      mat.map = map || poster
      mat.needsUpdate = true
    }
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
    frame = (frame + 1) % 100
    draw()
  }
  function pause() {
    clearTimeout(timer)
    clearInterval(timer)
    playing = false
    video.pause()
    state()
  }
  function reset() {
    request++
    pause()
    show()
    fallback = false
    frame = 0
    loaded = false
    if (userURL) URL.revokeObjectURL(userURL)
    userURL = null
    video.removeAttribute('src')
    video.load()
    $('playerStatus').hidden = true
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
    if (!video.hasAttribute('src')) video.src = userURL || import.meta.env.BASE_URL + sample + '.mp4'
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
    show(texture)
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
  return () => playing && !fallback
}
