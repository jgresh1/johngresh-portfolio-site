// SR-71A game flight dynamics. Public geometry and an illustrative
// coefficient schedule, in SI. Share the two engine and service circuits
// with the inspection studio instead of driving a second set of gauges.
import {Blackbird,clamp,density,sonic,norm} from './systems.js';
const D=Math.PI/180;
export const SR71={
  blackbird:true, mass:58252, S:167.2, span:16.94, gearH:2.45, airStart:202,
  CLa:3.31, aStall:19*D, CLflat:.859,
  CD0:.0161, k:.153, CDbrake:.012, thrust:302480, lapse:0,
  pMax:1.018, qMax:.392, rMax:.157, nMax:2.55, nMin:-.35,
  qRef:9500, bankEasy:53*D, easyKa:5.82, easyLead:.128,
  rotMax:11.9,rotV:[68,89],pullAt:302,
  retract:{time:7.16,CD:.0178,extendSpeed:139},
  hit:[[0,-.38,-20.1],[0,.38,12.54],[8.46,-.21,7.27],[-8.46,-.21,7.27],[4.217,3.11,7.32],[-4.217,3.11,7.32]]
};
const smooth=x=>x*x*(3-2*x);
export function blackbird(ground,lever){
  const p=new Blackbird(true,lever);
  p.sw.gear=!!ground;p.gear=+!!ground;p.air.ground=!!ground;
  p.sw.landing=!!ground;p.sw.pitot=true;p.skew=p.skewTarget=0;
  return p;
}
export function srAir(f,h,V,initialize=false){
  const p=f.plant,I=f.input,a=p.air;
  a.speed=V;a.alt=Math.max(0,f.pos.y);
  a.mach=V/sonic(a.alt);a.heading=f.heading*D;
  a.bank=f.bank;a.theta=f.pitch;a.pitch=I.pitch;a.roll=I.roll;a.yaw=I.yaw;
  a.brake=I.brake;a.vs=f.vs;a.g=f.n;a.ground=f.onGround;
  a.alpha=f.alpha;a.beta=f.beta;
  if(Math.abs(I.throttle-p.lever)>1e-5)p.throttle(I.throttle);
  p.sw.gear=f.gearDown;p.gear=f.gear;
  if(initialize){
    p.gasCharge=null;
    for(const e of p.engines){
      e.spike=norm(a.mach,1.6,3.2);e.manual=e.spike;
      e.door=1-norm(a.mach,0,.49);
      e.cit=p.totalTemp;e.pressure=e.surfaceP=3000;
    }
  }
  p.step(h);
  if(initialize&&a.mach>1.4){
    p.skin=p.totalTemp*.812;p.cabinAlt=Math.min(a.alt,2640+.14*a.alt);
    for(const e of p.engines){e.cit=p.totalTemp;e.bleed=norm(e.cit,81,319)*norm(e.n,.66,.947)}
  }
  f.spool=p.power;f.fuelUsed=p.used;
  f.mach=a.mach;
  return clamp(p.hyd/2550);
}
// Pressure drag rises sharply near Mach 1. Lift-curve slope decreases as
// shocks move aft. The rudders and elevons are scheduled with airspeed.
export function srAero(p){
  const a=p.air,m=a.mach;
  const trans=Math.exp(-((m-1.057)**2)/.03733);
  const rise=smooth(norm(m,.817,1.224)),fast=smooth(norm(m,1.31,3.24));
  const alpha=.051-.023*rise;
  const drag=.0161+.0092*rise+.00576*trans+.00171*fast+
    .035*norm(m,3.195,3.682)**2+.028*norm(a.alt,26000,33000)**2+
    .011*(+p.engines[0].unstart + +p.engines[1].unstart);
  const chute=p.chute*.227*(1-.92*norm(a.speed,117,225));
  const lift=3.31+.44*trans-.66*rise-.311*fast;
  return {drag:drag+chute, lift,k:.153+.029*rise, alpha, circuit:clamp(p.surfaces/2180)};
}
export function srDamping(f,pc,qc,rc,alpha,bank,theta,auth){
  const p=f.plant,s=p.sw,I=f.input,speed=p.air.mach;
  const control=clamp(p.surfaces/2250);
  const high=norm(speed,.77,2.123),trim=p.trim;
  const held=s.hold&&p.powered&&control>.4;
  if(!held||!f.holdState||f.holdCommand!==p.holdCommand){
    f.holdState={theta,bank};f.holdCommand=p.holdCommand;
  }
  if(held){
    if(Math.abs(I.pitch)>.08)f.holdState.theta=theta;
    else qc=clamp((f.holdState.theta-theta)*1.7-f.q*.51,-.079,.079);
    if(Math.abs(I.roll)>.08)f.holdState.bank=bank;
    else pc=clamp((f.holdState.bank-bank)*2.41-f.p*.28,-.36,.36);
  }
  const w=Math.max(60,p.air.speed);
  // The full nose-rate envelope decreases with true airspeed.
  pc=clamp(pc,-1.19,1.19)*(1-.414*high)*(s.roll?1:.82);
  qc=clamp(qc,-1.4*9.81/w,1.64*9.81/w);
  if(f.assist==='real'){
    if(!s.pitch)qc+=(.019*trim-.027*alpha);
    const imbalance=clamp(p.cg-20.34,-.71,.71);
    qc+=imbalance*.00082*auth;
  }
  if(!s.yaw)rc+=.016*Math.sin(f.t*1.33)*f.rough;
  if(!p.air.ground)rc+=p.yawTrim*.018*auth;
  rc*=1-.467*high;
  return [pc*control,qc*control,rc*control];
}
export { density };
