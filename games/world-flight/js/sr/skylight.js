// How much of the open air each point of the aircraft can see, for the game's models. The inspection view has its own
// passes for this; the game has none, so without it a belly, a wheel well and the back of a door were lit as if
// nothing stood in the way. tools/bake_sr_shade.mjs works the values out once and leaves them in assets/inspect.
import {T} from './shape.js';
import {caseTag} from './exposure.js';

const vertex=`attribute float covered;varying float srCovered;`;
// A mesh without the values reads zero: nothing covers it.
const shade=`
  {
    float air=1.-srCovered;
    vec3 body=clamp(diffuseColor.rgb,0.,.95);
    // light passed on between neighbouring surfaces: more of it the paler they are
    vec3 back=max(vec3(air),((air*(2.0404*body-.3324)+(-4.7951*body+.6417))*air+(2.7552*body+.6903))*air);
    reflectedLight.indirectDiffuse*=back;
    float facing=saturate(dot(geometryNormal,geometryViewDir));
    reflectedLight.indirectSpecular*=saturate(pow(facing+air,exp2(-16.*material.roughness-1.))-1.+air);
  }
`;
export function underSky(sh){
  sh.vertexShader=sh.vertexShader.replace('#include <common>',`#include <common>
    ${vertex}`).replace('#include <begin_vertex>',`#include <begin_vertex>
    srCovered=covered;`);
  sh.fragmentShader=sh.fragmentShader.replace('#include <common>',`#include <common>
    varying float srCovered;`).replace('#include <aomap_fragment>',shade);
}
// Every shaded mesh once, in the order it was built.
export function shell(root){
  const list=[],seen=new Set();
  root.traverse(o=>{
    if(!o.isMesh||!o.material?.isMeshStandardMaterial||o.material.transparent||seen.has(o.geometry))return;
    seen.add(o.geometry);list.push(o);
  });
  return list;
}
// `part` is the outside of the aircraft ('shell') or the front cockpit ('cabin').
export async function loadSky(root,lod,part='shell'){
  const meshes=shell(root).map(o=>o.geometry);
  // (the room for it is there from the start, all zero, which is what the shader reads when there is none: slim.js joins
  // the parts into larger ones meanwhile, and only what is written into the same room reaches those)
  if(lod==='lo')for(const g of meshes)if(!g.attributes.covered)g.setAttribute('covered',new T.BufferAttribute(new Uint8Array(g.attributes.position.count),1,true));
  try{
    const reply=await fetch(new URL('../../assets/inspect/'+part+'-'+lod+'.aoz?v=4',import.meta.url));
    if(!reply.ok)return false;
    const bytes=new Uint8Array(await new Response(reply.body.pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());
    const count=meshes.reduce((n,g)=>n+g.attributes.position.count,0);
    if(bytes.length!==count+4||new DataView(bytes.buffer).getUint32(0,true)!==caseTag(meshes)){console.warn('SR-71 shade does not fit the',part,'of the',lod,'model');return false}
    let at=4,last=0;
    for(const g of meshes){
      const n=g.attributes.position.count,a=new Uint8Array(n);
      for(let i=0;i<n;i++)a[i]=last=(last+bytes[at++])&255;
      const room=g.attributes.covered;
      if(room?.array.length===n){room.array.set(a);room.needsUpdate=true}else g.setAttribute('covered',new T.BufferAttribute(a,1,true));
    }
    return true;
  }catch{return false}
}
