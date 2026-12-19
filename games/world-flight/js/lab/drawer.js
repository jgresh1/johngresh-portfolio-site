import {breakers,nameOf,positionOf,valueOf} from './controls.js';
import {el,put,button,flag,range,deg,celsius,pct,rpm,ltr} from './instrumentation.js';
const row=(k,label)=>'<div class="cell">'+label+'<output data-value="'+k+'"></output></div>';
const group=body=>'<section>'+body+'</section>';
const head=s=>'<h3>'+s+'</h3>';
const named=(p,k)=>'<button class="switch'+(k.startsWith('start')?' push':'')+'" data-op="'+k+'">'+nameOf(p,k).replace(' breaker','')+'<output></output></button>';
const pad=(...buttons)=>'<div class="actions">'+buttons.join('')+'</div>';
const action=(k,label,style='')=>'<button class="action '+style+'" data-cmd="'+k+'">'+label+'</button>';
const opts=[['power','Engines'],['air','Airframe'],['panel','Panel'],['data','Gauges'],['bus','Breakers']];
const degrees=180/Math.PI;

export function drawer(p,v,session,layout){
  const panel=el('drawer'),tabs=el('tabs'),fields=el('fields');
  let tab='power',refs={};
  const ad=p.twin;
  const switches=(...keys)=>keys.map(k=>named(p,k)).join('');
  function draw(){
    const twin=ad&&tab==='power';
    tabs.innerHTML=opts.map(([key,label])=>button('tab-'+key,label,key===tab)).join('');
    let html='';
    if(tab==='power'){
      html=head(p.spec.name);
      html+=group(range('throttle',ad?'Linked throttles':'Throttle')+
        '<button class="switch" data-cmd="slow">Slow spin<output></output></button>');
      if(twin)html+=pad(action('both','Start both'),action('stop','Stop both','muted'));
      p.engines.forEach((e,i)=>{
        const name=ad?(i?'Right engine':'Left engine'):'Palas';
        const header='<div class="engineCard"><div><strong>'+name+'</strong><output data-value="state'+i+'"></output></div>'+action('motor'+i,'Start')+'</div>';
        html+=group(header+(ad?range('throttle'+i,name+' lever'):'')+
          row('rpm'+i,'Shaft speed')+row('temp'+i,'Exhaust temperature')+row('pr'+i,'Pressure ratio')+
          row('oil'+i,'Oil pressure')+row('flow'+i,'Fuel flow')+row('thrust'+i,'Thrust'));
      });
      html+=head('Fuel')+group(ad?row('tank0','Forward · left')+row('tank1','Aft · right')+switches('eq')+row('transfer','Balance flow'):
        row('tank0','Main tank')+row('feed','Delivery pressure')+switches('fuel'));
      if(!session?.flight)html+=group(range('load0',ad?'Forward tank':'Fuel load')+(ad?range('load1','Aft tank'):''));
      html+='<p>Start sets up power, fuel and ignition. For a manual start, use the Panel tab or operate the cockpit switches.</p>';
    }else if(tab==='air'){
      if(ad){
        html=head('Oblique wing')+group(switches('master')+row('swept','Bearing angle')+range('sweep','Target angle',0,60)+
          (session?.flight?switches('autoSkew'):'')+switches('skew0','skew1'))+
          pad(action('sweep0','Straight'),action('sweep60','Full sweep'))+
          '<p>The master powers both motors. A single drive turns the wing at half speed.</p>';
      }
      html+=head('Flight controls')+group((ad?'':switches('brake'))+range('trim','Pitch trim',-100)+
        (ad?range('rollTrim','Roll trim',-100)+range('yawTrim','Yaw trim',-100):''));
      html+=head('Ground controls')+group(ad?range('toe0','Left brake')+range('toe1','Right brake'):range('toe0','Wheel brakes'));
      if(!session?.flight){
        html+=head('Control surface test')+group(range('roll','Ailerons',-100)+range('pitch','Elevator',-100)+range('yaw','Rudder',-100))+
          pad(action('neutral','Center surfaces','muted'));
      }
      html+=head('Inspection')+group('<label class="cell">Rendering<select id="quality" aria-label="Rendering quality"><option value="auto">Adaptive</option><option value="lite">Light</option><option value="high">High</option></select></label>');
      if(!session?.flight)html+=pad(action('reset','Reset aircraft','muted'));
    }else if(tab==='panel'){
      html=head('Electrical')+group(switches('master')+row('bus','DC bus')+row('amps','Battery current')+row('charge','Battery charge'));
      if(ad){
        for(let i=0;i<2;i++)html+=head(i?'Right engine':'Left engine')+group(switches('run'+i,'normal'+i,'start'+i,'fire'+i));
        html+=head('Flight test')+group(switches('data','camera')+row('recorded','Recording')+switches('eq','oxygen')+row('o2','Oxygen supply'));
        html+='<p>For a manual start, switch on master power. Set the selected engine to Run and Norm, then press its starter.</p>';
      }else{
        html+=head('Démarrage')+group(switches('fuel','pump0','ignition','start0'));
        html+='<p>For a manual start, switch on Contact, open Essence, switch on Pompe and Allumage, then press Démarrage.</p>';
      }
      html+=head('Equipment')+group(switches('radio','nav','lamps')+row('radio','Radio state')+range('vhf','VHF frequency',11800,13695,5)+range('volume','Radio volume'));
    }else if(tab==='data'){
      html=head('Air data')+group(row('ias','Indicated speed')+row('height','Pressure altitude')+
        row('total','Total pressure')+row('ambient','Static pressure')+row('dynamic','Differential'))+
        pad(action('lines','Trace lines'),action('instruments','View dials','muted'));
      if(session?.flight){
        html+=group(row('tas','True airspeed')+row('course','Heading')+row('load','Acceleration'));
        html+='<p>The instruments show the held flight. Use the hangar inspection to test pressure lines and needles.</p>';
      }else{
        html+=head('Instrument test')+group(range('test-speed','True airspeed',0,ad?450:560)+
          range('test-alt','Altitude',0,9000,25)+(ad?'':range('test-vs','Climb rate',-10,10)))+
          group(['sealRam','sealStatic'].map((k,i)=>'<button class="switch" data-cmd="'+k+'">'+(i?'Static line':'Pitot line')+'<output></output></button>').join(''))+
          '<p>Trap pressure in either line, then change speed or altitude. The orange trace shows total pressure. Blue shows static pressure. This test moves the instruments and probes.</p>'+
          group((ad?switches('master','data')+range('test-alpha','Angle of attack',-15,15):
            range('test-heading','Heading',0,359)+range('test-turn','Turn rate',-6,6))+
            range('test-beta','Sideslip',-12,12)+range('test-g','Load factor',-4,8,.1))+
          pad(action('testReset','Reset test','muted'));
      }
    }else{
      html=head('Circuit breakers')+group(row('bus','Bus voltage')+row('amps','Battery current'))+
        '<p>Pull a breaker to disconnect its circuit. Reset it before attempting to restart that system.</p>'+
        group(breakers(p).map(([,,key])=>named(p,'cb:'+key)).join(''))+pad(action('restore','Reset breakers','muted'));
    }
    fields.innerHTML=html;
    const quality=el('quality');if(quality)quality.value=v.quality;
    refs={};
    for(const k of ['op','range','number','value','cmd'])refs[k]=[...fields.querySelectorAll('[data-'+k+']')].map(n=>[n,n.dataset[k]]);
    sync();fields.scrollTop=0;
  }
  function sync(){
    if(panel.hidden||!refs.value)return;
    const values={
      bus:p.bus.toFixed(1)+' V',amps:(p.amps>0?'+':'')+p.amps.toFixed(1)+' A',charge:pct(p.charge/p.spec.battery),
      transfer:(p.transfer*60).toFixed(2)+' L/min',swept:deg(p.skew),feed:p.engines[0].feed.toFixed(2)+' bar',
      recorded:Math.floor(p.recorded)+' s',o2:pct(p.oxygen/100),radio:p.sw.radio&&p.powered&&p.enabled('radio')?'Online':'Off'
    };
    p.engines.forEach((e,i)=>{
      values['rpm'+i]=rpm(e);values['state'+i]=e.trip||e.phase;values['oil'+i]=e.oil.toFixed(2)+' bar';
      values['flow'+i]=e.flow.toFixed(1)+' kg/h';values['thrust'+i]=Math.round(e.thrust)+' N';
      values['pr'+i]=e.pressure.toFixed(2)+' ∶ 1';values['temp'+i]=celsius(e.egt);
      values['tank'+i]=ltr(p.tanks[i]);
    });
    if(tab==='data'){
      const a=p.ports,hpa=x=>(x/100).toFixed(1)+' hPa';
      Object.assign(values,{
        total:hpa(a.ram),ambient:hpa(a.static),dynamic:hpa(a.ram-a.static),
        height:Math.round(a.alt)+' m',ias:ad?(a.speed*1.943844).toFixed(1)+' kt':(a.speed*3.6).toFixed(1)+' km/h',
        tas:(p.air.speed*3.6).toFixed(1)+' km/h',course:Math.round(a.heading)%360+'°',load:a.g.toFixed(2)+' g'
      });
    }
    for(const [n,key] of refs.value)put(n,values[key]);
    for(const [n,key] of refs.op){
      flag(n,positionOf(p,key));put(n.lastElementChild,valueOf(p,key));
    }
    for(const [n,key] of refs.cmd){
      if(key==='sealRam'||key==='sealStatic'){
        const sealed=p.ports[key];flag(n,sealed);put(n.lastElementChild,sealed?'Trapped':'Open');
      }
      if(key==='slow'){flag(n,p.preview);put(n.lastElementChild,p.preview?'On':'Off')}
      if(key.startsWith('motor')){
        const e=p.engines[+key.at(-1)],live=e.lit||e.start>0;
        put(n,live?'Stop':'Start');n.classList.toggle('active',!live);
      }
    }
    const thumbs={throttle:p.lever,throttle0:p.engines[0].lever,throttle1:p.engines[1]?.lever,
      load0:p.tanks[0]/p.spec.capacity[0],load1:ad?p.tanks[1]/p.spec.capacity[1]:0,
      trim:p.trim,yawTrim:p.yawTrim,rollTrim:p.rollTrim,volume:p.volume,toe0:p.toe[0],toe1:p.toe[1],
      sweep:p.skewTarget*.6,vhf:p.channel,roll:p.air.roll,pitch:p.air.pitch,yaw:p.air.yaw};
    const test=p.ports.test;
    const readTest=k=>{
      const unit=k.slice(5),a=test[unit];
      return +(unit==='speed'?a*3.6:unit==='alpha'||unit==='beta'?a*degrees:a).toFixed(1);
    };
    for(const [n,k] of refs.range){
      const val=k.startsWith('test-')?readTest(k):Math.round(thumbs[k]*100);
      if(+n.value!==val)n.value=val;
    }
    for(const [n,k] of refs.number){
      if(k.startsWith('test-')){
        const unit=({speed:' km/h',alt:' m',vs:' m/s',turn:'°/s',g:' g'})[k.slice(5)]||'°';
        put(n,readTest(k)+unit);
      }else put(n,k==='vhf'?p.channel.toFixed(2)+' MHz':k==='sweep'?deg(p.skewTarget):k==='throttle'&&p.split?'Split':pct(thumbs[k]));
    }
  }
  function set(next,focus){
    if(next===false||!next&&!panel.hidden){panel.hidden=true}
    else{panel.hidden=false;tab=next||((v.mode==='cockpit')?'panel':v.mode==='cutaway'?'air':'power');draw()}
    el('controls').setAttribute('aria-expanded',String(!panel.hidden));
    layout();
    if(focus)fields.querySelector('[data-range="'+focus+'"]')?.scrollIntoView({block:'center'});
  }
  return {sync,set,get visible(){return !panel.hidden}};
}
