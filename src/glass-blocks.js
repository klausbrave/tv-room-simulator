import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// Modelled in metres. Local +Z faces into the lounge, local +X runs along
// the hall wall. Keep the same opening and courses as the measured shell.
const vertexShader = /* glsl */ `
  varying vec3 face, eyeRay, bevel;
  varying vec2 centre;
  void main() {
    face = position;
    bevel = normal;
    centre = instanceMatrix[3].xy;
    vec4 world = modelMatrix * instanceMatrix * vec4(position, 1.);
    vec3 toEye = isOrthographic
      ? vec3(viewMatrix[0][2],viewMatrix[1][2],viewMatrix[2][2])
      : cameraPosition-world.xyz;
    eyeRay = vec3(-toEye.z,toEye.y,toEye.x);
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`

const fragmentShader = /* glsl */ `
  varying vec3 face, eyeRay, bevel;
  varying vec2 centre;
  uniform vec2 halfSize;
  uniform sampler2D scatter, lounge, garden;
  uniform float daylight, reflectedDay;
  const float ior = 1.515;

  vec2 ripple(vec2 q) {
    vec2 w=fract(q);
    w=w*w*(3.-2.*w);
    return texture2D(scatter,(floor(q)+w+.5)/256.).rg*2.-1.;
  }

  // Crossed, soft folds on the inside of a pressed face. The small
  // offsets represent variation in glass flowing into the mould.
  vec3 pressed(vec2 p,vec2 seed,float detail) {
    vec2 o=ripple(seed+p*2.2);
    vec2 r=ripple(seed.yx-p*5.3);
    vec2 q=p+.049*o+.021*r;
    mat2 axes=mat2(.707107,.707107,-.707107,.707107);
    vec2 d=axes*q;
    vec2 fold=d*exp(-d*d*55.)*7.7;
    vec2 slope=transpose(axes)*(fold-.17*sin(13.*d+o)+.075*sin(25.*d+r));
    slope+=.15*o+.105*r+.033*detail*ripple(seed+p*13.);
    slope+=.08*q-.23*q*exp(-pow(abs(abs(q)-.86),vec2(2.))*74.);
    return normalize(vec3(slope,1.));
  }

  // The adjoining hall is outside the furnished room model. Intersect an
  // approximate plaster return, bright opening, jamb and carpet beyond the
  // back shell. This is one space shared by all bricks, in wall coordinates.
  vec3 hallway(vec2 origin, vec3 d, float blur) {
    float t=1.28/max(.045,-d.z);
    vec2 hit=origin+d.xy*t;
    // Filter silhouettes over the projected width of a pixel, particularly
    // where a curved portion of the mould compresses the whole doorway.
    float soft=.055+blur+min(.24,length(fwidth(hit))*.48);
    float light=smoothstep(-1.17-soft,-1.17+soft,hit.x)
      *(1.-smoothstep(-.47-soft,-.47+soft,hit.x))
      *smoothstep(.74-soft,.74+soft,hit.y)*(1.-smoothstep(2.09-soft,2.09+soft,hit.y));
    float post=1.-smoothstep(.014,.048+soft*.6,abs(hit.x+.84));
    float reveal=1.-smoothstep(.02,.065+soft*.5,abs(hit.x-.25));
    float floorHit=1.-smoothstep(-soft,soft,hit.y);
    float wall=smoothstep(-.7,-.32,hit.x)*(1.-smoothstep(.33,1.39,hit.x));
    vec2 st=vec2(.47+atan(d.x,max(.001,-d.z))*.159155,.505+asin(clamp(d.y,-1.,1.))*.205);
    vec3 trees=textureLod(garden,st,2.85+3.*soft).rgb;
    vec3 exterior=vec3(.66,.72,.77)+min(vec3(1.35),trees*2.6);
    vec3 plaster=mix(vec3(.57,.48,.39),vec3(.135,.141,.155),wall);
    plaster*=.75+.5*smoothstep(.18,2.05,hit.y);
    plaster=mix(plaster,vec3(.83,.76,.67),reveal);
    plaster*=1.-.53*(1.-smoothstep(.022,.04+soft,abs(hit.x+.14)));
    vec3 transmitted=mix(plaster,exterior,light*(1.-post*.84));
    transmitted=mix(transmitted,vec3(.28,.218,.18)*(.82+.48*smoothstep(-.73,0.,hit.y)),floorHit);
    transmitted=mix(transmitted,vec3(.49,.46,.41),smoothstep(2.28,2.58,hit.y));
    return mix(vec3(.022,.021,.026),transmitted,daylight);
  }

  vec3 room(vec2 origin,vec3 d,float lod) {
    // Reproject onto a plane halfway into the room to avoid repeating an
    // identical reflection on each block. The capture faces local +Z.
    vec2 uv=.5-vec2(1.,-1.)*(origin/2.65+d.xy/max(.05,d.z))*.153;
    float fade=smoothstep(.4,.5,max(abs(uv.x-.5),abs(uv.y-.5)));
    vec3 colour=textureLod(lounge,clamp(uv,.002,.998),lod).rgb;
    // Compress bright sky glints before they are folded back through
    // secondary interfaces. Preserve hue across high-contrast highlights.
    colour/=1.+.24*max(colour.r,max(colour.g,colour.b));
    return mix(colour,vec3(.43,.393,.352)*(.18+.82*reflectedDay),fade);
  }

  float fresnel(float cosTheta) {
    return .042+.958*pow(1.-clamp(cosTheta,0.,1.),5.);
  }
  // A ray exiting glass beyond its critical angle is totally reflected.
  // Filter across the critical cone, before refract() snaps to zero.
  float critical(float cosine) {
    float limit=sqrt(1.-1./(ior*ior));
    return 1.-smoothstep(limit,limit+.037+min(.17,fwidth(cosine)),cosine);
  }
  float band(float x,float centre,float radius) {
    float t=(x-centre)/radius;
    return exp(-t*t);
  }
  void main() {
    vec2 p=face.xy;
    vec2 local=p/halfSize;
    vec2 origin=centre+p;
    vec2 seed=centre*vec2(123.145,317.23);
    vec3 V=normalize(eyeRay);
    float pixel=max(length(dFdx(p)),length(dFdy(p)));
    float detail=1.-smoothstep(.0006,.005,pixel);
    // Rounded margin and two rolled lips around the clear central light.
    vec2 q=abs(p)-halfSize+.012;
    float edge=.012-(length(max(q,0.))+min(max(q.x,q.y),0.));
    vec2 outward=normalize(max(vec2(.000001),q+.025)*sign(p+1.e-7));
    float rim=1.-smoothstep(.008,.015,edge);
    float slope=.28*band(edge,.009,.0019)-.21*band(edge,.0126,.0026)
      +.088*band(edge,.017,.003);
    vec2 grain=ripple(seed+local*2.1)*.019+ripple(seed.yx+local*6.)*.006;
    grain+=detail*.002*ripple(seed+local*33.);
    vec3 front=normalize(bevel+vec3(outward*slope+grain,0.));
    float facing=clamp(dot(V,front),0.,1.);
    vec2 probeOrigin=origin-vec2(0.,1.04);
    vec3 reflection=room(probeOrigin,reflect(-V,front),.55);
    vec3 first=refract(-V,front,1./ior);
    vec2 entry=p+first.xy*(.008/max(.15,-first.z));
    vec3 inner=pressed(entry/halfSize,seed,detail);
    vec3 gap=refract(first,inner,ior);
    float trapped=max(critical(-dot(first,inner)),1.-smoothstep(.01,.33,-gap.z));
    vec2 rear=entry+gap.xy*(.068/max(.2,-gap.z));
    // Fold paths that reach a silvered edge back into the cavity.
    vec2 normRear=rear/halfSize;
    vec2 spill=abs(normRear);
    float reflected=smoothstep(.87,1.04,max(spill.x,spill.y));
    vec2 folded=1.-abs(mod(normRear+1.,4.)-2.);
    gap.xy*=1.-2.*smoothstep(vec2(.95),vec2(1.02),spill);
    vec3 rearMould=pressed(folded.yx,seed.yx+58.2,detail).yxz;
    vec3 rearGlass=refract(gap,rearMould,1./ior);
    vec3 exitNormal=normalize(vec3(-grain,1.));
    vec3 through=refract(rearGlass,exitNormal,ior);
    trapped=max(trapped,max(critical(-dot(rearGlass,exitNormal)),1.-smoothstep(.01,.33,-through.z)));
    vec2 outPos=centre+folded*halfSize;
    float haze=min(.4,pixel*23.);
    vec3 light=hallway(outPos,through,haze);
    vec3 secondary=room(probeOrigin,reflect(first,inner),1.25+1.5*(1.-detail));
    vec3 tint=exp(-vec3(.088,.064,.079)*(.75+reflected+rim*2.8));
    vec3 bounce=mix(secondary,vec3(.154,.179,.181)*(.14+.86*daylight),.46);
    float internal=fresnel(-dot(first,inner)) + fresnel(-dot(rearGlass,exitNormal));
    light=mix(light,bounce,clamp(internal+trapped,0.,1.));
    light=mix(light,light*.66+secondary*.18,reflected);
    // The steep sides of the two moulded ribs gather glints from high
    // angles. Break up the paired curves with the same seeded flow field.
    vec2 d=local+.035*ripple(seed+local*2.2)+.013*ripple(seed.yx-local*5.3);
    float diagonal=abs(abs(d.x)-abs(d.y))*.707107;
    float ridge=band(diagonal,.105,.041)+.61*band(diagonal,.234,.026);
    float glaze=(.1+1.15*pow(length(inner.xy),2.))*(.23+.77*ridge);
    light+=daylight*(vec3(.92,.88,.79)*glaze*(.4+.92*detail)+.075*ridge);
    light=mix(light,vec3(.38,.37,.355)*(.1+.9*daylight),.061+.13*(1.-detail));
    // Long paths through the fused sides give a deeper green cast and
    // alternating dark / bright contours as the viewing angle changes.
    float fine=1.-smoothstep(.0007,.004,pixel);
    float lip=band(edge,.0065,.0014)+.58*band(edge,.014,.0015);
    float line=band(edge,.0035,.0013)+.84*band(edge,.011,.0012);
    vec3 border=(.225+.47*fine*lip-.176*fine*line)*vec3(.99,1.,.975)*(.16+.84*daylight);
    vec3 body=mix(light,border+light*.22+secondary*.19,rim)*tint;
    float F=fresnel(facing);
    vec3 colour=mix(body,reflection*1.65,F);
    colour+=reflectedDay*(.9*lip+.27*line)*(.15+.85*fine)*(.12+.72*min(reflection,vec3(1.8)));
    colour*=.83+.17*smoothstep(.001,.006,edge);
    colour+=vec3(.86,.95,1.)*pow(1.-facing,5.)*.26*reflectedDay;
    gl_FragColor=vec4(max(colour,vec3(0.)),1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

function flowMap() {
  const data = new Uint8Array(256 * 256 * 2)
  let bits = 125887
  for (let i = 0; i < data.length; i++) {
    bits = (Math.imul(1664525, bits) + 1013904223) >>> 0
    data[i] = bits >>> 24
  }
  const map = new T.DataTexture(data, 256, 256, T.RGFormat)
  map.magFilter = map.minFilter = T.LinearFilter
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.needsUpdate = true
  return map
}

export function glassPanel(opening) {
  const w = opening.far - opening.near,
    h = opening.top
  const stepX = (w - 0.018) / 3,
    stepY = (h - 0.016) / 10
  const width = stepX - 0.009,
    height = stepY - 0.009
  const group = new T.Group()
  group.userData.side = 'left'
  const joints = []
  for (let i = 0; i <= 3; i++) {
    joints.push(
      new RoundedBoxGeometry(0.013, h, 0.094, 2, 0.0016).translate(
        (i - 1.5) * stepX,
        h / 2,
        -0.042,
      ),
    )
  }
  for (let i = 0; i <= 10; i++) {
    joints.push(
      new RoundedBoxGeometry(w, 0.012, 0.093, 2, 0.0016).translate(0, 0.009 + i * stepY, -0.042),
    )
  }
  const mortar = new T.Mesh(
    mergeGeometries(joints),
    new T.MeshStandardMaterial({
      name: 'Recessed mortar',
      color: 0xd2cfc4,
      roughness: 0.96,
    }),
  )
  mortar.receiveShadow = true
  group.add(mortar)
  const glass = new T.ShaderMaterial({
    name: 'Pressed hollow glass',
    uniforms: {
      halfSize: { value: new T.Vector2(width / 2, height / 2) },
      scatter: { value: flowMap() },
      garden: { value: null },
      lounge: { value: null },
      daylight: { value: 1 },
      reflectedDay: { value: 1 },
    },
    vertexShader,
    fragmentShader,
  })
  const blocks = new T.InstancedMesh(
    new RoundedBoxGeometry(width, height, 0.086, 4, 0.009),
    glass,
    30,
  )
  const matrix = new T.Matrix4()
  for (let i = 0; i < 3; i++)
    for (let j = 0; j < 10; j++) {
      matrix.makeTranslation((i - 1) * stepX, 0.009 + (j + 0.5) * stepY, -0.03)
      blocks.setMatrixAt(i * 10 + j, matrix)
    }
  group.add(blocks)
  return { group, blocks, uniforms: glass.uniforms }
}

// The open lounge door is internal. Give it a shallow return, a second
// painted door and a short stretch of carpet instead of a view of the sky.
function hallReturn(hall, middle, carpet) {
  const g = new T.Group()
  g.position.x = (hall.near + hall.far) / 2 - middle
  const paint = new T.MeshStandardMaterial({ color: 0xdfdbcf, roughness: 0.65 })
  const door = new T.MeshStandardMaterial({ color: 0xb8babc, roughness: 0.7 })
  const metal = new T.MeshStandardMaterial({ color: 0x544e42, metalness: 0.65 })
  const gap = new T.MeshStandardMaterial({ color: 0x494639 })
  const groups = new Map()
  function box(mat, x, y, z, w, h, d, bevel = 0, meterUv = false) {
    const geo = bevel
      ? new RoundedBoxGeometry(w, h, d, 2, bevel)
      : new T.BoxGeometry(w, h, d).toNonIndexed()
    geo.translate(x, y, z)
    if (meterUv) {
      const { position, normal, uv } = geo.attributes
      if (position && normal && uv) {
        for (let i = 0; i < position.count; i++) {
          const ny = Math.abs(normal.getY(i))
          const nx = Math.abs(normal.getX(i)),
            nz = Math.abs(normal.getZ(i))
          const horiz = ny > Math.max(nx, nz)
          const u = horiz || nz > nx ? position.getX(i) + g.position.x : position.getZ(i)
          const v = horiz ? position.getZ(i) : position.getY(i)
          uv.setXY(i, u, v)
        }
      }
    }
    if (!groups.has(mat)) groups.set(mat, [])
    groups.get(mat).push(geo)
  }
  box(
    new T.MeshStandardMaterial({ map: carpet, roughness: 0.98 }),
    0,
    -0.014,
    -0.69,
    2,
    0.025,
    1.38,
    0,
    true,
  )
  box(paint, 0, 2.22, -0.68, 2, 0.04, 1.36)
  box(paint, 0, 1.1, -1.33, 2, 2.2, 0.05)
  box(gap, -0.18, 1.005, -1.29, 0.814, 2, 0.04)
  box(door, -0.18, 1.007, -1.252, 0.795, 1.966, 0.038, 0.003)
  for (const s of [-1, 1]) {
    box(paint, s * 0.955, 1.1, -0.68, 0.05, 2.2, 1.36)
    box(paint, s * 0.92, 0.05, -0.68, 0.023, 0.1, 1.36, 0.003)
    box(paint, -0.18 + s * 0.435, 1.008, -1.25, 0.057, 2.016, 0.086, 0.003)
  }
  box(paint, -0.18, 2.037, -1.25, 0.927, 0.057, 0.086, 0.003)
  for (const y of [0.25, 1, 1.79]) box(metal, 0.225, y, -1.221, 0.018, 0.086, 0.016, 0.004)
  box(metal, -0.489, 0.94, -1.211, 0.052, 0.057, 0.048, 0.02)
  for (const [material, parts] of groups) {
    const obj = new T.Mesh(mergeGeometries(parts), material)
    obj.receiveShadow = true
    g.add(obj)
  }
  return g
}

export function installGlass(
  objects,
  model,
  { D, openings },
  renderer,
  scene,
  outside,
  carpet = null,
) {
  const opening = openings.find((o) => o.type === 'blocks' && o.side === 'left')
  if (!opening) return () => {}
  // The original mesh also had a solid mortar slab across the entire opening.
  objects['wall-left'].traverse((o) => {
    if (/^(Glass mortar|Prismatic glass block)$/.test(o.material?.name)) o.visible = false
  })
  const { group, blocks, uniforms: u } = glassPanel(opening)
  const middle = (opening.near + opening.far) / 2
  const hall = openings.find((o) => o.type === 'hall' && o.side === 'left')
  const passage = hall && !objects['wall-hall'] && hallReturn(hall, middle, carpet)
  if (passage) group.add(passage)
  group.rotation.y = Math.PI / 2
  group.position.z = D - middle
  objects['wall-blocks'] = group
  model.add(group)
  // One wide-angle reflection probe shared by every brick. The shader
  // reprojects it from the active eye, so walking doesn't require a second
  // scene render on each frame. Also avoid drawing it for hidden walls.
  const probe = new T.PerspectiveCamera(146, 1, 0.025, 42)
  probe.position.set(0.04, 1.04, group.position.z)
  probe.rotation.y = -Math.PI / 2
  const target = new T.WebGLRenderTarget(512, 512, {
    type: renderer.extensions.has('EXT_color_buffer_float') ? T.HalfFloatType : T.UnsignedByteType,
    generateMipmaps: true,
    minFilter: T.LinearMipmapLinearFilter,
  })
  u.lounge.value = target.texture
  const frustum = new T.Frustum(),
    projection = new T.Matrix4()
  let dirty = true
  return (camera, light, changed) => {
    if (passage) passage.visible = camera.isPerspectiveCamera === true
    const map = outside.children[0].material.map
    dirty ||= changed || u.garden.value !== map
    u.garden.value = map
    u.daylight.value = light ? T.MathUtils.smoothstep(light.alt, -8, 11) : 1
    u.reflectedDay.value = u.daylight.value * (0.28 + 0.72 * (light?.openArea ?? 1))
    if (!dirty || !group.visible) return
    projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    if (!frustum.setFromProjectionMatrix(projection).intersectsObject(blocks)) return
    const previous = renderer.getRenderTarget()
    group.visible = false
    try {
      renderer.setRenderTarget(target)
      renderer.render(scene, probe)
      dirty = false
    } finally {
      renderer.setRenderTarget(previous)
      group.visible = true
    }
  }
}
