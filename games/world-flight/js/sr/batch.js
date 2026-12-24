import * as T from 'three';
import {object} from '../lab/metal.js';
import {engineInk} from './stencils.js';
import {underSky} from './skylight.js';

// A vertex stores the finish in two compact attributes. Material separation
// is preserved for windows, heat, paint, displays and text. Fasteners and
// plumbing on each articulated subassembly share a single draw instead of
// having the driver revisit them for each alloy.
function finishMaterial(source,letters){
  const m=new T.MeshStandardMaterial({color:0xffffff,roughness:1,metalness:1,side:T.DoubleSide});
  m.name='Surface finishes';
  const originalKey=source.customProgramCacheKey(),compile=source.onBeforeCompile;
  m.customProgramCacheKey=()=>originalKey+'-alloy8';
  m.onBeforeCompile=(sh,r)=>{
    compile.call(source,sh,r);
    sh.uniforms.engineLetters={value:letters};
    sh.uniforms.installed=m.userData.enclosed;
    sh.uniforms.inCase=m.userData.covered;
    sh.uniforms.withPipes=m.userData.piped;
    sh.vertexShader=sh.vertexShader.replace('#include <common>',`#include <common>
      attribute vec4 finishTone;
      attribute vec3 finishStock;
      uniform float inCase,withPipes;
      varying float skylight;
      varying vec3 pigment;varying vec4 finishData;varying vec2 firePath;`).replace('#include <begin_vertex>',`#include <begin_vertex>
      pigment=finishTone.rgb*finishTone.rgb;
      // The high nibble identifies the installation, even after the
      // primary and secondary flaps are batched into separate meshes.
      float raw=floor(finishStock.z*255.+.5),bay=floor(raw*.0625);
      float markKind=max(0.,bay-3.);
      if(markKind>.5){raw-=16.*(bay-2.);bay=2.;}
      float transmission=1.;
      skylight=finishTone.a;
      if(bay>1.5&&bay<2.5){
        // The high-detail case and harness store directional coverage in
        // alpha. Other meshes have RGB attributes and receive alpha = 1.
        float r=length(position.yz),x=position.x;
        float cover=smoothstep(.215,.495,r);
        float barrel=mix(.572,.442,smoothstep(.29,1.51,x));
        barrel=mix(barrel,.508,smoothstep(1.536,2.04,x));
        barrel=mix(barrel,.459,smoothstep(2.61,2.93,x));
        barrel=mix(barrel,.602,smoothstep(3.16,3.89,x));
        float deep=1.-smoothstep(barrel-.036,barrel+.011,r);
        float entry=smoothstep(.049,.301,x);
        float block=entry*(.827+.138*smoothstep(.319,.568,x));
        float tail=smoothstep(3.037,5.537,x);
        float occluded=(block-.244*tail)*deep;
        float front=(1.-smoothstep(.008,.184,x))*(1.-smoothstep(.207,.219,r));
        float integral=mix(.46,1.,withPipes);
        skylight=mix(1.,max(.19,finishTone.a),integral);
        skylight*=1.-inCase*occluded;
        skylight*=1.+.178*inCase*front-.129*cover*(1.-entry);
      }
      firePath=vec2(-markKind,0.);
      if(bay>2.5)transmission=.053;
      else if(bay>.5){
        float station=position.x+(bay>1.5?3.815:0.);
        // Fraction of the room visible at successive stations in the
        // enclosed exhaust. Keep the rolled lip and the ends of the
        // petals bright. The inspection cut releases the occlusion.
        float throat=smoothstep(7.23,9.13,station);
        float openEnd=smoothstep(9.64,11.48,station);
        float lip=smoothstep(11.13,11.46,station);
        transmission=mix(.116,.305,throat)+.269*openEnd+.22*lip;
        // Alloy wear follows the individual flap, even when instanced.
        if(station>7.61){
          firePath.x=station;
          #ifdef USE_INSTANCING
            firePath.y=float(gl_InstanceID);
          #endif
        }
        // Highlight the four annular flameholders under reflected
        // light from the open end of the augmentor.
        if(bay>1.5&&raw-16.*bay<.5&&station>7.99&&station<8.31)transmission+=.633;
        transmission=mix(1.,transmission,smoothstep(5.46,6.15,station));
        if(bay<1.5&&station<9.71)transmission*=1.-.58*smoothstep(.772,.92,length(position.yz));
      }
      finishData=vec4(finishStock.xy,raw-16.*bay,transmission);`);
    sh.fragmentShader=sh.fragmentShader.replace('uniform float stock;',`varying vec3 pigment;varying vec4 finishData;varying vec2 firePath;
      uniform float installed;
      uniform sampler2D engineLetters;
      varying float skylight;
      #define stock finishData.z
      `).replace('#include <map_fragment>',`#include <map_fragment>
      diffuseColor.rgb=pigment;
      ${engineInk}
      if(firePath.x>7.61){
        float x=firePath.x;
        vec2 phi=vec2(x,atan(factory.z,factory.y)*.691+firePath.y*.951);
        vec2 tracks=texture2D(shopMap,phi*vec2(.157,1.53)).rg-.5;
        float tide=.513+.38*sin(x*7.181+tracks.x*.74+1.986*firePath.y)+.27*tracks.y;
        vec3 ox=mix(vec3(.73,.88,1.033),vec3(1.219,.942,.71),clamp(tide,0.,1.));
        float end=smoothstep(9.52,9.87,x)*(1.-smoothstep(9.89,9.93,x));
        float throat=1.-smoothstep(.017,.043,abs(x-9.883));
        float lip=1.-smoothstep(.019,.049,abs(x-11.432));
        diffuseColor.rgb*=mix(ox,vec3(1.),.57+.37*lip)*(1.+.226*tracks.x+.29*tracks.y+.253*tide+end*.36+lip*.571+throat*.693);
      }`).replace('float skin=metalness;','float skin=finishData.x;')
      .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
      roughnessFactor=finishData.y;
      // straw, brown and blue in the pipe, but as a thin film on soot: never bright
      if(firePath.x>7.61){
        float grey=dot(diffuseColor.rgb,vec3(.3,.6,.1));
        diffuseColor.rgb=mix(vec3(grey),diffuseColor.rgb,.30)*vec3(1.06,.98,.93);
      }`)
      .replace('#include <metalnessmap_fragment>',`#include <metalnessmap_fragment>
      metalnessFactor=finishData.x;`)
      .replace('#include <opaque_fragment>',`
      outgoingLight=mix(totalEmissiveRadiance,outgoingLight,skylight);
      vec3 bounced=vec3(0.);
      if(firePath.x>7.61){
        // Subtle room spill on the shadowed ring and the rolled hot edges.
        float rim=smoothstep(9.49,9.85,firePath.x);
        float ring=smoothstep(7.92,8.071,firePath.x)*(1.-smoothstep(8.24,8.38,firePath.x));
        bounced=diffuseColor.rgb*vec3(.844,.792,.73)*(.041+.043*rim+.213*ring);
      }
      outgoingLight=mix(outgoingLight,totalEmissiveRadiance+(outgoingLight-totalEmissiveRadiance)*finishData.w+bounced,installed);
      #include <opaque_fragment>`);
    underSky(sh);
  };
  return m;
}
const byte=x=>Math.round(x*255);
function style(b,m){
  if(b.profiles.has(m))return b.profiles.get(m);
  let specs=null;
  if(m.isMeshStandardMaterial&&!m.transparent&&!m.map&&!m.polygonOffset&&/^shop-(?:lite|grain)-v3(?:-kerf)?$/.test(m.customProgramCacheKey())){
    const dummy={uniforms:{},fragmentShader:'',vertexShader:''};
    m.onBeforeCompile(dummy);
    specs={slot:m===b.m.lipSeal?48:m===b.m.inletCap?64:m===b.m.j58Case?80:m===b.m.bleedWall?96:0,colors:m.color.toArray().map(x=>byte(Math.sqrt(x))),stock:[byte(m.metalness),byte(m.roughness),dummy.uniforms.stock.value]};
  }
  b.profiles.set(m,specs);
  return specs;
}
// Keep the source typed buffers until the assembly is complete. This
// avoids expanding every point, index and UV into resizable JS arrays,
// which otherwise creates large garbage collection pauses on view changes.
export function queueBuffers(b,g,key,piece){
  const m=typeof key==='string'?b.m[key]:key;
  if(!m)throw Error('Unknown SR-71 material '+key);
  let bins=b.bins.get(g);if(!bins)b.bins.set(g,bins=new Map());
  let pieces=bins.get(m);if(!pieces)bins.set(m,pieces=[]);
  pieces.push(piece);
}
export function queueGeometry(b,g,key,geo){
  const {position,normal,uv}=geo.attributes;
  queueBuffers(b,g,key,{pos:position.array,normal:normal.array,uv:uv?.array,ix:geo.index?.array,coverage:geo.userData.coverage});
  return geo;
}

function* typed(b,packed,bay=0,exposed=false){
  let n=0,count=0,local=false;
  for(const [,pieces]of b)for(const d of pieces){
    if(d.coverage)local=true;
    n+=d.pos.length;count+=d.ix?.length??d.pos.length/3;
  }
  const pos=new Float32Array(n),nor=new Int16Array(n),uv=new Float32Array(n/3*2);
  const ix=n>196602?new Uint32Array(count):new Uint16Array(count);
  const components=bay===32||exposed||local?4:3;
  const tint=packed?new Uint8Array(n/3*components):null,spec=packed?new Uint8Array(n):null;
  let k=0,i=0,done=0;
  for(const [stock,pieces]of b){
    const start=k;
    for(const d of pieces){
      if(k-done>90000){done=k;yield}
      const base=k/3;
      pos.set(d.pos,k);
      if(d.uv)uv.set(d.uv,base*2);
      for(let j=0;j<d.normal.length;j++)nor[k+j]=Math.round(Math.max(-1,Math.min(1,d.normal[j]))*32767);
      if(d.ix)for(let j=0;j<d.ix.length;j++)ix[i++]=base+d.ix[j];
      else for(let j=0;j<d.pos.length/3;j++)ix[i++]=base+j;
      // Only meshes with a measured or analytic occlusion field need
      // the fourth channel. The rest still share the same material.
      if(packed&&components===4)for(let j=0;j<d.pos.length/3;j++)tint[(base+j)*4+3]=d.coverage?.[j]??255;
      k+=d.pos.length;
    }
    if(packed){
      const c=stock.colors,s=stock.stock;
      for(let j=start,t=start/3*components;j<k;j+=3,t+=components){
        tint[t]=c[0];tint[t+1]=c[1];tint[t+2]=c[2];
        spec[j]=s[0];spec[j+1]=s[1];spec[j+2]=s[2]+(stock.slot||bay);
      }
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.BufferAttribute(pos,3));geo.setAttribute('normal',new T.BufferAttribute(nor,3,true));
  geo.setAttribute('uv',new T.BufferAttribute(uv,2));geo.setIndex(new T.BufferAttribute(ix,1));
  if(packed){
    geo.setAttribute('finishTone',new T.BufferAttribute(tint,components,true));
    geo.setAttribute('finishStock',new T.BufferAttribute(spec,3,true));
  }
  geo.computeBoundingSphere();
  return geo;
}
export function flushBatch(b){for(const _ of flushSteps(b));}
// The same, able to stop between one mesh and the next (and inside a long one), so that a page that is running can
// draw in between.
export function* flushSteps(b){
  b.profiles??=new Map();b.packed??=finishMaterial(b.m.black,b.m.stencils);
  b.packed.userData.enclosed??={value:1};
  b.underCover??={value:1};
  b.packed.userData.covered??=b.underCover;b.packed.userData.piped??={value:1};
  const emit=function*(g,m,bin,packed){
    const mesh=object(g,yield* typed(bin,packed,b.cavity,b.exposed),m);
    mesh.matrixAutoUpdate=false;
    if(m.map||m.transparent||m.isShaderMaterial)mesh.castShadow=false;
  };
  for(const [g,items]of b.bins){
    const list=[];
    for(const [m,data]of items){
      const p=style(b,m);
      if(p)list.push([p,data]);
      else yield* emit(g,m,[[null,data]],false);
    }
    if(list.length)yield* emit(g,b.packed,list,true);
    items.clear();yield;
  }
  b.bins.clear();
  // Copy meshes only after consolidation. Each wheel can be steered,
  // rolled and pulled apart independently with one copy of its buffers.
  if(b.twins)for(const [from,to]of b.twins){
    for(const child of from.children)if(child.isMesh)to.add(child.clone());
  }
  b.twins=null;
}
// Tertiary doors and both nozzle layers repeat around the engine axis.
// Use the first machined piece as an instance template. Each casing half
// retains its own pivots. The paint shader identifies the marked petal.
export function fanInstances(entries){
  const origin=new T.Vector3(),axis=new T.Vector3(1,0,0),d=new T.Matrix4(),r=new T.Matrix4(),shift=new T.Matrix4();
  const updates=[];
  const segments=new Map();
  for(const ent of entries){
    const pivot=ent.pivot||ent.mv;
    if(!segments.has(pivot.parent))segments.set(pivot.parent,[]);
    segments.get(pivot.parent).push(pivot);
  }
  for(const [root,hinges]of segments){
    const first=hinges[0],leaf=first.children[0];
    const source=leaf.children.filter(o=>o.isMesh&&!o.material.map);
    for(const mesh of source){
      const set=new T.InstancedMesh(mesh.geometry,mesh.material,hinges.length);
      set.name=first.name+' • set';set.castShadow=set.receiveShadow=true;set.frustumCulled=false;root.add(set);
      const theta=hinges.map((h,j)=>{
        const copy=h.children[0].children.find(o=>o.isMesh&&o.material===mesh.material);
        if(copy){
          copy.removeFromParent();
          if(j>0)copy.geometry.dispose();
        }
        return new T.Matrix4().makeRotationX(Math.PI*j/hinges.length);
      });
      let prev=-4;
      updates.push(()=>{
        const q=first.quaternion;
        if(q.w===prev)return;
        prev=q.w;
        shift.makeTranslation(...first.position.toArray().map(x=>-x));
        r.makeRotationFromQuaternion(q).setPosition(first.position).multiply(shift);
        for(let j=0;j<hinges.length;j++)set.setMatrixAt(j,d.multiplyMatrices(theta[j],r));
        set.instanceMatrix.needsUpdate=true;
      });
    }
  }
  for(const update of updates)update();
  return ()=>{for(const update of updates)update()};
}
