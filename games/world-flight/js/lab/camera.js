import * as T from 'three';
import {vec,group,object,PI,TAU,cos,sin} from './metal.js';
import {probe} from './probe.js';
const clip=(v,a,b)=>Math.max(a,Math.min(b,v));
const wrap=a=>Math.atan2(sin(a),cos(a));
const D=PI/180;

export function shadows(st,ad){
  const {scene,renderer}=st;
  const base=group(scene,'Contact shadows');
  // Soft area shadows from the canopy lights. Bake the penumbra once,
  // in separate footprint textures so the moving wing can rotate over
  // the fixed landing gear without regenerating a shadow map.
  function soft(x,y,size,polys,reach,opacity){
    const canvas=document.createElement('canvas');
    const n=canvas.width=canvas.height=st.software?128:st.lite?256:512;
    const ctx=canvas.getContext('2d',{willReadFrequently:true}),k=n/size;
    ctx.fillStyle='#fff';
    for(const [w,a] of [[.59,.408],[1.55,.58]]){
      ctx.filter='blur('+Math.max(.92,k*w*reach)+'px)';ctx.globalAlpha=a;
      for(const loop of polys){
        ctx.beginPath();for(const [u,v] of loop)ctx.lineTo((u-x)*k+n*.5,n*.5-(v-y)*k);
        ctx.closePath();ctx.fill();
      }
    }
    const m=new T.MeshBasicMaterial({color:0x152235,opacity,transparent:true,depthWrite:false,map:new T.CanvasTexture(canvas)});
    renderer.initTexture(m.map);
    const piece=object(base,new T.PlaneGeometry(size,size),m);
    piece.castShadow=piece.receiveShadow=false;piece.renderOrder=-5;
    piece.position.set(x+.142,y+.169,-.002);return piece;
  }
  const mirror=half=>[...half,...half.map(([x,y])=>[x,-y]).reverse()];
  const body=ad?[[.01,.009],[1.42,.21],[2.5,.342],[4,.36],[6.19,.337],[8.47,.249],[10.48,.116],[11.07,.018]]:
     [[0,.048],[.39,.18],[1.27,.317],[2.541,.346],[3.93,.231],[4.5,.087]];
  const profiles=[mirror(body)];
  if(ad)for(const s of [-1,1]){
    profiles.push([[5.78,s*.51],[7.57,s*.548],[7.57,s*.774],[5.78,s*.788]]);
    profiles.push([[9.937,0],[10.461,s*1.347],[11.118,s*1.34],[11.12,0]]);
  }
  soft(ad?5.562:2.48,0,ad?13.25:6.086,profiles,ad?.142:.263,.256);
  const shadowWing=soft(ad?6.16:2.985,0,ad?11.927:7.332,[mirror(ad?
    [[5.64,0],[5.83,4.78],[5.99,4.886],[6.299,4.76],[6.939,0]]:
    [[1.413,0],[1.407,.536],[4.348,2.565],[4.944,2.563],[4.123,.72],[4.01,0]])],ad?.231:.261,.192);
  const c=document.createElement('canvas');c.width=c.height=128;
  const ctx=c.getContext('2d'),g=ctx.createRadialGradient(64,64,0,64,64,64);
  g.addColorStop(0,'#fff');g.addColorStop(.23,'rgba(255,255,255,.76)');
  g.addColorStop(.55,'rgba(255,255,255,.245)');g.addColorStop(1,'rgba(255,255,255,0)');
  ctx.fillStyle=g;ctx.fillRect(0,0,128,128);
  const tex=new T.CanvasTexture(c),plane=new T.PlaneGeometry(1,1);
  renderer.initTexture(tex);
  function patch(x,y,w,d,alpha){
    const m=new T.MeshBasicMaterial({color:0x18212c,map:tex,transparent:true,opacity:alpha,depthWrite:false});
    const p=object(base,plane,m);p.renderOrder=-3;p.scale.set(w,d,1);p.position.set(x,y,-.0005);
    p.castShadow=p.receiveShadow=false;return p;
  }
  for(const [x,y] of (ad?[[1.83,0],[5.9,-.47],[5.9,.47]]:[[.47,0],[2.97,-1.005],[2.97,1.005]])){
    patch(x,y,.227,.119,.84);patch(x+.021,y+.028,.43,.274,.402);patch(x+.085,y+.094,.91,.518,.196);
  }
  const wing=patch(ad?6.16:3.11,0,ad?2.45:3.28,ad?11.2:6.28,.114);
  patch(ad?5.32:2.611,0,ad?13.1:6.301,ad?2.72:2.23,.232);
  function place(v,camera,sweep){
    base.visible=v.mode==='exterior'&&camera.position.z>.012;
    shadowWing.rotation.z=wing.rotation.z=ad?sweep*PI/3:0;
  }
  place.prime=()=>{
    if(!st.software||base.visible)return;
    // SwiftShader defers its native texture sampler until the first real
    // draw. Submit the three tiny meshes behind the loading screen, before
    // presenting the initial frame. No extra shader, light or render target.
    const hidden=scene.children.filter(o=>o.visible&&!o.isLight);
    base.visible=true;
    for(const o of hidden)o.visible=false;
    try{renderer.render(scene,st.cam)}finally{
      base.visible=false;for(const o of hidden)o.visible=true;
    }
  };
  return place;
}

// View poses refer to the model in native coordinates. Moving between nearby
// details damps the target and camera together. Crossing a wall into the seat
// uses a direct cut, avoiding frames shot from inside the coaming.
export function rig(st,ad,air,view){
  const {cam}=st;
  const now=vec(),destination=vec(),offset=vec(),pan=vec();
  let dist=1,yaw=0,pitch=0,fov=28,toD=1,toY=0,toP=0,toF=28,homeD=1;
  let scale=1,shift=0,toShift=0,focusSize=2,detached=false;
  let special='',preset=null,cockpit=false,active=false,lastMode='';
  // The view turns about the place the visitor came closer to: the subject of
  // the view until then, and again once they have backed away. The place that
  // was pressed has no say in it. The pivot keeps its spot in the picture.
  const pivot=vec(),hub=vec(),aim=vec(),tmp=vec(),find=probe(st.renderer,st.scene,cam,air.dress);
  let struck=false,lastZoom=-1,hubD=1,top=1,shade=1;const shaded=vec();
  const frame=(y,p)=>[vec(sin(y)*cos(p),-cos(y)*cos(p),sin(p)),vec(cos(y),sin(y),0),vec(-sin(y)*sin(p),cos(y)*sin(p),cos(p))];
  function swing(y,p){
    if(cockpit||destination.distanceToSquared(pivot)<1e-10)return;
    const from=frame(y,p),to=frame(toY,toP);
    tmp.copy(destination).sub(pivot);destination.copy(pivot);
    const part=from.map(a=>tmp.dot(a));
    to.forEach((a,i)=>destination.addScaledVector(a,part[i]));
  }
  function surface(x,y){
    // The nearest solid part at a point of the picture. With the covers off
    // or a cut through the aircraft, the skin that was taken away is skipped
    // (the finder's paint follows the skin's own rule for that).
    return find(x,y,...dim(),m=>{
      const k=m.material;
      return !(k.isShaderMaterial||k.transparent||k.colorWrite===false);
    });
  }
  function settle(){
    // A turn is about to start. If the pivot has been moved out of the
    // picture, whatever is in the middle of the picture takes over.
    if(cockpit)return;
    const p=tmp.copy(pivot).project(cam),[w,h]=dim();
    if(p.z<1&&Math.abs(p.x)<.85&&Math.abs(p.y)<.85)return;
    p.copy(now).project(cam);
    pivot.copy(surface((p.x+1)*.5*w,(1-p.y)*.5*h)||destination);
  }
  const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const dim=()=>[st.renderer.domElement.clientWidth,st.renderer.domElement.clientHeight];
  function cameraPose(at,dir,width,height,angle=27,locked=false,pad=.91){
    const [w,h]=dim(),aspect=w/h,small=w<670,short=h<=540;
    const high=short?(cockpit?9:38):cockpit?(small?52:61):(small?85:87);
    const low=short?(view.sub?130:94):(small?149:153)+(view.sub?49:0);
    const usable=Math.max(.35,1-(low+high)/h);
    const span=Math.max(width/Math.max(.2,aspect*pad),height/(usable*.97));
    const v=vec(...dir);
    toY=Math.atan2(v.x,-v.y);toP=Math.asin(clip(v.z/v.length(),-.999999,.999999));
    toD=locked?v.length():span/(2*Math.tan(angle*D/2));
    toF=locked?clip(2*Math.atan(span/(2*toD))/D,27,97):angle;
    toShift=clip((low-high)/h,0,.274);
    focusSize=Math.min(ad?9:5.5,Math.max(.13,Math.max(width,height)*.61));
    destination.copy(at.isVector3?at:vec(...at));homeD=toD;
  }
  function layout(){
    const {mode,unit,station}=view;
    cockpit=mode==='cockpit';detached=false;
    if(cockpit){
      const views=ad?{
        panel:[[2.78,0,.548],[.52,0,.163],.61,.344],
        left:[[2.918,-.221,.366],[.221,.147,.194],.356,.303],
        right:[[2.845,.241,.397],[.233,-.096,.113],.324,.243],
        pedals:[[2.194,0,.356],[.391,.001,.033],.477,.281],
        sill:[[2.824,-.32,.524],[.216,.268,.143],.436,.262],
        seat:[[2.811,0,.488],[.475,.001,.297],.712,.476]
      }:{
        panel:[[1.613,0,1.337],[.286,0,.335],.466,.381],
        left:[[1.837,-.247,1.348],[.069,.261,.193],.486,.304],
        right:[[1.833,.245,1.343],[.078,-.257,.227],.487,.284],
        pedals:[[1.074,0,1.119],[.394,.001,.079],.462,.285],
        compass:[[1.634,0,1.665],[.293,0,.016],.213,.171],
        seat:[[1.646,0,1.433],[.402,0,.28],.687,.556]
      };
      cameraPose(...views[station],30,true,.93);return;
    }
    if(preset){
      cameraPose(preset.at,preset.dir,preset.width,preset.height,preset.angle);return;
    }
    if(mode==='engine'){
      const {root,L,R}=air.parts.engines[unit],at=root.position.clone().add(vec(L*.501,0,0));
      if(special==='inlet'){
        at.x-=L*.283;cameraPose(at,[-1,-.058,.051],2.77*R,2.52*R,23);return;
      }
      if(special==='outlet'){
        at.x+=L*.3;cameraPose(at,[1,-.091,.04],2.68*R,2.45*R,22);return;
      }
      if(view.explode)cameraPose(at,[-.036,-.153,1],1.251*L,R*6.83,24);
      else if(view.section)cameraPose(at,[-.095,-1,.098],1.146*L,Math.max(R*2.95,L*.61),24);
      else cameraPose(at,[-.609,-1,.306],1.132*L,Math.max(R*3.15,L*.66),26);
      return;
    }
    if(mode==='cutaway'){
      if(view.bay==='gear'){
        const left=!view.gear,s=left?-1:1,f=+view.explode;
        if(view.gear===2){
          if(ad)cameraPose([1.806,-.115*f,.149],[.781,-1,.325],.431+.181*f,.383,24);
          else cameraPose([.445,-.149*f,.517],[.715,-1,.219],.852+.151*f,1.257,24);
        }else if(ad)cameraPose([5.86,s*(.401+.15*f),.146],[1,-s*(f?.247:.934),.364],.554+.204*f,.429,24);
        else cameraPose([2.97,s*(1.005+.244*f),.494],[1,-s*(f?.227:.863),.19],1.44,1.206,24);
        return;
      }
      if(view.bay==='pivot'){
        const open=view.explode;
        cameraPose([6.16,0,open?.784:.678],[-.285,-1,open?.46:.721],open?1.15:.936,open?1.012:.784,26);return;
      }
      if(view.bay==='induction'){
        cameraPose([3.054,0,1.172],[-.825,-1,.53],view.explode?3.894:3.372,view.explode?1.88:1.654,23);return;
      }
      if(view.trace==='ports'){
        if(ad)cameraPose([1.084,0,.419],[-.08,-1,.19],4.03,1.44,22);
        else cameraPose([.573,0,1.265],[-.13,-1,.144],2.61,1.24,23);
        return;
      }
      if(view.axis==='front'){
        const x=ad?-.73+11.88*view.depth:-.588+5.74*view.depth;
        cameraPose([x,0,ad?.637:1.237],[view.reverse?1:-1,-.317,.143],ad?4.81:4.57,ad?2.647:2.843);return;
      }
      if(view.axis==='top'){
        cameraPose(ad?[5.31,0,.687]:[2.56,0,1.14],[.011,-.061,view.reverse?-1:1],ad?11.974:5.838,ad?9.972:5.492);return;
      }
      const flip=view.axis==='side'&&view.reverse;
      if(ad)cameraPose([5.244,0,.739],[-.221,flip?1:-1,view.bare?.445:.0855],12.72,view.bare?5.052:2.75,23);
      else cameraPose([2.779,-.112,1.208],[-.281,flip?1:-1,view.bare?.437:.194],6.911,2.813,24);
      return;
    }
    if(ad)cameraPose([4.995,.019,.686],[-.671,-1,.475],11.593,5.117,24);
    else cameraPose([2.725,-.329,1.158],[-.789,-1,.456],6.79,3.037,24);
  }
  function place(){
    cam.position.set(sin(yaw)*cos(pitch),-cos(yaw)*cos(pitch),sin(pitch)).multiplyScalar(dist).add(now);
    cam.lookAt(now);cam.near=clip(dist*(cockpit?.008:.021),.00096,.35);cam.far=Math.max(18,dist+18);
    cam.fov=fov;cam.updateProjectionMatrix();cam.projectionMatrix.elements[9]=-shift;
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    cam.updateMatrixWorld(true);
    const light=st.local;
    light.position.copy(cam.position);
    const lit=cockpit&&view.lamp;
    light.intensity=cockpit?(lit?.241:.025):view.mode==='engine'?.033*dist**2:dist<2.05?.021*dist**2:0;
    light.distance=dist*2.53;
  }
  function focus(r=1){
    shade=r;shaded.copy(destination);
    st.focus(destination,Math.max(.075,focusSize*r));
  }
  function home(direct=false,which='',obj=null){
    special=which;preset=obj;
    layout();scale=1;
    pivot.copy(destination);hub.copy(destination);hubD=top=homeD;lastZoom=-1;
    // Backing away from a part ends at the whole aircraft.
    // On an upright phone the whole of it needs more room.
    const [w,h]=dim(),whole=Math.max(ad?20:14,(ad?11.6:6.8)/Math.max(.2,w/h*.91)/(2*Math.tan(12*D)));
    if(view.mode!=='engine'&&homeD<.95*whole){hub.set(ad?4.995:2.725,0,ad?.686:1.158);hubD=whole}
    if(view.mode==='engine'){
      const {root,L}=air.parts.engines[view.unit];
      if(homeD<2.6*L){hub.copy(root.position);hub.x+=L*.501;hubD=2.6*L}
    }
    if(direct||reduce||lastMode!==view.mode){
      now.copy(destination);yaw=toY;pitch=toP;dist=toD;fov=toF;shift=toShift;place();
    }else toY=yaw+wrap(toY-yaw);
    focus();lastMode=view.mode;active=true;
  }
  function zoom(factor,x,y){
    const base=scale,was=toD;
    scale=clip(base*factor,cockpit?.337:.065/homeD,cockpit?1.25:Math.max(3.9,1.3*hubD/homeD));
    if(cockpit){toF=clip(toF*scale/base,13,100)}
    else{
      toD=homeD*scale;
      const k=toD/was;
      if(k<1){
        // One look at the surface serves a whole run of the wheel or a whole
        // pinch, so that repeated events cannot jump from part to part.
        const t=performance.now();
        if(t-lastZoom>220||lastZoom<0){
          const p=x!=null&&surface(x,y)||ahead();struck=!!p;aim.copy(p||pivot);
        }
        lastZoom=t;
        const [axis]=frame(toY,toP),before=(was+tmp.copy(destination).sub(aim).dot(axis))/was;
        destination.lerp(aim,1-k);
        if(struck){
          pivot.lerp(aim,1-k**3);
          // Bring the focal distance to the skin as the view closes in. The
          // camera stays where it is; only the point it is said to look at
          // slides along the line of sight.
          const depth=before*toD,d=depth/(1-(1-before)*k);
          if(depth>.02&&d>.065){destination.addScaledVector(axis,toD-d);toD=d;scale=d/homeD}
        }
        top=Math.min(top,toD*1.15);
      }else if(toD>top){
        // Further back than since the last approach: hand over to the whole.
        const from=Math.max(was,top);
        if(from<hubD){
          const u=clip((toD-from)/(hubD-from),0,1);
          destination.lerp(hub,u);pivot.lerp(hub,u);
        }
        top=toD;if(toD>=hubD)pivot.copy(hub);
      }
    }
    if(scale<.61||base<.61)focus(Math.max(.059,scale*1.291));
    active=true;detached=true;
  }
  function rotate(dx,dy,isPan=false){
    const [w,h]=dim();
    if(isPan){
      const k=2*dist*Math.tan(fov*D/2)/h;
      const right=pan.setFromMatrixColumn(cam.matrix,0);
      destination.addScaledVector(right,-dx*k);
      const up=pan.setFromMatrixColumn(cam.matrix,1);
      destination.addScaledVector(up,dy*k);
      detached=true;
    }else{
      const r=4.68/Math.max(380,Math.min(w,h));
      const y=toY,p=toP;
      toY-=dx*r;toP=clip(toP+dy*r,-1.565,1.565);swing(y,p);
    }
    active=true;
  }
  function step(h){
    if(view.spin&&!cockpit){const y=toY;toY+=h*.167;swing(y,toP);active=true}
    if(!active){if(cockpit)st.local.intensity=view.lamp?.241:.025;return false}
    const k=reduce?1:1-Math.exp(-Math.max(.001,h)*(view.drag?56:13));
    now.lerp(destination,k);dist+=(toD-dist)*k;fov+=(toF-fov)*k;
    // a turn about a place off the middle carries the view out of its shadows
    if(shaded.distanceTo(destination)>.25*Math.max(.075,focusSize*shade))focus(shade);
    yaw+=(toY-yaw)*k;pitch+=(toP-pitch)*k;shift+=(toShift-shift)*k;
    const remain=Math.abs(dist-toD)/dist+Math.abs(toF-fov)*.014+Math.abs(toY-yaw)+Math.abs(toP-pitch)+now.distanceTo(destination)/dist+Math.abs(shift-toShift);
    if(remain<.00003&&!view.spin)active=false;
    place();return true;
  }
  function resize(){if(!detached)home(true,special,preset);else place()}
  function ahead(){
    // Nothing under the pointer, or no pointer: towards the pivot, and to
    // the skin in front of it, so that the view cannot end up inside.
    settle();
    const p=tmp.copy(pivot).project(cam),[w,h]=dim();
    return p.z<1?surface((p.x+1)*.5*w,(1-p.y)*.5*h):null;
  }
  const prime=()=>surface();
  return {home,rotate,zoom,settle,prime,resize,step,focus,centre:now,pivot,get distance(){return dist},get moving(){return active},
    get close(){return scale<.76||special==='component'||special==='tail'||special==='pivot'},get special(){return special}};
}
