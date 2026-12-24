import {group,vec,clamp,step,cos,sin,PI,D,mix,sample,sides,breadth,chZ,bodyZ,hoodPoint,hoodWidth,hoodBreak,hatchAxis,canopyTravel,
  tailSection,tailCone,tailBlend,rootStart,rootEnd,rootEdge,
  fitWing,hinge,forecast,aft,wingZ,wingStart,innerEnd,outerStart,span,podGroup,rad,WELLS} from './shape.js';

import {dischargeFace} from './dump.js';
import {brakeDoors} from './chute-hatch.js';
import {sightRoof,aftOptic} from './periscope.js';
import {opticalWindow} from './optical-windows.js';
import {refuelDoor} from './receiver.js';
import {airData} from './airdata.js';
import {elevonInput,rudderInput} from './pose.js';

const edge=(x,s,t=1)=>[x,s*breadth(x),bodyZ(x,breadth(x),t)];
const cut=(x,y,t=1)=>[x,y,bodyZ(x,y,t)];
function* upper(g,b,s){
  const panels=[1.02,1.95,3.062,3.437,3.94,4.68,4.806,5.403,6.738,7.772,8.116,8.498,8.967,9.475,10.041,10.447,10.89,11.005,12.042,14.53,16.518,16.97,17.593,20.6,22.03,23.252,26.8,28.812,29.122426,29.353228,29.786,29.9,30.6,31.34,32.17,32.454,32.652,32.696,32.74];
  const n=b.flight?16:b.lite?24:35,fine=b.near||!b.flight&&!b.lite;
  for(let i=1;i<panels.length;i++){
    const a=panels[i-1],c=panels[i],len=c-a;
    const cheek=a>=26.8&&c<=rootStart,cone=a>=rootStart;
    // (closer rows where the fillet runs slantwise through them, or its highlight crumples)
    const steps=Math.ceil(len*(cheek||cone?fine?15:cone?11:8:a<10||a>28?11:3))+2,round=fine?40:n;
    const inner=x=>a>=4.68&&c<=8.498?hoodWidth(x):a===8.967?.191:a===11.005?.277:a>=28.812&&c<=29.786?.412:0;
    // Towards the tail the rows run round the body: over the cone, through the fillet and along the flat strip at the
    // elevon's root. Only the part outside that strip narrows to the diagonal hinge.
    const skin=(t,edge,limit=breadth)=>{
      const patch=(lo,hi,k)=>b.sheet(g,'skin',t,steps,k,(u,v)=>{
        const x=mix(a,c,u);return cut(x,s*mix(lo(x),hi(x),v),t);
      });
      const along=(k,fn)=>b.sheet(g,'skin',t,steps,k,(u,v)=>{
        const x=mix(a,c,u),[y,z]=fn(x,v);return [x,s*y,z];
      },true);
      if(cone)along(round,(x,v)=>tailCone(x,v,t,edge(x)));
      else if(cheek){
        along(round,(x,v)=>tailBlend(x,v,t,edge(x),Math.round(.6*round)/round,Math.round(.82*round)/round));
        // (from where the fillet's sheet ends: ahead of the hinge it reaches out past the elevon's root)
        patch(x=>tailSection(x,1,t,edge(x))[0],limit,fine?18:b.flight?6:10);
      }else patch(edge,limit,n);
    };
    skin(1,inner);
    if(a===10.041){
      for(const [y,Y] of [[.406,.61],[1.05,1.828],[.61,1.05]]){
        const window=y===.61;
        if(window)opticalWindow(b,g,'oblique',s);
        else b.sheet(g,'skin',-1,steps,14,(u,v)=>{
          const x=mix(a,c,u);return cut(x,s*mix(y,Math.min(Y,breadth(x)),v),-1);
        });
      }
    }else{
      const lim=a===22.03?WELLS.main[2]:0;
      // Nose doors meet the belly in a shallow recess.
      const w=a>=8.116&&c<=10.89?WELLS.nose[2]:a===3.062?.735:0;
      skin(-1,()=>w,lim?()=>lim:breadth);
    }
    if(!cone)b.grid(g,'hood',steps,3,(u,v)=>{
      const x=mix(a,c,u),y=breadth(x);
      return [x,s*(y+.006*step(1.02,1.28,x)*sin(v*PI)),mix(bodyZ(x,y,1),bodyZ(x,y,-1),v)];
    });
    yield;
  }
  // The fixed strip between the cone and the inboard elevon, with its fillets, its cut edge and its raked trailing edge.
  for(const [a,c]of [[rootStart,30.55],[30.55,rootEnd]]){
    const steps=Math.ceil((c-a)*(b.flight?9:14)),k=b.flight?6:10;
    for(const t of sides)b.sheet(g,'skin',t,steps,k,(u,v)=>{
      const x=mix(a,c,u),[y,z]=tailSection(x,v,t,0,0,.55);return [x,s*y,z];
    },true);
    b.grid(g,'hood',steps,2,(u,v)=>{
      const x=mix(a,c,u),[y,z]=tailSection(x,1,1,0,0,.55);return [x,s*(y+.003*sin(v*PI)),mix(z,tailSection(x,1,-1,0,0,.55)[1],v)];
    });
  }
  b.grid(g,'hood',4,2,(u,v)=>[rootEnd+.002*sin(v*PI),s*rootEdge(rootEnd)*u,.2191+.004*(1-2*v)]);
  yield;
  // Downward viewing optical slit spans both sides of the removable nose.
  opticalWindow(b,g,'nose',s);
  return yield* servicePanels(b,g,s);
}
import {heel,heelPlate,rudderSeat,nozzleGuide,positionLight} from './fairing.js';
import {canopyTrim} from './hatch.js';
import {retainers,flushHead} from './retainers.js';
import {bow,frontPanes} from './windscreen.js';
import {servicePanels} from './plates.js';
function* canopy(b,plane,shell){
  const covers=[];
  for(const s of sides){
    const fixed=shell(s);
    bow(b,fixed,s);
    for(let part=0;part<6;part++){
      yield;
      const a=hoodBreak[part],end=hoodBreak[part+1],glass=[2,4].includes(part);
      if(part===0){frontPanes(b,fixed,s);continue}
      const lift=part===2||part===4;
      let g=fixed;
      if(lift){
        const hinge=group(fixed,part===2?'Pilot hatch':'Observer hatch',...hatchAxis(end).toArray());
        g=group(hinge,'Shell',-end,0,-hinge.position.z);covers.push({hinge,front:part===2});
      }
      const point=(u,v)=>hoodPoint(mix(a,end,u),s*v);
      const lo=part===2?.044:.19,hi=part===2?.57:.614;
      const left=u=>part===2?.247+.097*u:.354;
      const right=u=>part===2?.91-.064*u:.852;
      const panel=(m,L,H,A,B,n,k)=>b.grid(g,m,n,k,(u,v)=>{
        const xn=mix(L,H,u),t=clamp((xn-lo)/(hi-lo));
        return point(xn,mix(A(t),B(t),v));
      });
      if(!glass)panel('hood',0,1,()=>0,()=>1,7,13);
      else{
        panel('hood',0,lo,()=>0,()=>1,6,18);
        panel('hood',hi,1,()=>0,()=>1,10,18);
        if(part===2){
          sightRoof(b,g,s,a,end,point,lo,hi,left);
          if(s<0)covers.at(-1).optic=aftOptic(b,g);
        }else panel('hood',lo,hi,()=>0,left,14,8);
        panel('glazing',lo,hi,left,right,b.lite?15:25,b.lite?10:18);
        panel('hood',lo,hi,right,()=>1,14,6);
        yield* retainers(b,g,s,part,point,lo,hi,left,right);
      }
      if(lift){
        for(const t of [0,1]){
          const edge=sample(23,v=>point(t,v));
          b.wire(g,'joint',edge,.0095,7,25);
          b.wire(g,'graphite',edge.map(([x,y,z])=>[x+(t?-.012:.012),y,z-.013]),.0128,10,30);
        }
        const sill=sample(16,u=>point(u,1));
        b.wire(g,'seal',sill,.011,8,19);
        b.wire(g,'grey',sill.map(([x,y,z])=>[x,y-s*.012,z-.014]),.0145,8,19);
        b.wire(fixed,'joint',sill.map(([x,y,z])=>[x,y,z-.012]),.016,8,19);
        if(!b.flight){
          const track=sill.map(([x,y,z])=>[x,y+s*.015,z-.007]);
          b.wire(fixed,'plateLip',track,.0074,9,19);
          for(const [i,p]of track.entries())if(i%2)flushHead(b,fixed,[p[0],p[1]+s*.005,p[2]+.005],[0,s*.72,.68],.0049,7.59*i,'plateLip');
          const leaf=covers.at(-1);
          leaf.jack=canopyTrim(b,g,fixed,s,leaf.hinge,point);
        }
      }
    }
  }
  return covers;
}
function* wings(b,g,s,movers){
  for(const out of [false,true]){
    const left=out?outerStart:wingStart,right=out?span:innerEnd,controlA=out?5.345:1.009,controlB=out?8.069:2.704;
    const ys=out?[left,5.02,5.245,controlA,5.904,6.045,7.4,controlB,8.27,8.4,8.466,span]:[left,2.5,2.65,controlB,3.29,innerEnd];
    for(const t of sides){
      for(let k=1;k<ys.length;k++){
        const a=ys[k-1],z=ys[k],end=y=>z<=controlB&&a>=controlA?hinge(y)-.011:aft(y);
        const formed=b.micro&&t>0&&a<7.41;
        const nh=Math.max(6,Math.ceil((z-a)*(formed?86:!out&&a<1.99?(b.lite?16:36):b.lite?9:19)));
        // Separate heel patches create actual main wheel bay openings.
        const well=t<0&&!out;
        yield;
        const panel=(X,Y,n)=>b.sheet(g,'wing',t,n,nh,(u,v)=>{
          const y=mix(a,z,v),x=mix(X(y),Y(y),X===forecast?u*(.306+.694*u):u);
          return fitWing([x,s*y,wingZ(x,y,t)]);
        });
        if(well){
          panel(forecast,()=>22.03,b.lite?8:16);
          panel(()=>23.252,end,b.lite?9:18);
          if(a<2.949&&z>2.949){
            b.sheet(g,'wing',t,5,12,(u,v)=>{const y=mix(2.949,z,v),x=mix(22.03,23.252,u);return fitWing([x,s*y,wingZ(x,y,t)])});
          }else if(a>=2.949)panel(()=>22.03,()=>23.252,6);
        }else panel(forecast,end,formed?52:b.lite?17:31);
        // Give the edge a rolled nose. Build each quadrant only once.
        // Two overlaid sheets here cause shimmering in a grazing close-up.
        for(const f of [forecast,end])b.grid(g,f===end?'joint':'graphite',f===forecast&&!b.flight?5:2,nh,(u,v)=>{
          const y=mix(a,z,v),x=f(y),high=wingZ(x,y,1),low=wingZ(x,y,-1);
          const angle=u*PI*.5,offset=f===forecast?-Math.min(.009,.417*(high-low)):.002;
          return fitWing([x+offset*cos(angle),s*y,(high+low)*.5+t*(high-low)*.5*sin(angle)]);
        });
      }
    }
    const a=controlA+.012,c=controlB-.016;
    yield;
    for(const end of [0,1]){
      const edge=end?controlB:out?controlA:.988,lip=end?c:a;
      const reach=out||end?1:.604;
      // Lapped edge strips sit below both skins. The root ends where
      // the tail cone narrows. Keep the swept surface free to rotate.
      const strip=(u,v,d)=>{
        const y=mix(edge,lip,v),x=mix(hinge(y)-.011,aft(y)-.003,u*reach);
        const top=wingZ(x,y,1),low=wingZ(x,y,-1);
        return fitWing([x,s*y,mix(low,top,.5+d)]);
      };
      b.grid(g,'lipSeal',22,2,(u,v)=>strip(u,v,0));
      if(out||end)b.grid(g,'lipSeal',22,2,(u,v)=>strip(u,0,v-.5));
    }
    const anchor=[hinge(a),s*a,wingZ(hinge(a),a,0)];
    anchor[2]=(wingZ(anchor[0],a,1)+wingZ(anchor[0],a,-1))/2;
    const pivot=b.pivot(g,out?'Outboard elevon':'Inboard elevon',anchor,h=>{
      const point=(u,v,t)=>{
        const y=mix(a,c,v),x=mix(hinge(y)+.006,aft(y),u);
        return fitWing([x,s*y,wingZ(x,y,t)]);
      };
      for(const t of sides)b.sheet(h,'wing',t,11,27,(u,v)=>point(u,v,t));
      for(const end of [0,1]){
        for(const edge of [true,false])b.grid(h,edge?'graphite':'lipSeal',20,1,(u,v)=>{
          const q=t=>edge?point(end,u,t):point(u,end,t);return q(v?1:-1);
        });
      }
    });
    // Recessed leading-edge nose and continuous hinge seal. The circular
    // section swings inside a fixed cove, leaving no sight line to the sky.
    const seal=(y,a,r)=>{
      const x=hinge(y),high=wingZ(x,y,1),low=wingZ(x,y,-1);
      return [x+(high-low)*r*cos(a),s*y,(high+low)*.5+(high-low)*r*sin(a)];
    };
    b.grid(g,'joint',26,12,(u,v)=>seal(mix(a-.009,c+.009,u),PI*(.5+v),.482));
    b.grid(pivot.children[0],'graphite',26,16,(u,v)=>seal(mix(a,c,u),PI*(.478+v*1.044),.437));
    if(!b.flight)for(let j=0;j<(out?12:8);j++){
      const m=mix(a,c,(j+.5)/(out?12:8));
      b.grid(g,'bleed',1,11,(u,v)=>seal(m+.045*(u-.5),PI*(.5+v),.495));
    }
    const axis=vec(hinge(c)-hinge(a),s*(c-a),(wingZ(hinge(c),c,1)+wingZ(hinge(c),c,-1))*.5-anchor[2]).normalize();
    movers.push({s,out,pivot,axis});
  }
  positionLight(b,g,s);
}
function tail(b,g,s,movers){
  const base=podGroup(g,s,'Fin root'),root=8.974;
  const axis=vec(0,-s*sin(15*D),cos(15*D));
  const point=(v,u,t)=>{
    const z=mix(.982,3.547,v),fore=6.907+v*1.976,aft=11.731-.494*v;
    const x=mix(fore,aft,u),span=(.028+.135*(1-v))*(.045+.955*sin(u*PI)**.627);
    const y=-s*(z-.89)*.268+t*span;
    return [x,y,z+(.027*sin(PI*u))*v+(heel(x,y,s)-.982)*(1-v)**4];
  };
  const pivot=b.pivot(base,'All-moving fin',[root,0,.94],h=>{
    for(const t of sides)b.grid(h,'fin',b.lite?21:29,b.lite?36:51,(v,u)=>point(v,u,t));
    heelPlate(b,h,point);
    for(const e of [0,1])for(const edge of [0,1]){
      b.grid(h,'graphite',edge?(b.lite?21:29):(b.lite?36:51),1,(u,v)=>edge?point(u,e,2*v-1):point(e,u,2*v-1));
    }
  });
  movers.push({s,pivot,axis,fin:true});
  rudderSeat(b,base,s);
  nozzleGuide(b,base,s);
}
export function* airframe(b,root){
  for(const [key,color]of [['portNav',0xbe2426],['stbdNav',0x157956]]){
    const lamp=b.m[key]=b.m.glass.clone();
    lamp.name=key==='portNav'?'Port position lamp':'Starboard position lamp';
    lamp.color.setHex(color);lamp.emissive.setHex(color);lamp.emissiveIntensity=0;
    if(!b.flight){lamp.roughness=.116;lamp.transparent=true;lamp.opacity=.809;lamp.depthWrite=false;lamp.forceSinglePass=true}
  }
  const skins=sides.map(s=>group(root,s<0?'Port skin':'Starboard skin')),shell=s=>skins[s>0?1:0],movers=[];
  const nose=group(root,'Air data boom'),locks=[];
  for(const s of sides){
    const g=shell(s);
    locks.push(...yield* upper(g,b,s));yield* wings(b,g,s,movers);yield;tail(b,g,s,movers);
    yield;dischargeFace(b,g,s);
  }
  const covers=yield* canopy(b,root,shell);
  yield;airData(b,nose);yield;
  const bridge=group(root,'Star tracker window');
  opticalWindow(b,bridge,'stellar');
  const slipway=refuelDoor(b,root),{door}=slipway;yield;
  const hatch=brakeDoors(b,shell);
  return {skins,nose,covers,movers,locks,bridge,door,slipway,chuteHatches:hatch.doors,update(p,v){
    hatch.update(p,v);
    for(const {pivot,n,front} of locks){
      const travel=step(0,.13,front?p.canopy:p.rear);
      pivot.quaternion.setFromAxisAngle(n,-PI*.5*travel);
    }
    for(const k of ['portNav','stbdNav'])b.m[k].emissiveIntensity=p.powered&&p.sw.nav?3:0;
    const opening=v.mode==='cutaway'&&!v.axis;
    const bay=!!v.bay;
    for(const [i,g]of skins.entries())g.visible=!bay&&(!opening||!v.bare&&i===+(v.side!==1));
    nose.visible=!bay&&!(opening&&v.bare);bridge.visible=door.visible=!bay&&!opening;
    slipway.update(p,v);
    if(b.m.slipLamp)b.m.slipLamp.emissiveIntensity=p.powered?2.55*p.refuel:0;
    for(const {hinge,front,jack,optic}of covers){
      hinge.rotation.y=(front?p.canopy:p.rear)*canopyTravel;jack?.();
      optic?.(v.periscope||0,v.lookAngle||0);
    }
    const yaw=rudderInput(p);
    for(const {s,pivot,axis,fin}of movers)pivot.quaternion.setFromAxisAngle(axis,fin?.33*yaw:-s*.332*elevonInput(p,s));
  }};
}
