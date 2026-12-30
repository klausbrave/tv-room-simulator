import * as T from 'three'

// Derive a plane from the broad face rather than assuming an axis-aligned
// mirror. The frame is a separate mesh and the glass leans back in its feet.
function silveredFace(mesh, group, forward) {
  const {
    index,
    attributes: { position },
  } = mesh.geometry
  const pt = (i) => new T.Vector3().fromBufferAttribute(position, index ? index.getX(i) : i)
  const face = forward.transformDirection(group.matrixWorld)
  const basis = face.transformDirection(mesh.matrixWorld.clone().invert())
  let area = 0,
    normal,
    point
  for (let i = 0; i < (index?.count || position.count); i += 3) {
    const a = pt(i)
    const n = pt(i + 1)
      .sub(a)
      .cross(pt(i + 2).sub(a))
    if (n.dot(basis) > area) {
      area = n.dot(basis)
      normal = n.normalize()
      point = a
    }
  }
  if (!normal) return
  const box = new T.Box3().setFromBufferAttribute(position)
  const centre = box.getCenter(new T.Vector3())
  centre.addScaledVector(normal, point.sub(centre).dot(normal))
  return { normal, centre }
}

// Both displays sample the room reflected in their own plane. Only use
// this projection at its original eye point (perspective or 3D orthographic
// virtual eye), never recursively inside another mirror pass.
function polished(glass, target, projector, tint, eye, orthoFlag, television, picture) {
  const m = glass.material,
    prior = m.onBeforeCompile,
    base = m.customProgramCacheKey()
  m.customProgramCacheKey = () => base + '-room-reflection-2'
  m.onBeforeCompile = function (shader, renderer) {
    prior.call(this, shader, renderer)
    Object.assign(shader.uniforms, {
      returnedImage: { value: target.texture },
      returnedProjection: { value: projector },
      returnedGain: tint,
      returnedEye: { value: eye },
      returnedOrtho: orthoFlag,
      picture,
    })
    shader.vertexShader =
      'varying vec4 returnUv;\n' +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        `#include <project_vertex>
      returnUv = modelMatrix * vec4(transformed, 1.000000);`,
      )
    shader.fragmentShader =
      `
      varying vec4 returnUv;
      uniform mat4 returnedProjection;
      uniform sampler2D returnedImage;
      uniform float returnedGain;
      uniform vec3 returnedEye;
      uniform float returnedOrtho;
      uniform bool picture;
    ` +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      bool primaryCamera = (returnedOrtho > 0.500000 && isOrthographic)
        || (returnedOrtho < 0.500000 && !isOrthographic && distance(cameraPosition, returnedEye) < 0.000500);
      if (returnedGain > 0.500000 && primaryCamera) {
        vec4 v = returnedProjection * returnUv;
        vec2 q = v.xy / max(v.w, 0.001000) * 0.500000 + 0.500000;
        ${
          television
            ? `
          vec3 viewDir = isOrthographic
            ? normalize(vec3(viewMatrix[0].z, viewMatrix[1].z, viewMatrix[2].z))
            : normalize(returnedEye - returnUv.xyz);
          float cosAng = clamp(dot(viewDir, coating.xyz), 0.000000, 1.000000);
          // Energy-conserving Schlick Fresnel without artificial 1.38 HDR clamping.
          float fresnel = panelActiveR0 + (1.000000 - panelActiveR0) * pow(1.000000 - cosAng, 5.000000);
          float level = 0.550000 + 4.750000 * panelActiveHaze;
          vec3 actual = max(textureLod(returnedImage, q, level).rgb, vec3(0.000000));
          // Soft compression only on extreme (> 16x white) specular pinpoints to prevent mip aliasing.
          vec3 hdrRefl = actual / (1.000000 + 0.035000 * max(max(actual.r, actual.g), actual.b));
          float specRetention = mix(1.000000, 0.300000, panelActiveHaze);
          outgoingLight += hdrRefl * fresnel * specRetention;
        `
            : `
          float cosAng = abs(dot(normal, isOrthographic ? vec3(0.000000, 0.000000, 1.000000) : normalize(vViewPosition)));
          float fresnel = 0.042000 + 0.958000 * pow(1.000000 - clamp(cosAng, 0.000000, 1.000000), 5.000000);
          vec3 actual = max(textureLod(returnedImage, q, 1.650000).rgb, vec3(0.000000));
          vec3 hdrRefl = actual / (1.000000 + 0.040000 * max(max(actual.r, actual.g), actual.b));
          outgoingLight += hdrRefl * fresnel * 1.150000;
        `
        }
      }
      #include <opaque_fragment>
      ${
        television
          ? `
      // Tag primary-view active TV pixels in RGBA16F film alpha (2.0) so post-processing preserves display chroma & black floor.
      if (primaryCamera) gl_FragColor.a = 2.000000;
      `
          : ''
      }`,
      )
    if (television)
      shader.fragmentShader = shader.fragmentShader.replace(
        '// PANEL_EMISSION_START',
        'if (!picture) outgoingLight = vec3(0.000000);\n// PANEL_EMISSION_START',
      )
  }
}

export function lookingGlass(context) {
  const { objects, sets } = context
  const picture = { value: true }
  const list = [
    [objects.mirror, 'Mirror silver', 288, 1056],
    [objects.desk, 'Smoked monitor glass', 384, 216],
    [sets.wall, 'OLED landscape', 768, 432],
    [sets.pedestal, 'OLED landscape', 768, 432],
  ]
  const planes = list
    .map(([group, name, width, height]) =>
      projectPlane(context, group, name, width, height, picture),
    )
    .filter(Boolean)
  return (camera, dirty, on = true, lightweight = false) => {
    dirty ||= picture.value !== on
    picture.value = on
    for (const plane of planes) plane(camera, dirty, lightweight)
  }
}

function projectPlane({ scene, renderer, schedule, sun }, group, name, width, height, picture) {
  if (!group) return
  const mirror = name === 'Mirror silver',
    tv = name === 'OLED landscape'
  group.updateWorldMatrix(true, true)
  let glass
  group.traverse((o) => {
    if (o.material?.name === name) glass = o
  })
  if (!glass) return
  const face = silveredFace(
    glass,
    group,
    mirror || tv ? new T.Vector3(0, 0, 1) : new T.Vector3(-1, 0, 0),
  )
  if (!face) return
  const eye = new T.Vector3()
  const orthoFlag = { value: 0 }
  const projector = new T.Matrix4(),
    frustum = new T.Frustum()
  const target = new T.WebGLRenderTarget(width, height, {
    type: renderer.extensions.has('EXT_color_buffer_float') ? T.HalfFloatType : T.UnsignedByteType,
    minFilter: T.LinearMipmapLinearFilter,
    generateMipmaps: true,
  })
  const tint = { value: 0 }
  if (!mirror) polished(glass, target, projector, tint, eye, orthoFlag, tv, picture)
  else
    glass.material = new T.ShaderMaterial({
      name: 'Silvered float glass',
      uniforms: {
        mirrorMap: { value: target.texture },
        mirrorProjection: { value: projector },
        power: tint,
      },
      vertexShader: `
      uniform mat4 mirrorProjection;
      varying vec4 uvMirror;
      varying float fresnel;
      void main(){
        vec4 view = modelViewMatrix * vec4(position, 1.000000);
        gl_Position = projectionMatrix * view;
        uvMirror = mirrorProjection * modelMatrix * vec4(position, 1.000000);
        fresnel = 1.000000 - abs(dot(normalize(normalMatrix * normal), normalize(view.xyz)));
      }`,
      fragmentShader: `
      uniform sampler2D mirrorMap;
      uniform float power;
      varying vec4 uvMirror;
      varying float fresnel;
      void main(){
        vec2 st = uvMirror.xy / max(0.001000, uvMirror.w) * 0.500000 + 0.500000;
        vec2 d = min(st, 1.000000 - st);
        // Slight blue-green double image of the front surface at an angle.
        vec3 back = texture2D(mirrorMap, st).rgb;
        vec3 front = texture2D(mirrorMap, st + vec2(0.009000, 0.001400) * fresnel).rgb;
        vec3 c = mix(back * vec3(0.858000, 0.907000, 0.883000), front, 0.040000 + 0.480000 * pow(fresnel, 5.000000));
        float edge = smoothstep(0.000000, 0.007000, min(d.x, 3.650000 * d.y));
        gl_FragColor = vec4(mix(vec3(0.012000, 0.015000, 0.015000) * power, c * edge, power), 1.000000);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    })
  const camera = new T.PerspectiveCamera()
  const normal = new T.Vector3(),
    origin = new T.Vector3(),
    right = new T.Vector3(),
    up = new T.Vector3()
  const ray = new T.Vector3(),
    viewDir = new T.Vector3(),
    point = new T.Vector3()
  const axis = new T.Matrix4(),
    last = new T.Matrix4()
  let stale = true
  return function reflect(cam, dirty, lightweight) {
    stale ||= dirty
    if (cam.isPerspectiveCamera) {
      eye.copy(cam.position)
      orthoFlag.value = 0
    } else {
      orthoFlag.value = 1
    }
    if (!mirror && lightweight) {
      tint.value = 0
      return
    }
    if (!cam.isPerspectiveCamera) {
      cam.getWorldDirection(viewDir)
      // Skip strictly vertical 2D plan views while enabling 3D room oblique orthographic reflections.
      if (Math.abs(viewDir.y) > 0.96) {
        tint.value = 0
        return
      }
    }
    if (!group.visible) return
    group.updateWorldMatrix(true, true)
    axis.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)
    if (!frustum.setFromProjectionMatrix(axis).intersectsObject(glass)) return
    if (sun.castShadow && !sun.shadow.map && renderer.shadowMap.enabled) {
      stale = true
      schedule()
      return
    }
    if (!stale && last.equals(axis) && tint.value) return
    normal.copy(face.normal).applyNormalMatrix(new T.Matrix3().getNormalMatrix(glass.matrixWorld))
    origin.copy(face.centre).applyMatrix4(glass.matrixWorld)
    if (cam.isPerspectiveCamera) {
      ray.copy(cam.position).sub(origin)
      orthoFlag.value = 0
    } else {
      // Use a far virtual eye along the 3D orthographic view direction for accurate parallel-ray reflections.
      cam.getWorldDirection(ray).multiplyScalar(-180)
      orthoFlag.value = 1
    }
    const distance = ray.dot(normal)
    if (distance < 0.006) {
      tint.value = 0
      return
    }
    last.copy(axis)
    stale = false
    tint.value = 1
    if (cam.isPerspectiveCamera) eye.copy(cam.position)
    else eye.copy(origin).add(ray)
    camera.position.copy(origin).add(ray.reflect(normal))
    normal.negate()
    right.set(0, 1, 0).cross(normal).normalize()
    up.crossVectors(normal, right)
    axis.makeBasis(right, up, normal)
    camera.quaternion.setFromRotationMatrix(axis)
    camera.updateMatrixWorld()
    let l = Infinity,
      r = -Infinity,
      b = Infinity,
      t = -Infinity
    const pos = glass.geometry.attributes.position
    for (let i = 0; i < pos.count; i++) {
      point
        .fromBufferAttribute(pos, i)
        .applyMatrix4(glass.matrixWorld)
        .applyMatrix4(camera.matrixWorldInverse)
      l = Math.min(l, point.x)
      r = Math.max(r, point.x)
      b = Math.min(b, point.y)
      t = Math.max(t, point.y)
    }
    // An off-centre frustum with the silvered surface as its near plane
    // uses every texel and clips all geometry behind the mirror.
    camera.near = distance
    camera.far = distance + 36
    camera.projectionMatrix.makePerspective(l, r, t, b, camera.near, camera.far)
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
    projector.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    const prior = renderer.getRenderTarget()
    const auto = renderer.shadowMap.autoUpdate
    glass.visible = false
    try {
      renderer.shadowMap.autoUpdate = false
      renderer.setRenderTarget(target)
      renderer.render(scene, camera)
    } finally {
      renderer.setRenderTarget(prior)
      renderer.shadowMap.autoUpdate = auto
      glass.visible = true
    }
  }
}
