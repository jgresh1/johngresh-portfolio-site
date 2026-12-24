// Short, real-time studio inserts for the aircraft. All lengths
// are in the inspection models' own coordinates, with +X pointing aft.
// Scene, jet and starter belong to the film. The renderer and the lens are
// borrowed only for a synchronous draw, never across an await.
import * as THREE from 'three';
import {JetPlant} from './plant.js';
import {loadAircraft} from './aircraft.js';
import {lightStage} from './studio.js';
import {palette,vec,mix,PI} from './metal.js';
import {economyLighting} from './fallback.js';

const smooth=(x,a=0,b=1)=>{x=THREE.MathUtils.clamp((x-a)/(b-a),0,1);return x*x*(3-2*x)};
const cuts={
  ad1:{
    pivot:['AD-1  /  CUTAWAY','Oblique wing and airframe'],
    systems:['AD-1  /  SYSTEMS','Battery and forward fuel cell'],
    mechanism:['OBLIQUE WING  /  DRIVE','Twin motors and roller bearing'],
    intake:['MICROTURBO  /  TRS 18','Left engine'],
    split:['TRS 18  /  SECTION','Compressor and turbine shaft'],
    instruments:['AD-1  /  COCKPIT','Engine start'],
    flame:['TRS 18  /  IGNITION','Reverse-flow combustor'],
    outlet:['TRS 18  /  AFT','Turbine outlet']
  },
  katy:{
    pivot:['PA. 49  /  CUTAWAY','Ribs and stringers'],
    systems:['PA. 49  /  SYSTEMS','Fuel tank and baffles'],
    mechanism:['PA. 49  /  INTAKE','Twin ducts and jet pipe'],
    intake:['TURBOMECA  /  PALAS','Front accessory drive'],
    split:['PALAS  /  SECTION','Compressor and turbine shaft'],
    instruments:['PA. 49  /  COCKPIT','Engine start'],
    flame:['PALAS  /  IGNITION','Rotary fuel slinger'],
    outlet:['PALAS  /  AFT','Turbine outlet']
  }
};

// A sample on the fixed clock is identical at 24, 30, 60 or 120 Hz. A
// backward scrub reruns only this bench, never the live flight or inspector.
function action(plant,T){
  const rate=120,dt=1/rate,step=t=>Math.round((t-T.pivot)*rate);
  const start=step(T.ignition),second=step(T.second);
  let n=-1,travel=0;
  return time=>{
    const stop=Math.max(0,Math.round((time-T.pivot)*rate));
    if(n<0||stop<n){
      n=0;travel=0;plant.reset();
      // A partial bench fill exposes the float and the anti-surge plates.
      // Live flight and the user's fuel selection are independent.
      plant.tanks=plant.tanks.map(l=>l*(plant.twin?.48:.577));
    }
    while(n<stop){
      const t=T.pivot+(++n)/rate;
      const sw=plant.sw;
      if(t>T.pivot+.52)sw.master=true;
      if(plant.twin){
        plant.skewTarget=t>T.pivot+.85&&t<T.mechanism+2.25?.45:0;
      }else sw.brake=t>T.pivot+2.1&&t<T.mechanism-.54;
      if(t>T.instruments+.24)sw.lamps=true;
      if(n>=start){
        if(n===start)plant.start(0,true);
        if(plant.twin&&n===second)plant.start(1,true);
        plant.throttle(.94*smooth(t,T.flame+.67,T.flame+2.46)*(1-smooth(t,T.outlet+.82,T.vertigo-.4)));
      }
      plant.tick(dt);
      travel+=dt*(.105+.485*plant.engines[0].n);
    }
    return travel;
  };
}
function release(scene,mats){
  const gone=new Set();
  function drop(x){if(x&&!gone.has(x)){gone.add(x);x.dispose?.()}}
  scene.traverse(o=>{
    if(o.isInstancedMesh)drop(o);
    if(o.material?.map?.isCanvasTexture)drop(o.material.map);
    drop(o.geometry);drop(o.material);drop(o.customDepthMaterial);drop(o.shadow);
  });
  drop(scene.environment);drop(mats.grain);
  scene.clear();
}

// most: a shot that takes more draws than this is left to the exterior camera (a phone would stutter through it)
export async function screen({id,renderer:r,source,hangar,marks:T,signal,optics,lite,software,most=Infinity}){
  const bird=id==='sr71'?(await import('../sr/movie.js')).blackbirdCut(T):null;
  const ad=id==='ad1',p=bird?.p||new JetPlant(id),run=bird?.run||action(p,T);
  const due=performance.now()+930;
  while(!lite&&!signal.aborted&&source().lod==='lo'&&performance.now()<due)
    await new Promise(resolve=>setTimeout(resolve,36));
  if(signal.aborted)return;
  const scene=new THREE.Scene(),cam=new THREE.PerspectiveCamera(25,1,.001,44);
  cam.up.set(0,0,1);
  const sun=new THREE.DirectionalLight(0xffe4c7,2.39);
  const rim=new THREE.DirectionalLight(0xc0dbff,1.53);
  const fill=new THREE.HemisphereLight(0xe4f1ff,0xa88065,.59);
  fill.position.set(0,0,2);rim.position.set(1.86,3.4,1.39);
  sun.castShadow=!software;
  sun.shadow.mapSize.setScalar(lite?1024:2048);
  sun.shadow.radius=1.53;
  const local=new THREE.PointLight(0xffe7ce,0,1,2);
  scene.add(sun,sun.target,rim,fill,local);
  let mats=bird?{}:palette(lite);
  const st={renderer:r,scene,cam,sun,local,lite,software,source:source()};
  const plume={nozzle:new THREE.Vector4(),axis:vec(),origin:vec(),time:0,level:0};
  const lens={scene,camera:cam,exhibit:true,plume};
  const sweep=hangar.sweep.clone();
  sweep.visible=true;sweep.frustumCulled=false;scene.add(sweep);
  const v=bird?.v||{mode:'cutaway',pilot:false,edges:false,station:'panel',bay:'',gear:0,
    stroke:0,uncover:true,flow:false,unit:0,spread:0,axis:'',section:0,trace:'',openEngine:true};
  let disposed=false,ready=false,cacheShadow='',air,cheap;
  const jobs=[];                       // shaders being built
  function dispose(){
    if(disposed)return;
    disposed=true;ready=false;
    sweep.removeFromParent();
    // A shader thrown away while the driver is still building it is an error to the driver: let those come to an end first.
    Promise.allSettled(jobs).then(()=>release(scene,mats));
  }
  const lighting=software?null:lightStage(scene,signal).catch(()=>null);
  const target=vec(),ray=vec();
  // Frame by a rectangle in metres. The usable height excludes both
  // letterbox bars. A vertical phone favours the whole width of the object.
  function poseCamera(at,from,w,h,fov=24,seat=false,roll=0){
    const ar=cam.aspect=hangar.camera.aspect;
    const size=Math.max(h/.736,w/ar);
    const distance=seat?ray.set(...from).length():size/(2*Math.tan(fov*PI/360));
    cam.fov=seat?2*Math.atan(Math.min(size,.875)/(2*distance))*180/PI:fov;
    ray.set(...from).normalize();target.set(...at);
    cam.position.copy(target).addScaledVector(ray,distance);cam.lookAt(target);
    if(roll)cam.rotateZ(roll);
    cam.near=Math.max(.00043,distance*(seat?.006:.022));cam.far=distance+25;
    cam.userData.focus=distance;
    cam.updateProjectionMatrix();cam.updateMatrixWorld(true);
    local.position.copy(cam.position);
    local.intensity=seat?(p.panelLit?.188:.058):.031*distance*distance;
    local.distance=distance*2.51;
  }
  // Anchor the shadow frustum to the assembly for the whole take. This
  // prevents sub-pixel shimmer over the hardware on a travelling camera.
  function frameShadow(name,at,radius){
    const s=sun.shadow,c=s.camera;
    sun.target.position.set(...at);
    sun.position.set(-.69,-.89,1.31).multiplyScalar(radius*2.5).add(sun.target.position);
    Object.assign(c,{left:-radius,right:radius,top:radius,bottom:-radius,near:radius*.1,far:radius*8});
    c.updateProjectionMatrix();
    s.normalBias=.00039*radius;s.bias=-.000046;
    s.needsUpdate=true;cacheShadow=name;
  }
  const take={label:null,exposure:.86,mic:{where:'hangar',spool:0,dist:4,gain:.85,aft:0,rpm:0}};
  function pose(name,k,t){
    const e=p.engines[0],u=.39*k+.61*smooth(k);
    const portrait=1-smooth(hangar.camera.aspect,.53,1.18);
    if(bird)return bird.pose(name,k,t,{air,cam,poseCamera,frameShadow,changed:cacheShadow!==name,portrait,take,sun,ray,plume,local});
    v.travel=run(t);
    const motor=air.parts.engines[0],{x,y,z}=motor.root.position,{L,R}=motor;
    v.mode='engine';v.bay='';v.spread=0;v.explode=false;v.bare=false;
    v.section=0;v.reveal=20;v.lamp=p.panelLit;v.showFuel=false;v.hideWing=false;
    take.label=cuts[id][name];
    take.exposure=name==='instruments'?.91:.819;
    const changed=cacheShadow!==name;
    if(name==='pivot'){
      v.mode='cutaway';v.bare=!ad;
      v.reveal=mix(-.31,ad?10.98:5.37,smooth(k,.045,.735));
      if(ad)poseCamera([5.46+.36*u,0,.64],[-.42+.596*u,-1,.173+.123*u],(13.06-5.35*u)*(1-.24*portrait),2.54,22,false,-.741*portrait);
      else poseCamera([2.79+.186*u,-.18,1.184],[-.724+.69*u,-1,.351+.095*u],(8.91-2.32*u)*(1-.26*portrait),2.89,23,false,-.706*portrait);
      if(changed)frameShadow(name,ad?[5.72,0,.62]:[2.69,0,1.27],ad?6.37:3.64);
    }else if(name==='systems'){
      v.mode='cutaway';v.bare=true;v.showFuel=true;v.hideWing=true;
      if(ad)poseCamera([4.178+.622*u,-.075,.515],[-.569+.755*u,-1,.267-.153*u],(1.88-.162*u)*(1-.344*portrait),.94-.22*u,28,false,-.205*portrait);
      else poseCamera([2.467+.206*u,-.062,1.422],[-.614+1.25*u,-1,.372-.15*u],(1.78-.26*u)*(1-.425*portrait),1.21-.204*u,26);
      if(changed)frameShadow(name,ad?[4.55,0,.513]:[2.576,0,1.34],ad?1.44:1.139);
    }else if(name==='mechanism'){
      v.mode='cutaway';v.bay=ad?'pivot':'induction';
      const a=v.spread=smooth(k,.117,.768);
      if(ad)poseCamera([6.16,0,.688+.132*a],[-.634+.981*u,-1,.801-.406*u],(1.34+.234*a)*(1-.405*portrait),.714+.209*a);
      else poseCamera([3.04,0,1.146+.058*u],[-.764+.648*u,-1,.546+.263*u],(3.78+.634*a)*(1-.264*portrait),1.395+.112*a,25,false,-.863*portrait);
      if(changed)frameShadow(name,ad?[6.16,0,.784]:[3.099,0,1.184],ad?.938:2.044);
    }else if(name==='instruments'){
      v.mode='cockpit';
      if(ad)poseCamera([2.788,-.043+.062*u,.554],[.525,.117*(u-.64),.153],.844-.236*u,.264,27,true);
      else poseCamera([1.616,-.03+.044*u,1.343+.018*u],[.284,.087*(u-.77),.336],.862-.132*u,.408-.049*u,27,true);
      if(changed)frameShadow(name,ad?[2.81,0,.58]:[1.74,0,1.38],.76);
    }else{
      if(name==='intake'){
        poseCamera([x+L*(.44+.038*u),y,z],[-1.816+1.649*u,-1,.242+.144*u],L*(ad?1.63:1.336)*(1-.181*portrait),R*(3.013-.325*u),23,false,-.58*portrait);
      }else if(name==='split'){
        const a=v.spread=smooth(k,.127,.76);
        v.explode=true;
        poseCamera([x+L*.489,y,z],[-.065+.112*u,-.428+.19*u,1],mix(L*(ad?1.63:1.37)+a*R*3,L*1.22,portrait),R*(3.27+4.23*a),23);
      }else if(name==='flame'){
        v.section=1;
        poseCamera([x+L*(.456+.167*u),y,z],[-.374+.569*u,-1,.151-.136*u],L*((ad?1.33:1.186)-(.598+.123*portrait)*u),R*(2.62-1.011*u),24,false,-.378*portrait);
      }else if(name==='outlet'){
        poseCamera([x+L*(.648+.25*u),y,z],[1,-.954+.914*u,.329-.297*u],L*(1.09-.695*u),R*(2.735-1.253*u),23);
      }else return null;
      if(changed)frameShadow(name,[x+L*.5,y,z],Math.max(.612*L,(name==='split'?4:1.56)*R));
    }
    air.update(v,0);
    plume.level=0;
    if(name==='outlet'&&e.lit){
      plume.time=p.elapsed;
      plume.level=e.n*smooth(e.egt,113,485);
      plume.origin.set(x+L,y,z).applyMatrix4(cam.matrixWorldInverse);
      plume.nozzle.set(plume.origin.x,plume.origin.y,plume.origin.z,R*(ad?.619:.432));
      plume.axis.set(1,0,0).transformDirection(cam.matrixWorldInverse);
    }
    // A dolly move changes reflections every frame, but it does not move
    // a fixed lamp. Reuse its depth map until something casting a shadow moves.
    if(changed||name==='pivot'||name==='mechanism'||name==='split'||name==='instruments'||name==='flame'&&e.n<.1)
      sun.shadow.needsUpdate=true;
    const mic=take.mic;
    mic.rpm=e.rpm;mic.spool=e.n;
    mic.where=v.mode==='cockpit'?'cockpit':'hangar';
    mic.aft=ray.x;mic.gain=.685;mic.dist=cam.userData.focus*1.5;
    return take;
  }
  let shadowOf='',shadowAge=0;
  const heavy=new Set();
  // draw, and once more without the shadow where that was a lot: only what the shot itself takes counts
  function prime(key){
    r.render(scene,cam);if(r.info.render.calls<=most)return;
    r.render(scene,cam);if(r.info.render.calls>most)heavy.add(key);
  }
  function usingStudio(exposure,fn){
    const sm=r.shadowMap,save=[r.toneMapping,r.toneMappingExposure,sm.enabled,sm.autoUpdate,sm.needsUpdate];
    const dst=r.getRenderTarget(),clipped=r.localClippingEnabled;
    try{
      if(bird)r.localClippingEnabled=true;
      r.toneMapping=THREE.ACESFilmicToneMapping;
      r.toneMappingExposure=exposure;
      sm.enabled=!software;sm.autoUpdate=false;
      // (with a limit on draws, on a phone: the shadow of parts that slowly come apart is drawn anew every third picture)
      sm.needsUpdate=!software&&sun.shadow.needsUpdate&&(most===Infinity||shadowOf!==cacheShadow||++shadowAge%3===0);
      if(sm.needsUpdate)shadowOf=cacheShadow;
      cheap?.();return fn();
    }finally{
      r.localClippingEnabled=clipped;
      if(r.getRenderTarget()!==dst)r.setRenderTarget(dst);
      [r.toneMapping,r.toneMappingExposure,sm.enabled,sm.autoUpdate,sm.needsUpdate]=save;
    }
  }
  function draw(exposure){
    usingStudio(exposure,()=>{
      if(optics)optics.draw(lens);
      else r.render(scene,cam);
    });
  }
  try{
    air=bird?await bird.load(st,signal):await loadAircraft(st,p,mats);
    if(bird)mats=air.m;
    await lighting;
    if(signal.aborted){dispose();return}
    if(software)cheap=economyLighting(scene,local);
    pose('pivot',.58,T.pivot+2.73);
    // Compile one material variant at a time in small batches while the
    // lights come on. Avoid waiting on the GPU at a camera cut.
    const batch=new THREE.Group(),seen=new Set();
    scene.traverse(o=>{
      if(!o.isMesh)return;
      const key=o.material.uuid+(o.isInstancedMesh?'-instances':'');
      if(seen.has(key))return;
      seen.add(key);batch.children.push(o);
    });
    const tick=()=>new Promise(resolve=>requestAnimationFrame(resolve));
    const parts=batch.children;
    for(let i=0;i<parts.length&&!signal.aborted;i+=12){
      const unit=new THREE.Group();unit.children=parts.slice(i,i+12);
      const job=usingStudio(1,()=>{
        if(optics)r.setRenderTarget(optics.rt);
        if(r.extensions.has('KHR_parallel_shader_compile'))return r.compileAsync(unit,cam,scene);
        r.compile(unit,cam,scene);
      });
      if(job)jobs.push(job);
      await tick();
    }
    if(!signal.aborted)await Promise.all(jobs);
    if(signal.aborted){dispose();return}
    // A direct-to-canvas program includes output colour conversion and tone
    // mapping. A texture target would synchronously compile a second copy of
    // every variant on the low tier. Use the actual destination, masking all
    // writes to the canvas while priming vertex buffers and shadow passes.
    const buffer=optics?new THREE.WebGLRenderTarget(96,54,{type:THREE.HalfFloatType}):null;
    const previous=new THREE.Vector4();
    try{
      for(const key of ['pivot','systems','mechanism','split','instruments','flame']){
        if(signal.aborted)break;
        pose(key,.64,T[key]+T.seconds[key]*.64);
        usingStudio(.85,()=>{
          r.setRenderTarget(buffer);
          if(buffer){prime(key);return}
          const enabled=r.getScissorTest();
          r.getScissor(previous);
          try{
            r.setScissor(0,0,0,0);r.setScissorTest(true);
            prime(key);
          }finally{
            r.setScissor(previous);r.setScissorTest(enabled);
          }
        });
        await tick();
      }
    }finally{buffer?.dispose()}
    if(signal.aborted){dispose();return}
    ready=true;cacheShadow='';run(T.pivot);
    return {get ready(){return ready},shows:name=>!heavy.has(name),pose,draw,dispose,air,scene,cam,plant:p,view:v};
  }catch(e){dispose();throw e}
}
