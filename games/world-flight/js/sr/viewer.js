import {serviceOil} from './lubrication.js';
import {studio} from '../lab/studio.js';
import {el,put,glyph,on,rpm,celsius,soundBank} from '../lab/instrumentation.js';
import {T,clamp,D} from './shape.js';
import {Blackbird,sonic,startPlan,keys} from './systems.js';
import {standardView,createBlackbird} from './aircraft.js';
import {section,footprint} from './section.js';
import {closeView} from './pose.js';
import {cameraRig} from './camera.js';
import {annotations} from './marks.js';
import {studioUI,stations,modes,routes,valueOf} from './interface.js';
import {showroom} from './showroom.js';
import {studies,engineStudies,lighting,lightRig,lightFor,wheelStudy} from './surface.js';
import {events} from './input.js';
import {stillCamera} from './photograph.js';

const q=new URLSearchParams(location.search);
const mark=q.has('test')?name=>performance.mark(name):()=>{};
mark('viewer');
let session;
try{session=window.frameElement?.simSession}catch{}
const flight=session?.flight;
const p=session?.plant?.id==='sr71'?session.plant:new Blackbird();
const v=standardView(),startMode=q.get('view')||q.get('inspect');
v.mode=modes.includes(startMode)?startMode:'exterior';
v.side=q.get('side')==='right'?1:-1;
v.unit=q.get('unit')==='1'?1:0;
v.crew=!!flight||q.get('crew')==='1';v.quality=['high','lite'].includes(q.get('quality'))?q.get('quality'):'auto';
v.labels=q.get('labels')==='1'||v.mode!=='exterior'&&q.get('labels')!=='0';
v.lesson=false;v.roll=false;
if(v.mode==='exterior'&&studies.some(([k])=>k===q.get('surface'))){
  v.sub='finish';v.study=q.get('surface');v.labels=false;
  if(v.study==='helmet'&&q.get('crew')!=='0')v.crew=true;
  if(!flight)for(const key of ['canopy','rear'])if(q.get(key)==='open'){p.sw[key]=true;p[key]=1}
  if(v.study==='scope'){v.lookAft=q.get('aft')==='1';v.raised=v.lookAft||q.get('raised')==='1';v.periscope=+v.raised}
  if(!flight&&v.study==='starter')v.uncovered=q.get('cover')==='off';
  if(!flight&&v.study==='refuel'&&q.get('port')==='open'){p.sw.door=true;p.refuel=1}
  if(!flight&&v.study==='chute'&&q.get('hatch')==='open'){v.unlatched=true;v.hatchLift=1}
  v.lamp=q.get('light');const light=lightFor(v);
  v.lamp=light[0];v.azimuth=q.has('angle')&&Number.isFinite(+q.get('angle'))?clamp(+q.get('angle'),0,360):light[2];
}
let savedEngine;
function engineSurface(key){
  const item=engineStudies.find(([k])=>k===key);
  if(!item)return;
  if(!savedEngine){
    savedEngine={};
    for(const k of ['study','lamp','azimuth','section','labels','side','install','flow','explode','spread','service','oiling','sub'])savedEngine[k]=v[k];
    v.lamp='studio';v.azimuth=229;
  }
  Object.assign(v,{study:key,sub:'finish',section:item[3],labels:false,spin:false,side:-1,install:false,flow:false,explode:false,spread:0,service:false,oiling:false});
}
function restoreEngine(){
  if(savedEngine){Object.assign(v,savedEngine);savedEngine=null}
}
if(v.mode==='engine'){
  v.section=clamp(parseInt(q.get('section'),10)||0,0,2);
  v.install=q.has('inlet')&&v.section!==2;v.flow=q.has('flow');
  if(q.get('oil')==='1'){v.oiling=true;v.install=v.flow=false;v.section=2}
  if(engineStudies.some(([k])=>k===q.get('surface'))){
    v.section=0;
    engineSurface(q.get('surface'));
    if(['sun','edge'].includes(q.get('light')))v.lamp=q.get('light');
    v.azimuth=q.has('angle')&&Number.isFinite(+q.get('angle'))?clamp(+q.get('angle'),0,360):lightFor(v)[2];
  }
}
if(v.mode==='cutaway'){
  if(['sensors','gear'].includes(q.get('bay')))v.bay=q.get('bay');
  if(v.bay==='gear')v.gear=clamp(parseInt(q.get('gear'),10)||0,0,2);
  if(v.bay==='sensors')v.sensor=clamp(parseInt(q.get('sensor'),10)||0,0,2);
  if(routes.includes(q.get('route'))){v.route=q.get('route');v.sub='trace';v.isolate=q.get('isolate')!=='0';v.bay=''}
  if(v.route==='fuel'&&['cell3','cell6','cell7'].includes(q.get('detail'))){
    v.fuelZone=q.get('detail');v.isolate=true;v.coverOff=q.get('cover')==='open';v.coverLift=+v.coverOff;
  }
  if(v.route==='fuel'&&['valve','outlet'].includes(q.get('detail'))){
    v.fuelZone=q.get('detail');v.dumpTest=q.get('cycle')==='1';
  }
  if(['front','side','top'].includes(q.get('slice'))){v.axis=q.get('slice');v.bay=v.sub='';v.depth=sliceDepth(v.axis)}
}
if(v.mode==='cockpit'){
  v.rear=q.has('rso');
  if(stations.includes(q.get('station')))v.station=q.get('station');
  v.macro=q.get('detail')||'';
  if(!closeView(v))v.macro='';
}
const holdingBay=()=>v.bay==='gear'||v.mode==='exterior'&&v.sub==='finish'&&wheelStudy(v.study);
function holdTravel(x){
  v.holdGear=true;p.gear=clamp(x);
  if(p.gear===0||p.gear===1)p.sw.gear=p.gear===1;
  if(v.roll){v.roll=false;setMach(0,0)}
}
if(!flight&&holdingBay()&&q.has('travel')&&Number.isFinite(+q.get('travel')))holdTravel(+q.get('travel')/100);
const sound=soundBank(),cv=el('view'),ui=studioUI(p,v,session);
const frame=()=>new Promise(requestAnimationFrame);
// A frame callback can be held by the graphics driver during a cold
// WebGL startup. Yield to the browser between kits without tying the CPU
// builder to that first GPU fence.
const yieldBuild=()=>new Promise(r=>setTimeout(r,0));
let st,inst,rig,photo,illuminate,show,kerf,floor,marks,ready=false,dead=false,dirty=true,shadowDirty=true,resizeDirty=false;
let timer,revision=0,lesson=null,frameAt=0,readAt=0,drawAt=0,litAt=0,rate=1,refineAt=0,smoothed=.02,cycles=0;
const redraw=(sh=false)=>{dirty=true;shadowDirty||=sh};
function note(msg){
  if(!msg)return;
  const node=el('notice');clearTimeout(timer);put(node,msg);node.hidden=false;
  timer=setTimeout(()=>node.hidden=true,2300);
}
function sync(){
  if(!flight)return;
  flight.input.throttle=p.lever;flight.spool=p.power;flight.fuelUsed=p.used;
}
function prepare(){
  const before=inst.have.size;
  inst.ensure(v);
  if(v.mode==='exterior'&&(p.refuel>.001||p.sw.door))inst.build('fuel');
  if(inst.have.size!==before)kerf.prepare();
}
function finish(){
  v.hint='';v.lesson=false;lesson=null;el('startGuide').hidden=true;
}
function follow(force=false){
  if(!v.lesson)return;
  const step=p.next(),changed=force||!lesson||lesson.i!==step.i;
  lesson=step;
  const e=p.engines[+(step.k==='start1')];
  const target=inst.parts.pit.controls.items.find(t=>!t.rear&&step.k===t.k);
  v.hint=target?.k||'';
  const box=el('startGuide');
  box.hidden=false;box.classList.toggle('complete',!!step.done);
  put(el('stepNo'),step.done?'✓':step.i+1+' / '+startPlan.length);
  put(el('instruction'),step.done?'Both engines at idle':step.notice);
  put(el('reading'),step.done?'Inspect engines →':step.wait?rpm(e)+' · '+celsius(e.egt):
      (target?.view==='left'?'Left':'Right')+' console · '+p.bus.toFixed(1)+' V');
  if(!changed)return;
  if(step.done){v.station='panel';refresh(true,true);return}
  if(target){
    v.rear=false;v.station=target.view;
    refresh(false);
    const s=v.station==='left'?-1:1;
    const center=v.hint==='oxygen'?5.621:v.hint.startsWith('gen')?5.934:5.691;
    const arm=st.cam.aspect<.9?[.055,-s*.009,.404]:[.077,-s*.074,.419];
    rig.home(true,[[center,s*.342,.284],arm,.479,68,true]);
    redraw(true);
  }
}
function refresh(recenter=false,instant=false,rebuild=true){
  prepare();ui.tools();
  if(rebuild)marks.rebuild();
  if(recenter)rig.home(instant);else rig.margins();
  kerf.update();redraw(true);
  el('tip').hidden=true;
}
// A ground-only rig test. Never carry its temporary inputs into flight.
let saved,started=0;
function exercise(on){
  if(on&&!flight&&v.route==='linkage'){
    if(v.exercise)return;
    const {pitch,roll,yaw}=p.air;
    saved={pitch,roll,yaw};started=p.elapsed;v.exercise=true;
  }else{
    if(saved)Object.assign(p.air,saved);
    saved=null;v.exercise=false;
  }
  redraw(true);
}
function clearExtras(){
  restoreEngine();exercise(false);
  if(v.roll&&!flight){v.roll=false;p.air.speed=0;p.air.ground=true}
  v.lookAft=false;v.macro='';v.fuelZone='';v.dumpTest=false;v.coverOff=false;v.coverLift=0;
  v.bay=v.route=v.axis=v.sub='';v.explode=false;v.spread=0;v.spin=false;v.hideWing=false;
  v.bare=false;v.frames=true;v.isolate=false;v.reverse=false;v.depth=.5;
}
function change(mode,overrides={}){
  if(!modes.includes(mode))return;
  el('notice').hidden=true;
  const previous=v.mode;
  finish();clearExtras();v.mode=mode;
  v.labels=mode!=='exterior';
  Object.assign(v,{section:0,oiling:false,flow:false,install:false,service:false,rear:false,station:'panel',guide:false},overrides);
  if(!el('drawer').hidden&&innerWidth<=1060)ui.drawer();
  refresh(true,previous!==mode||mode==='cockpit');
  cv.focus({preventScroll:true});
}
const guard=k=>flight&&['canopy','rear','cart'].includes(k);
function operate(k,dir=1){
  if(guard(k)){note('Locked during flight');return}
  if(flight&&k==='gear'&&p.air.ground&&p.sw.gear){note('Weight on wheels');return}
  p.pressed=k;p.lastPress=p.elapsed;
  if(k==='gear')v.holdGear=false;
  const msg=p.operate(k,dir);
  if(k==='canopy'&&v.lookAft){v.lookAft=false;ui.tools();rig.home(true)}
  if(v.sub==='finish'&&v.study==='pair'&&(k==='canopy'||k==='rear')&&p.sw[k])rig.home(false);
  if(k==='door'&&v.mode==='exterior'&&!inst.have.has('fuel'))prepare();
  if(flight&&k==='gear')flight.gearMode=p.sw.gear?'down':'up';
  if(msg)note(msg);
  else if(v.sub==='finish'&&(k==='landing'||k==='nav')&&p.sw[k]&&!p.sw.master&&!p.powered)note('Turn on Battery to power the lights');
  else if(v.mode==='cockpit'&&!v.lesson)note([keys[k],valueOf(p,k)].filter(Boolean).join(' · '));
  sound.click();sync();redraw(true);
  ui.tools();
  if(v.lesson)follow();
  if(k==='chute'&&v.mode==='exterior'){
    marks.dismiss();rig.home();
  }
}
function setMach(mach,h=p.air.alt){
  if(flight)return;
  p.air.alt=h;p.air.speed=sonic(h)*mach;p.air.mach=mach;
  p.air.ground=h<1&&mach<.33;
}
function setLevel(k,val){
  if(v.exercise&&['pitch','roll','yaw'].includes(k))exercise(false);
  if(k==='depth'){v.depth=val;kerf.update()}
  else if(k==='travel'&&!flight&&holdingBay())holdTravel(val);
  else if(k==='azimuth')v.azimuth=val;
  else if(k.startsWith('throttle'))p.throttle(val,k==='throttle'?-1:+k.at(-1));
  else if(k.startsWith('spike')){
    const i=+k.at(-1);p.sw['inlet'+i]=false;p.engines[i].manual=val;
  }else if(k==='trim'||k==='yawTrim')p[k]=val;
  else if(typeof p.sw[k]==='number')p.sw[k]=val;
  else if(!flight){
    if(k.startsWith('fill'))serviceOil(p.engines[+k.at(-1)].lube,val);
    else if(k==='mach')setMach(val);
    else if(k==='alt')setMach(p.air.mach,val);
    else if(k==='load')p.setFuel(val);
    else if(['heading','bank','theta'].includes(k))p.air[k]=val*D;
    else if(['pitch','roll','yaw','vs','g'].includes(k))p.air[k]=val;
  }
  sync();ui.live();redraw(true);
}
function both(){
  for(let i=0;i<2;i++)note(p.start(i));
}
function testAir(cruise){
  if(flight)return;
  finish();
  if(cruise){
    if(!p.fuel)p.setFuel(.68);
    p.sw.gear=p.sw.chute=p.sw.canopy=p.sw.rear=false;
    p.sw.bypass0=p.sw.bypass1=0;
    p.sw.inlet0=p.sw.inlet1=p.sw.burner0=p.sw.burner1=p.sw.ign0=p.sw.ign1=true;
    p.sw.pitot=p.sw.navPower=p.sw.align=p.sw.oxygen=p.sw.cool=p.sw.record=p.sw.image=p.sw.nav=true;
    setMach(3.2,24384);p.throttle(1);both();note('Mach 3.2 · 80,000 ft test');
  }else{
    p.sw.gear=true;v.roll=false;setMach(0,0);p.throttle(0);note('Ground test · Idle');
  }
}
function reset(){
  if(flight)return;
  exercise(false);finish();Object.assign(p.air,new Blackbird().air);p.setFuel(.68);p.reset();v.roll=false;v.holdGear=false;
}
function sliceDepth(axis){
  return axis==='front'&&v.route?({fuel:16.272,power:7.313,hydraulic:25.183,linkage:27.741,air:12.271,structure:16.37})[v.route]/32.741:.5;
}
function route(k){
  clearExtras();v.route=k;v.sub='trace';v.isolate=!!k;
  if(k==='linkage')exercise(true);
  if(['hydraulic','air','fuel'].includes(k))v.hideWing=true;
  refresh(true,true);
}
function part(o){
  if(!o)return;
  const a=o.action;
  marks.dismiss();
  if(a==='engine'){change('engine',{unit:+(v.side===1)});return}
  if(a==='inlet'){v.install=true;v.section=1;refresh(true,true);return}
  if(a==='section'){v.section=1;refresh(true);return}
  if(a==='ports'){operate('bypass'+v.unit);note('Aft bypass · '+valueOf(p,'bypass'+v.unit));return}
  if(a==='flow'){v.section=1;v.flow=true;refresh(true);return}
  if(a==='tank'){
    p.sw.gauge=+o.key.slice(4)+1;note('Tank '+o.name.split(' ')[1]+' selected');redraw();return;
  }
  if(a==='core'){v.install=false;v.section=2;refresh(true);return}
  if(a==='shell'){v.section=0;refresh(true);return}
  const sub={fuel:'fuel',electrical:'power',hydraulics:'hydraulic',air:'air',structure:'structure'};
  if(sub[a])return route(sub[a]);
  if(a==='chute'||a==='refuel'||a==='deploy')return operate(a==='deploy'?'gear':a==='refuel'?'door':a);
  if(a==='power'||a==='airdata'||a==='services')return act('tab-'+({power:'engines',airdata:'air',services:'systems'})[a]);
  if(a==='gear')v.gear=v.side<0?1:2;
  return act(a);
}
function act(cmd){
  if(photo?.command(cmd))return;
  if(cmd==='manual'||cmd==='focused'){
    if(v.spin){v.spin=false;on('spin',false)}
    redraw(true);return;
  }
  if(cmd==='fly'||cmd==='leave'){
    exercise(false);sync();
    if(cmd==='leave'&&session?.close)session.close();
    else if(session?.fly)session.fly();
    else location.href=new URL('./?plane=sr71&film=0',document.baseURI).href;
    return;
  }
  if(cmd.startsWith('focus-')){
    if(!v.labels){v.labels=true;ui.tools();marks.rebuild()}
    marks.focus(cmd.slice(6));return;
  }
  if(cmd==='manualTest'){exercise(false);return act('tab-air')}
  if(cmd==='part')return part(marks.selection);
  if(cmd==='dismiss'){marks.dismiss();redraw();return}
  if(cmd==='help'){
    const dialog=el('help');if(dialog.open)dialog.close();else dialog.showModal();
    return;
  }
  if(cmd==='audio'){
    const onOff=sound.toggle(p),b=document.querySelector('[data-cmd="audio"]');
    b.innerHTML=glyph(onOff?'sound':'silent');on('audio',onOff);return;
  }
  if(cmd==='lid'&&!flight){v.uncovered=!v.uncovered;refresh(false,false,false);return}
  if(cmd==='otherPad'){v.unit=1-v.unit;refresh(true,true);return}
  if(cmd==='padBench'){change('engine');engineSurface('drive');refresh(true,true);return}
  if(cmd==='outletInside')return change('cutaway',{sub:'trace',route:'fuel',isolate:true,hideWing:true,fuelZone:'outlet',labels:false});
  if(cmd==='outletSkin')return change('exterior',{sub:'finish',study:'outlet'});
  if(v.route==='fuel'&&cmd==='dumpTest'){
    v.dumpTest=!v.dumpTest;
    if(v.dumpTest)note('Dry flow test · fuel quantity unchanged');
    const home=!v.fuelZone&&!marks.selection&&v.dumpTest;
    if(home)v.fuelZone='outlet';
    refresh(home,false,false);return;
  }
  if(v.route==='fuel'&&cmd.startsWith('line-')){
    const k=cmd.slice(5);
    v.fuelZone=k===v.fuelZone?'':k;v.isolate=true;
    if(v.fuelZone.startsWith('cell'))v.dumpTest=false;
    else{v.coverOff=false;v.coverLift=0}
    refresh(true,true);return;
  }
  if(cmd==='opticInside')return change('cutaway',{bay:'sensors',sensor:v.study==='tracker'?1:v.study==='oblique'?2:0});
  if(cmd==='hatch'&&!flight&&!p.sw.chute){
    v.unlatched=!v.unlatched;
    ui.tools();redraw(true);return;
  }
  if(cmd==='scopeRaise'){
    v.raised=!v.raised;
    if(!v.raised)v.lookAngle=0;
    ui.tools();redraw(true);return;
  }
  if(cmd==='returnPilot')return change('cockpit',{station:'seat'});
  if(cmd==='pilotScope'||cmd==='eyepiece'){
    const look=cmd==='pilotScope'||!v.lookAft;
    if(look&&(p.canopy>.001||p.sw.canopy)){
      note('Close the pilot canopy to use the periscope');
      if(cmd==='pilotScope')change('exterior',{sub:'finish',study:'scope'});
      return;
    }
    if(look){v.raised=true;v.periscope=1;v.lookAngle=0}
    if(cmd==='pilotScope')return change('exterior',{sub:'finish',study:'scope',lookAft:true});
    v.lookAft=look;v.spin=false;refresh(true,true);return;
  }
  if(cmd.startsWith('sight-')&&v.lookAft){
    v.lookAngle=cmd==='sight-zero'?0:cmd==='sight-left'?-.273:.273;
    rig.home(false);redraw(true);return;
  }
  if(v.mode==='engine'&&(cmd==='engineSurfaces'||cmd==='surfaceClose'||cmd.startsWith('study-'))){
    marks.dismiss();v.spin=false;on('spin',false);
    if(cmd==='surfaceClose')restoreEngine();else engineSurface(cmd==='engineSurfaces'?'face':cmd.slice(6));
    refresh(true,true);return;
  }
  if(v.mode==='exterior'&&(cmd==='surfaces'||cmd==='surfaceClose'||cmd.startsWith('study-'))){
    const leave=cmd==='surfaceClose';v.lookAft=false;
    marks.dismiss();v.labels=false;v.spin=false;on('spin',false);
    const key=cmd.slice(6);
    if(studies.some(([k])=>k===key))v.study=key;
    if(key==='helmet')v.crew=true;
    if(key==='seat')v.crew=false;
    v.sub=leave?'':'finish';
    // Cut directly across widely separated stations so a move never
    // travels through a nacelle or the pressure cabin.
    refresh(true,true);return;
  }
  if(cmd.startsWith('lamp-')&&v.sub==='finish'){
    const light=lighting.find(([k])=>k===cmd.slice(5));
    if(light){v.lamp=light[0];v.azimuth=light[2];ui.tools();redraw(true)}
    return;
  }
  if(cmd==='fullScreen'){
    const doc=document;
    (doc.fullscreenElement?doc.exitFullscreen():doc.documentElement.requestFullscreen?.())?.catch(()=>note('Fullscreen is unavailable'));return;
  }
  if(cmd==='controls'||cmd.startsWith('tab-')){
    ui.drawer(cmd==='controls'?'':cmd.slice(4));resizeDirty=true;return;
  }
  if(cmd==='home'){
    marks.dismiss();v.spin=false;on('spin',false);if(v.lookAft)v.lookAngle=0;rig.home(v.mode==='cockpit');redraw(true);return;
  }
  if(cmd==='spin'){v.spin=!v.spin;if(v.spin)rig.settle();on('spin',v.spin);redraw();return}
  if(cmd==='closer'||cmd==='further'){rig.zoom(cmd==='closer'?.739:1.382);redraw();return}
  if(cmd.startsWith('sw-'))return operate(cmd.slice(3));
  if(cmd==='cockpit'||cmd==='engine'||cmd==='cutaway')return change(cmd);
  if(cmd==='rso')return change('cockpit',{rear:true});
  if(cmd==='full')return change('cutaway');
  if(cmd==='gear'||cmd==='sensors')return change('cutaway',{bay:cmd,gear:cmd==='gear'?v.gear:0});
  if(cmd.startsWith('route-')){
    const r=cmd.slice(6);
    if(v.mode!=='cutaway')change('cutaway');
    if(innerWidth<=1060&&!el('drawer').hidden)ui.drawer();
    return route(v.route===r?'':r);
  }
  if(cmd.startsWith('sub-')){
    const k=cmd.slice(4);
    if(v.route&&k!=='trace'){exercise(false);v.route='';v.fuelZone='';v.dumpTest=false;v.coverOff=false;v.coverLift=0;v.isolate=false;v.hideWing=false;v.sub=k;refresh(true);return}
    v.sub=v.sub===k?'':k;ui.tools();rig.refit();redraw();return;
  }
  if(cmd.startsWith('slice-')){
    const key=cmd.slice(6);
    if(!v.route)clearExtras();
    v.axis=key;v.depth=sliceDepth(key);
    v.reverse=false;refresh(true);return;
  }
  if(cmd==='cold'){
    if(flight||v.mode!=='cockpit')return;
    if(v.lesson){finish();refresh(true,true);return}
    v.macro='';reset();p.preview=false;v.guide=false;v.lesson=true;v.rear=false;follow(true);return;
  }
  if(cmd==='locate')return lesson?.done?change('engine',{section:1}):follow(true);
  if(cmd.startsWith('detail-')&&v.mode==='cockpit'){
    const key=cmd.slice(7);
    v.macro=v.macro===key?'':key;
    if(!closeView(v))v.macro='';
    refresh(true,true);return;
  }
  if(cmd==='crewSeat'||cmd.startsWith('station-')){
    v.macro='';finish();if(cmd==='crewSeat'){v.rear=!v.rear;v.station='panel'}
    else v.station=cmd.slice(8);
    refresh(true,true);return;
  }
  let recenter=false,instant=false,rebuild=true;
  const idx=+cmd.at(-1);
  if(v.oiling&&['section','core','inlet','explode','flow','service'].includes(cmd)){
    v.oiling=false;v.section=0;
  }
  if(cmd.startsWith('run-')){
    const e=p.engines[idx];if(e.start||e.lit)p.stop(idx);else note(p.start(idx));
    sound.click();rebuild=false;
  }else if(cmd.startsWith('restart-'))return operate('reset'+idx);
  else if(cmd.startsWith('gear-')){v.gear=idx;recenter=instant=true}
  else if(cmd.startsWith('sensor-')){v.sensor=idx;recenter=instant=true}
  else switch(cmd){
    case 'reset':reset();note('Simulation reset');recenter=instant=true;break;
    case 'preview':p.preview=!p.preview;rebuild=false;break;
    case 'both':both();rebuild=false;break;
    case 'powercut':p.stop(0);p.stop(1);rebuild=false;break;
    case 'standRun':{
      const live=p.engines.some(e=>e.start>0||e.lit);
      testAir(!live);
      if(live){p.stop(0);p.stop(1);note('Both engines shutting down')}
      break;
    }
    case 'cruise':testAir(p.air.mach<3||!p.active);break;
    case 'ground':testAir(false);break;
    case 'level':Object.assign(p.air,{heading:0,bank:0,theta:0,vs:0,g:1});break;
    case 'exercise':exercise(!v.exercise);rebuild=false;break;
    case 'neutral':exercise(false);Object.assign(p.air,{pitch:0,roll:0,yaw:0});break;
    case 'reverse':v.reverse=!v.reverse;recenter=true;break;
    case 'side':v.side=-v.side;recenter=true;if(v.fuelZone.startsWith('cell'))instant=true;break;
    case 'unit':v.unit=1-v.unit;recenter=instant=v.install||v.oiling;break;
    case 'oil':
      v.oiling=!v.oiling;v.section=v.oiling?2:0;v.sub='';
      v.flow=v.install=v.service=v.explode=false;v.spread=0;
      recenter=instant=true;break;
    case 'blockOil':{
      if(flight||!v.oiling)return;
      const o=p.engines[v.unit].lube;
      o.blocked=!o.blocked;sound.click();rebuild=false;break;
    }
    case 'serviceOil':
      if(flight||!v.oiling)return;
      serviceOil(p.engines[v.unit].lube,5.15);sound.click();rebuild=false;break;
    case 'section':case 'core':
      v.section=v.section===(cmd==='section'?1:2)?0:cmd==='section'?1:2;
      v.explode=false;v.service=false;
      if(v.section===2)v.install=false;
      v.flow&&=v.section===1;recenter=true;instant=v.section===2;break;
    case 'inlet':v.install=!v.install;v.explode=false;v.spread=0;
      if(v.install)v.section=1;recenter=instant=true;break;
    case 'service':v.service=!v.service;v.section=0;v.install=v.flow=v.explode=false;recenter=instant=true;break;
    case 'flow':v.flow=!v.flow;
      if(v.flow){v.explode=false;v.section=1;recenter=true}break;
    case 'explode':
      v.explode=!v.explode;instant=v.install;
      if(v.explode){v.flow=v.service=v.install=false;if(v.mode==='engine')v.section=0;else if(!flight)p.sw.gear=true}
      recenter=true;break;
    case 'roll':
      if(!flight){v.roll=!v.roll;p.sw.gear=true;setMach(v.roll?34/sonic(0):0,0)}break;
    case 'align':case 'camera':{
      const a=cmd==='align',key=a?'align':'image',next=!(p.sw[key]&&p.powered&&(!a||p.sw.navPower));
      if(next){p.sw.master=true;if(a)p.sw.navPower=true;else p.sw.record=true}
      p.sw[key]=next;p.step(.001);break;
    }
    case 'expose':return operate('cameraTest');
    case 'nextPage':return operate('pages');
    case 'isolate':v.isolate=!v.isolate;break;
    case 'resumeSystem':v.axis='';v.sub='trace';refresh(true);return;
    case 'coverOff':case 'frames':case 'bare':case 'hideWing':case 'labels':case 'guide':case 'hands':case 'crew':case 'edges':case 'openEngine':
      v[cmd]=!v[cmd];break;
    default:return;
  }
  refresh(recenter,instant,rebuild);sync();
}

function render(moving,force=false){
  const now=performance.now();
  inst.update(p,v,st.cam);
  if(shadowDirty&&(force||!moving||now-litAt>145)){
    rig.shadow();illuminate(v);shadowDirty=false;litAt=now;
  }
  floor(p,v);show.draw(v,p,moving&&!force);st.heat(v,p,inst.parts);st.draw(moving&&!force);revision++;
  if(dirty||moving||v.mode==='cockpit'||force)marks.place();
  dirty=false;
}
function animate(now){
  if(dead)return;
  requestAnimationFrame(animate);
  const dt=clamp((now-frameAt)*.001,0,.167);frameAt=now;
  if(photo?.busy||document.hidden&&!q.has('test'))return;
  if(resizeDirty){
    st.resize(rate);rig.refit();redraw(true);resizeDirty=false;
  }
  const before=p.canopy+p.rear+p.refuel+p.chute+p.gear+p.wheelBrake;
  if(!flight){
    const stroke=dt*(v.bay==='gear'?.331:.273);
    if(!holdingBay()||v.explode||v.roll)v.holdGear=false;
    if(!v.holdGear)p.gear+=clamp(+p.sw.gear-p.gear,-stroke,stroke);
    if(v.roll){
      if(!p.sw.gear){v.roll=false;setMach(0,0);redraw()}
      else p.air.speed=clamp(p.air.speed+dt*(p.sw.brake?-12:5),0,34);
    }
  }
  p.step(dt);
  if(v.exercise){
    const t=p.elapsed-started;
    p.air.pitch=.69*Math.sin(1.257*t);p.air.roll=.634*Math.sin(1.747*t);
    p.air.yaw=.872*Math.sin(1.561*t);
  }
  const extending=v.periscope!==+v.raised;
  if(extending)v.periscope+=clamp(+v.raised-v.periscope,-dt*1.324,dt*1.324);
  if(v.mode!=='exterior'||v.sub!=='finish'||v.study!=='chute'||p.chute>=.19)v.unlatched=false;
  const lid=v.hatchLift!==+v.unlatched;
  if(lid)v.hatchLift+=clamp(+v.unlatched-v.hatchLift,-dt*1.7,dt*1.7);
  const removing=v.coverLift!==+v.coverOff;
  if(removing)v.coverLift+=clamp(+v.coverOff-v.coverLift,-dt*1.91,dt*1.91);
  const motion=removing||lid||extending||Math.abs(before-(p.canopy+p.rear+p.refuel+p.chute+p.gear+p.wheelBrake))>1e-6;
  const opening=v.spread!==+v.explode;
  if(opening){
    v.spread+=(+v.explode-v.spread)*(1-Math.exp(-dt*5.8));
    if(Math.abs(+v.explode-v.spread)<.001)v.spread=+v.explode;
  }
  if(motion&&v.sub==='finish'&&v.study==='scope'&&!v.lookAft&&!v.drag&&p.canopy>0)rig.home(true);
  const orbit=rig.update(dt),moving=orbit||v.drag;
  if(orbit||opening||motion)shadowDirty=true;
  if(motion||opening)dirty=true;
  const sensors=p.powered&&(p.sw.image||p.sw.align)&&v.mode!=='engine';
  // Propulsion continues to turn when the orbit settles. Do not gate
  // the rotor, fuel, gas path or gauges on camera transitions.
  const spin=p.preview&&(v.mode==='engine'||v.mode==='cutaway'&&!v.bay||v.mode==='exterior'&&
    (Math.hypot(Math.abs(st.cam.position.y)-4.217,st.cam.position.z-.37)<2.12+.27*Math.max(0,Math.abs(st.cam.position.x-23.29)-4.9)));
  const active=p.active||spin||sensors||v.flow||v.roll||v.crew||p.chute>.01||!!v.route||p.wheelSpeed>.05||
    p.elapsed-(p.lastPress??-1)<.34||p.engines.some(e=>Math.abs(e.spike-(p.sw['inlet'+p.engines.indexOf(e)]?clamp((p.air.mach-1.6)/1.6):e.manual))>.0001);
  if(now-readAt>107){
    if(v.lesson)follow();marks.live();ui.live();sound.update(p,document.hidden);
    readAt=now;
    if(v.mode==='cockpit'||p.elapsed<.65)dirty=true;
  }
  if(st.software&&rate<1&&now>=refineAt)dirty=true;
  const fps=st.software?13:st.lite?30:59;
  if(!dirty&&!moving&&(!active||now-drawAt<1000/fps-1.2))return;
  if(st.software){
    if(moving)refineAt=now+178;
    const factor=now<refineAt?.61:1;
    if(factor!==rate){rate=factor;st.resize(rate);rig.update(0,true)}
  }
  const since=now-drawAt;drawAt=now;
  render(moving);
  if(v.quality==='auto'&&!st.software&&(active||moving)&&since>1&&since<300){
    smoothed+=.063*(since/1000-smoothed);cycles++;
    if(cycles>67&&smoothed>(st.lite?.054:.037)&&rate>.63){rate=Math.max(.625,rate*.797);cycles=0;resizeDirty=true}
    if(cycles>212&&smoothed<(st.lite?.034:.021)&&rate<1){rate=Math.min(1,rate+.098);cycles=0;resizeDirty=true}
  }
}
const names={shell:'Titanium airframe',pit:'Crew stations',installation:'Moving inlets',gear:'Wheel bays',
  engine0:'Left J58',engine1:'Right J58',frame:'Wing and fuselage structure',fuel:'Fuel and transfer',services:'Electrical and hydraulic runs',sensors:'Optics and navigation'};
function progress(n,t){
  el('track').firstElementChild.style.width=n+'%';put(el('phase'),t);
}
function prime(parallel,all=false){
  kerf.prepare();inst.update(p,v,st.cam);
  if(parallel)st.warm(all)?.catch(e=>console.warn('Preparing materials',e));
}
function queue(parallel){
  if(dead)return;
  const key=inst.all.find(k=>!inst.have.has(k));
  if(!key){
    if(!parallel&&!st.software)st.warm(true);
    return;
  }
  // One kit per idle window. Anything the user asks for directly still
  // wins over this queue. Never draw a new group with default visibility.
  const load=()=>{
    if(dead)return;
    if(!v.drag&&!photo?.busy&&!document.hidden&&!inst.have.has(key)){
      inst.build(key);prime(parallel,true);redraw(true);
    }
    setTimeout(queue,document.hidden?620:st.software?210:45,parallel);
  };
  if(window.requestIdleCallback)requestIdleCallback(load,{timeout:720});else setTimeout(load,180);
}
async function boot(){
  progress(9,'Preparing the studio');await frame();
  st=studio(cv,v.quality);illuminate=lightRig(st);mark('studio');
  const fill=st.bounce=new T.DirectionalLight(0xdce3ef,.94);fill.position.set(1,-2,-2);st.scene.add(fill);
  inst=createBlackbird({parent:st.scene,lite:st.lite,refresh:redraw});
  show=showroom(st,inst,redraw,e=>{
    console.warn('Hangar lighting',e);
    if(v.lamp==='hall'||v.lamp==='sky'){v.lamp='studio';v.azimuth=229;ui.tools();note('Lighting unavailable · Studio restored');redraw(true)}
  });
  if(v.sub==='finish'&&v.lamp==='hall')show.load();
  if(v.sub==='finish'&&v.lamp==='sky')show.loadSky();
  kerf=section(st,inst,v);floor=footprint(st);rig=cameraRig(st,v,p,inst);
  if(!rig.settle||!rig.prime)throw new TypeError('older camera file');
  marks=annotations(inst,st,p,v,rig,act);
  const want=inst.request(v);mark('materials');
  // Parallel shader compilation can run during construction of the
  // fuel system, electronics and engines. Never prime before the studio
  // reflection map arrives or the program variant will be different.
  const parallel=!st.software&&st.renderer.extensions.has('KHR_parallel_shader_compile');
  let lit=false;
  st.light.then(()=>{lit=true;mark('light')});
  for(const [i,k]of want.entries()){
    progress(14+54*i/want.length,names[k]);
    await yieldBuild();mark(k+'-start');inst.build(k);mark(k);
    if(lit&&parallel&&i+1<want.length)prime(parallel);
  }
  kerf.prepare();progress(72,'Preparing materials');await st.light;
  mark('illumination');refresh(true,true);rig.update(0,true);inst.update(p,v,st.cam);floor(p,v);
  if(v.route==='linkage'&&q.get('cycle')!=='0')exercise(true);
  if(q.has('focus'))marks.focus(q.get('focus'));
  rig.update(0,true);rig.shadow();
  mark('warming');
  // Work on the next view while the GPU compiles the current one. The
  // nacelles share the airframe shader and use its instanced variant, so
  // start them first. Finish the shell and instrument panel together to
  // avoid blocking the first orbit with a cold cockpit compilation.
  const pending=st.warm();
  if(pending&&parallel&&!v.bay&&!v.route&&v.mode!=='cutaway'){
    let waiting=true;
    const done=()=>{waiting=false};
    pending.then(done,done);
    const near=v.side>0?'engine1':'engine0';
    for(const k of ['installation','shell','pit',near,'fuel','frame','gear','sensors','services']){
      if(inst.have.has(k))continue;
      await yieldBuild();
      if(document.hidden||(!waiting&&k!=='shell'&&k!=='pit'))break;
      mark(k+'-idle');inst.build(k);mark(k);prime(parallel,true);
    }
  }
  await pending;mark('prepared');progress(93,'Focusing the camera');await yieldBuild();
  render(false,true);progress(100,'Ready');
  photo=stillCamera({st,v,rig,act,redraw,ratio:()=>rate,prepare:()=>{rig.update(0,true);redraw(true);render(false,true)}});
  events({cv,st,p,v,rig,ui,photo,act,change,marks,redraw,operate,setLevel,flight,session,note});
  await frame();ready=true;mark('ready');setTimeout(()=>{if(!dead)rig.prime()},400);
  const loading=el('loading');
  loading.classList.add('ready');setTimeout(()=>{if(!dead)loading.hidden=true},350);
  const resize=()=>resizeDirty=true;
  window.addEventListener('resize',resize);new ResizeObserver(resize).observe(cv);
  function leave(){dead=true;exercise(false);sync();sound.close();photo.dispose();show.dispose();inst.dispose();st.renderer.dispose()}
  window.addEventListener('pagehide',e=>{if(!e.persisted)leave()},{once:true});
  document.addEventListener('visibilitychange',()=>{frameAt=performance.now();redraw(true);sound.update(p,document.hidden)});
  frameAt=drawAt=performance.now();
  if(q.has('test'))window.__lab={inst,air:inst,st,p,v,cam:rig,show,ui,act,marks,change,redraw,setLevel,operate,
    get pit(){return inst.parts.pit},get frames(){return revision},get ready(){return ready},get rate(){return rate}};
  requestAnimationFrame(animate);
  setTimeout(queue,parallel&&!v.bay&&!v.route?60:300,parallel);
}
boot().catch(err=>{
  console.error(err);
  // a program file older than the page: see unfit there
  const tell=st&&err instanceof TypeError&&!/fetch/i.test(err.message)?window.unfit:window.issue;
  tell(st?'Unable to load the aircraft. Check your connection and retry.':'WebGL 2 is required to inspect the aircraft.');
});
