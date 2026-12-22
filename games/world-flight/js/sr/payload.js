import {T,PI,TAU,mix,blend,clamp,step,cos,sin,group,sides,bodyZ,beam,nacelle,sample,circular} from './shape.js';
import {lensStack,opticalCoating} from './optical-windows.js';
import {ink,block} from './finish.js';
import {plaque} from '../lab/metal.js';

// Concentric optical coatings, internal baffles and iris. The two lens
// mounts share a machined blank but have independent gimbals.
function objective(b,g,r){
  for(const [m,x,R,t,w]of [
   ['mag',-.76,1,.18,.54],['nickel',-.47,1.065,.095,.054],['blackPaint',-.245,.987,.114,.253],
   ['machined',-.099,1,.119,.048],['seal',-.049,.962,.086,.053],['brass',-.65,.828,.09,.042]
  ])b.rim(g,m,x*r,R*r,t*r,w*r,48);
  for(let i=0;i<4;i++)b.rim(g,'dash',r*(-.41+i*.086),r*.903,r*.068,.028*r,43);
  b.rod(g,'blackPaint',[-.758*r,0,0],[-.567*r,0,0],r*.926,r*.808,40);
  lensStack(b,g,r);
  circular(12,a=>{
    const p=(x,d)=>[r*x,cos(a)*d*r,sin(a)*d*r];
    b.bolt(g,p(-.045,.951),[1,0,0],r*.031);
    b.rod(g,'steel',p(-.42,.966),p(-.227,.966),.036*r,.033*r,7);
  });
  b.grid(g,'lensText',13,1,(u,v)=>{
    const a=PI/2+(u-.5)*1.036;
    return [(-.333+.127*v)*r,r*1.006*cos(a),r*1.006*sin(a)];
  });
}
export function card(b,g,key,lines,at,w,h,normal,up){
  const m=b.m[key]??=plaque(...lines);
  b.plate(g,m,at,w,h,normal,up);
}
function camera(b,g,trans){
  const pos=[3.249,0,-.014];
  const motor=group(g,'Optical bar scanner',...pos);
  const lens=group(motor,'Panoramic objective',0,0,-.307);lens.rotation.y=PI/2;
  objective(b,lens,.158);
  b.lathe(motor,'forged',[[-.289,.001],[-.284,.128],[-.221,.185],[-.151,.213],[.126,.213],[.232,.164],[.287,.14],[.287,.001]],44);
  b.rod(motor,'black',[0,0,-.132],[0,0,-.238],.163,.158,28);
  for(const s of sides){
    b.rim(motor,'gold',s*.194-.014,.195,.019,.024,32);
    b.rim(motor,'steel',s*.14-.008,.221,.018,.017,44);
    b.rim(motor,'blackPaint',s*.24-.031,.183,.03,.062,33);
    circular(12,a=>b.bolt(motor,[s*.262,cos(a)*.169,sin(a)*.169],[s,0,0],.0076));
    b.rod(motor,'titanium',[s*.256,0,0],[s*.418,0,0],.101,.12,28);
    b.rod(g,'mag',[3.249+s*.372,0,-.014],[3.249+s*.412,0,-.014],.182,.182,24);
    b.rod(g,'steel',[3.249+s*.367,0,-.014],[3.249+s*.378,0,-.014],.124,.124,26);
  }
  const rolls=[];
  for(const [j,x] of [2.537,3.978].entries()){
    const r=j?.249:.193,z=j?.022:-.036;
    const reel=group(g,'Film magazine',x,0,z);
    rolls.push(reel);
    b.rod(reel,'iron',[0,-.149,0],[0,.149,0],r*.859,r*.859,36);
    for(let n=0;n<7;n++){
      const y=-.127+n*.04;
      b.rod(reel,'keeper',[0,y,0],[0,y+.003,0],r*.865,r*.865,31);
    }
    for(const d of sides){
      b.rod(reel,'mag',[0,d*.15,0],[0,d*.164,0],r,r,42);
      b.rod(reel,'black',[0,d*.165,0],[0,d*.178,0],r*.91,r*.90,42);
      b.rod(reel,'brass',[0,d*.17,0],[0,d*.214,0],r*.38,r*.33,19);
      b.rod(reel,'machined',[0,d*.188,0],[0,d*.248,0],.034,.028,12);
      circular(8,a=>{
        const P=(h,k)=>[cos(a)*r*k,h*d,r*k*sin(a)];
        b.join(reel,'steel',P(.181,.327),P(.181,.941),.018,.016,[0,1,0]);
        b.bolt(reel,P(.19,.761),[0,d,0],.009);
      });
      const k=x+(j?-.251:.197);
      b.join(g,'mag',[k,d*.193,z+.087],[k,d*(j?.297:.247),z+.111],.033,.026);
      b.box(g,'steel',[k,d*.195,z+.166],[.064,.064,.182]);
      b.rod(g,'cast',[k,0,z+.232],[k,.213*d,z+.232],.042,.043,18);
      b.rod(g,'nickel',[k,.189*d,z+.234],[k,.244*d,z+.234],.027);
    }
  }
  // One physical film ribbon runs between the feed and take-up spools.
  const ribbon=[[2.535,.124],[2.733,.223],[2.863,.209],[2.955,.167],[3.091,.223],[3.378,.223],[3.645,.201],[3.73,.289],[3.978,.231]];
  b.grid(g,'filmStock',ribbon.length-1,1,(u,v,i)=>[ribbon[i][0],.238*(v-.5),ribbon[i][1]]);
  for(const s of sides){
    for(const z of [-.19,.197]){
      // The two lower braces terminate on the bearing uprights,
      // clear of the entire field of the oscillating panoramic lens.
      const at=x=>[x,s*(.235+(x-2.327)*.0426),z+(x-3.431)*.0236];
      const lengths=z>0?[[2.327,4.323]]:[[2.327,2.879],[3.615,4.323]];
      for(const [a,c]of lengths)b.join(g,'mag',at(a),at(c),.038,.039);
      if(z<0)for(const [a,c]of [[2.623,2.863],[3.891,3.629]]){
        const upper=at(c);upper[2]=.082;
        b.join(g,'steel',at(a),upper,.021,.026);
        b.bolt(g,upper,[0,s,0],.012);
      }
      for(const x of [2.341,2.799,3.655,4.284]){
        b.bolt(g,[x,s*(.235+(x-2.327)*.042),z+(x-3.314)*.024+.02],[0,0,1],.0083);
      }
    }
    for(const [x,Y,Z]of [[2.545,.246,-.036],[2.866,.256,-.014],[3.629,.287,-.014],[3.978,.304,.022]]){
      const y=Y*s;
      b.box(g,'mag',[x,y,Z],[.053,.036,.413]);
      b.rod(g,'steel',[x,s*.127,Z],[x,y,Z],.045,.046,18);
      b.rod(g,'nickel',[x,y,Z],[x,y+s*.033,Z],.035,.031,8);
      b.bolt(g,[x,y+s*.032,Z],[0,s,0],.015);
    }
    const clip=group(g,'Camera drive electronics');
    b.cover(clip,'blackPaint',[3.954,s*.411,.011],[.433,.151,.246],.017);
    for(let j=0;j<13;j++)b.box(clip,'mag',[3.77+.031*j,s*.411,.142],[.01,.131,.026]);
    card(b,clip,'obcCard',['OPTICAL BAR','PANORAMIC   •   SYNC','O B C   /   0241'],[3.96,s*.488,.012],.277,.124,[0,s,0]);
    for(const x of [3.787,4.122])for(const z of [-.069,.091])b.bolt(clip,[x,s*.488,z],[0,s,0],.008);
    for(let i=0;i<3;i++)b.loom(g,['cord','woven','steel'][i],
      [[3.744,s*.419,-.066+i*.062],[3.632,s*.421,-.058+i*.066],[3.586,s*.39,.023+.044*i],[3.467,s*.315,.06+.042*i],[3.316,s*.263,.12+.036*i],[2.865,s*.22,.031+.049*i]],
      .009,3);
    b.loom(trans,'cord',[[4.164,s*.428,.007],[4.332,s*.441,.004],[4.426,s*.593,-.034],[4.585,s*.681,-.116]],.019,2);
  }
  // Air-data transducers and pressure lines in the removable nose.
  b.box(trans,'steel',[2.032,0,-.072],[.362,.295,.214]);
  b.rod(trans,'mag',[1.082,0,-.095],[1.873,0,-.068],.019,.074,22);
  for(const s of sides)b.line(trans,'bronze',[[1.456,.026*s,-.083],[1.571,.059*s,-.038],[1.799,.071*s,-.023],[1.853,.071*s,-.031]],.008);
  b.line(trans,'cord',[[2.208,-.06,-.036],[2.268,-.127,-.067],[2.312,-.218,-.179],[2.378,-.237,-.209]],.014);
  return {motor,rolls};
}
function stellar(b,g){
  const deck=group(g,'Astro-inertial platform',9.221,0,.568);
  const mounting=group(deck,'Shock mounts');
  b.box(mounting,'mag',[0,0,-.016],[.843,.697,.024]);
  for(const s of sides)for(const t of sides){
    for(const [m,h,H,r]of [['dark',-.038,.009,.056],['cast',0,.037,.052],['rubber',.027,.062,.047],['alu',.058,.071,.051]]){
      b.rod(mounting,m,[s*.351,t*.295,h],[s*.351,t*.295,H],r,r,18);
    }
    b.bolt(mounting,[s*.351,t*.295,.071],[0,0,1],.018);
    b.box(mounting,'steel',[s*.271,t*.264,.064],[.224,.075,.03]);
  }
  const pedestal=group(deck,'Stabilised platform');pedestal.rotation.y=-PI/2;
  b.lathe(pedestal,'greyGreen',[[.021,0],[.021,.262],[.047,.313],[.23,.313],[.325,.289],[.352,.254],[.357,.144],[.357,.012]],48);
  for(const [m,x,r,t]of [['mag',.081,.331,.028],['machined',.112,.32,.021],['titanium',.262,.311,.021],['brass',.334,.278,.016]]){
    b.rim(pedestal,m,x,r,.045,t,44);
  }
  circular(22,a=>{
    b.bolt(pedestal,[.112,.32*cos(a),.32*sin(a)],[1,0,0],.0084);
    if(b.micro)b.rod(pedestal,'grey',[.128,.304*cos(a),.304*sin(a)],[.261,.3*cos(a),.3*sin(a)],.014,.019,7);
  });
  const yaw=group(deck,'Azimuth drive',0,0,.338);
  const pitch=group(yaw,'Star tracker telescope',0,0,.049);
  const optic=group(pitch,'Star tracker objective',0,0,.111);optic.rotation.y=-PI/2;
  objective(b,optic,.106);
  b.rod(pitch,'black',[0,0,-.045],[0,0,.048],.11,.127,28);
  for(const s of sides){
    b.rod(yaw,'brass',[0,.096*s,.049],[0,.192*s,.049],.036,.04);
    b.cover(yaw,'mag',[0,.165*s,.052],[.127,.039,.147],.016);
    b.bolt(yaw,[0,.195*s,.052],[0,s,0],.019);
  }
  card(b,deck,'ansCard',['STELLAR  •  INERTIAL','NAVIGATION   SYSTEM','NAS - 14V2'],[0,-.321,.188],.19,.089,[0,-1,0]);
  b.cover(deck,'black',[.587,0,.093],[.134,.55,.157],.012);
  for(let j=0;j<12;j++)b.box(deck,'mag',[.587,(j-5.5)*.043,.179],[.112,.015,.017]);
  for(const s of sides)for(let k=0;k<3;k++){
    const h=.165+k*.039,y=(.092+.056*k)*s;
    b.loom(deck,['woven','nickel','cord'][k],[[Math.sqrt(.313**2-y**2),y,h],[.349,y,h],[.399,y,.142],[.465,y,.081],[.529,y,.083]],.013,2);
  }
  return {yaw,pitch};
}
function smallCamera(b,g,s){
  const body=group(g,'Oblique camera',10.242,s*.755,-.092);
  body.rotation.x=s*.427;
  b.rod(body,'forged',[0,0,.276],[0,0,-.13],.163,.178,34);
  b.rod(body,'steel',[0,0,.147],[0,0,.197],.179,.179,38);
  const front=group(body,'Lens',0,0,-.266);front.rotation.y=PI/2;
  objective(b,front,.154);
  b.box(body,'black',[0,0,.337],[.368,.339,.169]);
  b.box(body,'mag',[0,0,.432],[.38,.342,.029]);
  for(const t of sides){
    b.rod(body,'cast',[t*.1,0,.341],[t*.246,0,.341],.086);
    b.rod(body,'brass',[t*.244,0,.341],[t*.271,0,.341],.041);
  }
}
export function sensors(b,root){
  b.m.lensText=block('Barrel text',['OPTICAL     •     LOCK'],'#e6dfb4',352,92);
  b.m.coating=opticalCoating(b);
  b.m.filmStock=new T.MeshStandardMaterial({color:0x6f4321,metalness:.53,roughness:.23,side:T.DoubleSide});
  const stack=group(root,'Reconnaissance'),obc=group(stack,'Removable optical nose'),ans=group(stack,'Star tracker');
  const side=group(stack,'Chine cameras');
  const trans=group(stack,'Pitot-static and electrical');
  const {motor,rolls}=camera(b,obc,trans);
  const {yaw,pitch}=stellar(b,ans);
  for(const s of sides)smallCamera(b,side,s);
  return {stack,obc,ans,side,motor,yaw,pitch,rolls,update(p,v){
    const cut=v.mode==='cutaway',plan=v.bay==='sensors';
    stack.visible=v.mode==='exterior'||cut&&(!v.bay||plan)&&(!v.route||v.route==='power');
    if(!stack.visible)return;
    obc.visible=!plan||v.sensor===0;ans.visible=!plan||v.sensor===1;
    trans.visible=!plan;side.visible=plan?v.sensor===2:true;
    const angle=1.08*sin(p.scan*TAU);
    motor.rotation.x=angle;
    for(const [i,r]of rolls.entries())r.rotation.y=(p.photos+p.exp/2.55)*(i?.484:.716);
    yaw.rotation.z=p.alignment*(p.air.heading+.788+.154*sin(.368*p.elapsed));
    pitch.rotation.y=p.alignment*(.207+.047*sin(.255*p.elapsed));
    b.m.coating.emissive.setRGB(.045*p.flash,.118*p.flash,.176*p.flash);
  }};
}
