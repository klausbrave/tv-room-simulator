import * as T from 'three'
import { rad, screenFrame } from './study.mjs'

// Match daylight.openingAt in room coordinates. The 17x9 grid is for counts
// and occlusion. A separate fragment test keeps even a small reflection sharp.
const header = `
varying vec3 roomPos;
varying vec2 panelPixel;
uniform vec3 viewerEye,displayNormal,solarRay;
uniform vec2 boundsXZ;
uniform vec4 paneBounds[24];
uniform vec2 mullion[24];
uniform float paneSide[24];
uniform int numGlass;
uniform float sideLoss,skyExposure,haze;
uniform bool simulate;

float throughPane(vec3 p,vec3 ray,float blur){
  float tx=abs(ray.x)<.000001?1.e6:((ray.x<0.?0.:boundsXZ.x)-p.x)/ray.x;
  float tz=abs(ray.z)<.000001?1.e6:((ray.z<0.?0.:boundsXZ.y)-p.z)/ray.z;
  float t=min(tx,tz);
  vec3 q=p+t*ray;
  float side=tx<tz?(ray.x<0.?4.:2.):(ray.z<0.?1.:3.);
  float u=tx<tz?(side==4.?boundsXZ.y-q.z:q.z):(side==3.?boundsXZ.x-q.x:q.x);
  float visible=0.;
  for(int i=0;i<24;i++){
    if(i>=numGlass)break;
    if(side!=paneSide[i])continue;
    vec4 rect=paneBounds[i];
    float edge=min(min(u-rect.x,rect.y-u),min(q.y-rect.z,rect.w-q.y));
    edge=min(edge,abs(u-mullion[i].x)-mullion[i].y);
    visible=max(visible,smoothstep(-blur,blur,edge));
  }
  return t<0.?0.:visible;
}
`
const optics = `
vec2 pxFoot=max(abs(dFdx(panelPixel)),abs(dFdy(panelPixel)));
float resolvable=1.-smoothstep(.16,.46,max(pxFoot.x,pxFoot.y));
// Nominal UHD pixel grid only. No inference of a specific subpixel mask.
if(resolvable>0.){
  vec2 gap=abs(fract(panelPixel)-.5);
  outgoingLight*=1.-.22*resolvable*smoothstep(.41,.5,max(gap.x,gap.y));
}
if(simulate){
  vec3 incident=normalize(roomPos-viewerEye);
  float facing=dot(-incident,displayNormal);
  // Loss is measured on the horizontal axis. Tilt changes reflection
  // geometry without inventing a vertical brightness calibration.
  float theta=acos(clamp(dot(-normalize(incident.xz+vec2(.0000001)),normalize(displayNormal.xz)),0.,1.));
  float side=min(theta/.78539816,1.);
  outgoingLight*=1.-sideLoss*side*side;
  if(skyExposure>0.&&facing>0.){
    vec3 mirrored=reflect(incident,displayNormal);
    float pane=throughPane(roomPos,mirrored,.018+haze*.45);
    float cosine=max(0.,dot(solarRay,displayNormal));
    float lit=cosine>0.?throughPane(roomPos,solarRay,.017):0.;
    // Smooth disc around the reflected solar direction, 0.53 degrees across.
    float sep=length(mirrored-solarRay);
    float gleam=1.-smoothstep(.003,.008+haze*.055,sep);
    float grazing=1.+.65*pow(1.-clamp(facing,0.,1.),5.);
    // Linear-light illustration, without a lux measurement or panel BRDF.
    outgoingLight+=skyExposure*(vec3(.69,.85,1.)*pane*mix(.13,.055,haze)*grazing
      +vec3(1.,.85,.61)*lit*(.14*cosine+gleam*mix(3.,.43,haze)));
  }
}
#include <opaque_fragment>`

export function bindDisplays(scene, { W, D, openings }) {
  const glass = openings
    .map((o, i) => ({ ...o, i }))
    .filter((o) => o.type === 'window' || o.type === 'deck')
    .slice(0, 24)
  const U = {
    viewerEye: { value: new T.Vector3() },
    displayNormal: { value: new T.Vector3() },
    solarRay: { value: new T.Vector3() },
    boundsXZ: { value: new T.Vector2(W, D) },
    numGlass: { value: glass.length },
    paneBounds: {
      value: Array.from({ length: 24 }, (_, i) => {
        const o = glass[i]
        return o ? new T.Vector4(o.near, o.far, o.bottom ?? 0, o.top) : new T.Vector4()
      }),
    },
    paneSide: { value: new Float32Array(24) },
    mullion: { value: Array.from({ length: 24 }, () => new T.Vector2()) },
    sideLoss: { value: 0 },
    skyExposure: { value: 0 },
    haze: { value: 0 },
    simulate: { value: false },
  }
  scene.traverse((o) => {
    const m = o.material
    if (m?.name !== 'OLED landscape') return
    m.customProgramCacheKey = () => 'room-display-1'
    m.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, U)
      shader.vertexShader =
        'varying vec3 roomPos; varying vec2 panelPixel;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
    roomPos=(modelMatrix*vec4(transformed,1.)).xyz;
    panelPixel=uv*vec2(3840.,2160.);`,
        )
      shader.fragmentShader =
        header + shader.fragmentShader.replace('#include <opaque_fragment>', optics)
    }
    m.needsUpdate = true
  })
  return (state, p, frame) => {
    U.simulate.value = !!frame
    if (!frame) return
    const { light, eye } = frame
    const az = light.az * rad,
      alt = light.alt * rad
    U.viewerEye.value.fromArray(eye)
    U.displayNormal.value.fromArray(screenFrame(state).normal)
    U.solarRay.value.set(Math.sin(az) * Math.cos(alt), Math.sin(alt), -Math.cos(az) * Math.cos(alt))
    if (light.mode !== 'sun') U.solarRay.value.set(0, 0, 0)
    U.sideLoss.value = (p.loss45 || 0) / 100
    U.skyExposure.value =
      light.mode === 'night' ? 0 : Math.min(1, Math.max(0, (light.alt + 6) / 12))
    U.haze.value = p.series === 'S95H' ? 1 : p.panelFinish?.includes('satin') ? 0.38 : 0
    glass.forEach((o, i) => {
      const pane = light.panes?.[o.i] ?? o
      const bounds = pane.clear ?? pane
      U.paneBounds.value[i].set(bounds.near, bounds.far, bounds.bottom ?? 0, bounds.top)
      U.mullion.value[i].set(bounds.bar ?? -1, bounds.half ?? 0)
      U.paneSide.value[i] =
        pane.blocked || light.closed.includes(o.i)
          ? 0
          : 1 + ['back', 'right', 'front', 'left'].indexOf(o.side)
    })
  }
}
