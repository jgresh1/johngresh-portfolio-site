import {PI,TAU,vec,group,around,blend,delta,cos,sin,mix,clamp,step,sample,sides,circular,at,rings} from './shape.js';
import {stages,bore} from './rotor.js';
import {serviceCap} from './service-cap.js';
import {compressorLines} from './harness.js';

export const caseProfile=[[0,.602],[.037,.614],[.15,.613],[.232,.601],[.608,.585],[.755,.618],
  [.84,.611],[1.175,.553],[1.41,.523],[1.667,.511],[1.718,.529],[1.879,.549],
  [2.29,.546],[2.737,.53],[2.901,.534],[3.28,.552],[3.524,.594],[3.642,.618],
  [3.794,.621],[4.01,.642],[4.164,.643],[4.392,.654],[4.719,.663],[5.213,.659],[5.61,.617],[5.736,.582]];
export const caseR=x=>at(x,caseProfile);
const takeoff=stages[3].x+.053,returnX=3.908;
export const ductPath=a=>[
  around(takeoff,.592,a),around(takeoff+.043,.665,a),around(takeoff+.113,.72,a),
  around(1.223,.74,a),around(1.536,.741,a),around(1.713,.718,a),around(1.906,.687,a),
  around(2.289,.682,a),around(2.782,.683,a),around(2.941,.707,a),around(3.212,.758,a),
  around(3.337,.76,a),around(3.688,.757,a),around(3.82,.737,a),around(returnX,.62,a)
];
const ring=(b,g,key,x,r,w,d,a)=>b.rim(g,key,x,r,d,w,b.lite?31:56,a,PI);
function housing(b,halves){
  // The bore is continuous from the inlet flange to the variable nozzle.
  for(const [i,g]of halves.entries()){
    const start=i?-PI/2:PI/2,n=b.lite?36:69;
    b.lathe(g,'duct',bore,n,start,PI);
    for(const [k,[a,z,key]]of [[0,6,'mag'],[6,11,'jacket'],[11,15,'j58Case'],[15,19,'jet'],[19,23,'titanium'],[23,26,'jacket']].entries()){
      // Additional rings carry the diffuse shadow field beneath the
      // bypass plumbing. Keep the outer radius on the master profile.
      const steps=caseProfile.slice(a,z+1),wall=[steps[0]];
      for(let i=1;i<steps.length;i++){
        const p=steps[i-1],q=steps[i],N=Math.ceil((q[0]-p[0])/(b.lite?.082:.033));
        for(let j=1;j<=N;j++)wall.push(blend(p,q,j/N));
      }
      b.lathe(g,key,wall,n,start,PI);
    }
    b.lathe(g,'bleed',[[5.566,.627],[5.588,.628],[5.652,.615],[5.748,.585],[5.747,.553],[5.62,.543]],n,start,PI);
    for(const a of [start,start+PI]){
      const nodes=[...new Set([...bore,...caseProfile].map(([x])=>x))].sort((a,b)=>a-b);
      b.grid(g,'nickel',nodes.length-1,1,(u,v,j)=>{
        const x=nodes[j];return around(x,mix(at(x,bore),caseR(x),v),a);
      });
    }
    b.lathe(g,'machined',[[.095,.61],[.04,.616],[.032,.637],[.004,.637],[-.006,.625],[-.006,.588],[.006,.576],[.052,.577]],n,start,PI);
    for(const [j,x]of [.015,.165,.312,.59,.812,1.116,1.511,1.722,2.812,3.12,3.491,3.764,4.08,4.432,4.751,5.312,5.574].entries()){
      const r=caseR(x),flange=j%4===0||j===7||j===10;
      const height=r+(flange?.052:.028);
      ring(b,g,'dark',x-.029,r+.013,.061,.028,start);
      ring(b,g,j%3?'steel':'iron',x-.022,height,.03,height-r+.009,start);
      ring(b,g,'nickel',x+.011,height-.003,.009,height-r+.014,start);
      ring(b,g,'bronze',x+.023,r+.014,.008,.02,start);
      if(!flange&&(!b.micro||j%3))continue;
      const num=flange?19:14;
      for(let j=0;j<num;j++){
        const a=start+PI*(j+.5)/num,p=around(x-.022,height-.012,a);
        if(b.micro)b.bolt(g,p,[-1,0,0],.0086,'machined');
        else b.rod(g,'alu',p,around(x-.034,height-.012,a),.009,.009,6);
        b.rod(g,'mag',around(x+.019,height-.012,a),around(x+.035,height-.012,a),.0087,.0087,6);
      }
    }
    // Bypass takeoff plenum at stage four. The pipes sit on bosses at
    // both ends, with a clamp, ferrule and a standoff on the long leg.
    ring(b,g,'mag',.682,.624,.147,.056,start);
    ring(b,g,'bronze',.683,.629,.017,.008,start);
    for(let k=0;k<3;k++)bleed(b,g,start+PI*(k+.5)/3,k);
    // Actuator linkages that schedule the guide vanes.
    for(let j=0;j<12;j++){
      const a=start+(j+.5)*PI/12,t=(x,r,v=0)=>around(x,r,a+v);
      b.rod(g,'forged',t(.084,.605),t(.084,.645),.021);
      b.rod(g,'nickel',t(.084,.64),t(.139,.681,.127),.01);
      b.rod(g,'mag',t(.14,.673,.128),t(.14,.694,.128),.016,.016,6);
      if(b.micro)b.bolt(g,t(.141,.695,.128),t(0,1,.128),.008,'steel');
    }
    ring(b,g,'titanium',.142,.682,.019,.013,start);
    ring(b,g,'machined',.164,.681,.006,.015,start);
    // Reheater backing strips, slotted brackets and external brackets
    for(let j=0;j<11;j++){
      const a=start+PI*(j+.5)/11;
      b.band(g,'dark',4.813,5.237,.665,a-.048,a+.048,4);
      b.band(g,'mag',4.843,5.219,.668,a-.033,a+.033,4);
      b.band(g,'bleed',4.997,5.163,.67,a-.02,a+.02,3);
      b.rod(g,'mag',around(4.171,.646,a),around(4.703,.668,a),.014);
      if(b.micro)for(const x of [4.835,5.214])b.bolt(g,around(x,.665,a),around(0,1,a),.009);
    }
  }
}
function bleed(b,g,a,k){
  const pts=ductPath(a),pipe=b.wire(g,'bleedWall',pts,.067,b.lite?18:28,b.lite?41:92);
  const fit=(u,w,r,m)=>{
    const centre=pipe.getPointAt(u),axis=pipe.getTangentAt(u);
    const at=d=>centre.clone().addScaledVector(axis,d).toArray();
    b.rod(g,m,at(-w*.5),at(w*.5),r,r,20);
  };
  for(const side of [0,1]){
    const t=side?.952:.058;
    fit(t,.126,.073,'forged');fit(t,.073,.079,'steel');fit(t,.036,.089,'titanium');fit(t,.007,.09,'joint');
    const k=side?pts.length-1:0,d=delta(pts[k],pts[k? k-1:1]);
    const c=vec(...pts[k]),norm=vec(...d).normalize();
    b.rod(g,'iron',c.toArray(),c.clone().addScaledVector(norm,.054).toArray(),.103,.095,22);
  }
  for(const u of [.172,.682,.841]){
    fit(u,.069,.074,'titanium');fit(u,.017,.075,'steel');
    const p=pipe.getPointAt(u),foot=around(p.x,caseR(p.x)-.005,a);
    b.rod(g,'iron',foot,p.toArray(),.018);
    b.rod(g,'steel',foot,around(p.x,caseR(p.x)+.021,a),.039);
    if(b.micro)b.bolt(g,around(p.x,Math.hypot(p.y,p.z)+.074,a),around(0,1,a),.008);
  }
  if(b.micro)for(const u of [.099,.249,.422,.507,.714,.902])fit(u,.006,.0686,'nickel');
}
function boxes(b,g,start){
  const module=(x,r,a,l,w,z,m='mag')=>{
    const n=around(0,1,a),p=(u,v=0,d=0)=>[x+u,(r+d)*cos(a)-v*sin(a),(r+d)*sin(a)+v*cos(a)];
    b.cover(g,m,p(0),[l,z,w],.018,[a,0,0]);
    b.box(g,'titanium',p(0,0,-z*.41),[l+.041,.016,w+.029],[a,0,0]);
    b.box(g,'steel',p(0,0,z*.41),[l+.009,.014,w+.009],[a,0,0]);
    for(const s of sides)for(const t of sides)b.bolt(g,p((l*.5-.022)*s,(w*.5-.022)*t,z*.5),n,.0084);
    b.rod(g,'cast',p(.02,0,-z*.46),around(x,caseR(x)-.012,a),.058);
    return p;
  };
  const p=module(.842,.689,start+1.085,.281,.265,.134,'forged');
  for(let j=0;j<7;j++)b.box(g,'steel',p(-.09+.029*j,0,.074),[.012,.02,.206],[start+1.085,0,0]);
  const q=module(1.264,.649,start+2.092,.353,.313,.156,'cast');
  for(const [i,f]of [-.083,.082].entries()){
    b.rod(g,'iron',q(f,0,.067),q(f,0,.111),.072,.066,24);
    b.rod(g,'steel',q(f,0,.109),q(f,0,.145),.052,.052,24);
    b.rod(g,'keeper',q(f,0,.144),q(f,0,.159),.029,.026,6);
    if(b.micro)circular(7,a=>b.bolt(g,q(f+.041*cos(a),.041*sin(a),.145),around(0,1,start+2.092),.006));
  }
  const f=module(1.742,.618,start+1.034,.283,.241,.172,'dark');
  serviceCap(b,g,f,start+1.034);
  // A cylindrical accessory and return tank, closed smoothly at both ends.
  for(const [x,a,r,R,L]of [[.382,start+.45,.69,.064,.289],[1.284,start+.187,.642,.077,.389],[1.479,start+2.866,.633,.071,.392],[2.08,start+2.169,.639,.069,.442]]){
    if(start<0&&x===1.284)continue; // full hot tank on the right
    const t=(dx,k=r)=>around(x+dx,k,a);
    b.rod(g,'cast',t(-L*.5),t(L*.5),R,R,24);
    for(const d of sides){
      b.bead(g,'mag',t(d*L*.5),R,[.457,1,1]);
      b.rod(g,'nickel',t(d*L*.318),t(d*L*.318+.022),R+.004,R+.004,18);
      b.rod(g,'keeper',t(d*L*.312),t(d*L*.312,caseR(x)-.002),.02);
      b.rod(g,'brass',t(d*(L*.5+.018)),t(d*(L*.5+.046)),.022,.019,6);
    }
    const X=x+L*.5;
    b.line(g,'nickel',[t(L*.5+.042),t(L*.5+.116),around(X+.139,r-.017,a+.077),around(X+.14,caseR(X+.14),a+.102)],.009);
  }
  // Paired pipes reach the bosses on both accessory cases.
  for(const [k,s] of sides.entries()){
    b.loom(g,k?'sheath':'nickel',[q(-.117,s*.108,.074),q(-.151,s*.184,.101),
      around(1.063,.797,start+2.06+s*.126),around(.94,.762,start+2.013+s*.136),around(.677,.692,start+1.986+s*.108),
      around(.646,.632,start+1.976+s*.108),around(.647,caseR(.647),start+1.976+s*.108)],.012,3);
    b.loom(g,'pressed',[p(.123,s*.073,.05),p(.237,s*.073,.082),f(-.268,s*.072,.099),f(-.167,s*.072,.065),f(-.11,s*.071,.04)],.013,3);
  }
}
function lines(b,g,k){
  const start=k?-PI/2:PI/2;
  // Four oil and pneumatic hoop manifolds. End connections step down to
  // the local case radius. Clips hold the trunks off of the compressor.
  for(const [j,x]of [.267,.329,.415,.529,1.022].entries()){
    const R=j===4?.794:.687+.023*sin(9*j),a=start+.097,z=start+PI-.083;
    const t=(q,r=R)=>around(x,r,q);
    const pts=[t(a,caseR(x)),t(a,R-.021),...sample(17,u=>t(mix(a+.065,z-.065,u))),t(z,R-.029),t(z,caseR(x))];
    b.loom(g,['woven','nickel','steel','copper','sheath'][j],pts,j===1||j>3?.012:.008,5);
    for(let l=1;l<6;l++){
      const phi=start+PI*l/6,seat=t(phi,caseR(x)-.003);
      b.rod(g,'steel',seat,t(phi,R-.007),.0084);
      if(b.micro)b.rod(g,'nickel',seat,t(phi,caseR(x)+.015),.0169,.0169,6);
    }
  }
  compressorLines(b,g,k,caseR);
  // Injector stubs from the fuel manifold to the eight spray bars.
  b.rim(g,'bronze',1.765,.577,.022,.019,50,start,PI);
  for(let j=0;j<4;j++){
    const a=start+PI*(j+.5)/4;
    b.rod(g,'nickel',around(1.748,.511,a),around(1.748,.588,a),.022,.021,6);
    b.rod(g,'brass',around(1.748,.58,a),around(1.748,.606,a),.018);
    b.loom(g,'nickel',[around(1.748,.599,a),around(1.793,.636,a),around(1.887,.626,a+.106),around(1.889,caseR(1.889),a+.157)],.0084,1);
  }
  for(const [i,r]of [.674,.691,.709].entries()){
    const a=start+.19+i*.061;
    const x=3.514+i*.062,y=4.748+.227*i,z=a+2.563;
    b.loom(g,i===1?'sheath':'alu',[around(x,caseR(x),a),around(x,r,a),around(x+.249,r+.069,a),around(x+.383,r+.081,a+.083),
      ...sample(14,u=>around(mix(x+.611,y-.364,u),r+.059+.015*sin(u*12),mix(a+.13,z-.324,u))),around(y,r+.077,z-.236),around(y,r+.052,z),around(y,caseR(y),z)],.009,7);
  }
}
function petals(b,g,start,moving){
  for(let i=0;i<12;i++){
    const a=start+PI*(i+.5)/12,h=PI/24,p=(x,d=0,r=.626)=>around(x,r,a+d);
    const pivot=b.pivot(g,'Primary nozzle flap',p(5.588),leaf=>{
      const at=(u,v,r=0)=>p(5.588+.482*u,v*h,mix(.577,.408,u)+r);
      // Each rigid leaf fits inside one 15 degree sector when closed.
      // The separate backing tongue spans the largest gap at full reheat.
      const pos=(u,v,r=0)=>at(u,1.932*(v-.5),r);
      const N=b.lite?6:12;
      b.grid(leaf,'cone',4,N,(u,v)=>pos(u,v));
      b.grid(leaf,'jet',4,N,(u,v)=>pos(u,v,.036));
      for(const t of [0,1])b.grid(leaf,'blued',4,1,(u,v)=>pos(u,t,.036*v));
      const sliding=(u,v,r=0)=>at(u,.752+v*(.43+.624*u),r-.008);
      b.grid(leaf,'blued',5,8,(u,v)=>sliding(.993*u,v));
      b.grid(leaf,'steel',1,8,(u,v)=>sliding(.993,v,.014*u));
      b.grid(leaf,'titanium',1,N,(u,v)=>pos(1,v,.036*u));
      for(const t of [0,1]){
        const offset=t?.031:.0;
        b.grid(leaf,'nickel',2,N,(u,v)=>pos(.994+.007*sin(PI*u),v,offset+.005*u));
        b.grid(leaf,'thermalSeal',2,N,(u,v)=>pos(.994+.0065*sin(PI*u),v,.009+.003*u+.012*t));
        if(!b.lite)b.grid(leaf,'oxidized',6,3,(u,v)=>pos(.054+.92*u,t?.887+.04*v:.073+.04*v,-.0027*sin(PI*v)));
      }
      b.rod(leaf,'mag',pos(.04,.5,.064),pos(.912,.5,.045),.022,.009);
      b.rod(leaf,'steel',pos(.11,.34,.044),pos(.11,.666,.044),.029);
      if(b.micro){
        for(const k of [.092,.267,.499,.734,.918]){
          b.rod(leaf,'interleaf',pos(.985,k,.018),pos(1.002,k,.018),.0036,.004,8);
        }
        for(const t of [.264,.736]){
          b.rod(leaf,'oxidized',pos(.175,t,.036),pos(.932,.5,.039),.009,.004,8);
          b.bolt(leaf,pos(.955,t,.035),[0,cos(a),sin(a)],.0058,'mag');
        }
        b.rod(leaf,'forged',pos(.879,.5,.045),pos(.931,.5,.042),.013,.013,12);
        b.rod(leaf,'nickel',pos(.931,.5,.042),pos(.941,.5,.042),.01,.008,12);
        b.bolt(leaf,pos(.941,.5,.042),[1,0,0],.006,'steel');
      }
    });
    moving.push({pivot,axis:vec(0,-sin(a),cos(a))});
    b.rod(g,'mag',p(5.104,0,.669),p(5.443,0,.682),.034);
    b.rod(g,'nickel',p(5.424,0,.681),p(5.616,0,.621),.017);
    if(b.micro)b.rod(g,'steel',p(5.16,0,.67),p(5.206,0,.672),.04);
  }
}
export function casing(b,halves,services){
  const moving=[];
  housing(b,halves);
  for(const [i,g]of services.entries()){
    const a=i?-PI/2:PI/2;
    boxes(b,g,a);lines(b,g,i);petals(b,halves[i],a,moving);
  }
  return {moving,update(e){for(const {pivot,axis}of moving)pivot.quaternion.setFromAxisAngle(axis,.24*e.ab+.119*(1-step(.14,.78,e.n)))}};
}
