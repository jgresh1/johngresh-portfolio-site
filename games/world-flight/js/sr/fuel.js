import {T,PI,TAU,mix,blend,clamp,step,cos,sin,vec,group,sides,bodyZ,chZ,beam,nacelle,sample,circular} from './shape.js';
import {fields} from './systems.js';
import {wetWing,wingCell,inspectionPoint,clearFuel,baffles,liquidTop,pickups,sump,sumpX} from './wet.js';
import {discharge,takeOff} from './dump.js';
import {tracer} from './engine.js';
import {block} from './finish.js';
import {fuelMeter} from './mounts.js';

export const bays=[[11.027,11.721],[11.818,14.85],[14.981,18.146],[18.265,21.855],
 [23.442,25.676],[25.775,29.22],[23.379,25.579],[25.652,28.552]];
const clip=(x,i)=>{
  const cap=i===0?.613:i===1?.603+.44*step(12.073,12.329,x):i===5?1.14-.526*step(28.33,28.751,x):2;
  return Math.min(bodyZ(x,0)-.105,cap);
};
const thick=(x,i,y,t)=>{
  const z=t===1?Math.min(clip(x,i),bodyZ(x,y,t)-.099):bodyZ(x,y,t)+.093;
  return z-t*.041*Math.pow(y,4);
};
const radius=(x,i)=>(i===0?.805:.922)*beam(x);
function skin(u,v,i,S=1,edge=.0){
  const [a,c]=bays[i],x=mix(a,c,u),t=TAU*v;
  const fillet=.987+.013*step(0,.046,Math.min(x-a,c-x));
  const width=(radius(x,i)+edge)*fillet,y=width*clamp(1.066*cos(t),-1,1);
  const top=thick(x,i,y,1),floor=thick(x,i,y,-1),height=(top-floor)*.5+edge;
  const f=clamp(sin(t)*1.487,-1,1);
  return [x,y*S,mix(floor,top,.5)+height*f*fillet*S];
}
function skinCap(b,g,m,i,end){
  const center=skin(end,0,i,0);
  b.grid(g,m,1,52,(u,v)=>blend(center,skin(end,v,i),u));
}
function levelMaterial(b,i){
  const fill={value:0},flash={value:0};
  const mat=new T.MeshStandardMaterial({color:0x56a695,metalness:.334,roughness:.361,side:T.DoubleSide,transparent:true,depthWrite:false});
  mat.name='JP-7 quantity '+fields[i].name;
  mat.userData.level=fill;mat.userData.flash=flash;
  mat.customProgramCacheKey=()=> 'srAnimatedTank';
  mat.onBeforeCompile=shader=>{
    shader.uniforms.level=fill;shader.uniforms.pulse=flash;
    shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
      varying vec3 cell;`).replace('#include <begin_vertex>',`#include <begin_vertex>
      cell=position;`);
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
      uniform float level,pulse;
      varying vec3 cell;`).replace('#include <map_fragment>',`#include <map_fragment>
      float dz=cell.z-level;
      float wet=1.-smoothstep(-.004,.004,dz);
      float meniscus=(1.-smoothstep(.002,.013,abs(dz)));
      float lines=(1.-smoothstep(.0001,.0025,abs(mod(cell.z+.075,.1)-.05)))*.25;
      diffuseColor.rgb=mix(vec3(.098,.119,.112),diffuseColor.rgb,wet)+meniscus*vec3(.478,.94,.822)+lines;
      diffuseColor.a=mix(.099,.44,wet)+.15*meniscus;
      `).replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
      totalEmissiveRadiance+=vec3(.02,.152,.141)*wet+meniscus*vec3(.31,.816,.57)+pulse*vec3(.04,.107,.071);`);
  };
  mat.forceSinglePass=true;
  return mat;
}
// Calibrate the quantity plane against each individual profile. A litre
// entering a tapered crown produces more level change than at the waist.
function fillTable(i){
  const z=[];
  for(let k=0;k<12;k++){
    const u=(k+.5)/12,x=mix(...bays[i],u),r=radius(x,i);
    for(let l=0;l<19;l++){
      const y=r*l/19,bot=thick(x,i,y,-1),top=thick(x,i,y,1);
      for(let h=bot;h<=top;h+=.0137)z.push(h);
    }
  }
  z.sort((a,b)=>a-b);
  const lut=sample(100,t=>z[Math.floor(t*(z.length-1))]);
  lut[0]-=.057;lut[100]+=.054;
  return lut;
}

function cell(b,g,skins,fluid,access,i){
  const [a,c]=bays[i],field=fields[i],n=b.lite?30:56;
  const paint=i%3===1?'cell':'blackCell',liquid=levelMaterial(b,i);
  for(const [target,m] of [[skins,paint],[fluid,liquid]]){
    b.grid(target,m,14,n,(u,v)=>skin(u,v,i),true);
    for(const end of [0,1])skinCap(b,target,m,i,end);
  }
  const tag=b.m['cell'+i]=block('Cell '+field.name,['FUEL   '+field.name,'JP-7'],'#ded8b6',384,152);
  const count=Math.max(1,Math.round((c-a)/.752));
  for(let j=0;j<=count;j++){
    const x=mix(a+.042,c-.042,j/count),k=(x-a)/(c-a),at=(d,v,w=0)=>skin(k+d/(c-a),v,i,1,w);
    b.grid(g,'seal',1,n,(u,v)=>at(.05*(u-.5),v,.003),true);
    b.grid(g,j===0||j===count?'titanium':'mag',1,n,(u,v)=>at(.041*(u-.5),v,.012),true);
    for(const s of sides)b.grid(g,'steel',1,n,(u,v)=>at(s*.02,v,.015*u),true);
    if(b.micro)for(let k=0;k<16;k++){
      const t=(k+.61)/16,a=at(0,t,.011),p=at(0,t,.019);
      b.rod(g,'nickel',a,p,.008,.0069,6);
    }
  }
  for(const t of [.107,.164,.336,.393,.558,.66,.84,.942]){
    const seam=sample(14,u=>skin(u,t,i,1,.008));
    b.wire(g,'primer',seam,.0068,6,20);
  }
  const x=mix(a,c,i===0?.524:.288),y=radius(x,i),z=skin((x-a)/(c-a),0,i)[2];
  for(const s of sides){
    const R=i===0?.11:.145;
    const p=(dy,h=0,dx=0)=>[x+dx,s*(y+dy),z+h];
    for(const [m,r,d,e]of [['mag',1,-.019,.015],['nickel',.947,.014,.027],['forged',.731,.026,.037]]){
      b.rod(access,m,p(d),p(e),R*r,R*r,32);
    }
    circular(b.lite?8:12,a=>b.bolt(access,p(.026,R*.84*sin(a),R*.84*cos(a)),[0,s,0],.0088));
    b.plate(access,tag,p(.038),R*1.18,R*.478,[0,s,0]);
    if(!feeds(i,s))continue;
    const baffle=skin(.62,s<0?.523:.977,i);
    b.rod(access,'brass',baffle,[baffle[0],baffle[1]+s*.074,baffle[2]],.044,.041,12);
  }
  return {liquid,t:fillTable(i)};
}

import {receiver} from './receiver.js';
const feeds=(i,s)=>i===1||i===4||s<0&&(i===2||i===3)||s>0&&i===5;
function network(b,g,trace,s){
  const port=(points,r,m='nickel',n=2,nut='brass')=>{
    b.loom(g,m,points,r,n,nut);
    trace.path(points,r*1.179,.507);
  };
  const y=1.174*s;
  const hub=x=>[x,y-s*.435*step(28.87,29.32,x),chZ(x)+.016];
  const takeoff=23.944;
  const pump=[takeoff,y,chZ(takeoff)+.016];
  const coupling=(x,r=.056)=>{
    const [X,Y,Z]=hub(x);
    b.rod(g,'mag',[x-.078,Y,Z],[x+.073,Y,Z],r,r,16);
    b.rod(g,'nickel',[x-.04,Y,Z],[x+.044,Y,Z],r*1.2,r*1.2,16);
    b.bolt(g,[x,Y,Z+r*1.21],[0,0,1],.014,'brass');
  };
  const collectors=bays.slice(0,6).map(([a,c],i)=>feeds(i,s)?mix(a,c,.62):null);
  const forward=[11.524,...collectors.slice(0,4).filter(Boolean),21.58];
  const aft=[...(s>0?[sumpX]:[takeOff]),...collectors.slice(4).filter(Boolean).reverse(),takeoff];
  const aftPort=hub(takeoff);
  for(const pts of [forward,aft]){
    for(let i=1;i<pts.length;i++){
      const [x,X]=pts.slice(i-1,i+1);
      if(x===sumpX){
        port([hub(x),[29.464,.785,.244],[29.39,.821,.225],[29.304,.885,.227],
          [29.248,1.02,.222],[29.185,1.146,.221],[29.056,1.177,.208],[28.86,1.18,.208],
          [28.628,1.176,.192],[28.493,1.187,.234],[28.39,1.167,.288],[28.257,1.165,.289],[28.104,1.175,.272],
          [28.012,1.174,.238],hub(X)],.028,'titanium',2,'steel');
        continue;
      }
      port([hub(x),hub(mix(x,X,.25)),hub(mix(x,X,.75)),hub(X)],.0315,'titanium',Math.floor(Math.abs(x-X)/.662),'steel');
    }
  }
  // Cross the undercarriage over the roof of the bay. The plumbing cannot
  // pass through the retracted tyres or a gear door at any point in travel.
  port([hub(21.58),[21.772,1.151*s,.218],[21.932,1.026*s,.362],[21.942,.823*s,.546],[21.967,.643*s,.662],
    [22.113,.486*s,.719],[23.179,.486*s,.719],[23.324,.671*s,.659],[23.352,.868*s,.518],[23.376,1.061*s,.348],
    [23.637,y,.143],aftPort],.035,'steel',7);
  for(const [i,x]of collectors.entries()){
    if(!x)continue;
    const tap=skin(.62,s<0?.523:.977,i);
    const point=hub(x);
    port([tap,[x,tap[1]+s*.117,tap[2]-.012],[x,y-s*.075,point[2]],point],.022,'alu',1);
    coupling(x);
  }
  if(s<0)coupling(takeOff);
  const portOfEntry=[11.521,.016*s,.704];
  port([portOfEntry,[11.522,.341*s,.711],[11.522,.592*s,.677],[11.523,.772*s,.522],[11.524,.89*s,.358],[11.524,1.105*s,.246],[11.524,y,.125],hub(11.524)],.028,'steel',3);
  // Wing cell transfer connections and the aft common sump. The wing cells
  // feed No. 3 forward, and the 6A -> 6B pair behind the MLG partition.
  port([[19.947,s*1.701,.061],[19.903,s*1.521,.101],[19.91,s*1.278,.129],[19.974,s*1.093,.146],[20.089,s*.881,.146]],.029,'mag',3);
  port([[25.531,s*2.132,chZ(25.531)],[25.612,s*2.132,chZ(25.612)],[25.705,s*2.132,chZ(25.705)]],.036,'titanium',0);
  // Cross the control link before the shoulder flattens. Stay above
  // the longitudinal line and come inboard over the aft tank.
  port([[28.417,s*1.716,chZ(28.417)],[28.53,s*1.509,.22],[28.623,s*1.287,.285],[28.69,s*1.074,.295],
    [28.783,s*.955,.294],[28.979,s*.975,.285],[29.136,s*.98,.286],[29.229,s*.965,.277],
    [29.294,s*.887,.276],[29.331,s*.824,.286],[29.383,s*.754,.325],[29.457,s*.651,.311],[29.485,s*.328,.272],[29.485,s*.218,.225]],.0205,'mag',2);
  port([[11.64,s*.405,-.143],[11.767,s*.405,-.163],[11.902,s*.405,-.173]],.042,'steel',0);
  if(s===1){
    port([[sumpX,.237,.247],[sumpX,.639,.211],hub(sumpX)],.028,'alu',2);coupling(sumpX);
  }
  // Engine filter housing, locking bands and terminal block.
  const parallel=(p,h,dy=0,dx=0)=>[p[0]+dx,p[1]+dy*s,p[2]+h];
  b.box(g,'dark',parallel(pump,-.152),[.328,.331,.043]);
  for(const [m,r,h,H]of [['mag',.128,-.15,.126],['nickel',.135,-.108,-.082],['titanium',.133,.109,.131],['forged',.104,.127,.177]]){
    b.rod(g,m,parallel(pump,h),parallel(pump,H),r,r,26);
  }
  circular(10,a=>b.bolt(g,parallel(pump,.129,.118*cos(a),.118*sin(a)),[0,0,1],.008));
  b.rod(g,'brass',parallel(pump,.15),parallel(pump,.209),.049,.044,12);
  b.box(g,'seal',parallel(pump,.087,-.108),[.112,.071,.111]);
  b.line(g,'cord',[parallel(pump,.094,-.119),parallel(pump,.131,-.147,.11),parallel(pump,.102,-.171,.241),parallel(pump,-.145,-.115,.154)],.012,'steel');
  const feedEnd=fuelMeter(b,g,s);
  port([parallel(pump,0,.122),parallel(pump,0,.354),[23.932,1.831*s,.113],[23.898,2.977*s,.118],[23.723,s*3.226,.096],feedEnd],.034,'alu',6,'steel');
  
  for(const x of [11.524,21.58])coupling(x);
  port([hub(18.206),[18.206,.843*s,.025],[18.206,0,.013]],.022,'bronze',2);
  coupling(18.206);
  b.rod(g,'steel',[18.206,0,.011],[18.206,0,.092],.049);
}
export function fuelSystem(b,root){
  const assembly=group(root,'JP-7 fuel and transfer'),g=group(assembly,'Integral tanks'),access=group(assembly,'Inspection caps');
  const skins=group(g,'Sealed cells'),fluid=group(g,'Fuel levels'),lines=group(assembly,'Two feed manifolds');
  const refill=group(root,'Refuel receptacle');receiver(b,refill);
  const parts=group(g,'Baffles, quantity probes and submerged pumps'),units=[];
  const surface=new T.MeshStandardMaterial({name:'Fuel surface',color:0x429386,side:T.DoubleSide,transparent:true,opacity:.47,metalness:.28,roughness:.22,depthWrite:false});
  const clear=b.m.clearFuel=clearFuel();
  const cells=bays.map((bay,i)=>{
    if(i>5){
      const liquid=levelMaterial(b,i),wing=wetWing(b,g,fluid,i,bay,liquid,surface);
      return {liquid,t:wing.fill(),wing};
    }
    const c=cell(b,g,skins,fluid,access,i);
    if(i===3){
      const wing=c.wing=wetWing(b,g,fluid,i,bay,c.liquid,surface);
      // The centre compartment and its two wing lobes share a level.
      for(let j=0;j<28;j++){
        const x=mix(...bay,(j+.5)/28),r=radius(x,i);
        for(let k=0;k<24;k++){
          const y=r*(k+.5)/24;
          wing.columns.push([thick(x,i,y,-1),thick(x,i,y,1),2*(bay[1]-bay[0])*r/(28*24)]);
        }
      }
      c.t=wing.fill();
    }
    baffles(b,parts,i,bay,radius,thick);
    pickups(b,parts,units,i,bay,thick,skin);
    c.top=liquidTop(fluid,surface,bay,i,skin);c.top(c.t[50]);
    return c;
  }),traces=[];
  sump(b,skins,g,parts,units);
  for(const s of sides){
    const trace=tracer(b,lines,'Fuel feed',0x2bf6bc);
    network(b,lines,trace,s);traces.push(trace);
  }
  const outflow=discharge(b,assembly,tracer(b,lines,'Discharge flow',0xffbc4a));
  return {assembly,skins,fluid,traces,cells,refill,units,update(p,v){
    outflow(p,v);
    const cut=v.mode==='cutaway'&&!v.bay,show=v.route==='fuel';
    assembly.visible=cut&&(!v.route||show);refill.visible=assembly.visible||v.mode==='exterior'&&p.refuel>.001;
    if(!assembly.visible)return;
    skins.visible=!show;fluid.visible=show;parts.visible=show||!!v.axis;
    const study=wingCell(v);
    for(const i of [3,6,7]){
      const {hull,ribs,ghost,lids}=cells[i].wing;
      ribs.visible=study===i;
      hull.visible=!show||study===i;ghost.visible=study!==i;
      for(let j=0;j<2;j++){
        const lifted=study===i&&sides[j]===v.side?v.coverLift:0;
        lids[j].position.set(.759*step(.204,1,lifted),0,.065*step(0,.271,lifted));
        lids[j].visible=lifted<1;
      }
    }
    if(parts.visible)for(const {k,winding,pulse}of units){
      winding.visible=show&&!!p.boost[k];
      pulse.opacity=.76+.228*sin(p.elapsed*6.63);
    }
    if(show)for(const [i,{liquid,t,top}]of cells.entries()){
      const f=clamp(p.tanks[i]/fields[i].max)*100,j=Math.floor(f);
      liquid.userData.level.value=mix(t[j],t[Math.min(j+1,100)],f-j);
      if(top)top(liquid.userData.level.value);
      const wing=cells[i].wing;
      if(wing){
        let z=liquid.userData.level.value;
        const open=study===i;
        if(open){
          const [x,y,h]=inspectionPoint(i,bays[i],v.side);
          clear.userData.port.value.set(x,y,h,clamp((v.coverLift-.21)/.45));
          // At a flooded opening show the liquid just inside the
          // seal. The mass, gauge and shared level remain untouched.
          z=Math.min(z,h-.022);
        }
        wing.level.mesh.material=open?clear:surface;
        wing.level.write(z);
      }
      liquid.userData.flash.value=p.sw.gauge===i+1?.5+.473*sin(5.4*p.elapsed):0;
    }
    for(const [i,t]of traces.entries())t.update(p.elapsed*1.48,show&&study<0&&p.fuel>0?p.engines[i].feed>1?1:.353:0);
  }};
}
