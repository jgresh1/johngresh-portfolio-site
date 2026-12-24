// Standalone, deterministic systems model shared by the studio and World
// Flight. Distances in metres, time in seconds and fuel in kilograms. Rates
// and failure behaviour are illustrative, not an operational flight manual.
import {oilCircuit,oilStep} from './lubrication.js';
import {resetGas,gasStep} from './gas.js';
import {pumps,drawFrom,fuelControls} from './transfer.js';
const PI=Math.PI,TAU=PI*2,lb=.45359237;
export const fields=[
 ['1A',1650,11.32],['1',13770,13.34],['2',12970,16.48],['3',16160,19.952],
 ['4',9550,24.546],['5',11550,27.477],['6A',7610,24.591],['6B',7020,26.961]
].map(([name,weight,x])=>({name,max:weight*lb,x}));
export const total=fields.reduce((s,v)=>s+v.max,0);
export const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
export const norm=(x,a,b)=>clamp((x-a)/(b-a));
export const lag=(x,target,dt,time)=>target+(x-target)*Math.exp(-dt/time);
const ramp=(x,goal,dt,time)=>x+clamp(goal-x,-dt/time,dt/time);
export const ambient=h=>h<11000?288.15-.0065*Math.max(0,h):216.65+.001*Math.max(0,h-20000);
export const sonic=h=>Math.sqrt(401.87*ambient(h));
export const density=h=>h<11000?1.225*(ambient(h)/288.15)**4.25588:.36392*Math.exp(-(h-11000)/6360);
export const bypassPositions=[0,.15,.5,1];
export const spikeSchedule=mach=>norm(mach,1.6,3.2);
export const startPlan=[
  ['master','Power the battery bus'],['cart','Connect ground power'],['oxygen','Open crew oxygen'],['cool','Enable cooling'],
  ['pump0','Switch on the left boost pump'],['fuel0','Open the left fuel valve'],['ign0','Arm left ignition'],
  ['start0','Engage the left starter'],['gen0','Connect the left generator'],
  ['pump1','Switch on the right boost pump'],['fuel1','Open the right fuel valve'],['ign1','Arm right ignition'],
  ['start1','Engage the right starter'],['gen1','Connect the right generator'],['cart','Disconnect ground power',false]
];
export const keys={
  master:'Battery bus',cart:'Ground cart',nav:'Position lights',light:'Panel lights',test:'Lamp test',landing:'Landing lights',
  pitot:'Pitot heat',cool:'Fuel cooling',press:'Cabin pressure',defog:'Defog',oxygen:'Oxygen',brake:'Hold toe brakes',
  reserve:'Standby oxygen',feed:'Crossfeed',balance:'Auto balance',forward:'Forward transfer',aft:'Aft transfer',inert:'Tank inerting',door:'Refuel door',
  canopy:'Pilot canopy',rear:'RSO canopy',gear:'Landing gear',hyd0:'Left hydraulics',hyd1:'Right hydraulics',
  yaw:'Yaw damper',roll:'Roll damper',pitch:'Pitch damper',hold:'Attitude hold',navPower:'Navigation',align:'Star tracker',
  image:'Optical camera',record:'Recorder',scope:'Display power',pages:'Display page',radar:'Survey radar',
  comm:'Intercom',vhf:'Radio',nws:'Nosewheel steering',csc:'CSC / NWS',trimLeft:'Trim left',trimRight:'Trim right',up:'Channel up',down:'Channel down',chute:'Drag chute',trimUp:'Trim up',trimDn:'Trim down',
  trimZero:'Centre trim',brightness:'Lighting',vol:'Volume',vent:'Ventilation',temp:'Cabin heat',sync:'Link throttles',
  dim:'Dim annunciators',anti:'Anti-skid',cameraTest:'Shutter test',timer:'Mission clock',resetTime:'Reset clock',
  gauge:'Tank selector',reference:'Pitch reference',reserveReference:'Standby pitch reference',course:'Selected course',bearing:'Heading bug',rsoTest:'Display test',pitchTrim:'Pitch trim',cut:'Fuel cutoff'
};
for(let i=0;i<2;i++)for(const [k,t]of Object.entries({pump:'boost pump',fuel:'fuel valve',ign:'ignition',start:'starter',gen:'generator',inlet:'auto spike',bypass:'aft bypass',burner:'afterburner',fire:'fire shutoff',reset:'inlet restart',limiter:'temp limiter',throttle:'throttle'})){
  keys[k+i]=(i?'Right ':'Left ')+t;
}
for(const o of pumps)keys[o.k]='Boost pump '+o.id;
const IDLE=4000/7400;
function engine(live,lever){
  const n=live?IDLE+(1-IDLE)*norm(lever,0,.805):0,ab=live?norm(lever,.805,1):0;
  return {lever,n,rpm:n*7400,angle:0,driveAngle:0,exposure:0,cage:0,clock:0,lit:live,start:0,shots:live?14:16,phase:live?'Running':'Slow spin',
    flash:0,fire:+live,aug:ab>0,ab,egt:live?420+285*lever:22,lube:oilCircuit(live),oil:live?74:22,oilP:live?51:0,pressure:live?3000:0,surfaceP:live?3000:0,
    thrust:0,spike:0,manual:0,bleed:0,door:1,aft:0,power:live?lever:0,feed:0,flow:0,used:0,nozzle:0,cit:22,
    restart:0,unstart:false,overheat:0,trip:'',vent:0};
}
function switches(live){
  const s={master:live,cart:false,nav:live,light:live,test:false,landing:false,pitot:live,oxygen:live,reserve:false,cool:live,defog:true,
    press:true,brake:false,feed:false,balance:true,forward:false,aft:false,inert:true,door:false,canopy:false,rear:false,gear:!live,
    hyd0:true,hyd1:true,roll:true,pitch:true,yaw:true,hold:false,nws:true,navPower:live,align:live,scope:true,image:live,record:live,radar:false,
    comm:true,vhf:true,pages:0,chute:false,brightness:.74,vol:.53,vent:.45,temp:.55,sync:true,dim:false,anti:true,timer:live,
    gauge:0,reference:.5,reserveReference:.5,bearing:0,course:25/360,rsoTest:false};
  for(const i of [0,1])for(const k of ['gen','pump','fuel','ign','inlet','bypass','burner','fire','limiter'])s[k+i]=['gen','pump','fuel','ign'].includes(k)?live:['inlet','burner','limiter'].includes(k);
  s.bypass0=s.bypass1=0;
  for(const {k}of pumps)s[k]=false;
  return s;
}
export class Blackbird{
  constructor(live=false,lever=.0){
    this.id='sr71';this.twin=true;
    this.air={speed:0,mach:0,alt:0,heading:0,bank:0,theta:0,roll:0,pitch:0,yaw:0,g:1,alpha:0,beta:0,brake:0,vs:0,ground:true};
    this.tanks=fields.map(t=>t.max*(live?.76:.68));
    this.reset(live,lever);
  }
  reset(live=false,lever=0){
    this.ventFour=false;this.boost={};this.supply=[0,0];this.transfer=0;
    this.pumpFlags=[new Uint8Array(7),new Uint8Array(7)];
    this.lever=lever;this.sw=switches(live);this.engines=[engine(live,lever),engine(live,lever)];
    this.preview=!live;this.onCart=false;this.elapsed=0;this.used=0;this.amps=0;this.charge=.988;this.bus=live?28:0;this.hyd=live?3000:0;
    this.holdCommand=0;
    this.canopy=this.rear=this.refuel=this.chute=this.trim=this.diff=this.yawTrim=this.rollTrim=this.toeDifference=0;
    this.brake=this.wheelBrake=this.rolled=this.wheelSpeed=0;this.gear=+!live;this.tireHeat=21;
    this.wipe=0;this.surfaces=live?3000:0;this.power=live?lever:0;this.totalTemp=20;this.skin=21;resetGas(this);this.cabin=21;this.cabinAlt=0;this.oil=20;
    this.channel=9;this.clock=0;this.exp=0;this.alignment=+live;this.scan=0;this.photos=0;this.data=0;this.flash=0;
    this.fuelHeat=20;this.manualMach=0;this.starterTime=0;this.targetMach=null;this.motion=false;
    this.step(.001);
  }
  get fuel(){return this.tanks.reduce((s,x)=>s+x,0)}
  get cg(){return (this.tanks.reduce((s,x,i)=>s+x*fields[i].x,0)+30600*20.1)/(this.fuel+30600)}
  get powered(){return this.bus>18}
  get active(){return this.engines.some(e=>e.lit||e.start>0||e.rpm>1)}
  get burning(){return this.engines.some(e=>e.lit)}
  get status(){
    const e=this.engines.find(e=>e.unstart||e.trip);
    if(e)return (e===this.engines[0]?'Left · ':'Right · ')+(e.unstart?'Inlet unstart':e.trip);
    if(this.powered&&this.engines.some(e=>e.lube.low))return (this.engines[0].lube.low?'Left':'Right')+' · Low oil quantity';
    if(!this.burning)return 'Engines off';
    if(!this.powered)return 'Bus offline';
    if((!this.sw.oxygen||this.oxygen<=0)&&this.air.alt>4000)return 'Oxygen off';
    if(!this.nitrogen&&this.tankPSI<1.25)return 'Low tank pressure';
    if(this.hyd<600)return 'Low hydraulic pressure';
    return '';
  }
  enabled(k){return this.powered}
  setFuel(ratio){
    for(let i=0;i<fields.length;i++)this.tanks[i]=fields[i].max*clamp(ratio);
    this.gasCharge=null;
  }
  throttle(value,i=-1){
    const k=clamp(value);
    if(i<0||this.sw.sync){this.lever=this.engines[0].lever=this.engines[1].lever=k}
    else{this.engines[i].lever=k;this.lever=.5*(this.engines[0].lever+this.engines[1].lever)}
  }
  start(i,auto=true){
    const s=this.sw,e=this.engines[i];
    if(e.lit||e.start>0)return '';
    if(this.fuel<.2)return 'Add fuel first';
    if(!e.shots)return 'Ignition empty · Reset systems to replenish';
    if(auto){
      s.master=s['pump'+i]=s['fuel'+i]=s['ign'+i]=s['gen'+i]=s.cool=s.oxygen=true;
      s['fire'+i]=false;
      if(this.air.ground&&!this.burning){s.cart=true;this.onCart=true}
      this.bus=Math.max(24,this.bus);
    }
    if(!s.master||(!s.cart&&!this.charge&&!this.burning))return 'Switch on battery power';
    if(this.air.ground&&!s.cart&&!this.burning)return 'Connect ground power';
    for(const k of ['pump','fuel','ign'])if(!s[k+i])return 'Enable '+keys[k+i].toLowerCase();
    if(s['fire'+i])return 'Release the fire shutoff';
    e.start=.001;e.trip='';e.unstart=false;
    return '';
  }
  stop(i,reason=''){
    const e=this.engines[i];e.start=0;e.lit=e.aug=false;e.trip=reason;
    this.sw['fuel'+i]=false;
    if(!this.burning&&!this.engines.some(q=>q.start)&&this.onCart){this.onCart=false;this.sw.cart=false}
  }
  operate(k,dir=1){
    const s=this.sw,air=this.air,e=this.engines[k.endsWith('1')?1:0];
    if(k==='cameraTest'){if(this.powered&&s.image){this.photos++;this.flash=1;return ''}return 'Switch on camera power'}
    if(k==='resetTime'){this.clock=0;return ''}
    if(k==='trimZero'){this.trim=this.yawTrim=0;return ''}
    if(k==='trimUp'||k==='trimDn'){this.trim=clamp(this.trim+(k==='trimUp'?.08:-.08),-1,1);return ''}
    if(k==='trimLeft'||k==='trimRight'){this.yawTrim=clamp(this.yawTrim+(k==='trimRight'?.08:-.08),-1,1);return ''}
    if(k==='csc'){
      if(air.ground)s.nws=!s.nws;
      else if(s.hold)this.holdCommand++;
      else return 'Attitude hold is off';
      return '';
    }
    if(k==='up'||k==='down'){this.channel=1+(this.channel+(k==='up'?0:18))%20;return ''}
    if(k.startsWith('reset')){e.restart=1;e.unstart=false;e.trip='';return ''}
    if(k.startsWith('start')){
      const i=+k.at(-1);
      if(e.lit||e.start){this.stop(i);return ''}
      return this.start(i,false);
    }
    if(k==='course'||k==='bearing'){
      s[k]=((Math.round(s[k]*360)+dir+360)%360)/360;return '';
    }
    if(k==='reference'||k==='reserveReference'){
      s[k]=clamp(s[k]+.05*dir);return '';
    }
    if(!(k in s))return 'Control unavailable';
    if(k==='pages'||k==='gauge'||k.startsWith('bypass')){const n=k==='gauge'?9:4;s[k]=(s[k]+n+dir)%n;return ''}
    if(typeof s[k]==='number'){s[k]=clamp(s[k]+dir*.125);return ''}
    s[k]=!s[k];
    if(k==='sync'&&s.sync)this.throttle(this.lever);
    if(k==='forward'||k==='aft'){
      if(s[k]){s.balance=false;s[k==='aft'?'forward':'aft']=false}
    }
    if(k==='balance'&&s.balance)s.forward=s.aft=false;
    if(k.startsWith('inlet'))e.manual=e.spike;
    return '';
  }
  next(){
    for(let i=0;i<startPlan.length;i++){
      const [k,notice,goal=true]=startPlan[i];
      if(k==='cart'&&goal&&this.engines.every(e=>e.lit&&e.n>=.505)&&this.sw.gen1)continue;
      if(k.startsWith('start')){
        const e=this.engines[+k.at(-1)];
        if(e.lit&&e.n>=.504)continue;
        if(e.lit||e.start)return {k,notice:'Waiting for idle',i,wait:true};
      }else if(this.sw[k]===goal)continue;
      return {k,notice,i};
    }
    return {done:true};
  }
  drawFuel(i,qty){return drawFrom(this,i,qty)}
  step(dt){
    const n=Math.max(1,Math.ceil(dt*45));
    for(let i=0;i<n;i++)this.tick(dt/n);
  }
  tick(h){
    this.elapsed+=h;
    const a=this.air,s=this.sw;
    const mach=a.mach=Math.max(0,a.speed/sonic(a.alt));
    const outside=ambient(a.alt)-273.15;
    this.totalTemp=(outside+273.15)*(1+.2*mach*mach)-273.15;
    this.skin=lag(this.skin,.85*this.totalTemp+.15*outside,h,29);
    const gen=this.engines.filter((e,i)=>e.n>.42&&s['gen'+i]).length;
    const electric=!!(gen||s.cart||this.charge>0)&&s.master;
    this.bus=electric?(gen||s.cart?28.2:21.9+3.42*this.charge):0;
    this.amps=electric?11.4+8*(s.pump0+s.pump1)+6*(s.light+s.nav)+12*s.landing+18*s.pitot+4*s.comm+6*s.vhf+21*s.radar+10*s.image+4*s.record+7*s.scope+5*s.navPower+11*s.test:0;
    
    if(s.timer&&electric)this.clock+=h;
    this.canopy=ramp(this.canopy,+s.canopy,h,1.77);
    this.rear=ramp(this.rear,+s.rear,h,1.62);
    this.refuel=ramp(this.refuel,+s.door,h,1.88);
    this.chute=ramp(this.chute,+s.chute,h,.83);
    fuelControls(this,fields,h,electric,gen);
    this.fuelHeat=lag(this.fuelHeat,clamp(14+.327*this.skin+this.power*19+(s.cool?0:62),-22,244),h,73);
    let thrust=0,power=0;
    for(const [i,e]of this.engines.entries()){
      const old=e.rpm;
      const direct=this.pumpFlags[i].some(Boolean);
      const pumping=electric&&(direct||s.feed&&this.pumpFlags[1-i].some(Boolean));
      const fuel=s['fuel'+i]&&!s['fire'+i]&&pumping;
      e.feed=lag(e.feed,fuel?34:0,h,.133);
      e.flash=ramp(e.flash,0,h,.51);
      e.restart=ramp(e.restart,0,h,2);
      e.cit=lag(e.cit,this.totalTemp,h,.52);
      const auto=spikeSchedule(mach);
      const target=e.restart?0:s['inlet'+i]?auto:e.manual;
      if(e.pressure>455||s.cart||!e.lit&&this.preview)e.spike=ramp(e.spike,target,h,2.36);
      const scheduled=mach<.49?1-norm(mach,0,.49):norm(mach,.65,1.9)*(1-norm(mach,2,3.18));
      // The aft ring is pilot-selected. The automatic forward ring
      // compensates for its opening and opens fully with the gear down.
      e.aft=lag(e.aft,bypassPositions[s['bypass'+i]],h,.43);
      e.door=lag(e.door,this.gear>.855||e.restart||e.unstart?1:clamp(scheduled-.55*e.aft),h,.36);
      if(e.lit&&mach>2.15&&!e.restart&&Math.abs(auto-e.spike)>.32&&!s['inlet'+i])e.unstart=true;
      if(mach<1.45||s['inlet'+i]&&Math.abs(auto-e.spike)<.045)e.unstart=false;
      e.bleed=lag(e.bleed,norm(e.cit,81,319)*norm(e.n,.66,.947),h,.45);
      if((e.start||e.lit)&&!fuel)this.stop(i,s['fire'+i]?'Shutoff':'Fuel pressure');
      if(e.start){
        e.start+=h;
        if(!e.lit&&e.start>.752&&e.n>.266&&e.feed>15&&s['ign'+i]&&e.shots>0){
          e.lit=true;e.shots--;e.flash=1;
        }
        if(e.start>9&&!e.lit)this.stop(i,'No ignition');
        if(e.n>.512&&e.lit){e.start=0;if(this.onCart){s.cart=false;this.onCart=false}}
      }
      const dry=norm(e.lever,0,.805);
      let goal=e.lit?IDLE+(1-IDLE)*dry:e.start?.398:.25*norm(a.speed,57,392);
      if(e.unstart)goal*=.69;
      if(s['limiter'+i])goal*=1-.16*norm(e.egt,806,900);
      e.n=lag(e.n,goal,h,e.lit?e.n<.493?.771:1.05:e.start?.673:1.29);
      if(e.n<.00008)e.n=0;
      e.rpm=e.n*7400;
      const wind=(!e.n&&!e.start&&this.preview)?1.043:0;
      const angle=h*((old+e.rpm)*PI/60+wind);
      // The starter dog freewheels after disengagement. Preserve the
      // final angular position independently of the inspection preview.
      if(e.start)e.driveAngle=(e.driveAngle+angle)%TAU;
      e.angle=(e.angle+angle)%TAU;e.cage=(e.cage+.418*angle)%TAU;
      e.clock=(e.clock+h)%1024;e.exposure=(e.exposure+h*(1.5+Math.sqrt(e.n)*13.2))%(TAU*2);
      const augment=e.lit&&s['burner'+i]&&!e.unstart&&e.lever>.805&&e.n>.93;
      if(!augment)e.aug=false;
      else if(!e.aug&&s['ign'+i]&&e.shots>0){e.aug=true;e.shots--;e.flash=1}
      e.ab=lag(e.ab,e.aug?.34+.66*norm(e.lever,.805,1):0,h,.238);
      e.fire=lag(e.fire,e.lit?.641+.359*e.n:0,h,e.lit?.141:.078);
      e.power=e.lit?(.027+.554*norm(e.n,IDLE,1)**1.44+.419*e.ab)*norm(e.n,.241,.54):0;
      e.nozzle=clamp(e.ab+.56*(1-e.n));
      e.flow=e.lit?(.19+2.34*e.power+2.436*e.ab)*(.286+.714*(density(a.alt)/1.225)**.43):0;
      if(e.flow>0){
        const amount=this.drawFuel(i,e.flow*h);e.used+=amount;
        if(amount+.000001<e.flow*h)this.stop(i,'Fuel depleted');
      }
      e.egt=lag(e.egt,e.lit?389+291*dry+109*e.ab+(s.cool?0:145)+60*e.flash:Math.max(outside,20),h,e.lit?1.795:13.52);
      oilStep(this,e,h,angle);
      e.pressure=lag(e.pressure,s['hyd'+i]?3000*norm(e.n,.056,.508):0,h,.794);
      const deflect=clamp(Math.abs(a.roll)+Math.abs(a.pitch)+Math.abs(a.yaw));
      e.surfaceP=lag(e.surfaceP,s['hyd'+i]?norm(e.n,.061,.444)*(3000-144*deflect):0,h,.623);
      e.phase=e.unstart?'Unstart':e.start?e.lit?'Light-off':'Cranking':e.lit?e.ab>.033?'Afterburner':e.power<.049?'Idle':'Running':e.n?a.speed>57?'Windmill':'Coasting':wind?'Slow spin':'Off';
      const ram=1+.94*norm(mach,.94,2.45)+.56*norm(mach,2.45,3.25);
      const inletLoss=1-.175*norm(mach,.32,1.085)-.26*e.aft*norm(mach,1.26,2.87);
      e.thrust=151240*e.power*(density(a.alt)/1.225)**.519*ram*inletLoss*(e.unstart?.164:1);
      thrust+=e.thrust;power+=e.power;
    }
    this.power=power*.5;this.thrust=thrust;
    this.diff=(this.engines[0].thrust-this.engines[1].thrust)/151240;
    this.hyd=Math.max(...this.engines.map(e=>e.pressure));this.surfaces=Math.max(...this.engines.map(e=>e.surfaceP));
    this.brake=Math.max(a.brake||0,+s.brake);
    this.wheelBrake=this.brake*(s.anti?.994:.873);
    const over=a.groundSpeed??a.speed;
    if(a.ground&&over>.1)this.wheelSpeed=over;
    else this.wheelSpeed=lag(this.wheelSpeed,0,h,this.wheelBrake?.084:4.1);
    this.rolled+=this.wheelSpeed*h;
    this.tireHeat=lag(this.tireHeat,20+.42*this.wheelBrake*this.wheelSpeed+.16*this.skin,h,6.2);
    gasStep(this,h,total,electric&&!!(gen||s.cart));
    this.charge=clamp(this.charge+((electric&&gen||s.cart)?.002:-this.amps/168000)*h);
    this.cabinAlt=lag(this.cabinAlt,s.press&&this.burning&&this.canopy+this.rear<.01?Math.min(a.alt,2640+.14*a.alt):a.alt,h,5.1);
    this.wipe=lag(this.wipe,electric&&s.defog?0:clamp(.116+(this.cabin-outside)*.004),h,10);
    this.cabin=lag(this.cabin,s.cool&&electric?11+24*s.temp-4*s.vent:outside+.183*this.skin,h,12.83);
    this.alignment=ramp(this.alignment,+(electric&&s.align&&s.navPower),h,11.6);
    this.flash=ramp(this.flash,0,h,.37);
    if(electric&&s.image){
      this.scan=(this.scan+h*.423)%1;
      this.exp+=h;
      if(this.exp>=2.55){this.exp-=2.55;this.photos++;this.flash=1}
    }
    if(electric&&s.record)this.data+=h*(.281+.769*s.radar+1.423*s.image);
  }
}
