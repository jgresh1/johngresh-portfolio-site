// The trunnions, pressure struts, axles, doors and wheels are separate.
// Wheel packs turn inboard on the mains. The nose pair swings forward.
import {wellDoors,trackDoors,underside as z0} from './well-doors.js';
import {equipWell} from './wheelhouse.js';
import {T,group,ground,sample,sides,clamp,step,mix,PI,D,TAU,circular,cos,sin,around,bodyZ,wingZ,WELLS} from './shape.js';
import {suspension,retractor} from './bearings.js';
import {casing,tyreStock} from './sidewall.js';
import {ink} from './finish.js';
import {fork} from './struts.js';
import {lightPower} from './landing-lights.js';

// Nominal tyre diameters and widths in the SR-71 row of the Goodyear
// aircraft tyre data table. Nose first, then main. Units below in metres.
export const tyreR=[25,27.5].map(inches=>inches*.0127);
const section=[6.75,7.5].map(inches=>inches*.0127);
export const toeY=2.474,frontX=10.43,mainX=22.644;
function rubber(b,g,r,main){
  const w=section[+main];
  const tread=b.flight?(main?'tire':'rubber'):main?'mainTyre':'noseTyre';
  b.lathe(g,tread,casing(r,w),b.flight?38:b.near?116:b.lite?68:113);
  if(!b.flight)for(const s of sides){
    for(const [z,d]of [[.681,.984],[.861,.97],[.91,.927]]){
      b.torus(g,main?'tire':'rubber',s*w*d,r*z,.00166,b.near?115:b.lite?57:97,6);
    }
    const mark=(material,q,width)=>b.grid(g,material,6,2,(u,v)=>{
      const z=.716+u*.115;
      return around(s*(w*(1.-Math.abs(z-.781)*.187)+.0014),r*z,q+width*v);
    });
    mark('cream',-.354,.016);mark('mark',-.309,.024);
  }
}
// Twelve pierced webs on a spun wheel. The circular throat, curved
// web and rear of the aperture form one casting. A stationary brake
// stack can be seen between the ribs while the wheel changes angle.
function ventilated(b,g,s,r,h,metal,main){
  const n=b.lite?12:24,facets=n*(b.near?6:3); // four exact quarter corners per hole
  const q=(a,w,t)=>around(s*h*w,r*t,a);
  const ax=t=>.902-.311*Math.pow(clamp((t-.24)/.214),1.42);
  b.lathe(g,metal,[[.131,.093],[.716,.128],[.931,.191],[.916,.224],[.902,.24]].map(([x,y])=>[x*h*s,y*r]),facets);
  b.lathe(g,metal,[[.591,.454],[.592,.476],[.885,.486],[.975,.505],[.99,.526],[.893,.553],[.753,.573],[.526,.555],[.231,.496]].map(([x,y])=>[x*h*s,y*r]),facets);
  const a0=TAU/12;
  circular(12,(a,j)=>{
    const sample=(u,v,d=0,w=0)=>{
      const t=u*TAU-PI*.25,x=cos(t),y=sin(t),k=1/Math.max(Math.abs(x),Math.abs(y));
      const rad=.347+x*(.058+d);
      const theta=Math.atan2(y*(.058+d),rad);
      const t1=mix(Math.hypot(rad,y*(.058+d)),.347+.107*k*x,v);
      return q(a+mix(theta,a0*.5*k*y,v),ax(t1)+w,t1);
    };
    b.grid(g,metal,n,b.lite?2:4,(u,v)=>sample(u,v));
    b.grid(g,'iron',n,1,(u,v)=>sample(u,0,.0025-.01*v,-.029*v));
    b.grid(g,'dark',n,1,(u,v)=>sample(u,0,-.0075,-.025-.176*v));
    if(!b.lite){
      b.grid(g,'mag',n,1,(u,v)=>sample(u,.032*v,.0016-.0016*v,.006*(1-v)));
      b.grid(g,metal,n,1,(u,v)=>sample(u,v,-.0075,-.201));
      // Radiused rib between vents, flared at the outer bead.
      b.grid(g,metal,4,6,(u,v)=>{
        const R=.236+u*.226,t=PI*v;
        return q(a+a0*.5+(.046-.009*u)*cos(t),ax(R)-.017+(.113-.032*u)*sin(t)*sin(.36+u*2.344),R);
      });
    }
    const R=.224,axis=[s,0,0];
    b.rod(g,'joint',q(a,.91,R),q(a,.941,R),.0117,.0112,12);
    b.rod(g,'steel',q(a,.941,R),q(a,1.021,R),.0087,.0087,6);
    if(b.micro)b.rod(g,'mag',q(a,1.016,R),q(a,1.038,R),.0049,.0042,10);
    if(j%2===0)b.bolt(g,q(a,1.011,.152),axis,.0068,'mag');
  },.25);
  // Recessed dust cap and the two steps of the bead seat.
  b.lathe(g,main?'forged':'black',[[.852,.186],[.956,.181],[1.007,.17],[1.012,.139],[.985,.135],[.982,.118],[1.061,.102],[1.078,.066],[1.073,.057],[1.063,.056],[1.063,.001]].map(([x,y])=>[x*h*s,y*r]),64);
  for(const [offset,R,size,mat]of [[.995,.135,.002,'joint'],[1.073,.057,.0016,'mag'],[.967,.513,.003,'steel'],[.829,.556,.0031,'graphite']]){
    b.torus(g,mat,offset*h*s,R*r,size,b.lite?37:66,6);
  }
  // Valve stem, locknut and protective cap.
  const port=1.964;
  const valve=(m,a,c,y,Y,t,T=t,n=10)=>b.rod(g,m,q(port,a,y),q(port,c,Y),t,T,n);
  valve('rubber',.612,.744,.466,.454,.012,.011);
  valve('nickel',.739,.822,.454,.448,.01,.01,6);
  valve('brass',.819,1.012,.448,.435,.0056);
  valve('joint',1.009,1.097,.435,.429,.007,.0064);
}
function alloy(b,g,r,main){
  const h=main?.088:.079,iron=main?'hubAlloy':'forged';
  if(main)r*=.2032/(r*.566);
  b.lathe(g,'iron',[[-h*.736,r*.47],[-h*.736,r*.536],[h*.736,r*.536],[h*.736,r*.47]],b.flight?28:64);
  for(const s of sides){
    if(!b.flight){ventilated(b,g,s,r,h,iron,main);continue}
    const p=(x,R)=>[x*h*s,r*R];
    b.lathe(g,iron,[p(.41,.069),p(.795,.119),p(.896,.245),p(.805,.367),p(.576,.455),p(.598,.473),p(.907,.48),p(.996,.519),p(.882,.566),p(.729,.567),p(.49,.545),p(.242,.504)],b.flight?30:64);
    b.torus(g,'steel',s*h*.951,r*.534,.0067,b.flight?28:59);
    b.lathe(g,'steel',[p(.793,.041),p(1.015,.052),p(1.019,.143),p(.865,.162),p(.768,.094)],b.flight?28:54);
  }
}
function brake(b,plate){
  if(b.flight)return;
  plate.scale.set(.697,.837,.837);
  for(let j=0;j<5;j++){
    b.rim(plate,j%2?'steel':'rimDark',-.025+.0104*j,.183,.096,.0086,44);
    if(b.micro)circular(9,a=>b.rod(plate,'mag',around(-.025+j*.0104,.18,a),around(-.018+j*.0104,.18,a),.008));
  }
  b.rim(plate,'keeper',-.038,.191,.068,.016,48);
  circular(6,a=>{
    b.rod(plate,'forged',around(-.066,.149,a),around(-.037,.149,a),.026);
    b.bolt(plate,around(-.066,.149,a),[-1,0,0],.008);
  });
}
function wheelset(b,g,s,main){
  const r=tyreR[+main],offsets=main?[-.277,0,.277]:[-.166,.166];
  const wheels=group(g,main?'Triple main wheels':'Twin nose wheels');
  const end=offsets.at(-1)+(main?.087:.077);
  b.rod(wheels,'steel',[0,-end,0],[0,end,0],.042,.042,22);
  const parts=[];
  for(const y of offsets){
    const axle=group(wheels,'Axle',0,y,0);axle.rotation.z=PI/2;
    const tyre=group(axle,'Tyre and wheel'),hub=group(tyre,'Hub');
    const plate=main?group(axle,'Brake disc pack'):null;
    const base=b.wheelTypes.get(main);
    if(base){
      b.twins??=[];
      b.twins.push([base.tyre,tyre],[base.hub,hub]);
      if(main){plate.scale.copy(base.plate.scale);b.twins.push([base.plate,plate])}
    }else{
      rubber(b,tyre,r,main);alloy(b,hub,r,main);
      if(main)brake(b,plate);
      b.wheelTypes.set(main,{tyre,hub,plate});
    }
    parts.push({tyre,hub,y});
  }
  return {wheels,parts,r};
}
function oleo(b,g,main,H,steer){
  const point=(u,a=0,d=0)=>[a,d,-H*u];
  const barrel=(m,a,c,r,R=r)=>b.rod(g,m,point(a),point(c),r,R,b.flight?10:28);
  const btm=H-(main?.464:.408);
  const q=btm/H;
  barrel('steel',0,q*.63,.106,.092);barrel('machined',q*.627,q*.931,.064);
  barrel('titanium',q*.924,q,.094,.104);
  for(const u of [0,.11,.314,.544,.59,.632,.938])barrel(u===.59?'gasket':'forged',q*u,q*(u+.033),u<.55?.113:.103);
  fork(b,g,main,H,btm,steer);
  if(!b.flight){
    for(const m of sides){
      const y=.083*m;
      b.loom(g,'nickel',[[.021,y,-.115],[.072,y,-.197],[.074,y,-.416],[.062,y,-btm*.561],[.068,y*.602,-btm*.602]],.009,2);
    }
  }
}
const wellLid=(x,y,main)=>main?Math.min(.565,Math.abs(y)>1.846?wingZ(x,y,1)-.026:bodyZ(x,y)-.034):.528;
function bayWall(b,g,s,main){
  const [a,x,t,w]=WELLS[main?'main':'nose'];
  const pt=(X,k,u)=>{
    const y=s*(main?mix(t,w,k):k*t),h=wellLid(X,y,main);
    return [X,y,mix(z0(X,y)+.015,h,u)];
  };
  for(const X of [a,x]){
    b.grid(g,'titanium',24,2,(v,u)=>pt(X,v,u));
    for(let j=0;j<9;j++){
      const k=(j+.5)/9;
      b.rod(g,'steel',pt(X,k,.02),pt(X,k,.982),.014);
      if(!b.flight)b.bolt(g,pt(X,k,.673),[X===x?-1:1,0,0],.009);
    }
  }
  b.grid(g,'forged',6,24,(u,v)=>pt(mix(a,x,u),v,1));
  for(const v of main?[0,1]:[1])b.grid(g,'titanium',8,2,(u,k)=>pt(mix(a,x,u),v,k));
  for(const u of [.044,.224,.808,.959]){
    b.wire(g,'steel',sample(16,v=>pt(mix(a,x,u),v,main?.981:1)),main?.016:.0115);
  }
}
export function* landing(b,root){
  b.wheelTypes=new Map();
  b.m.tyreInk=ink('Tyre rating',1024,192,c=>{
    c.fillStyle='#262623';c.font='bold 60px Arial';c.textAlign='center';
    c.fillText('27.5 × 7.5 – 16    •    22 PLY    TUBELESS',512,74,986);
    c.fillText('25 × 6.75    •    16 PLY    TUBELESS',512,170,986);
  });
  if(!b.flight){
    b.m.footLoad={value:0};
    b.m.noseTyre=tyreStock(b.m,false,tyreR[0],section[0]);
    b.m.mainTyre=tyreStock(b.m,true,tyreR[1],section[1]);
  }
  const sets=[];
  for(const s of [0,...sides]){
    const main=!!s,x=main?mainX:frontX,z=main?.091:.083;
    const station=group(root,main?'Main undercarriage':'Nose undercarriage');
    const bay=group(station,'Wheel well'),pivot=group(station,'Leg',x,s*toeY,z);
    const H=z-ground-tyreR[+main];
    const leg=group(pivot,'Suspension');
    const steer=main?null:group(leg,'Steering post');
    oleo(b,leg,main,H,steer);yield;
    const kit=wheelset(b,pivot,s,main);
    kit.wheels.position.z=-H;yield;
    const doors=[];
    for(const d of main?[s]:sides){
      doors.push(...wellDoors(b,bay,d,main));yield;
      if(!b.flight)bayWall(b,bay,d,main);
    }
    if(!b.flight)equipWell(b,bay,s,x);
    yield;suspension(b,bay,pivot,s,x,z,wellLid);yield;
    const jack=retractor(b,station,bay,leg,pivot,s,x,wellLid);
    sets.push({s,x,H,station,bay,leg,pivot,steer,kit,jack,doors});yield;
  }
  return {sets,update(p,v){
    const inspect=v.bay==='gear';
    if(!b.flight)b.m.footLoad.value=v.mode==='exterior'?step(.844,.958,p.gear):0;
    lightPower(b.m,p);
    for(const [i,{s,station,bay,leg,pivot,steer,H,doors,kit,jack}]of sets.entries()){
      station.visible=v.mode!=='engine'&&v.mode!=='cockpit'&&(!v.bay||inspect&&i===v.gear);
      if(!station.visible)continue;
      const stroke=step(.16,.902,p.gear),unfold=1-stroke;
      pivot.visible=!(p.gear<=.0001&&v.mode==='exterior');
      const angle=(PI*.5-(s?.024:0))*unfold;
      pivot.rotation.set(s?-s*angle:0,s?0:angle,0);
      const length=H+(s?.108*unfold-Math.min(.039,.741*unfold)*(1-step(.17,.29,unfold)):0);
      leg.scale.z=length/H;kit.wheels.position.z=-length;
      if(steer)steer.rotation.z=kit.wheels.rotation.z=p.sw?.nws===false?0:-(p.air.steer??p.air.yaw*.327)*stroke;
      for(const {y,tyre,hub}of kit.parts){
        tyre.rotation.x=-p.rolled/kit.r+y*3.711+s*.291;
        tyre.position.x=inspect&&v.explode?Math.sign(y)*v.spread*.515:0;
        hub.position.x=inspect&&v.explode?Math.sign(y)*v.spread*.252:0;
      }
      bay.visible=!inspect||!v.explode;
      trackDoors(doors,p.gear);
      jack.move();
    }
  }};
}
