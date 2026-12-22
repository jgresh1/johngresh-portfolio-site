import {T,group,vec,PI,sin,cos,sides,sample,circular,nacelle,bodyZ,blend} from './shape.js';
import {elevonInput,rudderInput,zone} from './pose.js';
import {pilotsControls} from './cockpit.js';
import {card} from './payload.js';

// SR-71A flight controls, mechanical schematic fitted to the airframe.
// Cable paths and linkage sizes are a reconstruction. Each side of the
// mixer commands a pair of elevons, with a separate loop for each rudder.
const up=[0,0,1],along=vec(1,0,0),add=(a,d)=>a.map((x,i)=>x+d[i]);
const pull=(p,s)=>s<0?p.air.pitch:p.air.roll;
function joint(b,g,pos,r){
  const [x,y,z]=pos;
  b.rod(g,'brass',[x,y,z-.013],[x,y,z+.013],r*1.12,r*1.12,18);
  b.rod(g,'machined',[x,y,z-.015],[x,y,z+.017],r*.74,r*.74,12);
  b.bolt(g,[x,y,z+.016],up,r*.65,'steel');
}
// Pins rotate about a fixed pivot. The ball ends of every connecting
// rod follow those pins in the same coordinate space as the parent.
function eye(b,g,at,r=.009){
  joint(b,g,at,r);
  const u=vec(...at),v=vec();
  return ()=>v.copy(u).applyQuaternion(g.quaternion).add(g.position);
}
function rod(b,g,moves,a,c,r=.0068,tube=false){
  const h=group(g,'Adjustable link'),d=vec();
  b.lathe(h,'machined',[[0,r*.67],[.13,r*.67],[.15,r],[.84,r],[.86,r*.68],[1,r*.68]],12);
  for(const k of [.143,.822])b.rod(h,'steel',[k,0,0],[k+.037,0,0],r*1.34,r*1.34,6);
  if(tube){
    b.lathe(h,'titanium',[[.243,r],[.252,r*1.91],[.579,r*1.91],[.592,r]],19);
    b.rod(h,'brass',[.564,0,0],[.59,0,0],r*2,r*2,16);
    const spring=sample(b.lite?50:112,v=>[.6+.197*v,cos(v*PI*18)*r*1.38,sin(v*PI*18)*r*1.38]);
    b.wire(h,'steel',spring,r*.267,6,spring.length);
  }
  moves.push(()=>{
    h.position.copy(a());d.copy(c()).sub(h.position);
    h.scale.x=d.length();
    h.quaternion.setFromUnitVectors(along,d.normalize());
  });
  return h;
}
function pulley(b,g,moves,origin,r,turn,mark,cap=false){
  const h=group(g,'Cable quadrant',...origin),k=group(h,'Grooved drum');
  k.rotation.y=-PI/2;
  const base=z=>add(origin,[0,0,z]);
  b.rod(g,'steel',base(-.039),base(.028),r*.168,r*.168,14);
  b.rod(g,'titanium',base(-.035),base(-.018),r*.481,r*.481,18);
  b.bolt(g,base(.031),up,.009,'steel');
  b.lathe(k,'machined',[[-.013,.777*r],[-.013,r+.004],[-.007,r+.004],[-.003,r-.003],[.003,r-.003],[.007,r+.004],[.013,r+.004],[.013,r*.777],[-.013,r*.777]],40);
  b.rim(k,'brass',-.019,.312*r,.169*r,.038,20);
  circular(6,(t,i)=>{
    const p=a=>[r*a*cos(t),r*a*sin(t),0];
    b.join(h,'forged',p(.251),p(.842),.132*r,.016);
    if(!i||b.micro)b.bolt(h,[...p(.715).slice(0,2),.009],up,.0034);
  });
  b.box(h,mark,[r*.843,0,.014],[r*.244,.011,.003]);
  if(cap){
    for(const s of sides){
      const y=r*.527*s;
      b.rod(h,'brass',[0,y,.009],[0,y,.023],.008,.008,10);
      b.rod(h,'steel',[0,y,.021],[.039,y,.021],.0047);
      b.rod(h,'nickel',[.024,y,.021],[.034,y,.021],.007,.007,6);
    }
  }
  moves.push(p=>{h.rotation.z=turn(p)});
  return h;
}
function cable(b,g,path,r=.0036){
  for(let i=1;i<path.length;i++){
    g.userData.runs.push(...path[i-1],...path[i]);
    b.rod(g,'steel',path[i-1],path[i],r,r,7);
    if(i>1&&b.micro)b.rod(g,'steel',add(path[i-1],[0,0,-r]),add(path[i-1],[0,0,r]),r,r,8);
  }
}
function swage(b,g,moves,a,c,turn,mark){
  const x=vec(...a),u=vec(...c).sub(x).normalize();
  const h=group(g,'Safety-wired turnbuckle');
  h.quaternion.setFromUnitVectors(along,u);
  for(const s of sides){
    b.rod(h,'machined',[s*.027,0,0],[s*.081,0,0],.0055,.0055,12);
    b.rod(h,'steel',[s*.042,0,0],[s*.056,0,0],.008,.008,6);
    b.rod(h,mark,[s*.057,0,0],[s*.065,0,0],.0057);
    if(b.micro)for(let j=0;j<6;j++)b.torus(h,'nickel',s*(.032+.00157*j),.0056,.00056,10);
  }
  b.rod(h,'brass',[-.035,0,0],[.035,0,0],.0081,.0081,10);
  if(b.micro){
    for(const s of sides)b.wire(h,'nickel',[[-.071,0,s*.005],[-.047,s*.007,.0045*s],[-.014,s*.008,.002*s],[.014,s*.008,-s*.003],[.047,.006*s,-s*.006],[.073,0,-s*.005]],.00072,5);
  }
  moves.push(p=>h.position.copy(x).addScaledVector(u,.498+turn(p)));
}
// Smoothly guide each cable through the narrow dry space above the
// integral tanks. Straight spans pass through replaceable fairleads.
function run(b,g,moves,s,r,yaw,start,end,turn,mark){
  const [x,y,z]=start;
  const y0=yaw?.817:.581;
  const guide=(x,y)=>[x,s*y,bodyZ(x,y)-.067];
  const pathY=(a,d)=>s*(a+r*d),brackets=new Map();
  for(const d of sides){
    const q=y0+r*d,side=(x,y,z)=>[x,pathY(y,d),z];
    const path=[[x,y+s*d*r,z],side(6.146,Math.abs(y),z),side(6.354,Math.abs(y)+.017,z),
      side(7.748,y0-.026,yaw?-.126:-.086),side(7.983,y0,-.023),side(8.24,y0,.082),
      side(9.867,y0,.313),side(10.486,y0,yaw?.351:.467),guide(10.967,q)];
    const stations=[11.446,12.807,14.841,18.187,20.812,21.942,22.464,23.03];
    if(!yaw)stations.push(23.361,24.746,25.74,26.84,27.564,28.41,28.773);
    for(const X of stations)path.push(guide(X,q));
    if(yaw){
      path.push(guide(23.247,q),[23.284-d*.014,q*s,.516],[23.32-d*.014,(q+.22)*s,.327],
        [23.332-d*.019,s*1.562,.158],[23.332-d*.019,s*1.908,.128],
        [23.332-d*.026,s*2.946,.128],[23.478-d*r,s*(3.085+r*d),.147],
        [23.635,pathY(3.154,d),.167],[24.86,pathY(3.154,d),.242]);
    }else{
      path.push(side(29.128,y0,.702),side(29.278,y0,.619),
        [29.453+d*r,s*(y0-.071+r*d),.566],[29.564+d*r,s*.419,.566]);
    }
    path.push(yaw?add(end,[0,d*r*s,0]):add(end,[d*r,0,0]));
    cable(b,g,path);
    const at=path.findIndex(t=>t[0]===12.807);
    swage(b,g,moves,path[at],path[at+1],p=>-s*d*r*turn(p),mark);
    for(const j of new Set([2,3,4,5,6,7,8,10,11,12,13,15,16,...Array.from({length:path.length-18},(_,i)=>17+i)])){
      const pt=path[j],top=add(pt,[0,0,.021]);
      b.rod(g,'forged',pt,top,.0094,.0094,12);
      b.rod(g,'bronze',pt,add(pt,[0,0,-.013]),.01,.008,12);
      b.bolt(g,top,up,.0053);
      const tip=add(pt,[0,0,.016]);
      if(d<0)brackets.set(j,tip);
      else{
        const h=brackets.get(j);
        b.join(g,'titanium',h,tip,.02,.006);
        const w=blend(h,tip,.5);
        b.rod(g,'steel',add(w,[0,0,-.004]),add(w,[0,0,.005]),.008);
        b.bolt(g,add(w,[0,0,.005]),up,.0048);
      }
    }
  }
  // Wrap both cables around the drums without crossing their bearings.
  for(const [pos,direction]of [[start,-1],[end,1]]){
    const [X,Y,Z]=pos;
    b.wire(g,'steel',sample(20,t=>direction===1&&!yaw?
      [X+r*cos(t*PI),Y-s*r*sin(t*PI),Z]:
      [X+direction*r*sin(t*PI),Y+r*cos(t*PI),Z]),.0036,7,29);
  }
}


// Regulator drums and two feedback quadrants share an input lever. A
// narrow bronze link at the bottom of the differential represents trim.
function bell(b,g,moves,pos,length,turn,d=1){
  const q=group(g,'Bellcrank',...pos);
  const p=[0,length,0],a=[length*d,0,0];
  b.join(q,'forged',p,[0,0,0],.022,.016);
  b.join(q,'forged',[0,0,0],a,.021,.017);
  b.rod(g,'steel',add(pos,[0,0,-.026]),add(pos,[0,0,.016]),.012);
  b.bolt(g,add(pos,[0,0,.017]),up,.01);
  moves.push(p=>q.rotation.z=turn(p));
  return {q,input:eye(b,q,p),output:eye(b,q,a)};
}
function rack(b,g,x,y,z,w,d){
  b.cover(g,'mag',[x,y,z],[w,d,.015],.006);
  for(const s of sides){
    b.box(g,'titanium',[x,y+s*(d*.5-.008),z-.01],[w-.006,.015,.027]);
    for(const t of sides)b.bolt(g,[x+t*(w*.5-.014),y+s*(d*.5-.012),z+.008],up,.0053);
  }
}
function mixer(b,g,moves,s,mark){
  const input=p=>pull(p,s)*.653;
  const start=[6.052,s*.145,-.279],end=[29.574,s*.156,.566];
  const reg=pulley(b,g,moves,start,.058,input,mark,true);
  const quad=pulley(b,g,moves,end,.058,input,mark,true);
  run(b,g,moves,s,.058,false,start,end,input,mark);
  // Stick base transmission and mechanical advantage at each pickup.
  const pick=bell(b,g,moves,[5.814,s*.035,-.273],s*.047,p=>s*.474*pull(p,s),1);
  b.rod(g,'machined',[5.814,s*.035,-.297],[5.814,s*.035,-.194],.016);
  rod(b,g,moves,pick.input,eye(b,reg,[0,-s*.048,.026]),.0064);
  const mixer=bell(b,g,moves,[29.386,s*.09,.476],s*.057,p=>.437*pull(p,s));
  b.rod(quad,'steel',[0,0,-.089],[0,0,-.012],.0114);
  b.join(quad,'forged',[0,0,-.09],[0,-s*.058,-.09],.022,.013);
  rod(b,g,moves,eye(b,quad,[0,-s*.058,-.09]),mixer.input);
  const shaft=[29.685,s*.295,.493];
  const out=bell(b,g,moves,shaft,s*.087,p=>.461*elevonInput(p,s),-1);
  b.rod(g,'machined',add(shaft,[0,0,-.076]),add(shaft,[0,0,-.023]),.015);
  b.rod(g,'machined',[29.385,s*.09,.418],[29.385,s*.09,.45],.019);
  // Two full-length rails support the quadrants above the differential.
  for(const i of [0,1]){
    const x=29.512+i*.126;
    for(const j of [.079,.238]){
      b.rod(g,'forged',[x,s*j,.421],[x,s*j,.528],.012);
      b.bolt(g,[x,s*j,.531],up,.008);
    }
  }
  rack(b,g,29.574,s*.158,.528,.165,.19);
  card(b,g,'mixer'+s,[s<0?'PITCH':'ROLL','CABLE QUADRANT','SR-71A'],[29.458,s*.158,.492],.108,.043,[-1,0,0]);
  b.box(g,'steel',[29.465,s*.158,.492],[.013,.115,.049]);
  b.rod(g,'steel',[29.466,s*.158,.492],[29.504,s*.158,.507],.007);
  return {inlet:mixer.output,spider:out.input,command:out.output};
}
function yawLoop(b,g,moves,s){
  const start=[5.537,s*.316,-.328],end=[25.714,s*3.154,.189];
  const yaw=p=>p.air.yaw*.613;
  const front=pulley(b,g,moves,start,.051,yaw,'yellow',true);
  const rear=pulley(b,g,moves,end,.051,yaw,'yellow',true);
  rack(b,g,end[0],end[1],.153,.166,.164);
  run(b,g,moves,s,.051,true,start,end,yaw,'yellow');
  const [x,,z]=zone.pedals;
  const horn=group(g,'Rudder pedal horn',x,s*.131,z);
  const bottom=[.008,0,-.134];
  b.join(horn,'forged',[0,0,0],bottom,.023,.016,[0,1,0]);
  moves.push(p=>horn.rotation.y=-s*.287*p.air.yaw);
  b.rod(front,'machined',[0,0,0],[0,0,.087],.01);
  b.join(front,'steel',[0,0,.085],[0,-s*.076,.085],.018,.013);
  rod(b,g,moves,eye(b,horn,bottom),eye(b,front,[0,-s*.076,.085]),.0084);
  const point=t=>nacelle(s,7.61,-s*.922*cos(t),.922*sin(t));
  const a=point(-.093),q=bell(b,g,moves,a,s*.049,p=>.556*p.air.yaw);
  rod(b,g,moves,eye(b,rear,[0,s*.043,.026]),q.input);
  const pt=nacelle(s,7.61+s*.049,-s*.082,.972);
  const arc=sample(28,t=>nacelle(s,7.61+s*.049,-s*.922*cos(-.093+t*1.622),.922*sin(-.093+t*1.622)));
  const bow=group(g,'Rudder input torque tube');
  b.wire(bow,'machined',arc,.0104,11,44);
  for(const u of [2,9,15,24]){
    const w=arc[u];b.rod(g,'forged',add(w,[-.044,0,0]),add(w,[.044,0,0]),.017);
    b.bolt(g,add(w,[.045,0,0]),[1,0,0],.013);
  }
  const servo=group(g,'Yaw servo',...pt);
  const arcTip=vec(...arc[0]),arcPin=vec();
  b.rod(bow,'brass',add(arc[0],[-.018,0,0]),add(arc[0],[.016,0,0]),.016);
  b.rod(bow,'steel',arc.at(-1),pt,.017);
  b.rod(bow,'brass',add(pt,[-.039,0,0]),add(pt,[.032,0,0]),.026);
  b.rod(servo,'steel',[-.169,0,0],[.29,0,0],.039,.039,16);
  for(const k of [-.15,-.076,.174,.245]){
    b.rod(servo,'nickel',[k,0,0],[k+.023,0,0],.044,.044,16);
    b.bolt(servo,[k+.011,0,.041],up,.007);
  }
  const assy=group(g,'Fin crank',...nacelle(s,8.974,0,.94));
  const axis=vec(0,-s*.259,.966).normalize();
  b.join(assy,'steel',[0,0,0],[0,-s*.081,.045],.048,.037);
  const yoke=eye(b,assy,[0,-s*.081,.045],.013);
  const aft=vec(...add(pt,[.21,0,0]));
  moves.push(p=>{
    assy.quaternion.setFromAxisAngle(axis,.33*rudderInput(p));
    bow.position.x=.022*rudderInput(p);
  });
  rod(b,g,moves,q.output,()=>arcPin.copy(arcTip).add(bow.position),.008);
  rod(b,g,moves,()=>aft,yoke,.016);
}
function transmission(b,g,moves,{s,links},command){
  const lever=(pt,t=.054)=>bell(b,g,moves,pt,s*t,p=>s*elevonInput(p,s)*.417);
  const target=lever([29.355,s*.606,.462],.071);
  rod(b,g,moves,command,target.output);
  let prev=target.input;
  // Turn inboard of the sloping spar and at hinge height, inside the
  // tapered inboard shoulder throughout the bellcrank's full throw.
  const path=[[29.153,s*.938,.236],[28.54,s*1.064,.227]];
  for(const coord of path){
    const guide=lever(coord);
    rod(b,g,moves,prev,guide.input);
    prev=guide.output;
    rack(b,g,coord[0],coord[1],coord[2]-.032,.109,.118);
  }
  const slave=(i)=>{
    const [x,y,z]=links[i],r=i>1?.031:.046;
    const pivot=lever([x,y-s*r,z],r);
    b.cover(g,'cast',[x,y,z-.022],[.083,r*2.94,.035],.008);
    b.rod(g,'brass',[x-.023,y+s*r*.42,z],[x+.036,y+s*r*.42,z],.01);
    b.rod(g,'steel',[x+.026,y+s*r*.42,z],[x+.343,y+s*r*.42,z],.007);
    rod(b,g,moves,prev,pivot.output,.008,i===1);
    prev=pivot.input;
  };
  slave(0);slave(1);
  // A curved transfer shaft follows the outside of the hot exhaust bay.
  const station=9.04,bend=t=>nacelle(s,station,-s*.922*cos(t),.922*sin(t));
  const k1=lever([27.442,s*3.062,.187]);
  rod(b,g,moves,prev,k1.output,.012,true);
  const tube=group(g,'Outboard relay');
  const path2=sample(43,v=>bend(-.22+(PI+.549)*v));
  b.wire(tube,'titanium',path2,.014,12,59);
  for(const j of [0,4,9,16,24,34,40,43]){
    const p=path2[j];
    b.rod(g,'forged',add(p,[-.051,0,0]),add(p,[.051,0,0]),.031,.031,16);
    for(const d of sides)b.rod(g,'brass',add(p,[d*.048,0,0]),add(p,[d*.055,0,0]),.022,.022,14);
  }
  moves.push(p=>tube.position.x=.029*elevonInput(p,s));
  const end=n=>{
    const rest=vec(...path2.at(n)),pos=vec();
    return ()=>pos.copy(rest).add(tube.position);
  };
  const k2=lever([27.509,s*5.324,.093],.031);
  rod(b,g,moves,k1.input,end(0),.011);
  rod(b,g,moves,end(-1),k2.output,.011);
  prev=k2.input;
  slave(2);slave(3);slave(4);
}
export function linkages(b,frame,groups){
  const g=group(frame,'Flight control runs'),moves=[],tray=group(g,'Pilot controls');
  g.userData.runs=[];
  const sticks=pilotsControls(b,tray);
  // Close the column pedestal with a bolted access cover over the two shafts.
  for(const s of sides){
    const y=s*.099;
    b.cover(g,'cast',[5.814,y,-.072],[.182,.013,.231],.006);
    b.box(g,'mag',[5.814,y+s*.008,-.057],[.141,.008,.162]);
    b.box(g,'blackPaint',[5.814,y+s*.014,-.03],[.114,.006,.063]);
    card(b,g,'pitchRoll',['CONTROL COLUMN','PITCH   ·   ROLL','PILOT'],[5.814,y+s*.0175,-.03],.109,.058,[0,s,0]);
    for(const t of sides)for(const k of [-.161,-.076,.014])
      b.bolt(g,[5.814+t*.078,y+s*.009,k],[0,s,0],.0051);
    for(let j=0;j<4;j++)b.box(g,'rubber',[5.814,y+s*.013,-.082-j*.012],[.085,.004,.006]);
    b.rod(g,'brass',[5.814,s*.035,-.245],[5.814,s*.035,-.199],.022,.026,19);
    b.join(g,'titanium',[5.195,s*.295,-.198],[5.51,s*.294,-.37],.029,.025);
    b.join(g,'titanium',[5.592,s*.271,-.372],[5.84,s*.218,-.318],.029,.025);
  }
  rack(b,g,29.55,0,.412,.516,.775);
  rack(b,g,5.539,0,-.367,.164,.793);
  rack(b,g,5.962,0,-.316,.424,.508);
  const both=sides.map(s=>mixer(b,g,moves,s,s<0?'fire':'yellow'));
  const core=group(g,'Pitch trim screw',29.511,0,.453);
  b.rod(g,'cast',[29.316,0,.45],[29.489,0,.45],.029,.029,17);
  b.rod(core,'brass',[-.06,0,0],[.083,0,0],.012);
  b.join(core,'forged',[.058,-.116,0],[.058,.116,0],.022,.017);
  moves.push(p=>core.position.x=29.511+p.trim*.017);
  for(const [i,a]of groups.entries()){
    const {s}=a,k=both[i];
    const end=eye(b,core,[.058,s*.101,0]);
    rod(b,g,moves,end,k.spider);
    rod(b,g,moves,k.inlet,end);
    transmission(b,g,moves,a,k.command);
    yawLoop(b,g,moves,s);
  }
  // One fine centreline keeps sub-pixel strands continuous at a distance.
  // At close range the metal cable occludes this line completely.
  const strands=new T.BufferGeometry();
  strands.setAttribute('position',new T.Float32BufferAttribute(g.userData.runs,3));
  delete g.userData.runs;
  const trace=new T.LineSegments(strands,new T.LineBasicMaterial({color:0x4e5154,opacity:.51,transparent:true,depthWrite:false}));
  g.add(trace);
  return {g,sticks,update(p,v){
    trace.visible=v.route==='linkage'&&v.isolate;
    g.visible=!v.route||v.route==='linkage';
    if(!g.visible)return;
    tray.visible=v.route==='linkage'&&(v.isolate||!v.axis);
    if(tray.visible)sticks.update(p);
    for(const move of moves)move(p);
  }};
}

