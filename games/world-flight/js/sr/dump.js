import {vec,group,PI,cos,sin,mix,blend,step,sides,breadth,bodyZ,chZ,rings} from './shape.js';
import {flushHead} from './retainers.js';

// The manual places the discharge mast at the end of the tail cone,
// downstream of a valve on each manifold. The bends, valve hardware
// and flush insert are fitted reconstructions, in metres.
export const takeOff=27.9109;
const z0=.582,tip=32.74,bore=32.327;
function ferrule(b,g,s){
  const profile=(m,nodes,inside=false)=>{
    const geo=rings(nodes,b.flight?15:b.lite?26:56,s*-.5*PI,PI).translate(0,0,z0);
    if(inside){
      // Fraction of the hemisphere subtended by the mouth down the
      // curved bore. Fade room reflections as well as the base colour.
      const pos=geo.attributes.position;
      geo.userData.coverage=Uint8Array.from({length:pos.count},(_,i)=>{
        const d=Math.max(0,tip+.002-pos.getX(i))/.035;
        return Math.round(255/(1+.91*d*d)**1.31);
      });
    }
    b.add(g,m,geo);
  };
  // Split the insert on the same meridian as the two halves of the cone.
  profile('joint',[[32.708,.0417],[32.74,.0455],[32.7404,.0436],[32.737,.0427]]);
  profile('lockRing',[[32.602,.036],[32.61,.0405],[32.731,.0405],[32.738,.0429],
    [32.7414,.043],[32.7426,.0417],[32.7426,.0387],[32.741,.0379]]);
  profile('interleaf',[[32.7416,.0415],[32.7426,.0406],[32.7437,.0396],[32.7437,.0375],
    [32.7424,.0362],[32.737,.0352],[32.729,.035]],true);
  profile('plenum',[[32.729,.035],[32.721,.0345],[32.717,.0345],[32.715,.0354],[32.687,.0354],[32.676,.0348]],true);
  profile('thermalSeal',[[32.676,.0348],[32.644,.0348],[32.64,.0332],[32.57,.033],[32.447,.0321],[bore,.031],[bore,0]],true);
  if(!b.flight){
    profile('fastCap',[[32.712,.0354],[32.711,.035],[32.705,.035],[32.704,.0354]],true);
    // A narrow rolled edge picks up the key light across the crown.
    profile('titanium',[[32.7437,.0382],[32.7439,.0378],[32.7437,.0374]]);
  }
}
export function dischargeFace(b,g,s){
  const count=b.flight?16:b.lite?24:35;
  const face=(u,t)=>{const y=.119*sin(PI*.5*u);return [tip,s*y,bodyZ(tip,y,t)]};
  const ring=(u,t)=>[tip,s*.0455*sin(PI*.5*u),z0+t*.0455*cos(PI*.5*u)];
  for(const t of sides){
    b.grid(g,'shutter',count,3,(u,v)=>blend(face(u,t),ring(u,t),v));
    if(!b.flight){
      // The splice follows the rapidly changing contour at the extreme
      // aft end. No cylindrical wrap floating above the tapered skins.
      const at=(x,f,e=0)=>[x,f*s*breadth(x),bodyZ(x,f*breadth(x),t)+e*t];
      const band=(m,x,X,h)=>b.grid(g,m,count,2,(u,v)=>at(mix(x,X,v),u,h*(1-.75*u**9)));
      band('joint',32.466,32.4692,.0012);
      band('plateLip',32.4693,32.4701,.0014);
      band('joint',32.6764,32.6786,.0014);
      for(let i=0;i<6;i++){
        const f=(i+.5)/6,q=at(32.486,f,.00033);
        const n=vec(...at(32.485,f)).sub(vec(...at(32.487,f)))
          .cross(vec(...at(32.486,f-.006)).sub(vec(...at(32.486,f+.006)))).normalize();
        flushHead(b,g,q,n.multiplyScalar(s*t).toArray(),.00421,i*2.77+t*.43,'plateLip');
      }
    }
  }
  ferrule(b,g,s);
  if(b.flight)return;
  for(const [y,z,k] of [[.0587,.6017,.79],[.057,.5584,1.98],[.091,.5754,.18]]){
    flushHead(b,g,[tip,s*y,z],[1,0,0],.0051,k*s,'fastCap');
  }
}

// Each branch passes below the wing transfer pipe, around No. 5 and
// underneath the 6B sump. No line crosses the moving elevon root.
export const branch=s=>[[takeOff,s*1.174,chZ(takeOff)+.016],[takeOff,s*1.153,.119],
  [27.939,s*1.085,.067],[28.014,s*1.044,.053],[28.105,s*1.044,.053],[28.34,s*1.044,.085],
  [28.51,s*1.034,.121],[28.764,s*1.016,.153],[28.973,s*.991,.157],[29.144,s*.971,.151],
  [29.243,s*.933,.150],[29.323,s*.835,.165],[29.393,s*.671,.15],[29.429,s*.429,.107],
  [29.517,s*.31,.061],[29.636,s*.211,.026],[29.773,s*.104,.032],[29.905,0,.069]];
export const duct=[[29.895,0,.066],[30.097,0,.127],[30.468,0,.202],[30.747,0,.235],
  [30.934,0,.251],[31.052,0,.29],[31.382,0,.413],[31.864,0,.533],[32.237,0,.579],[32.439,0,z0],[32.61,0,z0]];
export const outletRadius=.0347,feedRadius=.022;
function valve(b,g,s){
  const x=28.19,y=s*1.044,z=.053;
  const h=group(g,s<0?'Left discharge valve':'Right discharge valve',x,y,z);
  const p=(a,r=0,k=0)=>[a,r*s,k],axis=[0,s,0];
  // Flanged body, captive studs and twin electrical solenoids.
  b.rod(h,'cast',p(-.072),p(.072),.049,.049,24);
  for(const d of sides){
    b.rod(h,'titanium',p(.061*d),p(.075*d),.055,.055,24);
    b.rod(h,'mag',p(.075*d),p(.092*d),.038,.031,16);
    b.rod(h,'steel',p(.092*d),p(.114*d),.032,.031,6);
    b.rod(h,'nickel',p(.114*d),p(.121*d),.029,.024);
    for(let i=0;i<6;i++){
      const a=PI*(i+.5)/3;
      b.bolt(h,p(.075*d,.046*cos(a),.046*sin(a)),[d,0,0],.0042,'steel');
    }
    const a=.0215*d;
    b.rod(h,'blackPaint',p(a,-.018,.042),p(a,-.018,.112),.019,.019,16);
    for(const k of [.052,.095])b.rod(h,'steel',p(a,-.018,k),p(a,-.018,k+.006),.021,.021,16);
    b.rod(h,'brass',p(a,-.018,.111),p(a,-.018,.121),.011,.011,6);
    const wire=[p(a,-.018,.119),p(a,-.016,.136),p(a-.014,.001,.151+d*.008),p(-.047,.05,.137+d*.008),
      p(-.086,.108,.108+d*.009),p(-.119,.108,.108+d*.009)];
    b.wire(h,'cord',wire,.0048,8);
  }
  b.cover(h,'seal',p(-.142,.108,.108),[.054,.037,.039],.005);
  b.rod(h,'steel',p(-.173,.108,.108),p(-.168,.108,.108),.021,.021,12);
  b.rod(h,'lockRing',p(-.169,.108,.108),p(-.123,.108,.108),.016,.016,12);
  // A small mounting saddle ties the terminal block to the supply tee.
  b.join(h,'lockRing',p(-.147,.108,.096),p(-.147,.036,.026),.024,.009);
  b.rod(h,'steel',p(-.153),p(-.139),.026,.026,16);
  b.rod(h,'forged',p(0,.038),p(0,.068),.041,.034,26);
  b.rod(h,'steel',p(0,.068),p(0,.073),.032,.032,24);
  b.rod(h,'inspection',p(0,.073),p(0,.074),.029,.029,24);
  for(let i=0;i<7;i++){
    const a=PI*i/12;
    b.rod(h,i%3?'nickel':'brass',p(.026*cos(a),.074,.026*sin(a)),p(.026*cos(a),.075,.026*sin(a)),i%3?.001:.002);
  }
  const rotor=group(h,'Valve position',0,s*.074,0);
  b.rod(rotor,'fastCap',p(0),p(0,.009),.009,.009,6);
  b.box(rotor,'yellow',p(.009,.005),[.028,.004,.0058]);
  b.bolt(rotor,p(0,.009),axis,.0046,'steel');
  return rotor;
}
export function discharge(b,assembly,trace){
  const pipe=group(assembly,'Tail discharge'),valves=[],insert=group(pipe,'Outlet insert');
  for(const s of sides){
    const path=branch(s),r=feedRadius;
    const tube=b.wire(pipe,'titanium',path,r,b.lite?12:20);
    for(const u of [.048,.285,.437,.642,.834])b.clamp(pipe,tube,u,r,.038);
    const [X,Y,Z]=path[0];
    b.rod(pipe,'mag',[X,Y,Z],[X,Y-.014*s,Z-.085],.034,.031,16);
    b.rod(pipe,'steel',[X,Y-.012*s,Z-.069],[X,Y-.024*s,Z-.097],.033,.031,6);
    valves.push(valve(b,pipe,s));
    trace.path(path,r*1.215,.39);
    ferrule(b,insert,s);
  }
  const p=b.wire(pipe,'titanium',duct,outletRadius,b.lite?14:24);
  trace.path(duct,outletRadius*1.168,.557);
  // Swaged Y and removable union below the avionics tray.
  for(const s of sides){
    b.rod(pipe,'mag',[29.842,.05*s,.05],[29.916,.002*s,.07],.0288,.032,16);
    b.rod(pipe,'steel',[29.821,.065*s,.044],[29.849,.044*s,.053],.031,.031,12);
  }
  b.rod(pipe,'cast',[29.871,0,.062],[29.967,0,.089],.043,.042,21);
  for(const t of [.067,.213,.321,.503,.65,.847])b.clamp(pipe,p,t,outletRadius,.049);
  for(const x of [32.441,32.589]){
    const sleeve=(m,u,v,r,R,n)=>b.add(pipe,m,rings([[x+u,r],[x+u,R],[x+v,R],[x+v,r]],n).translate(0,0,z0));
    sleeve('lockRing',-.04,.019,.034,.041,32);
    sleeve('steel',-.03,-.016,.039,.044,24);
    sleeve('fastCap',-.01,.01,.039,.043,12);
  }
  let travel=0,prev=0;
  return (p,v)=>{
    // This is a dry flow demonstration. It never drains the simulation
    // tanks, changes the flight mass or arms a hidden cockpit switch.
    const show=v.mode==='cutaway'&&v.route==='fuel',run=show&&v.dumpTest;
    insert.visible=show&&v.isolate||!v.axis&&v.bare;
    const dt=Math.min(.15,Math.max(p.elapsed-prev,0));prev=p.elapsed;
    travel=show?Math.max(0,Math.min(1,travel+(run?1:-1)*dt*1.35)):0;
    for(const r of valves)r.rotation.y=(step(0,1,travel)-1)*PI*.5;
    trace.update(p.elapsed*2.22,step(.3,1,travel));
  };
}
