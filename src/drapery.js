import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { clamp } from './study.mjs'
import { glassBounds } from './window-light.js'

const { sin, cos, PI, min, exp } = Math

// The lining diffuses light incident on the outside of a curtain. Calculate
// it in the frame of the actual glass to keep the sill, mullion and wall dark
// even when a gathered panel moves independently in the photo layout.
// Solar rays and glare still use the opaque coverage mask.
export function linenFor(mount, opening) {
  const pane = glassBounds(opening)
  mount.updateWorldMatrix(true, false)
  const toWall = mount.matrixWorld.clone().invert()
  const material = new T.MeshStandardMaterial({
    name: 'Pleated curtain linen',
    color: '#eee4d4',
    side: T.DoubleSide,
    roughness: 0.93,
  })
  material.customProgramCacheKey = () => 'gathered-linen'
  material.onBeforeCompile = (shader) => {
    shader.uniforms.toRail = { value: toWall }
    shader.uniforms.paneBounds = {
      value: new T.Vector4(pane.near, pane.bottom, pane.far, pane.top),
    }
    shader.uniforms.mullion = { value: new T.Vector2(pane.bar, pane.half) }
    const common = 'uniform mat4 toRail; varying vec4 drape; varying vec3 panelP;\n'
    shader.vertexShader =
      common +
      'attribute vec4 fold;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\ndrape=fold; panelP=(toRail*modelMatrix*vec4(position,1.)).xyz;',
      )
    shader.fragmentShader =
      common +
      'uniform vec4 paneBounds;uniform vec2 mullion;\n' +
      shader.fragmentShader.replace('#include <opaque_fragment>', DYE)
  }
  return material
}

const DYE = `
  float crest=drape.x;
  float overlap=drape.y;
  // The edge and bottom hems are doubled over. Attenuate the individual
  // stitches in wide views while keeping the deeper tone at the fold.
  vec2 needle=abs(drape.zw-vec2(.026,.069));
  float hemDistance=min(needle.x,needle.y);
  float seamLine=1.-smoothstep(.0006,.0009+fwidth(hemDistance),hemDistance);
  float stitch=cos(1350.*(needle.x<needle.y?drape.w:drape.z));
  float lining=min(smoothstep(.023,.028,drape.z),smoothstep(.067,.072,drape.w));
  float taper=smoothstep(.015,.32,panelP.y);
  vec3 threadColor=diffuseColor.rgb;
  // Tightly stacked pleats shade one another. Suppress the unoccluded
  // direct response of a single two-sided sheet at grazing incidence.
  vec3 keyLight=reflectedLight.directDiffuse+reflectedLight.directSpecular;
  outgoingLight-=keyLight*mix(.97,.68,overlap);
  outgoingLight*=mix(.55,1.05,crest)*mix(.76,1.,taper);
  vec2 yarnStep=fwidth(drape.zw);
  vec2 res=1.-smoothstep(vec2(.0008),vec2(.0039),yarnStep);
  vec2 linen=sin(3550.*drape.zw+.6*cos(389.*drape.wz));
  float slub=sin(535.*drape.z+.34*cos(9.*drape.w))+sin(841.*drape.z+cos(15.*drape.w));
  float knit=dot(linen,res)*.124+.034*slub*(1.-smoothstep(.004,.012,yarnStep.x));
  #ifdef OPENINGS
    vec2 edge=min(panelP.xy-paneBounds.xy,paneBounds.zw-panelP.xy);
    float curtainDepth=max(.03,panelP.z);
    float spill=smoothstep(-.24-curtainDepth,.1+curtainDepth,min(edge.x,edge.y));
    float frame=smoothstep(-curtainDepth,.08+curtainDepth,abs(panelP.x-mullion.x)-mullion.y);
    float cloud=(.65+.35*frame)*spill*(.26+.74*crest)*mix(.36,1.,overlap);
    vec3 lightThrough=skyRoom*vec3(.326,.314,.279)*cloud;
    #if NUM_DIR_LIGHTS>0
      vec3 beam=mat3(toRail)*inverseTransformDirection(directionalLights[0].direction,viewMatrix);
      vec2 glassPoint=panelP.xy+beam.xy*curtainDepth/max(.02,-beam.z);
      vec2 lit=min(glassPoint-paneBounds.xy,paneBounds.zw-glassPoint);
      float border=min(min(lit.x,lit.y),abs(glassPoint.x-mullion.x)-mullion.y);
      float sunOnCloth=smoothstep(-.019,.019,border)*max(0.,-beam.z);
      float clothPass=(.25+.75*overlap)*mix(.34,.98,crest);
      if(skyStudio>.5 && abs(skyDirection.x)>.00001) sunOnCloth*=.47+.53*shadeTree(lightPosition);
      lightThrough+=directionalLights[0].color*sunOnCloth*clothPass*.091;
    #endif
    outgoingLight+=lightThrough*threadColor*mix(.58,1.,lining);
  #endif
  float rim=pow(1.-clamp(abs(dot(normal,normalize(vViewPosition))),0.,1.),2.);
  outgoingLight*= (1.+.09*rim+knit)*(.928+.072*lining)*(1.-seamLine*(.13+.085*stitch));
  #include <opaque_fragment>
`

// Each panel is one continuous sheet. Keep the slider's leading edge on
// the measured opening while folds form between the fixed side and the hand.
// A parked curtain belongs to the original movable furniture layout.
export function drape(parent, fabric, span, height, sign, parked = false, sill = 0) {
  const folds = clamp(Math.round(span / 0.177), 5, 19),
    samples = parked ? 18 : 14,
    columns = folds * samples
  // Extra rows for the finger pleats under the tape and the folded hem.
  const rows = [
    0,
    0.003,
    0.008,
    0.015,
    0.022,
    0.032,
    ...Array.from({ length: 37 }, (_, i) => 0.04 + (i * 0.92) / 36),
    0.964,
    0.968,
    0.971,
    0.976,
    0.98,
    0.986,
    0.99,
    0.995,
    1,
  ]
  const geo = new T.PlaneGeometry(1, 1, columns, rows.length - 1)
  const { position, uv } = geo.attributes
  const fold = new T.BufferAttribute(new Float32Array(4 * uv.count), 4)
  const weave = uv.clone()
  geo.setAttribute('uv1', weave)
  geo.setAttribute('fold', fold)
  const mesh = new T.Mesh(geo, fabric)
  mesh.receiveShadow = true
  parent.add(mesh)
  const runner = new T.InstancedMesh(
    new RoundedBoxGeometry(0.012, 1, 0.013, 2, 0.003),
    new T.MeshStandardMaterial({ name: 'Rail carriers', color: '#dcd4c5', roughness: 0.47 }),
    folds,
  )
  const matrix = new T.Matrix4()
  parent.add(runner)
  return (from, to, gathered, pair = false) => {
    const width = to - from
    mesh.visible = runner.visible = width > 0.003
    if (!mesh.visible) return
    const bolt = span * (pair ? 1.17 : 2.08)
    const depth = min((width / folds) * 1.21, 0.033 + 0.012 * gathered)
    const phase = sign > 0 ? 1.58 : 4.04
    for (let j = 0; j < rows.length; j++) {
      const v = rows[rows.length - 1 - j],
        drop = 1 - v
      const gather = exp(-drop * 39)
      const foot = exp(-v * 10),
        pool = exp(-v * height * 21)
      const sway = sin(PI * drop)
      const face = parked ? 0 : sill ? 0.089 : 0.12
      for (let i = 0; i <= columns; i++) {
        const index = j * (columns + 1) + i
        const u = i / columns,
          side = 2 * u - 1
        const slack = sin(PI * u)
        const flutter = sin(15 * u + 3.2 * drop + phase)
        const loosen = sin(10.5 * u + 1.62 * drop + phase)
        const fall = drop * (0.52 + gathered * 0.48)
        // Adjacent folds open at different heights. Pinch the cloth along
        // the tape, letting it relax and gather just above the carpet.
        const phaseAngle =
          2 * PI * folds * u +
          slack *
            (0.61 * flutter +
              0.39 * cos(21 * u + phase) +
              fall * (2.46 * loosen + 1.04 * cos(19 * u + 7 * v + phase)) +
              sway * (0.72 * sin(12 * drop + 4 * u + phase)))
        const angle = phaseAngle - 0.19 * sin(2 * phaseAngle) + 0.16 * cos(phaseAngle + phase)
        const crest = cos(angle)
        const pinch = gather * 0.38 * sin(3 * angle - 0.6 * sign)
        const crease = crest + pinch
        const header = exp(-((drop - 0.034 - 0.003 * flutter) ** 2) * 17000)
        const fullness = 1 + 0.19 * flutter + 0.22 * loosen + 0.1 * cos(7 * drop + 18 * u + phase)
        const bulge = 0.43 * sin(20 * u + phase) + 0.57 * cos(14 * u + 5 * v + phase)
        const gatherZ = 0.012 * gather * cos(3 * angle + 0.8) - gather * (parked ? 0.044 : 0.011)
        const puff = crease * depth * fullness * (1 - 0.53 * gather - 0.19 * header - 0.36 * foot)
        const tension =
          (0.0024 * sin(66 * u + 43 * drop + phase) + 0.0018 * cos(51 * u - 42 * drop + phase)) *
          (0.34 + exp(-drop * 9) + 0.97 * foot)
        const foldZ =
          tension + puff + 0.014 * bulge + 0.009 * sway * sin(6 * drop + phase) + gatherZ
        let z =
          face +
          foldZ +
          foot * (0.001 + 0.014 * flutter) +
          pool * (0.017 + 0.032 * (0.5 + 0.5 * bulge))
        let x = from + width * u
        if (parked) {
          // Keep the imported floor-centred pivot. The top of each panel
          // fits on its existing track, the hem spreads over the carpet.
          const flare = 0.137 + 0.024 * drop + 0.067 * drop ** 6
          const tuck = sign > 0 ? 0.026 : -0.066
          x =
            side * flare +
            tuck * (1 - drop ** 2) +
            sign * 0.032 * sway * sin(6 * drop + phase) +
            0.021 * pool * sin(11 * u + phase)
        }
        x +=
          slack *
          min(0.072 * width, 0.041) *
          (flutter * 0.31 + sway * sin(4 * u + 5 * v + phase) + gather * 0.13 * sin(angle))
        const edge = sign > 0 ? 1 - u : u
        x += (width / folds) * 0.076 * sin(2 * phaseAngle) * slack
        x += 0.009 * slack * foot * sin(13 * u + phase)
        if (!parked) {
          x = clamp(x, from, to)
          // Keep touching halves on a common line of closure. Tuck window
          // curtains towards the glass behind the chairs near the sill.
          const turn = sill ? T.MathUtils.smoothstep(0.265 - width * (1 - edge), 0, 0.122) : 0
          const tucked = sill
            ? Math.max(turn, T.MathUtils.smoothstep(1.69 - height * v, 0, 0.8))
            : 0
          z = z * (1 - tucked) + tucked * (0.034 - 0.018 * turn + 0.16 * foldZ)
          if (pair)
            z = T.MathUtils.lerp(0.108 - 0.074 * tucked, z, T.MathUtils.smoothstep(edge, 0, 0.048))
        }
        const hemLift = pool * (0.003 + 0.002 * flutter + 0.0015 * crest) + 0.003 * foot
        const y = 0.001 + v * (height - 0.005) + hemLift - 0.005 * gather * (1 - crest)
        position.setXYZ(index, x, y, parked ? clamp(z, -0.093, 0.093) : z)
        const dense = clamp(
          1 - 0.63 * gathered + 0.11 * loosen + 0.09 * flutter - 0.24 * gather,
          0,
          1,
        )
        fold.setXYZW(
          index,
          clamp(0.55 + 0.4 * crease + 0.1 * bulge + 0.06 * flutter, 0, 1),
          dense,
          min(u, 1 - u) * bolt,
          min(v, 1 - v) * height,
        )
        weave.setXY(index, (u * bolt) / 0.52, (v * height) / 0.52)
      }
    }
    for (let i = 0; i < folds; i++) {
      const ix = i * samples + samples / 2
      const x = position.getX(ix),
        z = position.getZ(ix)
      const fixed = parked ? (sign > 0 ? -0.065 : -0.106) : 0.1
      const y = position.getY(ix)
      const head = parked ? 2.059 : height + 0.022
      const angle = Math.atan2(fixed - z, head - y)
      const length = Math.hypot(fixed - z, head - y)
      matrix.makeRotationX(angle).scale(new T.Vector3(1, length + 0.008, 1))
      matrix.setPosition(x, (head + y) / 2, (fixed + z) / 2)
      runner.setMatrixAt(i, matrix)
    }
    runner.instanceMatrix.needsUpdate = true
    runner.computeBoundingSphere()
    fold.needsUpdate = weave.needsUpdate = position.needsUpdate = true
    geo.computeVertexNormals()
    geo.computeBoundingSphere()
  }
}
