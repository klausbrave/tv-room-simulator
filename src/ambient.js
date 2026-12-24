import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'

export function photographic(renderer, scene, camera) {
  const composer = new EffectComposer(renderer)
  const ratio = Math.min(1.45, renderer.getPixelRatio())
  composer.setPixelRatio(ratio)
  const pass = new GTAOPass(scene, camera)
  pass.updateGtaoMaterial({
    radius: 0.34,
    distanceExponent: 1.7,
    thickness: 0.13,
    distanceFallOff: 0.93,
    samples: 16,
    scale: 1.45,
  })
  pass.updatePdMaterial({ radius: 6, rings: 2, samples: 12, lumaPhi: 10, depthPhi: 6, normalPhi: 4 })
  pass.blendIntensity = 0.91
  composer.addPass(new RenderPass(scene, camera))
  composer.addPass(pass)
  composer.addPass(new OutputPass())
  let dims
  return (w, h) => {
    if (dims !== w + 'x' + h) {
      composer.setSize(w, h)
      dims = w + 'x' + h
    }
    composer.render()
  }
}
