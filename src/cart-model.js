import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { cartSpec } from './rolling.js'

// A measured base envelope with representative steelwork, a pair of tapered
// timber shelves and four braked twin-wheel castors. Dimensions are in metres.
// Batch by finish. Height changes translate the carriage without rescaling wheels.
export function rollingModel(sets) {
  const root = (sets.cart = new T.Group())
  root.name = 'Rolling floor stand'
  root.userData.move = 'tv'
  const sled = new T.Group()
  root.add(sled)
  let oak
  sets.console.traverse((m) => {
    if (m.material?.name === 'Slatted oak') oak = m.material.map
  })
  const finishes = {
    iron: new T.MeshStandardMaterial({
      name: 'Black satin tubing',
      metalness: 0.54,
      roughness: 0.38,
      vertexColors: true,
    }),
    wood: new T.MeshStandardMaterial({
      name: 'Veneered shelves',
      map: oak,
      roughness: 0.49,
      vertexColors: true,
    }),
    rubber: new T.MeshStandardMaterial({
      name: 'Castor tread',
      roughness: 0.77,
      vertexColors: true,
    }),
    axle: new T.MeshStandardMaterial({
      name: 'Axle caps',
      roughness: 0.22,
      metalness: 0.83,
      vertexColors: true,
    }),
  }
  let groups = {}
  const add = (key, shape, tint, x, y, z) => {
    const g = shape.index ? shape.toNonIndexed() : shape
    if (shape !== g) shape.dispose()
    g.translate(x, y, z)
    const colour = new T.Color(tint)
    const rgb = new Float32Array(g.attributes.position.count * 3)
    for (let i = 0; i < rgb.length; i += 3) colour.toArray(rgb, i)
    g.setAttribute('color', new T.BufferAttribute(rgb, 3))
    ;(groups[key] ??= []).push(g)
  }
  const box = (x, y, z, w, h, d, c = 0x303033, r = 0.002, key = 'iron') =>
    add(key, new RoundedBoxGeometry(w, h, d, 2, r), c, x, y, z)
  const tube = (a, b, w, d = w, c = 0x343437) => {
    const start = new T.Vector3(...a),
      end = new T.Vector3(...b)
    const up = new T.Vector3().subVectors(end, start)
    const g = new RoundedBoxGeometry(w, up.length(), d, 2, 0.002)
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), up.normalize()))
    add('iron', g, c, ...start.lerp(end, 0.5).toArray())
  }
  const build = (target) => {
    for (const [key, parts] of Object.entries(groups)) {
      const mesh = new T.Mesh(mergeGeometries(parts), finishes[key])
      parts.forEach((g) => g.dispose())
      mesh.name = finishes[key].name
      mesh.castShadow = mesh.receiveShadow = true
      target.add(mesh)
    }
    groups = {}
  }
  const tray = (y, front, back, w) => {
    const mid = (front + back) * 0.5,
      d = front - back
    const g = new RoundedBoxGeometry(w, 0.018, d, 2, 0.0028)
    const { position: p, uv } = g.attributes
    for (let i = 0; i < p.count; i++) {
      const u = p.getZ(i) / d + 0.5
      p.setX(i, p.getX(i) * (0.43 / w + u * (1 - 0.43 / w)))
      uv.setXY(i, 0.45 + p.getX(i) * 0.73, y + p.getZ(i) * 0.95 + p.getY(i))
    }
    g.computeVertexNormals()
    add('wood', g, oak ? 0xba8464 : 0x764428, 0, y - 0.009, mid)
    for (const s of [-1, 1]) {
      tube(
        [s * 0.185, y - 0.031, back + 0.015],
        [s * (w / 2 - 0.03), y - 0.031, front - 0.012],
        0.023,
        0.022,
      )
      box(
        0,
        y - 0.028,
        s > 0 ? front - 0.023 : back + 0.023,
        s > 0 ? w - 0.042 : 0.38,
        0.018,
        0.021,
        0x262629,
      )
    }
  }
  tray(0.154, 0.214, -0.256, 0.858)
  tray(cartSpec.shelf, 0.022, -0.25, 0.628)
  for (const side of [-1, 1]) {
    const knee = [side * 0.19, 0.733, -0.221]
    tube([side * 0.458, 0.08, 0.245], knee, 0.038, 0.044)
    tube([side * 0.19, 0.718, -0.221], [side * 0.19, 1.024, -0.221], 0.038, 0.044)
    box(side * 0.19, 0.081, -0.229, 0.035, 0.071, 0.035)
    tube([side * 0.19, 0.102, -0.226], [side * 0.459, 0.102, 0.238], 0.029, 0.035, 0x222226)
    box(side * 0.19, 1.019, -0.221, 0.042, 0.011, 0.049, 0x17181a)
    for (const front of [false, true]) {
      const x = side * (front ? 0.458 : 0.19),
        z = front ? 0.247 : -0.242
      const drum = (r, width, offset, col, key = 'iron') => {
        const g = new T.CylinderGeometry(r, r, width, 28).rotateZ(Math.PI * 0.5)
        add(key, g, col, x + offset, rim, z)
      }
      const rim = 0.029
      box(x, 0.059, z, 0.019, 0.041, 0.02, 0x17171a)
      drum(0.015, 0.039, 0, 0x878784, 'axle')
      for (const dir of [-1, 1]) {
        drum(0.029, 0.0145, 0.009 * dir, 0x19191a, 'rubber')
        drum(0.021, 0.002, 0.017 * dir, 0x292a2d, 'rubber')
        add(
          'axle',
          new T.TorusGeometry(0.016, 0.0026, 8, 24).rotateY(Math.PI / 2),
          0xbdb7ad,
          x + 0.018 * dir,
          rim,
          z,
        )
        drum(0.0095, 0.004, 0.018 * dir, 0xc8b9ae, 'axle')
      }
      add(
        'rubber',
        new RoundedBoxGeometry(0.014, 0.006, 0.027, 2, 0.002).rotateX(0.44),
        0x28292b,
        x,
        0.052,
        z + 0.024,
      )
      for (let i = 0; i < 3; i++)
        box(x, 0.051 + i * 0.002, z + 0.034 - i * 0.004, 0.009, 0.0011, 0.0015, 0x777576, 0.00035)
    }
  }
  build(root)
  // Telescoping section fits inside the two fixed posts.
  for (const side of [-1, 1]) {
    box(side * 0.19, -0.157, -0.221, 0.031, 0.388, 0.036, 0x535257)
    box(side * 0.19, 0, -0.133, 0.031, 0.046, 0.162)
    box(side * 0.15, 0, -0.071, 0.026, 0.43, 0.017, 0x222326)
    for (let k = -5; k <= 5; k++) {
      const g = new T.CylinderGeometry(0.004, 0.004, 0.0022, 12).rotateX(Math.PI / 2)
      add('rubber', g, 0x0d0e0f, side * 0.15, k * 0.037, -0.08)
    }
  }
  box(0, 0, -0.104, 0.66, 0.17, 0.038, 0x2b2c31, 0.003)
  box(0, 0, -0.084, 0.604, 0.11, 0.01, 0x91603d, 0.002, 'wood')
  box(0, 0, -0.06, 0.45, 0.066, 0.041)
  build(sled)
  return (s, sp) => {
    sled.position.y = s.centre - 0.148 * sp.h
  }
}
