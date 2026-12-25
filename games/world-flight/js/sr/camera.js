import {T,vec,clamp,D,PI,cos,sin,unitY} from './shape.js';
import {wingCell,inspectionPoint} from './wet.js';
import {bays} from './fuel.js';
import {closeView} from './pose.js';
import {surfacePose} from './surface.js';
import {el} from '../lab/instrumentation.js';
import {probe} from '../lab/probe.js';

// Exterior and cutaway poses describe a subject in metres. For a crew
// station use the physical eyepoint and change the lens instead of pushing
// a virtual camera through a switch panel.
export function subject(v,p,aspect){
  const s=v.side,u=v.unit?1:-1,vertical=aspect<.91;
  const study=closeView(v)||surfacePose(v,aspect,p);
  if(study)return study;
  if(v.mode==='cockpit'){
    const aft=v.rear,eye=aft?[7.334,0,.982]:[6.14,0,.978];
    if(v.station==='left'||v.station==='right'){
      const d=v.station==='left'?-1:1;
      const x=aft?7.221:5.934;
      if(vertical)return [[x+.014,d*.341,.276],[.05,-d*.008,aft?.465:.549],aft?.405:.532,aft?85:99,true];
      return [[x,d*.342,.276],[.119,-d*.121,aft?.441:.521],aft?.88:1.19,aft?84:95,true];
    }
    if(v.station==='stick')return [[5.805,0,.481],[.292,-.114,.239],.478,69,true];
    if(v.station==='pedals')return [[5.254,0,.007],[.426,.059,.11],.531,65,true];
    if(v.station==='seat'){
      const pt=aft?[6.86,0,.803]:[5.478,0,.785];
      return [pt,eye.map((k,j)=>k-pt[j]),1.12,76,true];
    }
    if(aft)return [[6.846,0,.675],[.498,0,.232],.953,76,true];
    return [[5.509,0,.569],[.689,0,.399],1.166,66,true];
  }
  if(v.mode==='engine'){
    if(v.oiling)return [[1.962,.053,-.154],vertical?[1.082,1,-.753]:[.27,1,-.309],vertical?3.411:4.26,25,false,1.683];
    if(v.install)return [[23.44,unitY*u,.226],[-.246,s,.237],14.57,25,false,4.32];
    if(v.explode)return [[3.13,0,0],[.047,.345*s,1],7.67,26,false,5.765];
    if(v.section===2)return [[1.71,0,0],[-.348,s,.31],4.364,28,false,1.65];
    if(v.section===1)return [[3.017,0,0],[-.067,s,.121],6.974,24,false,2.58];
    return [[2.736,0,.021],vertical?[-1.47,s,.91]:[-.731,s,.324],vertical?5.77:6.95,26,false,vertical?5.218:3.62];
  }
  if(v.bay==='sensors'){
    if(v.sensor===2)return [[10.242,0,-.117],[-.77,s,-.748],2.722,31,false,2.27];
    if(v.sensor===1)return [[9.221,0,.644],[-.683,s,.649],1.364,31,false,.974];
    return [[3.17,0,.033],[-.419,s,.322],3.291,29,false,1.79];
  }
  if(v.bay==='gear'){
    const g=v.gear===2?1:-1;
    if(!v.gear)return [[v.explode?10.194:9.57,0,-.815],[-.426,s,-.18],3.92,27,false,3.312];
    return [[22.637,g*(v.explode?2.45:1.862),-.756],[.861,g,-.19],3.876,28,false,3.369];
  }
  if(v.route&&v.axis){
    const x=({fuel:16.7,power:7.4,air:12.51,hydraulic:25.17,linkage:27.8,structure:16.41})[v.route];
    const dir=v.axis==='front'?[v.reverse?1:-1,s*.547,.267]:v.axis==='top'?[-.317,s*.27,v.reverse?-1:1]:[-.221,v.reverse?-s:s,.236];
    return [[x,0,.153],dir,v.axis==='front'?7.118:(v.route==='fuel'?20.48:10.47),27,false,4.16];
  }
  if(v.route){
    if(v.route==='power')return [[7.48,0,.246],[-.393,s,.393],8.121,28,false,3.672];
    const i=wingCell(v);
    if(i>=0)return [inspectionPoint(i,bays[i],s),[-.231,s*.367,1],vertical?.41:.591,27,false,.405];
    if(v.route==='fuel'&&v.fuelZone==='outlet')return [[30.286,0,.205],[.466,s,-.438],5.517,26,false,2.13];
    if(v.route==='fuel'&&v.fuelZone==='valve')return [[28.156,1.044*s,.091],[.299,s,-.197],.563,25,false,.279];
    if(v.route==='fuel')return [[19.661,0,.161],[.111,s,.409],22.074,26,false,6.865];
    if(v.route==='linkage')return vertical?[[20.44,0,.302],[-1,s*.33,1.262],19.608,25,false,27.815]:[[19.75,0,.262],[-.611,s,.969],29.161,25,false,16.513];
    if(v.route==='hydraulic')return [[24.919,1.754*s,.23],[.146,s,.821],8.887,26,false,4.856];
    if(v.route==='air')return [[10.346,s*.121,.246],[-.218,s,.421],12.811,26,false,3.71];
  }
  if(v.axis==='front')return [[16.77,0,.211],[v.reverse?.79:-.79,s,.476],35.81,24,false,14.936];
  if(v.axis==='top')return [[17,0,.211],[-.313,s,v.reverse?-1.29:1.29],36.121,24,false,16.226];
  if(p.sw.chute&&v.mode==='exterior')return [[25,0,1.36],[.53,s,.536],49.912,26,false,15.792];
  if(vertical)return [[19,0,.31],[-1,.43*s,.982],24.54,24,false,26.7];
  if(v.mode==='cutaway')return [[16.41,0,.226],[-.384,s,.51],36.507,25,false,13.123];
  return [[16.322,0,.3],[-.894,s,.466],34.216,25,false,13.211];
}

export function cameraRig(st,v,p,inst){
  const {cam,renderer}=st,box=renderer.domElement;
  const eye=vec(),target=vec(),at=vec(),ray=new T.Raycaster(),dir=vec(),normal=vec(),tmp=vec();
  const params={yaw:0,pitch:0,d:1,fov:26},goal={...params};
  const reduce=matchMedia('(prefers-reduced-motion:reduce)').matches;
  // The view turns about the place the visitor came closer to: the subject of
  // the view until then, and again once they have backed away. The place that
  // was pressed has no say in it. The pivot keeps its spot in the picture.
  const pivot=vec(),hub=vec(),aim=vec(),find=probe(renderer,st.scene,cam);let hubD=1,top=1,struck=false;
  let close=false,special=null,baseW=1,shift=0,fixed=false,hold=false,dirty=true,freeH=.76,off=0;
  const shortest=(a,b)=>Math.atan2(sin(b-a),cos(b-a));
  function margins(){
    if(v.photo){shift=off=0;freeH=1;dirty=true;return}
    const h=box.clientHeight||innerHeight,w=box.clientWidth||innerWidth;
    const top=el('bottom').getBoundingClientRect().top-box.getBoundingClientRect().top;
    const bottom=clamp(h-top,0,h*.53);
    el('room').style.setProperty('--focus-bar',(bottom+11)+'px');
    const head=v.mode==='cockpit'?v.hint?80:0:w<660?Math.min(h*.228,v.mode==='engine'?172:112):Math.min(h*.125,94);
    // On a narrow display the lens bar sits above the two rows of
    // surface controls. Keep the small part within the unobstructed area.
    const narrow=v.sub==='finish'&&w<661&&h>540;
    const foot=narrow?Math.max(bottom,h-el('lens').getBoundingClientRect().top+box.getBoundingClientRect().top+3):bottom;
    const topPad=narrow?(v.mode==='engine'?99:Math.min(77,head)):head;
    shift=clamp((foot-topPad)/h,-.08,narrow?.486:.33);
    freeH=clamp(1-(foot+topPad)/h,narrow?.287:.315,.94);
    off=(!el('detail').hidden&&w>850)?.143:0;
    dirty=true;
  }
  function home(instant=false,pose=null){
    margins();close=!!pose||v.sub==='finish'||wingCell(v)>=0;special=pose;
    const aspect=cam.aspect;
    const [anchor,arm,width,angle,locked=false,height=width*.673]=pose||subject(v,p,aspect);
    fixed=locked;
    target.fromArray(anchor);
    dir.fromArray(arm);
    eye.copy(target).add(dir);
    let distance=dir.length(),fov=angle;
    if(fixed){
      const plane=2*distance*Math.tan(angle*D*.5);
      fov=clamp(2*Math.atan(Math.max(width/aspect,plane*.86/freeH)/(2*distance))/D,angle,107);
      if(v.station==='left'||v.station==='right')fov=clamp(2*Math.atan(Math.max(width*.683/aspect,plane*.955/freeH)/(2*distance))/D,angle,113);
    }else{
      const field=Math.max(width/aspect/(1-off*.728),height/freeH);
      distance=field/(2*Math.tan(angle*D*.5));
    }
    Object.assign(goal,{yaw:Math.atan2(dir.y,dir.x),pitch:Math.atan2(dir.z,Math.hypot(dir.x,dir.y)),d:distance,fov});
    baseW=2*distance*Math.tan(fov*D*.5)*aspect;
    pivot.copy(target);hub.copy(target);hubD=top=distance;lastZoom=-1;
    // Backing away from a part ends at the whole aircraft or engine.
    // On an upright phone the whole of it needs more room.
    const whole=v.mode==='engine'&&!v.install?[2.736,0,0,Math.max(7,12.2/aspect)]:[16.322,0,.3,Math.max(36,55/aspect)];
    if(distance<.95*whole[3]){hub.fromArray(whole);hubD=whole[3]}
    hold=false;
    if(instant||reduce){Object.assign(params,goal);at.copy(target)}
    dirty=true;
  }
  function refit(){
    if(!hold)home(true,special);
    else margins();
  }
  const frame=(yaw,pitch)=>[vec(cos(yaw)*cos(pitch),sin(yaw)*cos(pitch),sin(pitch)),
    vec(-sin(yaw),cos(yaw),0),vec(-cos(yaw)*sin(pitch),-sin(yaw)*sin(pitch),cos(pitch))];
  function swing(yaw,pitch){
    if(target.distanceToSquared(pivot)<1e-10)return;
    const from=frame(yaw,pitch),to=frame(goal.yaw,goal.pitch);
    tmp.copy(target).sub(pivot);target.copy(pivot);
    const part=from.map(a=>tmp.dot(a));
    to.forEach((a,i)=>target.addScaledVector(a,part[i]));
  }
  function settle(){
    // A turn is about to start. If the pivot has been moved out of the
    // picture, whatever is in the middle of the picture takes over.
    if(fixed)return;
    const p=tmp.copy(pivot).project(cam);
    if(p.z<1&&Math.abs(p.x)<.85&&Math.abs(p.y)<.85)return;
    p.copy(at).project(cam);
    pivot.copy(surface((p.x+1)*.5*box.clientWidth,(1-p.y)*.5*box.clientHeight)||target);
  }
  function ahead(){
    // Nothing under the pointer, or no pointer: towards the pivot, and to
    // the skin in front of it, so that the view cannot end up inside.
    settle();
    const p=tmp.copy(pivot).project(cam);
    return p.z<1?surface((p.x+1)*.5*box.clientWidth,(1-p.y)*.5*box.clientHeight):null;
  }
  function turn(dx,dy){
    const was=[goal.yaw,goal.pitch];
    if(fixed&&!hold)eye.copy(cam.position);
    const k=(fixed?-1:1)*(fixed?goal.fov*D:.94*PI)/Math.max(340,Math.min(box.clientWidth,box.clientHeight));
    goal.yaw-=k*dx;goal.pitch=clamp(goal.pitch+k*dy,-1.566,1.566);
    if(v.lookAft){
      const heading=clamp(shortest(PI,goal.yaw),-.931,.931);
      goal.yaw=PI+heading;
      goal.pitch=clamp(goal.pitch,-.148,.287);
    }
    if(!fixed)swing(...was);
    hold=true;dirty=true;
  }
  function pan(dx,dy){
    if(fixed)return turn(dx,dy);
    const k=goal.d*2*Math.tan(goal.fov*D*.5)/box.clientHeight;
    target.addScaledVector(tmp.setFromMatrixColumn(cam.matrixWorld,0),-k*dx)
      .addScaledVector(tmp.setFromMatrixColumn(cam.matrixWorld,1),k*dy);
    hold=true;dirty=true;
  }
  function look(x,y){ray.setFromCamera({x:x/box.clientWidth*2-1,y:1-y/box.clientHeight*2},cam)}
  function surface(x,y,throughGlass=false){
    return find(x,y,box.clientWidth,box.clientHeight,({material:k})=>
      !(k.isShaderMaterial||k.opacity<.21||throughGlass&&k===inst.m.glazing),inst.root);
  }
  function cast(x,y,pick=false,throughGlass=false){
    const hit=pick&&surface(x,y,throughGlass);
    if(hit)return hit;
    look(x,y);cam.getWorldDirection(normal);
    return ray.ray.at(params.d/normal.dot(ray.ray.direction),tmp).clone();
  }
  let lastZoom=-1;
  function zoom(factor,x,y){
    if(fixed)goal.fov=clamp(goal.fov*factor,10,118);
    else{
      let next=clamp(goal.d*factor,.063,v.mode==='engine'&&!v.install?35:156);
      const was=goal.d,scale=next/was;
      if(scale<1){
        // One look at the skin serves a whole run of the wheel or a whole
        // pinch, so that repeated events cannot jump from part to part.
        const t=performance.now();
        if(t-lastZoom>220||lastZoom<0){
          const p=x!=null&&surface(x,y)||ahead();struck=!!p;aim.copy(p||pivot);
        }
        lastZoom=t;
        const [axis]=frame(goal.yaw,goal.pitch);
        const before=(was+tmp.copy(target).sub(aim).dot(axis))/was;
        target.lerp(aim,1-scale);
        if(struck){
          pivot.lerp(aim,1-scale**3);
          // Bring the focal distance to the skin as the view closes in. The
          // camera stays where it is; only the point it is said to look at
          // slides along the line of sight.
          const depth=before*was*scale,d=depth/(1-(1-before)*scale);
          if(depth>.02&&d>.063){target.addScaledVector(axis,next-d);next=d}
        }
        top=Math.min(top,next*1.15);
      }else if(next>top){
        // Further back than since the last approach: hand over to the whole.
        const base=Math.max(was,top);
        if(base<hubD){
          const k=clamp((next-base)/(hubD-base),0,1);
          target.lerp(hub,k);pivot.lerp(hub,k);
        }
        top=next;if(next>=hubD)pivot.copy(hub);
      }
      goal.d=next;
    }
    hold=true;dirty=true;
  }
  function focus(x,y){
    if(fixed)return;
    target.copy(cast(x,y,true));pivot.copy(target);goal.d=clamp(goal.d*.338,.13,29);hold=true;dirty=true;
  }
  function update(dt,force=false){
    if(v.spin&&!fixed){const was=goal.yaw;goal.yaw+=dt*.241;swing(was,goal.pitch);dirty=true;hold=true}
    const k=force||reduce?1:1-Math.exp(-dt*(v.drag?35:14));
    let changing=dirty;dirty=false;
    for(const key of Object.keys(params)){
      let gap=key==='yaw'?shortest(params.yaw,goal.yaw):goal[key]-params[key];
      if(Math.abs(gap)<.000012)params[key]=goal[key];
      else{params[key]+=gap*k;changing=true}
    }
    if(at.distanceToSquared(target)>1e-10){at.lerp(target,k);changing=true}else at.copy(target);
    if(!changing&&!force)return false;
    if(v.lookAft)v.lookAngle=shortest(PI,params.yaw);
    const {yaw,pitch,d,fov}=params;
    dir.set(cos(yaw)*cos(pitch),sin(yaw)*cos(pitch),sin(pitch));
    if(fixed&&hold){
      // Turn about the pilot's eye without moving the eye through the canopy.
      cam.position.copy(eye);cam.lookAt(tmp.copy(eye).addScaledVector(dir,-d));
    }else{
      cam.position.copy(at).addScaledVector(dir,d);
      cam.lookAt(at);
    }
    cam.fov=fov;
    const width=2*d*Math.tan(fov*D*.5)*cam.aspect;
    cam.near=fixed?.006:clamp(d*.011,.0012,.291);cam.far=d+(fixed?39:58);
    cam.updateProjectionMatrix();
    cam.projectionMatrix.elements[9]=-shift;cam.projectionMatrix.elements[8]=-off;
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();cam.updateMatrixWorld();
    const lamp=st.local;
    lamp.position.copy(cam.position);
    lamp.intensity=fixed?Math.min(.471,d*d*.52):Math.min(1.14,1.38*d*d);
    lamp.distance=d*2.16;
    el('heading').classList.toggle('close',close||width<baseW*.603&&!v.bay);
    return true;
  }
  function shadow(){
    const w=2*params.d*Math.tan(params.fov*D*.5)*cam.aspect;
    st.focus(at,clamp(w*.714,.14,43));
  }
  const prime=()=>surface();
  return {home,update,cast,shadow,refit,turn,settle,prime,zoom,pan,focus,margins,params,goal,target,at,pivot,
    get custom(){return hold||close},get base(){return baseW}};
}
