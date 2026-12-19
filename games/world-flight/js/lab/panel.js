// Moving parts in the two original Blender cockpits. The source exporter
// batches by material. Separate just the index ranges needed for animation
// and keep the instrument housings, engravings and bezels in their old batches.
import * as T from 'three';
import {group,vec,turned,object,decal,PI,Shop} from './metal.js';
import {pedalBox,loom,throttleScale,receiver} from './fittings.js';
import {AD_BREAKERS,PA_BREAKERS,toggles,positionOf} from './controls.js';
const D=PI/180,clamp=(n,a=0,b=1)=>Math.min(b,Math.max(a,n));
const over=(u,v,a,b,r)=>Math.abs(u-a)<r&&Math.abs(v-b)<r;
const abs=Math.abs;

function face(parent,xyz,degrees){
  const s=Math.sin(degrees*D),c=Math.cos(degrees*D);
  const g=group(parent,'Instrument panel',...xyz);
  g.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(vec(0,1,0),vec(-s,0,c),vec(c,0,s)));
  g.updateMatrix();
  const local=g.matrix.clone().invert();
  return {g,local,point:(u,v,w)=>vec(u,v,w).applyMatrix4(g.matrix)};
}
export function partition(body,reassign){
  for(const mesh of [...body.children]){
    const geo=mesh.geometry;
    if(!mesh.isMesh||!geo.index||!reassign[mesh.name])continue;
    const abc=geo.index.array,q=geo.attributes.position;
    const take=reassign[mesh.name],set=new Map(),keep=[];
    let changed=false;
    for(let i=0;i<abc.length;i+=3){
      const a=abc[i],b=abc[i+1],c=abc[i+2];
      const x=(q.getX(a)+q.getX(b)+q.getX(c))/3,y=(q.getY(a)+q.getY(b)+q.getY(c))/3,z=(q.getZ(a)+q.getZ(b)+q.getZ(c))/3;
      const to=take(x,y,z);
      if(!to){keep.push(a,b,c);continue}
      changed=true;
      if(to===true)continue;
      let dest=set.get(to);
      if(!dest){dest=[];set.set(to,dest)}
      dest.push(a,b,c);
    }
    if(!changed)continue;
    geo.setIndex(keep);
    for(const [pivot,tris] of set){
      const chunk=new T.BufferGeometry();
      for(const [attr,buffer] of Object.entries(geo.attributes))chunk.setAttribute(attr,buffer);
      chunk.setIndex(tris);
      const o=object(pivot,chunk,mesh.material,mesh.name+' moving');
      o.position.copy(pivot.position).negate();
      o.castShadow=mesh.castShadow;o.receiveShadow=mesh.receiveShadow;
      o.customDepthMaterial=mesh.customDepthMaterial;o.renderOrder=mesh.renderOrder;
    }
  }
}
// The standby compass in the Pa. 49 sits a little higher than the main
// panel. Rotate the printed band behind its fixed lubber line. The strip
// repeats across north, so heading changes never redraw a texture.
function compass(root,drives){
  const mount=face(root,[1.6333,0,1.66493],0).g;
  mount.name='Magnetic compass';
  const mask=decal(384,384,(c,w,h)=>{
    c.fillStyle='#171719';c.fillRect(0,0,w,h);c.fillStyle='#cfc8ad';
    c.textAlign='center';c.font='bold 24px Arial';c.fillText('COMPAS',192,88);
    c.beginPath();c.moveTo(180,105);c.lineTo(204,105);c.lineTo(192,125);c.fill();
    c.font='bold 18px Arial';c.fillText('N° 491',192,309);
    for(const x of [112,272]){
      c.fillStyle='#858380';c.beginPath();c.arc(x,286,9,0,2*PI);c.fill();
      c.strokeStyle='#28272a';c.lineWidth=3;c.beginPath();c.moveTo(x-6,289);c.lineTo(x+6,283);c.stroke();
    }
  },'Compass index');
  object(mount,new T.CircleGeometry(.0391,48),mask);
  const tape=decal(2048,192,(c,w,h)=>{
    c.fillStyle='#1c1b1b';c.fillRect(0,0,w,h);c.fillStyle='#eeebd4';
    c.textAlign='center';c.font='bold 80px Arial';
    for(let a=0;a<=360;a+=5){
      const x=a*w/360;
      c.fillRect(x-(a%30?1.9:3.6),0,a%30?3.8:7.2,a%10?23:a%30?35:50);
      if(a%30===0)c.fillText(a%90?String(a/10):'NESON'[a/90],x,132);
      c.fillRect(x-1,176,2,16);
    }
  },'Compass rose');
  tape.map.wrapS=T.RepeatWrapping;
  const band=new T.PlaneGeometry(.068,.026,30,1);
  const {position,uv}=band.attributes;
  for(let i=0;i<uv.count;i++){
    const x=uv.getX(i)*2-1;
    position.setZ(i,.00155-.00127*x*x);
    uv.setX(i,Math.asin(x*.82)/(2*PI));
    uv.setY(i,.5+(uv.getY(i)-.5)*(.90-.09*x*x));
  }
  band.computeVertexNormals();
  object(mount,band,tape,'Moving card');
  const index=object(mount,new T.PlaneGeometry(.00068,.027),new T.MeshStandardMaterial({
    color:0xffdda8,emissive:0xffab45,roughness:.48,side:T.DoubleSide
  }),'Lubber line');
  index.position.z=.00218;
  drives.push(p=>{
    tape.map.offset.x=p.ports.heading/360;
    index.material.emissiveIntensity=p.panelLit?.5:0;
  });
}
function dataFace(title,span,first,last){
  return decal(384,384,(c,w,h)=>{
    c.fillStyle='#d8d6c7';c.fillRect(0,0,w,h);
    c.translate(w*.5,h*.5);c.fillStyle='#22232b';
    c.font='bold 26px Arial';c.textAlign='center';c.textBaseline='middle';
    for(let i=0;i<=30;i++){
      const a=(-125+i*250/30)*D;
      c.save();c.rotate(a);c.fillRect(-1.5,-174,3,i%5?11:24);c.restore();
      if(i%5===0)c.fillText(Math.round(first+(last-first)*i/30),129*Math.sin(a),-129*Math.cos(a));
    }
    c.font='bold 24px Arial';c.fillText(title,0,100);
    c.font='17px Arial';c.fillText(span,0,123);
  },title);
}
function needle(){
  const shape=new T.Shape();
  shape.moveTo(-.51,-.2);shape.lineTo(-.49,.29);shape.lineTo(-.265,.88);shape.lineTo(0,1);
  shape.lineTo(.265,.88);shape.lineTo(.49,.29);shape.lineTo(.51,-.2);shape.closePath();
  return new T.ShapeGeometry(shape);
}
// The flight camera shares the outdoor lighting rig. Route warm light to
// just the painted legends, bezels and pointers without relighting the
// landscape or adding another shadow pass. Reuse the original batches.
function instrumentLight(body,root,pointer,drives){
  const level={
    AD1Dial:.010, AD1Instr:.012, AD1DialWhite:.22, AD1InkWhite:.54,
    AD1InkBlack:.001, AD1Panel:.069, AD1Cockpit:.017, AD1AluPlate:.036,
    Katy_bezel:.012, Katy_dialblack:.005, Katy_dialwhite:.57,
    Katy_panelblack:.016, Katy_interior:.012, Katy_placard:.01
  };
  const lights=new Map();
  for(const o of body.children){
    const n=level[o.name];
    if(n&&o.material?.emissive)lights.set(o.material,n);
  }
  root.traverse(({material:m})=>{
    if(!m?.map||!m.emissive||m.emissiveMap)return;
    m.emissiveMap=m.map;lights.set(m,.34);
  });
  // Some faces have a dark hand on ivory, others an ivory hand on black.
  pointer.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\n totalEmissiveRadiance*=diffuseColor.rgb;');
  };
  lights.set(pointer,.78);
  for(const m of lights.keys())m.emissive.setRGB(1,.69,.41);
  let previous=-1;
  drives.push(p=>{
    const voltage=p.panelLit?clamp((p.bus-17)/11):0;
    if(previous===voltage)return;
    previous=voltage;
    for(const [m,n] of lights)m.emissiveIntensity=n*voltage;
  });
}
export function livePanel(model,ad,flight=false,mats=null,lite=false){
  if(model.livePanel)return model.livePanel;
  const root=group(model.model,'Live instruments'),targets=[],drives=[],rulers=[],breaks=[],blades=[];
  const main=ad?face(root,[2.80,0,.485],15):face(root,[1.615,0,1.385],10);
  const left=face(root,[2.8435,-.242,.392],0),right=face(root,[2.8435,.242,.392],0);
  const horizontal=face(root,[2.975,-.222,.3022],90);
  const bat=new T.MeshStandardMaterial({color:0xc0c2c0,roughness:.25,metalness:.79});
  const red=new T.MeshStandardMaterial({color:0xbc201a,roughness:.34,metalness:.18,side:T.DoubleSide});
  const cream=new T.MeshStandardMaterial({color:0xeeeade,roughness:.58,metalness:.1,side:T.DoubleSide});
  const ink=new T.MeshStandardMaterial({color:0x211f20,roughness:.53,metalness:.15,side:T.DoubleSide});
  const lens=new T.SphereGeometry(1,20,12);
  const scratch=vec(),tmp=new T.Object3D(),remap={};
  const hit=(id,at,r=.011,zone='panel',pivot=null)=>{targets.push({id,at,r,zone,pivot})};
  const hinged=(name,xyz)=>group(root,name,...xyz);
  const shop=new Shop(mats||{nickel:bat,steel:bat,dark:ink,rubber:ink,black:ink,forged:ink,cord:ink,blue:ink,fire:red,spruce:cream,cream},lite||flight);
  const pedals=pedalBox(root,ad,shop,hit,drives);
  if(flight&&ad){
    const bogie=hinged('Nose fork',[1.77,0,.2]);
    const wheel=model.parts.wheel_N.pivot;
    bogie.add(wheel);wheel.position.copy(model.parts.wheel_N.at).sub(bogie.position);
    const metal=(x,y,z)=>x>1.68&&x<1.98&&z<.273&&abs(y)<.11?bogie:false;
    partition(model.model,{AD1Steel:metal});
    drives.push(p=>{bogie.rotation.z=-PI/9*p.air.yaw});
  }
  function batAt(f,u,v,id,zone='panel'){
    const p=group(f.g,id,u,v,.0048);
    object(p,turned([0,0,-.001],[0,0,.015],.00178,.00254,16),bat);
    object(p,turned([0,0,.0148],[0,0,.019],.00266,.00223,16),bat);
    const end=object(p,lens,bat);end.position.z=.019;end.scale.set(.00223,.00223,.00086);
    hit(id,f.point(u,v,.014),.012,zone);
    drives.push(m=>{
      const n=positionOf(m,id);
      if(id==='skew')p.rotation.y=m.skewHold||n>m.skew+.001?.43:n<m.skew-.001?-.43:0;
      else p.rotation.x=id==='yawTrim'?-n*.44:(1-2*n)*.466;
    });
  }
  function indicator(f,u,v,w,length,width,fn,dark=false,bar=false){
    rulers.push({f,u,v,w,length,width,fn,dark,bar});
  }
  // A single instanced draw for instrument needles and one for edge meters.
  function batch(dials,geometry,mat){
    if(!dials.length)return;
    const mesh=new T.InstancedMesh(geometry,mat,dials.length);
    mesh.frustumCulled=false;mesh.name='Meter movements';root.add(mesh);
    dials.forEach(({dark},i)=>mesh.setColorAt(i,dark?ink.color:cream.color));
    drives.push(m=>{
      for(let i=0;i<dials.length;i++){
        const {f,u,v,w,length,width,fn,bar}=dials[i],n=fn(m);
        tmp.position.set(u,bar?v+n:v,w);
        tmp.rotation.set(0,0,bar?0:-n*D);tmp.scale.set(width,length,1);tmp.updateMatrix();
        mesh.setMatrixAt(i,tmp.matrix.premultiply(f.g.matrix));
      }
      mesh.instanceMatrix.needsUpdate=true;
    });
  }
  function lamp(u,v,on,orange=false){
    const lensMat=new T.MeshStandardMaterial({color:orange?0x71350e:0x65110e,
      emissive:orange?0xff9109:0xff2d09,emissiveIntensity:0,roughness:.21,metalness:.19});
    const light=object(main.g,lens,lensMat,'Annunciator');light.position.set(u,v,ad?.0086:.0061);
    light.scale.set(.00522,.00522,ad?.00335:.00431);
    drives.push(m=>{lensMat.emissiveIntensity=m.powered&&on(m)?3.6:0});
  }
  const switches=toggles(ad);
  for(const [u,v,k] of switches)batAt(main,u,v,k);
  const checkBat=(f,x,y,z,positions)=>{
    const {x:u,y:v,z:w}=scratch.set(x,y,z).applyMatrix4(f.local);
    return w>(ad?.00588:.00464)&&w<.028&&positions.some(([a,b])=>over(u,v,a,b,.0106));
  };
  if(ad){
    remap.AD1Wire=()=>true;
    const aoa=hinged('Incidence vane',[-.355,0,.167]),slip=hinged('Sideslip vane',[-.410,0,.167]);
    drives.push(p=>{aoa.rotation.y=-p.ports.alpha;slip.rotation.z=-p.ports.beta});
    if(!flight){
      const probe=hinged('Pitot head',[0,0,.167]);
      shop.lathe(probe,'nickel',[[-.705,.00298],[-.71,.00256],[-.71028,.00232],[-.71028,.00184],[-.71,.00172]],28);
      shop.lathe(probe,'black',[[-.7101,.00174],[-.701,.00174],[-.701,.00001]],24);
      for(let j=0;j<6;j++){
        const a=PI*j/3,at=r=>[-.484,r*Math.cos(a),r*Math.sin(a)];
        shop.rod(probe,'black',at(.0071),at(.00762),.0009,.00084,12);
      }
      for(const x of [-.498,-.471])shop.torus(probe,'forged',x,.0075,.00028,32);
      for(const [vane,dir] of [[aoa,[0,1,0]],[slip,[0,0,1]]]){
        const at=d=>dir.map(k=>k*d);
        shop.rod(vane,'nickel',at(.029),at(.034),.00335);
        shop.rod(vane,'steel',at(.0335),at(.0385),.00347,.0029,6);
      }
    }
    loom(main,shop);
    throttleScale(horizontal,shop);
    const backing=object(main.g,new T.BoxGeometry(.132,.052,.019),ink);
    backing.position.set(0,-.026,-.075);
    for(const s of [-1,1]){
      const clip=object(main.g,new T.BoxGeometry(.009,.043,.036),bat);
      clip.position.set(s*.058,-.026,-.041);
    }
    // The airspeed drum counts complete 100-knot revolutions.
    let digit=-1;
    const drum=decal(96,96,()=>{},'Airspeed hundreds');
    const drumMesh=object(main.g,new T.PlaneGeometry(.008,.008),drum);
    drumMesh.position.set(-.1082,.1275,.00204);
    drives.push(m=>{
      const next=Math.floor(m.ports.speed*1.943844/100)%10;
      if(next===digit)return;
      digit=next;
      const g=drum.map.image.getContext('2d');g.fillStyle='#202127';g.fillRect(0,0,96,96);
      g.fillStyle='#f8f8eb';g.font='bold 88px Arial';g.textAlign='center';g.fillText(digit,48,80);drum.map.needsUpdate=true;
    });
    indicator(main,-.103,.115,.0024,.032,.0023,m=>m.ports.speed*1.943844*3.6);
    for(const [k,z,l,b] of [[.0036,.00221,.011,.0046],[.036,.00245,.019,.0032],[.36,.00274,.031,.0018]])
      indicator(main,-.009,.115,z,l,b,m=>(m.ports.alt+(m.pressure-1013.25)*8.3)*3.28084*k);
    hit('pressure',main.point(-.040,.084,.009),.009);
    indicator(main,.161,.115,.0072,.022,.0019,m=>270+clamp(m.ports.g,-4,10)*18.75);
    indicator(main,.161,.115,.00688,.017,.0012,m=>270+clamp(m.peakG??1,-4,10)*18.75);
    hit('resetG',main.point(.135,.089,.01),.009);
    for(const [u,v,title,lo,hi,fn] of [
      [.076,.119,'SWEEP',0,60,m=>m.skew*60],[-.039,.037,'ALPHA',-15,15,m=>m.ports.alpha/D],
      [.041,.037,'BETA',-15,15,m=>m.ports.beta/D]]){
      const dial=object(main.g,new T.CircleGeometry(.0239,60),dataFace(title,'DEG',lo,hi));
      dial.position.set(u,v,.00184);
      indicator(main,u,v,.00219,.0216,.00101,m=>-125+250*clamp(((m.powered&&m.sw.data&&m.enabled('data')?fn(m):0)-lo)/(hi-lo)),true);
    }
    const sideBat=[],starters=[],throttles=[],guards=[];
    for(let i=0;i<2;i++){
      const u=i?.023:-.023;
      for(const [v,key] of [[.028,'run'],[-.03,'normal']]){
        batAt(left,u,v,key+i,'left');sideBat.push([u,v]);
      }
      const key='start'+i,xyz=left.point(u,-.002,.0085);
      const button=hinged(key,xyz.toArray());starters.push(button);hit(key,xyz,.013,'left');
      drives.push(m=>{button.position.x=xyz.x-(m.engines[i].start?.0042:0)});
      const y=-.252+.06*i;
      const thr=hinged('Throttle '+i,[2.93,y,.3]);throttles.push(thr);
      drives.push(m=>{thr.position.x=3.011-.12*m.engines[i].lever});
      hit('throttle'+i,vec(-.012,.029,.062),.025,'left',thr);
      const gu=i?.016:-.016,guard=hinged('Fire switch cover',main.point(gu,.183,.001).toArray());
      guards.push(guard);hit('fire'+i,main.point(gu,.171,.019),.012);
      const switchPin=object(main.g,turned([gu,.171,.001],[gu,.171,.01],.006,.0045),red);
      drives.push(m=>{guard.rotation.y=m.sw['fire'+i]?1.25:0;switchPin.visible=!!m.sw['fire'+i]});
      const fuelU=i?-.158:-.204;
      indicator(main,fuelU,.0195,.00913,.023,.00083,m=>
        -52+104*(m.powered&&m.enabled('qty'+i)?m.tanks[i]/m.spec.capacity[i]:0),true);
      const oilX=i?.194:.112;
      const scale=(u,fn)=>indicator(main,u,.009,.00691,.00142,.00596,m=>.03*clamp(fn(m)),false,true);
      scale(oilX-.0057,m=>(m.engines[i].egt-200)/800);
      scale(oilX+.0057,m=>m.engines[i].oil/3);
      scale(.153+(i?.0057:-.0057),m=>m.engines[i].n);
      lamp(i?.201:.108,.0635,m=>m.engines[i].oil<.72);
      lamp(i?.171:.139,.0635,m=>!m.engines[i].generating,true);
    }
    lamp(-.088,.056,m=>m.bus<23||m.engines.some((e,i)=>m.enabled('fire'+i)&&e.egt>720));
    indicator(main,.2307,.009,.00691,.00142,.0059,m=>.03*clamp(((m.enabled('volts')?m.bus:0)-10)/20),false,true);
    const oxygen=hinged('Oxygen lever',right.point(.006,.066,.006).toArray());
    drives.push(m=>{oxygen.rotation.x=m.sw.oxygen?-1.3:0});
    hit('oxygen',right.point(.011,.06,.011),.025,'right');
    indicator(right,0,.012,.00241,.0203,.00161,m=>270+(m.sw.oxygen?Math.min(1,m.oxygen*.08)*72:0));
    indicator(right,0,-.046,.00241,.0203,.00161,m=>270+m.oxygen*1.8);
    batAt(horizontal,.022,.088,'yawTrim','left');
    const stick=hinged('Control column',[2.87,0,.184]);
    hit('stick',vec(-.023,0,.244),.032,'seat',stick);
    hit('trim',vec(.001,0,.273),.012,'seat',stick);
    const trigger=group(stick,'Unskew trigger',-.034,-.019,.263);
    object(trigger,turned([0,-.007,0],[0,.014,0],.006,.006,14),bat);
    object(trigger,turned([0,0,0],[-.012,-.007,-.019],.0055,.0045,12),red);
    const tab=object(trigger,new T.BoxGeometry(.008,.019,.011),red);
    tab.position.set(-.012,-.008,-.019);tab.rotation.y=.32;
    hit('unskew',tab.position.clone(),.012,'seat',trigger);
    drives.push(m=>{trigger.rotation.y=m.unskewTime>0?-.51:0});
    drives.push(m=>{stick.rotation.set(-.178*m.air.roll,.19*m.air.pitch,0)});
    for(const [u,v,id] of AD_BREAKERS){
      const pt=main.point(u,v,.011);hit('cb:'+id,pt,.0089);
      breaks.push({id,pt:main.point(u,v,.012),q:main.g.quaternion});
    }
    remap.AD1Steel=(x,y,z)=>{
      if(!flight&&x<-.7096)return true;
      if(x>-.42&&x<-.29){
        if(z>.18)return slip;
        if(y>.013)return aoa;
      }
      if(x<2.68||x>3.06||z<.28||z>.71)return false;
      if(checkBat(main,x,y,z,switches)||checkBat(left,x,y,z,sideBat)||checkBat(horizontal,x,y,z,[[.022,.088]]))return true;
      if(x>2.90&&x<2.944&&z>.296&&z<.373){
        if(abs(y+.252)<.005)return throttles[0];
        if(abs(y+.192)<.005)return throttles[1];
      }
    };
    remap.AD1Alu=(x,y,z)=>x>2.896&&x<2.94&&z>.34&&z<.383&&y>-.254&&y<-.132?throttles[+(y>-.193)]:false;
    remap.AD1Grip=(x,y,z)=>x>2.79&&x<2.932&&abs(y)<.061&&z<.49?stick:false;
    remap.AD1Instr=(x,y,z)=>{
      if(x>2.14&&x<2.31&&abs(y)<.155&&z>.28&&z<.464)
        return (x-2.172)*.9272+(z-.335)*.3746>.01?true:pedals[+(y>0)];
      if(x>2.813&&x<2.891&&abs(y)<.025&&z<.379)return stick;
      if(x>2.8464&&x<2.854&&abs(z-.39)<.0075&&abs(abs(y+.242)-.023)<.0075)return starters[+(y>-.242)];
      if(x>2.849&&x<2.856&&abs(y-.253)<.0081&&abs(z-.442)<.0218)return oxygen;
      const {x:u,y:v,z:w}=scratch.set(x,y,z).applyMatrix4(main.local);
      if(w>.0006&&w<.021&&abs(v-.171)<.0123&&abs(abs(u)-.016)<.0123)return guards[+(u>0)];
    };
    remap.AD1InkBlack=(x,y,z)=>{
      const {x:u,y:v,z:w}=scratch.set(x,y,z).applyMatrix4(main.local);
      return w>.008855&&w<.0091&&v>.018&&v<.048&&abs(u+.181)<.044;
    };
    remap.AD1InkWhite=(x,y,z)=>{
      if(x>2.854&&x<2.856&&abs(y-.253)<.0081&&abs(z-.439)<.011)return oxygen;
      const {x:u,y:v,z:w}=scratch.set(x,y,z).applyMatrix4(main.local);
      if((over(u,v,-.103,.115,.036)||over(u,v,-.009,.115,.037))&&w>.00194&&w<.0028)return true;
      if(over(u,v,.161,.115,.0263)&&w>.0065&&w<.00716)return true;
      if(u>.092&&u<.245&&v>.005&&v<.042&&w>.006736&&w<.00691)return true;
      return x>2.8454&&x<2.846&&abs(y)<.0247&&(abs(z-.404)<.025||abs(z-.346)<.025);
    };
  }else{
    compass(root,drives);
    const engine=m=>m.engines[0];
    for(const [u,v,r,fn] of [
      [-.112,.088,.04,m=>-140+280*clamp(m.ports.speed*3.6/600)],
      [.112,.088,.04,m=>m.ports.alt*.036],
      [-.112,-.008,.04,m=>-140+280*clamp(engine(m).rpm/36000)],
      [.112,-.008,.04,m=>-140+280*clamp(engine(m).egt/800)],
      [0,-.008,.04,m=>-90+14*clamp(m.ports.vs,-10,10)],
      [0,.088,.04,m=>28*clamp(m.ports.turn/6,-1,1)],
      [-.16,-.1,.026,m=>-120+240*clamp(engine(m).oil/5.884)],
      [-.098,-.1,.026,m=>-120+240*(m.enabled('qty0')&&m.powered?m.tanks[0]/200:0)],
      [.098,-.1,.026,m=>-150+300*clamp((m.ports.g+4)/12)],
      [.16,-.1,.026,m=>-120+240*clamp(engine(m).oilT/120)]
    ])indicator(main,u,v,.00347,r*.818,r*.077,fn);
    const ball=object(main.g,lens,ink,'Inclinometer ball');
    ball.scale.set(.00336,.00336,.00135);
    drives.push(m=>{
      const a=clamp(m.ports.beta*2.51,-.377,.377);
      ball.position.set(.0236*Math.sin(a),.088-.0236*Math.cos(a),.00245);
    });
    remap.Katy_dialblack=(x,y,z)=>{
      const q=scratch.set(x,y,z).applyMatrix4(main.local);
      return q.z>.00186&&q.z<.0021&&over(q.x,q.y,0,.0644,.0039);
    };
    lamp(-.03,-.078,m=>m.enabled('fire0')&&engine(m).egt>700);
    lamp(0,-.078,m=>m.tanks[0]<20||engine(m).feed<.54,true);
    lamp(.03,-.078,m=>engine(m).oil<.68);
    const starterPos=main.point(.06,-.14,.009);
    const start=hinged('Starter',starterPos.toArray());
    hit('start0',starterPos,.011);
    const fuel=hinged('Fuel valve',[1.98,-.25,1.322]);
    hit('fuel',vec(),.027,'left',fuel);
    const trim=hinged('Trim wheel',[1.93,-.283,1.4]);
    hit('trim',vec(1.93,-.255,1.4),.053,'left');
    const brake=hinged('Brake lever',[1.80,-.274,1.285]);
    const latch=hinged('Canopy latch',[1.92,.205,1.50]);
    hit('canopy',vec(-.085,-.011,-.032),.017,'right',latch);
    drives.push(m=>{latch.rotation.y=m.sw.canopy?-.71:0});
    hit('brake',vec(.017,0,.08),.018,'left',brake);
    const parts=model.parts;
    hit('throttle0',vec(-.015,0,.105),.024,'left',parts.throttle?.pivot);
    hit('stick',vec(0,0,.369),.029,'seat',parts.stick?.pivot);
    drives.push(m=>{
      start.position.copy(starterPos);
      if(engine(m).start)start.position.addScaledVector(vec(.9848,0,.17365),-.0026);
      trim.position.y=-.255;trim.rotation.y=-m.trim*3;fuel.rotation.z=m.sw.fuel?-.78:.78;brake.rotation.y=m.sw.brake?.405:0;
    });
    const knobs=[];
    receiver(root,shop,drives);
    for(const [i,key] of ['freq','fine','volume'].entries()){
      const x=1.69+.05*i,rot=hinged('Radio '+key,[x,.258,1.325]);
      hit(key,rot.position.clone().add(vec(0,0,.014)),.017,'right');
      const mark=object(rot,new T.BoxGeometry(.007,.00135,.0005),cream);
      mark.position.set(.005,0,.0152);
      knobs.push(rot);
    }
    drives.push(m=>{
      knobs[0].rotation.z=Math.floor(m.channel)*-.43;knobs[1].rotation.z=m.channel*-2*PI;
      knobs[2].rotation.z=2.1-m.volume*4.2;
    });
    for(const [x,y,k] of PA_BREAKERS){
      const pt=vec(x,y,1.302);
      hit('cb:'+k,pt,.011,'right');
      breaks.push({id:k,pt,q:new T.Quaternion()});
    }
    remap.Katy_dialwhite=(x,y,z)=>{
      if(x>1.631&&x<1.637&&abs(y)<.042&&z>1.623)return true;
      if(x>1.66&&x<1.82&&abs(y-.258)<.018&&z>1.324&&z<1.329)return true;
      const {z:w}=scratch.set(x,y,z).applyMatrix4(main.local);
      return abs(w-.0034)<.00016;
    };
    remap.Katy_chrome=(x,y,z)=>checkBat(main,x,y,z,switches);
    remap.KatyRedGlass=(x,y,z)=>{
      const {x:u,y:v,z:w}=scratch.set(x,y,z).applyMatrix4(main.local);
      return over(u,v,.06,-.14,.0083)&&w>=0&&w<.013?start:false;
    };
    remap.Katy_red=(x,y,z)=>{
      if(abs(x-1.835)<.014&&abs(z-1.468)<.014&&abs(y-.194)<.014)return latch;
      if(abs(x-1.98)<.0315&&abs(y+.25)<.009&&abs(z-1.322)<.0068)return fuel;
      if(abs(x-1.817)<.016&&abs(y+.274)<.008&&abs(z-1.365)<.012)return brake;
    };
    remap.Katy_steel=(x,y,z)=>{
      if(x>1.08&&x<1.118&&z>1.025&&z<1.136&&abs(y)<.169)return true;
      if(x>1.835&&x<1.924&&z>1.464&&z<1.506&&abs(y-.20)<.012)return latch;
      if(abs(x-1.807)<.014&&abs(y+.274)<.0055&&z>=1.285&&z<1.356)return brake;
    };
    const wheel=(x,y,z)=>y<-.247&&y>-.356&&((x-1.93)**2+(z-1.4)**2)<.065**2?trim:false;
    remap.Katy_grip=(x,y,z)=>{
      if(abs(y-.258)<.014&&z>1.325&&z<1.342&&x>1.677&&x<1.802)return knobs[Math.round((x-1.69)*20)];
      return wheel(x,y,z);
    };
    remap.Katy_dark=wheel;
    remap.Katy_alu=(x,y,z)=>{
      if(x>1.05&&x<1.12&&z>1.017&&z<1.205&&abs(y)<.17)return pedals[+(y>0)];
      return wheel(x,y,z);
    };
    object(root,turned([1.93,-.301,1.40],[1.93,-.249,1.40],.009),bat);
    object(trim,turned([0,.007,0],[0,.013,0],.009,.008,6),bat);
  }
  partition(model.model,remap);shop.flush();
  if(!ad)for(const o of root.getObjectByName('Starter').children)o.material=red;
  const pointer=flight?cream.clone():cream;
  batch(rulers.filter(x=>!x.bar),needle(),pointer);
  batch(rulers.filter(x=>x.bar),new T.PlaneGeometry(),pointer);
  if(flight)instrumentLight(model.model,root,pointer,drives);
  const pins=new T.InstancedMesh(new T.CylinderGeometry(.00435,.0051,.0045,16).rotateX(PI*.5),red,breaks.length);
  pins.frustumCulled=false;pins.name='Open circuit breakers';root.add(pins);
  drives.push(m=>{
    let count=0;
    for(const b of breaks)if(!m.enabled(b.id)){
      tmp.position.copy(b.pt);tmp.quaternion.copy(b.q);tmp.scale.setScalar(1);tmp.updateMatrix();
      pins.setMatrixAt(count++,tmp.matrix);
    }
    pins.count=count;pins.visible=count>0;
    if(count)pins.instanceMatrix.needsUpdate=true;
  });
  root.traverse(o=>{
    o.layers.set(flight?1:0);
    if(o.isMesh){
      o.castShadow=false;
      if(!model.materials.includes(o.material))model.materials.push(o.material);
    }
  });
  const stick=ad?root.getObjectByName('Control column'):model.parts.stick?.pivot;
  function update(m,hideStick=false){
    if(stick)stick.visible=!hideStick;
    for(const fn of drives)fn(m);
  }
  return model.livePanel={root,targets,update};
}
