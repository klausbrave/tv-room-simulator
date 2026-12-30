import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import screens from './screens.json' with { type: 'json' }
import { screenFrame, rad, vec } from './study.mjs'
import { mountBearing, mountShape } from './mount.js'
import { panelOpticsFor } from './photometry.mjs'

// Align the existing oak scan to individual boards. The grain runs along
// each reed and across the entire width of the worktop.
function oakSurface(map, feet) {
  const m = new T.MeshStandardMaterial({
    name: 'Slatted oak',
    map,
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.46,
  })
  m.customProgramCacheKey = () => 'cabinet-oak'
  m.onBeforeCompile = (shader) => {
    shader.uniforms.feetRect = feet
    shader.vertexShader =
      'varying vec3 joinery;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n joinery=position;',
      )
    shader.fragmentShader =
      `
  uniform vec3 feetRect;
  varying vec3 joinery;
  float pores(vec2 p){
    vec3 h=fract(vec3(p.xyx)*.1031);
    h+=dot(h,h.yzx+33.33);
    return fract((h.x+h.y)*h.z);
  }
  float mottled(vec2 p){
    vec2 i=floor(p),f=fract(p);
    f=f*f*(3.-2.*f);
    return mix(mix(pores(i),pores(i+vec2(1,0)),f.x),
      mix(pores(i+vec2(0,1)),pores(i+vec2(1,1)),f.x),f.y)-.5;
  }
  ` +
      shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
   vec2 cut=vMapUv;
   float board=floor(cut.x*9.);
   vec2 cutUV=vec2((mod(board,9.)+.05+.90*fract(cut.x*9.))/9.,cut.y+.238*board);
   diffuseColor.rgb*=textureGrad(map,cutUV,dFdx(cut),dFdy(cut)).rgb;
   float spread=max(length(dFdx(cut)),length(dFdy(cut)));
   float micro=1.-smoothstep(.00022,.0019,spread);
   float drift=mottled(cut*vec2(45.,6.));
   float curl=mottled(cut*vec2(162.,21.)+drift*.32);
   float grain=mottled(cut*vec2(720.,42.)+drift*2.7+curl*.85);
   float fleck=mottled(cut*vec2(1750.,126.)+grain*1.5);
   float pore=(pores(floor(cut*vec2(2400.,410.)))-.5)*micro;
   float woodPore=.128*drift+.16*curl+.26*grain*micro+.31*fleck*micro+.29*pore;
   diffuseColor.rgb*=vec3(1.63,1.27,1.015)*(1.+woodPore);
   // The front lip sees more sky than the inside of each compartment.
   float deep=1.-smoothstep(.105,.215,joinery.z);
   float interior=(1.-smoothstep(.276,.31,abs(joinery.x)))
      *smoothstep(.139,.146,joinery.y)*(1.-smoothstep(.466,.48,joinery.y));
   diffuseColor.rgb*=1.-interior*(.16+.63*deep);
   // Baseline dimensions of the top are 1600 x 420 mm. The darkening follows
   // the actual single pedestal or pair of feet, even on a narrower cabinet.
   vec2 foot=abs(vec2(abs(joinery.x)-feetRect.x,joinery.z))-feetRect.yz;
   float clearance=length(max(foot,0.));
   float occlusion=.48*(1.-smoothstep(.0,.012,clearance))
       +.17*(1.-smoothstep(.0,.045,clearance));
   diffuseColor.rgb*=1.-occlusion*smoothstep(.496,.5,joinery.y);
  `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
    #include <roughnessmap_fragment>
    roughnessFactor=clamp(.429-.09*grain*micro+.17*curl-.09*drift,.32,.57);
  `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
    #include <normal_fragment_maps>
    vec3 dx=-dFdx(vViewPosition),dy=-dFdy(vViewPosition);
    vec3 tangent=dx*dFdy(cut.y)-dy*dFdx(cut.y);
    vec3 bump=normalize(tangent+vec3(.0000000001,0.,0.))*(.038*curl+.066*grain*micro);
    normal=normalize(normal+bump);
  `,
        )
  }
  return m
}

function surface(name, roughness, metalness = 0) {
  return new T.MeshStandardMaterial({ name, roughness, metalness, vertexColors: true })
}

// Fine directional brushing on the powder-coated receiver. The linen on the
// lower shelf has a crosswise weave and a separately resolved paper block.
function fineSurface(name, linen = false) {
  const m = surface(name, linen ? 0.85 : 0.49, linen ? 0 : 0.21)
  m.customProgramCacheKey = () => (linen ? 'cabinet-cloth' : 'cabinet-brush')
  m.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'varying vec3 grainP;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n grainP=position;',
      )
    shader.fragmentShader =
      `
    varying vec3 grainP;
    float ink(vec2 v){
      vec3 p=fract(vec3(v.xyx)*.1031);
      p+=dot(p,p.yzx+33.33);
      return fract((p.x+p.y)*p.z)-.5;
    }
    ` +
      shader.fragmentShader.replace(
        '#include <roughnessmap_fragment>',
        `
       #include <roughnessmap_fragment>
       vec2 paperUV=vec2(grainP.x+.83*grainP.z,grainP.y+.17*grainP.z);
       float width=max(length(dFdx(grainP)),length(dFdy(grainP)));
       float crisp=1.-smoothstep(.00018,.0012,width);
       float brush=ink(floor(paperUV*vec2(56.,3100.)));
       float dotGrain=ink(floor(paperUV*2210.));
       ` +
          (linen
            ? `
       float crossStrand=ink(floor(paperUV*vec2(1330.,49.)));
       float line=sin(grainP.y*5100.);
       float fleck=(.35*brush+.28*crossStrand+.18*dotGrain)*crisp;
       if(grainP.x<.04 && grainP.z<.147)fleck+=crisp*.144*line;
       diffuseColor.rgb*=1.+fleck;
       roughnessFactor+=.17*fleck;
       `
            : `
       diffuseColor.rgb*=1.+crisp*(.22*brush+.124*dotGrain);
       roughnessFactor+=crisp*(.124*brush+.072*dotGrain);
       `),
      )
  }
  return m
}

// Print at physical scale, with mip filtering so the dial graduations fade
// away cleanly once they are below the resolution of the current view.
function receiverPrint(root) {
  const canvas = document.createElement('canvas')
  canvas.width = 1536
  canvas.height = 288
  const ctx = canvas.getContext('2d')
  ctx.scale(1536 / 0.414, 288 / 0.073)
  ctx.translate(0.207, 0.0365)
  ctx.scale(0.001, 0.001)
  ctx.textAlign = 'center'
  ctx.fillStyle = '#b1ada5'
  ctx.font = '3.3px sans-serif'
  ctx.fillText('INPUT', -162, 24)
  for (let i = 0; i < 6; i++) ctx.fillText(String(i + 1), -53 + i * 14, 28)
  for (let i = 0; i <= 36; i++) {
    const a = (i / 36 - 0.5) * Math.PI * 1.44
    ctx.save()
    ctx.translate(145, 0)
    ctx.rotate(a)
    ctx.fillRect(-0.22, -30, 0.44, i % 6 ? 1.05 : 2.23)
    ctx.restore()
  }
  ctx.fillStyle = '#93bfb7'
  ctx.font = 'bold 7px monospace'
  ctx.fillText('OPTICAL   1', -46, -2)
  ctx.fillText('STEREO', 39, -2)
  ctx.fillStyle = '#70988e'
  for (let i = 0; i < 14; i++)
    ctx.fillRect(-5 + i * 1.85, -3 - (i % 4) * 0.8, 1, 0.9 + (i % 4) * 0.8)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  const m = new T.MeshBasicMaterial({
    map,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    name: 'Receiver silk print',
  })
  const plate = new T.Mesh(new T.PlaneGeometry(0.414, 0.073), m)
  plate.position.set(0, 0.357, 0.17755)
  root.add(plate)
}

// One draw per finish. The bevels, feet, door reeds and recessed shelf edges
// still have physical silhouettes and cast shadows in Sun and room views.
function batches(root, materials) {
  const meshes = {},
    groups = {}
  for (const [key, material] of Object.entries(materials)) {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute([], 3))
    const m = new T.Mesh(g, material)
    m.name = material.name
    m.castShadow = m.receiveShadow = true
    root.add(m)
    meshes[key] = m
    groups[key] = []
  }
  let board = 0
  function part(key, g, x, y, z, tint, axis, turn) {
    if (g.index) g = g.toNonIndexed()
    const { position, normal, uv } = g.attributes
    const rgb = new Float32Array(position.count * 3)
    const color = new T.Color(tint)
    const offset = board++
    for (let i = 0; i < position.count; i++) {
      const px = position.getX(i),
        py = position.getY(i),
        pz = position.getZ(i)
      let shade = 1
      if (key === 'oak') {
        const along = axis === 'x' ? px : py
        const cross = axis === 'x' ? pz + py : px + pz
        // Use one strip per reed. Larger pieces get longer, continuous staves.
        const u = (cross * 6.25 + offset + 0.5) / 9
        const v = along * 0.51 + offset * 0.1439
        uv.setXY(i, u, v)
        shade =
          (0.92 + 0.08 * Math.sin(offset * 8.68)) *
          (axis === 'reed' ? 0.67 + 0.33 * Math.max(0, normal.getZ(i)) : 1)
      }
      rgb[3 * i] = color.r * shade
      rgb[3 * i + 1] = color.g * shade
      rgb[3 * i + 2] = color.b * shade
    }
    g.setAttribute('color', new T.BufferAttribute(rgb, 3))
    if (turn) g.rotateY(turn)
    g.translate(x, y, z)
    groups[key].push(g)
  }
  function box(key, tint, x, y, z, w, h, d, bevel = 0.001, axis = 'x', turn = 0) {
    const g = bevel
      ? new RoundedBoxGeometry(w, h, d, 1, Math.min(w / 2, h / 2, d / 2, bevel))
      : new T.BoxGeometry(w, h, d)
    part(key, g, x, y, z, tint, axis, turn)
  }
  function cylinder(key, tint, x, y, z, rt, rb, height, axis = 'y', steps = 24) {
    const g = new T.CylinderGeometry(rt, rb, height, steps)
    if (axis === 'z') g.rotateX(Math.PI * 0.5)
    if (axis === 'x') g.rotateZ(Math.PI * 0.5)
    part(key, g, x, y, z, tint, axis)
  }
  function finish(sx = 1, sy = 1, dy = 0) {
    for (const [key, parts] of Object.entries(groups)) {
      const m = meshes[key]
      m.visible = !!parts.length
      if (!parts.length) continue
      const geometry = mergeGeometries(parts)
      geometry.scale(1 / sx, 1 / sy, 1)
      geometry.translate(0, dy, 0)
      geometry.computeBoundingBox()
      geometry.computeBoundingSphere()
      m.geometry.dispose()
      m.geometry = geometry
      parts.length = 0
    }
  }
  return { box, cylinder, finish }
}

// An open rack between two reeded doors. Keep all hardware and decoration
// inside the nominal cabinet envelope used by the planner and floor map.
function credenza(root, map, feet) {
  root.clear()
  const materials = {
    oak: oakSurface(map, feet),
    dark: fineSurface('Powder coat'),
    brass: surface('Aged brass', 0.36, 0.61),
    paper: fineSurface('Book cloth', true),
    led: new T.MeshBasicMaterial({
      name: 'Receiver indicator',
      vertexColors: true,
      toneMapped: false,
    }),
  }
  const { box, cylinder, finish } = batches(root, {
    oak: materials.oak,
    dark: materials.dark,
    brass: materials.brass,
  })
  const oak = 0xfff4ec,
    reed = 0xfce3ce,
    brass = 0xd9a85f,
    metal = 0x242223,
    shadow = 0x332520
  box('oak', oak, 0, 0.487, 0, 1.6, 0.026, 0.42, 0.0045)
  box('oak', oak, 0, 0.138, 0, 1.592, 0.022, 0.415, 0.003)
  box('oak', 0x966546, 0, 0.311, -0.192, 1.56, 0.327, 0.018, 0.002, 'y')
  box('oak', 0xefdbc9, 0, 0.304, -0.001, 0.56, 0.018, 0.399, 0.0026)
  for (const side of [-1, 1]) {
    const centre = 0.532 * side
    box('oak', oak, 0.781 * side, 0.311, -0.004, 0.021, 0.327, 0.402, 0.0026, 'y')
    box('oak', 0xe9c8ad, 0.284 * side, 0.311, -0.003, 0.018, 0.327, 0.398, 0.0024, 'y')
    box('dark', shadow, centre, 0.311, 0.183, 0.48, 0.322, 0.026, 0.002)
    for (let i = 0; i < 23; i++) {
      const x = centre + (i - 11) * 0.02065
      box('oak', reed, x, 0.311, 0.201, 0.0187, 0.316, 0.016, 0.0057, 'reed')
    }
    // Narrow inset finger pulls and paired brass fixing pins.
    const x = 0.316 * side
    box('dark', 0x312620, x, 0.313, 0.2, 0.026, 0.139, 0.018, 0.004)
    box('brass', brass, x, 0.313, 0.2085, 0.009, 0.128, 0.003, 0.0013)
    for (const y of [0.257, 0.369])
      cylinder('brass', 0x976538, x, y, 0.2099, 0.00096, 0.00096, 0.0002, 'z', 10)
    for (const z of [-0.151, 0.151]) {
      const x = 0.692 * side
      box('dark', metal, x, 0.12, z, 0.071, 0.014, 0.072, 0.004)
      cylinder('dark', metal, x, 0.064, z, 0.022, 0.014, 0.111)
      cylinder('brass', brass, x, 0.009, z, 0.0145, 0.014, 0.011)
      cylinder('dark', 0x161517, x, 0.002, z, 0.013, 0.013, 0.004)
    }
  }
  // Shelf pins, cable entry and equipment feet.
  for (const side of [-1, 1])
    for (const z of [-0.137, 0.147])
      cylinder('brass', brass, side * 0.27, 0.291, z, 0.004, 0.004, 0.015, 'x', 12)
  cylinder('dark', 0x171719, 0.13, 0.366, -0.182, 0.026, 0.026, 0.004, 'z')
  finish()
  // Resizing the cabinet should change the shelf clearances. Keep the
  // electronics at their original size and the volume control circular.
  const rack = new T.Group(),
    storage = new T.Group()
  root.add(rack, storage)
  receiver(rack, materials)
  bindings(storage, materials, brass)
  return () => {
    const { x, y } = root.scale
    rack.scale.set(1 / x, 1 / y, 1)
    rack.position.y = 0.313 * (1 - 1 / y)
    storage.scale.set(Math.min(1 / x, 1.09), 1 / y, 1)
    storage.position.y = 0.149 * (1 - 1 / y)
  }
}

function receiver(root, { dark, paper, led }) {
  const { box, cylinder, finish } = batches(root, { dark, paper, led })
  for (const x of [-0.161, 0.161])
    for (const z of [-0.017, 0.144]) cylinder('dark', 0x0b0b0b, x, 0.317, z, 0.014, 0.014, 0.008)
  // A compact receiver with recessed controls and a thin brushed fascia.
  box('dark', 0x1c1c1f, 0, 0.357, 0.047, 0.412, 0.072, 0.241, 0.005)
  box('dark', 0x3f3e3d, 0, 0.357, 0.171, 0.414, 0.073, 0.01, 0.002)
  box('dark', 0x101215, -0.019, 0.362, 0.176, 0.17, 0.025, 0.002, 0.001)
  for (const [x, r] of [
    [0.145, 0.024],
    [-0.162, 0.015],
  ]) {
    cylinder('dark', 0x141416, x, 0.357, 0.177, r + 0.002, r + 0.002, 0.003, 'z', 34)
    cylinder('dark', 0x525354, x, 0.357, 0.186, r, r, 0.018, 'z', 36)
    cylinder('dark', 0x373637, x, 0.357, 0.195, r * 0.94, r * 0.94, 0.002, 'z', 36)
    box('paper', 0xcfb88f, x, 0.357 + r * 0.66, 0.196, 0.0009, r * 0.35, 0.0007, 0)
  }
  for (let i = 0; i < 6; i++)
    cylinder('dark', 0x171819, -0.053 + i * 0.014, 0.338, 0.178, 0.0027, 0.0027, 0.003, 'z', 12)
  cylinder('led', 0xe69856, -0.185, 0.374, 0.177, 0.0011, 0.0011, 0.001, 'z', 12)
  receiverPrint(root)
  finish()
}

function bindings(root, materials, brass) {
  const { box, cylinder, finish } = batches(root, {
    brass: materials.brass,
    paper: materials.paper,
  })
  // Two bound volumes and a small lidded case in the lower cubby.
  let at = 0.149
  for (const [cover, w, h, turn] of [
    [0x405155, 0.267, 0.037, 0.025],
    [0x9c513a, 0.239, 0.031, -0.034],
  ]) {
    const x = -0.102,
      z = 0.067
    for (const y of [at + 0.0016, at + h - 0.0016])
      box('paper', cover, x, y, z, w, 0.0032, 0.188, 0.001, 'x', turn)
    box('paper', 0xc9b999, x, at + h * 0.5, z, w - 0.005, h - 0.0064, 0.182, 0.001, 'x', turn)
    box(
      'paper',
      cover,
      x + 0.092 * Math.sin(turn),
      at + h * 0.5,
      z + 0.092,
      w,
      h,
      0.006,
      0.0024,
      'x',
      turn,
    )
    for (const sign of [-1, 1])
      for (let i = 0; i < 2; i++) {
        const u = w * 0.359 * sign + i * 0.0046
        box(
          'paper',
          0xc2ab77,
          x + u + 0.095 * Math.sin(turn),
          at + h * 0.5,
          z + 0.0953 - u * turn,
          0.001,
          h * 0.91,
          0.0007,
          0,
        )
      }
    // A blind-stamped rosette in the centre of the spine.
    const u = x + 0.095 * Math.sin(turn)
    cylinder('brass', 0x95805d, u, at + h * 0.49, z + 0.0954, h * 0.184, h * 0.184, 0.0006, 'z', 12)
    cylinder('paper', cover, u, at + h * 0.49, z + 0.0959, h * 0.143, h * 0.143, 0.0005, 'z', 12)
    at += h
  }
  box('paper', 0x736356, 0.142, 0.187, 0.061, 0.164, 0.076, 0.189, 0.006)
  box('paper', 0x928272, 0.142, 0.228, 0.061, 0.169, 0.016, 0.194, 0.003)
  box('brass', brass, 0.142, 0.19, 0.157, 0.046, 0.016, 0.003, 0.001)
  box('paper', 0xbcb29b, 0.142, 0.19, 0.159, 0.04, 0.01, 0.001, 0)
  finish()
}

// Retain the original player mesh. Its image, active diagonal, comparison
// overlays and the window / solar reflection test still use the same aperture.
function coatedPanel(root, wall, coating) {
  const front = wall ? 0.04 : 0.02
  root.updateMatrixWorld(true)
  let panel
  root.traverse((m) => {
    if (m.material?.name === 'OLED landscape') panel = m
  })
  const group = panel.parent
  for (const sibling of [...group.children]) if (sibling !== panel) group.remove(sibling)
  // The GLB is quantized and its origin is not on the face of the panel.
  const loc = new T.Box3().setFromObject(panel, true).getCenter(new T.Vector3())
  // Align the imported centre before the first size-dependent parent scale.
  const centre = screens[65].h * 0.5 + (wall ? 0 : screens[65].lift)
  panel.position.x -= loc.x / group.matrixWorld.elements[0]
  panel.position.y += (centre - loc.y) / group.matrixWorld.elements[5]
  panel.position.z += (front - loc.z) / group.matrixWorld.elements[10]
  const m = panel.material
  const base = m.customProgramCacheKey(),
    prior = m.onBeforeCompile
  m.customProgramCacheKey = () => base + '-coating'
  m.onBeforeCompile = function (shader, renderer) {
    prior.call(this, shader, renderer)
    shader.uniforms.coating = coating
    shader.fragmentShader =
      'uniform vec4 coating;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
     {
       // Fallback environment sheen only when planar reflection is inactive (e.g. Light quality mode),
       // strictly gated by real sky/lamp flux so dark cinema mode reaches true 0.0 black.
       vec3 eyeRay = isOrthographic
         ? normalize(-vec3(viewMatrix[0].z, viewMatrix[1].z, viewMatrix[2].z))
         : normalize(roomPos - cameraPosition);
       vec3 n = coating.xyz;
       float cTheta = clamp(dot(-eyeRay, n), 0.000000, 1.000000);
       float fres = panelActiveR0 + (1.000000 - panelActiveR0) * pow(1.000000 - cTheta, 5.000000);
       float ambientGate = clamp(skyExposure * openFraction + 0.180000 * roomLampFlux, 0.000000, 1.000000);
       float sky = smoothstep(-0.380000, 0.460000, reflect(eyeRay, n).y);
       vec3 fill = mix(vec3(0.140000, 0.110000, 0.090000), vec3(0.360000, 0.420000, 0.480000), sky);
       outgoingLight += fill * fres * (1.000000 - 0.550000 * panelActiveHaze) * ambientGate * 0.350000;
     }
     #include <opaque_fragment>`,
      )
  }
}

function chassis(parts, sp, wall, feet, cabinetWidth) {
  const { box, cylinder, finish } = parts
  const { w, h, footWidth: W = 0.366, footDepth: D = 0.2652, lift } = sp
  const z = wall ? 0.04 : 0.02,
    y = h * 0.5
  const edge = 0x343439,
    back = 0x212024,
    glass = 0x090a0b
  // Slim machined lip around an independent black mask. Keep the metal just
  // behind the image plane to avoid overlap at the edge of the active pixels.
  box('metal', edge, 0, y, z - 0.006, w, h, 0.009, 0.0025)
  box('resin', glass, 0, y, z - 0.0013, w - 0.0019, h - 0.0019, 0.0017, 0.0007)
  box('resin', back, 0, y, z - 0.0113, w - 0.007, h - 0.007, 0.0034, 0.0016)
  const depth = sp.depth ? Math.max(0.003, sp.depth - 0.012) : wall ? 0.034 : 0.042
  const rear = z - 0.012 - depth
  box('resin', back, 0, h * 0.328, z - 0.012 - depth * 0.5, w * 0.83, h * 0.601, depth, 0.012)
  box('resin', 0x151619, 0, h * 0.39, rear, 0.22, 0.12, 0.003, 0.001)
  // Narrow receiver window, bottom rail and a bank of rear cooling slots.
  box('metal', edge, 0, 0.0018, z - 0.001, w - 0.003, 0.003, 0.0014, 0.0005)
  box('resin', 0x121214, w * 0.391, 0.0039, z - 0.0004, 0.052, 0.0046, 0.0005, 0)
  const vents = Math.floor((w * 0.63) / 0.013)
  for (let i = 0; i < vents; i++) {
    const x = (i - (vents - 1) / 2) * 0.013
    box('resin', 0x08090a, x, h * 0.563, rear, 0.0072, 0.024, 0.0016, 0)
  }
  const [vx, vy] = String(sp.vesa)
    .split(/[^0-9]+/)
    .map((s) => Number(s) / 2000)
  if (vx && vy)
    for (const x of [-vx, vx]) {
      for (const v of [-vy, vy]) {
        cylinder('metal', 0x4d4c49, x, h * 0.352 + v, rear - 0.001, 0.006, 0.006, 0.002, 'z', 16)
        cylinder('resin', 0x0c0c0b, x, h * 0.352 + v, rear - 0.002, 0.003, 0.003, 0.001, 'z', 12)
      }
      if (wall) box('metal', edge, x, h * 0.352, rear - 0.006, 0.028, vy * 2 + 0.046, 0.007, 0.002)
    }
  if (wall) {
    box(
      'metal',
      0x27282b,
      0,
      h * 0.35,
      -0.031,
      Math.max(0.31, (vx || 0.1) * 2 + 0.064),
      0.123,
      0.018,
      0.003,
    )
  } else {
    // Source data specifies the outer footprint. Represent a wide stance by
    // two feet and a compact stance by a centre plate. When a large 85"-98"
    // panel sits on a narrower console, automatically shift twin legs into
    // their narrow-console mounting slots so feet never float in mid-air.
    const twin = W / w > 0.49
    const maxCabinetSpan = Math.max(0.38, (cabinetWidth || 1.6) - 0.076)
    const effectiveW = twin && W > maxCabinetSpan ? maxCabinetSpan : W
    const foot = twin ? Math.min(0.042, W * 0.066) : effectiveW
    const x = (effectiveW - foot) * 0.5
    feet.value.set((x * 1.6) / cabinetWidth, (foot * 0.8) / cabinetWidth, D * 0.5)
    for (const p of twin ? [-x, x] : [0]) {
      const neck = twin ? foot * 0.74 : W * 0.55
      box('resin', 0x111112, p, -lift + 0.0015, 0, foot - 0.003, 0.003, D - 0.004, 0.001)
      box('metal', 0x333438, p, -lift + 0.0065, 0, foot, 0.008, D, 0.003)
      box('metal', 0x2c2e30, p, -lift * 0.5 + 0.009, -0.024, neck, lift + 0.007, 0.038, 0.004)
      box('resin', 0x111116, p, -lift + 0.011, -0.024, neck + 0.004, 0.0017, 0.043, 0.0007)
      box('resin', 0x1b1b1d, p, 0.029, -0.025, neck * 0.87, 0.051, 0.024, 0.006)
    }
  }
  finish(w / screens[65].w, h / screens[65].h, wall ? 0 : screens[65].lift)
}

// A telescoping support between the wall and the backplate. It is attached
// to the TV for hiding and picking, but stays the same size when TVs change.
function extensionArm(root) {
  const frame = new T.Group()
  frame.name = 'Adjustable wall arm'
  frame.matrixAutoUpdate = false
  root.add(frame)
  const steel = new T.MeshStandardMaterial({ color: 0x34363a, roughness: 0.43, metalness: 0.62 })
  const collar = new T.MeshStandardMaterial({ color: 0x50545c, roughness: 0.4, metalness: 0.58 })
  const add = (geometry, material = steel) => {
    const mesh = new T.Mesh(geometry, material)
    mesh.castShadow = mesh.receiveShadow = true
    frame.add(mesh)
    return mesh
  }
  const plate = add(new RoundedBoxGeometry(0.178, 0.234, 0.014, 2, 0.005))
  plate.position.z = 0.007
  const beam = add(new RoundedBoxGeometry(0.043, 0.059, 1, 1, 0.004))
  const sleeve = add(new RoundedBoxGeometry(0.056, 0.072, 1, 1, 0.005), collar)
  const joint = add(new T.CylinderGeometry(0.025, 0.025, 0.089, 20))
  const cap = add(new T.CylinderGeometry(0.022, 0.022, 0.092, 20), collar)
  for (const x of [-0.065, 0.065])
    for (const y of [-0.093, 0.093]) {
      const bolt = add(new T.CylinderGeometry(0.006, 0.006, 0.005, 6), collar)
      bolt.rotation.x = Math.PI / 2
      bolt.position.set(x, y, 0.016)
    }
  const wall = new T.Matrix4(),
    hinge = new T.Vector3()
  return (s, sp, face) => {
    frame.visible = !!(s.wall && (s.swivel || s.tvTilt))
    if (!frame.visible) return
    const bearing = mountBearing[s.side],
      [nx, nz] = vec(bearing)
    const tv = s.points.tv,
      { inset } = mountShape(s, sp)
    hinge.fromArray(face.point(0, -sp.h * 0.15, -0.076))
    wall.makeRotationY(bearing * rad).setPosition(tv.x - nx * inset, hinge.y, tv.z - nz * inset)
    root.updateMatrix()
    frame.matrix.copy(root.matrix).invert().multiply(wall)
    frame.matrixWorldNeedsUpdate = true
    hinge.applyMatrix4(wall.invert())
    const range = hinge.length()
    for (const [bar, f] of [
      [beam, 1],
      [sleeve, 0.56],
    ]) {
      bar.rotation.y = Math.atan2(hinge.x, hinge.z)
      bar.position.copy(hinge).multiplyScalar(f / 2)
      bar.scale.z = range * f
    }
    joint.position.copy(hinge)
    cap.position.copy(hinge)
    joint.visible = cap.visible = range > 0.03
  }
}
export function dressConsole({ sets }) {
  let oak
  sets.console.traverse((m) => {
    if (m.material?.name === 'Slatted oak') oak = m.material.map
  })
  const feet = { value: new T.Vector3() }
  const fitShelves = credenza(sets.console, oak, feet)
  const coating = { value: new T.Vector4(0, 0, 1, 0) }
  const metal = surface('Anodised graphite', 0.36, 0.56)
  const resin = surface('Panel resin', 0.59, 0.052)
  coatedPanel(sets.pedestal, false, coating)
  coatedPanel(sets.wall, true, coating)
  const pedestal = batches(sets.pedestal, { metal, resin })
  const mount = batches(sets.wall, { metal, resin })
  const fitArm = extensionArm(sets.wall)
  let last
  return function syncConsole(s, sp) {
    fitShelves()
    const face = screenFrame(s)
    fitArm(s, sp, face)
    const optics = panelOpticsFor(s.panelClass ? { ...sp, panelClass: s.panelClass } : sp)
    const frost = optics.haze
    coating.value.set(...face.normal, frost)
    const key = [
      sp.w,
      sp.h,
      sp.depth,
      sp.lift,
      sp.footWidth,
      sp.footDepth,
      sp.vesa,
      s.cabinet,
    ].join('|')
    if (last === key) return
    last = key
    chassis(pedestal, sp, false, feet, s.cabinet)
    chassis(mount, sp, true, feet, s.cabinet)
  }
}
