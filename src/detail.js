// Coordinates ride with the object. Gate each band by its projected width
// so subpixel yarn, pores and grain converge to their average in a wide shot.
const noise = `
float roomHash(vec3 p){
  p=fract(p*vec3(.1031,.11369,.13787));
  p+=dot(p,p.yzx+19.19);
  return fract((p.x+p.y)*p.z);
}
float roomGrain(vec3 p){
 vec3 q=floor(p),t=fract(p);t=t*t*(3.-2.*t);
 vec3 x=vec3(1.,0.,0.),y=x.yxz,z=x.yzx;
 return mix(mix(mix(roomHash(q),roomHash(q+x),t.x),mix(roomHash(q+y),roomHash(q+y+x),t.x),t.y),
 mix(mix(roomHash(q+z),roomHash(q+z+x),t.x),mix(roomHash(q+z+y),roomHash(q+z+y+x),t.x),t.y),t.z)-.5;
}
float resolved(float px,float period){return 1.-smoothstep(.14,.52,px/period);}
`
const recipes = {
  fabric: `
 if(px<.004){
   float slub=roomGrain(P*143.);
   float knot=roomGrain(P*726.);
   vec2 uv=vec2(P.x+.64*P.z,P.y-.71*P.z);
   vec2 thread=6.283185*(uv/.0023+.085*slub);
   float strand=sin(thread.x)+sin(thread.y)*cos(thread.x*.5);
   fibre=resolved(px,.007)*.24*slub+resolved(px,.0023)*(.068*strand+.32*knot);
 }`,
  carpet: `
 float row=roomGrain(P*41.);
 fibre=.14*row*resolved(px,.032);
 if(px<.005){
   vec2 loop=vec2(P.x*1570.+row,P.z*1310.+row*2.);
   fibre+=resolved(px,.004)*(.11*sin(loop.x)*cos(loop.y)+.5*roomGrain(P*435.));
   fibre+=resolved(px,.001)*.24*roomGrain(P*1700.);
 }`,
  wood: `
 float swirl=roomGrain(P*vec3(4.,12.,11.));
 float ring=length(P.yz+vec2(.29,.06))+.006*swirl;
 fibre=.078*resolved(px,.011)*sin(568.*ring)+.09*swirl;
 if(px<.003)fibre+=resolved(px,.002)*.34*roomGrain(P*vec3(28.,620.,540.));`,
  paint: `
 fibre=.047*roomGrain(P*23.)*resolved(px,.035);
 if(px<.003)fibre+=.12*resolved(px,.003)*roomGrain(P*420.);`,
  metal: `
 if(px<.002)fibre=.16*resolved(px,.0016)*roomGrain(P*vec3(54.,950.,950.));`,
}
export function detail(m, kind, floorMode) {
  const before = m.onBeforeCompile,
    base = m.customProgramCacheKey()
  m.customProgramCacheKey = () => base + '-grain-' + kind
  m.onBeforeCompile = function (shader, renderer) {
    before.call(this, shader, renderer)
    if (kind === 'floor') shader.uniforms.floorMode = floorMode
    const recipe =
      kind === 'floor'
        ? 'if(floorMode==0){' +
          recipes.carpet +
          '}else if(floorMode==1){' +
          recipes.wood +
          '}else{' +
          recipes.paint +
          '}'
        : recipes[kind]
    shader.vertexShader =
      'varying vec3 microP;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
  microP=position*vec3(length(modelMatrix[0].xyz),length(modelMatrix[1].xyz),length(modelMatrix[2].xyz));`,
      )
    shader.fragmentShader =
      'varying vec3 microP;\n' +
      (kind === 'floor' ? 'uniform int floorMode;\n' : '') +
      noise +
      shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          `#include <map_fragment>
    vec3 P=microP;
    float px=max(length(dFdx(P)),length(dFdy(P)));
    float fibre=0.;
    ${recipe}
    diffuseColor.rgb*=max(.38,1.+fibre);
    `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
    // Mikkelsen (2020) view-space surface-gradient micro-normal normalized to O(1) unit derivatives.
    vec3 surfPos = -vViewPosition;
    vec3 dPdx = dFdx(surfPos);
    vec3 dPdy = dFdy(surfPos);
    float pxScale = max(max(length(dPdx), length(dPdy)), 0.000010);
    vec3 uDx = dPdx / pxScale;
    vec3 uDy = dPdy / pxScale;
    vec3 r1 = cross(uDy, normal);
    vec3 r2 = cross(normal, uDx);
    float det = dot(uDx, r1);
    vec3 surfGrad = sign(det) * (dFdx(fibre) * r1 + dFdy(fibre) * r2);
    normal = normalize(normal - (0.000850 / (pxScale * max(abs(det), 0.080000))) * surfGrad);
    roughnessFactor = clamp(roughnessFactor - fibre * 0.140000, 0.052500, 1.000000);
    `,
        )
  }
}
// Schlick's approximation with F0 for air and standard uncoated glass.
// Combine the front and rear interfaces and analytically reflect the TV
// rectangle. The remaining reflected room comes from the environment map.
export function glazing(material, u) {
  // The source room may reuse a material across multiple walls. The per-wall
  // uniforms are bound on the derived material by dressGarden at render setup.
  material.side = 0
  material.transparent = true
  material.depthWrite = false
  material.roughness = 0.07
  material.metalness = 0
  material.envMapIntensity = 1.14
  material.customProgramCacheKey = () => 'lounge-apertures-3'
  material.onBeforeCompile = function (shader) {
    // A custom shell may contain glass without a matching measured opening.
    // Assign both sampler units in that case too. Leaving one at the
    // default unit 0 can alias Three's shadow comparison sampler.
    Object.assign(
      shader.uniforms,
      u,
      this.windowLayer ?? {
        windowImage: u.outdoors,
        viewGarden: u.outdoors,
        panelVisible: { value: 1 },
        hasReflection: { value: 0 },
        skyReady: { value: 0 },
        track: { value: [0, 0, 1, 0] },
        planeBounds: { value: [-100, -100, 100, 100] },
        paneBounds: { value: [-100, -100, 100, 100] },
        divider: { value: [110, 0] },
      },
    )
    shader.vertexShader =
      'varying vec3 panePos;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
       panePos=(modelMatrix*vec4(transformed,1.)).xyz;`,
      )
    shader.fragmentShader =
      `
    uniform sampler2D outdoors,roomPicture,windowImage,viewGarden;
    uniform vec3 tvPos,tvNormal,panoramaOrigin;
    uniform float tvWidth,roomDay,panoramaMix,hasReflection,skyReady,panelVisible,pictureLevel;
    uniform vec4 track,planeBounds,paneBounds;
    uniform vec2 divider;
    varying vec3 panePos;
    ` +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
    vec3 V=isOrthographic?vec3(0.,0.,1.):normalize(vViewPosition);
    float facing=clamp(abs(dot(normal,V)),0.,1.);
    float F=.041+.959*pow(1.-facing,5.);
    float twoFaces=(2.*F)/(1.+F);
    vec3 viewRay=inverseTransformDirection(-V,viewMatrix);
    vec3 bounce=inverseTransformDirection(reflect(-V,normal),viewMatrix);
    float den=dot(tvNormal,bounce);
    float t=dot(tvPos-panePos,tvNormal)/min(-.0001,den);
    vec3 q=panePos+t*bounce-tvPos;
    vec3 acrossTV=normalize(vec3(tvNormal.z,0.,-tvNormal.x));
    vec2 uvTV=vec2(dot(q,acrossTV),-dot(q,cross(tvNormal,acrossTV))*16./9.)/tvWidth+.5;
    float inside=max(abs(uvTV.x-.5),abs(uvTV.y-.5));
    vec3 image=texture2D(roomPicture,clamp(uvTV,0.,1.)).rgb*pictureLevel;
    vec3 reflected=outgoingLight*.24+vec3(.16,.15,.14)*(.12+.88*roomDay);
    vec2 P=vec2(dot(panePos.xz-track.xy,track.zw),panePos.y);
    vec2 end=min(P-paneBounds.xy,paneBounds.zw-P);
    float seal=min(min(end.x,end.y),abs(P.x-divider.x)-divider.y);
    float glassLip=1.-smoothstep(.001,.012,seal);
    vec2 u=(P-planeBounds.xy)/(planeBounds.zw-planeBounds.xy);
    u.x=1.-u.x;
    if(hasReflection>.0){
      // Slight bow near rubber seats, then the secondary image of a ray
      // travelling across a 6 mm parallel sheet and back through the front.
      vec2 bow=sin(P.yx*vec2(5.7,3.45)+P*3.5)*(.00056+.0026*glassLip);
      vec2 along=vec2(-dot(viewRay.xz,track.zw),viewRay.y);
      vec2 shift=.012*along*inversesqrt(max(.4,2.31-dot(along,along)));
      vec2 size=planeBounds.zw-planeBounds.xy;
      vec3 first=texture2D(windowImage,u+bow/size).rgb;
      vec3 second=texture2D(windowImage,u+(bow+shift)/size).rgb;
      reflected=mix(reflected,mix(first,second,.43)*vec3(.964,1.,.981),hasReflection);
    }
    if(panelVisible>.5&&den<-.0001&&t>0.&&inside<.505)reflected=mix(image,reflected,smoothstep(.49,.505,inside));
    vec3 backdropRay=normalize(panePos-panoramaOrigin+viewRay*1.25);
    vec2 skyUV=vec2(.5+atan(backdropRay.z,backdropRay.x)*.159155,.508+asin(clamp(backdropRay.y,-1.,1.))*.22);
    vec3 garden=texture2D(outdoors,skyUV).rgb*vec3(2.55,2.72,2.92);
    if(skyReady>.5)garden=texture2D(viewGarden,skyUV).rgb*vec3(1.65,1.75,1.74);
    garden*=.74+.28*smoothstep(.15,1.9,panePos.y);
    garden=mix(vec3(.012,.022,.051),garden,roomDay);
    // Clear face, a cool cut edge and a narrow grazing highlight.
    float ridge=1.-smoothstep(.0007,.0023,abs(seal-.0045));
    vec3 tint=vec3(.046,.126,.127)*(.2+roomDay*.8);
    reflected=mix(reflected,tint,.42*glassLip)+ridge*vec3(.11,.16,.17)*roomDay;
    twoFaces=clamp(twoFaces*1.16+.125*glassLip+.038*ridge,.0,1.);
    // Direct-to-display alpha blending happens after conversion to sRGB.
    // Keep dark windows reflective without over-brightening the HDR pass.
    float displaySpace=step(.3,linearToOutputTexel(vec4(.18)).r);
    twoFaces=mix(twoFaces,sqrt(twoFaces),displaySpace*(1.-.85*roomDay));
    float trans=(1.-twoFaces)*panoramaMix;
    diffuseColor.a=twoFaces+trans;
    outgoingLight=(twoFaces*reflected+trans*garden)/max(.001,diffuseColor.a);
    #include <opaque_fragment>`,
      )
  }
}
