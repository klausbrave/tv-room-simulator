import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import {
  averagePicture,
  lightFixtures,
  pictureGain,
  readLighting,
  standardBrightness,
} from '../src/lighting.js'

test('Legacy layouts retain their original lights and picture. Saved zeros survive import.', () => {
  assert.deepEqual(readLighting(), { roomLights: true, tvBrightness: standardBrightness })
  assert.equal(pictureGain(standardBrightness), 1)
  const saved = { roomLights: false, tvBrightness: 0 }
  assert.deepEqual(readLighting(JSON.parse(JSON.stringify(saved))), saved)
  assert.equal(readLighting({ tvBrightness: -30 }).tvBrightness, 0)
  assert.equal(readLighting({ tvBrightness: 121 }).tvBrightness, 100)
  assert.equal(readLighting({ tvBrightness: Infinity }).tvBrightness, standardBrightness)
  assert.equal(readLighting({ tvBrightness: '100' }).tvBrightness, standardBrightness)
  assert.equal(readLighting({ roomLights: 'false' }).roomLights, true)
})

test('TV brightness is monotonic. The screen illuminant averages linear RGB.', () => {
  assert.equal(pictureGain(0), 0)
  for (let i = 1; i <= 100; i++) assert.ok(pictureGain(i) > pictureGain(i - 1))
  const mean = averagePicture([255, 128, 0, 255, 0, 128, 0, 255], new T.Color())
  assert.equal(mean.r, 0.5)
  assert.ok(Math.abs(mean.g - 0.21586) < 0.00001)
  assert.equal(mean.b, 0)
  assert.equal(averagePicture([0, 0, 0, 255], mean).getHex(), 0)
})

test('The six imported ceiling lenses illuminate where their geometry is, leaving the bezels unlit', async () => {
  const bytes = await readFile(new URL('../public/ceiling.glb', import.meta.url))
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const { scene } = await loader.parseAsync(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
    '',
  )
  const lights = lightFixtures(scene)
  assert.equal(lights.spots.length, 6)
  assert.equal(new Set(lights.spots.map(({ centre }) => centre.toArray().join())).size, 6)
  assert.ok(lights.switch(true) > 0)
  assert.equal(lights.power.w, 0)
  for (const { material, centre } of lights.spots) {
    assert.ok(
      material.emissive.r > material.emissive.g && material.emissive.g > material.emissive.b,
    )
    assert.ok(centre.y > 2.7 && centre.y < 2.72)
    assert.ok(centre.x > 1 && centre.x < 4 && centre.z > 1 && centre.z < 4)
  }
  scene.traverse((o) => {
    if (o.material && o.material.name !== 'Glazed biscuit')
      assert.equal(o.material.emissive.getHex(), 0)
  })
  assert.equal(lights.switch(false), 0)
  for (const { material } of lights.spots) assert.equal(material.emissive.getHex(), 0)
})

test('The wall light and custom ceiling have separate diffusers and switch together', () => {
  const ceiling = new T.Group(),
    sconce = new T.Group(),
    lamp = new T.Group()
  const shared = new T.MeshStandardMaterial({ name: 'Glazed biscuit' })
  const shape = new T.BoxGeometry(0.04, 0.004, 0.04)
  const down = new T.Mesh(shape, shared)
  lamp.name = 'Downlight'
  lamp.position.set(1, 2.4, 3)
  lamp.add(down)
  ceiling.add(lamp, new T.Mesh(shape, shared))
  const glass = new T.Mesh(shape, new T.MeshStandardMaterial({ name: 'Frosted lens' }))
  sconce.position.set(0, 1.57, 2.3)
  sconce.add(glass)
  const lights = lightFixtures(ceiling, sconce)
  assert.equal(lights.spots.length, 1)
  assert.deepEqual(lights.spots[0].centre.toArray(), [1, 2.4, 3])
  assert.ok(lights.switch(true) > 0)
  assert.ok(glass.material.emissive.r > 0 && down.material.emissive.r > 0)
  assert.equal(shared.emissive.getHex(), 0)
  assert.ok(lights.power.w > 0)
  assert.equal(lights.power.y, 1.57)
  assert.equal(lights.power.z, 2.3)
  assert.equal(lights.switch(false), 0)
  assert.equal(glass.material.emissive.getHex(), 0)
  assert.equal(lights.power.w, 0)
  assert.equal(down.material.emissive.getHex(), 0)
  assert.equal(lightFixtures(new T.Group()).switch(true), 0)
})
