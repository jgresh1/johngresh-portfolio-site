import {T,Bench,group,vec,step,mix,sides,unitX,unitY,nacelle,CG,PI,clamp} from './shape.js';
import {brow} from './windscreen.js';
import {openPad} from './starter.js';
import {finishes} from './finish.js';
import {airframe} from './shell.js';
import {cockpit} from './cockpit.js';
import {installation,faceX,engineLength} from './installation.js';
import {landing} from './gear.js';
import {skeleton} from './structure.js';
import {fuelSystem} from './fuel.js';
import {sensors} from './payload.js';
import {services} from './services.js';
import {tailKit} from './tail.js';
import {makeEngine} from './engine.js';
import {loadExposure,loadBays,loadCabin} from './exposure.js';
import {jetEffects} from './hot-end.js';
import {fanInstances} from './batch.js';
import {wheelReservoirs} from './reservoirs.js';
import {seatPad} from './chair.js';
import {crew} from './suit.js';

function* trimCabin(b,root){
  const cabin=group(root,'Flight crew'),pilots=group(cabin,'Crew'),set=[];
  brow(b,cabin);
  for(const rear of [false,true]){
    const x=rear?7.573:6.349;
    const seat=group(cabin,'Ejection seat',x,0,0);
    yield;
    const pilot=yield* crew(b,group(pilots,'Seat',x,0,0),rear);
    set.push(pilot);
    seatPad(b,seat,rear);
    b.cover(seat,'black',[.073,0,.671],[.157,.387,.719],.042);
    b.cover(seat,'seat',[-.095,0,.576],[.162,.368,.662],.042);
    b.box(seat,'mag',[-.47,0,.132],[1.02,.858,.071]);
    b.box(seat,'black',[rear?-.71:-.89,0,.554],[.111,.786,.395]);
    b.cover(seat,'dash',[rear?-.71:-.906,0,.808],[.125,.406,.173],.049);
    for(const s of sides){
      b.box(seat,'black',[-.541,s*.33,.221],[.681,.15,.154]);
      b.rod(seat,'mag',[.127,s*.17,.297],[.127,s*.17,1.046],.028,.023);
    }
  }
  return {cabin,pilots,update(p,v){pilots.visible=!!v.crew;if(pilots.visible)for(const a of set)a.update(p)}};
}
// Both J58s have independent motion, wear state and ignition uniforms, but
// matching geometry can be uploaded once for the pair.
function shareMeshes(first,second){
  const source=[],copy=[];
  first.traverse(m=>{if(m.isMesh)source.push(m)});
  second.traverse(m=>{if(m.isMesh)copy.push(m)});
  if(source.length!==copy.length)return;
  for(let i=0;i<copy.length;i++){
    const a=source[i],b=copy[i];
    if(a.material.name==='Induction'||a.geometry.attributes.position.count!==b.geometry.attributes.position.count||a.name!==b.name||a.geometry===b.geometry)continue;
    b.geometry.dispose();b.geometry=a.geometry;
  }
}
export const standardView=()=>({mode:'cutaway',side:-1,bare:false,frames:true,route:'',axis:'',reverse:false,depth:.5,edges:true,openEngine:true,
  section:0,oiling:false,spread:0,unit:0,sensor:0,gear:0,install:false,service:false,crew:false,hands:false,flow:false,explode:false,
  fuelZone:'',dumpTest:false,coverOff:false,coverLift:0,study:'canopy',lamp:'studio',azimuth:229,periscope:0,raised:false,unlatched:false,hatchLift:0,lookAft:false,lookAngle:0,rear:false,station:'panel',bay:'',guide:false,hint:'',labels:true,spin:false,drag:false,sub:'',power:'both',isolate:false,hideWing:false});

// Construct only the requested assemblies for the first frame. Remaining
// components can be built between frames and share exactly the same hooks
// with the cinema, ground inspector and in-flight aircraft.
// `near` is the game's close model: the flight build, with the skin and the wheels in the inspector's lighter detail.
export function createBlackbird({parent,lite=false,flight=false,near=false,refresh,ready}={}){
  const root=group(parent,'SR-71A • 17972'),plane=group(root,'Airframe'),m=finishes(lite,flight,ready);
  const b=new Bench(m,lite,flight);b.near=near;
  const systems=group(root,'Aircraft systems');
  const parts={root,plane,systems,m,b,engines:[null,null],units:[],nozzles:[],sync:[],effect:[]};
  const have=new Set();
  // Every part is made in steps, so that a page that is being looked at can draw between them. build() makes one at a
  // stroke, and finishes one that was under way.
  const under=new Map();
  const build=key=>{
    if(have.has(key))return;
    for(const _ of steps(key));
    return parts[key];
  };
  const steps=key=>{
    if(have.has(key))return [].values();
    if(!under.has(key))under.set(key,making(key));
    return under.get(key);
  };
  const making=function*(key){
    const close=near&&(key==='shell'||key==='gear');
    // the cabin of the close model: the flight build's shapes, with the panel finished as the inspector has it
    b.desk=near&&key==='pit';
    if(close){b.flight=false;b.lite=true}
    if(!flight&&(key==='gear'||key==='services'))parts.dewars??=wheelReservoirs(b,systems);
    if(key==='shell'){
      parts.shell=yield* airframe(b,plane);
      parts.tail=yield* tailKit(b,plane);yield;
      if(flight){
        b.flight=true;b.lite=lite;
        parts.trim=yield* trimCabin(b,plane);
      }
    }else if(key==='gear'){
      parts.gear=yield* landing(b,plane);
    }else if(key==='pit'){
      parts.pit=yield* cockpit(b,plane);
    }else if(key==='installation'){
      for(const i of [0,1]){
        b.cavity=16;
        const unit=yield* installation(b,root,i);
        const plume=jetEffects(b,unit.passage,faceX+engineLength,i);
        parts.effect.push(plume);parts.units.push(unit);
        yield* b.flushing();b.cavity=0;parts.sync.push(fanInstances(unit.doors),fanInstances(unit.petals));yield;
      }
    }else if(key==='engine0'||key==='engine1'){
      const i=+key.at(-1),twin=parts.engines[1-i];
      b.cavity=32;
      const engine=makeEngine(b,root,i);
      b.flush();b.cavity=0;parts.engines[i]=engine;parts.nozzles[i]=fanInstances(engine.outer.moving);
      if(twin)shareMeshes(twin.root,engine.root);
      else if(typeof window!=='undefined')parts.exposure=loadExposure(engine,lite,refresh);
    }else if(key==='frame'){
      build('shell');parts.frame=skeleton(b,systems,parts.shell);
    }else if(key==='fuel'){
      parts.fuel=fuelSystem(b,systems);
    }else if(key==='sensors'){
      parts.sensors=sensors(b,systems);
    }else if(key==='services'){
      build('frame');parts.services=services(b,systems,parts.frame);
    }else throw Error('Unknown assembly '+key);
    b.exposed=(key==='gear'||key==='pit')&&!flight;
    yield* b.flushing();
    if(b.exposed&&typeof window!=='undefined'){
      if(key==='gear')parts.bayLight=loadBays(parts.gear,lite,refresh);
      else parts.cabinLight=loadCabin(parts.pit,lite,refresh);
    }
    b.exposed=b.desk=false;have.add(key);under.delete(key);
    b.flight=flight;b.lite=lite;
  };
  const all=['shell','installation','gear','pit','engine0','frame','fuel','sensors','services','engine1'];
  function request(v){
    if(flight)return ['shell','installation','gear'];
    if(v.bay==='gear')return ['gear'];
    if(v.bay==='sensors')return ['sensors'];
    if(v.mode==='cockpit')return ['shell','pit'];
    if(v.route==='linkage'&&v.isolate)return ['frame'];
    if(v.route&&v.isolate)return v.route==='fuel'?['fuel']:v.route==='structure'?['frame','installation']:v.route==='power'?['sensors','services']:['services'];
    if(v.mode==='engine')return ['engine'+v.unit,...(v.install?['installation']:[])];
    const base=['shell','installation','gear','pit','sensors'];
    if(v.mode==='exterior')return openPad(v,v.unit)?[...base,'engine'+v.unit]:base;
    return [...base,'fuel','frame','services','engine'+(+ (v.side===1)),...(v.bare||v.axis?['engine'+(+ (v.side!==1))]:[])];
  }
  const focus=vec();
  function update(p,v,cam){
    const {shell,gear,pit,tail,trim,frame,fuel,sensors,services}=parts;
    const engine=v.mode==='engine',seat=v.mode==='cockpit',cut=v.mode==='cutaway',full=cut&&!v.bay;
    if(b.packed){
      const u=b.packed.userData;
      u.enclosed.value=engine||full?0:1;
      u.covered.value=engine&&v.section||full&&(v.openEngine||v.axis)?0:1;
      u.piped.value=engine&&v.service&&!v.section?.08:1;
    }
    const isolate=full&&!!v.route&&v.isolate;
    plane.visible=!engine&&!isolate;systems.visible=!engine;
    const nearX=cam?cam.position.x:14;
    const far=!!cam&&cam.position.distanceToSquared(focus.set(6.7,0,.79))>256;
    if(!engine){
      shell?.update(p,v);
      for(const kit of [frame,fuel,sensors,services,parts.dewars])kit?.update(p,v);
    }
    if(plane.visible){
      gear?.update(p,v);
      tail?.update(p,v);
      if(trim){
        trim.cabin.visible=!seat;
        trim.update(p,v);
      }
      if(pit){
        const need=!flight||seat;
        pit.section.visible=need;
        if(need)pit.update(p,v);
        // No switches or live displays are lost in the cockpit. Outside,
        // the closed sills occlude the control pedestals at long range.
        if(pit.section.visible){
          for(const {g} of pit.sets)for(const o of g.children){
            if(/^(Pilot |Aft )(left|right)$/.test(o.name))o.visible=!far||seat||full&&!!v.axis;
          }
        }
      }
    }
    const blocked=seat||!!v.bay||isolate;
    const near=+(v.side===1);
    for(let i=0;i<2;i++){
      const unit=parts.units[i],jet=parts.engines[i],e=p.engines[i],hide=full&&v.hideWing&&i===near;
      const selected=engine&&v.unit===i;
      // Sight down a duct or close to the cowl. Orbiting broadside does
      // not need the turbine disassembled behind two opaque pressure walls.
      const along=cam&&Math.hypot(cam.position.y-sides[i]*unitY,cam.position.z-.37);
      const inspect=cam&&along<2.12+.27*Math.max(0,Math.abs(nearX-23.29)-4.9);
      const uncovered=openPad(v,i);
      const exposed=full&&(i===near||v.bare||v.axis);
      const detailed=!!jet&&!blocked&&!hide&&(selected||exposed||uncovered||!engine&&inspect);
      if(unit){
        unit.update(p,v);
        unit.unit.visible&&=!blocked&&!hide;
        if(isolate&&v.route==='structure'){
          unit.unit.visible=unit.frames.visible=true;
          for(const part of [...unit.panels,...unit.ducts,...unit.ejectors,unit.inlet,unit.passage])part.visible=false;
        }else if(unit.unit.visible){
          unit.passage.visible=!detailed;unit.frames.visible&&=!!exposed||engine||uncovered;
          if(!detailed)parts.effect[i].update(e);
        }
      }
      if(jet){
        jet.update(p,v,detailed);
        if(jet.root.visible){
          parts.nozzles[i]();
          if(!selected&&!exposed&&!uncovered){
            jet.oil.body.visible=false;
            for(const h of [...jet.cases,...jet.can])h.visible=false;
          }
        }
      }
    }
    if(!blocked)for(const sync of parts.sync)sync();
    return parts;
  }
  function dispose(){
    parts.exposure?.cancel();parts.bayLight?.cancel();parts.cabinLight?.cancel();
    const resources=new Set();
    root.traverse(o=>{
      if(!o.isMesh&&!o.isLine)return;
      resources.add(o.geometry);resources.add(o.material);
      if(o.material?.map)resources.add(o.material.map);
      if(o.isInstancedMesh)resources.add(o);
    });
    for(const tex of [m.grain,m.patina,m.stencils,m.tyreInk?.map,m.clearFuel])resources.add(tex);
    for(const obj of resources)obj?.dispose?.();
    root.removeFromParent();
  }
  return {parts,root,m,b,all,have,build,steps,request,ensure(v){for(const k of request(v))build(k)},update,dispose};
}
