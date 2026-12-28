import * as T from 'three'
import { canopyFilter } from './radiance.js'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'

// Resolve light in linear space. Reconstruct receiver positions from the same
// depth buffer as the image so small moving objects do not need another draw.
const vertexShader = `
varying vec2 at;
void main() {
  at=uv;
  gl_Position=vec4(position.xy,0.,1.);
}`
const view = `
uniform sampler2D depthImage;
uniform mat4 inverseLens;
uniform vec2 texel;
varying vec2 at;
vec3 eyePoint(vec2 uv) {
  uv=(floor(uv/texel)+.5)*texel;
  vec4 q=inverseLens*vec4(uv*2.-1.,textureLod(depthImage,uv,0.).r*2.-1.,1.);
  return q.xyz/q.w;
}
float jitter(vec2 coord) {
  vec3 q=fract(coord.xyx*vec3(.1031,.1030,.0973));
  q+=dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
`

// Cosine-weighted obscurance, with the nearest neighbour on each axis
// determining the receiving tangent at a depth discontinuity.
const aperture =
  view +
  `
uniform vec2 focal;
uniform float perspective;
vec3 nearEdge(vec3 p,vec2 dir){
  vec3 a=eyePoint(at+dir)-p,b=p-eyePoint(at-dir);
  return abs(a.z)<abs(b.z)?a:b;
}
void main(){
  vec3 p=eyePoint(at);
  if(-p.z>20. || textureLod(depthImage,at,0.).r>=.999995) {
    gl_FragColor=vec4(1.,p.z,0.,1.);return;
  }
  vec3 dx=nearEdge(p,vec2(texel.x,0.)),dy=nearEdge(p,vec2(0.,texel.y));
  vec3 N=normalize(cross(dx,dy));
  float j=jitter(gl_FragCoord.xy);
  float a=6.283185*j;
  vec2 dir=vec2(cos(a),sin(a));
  vec2 lensScale=focal/mix(1.,-p.z,perspective);
  float reach=min(.62,.16/lensScale.y);
  float sum=0.;
  for(int i=0;i<TAPS;i++){
    float u=(float(i)+.6+.65*fract(11.*j))/float(TAPS);
    vec2 offset=dir*max(texel*1.6,lensScale*(.0035+u*u*reach));
    vec3 v=eyePoint(at+offset)-p;
    float d2=dot(v,v);
    float horizon=max(0.,dot(N,v)*inversesqrt(d2+.00002)-.078);
    float w=max(0.,1.-d2/(reach*reach));
    sum+=horizon*w*w;
    dir=mat2(-.73737,.67549,-.67549,-.73737)*dir;
  }
  gl_FragColor=vec4(exp(-4.48*sum/float(TAPS)),p.z,0.,1.);
}`

// Integrate the illuminated part of the view ray up to the first opaque hit.
// Use the same depth atlas and canopy as the primary pass. Never extend
// the scattering beyond the glazing into the panorama.
const air = `
uniform highp sampler2DShadow atlas;
uniform mat4 lightMatrix, eyeToWorld;
uniform vec3 skyDirection, loungeSize, beam;
uniform sampler2D leafShadows;
uniform float skyStudio;
${canopyFilter}
vec3 scatterLight() {
  vec3 eye=eyeToWorld[3].xyz;
  vec3 ray=mat3(eyeToWorld)*eyePoint(at);
  float len=length(ray);
  vec3 dir=ray/max(len,.0001);
  vec3 edge=mix(eye,loungeSize-eye,step(vec3(0.),dir))/max(abs(dir),vec3(.00001));
  len=max(0.,min(len,min(min(edge.x,edge.y),edge.z)));
  vec3 march=dir*len/24.;
  vec3 p=eye+march*(.01+.98*jitter(gl_FragCoord.xy+19.));
  vec3 sampleAt=(lightMatrix*vec4(p,1.)).xyz;
  vec3 stepBy=mat3(lightMatrix)*march;
  float scatter=0.;
  for(int i=0;i<24;i++){
    float f=textureLod(atlas,sampleAt,0.);
    if(skyStudio>.5) f*=.05+.95*shadeTree(p);
    scatter+=f;
    p+=march;
    sampleAt+=stepBy;
  }
  // Forward-biased scattering for low-angle sun.
  float phase=.7975*pow(1.2025-.9*dot(dir,skyDirection),-1.5);
  return beam*(scatter/24.)*len*phase;
}
`
const highlights =
  view +
  `
uniform sampler2D film;
#ifdef AIR
 ${air}
#endif
void main() {
 vec3 a=vec3(0.);
 for(int i=0;i<4;i++)for(int j=0;j<4;j++) {
   vec2 q=at+(vec2(float(i),float(j))-1.5)*texel*1.5;
   vec3 c=texture2D(film,q).rgb;
   vec3 hot=max(c-.62,vec3(0.));
   a+=hot*(3.4/max(3.4,max(hot.r,max(hot.g,hot.b))));
 }
 a/=16.;
 #ifdef AIR
  a+=scatterLight();
 #endif
 gl_FragColor=vec4(a,1.);
}`
// A separable blur on the small highlights buffer keeps a recessed bulb's
// halo smooth at any viewing angle. Bilinear taps integrate adjacent pairs.
const spread = `
varying vec2 at;
uniform sampler2D brightPass;
uniform vec2 blurStep;
void main() {
  vec3 light=texture2D(brightPass,at).rgb*.227027;
  vec2 a=blurStep*1.384615, b=blurStep*3.230769;
  light+=(texture2D(brightPass,at+a).rgb+texture2D(brightPass,at-a).rgb)*.316216;
  light+=(texture2D(brightPass,at+b).rgb+texture2D(brightPass,at-b).rgb)*.070270;
  gl_FragColor=vec4(light,1.);
}`
const resolve =
  view +
  `
uniform sampler2D film, obscurance, halation;
uniform vec2 stepAO;
uniform float strength;
uniform float gain;
float contact(float z) {
 float a=0.,weight=0.;
 for (int i=-2;i<=2;i++)for(int j=-2;j<=2;j++) {
   vec2 d=vec2(float(i),float(j));
   vec2 pair=textureLod(obscurance,at+d*stepAO,0.).xy;
   float q=abs(z-pair.y)/(.013+.006*abs(z));
   float w=exp(-dot(d,d)*.27)/(1.+q*q);
   a+=pair.x*w;
   weight+=w;
 }
 return mix(1.,a/max(weight,.000001),smoothstep(.03,.65,weight));
}
// A linear mid-section and soft shoulder keep bright sills, fabrics and
// tinted glass distinct. Gently wash the highlights towards the illuminant.
vec3 shoulder(vec3 c) {
  vec3 h=max(vec3(0.),c-.49);
  vec3 filmic=min(c,vec3(.49))+.507*(h/(.507+h));
  float lum=dot(c,vec3(.22,.69,.09));
  filmic=mix(filmic,vec3(dot(filmic,vec3(.2126,.7152,.0722))),.11+.11*smoothstep(.45,1.9,lum));
  return filmic;
}
void main() {
 vec4 src=texture2D(film,at);
 float z=eyePoint(at).z;
 if(src.a<.001) {gl_FragColor=vec4(0.);return;}
 vec3 c=src.rgb/max(src.a,.001);
 float occlusion=contact(z);
 float luma=dot(c,vec3(.22,.69,.09));
 float weight=mix(.68,1.,strength)*(1.-.62*smoothstep(.62,2.4,luma));
 c*=mix(vec3(1.),vec3(pow(occlusion,.85),occlusion,pow(occlusion,1.12)),weight);
 vec3 veil=vec3(0.);
 #ifdef SHINE
   veil=texture2D(halation,at).rgb;
 #endif
 float corner=dot(at-.5,at-.5);
 c*=gain*(1.-.59*strength*corner);
 c=shoulder(max(vec3(.0007),c+veil*.1092));
 // Modest black toe and a very fine, stationary grain at display resolution.
 c=c*(c+.015)/(c+.021);
 c+=vec3(.0023,.00155,.0013)+jitter(gl_FragCoord.xy)*.00045;
 gl_FragColor=vec4(c,1.);
 #include <colorspace_fragment>
 gl_FragColor.rgb+=(jitter(gl_FragCoord.xy+91.23)-.5)*(.004+.010*strength);
 gl_FragColor*=src.a;
}`
export function photographic(renderer, scene, look, { sun, ...sky }) {
  if (!renderer.extensions.has('EXT_color_buffer_float'))
    return (_, __, cam) => renderer.render(scene, cam)
  const gl = renderer.getContext()
  const touch = matchMedia('(pointer: coarse)').matches
  const linear = { type: T.HalfFloatType, depthBuffer: false }
  const samples = gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES)
  const n = touch
    ? 0
    : Array.from(samples)
        .filter((v) => v <= 4)
        .sort((a, b) => b - a)[0] || 0
  const film = new T.WebGLRenderTarget(1, 1, {
    type: T.HalfFloatType,
    samples: n,
    depthTexture: new T.DepthTexture(1, 1),
  })
  const ao = new T.WebGLRenderTarget(1, 1, {
    ...linear,
    format: T.RGFormat,
    minFilter: T.NearestFilter,
    magFilter: T.NearestFilter,
  })
  const bloom = new T.WebGLRenderTarget(1, 1, linear)
  const halfway = new T.WebGLRenderTarget(1, 1, linear)
  const uniforms = {
    ...sky,
    atlas: { value: null },
    lightMatrix: { value: sun.shadow.matrix },
    eyeToWorld: { value: new T.Matrix4() },
    beam: { value: new T.Color() },
    film: { value: film.texture },
    depthImage: { value: film.depthTexture },
    obscurance: { value: ao.texture },
    halation: { value: bloom.texture },
    brightPass: { value: bloom.texture },
    blurStep: { value: new T.Vector2() },
    inverseLens: { value: new T.Matrix4() },
    focal: { value: new T.Vector2() },
    perspective: { value: 0 },
    texel: { value: new T.Vector2() },
    stepAO: { value: new T.Vector2() },
    strength: { value: 1 },
    gain: { value: 1 },
  }
  const pass = (fragmentShader, defines = {}) =>
    new FullScreenQuad(
      new T.ShaderMaterial({
        uniforms,
        vertexShader,
        fragmentShader,
        defines,
        depthTest: false,
        depthWrite: false,
        toneMapped: false,
      }),
    )
  const evaluate = pass(aperture, { TAPS: touch ? 14 : 28 })
  const expose = pass(resolve, touch ? {} : { SHINE: 1 })
  const glow = pass(highlights)
  const diffuse = pass(spread)
  const daylight = pass(highlights, { AIR: 1 })
  return function render(w, h, cam) {
    const native = look.quality === 'native'
    const budget = native ? 8294400 : look.quality === 'light' ? 1100000 : touch ? 1450000 : 3550000
    const ratio = Math.min(renderer.getPixelRatio(), Math.sqrt(budget / (w * h)))
    w = Math.max(2, Math.floor(w * ratio))
    h = Math.max(2, Math.floor(h * ratio))
    look.pixels = w + ' × ' + h
    if (film.width !== w || film.height !== h) {
      film.setSize(w, h)
      const scale = touch ? 0.52 : Math.min(1, Math.sqrt((native ? 3550000 : 1450000) / (w * h)))
      ao.setSize(Math.ceil(w * scale), Math.ceil(h * scale))
      bloom.setSize(Math.ceil(w / 6), Math.ceil(h / 6))
      halfway.setSize(bloom.width, bloom.height)
      uniforms.texel.value.set(1 / w, 1 / h)
      uniforms.stepAO.value.set(1 / ao.width, 1 / ao.height)
    }
    uniforms.inverseLens.value.copy(cam.projectionMatrixInverse)
    const e = cam.projectionMatrix.elements
    uniforms.focal.value.set(0.5 * e[0], 0.5 * e[5])
    uniforms.perspective.value = cam.isPerspectiveCamera ? 1 : 0
    uniforms.strength.value = cam.isPerspectiveCamera ? 1 : 0
    uniforms.gain.value = renderer.toneMappingExposure
    const prior = renderer.getRenderTarget()
    renderer.setRenderTarget(film)
    renderer.render(scene, cam)
    renderer.setRenderTarget(ao)
    evaluate.render(renderer)
    if (!touch) {
      renderer.setRenderTarget(bloom)
      const atlas = sun.shadow.map?.depthTexture
      if (
        cam.isPerspectiveCamera &&
        sun.intensity > 0 &&
        atlas?.compareFunction != null &&
        look.quality !== 'light'
      ) {
        uniforms.eyeToWorld.value.copy(cam.matrixWorld)
        uniforms.atlas.value = atlas
        uniforms.beam.value.copy(sun.color).multiplyScalar(0.0058 * sun.intensity)
        daylight.render(renderer)
      } else glow.render(renderer)
      renderer.setRenderTarget(halfway)
      uniforms.brightPass.value = bloom.texture
      uniforms.blurStep.value.set(1 / bloom.width, 0)
      diffuse.render(renderer)
      renderer.setRenderTarget(bloom)
      uniforms.brightPass.value = halfway.texture
      uniforms.blurStep.value.set(0, 1 / bloom.height)
      diffuse.render(renderer)
    }
    renderer.setRenderTarget(prior)
    expose.render(renderer)
  }
}
