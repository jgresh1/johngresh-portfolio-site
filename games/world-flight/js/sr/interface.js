import {el,put,glyph,button,flag,range,celsius,pct,rpm,on} from '../lab/instrumentation.js';
import {keys,fields,total,clamp} from './systems.js';
import {closeups} from './pose.js';
import {studies,engineStudies,lighting,groups as bookmarks} from './surface.js';
import {pumps} from './transfer.js';

const group=(title,body)=>'<h3>'+title+'</h3><section>'+body+'</section>';
const read=(key,title)=>'<div class="cell">'+title+'<output data-read="'+key+'"></output></div>';
const push=(k,name)=>'<button class="switch push" data-cmd="'+k+'">'+name+glyph('arrow')+'</button>';
const switches=(...arr)=>arr.map(k=>'<button class="switch" data-key="'+k+'" aria-pressed="false">'+keys[k]+'<output></output></button>').join('');
const field=(k,name,lo=0,hi=100,step=1)=>'<label>'+name+'<input type="range" min="'+lo+'" max="'+hi+'" step="'+step+'" data-range="'+k+'" aria-label="'+name+'"><output data-number="'+k+'"></output></label>';
const kg=x=>Math.round(x).toLocaleString('en-US')+' kg';
const psi=x=>Math.round(x).toLocaleString('en-US')+' psi';
const kN=x=>(x/1000).toFixed(1)+' kN';
const running=e=>e.lit||e.start>0;
export const modes=['exterior','cutaway','engine','cockpit'];
export const routes=['fuel','power','hydraulic','linkage','air','structure'];
export const stations=['seat','panel','left','right','stick','pedals'];
export function valueOf(p,k){
  if(k.startsWith('bypass'))return ['Closed','A · 15%','B · 50%','Open'][p.sw[k]];
  if(k.startsWith('boost'))return (p.sw[k]?'Manual':'Auto')+(p.boost[k]?' · Running':' · Idle');
  if(k==='gauge')return p.sw.gauge?'Tank '+fields[p.sw.gauge-1].name:'Total';
  if(k==='pages')return ['Survey','Stellar','Camera','Systems'][p.sw.pages];
  if(k.startsWith('throttle'))return pct(p.engines[+k.at(-1)].lever);
  if(k==='gear')return p.sw.gear?'Down':'Up';
  if(k==='course'||k==='bearing')return String(Math.round(p.sw[k]*360)%360).padStart(3,'0')+'°';
  if(k==='reference'||k==='reserveReference')return ((p.sw[k]-.5)*20).toFixed(1)+'°';
  if(k==='csc')return p.air.ground?(p.sw.nws?'Steering on':'Steering off'):(p.sw.hold?'Attitude captured':'Attitude hold off');
  if(k==='trimUp'||k==='trimDn')return pct(p.trim);
  if(k==='trimLeft'||k==='trimRight')return pct(p.yawTrim);
  if(k==='trimZero')return 'Neutral';
  if(k==='chute')return p.sw.chute?'Out':'Stowed';
  if(k.startsWith('start'))return p.engines[+k.at(-1)].phase;
  const a=p.sw[k];
  return a==null?'':typeof a==='number'?pct(a):a?'On':'Off';
}

export function studioUI(p,v,session){
  const flight=!!session?.flight;
  document.body.dataset.id='sr71';
  const panel=el('drawer'),tabs=el('tabs'),fieldsEl=el('fields'),status=el('status');
  let tab='engines',ranges=[],switchesEl=[],reads=[],active='';
  for(const b of document.querySelectorAll('[data-glyph]'))b.insertAdjacentHTML('afterbegin',glyph(b.dataset.glyph));
  if(session?.close&&!session.header){
    const hangar=document.createElement('button');
    hangar.dataset.cmd='leave';hangar.title=flight?'Resume flight (K)':'Back to hangar (Esc)';
    hangar.setAttribute('aria-label',hangar.title);
    hangar.innerHTML=flight?glyph('back'):'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-width="1.7"><path d="m2 21V8l10-6 10 6v13H2Zm4 0V11h12v10M6 14h12M6 17h12"/></svg>';
    el('top').prepend(hangar);
  }
  if(flight)put(el('fly').querySelector('span'),'Resume');
  for(const [id,x]of Object.entries({nation:'United States',type:'61-7972',year:'SR-71A',loadName:'SR-71A Blackbird',about:'SR-71A Blackbird'}))put(el(id),x);
  el('notes').innerHTML=`<p>Explore the two-seat Blackbird in a reconnaissance configuration inspired by 61-7972. Select a label to move closer. Double-click the surface for a detail view.</p>
  <h3>Surface detail</h3><p>In Exterior, choose Surface and a part of the aircraft. Choose Hangar or Sky and swing the light across the finish with Light angle. Sky is a high-altitude lighting study. Use the Mach 3.2 test to retract the gear and wind up the engines. Try Canopy → Helmet and open the pilot canopy. Choose Seat to see the harness and rails without the crew. Under Nacelle, select Starter and remove the curved cover or choose Inside to inspect the J58 drive. Under Gear, drag Travel to inspect the wheel wells and doors at any point during retraction. Under Tail, open the brake chute doors to see the pack, or choose Outlet → Inside to inspect the two discharge valves. Flow test animates the fuel path in amber without using up fuel. Choose Optics to run a camera, then Inside to inspect the mechanism. Periscope looks aft from the pilot’s canopy.</p>
  <h3>Look around</h3><p>Drag to orbit, scroll or pinch to zoom. Shift-drag, right-drag or use two fingers to pan. R recentres the camera. Use 1–4 to change views. K opens Controls, or resumes a held flight.</p>
  <h3>Still camera</h3><p>Choose the camera icon or press C. Tap a surface to focus. Press the shutter or Space to see the result. Choose Save photo for a JPEG or Retake to recompose. Back or Esc returns to inspection. Aperture and resolution options depend on your device.</p>
  <h3>Structure and equipment</h3><p>In Cutaway, switch sides or open Skin to remove both halves. Use Slice to sweep a plane through every assembly. Choose a circuit in Systems to see it in isolation. Toggle Isolate to see where it fits in the aircraft. Slice also works on the isolated circuit. Bright travelling pulses represent flow and dim pulses trace the unpowered path. In Fuel, select Wing tanks and remove a cover on either side. Drag Fuel load on the ground or watch the tank readings in flight. The overview uses teal to show the levels. Fuel appears clear through an open cover. In Linkages, follow the controls from the cockpit to the tail. Cycle moves all three inputs for a ground demonstration even with the pumps off. Choose Manual to move them yourself.</p>
  <h3>J58</h3><p>In Engine, choose Surface for nine close-ups. Select Lines to follow the service pipes, then Blades to cut into the compressor. Back restores the prior engine view. Slow spin is an unpowered display. Start the selected engine for a live run. Advance the throttle above 81% to see reheat. Try Section with Flow, then add Inlet and choose Mach 3.2 in the air data controls. Choose Oil to see amber pressure lines and teal returns. With the engine running, restrict the filter to open its red bypass. Lower the oil fill to test the quantity warning. Refill restores the service level.</p>
  <h3>Two seats</h3><p>Choose Guide to show active controls. Click switches, drag levers and the stick, or click a dial to advance it. Right-click a dial to go back. In Stick → Grip, press the edges of the hat to trim pitch and yaw, or press its centre to reset. Under Instruments, choose Horizon or Compass for a close view of the working dials. Cold start resets the demonstration and marks each step in gold. Pilot switches to the reconnaissance officer’s station. Select RSO to return.</p>
  <h3>Reconstruction</h3><p>Based on the SR-71A airframe and J58 propulsion layout. Hidden plumbing, instrument layouts, sensor fit, control logic and performance are interpreted for this interactive exhibit. Some small components are grouped. This is an educational simulation with accelerated start and test modes.</p>
  <small><a target="_blank" rel="noopener" href="https://airandspace.si.edu/collection-objects/lockheed-sr-71-blackbird/nasm_A19920072000">Smithsonian aircraft</a> · <a target="_blank" rel="noopener" href="https://airandspace.si.edu/collection-objects/pratt-whitney-j58-jt11d-20-turbojet-engine/nasm_A19920006000">J58</a> · <a target="_blank" rel="noopener" href="https://ntrs.nasa.gov/citations/19970019923">NASA propulsion tests</a> · <a target="_blank" rel="noopener" href="https://ntrs.nasa.gov/citations/20090007797">NASA design history</a></small>`;
  function powerCard(i){
    return `<div class="engineCard"><div><strong>${i?'Right':'Left'} J58</strong><output data-read="phase${i}"></output></div>
      <button data-cmd="run-${i}"></button></div>`;
  }
  function groupPower(i){
    const toggle=(...names)=>switches(...names.map(n=>n+i));
    return '<section>'+powerCard(i)+range('throttle'+i,'Throttle')+
      read('thrust'+i,'Thrust')+read('flow'+i,'Fuel flow')+read('egt'+i,'Exhaust')+read('oil'+i,'Oil')+read('sump'+i,'Oil tank')+read('teb'+i,'TEB shots')+
      toggle('pump','fuel','ign','gen','burner','limiter','inlet')+range('spike'+i,'Spike travel')+toggle('bypass','hyd','fire')+
      push('restart-'+i,'Restart inlet')+'</section>';
  }
  const groups={
    engines:()=>'<div class="actions"><button class="action" data-cmd="both"></button><button class="action muted" data-cmd="powercut">Stop both</button></div>'+
      '<section>'+switches('sync')+range('throttle','Both throttles')+read('net','Total thrust')+read('fuel','JP-7')+'</section>'+
      [0,1].map(groupPower).join('')+'<p>Starting here sets up the power, fuel and ignition switches. Use Cockpit → Cold start for the manual sequence.</p>',
    systems:()=>group('Power',switches('master','cart')+read('bus','Bus')+read('charge','Battery')+read('load','Load')+switches('nav','landing','pitot'))+
      group('Fuel',read('fuel','Total')+(!flight?range('load','Fuel load'):'')+read('cg','Centre of gravity')+read('heat','Fuel temperature')+switches('feed','balance','forward','aft','inert','door')+
        fields.map((t,j)=>read('tank'+j,'Cell '+t.name)).join('')+push('route-fuel','Trace fuel'))+
      group('Boost pumps','<p>Override individual pumps here or on the pilot’s right console. Green bands show active units in the fuel cutaway.</p>'+switches(...pumps.map(o=>o.k)))+
      group('Flight controls',read('hyd','Pressure')+switches('gear','nws','anti','brake','chute','roll','pitch','yaw','hold')+range('trim','Pitch trim',-100,100)+range('yawTrim','Yaw trim',-100,100))+
      group('Crew',read('cabin','Cabin')+read('air','Cabin altitude')+read('oxygen','Oxygen')+read('lox','O₂ litres · 1 / 2 / standby')+read('ln2','N₂ litres · 1 / 2 / 3')+read('ullage','Tank pressure')+switches('oxygen','reserve','cool','press','defog')+range('vent','Ventilation')+range('temp','Heat')+(!flight?switches('canopy','rear'):'')),
    air:()=>group('Air data',read('mach','Mach')+read('alt','Altitude')+read('tas','True airspeed')+read('temp','Stagnation temperature')+read('skin','Skin temperature')+
      read('sched','Spike travel')+read('fwdGate','Forward ports')+read('aftGate','Aft ports')+read('bypass','Compressor bleed')+
      (flight?'':range('mach','Mach',0,340)+range('alt','Altitude',0,26700,50)+push('cruise','Mach 3.2 test')+push('ground','Ground test')))+
      group('Life support and tank pressure',read('lox','O₂ litres · 1 / 2 / standby')+read('ln2','N₂ litres · 1 / 2 / 3')+read('ullage','Tank pressure')+switches('oxygen','reserve','inert','press'))+
      (flight?'':group('Instrument test',range('heading','Heading',0,359)+range('bank','Bank',-85,85)+range('theta','Pitch',-25,25)+range('vs','Climb',-120,120)+range('g','Load',-10,50)+push('level','Level attitude'))+
      group('Surface test',range('roll','Roll',-100,100)+range('pitch','Pitch',-100,100)+range('yaw','Yaw',-100,100)+push('neutral','Centre controls'))),
    mission:()=>group('Navigation',switches('navPower','align','scope','rsoTest')+read('stars','Alignment')+push('nextPage','Cycle display')+switches('timer')+read('time','Mission time'))+
      group('Cameras',switches('image','record','radar')+read('photos','Exposures')+read('data','Recorded data')+push('camera','Operate cameras')+push('expose','Expose frame')+push('sensors','Inspect sensors'))+
      group('Crew and lighting',switches('comm','vhf')+range('vol','Intercom volume')+switches('light','dim','test')+range('brightness','Panel lighting')),
    view:()=>group('Studio','<label class="cell">Quality<select id="quality"><option value="auto">Automatic</option><option value="high">High</option><option value="lite">Light</option></select></label>'+
      '<button data-cmd="preview" class="switch">Slow spin when off</button><button data-cmd="crew" class="switch">Crew aboard</button>'+
      push('home','Reset camera')+push('help','Model notes')+(flight?'':push('reset','Reset simulation')))+
      '<p>Light reduces geometry and shading cost. Automatic adapts to your graphics hardware. Changing quality reloads the studio.</p>'
  };
  function index(){
    ranges=Array.from(document.querySelectorAll('[data-range]'),x=>[x,x.dataset.range,x.parentElement.querySelector('output')||x.parentElement.parentElement.querySelector('output')]);
    switchesEl=Array.from(panel.querySelectorAll('[data-key]'));
    reads=Array.from(document.querySelectorAll('[data-read]'));
    active='';
  }
  function drawer(next='',force=false){
    if(next&&Object.hasOwn(groups,next))tab=next;
    panel.hidden=next||force?false:!panel.hidden;
    el('controls').setAttribute('aria-expanded',String(!panel.hidden));
    if(!panel.hidden){
      tabs.innerHTML=Object.keys(groups).map((k,j)=>button('tab-'+k,['Engines','Systems','Air','RSO','View'][j],k===tab)).join('');
      fieldsEl.innerHTML=groups[tab]();fieldsEl.scrollTop=0;
      if(el('quality'))el('quality').value=v.quality;
    }else fieldsEl.replaceChildren();
    index();live();
  }
  const scale=k=>k==='depth'?1000:k==='g'?10:['alt','heading','theta','bank','vs','azimuth'].includes(k)?1:100;
  function readRange(k){
    const i=+k.at(-1);
    if(k==='throttle')return p.lever;
    if(k.startsWith('throttle'))return p.engines[i].lever;
    if(k.startsWith('spike'))return p.sw['inlet'+i]?p.engines[i].spike:p.engines[i].manual;
    if(k.startsWith('fill'))return p.engines[i].lube.charge;
    if(k==='depth')return v.depth;
    if(k==='travel')return p.gear;
    if(k==='azimuth')return v.azimuth;
    if(k==='load')return p.fuel/total;
    if(k==='trim'||k==='yawTrim')return p[k];
    if(['heading','bank','theta'].includes(k))return p.air[k]*180/Math.PI;
    if(k in p.air)return p.air[k];
    return p.sw[k];
  }
  function rangeText(k,x){
    if(k==='azimuth')return Math.round(x)+'°';
    if(k==='depth'){
      const d=v.axis==='side'?(x-.5)*16.941:v.axis==='front'?x*32.74:x*5.647-2.123;
      return d.toFixed(2)+' m';
    }
    if(k==='alt')return Math.round(x).toLocaleString('en-US')+' m';
    if(k.startsWith('fill'))return x.toFixed(2)+' gal';
    if(k==='mach')return x.toFixed(2);
    if(k==='g')return x.toFixed(1)+' g';
    if(k==='vs')return Math.round(x)+' m/s';
    if(k.startsWith('spike'))return Math.round(x*660.4)+' mm';
    if(['heading','bank','theta'].includes(k))return Math.round(x)+'°';
    return pct(x);
  }
  function readout(k){
    const j=+k.at(-1),e=p.engines[j];
    if(k.startsWith('phase'))return e.phase+' · '+rpm(e);
    if(k.startsWith('thrust'))return kN(e.thrust);
    if(k.startsWith('flow'))return e.flow.toFixed(2)+' kg/s';
    if(k.startsWith('egt'))return celsius(e.egt);
    if(k.startsWith('sump'))return (e.lube.low?'LOW · ':'')+e.lube.tank.toFixed(2)+' gal';
    if(k.startsWith('oil'))return celsius(e.oil)+' · '+psi(e.oilP);
    if(k.startsWith('teb'))return e.shots;
    if(k.startsWith('tank'))return kg(p.tanks[j]);
    if(k.startsWith('quantity'))return pct(p.tanks[j]/fields[j].max);
    const unit=p.engines[v.unit];
    switch(k){
      case 'pitch':case 'roll':case 'yaw':return Math.round(p.air[k]*100)+'%';
      case 'rpm':return rpm(unit);
      case 'lubP':return psi(unit.oilP);
      case 'lubT':return celsius(unit.oil);
      case 'valve':return unit.lube.relief>.05?'Bypass':unit.lube.blocked?'Blocked':'Clear';
      case 'status':return unit.phase;
      case 'temp':return celsius(p.totalTemp);
      case 'tempUnit':return celsius(unit.egt);
      case 'throttle':return pct(unit.lever);
      case 'fuel':return kg(p.fuel);
      case 'net':return kN(p.thrust);
      case 'charge':return pct(p.charge);
      case 'bus':return p.bus.toFixed(1)+' V';
      case 'load':return p.amps.toFixed(0)+' A';
      case 'cg':return p.cg.toFixed(2)+' m';
      case 'heat':return celsius(p.fuelHeat);
      case 'hyd':return psi(p.hyd);
      case 'air':return Math.round(p.cabinAlt).toLocaleString('en-US')+' m';
      case 'cabin':return celsius(p.cabin);
      case 'oxygen':return pct(p.oxygen/100);
      case 'lox':return p.lox.map(x=>x.toFixed(2)).join(' / ');
      case 'ln2':return p.ln2.map(x=>x.toFixed(1)).join(' / ');
      case 'ullage':return p.tankPSI.toFixed(2)+' psi';
      case 'n2':return pct(p.nitrogen/100);
      case 'skin':return celsius(p.skin);
      case 'mach':return p.air.mach.toFixed(2);
      case 'alt':return Math.round(p.air.alt).toLocaleString('en-US')+' m';
      case 'tas':return Math.round(p.air.speed*3.6).toLocaleString('en-US')+' km/h';
      case 'sched':return Math.round(unit.spike*660.4)+' mm';
      case 'fwdGate':return pct(unit.door);
      case 'aftGate':return pct(unit.aft);
      case 'bypass':return pct(unit.bleed);
      case 'photos':return p.photos;
      case 'data':return p.data.toFixed(1)+' MB';
      case 'stars':return pct(p.alignment);
      case 'time':return new Date(p.clock*1000).toISOString().slice(11,19);
      case 'wheels':return Math.round(p.wheelSpeed*3.6)+' km/h';
      case 'brakes':return celsius(p.tireHeat);
    }
  }

  const labels=()=>button('labels','Labels',v.labels,'tag');
  const back=()=>button('full','Aircraft',null,'back');
  const operate=(k,name)=>button('sw-'+k,name,p.sw[k]);
  function tools(){
    let main='',extra='',stats=[],engine=v.mode==='engine',cut=v.mode==='cutaway',cockpit=v.mode==='cockpit';
    const item=(k,t,icon)=>button(k,t,v[k],icon);
    const sides=()=>button('side',v.side<0?'Port':'Starboard',null,'orbit');
    const sub=(k,t,icon)=>button('sub-'+k,t,v.sub===k,icon);
    const gear=()=>operate('gear',p.sw.gear?'Retract':'Extend');
    const camera=()=>button('camera',p.sw.image&&p.powered?'Stop camera':'Run camera',p.sw.image&&p.powered);
    if(v.bay==='gear'){
      main=back()+'<i></i>'+['Nose','Left main','Right main'].map((t,j)=>button('gear-'+j,t,v.gear===j)).join('')+'<i></i>'+gear()+item('explode','Explode','layers');
      if(!flight)extra=(v.explode?'':field('travel','Travel'))+button('roll','Roll test',v.roll)+operate('brake','Brakes')+operate('landing','Lights');
      stats=[['Speed','wheels'],['Tyre','brakes'],['Hydraulic','hyd']];
    }else if(v.bay==='sensors'){
      main=back()+'<i></i>'+['Optical bar','Star tracker','Oblique'].map((t,j)=>button('sensor-'+j,t,v.sensor===j)).join('')+'<i></i>'+(v.sensor===1?button('align','Track stars',p.sw.align&&p.powered):camera())+button('rso','RSO');
      stats=[['Stars','stars'],['Exposures','photos'],['Recorded','data']];
    }else if(cockpit){
      main=item('guide','Guide','tag')+(!flight?button('cold',v.lesson?'End guide':'Cold start',v.lesson):'')+'<i></i>'+
        button('crewSeat',v.rear?'RSO':'Pilot',v.rear,'person')+stations.slice(0,v.rear?4:6).map((k,j)=>button('station-'+k,['Seat','Instruments','Left','Right','Stick','Pedals'][j],v.station===k)).join('')+
        operate('light','Lights');
      if(!v.rear&&(v.station==='seat'||v.station==='stick')&&!flight)extra=item('hands','Hands','person');
      if(!v.rear&&!v.lesson){
        main+=button('pilotScope','Periscope');
        const lenses=closeups[v.station];
        if(lenses){
          extra+=lenses.map(([key,title])=>button('detail-'+key,title,key===v.macro)).join('');
          if(v.macro&&!flight){
            if(v.macro==='attitude')extra+='<i></i>'+field('bank','Bank',-85,85)+field('theta','Pitch',-25,25);
            if(v.macro==='compass')extra+='<i></i>'+field('heading','Heading',0,359);
            if(v.macro==='airdata'||v.macro==='altimeter')extra+='<i></i>'+field('mach','Mach',0,340)+field('alt','Altitude',0,26700,50);
            if(v.macro==='engine'||v.macro==='lubrication')extra+='<i></i>'+button(p.engines.some(running)?'powercut':'both',p.engines.some(running)?'Stop engines':'Start engines',p.engines.some(running))+field('throttle','Throttle');
          }
        }
      }
      if(v.rear)extra=button('sw-pages','Display')+camera()+button('tab-mission','Mission');
    }else if(engine){
      main=button('engineSurfaces','Surface',null,'center')+labels()+button('unit',v.unit?'Right J58':'Left J58',null,'fan')+
        button('section','Section',v.section===1,'layers')+button('core','Core',v.section===2)+button('oil','Oil')+button('inlet','Inlet',v.install)+
        item('explode','Explode')+item('flow','Flow')+sub('more','More');
      if(v.oiling)main=button('oil','Engine',null,'back')+'<i></i>'+labels()+button('unit',v.unit?'Right J58':'Left J58',null,'fan')+
        (!flight?button('blockOil','Restrict filter',p.engines[v.unit].lube.blocked)+field('fill'+v.unit,'Oil fill',0,515,5)+button('serviceOil','Refill'):'');
      if(v.sub==='more')extra=sides()+button('service','Hide accessories',v.service)+'<i></i>'+button('tab-engines','Engine controls');
      else extra=button('preview','Slow spin',p.preview)+button('run-'+v.unit,'Start engine',false)+field('throttle'+v.unit,'Throttle')+
        (!flight?button('cruise','Mach 3.2',p.air.mach>3):'')+button('tab-engines','Power');
      if(v.sub==='finish'){
        main=button('surfaceClose','Back',null,'back')+'<i></i>'+button('unit',v.unit?'Right J58':'Left J58',null,'fan')+
          engineStudies.map(([k,title])=>button('study-'+k,title,v.study===k)).join('');
        extra=lighting.filter(([k])=>!['hall','sky'].includes(k)).map(([k,title])=>button('lamp-'+k,title,k===v.lamp)).join('')+
          '<i></i>'+field('azimuth','Light angle',0,360)+'<i></i>'+button('preview','Slow spin',p.preview)+button('run-'+v.unit,'Start engine',false)+field('throttle'+v.unit,'Throttle');
      }
      stats=[[v.unit?'Right':'Left','status'],['Shaft','rpm'],['Exhaust','tempUnit'],[v.install?'Spike':'Mach',v.install?'sched':'mach']];
      if(v.oiling)stats=[['Tank','sump'+v.unit],['Oil','lubP'],['Temp','lubT'],['Filter','valve']];
    }else if(cut){
      if(v.axis){
        main=(v.route?button('resumeSystem','System',null,'back'):back())+'<i></i>'+['front','side','top'].map((k,j)=>button('slice-'+k,['Nose to tail','Side','Top'][j],v.axis===k)).join('')+
          item('reverse','Reverse')+item('edges','Edges');
        extra=field('depth','Slice',0,1000);
      }else{
        main=labels()+sides()+sub('skin','Skin','layers')+sub('trace','Systems','trace')+button('gear','Gear')+button('sensors','Sensors')+button('slice-front','Slice',null,'cut');
        if(v.sub==='skin')extra=item('bare','Both sides')+item('frames','Frames')+item('hideWing','Hide wing')+item('openEngine','Section J58')+item('crew','Crew');
        if(v.sub==='trace')extra=routes.map((k,i)=>button('route-'+k,['Fuel','Electrical','Hydraulics','Linkages','Air','Structure'][i],v.route===k)).join('')+(v.route?'<i></i>'+item('isolate','Isolate')+button('full','Clear'):'');
        if(v.route==='fuel'){
          if(v.fuelZone.startsWith('cell')){
            extra=button('line-','Fuel',null,'back')+'<i></i>'+[3,6,7].map(i=>
              button('line-cell'+i,'Tank '+fields[i].name,v.fuelZone==='cell'+i)).join('')+
              button('coverOff',v.coverOff?'Fit cover':'Remove cover',v.coverOff)+(!flight?field('load','Fuel load'):'');
          }else extra=button('route-fuel','Fuel',null,'back')+'<i></i>'+button('focus-pumps','Boost pumps')+button('focus-sump','Sump')+
            button('line-outlet','Tail line',v.fuelZone==='outlet')+button('line-valve',v.side<0?'Left valve':'Right valve',v.fuelZone==='valve')+
            item('dumpTest','Flow test')+button('outletSkin','Outside')+'<i></i>'+button('line-cell6','Wing tanks')+item('isolate','Isolate');
        }
        if(['power','hydraulic'].includes(v.route)){
          const electrical=v.route==='power';
          extra=button('route-'+v.route,electrical?'Electrical':'Hydraulics',null,'back')+'<i></i>'+
            (electrical?button('focus-battery','Battery')+button('focus-supply','Distribution'):
              button('focus-manifold','Manifold')+button('focus-actuator','Actuator'))+
            button('focus-drive','Accessory drive')+button(electrical?'focus-alternator':'focus-tandem',electrical?'Generator':'Pumps')+'<i></i>'+item('isolate','Isolate');
        }
        if(v.route==='linkage'){
          extra=button('route-linkage','Linkages',null,'back')+'<i></i>'+(!flight?item('exercise','Cycle')+button('manualTest','Manual'):'')+
            ['column','cables','mixer','relay','fin'].map((k,i)=>button('focus-'+k,['Stick','Cables','Mixer','Elevons','Rudder'][i])).join('')+'<i></i>'+item('isolate','Isolate');
          stats=[['Pitch','pitch'],['Roll','roll'],['Yaw','yaw']];
        }else if(v.route)stats=v.route==='fuel'?[['Fuel','fuel'],['CG','cg'],['Fuel temp','heat']]:v.route==='power'?[['Bus','bus'],['Load','load'],['Battery','charge']]:v.route==='hydraulic'?[['Hydraulics','hyd'],['Thrust','net']]:v.route==='air'?[['Oxygen','oxygen'],['Nitrogen','n2'],['Tanks','ullage']]:[];
        if(v.route==='fuel'&&v.fuelZone.startsWith('cell')){
          const i=+v.fuelZone.at(-1);
          stats=[['Tank '+fields[i].name,'tank'+i],['Fill','quantity'+i],['Total','fuel']];
        }
      }
    }else if(v.sub==='finish'){
      const family=bookmarks.find(g=>g.includes(v.study));
      main=button('surfaceClose','Back',null,'back')+'<i></i>'+studies.map(([k,title])=>{
        const group=bookmarks.find(g=>g.includes(k));
        if(group&&k!==group[1])return '';
        return button('study-'+k,group?.[0]||title,group?family===group:k===v.study);
      }).join('');
      extra=lighting.map(([k,title])=>button('lamp-'+k,title,k===v.lamp)).join('')+'<i></i>'+field('azimuth',family?.[1]==='gear'?'Angle':'Light angle',0,360);
      if(family){
        extra+='<i></i>'+studies.filter(([k])=>family.includes(k)).map(([k,t])=>button('study-'+k,t,v.study===k)).join('');
        if(family[1]==='canopy'){
          extra+=item('crew','Crew','person');
          if(!flight)extra+=operate('canopy',p.sw.canopy?'Close pilot':'Open pilot')+
            (v.study==='pair'?operate('rear',p.sw.rear?'Close RSO':'Open RSO'):'');
        }
        if(family[1]==='gear'&&!flight)extra+='<i></i>'+field('travel','Travel')+gear();
        if(v.study==='elevon'&&!flight)extra+=field('pitch','Pitch',-100,100);
      }
      if(family?.[1]==='tracker'){
        const track=v.study==='tracker';
        extra+=track?button('align',p.sw.align&&p.powered&&p.sw.navPower?'Stop tracking':'Track stars',p.sw.align&&p.powered&&p.sw.navPower):camera();
        extra+=button('opticInside','Inside',null,'layers');
      }
      if(v.study==='starter'){
        extra+='<i></i>'+button('otherPad',v.unit?'Right J58':'Left J58',null,'fan')+
          (flight?'':button('lid',v.uncovered?'Refit panel':'Remove panel',v.uncovered))+button('padBench','Inside',null,'layers');
      }
      if(v.study==='outlet')extra+='<i></i>'+button('outletInside','Inside',null,'layers');
      if(v.study==='chute'){
        extra+='<i></i>'+(!flight&&!p.sw.chute?button('hatch',v.unlatched?'Close doors':'Open doors',v.unlatched):'')+
          operate('chute',p.sw.chute?'Repack':'Deploy');
      }
      if(v.study==='refuel'){
        extra+='<i></i>'+(flight?'':operate('master','Battery'))+operate('door',p.sw.door?'Close port':'Open port');
      }
      if(v.study==='tip'||v.study==='lamps'){
        extra+='<i></i>'+(flight?'':operate('master','Battery'))+(v.study==='tip'?operate('nav','Position lights'):operate('landing','Landing lights'));
      }
      if(v.lamp==='sky'&&v.study==='airframe'&&!flight)extra+='<i></i>'+button('cruise',p.air.mach>3?'Ground test':'Mach 3.2',p.air.mach>3);
      if(v.study==='scope'){
        if(v.lookAft){
          main=button('eyepiece','Periscope',null,'back')+'<i></i>'+button('sight-left','Port')+button('sight-zero','Aft')+button('sight-right','Starboard')+'<i></i>'+button('returnPilot','Pilot seat',null,'person');
        }else{
          extra+='<i></i>'+button('scopeRaise',v.raised?'Stow':'Raise',v.raised);
          extra+=p.sw.canopy?operate('canopy','Close hatch'):button('eyepiece','Look aft');
        }
      }
    }else{
      main=button('surfaces','Surface',null,'center')+labels()+item('crew','Crew','person')+(!flight?operate('canopy','Pilot canopy')+operate('rear','RSO canopy'):'')+gear()+operate('chute','Chute')+button('tab-air','Air data');
    }
    const brand=engine?'Pratt & Whitney':'Lockheed',series=engine?'JT11D-20':'SR-71A';
    put(el('brand'),brand);put(el('series'),series);put(el('title'),engine?'J58':'Blackbird');
    put(el('type'),engine?(v.unit?'Right engine':'Left engine'):'61-7972');put(el('year'),engine?'Turbojet':'1964');
    el('room').dataset.mode=v.mode;
    el('room').toggleAttribute('data-eyepiece',!!v.lookAft);
    el('room').toggleAttribute('data-wells',v.mode==='exterior'&&v.sub==='finish'&&bookmarks.find(g=>g.includes(v.study))?.[1]==='gear');
    document.body.dataset.finish=v.sub==='finish'?v.lamp:'';
    for(const x of document.querySelectorAll('button[data-mode]')){
      if(x.dataset.mode===v.mode)x.setAttribute('aria-current','page');else x.removeAttribute('aria-current');
    }
    el('tools').innerHTML=main;el('extras').hidden=!extra;el('extras').innerHTML=extra;
    if(v.sub==='finish'&&!v.lookAft){
      for(const id of ['tools','extras']){
        const strip=el(id),focus=strip.querySelector('[data-cmd^="study-"][aria-pressed="true"]');
        if(focus&&strip.scrollWidth>strip.clientWidth+2){
          const left=focus.offsetLeft,preferred=left+(focus.offsetWidth-strip.clientWidth)/2;
          strip.scrollLeft=left+focus.offsetWidth<strip.clientWidth-14?0:preferred;
        }
      }
    }
    status.hidden=!stats.length;
    status.innerHTML=stats.map(([title,k])=>'<div><small>'+title+'</small><b data-read="'+k+'"></b></div>').join('');
    index();live();
  }
  function live(){
    const next=[p.preview,p.sw.sync,v.spin,v.crew,v.roll,v.exercise,p.sw.gear,p.engines.map(e=>running(e)?1:0).join(''),p.air.mach>3].join();
    if(next!==active){
      active=next;on('spin',v.spin);
      for(const [k,t]of [['preview',p.preview],['crew',v.crew],['roll',v.roll],['exercise',v.exercise],['cruise',p.air.mach>3],['inlet',v.install]]){
        for(const b of document.querySelectorAll('[data-cmd="'+k+'"]'))flag(b,t);
      }
      for(const b of document.querySelectorAll('[data-cmd^="run-"]')){
        const e=p.engines[+b.dataset.cmd.at(-1)];
        put(b,running(e)?'Stop'+(b.closest('#drawer')?'':' engine'):'Start'+(b.closest('#drawer')?'':' engine'));
        b.classList.toggle('active',running(e));flag(b,running(e));
      }
      for(const b of document.querySelectorAll('#bottom [data-cmd="sw-gear"]')){
        put(b,p.sw.gear?'Retract':'Extend');flag(b,p.sw.gear);
      }
      const quick=document.querySelector('[data-cmd="standRun"]');
      if(quick){
        const hot=p.engines.some(running);
        put(quick.querySelector('span'),hot?'Stop':'Run');
        quick.title=hot?'Shut down both engines':'Run both engines at Mach 3.2';
        quick.setAttribute('aria-label',quick.title);flag(quick,hot);
      }
      const both=document.querySelector('[data-cmd="both"]');
      if(both){put(both,'Start both');both.disabled=p.engines.every(running)}
    }
    for(const node of reads)put(node,readout(node.dataset.read));
    for(const b of switchesEl){
      const k=b.dataset.key;flag(b,p.sw[k]);put(b.querySelector('output'),valueOf(p,k));
    }
    for(const [x,k,out]of ranges){
      const val=readRange(k),a=Math.round(val*scale(k));
      if(+x.value!==a&&!x.matches(':active'))x.value=a;
      put(out,rangeText(k,val));
    }
  }
  return {tools,index,live,drawer,scale,get tab(){return tab}};
}
