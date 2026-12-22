// Equipment locations and nominal liquid capacities follow SR-71A-1,
// figures 1-38 and 1-82. Vessel profiles, clamps and routing are fitted
// reconstructions. The nosewheel recess shares its geometry with Air.
import {group,vec,sides,PI,sin,cos,around,sample,bodyZ,mix,step,clamp,circular} from './shape.js';
import {card} from './payload.js';

export const well=[9.963,.217,.341,.165,1.65];
const mainEnd=[10.849,well[1],well[2]];
function vessel(b,root,p,L,r,type,number,litres,side,top=false){
  const g=group(root,type+' '+number+' • '+litres+' L',...p);
  const o2=type==='Oxygen',standby=o2&&number===3,hot=o2?'green':'machined',R=r*.976;
  const body=(t,k)=>[t*(L*.5-R)+R*sin(PI*k/2),Math.max(.0003,R*cos(PI*k/2))];
  const profile=[...sample(10,t=>body(-1,t-1)),...sample(10,t=>body(1,t))];
  b.lathe(g,o2?'greyGreen':'titanium',profile,b.lite?33:56);
  const W=L*.22;
  for(const d of sides){
    const x=d*W;
    for(const [m,t,h,k]of [['rubber',.022,.005,.044],['alu',.015,.01,.031],['steel',.005,.012,.011]]){
      b.rim(g,m,x-t,R+h,h+.001,k,43);
    }
    const z=top?.175:-R-.022;
    b.box(g,'mag',[x,0,z],[.062,R*1.7,.023]);
    for(const t of sides)b.bolt(g,[x,t*R*.689,z+(top?-.012:.012)],[0,0,top?-1:1],.0071);
    if(!b.lite){
      for(const t of sides){
        b.box(g,'iron',[x,t*R*.65,z*(top?.823:.812)],[.033,.026,.056]);
        const q=around(x,R+.014,t*.787);
        b.rod(g,'mag',q,around(x-.026,R+.014,t*.787),.009);
      }
      b.rim(g,hot,d*(L*.5-R)-.005,R+.002,.004,.012,43);
    }
  }
  const X=L*.5;
  for(const [m,a,c,k]of [['mag',-.013,.009,.045],['brass',.008,.033,.025],['nickel',.031,.049,.029],['steel',.048,.061,.019]]){
    b.rod(g,m,[X+a,0,0],[X+c,0,0],k,k,m==='nickel'?6:19);
  }
  const tint=o2&&standby?'yellow':o2?'green':'haze';
  b.rim(g,tint,-W*.63,R+.002,.003,W*.125,42);
  const housing=[X-.055,side*.077,0];
  b.box(g,'graphite',housing,[.065,.089,.071]);
  b.rod(g,'alu',[X-.039,side*.111,0],[X-.039,side*.134,0],.019,.018,8);
  if(!b.lite){
    const spiral=sample(34,u=>[X-.037-.107*u,side*(r-.024)*cos(u*PI*2.4),r*.776*sin(u*PI*2.4)]);
    b.wire(g,'bronze',spiral,.0041,7,49);
  }
  const w=Math.min(.204,.194*L);
  const center=[0,side*(R+.003),0];
  const key='vessel'+type+number;
  b.box(g,'blackPaint',center,[w+.009,.006,w*.49+.009]);
  card(b,g,key,[o2?'LIQUID OXYGEN':'LIQUID NITROGEN',standby?'STANDBY':'SYSTEM    '+number,litres+'   LITRES'],[0,side*(R+.0063),0],w,w*.49,[0,side,0]);
  if(top){
    b.box(g,'blackPaint',[0,0,-R-.003],[.225,.105,.006]);
    card(b,g,key,[],[0,0,-R-.0065],.222,.104,[0,0,-1],[0,1,0]);
  }
  return [p[0]+X+.061,p[1],p[2]];
}

export function wheelReservoirs(b,root){
  const [x,y,z,r,L]=well;
  const g=group(root,'Nose well nitrogen');
  for(const [i,s]of sides.entries()){
    const tip=vessel(b,g,[x,s*y,z],L,r,'Nitrogen',i+1,106,s,true);
    b.rod(g,'steel',tip,[10.918,y*s,z],.014);
    b.rod(g,'brass',[10.861,y*s,z],[10.886,y*s,z],.022,.024,7);
    b.rod(g,'dark',[10.882,y*s,z],[10.891,y*s,z],.035,.035,16);
  }
  return {g,update(p,v){
    g.visible=v.mode==='exterior'&&p.gear>.002||v.mode==='cutaway'&&(v.bay==='gear'&&!v.gear&&!v.explode||
      !v.bay&&(!v.route||v.route==='air'));
  }};
}

export function oxygenKit(b,g,air,backup){
  const bay=group(g,'Left chine • crew oxygen');
  // Two main systems and one standby, each with a pressure regulator.
  for(let i=0;i<3;i++){
    const X=6.864+i*.446;
    const tip=vessel(b,bay,[X,-.765,.022],.343,.139,'Oxygen',i+1,10,-1);
    const outlet=[X+.235,-.986,.034];
    const rise=[tip,[X+.25,-.788,.024],[X+.251,-.932,.052],outlet];
    const tracer=i===2?backup:air;
    b.loom(bay,'steel',rise,.009,1);
    tracer.path(rise,.0106,.199);
    b.cover(bay,'dark',outlet,[.088,.085,.091],.011);
    const Z=.138+i*.033;
    const path=[outlet,[X+.209,-.984,Z-.024],[X+.139,-.952,Z],[6.632,-.937,Z],[6.553,-.743,Z],[6.526,-.495,Z],[6.526,-.431,.209+.03*i]];
    b.loom(bay,i===2?'bronze':'green',path,.0112,4);
    tracer.path(path,.0135,.424);
    const branch=[[6.632,-.937,Z],[6.68,-.794,Z+.066],[7.039,-.681,Z+.073],[7.487,-.561,Z+.059],[7.48,-.412,.218+.029*i]];
    b.loom(bay,'steel',branch,.009,2);
    tracer.path(branch,.0108,.423);
    b.rod(bay,'mag',[6.608,-.937,Z],[6.663,-.937,Z],.015,.015,7);
    b.rod(bay,'brass',branch.at(-1),[7.48,-.374,.218+.029*i],.016);
  }
  for(const x of [6.524,7.48])b.box(bay,'mag',[x,-.427,.242],[.091,.058,.117]);
}

// Mount the helical coils on a four-rail cage inside the fuel cavity.
function exchanger(b,g,s,x,line){
  const y=.425*s,z=.239;
  const tube=sample(99,t=>[x-.27+.54*t,y+.135*cos(PI*14*t),z+.122*sin(PI*14*t)]);
  b.wire(g,'alu',tube,.017,8,b.lite?89:147);
  line.path(tube,.019,.399);
  for(const angle of [0,PI*.5,PI,PI*1.5]){
    const P=dx=>[x+dx,y+.149*cos(angle),z+.136*sin(angle)];
    b.rod(g,'titanium',P(-.321),P(.321),.0074);
  }
  for(const d of sides){
    const mount=group(g,'Heat exchanger end',x+.311*d,y,z);
    b.rim(mount,'steel',-.013,.164,.018,.026,32);
    for(const t of sides)b.rod(mount,'steel',[0,t*.154,0],[0,t*.137,-.171],.006);
    b.rod(mount,'steel',[0,-.202,-.168],[0,.202,-.168],.009);
    for(const t of sides){
      b.box(mount,'steel',[0,t*.188,-.177],[.069,.074,.013]);
      for(const l of sides)b.bolt(mount,[l*.021,t*.197,-.17],[0,0,1],.0071);
    }
    if(b.micro)circular(10,a=>b.bolt(mount,around(.013*d,.155,a),[d,0,0],.0055));
  }
  return [tube[0],tube.at(-1)];
}
const crown=x=>Math.min(1.024,bodyZ(x,.141)-.042);
export function nitrogenKit(b,g,line){
  const relief=group(g,'Inerting and vent system');
  const pipe=(points,r=.011,m='alu',clips=3)=>{
    b.loom(relief,m,points,r,clips,'steel');
    line.path(points,r*1.202,.711);
  };
  const end=vessel(b,relief,[5.655,-.723,-.053],1.062,.153,'Nitrogen',3,50,-1);
  const addTap=[10.99,-.386,.359];
  const supply=[end,[6.343,-.824,-.059],[6.524,-.901,-.011],[6.759,-.991,-.086],
    [7.814,-1.072,-.145],[9.076,-1.107,-.171],[10.844,-1.061,-.114],[10.965,-.881,.253],addTap];
  pipe(supply,.014,'titanium',12);
  for(const s of sides){
    const x=s<0?13.489:24.658;
    const [inside,outside]=exchanger(b,relief,s,x,line);
    const start=[10.916,s*mainEnd[1],mainEnd[2]];
    const path=[start,[10.946,s*.229,.344],[10.99,s*.386,.359],[11.157,s*.616,.403]];
    if(s>0)path.push([12.493,.794,.532],[16.42,.807,.49],[20.124,.826,.447],[21.912,.647,.667],
      [22.782,.572,.687],[23.321,.578,.621]);
    path.push([x-.556,.671*s,.451],[x-.404,s*.513,.296],inside);
    pipe(path,.013,'alu',s>0?21:5);
    const tap=[x+.276,0,crown(x+.276)];
    pipe([outside,[x+.386,.317*s,.316],[x+.437,.25*s,.527],[x+.388,.177*s,.783],tap],.015,'titanium');
  }
  // One vent header joins the fuselage tanks. Shallow branch lines serve
  // the wing cells through the neighbouring fuselage spaces.
  const points=[[11.147,0,.688],[11.192,-.228,.704],[11.293,-.313,.796],[11.925,-.314,.822],
    [12.176,-.262,.909],[12.369,0,crown(12.369)]];
  for(const x of [13.18,13.765,14.934,16.17,18.236,19.717,21.861,23.346,24.934,25.78,27.181,28.362])
    points.push([x,0,crown(x)]);
  points.push([28.49,.089,.922],[28.536,.281,.719],[28.674,.327,.511],[29.86,.279,.504],[30.233,.137,.561],[30.706,0,.578]);
  pipe(points,.021,'alu',23);
  // Forward pressure relief housing below the dorsal filler.
  b.cover(relief,'mag',[11.175,0,.66],[.165,.123,.127],.017);
  b.rod(relief,'dark',[11.175,0,.711],[11.175,0,.738],.051,.049,16);
  b.rod(relief,'steel',[11.175,0,.737],[11.175,0,.757],.043,.041,8);
  for(const x of [13.765,15.184,18.769,24.934,27.184]){
    const h=crown(x);
    pipe([[x,0,h],[x,.057,h-.014],[x,.134,h-.062],[x,.166,h-.133]],.013,'mag',0);
    b.rod(relief,'steel',[x-.038,0,h],[x+.038,0,h],.028,.028,12);
    b.rod(relief,'brass',[x,.166,h-.163],[x,.166,h-.107],.031,.031,10);
  }
  for(const s of sides)for(const x of [20.811,24.131,27.816]){
    // Each branch terminates in a pair of screened pickup bells.
    const link=[[x,s*2.121,.121],[x+.048,s*1.849,.154],[x+.073,s*1.254,.188],[x+.09,s*.997,.281],
      [x+.091,s*.837,.402]];
    pipe(link,.012,'titanium',2);
    for(const [pt,k] of [[link[0],1],[link.at(-1),-1]]){
      const [X,Y,Z]=pt;
      const R=q=>[X,Y+q*k*s,Z];
      b.rod(relief,'brass',R(-.005),R(.027),.019,.026,8);
      b.rod(relief,'steel',R(.022),R(.041),.032,.047,16);
      b.rod(relief,'mag',R(.04),R(.087),.041,.041,22);
      b.rod(relief,'graphite',R(.085),R(.096),.044,.044,19);
      if(b.micro)for(const j of [.046,.06,.074])b.rod(relief,'alu',R(j),R(j+.004),.044,.044,19);
    }
  }
  for(const [m,a,c,r]of [['steel',30.661,30.731,.083],['brass',30.73,30.789,.067],['iron',30.778,30.863,.049]])
    b.rod(relief,m,[a,0,.578],[c,0,.578],r,r,15);
}
