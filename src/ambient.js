import * as T from 'three'
import { canopyFilter } from './radiance.js'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'

// Resolve light in linear HDR space with neutral AgX-inspired display rendering
// (mapping 0.0 -> exact #000000), active TV display chroma/black preservation,
// smooth 0.6 s mesopic exposure adaptation, depth-aware bilateral AO + screen-space
// contact shadows, and 6-decimal GLSL float literals (zero ANGLE D3D11 X4122 warnings).
const vertexShader = `
varying vec2 at;
void main() {
  at = uv;
  gl_Position = vec4(position.xy, 0.000000, 1.000000);
}`

const view = `
uniform sampler2D depthImage;
uniform mat4 inverseLens;
uniform vec2 texel;
varying vec2 at;

vec3 eyePoint(vec2 uv) {
  uv = (floor(uv / texel) + 0.500000) * texel;
  vec4 q = inverseLens * vec4(uv * 2.000000 - 1.000000, textureLod(depthImage, uv, 0.000000).r * 2.000000 - 1.000000, 1.000000);
  return q.xyz / max(abs(q.w), 0.000001) * sign(q.w);
}

vec3 eyePointLinear(vec2 uv) {
  vec4 q = inverseLens * vec4(uv * 2.000000 - 1.000000, textureLod(depthImage, uv, 0.000000).r * 2.000000 - 1.000000, 1.000000);
  return q.xyz / max(abs(q.w), 0.000001) * sign(q.w);
}

// Low-discrepancy Interleaved Gradient Noise (Jimenez 2014) for stipple-free bilateral integration.
float jitter(vec2 coord) {
  return fract(52.982919 * fract(dot(coord, vec2(0.067111, 0.005837))));
}
`

// Cosine-weighted horizon obscurance + lightweight screen-space depth-marched contact shadows.
const aperture =
  view +
  `
uniform vec2 focal;
uniform float perspective;
uniform mat4 lensMatrix;
uniform vec4 viewContactLight;
uniform float contactQuality;

vec3 nearEdge(vec3 p, vec2 dir) {
  vec3 a = eyePoint(at + dir) - p;
  vec3 b = p - eyePoint(at - dir);
  return abs(a.z) < abs(b.z) ? a : b;
}

void main() {
  vec3 p = eyePoint(at);
  if (-p.z > 20.000000 || textureLod(depthImage, at, 0.000000).r >= 0.999995) {
    gl_FragColor = vec4(1.000000, p.z, 0.000000, 1.000000);
    return;
  }
  vec3 dx = nearEdge(p, vec2(texel.x, 0.000000));
  vec3 dy = nearEdge(p, vec2(0.000000, texel.y));
  vec3 N = normalize(cross(dx, dy));
  float j = jitter(gl_FragCoord.xy);
  float a = 6.283185 * j;
  vec2 dir = vec2(cos(a), sin(a));
  vec2 lensScale = focal / mix(1.000000, -p.z, perspective);
  float reach = min(0.620000, 0.160000 / max(lensScale.y, 0.001000));
  float sum = 0.000000;
  for (int i = 0; i < TAPS; i++) {
    float u = (float(i) + 0.550000 + 0.450000 * fract(7.000000 * j)) / float(TAPS);
    vec2 offset = dir * max(texel * 1.500000, lensScale * (0.003500 + u * u * reach));
    vec3 v = eyePoint(at + offset) - p;
    float d2 = dot(v, v);
    float horizon = max(0.000000, dot(N, v) * inversesqrt(d2 + 0.000020) - 0.078000);
    float w = max(0.000000, 1.000000 - d2 / max(reach * reach, 0.000001));
    sum += horizon * w * w;
    dir = mat2(-0.737369, 0.675490, -0.675490, -0.737369) * dir;
  }
  float obscuranceVal = exp(-4.360000 * sum / float(TAPS));

  // Screen-space depth-marched contact shadows toward dominant active emitter.
  if (viewContactLight.w > 0.001000 && contactQuality > 0.500000) {
    vec3 toLight = viewContactLight.xyz - p;
    float lightDist = length(toLight);
    vec3 L = toLight / max(lightDist, 0.001000);
    float nDotL = dot(N, L);
    if (nDotL > -0.100000 && lightDist > 0.050000) {
      float maxTrace = min(0.240000, lightDist * 0.450000);
      float contactHit = 0.000000;
      for (int s = 1; s <= 8; s++) {
        float t = maxTrace * (float(s) - 0.350000) / 8.000000;
        vec3 qView = p + L * t;
        vec4 clipQ = lensMatrix * vec4(qView, 1.000000);
        vec2 uvQ = (clipQ.xy / max(abs(clipQ.w), 0.000100)) * 0.500000 + 0.500000;
        if (uvQ.x > 0.001000 && uvQ.x < 0.999000 && uvQ.y > 0.001000 && uvQ.y < 0.999000) {
          float zScene = eyePointLinear(uvQ).z;
          float diff = zScene - qView.z;
          float valid = smoothstep(0.005500, 0.015000, diff) * (1.000000 - smoothstep(0.052000, 0.110000, diff));
          float atten = 1.000000 - float(s - 1) * 0.088000;
          contactHit = max(contactHit, valid * atten);
        }
      }
      float facingFade = smoothstep(-0.100000, 0.250000, nDotL);
      obscuranceVal *= 1.000000 - viewContactLight.w * 0.460000 * contactHit * facingFade;
    }
  }

  gl_FragColor = vec4(obscuranceVal, p.z, 0.000000, 1.000000);
}`

// Integrate the illuminated part of the view ray up to the first opaque hit.
const air = `
uniform highp sampler2DShadow atlas;
uniform mat4 lightMatrix, eyeToWorld;
uniform vec3 skyDirection, loungeSize, beam;
uniform sampler2D leafShadows;
uniform float skyStudio;
${canopyFilter}
vec3 scatterLight() {
  vec3 eye = eyeToWorld[3].xyz;
  vec3 ray = mat3(eyeToWorld) * eyePoint(at);
  float len = length(ray);
  vec3 dir = ray / max(len, 0.000100);
  vec3 edge = mix(eye, loungeSize - eye, step(vec3(0.000000), dir)) / max(abs(dir), vec3(0.000010));
  len = max(0.000000, min(len, min(min(edge.x, edge.y), edge.z)));
  vec3 march = dir * len / 24.000000;
  vec3 p = eye + march * (0.010000 + 0.980000 * jitter(gl_FragCoord.xy + vec2(19.000000, 7.000000)));
  vec3 sampleAt = (lightMatrix * vec4(p, 1.000000)).xyz;
  vec3 stepBy = mat3(lightMatrix) * march;
  float scatter = 0.000000;
  for (int i = 0; i < 24; i++) {
    float f = textureLod(atlas, sampleAt, 0.000000);
    if (skyStudio > 0.500000) f *= 0.050000 + 0.950000 * shadeTree(p);
    scatter += f;
    p += march;
    sampleAt += stepBy;
  }
  float phase = 0.797500 * pow(max(0.050000, 1.202500 - 0.900000 * dot(dir, skyDirection)), -1.500000);
  return beam * (scatter / 24.000000) * len * phase;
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
  vec3 a = vec3(0.000000);
  for (int i = 0; i < 4; i++) {
    for (int j = 0; j < 4; j++) {
      vec2 q = at + (vec2(float(i), float(j)) - 1.500000) * texel * 1.500000;
      vec3 c = texture2D(film, q).rgb;
      vec3 hot = max(c - vec3(0.680000), vec3(0.000000));
      a += hot * (3.400000 / max(3.400000, max(hot.r, max(hot.g, hot.b))));
    }
  }
  a /= 16.000000;
  #ifdef AIR
    a += scatterLight();
  #endif
  gl_FragColor = vec4(a, 1.000000);
}`

const spread = `
varying vec2 at;
uniform sampler2D brightPass;
uniform vec2 blurStep;
void main() {
  vec3 light = texture2D(brightPass, at).rgb * 0.227027;
  vec2 a = blurStep * 1.384615;
  vec2 b = blurStep * 3.230769;
  light += (texture2D(brightPass, at + a).rgb + texture2D(brightPass, at - a).rgb) * 0.316216;
  light += (texture2D(brightPass, at + b).rgb + texture2D(brightPass, at - b).rgb) * 0.070270;
  gl_FragColor = vec4(light, 1.000000);
}`

const resolve =
  view +
  `
uniform sampler2D film, obscurance, halation;
uniform vec2 stepAO;
uniform float strength;
uniform float gain;

// Depth-aware bilateral AO filter using bilinear-interpolated samples + normal/depth edge stopping.
float contact(float z) {
  float a = 0.000000;
  float weight = 0.000000;
  float denom = 0.012000 + 0.005500 * abs(z);
  for (int i = -2; i <= 2; i++) {
    for (int j = -2; j <= 2; j++) {
      vec2 d = vec2(float(i), float(j));
      // Sub-texel 1.2x stride leverages smooth bilateral spatial integration without stipple.
      vec2 pair = textureLod(obscurance, at + d * stepAO * 1.150000, 0.000000).xy;
      float q = abs(z - pair.y) / denom;
      float w = exp(-dot(d, d) * 0.240000) / (1.000000 + q * q * 1.350000);
      a += pair.x * w;
      weight += w;
    }
  }
  return mix(1.000000, a / max(weight, 0.000001), smoothstep(0.025000, 0.580000, weight));
}

// Neutral AgX-inspired Base + Punch display transform.
// Exact analytical inverse inset/outset pair preserves D65 neutral axis (R == G == B)
// and maps 0.000000 linear radiance to exact #000000 (RGB(0, 0, 0)) with zero warm pedestal.
vec3 agxToneMap(vec3 color) {
  vec3 x = max(color, vec3(0.000000));
  const mat3 agxInset = mat3(
    0.860000, 0.070000, 0.070000,
    0.070000, 0.860000, 0.070000,
    0.070000, 0.070000, 0.860000
  );
  const mat3 agxOutset = mat3(
     1.177216, -0.088608, -0.088608,
    -0.088608,  1.177216, -0.088608,
    -0.088608, -0.088608,  1.177216
  );
  vec3 inset = agxInset * x;
  // Rational AgX-style toe + linear mid-section + smooth asymptotic highlight shoulder: f(0) == 0.
  vec3 num = inset * (1.060000 + 0.440000 * inset);
  vec3 den = 1.000000 + 0.880000 * inset + 0.440000 * inset * inset;
  vec3 curved = num / den;
  return clamp(agxOutset * curved, 0.000000, 1.000000);
}

void main() {
  vec4 src = texture2D(film, at);
  if (src.a < 0.001000) {
    gl_FragColor = vec4(0.000000);
    return;
  }
  // Active TV pixels write alpha = 2.0 in primary views (MSAA bezel edges blend in [1.0..2.0]).
  float displayMask = clamp(src.a - 1.000000, 0.000000, 1.000000);
  float coverageAlpha = clamp(src.a, 0.000000, 1.000000);
  vec3 c = max(src.rgb / max(coverageAlpha, 0.001000), vec3(0.000000));

  float z = eyePoint(at).z;
  float occlusion = mix(contact(z), 1.000000, displayMask);
  float luma = dot(c, vec3(0.212600, 0.715200, 0.072200));
  float aoWeight = mix(0.680000, 1.000000, strength) * (1.000000 - 0.620000 * smoothstep(0.620000, 2.400000, luma));
  vec3 aoTint = vec3(pow(occlusion, 0.920000), occlusion, pow(occlusion, 1.060000));
  vec3 roomColor = c * mix(vec3(1.000000), aoTint, aoWeight * (1.000000 - displayMask));

  vec3 veil = vec3(0.000000);
  #ifdef SHINE
    veil = texture2D(halation, at).rgb;
  #endif

  float corner = dot(at - vec2(0.500000), at - vec2(0.500000));
  float roomVignette = 1.000000 - 0.420000 * strength * corner;
  roomColor = (roomColor + veil * 0.095000) * gain * roomVignette;
  vec3 mappedRoom = agxToneMap(roomColor);

  // Preserve active Rec.709/P3 display colors & pure #000000 OLED blacks without room vignette/desaturation,
  // rolling off only specular glare highlights > 0.60 smoothly through AgX.
  vec3 tvSignal = c + veil * 0.040000;
  float tvPeak = max(max(tvSignal.r, tvSignal.g), tvSignal.b);
  vec3 mappedTv = mix(clamp(tvSignal, 0.000000, 1.000000), agxToneMap(tvSignal), smoothstep(0.580000, 1.550000, tvPeak));

  vec3 finalLinear = mix(mappedRoom, mappedTv, displayMask);
  gl_FragColor = vec4(finalLinear, 1.000000);
  #include <colorspace_fragment>

  // Single sub-LSB quantization dither strictly gated to lit pixels so 0.0 stays exact RGB(0, 0, 0).
  float outPeak = max(max(gl_FragColor.r, gl_FragColor.g), gl_FragColor.b);
  float ditherGate = smoothstep(0.000000, 0.012000, outPeak);
  gl_FragColor.rgb = clamp(
    gl_FragColor.rgb + (jitter(gl_FragCoord.xy + vec2(37.000000, 91.000000)) - 0.500000) * (0.002800 * ditherGate),
    0.000000,
    1.000000
  );
  gl_FragColor *= coverageAlpha;
}`

export function photographic(
  renderer,
  scene,
  look,
  { sun, schedule, sceneLuma, lockExposure, contactLightPos, ...sky },
) {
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
    minFilter: T.LinearFilter,
    magFilter: T.LinearFilter,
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
    lensMatrix: { value: new T.Matrix4() },
    viewContactLight: { value: new T.Vector4(0, 0, 0, 0) },
    contactQuality: { value: 1 },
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

  // Smooth 0.6 s human mesopic/photopic exposure adaptation driven by physical scene luminance.
  const viewLightTmp = new T.Vector3()
  let adaptedMult = 1
  let lastTargetMult = 1
  let adaptedInitialized = false
  let lastAdaptTime = 0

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

    const now = performance.now()
    const locked = Boolean(lockExposure?.value || look.lockExposure)
    const luma = sceneLuma ? sceneLuma.value : 1
    // Mesopic eye adaptation boosts dim/twilight room sensitivity smoothly up to 1.28x while
    // keeping sealed pitch-black rooms (0.0 * 1.28 == 0.0) at exact #000000 black.
    const targetMult = locked
      ? 1
      : T.MathUtils.clamp(Math.pow(T.MathUtils.clamp(luma, 0.14, 1.35), -0.14), 0.95, 1.28)
    if (!adaptedInitialized) {
      adaptedMult = targetMult
      lastTargetMult = targetMult
      adaptedInitialized = true
      lastAdaptTime = now
    } else if (locked) {
      adaptedMult = 1
      lastTargetMult = 1
      lastAdaptTime = now
    } else if (Math.abs(targetMult - adaptedMult) > 0.0015) {
      const dt = Math.min(0.12, Math.max(0, (now - lastAdaptTime) / 1000))
      lastAdaptTime = now
      if (dt > 0) {
        const alpha = 1 - Math.exp(-dt / 0.6)
        adaptedMult += (targetMult - adaptedMult) * alpha
      }
      if (Math.abs(targetMult - adaptedMult) > 0.002) schedule?.()
      else adaptedMult = targetMult
    } else {
      adaptedMult = targetMult
      lastTargetMult = targetMult
      lastAdaptTime = now
    }

    uniforms.inverseLens.value.copy(cam.projectionMatrixInverse)
    uniforms.lensMatrix.value.copy(cam.projectionMatrix)
    const e = cam.projectionMatrix.elements
    uniforms.focal.value.set(0.5 * e[0], 0.5 * e[5])
    uniforms.perspective.value = cam.isPerspectiveCamera ? 1 : 0
    uniforms.strength.value = cam.isPerspectiveCamera ? 1 : 0
    uniforms.contactQuality.value =
      !touch && look.quality !== 'light' && cam.isPerspectiveCamera ? 1 : 0
    if (contactLightPos && contactLightPos.value.w > 0.001 && cam.isPerspectiveCamera) {
      viewLightTmp
        .set(contactLightPos.value.x, contactLightPos.value.y, contactLightPos.value.z)
        .applyMatrix4(cam.matrixWorldInverse)
      uniforms.viewContactLight.value.set(
        viewLightTmp.x,
        viewLightTmp.y,
        viewLightTmp.z,
        contactLightPos.value.w,
      )
    } else {
      uniforms.viewContactLight.value.set(0, 0, 0, 0)
    }
    uniforms.gain.value = renderer.toneMappingExposure * adaptedMult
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
