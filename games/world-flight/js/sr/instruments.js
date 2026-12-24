import {T,vec,PI,TAU,sin,cos,clamp,mix,group,sides,circular,rings,sample} from './shape.js';
import {counters} from './counter.js';
import {bezelPlate,rubbed,glassFinish,dialGlass} from './bezel.js';
import {directors} from './director.js';
import {density,fields,total} from './systems.js';
import {bone,coral,straw,dark,amber,letter,sheet,ring,blockPrint,dialFace,rimShade,needles,path,azimuth} from './graphics.js';

const degree=180/PI,knots=1.943844,feet=3.28084,lb=2.20462;
const fixed=(value,n=3)=>String(Math.round(Math.max(0,value))).padStart(n,'0');
const hdg=p=>(Math.round(p.air.heading*degree)+3600)%360;
export const ias=p=>p.air.speed*knots*Math.sqrt(density(p.air.alt)/1.225);
const active=p=>p.powered;
function definition(text,units,range,major,fn,tuning={}){
  return {text,units,range,major,fn,arc:1.614,base:-.807,...tuning};
}
const dial={
  speed:definition('IAS','KNOTS|x 100',[0,800],8,ias,{ratio:100,base:.233,arc:1.714,minor:10,index:['','1','2','3','4','5','6','7','8']}),
  mach:definition('MACH','NUMBER',[0,4],8,p=>p.air.mach,{digits:1,minor:5,red:[.82,1]}),
  alt:definition('ALT','1000 FT',[0,1000],10,p=>p.air.alt*feet%1000,{ratio:100,base:0,arc:2,wrap:true,extra:p=>p.air.alt*feet%10000/10000*TAU}),
  climb:definition('IVSI','VERTICAL|SPEED',[-8,8],8,p=>p.air.vs*feet*.06,{base:-1.271,arc:1.54,index:[8,6,4,2,0,2,4,6,8]}),
  alpha:definition('ANGLE','OF ATTACK',[-5,20],5,p=>p.air.alpha*degree,{base:-.61,arc:.546,red:[.796,.821]}),
  g:definition('G','ACCEL',[-2,5],7,p=>p.air.g,{red:[.72,1],track:[.29,.56]}),
  clock:definition('TIME','MIN • SEC',[0,60],12,p=>(p.clock/60)%60,{base:0,arc:2,wrap:true,index:[12,1,2,3,4,5,6,7,8,9,10,11],extra:p=>p.clock*TAU/60}),
  cabin:definition('CABIN','ALTITUDE',[0,50],10,p=>p.cabinAlt*feet*.001,{red:[.62,1]}),
  dc:definition('D C','VOLTS',[0,40],8,p=>p.bus,{track:[.61,.753]}),
  amps:definition('D C','AMPERES',[0,200],8,p=>p.amps),
  heat:definition('COMP INLET','',[0,500],10,p=>p.engines[0].cit,{red:[.807,.828],index:['0','','100','','200','','300','','400','','500']}),
  skin:definition('TEMP','SKIN  °C',[0,400],8,p=>p.skin,{red:[.85,1]}),
  fuel:definition('FUEL','LB  x 1000',[0,90],9,p=>(p.sw.gauge?p.tanks[p.sw.gauge-1]:p.fuel)*lb*.001,{yellow:[0,.078]}),
  cg:definition('C G','PERCENT',[15,29],7,p=>21+(p.cg-20.1)*2,{track:[.247,.75]}),
  fuelTemp:definition('FUEL','TANK   °C',[-50,150],10,p=>p.fuelHeat,{red:[.80,1]}),
  nitrogen:definition('LITERS','LIQ|NITROGEN',[0,110],11,p=>p.ln2[0],{yellow:[0,.17],extra:p=>PI*(-.807+1.614*p.ln2[1]/110)}),
  ox:definition('OXY','LIQ   L',[0,10],10,p=>p.lox[p.sw.reserve?2:0],{yellow:[0,.2],extra:p=>PI*(-.807+1.614*p.lox[1]/10)}),
  align:definition('ANS','ALIGN',[0,100],10,p=>100*p.alignment),
  exp:definition('FILM','FRAMES',[0,999],10,p=>p.photos%1000,{ratio:100}),
  ramp:definition('TRIM','PITCH',[-1,1],8,p=>p.trim,{digits:1,track:[.43,.57]}),
  room:definition('AIR','CABIN  °C',[-40,80],6,p=>p.cabin),
};
for(let i=0;i<2;i++){
  const source=k=>p=>p.engines[i][k];
  Object.assign(dial,{
    ['rpm'+i]:definition('RPM','PERCENT',[0,110],11,p=>p.engines[i].n*100,{base:0,arc:1.799,minor:5,index:['0',10,20,30,40,50,60,70,80,90,'100',''],red:[.918,.952]}),
    ['egt'+i]:definition('EXH','TEMP °C',[0,1000],10,source('egt'),{ratio:100,red:[.839,1]}),
    ['oil'+i]:definition('OIL','PSI',[0,100],10,source('oilP'),{track:[.33,.79],yellow:[0,.22]}),
    ['flow'+i]:definition('FUEL FLOW','1000 LB / HR',[0,50],10,p=>p.engines[i].flow*lb*3.6,{base:.244,arc:1.54}),
    ['hyd'+i]:definition('HYD','PSI x 1000',[0,4],8,p=>p.engines[i].pressure*.001,{track:[.675,.86],digits:1}),
    ['surf'+i]:definition('SURF CONT','PSI x 1000',[0,4],8,p=>p.engines[i].surfaceP*.001,{track:[.675,.86],digits:1}),
    ['spike'+i]:definition('SPIKE','AFT   IN',[0,30],6,p=>p.engines[i].spike*26),
    ['door'+i]:definition('BYPASS','FWD  DOOR',[0,100],10,p=>100*p.engines[i].door),
    ['shots'+i]:definition('IGN','SHOTS',[0,16],8,source('shots'),{red:[0,.125]})
  });
}
// A spec consists of a panel-space centre in metres and a flange radius.
const pilot=[
  ['att',0,.737,.070],['course',0,.588,.068],['alpha',-.057,.855,.028],['standby',.015,.866,.045],['clock',.104,.828,.032],
  ['speed',-.129,.723,.049],['alt',.126,.724,.051],['climb',.122,.589,.048],['mach',-.126,.589,.047],
  ['heat',-.226,.72,.034],['skin',-.301,.633,.028],['cabin',-.212,.597,.031],
  ['rpm0',.212,.712,.029],['rpm1',.275,.712,.029],['egt0',.211,.603,.031],['egt1',.276,.603,.031],
  ['spike0',-.223,.493,.031],['spike1',-.151,.493,.031],['door0',-.081,.493,.029],['door1',-.017,.493,.029],
  ['surf0',.092,.394,.027],['surf1',.15,.394,.027],['hyd0',.092,.329,.027],['hyd1',.15,.329,.027],
  ['flow0',.211,.463,.031],['flow1',.276,.463,.031],['oil0',.211,.394,.031],['oil1',.276,.394,.031],
  ['shots0',.211,.531,.031],['shots1',.276,.531,.031],
  ['fuel',.362,.563,.047],['cg',.346,.467,.036],['nitrogen',.397,.49,.022],['fuelTemp',.343,.391,.032],
  ['dc',-.377,.496,.032],['amps',-.307,.486,.031],['ox',-.362,.565,.031],
  ['ramp',.129,.473,.033],['g',-.244,.416,.026]
];
const aft=[['alt',-.264,.844,.046],['speed',-.164,.844,.044],['att',0,.918,.057],['course',.147,.86,.054],
 ['mach',.266,.824,.045],['clock',-.076,.844,.029],['cabin',-.349,.735,.038],['room',-.265,.735,.038],
 ['ox',-.349,.641,.037],['nitrogen',-.264,.641,.037],['dc',.259,.72,.037],['amps',.345,.72,.037],
 ['fuel',.263,.617,.044],['align',.349,.625,.037],['exp',.309,.532,.035],['g',-.292,.533,.036]];
export function gauges(b,input){
  const plates=sheet(b,'Etched dials',6,6,392);
  const live=directors(b,input),wheels=counters(b),flags=[];
  const readers=[],positions=[];
  b.m.dialWindows=glassFinish();
  function dialAt(g,[id,y,z,r],list,rear){
    const key=id.replace(/[01]$/,''),data=dial[id],n=b.lite?28:r>.04?73:49;
    const d=r<.034?.0114:.017;
    const flange=(key,shape)=>b.add(g,key,rings(shape.map(([x,R])=>[x*d,R*r]),n).translate(0,y,z));
    const finished=!b.flight||b.desk;
    if(finished)bezelPlate(b,g,y,z,r,key);
    if(!b.flight){
      const back=rear?.047:.082;
      b.rod(g,'forged',[-back,y,z],[-.018,y,z],r*.727,r*.753,16);
      b.rod(g,'dark',[-back-.004,y,z],[-back+.008,y,z],r*.779,r*.779,16);
      b.rod(g,'brass',[-back-.028,y,z],[-back,y,z],r*.159,r*.317,9);
    }
    positions.push({id,y,z,r,rear});
    if(live.fit(g,id,y,z,r,rear))return;
    if(key==='mach'&&!rear){
      wheels.computer(g,y,z,r,ias);return;
    }
    const darkened=['clock','oil','alt','speed','rpm'].includes(key);
    flange(darkened?'blackPaint':'inspection',[[.054,.811],[.12,.969],[.226,1],[.57,.996],[.63,.946],[.873,.921],[.944,.882],[.927,.805],[.18,.803]]);
    if(finished){
      flange('mag',[[.689,.927],[.706,.936],[.719,.918]]);
      flange('rimDark',[[.89,.911],[.936,.903],[.961,.898],[.961,.865],[.954,.855]]);
      rubbed(b,g,y,z,.868*r,.961*d,y+z,.027*r,darkened?1:.65);
      if(darkened)flange('fastCap',[[.927,.914],[.944,.914],[.946,.902]]);
    }
    flange('seal',[[.948,.879],[.986,.858],[.978,.80],[.8,.79]]);
    flange('steel',[[.912,.818],[.918,.799],[.704,.799]]);
    if(finished)dialGlass(b,g,d*.821,y,z,r*.798,n);
    const at=[.31*d,y,z];
    if(key==='egt'){
      const tile=plates.tile(key,c=>{
        ring(c,0,0,208,'#141518');letter(c,'EGT  °C',0,1,34,bone,134);
        for(const s of sides){
          path(c,[[s*69,37],[s*69,112]],'#6c6865',6);
          path(c,[[s*91,52],[s*91,96]],'#5e5a59',4);
        }
      });
      plates.place(g,tile,at,1.735*r,1.735*r,0,n);
      wheels.aperture(g,[at[0],y,z+.325*r],.289*r,3,data.fn);
      const flag=group(g,'EGT OFF',.005,y,z-.468*r);
      flags.push(flag);
      const f=plates.tile('off',c=>{
        c.fillStyle='#cc3f27';c.fillRect(-216,-216,432,432);
        letter(c,'OFF',0,11,336,'#1f0903',369);
      });
      plates.place(flag,f,[0,0,0],r*.487,r*.211);
      return;
    }
    const idx=plates.tile(key,c=>{dialFace(c,data,key,b.desk);if(b.desk)rimShade(c)});
    plates.place(g,idx,at,r*1.735,r*1.735,0,n);
    const f=p=>clamp((data.fn(p)-data.range[0])/(data.range[1]-data.range[0]));
    const Y=key==='alpha'?y+r*.255:y,Z=key==='alpha'?z-r*.121:z;
    const kind=key==='alpha'?'alpha':key==='alt'?'alt':key==='rpm'||key==='heat'?'broad':key==='speed'||key==='flow'||key==='climb'?'saber':'';
    const add=(h,R,style,func,tint)=>{
      list.push({r:r*R,at:[d*h,Y,Z],a:func,kind:style,tint,depth:d*(.319-h)});
    };
    if(key==='fuel'||key==='flow'){
      const fuel=key==='fuel';
      wheels.aperture(g,[at[0]-.00031,y,z+r*(fuel?-.368:.396)],r*.181,5,p=>data.fn(p)*1000,false);
    }
    const alt=key==='alt',clock=key==='clock';
    add(.636,.842,kind,p=>PI*(data.base+data.arc*f(p)));
    if(data.extra)add(.551,clock?.836:alt?.573:.635,clock?'seconds':'stub',data.extra,clock?'#d5543d':'#ece9d9');
    if(alt)add(.473,.854,'flag',p=>p.air.alt*feet%100000/100000*TAU);
    b.rod(g,'blackPaint',[.31*d,Y,Z],[d*.691,Y,Z],r*.125,r*.096,19);
    b.rod(g,'plateLip',[d*.689,Y,Z],[d*.719,Y,Z],r*.088,r*.084,22);
    b.rod(g,'fastCap',[d*.717,Y,Z],[d*.744,Y,Z],r*.059,r*.047,10);
    if(b.micro||b.desk){
      b.rod(g,'seal',[d*.73,Y,Z],[d*.758,Y,Z],r*.035,r*.028,11);
      for(const s of sides){
        const theta=s*.707*PI,a=y+r*.735*cos(theta),h=z+r*.735*sin(theta);
        if(key==='alt'||key==='speed'||key==='clock'||key==='alpha'||key==='rpm')continue;
        b.rod(g,'fastCap',[.277*d,a,h],[.35*d,a,h],.00069,.00056,9);
      }
    }
  }
  function place(g,rear){
    for(const _ of placing(g,rear));
    return g;
  }
  function* placing(g,rear){
    const list=[];
    wheels.begin(g);
    for(const row of rear?aft:pilot){dialAt(g,row,list,rear);yield}
    wheels.end();
    const update=needles(g,list,b);
    readers.push({rear,g,update});
  }
  function update(p,v){
    const k=p.powered&&p.sw.light?p.sw.brightness:0;
    for(const {g,update}of readers)if(g.visible)update(p,.847+k*.498);
    plates.mat.emissiveIntensity=.126+.495*k;
    live.update(p,k);wheels.update(p,k);
    for(const flag of flags)flag.visible=!p.powered;
  }
  return {place,placing,plates,live,update,positions};
}
// The rear station is a separate live surface. Its survey view is generated
// locally and intentionally schematic. Airspeed and heading come from the
// same air data computer as the pilot's instruments.
function survey(c,p){
  const s=p.sw,on=p.powered&&s.scope,bright=s.brightness*.36+.64;
  c.fillStyle='#0c1311';c.fillRect(-213,-213,426,426);
  if(!on)return;
  const tint='#b8f6bd',green='#73ea94';
  c.globalAlpha=bright;
  c.fillStyle='#143026';c.fillRect(-207,-204,414,408);
  if(!s.rsoTest&&s.pages===0){
    const at=p.elapsed;
    c.save();
    c.translate(0,1);c.beginPath();c.arc(0,0,171,0,TAU);c.clip();
    let seed=233;
    for(let j=0;j<=140;j++){
      const x=-184+j*2.58;
      for(let k=0;k<87;k++){
        seed=Math.imul(1664525,seed)+1013904223>>>0;
        const y=-169+k*3.89;
        const q=sin(x*.052+sin(y*.018)*3)+cos(y*.034+sin(x*.088))*.75+sin((x+y)*.192)*.35;
        if(q<.162||!s.radar)continue;
        const alpha=.18*(q+.7)*(seed/4294967296);
        c.fillStyle='rgba(133,249,165,'+alpha+')';c.fillRect(x,y,3,4);
      }
    }
    if(s.radar){
      const sweep=at*1.47;
      c.save();c.rotate(sweep);
      const glow=c.createLinearGradient(-76,0,0,0);
      glow.addColorStop(0,'#8cfa9500');glow.addColorStop(.97,'#8cfa954a');glow.addColorStop(1,'#aaff9380');
      c.beginPath();c.moveTo(0,0);c.arc(0,0,182,-PI*.68,-PI*.5);c.closePath();c.fillStyle=glow;c.fill();
      path(c,[[0,0],[0,-180]],tint,1.5);c.restore();
    }
    for(let k=1;k<5;k++)ring(c,0,0,k*42,'#448766',1.37);
    for(let j=0;j<24;j++)azimuth(c,TAU*j/24,j%3?161:22,170,'#559876',1.2);
    path(c,[[-8,7],[0,-11],[8,7],[0,3],[-8,7]],tint,1.6);
    c.restore();
    if(!s.radar)letter(c,'RADAR  STBY',0,55,17,tint);
  }else if(!s.rsoTest&&s.pages===1){
    for(let j=0;j<21;j++)ring(c,-55,42,32+j*12,'#27583f',1);
    let n=597;
    for(let j=0;j<160;j++){
      n=(Math.imul(n,1664525)+1013904223)>>>0;
      const x=(n/4294967296-.5)*346;
      n=(Math.imul(n,1664525)+1013904223)>>>0;
      const y=(n/4294967296-.5)*312;
      ring(c,x,y,j%7?.791:2.04,green);
      if(j%38===0)ring(c,x,y,9,tint,1);
    }
    path(c,[[-26,0],[26,0]],green,1.7);path(c,[[0,-27],[0,27]],green,1.7);
    letter(c,s.navPower&&s.align?'TRACK   '+fixed(p.alignment*100)+' %':'ANS   STBY',0,119,20,tint);
  }else if(!s.rsoTest&&s.pages===2){
    for(let j=0;j<39;j++){
      const phase=TAU*j/39;
      const x=176*sin(phase);path(c,[[x,-156],[.32*x,157]],'#25603b',1.6);
    }
    for(let j=0;j<14;j++)path(c,[[-167,-149+22*j],[167,-149+22*j]],'#2b6a47',1);
    const x=sin(TAU*p.scan)*161;
    path(c,[[x,-151],[x,166]],tint,2.66);
    letter(c,'O B C',0,-74,25,tint);
    letter(c,s.image?'FRAME  '+fixed(p.photos,5):'CAMERA   OFF',0,62,21,tint);
    if(p.flash>0){c.fillStyle='rgba(167,248,166,'+p.flash*.3+')';c.fillRect(-185,-165,370,332)}
  }else if(!s.rsoTest){
    const raw=['NAV     '+(s.navPower?fixed(p.alignment*100)+' %':'OFF'),'REC    '+(s.record?fixed(p.data,5)+' FT':'OFF'),'FILM    '+fixed(p.photos,5),
      'OXY     '+fixed(p.oxygen)+' %','BUS     '+p.bus.toFixed(1)+' V','RADIO      '+(s.vhf?'CH '+fixed(p.channel,2):'OFF')];
    raw.forEach((text,j)=>letter(c,text,0,-121+j*48,23,tint,322,600,'monospace'));
  }else{
    for(let j=0;j<15;j++)for(let k=0;k<15;k++){
      const v=(j+k)%2;
      c.fillStyle=v?'#6ad983':'#36714d';c.fillRect(-158+21*j,-158+21*k,20,20);
    }
  }
  c.fillStyle='#b9ffcc0d';for(let j=-205;j<208;j+=4)c.fillRect(-205,j,410,1.75);
  letter(c,s.rsoTest?'DISPLAY TEST':['SURVEY','STELLAR','CAMERA','SYSTEMS'][s.pages],-124,-187,17,tint,121);
  letter(c,fixed(hdg(p))+'°',151,-187,18,tint,77);
  letter(c,'M '+p.air.mach.toFixed(2)+'     '+fixed(p.air.alt*feet,5)+' FT    '+fixed(p.clock,4),0,187,17,tint,352);
}
export function glassDisplays(b){
  const sheet1=sheet(b,'RSO scope',1,1,604);
  const scope=sheet1.tile('rso',()=>{});
  let time=-1;
  return {
    place(g,rear){
      if(rear){
        b.cover(g,'dash',[.018,0,.619],[.099,.387,.364],.019);
        b.cover(g,'rubber',[.064,0,.619],[.048,.366,.333],.019);
        b.box(g,'graphite',[.082,0,.619],[.017,.324,.297]);
        sheet1.place(g,scope,[.091,0,.619],.311,.288,0);
        const gl=new T.PlaneGeometry(.317,.293).rotateY(PI/2).rotateX(PI/2).translate(.093,0,.619);
        b.add(g,b.m.dialWindows,gl);
        for(const s of sides){
          b.box(g,'blackPaint',[.105,s*.164,.62],[.065,.013,.322]);
          b.box(g,'mag',[.094,s*.175,.63],[.021,.011,.314]);
          for(let j=0;j<5;j++)b.bolt(g,[.106,s*.176,.503+.063*j],[1,0,0],.0043);
        }
        b.box(g,'blackPaint',[.109,0,.779],[.077,.34,.013]);
      }
    },
    update(p,v){
      const light=p.powered&&p.sw.light?p.sw.brightness:0;
      sheet1.mat.emissiveIntensity=p.powered&&p.sw.scope?.71+.231*light:0;
      const active=v.mode==='cockpit'&&v.rear||v.mode==='cutaway'||p.rear>.2;
      if((active||time<0)&&(Math.abs(p.elapsed-time)>(b.lite?.172:.087)||time<0)){
        time=p.elapsed;sheet1.tile('rso',c=>survey(c,p),true);
      }
    }
  };
}
