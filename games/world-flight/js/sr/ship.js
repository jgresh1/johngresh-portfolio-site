// Flight-line adapter. All Blackbird geometry is built in metres along
// datum stations, then transformed once to the game's body coordinates.
import {Jet} from '../fly/jet.js';
import {T,vec,CG} from './shape.js';
import {Blackbird} from './systems.js';
import {createBlackbird,standardView} from './aircraft.js';
import {loadSky} from './skylight.js';
import {weather} from './patina.js';
import {stencils} from './stencils.js';
import {finishTexture} from '../lab/metal.js';

export const SR_VIEW={trackingShot:true,dist:36,height:8.63,min:21,size:2.41,span:16.94,aft:8.8,down:.17,field:77};
export class BlackbirdJet extends Jet{
  constructor(){
    super();
    this.toBody=new T.Matrix4().makeBasis(vec(0,0,1),vec(1,0,0),vec(0,1,0))
      .multiply(new T.Matrix4().makeTranslation(-CG[0],-CG[1],-CG[2]));
    this.ctl.bird=this.demo=new Blackbird();
  }
  pose(dt,options={}){
    this.ctl.bird=options.flight?.plant?.id==='sr71'?options.flight.plant:options.bird||this.demo;
    const f=options.flight?.surfaces,s=options.surfaces===undefined&&f?.live?f:null,p=this.ctl.bird;
    if(s){const q=p.surf||(p.surf={});q.pitch=-s.elevL/19;q.roll=s.ailL/19;q.yaw=s.rud/19}
    else p.surf=null;
    super.pose(dt,options);
  }
  // The hangar roll is independent of the hot-section bench run. Advance
  // from idle, wheels down. Support seeking to any time in the film.
  rollout(t,d){
    if(!this.roll||t<this.lastTime){
      this.roll=new Blackbird(true,.032);
      this.roll.sw.gear=this.roll.sw.landing=true;
      this.roll.gear=1;this.lastTime=0;
    }
    const p=this.roll;
    p.throttle(.032+.181*Math.min(1,Math.sqrt(d*.41)));
    p.air.speed=Math.sqrt(3.4*d);
    p.step(t-this.lastTime);
    p.rolled=d;this.lastTime=t;
    return p;
  }
  cockpit(on){
    if(this.inside===on)return;
    super.cockpit(on);
    this.active?.apply(this.ctl);
  }
}
const next=()=>new Promise(r=>setTimeout(r,0));
// The full model is made while somebody is looking at the light one: a few thousandths of a second of work, then a
// frame, and so on. In a tab nobody sees there are no frames, and a clock takes their place.
const frame=()=>new Promise(r=>{const t=setTimeout(r,60);requestAnimationFrame(()=>{clearTimeout(t);setTimeout(r,0)})});
async function paced(steps,slice,rest){
  let t=performance.now(),step;
  while(!(step=steps.next()).done)if(performance.now()-t>slice){await rest();t=performance.now()}
  return step.value;
}
// The pictures of the finishes, which take as long as a part of the aircraft. Grain and lettering serve both models.
const shared={};
async function pictures(lite,slice,rest){
  if(!shared.grain){shared.grain=finishTexture();await rest()}
  if(!shared.stencils){shared.stencils=stencils();await rest()}
  return {...shared,patina:await paced(weather(lite),slice,rest)};
}
// The shade is an extra: a request that is never answered must not keep the aircraft away. Values that come later are
// put on then.
const shade=(root,lod,part)=>Promise.race([loadSky(root,lod,part),new Promise(r=>setTimeout(r,6000))]);
export async function loadSR(jet,lod='lo',progress=()=>{}){
  // (jet.close: the finer skin, wells and gear, which phones and weak cards do without)
  const near=lod==='hi'&&jet.close!==false;
  const model=new T.Group();
  model.name='sr71-'+lod;model.matrix.copy(jet.toBody);model.matrixAutoUpdate=false;
  const lite=lod==='lo',fast=lite&&(!jet.hold||jet.rush),slice=fast?40:4,rest=fast?next:frame;
  const ready=await pictures(lite,slice,rest);
  const materials=[],inst=createBlackbird({parent:model,lite,flight:true,near,ready});
  await rest();
  const v=standardView();v.mode='exterior';
  for(const [i,k] of ['shell','installation','gear'].entries()){
    await paced(inst.steps(k),slice,rest);progress((i+1)/3);await rest();
  }
  await shade(model,near||lite?lod:'mid');
  // (the cabin too, so that the first look out of it does not stop the flight; not on phones and weak cards, which fly
  // the light model)
  if(near){
    await paced(inst.steps('pit'),slice,rest);
    const {section}=inst.parts.pit;section.visible=false;await shade(section,lod,'cabin');
  }
  const wheel=i=>({pivot:inst.parts.gear.sets[i].kit.wheels,radius:inst.parts.gear.sets[i].kit.r});
  const parts={wheel_L:wheel(1),wheel_R:wheel(2),wheel_N:wheel(0)};
  const pilot=inst.parts.trim.pilots;
  const register=root=>{
    let n=0;
    root.traverse(o=>{
      o.layers.set(1);
      if(!o.isMesh)return;
      n+=(o.isInstancedMesh?o.count:1)*(o.geometry.index||o.geometry.attributes.position).count/3;
      const mat=o.material;
      if(!mat.isMeshStandardMaterial||materials.includes(mat))return;
      materials.push(mat);
      if(jet.env){mat.envMap=jet.env;mat.envMapIntensity=jet.envK*(mat.userData.envK??1)}
    });
    return n;
  };
  let parked=false,cabin=near?'made':'';
  const m={model,materials,parts,pilot,eye:jet.body(6.029,0,1.064),tris:register(model),inst,
    // The light model's cabin is made in the first seconds of a flight, or at once if somebody looks sooner.
    preparePit(now=true){
      if(cabin==='made')return;
      if(!now){
        if(!cabin){cabin='under way';paced(inst.steps('pit'),4,frame).then(()=>{this.preparePit();return jet.ahead?.({model:this.welded||inst.parts.pit.section,materials})}).then(()=>jet.gl&&this.warm(jet.gl))}
        return;
      }
      cabin='made';
      const {section}=inst.build('pit')||inst.parts.pit;
      this.tris+=register(section);
      if(lite)loadSky(section,lod,'cabin');
      this.welded=this.slim?.join(section);              // (phones: slim.js)
      section.visible=jet.inside;
    },
    // The cabin's printed sheets go to the graphics card one at a time beforehand: all at once, at the first look out of
    // the cockpit, they stopped the flight for half a second.
    async warm(renderer){
      const sheets=new Set();
      inst.parts.pit?.section.traverse(o=>{for(const k of ['map','emissiveMap'])if(o.material?.[k])sheets.add(o.material[k])});
      for(const t of sheets){renderer.initTexture(t);for(let i=0;i<4;i++)await frame()}
    },
    apply(c){
      const idle=c.bird===jet.demo&&!jet.inside&&!jet.aboard;
      if(idle&&parked)return;
      parked=idle;
      v.mode=jet.inside?'cockpit':'exterior';v.crew=jet.aboard&&!jet.inside;
      if(jet.inside||jet.aboard)this.preparePit(jet.inside);
      inst.update(c.bird||jet.demo,v,null);
    }
  };
  return jet.addModel(model.name,m);
}
