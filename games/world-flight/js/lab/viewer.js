import {JetPlant} from './plant.js';
import {studio} from './studio.js';
import {loadAircraft} from './aircraft.js';
import {rig,shadows} from './camera.js';
import {fingers} from './fingers.js';
import {annotations,pivotPose} from './labels.js';
import {palette} from './metal.js';
import {drawer} from './drawer.js';
import {operate,positionOf,nameOf,valueOf} from './controls.js';
import {cold,nextStart} from './start.js';
import {el,glyph,button,put,on,flag,pct,deg,rpm,celsius,setup,soundBank} from './instrumentation.js';

const query=new URLSearchParams(location.search),modes=['exterior','cutaway','engine','cockpit'];
const id=query.get('plane')==='ad1'?'ad1':'katy',ad=id==='ad1';
let session;
try{session=window.frameElement?.simSession}catch{}
const flight=session?.flight;
const p=session?.plant?.id===id?session.plant:new JetPlant(id);
const v={mode:modes.includes(query.get('view'))?query.get('view'):'cutaway',
  axis:'',reverse:false,depth:.5,edges:true,bare:false,trace:'',hideWing:false,unit:0,section:0,flow:false,
  openEngine:true,pilot:false,spin:false,drag:false,station:'panel',guide:false,labels:true,sub:'',
  bay:'',explode:false,spread:0,gear:0,stroke:0,uncover:true,
  quality:['lite','high'].includes(query.get('quality'))?query.get('quality'):'auto'};
document.body.dataset.id=id;setup(ad);
if(flight)put(el('fly').querySelector('span'),'Resume');
const cv=el('view'),sound=soundBank(),clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const frame=()=>new Promise(requestAnimationFrame);
let st,air,cam,marks,ui,floor,ready=false,dead=false,dirty=true,resizeDirty=false;
let shadowDirty=true,noticeTimer,revision=0;
let lesson=null;
function finishGuide(){
  lesson=null;v.hint='';el('startGuide').hidden=true;
}
function follow(force=false){
  if(!lesson)return;
  const item=nextStart(p),{n,count,key,text,i,done}=item;
  const changed=force||key!==lesson.key||i!==lesson.i;
  const e=p.engines[i],tracking=key==='watch';
  const target=air.panel.targets.find(t=>t.id===key);
  lesson=item;
  v.hint=target?key:'';
  const box=el('startGuide');
  box.hidden=false;box.classList.toggle('complete',done);
  box.firstElementChild.title=done?'Look inside the running engine':target?'Locate this switch':'Cold start exercise';
  put(el('stepNo'),done?'✓':n+' / '+count);
  put(el('instruction'),text);
  put(el('reading'),done?'See running engine →':tracking?rpm(e)+'   ·   '+celsius(e.egt):
    target?(target.zone==='panel'?'Instruments':target.zone==='left'?'Left console':'Right console')+'   ·   '+p.bus.toFixed(1)+' V':'Tap to restore');
  if(!changed)return;
  // Always leave the player free to look around. Reframe only on the
  // transition to the next operation or an explicit click on the prompt.
  const station=target?.zone||'panel';
  if(force||v.station!==station){
    v.station=station;clearFocus();tools();marks.rebuild();cam.home(true);
  }
  redraw(true);
}
function note(s){
  const n=el('notice');put(n,s);n.hidden=false;
  clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>{n.hidden=true},2160);
}
function progress(n,text){
  if(query.has('test'))performance.mark('inspect-'+n);
  if(text)put(el('phase'),text);
  el('track').firstElementChild.style.width=n+'%';
}
function redraw(shadows=false){
  dirty=true;if(shadows)shadowDirty=true;
}
function fit(){resizeDirty=true;redraw(true)}
function syncFlight(){
  if(!flight)return;
  flight.input.throttle=p.lever;flight.spool=p.power;flight.sweep=p.skew;flight.fuelUsed=p.used*.8;
}
function power(i,run){
  const e=p.engines[i];
  if(run??!(e.lit||e.start)){
    const reason=p.start(i,true);if(reason)note(reason);
  }else p.stop(i);
  refresh();redraw(true);
}
function toggle(key,mult=1,silent=false){
  if(key==='canopy'&&flight){note('Canopy locked in flight');return}
  const why=operate(p,key,mult);
  if(why)note(why);
  else if(!silent&&!lesson)note(nameOf(p,key)+' · '+valueOf(p,key));
  syncFlight();refresh();redraw(true);
}
function applyRange(k,value){
  const n=value*.01;
  if(k.startsWith('test-')&&!flight){
    const key=k.slice(5);
    if(Object.hasOwn(p.ports.test,key))p.ports.test[key]=value*(key==='speed'?1/3.6:key==='alpha'||key==='beta'?Math.PI/180:1);
  }else if(k.startsWith('load')&&!flight){
    const i=+k.slice(-1);
    p.tanks[i]=clamp(n,0,1)*p.spec.capacity[i];
  }else if(k==='depth'){v.depth=n;if(v.axis==='front')cam.home(false)}
  else if(k==='sweep'){
    p.commandWing('release');p.autoSkew=false;p.skewTarget=value/60;
    if(!p.powered)note('Switch on master power to move the wing');
  }else if(k==='throttle')p.throttle(n);
  else if(k.startsWith('toe'))p.setToe(+k.at(-1),n);
  else if(k==='stroke')v.stroke=n;
  else if(k.startsWith('throttle'))p.throttle(n,+k.at(-1));
  else if(['roll','pitch','yaw'].includes(k)&&!flight)p.air[k]=n;
  else if(/trim/i.test(k)){
    const code=k==='trim'?'pitch':k.slice(0,-4);
    if(!ad||p.powered&&p.enabled(code))p[k]=n;
    else note(!p.powered?'Switch on master power':'Check trim breaker');
  }else if(k==='vhf')p.channel=n;
  else if(k==='volume')p.volume=n;
  syncFlight();refresh();redraw(true);
}
const toggleButton=(k,s,i)=>button(k,s,v[k],i);
const div='<i></i>';
function tools(){
  const labels=toggleButton('labels','Labels','tag');
  let main='',sub='';
  if(v.mode==='exterior'){
    main=labels+toggleButton('pilot','Pilot','person')+(flight?'':button('canopy','Canopy',p.sw.canopy))+
      button('side','Profile')+button('above','Top')+button('below','Underside')+
      (ad?button('drive','Sweep'):button('airbrake','Airbrake',p.sw.brake)+button('tail','Exhaust'));
  }
  if(v.mode==='cutaway'&&v.bay){
    main=button('airframe','Airframe',null,'layers')+div+toggleButton('explode',v.explode?'Assemble':'Explode');
    if(v.bay==='gear'){
      const nose=v.gear===2;
      main+=div+['Left main','Nose','Right main'].map((title,i)=>{
        const n=[0,2,1][i];return button('gear'+n,title,n===v.gear);
      }).join('');
      if(!flight)main+=button('rollTest','Spin test',false);
      if(!ad&&!nose)main+=button('uncover',v.uncover?'Fit cover':'Remove cover');
      if(!(nose&&flight)){
        const key=nose?ad?'yaw':'stroke':'toe'+v.gear;
        const title=nose?ad?'Steer':'Compression':ad?'Toe brake':'Wheel brakes';
        sub='<label>'+title+'<input type="range" aria-label="'+title+'" data-range="'+key+'" min="'+(key==='yaw'?-100:0)+'" max="100"><output id="handle"></output></label>';
        if(!nose)sub+=button('release','Release');
      }
    }else if(ad){
      main+=button('sweep0','Straight')+button('sweep60','Full sweep')+button('motorPanel','Drives');
      sub='<label>Wing angle<input type="range" aria-label="Wing angle" data-range="sweep" min="0" max="60" value="'+Math.round(p.skewTarget*60)+'"><output id="handle"></output></label>';
    }else{
      main+=toggleButton('openEngine','Section')+toggleButton('flow','Flow')+button('engine','Start engine')+button('inspectJet','Engine');
      sub='<label>Throttle<input type="range" aria-label="Selected throttle" min="0" max="100" data-range="throttle0"><output id="handle"></output></label>';
    }
  }else if(v.mode==='cutaway'){
    main=labels+div+button('panels','Panels',!v.bare&&!v.axis,'layers')+button('bare','Frame',!v.axis&&v.bare)+
      button('slice','Slice',!!v.axis,'cut')+button('trace','Trace',v.sub==='trace','trace');
    if(!v.axis)main+=toggleButton('openEngine','Section')+(ad?button('wing',v.hideWing?'Show wing':'Hide wing',v.hideWing):'')+button('drive',ad?'Pivot':'Ducts')+button('gear','Gear');
    if(v.axis){
      sub=['side','top','front'].map((key,i)=>button('axis-'+key,['Side','Top','Cross'][i],v.axis===key)).join('')+div+
        '<label>Depth<input aria-label="Cut depth" data-range="depth" type="range" min="0" max="100" step=".1" value="'+(v.depth*100).toFixed(1)+'"><output id="depth"></output></label>'+button('reverse','Flip',v.reverse)+toggleButton('edges','Edges');
    }
    if(v.sub==='trace')sub=['fuel','air','electric','controls','ports'].map((k,i)=>button('trace-'+k,['Fuel','Airflow','Electrical','Controls','Air data'][i],k===v.trace)).join('')+
      (v.trace==='ports'?button('gauges','Gauges'):v.trace==='fuel'&&!flight?button('setFuel','Fuel load'):'');
  }
  if(v.mode==='engine'){
    main=labels+button('section','Section',v.section===1,'layers')+button('core','Core',v.section===2)+
      button('strip',v.explode?'Assemble':'Explode',v.explode)+
      button('inlet',cam.special==='inlet'?'Outlet':'Inlet',cam.special==='inlet'||cam.special==='outlet')+div+
      button('slow','Slow spin',p.preview)+button('engine','Start engine')+toggleButton('flow','Flow');
    if(ad)sub=button('unit0','Left',v.unit===0)+button('unit1','Right',v.unit===1);
    if(ad||p.active||p.engines[v.unit].start)sub+=(ad?div:'')+'<label>Throttle<input type="range" aria-label="Selected throttle" min="0" max="100" data-range="throttle'+v.unit+'"><output id="handle"></output></label>';
    v.sub=sub?'engine':'';
  }
  if(v.mode==='cockpit'){
    main=toggleButton('guide','Guide','tag')+(flight?'':button('cold',lesson?'End guide':'Cold start',!!lesson))+div+
      ['seat','panel','left','right','pedals'].map((key,i)=>button('station-'+key,['Seat','Instruments','Left','Right','Pedals'][i],v.station===key)).join('')+
      (ad?button('station-sill','Latch',v.station==='sill'):button('station-compass','Compass',v.station==='compass'))+
      button('panelLight','Lights',p.sw.lamps)+button('gauges','Gauges');
  }
  el('tools').innerHTML=main;el('extras').innerHTML=sub;el('extras').hidden=!sub;
  if(v.mode==='cockpit'&&!flight)el('tools').querySelector('[data-cmd=cold]').title=lesson?'Keep current settings and end the exercise':'Reset the hangar aircraft for a guided manual start';
  el('status').hidden=v.mode!=='engine'&&!v.bay;
  const headings=v.bay==='pivot'?['Wing angle','Target','Drives','Bus']:v.bay==='gear'?
    ['Assembly','Speed','Wheel',v.gear===2?(ad?'Steer':'Stroke'):'Brake']:['Engine','Shaft','EGT','Thrust'];
  el('status').innerHTML=headings.map(s=>'<div><small>'+s+'</small><b></b></div>').join('');
  el('room').dataset.mode=v.mode;
  for(const b of document.querySelectorAll('[data-mode]')){
    if(b.dataset.mode===v.mode)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');
  }
  on('spin',v.spin);refresh();
}
function refresh(){
  ui?.sync();marks?.live();
  const e=p.engines[v.unit];
  on('slow',p.preview);on('panelLight',p.sw.lamps);
  on('canopy',p.sw.canopy);on('airbrake',p.sw.brake);
  if(v.bay==='gear'){
    const i=v.gear,w=p.wheels[i],d=i===2?(ad?p.air.yaw:v.stroke):p.toe[i];
    const travel=ad?Math.round(20*d)+'°':Math.round(72*d)+' mm';
    const status=[['Left','Right','Nose'][i],(w.speed*3.6).toFixed(1)+' km/h',
      Math.round(w.speed*60/(2*Math.PI*w.radius))+' rpm',i===2?travel:pct(w.pressure)];
    el('status').querySelectorAll('b').forEach((b,i)=>put(b,status[i]));
    const thumb=el('extras').querySelector('input');
    if(thumb&&+thumb.value!==Math.round(d*100))thumb.value=Math.round(d*100);
    put(el('handle'),i===2?travel:pct(d));
    const spin=el('tools').querySelector('[data-cmd="rollTest"]');
    if(spin){
      const turning=p.wheels.some(q=>q.speed>0);
      put(spin.querySelector('span'),turning?'Stop test':'Spin test');flag(spin,turning);
    }
  }else if(v.bay==='pivot'){
    const thumb=el('extras').querySelector('input'),target=Math.round(p.skewTarget*60);
    if(thumb&&+thumb.value!==target)thumb.value=target;
    put(el('handle'),deg(p.skewTarget));
    const count=p.powered?+(p.sw.skew0&&p.enabled('skew0')) + +(p.sw.skew1&&p.enabled('skew1')):0;
    const status=[(p.skew*60).toFixed(1)+'°',deg(p.skewTarget),count+' / 2',p.bus.toFixed(1)+' V'];
    el('status').querySelectorAll('b').forEach((b,i)=>put(b,status[i]));
  }else if(v.mode==='engine'||v.bay==='induction'){
    const start=el('tools').querySelector('[data-cmd="engine"]');
    if(start){
      const burning=e.lit||e.start>0;
      put(start.querySelector('span'),burning?'Stop engine':'Start engine');flag(start,burning);
      const thumb=el('extras').querySelector('input');
      if(thumb&&+thumb.value!==Math.round(e.lever*100))thumb.value=Math.round(e.lever*100);
      put(el('handle'),pct(e.lever));
      const status=[e.trip||e.phase,rpm(e),celsius(e.egt),Math.round(e.thrust)+' N'];
      el('status').querySelectorAll('b').forEach((b,i)=>put(b,status[i]));
    }
  }
  put(el('depth'),+(v.depth*100).toFixed(1)+'%');
}
function change(mode){
  finishGuide();
  p.commandWing('release');
  const same=v.mode===mode&&!v.bay;
  v.bay='';v.spread=0;v.explode=false;
  v.mode=mode;v.spin=false;v.axis='';v.trace='';v.sub='';v.reverse=false;v.hideWing=false;
  if(!same){v.station='panel';v.bare=false;v.section=0;v.flow=false;v.labels=mode!=='exterior'}
  if(ui.visible)ui.set(false);
  clearFocus();tools();marks.rebuild();cam.home();air.update(v,0);floor(v,st.cam,p.skew);redraw(true);
}
function clearFocus(){
  v.spin=false;on('spin',false);marks.dismiss();el('tip').hidden=true;
}
function assemble(){
  v.explode=false;v.spread=0;
}
function showPart(){
  const key=marks.selection?.action;clearFocus();
  if(['cutaway','cockpit','engine'].includes(key)){if(key==='engine')v.unit=0;change(key);return}
  if(key==='ports'){act('lines');return}
  if(['fuel','air','electric','controls'].includes(key)){
    v.axis='';v.sub='trace';v.trace=key;v.labels=false;cam.home();
  }else if(key==='section'||key==='core'||key==='flow'){
    assemble();
    v.section=key==='core'?2:1;v.flow=key==='flow';cam.home();
  }else if(key==='outlet'){assemble();cam.home(false,'outlet')}
  else if(key==='power')ui.set('power');
  else if(key==='drive'){drive();return}
  tools();marks.rebuild();redraw(true);
}
function drive(gear=false){
  if(v.mode!=='cutaway')change('cutaway');
  v.bay=gear?'gear':ad?'pivot':'induction';v.explode=false;v.spread=0;
  v.hideWing=false;v.axis='';v.sub='bay';v.bare=false;v.labels=false;v.flow=false;v.trace='';
  if(ui.visible)ui.set(false);
  clearFocus();tools();marks.rebuild();cam.home(true);redraw(true);
}
function act(k){
  if(!ready)return;
  if(k==='focused'){on('spin',false);redraw(true);return}
  if(k==='audio'){
    const enabled=sound.toggle(p);on('audio',enabled);
    document.querySelector('[data-cmd=audio]').innerHTML=glyph(enabled?'sound':'silent');return;
  }
  sound.click();
  switch(k){
    case 'cold':
      if(flight||v.mode!=='cockpit')return;
      if(lesson){finishGuide();break}
      if(ui.visible)ui.set(false);
      el('notice').hidden=true;cold(p);lesson={};v.guide=false;follow(true);return;
    case 'locate':
      if(!lesson||flight)return;
      if(lesson.done){v.unit=0;change('engine');act('section');return}
      if(lesson.key==='reset')p.charge=p.spec.battery;
      if(lesson.key==='refill')p.tanks[lesson.i]=p.spec.capacity[lesson.i];
      follow(true);return;
    case 'fly':
      syncFlight();if(session?.fly){session.fly();return}
      location.href=new URL('./?plane='+id+'&film=0',document.baseURI).href;return;
    case 'full':
      (document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen?.())?.catch(()=>note('Fullscreen unavailable'));return;
    case 'help':
      if(el('help').open)el('help').close();else el('help').showModal();return;
    case 'closer':cam.zoom(.83);return;
    case 'further':cam.zoom(1.205);return;
    case 'spin':v.spin=!v.spin;if(v.spin)cam.settle();on('spin',v.spin);redraw();return;
    case 'dismiss':case 'home':clearFocus();cam.home();tools();redraw(true);return;
    case 'controls':ui.set();return;
    case 'gauges':ui.set('data');return;
    case 'setFuel':ui.set('power','load0');return;
    case 'lines':
      change('cutaway');v.labels=false;v.trace='ports';v.sub='trace';cam.home(true);break;
    case 'instruments':change('cockpit');v.station='panel';cam.home(true);break;
    case 'testReset':if(!flight){p.ports.resetBench();p.peakG=1}break;
    case 'sealRam':case 'sealStatic':if(!flight)p.ports[k]=!p.ports[k];break;
    case 'part':showPart();return;
    case 'drive':drive();return;
    case 'gear':v.gear=0;v.uncover=true;drive(true);return;
    case 'gear0':case 'gear1':case 'gear2':
      v.gear=+k.at(-1);v.explode=false;v.spread=0;cam.home(true);break;
    case 'rollTest':p.rollTest();break;
    case 'release':p.setToe(-1,0);break;
    case 'uncover':v.uncover=!v.uncover;v.explode=false;cam.home();break;
    case 'canopy':
      if(flight){note('Canopy locked in flight');return}
      toggle(k);clearFocus();
      if(cam.special!=='canopy')cam.home(false,k,ad?
        {at:[2.996,0,.938],dir:[-.275,-1,.366],width:2.78,height:1.852,angle:24}:
        {at:[1.859,0,1.873],dir:[.616,1,.316],width:2.175,height:1.76,angle:25});
      return;
    case 'airbrake':
      toggle('brake');clearFocus();
      if(cam.special!=='airbrake')cam.home(false,k,{at:[4.633,0,1.982],dir:[1,-.189,.144],width:1.67,height:1.28,angle:27});
      return;
    case 'side':case 'below':case 'above':
      clearFocus();cam.home(false,k,{at:ad?[5.243,0,.783]:[k==='side'?2.621:2.39,0,1.235],dir:k==='side'?[0,-1,.02]:[0,-.023,k==='below'?-1:1],
        width:ad?12.73:k==='side'?6.46:5.91,height:k==='side'?(ad?2.75:2.881):(ad?10.08:5.411),angle:k==='side'?14:26});return;
    case 'explode':v.explode=!v.explode;if(v.bay==='gear'&&v.explode)v.uncover=true;cam.home();break;
    case 'airframe':change('cutaway');return;
    case 'inspectJet':change('engine');return;
    case 'motorPanel':ui.set(ui.visible?false:'air');return;
    case 'tail':
      clearFocus();cam.home(false,'tail',{at:[4.428,0,1.198],dir:[1,-.034,.009],width:.482,height:.404,angle:23});return;
    case 'restore':p.breakers={};p.electrical(0);break;
    case 'neutral':p.air.roll=p.air.pitch=p.air.yaw=0;break;
    case 'reset':if(!flight){finishGuide();p.reset();note('Aircraft reset')}break;
    case 'sweep0':case 'sweep60':
      p.sw.master=true;p.electrical(0);applyRange('sweep',k==='sweep0'?0:60);break;
    case 'both':p.engines.forEach((_,i)=>power(i,true));break;
    case 'stop':p.engines.forEach((_,i)=>power(i,false));break;
    case 'motor0':case 'motor1':case 'engine':power(k==='engine'?v.unit:+k.at(-1));break;
    case 'slow':
      p.preview=!p.preview;
      if(p.preview&&p.engines.some(e=>e.lit||e.start))note('Slow spin begins once the engine has stopped');
      break;
    case 'panelLight':toggle('lamps');if(!p.powered)note('Switch on master power for panel lights');break;
    case 'pilot':case 'openEngine':case 'reverse':case 'guide':case 'edges':v[k]=!v[k];break;
    case 'labels':v.labels=!v.labels;if(v.labels&&v.axis){v.axis='';v.sub='';cam.home()}break;
    case 'panels':case 'bare':v.bare=k==='bare';v.axis='';v.sub='';v.trace='';cam.home();break;
    case 'slice':
      v.axis=v.axis?'':'side';v.depth=.5;v.reverse=false;v.trace='';v.sub=v.axis?'slice':'';v.hideWing=false;
      v.labels=!v.axis;cam.home();break;
    case 'wing':
      v.hideWing=!v.hideWing;
      // Cross directly to the open side of the bay. From the inspection
      // pose on the other side the installed wing fills the camera.
      if(cam.special==='pivot')cam.home(true,'pivot',pivotPose(v.hideWing,query.get('focus')==='fairing'));
      break;
    case 'trace':v.axis='';v.sub=v.sub==='trace'?'':'trace';v.trace=v.sub?'fuel':'';v.labels=!v.sub;cam.home();break;
    case 'strip':v.section=0;v.flow=false;v.explode=!v.explode;cam.home();break;
    case 'section':case 'core':
      assemble();
      v.section=v.section===(k==='section'?1:2)?0:k==='section'?1:2;
      if(v.section!==1)v.flow=false;
      cam.home();break;
    case 'flow':v.flow=!v.flow;if(v.bay&&v.flow)v.openEngine=true;
      else if(!v.bay&&v.flow&&v.section!==1){assemble();v.section=1;cam.home()}break;
    case 'inlet':assemble();cam.home(false,cam.special==='inlet'?'outlet':'inlet');break;
    default:
      if(k.startsWith('tab-')){ui.set(k.slice(4));return}
      if(k.startsWith('unit')){v.unit=+k.at(-1);cam.home(true,cam.special==='component'?'':cam.special)}
      if(k.startsWith('station-')){v.station=k.slice(8);cam.home(true)}
      if(k.startsWith('axis-')){v.axis=k.slice(5);v.depth=ad&&v.axis==='top'?.62:.5;v.reverse=false;cam.home()}
      if(k.startsWith('trace-')){
        const was=v.trace;v.trace=k.slice(6);
        if(was==='ports'||v.trace==='ports')cam.home();
      }
  }
  if(k==='reverse')cam.home();
  if(k!=='slow'&&!k.startsWith('motor')&&k!=='engine'&&k!=='panelLight')clearFocus();
  tools();marks.rebuild();redraw(true);
}
function events(){
  const points=new Map(),hand=fingers();let gesture=null,pinch=null;
  function sample(e){const box=cv.getBoundingClientRect();return {x:e.clientX-box.left,y:e.clientY-box.top}}
  function hover(t){
    const tip=el('tip');cv.classList.toggle('hit',!!t);
    tip.hidden=!t;if(!t)return;
    put(tip,nameOf(p,t.id)+' · '+valueOf(p,t.id));
    tip.style.left=clamp(t.x-tip.offsetWidth/2,4,cv.clientWidth-tip.offsetWidth-4)+'px';
    tip.style.top=Math.max(7,t.y-53)+'px';
  }
  cv.addEventListener('pointerdown',e=>{
    cv.setPointerCapture(e.pointerId);const xy=sample(e);points.set(e.pointerId,xy);
    const t=marks.pick(xy.x,xy.y);
    if(points.size>1){p.commandWing('release');relax(gesture);pinch=true;hand.start(...points.values());gesture=null;hover(null);return}
    gesture={...xy,ox:xy.x,oy:xy.y,moved:false,hit:t,button:e.button,pan:e.shiftKey||e.button>0,steps:0,initial:t?positionOf(p,t.id):0};
    v.spin=false;v.drag=true;on('spin',false);hover(t);
    if(!t&&!gesture.pan)cam.settle();
    if(t?.id?.startsWith('toe')){
      const i=+t.id.at(-1);
      gesture.toe=i;gesture.brake=p.toe[i];p.setToe(i,1);redraw(true);
    }else if(t?.id?.startsWith('pedal')){
      if(flight){note('Flight controls held until you resume');return}
      gesture.yaw=p.air.yaw;p.air.yaw=t.id==='pedal0'?-1:1;redraw(true);
    }else if(t?.id==='skew'){
      const left=e.button===2||xy.x<t.x-2;
      p.commandWing(left?'straight':'hold');
      if(!p.powered)note('Switch on master power to move the wing');
      sound.click();refresh();redraw(true);
    }
  });
  cv.addEventListener('pointermove',e=>{
    const xy=sample(e);
    if(!points.has(e.pointerId)){
      if(e.pointerType==='mouse'&&v.mode==='cockpit')hover(marks.pick(xy.x,xy.y));
      return;
    }
    points.set(e.pointerId,xy);
    if(points.size>1){
      const next=pinch&&hand.move(...points.values());
      if(next){
        if(next.k!==1)cam.zoom(next.k,next.x,next.y);
        cam.rotate(next.dx,next.dy,true);
      }
      return;
    }
    const g=gesture;if(!g)return;
    const dx=xy.x-g.x,dy=xy.y-g.y;g.x=xy.x;g.y=xy.y;
    if(!g.moved&&Math.hypot(g.x-g.ox,g.y-g.oy)<4)return;
    g.moved=true;
    const key=g.hit?.id;
    if(key==='skew'){
      if(Math.abs(xy.x-g.ox)>6)p.commandWing(xy.x<g.ox?'straight':'hold');
      redraw(true);
    }else if(key?.startsWith('pedal')){
      if(!flight){p.air.yaw=(key==='pedal0'?-1:1)*clamp(1+(g.oy-xy.y)/81,0,1);redraw(true)}
    }else if(key==='stick'){
      if(!flight){p.air.roll=clamp((xy.x-g.ox)/62,-1,1);p.air.pitch=clamp((xy.y-g.oy)/62,-1,1);redraw(true)}
    }else if(key?.startsWith('throttle')){
      const travel=Math.min(161,cv.clientHeight*.233);
      applyRange(key,100*clamp(g.initial+(g.oy-g.y)/travel,0,1));
    }
    else if(key&&/^(trim|yawTrim|freq|fine|volume|pressure)$/.test(key)){
      const fourWay=key==='trim'&&ad;
      const steps=Math.round((g.oy-g.y+(fourWay?0:g.x-g.ox))/13);
      if(steps!==g.steps){toggle(key,steps-g.steps,true);g.steps=steps}
      if(fourWay){
        const across=Math.round((g.x-g.ox)/13);
        if(across!==(g.across||0)){toggle('rollTrim',across-(g.across||0),true);g.across=across}
      }
    }else if(!key)cam.rotate(dx,dy,g.pan);
    hover(g.hit);
  });
  function relax(g){
    if(g?.toe!=null)p.setToe(g.toe,g.brake);
    if(flight||!g)return;
    if(g.hit?.id==='stick')p.air.roll=p.air.pitch=0;
    if(g.yaw!=null)p.air.yaw=g.yaw;
    redraw(true);
  }
  function release(e){
    points.delete(e.pointerId);pinch=null;
    const g=gesture;gesture=null;
    if(!points.size)v.drag=false;
    if(g?.hit?.id==='skew'){
      p.commandWing('release');sound.click();syncFlight();refresh();
    }else if(g?.hit&&!/^(pedal|toe)/.test(g.hit.id)&&!g.moved&&e.type==='pointerup'){
      sound.click();toggle(g.hit.id,g.button===2?-1:1);
    }
    relax(g);
    if(g?.pan||g?.hit)cam.focus();
    hover(null);redraw(true);
  }
  cv.addEventListener('pointerup',release);cv.addEventListener('pointercancel',release);
  cv.addEventListener('pointerleave',()=>hover(null));
  cv.addEventListener('contextmenu',e=>e.preventDefault());
  cv.addEventListener('wheel',e=>{
    e.preventDefault();
    const xy=sample(e),tag=marks.pick(xy.x,xy.y);
    if(tag&&/^(trim|yawTrim|throttle0|throttle1|pressure|freq|fine|volume)$/.test(tag.id)){
      toggle(tag.id,-Math.sign(e.deltaY),true);hover(tag);
    }else cam.zoom(Math.exp(clamp(e.deltaY*(e.ctrlKey?6:1)*(e.deltaMode===1?.04:.00144),-.45,.45)),xy.x,xy.y);
  },{passive:false});
  document.addEventListener('click',e=>{
    const b=e.target.closest('button');if(!b)return;
    if(b.dataset.mode){sound.click();change(b.dataset.mode)}
    else if(b.dataset.cmd)act(b.dataset.cmd);
    else if(b.dataset.op){sound.click();toggle(b.dataset.op)}
  });
  document.addEventListener('input',e=>{
    if(e.target.dataset.range)applyRange(e.target.dataset.range,+e.target.value);
  });
  document.addEventListener('change',e=>{
    if(e.target.id!=='quality')return;
    v.quality=e.target.value;
    const to=new URL(location.href);to.searchParams.set('quality',v.quality);to.searchParams.set('view',v.mode);
    if(session)session.plant=p;
    location.replace(to);
  });
  document.addEventListener('keydown',e=>{
    if(el('help').open||e.ctrlKey||e.altKey||e.metaKey)return;
    if(e.key==='Escape'){
      e.preventDefault();
      if(ui.visible)ui.set(false);
      else if(marks.selection)act('dismiss');
      else if(session?.close)session.close();
      else act('home');
      return;
    }
    if(e.target.matches('input,select,textarea'))return;
    if(e.code==='KeyK'&&!e.repeat){
      if(flight&&session?.close)session.close();else ui.set();
    }
    if(e.code==='KeyR')act('home');
    if(/^[1-4]$/.test(e.key))change(modes[+e.key-1]);
    if(e.key==='+'||e.key==='=')cam.zoom(.83);
    if(e.key==='-')cam.zoom(1.205);
    if(e.key.startsWith('Arrow')){
      e.preventDefault();if(!e.shiftKey)cam.settle();cam.rotate(e.key==='ArrowLeft'?-26:e.key==='ArrowRight'?26:0,e.key==='ArrowUp'?22:e.key==='ArrowDown'?-22:0,e.shiftKey);
    }
  });
  new ResizeObserver(fit).observe(el('room'));
  addEventListener('resize',fit);
  addEventListener('blur',()=>{p.commandWing('release');redraw()});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)p.commandWing('release');sound.update(p,document.hidden);redraw(true)});
  cv.addEventListener('webglcontextlost',e=>{e.preventDefault();dead=true;window.issue('Graphics paused. Retry to reopen the aircraft.')});
  addEventListener('pagehide',e=>{
    p.commandWing('release');if(e.persisted)return;dead=true;syncFlight();sound.close();
    st.renderer.dispose();st.renderer.forceContextLoss();
  },{once:true});
}

let last=0,rendered=0,read=0,lastLight=0,busy=0,factor=1,lastSweep=-1,drawnSweep=-1,frameTime=0,refineAt=0;
function animate(now){
  if(dead)return;
  requestAnimationFrame(animate);
  if(document.hidden&&!query.has('test')){last=now;return}
  const dt=clamp((now-last)*.001,0,.15);last=now;
  if(resizeDirty){
    st.resize(factor);cam.resize();resizeDirty=false;
  }
  const oldCanopy=p.canopy,oldBrake=p.brake,oldPressure=p.wheelBrake;
  p.step(dt);v.lamp=p.panelLit;
  // The motor can reach its stop between two rate-limited frames. Keep
  // the last pose and its shadow exact before the idle loop goes quiet.
  if(ad&&!p.skewMoving&&p.skew!==drawnSweep)redraw(true);
  let moving=cam.step(dt);
  if((v.bay||v.mode==='engine')&&v.spread!==+v.explode){
    v.spread+=(+v.explode-v.spread)*(1-Math.exp(-dt*6.1));
    if(Math.abs(+v.explode-v.spread)<.001)v.spread=+v.explode;
    shadowDirty=moving=true;
  }
  const deploying=oldCanopy!==p.canopy||oldBrake!==p.brake||oldPressure!==p.wheelBrake;
  if(deploying&&p.canopy===+p.sw.canopy&&p.brake===Math.max(+p.sw.brake,p.air.brake))dirty=true;
  const live=p.active||p.engines.some(e=>e.start||e.n>.0001)||p.skewMoving||p.unskewTime>0||deploying;
  // A shaft can be seen through a housing, a travelling cut plane or a
  // duct. Deciding by "openEngine" alone froze the other views on orbit end.
  const installed=v.mode==='cutaway'&&(!v.bay||v.bay==='induction');
  const slow=p.preview&&(v.mode==='engine'||installed||v.mode==='exterior'&&air.sight());
  const rolling=(v.mode==='cutaway'||v.mode==='exterior')&&p.wheels.some(w=>w.speed>0);
  const animated=live||rolling||slow||(!flight&&p.ports.moving)||v.trace&&v.trace!=='ports'||v.flow;
  // Keep the preview buffer between short gestures. Reallocating it
  // forces some software drivers to drain the whole render queue.
  if(st.software&&factor<1&&now>=refineAt)dirty=true;
  const fps=st.software?12:st.lite?30:58;
  const limit=moving||dirty?0:animated?1000/fps-1:Infinity;
  if(now-read>112){
    if(lesson)follow();
    read=now;refresh();sound.update(p,false);
    if(v.mode==='cockpit'&&p.powered&&!animated)redraw();
  }
  if(now-rendered<limit)return;
  const since=Math.min(.15,(now-rendered)*.001);rendered=now;
  const changed=dirty||moving||p.skewMoving;
  // A direct camera cut also dirties the view for one frame, even when
  // it has already reached the new pose. Keep that frame at full size.
  const fast=cam.moving||v.drag;
  if(changed)el('heading').classList.toggle('close',cam.close);
  if(st.software){
    if(fast)refineAt=now+168;
    const next=now<refineAt?.53:1;
    if(next!==factor){factor=next;st.resize(factor)}
  }
  air.update(v,since);floor(v,st.cam,p.skew);
  if(Math.abs(lastSweep-p.skew)>.002||deploying)shadowDirty=true;
  if(shadowDirty&&(!v.drag||now-lastLight>130)){
    st.renderer.shadowMap.needsUpdate=true;lastLight=now;lastSweep=p.skew;shadowDirty=false;
  }
  st.heat(v,p,air.parts);st.draw(fast);drawnSweep=p.skew;revision++;
  if(changed||v.mode==='cockpit')marks.place();
  dirty=false;
  if(fast)dirty=true;
  if(v.quality==='auto'&&!st.software&&dt>0&&animated){
    frameTime+=.07*(dt-frameTime);busy++;
    if(busy>84&&frameTime>.042&&factor>.64){factor=Math.max(.63,factor*.8);fit();busy=0}
    if(busy>265&&frameTime<.021&&factor<1){factor=Math.min(1,factor+.1);fit();busy=0}
  }
}

async function boot(){
  progress(12,'Setting up the studio');await frame();
  st=studio(cv,v.quality);
  progress(23,'Loading the aircraft');
  const [a]=await Promise.all([loadAircraft(st,p,palette(st.lite),(n,total)=>{
    if(total)progress(23+Math.round(n/total*31));
  }),st.light]);air=a;
  floor=shadows(st,ad);cam=rig(st,ad,air,v);
  if(!cam.settle||!cam.prime)throw new TypeError('older camera file');
  marks=annotations(air,st,p,v,cam,act);ui=drawer(p,v,session,fit);
  const pivot=ad&&v.mode==='cutaway'&&['pivot','fairing'].includes(query.get('focus'));
  if(pivot)v.hideWing=query.get('focus')==='pivot';
  v.labels=!pivot&&v.mode!=='exterior';tools();marks.rebuild();
  if(pivot)cam.home(true,'pivot',pivotPose(v.hideWing,true));
  else cam.home(true);
  progress(68,'Preparing instruments and materials');
  await frame();air.update(v,0);floor(v,st.cam,p.skew);
  if(query.has('test'))performance.mark('warming');
  await st.warm();progress(91,'Focusing the camera');await frame();
  floor.prime();st.draw();marks.place();events();ready=true;
  progress(100,'Ready');await frame();
  el('loading').classList.add('ready');setTimeout(()=>{if(!dead)el('loading').hidden=true},350);
  last=rendered=performance.now();
  if(query.has('test'))window.__lab={air,st,p,v,cam,ui,act,marks,change,redraw,get frames(){return revision}};
  requestAnimationFrame(animate);
  {
    const warm=()=>{if(!dead&&!document.hidden)Promise.resolve(st.warm(true)).then(()=>{if(!dead)cam.prime()})};
    if(window.requestIdleCallback)requestIdleCallback(warm,{timeout:750});
    else setTimeout(warm,110);
  }
}
boot().catch(error=>{
  console.error(error);
  // a program file older than the page: see unfit there
  const tell=st&&error instanceof TypeError&&!/fetch/i.test(error.message)?window.unfit:window.issue;
  tell(st?'Could not load this aircraft. Check your connection and retry.':'WebGL 2 is required to inspect the aircraft.');
});
