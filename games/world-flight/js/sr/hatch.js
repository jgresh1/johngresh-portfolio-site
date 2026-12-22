// Interior returns and canopy lift gear. The skin and its seals follow
// the hinge as a unit. Sliding sections keep their radii and lengths.
import {vec,group,PI,sample,mix,cos,sin,hoodWidth,hoodPoint} from './shape.js';
import {flushHead} from './retainers.js';

function mount(b,g,s,p,high){
  const [x,y,z]=p;
  const pin=t=>[x,y+s*t,z];
  b.rod(g,'keeper',pin(-.013),pin(.012),.022,.022,16);
  for(const t of [-1,1]){
    b.box(g,'mag',pin(t*.0165),[.042,.008,.041]);
    b.rod(g,'steel',pin(t*.0205),pin(t*.023),.014);
    b.rod(g,'lockRing',pin(t*.0225),pin(t*.028),.0091,.0087,6);
  }
  b.rod(g,'machined',pin(-.029),pin(.029),.006);
  b.box(g,'mag',[x,y+s*.012,z+(high?.019:-.022)],[.074,.061,.009]);
  for(const t of [-1,1]){
    const v=high?-1:1;
    flushHead(b,g,[x+t*.028,y+.031*s,z-.0161*v],[0,0,v],.0048,t);
  }
}
function ram(b,fixed,g,s,hinge,point){
  const [x,y,z]=point(.909,1),[X,Y,Z]=point(.502,1);
  const base=vec(x,y-s*.077,z+.008),tip=vec(X,Y-s*.071,Z+.031);
  mount(b,fixed,s,base.toArray(),false);
  mount(b,g,s,tip.toArray(),true);
  const L=base.distanceTo(tip);
  const casing=group(fixed,'Canopy jack',...base.toArray());
  const sleeve=group(casing,'Sliding sleeve'),rod=group(casing,'Piston');
  const pin=(h,key,a,c,r,R=r)=>b.rod(h,key,[0,0,a],[0,0,c],r,R,16);
  pin(casing,'mag',.012,L-.056,.0179);
  pin(casing,'keeper',.019,.044,.0193);
  pin(casing,'lockRing',.044,.049,.0186);
  pin(casing,'titanium',L-.082,L-.058,.019);
  pin(casing,'brass',L-.058,L-.05,.019,.016);
  pin(casing,'seal',L-.05,L-.046,.0152);
  pin(sleeve,'titanium',.048,L-.032,.0137);
  pin(sleeve,'lockRing',L-.043,L-.034,.0153);
  pin(sleeve,'keeper',L-.034,L-.029,.0148,.0123);
  pin(sleeve,'joint',L-.029,L-.026,.0125);
  pin(rod,'machined',.064,L-.017,.0094);
  pin(rod,'lockRing',L-.026,L-.011,.0121,.0153);
  const axis=vec(0,0,1),delta=vec();
  const offset=tip.clone().sub(hinge.position);
  return ()=>{
    delta.copy(offset).applyQuaternion(hinge.quaternion).add(hinge.position).sub(base);
    const rise=delta.length()-L;
    sleeve.position.z=.5*rise;
    rod.position.z=rise;
    casing.quaternion.setFromUnitVectors(axis,delta.normalize());
  };
}

function trunnion(b,fixed,g,s,h){
  const {x,z}=h.position;
  const at=y=>[x,s*y,z];
  b.rod(fixed,'steel',at(.004),at(.075),.0054);
  for(const [t,u,m] of [[.006,.022,fixed],[.0226,.055,g],[.0556,.073,fixed]]){
    b.rod(m,m===g?'plateLip':'surround',at(t),at(u),.011,.011,14);
    const a=m===g?-1:1;
    const tab=(v,w,d=0)=>{
      const X=x+a*(.005+v*.04),y=s*mix(t,u,w);
      return [X,y,hoodPoint(X,y/hoodWidth(X))[2]+.002+.007*(1-v)**2+d];
    };
    b.grid(m,'surround',6,2,(u,v)=>tab(u,v));
    for(const j of [0,1])b.grid(m,'graphite',6,1,(u,v)=>tab(u,j,-.013*v));
    flushHead(b,m,tab(.76,.5),[0,s*.13,1],.0037,32*t,'plateLip');
  }
  b.rod(fixed,'rimDark',at(.073),at(.076),.0082,.0076,6);
}

export function canopyTrim(b,g,fixed,s,hinge,point){
  trunnion(b,fixed,g,s,hinge);
  // Inboard rail, resilient moulding and a pull handle. Keep the gasket
  // running around curved ends and across the double-wall window reveal.
  const edge=(u,d,h)=>{
    const [x,y,z]=point(u,1);
    return [x,y-s*d,z+h];
  };
  // On the sloping front bow the wall is more than twice as inclined
  // as at mid-sill. Form the tray against each arch, including its ends.
  const wall=(u,t)=>{
    const [x,y,z]=point(u,1),h=.075*t;
    let a=.8,c=1;
    for(let i=0;i<11;i++){
      const k=(a+c)*.5;
      if(point(u,k)[2]>z+h)a=k;else c=k;
    }
    return Math.abs(y)*(1-a)+.0046;
  };
  const outer=u=>wall(u,1);
  b.grid(g,'graphite',28,1,(u,v)=>edge(u,mix(.0046,.047,v),.016*v));
  b.grid(g,'grey',28,1,(u,v)=>edge(u,mix(.047,.057,v),.016+.046*v));
  b.grid(g,'surround',28,1,(u,v)=>edge(u,mix(.057,outer(u),v),.062+.013*v));
  b.grid(g,'shutter',28,4,(u,v)=>edge(u,wall(u,v),.075*v));
  for(const j of [0,1]){
    const a=[.0046,.047,.057,outer(j)],h=[0,.016,.062,.075];
    for(let i=0;i<3;i++)b.grid(g,'plateLip',2,1,(u,v)=>{
      const z=mix(h[i],h[i+1],v);
      return edge(j,mix(wall(j,z/.075),mix(a[i],a[i+1],v),u),z);
    });
    const lip=(t,inset)=>{
      const [x,y,z]=point(j?1-inset:inset,t);
      return [x,y*(1-.039*t),z-.021+.011*t];
    };
    b.grid(g,'surround',29,2,(u,v)=>lip(u,.006+.033*v));
    b.wire(g,'seal',sample(22,t=>lip(t,.034)),.0059,7,28);
    if(b.micro)for(let k=0;k<8;k++){
      const t=(k+.48)/8;
      flushHead(b,g,lip(t,.019),[0,-s*t,-(1-t)],.0048,k*1.903,'lockRing');
    }
  }
  for(const d of [.015,.029,.041])b.wire(fixed,d===.029?'keeper':'lockRing',sample(14,u=>edge(u,d,-.01)),.0078,8,18);
  b.grid(fixed,'keeper',24,1,(u,v)=>edge(u,.009+v*.047,-.0086));
  for(let i=0;i<(b.micro?15:7);i++){
    const t=(i+.5)/(b.micro?15:7);
    flushHead(b,g,edge(t,.053,.037),[0,-s,.18],.0049,i*.903,'lockRing');
    if((i%3)===0){
      b.box(g,'plateLip',edge(t,.052,.034),[.033,.009,.022]);
      b.box(g,'joint',edge(t,.055,.034),[.023,.005,.013]);
    }
    if(b.micro&&t<.853)flushHead(b,fixed,edge(t,.032,-.0013),[-.14,0,1],.00392,i*1.47,'mag');
  }
  for(const u of [.212,.397]){
    b.box(g,'plateLip',edge(u,.053,.046),[.029,.017,.05]);
    b.rod(g,'mag',edge(u,.049,.044),edge(u,.087,.049),.0115,.009);
  }
  b.wire(g,'rubber',[edge(.212,.082,.048),edge(.223,.105,.05),edge(.268,.107,.05),edge(.34,.107,.05),edge(.388,.105,.05),edge(.397,.082,.048)],.0097,10,16);
  return ram(b,fixed,g,s,hinge,point);
}
