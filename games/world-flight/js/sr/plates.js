import {PI,cos,sin,vec,bodyZ,breadth,sides} from './shape.js';

// A flush inspection cap and a strip of quarter-turn latches. Each follows
// both gradients of the loft so that its rim stays seated on the chine.
const skin=(s,x,y,h=0)=>[x,s*y,bodyZ(x,y)+h];
// The large quarter-turns have a genuinely hollow driver slot. The two
// lands meet the same bevel on either side of a dark floor. Their frame
// follows the local tangent on the shoulder of the fuselage.
function bolt(b,g,s,x,y,r,t,h=.004,movable=false){
  const origin=vec(...skin(s,x,y,h)),dx=.0007;
  const u=vec(...skin(s,x+dx,y,h)).sub(origin).normalize();
  const n=u.clone().cross(vec(...skin(s,x,y+dx,h)).sub(origin)).multiplyScalar(s).normalize();
  return slotted(b,g,origin,u,n,r,t,h,movable);
}
export function slotted(b,g,origin,u,n,r,t,h=.004,movable=false){
  u.applyAxisAngle(n,t);
  const v=n.clone().cross(u),k=r>.011?.67:1;
  const p=(a,c,z)=>[origin.x+r*(u.x*a+v.x*c+k*n.x*z),origin.y+r*(u.y*a+v.y*c+k*n.y*z),origin.z+r*(u.z*a+v.z*c+k*n.z*z)];
  const large=r>.009,N=large?(b.micro?60:36):r<=.0055?(b.micro?16:10):(b.micro?24:14);
  const band=(parent,m,A,B,Z,H)=>b.grid(parent,m,N,1,(a,f)=>{
    const rad=A+f*(B-A),theta=2*PI*a;
    return p(rad*cos(theta),rad*sin(theta),Z+f*(H-Z));
  });
  const bottom=-Math.min(1.1,h/(k*r)+.157);
  band(g,'joint',1.28,1.25,bottom,.026);
  band(g,'joint',1.25,1.14,.026,.069);
  band(g,'lockRing',1.14,1.083,.069,.144);
  band(g,'plateLip',1.083,.982,.144,.133);
  band(g,'joint',.982,.917,.133,.044);
  b.rod(g,'joint',p(0,0,-.047),p(0,0,.044),.926*r,.923*r,N);
  const makeHead=part=>{
    const w=large?.093:.111;
    for(const side of sides){
      const arc=(q,R,slot)=>{
        const a=Math.asin(slot/R),theta=a+q*(PI-2*a);
        return [R*cos(theta),side*R*sin(theta)];
      };
      const profile=(m,W,R,H,D,S,Z)=>b.grid(part,m,N/2,1,(q,t)=>{
        const [a,c]=arc(q,R+(S-R)*t,W+(D-W)*t);
        return p(a,c,H+t*(Z-H));
      });
      const slot=(m,W,R,H,D,S,Z)=>b.grid(part,m,1,1,(q,t)=>{
        const off=W+(D-W)*t,R1=R+(S-R)*t;
        return p((q*2-1)*Math.sqrt(R1*R1-off*off),side*off,H+t*(Z-H));
      });
      profile('graphite',w,.908,.033,w,.901,.196);
      profile('lockRing',w,.901,.196,w+.046,.814,.252);
      slot('blued',w,.908,.034,w,.901,.196);
      slot('titanium',w,.901,.196,w+.046,.814,.252);
      b.grid(part,large?'fastCap':'rimDark',N/2,1,(a,t)=>{
        const [X,Y]=arc(a,.814,w+.046);
        return p(X,t*Y+side*(1-t)*(w+.046),.252);
      });
    }
  };
  if(!movable){makeHead(g);return}
  // Worn points around the outer bevel travel with the screw head.
  const pivot=b.pivot(g,'Canopy release • quarter turn',origin.toArray(),part=>{
    makeHead(part);
    if(b.micro){
      for(let j=0;j<6;j++){
        const a=(j+.5)*PI/6;
        for(const sign of sides){
          const x=sign*.817*cos(a),y=sign*.817*sin(a);
          b.rod(part,'keeper',p(x,y,.228),p(x*.98,y*.98,.253),.000137,.000096,5);
        }
      }
    }
  });
  return {pivot,n,front:origin.x<6.738};
}
function plug(b,g,s,x,y,r,tint='inspection'){
  const P=(u,v,h=.004)=>{
    const X=x+r*u*cos(2*PI*v),Y=y+r*.878*u*sin(2*PI*v);
    return skin(s,X,Y,h);
  };
  const N=b.lite?36:68;
  const lid=tint==='inspection'?'panelCover':tint;
  b.sheet(g,lid,1,b.lite?6:9,N,(u,v)=>P(u*.958,v,.00396+.00048*u));
  for(const [m,a,c,z,Z]of [
    ['joint',1.041,1.023,-.002,.00288],['joint',1.023,.996,.00288,.00296],
    ['plateLip',.996,.976,.00296,.00415],['lockRing',.976,.957,.00415,.00459],
    ['joint',.226,.263,.00441,.00461]]){
    b.grid(g,m,1,N,(u,v)=>P(a+(c-a)*u,v,z+(Z-z)*u));
  }
  bolt(b,g,s,x,y,r*.207,13.543*x,.0054);
  if(b.micro)for(let j=0;j<4;j++){
    const theta=PI*(j+.5)*.5;
    bolt(b,g,s,x+.762*r*cos(theta),y+.668*r*sin(theta),.00475,1.813*x+.532*j,.0058);
  }
}
function hatch(b,g,s,x,y,w,h,latched=false){
  const X=w*.5,Y=h*.5,R=.021;
  // Cover the field of skin rivets with the removable part. The seam
  // and fasteners have their own geometry all the way around the lid.
  const radius=R-.002,L=X-.002,H=Y-.002;
  b.sheet(g,'panelCover',1,b.lite?13:21,b.lite?19:32,(u,v)=>{
    const q=2*v-1,h=H*q,t=Math.max(0,Math.abs(h)-H+radius);
    const w=L-radius+Math.sqrt(Math.max(0,radius*radius-t*t));
    return skin(s,x+w*(u*2-1),y+h,.0045);
  });
  const corner=(t,d)=>{
    const j=Math.min(3,Math.floor(t*4)),f=t*4-j,ratio=.25;
    const center=i=>[i===0||i===3?X-R:R-X,i<2?Y-R:R-Y];
    const [a,c]=center(j),[A,C]=center((j+1)%4);
    const phi=PI*.5*(j+Math.min(1,f/ratio)),blend=Math.max(0,(f-ratio)/(1-ratio));
    return [x+a+(A-a)*blend+(R+d)*cos(phi),y+c+(C-c)*blend+(R+d)*sin(phi)];
  };
  for(const [m,d,D,z,Z]of [
    ['joint',.0017,.00129,-.0029,.00344],['joint',.00129,-.00171,.00344,.00366],
    ['plateLip',-.00171,-.00314,.00366,.00473],['lockRing',-.00314,-.00442,.00473,.00454],
    ['graphite',-.0118,-.01,.00473,.00474]]){
    b.grid(g,m,b.micro?144:80,1,(u,v)=>skin(s,...corner(u,d+v*(D-d)),z+v*(Z-z)));
  }
  for(const a of sides)for(const d of sides){
    bolt(b,g,s,x+(X-.023)*a,y+(Y-.023)*d,.0051,x*2+d+a*.55,.0053);
  }
  if(b.micro)for(const d of sides)for(const a of [-.42,0,.42])bolt(b,g,s,x+a*X,y+(Y-.023)*d,.0052,x*1.5+d*7+a,.0053);
  if(latched){
    const p=(u,v,h)=>skin(s,x+u,y+v,h);
    b.grid(g,'joint',7,4,(u,v)=>p(.109*(u-.5),.049*(v-.5),.006));
    b.grid(g,'rimDark',7,3,(u,v)=>p(.104*(u-.5),.032*(v-.5)-.005,.0068));
    b.rod(g,'lockRing',p(-.049,.008,.005),p(.049,.008,.005),.0035,.0035,8);
    for(const d of sides)bolt(b,g,s,x+.038*d,y-.008,.004,.918,.0064);
  }
}
export function* servicePanels(b,g,s){
  const locks=[];
  if(b.flight)return locks;
  for(const x of [3.5,4.5,7.69,9.702,11.95,13.805,15.08]){
    plug(b,g,s,x,breadth(x)-.32,x<7?.068:.09);yield;
  }
  for(const loc of [[2.795,.622,.314,.166],[3.802,.805,.277,.185,true],[4.719,.723,.389,.273],
    [7.21,1.19,.559,.298],[8.622,1.177,.739,.264,true],
    [9.687,.892,.457,.266],[10.745,1.324,.324,.208],[11.612,.712,.387,.197,true]]){hatch(b,g,s,...loc);yield}
  if(s<0){
    const cover=(u,v,z)=>skin(s,6.157+.037*u*cos(PI*2*v),1.086+.074*u*sin(2*PI*v),z);
    b.grid(g,'joint',6,64,(u,v)=>cover(u,v,.003));
    b.grid(g,'joint',1,64,(u,v)=>cover(1-.011*u,v,-.002+.005*u));
    b.grid(g,'rescueRim',1,64,(u,v)=>cover(.943+.042*u,v,.0056-.0026*u));
    b.grid(g,'yellow',9,64,(u,v)=>cover(.942*u,v,.00563+.0011*(1-u*u)));
    const q=(u,v,h)=>skin(s,6.157+u,1.086+v,h);
    b.grid(g,'plateLip',4,3,(u,v)=>q(.004+.032*u,.015*(v-.5),.0074));
    b.grid(g,'rescueRim',3,3,(u,v)=>q(.005+.013*u,.012*(v-.5),.00794));
    for(const z of [-.004,.004])b.rod(g,'rimDark',q(.029,z,.006),q(.029,z,.0081),.0022,.002,8);
    b.rod(g,'keeper',q(.022,-.0076,.008),q(.022,.0076,.008),.0025,.0025,10);
  }
  for(const x of [5.629,6.518,6.976,7.603]){
    const y=x<6.7?.567:.497;
    locks.push(bolt(b,g,s,x,y,.0146,.32+((x*111)%1)*.34,.0028,true));
  }
  return locks;
}
