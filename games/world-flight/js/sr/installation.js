import {T,group,vec,surface,PI,TAU,cos,sin,mix,step,sides,around,podGroup,lipShift,rad,unitEnd,sample,circular,D,clamp,rigidNose,curveBay} from './shape.js';
import {throat,diffuser,spikeSkin,translator} from './diffuser.js';
import {ejector} from './ejector.js';
import {inletSkins} from './grilles.js';
import {guideZ,guideTaper} from './fairing.js';
import {starterLid,openPad} from './starter.js';
import {basket} from './mounts.js';

export const faceX=3.815,engineLength=6.07;
const R=(x,a,t=0)=>around(x+lipShift(a,x),rad(x)+t,a);
function sheath(b,g,half){
  const start=half>0?-PI*.5:PI*.5;
  const point=(x,k,d=0)=>R(x,start+PI*k,d);
  const n=b.flight?26:b.lite?43:77;
  inletSkins(b,g,half,point);
  // Return skin inside the tailpipe. Seen through the gap between the
  // primary nozzle and the ejector, the insulated faces are far less
  // reflective than the rain-streaked outside of the nacelle.
  const liner=[[5.086,.895],[5.276,.901],[6.48,.917],[7.61,.929],[8.84,.933],[8.986,.936],[8.986,.97]];
  b.lathe(g,'sooted',liner,n,start,PI);
  if(!b.flight){
    for(const x of [6.31,7.31,8.26,8.934])b.rim(g,'oxidized',x,rad(x)-.036,.012,.022,n,start,PI);
    for(let i=0;i<12;i++){
      const a=start+PI*(i+.5)/12;
      b.grid(g,'thermalSeal',3,1,(u,v)=>around(mix(6.436,8.976,u),rad(mix(6.436,8.976,u))-.042,a+.011*v));
    }
  }
  const stations=[8.986,9.69,9.745,10.01,10.19];
  const slots=[];
  for(let i=1;i<stations.length;i++){
    const a=stations[i-1],end=stations[i];
    if(a===8.986){
      // The tertiary ports are open at taxi speed. Each petal pivots
      // into the annulus on its upstream edge.
      for(let j=0;j<12;j++){
        const A=j/12,B=(j+1)/12,xn=k=>mix(A,B,k),v0=xn(.105),v1=xn(.895);
        b.sheet(g,'cowl',half,3,2,(u,v)=>point(mix(a,end,u),mix(A,v0,v)));
        b.sheet(g,'cowl',half,3,2,(u,v)=>point(mix(a,end,u),mix(v1,B,v)));
        const p=point(a,(A+B)/2),axis=vec(...point(a,B)).sub(vec(...point(a,A))).normalize();
        const mv=b.pivot(g,'Tertiary air door',p,leaf=>{
          const door=(u,v,d)=>point(mix(a+.004,end-.009,u),mix(v0,v1,v),d);
          b.sheet(leaf,'cowl',half,3,5,(u,v)=>door(u,v,0));
          b.grid(leaf,'blued',3,5,(u,v)=>door(u,v,-.009));
          b.grid(leaf,'interleaf',1,5,(u,v)=>door(1,v,-.009*u));
          if(!b.flight){
            for(const k of [0,1]){
              b.grid(leaf,'oxidized',3,1,(u,v)=>door(u,k,-.009*v));
              const t=k?.846:.154;
              b.grid(leaf,'interleaf',3,6,(u,v)=>door(.038+.913*u,t+.044*cos(v*PI),-.009-.012*sin(v*PI)));
              for(const x of [.153,.821]){
                const q=door(x,t,0);
                b.bolt(leaf,q,[0,q[1],q[2]],.005,'plateLip');
              }
            }
            b.rod(leaf,'mag',door(.019,.047,-.018),door(.019,.953,-.018),.017,.017,12);
          }
        });
        slots.push({mv,axis});
        if(b.flight)for(const k of [v0,v1])b.grid(g,'sooted',1,1,(u,v)=>point(mix(a,end,u),k,-v*.045));
        else for(const k of [v0,v1]){
          b.grid(g,'bleed',4,1,(u,v)=>point(mix(a,end,u),k,-v*.052));
          b.rod(g,'forged',point(a,k,-.018),point(end,k,-.021),.0095);
        }
      }
    }else b.sheet(g,'cowl',half,a>.8?4:3,n,(u,v)=>point(mix(a,end,u),v));
  }
  return slots;
}
function intake(b,root,halves,slider,s){
  const gates=[],cones=[],barrels=[];
  const p0=[[-1.504,.003],[-1.47,.015],[-1.379,.042],[-.524,.266],[.06,.421],[.328,.491],[.49,.523],[.616,.531],[.69,.528],[.737,.508],[.741,.426],[.71,.388]];
  if(b.flight){
  b.lathe(slider,'spike',p0,56);
  b.lathe(slider,'bleed',[[-1.525,0],[-1.52,.006],[-1.509,.008],[-1.427,.031]],36);
  b.rim(slider,'joint',.459,.524,.006,.013,88);
  b.lathe(slider,'bleed',[[.522,.53],[.67,.535],[.693,.529]],96);
  }
  const fixed=group(root,'Centrebody and actuator barrel');
  const core=[[.447,.327],[.631,.401],[1.505,.373],[1.72,.314],[2.199,.229],[2.574,.194],[3.075,.155],[faceX,.151]];
  if(b.flight)b.lathe(fixed,'duct',core,58);
  else translator(b,slider,fixed);
  for(const [k,g]of halves.entries()){
    const start=k?-PI/2:PI/2,end=start+PI;
    const n=b.flight?27:68;
    if(b.flight){
      b.grid(g,'duct',throat.length-1,n,(u,v,i)=>{
        const [x,r]=throat[i],a=mix(start,end,v);return around(x+lipShift(a,x),r,a);
      });
    }else{
      const cone=group(slider,'Spike shell'),barrel=group(fixed,'Barrel half');
      spikeSkin(b,cone,start);
      cones.push(cone);barrels.push(barrel);
      b.lathe(barrel,'duct',core,54,start,PI);
      b.lathe(barrel,'mag',core.map(([x,r])=>[x,r-.016]),54,start,PI);
      for(const [x,r]of [[1.476,.386],[1.564,.365],[2.22,.233],[3.134,.162],[3.726,.162]]){
        b.rim(barrel,'steel',x,r,.029,.029,45,start,PI);
      }
      for(let j=0;j<3;j++){
        const a=start+(j+.5)*PI/3;
        b.rod(barrel,'machined',around(1.41,.345,a),around(1.778,.301,a),.029);
        b.rod(barrel,'mag',around(1.71,.312,a),around(2.19,.244,a),.037);
        if(b.micro)b.line(barrel,'copper',[around(2.15,.263,a),around(2.28,.257,a),around(2.35,.21,a+.084)],.007);
      }
      gates.push(diffuser(b,g,s,start,n));
    }
    b.grid(g,'bleed',3,n,(u,v)=>{const a=mix(start,end,v);return around(lipShift(a,0)+.022*u,.759-u*.009+.002,a)});
    if(!b.flight){
      for(const i of [4,5,9,10,11,14]){
        const [x,r]=throat[i];
        b.rim(g,'steel',x,r+.047,.064,.022,n,start,PI);
        b.rim(g,'dark',x+.023,r+.027,.042,.013,n,start,PI);
        if(b.micro)circular(26,(a,j)=>{
          const arc=start+(j+.5)*PI/26;
          b.bolt(g,around(x,r+.032,arc),[-1,0,0],.0073);
        });
      }
      for(let j=0;j<4;j++){
        const a=start+.35+j*.796;
        b.lathe(g,'bronze',[[.875,.808],[1.117,.797],[1.305,.783]],13,a-.198,.396);
        b.lathe(g,'mag',[[1.86,.814],[1.975,.773],[2.34,.719]],13,a-.198,.396);
        for(let l=0;l<5;l++){
          const x=.912+.102*l;
          b.lathe(g,'mag',[[x,.808-l*.009],[x+.043,.843-l*.009]],10,a-.189,.378);
        }
        b.loom(g,'steel',[around(.783,.725,a),around(.914,.829,a),around(1.296,.841,a+.215),around(1.725,.857,a+.215),around(2.26,.793,a+.296),around(3.569,.79,a+.296),around(3.769,.618,a+.296)],.014,5);
      }
    }
    for(const a of [start+PI/4,start+3*PI/4]){
      const vane=(u,v,d)=>around(2.224+v*.368+u*.517,mix(.147,.667,v),a+d*.079*Math.max(0,sin(u*PI))**.646);
      for(const d of sides)b.grid(g,'forged',14,7,(u,v)=>vane(u,v,d));
      if(b.micro){
        for(const f of [.166,.79])b.wire(g,'steel',sample(11,t=>vane(f,t,1)),.0022,6);
        for(const d of sides)b.rod(g,'titanium',vane(.37,.9,d),vane(.68,.9,d),.012);
      }
    }
  }
  return (e,open,side)=>{
    for(let j=0;j<cones.length;j++){
      cones[j].visible=barrels[j].visible=!open||j!==side;
      gates[j](e);
    }
  };
}
// The side seals bear against the variable ejector. One edge stays on
// the wing cheek, the other follows the moving throat. Evaluating the
// same flap radius here prevents slivers of background on overflight.
function sideSeal(b,g,half,outer){
  const layers=[];
  const point=(u,v,k,open)=>{
    const a=.122*open;
    const x=10.18+Math.max(.978,cos(a))*u*1.248;
    const R=.923+(.018-.151*u)*cos(a)+1.26*u*sin(a);
    // Run into the airfoil and feather to the aft lip. Two sliding
    // leaves follow the changing diameter of the secondary nozzle.
    const f=step(.066,1,u);
    const z=guideZ(u,v,outer);
    const y=mix(Math.sqrt(Math.max(0,(R-.009)**2-z*z)),Math.sqrt(mix(.987-.008*f,R+.012,guideTaper(u))**2-z*z),k);
    return [x,half*y,z];
  };
  const part=(m,M,N,fn)=>{
    const geo=surface(M,N,(u,v)=>fn(u,v,0)),p=geo.attributes.position;
    p.setUsage(T.DynamicDrawUsage);
    const mesh=new T.Mesh(geo,b.m[m]);
    mesh.name='Sliding ejector seal';mesh.receiveShadow=mesh.castShadow=true;
    mesh.frustumCulled=false;g.add(mesh);
    const sc=surface(M,N,(u,v)=>fn(u,v,1)),lift=sc.attributes.position.array;
    const base=p.array.slice();
    layers.push({p,base,lift,geo});
  };
  for(const d of [0,1]){
    part('surround',12,4,(u,k,a)=>point(u,d,k,a));
    if(!b.flight)part('graphite',12,2,(u,k,a)=>{
      const p=point(u,d,.81+.047*k,a);
      p[2]+=(2*d-1)*.0016;return p;
    });
  }
  part('joint',2,6,(k,v,a)=>point(1,v,k,a));
  part('surround',12,6,(u,v,a)=>point(u,v,1,a));
  let last=-1;
  return state=>{
    if(Math.abs(state-last)<.00035)return;
    last=state;
    for(const {p,base,lift,geo}of layers){
      for(let j=0;j<base.length;j++)p.array[j]=mix(base[j],lift[j],state);
      p.needsUpdate=true;
      geo.computeVertexNormals();
    }
  };
}

// What shows inside the pipe of the game's close model, where no engine is built: the leaves of the primary nozzle and
// behind them the four rings that hold the reheat flame.
function hotSection(b,g){
  const n=24,h=PI/n,path=[[9.06,.594],[9.3,.577],[9.52,.539],[9.72,.494],[9.872,.462]];
  const leaf=(a,w,d,t=0)=>(u,v)=>{const [x,r]=path[Math.round(u*4)],k=(v*2-1)*w;return around(x-t,(r+d)*cos(w)/cos(k),a+k)};
  circular(n,(a,j)=>{
    b.grid(g,j%3?'sooted':'blued',4,2,leaf(a,h*.93,0));
    b.grid(g,'oxidized',4,2,leaf(a,h*.93,.017));
    b.grid(g,'interleaf',4,1,leaf(a+h,h*.24,.008));
    b.grid(g,'interleaf',1,2,(u,v)=>leaf(a,h*.93,.017*u)(1,v));
    b.rod(g,'iron',around(9.09,.627,a),around(9.84,.489,a),.0085,.0065,6);
  });
  b.rim(g,'oxidized',9.02,.652,.052,.05,56);b.rim(g,'iron',9.24,.625,.018,.03,56);b.rim(g,'iron',9.56,.571,.016,.024,56);
  for(let j=0;j<4;j++){
    const r=.222+j*.09,x=8.064+.041*j;
    b.lathe(g,'oxidized',[[x+.044,r-.017],[x,r],[x+.044,r+.018],[x+.045,r+.012],[x+.012,r],[x+.045,r-.011]],52);
    b.rim(g,'sooted',x-.073,r+.007,.014,.019,44);
  }
  circular(16,a=>b.rod(g,'iron',around(8.056,.226,a),around(8.222,.574,a),.01,.01,7));
}
export function* installation(b,root,index){
  const s=sides[index],unit=podGroup(root,s,index?'Right nacelle':'Left nacelle');
  const panels=sides.map(d=>group(unit,'Skin '+d)),ducts=sides.map(d=>group(unit,'Pressure recovery '+d));
  const ejectors=sides.map(d=>group(unit,'Secondary ejector '+d));
  const inlet=group(unit,'Variable inlet'),slider=group(rigidNose(inlet,s,'Spike guides'),'Translating spike');
  const doors=[],petals=[],seals=[];
  const setIntake=intake(b,inlet,ducts,slider,s);yield;
  for(const [k,d]of sides.entries()){
    doors.push(...sheath(b,panels[k],d));yield;
    // (the close model takes the ejector as the inspector has it)
    const [flight,lite]=[b.flight,b.lite];if(b.near){b.flight=false;b.lite=true}
    ejector(b,ejectors[k],d,petals);
    b.flight=flight;b.lite=lite;yield;
    seals.push(sideSeal(b,ejectors[k],d,d===s));
  }
  const covers=b.flight?[]:panels.map((panel,k)=>starterLid(b,panel,sides[k]));
  const frames=group(unit,'Engine bay frames');
  if(!b.flight)basket(b,frames);
  // A shadowed passage for the flight LOD. The inspection version continues
  // through to the actual first stage guide vanes and turbine vanes.
  const passage=group(unit,'Through duct'),compressor=group(passage,'First compressor row');
  {
    b.lathe(passage,'joint',[[faceX,.581],[5.89,.443],[6.23,.125],[7.11,.519],[9.88,.486]],49);
    b.lathe(passage,'hot',[[6.51,0],[7.164,.323],[7.581,.295],[8.05,.104],[8.19,.036],[8.23,.002]],47);
    // (the space round the nozzle is as black with soot as the skin's own lining)
    if(b.near){
      b.lathe(passage,'jet',[[6.57,.337],[7.1,.512],[8.997,.598]],47);
      b.lathe(passage,'sooted',[[8.72,.6],[8.72,.93]],47);hotSection(b,passage);
    }else{
      b.lathe(passage,'jet',[[6.57,.337],[7.1,.512],[8.997,.548],[9.54,.527],[9.861,.46]],47);
      b.lathe(passage,'sooted',[[9.861,.46],[9.982,.617],[9.982,.838]],47);
    }
    b.lathe(passage,'seal',[[6.57,.339],[6.57,.001]],46);
    for(let j=0;j<18;j++)b.rim(passage,'jet',8.423+j*.053,.583,.051,.019,32);
    b.lathe(compressor,'dark',[[3.96,0],[4.28,.35],[4.45,.552],[4.52,.59]],31);
    circular(27,a=>b.grid(compressor,'machined',3,3,(u,v)=>around(4.012+.139*u,mix(.173,.56,v),a+.245*(1-u)+.083*v)));
    if(!b.near)for(const x of [8.95,9.16,9.28])b.torus(passage,'burner',x,.418,.026,52);
    circular(20,a=>{
      b.grid(passage,'bleed',3,3,(u,v)=>around(3.81+.132*u,mix(.154,.58,v),a-.163*u));
    });
  }
  curveBay(b,unit,s);
  return {unit,inlet,passage,compressor,slider,panels,ducts,doors,petals,covers,frames,ejectors,update(p,v){
    const e=p.engines[index],cut=v.mode==='cutaway'&&!v.axis,bench=v.mode==='engine';
    const standalone=bench&&v.install,chosen=index===v.unit,hide=v.side===1?1:0;
    const reveal=cut&&(index===hide||v.bare),show=standalone&&chosen;
    unit.visible=bench?show:!v.bay;
    if(!unit.visible)return;
    compressor.rotation.x=e.angle;
    inlet.visible=true;slider.position.x=e.spike*.6604;
    setIntake(e,bench&&v.section===1,hide);
    frames.visible=!bench||v.section!==2;
    for(const k of [0,1]){
      const port=k===hide;
      if(covers[k])covers[k].visible=!openPad(v,index);
      panels[k].visible=bench?(!v.section||!port)&&v.section!==2:!reveal;
      ducts[k].visible=ejectors[k].visible=!((reveal||bench&&v.section)&&port);
    }
    const tertiary=(.47+.53*step(.16,.79,e.n))*(1-step(.57,1.26,p.air.mach));
    const open=step(1.19,2.34,p.air.mach);
    for(const {mv,axis} of doors)mv.quaternion.setFromAxisAngle(axis,-.196*tertiary);
    for(const {pivot,axis} of petals)pivot.quaternion.setFromAxisAngle(axis,.122*open);
    for(const seal of seals)seal(open);
  }};
}
