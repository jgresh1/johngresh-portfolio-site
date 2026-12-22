// Integrated GPUs with WebGL acceleration keep the HDR studio. This variant
// is only for browser software rasterisers, which run every pixel on the CPU.
// Preserve decals, material finishes and the actual cutaway shader.
export function economyLighting(scene,light) {
  const patched=new Set(),beam={value:0};
  const movable=scene.children.find(o=>o.isDirectionalLight&&o.castShadow);
  const keyDir={value:light.position.clone().set(-.448,-.518,.727)};
  const keyTint={value:light.color.clone().setRGB(.849,.795,.704)};
  scene.traverse(o=>{
    const m=o.material;
    if(!m?.isMeshStandardMaterial||m.isMeshPhysicalMaterial||patched.has(m))return;
    patched.add(m);
    const orig=m.onBeforeCompile,key=m.customProgramCacheKey();
    m.customProgramCacheKey=()=>key+'-cpu';
    m.onBeforeCompile=function(shader,r){
      orig.call(this,shader,r);
      shader.uniforms.lamp=beam;shader.uniforms.uKeyDirection=keyDir;shader.uniforms.uKeyColour=keyTint;
      shader.fragmentShader=shader.fragmentShader.replace('#include <common>',
        '#include <common>\nuniform float lamp; uniform vec3 uKeyDirection,uKeyColour;')
        .replace(/#include <lights_physical_fragment>[\s\S]*?#ifdef USE_SHEEN/,`
      vec3 n0=normalize(normal*mat3(viewMatrix));
      vec3 toEye=normalize(vViewPosition);
      vec3 h0=reflect(-toEye,normal)*mat3(viewMatrix);
      float up=clamp(n0.z*.5+.5,0.,1.);
      float fastKey=max(0.,dot(n0,uKeyDirection));
      float viewRatio=1.-max(0.,dot(normal,toEye));
      float edge=viewRatio*viewRatio*viewRatio*viewRatio;
      float blur=roughnessFactor*roughnessFactor;
      float hot=abs(abs(h0.x)-.48);
      float lightStrip=1.-smoothstep(.023+.05*blur,.084+.35*blur,hot);
      float ref=.157+.41*max(h0.z,0.)+(.095+lightStrip*.95)*(1.-blur)*smoothstep(-.23,.12,h0.z);
      float shine=pow(max(0.,dot(h0,uKeyDirection)),18.);
      vec3 illumination=mix(vec3(.347,.329,.308),vec3(.78,.842,.91),up)+fastKey*uKeyColour;
      vec3 refl=mix(vec3(.054),diffuseColor.rgb,metalnessFactor);
      refl=mix(refl,vec3(.955),edge);
      vec3 outgoingLight=diffuseColor.rgb*(illumination*(1.-.68*metalnessFactor)+lamp*max(0.,dot(normal,toEye)))+
        refl*(ref+shine*(1.74-1.45*blur))+totalEmissiveRadiance;
      #ifdef USE_SHEEN`);
    };
  });
  return ()=>{
    beam.value=Math.min(.44,light.intensity*1.53);
    if(movable?.userData.turntable){
      keyDir.value.subVectors(movable.position,movable.target.position).normalize();
      keyTint.value.copy(movable.color).multiplyScalar(.46*movable.intensity);
    }else{
      keyDir.value.set(-.448,-.518,.727);keyTint.value.setRGB(.849,.795,.704);
    }
  };
}
