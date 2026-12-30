import * as T from 'three'
import { bindDisplays } from './display.js'
import { pictureGain, standardBrightness } from './lighting.js'
import { screenFrame } from './study.mjs'

// Both example pictures ship with the player. Crop just one frame from
// the offline Earth contact sheet, so the whole sheet never goes to the GPU.
const width = 640,
  height = 360
async function still(kind) {
  const image = new Image()
  const dark = kind === 'dark'
  image.src = import.meta.env.BASE_URL + (dark ? 'earth.webp' : 'mitre-peak.jpg')
  await image.decode()
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const w = image.width / (dark ? 10 : 1)
  const h = (w * height) / width
  canvas
    .getContext('2d')
    .drawImage(image, 0, dark ? 0 : (image.height - h) / 2, w, h, 0, 0, width, height)
  const texture = new T.CanvasTexture(canvas)
  texture.colorSpace = T.SRGBColorSpace
  return texture
}

// Reuse the room renderer and its actual display shader. Frame the screen
// straight on for readability. The reflection rays still start at the
// selected viewer's eye and intersect the TV in its own wall/stand pose.
function makeScreen(renderer, dims, outdoors) {
  const scene = new T.Scene()
  const target = new T.WebGLRenderTarget(width, height, {
    colorSpace: T.SRGBColorSpace,
    depthBuffer: false,
  })
  // Readback starts on the bottom row, ImageData starts on the top.
  const camera = new T.OrthographicCamera(-0.5, 0.5, -9 / 32, 9 / 32, 0.01, 2)
  const material = new T.MeshBasicMaterial({
    name: 'OLED landscape',
    toneMapped: false,
    side: T.DoubleSide,
  })
  const mesh = new T.Mesh(new T.PlaneGeometry(1, 1), material)
  scene.add(mesh)
  const update = bindDisplays(scene, dims, outdoors)
  const pixels = new Uint8Array(width * height * 4)
  const image = new ImageData(new Uint8ClampedArray(pixels.buffer), width, height)
  return (canvas, result, viewer, texture) => {
    const { panel, state, light } = result
    const { origin, normal, right, up } = screenFrame(state)
    const forward = new T.Vector3(...normal)
    mesh.position.fromArray(origin)
    mesh.quaternion.setFromRotationMatrix(
      new T.Matrix4().makeBasis(new T.Vector3(...right), new T.Vector3(...up), forward),
    )
    mesh.scale.set(panel.active, (panel.active * 9) / 16, 1)
    material.map = texture
    material.color.setScalar(pictureGain(state.tvBrightness ?? standardBrightness))
    camera.quaternion.copy(mesh.quaternion)
    camera.position.copy(mesh.position).add(forward)
    camera.zoom = 1 / panel.active
    camera.updateProjectionMatrix()
    update({ ...state, panelClass: panel.panelClass, abSplit: 0 }, panel, {
      light,
      eye: [viewer.m.eye[0], viewer.eye, viewer.m.eye[1]],
    })
    const previous = renderer.getRenderTarget()
    try {
      renderer.setRenderTarget(target)
      renderer.render(scene, camera)
      renderer.readRenderTargetPixels(target, 0, 0, width, height, pixels)
      canvas.getContext('2d').putImageData(image, 0, 0)
    } finally {
      renderer.setRenderTarget(previous)
    }
  }
}

export function picturePreview(renderer, dims, dialog, outdoors) {
  const textures = new Map()
  let paint,
    request = 0,
    sequence = 0
  const $ = (id) => dialog.querySelector('#' + id)
  // Changes to the sliders can arrive several times per animation frame.
  // Keep the last request, including while the image is decoding.
  return (results, seat) => {
    const id = ++sequence
    cancelAnimationFrame(request)
    request = requestAnimationFrame(async () => {
      if (!dialog.open) return
      const kind = $('tvSample').value
      if (!textures.has(kind)) textures.set(kind, still(kind))
      const texture = await textures.get(kind).catch(() => null)
      if (id !== sequence || !dialog.open) return
      if (!texture) textures.delete(kind)
      for (const key of ['A', 'B']) {
        const result = results[key]
        const viewer = result.analysis.rows[seat]
        const canvas = $('tvImage' + key)
        const note = $('tvImageNote' + key)
        const issue = !viewer
          ? 'No viewer at this seat'
          : viewer.m.behind
            ? 'Behind the TV'
            : !texture
              ? 'Sample unavailable'
              : ''
        note.hidden = !issue
        note.textContent = issue
        canvas.hidden = !!issue
        if (!issue) {
          paint ??= makeScreen(renderer, dims, outdoors)
          paint(canvas, result, viewer, texture)
        }
      }
    })
  }
}
