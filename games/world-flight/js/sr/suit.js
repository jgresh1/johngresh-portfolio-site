import {T,group,vec,sides,PI,TAU,sin,cos,mix,clamp,step,blend,sample,circular} from './shape.js';
import {block} from './finish.js';
import {sunshield,helmetTrim,tunic,shoulder} from './flight-suit.js';
import {pilotArm} from './gloves.js';
import {breathingHose} from './umbilical.js';
import {retainer,faceSeal} from './retainer.js';

// A full pressure assembly, with no face billboard inside the visor.
function fittings(b){
  if(b.m.pressure)return;
  for(const [id,key,color]of [
    ['pressure','wool',0xd18e25],['bladder','webbing',0xb86d1d],['strap','clothBack',0x484843],['knit','webbing',0xab6a14],
    ['helmet','enamel',0xe0dbca],['lining','webbing',0xc2b68d],['leather','hidePiping',0xc7b898],['gaiter','rubber',0x574332]
  ]){
    const src=b.m[key],m=b.m[id]=src.clone();m.name=id;m.color.setHex(color);
    m.onBeforeCompile=src.onBeforeCompile;m.customProgramCacheKey=src.customProgramCacheKey;
  }
  b.m.sunVisor=sunshield(b);
  if(!b.flight)b.m.shoulder=shoulder();
  b.m.suitFastener=block('Pressure check',['LOCK'],'#433a34',256,96);
}
function sleeve(b,g,pts,rs,key='pressure',seams=true){
  const path=new T.CatmullRomCurve3(pts.map(p=>vec(...p)));
  const n=b.flight?13:b.lite?24:44;
  const dirs=path.computeFrenetFrames(n,false);
  const profile=(k,t,d=0)=>{
    const a=t*TAU,frac=k/n,i=Math.min(rs.length-2,Math.floor(frac*(rs.length-1)));
    const r=mix(rs[i],rs[i+1],frac*(rs.length-1)-i);
    const fold=(.069*sin(frac*71+1.68*cos(a*2+frac*6))+.023*sin(frac*28+4*a)+.035*cos(a*6+frac*8))*sin(frac*PI);
    const rad=r*(1+fold)+d;
    return path.getPointAt(frac).addScaledVector(dirs.normals[k],cos(a)*rad).addScaledVector(dirs.binormals[k],sin(a)*rad).toArray();
  };
  b.grid(g,key,n,b.flight?10:21,(u,v,i)=>profile(i,v),true);
  if(!b.flight&&seams){
    for(const v of [.178,.663]){
      b.grid(g,'knit',n,1,(u,t,i)=>profile(i,v+t*.014,.001));
      b.grid(g,'lining',n,1,(u,t,i)=>profile(i,v+.006+t*.0021,.00135));
    }
    for(const t of [2,n-5]){
      b.grid(g,'knit',2,20,(u,v,i)=>profile(t+i,v,.003));
    }
  }
}
function helmet(b,parent,rear){
  const head=group(parent,'Pressure helmet',rear?-.199:-.218,0,1.011);
  b.add(head,'helmet',new T.SphereGeometry(.151,b.flight?20:b.micro?64:42,b.flight?14:b.micro?44:29).scale(1.049,.956,1.012).translate(.003,0,.003));
  if(!b.flight)faceSeal(b,head);
  const surface=(u,v,d=0)=>{
    const a=(u-.5)*2.624,beta=mix(-.774+.197*(2*u-1)**2,.726-.348*(2*u-1)**2,v);
    const r=.158+d;
    return [-.009-1.082*r*cos(a)*cos(beta),r*sin(a)*cos(beta),.009+r*sin(beta)];
  };
  b.grid(head,'sunVisor',b.micro?56:28,b.micro?36:18,(u,v)=>surface(u,v,.003));
  for(const end of [0,1])for(const vertical of [0,1]){
    const edge=sample(27,t=>surface(vertical?end:t,vertical?t:end,.001));
    b.wire(head,'rubber',edge,.013,9,26);
    b.wire(head,'mag',sample(26,t=>surface(vertical?end:t,vertical?t:end,.011)),.0044,7,25);
  }
  for(const s of sides){
    b.rod(head,'joint',[.021,.117*s,.009],[.021,.143*s,.009],.081,.078,29);
    b.rod(head,'helmet',[.021,.144*s,.009],[.021,.157*s,.009],.074,.069,28);
    b.rod(head,'seal',[.018,.156*s,.009],[.018,.166*s,.009],.044,.041,23);
    b.rod(head,'mag',[.018,.164*s,.009],[.018,.169*s,.009],.034,.033,20);
    if(!b.flight)helmetTrim(b,head,s);
    b.rod(head,'mag',[-.084,s*.083,-.091],[-.115,s*.111,-.119],.026,.023,16);
    b.rod(head,'steel',[-.114,s*.111,-.117],[-.129,s*.118,-.127],.021,.024,7);
  }
  b.rod(head,'helmet',[0,0,-.146],[0,0,-.106],.139,.131,38);
  b.rod(head,'gold',[0,0,-.139],[0,0,-.128],.144,.144,38);
  b.rod(head,'seal',[0,0,-.166],[0,0,-.141],.129,.131,36);
  return head;
}
function glove(b,g,p,s){
  b.bead(g,'lining',p,.056,[1.25,.796,.795]);
  for(let j=0;j<4;j++){
    const pos=[p[0]-.043,p[1]+(j-1.5)*.019,p[2]-.011];
    b.bead(g,'gaiter',pos,.012,[2.34,.814,1.48]);
    if(!b.flight)b.bead(g,'lining',[pos[0]-.018,pos[1],pos[2]-.016],.011,[.917,.798,1.693]);
  }
  b.bead(g,'lining',[p[0]-.021,p[1]-.04*s,p[2]+.011],.017,[1.937,.884,1]);
}
export function* crew(b,parent,rear){
  fittings(b);
  const body=group(parent,'Crew in full pressure assembly');
  const g=group(body,'Sitting pressure suit'),limbs=group(body,'Pilot sleeves'),arms=[];
  const head=helmet(b,g,rear);yield;
  const hoses=sides.map(s=>breathingHose(b,g,head,s));yield;
  tunic(b,g);yield;
  retainer(b,g);
  for(const s of sides){
    yield;
    const Y=.112*s;
    if(!rear)arms.push(pilotArm(b,limbs,s,sleeve));
    else{
      const p0=[-.251,.158*s,.735],elbow=[-.337,s*.233,.47],hand=[-.467,s*.151,.444];
      sleeve(b,g,[p0,[-.236,s*.212,.626],elbow],[.059,.086,.078,.069]);
      sleeve(b,g,[elbow,[-.374,s*.19,.458],hand],[.071,.073,.065,.045]);
      b.bead(g,'pressure',elbow,.073);
      glove(b,g,hand,s);
    }
    const knee=rear?[-.454,Y,.219]:[-.576,Y,.223];
    const leg=rear?[-.64,Y,-.114]:[-.974,Y,-.109];
    sleeve(b,g,[[-.216,Y,.26],[-.328,Y,.245],knee],[.058,.11,.098,.086]);
    b.bead(g,'pressure',knee,.086);
    sleeve(b,g,[knee,blend(knee,leg,.659),leg],[.083,.084,.061,.049]);
    b.cover(g,'gaiter',leg,[.188,.112,.116],.047);
    b.cover(g,'seal',[leg[0],Y,leg[2]-.058],[.196,.117,.033],.016);
  }
  return {g:body,head,arms,update(p,hands=false){
    g.visible=!hands;
    for(const arm of arms)arm.update(p);
    head.rotation.z=(rear?.168:-.084)*sin(.61*p.elapsed)-p.air.yaw*.145;
    head.rotation.y=.082*sin(.53*p.elapsed)+.07*p.air.pitch;
    if(!hands)for(const flex of hoses)flex();
  }};
}
