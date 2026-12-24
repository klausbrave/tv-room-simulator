import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { imageMap, surface } from './volumes.js'

const tau = Math.PI * 2
const finish = (color, rest = {}) => new T.MeshStandardMaterial({ color, roughness: 0.78, ...rest })
function put(g, geo, mat, x = 0, y = 0, z = 0) {
  const m = new T.Mesh(geo, mat)
  m.position.set(x, y, z)
  m.castShadow = m.receiveShadow = true
  g.add(m)
  return m
}
function block(g, m, x, y, z, w, h, d, bevel = 0.001) {
  return put(g, new RoundedBoxGeometry(w, h, d, 2, bevel), m, x, y, z)
}
function knob(g, x, y) {
  const steel = finish('#faffff', { metalness: 0.93, roughness: 0.145 })
  const stem = (r, d, z) => {
    put(g, new T.CylinderGeometry(r, r, d, 32), steel, x, y, z).rotation.x = Math.PI / 2
  }
  stem(0.036, 0.008, 0.009)
  stem(0.027, 0.008, 0.016)
  stem(0.012, 0.046, 0.04)
  put(g, new T.SphereGeometry(0.0295, 32, 16), steel, x, y, 0.071).scale.z = 0.87
}
function section(objects, model, key, side, x, y, z, r = 0) {
  const g = new T.Group()
  g.position.set(x, y, z)
  g.rotation.y = r
  g.userData.side = side
  objects[key] = g
  model.add(g)
  return g
}

function joinery(objects, model, dims, material) {
  const { W, D, openings } = dims,
    op = (key) => openings.find((x) => x.key === key)
  const hall = op('hall'),
    glass = op('blocks'),
    kitchen = op('kitchen')
  const door = section(
    objects,
    model,
    'wall-pair',
    'front',
    W - (kitchen.near + kitchen.far) / 2,
    0,
    D,
    Math.PI,
  )
  const wall = section(objects, model, 'wall-hall', 'left', 0, 0, D, Math.PI / 2)
  objects['wall-left'].traverse((o) => {
    if (
      /^(Hall joinery|Nickel hardware|Latch|Glass mortar|Prismatic glass block)$/.test(o.material?.name)
    )
      o.visible = false
  })
  const trim = finish('#eee9de', { roughness: 0.49 }),
    shadow = finish('#bfb6a6'),
    shade = finish('#d5d4cb')
  const half = (kitchen.far - kitchen.near - 0.059) / 2
  block(door, shadow, 0, 0.974, -0.062, 2 * half + 0.036, 1.94, 0.011)
  for (const sign of [-1, 1]) {
    const x = (half / 2 + 0.0018) * sign
    block(door, trim, x, 0.969, -0.027, half - 0.003, 1.919, 0.043, 0.003)
    for (const s of [-1, 1]) {
      const center = x + s * 0.133,
        l = (s + 1) / 2 + (sign + 1)
      // A recessed panel below each of the tall glass lights.
      const width = 0.203
      block(door, shade, center, 0.391, -0.004, width, 0.513, 0.009)
      for (const t of [-1, 1]) {
        block(door, shadow, center + t * 0.105, 0.396, 0.001, 0.009, 0.536, 0.012)
        block(door, trim, center + t * 0.109, 0.396, 0.005, 0.014, 0.536, 0.018, 0.004)
        block(door, trim, center, 0.396 + t * 0.261, 0.006, 0.22, 0.016, 0.018, 0.004)
        block(door, trim, center + t * 0.11, 1.314, 0.001, 0.015, 1.067, 0.017, 0.004)
        block(door, trim, center, 1.314 + t * 0.528, 0.001, 0.232, 0.016, 0.017, 0.003)
      }
      put(door, material.plane(l, 0.207, 1.048), material.light, center, 1.314, -0.003)
    }
    knob(door, sign * 0.067, 0.719)
  }
  const w = hall.far - hall.near,
    mid = (hall.far + hall.near) / 2
  for (const s of [-1, 1])
    block(wall, trim, mid + s * (w / 2 - 0.012), 0.984, -0.051, 0.027, 1.968, 0.127, 0.002)
  block(wall, trim, mid, 1.962, -0.05, w + 0.032, 0.042, 0.132, 0.003)
  block(wall, finish('#d2d4d2'), mid, 0.969, -0.021, w - 0.059, 1.921, 0.043, 0.003)
  knob(wall, hall.far - 0.099, 0.932)
  for (const y of [0.24, 0.91, 1.72])
    block(wall, finish('#68654f', { metalness: 0.66 }), hall.near + 0.028, y, 0.004, 0.009, 0.079, 0.013)
  const a = glass.near,
    sw = (glass.far - a) / 3,
    sh = glass.top / 10
  block(wall, trim, a + sw * 1.5, sh * 5, -0.066, sw * 3, sh * 10, 0.083)
  for (let j = 0; j <= 10; j++)
    block(wall, trim, a + sw * 1.5, j * sh, -0.029, 3 * sw, 0.012, 0.08, 0.003)
  for (let i = 0; i <= 3; i++) block(wall, trim, a + i * sw, sh * 5, -0.029, 0.014, 10 * sh, 0.08, 0.003)
  for (let i = 0; i < 3; i++)
    for (let j = 0; j < 10; j++) {
      const [x, y, u, v] = material.regions[4]
      const tile = new RoundedBoxGeometry(sw - 0.012, sh - 0.013, 0.054, 3, 0.012)
      surface(tile, [
        x + (u * (i + 0.02)) / 3,
        y + (v * (9 - j + 0.02)) / 10,
        (u * 0.96) / 3,
        (v * 0.96) / 10,
      ])
      put(wall, tile, material.light, a + sw * (i + 0.5), sh * (j + 0.5), -0.016)
    }
}
function pillow(g, x, y, z, w, h, slot, ry, rz, material, fringe = false) {
  const group = new T.Group()
  group.position.set(x, y, z)
  group.rotation.set(-0.32, ry, rz, 'YXZ')
  g.add(group)
  const seam = (s, t) => [
    w * 0.5 * s * (1 - 0.1 * (1 - t * t)),
    h * 0.5 * t * (1 - 0.085 * (1 - s * s)),
    0.004 * Math.sin(s * 4 + t * 5),
  ]
  const cloth = finish(fringe ? '#a23722' : '#d9cdb3', { side: T.DoubleSide })
  for (const sign of [-1, 1]) {
    const geo = new T.PlaneGeometry(w, h, 44, 44),
      p = geo.attributes.position,
      q = geo.attributes.uv
    for (let i = 0; i < p.count; i++) {
      const s = q.getX(i) * 2 - 1,
        t = q.getY(i) * 2 - 1,
        f = (1 - s * s) * (1 - t * t)
      const [X, Y, Z] = seam(s, t)
      const crease =
        0.006 * (Math.sin(t * 27 + s * 4) + 0.45 * Math.sin(57 * t)) * Math.abs(s) ** 6 +
        0.005 * Math.sin(32 * s - t * 4) * Math.abs(t) ** 5
      const depth =
        (0.094 * Math.pow(Math.max(0, f), 0.42) + crease * Math.pow(Math.max(0, f), 0.1)) * (w / 0.4)
      p.setXYZ(i, X, Y, Z + sign * depth)
    }
    geo.computeVertexNormals()
    put(group, sign > 0 ? surface(geo, material.regions[slot]) : geo, sign > 0 ? material.cloth : cloth)
  }
  const fangs = [],
    path = []
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 76; j++) {
      const u = j / 38 - 1
      const [s, t] = [
        [u, -1],
        [1, u],
        [-u, 1],
        [-1, -u],
      ][i]
      const pt = new T.Vector3(...seam(s, t))
      path.push(pt)
      if (fringe)
        for (const k of [-1, 1]) {
          const seg = new T.CylinderGeometry(
            0.0012,
            0.0023,
            0.014 + 0.008 * Math.sin(j * 37 + i + k),
            4,
            1,
          )
          seg.translate(0, 0.007, 0)
          seg.rotateX(k * 0.41 + 0.43 * Math.sin(17 * j + i))
          seg.rotateZ(((i - 2) * Math.PI) / 2 + 0.48 * Math.cos(j * 5 + i + k))
          seg.translate(...pt)
          fangs.push(seg)
        }
    }
  put(
    group,
    new T.TubeGeometry(new T.CatmullRomCurve3(path, true), 210, fringe ? 0.004 : 0.0018, 5, true),
    cloth,
  )
  if (fringe) put(group, mergeGeometries(fangs), finish('#c04f34'))
}
function textiles(objects, material) {
  const em = objects.emerald,
    c = objects.coral
  const weed = (root, re) =>
    root.traverse((o) => {
      if (o.isMesh && re.test(o.material.name)) o.visible = false
    })
  weed(
    em,
    /Dark vermilion|Ruffled trim|Natural linen|Stag print|Patchwork quilt|Cashmere|Glazed biscuit/,
  )
  weed(c, /Blue damask|Ember linen|Ruffled trim/)
  const velvet = {
    'Deep fir': '#3d402d',
    'Bottle green velvet': '#4e503d',
    'Bottle green piping': '#464531',
  }
  em.traverse((o) => {
    if (!o.isMesh || !velvet[o.material.name]) return
    const old = o.material
    o.material = new T.MeshPhysicalMaterial({
      map: old.map,
      color: velvet[old.name],
      roughness: 0.88,
      sheen: 0.37,
      sheenColor: '#988a76',
      sheenRoughness: 0.77,
    })
  })
  const textile = document.createElement('canvas')
  textile.width = textile.height = 512
  const img = material.cloth.map.image
  const [x, y, w, h] = material.regions[17]
  textile
    .getContext('2d')
    .drawImage(img, x * img.width, y * img.height, w * img.width, h * img.height, 0, 0, 512, 512)
  const fabric = imageMap(new T.CanvasTexture(textile))
  fabric.wrapS = fabric.wrapT = T.MirroredRepeatWrapping
  fabric.repeat.set(1.8, 1.8)
  const upholstery = new T.MeshPhysicalMaterial({
    color: '#fff6f2',
    map: fabric,
    roughness: 0.93,
    sheen: 0.28,
    sheenColor: '#f9d3ac',
    sheenRoughness: 0.94,
    bumpMap: fabric,
    bumpScale: 0.0008,
  })
  c.traverse((o) => {
    if (o.isMesh && /Terracotta herringbone|Faded brick/.test(o.material.name)) o.material = upholstery
  })
  pillow(em, -0.712, 0.611, -0.049, 0.384, 0.37, 6, 0.41, 0.09, material, true)
  pillow(em, -0.226, 0.612, -0.042, 0.357, 0.377, 5, -0.04, -0.06, material)
  pillow(c, -0.174, 0.631, -0.066, 0.318, 0.304, 14, 0.22, 0.14, material)
  pillow(c, 0.163, 0.644, -0.054, 0.326, 0.332, 15, 0.045, -0.06, material)
  pillow(c, 0.54, 0.654, -0.036, 0.345, 0.35, 6, -0.47, -0.08, material, true)
  const geo = new T.PlaneGeometry(0.68, 0.65, 36, 42),
    p = geo.attributes.position,
    uv = geo.attributes.uv
  for (let i = 0; i < p.count; i++) {
    const u = uv.getX(i),
      v = uv.getY(i)
    const f = Math.min(v, 0.73),
      a = (Math.max(0, v - 0.73) * Math.PI) / 0.27
    const z = -0.103 - 0.165 * f + 0.014 * Math.sin(u * 19 + v * 2) + 0.093 * (Math.cos(a) - 1)
    p.setXYZ(
      i,
      (u - 0.5) * 0.671 + 0.012 * v,
      0.514 + 0.651 * f + 0.032 * Math.sin(a) - 0.009 * Math.cos(u * 11),
      z,
    )
    uv.setY(i, Math.abs(v - 0.32) / 0.68)
  }
  geo.computeVertexNormals()
  put(c, surface(geo, material.regions[16]), material.cloth)
}
function pictures(objects, model, m) {
  for (const [name, slot] of [
    ['canvas', 7],
    ['runner-art', 9],
    ['landscape', 10],
  ]) {
    objects[name].traverse((o) => {
      if (!o.isMesh || !/Ochre artwork|Framed /.test(o.material.name)) return
      const geo = o.geometry.clone()
      const uv = geo.attributes.uv
      // The mesh file uses image coordinates (origin at top).
      const next = new T.Float32BufferAttribute(new Float32Array(uv.count * 2), 2)
      for (let i = 0; i < uv.count; i++) next.setXY(i, uv.getX(i), 1 - uv.getY(i))
      geo.setAttribute('uv', next)
      o.geometry = surface(geo, m.regions[slot])
      o.material = m.cloth
    })
  }
  const frame = section(objects, model, 'autumn', 'left', 0.018, 1.728, 2.048, Math.PI / 2)
  block(frame, finish('#704431'), 0, 0, 0, 0.535, 0.675, 0.029)
  put(frame, m.plane(8, 0.535, 0.675), m.cloth, 0, 0, 0.015)
  for (const [id, slot, w, h] of [
    ['medallion', 11, 1.211, 2.121],
    ['mat', 12, 0.954, 0.591],
    ['braided', 13, 1.32, 1.32],
  ]) {
    const circular = id === 'braided',
      g = objects[id]
    const geo = circular
      ? surface(new T.CircleGeometry(w / 2, 128), m.regions[slot])
      : m.plane(slot, w, h)
    const rug = put(g, geo, m.cloth, 0, circular ? 0.012 : id === 'mat' ? 0.015 : 0.016, 0)
    rug.rotation.x = -Math.PI / 2
    rug.castShadow = false
  }
}
export async function installInterior(objects, model, dims) {
  const [atlas, regions] = await Promise.all([
    new T.TextureLoader().loadAsync('./private/interior.webp').then(imageMap),
    fetch('./private/surfaces.json').then((r) => r.json()),
  ])
  const material = {
    regions,
    plane: (n, w, h) => surface(new T.PlaneGeometry(w, h), regions[n]),
    cloth: finish('#fffefa', { map: atlas, side: T.DoubleSide, roughness: 0.94 }),
    light: finish('#d7e1ee', {
      map: atlas,
      emissive: '#fffbf5',
      emissiveMap: atlas,
      emissiveIntensity: 0.39,
      roughness: 0.25,
    }),
  }
  joinery(objects, model, dims, material)
  textiles(objects, material)
  pictures(objects, model, material)
  for (const [id, o] of Object.entries(objects))
    if (id.startsWith('wall-')) o.traverse((x) => (x.castShadow = false))
}
