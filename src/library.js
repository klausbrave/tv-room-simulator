import * as T from 'three'
import { bookcase, collection, imageMap, ledges, rowName, surface } from './volumes.js'
import './library.css'
import { coverArt } from './cover-art.js'
import { readingTable } from './reading-table.js'
const clamp = T.MathUtils.clamp
const fold = (s) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
const pad = (n) => String(n).padStart(2, '0')
function jacket(b, mini = false) {
  const c = document.createElement('canvas')
  c.width = mini ? 324 : 768
  c.height = mini ? 472 : 1120
  const g = c.getContext('2d')
  if (mini) g.scale(324 / 768, 472 / 1120)
  const bg = b.color,
    ink = new T.Color(bg).getHSL({}).l > 0.4 ? '#211d19' : '#fff0ce'
  const style = b.i % 7,
    accent = ['#c0623a', '#e4ab44', '#a8b29c', '#428181', '#ec8857', '#c28f47', '#999cba'][style]
  g.fillStyle = bg
  g.fillRect(0, 0, 768, 1120)
  const glaze = g.createLinearGradient(0, 0, 768, 0)
  for (const [x, k] of [
    [0, '#0e08086c'],
    [0.022, '#ffffff23'],
    [0.047, '#00000044'],
    [0.059, '#fff3'],
    [0.1, '#ffffff01'],
    [0.95, '#0000000c'],
    [1, '#06020030'],
  ])
    glaze.addColorStop(x, k)
  g.fillStyle = glaze
  g.fillRect(0, 0, 768, 1120)
  g.strokeStyle = g.fillStyle = ink
  g.lineWidth = 2
  if (style === 0 || style === 4) g.strokeRect(72, 54, 648, 1010)
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.font = '22px Georgia'
  g.fillText((rowName(b.row) + '     /     ' + pad(b.position)).toUpperCase(), 396, 118)
  if (style % 2) g.fillRect(99, 173, 588, 4)
  else g.fillRect(296, 173, 200, 2)
  function textBlock(str, size, y, maxLines, face) {
    let lines
    do {
      g.font = size + 'px ' + face
      lines = ['']
      for (const word of str.split(' ')) {
        const line = (lines.at(-1) + ' ' + word).trim()
        if (g.measureText(line).width < 563 || !lines.at(-1)) lines[lines.length - 1] = line
        else lines.push(word)
      }
      if (lines.length <= maxLines && lines.every((l) => g.measureText(l).width < 570)) break
      size -= 2
    } while (size > 25)
    lines.forEach((l, j) =>
      g.fillText(l, 396, y + (j - (lines.length - 1) * 0.5) * size * 1.13, 570),
    )
  }
  textBlock(
    style === 1 || style === 5 ? b.title.toUpperCase() : b.title,
    style % 3 === 1 ? 84 : 93,
    411,
    4,
    style === 1 || style === 3 ? 'Arial' : 'Georgia',
  )
  if (b.by) textBlock(b.by, 37, 931, 3, 'Georgia')
  g.save()
  g.translate(396, 737)
  g.lineWidth = 2
  g.globalAlpha = 0.87
  const ellipse = (x, y, w, h = w) => {
    g.beginPath()
    g.ellipse(x, y, w, h, 0, 0, Math.PI * 2)
  }
  if (style === 0) {
    for (let j = 0; j < 26; j++) {
      g.rotate(Math.PI / 26)
      ellipse(0, 0, 109, 13 + (b.i % 8) * 7)
      g.stroke()
    }
  } else if (style === 1) {
    for (let j = -1; j < 2; j++) {
      g.fillStyle = [ink, accent, ink][j + 1]
      ellipse(j * 174, 0, 88)
      g.fill()
    }
    g.fillStyle = bg
    ellipse(17, -11, 58)
    g.fill()
  } else if (style === 2) {
    for (let j = 0; j < 18; j++) {
      g.beginPath()
      g.moveTo(-286, 14 + j * 5)
      g.bezierCurveTo(-80, -243 + j * 12, 102, 170 - j * 6, 286, 13 + j * 6)
      g.stroke()
    }
  } else if (style === 3) {
    for (let j = 0; j < 3; j++) {
      g.fillStyle = [ink, accent, ink][j]
      g.beginPath()
      g.moveTo(-303, 94)
      g.lineTo(-136 + j * 143, -98 + j * 17)
      g.lineTo(149 + j * 73, 94)
      g.closePath()
      g.fill()
    }
  } else if (style === 4) {
    for (let j = 0; j < 19; j++) {
      g.rotate(0.07)
      g.strokeRect(-69 - j * 0.5, -69 - j * 0.5, 138 + j, 138 + j)
    }
  } else if (style === 5) {
    g.fillStyle = accent
    ellipse(0, 0, 113)
    g.fill()
    g.fillStyle = bg
    ellipse(0, 23, 78)
    g.fill()
    g.fillStyle = ink
    for (let j = 0; j < 10; j++) g.fillRect(-262 + 26 * j, 20 + j * 10, 524 - 52 * j, 5)
  } else {
    for (let j = 0; j < 56; j++) {
      g.rotate(2.39996)
      g.fillStyle = j % 4 === 1 ? accent : ink
      ellipse(Math.sqrt(j) * 14, 0, 3 + j * 0.124)
      g.fill()
    }
  }
  g.restore()
  return mini ? c : imageMap(new T.CanvasTexture(c))
}
function dress(mesh, b, data) {
  const { w, h, d } = b.size,
    map = b.face ? data.faces : jacket(b)
  const geo = new T.PlaneGeometry(d, h)
  if (b.face) surface(geo, b.face)
  const cover = new T.Mesh(geo, new T.MeshBasicMaterial({ map, toneMapped: false }))
  cover.rotation.y = Math.PI / 2
  cover.position.x = w / 2 + 0.00018
  mesh.add(cover)
  // Fine deckled lines on exposed page edges, visible only while in hand.
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 256
  const ctx = c.getContext('2d')
  for (let i = 0; i < 512; i++) {
    ctx.fillStyle = 'hsl(40,38%,' + (79 + 16 * Math.random()) + '%)'
    ctx.fillRect(i, 0, 1, 256)
  }
  const edges = new T.Mesh(
    new T.BoxGeometry(w * 0.84, h + 0.00037, d - 0.0009),
    new T.MeshStandardMaterial({ map: imageMap(new T.CanvasTexture(c)) }),
  )
  edges.position.z = -0.0008
  mesh.add(edges)
  return {
    set(tex) {
      if (!b.face) cover.material.map.dispose()
      cover.material.map = tex
    },
    dispose() {
      mesh.remove(cover, edges)
      for (const m of [cover, edges]) {
        if (m.material.map !== data.faces) m.material.map.dispose()
        m.material.dispose()
        m.geometry.dispose()
      }
    },
  }
}
export async function library(root, local, onDraw) {
  const data = bookcase(root, await collection(local))
  const { books } = data,
    counts = [0, 0, 0, 0, 0, 0]
  for (const b of books) b.position = ++counts[b.row]
  onDraw()
  const dialog = document.createElement('dialog')
  dialog.id = 'library'
  dialog.setAttribute('aria-label', 'The bookshelf')
  dialog.innerHTML = `
 <div class="folio">
 <div class="folio-head">
  <div class="folio-name"><svg width="29" height="28" viewBox="0 0 32 28" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="M2 3h6v21H2zm8 3h5v18h-5zm7-1 5-1 6 19-5 1zM0 26h31M2 8h6m2 11h5m8 0 3-1"/></svg>The bookshelf</div>
  <div id="levels" aria-label="Select a shelf"><small>SHELF</small><button id="allBooks" hidden>All</button></div>
  <button id="leaveBooks" aria-label="Back to room"><span>Back to room</span><b>×</b></button>
 </div>
 <div class="bookwork">
 <div class="bindingView"><canvas id="library3d" tabindex="0" aria-label="Choose a book or drag to browse the shelves"></canvas>
 <div id="gallery" hidden tabindex="0" aria-label="Browse book covers"></div>
 <div class="shelfCaption" id="shelfTip"></div>
 <div id="shelfNav"><button id="rowUp" aria-label="Shelf above">↑</button><button id="rowDown" aria-label="Shelf below">↓</button></div>
 </div>
 <div class="folio-index">
 <div class="searchBar"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg><input id="bookQuery" type="search" placeholder="Find a title or author" aria-label="Find a title or author" autocapitalize="off" autocomplete="off"></div>
 <div id="folioModes"><button data-browse="spines">Spines</button><button data-browse="covers">Covers</button><button data-browse="saved">Reading table<span id="readingCount"></span></button></div>
 <div id="listing"><label id="artOptions" hidden><input type="checkbox" id="galleryArt" aria-describedby="artCaption"><span>Show Open Library covers<small id="artCaption"></small></span></label><div class="indexTitle"><strong id="sectionName"></strong><small id="numBooks"></small></div><div id="bookRows"></div></div>
 <div id="inHand" hidden>
 <div class="turnPages"><small id="bookLoc"></small><button id="prevBook" aria-label="Previous book">←</button><button id="nextBook" aria-label="Next book">→</button></div>
 <h2 id="bookTitle"></h2><p id="authorLine"></p><p id="bookNote"></p>
 <button id="putBack">Return to shelf</button>
 <button id="markBook">Save to reading table</button>
 <button id="locateBook">Find on shelf</button>
 <details id="notesBox"><summary>Reading notes</summary><textarea rows="4" id="bookNotes" aria-label="Reading notes" placeholder="A thought, a passage or a page to return to…"></textarea><span id="noteState"></span></details>
 <div class="references"><small id="bindingKind"></small><p id="bookCredit"></p>
 <button id="catalogArt">Try Open Library cover</button>
 <label id="autoLabel"><input type="checkbox" id="autoArt">Look up covers as I pull books</label>
 <a id="citation" target="_blank" rel="noreferrer"></a> <a id="edition" target="_blank" rel="noreferrer">Open Library ↗</a></div>
 </div></div></div></div>`
  document.body.append(dialog)
  const el = (id) => dialog.querySelector('#' + id),
    canvas = el('library3d'),
    search = el('bookQuery')
  const stage = new T.Scene(),
    cam = new T.PerspectiveCamera(25, 1, 0.01, 6),
    shelf = root.clone()
  shelf.position.set(0, 0, 0)
  shelf.rotation.set(0, 0, 0)
  shelf.visible = true
  const volumes = shelf.children
    .filter((m) => m.userData.slot != null)
    .sort((x, y) => x.userData.slot - y.userData.slot)
  const starts = volumes.map((v) => ({ p: v.position.clone(), r: v.rotation.z }))
  const sun = new T.DirectionalLight(0xfff6e7, 2)
  sun.position.set(-0.8, 1.85, 2.2)
  sun.castShadow = true
  sun.shadow.mapSize.set(1024, 2048)
  Object.assign(sun.shadow.camera, {
    left: -0.63,
    right: 0.63,
    bottom: -1.1,
    top: 1.1,
    near: 0.02,
    far: 5,
  })
  sun.target.position.y = 0.83
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.bias = -0.00016
  sun.shadow.normalBias = 0.00023
  sun.shadow.radius = 5
  const ambient = new T.HemisphereLight(0xfffdf5, 0xffe7d4, 1.77)
  stage.add(sun, sun.target, ambient, shelf)
  const hand = new T.Scene(),
    displayLight = new T.DirectionalLight(0xfff7ed, 2.05)
  displayLight.position.set(-1, 2, 3)
  hand.add(displayLight, new T.HemisphereLight(0xfffff9, 0xfff6e6, 1.8))
  const veil = new T.Mesh(
    new T.PlaneGeometry(18, 18),
    new T.MeshBasicMaterial({ color: 0x191612, transparent: true, depthWrite: false }),
  )
  veil.position.z = 0.18
  veil.renderOrder = 100
  veil.visible = false
  stage.add(veil)
  const ray = new T.Raycaster(),
    pointer = new T.Vector2()
  let renderer,
    w,
    h,
    span = 0.64,
    spanY = 0.5,
    raf = 0,
    time = 0,
    row = 1,
    hover = -1,
    down,
    selected = -1,
    queue = -1,
    progress = 0,
    back = false,
    clothes,
    yaw = 0,
    pitch = 0
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
  let eye = 1.36,
    goal = eye
  const focus = (r) =>
    clamp(
      ledges[r] + (r === 0 ? 0.049 : 0.129),
      Math.min(0.8, spanY * 0.5 - 0.015),
      Math.max(0.83, 1.64 - spanY * 0.5 + 0.03),
    )
  const ready = () => dialog.open && renderer
  const draw = () => {
    if (ready() && !raf) raf = requestAnimationFrame(frame)
  }
  const info = (text) => {
    el('shelfTip').textContent = text
  }
  function resize() {
    if (!ready()) return
    w = canvas.clientWidth
    h = canvas.clientHeight
    if (!w || !h) return
    renderer.setSize(w, h, false)
    cam.aspect = w / h
    span = Math.max(0.604, 0.405 * cam.aspect)
    spanY = span / cam.aspect
    cam.fov = T.MathUtils.radToDeg(2 * Math.atan((0.5 * spanY) / 1.54))
    cam.updateProjectionMatrix()
    eye = goal = focus(row)
    draw()
  }
  const covers = coverArt(dialog, books)
  el('galleryArt').onchange = () => {
    table.refresh()
    list()
  }
  const table = readingTable(dialog, data, (b) => covers.available(b) || jacket(b, true), {
    covers,
    pick,
    level,
    restore,
    active: () => selected,
    locate: (k) => {
      over(k)
      volumes[k].position.z += 0.055
      el('bookRows')
        .querySelector('[data-slot="' + k + '"]')
        .scrollIntoView({ block: 'center' })
      draw()
    },
    update: () => {
      mark()
      list()
    },
  })
  const btns = counts.map((_, r) => {
    const btn = document.createElement('button')
    btn.className = 'single-row'
    btn.textContent = r ? String(r) : 'Top'
    btn.setAttribute('aria-label', rowName(r))
    btn.onclick = () => level(r)
    el('levels').append(btn)
    return btn
  })
  function mark() {
    btns.forEach((b, i) => b.setAttribute('aria-pressed', i === row))
    el('rowUp').disabled = !row
    el('rowDown').disabled = row === 5
  }
  function list() {
    const term = fold(search.value).trim()
    const visible = table.filter(books, row, term, fold)
    el('sectionName').textContent = term ? 'Search results' : table.label || rowName(row)
    el('numBooks').textContent = term
      ? visible.length + ' found'
      : visible.length + ' of ' + books.length
    let groups = []
    for (const b of visible) {
      const btn = document.createElement('button')
      btn.dataset.slot = b.i
      for (const [tag, str] of [
        ['small', (term ? (b.row || 'T') + ' · ' : '') + pad(b.position)],
        ['span', b.title],
        ['em', b.by || 'Unidentified'],
        ['b', '↗'],
      ]) {
        const node = document.createElement(tag)
        node.textContent = str
        btn.append(node)
      }
      btn.onmouseenter = () => over(b.i)
      btn.onmouseleave = () => over(-1)
      btn.onclick = () => pick(b.i)
      groups.push(btn)
    }
    if (!groups.length) groups = ['No matching titles or authors.']
    el('bookRows').replaceChildren(...groups)
    el('bookRows').scrollTop = 0
  }
  function level(r, snap = false) {
    if (selected !== -1) restore()
    table.restrict()
    row = clamp(r, 0, 5)
    goal = focus(row)
    if (snap || calm) eye = goal
    search.value = ''
    over(-1)
    mark()
    list()
    draw()
  }
  const tip = 'Select a spine to pull it out  ·  Scroll to browse'
  function over(k) {
    if (selected !== -1) return
    if (table.faceOut) {
      table.mark(k)
      return
    }
    if (hover === k) return
    if (hover >= 0) volumes[hover].position.copy(starts[hover].p)
    el('bookRows').querySelector('.marked')?.classList.remove('marked')
    hover = k
    if (k >= 0) {
      const b = books[k]
      volumes[k].position.z += 0.032
      info(b.title + '  ·  ' + (b.by || rowName(b.row)))
      el('bookRows')
        .querySelector('[data-slot="' + k + '"]')
        ?.classList.add('marked')
    } else info(tip)
    draw()
  }
  function outline(b) {
    table.detail(b)
    el('prevBook').disabled = el('nextBook').disabled =
      table.faceOut && el('gallery').querySelectorAll('[data-cover]').length <= 1
    el('autoLabel').hidden = !local || !b.isbn || !!b.face
    el('listing').hidden = true
    el('inHand').hidden = false
    el('shelfNav').hidden = true
    el('inHand').scrollTop = 0
    el('bookLoc').textContent =
      rowName(b.row) + '    /    ' + pad(b.position) + ' of ' + pad(counts[b.row])
    el('bookTitle').textContent = b.title
    el('authorLine').textContent = b.by || 'Author unidentified'
    el('bookNote').textContent = b.note || ''
    el('bindingKind').textContent = b.face
      ? 'Photographed cover'
      : b.spine && local
        ? 'Photographed spine'
        : 'Modelled binding'
    el('bookCredit').textContent = b.face
      ? 'The front uses the supplied photograph.'
      : local
        ? 'The front is a reconstruction. ' +
          (b.source
            ? 'The linked edition may differ from this copy.'
            : 'The identification is based on the photo alone.')
        : 'Sample collection with original typeset covers.'
    const a = el('citation')
    a.textContent = b.source ? 'View source ↗' : 'Look up title ↗'
    a.href =
      b.source || 'https://search.worldcat.org/search?q=' + encodeURIComponent(b.title + ' ' + b.by)
    a.hidden = !b.by && !b.source
    el('catalogArt').hidden = !b.isbn || !!b.face
    el('catalogArt').disabled = false
    el('catalogArt').textContent = 'Try Open Library cover'
    el('catalogArt').title = 'Request an edition by ISBN from Open Library. Your photo stays here.'
    el('catalogArt').setAttribute(
      'aria-description',
      'Open Library receives the reference ISBN for this title.',
    )
    const ed = el('edition')
    ed.hidden = !b.isbn
    if (b.isbn) ed.href = 'https://openlibrary.org/isbn/' + b.isbn
    info('Drag to turn  ·  Esc to return')
  }
  el('autoArt').onchange = () => {
    if (el('autoArt').checked && !el('catalogArt').hidden) el('catalogArt').click()
  }
  el('catalogArt').onclick = async () => {
    const b = books[selected],
      outfit = clothes,
      button = el('catalogArt')
    if (!b?.isbn || !outfit) return
    button.disabled = true
    button.textContent = 'Checking cover…'
    try {
      const img = await covers.lookup(b, !covers.enabled())
      table.refresh()
      if (outfit !== clothes) return
      outfit.set(imageMap(new T.Texture(img)))
      // A new Texture has no pending GPU upload until it is marked dirty.
      const tex = volumes[selected].children[0].material.map
      tex.needsUpdate = true
      button.hidden = true
      el('bookCredit').textContent =
        'Cover via Open Library · ISBN ' + b.isbn + '. This edition may differ from your copy.'
      draw()
    } catch (err) {
      if (clothes !== outfit) return
      if (err?.code === 'missing') {
        button.textContent = 'No Open Library cover for this ISBN'
      } else if (err?.code === 'offline') {
        button.disabled = false
        button.textContent = 'Offline · retry Open Library cover'
      } else {
        button.disabled = false
        button.textContent = 'Cover unreachable · retry lookup'
      }
    }
  }
  function pick(k) {
    if (!books[k] || (k === selected && !back)) return
    if (selected >= 0) {
      queue = k
      back = true
      draw()
      return
    }
    over(-1)
    const b = books[k]
    row = b.row
    mark()
    if (!table.faceOut) search.value = ''
    if (Math.abs(eye - starts[k].p.y) > spanY * 0.36) eye = goal = focus(row)
    else goal = eye
    selected = k
    queue = -1
    back = false
    progress = 0
    yaw = pitch = 0
    const m = volumes[k]
    hand.add(m)
    clothes = dress(m, b, data)
    outline(b)
    if (
      b.isbn &&
      !b.face &&
      (covers.available(b) || (table.faceOut && covers.enabled()) || el('autoArt').checked)
    )
      el('catalogArt').click()
    canvas.focus({ preventScroll: true })
    draw()
  }
  function restore() {
    if (selected < 0) return
    const v = volumes[selected],
      start = starts[selected]
    clothes.dispose()
    clothes = null
    shelf.add(v)
    v.position.copy(start.p)
    v.rotation.set(0, 0, start.r)
    v.scale.setScalar(1)
    selected = -1
    back = false
    queue = -1
    progress = 0
    veil.visible = false
    el('inHand').hidden = true
    el('shelfNav').hidden = el('listing').hidden = false
    info(tip)
    list()
    draw()
  }
  const turnIn = () => {
    queue = -1
    back = true
    draw()
  }
  const next = (delta) => {
    const sequence = table.faceOut
      ? Array.from(el('gallery').querySelectorAll('[data-cover]'), (n) => +n.dataset.cover)
      : books.map((b) => b.i)
    const i = sequence.indexOf(queue < 0 ? selected : queue)
    if (sequence.length > 1) pick(sequence[(i + delta + sequence.length) % sequence.length])
  }
  const smooth = (p, a, b) => T.MathUtils.smoothstep(p, a, b)
  function frame(now) {
    raf = 0
    if (!ready()) return
    const dt = clamp((now - time) * 0.001, 0.008, 0.065)
    time = now
    if (Math.abs(goal - eye) > 0.0002) {
      eye += (goal - eye) * (1 - Math.exp(-dt * 16))
      draw()
    } else eye = goal
    cam.position.set(0, eye + 0.047, 1.65)
    cam.lookAt(0, eye, 0.09)
    cam.updateMatrixWorld()
    if (selected >= 0) {
      progress = calm ? (back ? 0 : 1) : clamp(progress + dt * (back ? -2.25 : 1.48), 0, 1)
      const v = volumes[selected],
        a = starts[selected],
        move = smooth(progress, 0.25, 1),
        turn = smooth(progress, 0.29, 0.96)
      const d = books[selected].size
      const scale = Math.min((spanY * (h < 520 ? 0.51 : 0.59)) / d.h, (span * 0.51) / d.d)
      // Withdraw along the shelf normal until the boards are clear, then turn the face out.
      v.position.set(
        a.p.x * (1 - move),
        T.MathUtils.lerp(a.p.y, eye + 0.018, move) + 0.019 * Math.sin(move * Math.PI),
        a.p.z + 0.289 * smooth(progress, 0, 0.43) + (0.536 - a.p.z - 0.289) * move,
      )
      v.rotation.set(
        turn * (0.035 + pitch),
        turn * (-1.31 + yaw),
        a.r * (1 - turn) - 0.022 * turn,
        'YXZ',
      )
      v.scale.setScalar(1 + (scale - 1) * move)
      veil.visible = turn > 0.001
      veil.material.opacity = 0.72 * turn
      if (back && progress === 0) {
        const k = queue
        restore()
        if (k >= 0) pick(k)
      } else if (progress < 1 || back) draw()
    }
    renderer.clear()
    renderer.render(stage, cam)
    if (selected >= 0) {
      renderer.clearDepth()
      renderer.render(hand, cam)
    }
    canvas.dataset.pulled = selected >= 0 && progress === 1 ? String(selected) : ''
    canvas.dataset.row = row
  }
  function hit(e) {
    const r = canvas.getBoundingClientRect()
    pointer.set((2 * (e.clientX - r.left)) / r.width - 1, 1 - (2 * (e.clientY - r.top)) / r.height)
    ray.setFromCamera(pointer, cam)
    return ray.intersectObjects(volumes, false)[0]?.object.userData.slot ?? -1
  }
  function scroll(dy) {
    goal = clamp(goal + dy, focus(5), focus(0))
    const k = ledges.map((n, r) => Math.abs(n + (r ? 0.125 : 0.04) - goal))
    let target = k.indexOf(Math.min(...k))
    if (goal === focus(5)) target = 5
    if (target !== row) {
      row = target
      mark()
      if (!search.value) list()
    }
    if (calm || down) eye = goal
    over(-1)
    draw()
  }
  canvas.onwheel = (e) => {
    e.preventDefault()
    if (selected < 0)
      scroll((-clamp(e.deltaY * (e.deltaMode === 1 ? 19 : 1), -165, 165) * spanY) / h)
  }
  canvas.onpointerdown = (e) => {
    if (e.button !== 0) return
    canvas.setPointerCapture(e.pointerId)
    down = {
      x: e.clientX,
      y: e.clientY,
      startY: goal,
      yaw,
      pitch,
      slot: selected < 0 ? hit(e) : -1,
    }
  }
  canvas.onpointermove = (e) => {
    if (!down) {
      if (selected < 0) {
        over(hit(e))
        canvas.style.cursor = hover >= 0 ? 'pointer' : 'grab'
      } else canvas.style.cursor = 'grab'
      return
    }
    const x = e.clientX - down.x,
      y = e.clientY - down.y
    if (selected >= 0) {
      yaw = down.yaw + x * 0.013
      pitch = clamp(down.pitch + y * 0.008, -1.35, 1.35)
      draw()
    } else if (Math.hypot(x, y) > 4) scroll(down.startY + (y * spanY) / h - goal)
  }
  canvas.onpointerup = (e) => {
    if (
      down &&
      Math.hypot(e.clientX - down.x, e.clientY - down.y) < 5 &&
      selected < 0 &&
      down.slot >= 0
    )
      pick(down.slot)
    down = null
  }
  canvas.onpointerleave = () => {
    if (!down) over(-1)
  }
  canvas.onpointercancel = () => (down = null)
  const leave = () => {
    if (selected !== -1) restore()
    over(-1)
    dialog.close()
    covers.stop()
    table.refresh()
  }
  el('leaveBooks').onclick = leave
  el('rowUp').onclick = () => level(row - 1)
  el('rowDown').onclick = () => level(row + 1)
  el('prevBook').onclick = () => next(-1)
  el('nextBook').onclick = () => next(1)
  el('putBack').onclick = turnIn
  search.oninput = () => {
    if (selected >= 0) restore()
    list()
  }
  dialog.oncancel = (e) => {
    e.preventDefault()
    if (selected >= 0) turnIn()
    else leave()
  }
  dialog.onkeydown = (e) => {
    e.stopPropagation()
    if (e.target === el('bookNotes')) {
      if (e.key === 'Escape') e.target.blur()
      return
    }
    if (e.target === search) {
      if (e.key === 'Enter') el('bookRows').querySelector('button')?.click()
      return
    }
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
      e.preventDefault()
      const step = ['ArrowUp', 'ArrowLeft'].includes(e.key) ? -1 : 1
      if (selected >= 0) next(step)
      else if (table.faceOut) table.move(step * 188)
      else level(row + step)
    }
    if (e.key === '/' && !e.metaKey) {
      e.preventDefault()
      search.focus()
    }
  }
  new ResizeObserver(resize).observe(canvas)
  return (slot = -1, view = 'spines') => {
    if (!renderer) {
      renderer = new T.WebGLRenderer({
        canvas,
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      })
      renderer.outputColorSpace = T.SRGBColorSpace
      renderer.toneMapping = T.ACESFilmicToneMapping
      renderer.toneMappingExposure = 1
      renderer.setPixelRatio(Math.min(2, devicePixelRatio))
      renderer.autoClear = false
      renderer.shadowMap.enabled = true
      renderer.shadowMap.type = T.PCFShadowMap
    }
    dialog.showModal()
    canvas.focus({ preventScroll: true })
    resize()
    level(books[slot]?.row ?? row, true)
    info(tip)
    table.change(view)
    if (books[slot])
      requestAnimationFrame(() => {
        if (ready()) pick(slot)
      })
  }
}
