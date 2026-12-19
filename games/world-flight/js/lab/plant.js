// Systems shared by the flight model and the cutaway. SI internally, except fuel
// in litres, pressure in bar, electrical capacity in Ah and shaft speed in rpm.
// Game dynamics. Nominal operating points are not a certified engine deck.
import {AirData} from './air-data.js';
const clamp = (n,l=0,h=1) => Math.min(h,Math.max(l,n));
const lag = (a,b,dt,t) => a+(b-a)*(1-Math.exp(-dt/t));
const approach = (a,b,delta) => a+clamp(b-a,-delta,delta);
const TAU = 2*Math.PI, GAL = 3.785411784;
// The two main wheels have independent calipers. On the bench, each
// dynamometer starts at 48 km/h and coasts down under rolling and brake
// load. In flight the runway supplies the contact speed instead. Brake
// response and heat capacity are estimates for the visual simulation.
function wheels(twin){
  return [0,1,2].map(i=>({
    radius:i===2?(twin?.095:.13):(twin?.125:.2),angle:0,speed:0,pressure:0,temp:18
  }));
}
export const PLANTS = {
  ad1: { name:'Microturbo TRS 18', mark:'TRS 18-046', rpm:47000, idle:.435,
    thrust:979, burn:122, capacity:[40*GAL,32*GAL], battery:6.5, pressure:3.7, egt:685 },
  katy: { name:'Turbomeca Palas', mark:'PALAS II', rpm:33800, idle:.42,
    thrust:1569, burn:188, capacity:[140], battery:12, pressure:4.05, egt:600 }
};
function spool(spec,lever,running) {
  const n = running ? spec.idle+(1-spec.idle)*lever : 0;
  return {lever, n, rpm:n*spec.rpm, angle:0, cage:0, drive:0, exposure:0, start:0, lit:running, fire:false, trip:'',
    power:running?lever:0, thrust:running?spec.thrust*(.055+.945*lever):0,
    pressure:1+(spec.pressure-1)*n*n, feed:running?1.65:0, flow:0, bypass:0,
    oil:running?3*n:0, oilT:running?67:18, egt:running?345+(spec.egt-345)*lever:18,
    pump:running, generating:running, phase:running?'Running':'Off'};
}
export class JetPlant {
  constructor(id,running=false,lever=0) {
    this.id=id;
    this.twin=id==='ad1';
    this.spec=PLANTS[id]; this.reset(running,lever);
  }
  reset(running=false,lever=0) {
    const spec=this.spec;
    this.tanks=spec.capacity.slice();
    this.engines=this.tanks.map(()=>spool(spec,lever,running));
    this.sw={master:running,eq:false,radio:running,data:running,camera:false,nav:running,
      lamps:running,oxygen:false,fuel:running,ignition:running,brake:false,canopy:false,fire0:false,fire1:false,
      run0:running,run1:running,normal0:true,normal1:true,gen0:true,gen1:true,
      pump0:running,pump1:running,skew0:true,skew1:true};
    this.breakers={}; this.lever=lever; this.split=false;
    this.trim=0; this.yawTrim=0; this.rollTrim=0; this.skew=0; this.skewTarget=0;
    this.autoSkew=running; this.skewMoving=false; this.skewHold=false; this.unskewTime=0; this.flaps=0;
    this.charge=spec.battery; this.bus=running?28:0; this.amps=0; this.transfer=0;
    this.recorded=0; this.oxygen=100; this.channel=121.5; this.volume=.56; this.pressure=1013.25;
    this.brake=0;this.canopy=0;this.toe=[0,0];this.wheels=wheels(this.twin);
    this.air={speed:0,alt:0,vs:0,g:1,heading:0,alpha:0,beta:0,roll:0,pitch:0,yaw:0,brake:0};
    this.ports=new AirData();
    this.used=0; this.elapsed=0; this.peakG=1; this.active=running?this.engines.length:0;
    this.thrust=this.engines.reduce((a,e)=>a+e.thrust,0); this.power=running?lever:0;
    this.preview=!running; this.nozzle=0; this.diff=0;
  }
  get powered(){return this.bus>17}
  get panelLit(){return this.powered&&this.sw.lamps&&this.enabled('lamps')}
  // Spring return to neutral on the skew side. The opposite detent and
  // the trigger command unskew all the way to the electrical limit.
  commandWing(cmd){
    if(!this.twin)return;
    if(cmd==='release'){
      if(this.skewHold){this.skewTarget=this.skew;this.skewHold=false}
      return;
    }
    this.autoSkew=false;this.skewHold=cmd==='hold';
    this.skewTarget=this.skewHold?1:0;
    if(cmd==='trigger')this.unskewTime=.24;
  }
  get fuel(){return this.tanks.reduce((a,b)=>a+b,0)}
  get status(){
    const bad=this.engines.find(e=>e.trip);
    if (bad) return bad.trip;
    if (this.engines.some(e=>e.start)) return 'Starting';
    if (this.twin&&this.active===1) return this.engines[0].lit?'Right engine off':'Left engine off';
    if (this.active===0) return 'Engine off';
    if (this.tanks.some((l,i)=>l<this.spec.capacity[i]*.09)) return 'Fuel low';
    if (!this.powered) return 'Bus offline';
    return '';
  }
  enabled(k) { return !this.breakers[k] }
  setToe(index,demand){
    if(!this.twin||index<0)this.toe[0]=this.toe[1]=clamp(demand);
    else if(index===0||index===1)this.toe[index]=clamp(demand);
  }
  rollTest(){
    if(this.air.ground!=null)return;
    const start=!this.wheels.some(w=>w.speed>0);
    for(const w of this.wheels)w.speed=start?48/3.6:0;
  }
  get wheelBrake(){return (this.wheels[0].pressure+this.wheels[1].pressure)*.5}
  get toeDifference(){return this.wheels[1].pressure-this.wheels[0].pressure}
  wheelStep(h){
    const air=this.air;
    for(let i=0;i<3;i++){
      const w=this.wheels[i],v=w.speed;
      const demand=i===2?0:clamp(Math.max(air.brake,this.toe[i]));
      w.pressure=approach(w.pressure,demand,h*(demand>w.pressure?9:13));
      const dv=h*(w.pressure*6.2+.28+.0022*v*v);
      w.speed=air.ground?Math.max(0,air.speed):Math.max(0,v-dv);
      w.angle=(w.angle-(v+w.speed)*h*.5/w.radius)%TAU;
      w.temp+=h*(w.speed*w.pressure*(this.twin?.218:.207)-(w.temp-18)*(.008+.00083*w.speed));
    }
  }
  switch(k) {
    if(!Object.hasOwn(this.sw,k))return;
    this.sw[k]=!this.sw[k];
  }
  throttle(value,i=-1) {
    if(i<0) {
      this.split=false;
      for(const e of this.engines)e.lever=clamp(value);
    } else {
      this.split=this.twin;
      this.engines[i].lever=clamp(value);
    }
    this.lever=this.engines.reduce((n,e)=>n+e.lever,0)/this.engines.length;
  }
  missing(i) {
    const s=this.sw,e=this.engines[i];
    if(!this.powered)return 'Switch on master power';
    if(e.lit)return 'Already running';
    if(!this.tanks[i])return 'Tank empty';
    if(!this.enabled('pump'+i)||!this.enabled('run'+i)||!this.enabled('starter')||!this.enabled('ignition'))return 'Check circuit breakers';
    if(s['fire'+i])return 'Release the fire shutoff';
    if(this.twin) {
      if(!s['run'+i])return 'Set '+(i?'right':'left')+' to RUN';
      if(!s['normal'+i])return 'Select NORM';
    } else {
      if(!s.fuel)return 'Open ESSENCE';
      if(!s.pump0)return 'Switch on POMPE';
      if(!s.ignition)return 'Switch on ALLUM.';
    }
    return '';
  }
  start(i=0,automatic=false) {
    const e=this.engines[i],s=this.sw;
    if(e.lit||e.start)return '';
    if(automatic){
      s.master=true; s['run'+i]=s['normal'+i]=s['gen'+i]=s['pump'+i]=true;
      if(this.twin)s.data=true;
      else s.fuel=s.ignition=true;
      this.electrical(0);
    }
    const why=this.missing(i);
    if(why)return why;
    this.preview=false;e.trip='';e.start=.001;return '';
  }
  stop(i=0) {
    const e=this.engines[i];
    if(this.twin)this.sw['run'+i]=false;
    else this.sw.fuel=false;
    e.start=0;e.lit=false;e.trip='';e.fire=false;
  }
  electrical(dt) {
    const s=this.sw;
    let gen=0,load=1.2;
    for(let i=0;i<this.engines.length;i++) {
      const e=this.engines[i];
      e.generating=e.n>.345 && s['gen'+i] && this.enabled('gen'+i) && e.lit;
      if(e.generating)gen+=20*clamp(.4+e.n*.6);
      if(e.start&&e.n<.37)load+=36;
      if(this.twin?s['run'+i]:s.pump0)load+=2.25;
    }
    load+=(s.radio&&this.enabled('radio')?1.9:0)+(s.nav&&this.enabled('nav')?1.3:0)+(s.lamps&&this.enabled('lamps')?1:0);
    if(this.twin)load+=(s.camera?1.5:0)+(s.data&&this.enabled('data')?3:0)+(this.skewMoving?11:0)+(s.eq&&this.enabled('eq')?.52:0);
    const connected=s.master&&this.enabled('master');
    const ah=this.spec.battery;
    this.amps=connected?clamp(gen-load,-(this.charge>0?120:0),this.charge<ah?5:0):0;
    this.charge=clamp(this.charge+dt*this.amps/3600,0,ah);
    this.bus=!connected||(!gen&&this.charge<=0)?0:gen>=load?28:Math.max(0,22+3.4*this.charge/ah+this.amps*.048);
  }
  step(dt) {
    if(!(dt>0))return;
    // Small substeps also keep the starter and electrical dependencies in
    // order when a browser delivers a late frame.
    while(dt>.025001){this.tick(.025);dt-=.025}
    this.tick(dt);
  }
  tick(h) {
    const s=this.sw, spec=this.spec, air=this.air;
    this.ports.update(h,air);
    this.peakG=Math.max(this.peakG,this.ports.g);
    this.canopy=approach(this.canopy,+s.canopy,h*.75);
    this.wheelStep(h);
    this.brake=this.twin?air.brake:approach(this.brake,Math.max(+s.brake,air.brake),h*1.28);
    this.elapsed+=h;
    this.electrical(h);
    this.transfer=0;
    if(this.twin) {
      this.unskewTime=Math.max(0,this.unskewTime-h);
      const before=this.skew;
      const drives=+(s.skew0&&this.enabled('skew0')) + +(s.skew1&&this.enabled('skew1'));
      if(this.powered)this.skew=approach(before,clamp(this.skewTarget),h*drives/40);
      this.skewMoving=before!==this.skew;
      if(this.powered&&s.eq&&this.enabled('eq')) {
        const d=this.tanks[0]/spec.capacity[0]-this.tanks[1]/spec.capacity[1];
        const q=clamp(d*.27,-.16,.16)*h;
        this.tanks[0]-=q;this.tanks[1]+=q;this.transfer=q/h;
      }
      if(this.powered&&s.camera&&s.data&&this.enabled('data'))this.recorded+=h;
      if(s.oxygen)this.oxygen=Math.max(0,this.oxygen-h/36);
    }
    let total=0,thrust=0,num=0,exhaust=0;
    const density=Math.exp(-Math.max(0,air.alt)/9000);
    for(let i=0;i<this.engines.length;i++) {
      const e=this.engines[i], valve=this.twin?s['run'+i]:s.fuel;
      const run=valve&&this.enabled('run'+i)&&!s['fire'+i];
      e.pump=this.powered&&this.enabled('pump'+i)&&(this.twin?run:s.pump0);
      const wet=run&&this.tanks[i]>0;
      const drive=wet&&e.pump;
      e.feed=lag(e.feed,drive?1.46+e.n*.56:0,h,drive?.29:.14);
      if(e.start>0) {
        e.start+=h;
        if(!this.powered||!wet||!e.pump||!this.enabled('starter')||!this.enabled('ignition')||!(this.twin?s['normal'+i]:s.ignition)||e.start>11){
          e.start=0;if(!e.lit)e.trip='Start interrupted';
        }else if(e.n>.155&&e.feed>.82) e.lit=true;
        if(e.lit&&e.n>=spec.idle*.93)e.start=0;
      }
      if(e.lit&&(!wet||e.feed<.32||!this.powered)){
        e.lit=false;e.start=0;
        if(valve)e.trip=this.tanks[i]<=0?'Tank empty':!this.powered?'Power lost':s['fire'+i]?'Fire shutoff':'Fuel pressure low';
      }
      // Rotate compressor and turbine as a single rigid spool. Display rotation
      // is deliberately independent of fuel, oil pressure and electric power.
      const goal=e.lit?spec.idle+(1-spec.idle)*e.lever:e.start?.22:clamp(air.speed*.00078,0,.15);
      const tau=e.lit?(e.n<spec.idle?1.02:goal>e.n?1.9:1.2):e.start?1.1:2.15;
      const old=e.rpm;
      e.n=lag(e.n,goal,h,tau);
      if(e.n<.00003)e.n=0;
      e.rpm=e.n*spec.rpm;
      const delta=h*((old+e.rpm)*TAU/120+(this.preview&&!e.start&&!e.rpm?1.04:0));
      e.angle=(e.angle+delta)%TAU;
      // Motion integrated over the shutter leaves a moving broad reflection.
      // Integrate its phase once per simulation step, even at a fixed view.
      const speed=(old+e.rpm)*.5;
      e.exposure=(e.exposure+h*Math.min(speed/1850,1)*(2.1+10.2*Math.sqrt(speed/spec.rpm)))%(TAU*100);
      e.cage=(e.cage+delta*.413)%TAU;
      e.drive=(e.drive+delta*.25)%TAU;
      e.power=e.lit?clamp((e.n-spec.idle)/(1-spec.idle)):0;
      e.pressure=1+(spec.pressure-1)*e.n*e.n;
      e.oil=lag(e.oil,(this.twin?2.95:4.16)*e.n*(this.twin?density**.32:1),h,.56);
      e.egt=lag(e.egt,e.lit?340+(spec.egt-340)*e.power+(e.start?138:0):18,h,e.lit?1.55:11.3);
      e.oilT=lag(e.oilT,e.lit?64+37*e.power:18,h,e.lit?59:167);
      e.flow=e.lit?spec.burn*(.19+.81*e.power)*density**.72:0;
      e.bypass=this.twin&&drive?25*GAL:0;
      const fuel=Math.min(this.tanks[i],e.flow*h/(.8*3600));
      this.tanks[i]-=fuel;this.used+=fuel;
      e.thrust=e.lit?spec.thrust*(.055+.945*e.power)*density**.7:0;
      e.phase=e.start?(e.lit?'Light-off':'Starting'):e.lit?(e.power<.04?'Idle':'Running'):e.rpm>45?(air.speed>20?'Windmill':'Coasting'):this.preview?'Slow spin':'Off';
      total+=e.power;thrust+=e.thrust;num+=+e.lit;exhaust+=clamp((e.egt-340)/330);
    }
    this.active=num;this.power=total/this.engines.length;this.thrust=thrust;
    this.nozzle=exhaust/this.engines.length;
    this.diff=this.twin?this.engines[0].power-this.engines[1].power:0;
  }
}
