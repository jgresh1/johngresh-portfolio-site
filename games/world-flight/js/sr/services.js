import {T,PI,TAU,cos,sin,vec,group,mix,step,blend,clamp,sample,sides,circular,around,bodyZ,wingZ,nacelle,unitY,chZ} from './shape.js';
import {oxygenKit,nitrogenKit} from './reservoirs.js';
import {card} from './payload.js';
import {tracer} from './engine.js';
import {block} from './finish.js';
import {hydraulicEnds} from './mounts.js';
import {driveUnit,busPad,pumpPad,adsPoint} from './drive.js';

const crimp=(b,g,p,s,r=.017)=>{
  b.rod(g,'mag',p,[p[0],p[1]+s*r,p[2]],r*1.3,r*1.3,7);
  b.rod(g,'nickel',[p[0],p[1]+s*r,p[2]],[p[0],p[1]+s*r*1.5,p[2]],r,r,11);
};
function avionicsBox(b,g,s,k,x,Y,z,L,W,H,title,style){
  const face=(dx,h,y=0)=>[x+dx,s*(Y+W*.5+y),z+h];
  const center=(h=0)=>[x,s*Y,z+h];
  const body=k%3===2?'green':k%3?'black':'forged';
  b.cover(g,body,center(),[L,W,H],.014);
  b.box(g,'mag',center(-H*.5),[L+.044,W+.03,.024]);
  b.box(g,'dash',face(0,0),[L-.017,.021,H-.022]);
  for(const d of sides){
    const dx=(L*.5-.037)*d;
    b.box(g,'steel',face(dx,0,.011),[.021,.013,H*.846]);
    b.wire(g,'nickel',[face(dx,H*.295,.013),face(dx,H*.281,.043),face(dx,-H*.281,.043),face(dx,-H*.295,.013)],.007,8,17);
    for(const h of [-1,1])b.bolt(g,face(dx,h*H*.373,.017),[0,s,0],.0065);
  }
  const bars=Math.ceil(L/.027);
  if(!b.lite)for(let j=0;j<bars;j++)b.box(g,'mag',[x+.926*L*((j+.5)/bars-.5),s*Y,z+H*.5],[.007,W*.876,.029]);
  const [a,c]=title.split('|');
  card(b,g,'rack'+title,[a,c||'CONTROL', 'UNIT    '+(160+k)+'   /   '+(s<0?'L':'R')],face(-s*L*.062,H*.139,.0114),L*.547,H*.321,[0,s,0]);
  b.bead(g,style,face(s*L*.268,H*.111,.0115),.0087);
  for(const d of [-1,0,1]){
    const dx=d*L*.191,h=-H*.225;
    crimp(b,g,face(dx,h,.012),s);
    const ports=face(dx,h,.038);
    const dip=face(dx,-H*.46,.061);
    const path=[ports,face(dx,h-.016,.067),dip,face(dx+L*.04,-H*.592,.019),face(dx+L*.083,-H*.575,-.079)];
    b.line(g,['rubber','woven','cord'][d+1],path,.0082,'steel');
  }
  b.box(g,'mag',center(-H*.544),[L*.91,W*.64,.028]);
}
function supply(b,g,power,s){
  const x=8.554,y=.663*s,z=-.043;
  const pos=(d,h,Y=0)=>[x+d,y+Y*s,z+h];
  b.cover(g,'blackCell',[x,y,z],[.636,.39,.473],.019);
  b.box(g,'mag',pos(0,-.264),[.722,.43,.046]);
  b.cover(g,'blackPaint',pos(0,.213),[.651,.411,.065],.014);
  for(const t of sides){
    const dx=t*.241;
    b.box(g,'steel',pos(dx,0,.198),[.045,.012,.528]);
    b.box(g,'steel',pos(dx,.254),[.045,.43,.023]);
    b.box(g,'mag',pos(dx,-.231,.204),[.069,.034,.068]);
    b.bolt(g,pos(dx,-.232,.224),[0,s,0],.013);
    b.rod(g,'brass',pos(t*.157,.224),pos(t*.157,.291),.031,.026,10);
    b.rod(g,t===1?'fire':'rubber',pos(t*.157,.239),pos(t*.157,.254),.049,.046,18);
    b.rod(g,'machined',pos(t*.157,.275),pos(t*.157,.295),.036,.034,6);
    const lead=[pos(t*.157,.281),pos(t*.173,.314,.021),pos(.297+.025*t,.287,.036*t),pos(.368,.184,.057*t),pos(.437,.021,.087*t),pos(.498,.017,.087*t)];
    b.loom(g,t>0?'fire':'rubber',lead,.014,2,'nickel');
    if(t>0)power.path(lead,.017,.318);
  }
  const idx=s<0?'1':'2';
  card(b,g,'dc'+idx,['BATTERY   '+idx,'ESSENTIAL   DC','24 V    •    25 Ah'],pos(0,0,.196),.303,.147,[0,s,0]);
  b.box(g,'blackPaint',pos(.579,.026),[.195,.329,.278]);
  for(let k=0;k<6;k++)b.box(g,'steel',pos(.51+k*.026,.027,.173),[.014,.019,.23]);
  for(let k=0;k<4;k++){
    const path=[pos(.52+k*.043,.164,.076),pos(.47+k*.075,.222,.132),pos(.621,.296,.034*k),pos(.736,.253,.022*k),pos(.876,.128,.026*k)];
    b.line(g,['sheath','fire','steel','cord'][k],path,.009,k%2?'brass':'nickel');
  }
  const gen=busPad(s);
  // Separate starboard and port bus trunks with a bridge above the well.
  const mainline=[gen,[21.138,s*3.355,.247],[21.201,s*3.369,.171],[21.236,s*3.345,.127],[21.295,s*3.211,.113],[21.469,s*3.126,.115],[21.697,s*2.984,.129],[21.721,s*2.57,.177],
    [21.527,s*1.416,.112],[19.854,s*1.338,.098],[17.362,s*1.343,.067],[13.788,s*1.351,.019],[11.724,s*1.33,-.054],
    [10.311,s*1.227,-.102],[9.624,s*1.091,-.134],[9.389,s*.898,-.135],[9.213,s*.721,-.064]];
  
  b.loom(g,'sheath',mainline,.023,21,'nickel');power.path(mainline,.026,1.26);
  const front=[pos(.57,-.073),pos(.411,-.203,-.042),pos(.373,-.31),pos(-.261,-.321),[7.674,s*.654,-.259],[6.836,s*.586,-.211],[6.345,.545*s,-.116],[5.537,s*.487,.008],[5.354,s*.36,.304]];
  b.loom(g,'sheath',front,.021,6,'steel');power.path(front,.025,.513);
  const payload=[[8.95,s*.66,-.286],[8.75,s*.777,-.322],[7.987,s*.813,-.303],[6.73,s*.834,-.289],[5.433,s*.842,-.231],[4.856,s*.759,-.189],[4.585,s*.681,-.116]];
  b.loom(g,'cord',payload,.018,8,'nickel');power.path(payload,.021,.569);
}
function equipment(b,g,s){
  const bay=(...a)=>avionicsBox(b,g,s,...a);
  bay(0,4.789,.653,-.036,.528,.248,.312,'OPTICAL|INTERFACE','runLamp');
  if(s>0)bay(1,5.479,.701,-.03,.691,.266,.357,'AIR DATA|COMPUTER','runLamp');
  if(s>0)bay(2,6.258,.721,.013,.732,.318,.402,'INVERTER|400 CYCLES','runLamp');
  if(s>0)bay(3,7.019,.745,.039,.664,.308,.472,'AUTOPILOT|AMPLIFIER','holdLamp');
  if(s>0)bay(4,7.737,.741,.016,.653,.341,.417,'SURVEY|PROCESSOR','scanLamp');
  bay(5,9.638,.726,-.011,.418,.322,.344,'AC  BUS|RECTIFIER','runLamp');
  bay(6,10.719,.725,.018,.345,.321,.376,'RADIO|VHF','txLamp');
  bay(7,10.118,.164,.694,.625,.282,.23,'ANS|COMPUTER','navLamp');
  for(const [a,c,Y,Z] of [[4.48,5.86,.601,-.232],[5.87,8.194,.61,-.267],[8.197,10.867,.546,-.372]]){
    for(const k of [0,.24]){
      b.join(g,'mag',[a,(Y+k)*s,Z],[c,(Y+k)*s,Z],.028,.031);
      for(let x=a+.059;x<c;x+=.325)b.bolt(g,[x,(Y+k)*s,Z+.014],[0,0,1],.0083);
    }
  }
  b.loom(g,'woven',[[10.45,.191*s,.662],[10.592,s*.243,.631],[10.684,.432*s,.553],[10.741,.522*s,.288],[10.728,.599*s,.158]],.023,3);
  for(const [x,Y,z]of [[4.978,.893,.076],[6.647,1.026,.109],[7.421,.964,.133],[9.429,1.063,.161]]){
    if(s<0&&x>5&&x<8)continue;
    const path=[[x-.176,s*(Y-.113),z],[x-.155,s*Y,z+.043],[x+.046,s*Y,z+.03],[x+.166,s*(Y-.144),z]];
    b.loom(g,'cord',path,.012,2);
  }
  // The left chine houses liquid oxygen instead of this avionics rack.
  if(s<0)return;
  for(let j=0;j<4;j++){
    const c=j*.029;
    const cable=[[5.406,s*.728,.103],[5.483,s*.716,.199+c],[5.701,s*.699,.203+c],[6.187,s*.736,.247+c],[7.123,s*.682,.326+c],[7.808,s*.722,.296+c],[7.967,s*.735,.211]];
    b.loom(g,['cord','woven','sheath','nickel'][j],cable,.012,6,'mag');
  }
}

function bottle(b,g,x,y,z,L,r,mat){
  const body=group(g,'Hydraulic accumulator',x,y,z);
  const profile=[[0,0],[.032,.48],[.088,.826],[.169,.976],[.262,1],[.72,1],[.831,.957],[.919,.792],[.973,.417],[1,.261],[1,.001]];
  b.lathe(body,mat,profile.map(([l,d])=>[(l-.5)*L,d*r]),32);
  for(const d of sides){
    const u=.218*L*d;
    b.rim(body,'rubber',u-.029,r+.009,.013,.06,32);
    b.rim(body,'alu',u-.018,r+.014,.009,.037,32);
    b.box(body,'mag',[u,0,-r],[.062,1.77*r,.029]);
    for(const t of sides)b.bolt(body,[u,t*r*.787,-r+.015],[0,0,1],.009);
  }
  b.rod(body,'brass',[L*.48,0,0],[L*.5+.031,0,0],.037,.026,10);
  b.rod(body,'nickel',[L*.5+.031,0,0],[L*.5+.062,0,0],.028,.03,6);
  return [x+L*.5+.061,y,z];
}
function environment(b,g,s,air){
  const Y=1.155*s;
  const manifold=[10.794,Y,-.103];
  // Flanged coolant manifolds on the equipment tray and fuel heat sink.
  // They remain on the hoses in isolation, even with the rack hidden.
  for(const [x,y,z,w,d,h]of [[8.71,.914,-.109,.121,.047,.203],[13.548,.877,-.103,.147,.058,.212]]){
    b.cover(g,'mag',[x,y*s,z],[w,d,h],.008);
    for(const a of sides)for(const c of sides){
      b.bolt(g,[x+a*(w*.5-.015),(y+d*.5)*s,z+c*(h*.5-.017)],[0,s,0],.0077);
    }
    for(const a of sides){
      const Z=z+a*(x<10?.062:.068);
      b.rod(g,'brass',[x,(y+d*.49)*s,Z],[x,(y+d*.49+.026)*s,Z],.022,.022,8);
      b.rod(g,'dark',[x,(y+d*.49+.022)*s,Z],[x,(y+d*.49+.032)*s,Z],.023,.023,14);
    }
  }
  b.cover(g,'graphite',manifold,[.198,.147,.263],.021);
  b.cover(g,'steel',[10.794,s*1.23,-.103],[.176,.01,.243],.004);
  card(b,g,'ecs'+s,['EQUIPMENT', 'COOLING', s<0?'LEFT':'RIGHT'],[10.794,s*1.2354,-.103],.149,.1,[0,s,0]);
  for(const d of sides){
    for(const q of sides)b.bolt(g,[10.794+q*.067,1.236*s,-.103+.101*d],[0,s,0],.0067);
    for(const q of sides){
      const port=t=>[10.794+t*q,Y,-.103+d*.063];
      b.rod(g,'iron',port(.082),port(.114),.033,.028,9);
      b.rod(g,'nickel',port(.111),port(.132),.025,.025,6);
    }
    b.rod(g,'steel',[10.794+.041*d,Y,.02],[10.794+.041*d,Y,.042],.024,.024,12);
    b.rod(g,'brass',[10.794+.041*d,Y,.042],[10.794+.041*d,Y,.054],.018,.018,6);
  }
  for(const d of sides){
    b.rod(g,'steel',[10.794,Y,-.103+d*.063],[10.887,Y,-.103+d*.063],.027);
    const run=[[10.664,Y,-.103+d*.063],[10.596,Y,-.103+d*.063],[10.563,s*1.171,-.118+d*.062],
      [10.189,s*1.165,-.152+d*.076],[9.417,s*1.186,-.169+d*.068],[8.846,s*1.124,-.15+d*.062],
      [8.71,s*1.009,-.109+d*.062],[8.71,s*.962,-.109+d*.062]];
    b.loom(g,'alu',run,.012,7);
    air.path(d===1?run:run.slice().reverse(),.0144,.371);
  }
  // Equipment cooling, with return lines linked at each end.
  const z=-.103;
  b.cover(g,'mag',[12.906,s*1.115,z],[.895,.234,.264],.029);
  b.box(g,'dark',[12.906,s*1.237,z],[.816,.012,.224]);
  for(let k=0;k<31;k++)b.box(g,'alu',[12.526+.025*k,s*1.241,z],[.009,.012,.202]);
  for(const d of sides){
    b.rod(g,'bronze',[12.469,s*1.248,z+d*.1],[13.341,s*1.248,z+d*.1],.013);
    const pipe=[[12.481,s*1.132,z+d*.082],[12.291,s*1.138,z+d*.089],[12.031,s*1.14,z+d*.087],
      [11.162,s*1.136,z+d*.096],[11.002,Y,z+d*.063],[10.924,Y,z+d*.063]];
    b.loom(g,d===1?'bronze':'alu',pipe,.017,3);
    air.path(d===1?pipe:pipe.slice().reverse(),.02,.469);
    const back=[[13.326,s*1.122,z+d*.073],[13.483,s*1.113,z+d*.076],[13.548,s*1.008,z+d*.068],[13.548,s*.932,z+d*.068]];
    b.line(g,'steel',back,.014);
    air.path(d===1?back.slice().reverse():back,.0169,.278);
  }
}

function hydraulics(b,g,s,links,circuit){
  // The two utilities and the A/B control circuits are presented as two
  // colour-coded pairs. Outboard runs travel around the curved nacelle.
  const link=(points,r=.013,m='steel',clips=3)=>{
    b.loom(g,m,points,r,clips,'nickel');
    circuit.path(points,r*1.204,.598);
  };
  const cabinet=[24.614,1.366*s,.159];
  b.cover(g,'mag',cabinet,[.511,.277,.243],.026);
  for(let j=0;j<6;j++){
    const x=24.408+.081*j;
    b.rod(g,'mag',[x,1.366*s,.252],[x,1.366*s,.307],.03,.032);
    b.bolt(g,[x,1.366*s,.308],[0,0,1],.016,'brass');
  }
  card(b,g,'ab'+s,[s<0?'HYDRAULIC   A':'HYDRAULIC   B','SURFACE   CONTROL','MANIFOLD   •   018'],[24.614,1.506*s,.154],.297,.139,[0,s,0]);
  if(b.micro){
    for(const a of sides){
      for(const d of sides)b.bolt(g,[24.614+.14*a,1.507*s,.154+.062*d],[0,s,0],.00575);
      b.box(g,'iron',[24.614,a*.097+1.366*s,.284],[.443,.018,.008]);
      b.box(g,'mag',[24.614+.204*a,1.364*s,.037],[.047,.314,.012]);
      for(const d of sides)b.bolt(g,[24.614+.205*a,(1.368+.144*d)*s,.043],[0,0,1],.0089);
    }
    for(let j=0;j<6;j++){
      const x=24.408+j*.081;
      b.rod(g,'dark',[x,1.366*s,.277],[x,1.366*s,.289],.035,.035,12);
      b.rod(g,'nickel',[x,1.366*s,.289],[x,1.366*s,.293],.033,.033,12);
      b.box(g,'fire',[x,1.366*s+.017,.31],[.004,.02,.004]);
    }
  }
  const res=bottle(b,g,25.636,s*1.362,.156,1.174,.114,'burner');
  const back=[[24.846,1.413*s,.226],[25.022,1.51*s,.225],[25.676,1.533*s,.196],[26.172,1.548*s,.171],
    [26.406,1.47*s,.149],res];
  link(back,.018,'alu',4);
  for(const d of sides){
    const z=.113+.059*d,X=24.614+d*.201;
    // Two flare unions sit outboard of the data plate. The feet and
    // rigid tubes terminate at the same point on the manifold face.
    const Z=z+.045;
    const outlet=y=>[X,s*y,Z];
    b.rod(g,'steel',outlet(1.489),outlet(1.527),.036,.033,12);
    b.rod(g,'brass',outlet(1.524),outlet(1.544),.031,.032,6);
    b.rod(g,'rubber',outlet(1.543),outlet(1.551),.027,.026,12);
    const end=pumpPad(s,d);
    link([end,adsPoint(s,2.944,.883,d>0?-.102:-.297),[21.477,s*3.142,z+.023],[21.862,s*(3.102+d*.031),z+.021],
      [22.613,s*(3.101+d*.031),z+.012],[23.498,s*(3.132+d*.03),z],[24.043+d*.072,s*2.768,z+.011],
      [X-.019,1.859*s,z+.014],outlet(1.689),outlet(1.549)],.017,d>0?'bronze':'steel',5);

    // Gear utility line enters the aft bulkhead of the main wheel well.
    b.rod(g,'mag',[24.318,s*1.361,z],[24.378,s*1.361,z],.03,.036,8);
    link([[24.322,s*1.361,z],[24.236,s*1.413,z],[23.771,s*1.519,z],[23.319,s*1.48,z],
      [23.268,s*1.48,z]],.012,d>0?'alu':'steel',3);
  }
  hydraulicEnds(b,g,s,link);
  const branch=[26.488,1.366*s,.112];
  link([[24.819,1.258*s,.106],[25.116,s*1.183,.117],[26.197,s*1.132,.113],branch],.019,'steel',3);
  const tip=nacelle(s,8.872,-s*.055,.878);
  const neck=nacelle(s,8.2,-s*.871,-.209);
  link([branch,[26.49,1.831*s,.128], [26.494,3.008*s,.136],neck],.018,'alu',3);
  const far=nacelle(s,8.206,s*.851,-.266);
  const line=sample(14,t=>{
    const a=mix(-.235,PI+.295,t);
    return nacelle(s,8.2+.039*sin(a*3),-s*.889*cos(a),.888*sin(a));
  });
  line[0]=neck;line[line.length-1]=far;
  link(line,.016,'bronze',7);
  link([line[7],nacelle(s,8.529,-s*.05,.891),tip],.019,'alu',2);
  for(const [x,y,z]of links){
    const start=Math.abs(y)>4?far:branch;
    const Y=Math.abs(y)>4?5.291*s:1.79*s;
    const Z=Math.abs(y)>4?.041:.149;
    const end=[x,y+.048*s,z];
    const circuitPoints=[start,[26.887,Y,Z],[27.292,Y,Z],[x-.272,mix(Y,y,.58),z],[x-.209,y+.094*s,z],end];
    if(Math.abs(y)>7.1)circuitPoints.splice(3,1,[27.402,s*6.608,.037],[27.314,7.126*s,.021]);
    link(circuitPoints,.011,'nickel',4);
    b.box(g,'forged',end,[.077,.115,.048]);
  }
}
export function services(b,root,frame){
  const electrical=group(root,'Batteries and electrical distribution'),hyd=group(root,'Hydraulic and actuator runs'),aux=group(root,'Life support and cooling');
  const flow=[tracer(b,electrical,'Power',0xffc146),tracer(b,hyd,'Hydraulic pressure',0x5dbaff),tracer(b,aux,'Cooling',0xeba8ff),
    tracer(b,aux,'Oxygen',0x48ffd7),tracer(b,aux,'Standby oxygen',0xffc750),tracer(b,aux,'Nitrogen',0x7dbbff)];
  oxygenKit(b,aux,flow[3],flow[4]);nitrogenKit(b,aux,flow[5]);
  for(const [k,color] of [['runLamp',0x6ad172],['holdLamp',0xffb71c],['scanLamp',0x69d096],['txLamp',0x78baba],['navLamp',0xffd974]]){
    const m=b.m[k]=new T.MeshStandardMaterial({color:0x182021,metalness:.23,roughness:.21,emissive:color,emissiveIntensity:0});
  }
  for(const [i,s]of sides.entries()){
    supply(b,electrical,flow[0],s);equipment(b,electrical,s);
    environment(b,aux,s,flow[2]);hydraulics(b,hyd,s,frame.groups[i].links,flow[1]);
  }
  const drive=group(root,'Aircraft accessory drive systems');
  const pair=sides.map(s=>driveUnit(b,drive,s));
  return {electrical,hyd,aux,flow,drive,pair,update(p,v){
    const cut=v.mode==='cutaway'&&!v.bay,route=v.route,s=p.sw;
    drive.visible=cut&&(!route||route==='power'||route==='hydraulic');
    if(drive.visible)pair.forEach((d,i)=>d.update(p.engines[i],route==='power'&&v.isolate));
    electrical.visible=cut&&(!route||route==='power');
    hyd.visible=cut&&(!route||route==='hydraulic');
    aux.visible=cut&&(!route||route==='air');
    if(!cut)return;
    flow[0].update(p.elapsed*1.8,route==='power'?(p.powered?1:.385):0);
    flow[1].update(p.elapsed*1.63,route==='hydraulic'?(p.hyd>500?1:.454):0);
    const show=route==='air';
    flow[2].update(p.elapsed*1.24,show?(s.cool&&p.powered?1:.31):0);
    flow[3].update(p.elapsed*1.36,show?(s.oxygen&&!s.reserve&&p.oxygen?1:.22):0);
    flow[4].update(p.elapsed*1.36,show?(s.oxygen&&s.reserve&&p.oxygen?1:.19):0);
    flow[5].update(p.elapsed*1.22,show?(p.gasFeed>.001?1:p.tankPSI>=1.49?.621:.21):0);
    const lit={runLamp:true,holdLamp:s.hold,scanLamp:s.radar||s.image,txLamp:s.vhf,navLamp:s.navPower&&s.align};
    for(const [k,w]of Object.entries(lit))b.m[k].emissiveIntensity=p.powered&&(w||s.test)?1.67:0;
  }};
}
