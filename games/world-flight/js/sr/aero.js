// SR-71A flight dynamics, in SI. Shares the two engine and service circuits
// with the inspection studio instead of driving a second set of gauges.
//
// PUBLISHED: stability and control derivatives, reference sizes, moments of inertia, surface travels and rates, from
// Moes & Iliff, "Stability and Control Estimation Flight Test Results for the SR-71 Aircraft With Externally Mounted
// Experiments", NASA/TP-2002-210718 (baseline aircraft; read off its plots by eye, so good to about a tenth).
// The drag and thrust schedules are the game's own, tuned to its performance, and are not data.
import {Blackbird,clamp,density,sonic,norm} from './systems.js';
const D=Math.PI/180;
export const SR71={
  blackbird:true, mass:58252, S:167.2, span:16.94, gearH:2.45, airStart:202,
  CLa:3.31, aStall:19*D, CLflat:.859,
  CD0:.0161, k:.153, CDbrake:.012, thrust:302480, lapse:0,
  pMax:1.018, qMax:.392, rMax:.157, nMax:2.55, nMin:-.35,
  qRef:9500, bankEasy:53*D, easyKa:1.9, easyLead:.45, pitchK:.42, yawK:.4, pathK:.7,        // big, and its surfaces are slow: gentler hands than the small ones get
  rotMax:11.9,rotV:[68,89],pullAt:370,
  aMax:16*D,                                         // slow, as on the approach; law.js takes three degrees off it from Mach 0.5 to 0.8
  vStall:71, boost:1, dry:30600, rollK:1.7,
  engines:[{y:-4.217,z:0,H:0},{y:4.217,z:0,H:0}],   // as far out as the nacelles are drawn; the two shafts are small beside this airframe
  I:{sr:true},                                       // by weight, in flight.js
  travel:{up:31,stop:22,dn:18,ail:12,rud:20,rate:33},        // rates and rudder PUBLISHED; elevons share 35 up and 20 down between pitch and roll (EST split)
  feel:{ease:.9,pitch:7000,roll:7000,yaw:9000},              // powered surfaces: this is the stick gearing that keeps it inside its limits. EST
  wheels:{nose:[9.67,0,.10],main:[-2.544,2.474,.12],travel:.36,steer:30,tail:14.5,tailX:-11.5,tip:[-7.3,8.4,-.1],nosePt:[19,0,.1],belly:[[6,0,-.75],[-7,0,-.75]]},
  retract:{time:7.16,CD:.0178,extendSpeed:139},
  pullUpS:6,                                         // the page says PULL UP this many seconds before the ground: heavy, and slow to round out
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
  a.groundSpeed=f.Vg;a.steer=f.law?.steer||0;            // what the wheels turn and point by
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

/* ---- forces and moments */
const M=[.6,.9,1.05,1.2,1.5,2,2.5,3];
// all per degree but the three dampings, which are per radian of p b / 2V, q c / 2V, r b / 2V
const TABLE={
  CNa:[.042,.048,.045,.041,.036,.030,.027,.025],     // normal force with angle of attack
  Cma:[.0012,-.0002,-.0028,-.0033,-.0026,-.0011,-.0009,-.0005],  // pitching moment about a quarter of the mean chord
  Cmq:[-1.7,-2.5,-2.8,-2.6,-2.3,-1.9,-1.2,-.9],
  Cmd:[-.0050,-.0045,-.0022,-.0020,-.0018,-.0014,-.0012,-.0010], // elevons together, trailing edge down
  CNd:[.004,.001,0,0,0,0,0,0],
  CYb:[-.007,-.0075,-.0085,-.0075,-.006,-.0065,-.0058,-.006],
  Clb:[-.0009,-.0008,-.001,-.0009,-.0011,-.001,-.0006,-.0004],
  Cnb:[.0014,.0016,.0020,.0017,.0010,.0010,.0007,.0006],
  Clp:[-.16,-.15,-.18,-.18,-.16,-.12,-.10,-.09],
  Clr:[.13,.10,.25,.25,.20,.20,.30,.25],
  Cnr:[-.17,-.22,-.25,-.23,-.22,-.20,-.04,-.01],     // the last two come out near zero and above it in the report, with wide error bars
  CYd:[.003,.004,.0042,.0035,.0026,.0019,.0015,.0012],
  Cld:[.0001,.0001,.0002,.0002,.00025,.0002,.00018,.00012],
  Cnd:[-.0011,-.0014,-.0016,-.0014,-.0010,-.00075,-.0006,-.00045],
  Cla:[.0018,.0018,.0011,.0009,.0007,.0006,.00045,.0004],
  Cna:[.00005,.0002,.0001,0,0,0,0,0]
};
const NAMES=Object.keys(TABLE);
const AREA=149.1,CHORD=11.49,SPAN=17.28,R=180/Math.PI;
const bend=(a,b,x)=>smooth(clamp((x-a)/(b-a)));
export class BlackbirdAir{
  constructor(){
    this.t={};this.sep=[0,0];
    this.o={X:0,Y:0,Z:0,L:0,M:0,N:0,CL:0,CD:0,lift:0,drag:0,stall:0,stallL:0,stallR:0,buffet:0,Lda:1,Mde:1,Ndr:1,CLa:1,wake:0,alpha:0,V:0,Q:0};
  }
  reset(){this.sep.fill(0)}
  // the same call as Airframe.eval in ../fly/aero.js; s.plant is the aircraft's systems
  eval(s,h=0){
    const t=this.t,o=this.o,plant=s.plant,m=s.mach;let i=0;
    while(i<M.length-2&&m>M[i+1])i++;
    const k=clamp((m-M[i])/(M[i+1]-M[i]));
    for(const n of NAMES)t[n]=TABLE[n][i]+(TABLE[n][i+1]-TABLE[n][i])*k;
    const u=s.u-(s.gu||0),v=s.v-(s.gv||0),w=s.w-(s.gw||0),p=s.p-(s.gp||0),q=s.q,r=s.r;
    const V2=u*u+v*v+w*w,V=Math.sqrt(V2)+1e-6,Q=.5*s.rho*V2,QS=Q*AREA;
    const al=Math.atan2(w,u),be=Math.asin(clamp(v/V,-1,1)),phat=p*SPAN/(2*V),qhat=q*CHORD/(2*V),rhat=r*SPAN/(2*V);
    // Each half of the wing at its own angle. The chines carry a vortex, so lift goes on growing past the angle where an
    // ordinary wing gives up; it lets go gently from about 20 degrees (EST).
    const drop=.72*phat,ca=Math.cos(al),sa0=Math.sin(al);let CN=0,roll=0,stall=0;
    // How far out the halves act: as far as makes the damping in roll what the report measured while the flow is attached.
    // Past the stall it is whatever the two halves then do.
    const arm=-t.Clp/(1.44*t.CNa*R);
    const hb=16*Math.max(s.agl,.5)/SPAN,ge=hb*hb/(1+hb*hb),cushion=1+.10*(1-ge);
    for(let j=0;j<2;j++){
      const side=j?1:-1,a=al+side*drop*ca,aa=Math.abs(a);
      const want=bend(.33,.52,aa);
      if(h<0)this.sep[j]=want;else if(h>0)this.sep[j]+=(want-this.sep[j])*(1-Math.exp(-h*V/(5*CHORD)));
      const st=this.sep[j],sn=Math.sin(a),cs=Math.cos(a);
      const lin=t.CNa*R*sn*cs*cushion;
      const full=(lin+1.15*(1-.6*bend(.8,1.3,m))*sn*aa)*(1-st)+1.05*sn*st;
      CN+=.5*full;
      roll-=side*arm*full*(1+2*side*drop*sa0);stall+=.5*st;
      if(j)o.stallR=st;else o.stallL=st;
    }
    const de=-s.de*R,da=s.da*R,dr=s.dr*R,b=be*R;
    CN+=t.CNd*de;
    const J=srAero(plant),cg=.20+(plant.cg-20.34)/CHORD;
    const lift=QS*CN*Math.cos(al),CLg=lift/(Math.max(Q,1)*167.2);
    const D=Q*167.2*(J.drag+SR71.retract.CD*s.gear+SR71.CDbrake*s.brake+J.k*CLg*CLg*(.4+.6*ge)+.8*Math.sin(be)**2+.5*stall*Math.sin(al)**2);
    const cb=u/V,sa=w/V;
    // lift square to the flow, drag along it
    const uw=Math.hypot(u,w)+1e-6;
    const X=lift*w/uw-D*cb,Z=-lift*u/uw-D*sa,Y=-D*v/V+QS*(t.CYb*b-t.CYd*dr);
    const c0=.0055;                                       // EST: camber of the chined body
    // past 14 degrees the nose goes up by itself (reported of the real one; the size is EST)
    const up=.42*Math.max(0,al-.245)**1.5*(1-stall);
    const Cm=c0+t.Cma*R*al+t.Cmd*de+t.Cmq*qhat+CN*(cg-.25)+up-.25*stall*Math.sin(al)-.002*s.gear;
    const L=QS*SPAN*(t.Clb*b+t.Clr*rhat*Math.min(1,.4+3*Math.abs(al))+t.Cla*da+roll);      // (what the rudder rolls, Cld, is tiny and left out: the easy law hunts above Mach 2 with it)
    let N=QS*SPAN*(t.Cnb*(1-.75*stall)*b-.015*phat+t.Cnr*rhat+t.Cna*da-t.Cnd*dr);
    // an unstarted inlet spills its shock on one side
    for(const j of[0,1])if(plant.engines[j].unstart)N+=(j?1:-1)*.011*Q*167.2*4.217;
    o.X=X;o.Y=Y;o.Z=Z;o.L=L;o.M=QS*CHORD*Cm;o.N=N;
    o.lift=lift;o.drag=D;o.CL=CN;o.CD=D/(Math.max(Q,1)*AREA);o.stall=stall;o.alpha=al;o.V=V;o.Q=Q;
    o.Lda=QS*SPAN*t.Cla*R;o.Mde=-QS*CHORD*t.Cmd*R;o.Ndr=-QS*SPAN*t.Cnd*R;o.CLa=t.CNa*R*AREA/167.2;
    o.buffet=Math.min(1.4,.9*bend(.24,.45,al)*Math.min(Q/2500,1)+.25*s.brake*Math.min(Q/9500,1.5)+.18*bend(.93,1,m)*(1-bend(1.04,1.15,m)));
    return o;
  }
}
// zero fuel and full: figure 7 of the report, slug ft2, against total weight
export function srInertia(mass,o){
  const k=clamp((mass/.45359237-60728)/79272),I=1.35582;
  o.xx=I*(220660+k*49000);o.yy=I*(954850+k*875000);o.zz=I*(1172039+k*918000);o.xz=I*(19200+k*11000);
  return o;
}

/* ---- stability augmentation: three switches, as in the aircraft */
export const srSas={
  steer(f,pc,qc,rc,alpha,bank,theta,auth){return srDamping(f,pc,qc,rc,alpha,bank,theta,auth)},
  // Stick straight to the elevons and rudders, with the dampers on top of it: pitch rate, roll rate, yaw rate with the
  // steady part of a turn washed out. Their reach is small, so they calm the aircraft and do not fly it. Gains EST.
  damp(f,law,h){
    const p=f.plant,s=p.sw,I=f.input,o=f.o,Q=Math.max(o.Q,400),live=clamp(p.surfaces/2250),g=clamp(9000/Q,.35,2.2);
    law.de+=p.trim*.07;law.dr+=p.yawTrim*.03;
    f.washed=(f.washed||0)+(f.r-(f.washed||0))*(1-Math.exp(-h/2.2));
    if(!f.wow&&live>.05){
      if(s.pitch)law.de-=clamp(.75*g*f.q,-.06,.06);
      if(s.roll)law.da-=clamp(.22*g*f.p,-.05,.05);
      if(s.yaw)law.dr-=clamp(.9*g*(f.r-f.washed),-.1,.1);
    }
    const held=s.hold&&p.powered&&live>.4&&!f.wow;
    if(!held||!f.holdState||f.holdCommand!==p.holdCommand){f.holdState={theta:f.pitch,bank:f.bank};f.holdCommand=p.holdCommand}
    if(held){
      const a=f.auth;
      if(Math.abs(I.pitch)>.08)f.holdState.theta=f.pitch;
      else law.rates(0,clamp((f.holdState.theta-f.pitch)*1.7-f.q*.51,-.079,.079),0,0,5*a+1,0,2);
      if(Math.abs(I.roll)>.08)f.holdState.bank=f.bank;
      else law.rates(clamp((f.holdState.bank-f.bank)*2.41-f.p*.28,-.36,.36),0,0,5*a+1,0,0,1);
    }
  }
};
export function srDamping(f,pc,qc,rc,alpha,bank,theta,auth){
  const p=f.plant,s=p.sw,I=f.input,speed=p.air.mach;
  const control=clamp(p.surfaces/2250);
  const high=norm(speed,.77,2.123);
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
  if(!p.air.ground)rc+=p.yawTrim*.018*auth;
  return [pc*control,qc*control,rc*control];
}
export { density };
