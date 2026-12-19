import * as T from 'three';
import {vec,PI as pi} from './metal.js';
import {ATMO} from '../atmo.js';
import {economyLighting} from './fallback.js';
// Pre-filter the studio environment at build time. The GPU no longer
// compiles a second lighting pipeline and renders the entire cube mip
// chain on the first visit. The file contains three radiance planes and
// a shared exponent per texel, in Three's packed CubeUV layout.
async function lightStage(scene){
  const url=new URL('../../assets/inspect/light.cubez',import.meta.url);
  const response=await fetch(url);
  if(!response.ok)throw new Error('Studio reflection map unavailable');
  const w=768,h=1024,n=w*h;
  const decoded=response.body.pipeThrough(new DecompressionStream('deflate'));
  const data=new Uint8Array(await new Response(decoded).arrayBuffer());
  if(data.length!==n*4)throw new Error('Invalid environment data');
  const texels=new Uint16Array(n*4),lookup=new Uint16Array(65536);
  for(let e=102;e<=144;e++)for(let j=0;j<256;j++){
    lookup[e*256+j]=T.DataUtils.toHalfFloat(Math.min(65000,j*2**(e-128)/255));
  }
  for(let i=0,dst=0;i<n;i++){
    const k=data[n*3+i]*256;
    texels[dst++]=lookup[k+data[i]];
    texels[dst++]=lookup[k+data[n+i]];
    texels[dst++]=lookup[k+data[n*2+i]];
    texels[dst++]=0x3c00;
  }
  const env=new T.DataTexture(texels,w,h,T.RGBAFormat,T.HalfFloatType);
  env.mapping=T.CubeUVReflectionMapping;env.colorSpace=T.LinearSRGBColorSpace;
  env.magFilter=env.minFilter=T.LinearFilter;env.needsUpdate=true;
  scene.environment=env;scene.environmentIntensity=.59;scene.environmentRotation.x=pi/2;
  return env;
}

function contactPass() {
const colorPass=new T.ShaderMaterial({
   uniforms:{src:{value:null},depth:{value:null},fast:{value:false},invProj:{value:new T.Matrix4()},px:{value:new T.Vector2()},amplitude:{value:1.05},
     jet0:{value:new T.Vector4()},jet1:{value:new T.Vector4()},jetAxis:{value:vec()},thermal:{value:vec()}},
   depthTest:false,depthWrite:false,
   vertexShader:`varying vec2 tc;void main(){tc=uv;gl_Position=vec4(position.xy,0.,1.);}`,
   fragmentShader:`
    varying vec2 tc;
    uniform sampler2D src,depth;
    uniform bool fast;
    float sampleZ(vec2 uv){return texture2D(depth,uv).r;}
    vec4 pixelAt(vec2 uv){return texture2D(src,uv);}
    uniform vec2 px;
    uniform float amplitude;
    uniform vec4 jet0,jet1;
    uniform vec3 jetAxis,thermal;

    uniform mat4 invProj;
    float hash(vec2 a){return fract(52.982*fract(dot(a,vec2(.06711056,.00583715))));}
    vec3 at(vec2 u){
     vec4 p=invProj*vec4(u*2.-1.,sampleZ(u)*2.-1.,1.);
     return p.xyz/p.w;
    }
    float turbulence(vec2 p){
      vec2 i=floor(p),f=fract(p);
      f=f*f*(3.-2.*f);
      return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);
    }
    // Project the viewing ray onto the centreline of each hot wake. A
    // foreground part of the aircraft masks the distortion just as it masks
    // the exhaust itself. This only offsets the 3D image, never the dials/UI.
    vec2 refractWake(vec3 p,vec4 outlet,float level){
      if(level<.006)return vec2(0.);
      vec3 ray=normalize(p),n=outlet.xyz;
      float q=dot(ray,jetAxis),depth=dot(ray,n);
      float u=clamp((q*depth-dot(jetAxis,n))/max(.0001,1.-q*q),0.,outlet.w*19.);
      float d=depth+q*u;
      if(d<.015||d>length(p)+.12*outlet.w)return vec2(0.);
      vec3 off=ray*d-n-jetAxis*u;
      float r=outlet.w+.102*u;
      float edge=dot(off,off)/(r*r);
      if(edge>=1.)return vec2(0.);
      float f=u/outlet.w,blend=(1.-smoothstep(.13,1.,edge))*(1.-smoothstep(3.8,19.,f));
      vec2 uv=off.xy/r*4.2+vec2(f*.82-thermal.z*(14.+level*12.),thermal.z*2.3);
      vec2 t=vec2(turbulence(uv),turbulence(uv*1.22+5.9))-.5;
      t+=.45*(vec2(turbulence(uv*2.75),turbulence(uv*3.3-3.1))-.5);
      return px*clamp(2.65*r/d*430.,1.3,8.)*level*blend*t;
    }
    float obscurance(vec3 p){
     vec3 vx=at(tc+vec2(px.x,0.))-p,rx=p-at(tc-vec2(px.x,0.));
     vec3 vy=at(tc+vec2(0.,px.y))-p,ry=p-at(tc-vec2(0.,px.y));
     vx=abs(vx.z)<abs(rx.z)?vx:rx;
     vy=abs(vy.z)<abs(ry.z)?vy:ry;
     vec3 n=normalize(cross(vx,vy));
     float scale=max(1e-5,abs(invProj[1][1]*p.z*2.));
     float rad=clamp(scale*.084,.008,.57);
     float stepSize=rad/scale/px.y;
     float bias=max(.000035,scale*px.y*.55);
     float f=hash(gl_FragCoord.xy);
     float a=f*6.283185;
     vec2 dir=vec2(cos(a),sin(a));
     mat2 rot=mat2(-.737369,.67549,-.67549,-.737369);
     float strength=0.;
     for(int k=0;k<20;k++){
      float t=(float(k)+.4+.4*f)/20.;
      vec2 o=dir*max(1.75,stepSize*t*t)*px;
      vec3 vec=at(tc+o)-p;
      float q=dot(vec,vec);
      float cosw=max(0.,(dot(n,vec)-bias)*inversesqrt(q+1e-11)-.047);
      float w=max(0.,1.-q/(rad*rad));
      strength+=cosw*w*w;
      dir=rot*dir;
     }
     return max(.205,exp(-strength*.305*amplitude));
    }
    void main(){
     vec4 raw=pixelAt(tc);
     if(thermal.x+thermal.y>.006){
      vec3 view=at(tc);
      vec2 shift=refractWake(view,jet0,thermal.x)+refractWake(view,jet1,thermal.y);
      if(dot(shift,shift)>1e-12)raw=mix(raw,pixelAt(tc+shift),.88);
     }
     vec3 c=raw.rgb/max(.001,raw.a);
     float z=sampleZ(tc);
     if(z<.999999&&!fast){
      vec3 p=at(tc);
      c*=obscurance(p);
     }
     gl_FragColor=vec4(c,raw.a);
     #include <tonemapping_fragment>
     #include <colorspace_fragment>
     vec2 edge=tc-.5;
     gl_FragColor.rgb=clamp(gl_FragColor.rgb*(1.0-.14*dot(edge,edge))+(hash(gl_FragCoord.xy*1.71)-.5)*.006,0.,1.);
     gl_FragColor.rgb*=raw.a;
    }`
  })

  return colorPass;
}
export function studio(canvas,quality='auto') {
  const renderer=new T.WebGLRenderer({canvas,antialias:false,alpha:true,powerPreference:'high-performance'});
  const gl=renderer.getContext(),d=gl.getExtension('WEBGL_debug_renderer_info');
  const software=d&&/SwiftShader|Software|WARP|llvmpipe/i.test(gl.getParameter(d.UNMASKED_RENDERER_WEBGL));
  const lite=quality==='lite'||quality==='auto'&&(software||navigator.hardwareConcurrency<=4||navigator.deviceMemory<=4);
  const post=!lite&&renderer.extensions.has('EXT_color_buffer_float');
  renderer.outputColorSpace=T.SRGBColorSpace;
  renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=.809;
  renderer.setClearColor(0x000000,0);
  renderer.localClippingEnabled=true;
  renderer.shadowMap.enabled=!software;renderer.shadowMap.type=lite?T.BasicShadowMap:T.PCFShadowMap;
  renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=true;
  renderer.info.autoReset=false;
  const scene=new T.Scene(),cam=new T.PerspectiveCamera(28,1,.002,100);
  cam.up.set(0,0,1);
  // Suppress the outdoor flight atmosphere on aircraft paint inside the studio.
  ATMO.uniforms.uBake.value=1;
  const light=software?Promise.resolve(null):lightStage(scene).catch(e=>{console.warn(e);return null});
  const sun=new T.DirectionalLight(0xffebd6,2.08), fill=new T.DirectionalLight(0xc7e0ff,.74), skylight=new T.HemisphereLight(0xeaf4ff,0xb3a799,.53);
  skylight.position.set(0,0,3);fill.position.set(3,5,4);
  scene.add(sun,sun.target,fill,skylight);
  sun.castShadow=true;sun.shadow.mapSize.setScalar(lite?1024:2048);
  sun.shadow.radius=2.3;
  const local=new T.PointLight(0xffe7ce,0,1,2);scene.add(local);
  let rt=null,screen,pass,quad,reduced;
  if(post){
    screen=new T.OrthographicCamera(-1,1,1,-1,.01,2);screen.position.z=1;
    pass=contactPass();quad=new T.Mesh(new T.PlaneGeometry(2,2),pass);quad.frustumCulled=false;
  }
  function focus(target,half){
    sun.target.position.copy(target);sun.target.updateMatrixWorld();
    sun.position.set(-.64,-.73,1.23).multiplyScalar(half*2.5).add(target);
    const c=sun.shadow.camera;
    Object.assign(c,{left:-half,right:half,top:half,bottom:-half,near:.1*half,far:half*8});
    c.updateProjectionMatrix();sun.shadow.normalBias=.00052*half;sun.shadow.bias=-.000065;
    renderer.shadowMap.needsUpdate=true;
  }
  function resize(factor=1) {
    const w=canvas.clientWidth||innerWidth,h=canvas.clientHeight||innerHeight;
    const cap=Math.sqrt((lite?(software?620000:1460000):quality==='high'?6700000:3310000)/(w*h));
    const scale=Math.min(cap,lite?1:Math.min(2,Math.max(w<1850?1.28:1,devicePixelRatio)))*factor;
    // setPixelRatio also calls setSize. Changing the drawing buffer once
    // avoids two synchronous reallocations on software WebGL drivers.
    renderer.setDrawingBufferSize(w,h,scale);
    cam.aspect=w/h;cam.updateProjectionMatrix();
    if(post){
      const sz=renderer.getDrawingBufferSize(new T.Vector2());
      if(!rt){
        rt=new T.WebGLRenderTarget(sz.x,sz.y,{type:T.HalfFloatType,samples:Math.min(4,renderer.capabilities.maxSamples),
          depthTexture:new T.DepthTexture(sz.x,sz.y,T.UnsignedIntType)});
      }else rt.setSize(sz.x,sz.y);
      const u=pass.uniforms;u.src.value=rt.texture;u.depth.value=rt.depthTexture;u.px.value.set(1/sz.x,1/sz.y);
    }
  }
  const origin=vec();
  function heat(view,plant,parts){
    if(!post)return;
    const {thermal,jet0,jet1,jetAxis}=pass.uniforms;
    thermal.value.set(0,0,plant.elapsed%300);
    if(!plant.active||view.mode==='cockpit'||view.axis||view.bay&&view.bay!=='induction')return;
    cam.updateMatrixWorld();
    jetAxis.value.set(1,0,0).transformDirection(cam.matrixWorldInverse);
    for(let i=0;i<plant.engines.length;i++){
      const e=plant.engines[i],m=parts.engines[i];
      if(!e.lit||!m.root.visible||view.mode==='engine'&&view.section===2)continue;
      origin.copy(m.root.position);
      origin.x=view.mode==='engine'?origin.x+m.L:plant.twin?7.557:4.604+(view.bay?.207*view.spread:0);
      origin.applyMatrix4(cam.matrixWorldInverse);
      const radius=view.mode==='engine'?m.R*.49:plant.twin?.092:.071;
      (i?jet1:jet0).value.set(origin.x,origin.y,origin.z,radius);
      thermal.value.setComponent(i,e.n*Math.min(1,Math.max(0,(e.egt-115)/409)));
    }
  }
  function draw(fast=false){
    reduced?.();
    renderer.info.reset();
    renderer.setRenderTarget(rt);renderer.render(scene,cam);
    if(post){
      pass.uniforms.fast.value=fast;pass.uniforms.invProj.value.copy(cam.projectionMatrixInverse);
      renderer.setRenderTarget(null);renderer.render(quad,screen);
    }
  }
  function warm(all=false){
    if(software&&!reduced)reduced=economyLighting(scene,local);
    const target=renderer.getRenderTarget(),parts=new T.Group();
    const seen=new Set();
    // Only compile what the user is looking at ahead of the first frame.
    // A temporary traversal list keeps the original world transforms and
    // parentage intact. The rest are requested once the frame is visible.
    const collect=o=>{
      if(!o.isMesh||seen.has(o.material))return;
      seen.add(o.material);parts.children.push(o);
    };
    if(all)scene.traverse(collect);else scene.traverseVisible(collect);
    renderer.setRenderTarget(rt);
    try{
      if(renderer.extensions.has('KHR_parallel_shader_compile'))return renderer.compileAsync(parts,cam,scene);
      renderer.compile(parts,cam,scene);
    }finally{renderer.setRenderTarget(target)}
  }
  resize();focus(vec(),6);
  return {renderer,scene,cam,sun,local,light,focus,resize,heat,draw,lite,software,warm};
}
