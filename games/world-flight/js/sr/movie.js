// Blackbird studio inserts. Aircraft, instrument faces and the propulsion
// clock are the inspection assemblies, posed on a fixed timeline for replay.
import {T,vec,step,mix} from './shape.js';
import {Blackbird} from './systems.js';
import {createBlackbird,standardView} from './aircraft.js';

const labels={
  pivot:['SR-71A  /  61-7972','Titanium airframe'],
  systems:['RECONNAISSANCE  /  FORWARD BAY','Optical bar camera'],
  mechanism:['NAVIGATION  /  STAR TRACKER','Astro-inertial platform'],
  intake:['PRATT & WHITNEY  /  J58','Bleed bypass tubes'],
  split:['J58  /  ROTATING ASSEMBLY','Nine compressor stages'],
  instruments:['SR-71A  /  FLIGHT DECK','Engine start'],
  flame:['J58  /  HOT SECTION','Combustion and turbine'],
  outlet:['J58  /  REHEAT','Afterburner']
};
const next=()=>new Promise(r=>requestAnimationFrame(r));

function sequence(p,m){
  const rate=90,at=t=>Math.max(0,Math.round(rate*(t-m.pivot)));
  let n=-1;
  return t=>{
    const end=at(t);
    if(n<0||end<n){
      n=0;p.reset();p.setFuel(.72);
      Object.assign(p.sw,{master:true,cart:true,image:true,align:true,navPower:true,light:true,oxygen:true});
      p.alignment=1;p.bus=28;
    }
    while(n<end){
      if(n===at(m.ignition))p.start(0);
      if(n===at(m.second))p.start(1);
      const now=m.pivot+n/rate;
      if(now>=m.ignition+.85)p.throttle(.722*step(m.ignition+.85,m.flame+1.19,now)+.278*step(m.flame+2.47,m.outlet+.079,now));
      p.tick(1/rate);n++;
    }
  };
}
// Hold a drawing plane against just the port skins. The far shell, ribs,
// cameras and pipes have no clip plane and remain solid during the wipe.
function uncover(air){
  const {shell,units,pit}=air.parts;
  const port=units[0],covers=[shell.skins[0],shell.door,shell.slipway.ledge,shell.bridge,
    ...port.panels,port.ducts[0],port.ejectors[0],...pit.sets.map(c=>c.pressureCell.panels[0])];
  const materials=new Map(),station=new T.Plane(vec(1,0,0),1);
  for(const g of covers)g.traverse(o=>{
    if(!o.isMesh)return;
    const a=o.material;
    if(!materials.has(a)){
      const b=a.clone();b.onBeforeCompile=a.onBeforeCompile;b.customProgramCacheKey=a.customProgramCacheKey;
      b.clippingPlanes=[station];b.clipShadows=true;materials.set(a,b);
    }
    o.material=materials.get(a);
  });
  return k=>{
    station.constant=mix(.64,-33.55,step(.011,.797,k));
    for(const g of covers)g.visible=k<.794;
  };
}

export function blackbirdCut(m){
  const p=new Blackbird(),v=standardView(),run=sequence(p,m);
  let wipe;
  async function load(st,signal){
    const air=createBlackbird({parent:st.scene,lite:st.lite});
    for(const key of air.request(v)){
      if(signal.aborted)break;
      // (a frame of the film between one part of the work and the next)
      let since=performance.now();
      for(const _ of air.steps(key))if(performance.now()-since>20){await next();if(signal.aborted)break;since=performance.now()}
      await next();
    }
    if(!signal.aborted)wipe=uncover(air);
    return air;
  }
  function pose(name,k,t,ctx){
    const {air,cam,poseCamera,frameShadow,changed,portrait,take,sun,ray,plume,local}=ctx;
    const u=.41*k+.59*step(0,1,k),reduce=1-.31*portrait;
    run(t);
    Object.assign(v,{bay:'',mode:'engine',install:false,section:0,spread:0,explode:false,crew:false,station:'panel'});
    take.label=labels[name];take.exposure=.89;
    let f,rad;
    switch(name){
      case 'pivot':
        v.mode='cutaway';
        poseCamera([16.64+.832*u,-.2,.115],[-.512+.698*u,-1,.47-.248*u],(38.2-5.12*u)*reduce,12.8-3.47*u,24,false,-.78*portrait);
        f=[16.8,0,0];rad=17.28;break;
      case 'systems':
        v.mode='cutaway';v.bay='sensors';v.sensor=0;
        poseCamera([3.12+.227*u,0,.067],[-.858+1.316*u,-1,.352-.423*u],(3.598-1.286*u)*reduce,1.267-.251*u,29,false,-.416*portrait);
        f=[3.16,0,0];rad=1.97;break;
      case 'mechanism':
        v.mode='cutaway';v.bay='sensors';v.sensor=1;
        poseCamera([9.215,0,.639+.176*u],[-.73+1.06*u,-1,.428+1.39*u],(1.54-.524*u)*reduce,1.107-.329*u,27,false,-.326*portrait);
        f=[9.22,0,.613];rad=.92;break;
      case 'intake':
        poseCamera([2.786+.153*u,0,.008],[-1.883+1.686*u,-1,.136+.236*u],(6.826+.314*u)*reduce,2.756-.119*u,26,false,-.62*portrait);
        f=[3.02,0,0];rad=3.63;break;
      case 'split':
        v.explode=true;v.spread=step(.046,.769,k);
        poseCamera([2.943,0,.023],[-.065+.077*u,-.424+.241*u,1],7.29*(1-.076*portrait),2.624+3.267*v.spread,23,false,-.405*portrait);
        f=[3.02,0,0];rad=4.025;break;
      case 'instruments':
        v.mode='cockpit';
        poseCamera([5.445,-.09+.127*u,.569+.057*u],[.678,.106-.146*u,.366-.062*u],1.195-.416*u,.463-.083*u,26,true);
        f=[5.584,0,.52];rad=.921;take.exposure=.974;break;
      case 'flame':
        v.section=1;
        poseCamera([2.727+.374*u,0,.018],[-.33+.462*u,-1,.116-.064*u],(7.295-4.214*u)*reduce,2.518-.69*u,23,false,-.497*portrait);
        f=[2.831,0,0];rad=3.53;take.exposure=.79;break;
      case 'outlet':
        poseCamera([4.741+1.147*u,0,.036],[1,-1.274+.954*u,.265-.129*u],(5.79-3.14*u)*reduce,2.423-.615*u,24,false,-.18*portrait);
        f=[4.73,0,0];rad=2.728;take.exposure=.71;break;
      default:return null;
    }
    if(changed)frameShadow(name,f,rad);
    air.update(p,v,cam);
    if(name==='pivot')wipe(k);
    if(v.mode==='cockpit'){local.intensity=.37;local.distance=1.856}
    if(changed||name==='pivot'||name==='split'||name==='systems'||name==='mechanism'||name==='flame')sun.shadow.needsUpdate=true;
    const e=p.engines[0];
    plume.level=0;
    if(name==='outlet'){
      plume.time=p.elapsed;plume.level=.816*e.ab;
      plume.origin.set(6.07,0,0).applyMatrix4(cam.matrixWorldInverse);
      plume.nozzle.set(plume.origin.x,plume.origin.y,plume.origin.z,.433);
      plume.axis.set(1,0,0).transformDirection(cam.matrixWorldInverse);
    }
    Object.assign(take.mic,{rpm:e.rpm,spool:e.n,where:v.mode==='cockpit'?'cockpit':'hangar',
      aft:ray.x,gain:.719,dist:cam.userData.focus*1.27});
    return take;
  }
  return {p,v,run,load,pose};
}
