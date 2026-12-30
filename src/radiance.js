import * as T from 'three'
import { grid, volumes } from './transport.js'
import { coveringsFor, daylightOpenings, glazed } from './window-light.js'
import { lightFixtures } from './lighting.js'

// Approximate a window by a diffuse emitter and a second patch where its
// sunbeam meets the room. Store the patches in world space. Shading is
// independent of camera position and can also run in reflections.
export function aperture(light, dims, o) {
  const { near, far, top, bottom, bar, half } = o.clear
  const span = (end, start) => Math.max(0, end - start)
  const left = span(Math.min(far, bar - half), near)
  const right = span(far, Math.max(near, bar + half))
  const width = left + right,
    height = top - bottom
  if (width < 0.0001 || height < 0.0001) return null
  const u = ((near + left * 0.5) * left + (far - right * 0.5) * right) / width
  const y = (top + bottom) * 0.5
  const { W, D } = dims
  const [x, z, nx, nz] = {
    back: [u, 0, 0, 1],
    right: [W, u, -1, 0],
    front: [W - u, D, 0, -1],
    left: [0, D - u, 1, 0],
  }[o.side]
  const origin = new T.Vector3(x, y, z)
  const normal = new T.Vector3(nx, 0, nz)
  const result = { origin, normal, area: width * height, width, height }
  if (light && light.y > 0 && normal.dot(light) < 0) {
    const along = new T.Vector3(nz, 0, -nx)
    const hit = new T.Vector3(),
      bdir = new T.Vector3()
    let weight = 0
    // Quadrature across both panes. A high beam tends to hit the floor;
    // shallow beams can reach a different wall before they reach the floor.
    for (const [start, size] of [
      [near, left],
      [far - right, right],
    ]) {
      if (!size) continue
      for (let row = 0; row < 4; row++)
        for (let col = 0; col < 4; col++) {
          const p = origin.clone().addScaledVector(along, start + (size * (col + 0.5)) / 4 - u)
          p.y = bottom + (height * (row + 0.5)) / 4
          const tx = light.x ? (p.x - (light.x > 0 ? 0 : W)) / light.x : Infinity
          const tz = light.z ? (p.z - (light.z > 0 ? 0 : D)) / light.z : Infinity
          const ty = p.y / light.y
          const t = Math.min(tx || Infinity, ty, tz || Infinity)
          const w = (size * height) / 16
          const n =
            t === ty
              ? new T.Vector3(0, 1, 0)
              : t === tx
                ? new T.Vector3(Math.sign(light.x), 0, 0)
                : new T.Vector3(0, 0, Math.sign(light.z))
          hit.addScaledVector(p.addScaledVector(light, -t), w)
          bdir.addScaledVector(n, w)
          weight += w
        }
    }
    result.hit = hit.divideScalar(weight)
    result.direction = bdir.normalize()
    result.flux = -normal.dot(light) * width * height
  }
  return result
}

// A soft gobo for the illustrative studio light only. The solar study keeps
// the unobstructed aperture it uses to test screen illumination.
function canopy() {
  let seed = 919238
  const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
  const c = document.createElement('canvas')
  c.width = c.height = 1024
  const g = c.getContext('2d')
  g.fillStyle = '#fff'
  g.fillRect(0, 0, 1024, 1024)
  function branch(x, y, d, a, l) {
    const bx = x + Math.cos(a) * l,
      by = y + Math.sin(a) * l
    g.beginPath()
    g.moveTo(x, y)
    g.quadraticCurveTo((x + bx) / 2 + 8 * random() - 4, (y + by) / 2 + 9 * random(), bx, by)
    g.strokeStyle = 'rgba(17,16,11,.9)'
    g.lineWidth = Math.max(0.9, l * 0.058)
    g.stroke()
    if (d > 0) {
      const n = d === 4 ? 3 : 2
      for (let j = 0; j < n; j++)
        branch(
          bx,
          by,
          d - 1,
          a + (j / (n - 1) - 0.5) * 1.28 + random() * 0.72 - 0.3,
          l * (0.55 + random() * 0.35),
        )
    } else {
      for (let i = 0; i < 13; i++) {
        const theta = random() * Math.PI * 2
        const r = random() * 56,
          rot = theta + random() * 1.1 - 0.55
        g.beginPath()
        g.ellipse(
          bx + Math.cos(theta) * r,
          by + Math.sin(theta) * r,
          6 + random() * 14,
          3 + random() * 7,
          rot,
          0,
          Math.PI * 2,
        )
        g.fillStyle = 'rgba(5,7,5,' + (0.55 + random() * 0.45) + ')'
        g.fill()
      }
    }
  }
  branch(-60, 680, 5, -0.39, 215)
  branch(1100, 950, 5, -2.35, 211)
  branch(776, -30, 4, 2, 143)
  branch(1086, 80, 4, 2.58, 157)
  branch(-10, 458, 4, 0.2, 165)
  branch(1010, 412, 4, 3.18, 123)
  branch(466, -60, 4, 1.23, 166)
  const t = new T.CanvasTexture(c)
  t.wrapS = t.wrapT = T.MirroredRepeatWrapping
  return t
}

export const canopyFilter = `float shadeTree(vec3 p) {
  vec2 pos=vec2(.565,.01)+vec2(.34,.268)*(p.yz-p.x*skyDirection.yz/skyDirection.x);
  float lod=1.1+smoothstep(.15,4.,loungeSize.x-p.x)*.96;
  float a=textureLod(leafShadows,pos,lod).r;
  return a*mix(.2,1.,textureLod(leafShadows,pos*vec2(-.81,1.13)+vec2(.58,-.11),lod+.5).r);
}`
const vertex = `varying vec3 lightPosition;\n`
const frag = `
varying vec3 lightPosition;
uniform sampler2D leafShadows;
uniform vec4 skyWindow[OPENINGS], skyFacing[OPENINGS], sunReceiver[OPENINGS], sunBounce[OPENINGS];
uniform float skyRoom,skyStudio,skyFlux,afterDark;
uniform vec3 skyDirection;
uniform vec4 readingLamp;
uniform vec4 wallLamp;
uniform vec3 tvGlow, tvPos, tvNormal;
uniform float tvWidth;
uniform float biasWatts;
uniform vec3 poolOrigin[6];
uniform float poolWatts;
uniform vec3 loungeSize;
uniform vec4 daylightEdge[OPENINGS];
// The visible blinds sit slightly inside the frame. Also evaluate the
// recessed clear area, otherwise an oblique ray can sneak around a jamb.
float openingVisibility(vec3 p){
  float open=0.;
  for(int i=0;i<OPENINGS;i++){
    vec3 axis=skyFacing[i].xyz;
    float ca=dot(-skyDirection,axis);
    if(skyWindow[i].w<=.0||ca<=.001)continue;
    float d=dot(p-skyWindow[i].xyz,axis)/ca;
    vec3 w=p+d*skyDirection;
    vec2 s=abs(vec2(dot(w-skyWindow[i].xyz,vec3(axis.z,0.,-axis.x)),w.y-skyWindow[i].y)-daylightEdge[i].xy);
    vec2 remain=daylightEdge[i].zw-s;
    float feather=.008+.005*max(d,0.);
    open+=smoothstep(-feather,feather,min(remain.x*ca,remain.y));
  }
  return min(open,1.);
}
uniform highp sampler3D lightField;
uniform float fieldReady, bounceGain;
${canopyFilter}
vec3 roomIrradiance(vec3 p,vec3 n,vec3 r,float rough,out vec3 spec){
  float sky=0., ground=0., shine=0.;
  spec=vec3(0.);
  for(int i=0;i<OPENINGS;i++){
    vec4 rect=skyWindow[i];
    if(rect.w<=0.)continue;
    vec3 axis=skyFacing[i].xyz;
    vec3 toWindow=rect.xyz-p;
    float d2=dot(toWindow,toWindow);
    float inv=inversesqrt(d2+rect.w*.16+.0001);
    float facing=max(0.,dot(-toWindow,axis)*inv);
    float cosIn=dot(n,toWindow)*inv;
    float spread=rect.w/(d2+rect.w+.05);
    // Integrate a softened cosine across the window's angular radius.
    float visible=.5*(cosIn+sqrt(cosIn*cosIn+spread*.33));
    float irradiance=facing*visible*rect.w/(3.14159*d2+rect.w);
    sky+=irradiance*(.88+.12*max(n.y,0.));
    ground+=spread*facing*.29;
    if(rough<.79 && facing>.01) {
      float angle=dot(-r,axis);
      if(angle>.015){
        float t=dot(-toWindow,axis)/angle;
        vec3 delta=toWindow-t*r;
        vec2 offset=vec2(dot(delta,vec3(axis.z,0.,-axis.x)),delta.y);
        vec2 span=vec2(skyFacing[i].w,rect.w/skyFacing[i].w)*.5;
        float blur=.012+rough*rough*max(t,.0);
        vec2 f=smoothstep(-blur,blur,span-abs(offset));
        float gloss=f.x*f.y*rect.w/(rect.w+blur*blur*4.);
        vec3 specColour=vec3(.78,.878,1.)*mix(.64,1.,smoothstep(.7,1.4,p.y+t*r.y));
        spec+=gloss*specColour;
      }
    }
    vec4 panel=sunReceiver[i];
    if(panel.w>0.){
      vec3 delta=panel.xyz-p;
      float b2=dot(delta,delta)+panel.w*.44+.15;
      float reach=max(.0,dot(sunBounce[i].xyz,-delta)*inversesqrt(b2));
      float facingBounce=max(.0,dot(n,delta)*inversesqrt(b2));
      shine+=panel.w/(b2+.8)*(.21+reach)*(.2+facingBounce);
    }
  }
  vec3 uv=(p+n*.155)/loungeSize;
  uv.y=clamp(uv.y,.0625,.9375)*.5;
  vec4 bounce=texture(lightField,uv);
  vec3 moment=texture(lightField,uv+vec3(0.,.5,0.)).rgb*2.-1.;
  float incidence=clamp(1.+1.45*dot(n,moment),.23,2.35);
  float visibility=mix(1.,.18+.82*bounce.a,fieldReady);
  vec3 indirect=skyRoom*sky*vec3(2.72,2.96,3.36)*visibility;
  vec3 first=min(shine,1.2)*skyFlux*vec3(.29,.171,.09);
  // HalfFloatType lightField stores unclamped 1.6x linear radiance; divide by 1.6 to match prior HDR scale without 8-bit clipping.
  vec3 ambient=(bounce.rgb*0.625000)*incidence*vec3(.992,.981,.949);
  vec3 fallback=vec3(.081,.057,.038)*skyFlux+ground*skyRoom*vec3(.24,.21,.18);
  indirect+=bounceGain*(first*.37+mix(fallback,ambient,fieldReady));
  spec*=skyRoom;
  // Physical diffuse area source for active TV screen with normalized direction vector.
  if(dot(tvGlow,vec3(1.))>.00005){
    vec3 d=tvPos-p;
    float d2=dot(d,d);
    float invD=inversesqrt(d2+.002500);
    vec3 L=d*invD;
    float area=tvWidth*tvWidth*.562500;
    float toward=max(0.,dot(-L,tvNormal));
    float incidenceTv=max(0.,dot(L,n));
    float formFactor=(toward*incidenceTv*area)/(3.141593*d2+area+.040000);
    indirect+=tvGlow*formFactor;
    if(rough<.82 && toward>.01){
      float align=max(0.,dot(r,L));
      float lobe=pow(align,mix(36.,3.,rough));
      spec+=tvGlow*formFactor*lobe*(1.-rough*.75)*.55;
    }
  }
  // Optional SMPTE / ITU CIE D65 (6504 K, 10% reference white) rear-wall bias light behind TV.
  if(biasWatts>.0001){
    vec3 biasOrigin=tvPos-tvNormal*.032000;
    vec3 db=biasOrigin-p;
    float db2=dot(db,db);
    float invDb=inversesqrt(db2+.003600);
    vec3 Lb=db*invDb;
    float stripArea=max(.18,tvWidth*.82*(tvWidth*.5625*.78));
    // Direct backward wash onto the wall behind the TV chassis.
    float rearFacing=max(0.,dot(Lb,tvNormal));
    float surfCos=max(0.,dot(Lb,n));
    float halo=(rearFacing*surfCos*stripArea)/(3.141593*db2+stripArea*.55+.025);
    // Gentle room-wide D65 indirect return bounced off the rear wall behind the TV.
    vec3 wallPatch=tvPos-tvNormal*.140000;
    vec3 dw=wallPatch-p;
    float dw2=dot(dw,dw);
    float invDw=inversesqrt(dw2+.040000);
    vec3 Lw=dw*invDw;
    float bounceCos=max(0.,dot(-Lw,tvNormal))*max(0.,dot(Lw,n));
    float roomReturn=(bounceCos*stripArea*.16)/(3.141593*dw2+stripArea+.25);
    vec3 d65=vec3(0.988000,0.996000,1.016000)*(0.185000*biasWatts);
    indirect+=d65*(halo+roomReturn);
  }
  if(readingLamp.w>0.){
    vec3 d=readingLamp.xyz-p;
    float d2=dot(d,d);
    float h=dot(n,d)*inversesqrt(.002+d2);
    float cutoff=mix(1.,.56,smoothstep(-.34,-.04,d.y)*(1.-smoothstep(.01,.26,d.y)));
    indirect+=vec3(1.,.511,.209)*readingLamp.w*(.22+max(.0,h))*cutoff/(.066+d2);
    vec3 reflectedBulb=d-r*max(0.,dot(r,d));
    float image=.009+rough*rough*d2;
    spec+=vec3(1.,.57,.22)*readingLamp.w*.63*exp(-2.*dot(reflectedBulb,reflectedBulb)/image)/(.043+image);
  }
  if(wallLamp.w>0.){
    vec3 toLight=wallLamp.xyz-p;
    float dist2=dot(toLight,toLight);
    float visible=max(.0,dot(n,toLight)*inversesqrt(.015+dist2));
    indirect+=vec3(1.,.517,.198)*(.21+visible)*wallLamp.w/(.09+dist2);
  }
  if(poolWatts>.001){
    float power=0.,dots=0.;
    for(int j=0;j<6;j++){
      vec3 v=poolOrigin[j]-p;
      if(v.y<0.)continue;
      float invD=inversesqrt(dot(v,v)+.048);
      vec3 L=v*invD;
      float cone=smoothstep(.46,.95,L.y);
      power+=max(.0,dot(L,n))*invD*invD*cone;
      float delta=1.-dot(L,r);
      float blur=.0015+rough*rough*.21;
      dots+=.015*pow(max(.0,1.-delta/blur),3.)/blur;
    }
    vec3 bulbs=vec3(1.,.632,.318)*poolWatts;
    indirect+=bulbs*power*visibility;
    spec+=bulbs*dots;
  }
  return indirect;
}`

const integration = `
#include <lights_fragment_end>
{
 vec3 roomN=inverseTransformDirection(normal,viewMatrix);
 vec3 roomV=inverseTransformDirection(isOrthographic?vec3(0.,0.,1.):normalize(vViewPosition),viewMatrix);
 vec3 roomR=reflect(-roomV,roomN);
 vec3 highlight;
 vec3 radiance=roomIrradiance(lightPosition,roomN,roomR,material.roughness,highlight);
 if(skyRoom>.0) {
    float dapple=openingVisibility(lightPosition);
    if(skyStudio>.5) dapple*=.05+.95*shadeTree(lightPosition);
    reflectedLight.directDiffuse*=dapple;
    reflectedLight.directSpecular*=dapple;
 }
 vec3 reflectance=mix(material.specularColor,vec3(1.),pow(1.-max(.0,dot(roomN,roomV)),5.));
 reflectedLight.indirectDiffuse+=material.diffuseColor*radiance;
 reflectedLight.indirectSpecular+=reflectance*highlight*1.27;
}
`

// At most one job in flight and one pending. Dragging a blind never queues
// a trail of obsolete lighting changes or blocks a frame on ray casting.
function probePass(schedule) {
  const [x, y, z] = grid
  const field = new T.Data3DTexture(new Uint16Array(x * y * z * 8), x, y * 2, z)
  field.format = T.RGBAFormat
  field.type = T.HalfFloatType
  field.magFilter = field.minFilter = T.LinearFilter
  field.needsUpdate = true
  let worker,
    pending,
    busy = false,
    failed = false,
    updated = false,
    ready = false,
    previous
  function send(data) {
    const key = JSON.stringify(data)
    if (key === previous || failed) return
    previous = key
    if (!worker) {
      try {
        worker = new Worker(new URL('./transport-worker.js', import.meta.url), { type: 'module' })
      } catch {
        failed = true
        return
      }
      worker.onerror = () => {
        failed = true
        worker.terminate()
      }
      worker.onmessage = ({ data }) => {
        field.image.data = data
        updated = ready = true
        field.needsUpdate = true
        schedule()
        if (pending) {
          worker.postMessage(pending)
          pending = null
        } else busy = false
      }
    }
    if (busy) pending = data
    else {
      busy = true
      worker.postMessage(data)
    }
  }
  return {
    field,
    send,
    get ready() {
      return ready
    },
    consume() {
      const value = updated
      updated = false
      return value
    },
  }
}
export function roomRadiance({
  scene,
  sun,
  fill,
  renderer,
  objects,
  dims,
  schedule,
  privateRoom,
  look,
  ceiling,
  screenLight,
}) {
  const probes = probePass(schedule)
  const fixtures = lightFixtures(ceiling, objects.sconce)
  // A second, dark slot also avoids a single-iteration loop in ANGLE.
  const count = Math.max(2, dims.openings.filter(glazed).length)
  const vectors = () => ({ value: Array.from({ length: count }, () => new T.Vector4(0, 0, 0, 0)) })
  const u = {
    ...screenLight,
    skyWindow: vectors(),
    skyFacing: vectors(),
    sunReceiver: vectors(),
    sunBounce: vectors(),
    daylightEdge: vectors(),
    lightField: { value: probes.field },
    fieldReady: { value: 0 },
    bounceGain: { value: 1 },
    wallLamp: { value: fixtures.power },
    poolOrigin: {
      value: Array.from(
        { length: 6 },
        (_, i) => fixtures.spots[i]?.centre || new T.Vector3(0, -15, 0),
      ),
    },
    poolWatts: { value: 0 },
    biasWatts: { value: 0 },
    skyRoom: { value: 1 },
    skyStudio: { value: 0 },
    skyFlux: { value: 0 },
    afterDark: { value: 0 },
    skyDirection: { value: new T.Vector3() },
    loungeSize: { value: new T.Vector3(dims.W, dims.H, dims.D) },
    leafShadows: { value: canopy() },
    readingLamp: { value: new T.Vector4(0, 0, 0, 0) },
  }
  const shaded = new WeakSet()
  function wrap(o) {
    const m = o.material
    if (
      !o.isMesh ||
      !m?.isMeshStandardMaterial ||
      shaded.has(m) ||
      m.transparent ||
      m.userData?.exterior
    )
      return
    shaded.add(m)
    const hook = m.onBeforeCompile,
      base = m.customProgramCacheKey()
    m.customProgramCacheKey = () => base + '-room-light-' + count
    m.onBeforeCompile = function (shader, renderer) {
      hook.call(this, shader, renderer)
      Object.assign(shader.uniforms, u)
      shader.vertexShader =
        vertex +
        shader.vertexShader.replace(
          '#include <worldpos_vertex>',
          `#include <worldpos_vertex>
   lightPosition=(modelMatrix*vec4(transformed,1.)).xyz;
   #ifdef USE_INSTANCING
    lightPosition=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;
   #endif`,
        )
      shader.fragmentShader =
        '#define OPENINGS ' +
        count +
        '\n' +
        frag +
        '\n' +
        shader.fragmentShader.replace('#include <lights_fragment_end>', integration)
    }
  }
  scene.traverse(wrap)
  const dynamic = new WeakSet()
  const original = daylightOpenings(
    dims,
    coveringsFor(dims, null, privateRoom || !!objects['blind-right']),
  )
  const dir = u.skyDirection.value
  // Match late studio light to the largest real opening of a custom room.
  const area = (o) => (o.far - o.near) * (o.top - (o.bottom || 0))
  const dominant = dims.openings.filter(glazed).sort((a, b) => area(b) - area(a))[0]
  const keyWall = privateRoom || objects['curtain-front'] ? 'right' : dominant?.side
  const studioAxis = { left: [-1, 0.145, -0.39], back: [-0.49, 0.13, -1], front: [0.49, 0.13, 1] }[
    keyWall
  ] || [1, 0.098, 0.602]
  const k = T.MathUtils.smoothstep
  const contactLightPos = { value: new T.Vector4(dims.W * 0.5, dims.H * 0.92, dims.D * 0.5, 0) }
  const sceneLuma = { value: 1 }
  const lockExposure = { value: 0 }
  let last,
    lastPracticalKey = '',
    previouslyIsolated = false
  return {
    update: radiance,
    air: {
      sun,
      skyDirection: u.skyDirection,
      loungeSize: u.loungeSize,
      leafShadows: u.leafShadows,
      skyStudio: u.skyStudio,
      contactLightPos,
      sceneLuma,
      lockExposure,
      schedule,
    },
  }
  function radiance(s, cam, mode, light, inspect, changed, bulb, showTV) {
    if (changed)
      for (const [id, obj] of Object.entries(objects))
        if (s.points[id]?.kind && !dynamic.has(obj)) {
          obj.traverse(wrap)
          dynamic.add(obj)
        }
    u.readingLamp.value.copy(bulb || new T.Vector4(0, 0, 0, 0))
    const isolate = !!inspect || mode === '2d'
    const openings =
      light ||
      (s.coverings
        ? last?.coverings === s.coverings && !changed
          ? last
          : daylightOpenings(dims, s.coverings)
        : original)
    const fraction = openings.openArea
    const day = light ? k(light.alt, -7, 11) : 1
    const trans = fraction > 0 ? day * (0.04 * Math.min(1, fraction * 10) + 0.96 * fraction) : 0
    const lit = day * Math.sqrt(fraction)
    u.skyStudio.value = Number(!light && !isolate)
    u.skyRoom.value = isolate ? 0 : day
    u.afterDark.value = 1 - day
    u.bounceGain.value = Number(!isolate && look.bounce)
    // Daylight changes how noticeable a lamp is, never its output.
    u.poolWatts.value = fixtures.switch(!isolate && s.roomLights)
    const biasOn = !isolate && showTV && Boolean(s.biasLight)
    u.biasWatts.value = biasOn ? (typeof s.biasLight === 'number' ? s.biasLight : 1) : 0
    u.fieldReady.value = Number(!isolate && probes.ready)

    const tvCol = u.tvGlow?.value
    const tvLuma =
      !isolate && showTV && tvCol ? tvCol.r * 0.2126 + tvCol.g * 0.7152 + tvCol.b * 0.0722 : 0
    const lampsOn = !isolate && Boolean(s.roomLights)
    const readingOn = !isolate && u.readingLamp.value.w > 0.001

    if (!isolate) {
      if (!light) {
        sun.position
          .set(...studioAxis)
          .normalize()
          .multiplyScalar(Math.hypot(dims.W, dims.D, dims.H) + 3)
          .add(sun.target.position)
        sun.color.set('#ffd18a')
        sun.intensity = 10.3
      } else if (sun.intensity > 0) {
        sun.intensity *= 1.47
        sun.color.lerp(new T.Color('#ffdfaf'), 0.37)
      }
      fill.color.setRGB(0.83, 0.88, 1).lerp(new T.Color(1, 0.887, 0.753), 0.36 + 0.56 * lit)
      fill.groundColor.setRGB(1, 0.74, 0.53)
      // Strictly proportional to actual active light sources — zero phantom midnight fill!
      const skyFill = (0.118 + (0.76 + 0.24 * fraction) * lit * 0.147) * trans
      const interiorFill =
        (lampsOn ? 0.018 : 0) +
        (readingOn ? 0.006 : 0) +
        Math.min(0.016, tvLuma * 0.011) +
        (biasOn ? 0.005 : 0)
      fill.intensity = skyFill + interiorFill
      scene.environmentIntensity =
        0.072 * trans +
        (lampsOn ? 0.008 : 0) +
        Math.min(0.006, tvLuma * 0.004) +
        (biasOn ? 0.0025 : 0)
      renderer.toneMappingExposure = cam.isPerspectiveCamera ? 1.01 : 1.22
    }

    // Estimate physical scene luminance & dominant contact-shadow emitter for post-processing.
    lockExposure.value = s.lockExposure || look.lockExposure ? 1 : 0
    sceneLuma.value = !light
      ? 1.0
      : Math.max(
          0.002,
          trans * (0.58 + 0.12 * sun.intensity) +
            (lampsOn ? 0.16 : 0) +
            (readingOn ? 0.05 : 0) +
            Math.min(0.14, tvLuma * 0.08) +
            (biasOn ? 0.03 : 0),
        )

    if (!isolate) {
      if (readingOn && trans < 0.25 && !lampsOn) {
        contactLightPos.value.set(
          u.readingLamp.value.x,
          u.readingLamp.value.y,
          u.readingLamp.value.z,
          0.55,
        )
      } else if (lampsOn && trans < 0.45) {
        const spot = fixtures.spots[0]?.centre
        contactLightPos.value.set(
          spot ? spot.x : dims.W * 0.5,
          spot ? spot.y : dims.H - 0.05,
          spot ? spot.z : dims.D * 0.5,
          0.48,
        )
      } else if (tvLuma > 0.02 && trans < 0.15) {
        contactLightPos.value.set(
          u.tvPos.value.x,
          u.tvPos.value.y,
          u.tvPos.value.z,
          Math.min(0.42, tvLuma * 0.35),
        )
      } else if (trans > 0.05) {
        const w0 = u.skyWindow.value[0]
        contactLightPos.value.set(
          w0 && w0.w > 0 ? w0.x : dims.W * 0.5,
          w0 && w0.w > 0 ? w0.y : dims.H * 0.65,
          w0 && w0.w > 0 ? w0.z : dims.D * 0.5,
          Math.min(0.36, trans * 0.36),
        )
      } else {
        contactLightPos.value.w = 0
      }
    } else {
      contactLightPos.value.w = 0
    }

    dir.subVectors(sun.position, sun.target.position).normalize()
    const practicalKey = [
      lampsOn,
      biasOn,
      Math.round(u.readingLamp.value.w * 20),
      showTV ? Math.round((s.tvBrightness ?? 65) / 8) : 0,
      s.finishes?.floor || 'carpet',
    ].join('|')

    if (
      changed ||
      last !== openings ||
      isolate !== previouslyIsolated ||
      practicalKey !== lastPracticalKey
    ) {
      last = openings
      lastPracticalKey = practicalKey
      previouslyIsolated = isolate
      let j = 0,
        flux = 0
      const panels = []
      for (const o of openings.panes) {
        if (!glazed(o)) continue
        const win = aperture(sun.intensity > 0 ? dir : null, dims, o)
        const emit = u.skyWindow.value[j],
          target = u.sunReceiver.value[j]
        emit.w = target.w = 0
        if (win && !isolate) {
          emit.set(...win.origin.toArray(), win.area)
          u.skyFacing.value[j].set(...win.normal.toArray(), win.width)
          const { near, far, top, bottom, bar, half } = o.clear
          const u0 = { back: emit.x, front: dims.W - emit.x, left: dims.D - emit.z, right: emit.z }[
            o.side
          ]
          u.daylightEdge.value[j].set(
            (far + near) / 2 - u0,
            0,
            (far - near) / 2,
            (top - bottom) / 2,
          )
          for (const [a, b] of [
            [near, Math.min(far, bar - half)],
            [Math.max(near, bar + half), far],
          ]) {
            if (b <= a) continue
            const pos = (a + b) * 0.5
            const [x, z] = {
              back: [pos, 0],
              front: [dims.W - pos, dims.D],
              left: [0, dims.D - pos],
              right: [dims.W, pos],
            }[o.side]
            panels.push([
              x,
              (top + bottom) * 0.5,
              z,
              win.normal.x,
              win.normal.z,
              b - a,
              top - bottom,
            ])
          }
          if (win.hit) {
            target.set(...win.hit.toArray(), win.flux)
            u.sunBounce.value[j].set(...win.direction.toArray(), 1)
            flux += win.flux
          }
        }
        j++
      }
      u.skyFlux.value = Math.min(1, flux * 0.56) * Math.min(1, sun.intensity * 0.22)
      if (!isolate) {
        const emitters = []
        if (tvLuma > 0.0005 && u.tvWidth.value > 0.1) {
          emitters.push([
            u.tvPos.value.x,
            u.tvPos.value.y,
            u.tvPos.value.z,
            u.tvNormal.value.x,
            u.tvNormal.value.y,
            u.tvNormal.value.z,
            u.tvWidth.value,
            u.tvWidth.value * 0.5625,
            tvCol.r * 0.55,
            tvCol.g * 0.55,
            tvCol.b * 0.55,
          ])
        }
        if (biasOn && u.tvWidth.value > 0.1) {
          const bw = u.biasWatts.value * 0.12
          emitters.push([
            u.tvPos.value.x - u.tvNormal.value.x * 0.035,
            u.tvPos.value.y - u.tvNormal.value.y * 0.035,
            u.tvPos.value.z - u.tvNormal.value.z * 0.035,
            -u.tvNormal.value.x,
            -u.tvNormal.value.y,
            -u.tvNormal.value.z,
            u.tvWidth.value * 0.85,
            u.tvWidth.value * 0.5625 * 0.8,
            0.988 * bw,
            0.996 * bw,
            1.016 * bw,
          ])
        }
        probes.send({
          size: [dims.W, dims.H, dims.D],
          openings: panels,
          day,
          studio: !light,
          blocks: volumes(s.points, showTV, s),
          flooring: s.finishes?.floor,
          practicals: [
            u.readingLamp.value.toArray(),
            u.wallLamp.value.toArray(),
            ...fixtures.spots.map(({ centre: p }) => [p.x, p.y, p.z, u.poolWatts.value * 0.35]),
          ],
          emitters,
          light: [...dir.toArray(), sun.intensity, ...sun.color.toArray()],
        })
      }
    }
    return probes.consume()
  }
}
