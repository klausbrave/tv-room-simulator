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
    vec2 slope=vec2(dFdx(fibre),dFdy(fibre));
    normal=normalize(normal+vec3(-slope*.43,0.));
    roughnessFactor=clamp(roughnessFactor-fibre*.14,.0525,1.);
    `,
        )
  }
}
// Schlick's approximation with F0 for air and standard uncoated glass.
// Combine the front and rear interfaces and analytically reflect the TV
// rectangle. The remaining reflected room comes from the environment map.
export function glazing(material, u) {
  material.transparent = true
  material.depthWrite = false
  material.roughness = 0.06
  material.metalness = 0
  material.envMapIntensity = 1.2
  material.customProgramCacheKey = () => 'room-glazing-2'
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, u)
    shader.vertexShader =
      'varying vec3 panePos;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
       panePos=(modelMatrix*vec4(transformed,1.)).xyz;`,
      )
    shader.fragmentShader =
      `
    uniform sampler2D outdoors,roomPicture;
    uniform vec3 tvPos,tvNormal,panoramaOrigin;
    uniform float tvWidth,roomDay,panoramaMix;
    varying vec3 panePos;
    ` +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
    vec3 V=isOrthographic?vec3(0.,0.,1.):normalize(vViewPosition);
    float grazing=1.-clamp(abs(dot(normal,V)),0.,1.);
    float F=.04+.96*pow(grazing,5.);
    float twoFaces=(2.*F)/(1.+F);
    vec3 viewRay=inverseTransformDirection(-V,viewMatrix);
    vec3 bounce=inverseTransformDirection(reflect(-V,normal),viewMatrix);
    float den=dot(tvNormal,bounce);
    float t=dot(tvPos-panePos,tvNormal)/min(-.0001,den);
    vec3 q=panePos+t*bounce-tvPos;
    vec2 uvTV=vec2(dot(q,vec3(tvNormal.z,0.,-tvNormal.x)),-q.y*16./9.)/tvWidth+.5;
    float inside=max(abs(uvTV.x-.5),abs(uvTV.y-.5));
    vec3 image=texture2D(roomPicture,clamp(uvTV,0.,1.)).rgb;
    vec3 reflected=outgoingLight*.43+vec3(.19,.18,.155)*(.12+.88*roomDay);
    if(den<-.0001&&t>0.&&inside<.51)reflected=mix(image,vec3(.015),smoothstep(.49,.505,inside));
    // Keep a backdrop within the cutaway panes, without drawing over the plan.
    // A near hedge has parallax even through orthographic cutaway windows.
    vec3 backdropRay=normalize(panePos-panoramaOrigin+viewRay*1.25);
    vec2 skyUV=vec2(.5+atan(backdropRay.z,backdropRay.x)*.159155,.508+asin(clamp(backdropRay.y,-1.,1.))*.22);
    vec3 garden=texture2D(outdoors,skyUV).rgb;
    garden*=.74+.28*smoothstep(.15,1.9,panePos.y);
    garden=mix(vec3(.012,.022,.051),garden*vec3(2.55,2.72,2.92),roomDay);
    float trans=(1.-twoFaces)*panoramaMix;
    diffuseColor.a=twoFaces+trans;
    outgoingLight=(twoFaces*reflected+trans*garden)/max(.001,diffuseColor.a);
    #include <opaque_fragment>`,
      )
  }
}
