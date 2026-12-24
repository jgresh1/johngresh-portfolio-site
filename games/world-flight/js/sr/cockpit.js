import {T,group,vec,at,sides,PI,TAU,sin,cos,circular,sample,mix,blend,clamp,step,bodyZ,hoodWidth,hoodPoint,hoodBreak} from './shape.js';
import {trayWear} from './bezel.js';
import {gauges,glassDisplays} from './instruments.js';
import {zone,levers,positions} from './controls.js';
import {block,ink} from './finish.js';
import {glare,brow} from './windscreen.js';
import {grip} from './grip.js';
import {chairs} from './chair.js';
import {flushHead} from './retainers.js';

// A rolled return joins the reinforced pressure wall to the fixed part
// of the canopy. The recess at its crown carries the seal supply lines.
function bulkhead(b,g,x){
  const wall=group(g,'Pressure bulkhead');
  const roof=(v,d=0)=>hoodPoint(x+d,v);
  const edge=(v,k)=>{const [X,y,z]=roof(.955*(v*2-1));return [X,y,mix(-.212,z-.053,k)]};
  const rim=(t,v,h=0)=>{
    const [X,y,z]=roof((t*2-1)*mix(.955,1,v));
    return [X+h,y,z-.053*(1-v)-.003*v];
  };
  b.grid(wall,'inspection',52,1,edge);
  b.grid(wall,'mag',56,4,(u,v)=>rim(u,v));
  b.grid(wall,'blackPaint',56,2,(u,v)=>{
    const [X,y,z]=roof(2*u-1,.031*v);
    return [X,y,z-.0045];
  });
  for(const t of [0,1]){
    const foot=(u,v)=>{
      const [X,y,z]=rim(t,u);
      return [X,y,mix(-.212,z,v)];
    };
    b.grid(wall,'grey',3,1,foot);
  }
  b.wire(wall,'seal',sample(41,u=>rim(u,0)),.009,9,54);
  b.wire(wall,'rimDark',sample(41,u=>rim(u,.735,.002)),.00367,7,58);
  if(b.micro)for(let k=0;k<28;k++){
    const u=(k+.5)/28;
    flushHead(b,wall,rim(u,.471,-.0006),[-1,0,0],.0046,k*2.316,'mag');
  }
  for(const y of [-.294,-.199,.199,.294]){
    const z=hoodPoint(x,y/hoodWidth(x))[2]-.058;
    b.box(wall,'rimDark',[x-.004,y,(z-.1)*.5],[.011,.056,z+.1]);
    b.box(wall,'mag',[x-.017,y,(z-.1)*.5],[.022,.039,z+.1]);
    b.box(wall,'plateLip',[x-.028,y,(z-.1)*.5],[.002,.021,z+.099]);
    if(b.micro)for(let j=0;j<11;j++)flushHead(b,wall,[x-.029,y,mix(-.07,z-.037,j/10)],[-1,0,0],.0051,j*1.24+y);
  }
  if(b.flight)return wall;
  const Z=hoodPoint(x,0)[2]-.112;
  // Service plate and linked pneumatic fittings, clamped to the ribs.
  for(let i=0;i<5;i++){
    const z=Z-.047-.019*i;
    b.box(wall,'surround',[x-.021,0,z],[.01,.185,.013]);
    b.box(wall,'joint',[x-.026,0,z-.002],[.002,.173,.006]);
    b.box(wall,'plateLip',[x-.027,0,z+.002],[.003,.174,.002]);
  }
  b.cover(wall,'blackPaint',[x-.006,0,Z-.112],[.014,.311,.284],.006);
  b.cover(wall,'graphite',[x-.014,0,Z-.109],[.009,.289,.257],.004);
  b.box(wall,'rimDark',[x-.022,0,Z-.009],[.014,.236,.038]);
  for(const s of sides){
    for(const z of [Z+.004,Z-.089,Z-.218]){
      flushHead(b,wall,[x-.018,s*.131,z],[-1,0,0],.0045,z*17+s);
    }
    const joint=(y,z,d=.034)=>[x-d,s*y,z];
    const line=[joint(.038,Z-.009,.029),joint(.052,Z-.009,.048),joint(.116,Z-.01,.048),
      joint(.147,Z-.039,.044),joint(.158,Z-.121,.043),joint(.158,Z-.304,.04),joint(.147,.511,.033)];
    b.wire(wall,s>0?'rimDark':'titanium',line,.0064,9,30);
    b.rod(wall,'keeper',line[0],joint(.038,Z-.009,.046),.0121,.0114,6);
    b.rod(wall,'steel',joint(.058,Z-.009,.048),joint(.072,Z-.009,.048),.0098,.0096,8);
    for(const [y,z,h] of [[.158,Z-.122,.043],[.158,Z-.231,.041],[.147,.511,.033]]){
      b.box(wall,'mag',joint(y,z,h*.5),[h,.024,.017]);
      b.rod(wall,'steel',joint(y,z-.008,h),joint(y,z+.008,h),.0096,.0096,12);
    }
    if(b.micro){
      // Riveted pressed stiffener between the leg of the arch and the rail.
      for(const h of [.605,.72,.835]){
        b.box(wall,'plateLip',joint(.342,h,.005),[.009,.064,.04]);
        b.box(wall,'rimDark',joint(.344,h,.011),[.006,.051,.019]);
      }
      for(let j=0;j<12;j++){
        const z=.409+.05*j;
        flushHead(b,wall,joint(.248,z,.0006),[-1,0,0],.00365,.69*j+s,'lockRing');
      }
    }
  }
  return wall;
}


function pressure(b,g,rear){
  const a=rear?6.738:4.885,c=rear?7.962:6.733;
  const side=s=>group(g,s<0?'Port lining':'Starboard lining');
  const panels=sides.map(side);
  if(!rear){
    // A sealed pedal box separates the footwell from the optical bay.
    const firewall=group(g,'Forward pressure wall',4.975,0,0);
    b.box(firewall,'forged',[0,0,.056],[.033,.806,.542]);
    b.cover(firewall,'mag',[.022,0,.038],[.022,.707,.418],.01);
    for(const s of sides){
      b.box(firewall,'rubber',[.035,s*.372,.043],[.041,.047,.457]);
      b.box(firewall,'steel',[.039,s*.318,.049],[.01,.014,.401]);
      for(let i=0;i<7;i++)b.bolt(firewall,[.044,s*.318,-.128+.058*i],[1,0,0],.0048);
      b.box(firewall,'mag',[.071,s*.144,.115],[.111,.188,.089]);
      b.rod(firewall,'brass',[.111,s*.164,.106],[.158,s*.164,.106],.021,.013,10);
      const pipe=[[.158,s*.164,.106],[.173,s*.164,.106],[.177,s*.169,.139],[.222,s*.183,.209],[.285,s*.258,.22]];
      b.loom(firewall,'sheath',pipe,.012,3);
      b.box(firewall,'black',[.292,s*.258,.231],[.111,.084,.084]);
      b.join(firewall,'steel',[.19,s*.303,-.177],[.281,s*.303,-.091],.021,.023);
    }
    for(const k of [-.083,.063])b.box(firewall,'black',[.043,0,k],[.022,.649,.013]);
  }
  const f=(u,v,s)=>{
    const x=mix(a,c,u),w=hoodWidth(x),y=s*w;
    const top=bodyZ(x,y);
    return [x,s*mix(.402,w-.017,step(.04,.99,v)),mix(-.218,top-.016,v)];
  };
  b.box(g,'mag',[(a+c)/2,0,-.25],[c-a,.868,.047]);
  b.box(g,'grey',[(a+c)*.5,0,-.216],[c-a,.823,.019]);
  for(const [i,s]of sides.entries()){
    const p=panels[i];
    b.grid(p,'grey',27,7,(u,v)=>f(u,v,s));
    b.grid(p,'forged',25,9,(u,v)=>{const [x,y,z]=f(u,v,s);return [x,y+s*.019,z]});
    b.grid(p,'mag',26,1,(u,v)=>{
      const [x,y,z]=f(u,1,s);return [x,y+s*.024*v,z+.009*v];
    });
    if(b.flight&&!b.desk)continue;      // (the light model's cabin does without)
    const start=rear?6.865:5.456,end=rear?7.751:6.72;
    for(const k of [.03,.066,.105]){
      const pts=sample(16,t=>{
        const x=mix(start,end,t),y=hoodWidth(x);
        return [x,(y-.043-k*.149)*s,bodyZ(x,y)-k];
      });
      b.wire(p,k===.066?'steel':'rubber',pts,k===.066?.011:.0077,8,27);
      if(k===.066)for(let j=0;j<pts.length;j+=2){
        const [x,y,z]=pts[j];
        b.box(p,'mag',[x,y+.01*s,z],[.024,.018,.107]);
        b.bolt(p,[x,y-.011*s,z+.036],[0,-s,0],.006);
        b.bolt(p,[x,y-.011*s,z-.039],[0,-s,0],.0052);
      }
    }
    for(const dx of [.077,.241,.523]){
      const x=start+dx,y=hoodWidth(x)-.048,z=bodyZ(x,hoodWidth(x))-.083;
      b.rod(p,'titanium',[x,y*s,z-.019],[x,y*s,.23],.013);
      b.box(p,'black',[x,y*s,z-.083],[.042,.039,.093]);
    }
    // Jack plug and coiled oxygen hose, routed behind the seat rail.
    const x=rear?7.621:6.524;
    const snake=sample(42,u=>[x-.038*sin(u*PI)+.009*sin(PI*7*u),s*(.418-.187*step(.72,1,u)+.005*cos(22*u)),.478-.312*step(.444,1,u)]);
    b.wire(p,'rubber',snake,.017,8,43);
    for(let j=0;j<41;j+=b.lite?3:1)b.rod(p,'cord',snake[j],blend(snake[j],snake[j+1],.348),.0184,.0184,8);
    b.rod(p,'brass',snake[0],[x,s*.438,.481],.027,.028);
    b.rod(p,'mag',snake.at(-1),[x,s*.187,.175],.024,.025);
    b.join(g,'steel',[a+.059,s*.237,-.193],[c-.039,s*.237,-.193],.037,.024);
    for(let j=0;j<9;j++)b.bolt(g,[mix(a+.082,c-.06,j/8),s*.237,-.18],[0,0,1],.006);
    b.box(g,'rubber',[mix(a,c,.248),s*.124,-.201],[.409,.184,.009]);
    for(let j=0;j<18;j++)b.box(g,'cord',[mix(a,c,.248)+.021*(j-8.5),s*.124,-.193],[.007,.174,.006]);
  }
  // The opaque separation between the two hatches is an actual bulkhead.
  const wall=bulkhead(b,g,rear?7.842:6.744);
  return {panels,wall};
}
function desk(b,g,rear){
  const contour=rear?[[0,1.066],[.248,1.012],[.388,.839],[.417,.711],[.417,.295],[.307,.251],[.082,.249],[0,.249]]:
   [[0,.962],[.102,.934],[.162,.876],[.324,.761],[.407,.621],[.428,.538],[.431,.29],[.341,.272],[.259,.269],[.238,.297],[.072,.308],[0,.308]];
  const polygon=new T.Shape();
  contour.forEach(([y,z],i)=>i?polygon.lineTo(y,z):polygon.moveTo(y,z));
  for(const [y,z]of contour.slice(1,-1).reverse())polygon.lineTo(-y,z);
  polygon.closePath();
  const basis=new T.Matrix4().makeBasis(vec(0,1,0),vec(0,0,1),vec(1,0,0));
  const plate=(m,d,x,bev)=>{
    const geo=new T.ExtrudeGeometry(polygon,{depth:d,bevelThickness:bev,bevelSize:bev,bevelSegments:2,bevelEnabled:true});
    b.add(g,m,geo.applyMatrix4(basis).translate(x,0,0));
  };
  plate('grey',.021,-.046,.005);
  plate('dash',.016,-.019,.002);
  trayWear(b,g,contour,rear);
  if(!rear){
    glare(b,g,contour);
    brow(b,g.parent);
  }
  const n=rear?4:5;
  for(const s of sides){
    const top=contour.slice(0,n).map(([y,z])=>[0,s*y,z]);
    const point=(j,t)=>{
      const [x,y,z]=top[j];return [mix(-.068,.057,t),y,z+.009-.009*t];
    };
    b.grid(g,'blackPaint',n-1,1,(u,v,i)=>point(i,v));
    b.wire(g,'rubber',top.map((_,j)=>point(j,1)),.008,8,26);
    if(!b.flight||b.desk){
      for(let j=1;j<n;j++){
        const [x,y,z]=top[j];
        b.rod(g,'black',[-.044,y,z],[.056,y,z],.007);
        b.bolt(g,[.057,y,z],[1,0,0],.0052);
      }
      for(let j=0;j<5;j++){
        if(rear)continue;
        const yy=s*(.045+.06*j),h=.461+.035*j;
        const pos=[-.118,yy,h];
        b.loom(g,['cord','sheath','woven','rubber','cord'][j],[pos,[-.151,yy,h-.017],[-.176,yy,.405],[-.152,yy,.226],[-.128,s*.365,.159]],.014,3,'nickel');
        b.box(g,'forged',[-.107,yy,h],[.055,.067,.079]);
      }
      if(!rear)b.box(g,'mag',[-.125,s*.354,.192],[.129,.095,.124]);
    }
  }
}
import {stickPin,setStick} from './pose.js';
function stick(b,g,input){
  const base=group(g,'Control column',...zone.stick);
  b.box(base,'mag',[0,0,-.168],[.189,.194,.318]);
  b.cover(base,'rubber',[0,0,-.019],[.183,.191,.069],.017);
  const ball=group(base,'Gimbal joint');ball.rotation.y=-PI/2;
  for(let i=0;i<8;i++){
    const r=.085-i*.004;
    b.lathe(ball,'rubber',[[i*.013,r-.007],[i*.013+.004,r],[i*.013+.009,r],[i*.013+.013,r-.008]],26);
  }
  const shaft=group(base,'Stick gimbal',0,0,stickPin);
  b.rod(shaft,'steel',[0,0,-.034],[0,0,.184],.029,.027,24);
  b.rod(shaft,'blackPaint',[0,0,.045],[0,0,.169],.041,.04,28);
  for(const k of [.057,.064,.135,.144,.152])b.rod(shaft,'mag',[0,0,k],[0,0,k+.006],.0415,.0417,24);
  grip(b,shaft,input);
  for(const s of sides)for(const j of sides){
    b.box(base,'steel',[s*.071,j*.071,.011],[.017,.017,.006]);
    b.bolt(base,[s*.071,j*.071,.017],[0,0,1],.006);
  }
  return shaft;
}
function pedals(b,g,input){
  const base=group(g,'Rudder and toe brakes',...zone.pedals),carriers=[];
  b.rod(base,'steel',[0,-.302,0],[0,.302,0],.016);
  b.box(base,'forged',[-.031,0,-.077],[.145,.463,.049]);
  for(const d of sides){
    const y=d*.292;
    b.cover(base,'mag',[.004,y,-.038],[.079,.046,.132],.015);
    b.rod(base,'machined',[0,y-.031,0],[0,y+.031,0],.028,.028,17);
    b.rod(base,'brass',[0,y-.033,0],[0,y+.033,0],.02,.02,17);
    b.box(base,'steel',[0,y,-.084],[.174,.083,.018]);
    for(const k of [-.061,.061])b.bolt(base,[k,y,-.072],[0,0,1],.006);
  }
  b.box(base,'forged',[-.033,0,-.043],[.113,.437,.029]);
  for(const s of sides){
    const y=s*.131;
    const pivot=group(base,'Pedal',0,y,0);
    b.rod(pivot,'steel',[0,0,0],[.043,0,.19],.021,.015);
    b.rod(pivot,'mag',[0,-.078,0],[0,.078,0],.026,.027);
    b.rod(pivot,'cast',[.042,-.077,.179],[.042,.077,.179],.018);
    const pad=group(pivot,'Brake pad',.044,0,.176);
    b.cover(pad,'pressed',[0,0,.014],[.038,.138,.191],.011);
    b.cover(pad,'rubber',[.017,0,.008],[.016,.112,.153],.006);
    for(let j=0;j<14;j++)b.box(pad,'cord',[.026,0,.01+.01*(j-7)],[.005,.109,.005]);
    for(const dx of sides){
      b.rod(pad,'steel',[0,.062*dx,-.078],[0,.062*dx,.076],.008);
      b.bolt(pad,[.025,.052*dx,.073],[1,0,0],.0051);
    }
    b.box(pad,'alu',[.035,0,-.079],[.057,.132,.014]);
    b.line(base,'sheath',[[.01,y,.007],[-.068,y,.053],[-.103,y,.012],[-.143,s*.221,-.061]],.009);
    b.box(base,'mag',[-.138,s*.227,-.064],[.054,.081,.044]);
    input.register(pad,s<0?'rudder0':'rudder1',false,'pedals',[.024,0,.032],.071,'rudder',s<0?'Left rudder':'Right rudder');
    carriers.push({pivot,pad,s});
  }
  return carriers;
}

// The bench and cockpit use the same stick pivots and brake carriers.
export function pilotsControls(b,front,controls={register(){},animations:[]}){
  const column=stick(b,front,controls),feet=pedals(b,front,controls);
  return {column,feet,update(p){
    setStick(column,p);
    for(const {pivot,pad,s}of feet){
      pivot.rotation.y=-s*.287*p.air.yaw;pad.rotation.y=-.185-p.wheelBrake*.227;
    }
  }};
}
export function* cockpit(b,root){
  const section=group(root,'Pressure cabins');
  const controls=levers(b);yield;
  const dials=gauges(b,controls);yield;
  const screens=glassDisplays(b),sets=[];
  const front=group(section,'Pilot'),aft=group(section,'Reconnaissance systems officer');
  for(const [j,g]of [front,aft].entries()){
    const rear=!!j;
    // nobody flies from the rear cockpit, or sees into it from the front one
    if(rear&&b.flight)continue;
    const pressureCell=pressure(b,g,rear);yield;
    const instrument=group(g,'Instruments',...zone[rear?'rso':'pilot']);instrument.rotation.y=rear?-.087:-.066;
    desk(b,instrument,rear);yield;
    yield* dials.placing(instrument,rear);
    screens.place(instrument,rear);yield;
    controls.panel(instrument,rear);yield;
    for(const s of sides){controls.sidePanel(g,s,rear);yield}
    sets.push({g,pressureCell,instrument,rear});
  }
  const inputs=pilotsControls(b,front,controls),{column,feet}=inputs;yield;
  const seats=yield* chairs(b,front,aft);yield;
  const update=(p,v)=>{
    const cut=v.mode==='cutaway'&&!v.axis,seat=v.mode==='cockpit',hide=!!v.bay||v.mode==='engine'||cut&&!!v.route;
    section.visible=!hide;if(hide)return;
    for(const {g,pressureCell,rear} of sets){
      g.visible=!seat||!!v.rear===rear;
      for(let i=0;i<2;i++)pressureCell.panels[i].visible=!cut||(!v.bare&&i!==+(v.side===1));
    }
    b.m.glazing.opacity=.258+(p.wipe||0);
    inputs.update(p);
    controls.update(p,v);seats.update(p,v);dials.update(p,v);screens.update(p,v);
  };
  return {section,controls,dials,screens,sets,seats,column,feet,update};
}
