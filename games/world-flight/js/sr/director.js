import {T,group,PI,TAU,D,clamp,sides,cos,sin,rings,decal} from './shape.js';
import {letter,blockPrint,azimuth,path,ring,bone,sheet,sphere} from './graphics.js';
import {flushHead} from './retainers.js';

// The levelling sphere and the compass card move in their bearings.
// Only ink and graduations are textures. No full instrument face needs
// to be uploaded during a turn or a change of pitch.
function globe(b){
  const H=b.lite?450:924;
  const print=decal(2*H,H,(c,w,h)=>{
    c.translate(h,h/2);c.scale(h/180,h/180);
    c.fillStyle='#deddd4';c.fillRect(-181,-91,362,92);
    c.fillStyle='#26262a';c.fillRect(-181,0,362,91);
    // Lay out a pair of hemispheres in longitude and latitude. The
    // horizontal lines curve in perspective as the sphere pitches.
    for(let j=-1;j<=1;j++){
      c.save();c.translate(j*180,0);
      for(const s of sides){
        const color=s<0?'#14171a':'#eee9d7';
        for(let i=1;i<=8;i++){
          const y=s*i*10,k=i%3===0?3:0;
          for(const u of sides)path(c,[[k*u,y],[90*u,y]],color,i%3===0?.69:.43);
          if(i%3===0){
            letter(c,i,-3.41,y,5.79,color,6.84);
            letter(c,'0',3.11,y,5.5,color,4.8);
          }
        }
        path(c,[[-90,s*.37],[90,s*.37]],color,.74);
        for(let x=-75;x<=75;x+=15)path(c,[[x,s*1],[x,s*79]],color,x%30?.174:.298);
        for(let z=5;z<70;z+=5)path(c,[[-1.9,s*z],[1.9,s*z]],color,z%10?.363:.51);
        const txt=s<0?'CLIMB':'DIVE';
        for(const u of sides)letter(c,u<0?txt.slice(0,txt.length===5?3:2):txt.slice(-2),u*7.565,s*17,4.45,color,11.96,700);
        path(c,[[-2,17*s],[2,17*s]],color,.49);
      }
      c.restore();
    }
  },'Attitude sphere');
  print.emissiveMap=print.map;
  print.emissive.setHex(0xffefd9);print.emissiveIntensity=.12;
  print.roughness=.47;print.metalness=.124;
  // by day the pale half was as bright as the clouds outside
  if(b.desk){print.color.setScalar(.62);print.emissive.multiplyScalar(.55)}
  return print;
}
function dialKnob(b,g,tiles,key,label,x,y,z,r,metal='blackPaint'){
  const knob=group(g,key,x,y,z);
  const barrel=(o,m,a,c,R,H=R,n=26)=>b.rod(o,m,[a,0,0],[c,0,0],r*R,r*H,n);
  barrel(knob,'seal',-.003,.001,1.22);
  barrel(knob,'fastCap',.0007,.0029,1.07,1.048);
  barrel(knob,'machined',.0028,.007,.559);
  const face=group(knob,'Adjustment spindle',.009);
  barrel(face,metal,-.004,.004,.884,.96);
  for(let j=0;j<(b.lite?16:28);j++){
    const a=TAU*j/(b.lite?16:28);
    b.rod(face,metal,[-.0037,r*.871*cos(a),r*.871*sin(a)],[.0039,r*.93*cos(a),r*.93*sin(a)],r*.092,r*.092,5);
  }
  barrel(face,'steel',.0039,.00443,.938,.879);
  barrel(face,metal,.00436,.00489,.872,.82);
  const marker=tiles.tile(key,c=>blockPrint(c,label,0,0,69,365));
  tiles.place(face,marker,[.00496,0,0],1.36*r,1.36*r);
  return face;
}
function flightDirector(b,g,y,z,r,small,pilot,kit){
  const {paint,labels,input}=kit;
  const N=b.lite?54:114;
  const R=(m,points)=>b.add(g,m,rings(points.map(([x,a])=>[x*r,a*r]),N).translate(0,y,z));
  const pos=(x,j,k)=>[r*x,y+r*j,z+r*k];
  const arm=group(g,small?'Standby attitude':'Attitude gyro',...pos(-.49,0,0));
  arm.rotation.order='XYZ';
  const sphere=new T.SphereGeometry(.888*r,b.lite?54:112,b.lite?29:61).rotateX(PI/2);
  b.add(arm,paint,sphere);
  // The bowl shadows the edge of the moving ball. The bank index is
  // attached to the roll frame and sits behind the fixed horizon bars.
  R('blackPaint',[[.011,.64],[.073,.91],[.12,.922],[.276,.912],[.311,.883],[.316,.661],[.021,.661]]);
  R('mag',[[.067,.923],[.075,.932],[.091,.932],[.099,.92]]);
  R('plateLip',[[.071,.723],[.092,.666],[.132,.642],[.313,.641]]);
  R('iron',[[.314,.645],[.325,.678],[.325,.838],[.312,.899]]);
  R('inspection',[[.318,.91],[.424,.924],[.513,.883],[.526,.846],[.504,.811],[.31,.815]]);
  R('lockRing',[[.508,.895],[.525,.879],[.533,.864],[.527,.846]]);
  R('seal',[[.526,.849],[.532,.826],[.52,.81],[.483,.804]]);
  R('steel',[[.424,.811],[.445,.815],[.461,.805],[.464,.793]]);
  R('dialWindows',[[.502,.0001],[.501,.22],[.495,.497],[.483,.798]]);
  const bank=group(g,'Bank index',...pos(0,0,0));
  b.grid(bank,'cream',1,1,(u,v)=>[.389*r,.045*r*(u*2-1)*(1-v),(-.678+.109*v)*r]);
  b.box(bank,'fire',[.382*r,0,.659*r],[.021*r,.178*r,.078*r]);
  b.grid(g,'cream',1,1,(u,v)=>pos(.363,.034*(u*2-1)*(1-v),-.789+.101*v));
  for(let j=-7;j<=7;j++){
    const a=j*PI/18,k=j%3===0;
    const Y=(v,x)=>pos(.352+x,v*sin(a),-v*cos(a));
    b.join(g,'cream',Y(.785,0),Y(k?.68:.727,0),r*.014,r*(k?.021:.009),[1,0,0]);
  }
  // Fixed aircraft reference in front of the sphere. A second outline
  // under the pale bars keeps the symbol readable on the light side.
  for(const s of sides){
    const p=(j,k,x)=>pos(x,j*s,k);
    const line=[[.777,0],[.194,0],[.104,-.081],[0,0]];
    for(const [m,x,t]of [['blackPaint',.421,.024],['cream',.439,.01]]){
      for(let j=1;j<line.length;j++)b.rod(g,m,p(...line[j-1],x),p(...line[j],x),r*t,r*t,9);
    }
    b.box(g,'mag',p(.744,0,.397),[.12*r,.116*r,.044*r]);
    b.box(g,'cream',p(.734,0,.459),[.01*r,.116*r,.023*r]);
    for(const t of [-1,1]){
      const a=p(.716,t*.08,.332);
      flushHead(b,g,a,[1,0,0],.018*r,z*s+t,'plateLip');
    }
  }
  const flag=group(g,'Gyro warning',...pos(.415,-.612,-.278));
  flag.rotation.x=.437;
  b.cover(flag,'fire',[0,0,0],[.024*r,.116*r,.254*r],.00089);
  const text=labels.tile('uncage',c=>blockPrint(c,'O|F|F',0,0,111,252,'#200e0a'));
  labels.place(flag,text,[.013*r,0,0],.144*r,.26*r);
  const key=small?'reserveReference':'reference';
  const knob=dialKnob(b,g,labels,key,'PULL|SET',...pos(.105,.742,-.749),.145*r,'blackPaint');
  input.register(knob,key,!pilot,'panel',[.0048,0,0],.017,'dial');
  return (p,k)=>{
    const powered=p.powered;
    flag.visible=!powered;paint.emissiveIntensity=.138+.46*k;
    arm.rotation.x=bank.rotation.x=p.air.bank;
    arm.rotation.y=p.air.theta+(p.sw[key]-.5)*20*D;
    knob.rotation.x=(p.sw[key]-.5)*-PI*1.92;
  };
}
function courseDisplay(b,g,y,z,r,pilot,kit){
  const {scales,labels,numbers,input}=kit;
  const N=b.lite?62:108;
  const R=(m,points)=>b.add(g,m,rings(points.map(([x,a])=>[x*r,a*r]),N).translate(0,y,z));
  const pos=(x,j,k)=>[r*x,y+r*j,z+r*k];
  const hands=new Map();
  for(const [key,s]of [['bearing',-1],['course',1]]){
    const loc=pos(.103,.785*s,-.786);
    const shaft=dialKnob(b,g,labels,key,s<0?'HEADING|SET':'COURSE|SET',...loc,r*.143);
    hands.set(key,shaft);
    input.register(shaft,key,!pilot,'panel',[.005,0,0],.017,'dial');
    const point=pos(.065,s*.778,.758);
    b.cover(g,'fastCap',point,[.078*r,.357*r,.256*r],.0022);
    b.box(g,'seal',pos(.106,s*.778,.758),[.007*r,.327*r,.228*r]);
    numbers.place(g,numbers.tile(key,()=>{}),pos(.112,s*.778,.758),.329*r,.213*r);
  }
  R('blackPaint',[[.023,.655],[.071,.936],[.216,.945],[.298,.897],[.309,.847],[.302,.817],[.098,.816],[.029,.68]]);
  R('mag',[[.169,.951],[.188,.943],[.191,.928]]);
  R('lockRing',[[.299,.89],[.306,.873],[.306,.844]]);
  R('seal',[[.267,.843],[.286,.814],[.281,.803],[.258,.785]]);
  R('dialWindows',[[.278,.0001],[.277,.173],[.272,.399],[.26,.798]]);
  R('graphite',[[.112,0],[.112,.584],[.122,.594],[.173,.594],[.176,.582],[.175,.573],[.166,.562]]);
  R('plateLip',[[.154,.584],[.177,.579],[.18,.569]]);
  R('inspection',[[.158,0],[.158,.57]]);
  const card=group(g,'Compass card',...pos(0,0,0));
  const tile=scales.tile('card',c=>{
    sphere(c,212,b.desk?'#302f2e':'#242321');
    for(let j=0;j<72;j++){
      const q=TAU*j/72,N=j%6===0;
      azimuth(c,q,192,N?169:j%2?183:178,bone,N?4.1:j%2?2.76:3.23);
      if(N){c.save();c.rotate(q);letter(c,['N',3,6,'E',12,15,'S',21,24,'W',30,33][j/6],0,-151,35,bone,52);c.restore()}
    }
    ring(c,0,0,129,'#08090b',4);
  });
  scales.place(card,tile,[.126*r,0,0],1.731*r,1.731*r,0,N);
  // Scribed heading reference and stepped course arrow. The central
  // deviation bar moves in the rotating director's own coordinates.
  const vane=group(g,'Course selector',...pos(0,0,0));
  for(const s of sides){
    b.box(vane,'joint',[.191*r,0,.451*r*s],[.031*r,.038*r,.497*r]);
    b.box(vane,'cream',[.211*r,0,.451*r*s],[.009*r,.022*r,.497*r]);
    b.box(g,'cream',pos(.237,0,s*.076),[.009*r,.018*r,.158*r]);
    b.box(g,'cream',pos(.237,.078*s,0),[.009*r,.157*r,.018*r]);
    b.rod(g,'steel',pos(.159,.245*s,0),pos(.163,.245*s,0),r*.01,r*.01,7);
    b.box(g,'cream',pos(.264,s*.77,0),[.009*r,.084*r,.018*r]);
  }
  b.box(g,'cream',pos(.235,0,-.119),[.009*r,.106*r,.018*r]);
  b.grid(vane,'cream',1,1,(u,v)=>[.211*r,(u*2-1)*.047*r*(1-v),(.547+.135*v)*r]);
  const drift=group(vane,'Deviation bar');
  b.box(drift,'cream',[.216*r,0,0],[.011*r,.02*r,.384*r]);
  for(let k=-2;k<=2;k++)b.rod(vane,'cream',[.176*r,.109*r*k,0],[.188*r,.109*r*k,0],.015*r,.015*r,16);
  const bug=group(g,'Heading bug',...pos(0,0,0));
  b.grid(bug,'yellow',1,1,(u,v)=>[.217*r,(u*2-1)*.052*r*(1-v),(.801-.084*v)*r]);
  b.grid(g,'cream',1,1,(u,v)=>pos(.248,(u*2-1)*.026*(1-v),.81-.043*v));
  return p=>{
    card.rotation.x=p.air.heading;
    bug.rotation.x=p.air.heading-p.sw.bearing*TAU;
    vane.rotation.x=p.air.heading-p.sw.course*TAU;
    drift.position.y=clamp(p.air.beta*.617,-.219,.219)*r;
    for(const [key,h]of hands)h.rotation.x=-p.sw[key]*TAU;
  };
}
export function directors(b,input){
  const paint=globe(b),scales=sheet(b,'Compass markings',1,1,758),labels=sheet(b,'Flight reference legends',3,2,153,'letters');
  const numbers=sheet(b,'Heading and course drums',2,1,148);
  const kit={paint,scales,labels,numbers,input},refresh=[];
  const shown={};
  return {
    fit(g,id,y,z,r,rear){
      const gyro=id==='att'||id==='standby';
      if(!gyro&&id!=='course')return false;
      refresh.push(gyro?flightDirector(b,g,y,z,r,id==='standby',!rear,kit):courseDisplay(b,g,y,z,r,!rear,kit));
      return true;
    },
    update(p,k){
      for(const a of refresh)a(p,k);
      scales.mat.emissiveIntensity=.129+k*.53;
      labels.mat.emissiveIntensity=.107+k*.48;
      numbers.mat.emissiveIntensity=.11+k*.57;
      for(const key of ['course','bearing']){
        const n=Math.round(p.sw[key]*360)%360;
        if(shown[key]===n)continue;
        shown[key]=n;
        numbers.tile(key,c=>{
          c.fillStyle='#111212';c.fillRect(-215,-215,430,430);
          for(let j=0;j<3;j++){
            const x=(j-1)*101;
            c.fillStyle='#282724';c.fillRect(x-46,-159,92,185);
            letter(c,String(n).padStart(3,'0')[j],x,-58,155,bone,83,700,'monospace');
          }
          letter(c,key==='course'?'COURSE':'HEADING',0,123,86,bone,347);
        },true);
      }
    }
  };
}
