import {group,vec,PI,TAU,sin,cos,step,clamp,blend,mix,at,sample,circular,sides,bodyZ,breadth,beam,hoodWidth,
  podGroup,fitWing,forecast,aft,hinge,wingZ} from './shape.js';

import {trimWing} from './section.js';
import {linkages} from './linkage.js';

const Z=(x,y,t,fn=bodyZ)=>fn(x,y,t)-t*.024;
const mid=(x,y,fn=bodyZ)=>(fn(x,y,1)+fn(x,y,-1))*.5;
// One continuous sheet with turned edges around each relief, rather than
// opaque dots. f(u,v) maps a rectangular web to its actual airfoil.
export function web(b,g,mat,f,n,normal,amount=.008,ratio=.69){
  const segments=b.lite?12:20,profile=(u,k)=>f(u,k);
  for(let j=0;j<n;j++){
    const oval=(v,s,bend=0)=>{
      const a=.25*PI+TAU*v,x=cos(a),y=sin(a),scale=1/Math.max(Math.abs(x),Math.abs(y));
      const p=profile((j+.5+.5*x*mix(ratio,scale,s))/n,.5+.5*y*mix(.623,scale,s));
      for(let k=0;k<3;k++)p[k]+=normal[k]*amount*bend;
      return p;
    };
    b.grid(g,mat,segments,1,(v,u)=>oval(v,u));
    b.grid(g,'mag',segments,1,(v,u)=>oval(v,u*.073,.68*(1-u)));
    b.grid(g,'steel',segments,1,(v,u)=>oval(v,0,.68-u*1.52));
  }
}
function girder(b,g,mat,f,n,normal,w=.041,t=.022,joints=[]){
  for(const j of [0,1]){
    const bend=(u,v)=>{const p=f(u,j);return p.map((x,i)=>x+normal[i]*(v-.5)*w)};
    b.grid(g,'titanium',n,1,bend);
    if(b.micro)b.grid(g,'mag',n,1,(u,v)=>blend(bend(u,0),f(u,j+(j?-t:t)),v));
  }
  if(n&&w>.02){
    const cuts=[0,...joints.filter(x=>x>.005&&x<.995),1];
    for(let i=1;i<cuts.length;i++){
      const a=cuts[i-1],c=cuts[i],N=Math.max(1,Math.round(n*(c-a)));
      const map=(u,v)=>f(mix(a,c,u),v);
      if(n*(c-a)<.46)b.grid(g,mat,2,1,map);
      else web(b,g,mat,map,N,normal,w*.264);
    }
  }
  else b.grid(g,mat,12,1,f);
}
function spine(b,g,s){
  const rings=[1.659,2.062,2.509,2.979,3.526,4.064,4.657,5.335,5.917,6.792,7.294,7.928,8.698,9.668,10.278,10.967,11.96,12.73,13.362,14.12,14.922,15.564,16.21,16.895,17.659,18.208,18.924,19.567,20.17,20.863,21.495,21.994,23.292,23.98,24.783,25.371,26.039,26.902,27.582,28.104,28.75,29.864,30.61,31.312,31.879,32.411];
  for(const [i,x]of rings.entries()){
    const w=breadth(x),big=x>4.59&&x<30.76;
    const outer=w-(big?.064:.033);
    const cut=x>8.1&&x<10.89?.43:x>3.05&&x<3.43?.755:0;
    const gap=Math.max(hoodWidth(x),x>11&&x<12.04?.298:0);
    // The discharge valves sit between the tank and the rear control
    // run. Bridge their shared service chase outside both feed pipes.
    const chase=x===28.104||x===28.75;
    const c=chase?1.352:clamp(beam(x)*1.05,w*.54,w*.864);
    const flange=big?.024:.013,depth=big?.056:.028;
    for(const t of sides){
      const m=t>0?gap:cut;
      const rib=(u,v,d=0)=>{
        const y=s*mix(m,outer,u),h=Z(x,y,t);
        const fairlead=chase&&t>0?step(.415,.48,Math.abs(y))*(1-step(.695,.789,Math.abs(y))):0;
        const relief=fairlead+(x===28.75?step(.79,.903,Math.abs(y))*(1-step(1.264,1.39,Math.abs(y))):0);
        const webDepth=Math.min(depth,(bodyZ(x,y)-bodyZ(x,y,-1))*.23);
        return [x+d,y,mix(h,h-t*mix(webDepth,.012,relief),v)];
      };
      b.grid(g,'mag',19,1,(u,v)=>rib(u,v));
      for(const k of [0,1])b.grid(g,'titanium',19,1,(u,v)=>rib(u,k,(v-.5)*flange*(k?1:1.8)));
      if(b.micro&&big)for(let j=0;j<11;j++){
        const p=rib((j+.5)/11,.14,-flange*.54);
        b.rod(g,'nickel',p,[p[0]+.009,p[1],p[2]],.0057,.0057,6);
      }
    }
    const pillar=(u,v)=>[x+.023*u,c*s,mix(Z(x,c,-1),Z(x,c,1),v)];
    b.grid(g,'titanium',1,1,pillar);
    // A partial shear web supports the interchangeable chine modules.
    if(x>2.3&&x<30.67&&outer-c>.182){
      const r=(u,v)=>{
        const y=s*mix(c,outer,u);
        return [x,y,mix(Z(x,y,-1),Z(x,y,1),v)];
      };
      web(b,g,'mag',r,big?4:2,[1,0,0],.008);
    }
  }
  const beams=[
    [1.559,3.023,0,-1],[3.48,8.043,.257,-1],[10.937,21.976,.264,-1],
    [23.314,32.38,.295,-1],[1.612,4.646,.227,1],[8.649,10.966,.43,1],
    [12.071,28.765,.25,1],[29.85,32.46,.228,1],
    ...sides.flatMap(t=>[[2.48,21.992,.776,t],[23.305,30.95,.776,t],[3.57,21.966,.943,t],[23.319,30.62,.943,t],
      [8.19,21.949,.51,t],[23.304,t<0?31.7:28.758,.51,t]])
  ];
  for(const [a,c,k,t]of beams){
    if(!k&&s<0)continue;
    const f=(u,v,d)=>{
      const x=mix(a,c,u),y=s*(breadth(x)*k+.012*(2*v-1));
      return [x,y,Z(x,y,t)-d*t];
    };
    const n=Math.ceil((c-a)*3);
    for(const d of [0,.018])b.grid(g,'titanium',n,1,(u,v)=>f(u,v,d));
    b.grid(g,'mag',n,1,(u,v)=>f(u,.5,v*.018));
  }
}

function wingBox(b,g,s,out,links,gear,cranks,mover,controlBox){
  const a=out?5.246:1.874,end=out?8.044:3.266;
  const front=y=>forecast(y)+(out?.215+.209*step(5.52,5.995,y)*(1-step(6.03,6.364,y)):.14);
  const rear=y=>Math.min(hinge(y)-.044,aft(y)-.112);
  // The elevon is a separate moving torque box. The spar and the ribs
  // share its true skew hinge rather than rotating around the wing root.
  const start=out?5.37:1.034,stop=out?8.038:2.674;
  const control=group(controlBox,'Elevon rib cage',...mover.pivot.position.toArray());
  const box=group(control,'Hinge spars',...mover.pivot.position.toArray().map(x=>-x));
  cranks.push(()=>control.quaternion.copy(mover.pivot.quaternion));
  const foil=(y,u,t)=>{
    const x=mix(hinge(y)+.023,aft(y)-.047,u),h=wingZ(x,y,1),l=wingZ(x,y,-1);
    return [x,s*y,mix(l,h,.156+.688*t)];
  };
  for(const u of [.05,.462,.937]){
    const outlay=(v,t)=>foil(mix(start,stop,v),u,t);
    girder(b,box,u===.05?'mag':'titanium',outlay,out?18:11,[1,0,0],.023,.018);
    for(const d of sides)b.wire(box,'steel',sample(21,v=>outlay(v,d>0?.945:.055)),.0048,6);
  }
  const ribsN=out?13:9;
  for(let k=0;k<=ribsN;k++){
    const y=mix(start,stop,k/ribsN);
    girder(b,box,'cover',(u,t)=>foil(y,u,t),out?4:5,[0,s,0],.022,.018,[.05,.462,.937]);
    b.rod(box,'titanium',foil(y,.01,.523),foil(y,.144,.523),out?.009:.014);
    if(b.micro)for(let k=1;k<=5;k++){
      const p=foil(y,k*.148,.873);
      b.rod(box,'nickel',p,[p[0],p[1],p[2]+.0024],.0047,.0043,6);
    }
  }
  const P=(x,y,v)=>fitWing([x,s*y,mix(wingZ(x,y,-1)+.025,wingZ(x,y,1)-.025,v)]);
  const spars=out?[20.14,21.987,23.292,24.829,26.463,27.807]:[17.703,19.27,20.26,21.043,21.98,23.291,24.81,26.456,27.826];
  const beam=(a,c,X,n,mat)=>{
    if(c<=a)return;
    const A=X(a),C=X(c);
    const l=Math.hypot(C-A,c-a);
    girder(b,g,mat,(u,v)=>{const y=mix(a,c,u);return P(X(y),y,v)},n,[(c-a)/l,-s*(C-A)/l,0],out?.028:.045,.022,ribs.map(y=>(y-a)/(c-a)));
  };
  const ribs=out?[5.285,5.591,5.85,6.026,6.33,6.682,7.029,7.38,7.732,7.977]:[1.884,2.311,2.686,3.086,3.255];
  for(const y of ribs){
    const noWell=out||y>2.96;
    for(const [from,to]of noWell?[[front(y),rear(y)]]:[[front(y),21.975],[23.316,rear(y)]]){
      if(to-from<.065)continue;
      const n=Math.max(1,Math.round((to-from)/(out?.311:.402)));
      girder(b,g,'cover',(u,v)=>P(mix(from,to,u),y,v),n,[0,s,0],out?.024:.038,.022,spars.map(x=>(x-from)/(to-from)));
      if(b.micro)for(let i=0;i<=n;i++){
        const p=P(mix(from,to,i/n),y,1);
        b.rod(g,'nickel',p,[p[0],p[1],p[2]+.004],.0058,.0051,7);
      }
    }
  }
  const spans=out?[[a,5.61],[5.61,6.04],[6.04,end]]:[[a,3.312]];
  for(const [a,c]of spans)beam(a,c,front,Math.ceil((c-a)*(out?12:6)),'mag');
  beam(a,end,rear,out?17:6,'mag');
  for(const x of spars){
    let c=end;
    while(c>a&&front(c)>x)c-=.013;
    beam(a,c,()=>x,Math.max(1,Math.round((c-a)/(out?.226:.293))),'titanium');
    if(c>a){
      if(out)beam(5.14,a,()=>x,1,'titanium');
      else if(x>=19.491)beam(3.266,3.414,()=>x,1,'titanium');
    }
  }
  // Ti control barrels, double-acting jacks and pinned clevis forks.
  g=gear;
  const yoke=(y,h=0)=>{const x=hinge(y);return [x,s*y,mid(x,y,wingZ)+h]};
  const far=out?8.048:2.666;
  b.rod(g,'steel',yoke(out?5.373:1.01),yoke(far),out?.026:.041);
  const size=out?.63:1;
  for(const y of out?[5.497,6.358,7.369]:[1.278,2.409]){
    const [x,Y,z]=yoke(y);
    // A clevis rotates with the torque shaft. The piston rod slides in the
    // cylinder to keep the spherical end on the horn throughout the throw.
    const a=mover.pivot.position;
    const onAxis=a.clone().addScaledVector(mover.axis,(Y-a.y)/mover.axis.y);
    const tip=onAxis.toArray();tip[2]-=.049*size;
    const anchor=[tip[0]-.887,Y,tip[2]+.032*size];
    const hinge=group(g,'Elevon horn',...onAxis.toArray());
    const arm=[0,0,-.049*size];
    b.rod(hinge,'iron',[0,0,0],arm,.025*size,.019*size,16);
    b.rod(hinge,'machined',[0,-.052*size,arm[2]],[0,.052*size,arm[2]],.01*size,.01*size,16);
    const slide=group(g,'Piston and fork',...tip);
    b.rod(slide,'machined',[-.38,0,0],[-.053,0,0],.021*size,.021*size,18);
    b.rod(slide,'forged',[-.083,0,0],[-.043,0,0],.024*size,.032*size,12);
    const bearing=vec(...blend(anchor,tip,.654)),axis=vec(-1,0,0),delta=vec();
    cranks.push(()=>{
      hinge.quaternion.copy(mover.pivot.quaternion);
      slide.position.set(...arm).applyQuaternion(hinge.quaternion).add(onAxis);
      slide.quaternion.setFromUnitVectors(axis,delta.copy(bearing).sub(slide.position).normalize());
    });
    const r=.043*size;
    for(const [m,k,j,span]of [['steel',0,.67,1],['nickel',.654,.714,1.15],['dark',.714,.722,.873],['alu',.722,.728,.761],['brass',.083,.111,1.08]]){
      b.rod(g,m,blend(anchor,tip,k),blend(anchor,tip,j),span*r,span*r,14);
    }
    for(const d of sides){
      const to=blend(anchor,tip,d===1?.565:.126);to[1]+=s*r;
      const path=[[x-1.173,Y+s*(r+.034*d),z-.016],[x-.952,Y+s*(r*1.72+.034*d),z], [to[0],Y+s*(r*1.97+.034*d),z],to];
      b.line(g,d>0?'alu':'bronze',path,r*.131);
      b.box(slide,'mag',[-.031,d*r*.761,0],[.084,r*.376,.035*size]);
      b.bolt(slide,[0,d*r*1.18,0],[0,d,0],r*.32);
      b.box(g,'cover',[x-.861,Y+d*r,z],[.086,r*.62,.122*size]);
      b.bolt(g,[x-.861,Y+d*r,z+.058*size],[0,0,1],r*.32);
    }
    links.push([x-1.173,Y,z-.016]);
  }
}
function stabilizer(b,g,s){
  const base=podGroup(g,s,'Fin post'),q=group(base,'Torque box',8.974,0,.94);
  const h=group(q,'Spars',-8.974,0,-.94);
  const f=(u,v,t)=>{
    const z=mix(.964,3.5,v),U=.025+.95*u,x=mix(6.907+v*1.976,11.731-.494*v,U);
    const r=(.017+.116*(1-v))*sin(U*PI)**.663;
    return [x,-s*(z-.89)*.268+t*r,z+.023*sin(PI*U)];
  };
  const posts=[0,.221,.414,.589,.76,1];
  for(let j=0;j<9;j++){
    const k=j/8;
    girder(b,h,'cover',(u,v)=>f(u,k,v*2-1),Math.round(15-k*5),[0,.259*s,.966],.032,.024,posts);
  }
  for(const u of posts){
    girder(b,h,'titanium',(k,v)=>f(u,k,v*2-1),16,[1,0,0],.032,.024,sample(8,t=>t));
  }
  for(const edge of [0,1])for(const d of sides){
    b.grid(h,'titanium',15,1,(v,u)=>f(edge?1-.035*u:.035*u,v,d));
    if(b.micro)for(let i=0;i<20;i++)b.bolt(h,f(edge?.981:.019,(i+.5)/20,d),[0,d,d*s*.268],.0059);
  }
  const p=[8.974,0,.84],a=[8.974,-s*.067,1.128];
  b.rod(base,'forged',p,a,.137,.08,22);
  b.rod(base,'brass',[8.974,0,.943],[8.974,0,.975],.155,.155,28);
  b.rod(base,'steel',[7.431,0,.973],[8.941,0,.997],.071,.071,16);
  b.rod(base,'machined',[8.432,.056,.972],[8.974,.054,1.02],.034);
  return q;
}
export function skeleton(b,root,shell){
  const frame=group(root,'Titanium structure'),groups=[],cranks=[];
  for(const s of sides){
    const g=group(frame,'Structure '+s),body=group(g,'Ring frames and longerons'),w=group(g,'Wing box'),links=[];
    spine(b,body,s);
    const drives=group(g,'Elevon drives'),surfaces=group(g,'Moving surfaces');
    // Do not submit the outer assemblies when the root is sectioned.
    // The shared plane handles pipes and spars that cross the joint.
    const tips=[];
    for(const out of [false,true]){
      const box=out?group(w,'Outer wing'):w,drive=out?group(drives,'Outer drives'):drives;
      const ribs=out?group(surfaces,'Outer elevon'):surfaces;
      wingBox(b,box,s,out,links,drive,cranks,shell.movers.find(m=>!m.fin&&m.s===s&&m.out===out),ribs);
      if(out)tips.push(box,drive,ribs);
    }
    const rudder=stabilizer(b,surfaces,s);
    tips.push(rudder.parent);
    const control=shell.movers.find(m=>m.fin&&m.s===s);
    groups.push({s,g,w,body,drives,links,rudder,control,surfaces,tips});
  }
  const mechanical=linkages(b,frame,groups);
  return {frame,groups,mechanical,update(p,v){
    frame.visible=v.mode==='cutaway'&&!v.bay;
    if(!frame.visible)return;
    mechanical.update(p,v);
    for(const k of cranks)k();
    for(const {s,g,w,body,drives,rudder,control,surfaces,tips}of groups){
      const structural=v.route==='structure';
      const outer=!(trimWing(v)&&s===v.side);
      for(const h of tips)h.visible=outer;
      g.visible=!!(v.bare||v.axis||s===v.side||structural||v.route==='hydraulic'||v.route==='linkage');
      drives.visible=!v.route||structural||v.route==='hydraulic'||v.route==='linkage';
      body.visible=structural||!v.route&&v.frames!==false;
      w.visible=structural||(!v.route&&v.frames!==false);
      surfaces.visible=w.visible||v.route==='linkage';
      rudder.quaternion.copy(control.pivot.quaternion);
    }
  }};
}
