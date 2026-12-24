import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

export const ledges = [1.51, 1.229, 0.945, 0.649, 0.36, 0.07]
export const rowName = (r) => (r ? 'Shelf ' + r : 'Top stacks')
const rgb = (x) => new T.Color(x)
export function imageMap(tex) {
  tex.colorSpace = T.SRGBColorSpace
  tex.anisotropy = 8
  return tex
}
export function surface(geo, rect) {
  const [x, y, w, h] = rect,
    uv = geo.attributes.uv
  for (let k = 0; k < uv.count; k++) uv.setXY(k, x + uv.getX(k) * w, 1 - y - h + uv.getY(k) * h)
  return geo
}
export async function collection(local) {
  if (!local) return sample()
  const get = (name) => new T.TextureLoader().loadAsync('./private/' + name + '.webp').then(imageMap)
  const [books, atlas, faces] = await Promise.all([
    fetch('./private/collection.json').then((r) => r.json()),
    get('spines'),
    get('faces'),
  ])
  return { books, atlas, faces, local }
}

// A small synthetic collection for installs without a private catalogue.
function sample() {
  const works = [
    'Emma|Jane Austen',
    'Great Expectations|Charles Dickens',
    'Persuasion|Jane Austen',
    'The Odyssey|Homer',
    'The Iliad|Homer',
    'Wuthering Heights|Emily Brontë',
    'The Time Machine|H. G. Wells',
    'Little Women|Louisa May Alcott',
    'The Scarlet Letter|Nathaniel Hawthorne',
    'The War of the Worlds|H. G. Wells',
    'Middlemarch|George Eliot',
    'Jane Eyre|Charlotte Brontë',
    'Walden|Henry David Thoreau',
    'The Wind in the Willows|Kenneth Grahame',
    'Silas Marner|George Eliot',
    'The Awakening|Kate Chopin',
    'Moby Dick|Herman Melville',
    'North and South|Elizabeth Gaskell',
    'Oliver Twist|Charles Dickens',
    'Hamlet|William Shakespeare',
    'Anna Karenina|Leo Tolstoy',
    'The Republic|Plato',
    'Bleak House|Charles Dickens',
    'The Secret Garden|Frances Hodgson Burnett',
    'Vanity Fair|W. M. Thackeray',
    'The Jungle Book|Rudyard Kipling',
    'The Golden Bowl|Henry James',
    'The Aeneid|Virgil',
    'Siddhartha|Hermann Hesse',
    'King Lear|William Shakespeare',
    'The Call of the Wild|Jack London',
    'The Awakening of Spring|Frank Wedekind',
    'The Red House Mystery|A. A. Milne',
    'A Study in Scarlet|Arthur Conan Doyle',
    'The Moonstone|Wilkie Collins',
    'The White Company|Arthur Conan Doyle',
    'The Secret Agent|Joseph Conrad',
    'The Tempest|William Shakespeare',
    'Snow White|Brothers Grimm',
    'The Woman in White|Wilkie Collins',
    'A Little Princess|Frances Hodgson Burnett',
    'The Blue Castle|L. M. Montgomery',
    'Dracula|Bram Stoker',
    'A Tale of Two Cities|Charles Dickens',
    'Frankenstein|Mary Shelley',
    'White Fang|Jack London',
    'The Voyage Out|Virginia Woolf',
    'A Passage to India|E. M. Forster',
    'Kim|Rudyard Kipling',
    'The Art of War|Sun Tzu',
    'David Copperfield|Charles Dickens',
    'Don Quixote|Miguel de Cervantes',
    'The Prince and the Pauper|Mark Twain',
    'Cranford|Elizabeth Gaskell',
    'The Lost World|Arthur Conan Doyle',
    'A Room with a View|E. M. Forster',
    'Pride and Prejudice|Jane Austen',
    'The Painted Veil|W. Somerset Maugham',
    'The Wonderful Wizard of Oz|L. Frank Baum',
    'Orlando|Virginia Woolf',
    'The Island of Doctor Moreau|H. G. Wells',
    'The Tenant of Wildfell Hall|Anne Brontë',
    'War and Peace|Leo Tolstoy',
    'The House of Mirth|Edith Wharton',
    'Tales of the Jazz Age|F. Scott Fitzgerald',
    'A Christmas Carol|Charles Dickens',
    'The Mill on the Floss|George Eliot',
    'Robinson Crusoe|Daniel Defoe',
    'Treasure Island|Robert Louis Stevenson',
    'The Sun Also Rises|Ernest Hemingway',
    'The Count of Monte Cristo|Alexandre Dumas',
    'The Return of the Native|Thomas Hardy',
    'The Railway Children|E. Nesbit',
    'My Ántonia|Willa Cather',
    'The Age of Innocence|Edith Wharton',
    'The Great Gatsby|F. Scott Fitzgerald',
    'The Three Musketeers|Alexandre Dumas',
    'The Little Mermaid|Hans Christian Andersen',
    'The Trial|Franz Kafka',
    'Les Misérables|Victor Hugo',
  ]
  const c = document.createElement('canvas')
  c.width = 960
  c.height = 4096
  const ctx = c.getContext('2d')
  const books = works.map((s, i) => {
    const [title, by] = s.split('|'),
      color = [
        '#e9dac4',
        '#382527',
        '#ac442e',
        '#314d57',
        '#c48432',
        '#ece4da',
        '#242335',
        '#6b2737',
        '#2e433c',
        '#426d81',
        '#332f34',
        '#9b5247',
        '#aea986',
      ][(i * 7 + Math.floor(i / 5)) % 13],
      x = (i % 10) * 96,
      y = Math.floor(i / 10) * 512
    ctx.save()
    ctx.translate(x, y)
    ctx.fillStyle = color
    ctx.fillRect(0, 0, 96, 512)
    ctx.translate(48, 20)
    ctx.rotate(Math.PI / 2)
    ctx.fillStyle = rgb(color).r > 0.68 ? '#29221f' : '#f5dfaa'
    ctx.fillRect(0, -47, 2, 94)
    ctx.fillRect(465, -47, 3, 94)
    ctx.font = i % 3 === 0 ? 'bold 28px Arial' : '32px Georgia'
    ctx.fillText(title, 14, 10, 342)
    ctx.font = '16px Arial'
    ctx.fillText(by.split(' ').pop().toUpperCase(), 375, 5, 78)
    ctx.restore()
    const row = i < 5 ? 0 : 1 + Math.floor((i - 5) / 15)
    return {
      i,
      title,
      by,
      row,
      color,
      w: row ? 17 + ((i * 7) % 29) : [34, 28, 22, 34, 19][i],
      h: row ? 182 + ((i * 23) % 76) : [279, 243, 204, 241, 222][i],
      d: 137 + (i % 4) * 7,
      spine: [(x + 1) / 960, (y + 1) / 4096, 94 / 960, 510 / 4096],
    }
  })
  return { books, atlas: imageMap(new T.CanvasTexture(c)), local: false }
}

function binding(info, paint) {
  const { w, h, d, color, spine } = info,
    a = w / 2,
    b = h / 2,
    c = d / 2
  // Faces meet at the round spine. Inset the page block and overhang both boards.
  const pos = [],
    uv = [],
    cols = [],
    index = []
  function quad(A, B, C, D, base, shades, rect) {
    const ix = pos.length / 3,
      col = rgb(base)
    let [x, y, u, v] = rect || paint.white
    for (const [i, p] of [A, B, C, D].entries()) {
      pos.push(...p)
      uv.push(x + (i === 1 || i === 2 ? u : 0), 1 - y - (i < 2 ? v : 0))
      const f = shades[i]
      cols.push(col.r * f, col.g * f, col.b * f)
    }
    index.push(ix, ix + 1, ix + 2, ix, ix + 2, ix + 3)
  }
  const seg = [0, 0.034, 0.082, 0.15, 0.44, 0.74, 0.94, 0.98, 1],
    curve = (t) => c + Math.sin(Math.PI * t) * Math.min(0.00145, a * 0.22),
    levels = [0, 0.012, 0.09, 0.72, 0.97, 0.995, 1],
    shade = [0.45, 0.83, 0.96, 1, 0.91, 0.77, 0.39]
  const l = [0.32, 0.78, 0.96, 1, 1.02, 1, 0.92, 0.66, 0.31]
  for (let j = 1; j < levels.length; j++)
    for (let k = 1; k < seg.length; k++) {
      const s = seg[k - 1],
        t = seg[k],
        v = levels[j - 1],
        u = levels[j],
        at = (x, y) => [(2 * x - 1) * a, (2 * y - 1) * b, curve(x)]
      const rect = spine && [
        spine[0] + spine[2] * s,
        spine[1] + spine[3] * (1 - u),
        spine[2] * (t - s),
        spine[3] * (u - v),
      ]
      quad(
        at(s, v),
        at(t, v),
        at(t, u),
        at(s, u),
        spine ? '#ffffff' : color,
        [shade[j - 1] * l[k - 1], shade[j - 1] * l[k], shade[j] * l[k], shade[j] * l[k - 1]],
        rect,
      )
    }
  const lip = Math.min(0.00115, a * 0.21),
    edge = a - lip
  for (let s of [-1, 1]) {
    const x = s * a
    quad([x, -b, s * c], [x, -b, -s * c], [x, b, -s * c], [x, b, s * c], color, [0.68, 0.9, 1, 0.94])
    quad([s * edge, -b, -c], [x, -b, -c], [x, b, -c], [s * edge, b, -c], color, [0.4, 0.8, 0.8, 0.5])
    const y = s * b
    quad([-a, y, s * c], [a, y, s * c], [a, y, -s * c], [-a, y, -s * c], color, [1, 1, 0.63, 0.63])
  }
  const p = b + 0.00006
  quad(
    [-edge, p, c - 0.001],
    [edge, p, c - 0.001],
    [edge, p, -c + 0.001],
    [-edge, p, -c + 0.001],
    iPaper(info.i),
    [0.81, 0.95, 0.66, 0.61],
  )
  quad(
    [edge, -b + 0.001, -c - 0.00006],
    [-edge, -b + 0.001, -c - 0.00006],
    [-edge, b - 0.001, -c - 0.00006],
    [edge, b - 0.001, -c - 0.00006],
    iPaper(info.i),
    [0.77, 0.84, 0.93, 0.8],
  )
  const geo = new T.BufferGeometry()
  for (const [name, data, count] of [
    ['position', pos, 3],
    ['uv', uv, 2],
    ['color', cols, 3],
  ])
    geo.setAttribute(name, new T.Float32BufferAttribute(data, count))
  geo.setIndex(index)
  geo.computeVertexNormals()
  const m = new T.Mesh(geo, paint.mat)
  m.userData.slot = info.i
  m.castShadow = m.receiveShadow = true
  return m
}
const iPaper = (i) => ['#fff2d8', '#eadabb', '#fff6e2', '#e2d4b8', '#f4ebdb'][i % 5]

export function bookcase(root, data) {
  const { books, atlas, local } = data
  root.clear()
  const white = [0.999, 0.999, 0, 0]
  if (!local) {
    const ctx = atlas.image.getContext('2d')
    ctx.fillStyle = 'white'
    ctx.fillRect(948, 4080, 12, 16)
  }
  const paint = {
    white,
    mat: new T.MeshStandardMaterial({
      map: atlas,
      vertexColors: true,
      side: T.DoubleSide,
      roughness: 0.67,
    }),
  }
  const wood = new T.MeshStandardMaterial({ color: '#f6efdd', roughness: 0.53 })
  const board = (x, y, z, w, h, d, r = 0.003, mat = wood) => {
    const g = new T.Mesh(new RoundedBoxGeometry(w, h, d, 2, r), mat)
    g.position.set(x, y, z)
    g.castShadow = g.receiveShadow = true
    root.add(g)
    return g
  }
  board(0, 0.043, 0, 0.562, 0.068, 0.235)
  for (const x of [-0.284, 0.284]) board(x, 0.746, 0, 0.018, 1.492, 0.256, 0.005)
  for (let row = 0; row <= 5; row++) {
    const y = ledges[row]
    board(0, y - 0.0095, 0, row ? 0.553 : 0.586, 0.019, 0.262, 0.005)
    if (!row) continue
    const h = ledges[row - 1] - y - 0.018
    board(0, y + h / 2, -0.118, 0.557, h, 0.01, 0.001, new T.MeshStandardMaterial({ color: '#998467' }))
    // Soft, recessed edges along the backboard and under the shelf above.
    const c = document.createElement('canvas')
    c.width = 256
    c.height = 64
    const ctx = c.getContext('2d')
    let grad = ctx.createLinearGradient(0, 0, 0, 64)
    ;['#2c2018', '#847461', '#a39583', '#948570', '#473429'].forEach((v, i) =>
      grad.addColorStop([0, 0.13, 0.36, 0.66, 1][i], v),
    )
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, 256, 64)
    grad = ctx.createLinearGradient(0, 0, 256, 0)
    for (let t of [0, 0.1, 0.9, 1]) grad.addColorStop(t, t === 0 || t === 1 ? '#2e2316bb' : '#0000')
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, 256, 64)
    const back = new T.Mesh(
      new T.PlaneGeometry(0.55, h),
      new T.MeshBasicMaterial({ map: imageMap(new T.CanvasTexture(c)), toneMapped: false }),
    )
    back.position.set(0, y + h / 2, -0.112)
    root.add(back)
  }
  const add = (item, x, y, z, angle, w, h, d) => {
    const info = { ...item, w, h, d }
    const m = binding(info, paint)
    m.position.set(x, y, z)
    m.rotation.z = angle
    root.add(m)
    item.size = { w, h, d }
  }
  for (let row = 1; row <= 5; row++) {
    const list = books.filter((v) => v.row === row && !v.stacked)
    const sum = list.reduce((a, b) => a + b.w, 0),
      gap = 0.00072,
      lean = [0, 0.067, 0.012, 0.035, 0.021, 0.131][row]
    const sx = (0.542 - gap * list.length - 0.246 * lean) / sum
    let x = -0.271 + lean * 0.246
    for (const [j, v] of list.entries()) {
      let w = v.w * sx,
        h = v.h * 0.001,
        d = v.d * 0.001
      const t = j / (list.length - 1),
        ang = lean * (1 - t * 0.8) + 0.004 * Math.sin(j * 0.63 + row)
      if (row === 3 && local && t > 0.685) h = Math.min(h, 0.189)
      const z = 0.112 - d * 0.5 - 0.011 * (0.97 + Math.sin(v.i * 3.45)) - 0.012 * (v.i % 7 === 4)
      add(
        v,
        x + w * 0.5 - Math.sin(ang) * h * 0.5,
        ledges[row] + Math.cos(ang) * h * 0.5 + Math.abs(Math.sin(ang)) * w * 0.5,
        z,
        ang,
        w,
        h,
        d,
      )
      x += w + gap
    }
  }
  const horizontal = (v, x, level, z) => {
    add(v, x, level + v.w * 0.0005, z, Math.PI * 0.5, v.w * 0.001, v.h * 0.001, v.d * 0.001)
    return level + v.w * 0.001 + 0.0004
  }
  let low = horizontal(books[1], -0.135, ledges[0], 0.031)
  horizontal(books[0], -0.142, low, 0.009)
  low = horizontal(books[4], 0.144, ledges[0], 0.018)
  low = horizontal(books[3], 0.144, low, 0.011)
  horizontal(books[2], 0.138, low, 0.034)
  if (local) {
    let level = ledges[3] + 0.189
    for (const b of books.filter((x) => x.row === 3 && x.stacked))
      level = horizontal(b, 0.179, level, 0.052)
  }
  return data
}
