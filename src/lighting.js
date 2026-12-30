import * as T from 'three'
import { panelOpticsFor } from './photometry.mjs'

// Reference diffuse white luminance (1.0 linear scene unit = 200 cd/m²).
export const L_REF_NITS = 200
export const REFERENCE_PANEL_NITS = 355

// The default is the original picture at unity gain.
export const standardBrightness = 65
export function readLighting(saved = {}) {
  return {
    roomLights: saved.roomLights !== false,
    tvBrightness: Number.isFinite(saved.tvBrightness)
      ? T.MathUtils.clamp(Math.round(saved.tvBrightness), 0, 100)
      : standardBrightness,
  }
}

export function pictureGain(level) {
  return (level / standardBrightness) ** 2
}

export function panelLuminanceScale(spec, state) {
  const optics = panelOpticsFor(
    state?.panelClass ? { ...spec, panelClass: state.panelClass } : spec,
  )
  return {
    optics,
    sdrNits: optics.sdrNits,
    hdrNits: optics.hdrNits,
    nitsOverRef: optics.sdrNits / L_REF_NITS,
    displayScale: T.MathUtils.clamp(optics.sdrNits / REFERENCE_PANEL_NITS, 0.58, 2.45),
  }
}

// Optional starting settings for a shared view. Missing and malformed
// parameters leave the owner's layout alone, including a dark display.
export function readLightStudy(query) {
  if (query.get('view') !== 'sun') return null
  const percent = (key) => {
    const value = query.get(key)
    return /^(?:100|[1-9]?\d)$/.test(value) ? Number(value) : undefined
  }
  const lamps = query.get('lamps')
  return {
    fittings: query.get('camera') === 'lights',
    roomLights: lamps === 'on' ? true : lamps === 'off' ? false : undefined,
    tvBrightness: percent('brightness'),
    open: percent('shades'),
  }
}

const linear = Float32Array.from(
  { length: 256 },
  (_, i) => new T.Color().setRGB(i / 255, 0, 0, T.SRGBColorSpace).r,
)
export function averagePicture(rgba, result) {
  result.setRGB(0, 0, 0)
  for (let i = 0; i < rgba.length; i += 4) {
    result.r += linear[rgba[i]]
    result.g += linear[rgba[i + 1]]
    result.b += linear[rgba[i + 2]]
  }
  return result.multiplyScalar(4 / rgba.length)
}

// Estimate the colour of the light leaving the picture. Sample only its
// centre crop. Static artwork costs one read and moving footage at most
// eight tiny local reads per second. No frame is stored or sent anywhere.
export function pictureMeter() {
  const canvas = document.createElement('canvas')
  canvas.width = 16
  canvas.height = 9
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  const average = new T.Color(0, 0, 0),
    sample = new T.Color()
  let previous,
    last = -Infinity
  return (map, now) => {
    const image = map?.image
    if (!ctx || !image) return average
    const changed = image !== previous
    if (!changed && (!(map.isVideoTexture || map.isCanvasTexture) || now - last < 125))
      return average
    const w = image.videoWidth || image.width,
      h = image.videoHeight || image.height
    if (!w || !h) return average
    previous = image
    last = now
    try {
      ctx.drawImage(image, 0, h * map.offset.y, w, h * map.repeat.y, 0, 0, 16, 9)
      averagePicture(ctx.getImageData(0, 0, 16, 9).data, sample)
      average.lerp(sample, changed ? 1 : 0.58)
    } catch {
      // A decoder or canvas privacy setting can prevent pixel access.
      // The picture itself must still play without this secondary effect.
      average.setRGB(0, 0, 0)
    }
    return average
  }
}

// Bind only the diffusers inside real fittings. GLTF can share a ceramic
// material with other objects, and its compressed geometry has offset pivots.
export function lightFixtures(ceiling, sconce) {
  const spots = []
  let wall
  function emitter(mesh) {
    const material = (mesh.material = mesh.material.clone())
    const centre = new T.Box3().setFromObject(mesh, true).getCenter(new T.Vector3())
    return { material, centre }
  }
  ceiling.updateWorldMatrix(true, true)
  for (const fitting of ceiling.children) {
    if (!fitting.name.startsWith('Downlight')) continue
    fitting.traverse((mesh) => {
      if (mesh.material?.name === 'Glazed biscuit') spots.push(emitter(mesh))
    })
  }
  if (sconce) {
    sconce.updateWorldMatrix(true, true)
    sconce.traverse((mesh) => {
      if (mesh.material?.name === 'Frosted lens') wall = emitter(mesh)
    })
  }
  const origin = wall?.centre.clone() || new T.Vector3()
  // Move the area-light approximation just in front of the recessed glass.
  // The width of the source sets the spread of light over the plaster.
  if (wall) origin.x += 0.115
  return {
    spots,
    origin,
    power: new T.Vector4(origin.x, origin.y, origin.z, 0),
    switch(on) {
      const enabled = Number(on)
      for (const { material } of spots) {
        material.emissive.setRGB(8.2, 5.55, 2.94).multiplyScalar(enabled)
      }
      if (wall) wall.material.emissive.setRGB(1.62, 0.82, 0.28).multiplyScalar(enabled)
      this.power.w = wall && on ? 0.126 : 0
      return spots.length && on ? 0.26 : 0
    },
  }
}
