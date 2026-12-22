// User-triggered stills. Integrate rays over a circular pupil using the
// same WebGL materials, shadows, cockpit glass, cut planes and heat pass.
// Nothing is allocated on the GPU until the shutter is pressed.
import {T,vec,clamp,PI} from './shape.js';

function background(c,w,h,key){
  const sun=key==='sun',rim=key==='edge';
  const linear=c.createLinearGradient(0,0,rim?w*.236:0,h);
  const colors=sun?[[0,'#9099a5'],[.53,'#ebdad0'],[1,'#b49a83']]:
    rim?[[0,'#8193a3'],[.65,'#a4b4c0'],[1,'#566778']]:
    [[0,'#b7c6d2'],[.47,'#dbe3e9'],[.75,'#e8edf1'],[1,'#c3cfd9']];
  for(const [t,color]of colors)linear.addColorStop(t,color);
  c.fillStyle=linear;c.fillRect(0,0,w,h);
  c.save();c.scale(w,h);
  const glow=c.createRadialGradient(sun?.39:.46,.56,0,.5,.55,.771);
  glow.addColorStop(0,sun?'#fff7eccc':rim?'#dce9ef':'#fbfcfdeb');glow.addColorStop(1,'#f5f8fa00');
  c.fillStyle=glow;c.fillRect(0,0,1,1);c.restore();
}

function accumulation(r,w,h,n){
  const copy=new T.FramebufferTexture(w,h);
  const sum=new T.WebGLRenderTarget(w,h,{type:T.HalfFloatType,depthBuffer:false,
    minFilter:T.NearestFilter,magFilter:T.NearestFilter});
  const camera=new T.OrthographicCamera(-1,1,1,-1,.01,2);camera.position.z=1;
  const scene=new T.Scene();
  const shared={depthWrite:false,depthTest:false,toneMapped:false,
    vertexShader:'varying vec2 uv0; void main(){uv0=uv;gl_Position=vec4(position.xy,0.,1.);}'};
  const add=new T.ShaderMaterial({...shared,uniforms:{radiance:{value:copy},weight:{value:1/n}},
    transparent:true,blending:T.CustomBlending,blendEquation:T.AddEquation,blendSrc:T.OneFactor,blendDst:T.OneFactor,
    fragmentShader:`varying vec2 uv0; uniform sampler2D radiance; uniform float weight;
      void main(){
        vec4 c=texture2D(radiance,uv0);
        vec3 rgba=clamp(c.rgb/max(.001,c.a),.0,1.);
        gl_FragColor=vec4(pow(rgba,vec3(2.2))*c.a,c.a)*weight;
      }`});
  const resolve=new T.ShaderMaterial({...shared,uniforms:{plate:{value:sum.texture}},
    fragmentShader:`varying vec2 uv0; uniform sampler2D plate;
      void main(){
        vec4 c=texture2D(plate,uv0);
        vec3 rgb=pow(max(vec3(0.),c.rgb/max(.001,c.a)),vec3(.45454545));
        gl_FragColor=vec4(rgb*c.a,c.a);
      }`});
  const screen=new T.Mesh(new T.PlaneGeometry(2,2),add);
  screen.frustumCulled=false;scene.add(screen);
  return {
    expose(first){
      r.copyFramebufferToTexture(copy);
      const clean=r.autoClear;
      r.setRenderTarget(sum);
      r.autoClear=first;screen.material=add;
      try{r.render(scene,camera)}finally{r.autoClear=clean;r.setRenderTarget(null)}
    },
    read(){
      screen.material=resolve;r.setRenderTarget(null);r.render(scene,camera);
    },
    dispose(){sum.dispose();copy.dispose();screen.geometry.dispose();add.dispose();resolve.dispose()}
  };
}

// The focal length is derived from the vertical angle and a 36 mm sensor
// width. Subtract the pupil displacement in the projection as well as
// moving the eye, so all rays pass through the same world-space plane.
export function filmGate(cam,basis,focus,dx,dy,scaleX,scaleY,cx,cy){
  cam.position.copy(basis.position)
    .addScaledVector(basis.side,dx).addScaledVector(basis.up,dy);
  const proj=cam.projectionMatrix.copy(basis.projection).elements;
  proj[8]=(proj[8]-proj[0]*dx/focus+cx)*scaleX;
  proj[9]=(proj[9]-proj[5]*dy/focus+cy)*scaleY;
  proj[0]*=scaleX;proj[5]*=scaleY;
  cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
  cam.updateMatrixWorld(true);
}
const axis=(c,i)=>vec().setFromMatrixColumn(c.matrixWorld,i).normalize();
const paint=()=>new Promise(resolve=>requestAnimationFrame(resolve));
export async function exposePhoto(st,view,focus,fStop,longEdge,rate,progress,cancel){
  const {cam,renderer:r}=st,cv=r.domElement;
  const basis={position:cam.position.clone(),projection:cam.projectionMatrix.clone(),side:axis(cam,0),up:axis(cam,1)};
  const a=cam.aspect,software=st.software;
  const canAdd=!software&&r.extensions.has('EXT_color_buffer_float');
  const size=software?Math.max(cv.width,cv.height):longEdge;
  const w=software?cv.width:Math.round(size*Math.min(1,a)),h=software?cv.height:Math.round(size*Math.min(1,1/a));
  const dst=document.createElement('canvas');dst.width=w;dst.height=h;
  const c=dst.getContext('2d',{alpha:false});
  background(c,w,h,view.sub==='finish'?view.lamp:'');
  const focal=.018*basis.projection.elements[0]*Math.min(1,a);
  const lens=focal*focus/(focus+focal);
  const radius=fStop?Math.min(.014*focus,lens/(2*fStop)):0;
  const samples=!canAdd?1:!radius?(st.lite?1:4):st.lite?12:fStop===8?20:36;
  // Limit the working set, including MSAA. Large prints are assembled
  // from overlapping crops. Guard pixels keep contact shadows seamless.
  const rows=!software&&size>2640?2:1,bleed=rows===2?92:0;
  let history=null;
  try{
    if(!software)st.resize(rate*Math.max((Math.ceil(w/rows)+2*bleed+1)/cv.width,(Math.ceil(h/rows)+2*bleed+1)/cv.height));
    const W=cv.width,H=cv.height;
    if(W<Math.ceil(w/rows)||H<Math.ceil(h/rows))throw Error('Drawing buffer is too small');
    if(samples>1)history=accumulation(r,W,H,samples);
    const total=rows*rows*samples;
    let k=0;
    for(let j=0;j<rows;j++)for(let i=0;i<rows;i++){
      const x0=Math.round(w*i/rows),x1=Math.round(w*(i+1)/rows),y0=Math.round(h*j/rows),y1=Math.round(h*(j+1)/rows);
      const x=x0-Math.floor((W-x1+x0)/2),y=y0-Math.floor((H-y1+y0)/2);
      for(let l=0;l<samples;l++){
        if(cancel())return null;
        const angle=l*2.399963229728653,rad=radius*Math.sqrt((l+.5)/samples);
        const dx=rad*Math.cos(angle),dy=rad*Math.sin(angle);
        const jx=samples===1?0:(l+.5)/samples-.5,jy=samples===1?0:((l*13)%samples+.5)/samples-.5;
        filmGate(cam,basis,focus,dx,dy,w/W,h/H,(2*(x+jx)+W)/w-1,1-(2*(y+jy)+H)/h);
        st.draw(false);
        history?.expose(l===0);
        if(l===samples-1){
          history?.read();
          c.drawImage(cv,x0-x,y0-y,x1-x0,y1-y0,x0,y0,x1-x0,y1-y0);
        }
        k++;progress(k,total);
        if(k%2===0&&k<total)await paint();
      }
    }
    return dst;
  }finally{
    history?.dispose();
    if(!software)st.resize(rate);
    filmGate(cam,basis,focus,0,0,1,1,0,0);
  }
}

// Compose in the live inspector. Only the individual exposure holds
// the simulation clock. Returning to the viewer preserves the pose.
export function stillCamera({st,v,rig,act,redraw,prepare,ratio}){
  const el=id=>document.getElementById(id);
  const room=el('room'),controls=el('photo'),frame=el('negative'),cv=st.renderer.domElement;
  const meter=el('cameraMeter'),dot=el('focusSpot'),save=el('savePrint'),size=el('cameraSize');
  const available=!st.software&&st.renderer.extensions.has('EXT_color_buffer_float');
  const lenses={focusWide:2.8,focusEight:8,focusSharp:0};
  let fStop=available?2.8:0,large=false,subject=null,timeout,url='',cancelled=false,busy=false,discarded=false;
  const reset=()=>{
    if(url)URL.revokeObjectURL(url);
    url='';save.removeAttribute('href');frame.width=frame.height=1;
    frame.hidden=true;el('proof').hidden=el('processing').hidden=true;el('iris').hidden=false;
    delete controls.dataset.working;
  };
  size.hidden=st.lite||st.software||st.renderer.capabilities.maxTextureSize<4096;
  function indicate(){
    clearTimeout(timeout);dot.hidden=true;
    for(const b of controls.querySelectorAll('[data-cmd^=focus]')){
      b.hidden=!available;b.setAttribute('aria-pressed',lenses[b.dataset.cmd]===fStop);
    }
    size.textContent=large?'4K':'HD';size.setAttribute('aria-pressed',large);
    meter.textContent=fStop?(!subject?'Tap a surface to focus':'Focus set'):'All distances in focus';
    timeout=setTimeout(()=>{if(!busy&&!url)meter.textContent=''},3400);
  }
  function focus(x,y){
    if(!v.photo||v.exposing||!fStop)return;
    subject=rig.cast(x,y,true,true);
    indicate();
    dot.hidden=false;dot.style.left=x+'px';dot.style.top=y+'px';
    const dist=subject.distanceTo(st.cam.position);
    meter.textContent='Focus  ·  '+(dist<1?(dist*100).toFixed(1)+' cm':dist.toFixed(2)+' m');
    clearTimeout(timeout);timeout=setTimeout(()=>{dot.hidden=true;meter.textContent=''},1650);
  }
  function close(){
    cancelled=true;clearTimeout(timeout);
    reset();controls.hidden=true;delete room.dataset.photo;
    v.photo=false;v.exposing=false;subject=null;
    el('photograph').setAttribute('aria-pressed',false);
    rig.margins();redraw(true);cv.focus({preventScroll:true});
  }
  async function shutter(){
    if(busy||url||!v.photo||v.drag)return;
    cancelled=false;busy=true;v.exposing=true;dot.hidden=true;clearTimeout(timeout);
    controls.dataset.working='';el('iris').hidden=true;el('exposure').value=0;
    el('processing').hidden=false;size.disabled=true;
    meter.textContent='Preparing photo…';
    try{
      prepare();
      const cam=st.cam;
      const p=subject||rig.cast(cv.clientWidth*.5,cv.clientHeight*.5,true,true);
      const d=-p.clone().applyMatrix4(cam.matrixWorldInverse).z;
      const focus=clamp(d>cam.near?d:rig.params.d,.046,cam.far);
      frame.width=cv.clientWidth;frame.height=cv.clientHeight;
      const ctx=frame.getContext('2d',{alpha:false});
      background(ctx,frame.width,frame.height,v.lamp);
      ctx.drawImage(cv,0,0,frame.width,frame.height);frame.hidden=false;
      await paint();
      if(cancelled)return;
      const width=st.lite?1440:large?3840:1920;
      const photo=await exposePhoto(st,v,focus,fStop,width,ratio(),(i,n)=>{
        el('exposure').value=i/n;
        meter.textContent='Exposing  ·  '+Math.round(100*i/n)+'%';
      },()=>cancelled||discarded||st.renderer.getContext().isContextLost());
      if(!photo||cancelled)return;
      const blob=await new Promise(done=>photo.toBlob(done,'image/jpeg',.976));
      if(!blob)throw Error('No image data');
      if(cancelled)return;
      url=URL.createObjectURL(blob);
      save.href=url;save.download='SR-71A-'+(v.sub==='finish'?v.study:v.mode)+'-'+Date.now()+'.jpg';
      frame.width=photo.width;frame.height=photo.height;
      ctx.drawImage(photo,0,0);photo.width=photo.height=1;
      delete controls.dataset.working;
      el('processing').hidden=true;el('proof').hidden=false;
      meter.textContent=frame.width+' × '+frame.height+'  ·  '+(fStop?'f/'+fStop:'All sharp');
      save.focus({preventScroll:true});
    }catch(e){
      if(!cancelled){
        console.warn('Still camera',e);meter.textContent='Photo unavailable. Try a smaller image.';
        large=false;size.textContent='HD';size.setAttribute('aria-pressed',false);
      }
    }finally{
      busy=false;size.disabled=!!url;
      if(!url){
        reset();v.exposing=false;
        if(v.photo&&cancelled){indicate();cv.focus({preventScroll:true})}
      }
      if(!discarded)redraw(true);
    }
  }
  function command(cmd){
    if(cmd==='photograph'&&!v.photo&&!busy){
      act('manual');if(!el('drawer').hidden)act('controls');
      controls.hidden=false;room.dataset.photo='';v.photo=true;
      el('photograph').setAttribute('aria-pressed',true);size.disabled=false;
      rig.margins();redraw(true);indicate();cv.focus({preventScroll:true});return true;
    }
    if(!v.photo)return false;
    if(cmd==='cameraClose'||cmd==='photograph'){close();return true}
    if(cmd==='retake'){
      if(busy)cancelled=true;
      else{reset();size.disabled=false;v.exposing=false;indicate();cv.focus({preventScroll:true});redraw(true)}
      return true;
    }
    if(busy||url)return true;
    if(cmd==='shutter'){shutter();return true}
    if(cmd==='cameraSize'&&!size.hidden){large=!large;indicate();cv.focus({preventScroll:true});return true}
    if(cmd in lenses&&available){fStop=lenses[cmd];indicate();cv.focus({preventScroll:true});return true}
    return !['manual','home','closer','further'].includes(cmd);
  }
  function dispose(){cancelled=discarded=true;clearTimeout(timeout);reset()}
  return {command,focus,dispose,get busy(){return busy}};
}
