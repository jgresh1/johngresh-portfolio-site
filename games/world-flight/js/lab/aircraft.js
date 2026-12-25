import * as T from 'three';
import {Jet,loadJet} from '../fly/jet.js';
import {loadAD1} from '../fly/ad1.js';
import {FINE} from '../fly/finish.js';
import {makeDetail} from '../fly/skin.js';
import {vec} from './metal.js';
import {install} from './installation.js';
import {livePanel} from './panel.js';
import {canopy} from './canopy.js';
import {landing} from './undercarriage.js';
import {engraving} from './engraving.js';
import {openSocket} from './pivot-mount.js';

// Strip only the old sealed display models at their station planes. Keep
// the original lips, backs of the intakes and bronze tailpipe rims.
function clearPassages(model,ad){
  if(!ad)model.getObjectByName('exhaust')?.removeFromParent();
  for(const o of [...model.children]){
    if(!o.isMesh)continue;
    const name=o.name;
    if(!(ad?/^AD1(Steel|Cast|Duct|Pod|Bronze|Soot)$/:/^Katy(BareRamp|_dark|_hotsteel)$/).test(name))continue;
    const geo=o.geometry,idx=geo.index.array,pos=geo.attributes.position.array;
    const keep=[];
    for(let j=0;j<idx.length;j+=3){
      const a=3*idx[j],b=3*idx[j+1],c=3*idx[j+2];
      const x=(pos[a]+pos[b]+pos[c])/3, y=Math.abs((pos[a+1]+pos[b+1]+pos[c+1])/3),z=(pos[a+2]+pos[b+2]+pos[c+2])/3;
      const radius=ad?Math.hypot(y-.66,z-.43):Math.hypot(y-.446,z-1.135);
      const flat=Math.abs(pos[a]-pos[b])+Math.abs(pos[a]-pos[c])<.00035;
      if(ad){
        if(name==='AD1Cast')continue;
        if(name==='AD1Steel'&&x>5.89&&x<6.125&&radius<.122)continue;
        if(flat&&(name==='AD1Duct'&&x>6.118||name==='AD1Pod'&&x>7.108&&x<7.112||name==='AD1Bronze'&&x<7.15))continue;
        if(name==='AD1Soot')continue;
      }else{
        if(name==='KatyBareRamp'&&flat&&x>1.999&&radius<.087)continue;
        if(name==='Katy_dark'&&x>1.959&&x<1.961&&radius<.082)continue;
        if(name==='Katy_dark'&&x>4.3&&Math.hypot(y,z-1.198)<.077)continue;
      }
      keep.push(idx[j],idx[j+1],idx[j+2]);
    }
    if(!keep.length)o.removeFromParent();
    else if(keep.length!==idx.length)geo.setIndex(keep);
  }
}
function kind(n,ad){
  if(ad){
    if(n==='AD1Body')return 1;
    if(n.startsWith('AD1Mark'))return 7;
    if(n.startsWith('AD1Wing'))return 2;
    if(/AD1(Pod|Duct)/.test(n))return 3;
    if(n==='AD1White')return 4;
    if(n==='AD1Cockpit')return 5;
    if(/^AD1(Dark|Screw|Steel)(:wing)?$/.test(n))return 6;
  }else{
    if(n==='KatyPaint')return 1;
    if(n==='KatyPaintWing'||/^Katy_\w+_rnd$/.test(n))return 2;
    if(n==='KatyPaintFin')return 4;
    if(/^Katy_(red_mark|white_mark|yellow_mark|navy|black|white)$/.test(n))return 7;
    if(n==='Katy_interior')return 5;
    if(/Katy(_seam|Silver|_steel|_alu|Tape|_dark|_brass|_ceramic|_chrome|_rubber|_wood)$/.test(n))return 6;
  }
  return 0;
}
// A uniform moves the cut without rebuilding the aircraft or any programs.
// Exactly the same test runs in the depth pass, so removed skin casts no shadow.
function skinShader(mat,cut,key,ad,depth){
  const compiler=mat.onBeforeCompile,cache=mat.customProgramCacheKey();
  const state={value:key};
  mat.customProgramCacheKey=()=>cache+'-access-'+Number(ad);
  const condition=ad?`
    if(kind<1.5) return p.x>.48 && p.x<10.49 && p.y<edge;
    if(kind<2.5) return p.y<edge && (n.z>-.3||p.z>.957 || length(p.xy-vec2(6.16,0.))<.368);
    if(kind<3.5) return (p.y<edge-.59 && p.x>5.83 && p.x<7.41);
    if(kind<4.5) return p.x>=3.75 && p.x<7.1 && p.y<edge && abs(p.y)<.54;
    return (p.y<edge && p.z>.265 && p.x>1.46 && p.x<9.8 && (abs(p.y)<.39 || p.y<edge-.59));
  `:`
    if(kind<1.5) return p.x>.317 && p.x<4.46 && p.y<edge;
    if(kind<2.5) return p.y<edge && (n.z>-.25||p.z>1.13||abs(p.y)<.489);
    if(kind<4.5) return p.y<edge;
    return p.y<edge && (p.z>1.506 || (p.x>.295 && p.z>1.007 && (abs(p.y)<.353 || p.z>1.122)));
  `;
  mat.onBeforeCompile=function(shader,renderer){
    compiler.call(this,shader,renderer);
    Object.assign(shader.uniforms,{labSkin:state,accessPlane:cut});
    shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
    varying vec3 lPos,lNorm;`).replace('#include <project_vertex>',`#include <project_vertex>
    lPos=(modelMatrix*vec4(transformed,1.)).xyz; lNorm=mat3(modelMatrix)*normal;`);
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
    varying vec3 lPos,lNorm; uniform float labSkin;uniform vec3 accessPlane;
    bool removePanel(vec3 p,vec3 n,float kind,float edge){
      // The original packs batch cockpit metal and exterior fittings
      // together. Keep the seat pan, floor, switchgear and the far wall.
      if(kind>4.5 && kind<5.5){
        ${ad?`return p.y<-.188 && p.z>.207+(p.x-2.6)*.033 && (p.x<2.525 || p.x>3.298 || p.z>(p.x<2.84?.486:.308));`:`return p.y<edge;`}
      }
      ${ad?`
      if(kind>5.5&&kind<6.5&&p.x<3.72)return false;
      // Lift the upper fasteners with the removable wing-root skin.
      if(kind>5.5&&kind<6.5&&p.z>.97&&length(p.xy-vec2(6.16,0.))<.368)return p.y<edge||accessPlane.x>1.5;
      if(kind>3.5&&kind<4.5&&p.x>8.77){
        // Preserve the hinged controls. The near side of the fin and the
        // upper stabilizer skin separate along the fixed spars.
        if(p.x>10.804 || (p.x>10.237 && p.z>1.45 && p.z<2.03))return false;
        if(accessPlane.x>1.5)return true;
        return p.y<edge && (p.z>.985 || abs(p.y)<.061);
      }`:`
      // Preserve the entire fairing, locking collar, 49B marking and tail
      // light. The small removable fairing is carried on the aft fin post.
      if(p.x>4.154 && p.x<4.56 && length(vec2(p.y,p.z-1.5+.2*(p.x-4.16)))<.061)return false;
      if(kind>6.5 && p.x<2.29){
        if(p.x<.31)return accessPlane.x>1.5;
        return p.z>1.32 && p.z<1.46 && abs(p.y)>.198 && (p.y<edge || !gl_FrontFacing || accessPlane.x>1.5);
      }
      if(kind>5.5 && kind<6.5 && p.x<2.28){
        if(p.x>.588 && p.x<1.45 && p.z>1.40 && abs(p.y)>.073 && p.x<.924+.97*(p.z-1.43))return p.y<edge||accessPlane.x>1.5;
        if(p.x<.732&&p.x>.287&&p.z>1.038&&abs(p.y)>.039)return p.y<edge||accessPlane.x>1.5;
        if(p.x<.732&&p.x>.287&&p.z>1.34)return p.y<edge||accessPlane.x>1.5;
        if(p.x>.737 && p.z<1.555 && abs(p.y)<.30)return false;
      }
      `}
      ${ad?'':'if(p.x>2.318&&p.z>1.526&&p.x<4.263+.337*(p.z-1.54)&&kind>5.5)return p.y<edge || accessPlane.x>1.5||!gl_FrontFacing;'}
      if(kind>6.5)return p.x>${ad?'3.77':'2.29'}&&(p.y<edge||!gl_FrontFacing||accessPlane.x>1.5);
      if(accessPlane.x>1.5){
        if(kind<3.5)return true;
        if(kind<4.5)return ${ad?'(p.x<7.1&&p.x>3.8)':'true'};
        return p.z>${ad?'.28':'1.01'} && p.x>.38;
      }
      ${condition}
    }`).replace('#include <clipping_planes_fragment>',`#include <clipping_planes_fragment>
    ${ad?'':'if(lPos.x>3.83&&lPos.x<4.32&&labSkin<4.5&&length(lPos.yz-vec2(0.,1.198))<mix(.125,.073,smoothstep(4.12,4.303,lPos.x)))discard;'}
    ${ad?'':`
    // End the original skin and cockpit liner on the superellipse that
    // carries the inlet around the seat. Use the same bore for shadow rays.
    if(lPos.x>1.994&&lPos.x<2.516&&abs(lPos.z-1.164)<.136){
      float h=smoothstep(2.005,2.496,lPos.x);
      vec2 center=vec2(.4462-.201*h,1.135+.059*h);
      vec2 q=abs(vec2(abs(lPos.y),lPos.z)-center)/vec2(.076-.018*h,.076+.009*h);
      if(dot(q*q,sqrt(q))<1.017)discard;
    }`}
    if(abs(accessPlane.x)>.5 && labSkin>6.5 && !gl_FrontFacing)discard;
    if(accessPlane.x>.5&&lPos.x<accessPlane.z&&removePanel(lPos,lNorm,labSkin,accessPlane.y))discard;`);
    if(!depth)shader.fragmentShader=shader.fragmentShader.replace('#include <alphatest_fragment>',`
      #include <alphatest_fragment>
      if(abs(accessPlane.x)>.5&&labSkin<4.5&&!gl_FrontFacing)
        diffuseColor.rgb=${ad?'vec3(.216,.245,.193)':'vec3(.404,.223,.113)'};
      `).replace('#include <opaque_fragment>',`
      if(accessPlane.x>.5&&accessPlane.x<1.5&&labSkin<1.5){
        if(!gl_FrontFacing)outgoingLight*=.78;
        float rim=min(abs(lPos.y-accessPlane.y),lPos.y<accessPlane.y?abs(lPos.x-accessPlane.z):20.);
        if(rim<.0032)outgoingLight=mix(outgoingLight,vec3(.42,.113,.044),.74);
      }
      #include <opaque_fragment>`);
  };
}
// Pick out freshly cut edges, including the metalwork inside the model.
// Reuse the renderer's view-space plane. A derivative keeps the line
// legible in profile without turning it into a stripe when zoomed in.
function cutEdges(scene){
  const width={value:0},done=new Set();
  scene.traverse(o=>{
    const m=o.material;
    if(!o.isMesh||!m?.isMeshStandardMaterial||m.transparent||done.has(m))return;
    done.add(m);
    const compile=m.onBeforeCompile,key=m.customProgramCacheKey();
    m.customProgramCacheKey=()=>key+'-kerf';
    m.onBeforeCompile=function(sh,r){
      compile.call(this,sh,r);
      sh.uniforms.cutWidth=width;
      sh.fragmentShader=sh.fragmentShader.replace('#include <common>',
        '#include <common>\nuniform float cutWidth;').replace('#include <opaque_fragment>',`
        #if NUM_CLIPPING_PLANES > 0
        if(cutWidth>0.){
          float gap=clippingPlanes[0].w-dot(vClipPosition,clippingPlanes[0].xyz);
          float pixel=clamp(fwidth(gap),.00008,.009);
          float cap=max(cutWidth,1.03*pixel);
          float stripe=1.-smoothstep(cap*.67,cap+.53*pixel,gap);
          outgoingLight=mix(outgoingLight,vec3(.714,.039,.022)+outgoingLight*.19,stripe*.91);
        }
        #endif
        #include <opaque_fragment>`);
    };
  });
  return width;
}
export async function loadAircraft(stage,plant,mats,progress){
  const {scene,renderer,lite}=stage,ad=plant.twin;
  if(!stage.source)FINE.on=!lite;
  if(FINE.on)makeDetail(renderer);
  // Use the existing detailed cockpit on touch as well. The smaller meshes
  // decimate fine legends. Only select them for the lowest tier.
  const lod=stage.software||lite&&(navigator.hardwareConcurrency<=4||navigator.deviceMemory<=4)?'lo':'hi';
  let jet;
  if(stage.source){
    jet=new Jet();jet.sectionOnly=true;
    jet.addModel('display',stage.source.forInspection(jet));
  }
  else if(ad){jet=new Jet();await loadAD1(jet,lod,progress)}
  else jet=await loadJet(lod,undefined,progress);
  if(new URLSearchParams(location.search).has('test'))performance.mark('asset');
  const model=jet.active,body=model.model;
  if(model.lod==='lo')await engraving(model,ad);
  const cut={value:new T.Vector3(0,0,20)},depths=new Map(),painted=new Set();
  body.matrix.identity();body.matrixWorldNeedsUpdate=true;scene.add(body);
  // this page lays its own harness on the seat (cabin.js)
  if(model.empty)model.empty.removeFromParent();
  if(model.bare)model.bare.visible=true;
  const remove=[];
  body.traverse(o=>{if(o.isShadowProxy)remove.push(o)});
  for(const o of remove){o.geometry.dispose();o.removeFromParent()}
  clearPassages(body,ad);
  const seatLevels=ad?openSocket(model):null;
  const trim=ad?{AD1Seat:mats.clothBack,AD1Leather:mats.hidePiping,AD1Cockpit:mats.paintedTub}:
    {Katy_leather:mats.saddle,Katy_webbing:mats.webbing,Katy_interior:mats.greyGreen,Katy_panelblack:mats.dash};
  body.traverse(o=>{
    o.layers.set(0);
    if(!o.isMesh)return;
    if(trim[o.name])o.material=trim[o.name];
    const m=o.material;
    o.castShadow=!m.transparent&&!m.polygonOffset;
    o.receiveShadow=!m.transparent;
    // The game also renders kilometres of distant terrain. There is no
    // atmospheric scattering between the camera and a part in the studio.
    if(!m.userData.studio&&m.customProgramCacheKey().startsWith('world-')){
      const compile=m.onBeforeCompile;
      m.onBeforeCompile=function(shader,r){
        compile.call(this,shader,r);
        shader.fragmentShader=shader.fragmentShader.replace('if ( uBake < 0.5 ) gl_FragColor.rgb = apHazed( gl_FragColor.rgb, vWp );','');
      };
      m.userData.studio=true;
    }
    if(m.userData.envK)m.envMapIntensity=m.userData.envK;
    const k=kind(o.name,ad);
    if(!k)return;
    o.userData.skin=k;
    if(!painted.has(m)){skinShader(m,cut,k,ad,false);painted.add(m)}
    if(!depths.has(k)){
      const depth=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,side:T.DoubleSide});
      skinShader(depth,cut,k,ad,true);depths.set(k,depth);
    }
    o.customDepthMaterial=depths.get(k);
  });
  const hood=canopy(body,ad,mats,lite);
  const panel=livePanel(model,ad,false,mats,lite);
  panel.targets.push(...hood.targets);
  if(new URLSearchParams(location.search).has('test'))performance.mark('panel');
  const parts=install(stage,model,plant,mats,seatLevels);
  const gear=landing(stage,model,plant,mats);
  const edge=cutEdges(scene);
  const plane=new T.Plane(vec(0,1,0),50);
  if(!stage.source)renderer.clippingPlanes=[plane];
  function update(v,h){
    const slice=v.mode==='cutaway'&&v.axis;
    edge.value=slice&&v.edges?.00136:0;
    const opening=v.mode==='cutaway'&&!slice;
    cut.value.set(opening?(v.bare?2:1):slice?-1:0,0,v.reveal??20);
    if(slice){
      const f=v.depth;
      if(v.axis==='side')plane.setComponents(0,1,0,(.5-f)*(ad?1.85:1.34));
      if(v.axis==='top')plane.setComponents(0,0,-1,(ad?2.08:2.46)*(1-f));
      if(v.axis==='front')plane.setComponents(1,0,0,ad?.73-11.88*f:.588-5.74*f);
      if(v.reverse)plane.negate();
    }else plane.setComponents(0,0,1,20);
    jet.board(!!v.pilot&&v.mode==='exterior');
    jet.pose(0,{roll:plant.air.roll,pitch:plant.air.pitch,yaw:plant.air.yaw,throttle:plant.lever,
      parked:plant.active?0:1,sweep:plant.skew,flap:plant.flaps,brake:plant.brake});
    jet.uHeat.value=plant.nozzle;
    jet.uLamp.value=plant.powered&&plant.sw.nav&&plant.enabled('nav')?3:0;
    if(ad)model.parts.wing.pivot.visible=!(v.mode==='cutaway'&&v.hideWing);
    panel.update(plant);
    hood.update(plant.canopy,v.mode);
    parts.update(v,h,plane);gear.update(v);
  }
  function sight(){
    // Exterior views through the aft pipe or intake, including close-ups
    // from inside. A broadside photograph of a parked plane can still idle.
    const {x,y,z}=stage.cam.position;
    if(ad)return Math.hypot(Math.abs(y)-.66,z-.43)<.271+Math.abs(x-6.49)*.49;
    const inlet=x<2.11&&Math.hypot(Math.abs(y)-.437,z-1.135)<.24+Math.max(2.1-x,0)*.54;
    return inlet || x>2.7&&Math.hypot(y,z-1.198)<.34+Math.max(x-4.15,0)*.47;
  }
  const dress=(m,k)=>skinShader(m,cut,k,ad,true);
  return {jet,model,body,parts,panel,hood,gear,update,plane,cut,sight,dress};
}
