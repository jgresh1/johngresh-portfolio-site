import {PI,vec,inletPoint,sides,circular,cos,sin,nacelle,group,curveBay,podGroup} from './shape.js';
import {plaque} from '../lab/metal.js';

// Aircraft accessories are on the inlet side of the engine flange. The
// cylinders point aft into a common curved gearbox. Keep the same pad
// definitions for the hydraulic, electrical and temperature-control runs.
const gen=.127;
const phi=d=>d>0?-.102:-.297;
const pad=(s,x,r,t)=>[x,-s*r*cos(t),r*sin(t)];
export const adsPoint=(s,...p)=>nacelle(s,...pad(s,...p));
export const busPad=s=>adsPoint(s,2.744,.854,gen);
export const pumpPad=(s,d,inlet=false)=>adsPoint(s,inlet?3.086:2.943,.848,phi(d));

export function driveUnit(b,parent,s){
  const frame=podGroup(parent,s,'Aircraft accessory drive');
  const body=group(frame,'Accessory gearbox and heat sink'),cover=group(body,'Generator jacket');
  const p=(x,r,t)=>pad(s,x,r,t),unit=t=>p(0,1,t);
  const arc=(x,L,r,h,mat,lo=-.621,hi=.485)=>{
    const a=s>0?PI-hi:lo;
    b.rim(body,mat,x,r,h,L,34,a,hi-lo);
    for(const t of [lo,hi])b.grid(body,mat,1,1,(u,v)=>p(x+u*L,r-h*v,t));
  };
  arc(3.172,.119,.824,.128,'forged');
  for(const X of [3.168,3.278]){
    arc(X,.018,.839,.151,'mag');
    arc(X+.006,.004,.841,.021,'steel');
    for(let j=0;j<12;j++)b.bolt(body,p(X+.009,.841,-.584+.094*j),unit(-.584+.094*j),.0073);
  }
  for(const [j,t] of [.386,gen,-.102,-.297,-.497].entries()){
    const r=.759,Q=(x,h=0,v=0)=>[x,-s*((r+h)*cos(t)-v*sin(t)),(r+h)*sin(t)+v*cos(t)];
    if(j!==1){
      // Nitrogen-pressurized all-attitude tank above the two pump
      // outlets. The small lower cylinder is the fuel circulating pump.
      const tank=!j,X=tank?2.713:2.871,R=tank?.074:j===4?.059:.063;
      const barrel=(m,start,end,h=R,H=h,n=24)=>b.rod(body,m,Q(start),Q(end),h,H,n);
      barrel(tank?'jacket':'cast',X,3.128);
      if(tank)b.bead(body,'titanium',Q(X),R,[.505,1,1]);
      else{
        barrel('forged',X-.025,X,R*.592,R*.951);
        barrel('mag',X-.035,X-.025,R*.563,R*.69);
        barrel('brass',X-.045,X-.033,.018,.018,6);
        for(let i=0;i<5;i++)barrel('titanium',X+.095+i*.017,X+.101+i*.017,R+.004);
      }
      for(const dx of [X+.028,3.102]){
        barrel('dark',dx-.006,dx+.018,R+.003);
        barrel('steel',dx,dx+.011,R+.005);
      }
      if(j===2||j===3){
        for(const x of [2.943,3.086]){
          b.rod(body,'forged',Q(x,.039),Q(x,.074),.03,.029);
          b.rod(body,'brass',Q(x,.073),Q(x,.089),.025,.025,6);
        }
      }
    }
    // Flange, reduction pad, perimeter hardware and cross tie.
    b.rod(body,'iron',Q(3.119),Q(3.177),.061,.064,24);
    b.rod(body,'nickel',Q(3.151),Q(3.162),.072,.072,28);
    b.rod(body,'mag',Q(3.284),Q(3.304),.069,.061,24);
    b.rod(body,'steel',Q(3.302),Q(3.311),.051,.05,20);
    b.rod(body,'nickel',Q(3.309),Q(3.321),.032,.031,6);
    if(b.micro)circular(8,a=>b.bolt(body,Q(3.303,.056*cos(a),.056*sin(a)),[1,0,0],.0053));
    b.rod(body,'mag',Q(3.203,.064),Q(3.256,.064),.009);
  }
  b.m.adsPlate??=plaque('ACCESSORY DRIVE','SR-71   /   ADS','OIL  •  DRY SUMP');
  b.plate(body,b.m.adsPlate,p(3.233,.828,-.185),.085,.039,unit(-.185),[0,s*sin(-.185),cos(-.185)]);
  // Rigid generator, variable input and the constant-speed drive.
  const m=(x,r=0,t=gen)=>p(x,.759+r,t);
  for(const [key,X,Y,r]of [['cast',3.018,3.14,.081],['steel',3.107,3.126,.084],['nickel',3.006,3.023,.083],['mag',2.988,3.007,.074],
    ['forged',2.683,2.746,.079],['mag',2.674,2.687,.082],['steel',2.664,2.676,.061],['nickel',2.655,2.666,.046]]){
    b.rod(body,key,m(X),m(Y),r,r,32);
  }
  for(let j=0;j<6;j++){
    const x=3.034+j*.011;
    b.rod(body,'mag',m(x),m(x+.005),.084,.084,26);
  }
  b.rod(body,'steel',m(2.744,.053),m(2.744,.084),.035,.036,18);
  b.rod(body,'brass',m(2.744,.081),m(2.744,.096),.031,.031,6);
  const [,cy,cz]=m(2.866);
  const A=(x,r,a)=>[x,cy+r*cos(a),cz+r*sin(a)],a0=s>0?PI:0;
  for(const [k,h]of [body,cover].entries()){
    const a=a0-PI*.45+(k?0:PI*.9),span=k?PI*.9:PI*1.1;
    for(const [X,W,r,key]of [[2.743,.245,.078,'forged'],[2.75,.015,.082,'nickel'],[2.945,.017,.082,'steel']]){
      b.grid(h,key,1,26,(u,v)=>A(X+u*W,r,a+span*v));
    }
    for(let j=0;j<12;j++){
      const t=a+(j+.5)*span/12;
      b.rod(h,'steel',A(2.761,.078,t),A(2.944,.078,t),.0037);
    }
  }
  // Stator end turns, rotor laminations and a cut edge around the windings.
  for(let j=0;j<12;j++){
    const a=a0+PI*.498+j*PI/12;
    b.wire(body,'copper',[A(2.762,.046,a),A(2.744,.058,a),A(2.76,.068,a),A(2.958,.068,a),A(2.98,.058,a),A(2.968,.047,a),A(2.762,.046,a)],.0065,8);
    b.rod(body,'steel',A(2.779,.058,a),A(2.95,.058,a),.008);
  }
  b.rod(body,'machined',m(2.744),m(2.992),.018);
  const mid=vec(...inletPoint(s,...m(2.866))),dir=vec(...inletPoint(s,...m(2.952))).sub(mid).normalize();
  const hub=group(frame,'Constant-speed coupling',...mid.toArray());
  hub.quaternion.setFromUnitVectors(vec(1,0,0),dir);
  const rotor=group(hub,'AC generator armature'),slot=group(rotor,'Rotor poles');
  b.rod(rotor,'iron',[-.085,0,0],[.085,0,0],.036,.036,32);
  for(let j=0;j<13;j++)b.rim(rotor,'steel',-.081+j*.012,.038,.003,.005,32);
  circular(8,(a,k)=>{
    const q=x=>[x,.037*cos(a),.037*sin(a)];
    b.rod(slot,k%2?'copper':'brass',q(-.078),q(.078),.0027,.0027,10);
  });

  const P=(x,r,t)=>p(x,r,t);
  // Dry-sump return, supply and fuel heat exchanger. Install the pressure
  // connection to the oil reservoir at the forward domed end.
  b.rod(body,'iron',P(2.699,.754,-.209),P(2.809,.754,-.209),.068,.068,24);
  for(let j=0;j<7;j++){
    const x=2.704+j*.015;
    b.rod(body,'bronze',P(x,.754,-.209),P(x+.005,.754,-.209),.071,.071,20);
  }
  const pipe=(points,mat,r=.009)=>b.loom(body,mat,points,r,2,'nickel');
  pipe([P(2.68,.759,.386),P(2.641,.759,.386),P(2.635,.762,.061),P(2.64,.761,-.187),P(2.703,.754,-.209)],'steel',.011);
  pipe([P(2.807,.754,-.209),P(2.83,.782,-.209),P(2.85,.852,-.209),P(3.049,.856,-.208),P(3.196,.85,-.218),P(3.224,.813,-.224)],'nickel');
  pipe([P(2.837,.759,-.497),P(2.736,.765,-.494),P(2.742,.761,-.345),P(2.75,.754,-.273)],'brass',.011);
  pipe([P(3.043,.832,gen),P(3.044,.86,gen),P(3.042,.856,.27),P(3.019,.829,.38)],'woven',.01);
  // Engine reduction pad and stationary flanges at both ends of the
  // flexible shaft. Leave a narrow window into the splined coupling.
  const t=-.203,V=x=>p(x,.766,t);
  b.rod(body,'forged',V(3.303),V(3.387),.058,.05,24);
  b.rod(body,'forged',V(3.841),V(4.032),.063,.071,24);
  b.rod(body,'mag',p(3.934,.603,t),V(3.934),.079,.083,24);
  b.rod(body,'machined',p(3.934,.811,t),p(3.934,.853,t),.054,.045,26);
  b.rod(body,'steel',p(3.934,.853,t),p(3.934,.864,t),.022,.02,6);
  for(const x of [3.375,3.838,3.996]){
    b.rod(body,'mag',V(x-.009),V(x+.016),.067,.068,30);
    if(b.micro)circular(10,a=>b.bolt(body,[x+.016,V(x)[1]+.057*cos(a),V(x)[2]+.057*sin(a)],[1,0,0],.0053));
  }
  curveBay(b,body,s);
  const shaft=group(frame,'Flexible input shaft',...V(3.614));
  b.rod(shaft,'machined',[-.23,0,0],[.23,0,0],.023,.023,22);
  for(const d of sides){
    b.rod(shaft,'iron',[d*.154,0,0],[d*.218,0,0],.035,.038,16);
    for(let j=0;j<4;j++)b.rim(shaft,'steel',d*(.158+.014*j)-.003,.039,.007,.006,22);
    b.rod(shaft,'brass',[d*.137,0,0],[d*.141,0,0],.026,.026,20);
    b.box(shaft,'dark',[0,.023*d,0],[.266,.001,.003]);
  }
  return {frame,cover,shaft,rotor,update(e,open){
    cover.visible=!open;
    shaft.rotation.x=e.lube.drive;
    rotor.rotation.x=e.lube.generator;slot.visible=e.lube.regulated<.059;
  }};
}
