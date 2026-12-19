import * as T from 'three';
import {Shop,vec,surface,rings,along,turned,group,object,plaque,path3,PI,TAU,sin,cos,mix} from './metal.js';
import {framework,skewDrive,profile,aileronRun} from './frame.js';
import {spindle,pivotMount} from './pivot-mount.js';
import {cellsFor,vessel} from './cells.js';
import {ductAt} from './layout.js';
import {rampAt} from '../fly/inlet.js';
import {makeEngine} from './turbines.js';
import {distant} from './lod.js';
import {pressureLines,panelPlug} from './air-lines.js';
import {seatTrim} from './cabin.js';
import {collar,gland,electricalDetail,receiverDetail,pumpDetail,guides} from './fixtures.js';

// Keep every hose endpoint in the component coordinates. The same paths
// carry the animated tracing overlay and the uncoloured installed lines.
function routing(shop,frame,film){
  const highlights=group(frame,'Circuit tracing'),paths=[],keys={
    fuel:0xfca52f,air:0x17bbed,electric:0x5dcc83,controls:0xe75956
  };
  function route(g,channel,mat,pts,r,fittings=true,render=true,circuit=''){
    if(render){
      if(fittings)shop.line(g,mat,pts,r,channel==='fuel'?'brass':'steel');
      else shop.wire(g,mat,pts,r);
    }
    const path=path3(pts),length=path.getLength();
    if(render&&(channel==='fuel'||channel==='electric'||channel==='ports')){
      const count=Math.min(13,Math.floor(length/(channel==='ports'?.31:.224)));
      for(let j=1;j<=count;j++){
        const u=j/(count+1);
        collar(shop,g,path,u,r,j%3===1?'nickel':'steel',2.33);
      }
      if(fittings&&channel==='electric'&&!shop.lite){
        for(const far of [false,true])gland(shop,g,path,r,far);
        for(let t of [.065,.08])if(length>.466)collar(shop,g,path,t/length,r,'enamel',1.4);
      }
    }
    if(film)return path; // the film never enables the selectable trace overlay
    const count=Math.max(2,Math.min(21,Math.ceil(length/.21)));
    const color=channel==='ports'?(circuit==='pitot'?0xfd9637:0x24cde7):keys[channel];
    const parent=g===frame?highlights:group(g,channel+' trace');
    const light=new T.MeshBasicMaterial({color,transparent:true,opacity:.78,depthWrite:false,depthTest:false});
    const neon=object(parent,new T.TubeGeometry(path,Math.max(16,pts.length*6),Math.max(.005,r*1.3),7),light);
    const beads=new T.InstancedMesh(new T.SphereGeometry(Math.max(.012,r*1.8),7,5),new T.MeshBasicMaterial({color:new T.Color(color).lerp(new T.Color(0xffffff),.73),depthTest:false,transparent:true,depthWrite:false}),count);
    neon.castShadow=neon.receiveShadow=false;beads.frustumCulled=false;
    neon.renderOrder=41;beads.renderOrder=42;parent.add(beads);
    paths.push({path,neon,beads,channel,length,circuit,phase:0});return path;
  }
  const pt=vec(),M=new T.Matrix4();
  function update(key,plant,dt){
    for(const p of paths){
      const active=p.channel===key;
      p.neon.visible=p.beads.visible=active;
      if(!active)continue;
      const id=p.circuit,engine=plant.engines[+id.at(-1)||0];
      if(key==='ports'){
        // Pressure is communicated along the tubes without a steady
        // stream of air. A trapped side is dimmed on the bench.
        p.neon.material.opacity=(id==='pitot'?plant.ports.sealRam:plant.ports.sealStatic)?.18:.9;
        p.beads.visible=false;continue;
      }
      let speed=0;
      if(key==='fuel'){
        if(id==='equalizer')speed=Math.sign(plant.transfer)*Math.min(.68,Math.abs(plant.transfer)*9);
        else if(engine.pump&&engine.feed>.13)speed=id.startsWith('return')?(engine.bypass?.269:0):.335+.24*engine.power;
      }else if(key==='electric'&&plant.powered){
        if(id.startsWith('generator'))speed=engine.generating?-.69:engine.start?.72:0;
        else if(id.startsWith('skew'))speed=plant.skewMoving&&plant.sw[id]&&plant.enabled(id)?.664:0;
        else speed=id==='battery'&&plant.amps>0?-.387:.387;
      }else if(key==='air')speed=engine.n>.001||plant.air.speed>.3?.25+engine.n*1.61:0;
      const on=Math.abs(speed)>.0001;
      p.neon.material.opacity=on||key==='controls'?.81:.44;
      p.beads.visible=on;
      if(!on)continue;
      p.phase=(1+p.phase+speed*dt/p.length%1)%1;
      for(let j=0;j<p.beads.count;j++){
        p.path.getPointAt((j/p.beads.count+p.phase)%1,pt);
        p.beads.setMatrixAt(j,M.makeTranslation(pt.x,pt.y,pt.z));
      }
      p.beads.instanceMatrix.needsUpdate=true;
    }
  }
  return {paths,route,update};
}
// Seat the trays on rails between the same frame stations as the skin.
// Isolating strips and transverse clamps back the straps at their feet.
function equipmentSupports(shop,parent,ad){
  const f=profile(ad),racks=group(parent,'Equipment bearers');
  function tray(lo,hi,y,under,stations,feet,isTank){
    const z=under-(ad?.026:.015),edge=ad?.028:.018,mat=ad?'primer':'spruce';
    for(const side of [-1,1]){
      const cy=y*side;
      shop.cover(racks,mat,[(lo+hi)*.5,cy,z],[hi-lo,edge,edge],.0025);
      for(const x of stations){
        const pt=f(x,side<0?PI+1.17:-1.17,.019);
        const lug=[x,cy,z];
        shop.rod(racks,mat,pt,lug,edge*.32);
        shop.rod(racks,mat,pt,[x+(x<(lo+hi)*.5?.046:-.046),cy,z],edge*.24);
        shop.cover(racks,ad?'steel':'birch',lug,[edge*1.49,edge*1.38,edge*1.14],.0013);
        shop.bolt(racks,[x,cy+side*edge*.67,z],[0,side,0],edge*.19);
      }
    }
    for(const x of feet){
      const r=ad?.054:.034;
      shop.cover(racks,mat,[x,0,under-(ad?.015:.011)],[r,2*y+edge*2.2,ad?.018:.011],.002);
      shop.cover(racks,'rubber',[x,0,under-.004],[r*.86,2*y+edge*.6,.009],.002);
      for(const s of [-1,1]){
        shop.bolt(racks,[x,s*(y+edge*.76),under-.006],[0,0,1],.004);
        if(isTank){
          const end=s*(ad?y+.07:.129);
          shop.rod(racks,'steel',[x,s*y,under-.01],[x,end,under+.025],.005);
          shop.cover(racks,'nickel',[x,end,under+.022],[.033,.012,.036],.003);
          shop.bolt(racks,[x,end+s*.006,under+.021],[0,s,0],.004);
        }
      }
    }
  }
  if(ad){
    tray(3.692,5.565,.112,.344,[3.69,4.01,4.33,4.97,5.29,5.565],[3.784,4.017],false);
    tray(6.556,7.91,.101,.4235,[6.556,6.998,7.302,7.605,7.91],[],false);
  }else{
    tray(.38,.695,.07,1.152,[.38,.526,.695],[.462,.632],false);
  }
  for(const [i,[x,z,w,d,h]] of cellsFor(ad).entries()){
    const feet=[x-w*.314,x+w*.314];
    if(!ad)tray(2.286,2.928,.068,.963,[2.286,2.493,2.71,2.928],feet,true);
    else{
      // A clamp seats on each longitudinal rail at the strap station.
      for(const k of feet){
        const a=i?.101:.112,low=z-h*.5;
        shop.cover(racks,'primer',[k,0,low-.014],[.055,d-.056,.018],.0025);
        shop.cover(racks,'rubber',[k,0,low-.004],[.043,d-.12,.008],.001);
        for(const s of [-1,1]){
          const end=s*(d*.5-.014);
          shop.rod(racks,'steel',[k,s*(a+.024),low-.014],[k,end,low+.033],.006);
          shop.cover(racks,'nickel',[k,end,low+.036],[.039,.014,.038],.003);
          shop.bolt(racks,[k,end+s*.007,low+.036],[0,s,0],.0055);
        }
      }
    }
  }
}
function reservoirs(shop,frame,ad,route){
  const fuel=group(frame,'Fuel system'),indicators=[];
  const cells=cellsFor(ad);
  for(const [i,[x,z,w,d,h]] of cells.entries()){
    indicators.push(vessel(shop,fuel,ad,i));
    // Bottom pick-up, service valve and coarse filter.
    const sign=i?1:-1,dx=i?-w*.397:w*.398;
    const a=ad?[x+dx,sign*.069,z-h*.5+.02]:[2.81,-.071,.997],b=ad?[x+dx,sign*.069,z-h*.5-.019]:[2.81,-.071,.958];
    shop.rod(fuel,'brass',a,b,.029,.023,8);
    const end=ad?[6.18,sign*.554,.477]:[3.17,-.165,1.146];
    const mid=ad?[i?6.635:5.67,sign*.204,i?.368:.31]:[2.976,-.113,.994];
    route(frame,'fuel','copper',[b,[b[0],b[1],b[2]-(ad?.028:.009)],ad?[mix(b[0],mid[0],.45),sign*.178,b[2]-.052]:[2.864,-.09,.952],mid,
      ...(ad?[[6.143,sign*.247,.421],[6.188,sign*.303,.475],[6.188,sign*.431,.475]]:[[3.015,-.176,1.031],[3.074,-.164,1.092]]),end],ad?.0062:.005,true,true,'feed'+i);
    const pump=group(fuel,'Fuel pump',...mid);
    shop.rod(pump,'forged',[-.085,0,0],[.065,0,0],.036,.036,24);
    for(let p of [-.069,.054])shop.rod(pump,'nickel',[p,0,0],[p+.012,0,0],.038,.038,22);
    shop.bolt(pump,[0,-.035,0],[0,-1,0],.011,'brass');
    shop.rod(pump,'brass',[.045,0,.028],[.045,0,.065],.011,.013);
    shop.cover(pump,'fire',[.02,0,.065],[.085,.022,.009],.004);
    pumpDetail(shop,pump,ad);
    if(ad){
      shop.rod(fuel,'steel',end,[6.283,end[1],end[2]],.024,.022,20);
      route(frame,'fuel','nickel',[[6.23,sign*.555,.477],[6.24,sign*.434,.487],[6.24,sign*.253,.484],
        [6.224,sign*.251,.517],[x+.07,sign*.245,z+.108],[x+.07,sign*(d*.5-.008),z+.108]],.0045,true,true,'return'+i);
    }else shop.line(fuel,'brass',[end,[3.19,-.188,1.16],[3.265,-.195,1.171],[3.308,-.176,1.19]],.005);
  }
  if(ad){
    route(frame,'fuel','brass',[[5.42,0,.423],[5.59,0,.382],[5.88,0,.345],[6.362,0,.343],[6.574,0,.399],[6.723,0,.468]],.009,true,true,'equalizer');
    shop.cover(fuel,'blue',[5.803,0,.349],[.102,.086,.087],.012);
    shop.rod(fuel,'alu',[5.803,0,.37],[5.803,0,.452],.029,.029,18);
    shop.box(fuel,'fire',[5.803,0,.454],[.076,.023,.007]);
  }
  return {fuel,indicators,update(p,v,plane){
    indicators.forEach((o,i)=>o.update(p.tanks[i]/p.spec.capacity[i],v.trace==='fuel'||v.showFuel,v.axis,plane));
  }};
}

function avionics(shop,parent,ad,route) {
  const racks=group(parent,'Electrical equipment');
  const x=ad?3.899:.542,z=ad?.466:1.242,size=ad?1:.66;
  const g=group(racks,'Battery tray',x,0,z);g.scale.setScalar(size);
  shop.cover(g,'primer',[0,0,-.126],[.32,.324,.022],.007);
  shop.cover(g,'black',[0,0,0],[.285,.256,.234],.018);
  shop.cover(g,'steel',[0,0,.109],[.293,.261,.02],.005);
  electricalDetail(shop,g,ad);
  shop.plate(g,plaque(ad?'24 V     Ni–Cd':'24 V',ad?'BATTERY':'BATTERIE',ad?'6.5 Ah   •   DC':'ACCUMULATEURS'),[0,-.129,0],.162,.077,[0,-1,0]);
  const base=ad?[3.94,0,.735]:[.581,0,1.405],bScale=ad?1:.49;
  const point=(x,y,z)=>[base[0]+bScale*x,bScale*y,base[2]+bScale*z];
  for(const sign of [-1,1]){
    const xx=.101*sign;
    shop.box(g,'alu',[xx,-.132,-.005],[.019,.008,.245]);
    shop.box(g,'alu',[xx,0,.125],[.019,.268,.013]);
    shop.bolt(g,[xx,-.136,-.09],[0,-1,0],.0075);
    shop.rod(g,sign<0?'fire':'rubber',[xx,.008,.126],[xx,.008,.15],.021,.021);
    shop.rod(g,'brass',[xx,.008,.146],[xx,.008,.175],.013,.013,6);
    const post=[x+size*xx,size*.008,z+size*.17];
    const box=point(.146,sign*.142,-.021),low=base[2]-.091*bScale;
    const lead=ad?.007:.0041;
    route(parent,'electric',sign<0?'fire':'rubber',[post,[post[0],post[1],post[2]+lead*3],
      [post[0],sign*.061,low],[post[0]+.022,sign*(bScale*.17),low],
      point(.085,sign*.197,-.067),point(.142,sign*.187,-.023),box],lead,true,true,'battery');
    // A shelf under the four rubber feet spans the two uprights.
    const mat=ad?'primer':'birch';
    shop.box(racks,mat,point(sign*.135,0,-.079),[.022,.254*bScale,.011*bScale]);
    const upper=point(sign*.135,.112*sign,-.079);
    const lower=[x+sign*.127*size,sign*.145*size,z-.122*size];
    const mid=[upper[0],lower[1],upper[2]];
    shop.rod(racks,mat,upper,mid,.008*size);
    shop.rod(racks,mat,mid,lower,.008*size);
    shop.bolt(racks,mid,[0,sign,0],.005*size);
  }
  const box=group(racks,ad?'Data acquisition rack':'VHF set',...base);
  box.scale.setScalar(bScale);
  shop.cover(box,'forged',[0,0,0],[.35,.285,.11],.01);
  for(const side of [-1,1]){
    for(let i=0;i<13;i++)shop.box(box,'steel',[-.11+.018*i,side*.144,.008],[.007,.012,.071]);
    for(let k of [-1,1])shop.bolt(box,[k*.153,side*.143,0],[0,side,0],.007);
  }
  shop.plate(box,plaque(ad?'NASA':'V H F',ad?'FLIGHT DATA':'RADIO','24 V   •   DC'),[0,0,.056],.169,.08,[0,0,1],[0,1,0]);
  receiverDetail(shop,box,ad);
  for(let j=0;j<4;j++){
    const sign=j%2?1:-1,q=.015*j,{socket,approach}=panelPlug(ad,j);
    const pts=ad?[point(-.142,sign*.143,.008-q),point(-.15,sign*.189,-q),[3.751,sign*.209,.591-q],[3.678,sign*.265,.476-q],[3.33,sign*.298,.41-q],[2.995,sign*.297,.404-q],[2.696,sign*.239,.411-q],[2.577,sign*(.18+.009*j),.445-q*.6],[approach[0]-.023,approach[1],approach[2]],approach,socket]:
       [point(.171,sign*(.104-.029*j),-.016),[.69,sign*.062,1.37-q],[.775,sign*.161,1.319-q],[1.113,sign*.242,1.286-q],[1.326,sign*(.207+.007*j),1.291-q],[approach[0]-.04,approach[1],approach[2]],approach,socket];
    route(parent,'electric',['sheath','fire','rubber','cream'][j],pts,ad?.0056:.00435);
  }
  if(ad)for(const sign of [-1,1]){
    const a=sign*.267;
    route(parent,'electric','sheath',[point(.174,sign*.076,-.015),[4.151,sign*.097,.69],[4.134,a,.574],[4.48,a,.509],[5.492,a,.463],[5.91,a,.464],[6.071,a,.464],[6.075,sign*.464,.471],[6.183,sign*.548,.479]],.0078,true,true,'generator'+(sign>0?1:0));
    const {x,z}=spindle,lead=(d,y,h)=>[x+sign*d,y,z+h];
    const loom=sign<0?[lead(.348,-.238,-.213),lead(.362,-.14,-.19)]:
      [[6.112,.232,.446],[6.443,.197,.445],lead(.354,.139,-.225),lead(.361,.032,-.174)];
    // Approach from the free end of each connector. The braided output
    // loop remains on the motor when the drive is removed from the shell.
    route(parent,'electric','fire',[[5.908,a,.464],...loom,lead(.362,-.063,-.11),
      lead(.354,-.067,-.075),lead(.322,-.067,-.075)],.0048,true,true,'skew'+(sign>0?1:0));
  }else route(parent,'electric','sheath',[[1.612,-.117,1.294],[1.68,-.262,1.272],[2.238,-.264,1.292],[2.475,-.256,1.351],[2.657,-.254,1.349],[2.931,-.182,1.377],[3.137,-.121,1.34]],.0067,true,true,'generator0');
  return racks;
}

function induction(shop,parent,ad,route) {
  const ducts=group(parent,'Intakes and jet pipes');
  if(ad)for(const s of [-1,1]){
    const g=group(ducts,'Pod liner',0,s*.66,.43);
    shop.lathe(g,'duct',[[5.80,.12],[5.94,.1104],[6.058,.109],[6.108,.102],[6.155,.092],[6.16,.0935],[6.117,.115],[5.94,.117],[5.806,.124]],96);
    for(let x of [5.874,6.072,6.114])shop.torus(g,'steel',x,.118,.002);
    route(parent,'air','edge',[[5.675,s*.66,.47],[6.131,s*.66,.481],[6.276,s*.66,.486],[6.331,s*.66,.554],[6.551,s*.66,.55],[6.459,s*.66,.519],[6.582,s*.66,.481],[7.099,s*.66,.473],[7.624,s*.66,.48]],.006,false,false,'air'+(s>0?1:0));
    shop.lathe(g,'heat',[[6.725,.095],[6.779,.097],[7.149,.097],[7.554,.098],[7.557,.094],[7.556,.092]],96);
    shop.lathe(g,'liner',[[7.556,.092],[7.508,.091],[7.416,.091],[7.13,.092],[6.778,.092],[6.723,.09]],96);
    for(let x of [6.742,6.933,7.128,7.404])shop.torus(g,'steel',x,.098,.003);
    shop.lathe(g,'cone',[[7.143,.036],[7.203,.035],[7.33,.026],[7.425,.013],[7.476,.002],[7.476,0]],72);
    for(let j=0;j<4;j++){
      const a=(j+.5)*PI/2;
      shop.add(g,'jet',surface(4,12,(t,k)=>along(7.218+.054*t+.034*cos(k*TAU),.029+.066*t,a+.03*sin(TAU*k)),true));
    }
    shop.lathe(g,'dark',[[7.143,.036],[7.129,.036],[7.015,.012],[7.01,.001]],64);
    for(const x of [6.239,6.66]){
      shop.rod(g,'steel',[x,-s*.08,.055],[x,-s*.368,.047],.021,.022);
      shop.box(g,'alu',[x,-s*.186,.046],[.104,.091,.051]);
      shop.bolt(g,[x,-s*.186,.071],[0,0,1],.011);
    }
  }
  else{
    // Each rounded-rectangle entry lofts into one half of the circular
    // plenum. The end ring matches the machined lip on the Palas.
    const branch=group(ducts,'Intake trunks'),mouth=group(branch,'Inlet lips');
    const covers=[],edges=[],paths=[],direction=vec(),stamp=new T.Matrix4();
    function split(parent){
      const cover=group(parent,'Top cover'),rim=group(parent,'Cut edges');
      covers.push(cover);edges.push(rim);
      return {cover,rim};
    }
    const fore=split(mouth),aft=split(branch);
    function traceFlow(g,points,color,count){
      const path=path3(points);
      const plume=new T.InstancedMesh(new T.SphereGeometry(.008,8,5),new T.MeshBasicMaterial({color,toneMapped:false,transparent:true,opacity:.94}),count);
      const line=object(g,new T.TubeGeometry(path,52,.0027,6),new T.MeshBasicMaterial({color,toneMapped:false,transparent:true,opacity:.58,depthWrite:false}));
      plume.frustumCulled=line.castShadow=line.receiveShadow=false;g.add(plume);
      paths.push({line,plume,path});
    }
    function wrap(v){return v>1?v-1:v}
    function loft(g,parts,at,n,start){
      for(let s=0;s<2;s++){
        const half=s?g:parts.cover;
        shop.add(half,'duct',surface(n,36,(u,t)=>at(u,wrap(1/3+.5*(s+t)))));
        for(const u of start){
          const arc=(x,v,d)=>{
            const ph=wrap(1/3+.5*(s+v)),q=at(x,ph);
            const outside=at(x,1/3),inside=at(x,5/6);
            const cy=(outside[1]+inside[1])*.5,cz=(outside[2]+inside[2])*.5;
            const dir=vec(0,q[1]-cy,q[2]-cz).normalize();
            return [q[0],q[1]+d*dir.y,q[2]+d*dir.z];
          };
          const span=g===mouth?.524:1.043;
          // Spring bands sit proud of the duct. No clamp or fastener
          // should be visible down the bore of the intake.
          const section=[[-.0061,-.00029],[-.0058,.0018],[-.0051,.0024],[.0051,.0024],[.0058,.0018],[.0061,-.00029]];
          shop.add(half,'pressed',surface(5,36,(u1,v,i)=>{
            const [dx,r]=section[i];return arc(u+dx/span,v,r);
          }));
          for(const d of [-.0047,.0047])shop.wire(half,'steel',Array.from({length:37},(_,i)=>arc(u+d/span,i/36,.00241)),.00069,5,44);
        }
        const rim=Array.from({length:n+1},(_,i)=>at(i/n,1/3+.5*s));
        shop.wire(parts.rim,'rim',rim,.0031,7,n);
      }
    }
    ducts.lab={branch,mouth,update(open,flow,t){
      for(const g of covers)g.visible=!open;
      for(const g of edges)g.visible=open;
      for(const {path,plume,line} of paths){
        plume.visible=line.visible=flow;
        if(!flow)continue;
        for(let i=0;i<plume.count;i++){
          path.getPointAt((i/plume.count+t/path.getLength())%1,direction);
          plume.setMatrixAt(i,stamp.makeTranslation(...direction.toArray()));
        }
        plume.instanceMatrix.needsUpdate=true;
      }
    }};
    for(const s of [-1,1]){
      const sec=(u,v)=>ductAt(1.994+1.043*u,s,v);
      const entry=(u,v,e=0)=>rampAt(1.47+.524*u,s,v,e);
      loft(mouth,fore,entry,22,[.172,.682,.998]);
      shop.add(mouth,'alu',surface(6,66,(u,v)=>entry(u*.171,v,.0013),true));
      const lip=Array.from({length:67},(_,i)=>entry(0,i/66));
      shop.wire(mouth,'fire',lip,.0063,10,80);
      for(let i=0;i<20;i++){
        const a=(i/20-1/3)*TAU;
        shop.bolt(mouth,entry(.129,i/20,.0014),[0,s*cos(a),sin(a)],.0026);
      }
      loft(branch,aft,sec,48,[.014,.208,.427,.696,.876]);
      for(const u of [.014,.208,.427,.696,.876]){
        const p=vec(...sec(u,1/3)),tangent=vec(...sec(u+.001,1/3)).sub(vec(...sec(u-.001,1/3))).normalize();
        const angle=Math.atan2(tangent.y,tangent.x),d=vec(-s*sin(angle),s*cos(angle),0);
        const location=(q,z=0)=>p.clone().addScaledVector(d,q).add(vec(0,0,z)).toArray();
        shop.cover(branch,'nickel',location(.006),[.021,.008,.033],.002,[0,0,angle]);
        for(const h of [-.008,.008])shop.bolt(branch,location(.01,h),d.toArray(),.0034);
      }
      for(const height of [.087,.579]){
        const seam=Array.from({length:49},(_,j)=>{
          const u=j/48,q=sec(u,height),h=sec(u,1/3),k=sec(u,5/6);
          const v=vec(0,q[1]-(h[1]+k[1])/2,q[2]-(h[2]+k[2])/2).normalize();
          return [q[0],q[1]+v.y*.00148,q[2]+v.z*.00148];
        });
        shop.wire(height<.3?branch:aft.cover,'steel',seam,.00151,6,64);
      }
      const intake=Array.from({length:10},(_,i)=>{
        const x=1.994+1.043*i/9,a=ductAt(x,s,1/3),b=ductAt(x,s,5/6);
        return [x,(a[1]+b[1])*.5,(a[2]+b[2])*.5];
      });
      const first=[[1.444,s*.387,1.129],[1.855,s*.44,1.132],...intake];
      route(parent,'air','steel',[...first,[3.178,s*.078,1.216],[3.366,s*.116,1.303],[3.68,s*.076,1.27],[3.931,s*.047,1.249],[4.65,s*.04,1.232]],.006,false,false);
      for(const h of [-.029,.029])traceFlow(branch,first.map(([x,y,z])=>[x,y,z+h]),0x4dcfff,13);
    }
    const neck=group(branch,'Plenum ring',0,0,1.198);
    shop.lathe(neck,'alu',[[3.027,.128],[3.03,.137],[3.045,.137],[3.045,.125]],72);
    shop.torus(neck,'black',3.043,.132,.004);
    const g=group(ducts,'Tailpipe liner',0,0,1.198);
    ducts.lab.tail=g;
    const tail=split(g);
    for(let j=0;j<2;j++){
      const half=j?g:tail.cover;
      const a=.247+j*PI;
      const skin=[[4.156,.089],[4.177,.093],[4.274,.081],[4.32,.074],[4.604,.076],[4.604,.071]];
      shop.lathe(half,'jet',skin,48,a,PI);
      shop.lathe(half,'liner',[[4.604,.071],[4.573,.07],[4.304,.0684],[4.274,.072],[4.166,.084]],48,a,PI);
      shop.wire(tail.rim,'rim',skin.map(([x,r])=>along(x,r,a)),.0032,7,45);
      for(const x of [4.169,4.206,4.291,4.373]){
        const arc=Array.from({length:36},(_,i)=>along(x,x<4.21?.092:.08,a+PI*i/35));
        shop.wire(half,'steel',arc,.0033,7,38);
      }
      traceFlow(g,[[4.159,.037*(2*j-1),0],[4.323,.029*(2*j-1),0],[4.65,.024*(2*j-1),0]],0xffad4b,6);
    }
    for(let i=0;i<22;i++){
      const a=i*TAU/22;
      shop.bolt(sin(a-.247)>0?tail.cover:g,along(4.175,.092,a),[0,cos(a),sin(a)],.0031);
      shop.bolt(neck,along(3.035,.137,a),[0,cos(a),sin(a)],.0028,'steel');
    }
    // Three mounting stations, two at the scroll and one at the back.
    for(const s of [-1,1]){
      const p=[3.328,s*.142,.112],q=[3.328,s*.217,.132];
      const cradle=group(ducts,'Forward lug',0,0,1.198);
      shop.rod(cradle,'forged',p,q,.017,.015,12);
      shop.cover(cradle,'alu',q,[.071,.024,.063],.006);
      for(const a of [-1,1])shop.bolt(cradle,[3.328+a*.021,s*.218,.163],[0,0,1],.008);
      shop.rod(cradle,'steel',[3.328,s*.216,.129],[3.273,s*.249,.082],.012,.014);
    }
    const cradle=group(ducts,'Rear lug',0,0,1.198);
    shop.rod(cradle,'forged',[3.836,0,.159],[3.836,0,.201],.021,.018,12);
    shop.cover(cradle,'alu',[3.836,0,.191],[.079,.093,.022],.004);
    for(const s of [-1,1])shop.bolt(cradle,[3.836,s*.031,.2],[0,0,1],.0068);
  }
  return ducts;
}

function linkages(shop,frame,wing,ad,model,route) {
  const controls=group(frame,'Mechanical controls'),links=[],drums=[],hull=profile(ad);
  function horn(parent,part,a,end,fixed){
    const p=model.parts[part];
    if(!p)return;
    const pin=group(p.pivot,'Bellcrank pin',...end);
    shop.rod(pin,'steel',end.map(x=>-x),[0,0,0],.007,.005);
    shop.bead(pin,'brass',[0,0,0],.009);
    shop.bead(parent,'steel',fixed,.013);
    const rod=object(parent,turned([0,0,0],[0,1,0],.0039,.0039,9),shop.m.alu,'Pushrod');
    rod.position.set(...fixed);
    links.push({rod,part:p,fixed:vec(...fixed),origin:vec(...a),pin});
  }
  for(let s of [-1,1]){
    const key=s<0?'L':'R';
    const tailPath=ad?[[2.315,s*.162,.254],[2.64,s*.145,.237],[3.55,s*.16,.245],[4.16,s*.165,.253],[5.584,s*.174,.292],[6.233,s*.166,.313],[7.785,s*.144,.417],[8.907,s*.101,.58],[9.683,s*.059,.739],[10.111,s*.032,.896],[10.176,s*.013,1.591]]:
      [[1.181,s*.17,1.059],[1.742,s*.176,1.01],[2.351,s*.253,1.006],[2.973,s*.244,1.019],[3.382,s*.239,1.176],[3.697,s*.143,1.369],[4.2,s*.03742,1.69]];
    route(controls,'controls','steel',tailPath,.0032,false);
    guides(shop,controls,ad,tailPath,s,hull,drums);
    horn(controls,'rudder',model.parts.rudder.pivot.position.toArray(),ad?[.004,s*.015,-.142]:[.036,s*.031,.113],tailPath.at(-1));
    if(ad) {
      const run=aileronRun(s),low=[spindle.x,s*.03,spindle.z+.122],high=run[0];
      route(controls,'controls','alu',[[2.872,0,.216],[3.423,s*.089,.221],[3.767,s*.094,.258],[5.88,s*.108,.275],[6.16,s*.06,.416],[6.16,s*.03,.74],low],.006,false);
      // Each upper link swivels between a stationary ball and its moving
      // wing socket. Bring the links away with the removable wing.
      const joint=group(controls,'Wing transfer link',...low);
      const tip=group(wing,'Wing transfer socket',...high);
      shop.rod(joint,'nickel',[0,0,0],[0,1,0],.0057,.0057,12);
      route(joint,'controls','nickel',[[0,0,0],[0,1,0]],.0057,false,false);
      shop.add(tip,'steel',new T.SphereGeometry(.0092,14,9));
      links.push({rod:joint,part:model.parts.wing,fixed:vec(...low),origin:model.parts.wing.at,
        pin:{position:vec(...high).sub(model.parts.wing.at)},wingLink:true});
      route(wing,'controls','alu',run,.0053);
      horn(wing,'ail_'+key,model.parts['ail_'+key].at.toArray(),[-.039,.35*s,-.016],run.at(-1));
      route(controls,'controls','nickel',[[2.877,0,.227],[3.437,s*.121,.222],[5.513,s*.134,.266],[7.053,s*.119,.368],[9.04,s*.068,.613],[10.4,s*.031,.941],[10.603,s*.077,.981]],.0047);
      horn(controls,'elev_'+key,[10.81,0,.985],[.011,.138*s,-.018],[10.603,s*.077,.981]);
    }else for(let i=0;i<2;i++) {
      const end=model.parts['rod_'+(i?'ail_':'elev_')+key].pivot.position.toArray();
      route(controls,'controls',i?'steel':'alu',[[1.845,0,1.015],[2.03,s*.228,1.014],[2.233,s*.479,1.025+i*.019],[2.661,s*.808,1.052+i*.02],[end[0]-.33,end[1],1.049],end],.0048);
    }
  }
  const dir=vec(),Y=vec(0,1,0),dummy=new T.Object3D();
  const ports=drums.length?new T.InstancedMesh(new T.CylinderGeometry(.0019,.0021,.00052,7),shop.m.nickel,drums.length*10):null;
  if(ports){ports.name='Sheave counterbores';controls.add(ports)}
  let lastYaw=null;
  return {controls,show(open){for(const l of links)l.pin.visible=open},update(yaw){
    if(ports&&lastYaw!==yaw){
      lastYaw=yaw;
      let n=0;
      for(const {c,t,axis,up,r,side} of drums){
        dummy.quaternion.setFromUnitVectors(Y,axis);
        for(const s of [-1,1])for(let i=0;i<5;i++){
          const a=TAU*i/5+yaw*side*2.2;
          dummy.position.copy(c).addScaledVector(axis,.0071*s).addScaledVector(up,r*cos(a)).addScaledVector(t,r*sin(a));
          dummy.updateMatrix();ports.setMatrixAt(n++,dummy.matrix);
        }
      }
      ports.instanceMatrix.needsUpdate=true;
    }
    for(const {rod,part,origin,pin,fixed,wingLink} of links){
      if(wingLink)rod.visible=wing.visible;
      dir.copy(pin.position).applyQuaternion(part.pivot.quaternion).add(origin).sub(fixed);
      rod.scale.y=dir.length();rod.quaternion.setFromUnitVectors(Y,dir.normalize());
    }
  }};
}
export function install(stage,model,plant,mats,seatLevels){
  const {scene,cam,lite,software}=stage;
  const ad=plant.twin,shop=new Shop(mats,lite);
  const frame=group(scene,'Structure'),engines=plant.engines.map((e,i)=>makeEngine(scene,ad,i,mats,lite));
  for(const motor of engines){
    motor.exact=group(motor.root,'Inspection scale');
    for(const child of [...motor.root.children])if(child!==motor.exact)motor.exact.add(child);
    motor.reduced=distant(motor,ad,mats);
  }
  const trace=routing(shop,frame,!!stage.source),{route}=trace;
  const structure=framework(shop,frame,ad,model);
  const drive=ad?skewDrive(shop,scene):null;
  if(ad)drive.mount=pivotMount(shop,model,frame,seatLevels,profile(true));
  const tanks=reservoirs(shop,frame,ad,route);
  equipmentSupports(shop,frame,ad);
  const racks=avionics(shop,frame,ad,route);
  const plumbing=pressureLines(shop,frame,ad,route);
  const seat=seatTrim(shop,model.model,ad);
  const ducts=induction(shop,frame,ad,route);scene.add(ducts);
  const links=linkages(shop,frame,structure.wing,ad,model,route);
  shop.flush();
  let flowTime=0;
  function update(v,dt,plane){
    const engine=v.mode==='engine',bay=v.mode==='cutaway'&&v.bay,cut=v.mode==='cutaway'&&!bay;
    frame.visible=cut;structure.wing.visible=cut&&!v.hideWing;
    model.model.visible=!engine&&!bay;
    seat.loose.visible=!(v.mode==='exterior'&&v.pilot);
    // Only the selected engine is ever submitted to the isolated view.
    const installed=cut||v.mode==='exterior'||bay==='induction';
    ducts.visible=installed;
    if(ad){
      drive.mount.update(v);
      drive.unit.visible=cut||bay==='pivot';
      if(drive.unit.visible)drive.update(plant.skew,bay?v.spread:0);
    }else{
      const {branch,mouth,tail}=ducts.lab;
      mouth.visible=!!bay;
      ducts.lab.update(!!(bay&&v.openEngine),!!bay&&v.flow,flowTime);
      branch.position.x=bay?-.267*v.spread:0;tail.position.x=bay?.207*v.spread:0;
    }
    flowTime=v.travel??(flowTime+dt*(.105+.485*plant.engines[v.unit].n));
    const pixels=stage.renderer.domElement.height/(2*Math.tan(cam.fov*PI/360));
    engines.forEach((a,i)=>{
      a.root.visible=installed||engine&&v.unit===i;
      if(!a.root.visible)return;
      const threshold=(software?318:lite?205:124)*(a.reduced.g.visible?1:.91);
      const width=pixels*a.L/Math.max(.01,cam.position.distanceTo(a.root.position)-a.L);
      const small=!engine&&!bay&&!v.axis&&width<threshold;
      a.reduced.g.visible=small;a.exact.visible=!small;
      const section=(cut&&!v.axis||bay)&&v.openEngine&&i===0?1:0;
      if(small)a.reduced.update(plant.engines[i],section===1);
      else a.update(plant.engines[i],flowTime,engine?v:{section,flow:!!bay&&v.flow});
    });
    links.show(cut);
    if(cut){
      trace.update(v.trace,plant,dt);tanks.update(plant,v,plane);links.update(plant.air.yaw);
    }else if(v.mode==='exterior')trace.update('',plant,dt);
  }
  return {frame,engines,structure,drive,tanks,racks,plumbing,ducts,links,trace,update};
}
