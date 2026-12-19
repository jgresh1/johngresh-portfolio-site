// The AD-1 front screen is fixed. Its two transverse bows meet at a
// raked joint. Katy's glazing and its flared foot lift away as one assembly
// in the inspection display (illustrative removal, not a prescribed motion).
import * as T from 'three';
import {profile,curve} from './frame.js';
import {vec,group,Shop,object,turned,surface,PI,TAU} from './metal.js';
import {partition} from './panel.js';

export function canopy(body,ad,mats,lite){
  const pivot=ad?vec(3.686,0,.918):vec(1.87,0,1.551);
  const axis=vec(0,1,0),targets=[];
  const g=group(body,'Opening canopy',...pivot.toArray());
  const rail=group(body,'Cockpit sill hardware');
  const shop=new Shop(mats,lite),toHood=()=>g;
  const local=a=>vec(...a).sub(pivot).toArray();
  let strut,handle;
  if(ad){
    const joint=(x,z)=>x-.5*Math.max(z-.5443,0);
    // The offset metal flanges overlap the mathematical seam by a fraction
    // of a millimetre. Split on the object boundary retained by the exporter.
    let moving=true;
    const frame=(x,y,z)=>{
      if(x>4)moving=false;
      if(x<2.39||x>3.72||z<.532)return false;
      const s=joint(x,z);
      return s>2.398||s>2.3968&&moving?g:false;
    };
    const screw=(x,y,z)=>{
      if(y>.277&&z>.618&&z<.699&&(Math.abs(x-2.663)<.022||Math.abs(x-3.403)<.022))return g;
      const s=joint(x,z);
      return z>.54&&s>2.402&&s<3.53&&(s<2.46||s>3.45||Math.abs(y)>.298)?g:false;
    };
    partition(body,{AD1Glass:(x,y,z)=>joint(x,z)>2.4?g:false,AD1White:frame,
      AD1Dark:screw,AD1Screw:screw});
    // Two starboard air vents. The source mesh carries the outer discs.
    // Fit the inner face of each hole to the local slope of the acrylic.
    for(const [centre,norm] of [
      [[2.66305,.31036,.64136],[-.131,.86248,.48884]],
      [[3.40285,.35098,.66394],[-.00659,.9729,.23115]]
    ]){
      const vent=group(g,'Canopy air vent',...local(centre));
      vent.quaternion.setFromUnitVectors(vec(1,0,0),vec(...norm).normalize());
      shop.torus(vent,'rubber',-.0014,.0213,.00162,48);
      shop.lathe(vent,'alu',[[-.002,.019],[-.003,.021],[-.0055,.02],[-.0062,.018],[-.006,.013],[-.004,.0118],[-.002,.0118]],44);
      shop.torus(vent,'black',-.0048,.0124,.00109,40);
      shop.lathe(vent,'forged',[[-.005,.0122],[-.003,.0104],[-.003,0]],36);
      for(let i=0;i<3;i++){
        const a=i*2*Math.PI/3;
        shop.bolt(vent,[-.006,.016*Math.cos(a),.016*Math.sin(a)],[-1,0,0],.00133);
      }
      for(let i=-2;i<=2;i++){
        const z=.0039*i;
        shop.box(vent,'nickel',[-.0047,0,z],[.0022,2*Math.sqrt(.011**2-z**2),.00064],[0,.33,0]);
      }
    }
    const f=profile(true),sill=curve([[1.47,.465],[1.9,.52],[2.6,.552],[3.30,.575],[3.86,.600]]);
    function edgeAt(x,s){
      const z=sill(x);
      let lo=-PI/2,hi=PI/2;
      for(let j=0;j<18;j++){
        let a=(lo+hi)*.5;
        if(f(x,a)[2]>z)hi=a;else lo=a;
      }
      return [x,s*f(x,(lo+hi)*.5)[1],z];
    }
    for(const sign of [-1,1]){
      // One continuous compressed seal under both bows. The rail follows
      // the actual airframe instead of a chord between six sample points.
      const railPt=Array.from({length:75},(_,i)=>edgeAt(1.826+1.71*i/74,sign));
      shop.add(rail,'rubber',surface(74,12,(u,v,i)=>{
        const [x,y,z]=railPt[i],t=TAU*v;
        return [x,y+sign*(.0014+.00333*Math.cos(t)),z-.00026+.00268*Math.sin(t)];
      },true));
      const path=Array.from({length:49},(_,i)=>edgeAt(2.403+1.125*i/48,sign));
      shop.wire(rail,'steel',path.map(([x,y,z])=>[x,y-sign*.011,z-.004]),.0043,10,56);
      shop.wire(g,'rubber',path.map(([x,y,z])=>local([x,y-sign*.005,z+.0058])),.00375,11,56);
      for(let i=0;i<path.length;i+=5){
        const [x,y,z]=path[i];
        shop.bolt(rail,[x,y-sign*.011,z+.0001],[0,0,1],.0028);
      }
    }
    // NASA AD-1 flight manual, appendix 3, pp. 219-220. The pivot is at
    // the crown of the aft hoop. The pilot enters from the port sill.
    for(const s of [-1,1]){
      const y=s*.067;
      const fixed=at=>[pivot.x,y+at,pivot.z];
      shop.rod(rail,'steel',fixed(-.028),fixed(.028),.0048);
      shop.rod(rail,'nickel',fixed(-.026),fixed(-.013),.007);
      shop.rod(rail,'nickel',fixed(.013),fixed(.026),.007);
      shop.cover(rail,'alu',[3.705,y,.916],[.044,.049,.011],.002);
      shop.rod(g,'edge',local(fixed(-.013)),local(fixed(.013)),.007);
      shop.cover(g,'alu',local([3.665,y,.917]),[.046,.023,.011],.002);
      for(const j of [-1,1]){
        shop.bolt(rail,[3.718,y+.017*j,.921],[0,0,1],.0026);
        shop.bolt(g,local([3.663+.011*j,y,.922]),[0,0,1],.0024);
      }
    }
    // A single inboard slider withdraws two locking hooks. The matching
    // external lever is linked at the yellow identification plate.
    const slide=group(rail,'Canopy lock rod');
    for(const [x,y,z] of [[2.627,-.317,.553],[3.278,-.34,.575]]){
      shop.cover(rail,'steel',[x,y,z-.017],[.089,.016,.024],.004);
      shop.rod(rail,'nickel',[x-.022,y,z-.016],[x+.032,y,z-.014],.005);
      shop.cover(g,'edge',local([x,y,z+.005]),[.024,.019,.024],.003);
      shop.rod(g,'steel',local([x,y-.011,z]),local([x,y+.011,z]),.0046);
      shop.wire(slide,'forged',[[x+.016,y+.006,z-.018],[x+.01,y+.006,z+.004],[x-.006,y+.006,z+.004]],.0031);
    }
    shop.wire(slide,'steel',[[2.638,-.311,.536],[2.803,-.319,.541],[3.29,-.334,.557]],.0034);
    const grip=group(rail,'Inside canopy latch',2.805,-.317,.536);
    shop.rod(grip,'nickel',[0,-.008,0],[0,.022,-.016],.0055);
    shop.rod(grip,'gold',[-.054,.022,-.016],[.019,.022,-.016],.009,.0095,20);
    for(let i=0;i<10;i++)shop.rod(grip,'dark',[-.05+i*.0064,.022,-.016],[-.0491+i*.0064,.022,-.016],.00953);
    shop.cover(rail,'forged',[2.803,-.32,.51],[.166,.009,.045],.004,[0,-.035,-.071]);
    shop.rod(rail,'nickel',[2.8,-.357,.52],[2.8,-.314,.52],.006);
    const lever=group(rail,'External release',2.795,-.356,.52);
    shop.cover(lever,'gold',[.021,-.002,0],[.062,.006,.013],.002,[0,-.04,-.071]);
    shop.rod(lever,'nickel',[0,0,0],[0,-.007,0],.007);
    targets.push({id:'canopy',at:vec(-.021,.022,-.016),r:.024,zone:'sill',pivot:grip});
    handle=f=>{
      const u=Math.min(f/.18,1);
      grip.position.x=2.805+.064*u;grip.position.y=-.317+.015*Math.sin(u*Math.PI);
      slide.position.x=.038*u;lever.rotation.y=-1.05*u;
    };
    // The stay is on the opposite side to keep the entrance clear.
    const base=vec(3.446,.333,.557),lug=vec(2.662,.327,.578).sub(pivot);
    shop.rod(rail,'steel',[3.446,.359,.562],base.toArray(),.008);
    shop.bead(rail,'nickel',base.toArray(),.009);
    shop.rod(g,'steel',lug.toArray(),local([2.662,.341,.578]),.008);
    shop.bead(g,'nickel',lug.toArray(),.009);
    const barrel=group(rail,'Canopy stay',...base.toArray());
    shop.rod(barrel,'black',[0,0,0],[.532,0,0],.0062);
    shop.rod(barrel,'nickel',[.531,0,0],[.542,0,0],.007);
    const piston=object(barrel,turned([0,0,0],[1,0,0],.0036),mats.edge);
    piston.position.x=.536;
    const dir=vec(),X=vec(1,0,0);
    strut=()=>{
      dir.copy(lug).applyQuaternion(g.quaternion).add(pivot).sub(base);
      piston.scale.x=dir.length()-.536;
      barrel.quaternion.setFromUnitVectors(X,dir.normalize());
    };
  }else{
    const rivets=(x,y,z)=>{
      if(x<1.49||x>2.34)return false;
      const a=Math.abs(y);
      const flange=x<=2.206&&a>.138&&z>1.434&&z<1.561;
      const band=(Math.abs(x-2.208)<.0037||Math.abs(x-2.333)<.0037)&&z>1.635;
      return flange||band?g:false;
    };
    partition(body,{KatyGlass:toHood,KatyFrameAlu:toHood,Katy_sealant:toHood,Katy_alu:rivets});
    // Tie the headrest plate and shoulder-belt anchor bar to the rear former.
    shop.cover(rail,'forged',[2.281,0,1.688],[.03,.106,.224],.009,[0,.048,0]);
    shop.cover(rail,'carbon',[2.26,0,1.697],[.02,.091,.196],.007,[0,.048,0]);
    for(const sign of [-1,1]){
      shop.rod(rail,'alu',[2.236,sign*.142,1.539],[2.275,sign*.041,1.766],.0082);
      shop.rod(rail,'steel',[2.268,sign*.042,1.757],[2.353,sign*.042,1.757],.0086);
      shop.bolt(rail,[2.25,sign*.033,1.645],[-1,0,0],.004);
      const path=[[1.475,.105],[1.55,.172],[1.7,.198],[1.9,.208],[2.12,.213],[2.29,.214]]
        .map(([x,r])=>[x,sign*r,1.556]);
      shop.wire(g,'rubber',path.map(local),.0049);
      shop.wire(g,'alu',path.map(([x,y,z])=>local([x,y,z+.009])),.0058);
      shop.wire(g,'rubber',path.map(([x,y,z])=>local([x,y-sign*.003,z-.004])),.0048);
      const catchY=sign*.203;
      shop.rod(rail,'steel',[1.92,catchY,1.499],[1.92,catchY,1.531],.006);
      shop.cover(rail,'nickel',[1.92,catchY,1.526],[.054,.016,.018],.003);
      shop.cover(g,'alu',local([1.92,catchY,1.542]),[.041,.013,.028],.003);
      shop.rod(g,'steel',local([1.92,catchY-.01,1.536]),local([1.92,catchY+.01,1.536]),.0042);
    }
  }
  shop.flush();
  function update(f,mode){
    const t=f*f*(3-2*f);
    rail.visible=true;
    if(ad){
      handle(f);
      const a=Math.max(0,(f-.18)/.82);
      g.quaternion.setFromAxisAngle(axis,.888*a*a*(3-2*a));strut();
    }else{
      g.position.copy(pivot);
      g.position.x-=.141*t;g.position.z+=.656*t;
      g.rotation.y=.046*t;
    }
  }
  return {g,rail,update,targets};
}
