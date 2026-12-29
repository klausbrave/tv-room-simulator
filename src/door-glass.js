import * as T from 'three'

// Filtered random slopes for moulded privacy glass. Noise is fixed to each
// pane, so walking towards the glass reveals smaller ripples without shimmer.
function relief() {
  const data = new Uint8Array(256 * 256 * 4)
  let seed = 1051
  for (let i = 0; i < data.length; i++) {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    data[i] = seed >>> 24
  }
  const map = new T.DataTexture(data, 256, 256)
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.generateMipmaps = map.needsUpdate = true
  return map
}

export function patternedGlass(pair, atlas) {
  const uniforms = {
    centre: { value: new T.Vector3(pair.centre, 1.315, pair.wall) },
    reliefMap: { value: relief() },
    kitchen: { value: null },
    skyMap: { value: null },
    reference: { value: atlas?.map || null },
    day: { value: 1 },
    lamps: { value: 1 },
  }
  return new T.ShaderMaterial({
    name: 'Rippled privacy glass',
    side: T.DoubleSide,
    defines: atlas ? { HAS_REFERENCE: 1 } : {},
    uniforms,
    vertexShader: `
      attribute vec3 imageCoord;
      varying vec2 st, source, p;
      varying vec3 P, normalW, tangentW;
      void main(){
        P=(modelMatrix*vec4(position,1.)).xyz;
        normalW=mat3(modelMatrix)*normal;
        tangentW=mat3(modelMatrix)*vec3(1.,0.,0.);
        st=uv;
        p=uv*vec2(.21,1.04)+imageCoord.z*vec2(.513,.371);
        source=imageCoord.xy;
        gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
      }`,
    fragmentShader: `
      varying vec2 st,source,p;
      varying vec3 P,normalW,tangentW;
      uniform vec3 centre;
      uniform sampler2D kitchen,reliefMap,reference,skyMap;
      uniform float day,lamps;
      vec2 slopes(vec2 uv){
        return texture2D(reliefMap,uv/256.).rg-.5;
      }
      void main(){
        vec3 ray=isOrthographic ? -vec3(viewMatrix[0][2],viewMatrix[1][2],viewMatrix[2][2])
                                : normalize(P-cameraPosition);
        vec3 base=gl_FrontFacing?normalW:-normalW;
        vec2 large=slopes(p*vec2(35.,15.));
        vec2 flow=p+.009*large;
        vec2 fine=slopes(flow*vec2(226.,169.));
        vec2 relief=large*.22+slopes(flow*vec2(99.,59.))*.35+fine*.29+slopes(p*497.)*.13;
        vec3 slope=relief.x*tangentW+relief.y*vec3(0.,1.,0.);
        // Smooth room side and a cast, rippled surface on the far side.
        vec3 outer=normalize(base+slope*.19);
        vec3 inner=normalize(base-slope);
        vec3 through=refract(refract(ray,outer,1./1.515),inner,1.515);
        float cosI=clamp(dot(-ray,outer),0.,1.);
        float tir=1.-smoothstep(.05,.75,dot(through,through));
        float reflection=.061+.94*pow(1.-cosI,5.);
        vec3 dir=reflect(ray,outer);
        vec2 envUV=vec2(.5+atan(dir.z,dir.x)*.159155,.5+asin(clamp(dir.y,-1.,1.))*.31831);
        vec3 shine=textureLod(skyMap,envUV,2.6).rgb;
        float window=smoothstep(.05,.5,-dir.z)+smoothstep(.3,.94,dir.x);
        shine=(.14+shine*1.17)*(.52+window)*(.055+.945*day)+lamps*vec3(.095,.064,.03);
        // Reproject refraction across a common view of the adjoining room.
        vec3 hit=P-centre+through*1.66;
        vec2 q=.5+vec2(-hit.x,hit.y)/max(.3,4.712*hit.z);
        float fade=smoothstep(.38,.5,max(abs(q.x-.5),abs(q.y-.5)));
        vec3 light=textureLod(kitchen,clamp(q,.002,.998),1.35).rgb;
        vec3 side=mix(vec3(.024,.018,.012),vec3(.41,.38,.33),day);
        light=mix(light,side,fade);
        light+=vec3(.017,.015,.011)+day*vec3(.024,.033,.038);
        #ifdef HAS_REFERENCE
          vec3 plate=texture2D(reference,source+relief*vec2(.0015,.0008)).rgb;
          light=mix(light,plate*(.05+day*1.19+lamps*.07),.83*smoothstep(.1,.82,-normalW.z));
        #endif
        vec3 color=mix(light*vec3(.91,.968,.965),shine,max(reflection,tir*.7));
        vec2 inset=min(st,1.-st)*vec2(.21,1.04);
        float edge=min(inset.x,inset.y);
        color*=.61+.39*smoothstep(0.,.012,edge);
        color+=.19*(.24+day)*exp(-abs(edge-.003)*720.);
        gl_FragColor=vec4(color,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
}

// The wide-angle probe renders only the tiled return and dining furniture,
// never the rest of the lounge. It is shared between all four panes.
export function kitchenView(renderer, glass, outside) {
  const probe = new T.PerspectiveCamera(134, 1, 0.012, 12)
  probe.position.copy(glass.centre.value)
  probe.rotation.y = Math.PI
  const buffer = new T.WebGLRenderTarget(512, 512, {
    type: renderer.extensions.has('EXT_color_buffer_float') ? T.HalfFloatType : T.UnsignedByteType,
    generateMipmaps: true,
    minFilter: T.LinearMipmapLinearFilter,
  })
  glass.kitchen.value = buffer.texture
  let prior
  return (annex, u, lit, amount) => {
    glass.skyMap.value = outside.children[0].material.map
    glass.day.value = u.daylight.value
    glass.lamps.value = lit ? 1 : 0
    const signature = [
      glass.lamps.value,
      // Refresh the blurred transmission at intervals during the swing.
      Math.round(amount.left * 3),
      Math.round(amount.right * 3),
      u.daylight.value,
      ...u.sunDir.value.toArray(),
      ...u.beam.value.toArray(),
    ].join('/')
    if (prior === signature) return
    const current = renderer.getRenderTarget()
    const auto = renderer.shadowMap.autoUpdate
    const dirty = renderer.shadowMap.needsUpdate
    try {
      renderer.shadowMap.autoUpdate = false
      renderer.shadowMap.needsUpdate = false
      renderer.setRenderTarget(buffer)
      renderer.render(annex, probe)
      prior = signature
    } finally {
      renderer.shadowMap.autoUpdate = auto
      renderer.shadowMap.needsUpdate = dirty
      renderer.setRenderTarget(current)
    }
  }
}
