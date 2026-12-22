// Flight-line adapter. All Blackbird geometry is built in metres along
// datum stations, then transformed once to the game's body coordinates.
import {Jet} from '../fly/jet.js';
import {T,vec,CG} from './shape.js';
import {Blackbird} from './systems.js';
import {createBlackbird,standardView} from './aircraft.js';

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
export async function loadSR(jet,lod='lo',progress=()=>{}){
  const model=new T.Group();
  model.name='sr71-'+lod;model.matrix.copy(jet.toBody);model.matrixAutoUpdate=false;
  const materials=[],inst=createBlackbird({parent:model,lite:lod==='lo',flight:true});
  const v=standardView();v.mode='exterior';
  for(const [i,k] of ['shell','installation','gear'].entries()){
    inst.build(k);progress((i+1)/3);await next();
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
  let parked=false;
  const m={model,materials,parts,pilot,eye:jet.body(6.029,0,1.064),tris:register(model),inst,
    preparePit(){
      if(!inst.have.has('pit')){
        const pit=inst.build('pit');
        this.tris+=register(pit.section);
        pit.section.visible=false;
      }
    },
    apply(c){
      const idle=c.bird===jet.demo&&!jet.inside&&!jet.aboard;
      if(idle&&parked)return;
      parked=idle;
      v.mode=jet.inside?'cockpit':'exterior';v.crew=jet.aboard&&!jet.inside;
      if(jet.inside)this.preparePit();
      inst.update(c.bird||jet.demo,v,null);
    }
  };
  return jet.addModel(model.name,m);
}
