import './reading-table.css'

export function readingTable(
  dialog,
  data,
  thumbnail,
  { pick, level, restore, active, locate, update, covers },
) {
  const el = (id) => dialog.querySelector('#' + id)
  const gallery = el('gallery')
  const key = 'room.books.' + (data.local ? 'local' : 'sample') + '.v1'
  let entries = {},
    view = 'spines',
    last = '',
    all = false,
    dirty = false
  try {
    entries = JSON.parse(localStorage.getItem(key) || '{}') || {}
  } catch {}
  const id = (b) => b.i + '_' + b.title
  const saved = (b) => entries[id(b)]?.saved
  const noted = (b) => entries[id(b)]?.note || ''
  const selected = () => data.books[active()]
  let prior = ''
  function count() {
    const n = data.books.filter(saved).length
    el('readingCount').textContent = n ? ' ' + n : ''
  }
  function persist(b, obj) {
    const k = id(b)
    entries[k] = { ...entries[k], ...obj }
    try {
      localStorage.setItem(key, JSON.stringify(entries))
    } catch {
      el('noteState').textContent = 'Only stored for this visit'
    }
    dirty = true
    count()
  }
  el('markBook').onclick = () => {
    const b = selected()
    if (!b) return
    persist(b, { saved: !saved(b) })
    detail(b)
  }
  el('bookNotes').oninput = (e) => {
    const b = selected()
    if (!b) return
    el('noteState').textContent = 'Saved in this browser'
    persist(b, { note: e.target.value, saved: true })
    el('markBook').textContent = 'On reading table ✓'
  }
  function detail(b) {
    el('markBook').textContent = saved(b) ? 'On reading table ✓' : 'Save to reading table'
    el('markBook').setAttribute('aria-pressed', !!saved(b))
    el('markBook').title = saved(b)
      ? 'Remove from reading table'
      : 'Keep this copy on the reading table'
    el('bookNotes').value = noted(b)
    el('noteState').textContent = 'Private to this browser'
    el('notesBox').open = !!noted(b)
    el('folioModes').hidden = true
    gallery.hidden = true
    el('allBooks').hidden = true
  }
  function change(v) {
    const k = active()
    view = v
    all = v !== 'spines'
    if (k >= 0) restore()
    el('bookQuery').value = ''
    last = ''
    update()
  }
  for (const b of dialog.querySelectorAll('[data-browse]'))
    b.onclick = () => change(b.dataset.browse)
  el('allBooks').onclick = () => {
    all = true
    el('bookQuery').value = ''
    last = ''
    update()
  }
  el('locateBook').onclick = () => {
    const k = active()
    view = 'spines'
    all = false
    level(data.books[k].row, true)
    locate(k)
  }
  function filter(books, row, term, fold) {
    const list = books.filter(
      (b) =>
        (view !== 'saved' || saved(b)) &&
        (term
          ? fold(b.title + ' ' + b.by + ' ' + (b.note || '') + ' ' + noted(b)).includes(term)
          : all || b.row === row),
    )
    if (active() >= 0) return list
    el('folioModes').hidden = false
    for (const b of dialog.querySelectorAll('[data-browse]'))
      b.setAttribute('aria-pressed', b.dataset.browse === view)
    const faceOut = view !== 'spines'
    el('allBooks').hidden = !faceOut
    el('allBooks').setAttribute('aria-pressed', all || !!term)
    if (all || term)
      for (const b of dialog.querySelectorAll('#levels .single-row'))
        b.setAttribute('aria-pressed', false)
    el('artOptions').hidden = !faceOut || !data.local
    gallery.hidden = !faceOut
    el('shelfNav').hidden = faceOut
    if (!faceOut) {
      covers.stop()
      prior = ''
      return list
    }
    const signature = view + '-' + list.map((b) => b.i).join()
    if (signature === last && !dirty) return list
    const offset = signature === prior ? gallery.scrollTop : 0
    prior = last = signature
    dirty = false
    const grid = document.createElement('div')
    grid.className = 'faceOut'
    for (const b of list) {
      const button = document.createElement('button')
      button.dataset.cover = b.i
      button.setAttribute('aria-label', 'Pull out ' + b.title)
      button.title = b.title + (b.by ? ' · ' + b.by : '')
      const height = Math.min(1, 0.832 + (0.165 * (b.h - 100)) / 175)
      button.style.setProperty('--bookHeight', (height * 100).toFixed(1) + '%')
      button.style.setProperty(
        '--bookWidth',
        (height * (1.08 + 0.06 * Math.cos(b.i)) * 100).toFixed(1) + '%',
      )
      const c = document.createElement('canvas')
      c.width = 324
      c.height = 472
      const ctx = c.getContext('2d')
      ctx.imageSmoothingQuality = 'high'
      if (b.face) {
        const image = data.faces.image,
          [x, y, w, h] = b.face
        ctx.drawImage(
          image,
          x * image.width,
          y * image.height,
          w * image.width,
          h * image.height,
          0,
          0,
          324,
          472,
        )
      } else ctx.drawImage(thumbnail(b), 0, 0, 324, 472)
      button.append(c)
      if (saved(b)) {
        const flag = document.createElement('i')
        flag.setAttribute('aria-label', 'Saved to reading table')
        button.append(flag)
      }
      button.onclick = () => pick(b.i)
      button.onmouseenter = () =>
        el('bookRows')
          .querySelector('[data-slot="' + b.i + '"]')
          ?.classList.add('marked')
      button.onmouseleave = () =>
        el('bookRows').querySelector('.marked')?.classList.remove('marked')
      grid.append(button)
    }
    const text = document.createElement('span')
    text.className = 'galleryCredit'
    text.textContent =
      'Jackets are reconstructions unless a cover photo or catalogue image is available.'
    if (!list.length) {
      const msg = document.createElement('div')
      msg.className = 'emptyTable'
      msg.textContent =
        view === 'saved' && !term
          ? 'Save a book or write a note to keep it here.'
          : 'No matches here. Try a different shelf or search.'
      gallery.replaceChildren(msg)
    } else gallery.replaceChildren(grid, text)
    gallery.scrollTop = offset
    covers.watch()
    return list
  }
  count()
  return {
    detail,
    filter,
    change,
    get faceOut() {
      return view !== 'spines'
    },
    get label() {
      return view === 'saved' ? 'Reading table' : all ? 'All covers' : ''
    },
    restrict() {
      all = false
    },
    refresh() {
      dirty = true
    },
    mark(k) {
      gallery.querySelector('.lit')?.classList.remove('lit')
      if (k >= 0) gallery.querySelector('[data-cover="' + k + '"]')?.classList.add('lit')
    },
    move(delta) {
      gallery.scrollBy({ top: delta, behavior: 'smooth' })
    },
  }
}
