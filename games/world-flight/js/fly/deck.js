// A closer view of the aircraft already in the world. Control centres come
// from its moving joints, so changing detail levels needs no separate layout.
import * as THREE from 'three';
import { AXES } from './systems.js';

const $ = id=>document.getElementById(id);
const clamp=THREE.MathUtils.clamp;
// Eye, target (aircraft axes, metres), vertical lens angle and minimum width.
const VIEWS={
  panel:[[-2.697,0,1.098],[-3.295,0,.735],46.5,1.41],
  left:[[-2.815,-.07,1.097],[-2.887,-.303,.588],43,1.86],
  right:[[-2.815,.07,1.097],[-2.887,.303,.588],43,1.86],
  pedals:[[-2.63,.012,.941],[-3.142,0,.584],48,1.07]
};
const zone={
  panel:['battery','generator','pump','hyd','gyro','panel','nav','test'],
  left:['fuel','transfer','power','throttle','gear','flap','brake'],
  right:['landing','beacon','flood','sensors','tank','canopy','dimmer','trim'],
  pedals:AXES
};
const names={
  battery:'Battery', generator:'Generator', pump:'Fuel pump', hyd:'Hydraulic pump', gyro:'Gyroscopes',
  panel:'Instrument lights', nav:'Position lights', test:'Lamp test', fuel:'Fuel valve', transfer:'Reserve transfer',
  power:'Engine', throttle:'Throttle', gear:'Landing gear', flap:'Flaps', brake:'Air brakes', landing:'Landing light',
  beacon:'Beacon', flood:'Cabin light', sensors:'Electric instruments', tank:'Fuel gauge', canopy:'Canopy',
  dimmer:'Panel brightness', trim:'Pitch trim', column:'Control column', portPedal:'Left pedal', stbdPedal:'Right pedal'
};
const dials={
  speed:['Airspeed','km/h'], alt:['Altitude','m'], attitude:['Bank','°'], climb:['Vertical speed','m/s'],
  rpm:['Engine speed','rpm'], fuel:['Fuel quantity','kg'], oil:['Oil pressure','bar'], heading:['Heading','°'],
  pressure:['Hydraulics','bar'], egt:['Exhaust temperature','°C'], volt:['Bus voltage','V'], amps:['Battery current','A']
};
const analogue=['throttle','dimmer','trim'];
const text=(el,s)=>{if(el.textContent!==s)el.textContent=s;};
const pct=v=>Math.round(100*v)+'%';
const angle=180/Math.PI;

export class FlightDeck {
  constructor({flight,jet,camera,input,sound,leave,navigation}) {
    Object.assign(this,{flight,jet,camera,input,sound,leave});
    const box=this.box=$('deck');
    this.nav=navigation(box);
    this.point=new THREE.Vector3();this.aim=new THREE.Vector3();this.up=new THREE.Vector3();
    this.areas=[...box.querySelectorAll('[data-zone]')]; this.view='panel';
    this.areas.forEach(b=>b.onclick=()=>this.select(b.dataset.zone));
    $('deckDone').onclick=leave;
    $('deckMarks').onclick=()=>{
      box.classList.toggle('mark');
      $('deckMarks').setAttribute('aria-pressed',String(box.classList.contains('mark')));
    };
    $('deckCold').onclick=()=>this.reset(true);
    $('deckReset').onclick=()=>this.reset(false);
    this.axis={roll:0,pitch:0,yaw:0}; this.hand=null;
    this.centres=[];
    this.ui={
      move:(x,y)=>{this.nav.move(x,y);const k=this.nav.at?.dataset.control;if(k)this.hover(k);},
      accept:()=>this.nav.accept(),back:leave,start:leave,
      alt:()=>this.select(this.areas[(this.areas.findIndex(b=>b.dataset.zone===this.view)+1)%4].dataset.zone)
    };
    window.addEventListener('blur',()=>this.release());
  }

  open() {
    this.box.hidden=false; this.message=''; this.age=0;
    this.jet.cockpit(true);
    $('deckCold').hidden=!(this.flight.onGround && this.flight.vel.length()<2);
    this.select('panel');
    this.input.ui=this.ui;
    if(this.input.device==='pad') this.nav.open($('deckDone'));
    $('deckDone').focus({preventScroll:true});
  }
  close() {
    this.release();this.nav.close();this.box.hidden=true;this.input.ui=null;
    $('deckDone').blur();
  }
  reset(cold) {
    const f=this.flight;
    if(cold&&(!f.onGround||f.vel.length()>=2))return;
    f.systems.reset(f,cold);this.input.throttle=f.input.throttle;
    f.gearMode='auto';f.flapSet=0;this.select('panel');
    this.tell(cold?'Select the amber switch to begin':'Systems ready · fuel restored');
    this.sound.hit('click');
  }
  select(area) {
    if(!VIEWS[area])return;
    this.release();this.view=area;
    this.message='';this.inspect=null;this.model=null;
    for(const b of this.areas)b.setAttribute('aria-pressed',String(b.dataset.zone===area));
    this.build();
  }
  build() {
    const model=this.model=this.jet.active;
    const root=$('deckHits');
    root.replaceChildren();this.centres=[];
    for(const r of model.joints){
      const dial=r.kind==='dial';
      if(dial ? (this.view!=='panel'||!dials[r.key]) : r.kind!=='control'||!zone[this.view].includes(r.key))continue;
      const k=r.key, id=dial?'dial-'+k:k;
      const b=document.createElement('button');
      b.type='button';b.dataset.control=id;
      b.className='deck-hit'+(dial?' dial':'');
      b.setAttribute('aria-label',dial?dials[k][0]:names[k]);
      if(analogue.includes(k))b.setAttribute('role','slider');
      b.onpointerenter=()=>{if(!this.hand)this.hover(id);};
      b.onfocus=()=>this.hover(id);
      b.onpointerdown=e=>this.grip(e,b,id);
      b.onpointermove=e=>this.drag(e);
      b.onpointerup=e=>this.release(e);
      b.onpointercancel=e=>this.release(e,true);
      b.onlostpointercapture=e=>this.release(e,true);
      b.onclick=e=>{if(e.detail===0)this.operate(id);};
      b.onkeydown=e=>{
        if(!analogue.includes(k))return;
        const inc={ArrowUp:1,ArrowRight:1,ArrowLeft:-1,ArrowDown:-1}[e.key];
        if(inc){e.preventDefault();this.adjust(k,this.value(k)+inc*.05);}
        if(e.key==='Home'||e.key==='End'){e.preventDefault();this.adjust(k,e.key==='End'?1:k==='trim'?-1:0);}
      };
      root.append(b);
      // Use the centre of the moving handle rather than its hinge.
      const bounds=new THREE.Box3();
      for(const m of r.pivot.children) if(m.geometry?.boundingBox) bounds.union(m.geometry.boundingBox);
      const offset=new THREE.Vector3();
      if(!dial&&!bounds.isEmpty())bounds.getCenter(offset);
      if(r.motion==='lever')offset.y=THREE.MathUtils.lerp(bounds.min.y,bounds.max.y,.15);
      if(r.motion==='toggle')offset.y=THREE.MathUtils.lerp(bounds.min.y,bounds.max.y,.24);
      if(r.motion==='quadrant'){offset.y=THREE.MathUtils.lerp(bounds.min.y,bounds.max.y,.19);offset.x=.026;}
      if(k==='column')offset.set(.023,0,.410); // Middle of the ivory grip in pivot space.
      this.centres.push({r,id,b,offset,dial});
    }
  }
  hover(id) {this.inspect=id;this.message='';}
  tell(s) {this.message=s;this.until=this.age+2.8;}
  grip(e,b,id) {
    if(this.hand||e.button!==0)return;
    e.preventDefault();
    this.hover(id);
    if (b.hasPointerCapture(e.pointerId) || e.isTrusted) b.setPointerCapture(e.pointerId);
    this.spring=0;
    this.hand={pointer:e.pointerId,id,x:e.clientX,y:e.clientY,v:this.value(id),moved:false};
    if(id.endsWith('Pedal'))this.axis.yaw=id==='portPedal'?-1:1;
  }
  drag(e) {
    const h=this.hand;
    if(!h||e.pointerId!==h.pointer)return;
    const x=e.clientX-h.x,y=e.clientY-h.y;
    if(!h.moved && Math.hypot(x,y)<3)return;
    h.moved=true;
    const gain=1/Math.max(65, Math.min(innerHeight*.23,180));
    if(analogue.includes(h.id)) this.adjust(h.id,h.v+(x-y)*gain*(h.id==='trim'?2:1));
    if(h.id==='column'){
      this.axis.roll=clamp(x*gain*1.6,-1,1);
      this.axis.pitch=clamp(y*gain*1.6,-1,1);
    }
  }
  release(e,cancel=false) {
    const h=this.hand;
    if(!h||(e&&e.pointerId!==h.pointer))return;
    this.hand=null;
    if(e&&!cancel&&!h.moved&&!AXES.includes(h.id))this.operate(h.id);
    this.axis.roll=this.axis.pitch=this.axis.yaw=0;
  }
  value(k) {
    const f=this.flight;
    return k==='throttle'?f.input.throttle:f.systems.switches[k]??0;
  }
  adjust(k,v) {
    const f=this.flight;
    if(k==='throttle') f.input.throttle=this.input.throttle=clamp(v,0,1);
    else f.systems.set(k,v,f);
  }
  operate(k) {
    const f=this.flight, s=f.systems;
    this.hover(k);
    if(k.startsWith('dial-'))return;
    this.sound.hit('click');
    if(k==='gear') {
      if(f.cycleGear()==='locked')this.tell('Landing gear locked on the ground');
    } else if(k==='flap') f.notch(0);
    else if(analogue.includes(k)) {
      const v=this.value(k), lo=k==='trim'?-1:0;
      this.adjust(k,v>.995?lo:Math.min(1,v+.1));
    } else if(AXES.includes(k)) {
      if(k==='column') this.axis.pitch=.65;
      else this.axis.yaw=k==='portPedal'?-1:1;
      this.spring=this.age+.38;
    } else if(!s.set(k,k==='test'?1:1-s.switches[k],f))this.tell('Open the canopy while parked');
    if(s.guiding){
      const next=s.nextSwitch();
      if(next&&!zone[this.view].includes(next)) this.select(Object.keys(zone).find(a=>zone[a].includes(next)));
    }
  }

  description(id) {
    const f=this.flight,s=f.systems,c=s.switches;
    if(id?.startsWith('dial-')){
      const k=id.slice(5), [name,unit]=dials[k];
      const value=k==='alt'?f.pos.y:k==='heading'?s.gyroHeading:k==='attitude'?s.gyroBank*angle:this.jet.active.readings[k];
      return name+' · '+value.toFixed(['volt','amps','oil','climb'].includes(k)?1:0)+(unit==='°'?'':' ')+unit;
    }
    if(!id)return ({panel:'Select a gauge or switch',left:'Drag the throttle or select a lever',right:'Drag a knob or select a switch',pedals:'Drag the stick or hold a pedal'})[this.view];
    const title=names[id]+' · ';
    if(id==='gear') return title+(f.onGround?'Down · locked':(f.gearMode==='auto'?'Auto · ':'Manual · ')+(f.gearDown?'Down':'Up'));
    if(id==='flap')return title+Math.round(f.flapSet*f.spec.flap.deg/f.spec.flap.steps)+'°';
    if(id==='test') return title+(c.test ? 'Testing' : 'Press for two seconds of light');
    if(id==='tank')return title+(c.tank?'Reserve ':'Main ')+Math.round(c.tank?s.reserve:s.main)+' kg';
    if(id==='transfer'&&c.transfer)return title+(s.transferring?'Transferring · ':'Standing by · ')+Math.round(s.reserve)+' kg left';
    if(id==='fuel')return title+(c.fuel?'Open':'Closed');
    if(id==='power')return title+(!c.power?'Off':s.burning?'Running':s.starter?'Starting':!s.bus?'No power':'Check fuel valve and pump');
    if(id==='canopy')return title+(c.canopy?'Open':'Closed');
    if(id==='column')return title+'Drag to deflect';
    if(id.endsWith('Pedal'))return title+'Hold to deflect';
    if(analogue.includes(id))return title+pct(this.value(id))+' · Drag to adjust';
    return title+(c[id]?'On':'Off');
  }
  // The world origin can move, so only the relative camera pose is stored.
  update(dt) {
    const f=this.flight, s=f.systems, cam=this.camera, jet=this.jet;
    this.age+=dt;
    if (this.spring && this.age>this.spring && !this.hand) {
      this.spring=0;this.axis.roll=this.axis.pitch=this.axis.yaw=0;
    }
    if(this.model!==jet.active)this.build();
    const n=Math.max(1,Math.ceil(60*dt));
    for(let i=0;i<n;i++)f.equipment(dt/n);
    jet.pose(dt,{flight:f, surfaces:null, ...this.axis, parked:0, throttle:f.input.throttle, flap:f.flap});
    jet.root.updateMatrixWorld(true);
    const matrix=jet.active.model.matrixWorld;
    const [eye,at,lens,minAspect]=VIEWS[this.view];
    cam.position.fromArray(eye).applyMatrix4(matrix);
    const side=this.view==='left'||this.view==='right';
    const upright=side&&cam.aspect<.97;
    cam.up.copy((upright?this.up.set(-1,0,.1):this.up.set(0,0,1)).transformDirection(matrix));
    cam.lookAt(this.aim.fromArray(at).applyMatrix4(matrix));
    const framed=side && upright ? Math.max(2.28,1.07/cam.aspect) : Math.max(1, minAspect/cam.aspect);
    const little=innerHeight<500 && !side?1.13:1;
    cam.fov=2*angle*Math.atan(Math.tan(.5*lens/angle)*framed*little);
    cam.near=.016;cam.far=1500;cam.updateProjectionMatrix();cam.updateMatrixWorld(true);
    const w=this.box.clientWidth,h=this.box.clientHeight, p=this.point;
    const next=s.nextSwitch();
    const span=this.view==='panel'?Math.min(h/11,w/15):Math.min(h/10,w/18);
    for(const a of this.centres){
      const {r,id,b,offset,dial}=a;
      p.copy(offset).applyMatrix4(r.pivot.matrixWorld).project(cam);
      const px=(1+p.x)*w*.5,py=(1-p.y)*h*.5;
      b.style.left=px.toFixed(2)+'px';b.style.top=py.toFixed(2)+'px';
      b.style.width=b.style.height=clamp(span*(dial?1.4:1),24,dial?66:48).toFixed(2)+'px';
      b.classList.toggle('next',next===id);
      b.classList.toggle('selected',id===this.inspect);
      if(analogue.includes(id)){
        b.setAttribute('aria-valuemin',id==='trim'?'-100':'0');b.setAttribute('aria-valuemax','100');
        b.setAttribute('aria-valuenow',String(Math.round(100*this.value(id))));
      }else if(!dial&&id in s.switches)b.setAttribute('aria-pressed',String(!!s.switches[id]));
    }
    let message;
    if(next) message='Cold start · '+(zone[this.view].includes(next)?'Select '+names[next]:'Go to '+Object.keys(zone).find(k=>zone[k].includes(next))+' for '+names[next]);
    else if(s.guiding)message='Starting · watch the engine speed';
    else if(this.message&&this.until>this.age)message=this.message;
    else message=this.description(this.inspect);
    text($('deckHint'),message);
    text($('deckRPM'),Math.round(s.rpm)+' rpm');
    text($('deckElec'),s.volt.toFixed(1)+' V');
    text($('deckHyd'),Math.round(s.pressure)+' bar');
    const status=!s.bus?'No electrical power':s.starter?'Starting':!s.burning?'Engine off':s.pressure<34?'No hydraulics':s.main<95?'Low fuel':'Engine running';
    text($('deckStatus'),status);
    $('deckStatus').classList.toggle('caution',status!=='Engine running');
    this.sound.update({spool:(.30+.7*f.spool)*s.core,speed:0,where:'cockpit',dist:.68,aft:-.79,
      moving:+(s.authority>0&&Math.abs(f.gear-Number(f.gearDown))>.008)});
  }
}
