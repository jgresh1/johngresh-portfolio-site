import {T,group,vec,PI,TAU,cos,sin,clamp,mix,step,sides,sample,circular,blend} from './shape.js';
import {edgeWear,rubbed} from './bezel.js';
import {flushHead} from './retainers.js';
import {sheet,blockPrint,bone,straw,amber,coral,letter,ring,path,azimuth} from './graphics.js';
import {keys} from './systems.js';
import {pumps} from './transfer.js';

import {zone,throwAngle,quad,quadZ,tilt} from './pose.js';
export {zone};
export const positions=(rear,k)=>rear?(k<0?zone.rearL:zone.rearR):k<0?zone.left:zone.right;
const typeOf=k=>k.startsWith('start')||k.startsWith('reset')||['up','down','trimUp','trimDn','trimZero','cameraTest'].includes(k)?'press':
  ['pages','gauge','brightness','vol','temp','vent','bypass0','bypass1'].includes(k)?'dial':'switch';
const alertKey=k=>k.startsWith('fire')||k==='master'||k==='gear';
const clamp01=x=>clamp(x,0,1);
export function levers(b){
  const items=[],animations=[],legends=sheet(b,'Engraved switch legends',13,13,160,'letters');
  const lamps=[],lampsM={},wear=edgeWear(b);
  for(const [name,color,light] of [['emerald',0x19462a,0x58f183],['gold',0x78411a,0xff9123],['ruby',0x7e1711,0xf62810]]){
    lampsM[name]=[0,1].map(on=>new T.MeshStandardMaterial({color,roughness:.159,metalness:.219,emissive:light,emissiveIntensity:on?1:0}));
  }
  const amberTrim=b.m.amberTrim=b.m.brass.clone();amberTrim.color.setHex(0xbe5d22);
  const register=(node,k,rear,view,point=[0,0,0],size=.02,kind='switch',label=keys[k])=>{
    const center=group(node,'Pick • '+label,...point);
    const item={node,k,rear,view,center,size,kind,label};
    items.push(item);return item;
  };
  function word(g,title,pt,w,h,top=false,color=bone){
    const rows=title.split('|');
    const idx=legends.tile(title+color,c=>{
      const size=181/rows.length;
      blockPrint(c,rows,0,0,size,386,color);
    });
    legends.place(g,idx,pt,w,h*2,top?1:0);
  }
  function plate(g,top,center,w,h,title='',key='blackPaint'){
    const [x,y,z]=center;
    const location=(u,v,offset)=>top?[x-v,y+u,z+offset]:[x+offset,y+u,z+v];
    const ext=(d,a,c)=>top?[c,a,d]:[d,a,c];
    const normal=top?[0,0,1]:[1,0,0];
    b.cover(g,'joint',location(0,0,-.00376),ext(.0059,w+.0011,h+.0013),.00197);
    b.cover(g,key,location(0,0,-.0025),ext(.0068,w,h),.00191);
    if(!b.flight||b.desk)for(const s of sides){
      wear(g,location(0,s*(h*.5-.009),.000975),w-.006,.013,top,s>0?0:PI);
      wear(g,location(s*(w*.5-.009),0,.000975),h-.005,.013,top,-s*PI*.5);
      for(const d of sides){
        const u=s*(w*.5-.008),v=d*(h*.5-.008);
        const P=location(u,v,.00132);
        b.rod(g,'mag',location(u,v,.00089),P,.00462,.00434,16);
        flushHead(b,g,P,normal,.00344,17*x+27*z+s*3.75+d,'fastCap');
      }
    }
    if(title)word(g,title,location(0,h*.5-.011,.0016),Math.min(w-.032,.009*title.length),.009,top,straw);
    return location;
  }
  function add(g,key,label,pos,rear,view,kind=typeOf(key),small=1){
    const top=view==='left'||view==='right';
    const [x,y,z]=pos;
    const at=(d,v=0,u=0)=>top?[x-v,y+u,z+d]:[x+d,y+u,z+v];
    const f=kind==='dial',q=small;
    const cap=f?.0157:.0091;
    const r=q*cap;
    const stem=at(.008*q);
    const knob=group(g,keys[key],...stem);
    if(kind!=='press'){
      b.rod(g,'seal',at(.0005),at(.003*q),r*1.216,r*1.222,14);
      b.rod(g,'steel',at(.003*q),at(.006*q),r*1.117,r*1.112,f?16:6);
      b.rod(g,'machined',at(.006*q),at(.008*q),r*.831,r*.801,16);
      if((b.micro||b.desk)&&!f){
        b.rod(g,'fastCap',at(.0074*q),at(.00792*q),r*.814,r*.843,16);
        b.rod(g,'seal',at(.0078*q),at(.0081*q),r*.705,r*.641,17);
        b.rod(g,'titanium',at(.0057*q),at(.0061*q),r*.952,r*.942,18);
        for(const sign of sides){
          b.rod(g,'mag',at(.00297*q,0,r*sign*.908),at(.00333*q,0,r*sign*.908),.00145,.00124,7);
        }
      }
    }
    const color=alertKey(key)?'fire':'nickel';
    const dir=(length,h=0,u=0)=>top?[-h,u,length]:[length,u,h];
    let target=dir(.018*q);
    if(f){
      b.rod(knob,'dash',dir(-.002),dir(.021*q),r,r*.927,22);
      b.rod(knob,'mag',dir(.021*q),dir(.0219*q),r*.807,r*.804,21);
      b.rod(knob,'black',dir(.0219*q),dir(.0227*q),r*.71,r*.685,21);
      b.join(knob,'cream',dir(.023*q,0),dir(.023*q,r*.84),.002,.001);
      if(!b.flight||b.desk)circular(b.lite?10:18,a=>{
        const path=l=>dir(l,q*cap*.978*sin(a),q*cap*.978*cos(a));
        b.rod(knob,'rubber',path(.002),path(.018*q),.0011,.0011,5);
      });
      for(let j=0;j<11;j++){
        const a=(j-5)*.46,to=d=>at(.0019,d*cos(a),d*sin(a));
        b.join(g,'cream',to(r*1.23),to(r*(j%5?1.337:1.459)),.0011,.00051);
      }
      target=dir(.023*q);
      animations.push(p=>{
        const v=p.sw[key],val=key==='pages'||key.startsWith('bypass')?v/3:key==='gauge'?v/8:v;
        if(top)knob.rotation.z=(.5-val)*4.6;else knob.rotation.x=(.5-val)*4.6;
      });
    }else if(kind==='press'){
      b.rod(g,'seal',at(.001),at(.008),r*1.233,r*1.239,14);
      b.rod(g,'steel',at(.008),at(.011),r*1.213,r*1.182,16);
      const face=key.startsWith('start')?'fire':key.startsWith('reset')?'yellow':'black';
      b.rod(knob,face,dir(0),dir(.008),r,r*.884,20);
      b.bead(knob,face,dir(.008),r*.884,top?[1,1,.308]:[.308,1,1]);
      target=dir(.01);
      animations.push(p=>{
        const pushed=p.pressed===key&&p.elapsed-(p.lastPress||0)<.192;
        knob.position.set(...at((pushed?.005:.008)*q));
      });
    }else{
      b.bead(g,'mag',stem,.0062*q);
      b.rod(knob,'machined',dir(-.001),dir(.021*q),.0031*q,.0038*q,12);
      b.rod(knob,color,dir(.015*q),dir(.028*q),.0044*q,.0047*q,12);
      if(b.micro){
        b.rod(knob,'steel',dir(.0138*q),dir(.0162*q),.00373*q,.00448*q,16);
        b.rod(knob,color,dir(.0279*q),dir(.0291*q),.00471*q,.00393*q,16);
        b.rod(knob,key==='master'?'fire':'fastCap',dir(.029*q),dir(.02929*q),.00374*q,.00314*q,16);
        b.rod(knob,'machined',dir(.02929*q),dir(.0294*q),.00237*q,.00219*q,12);
      }else b.bead(knob,color,dir(.028*q),.0047*q,top?[1,1,.48]:[.48,1,1]);
      target=dir(.022*q);
      animations.push(p=>knob.rotation.y=(p.sw[key]?-1:1)*.51);
      if(key.startsWith('fire')){
        for(const u of sides){
          const pts=[at(.001,-.022,u*.012),at(.026,-.021,u*.012),at(.028,.022,u*.012),at(.001,.022,u*.012)];
          b.wire(g,'red',pts,.0023,7,11);
        }
      }
    }
    if(label){
      // (on a flat console the pilot looks down from behind: a lever that is on would lean over a name beyond it)
      const dy=(top?-1:1)*(f?.029*q:kind==='press'?.0187*q:.0248*q);
      word(g,label,at(.0018,dy),Math.min((f?.05:.038)*q,(label.length+1)*.0064*q),.0088*q,top,alertKey(key)?'#f0ba93':bone);
    }
    if((!b.flight||b.desk)&&kind==='switch'&&top){
      for(const d of sides)b.join(g,'cream',at(.00135,d*r*1.25,r*1.031),at(.00135,d*r*1.25,r*1.39),.001,.0003);
      b.rod(g,'seal',at(.008*q),at(.009*q),r*.626,r*.573,13);
    }
    register(knob,key,rear,view,target,(f?.024:.019)*q,kind);
  }
  function lamp(g,tint,label,y,z,fn,r=.0091,dy=-1){
    const n=group(g,'Lamp '+label,.0085,y,z);
    b.rod(g,'seal',[.001,y,z],[.007,y,z],r*1.37,r*1.31,22);
    b.rod(g,'mag',[.006,y,z],[.01,y,z],r*1.23,r*1.161,17);
    b.bead(n,lampsM[tint][0],[.001,0,0],r,[.715,1,1]);
    if(b.micro||b.desk){
      b.rod(g,'joint',[.00982,y,z],[.01073,y,z],r*1.179,r*1.129,24);
      b.rod(g,'fastCap',[.01065,y,z],[.01117,y,z],r*1.17,r*1.11,24);
      b.rod(g,'seal',[.01113,y,z],[.01142,y,z],r*1.078,r*1.063,24);
      rubbed(b,g,y,z,r*1.073,.01119,y*30+z,r*.046,.4);
    }
    lamps.push({n,tint,fn});
    if(label)word(g,label,[.004,y,z+dy*(r+.007)],r*3.22,.0079,false);
  }
  function gearHandle(g){
    const at=[.012,-.382,.378];
    plate(g,false,[.002,-.382,.364],.086,.137);
    plate(g,false,[.001,-.303,.369],.068,.141);
    b.cover(g,'plateLip',[.004,-.382,.378],[.007,.033,.092],.003);
    b.cover(g,'joint',[.0069,-.382,.378],[.005,.025,.085],.002);
    for(const s of sides){
      b.box(g,'rimDark',[.0097,-.382+s*.008,.378],[.0017,.0048,.078]);
      b.box(g,'seal',[.0097,-.382,.378+s*.024],[.0019,.0168,.032]);
    }
    const pivot=group(g,'Gear selector',...at);
    b.rod(pivot,'fastCap',[0,-.011,0],[0,.011,0],.0092,.0092,16);
    b.rod(pivot,'steel',[0,0,0],[.048,0,0],.005,.0061,18);
    b.rod(pivot,'mag',[.034,0,0],[.043,0,0],.008,.0071,16);
    const roll=(m,a,c,r,h=r)=>b.rod(pivot,m,[.054,a,0],[.054,c,0],r,h,32);
    roll('rubber',-.0093,.0093,.0183);
    for(let k=-2;k<=2;k++)roll('blackPaint',.0037*k-.00152,.0037*k+.00152,.01898);
    for(const d of sides){
      roll('rubber',d*.0093,d*.012,.0184,.016);
      roll('fastCap',d*.012,d*.0131,.0128,.011);
      roll('titanium',d*.0131,d*.0134,.0109,.0104);
      roll('plateLip',d*.0134,d*.0139,.00694,.00578);
      roll('steel',d*.0139,d*.0144,.00371,.0033);
      if(b.micro)circular(6,a=>{
        const p=h=>[.054+.00877*cos(a),d*h,.00877*sin(a)];
        b.rod(pivot,'joint',p(.0132),p(.01358),.00117,.00109,8);
      });
      word(g,d>0?'UP':'DN',[.004,-.408,.377+d*.036],.014,.009);
    }
    word(g,'LDG  GEAR',[.004,-.382,.312],.042,.0086);
    register(pivot,'gear',false,'panel',[.054,0,0],.025,'lever');
    animations.push(p=>pivot.rotation.y=p.sw.gear?.65:-.65);
    for(let j=0;j<3;j++)lamp(g,'emerald',['L','N','R'][j],-.382+(j-1)*.027,.447,p=>p.gear>.987,.0086,1);
    add(g,'nws','NOSE STEER',[.002,-.303,.402],false,'panel','switch',.872);
    add(g,'anti','ANTI SKID',[.002,-.303,.354],false,'panel','switch',.872);
    lamp(g,'gold','UNLK',-.303,.319,p=>p.gear>.01&&p.gear<.99,.0069);
  }
  function chute(g){
    const hang=group(g,'Brake chute',.007,-.292,.692);
    b.rod(g,'black',[0,-.292,.692],[.024,-.292,.692],.014);
    b.rod(hang,'nickel',[0,0,0],[.04,0,0],.006);
    b.cover(hang,'yellow',[.042,0,0],[.022,.073,.018],.006);
    word(hang,'DRAG  CHUTE',[.0531,0,0],.064,.009,false,'#1a1a18');
    register(hang,'chute',false,'panel',[.044,0,0],.031,'lever');
    animations.push(p=>hang.position.x=.007+.044*p.chute);
  }
  function sidePanel(g,s,rear){
    const view=s<0?'left':'right';
    const loc=positions(rear,s);
    const ext=rear?.704:1.012,W=rear?.176:.198;
    const lib=group(g,rear?'Aft '+view:'Pilot '+view,...loc);
    lib.rotation.x=tilt*s;
    b.cover(lib,'grey',[0,0,-.093],[ext+.012,W+.017,.183],.014);
    b.box(lib,'dash',[0,0,-.005],[ext,W,.009]);
    const strip=(x,w,title,rows)=>{
      const origin=plate(lib,true,[x,0,.001],W-.009,w-.006,title);
      const space=(w-.023)/rows.length;
      for(const [i,values]of rows.entries()){
        const y=(w-.023)*.5-(i+.5)*space-.003;
        for(const [j,item]of values.entries()){
          if(!item)continue;
          const [key,label]=item.split(':');
          const u=(j-(values.length-1)/2)*(W-.019)/values.length;
          add(lib,key,label,origin(u,y,.0015),rear,view,undefined,values.length===4?.828:.942);
        }
      }
    };
    if(!rear&&s<0){
      strip(-.342,.211,'ENGINE START',[
        ['master:BATT','cart:EXT PWR','cool:COOL'],['pump0:L PUMP','fuel0:L FUEL','ign0:L IGN'],
        ['pump1:R PUMP','fuel1:R FUEL','ign1:R IGN']
      ]);
      strip(-.155,.159,'STARTER',[
        ['start0:LEFT','start1:RIGHT','sync:LINK'],['bypass0:L AFT','bypass1:R AFT','feed:X FEED']
      ]);
      quadrant(lib);
      strip(.37,.249,'EMERGENCY',[
        ['fire0:L SHUT','fire1:R SHUT'],['hyd0:HYD L','hyd1:HYD R'],['canopy:CANOPY','reserve:O2 STBY']
      ]);
    }else if(!rear){
      strip(-.397,.205,'FLIGHT CONTROLS',[
        ['roll:ROLL','pitch:PITCH','yaw:YAW'],['hold:HOLD','pitot:PITOT','press:PRESS'],['oxygen:OXYGEN','defog:DEFOG','inert:INERT']
      ]);
      strip(-.206,.167,'COCKPIT',[
        ['nav:POS','light:PANEL','landing:LAND'],['brightness:DIMMER','vent:VENT','temp:TEMP']
      ]);
      strip(-.016,.203,'INLET',[
        ['inlet0:L AUTO','inlet1:R AUTO'],['gen0:L GEN','gen1:R GEN'],['reset0:L RESET','reset1:R RESET']
      ]);
      strip(.17,.152,'POWERPLANT',[
        ['limiter0:L TEMP','limiter1:R TEMP','burner0:L A/B','burner1:R A/B'],['comm:ICS','vhf:VHF','test:TEST','dim:DIM']
      ]);
      strip(.371,.238,'FUEL BOOST  /  MAN',Array.from({length:4},(_,j)=>pumps.slice(j*4,j*4+4).map(o=>o.k+':'+o.id)));
    }else if(s<0){
      strip(-.183,.321,'NAVIGATION',[
        ['navPower:NAV','align:STARS'],['scope:SCOPE','rsoTest:TEST'],['pages:PAGE','radar:RADAR'],['timer:CLOCK','resetTime:ZERO']
      ]);
      strip(.158,.359,'MISSION SYSTEMS',[
        ['image:OBC','record:REC'],['cameraTest:EXPOSE','rear:CANOPY'],['light:PANEL','brightness:DIMMER']
      ]);
    }else{
      strip(-.184,.324,'COMMUNICATIONS',[
        ['vhf:VHF','comm:ICS'],['down:CH DN','up:CH UP'],['vol:VOLUME','dim:DIM']
      ]);
      strip(.16,.362,'ENVIRONMENT',[
        ['oxygen:OXYGEN','press:PRESS'],['vent:VENT','temp:TEMP'],['cool:COOL','defog:DEFOG'],['nav:POS','test:TEST']
      ]);
    }
    return lib;
  }
  function quadrant(g){
    const x=quad;
    const c=group(g,'Power quadrant',x,0,quadZ);
    const at=(a,r,y)=>[sin(a)*r,y,cos(a)*r];
    for(const s of sides){
      const base=.041*s,idx=+(s>0);
      for(const [m,a,z]of [['seal',-.039,.039],['mag',-.039,-.012],['mag',.012,.039]]){
        const r=m==='seal'?.164:.168;
        b.grid(c,m,21,1,(u,v)=>at(mix(-.864,.864,u),r,base+mix(a,z,v)));
      }
      for(const d of sides){
        b.grid(c,'blackPaint',21,1,(u,v)=>at(mix(-.864,.864,u),mix(.116,.167,v),base+d*.039));
      }
      for(let i=0;i<14;i++){
        const a=mix(-.626,.626,i/13),y=base+.018*s;
        b.rod(c,i<=2?'orange':'cream',at(a,.168,y),at(a,.168,y+s*(i%3?.008:.016)),.0011,.0011,5);
      }
      const arm=group(c,idx?'Right power lever':'Left power lever',0,base,0);
      b.box(arm,'steel',[0,0,.145],[.032,.014,.173]);
      b.box(arm,'blackPaint',[0,0,.185],[.038,.017,.067]);
      b.cover(arm,'rubber',[0,0,.231],[.061,.067,.067],.016);
      b.cover(arm,'dash',[-.016,0,.253],[.047,.067,.036],.011);
      for(let j=0;j<8;j++)b.box(arm,'blackPaint',[.029,0,.21+j*.0053],[.004,.055,.0019]);
      b.rod(arm,'mag',[0,s*.031,.238],[0,s*.037,.238],.014,.013,15);
      b.rod(arm,'fire',[0,s*.037,.238],[0,s*.041,.238],.01,.009,12);
      word(arm,idx?'R':'L',[-.017,0,.2717],.014,.013,true);
      register(arm,'throttle'+idx,false,'left',[0,0,.239],.04,'throttle');
      animations.push(p=>arm.rotation.y=throwAngle(p.engines[idx].lever));
    }
    for(const d of sides){
      const label=d<0?'MAX   A/B':'IDLE';
      word(g,label,[x+d*.139,.018,.0017],.073,.011,true);
    }
  }


  function panel(g,rear){
    if(!rear){
      gearHandle(g);chute(g);
      for(let i=0;i<2;i++){
        lamp(g,'ruby',i?'R GEN':'L GEN',.206+.073*i,.662,p=>p.engines[i].n<.41||!p.sw['gen'+i],.0095,1);
        lamp(g,'gold',i?'R UNS':'L UNS',-.256+.055*i,.657,p=>p.engines[i].unstart,.0091,1);
        lamp(g,'gold',i?'R FUEL':'L FUEL',.207+.061*i,.322,p=>p.engines[i].feed<4,.009);
        lamp(g,'ruby',i?'R OIL QTY':'L OIL QTY',.207+.061*i,.352,p=>p.engines[i].lube.low,.0074,-1);
      }
      lamp(g,'emerald','RDY',-.177,.805,p=>p.refuel>.988,.008,-1);
      lamp(g,'ruby','OXY',-.094,.81,p=>!p.sw.oxygen||p.oxygen<=0,.0078,-1);
      lamp(g,'gold','A/B',.071,.505,p=>p.engines.some(e=>e.ab>.02),.008,-1.5);
      plate(g,false,[0,.39,.362],.06,.191,'TRANS');
      for(const [i,[key,label]]of [['forward','FWD'],['balance','AUTO'],['aft','AFT']].entries()){
        add(g,key,label,[.002,.396,.398-.049*i],false,'panel','switch',.85);
      }
      add(g,'gauge','TANK',[.002,.341,.319],false,'panel','dial',.89);
      add(g,'door','REFUEL',[.002,-.207,.771],false,'panel','switch',.772);
      add(g,'brake','BRAKES',[.002,-.24,.332],false,'panel','press',.844);
      plate(g,false,[.001,-.129,.387],.165,.121,'STABILITY');
      for(const [i,[key,label]]of [['roll','ROLL'],['pitch','PITCH'],['yaw','YAW']].entries()){
        add(g,key,label,[.002,-.181+.051*i,.397],false,'panel','switch',.913);
      }
      for(const [i,[key,label]]of [['timer','TIME'],['resetTime','ZERO']].entries()){
        add(g,key,label,[.002,-.165+.077*i,.341],false,'panel',undefined,.826);
      }
      add(g,'test','TEST',[.002,.035,.474],false,'panel','switch',.734);
      // Printed dividers on the airframe and engine instrument trays.
      for(const [u,v,y]of [[.313,.702,.174],[.299,.701,.31],[.455,.66,-.264],[.455,.56,-.052],[.535,.706,-.179]]){
        b.box(g,'mag',[.001,y,(u+v)/2],[.003,.0026,v-u]);
      }
      for(const [z,start,end] of [[.659,-.17,.168],[.627,.198,.286],[.513,-.376,-.271],[.501,.053,.164],[.446,-.26,-.021]]){
        b.box(g,'steel',[.001,(start+end)/2,z],[.002,.001+end-start,.0014]);
      }
    }else{
      for(const [i,[key,label]]of [['scope','CRT'],['image','CAM'],['navPower','NAV'],['record','TAPE'],['radar','RADAR']].entries()){
        const y=-.154+.077*i;
        lamp(g,'emerald',label,y,.434,p=>p.sw[key]);
        add(g,key,label,[.002,y,.35],true,'panel','switch',.939);
      }
      for(const [i,[key,label]]of [['pages','PAGE'],['brightness','INTENS'],['cameraTest','SHUTTER'],['rsoTest','TEST']].entries()){
        add(g,key,label,[.002,i<2?-.306:.31,.43-.079*(i%2)],true,'panel');
      }
    }
  }
  return {items,register,word,plate,add,panel,sidePanel,lamp,animations,update(p,v){
    legends.mat.emissiveIntensity=.126+(p.powered&&p.sw.light?.56*p.sw.brightness:0);
    for(const cb of animations)cb(p);
    for(const {n,tint,fn}of lamps){
      const on=p.powered&&(fn(p)||p.sw.test);
      const mat=lampsM[tint][+on];
      mat.emissiveIntensity=on?(p.sw.dim?.56:1.83):0;
      if(n.children[0])n.children[0].material=mat;
    }
  }};
}

