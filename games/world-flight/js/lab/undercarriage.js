// Wheel and undercarriage inspection. All three original wheel meshes are
// reused. The inspection never draws a second set of tyres over the originals.
import * as T from 'three';
import {group,vec,Shop,PI,TAU,cos,sin} from './metal.js';
import {partition} from './panel.js';

function setCylinder(shop,g,m,x,y,z,r0,r1,h,n=20){
  shop.rod(g,m,[x,y,z],[x,y,z+h],r0,r1,n);
}
function disc(shop,root,key,x,y,z,inner,outer,width,n=72){
  const geo=new T.LatheGeometry([
    [inner,-width/2],[outer-.0006,-width/2],[outer,-width/2+.0006],
    [outer,width/2-.0006],[outer-.0006,width/2],[inner,width/2],[inner,-width/2]
  ].map(a=>new T.Vector2(...a)),shop.lite?n>>1:n);
  geo.translate(x,y,z);shop.add(root,key,geo);
}
function mainUnit(g,shop,ad,side,wheel,index){
  const {x,y}=wheel.pivot.position,z=wheel.radius,sign=side;
  const fairing=group(g,'Leg and wheel fairings');
  const leg=group(g,'Fixed leg');
  const rotating=group(g,'Brake disc',x,y,z);
  const yoke=group(g,'Brake carrier',x,y,z);
  const spacer=group(g,'Axle collar',x,y,z);
  const fastener=group(g,'Hub cap and nut',x,y,z);
  const moving=group(yoke,'Caliper piston');
  const R=ad?.0514:.088,t=ad?.007:.011;
  const offset=ad?.0595:.063;
  const tipY=ad?.059:.079;
  const yy=h=>-sign*h;
  const spin=wheel.pivot;
  g.add(spin);
  disc(shop,rotating,'heat',0,yy(offset),0,R*.42,R,t,96);
  disc(shop,rotating,'steel',0,yy(offset-.0039),0,.011,R*.631,t*1.54);
  disc(shop,rotating,'nickel',0,yy(offset-.008),0,.009,R*.401,t*1.73);
  for(let j=0;j<6;j++){
    const a=j*TAU/6-.043;
    shop.bolt(rotating,[R*.49*cos(a),yy(offset+t*.358),R*.49*sin(a)],[0,-sign,0],R*.066);
  }
  for(let j=0;j<4;j++){
    const r=R*(.704+.079*j);
    disc(shop,rotating,j%2?'nickel':'steel',0,yy(offset+t*.505),0,r,r+.0007,.00124);
  }
  // A stationary caliper bridges the outer edge and grips both faces.
  const angle=ad?.467:.259,ca=cos(angle),sa=sin(angle);
  const loc=(r,b,d=0)=>[ca*r-sa*d,yy(b),sa*r+ca*d];
  const rot=[0,-angle,0];
  const width=R*.617;
  for(const j of [-1,1]){
    const plate=j===1?moving:yoke;
    const center=offset+j*(t*.5+.00175);
    shop.cover(plate,'iron',loc(.84*R,center),[R*.293,.0031,width],.0011,rot);
    shop.cover(plate,'forged',loc(.84*R,center+j*.0023),[R*.36,.0019,width+.002],.0007,rot);
  }
  const m=offset+t*.5+.013;
  shop.cover(yoke,'cast',loc(.914*R,m),[R*.515,.017,width+.009],.0048,rot);
  shop.cover(yoke,'steel',loc(1.1*R,offset),[.008,t+.026,width*.85],.003,rot);
  shop.rod(yoke,'nickel',loc(.864*R,m),loc(.864*R,m+.009),R*.244,R*.237,24);
  shop.rod(yoke,'dark',loc(.864*R,m+.009),loc(.864*R,m+.01),R*.194,R*.194,24);
  shop.rod(yoke,'cast',loc(.864*R,m+.01),loc(.864*R,m+.013),R*.157,R*.138,24);
  for(const j of [-1,1]){
    shop.bolt(yoke,loc(.998*R,m+.008,width*.43*j),[0,-sign,0],R*.06);
    shop.rod(yoke,'steel',loc(.21*R,m+.003),loc(.858*R,m+.004,width*.35*j),R*.071);
  }
  const bleed=loc(.802*R,m+.006,width*.355);
  shop.coupling(yoke,bleed,[0,-sign,0],.002,'brass');
  const end=loc(.777*R,m+.006,-.28*width);
  const fixed=ad?[5.922,sign*.408,.137]:[3.01,sign*.935,.21];
  const start=[fixed[0]-x,fixed[1]-y,fixed[2]-z];
  shop.line(yoke,'rubber',[start,loc(.612*R,m+.014,-.44*width),end],ad?.00265:.004,'nickel');
  const collar=ad?.014:.021;
  disc(shop,spacer,'nickel',0,yy(offset+t*.82),0,.0082,collar,.012,48);
  disc(shop,spacer,'dark',0,yy(offset+t*.82+.005),0,.009,collar+.001,.0028,48);
  for(let j=0;j<10;j++){
    const a=TAU*j/10;
    shop.bead(spacer,'edge',[.79*collar*cos(a),yy(offset+t*.82+.006),.79*collar*sin(a)],.0026);
  }
  const ext=u=>[0,sign*(tipY+u),0];
  shop.rod(fastener,'steel',ext(-.008),ext(.001),collar,collar,28);
  shop.rod(fastener,'nickel',ext(.001),ext(.01),.011,.01,6);
  shop.rod(fastener,'black',ext(.01),ext(.011),.006,.006,18);
  shop.rod(fastener,'steel',ext(.011),ext(.013),.004,.004,20);
  shop.wire(fastener,'edge',[[-.008,sign*(tipY+.01),.005],ext(.013),[.008,sign*(tipY+.011),-.006]],.00091);
  if(ad){
    // Existing moulded glass-fibre leg, axle, and flexible brake hose.
    const upper=[5.711,sign*.241,.274];
    shop.cover(leg,'forged',[5.71,sign*.216,.274],[.108,.057,.056],.008,[sign*-.35,.168,sign*.15]);
    for(const h of [-.032,.032]){
      shop.bolt(leg,[5.712+h,sign*.244,.278],[0,sign,.15],.0057);
    }
    shop.line(leg,'rubber',[[5.702,sign*.183,.272],upper,[5.722,sign*.246,.278]],.0031,'brass');
    shop.rod(leg,'steel',[5.9,sign*.378,.125],[5.9,sign*.408,.125],.0095);
    shop.rod(leg,'nickel',[5.9,sign*.383,.125],[5.9,sign*.392,.125],.017,.017,6);
  }else{
    // Internal support under the removable aluminium spat. Attachment,
    // bearings and hydraulic hardware are an illustrative reconstruction.
    const inner=sign*.911;
    const column=[x,sign*.974,.48];
    shop.rod(leg,'steel',[x,y,1.004],column,.031,.025,24);
    shop.rod(leg,'nickel',column,[x,inner,.231],.023,.021,24);
    shop.cover(leg,'forged',[x,inner,.218],[.064,.042,.082],.009,[sign*-.125,0,0]);
    shop.rod(leg,'nickel',[x,sign*.871,z],[x,sign*1.087,z],.0117,.0117,24);
    shop.rod(leg,'steel',[x,sign*.869,z],[x,sign*.887,z],.018,.018,6);
    shop.rod(leg,'steel',[x,inner,.24],[x+.058,sign*.98,.486],.0104);
    for(const [h,y0,r] of [[.982,1.005,.052],[.937,1.002,.04],[.747,.99,.034],[.663,.986,.031],[.51,.976,.032],[.479,.974,.031]]){
      setCylinder(shop,leg,'cast',x,sign*y0,h,r,r,.016);
      shop.bolt(leg,[x-r,sign*y0,h+.008],[-1,0,0],.0053);
    }
    shop.cover(leg,'forged',[x,y,.991],[.173,.123,.042],.009);
    for(const d of [-1,1])for(const j of [-1,1]){
      shop.bolt(leg,[x+.068*d,y+.042*j,1.011],[0,0,1],.0077);
    }
    shop.line(leg,'rubber',[[2.921,sign*.968,1.006],[2.929,sign*.972,.928],[2.934,sign*.962,.716],
      [2.943,sign*.956,.564],[2.998,sign*.95,.487],[3.066,sign*.956,.481],[3.09,sign*.965,.47]],.0045,'nickel');
    for(const h of [.64,.832])shop.rod(leg,'nickel',[x,sign*.976,h],[2.934,sign*.964,h],.009);
    shop.cover(leg,'steel',[3.074,sign*.966,.48],[.046,.023,.026],.004);
    shop.rod(leg,'steel',[3.063,sign*.974,.48],[x,sign*.974,.479],.006);
  }
  return {g,leg,fairing,spin,rotating,spacer,yoke,fastener,update(p,v,bay){
    const w=p.wheels[index],apart=bay?v.spread:0;
    fairing.visible=!ad&&(bay?!v.uncover&&apart===0:!(v.mode==='cutaway'&&(v.bare||!index&&!v.axis)));
    spin.position.y=y+sign*apart*R*4;
    rotating.position.y=y+sign*apart*R*1.41;
    spacer.position.y=y+sign*apart*R*.68;
    fastener.position.y=y+sign*apart*R*5.87;
    spin.rotation.y=rotating.rotation.y=w.angle;
    moving.position.y=sign*.00048*w.pressure;
  }};
}
function noseUnit(g,shop,ad,wheel){
  const x=ad?1.77:.395,r=wheel.radius;
  const top=group(g,'Nose bearing'),fork=group(g,'Fork',x,0,ad?.2:.36),spin=wheel.pivot;
  const fixed=group(g,'Upper strut'),arm=group(g,'Scissors');
  fork.add(spin);spin.position.sub(fork.position);
  const links=[];
  if(ad){
    for(const [z,rad,h,m] of [[.186,.018,.01,'nickel'],[.197,.013,.026,'steel'],[.223,.018,.01,'alu'],[.234,.015,.037,'forged'],[.268,.021,.013,'steel']])
      setCylinder(shop,top,m,x,0,z,rad,rad,h);
    shop.cover(top,'forged',[1.769,0,.284],[.086,.115,.016],.003);
    for(const s of [-1,1]){
      shop.bolt(top,[1.77,.042*s,.293],[0,0,1],.005);
      shop.rod(fork,'steel',[0,0,.02],[0,.034*s,.02],.006);
      shop.bead(fork,'nickel',[0,.034*s,.02],.0057);
      shop.rod(fork,'nickel',[.06,s*.049,-.105],[.06,s*.061,-.105],.009,.0077,6);
      const eye=vec(1.863,.042*s,.271),end=vec(0,.034*s,.02);
      const link=group(g,'Steering link',...eye.toArray());
      shop.rod(link,'steel',[0,0,0],[1,0,0],.0021);
      shop.rod(link,'nickel',[.72,0,0],[.97,0,0],.0036);
      shop.rod(top,'steel',[1.798,.042*s,.28],eye.toArray(),.0038);
      shop.bead(top,'steel',eye.toArray(),.006);
      links.push({eye,end,link});
    }
  }else{
    // Equal length torque links meet at a floating elbow. The elbow is
    // solved from the distance between the two eyes for every stroke.
    for(const [z,r0,h,m] of [[.452,.029,.012,'rubber'],[.466,.039,.012,'steel'],[.51,.051,.01,'cast'],[.743,.049,.014,'steel']])
      setCylinder(shop,top,m,x,0,z,r0,r0,h);
    for(const side of [-1,1]){
      const y=.012*side;
      for(const z of [.49,.36]){
        const link=group(arm,'Torque link');
        shop.rod(link,'steel',[0,0,0],[.091,0,0],.0055);
        for(const a of [0,.091])shop.rod(link,'nickel',[a,-.006,0],[a,.006,0],.010,.010,18);
        links.push({link,eye:vec(x+.037,y,z),end:vec()});
      }
      shop.rod(top,'steel',[x+.028,y,.49],[x+.037,y,.49],.0088);
      shop.rod(fork,'steel',[.001,y,0],[.037,y,0],.0088);
      shop.bolt(fork,[.037,y,0],[0,side,0],.0057);
    }
    setCylinder(shop,fork,'edge',0,0,-.008,.025,.025,.021);
    shop.rod(fork,'steel',[0,.052,0],[0,-.052,0],.013);
  }
  const dir=vec(),unit=vec(1,0,0);
  return {g,top,fixed,fork,spin,update(p,v,bay){
    const away=bay?v.spread:0;
    spin.rotation.y=p.wheels[2].angle;spin.position.y=-r*2.3*away;
    const stroke=ad?0:bay?.072*v.stroke:0;
    fork.rotation.z=ad?-PI/9*p.air.yaw:0;
    fork.position.z=ad?.2:.36+stroke;
    for(const {eye,end,link} of links){
      if(ad)dir.copy(end).applyQuaternion(fork.quaternion).add(fork.position);
      else{
        eye.z=eye.z>.47?.49:.36+stroke;
        const half=(.13-stroke)*.5;
        dir.set(x+.037+Math.sqrt(.091**2-half**2),eye.y,.49-half);
      }
      dir.sub(eye);
      link.position.copy(eye);
      if(ad)link.scale.x=dir.length();link.quaternion.setFromUnitVectors(unit,dir.normalize());
    }
  }};
}
export function landing(stage,model,plant,mats){
  const {twin:ad}=plant,shop=new Shop(mats,stage.lite);
  const parts=model.parts,root=group(stage.scene,'Undercarriage');
  const legs=['L','R'].map((n,i)=>mainUnit(group(root,'Main '+n),shop,ad,i?1:-1,parts['wheel_'+n],i));
  const nose=noseUnit(group(root,'Nose carriage'),shop,ad,parts.wheel_N);
  const pick=y=>legs[+(y>0)];
  const abs=Math.abs;
  if(ad){
    const leg=(x,y,z)=>x>5.62&&x<6.04&&z<.301&&abs(y)<.55&&abs(y)>.18?pick(y).leg:false;
    partition(model.model,{AD1Dark:leg,AD1Leg:leg,AD1Steel:(x,y,z)=>{
      if(x>1.68&&x<1.98&&z<.273&&abs(y)<.11)return nose.fork;
      if(x<5.84||x>5.96||z>.19||abs(y)>.54||abs(y)<.381)return false;
      if(Math.hypot(x-5.9,z-.125)>.017)return true;
      return pick(y).leg;
    }});
  }else{
    const take=(name,x,y,z)=>{
      if(x>.299&&x<.535&&abs(y)<.09&&z<.93){
        if(name==='Katy_steel'&&x>.425&&z>.369&&z<.488)return true;
        return z<.45||name==='Katy_chrome'?nose.fork:nose.fixed;
      }
      if(abs(abs(y)-1.005)>.159||x<2.61||x>3.451||z>1.015)return false;
      if(name==='KatySilver'&&(abs(x-2.97)>.188||abs(abs(y)-1.005)>.085))return false;
      if(name!=='KatySilver'&&z>.801)return false;
      const unit=pick(y);
      return name==='Katy_rubber'?unit.leg:unit.fairing;
    };
    const rules={};
    for(const m of ['KatyBareAlu','KatySilver','Katy_alu','Katy_steel','Katy_chrome','Katy_zinc','Katy_placard','Katy_dark','Katy_rubber','Katy_seam'])
      rules[m]=(x,y,z)=>take(m,x,y,z);
    partition(model.model,rules);
  }
  shop.flush();legs.push(nose);
  function update(v){
    const bay=v.mode==='cutaway'&&v.bay;
    root.visible=bay?bay==='gear':v.mode==='exterior'||v.mode==='cutaway';
    if(!root.visible)return;
    for(let i=0;i<legs.length;i++){
      const unit=legs[i];
      unit.g.visible=!bay||i===v.gear;
      if(unit.g.visible)unit.update(plant,v,!!bay);
    }
  }
  return {root,legs,update};
}
