// Reference jackets are opt-in. Only visible books and explicit lookups make a request.
// Share an in-flight image between the shelf and the full-size 3D jacket.
export function coverArt(dialog, books) {
  const gallery = dialog.querySelector('#gallery')
  const toggle = dialog.querySelector('#galleryArt')
  const caption = dialog.querySelector('#artCaption')
  const images = new Map(),
    loading = new Map(),
    requested = new Set(),
    missed = new Set()
  const visible = new Set()
  let jobs = 0,
    timer
  const recent = []
  const period = 300000
  const hint = 'Sends visible ISBNs only. Editions may differ.'
  function available(b) {
    return (toggle.checked || requested.has(b.isbn)) && images.get(b.isbn)
  }
  async function lookup(b, manual = false) {
    const id = b.isbn
    if (manual) requested.add(id)
    if (images.has(id)) return images.get(id)
    if (loading.has(id)) return loading.get(id)
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.referrerPolicy = 'no-referrer'
    img.src = 'https://covers.openlibrary.org/b/isbn/' + id + '-L.jpg?default=false'
    recent.push(Date.now())
    const promise = img
      .decode()
      .then(() => {
        if (img.width < 50) throw new Error('Missing cover')
        images.set(id, img)
        missed.delete(id)
        return img
      })
      .catch((error) => {
        missed.add(id)
        throw error
      })
      .finally(() => loading.delete(id))
    loading.set(id, promise)
    return promise
  }
  function pump() {
    clearTimeout(timer)
    if (!dialog.open || gallery.hidden || !toggle.checked || document.hidden) return
    while (recent.length && recent[0] + period <= Date.now()) recent.shift()
    caption.textContent = hint
    for (const button of visible) {
      if (jobs >= 3) break
      const b = books[Number(button.dataset.cover)]
      if (!button.isConnected || button.dataset.art || missed.has(b.isbn)) continue
      // Leave headroom for explicitly requested covers within the ISBN provider's limit.
      if (!images.has(b.isbn) && recent.length >= 75) {
        caption.textContent = 'Pausing lookups briefly to respect Open Library’s request limit.'
        timer = setTimeout(pump, Math.max(500, recent[0] + period - Date.now() + 100))
        break
      }
      jobs++
      button.dataset.art = 'pending'
      lookup(b)
        .then((img) => {
          if (!button.isConnected || !toggle.checked) return
          const c = button.querySelector('canvas')
          c.getContext('2d').drawImage(img, 0, 0, c.width, c.height)
          button.dataset.art = 'catalogue'
        })
        .catch(() => {
          button.dataset.art = 'unavailable'
        })
        .finally(() => {
          jobs--
          pump()
        })
    }
  }
  const observer = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (e.isIntersecting && e.intersectionRatio >= 0.24) visible.add(e.target)
        else visible.delete(e.target)
      }
      clearTimeout(timer)
      timer = setTimeout(pump, 180)
    },
    { root: gallery, threshold: 0.24 },
  )
  function stop() {
    observer.disconnect()
    visible.clear()
    clearTimeout(timer)
  }
  function watch() {
    stop()
    if (!toggle.checked) return
    for (const el of gallery.querySelectorAll('[data-cover]')) {
      const b = books[Number(el.dataset.cover)]
      if (b.isbn && !b.face) observer.observe(el)
    }
  }
  document.addEventListener('visibilitychange', pump)
  caption.textContent = hint
  return { watch, stop, available, lookup, enabled: () => toggle.checked }
}
