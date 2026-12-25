import * as T from 'three';

// What lies under the pointer, asked of the graphics card. It draws a patch
// of 17 by 17 pixels round that point, with the distance of each part in
// place of its colour. Testing every triangle in a script took a tenth of a
// second on a fast PC, and a hand would feel that at each turn of the wheel.
// The patch is wider than one pixel because thin parts are hard to hit.
const N=17,REACH=34;
const vertexShader=`
#include <common>
#include <batching_pars_vertex>
#include <skinning_pars_vertex>
#include <clipping_planes_pars_vertex>
varying float vDepth;
void main(){
  #include <batching_vertex>
  #include <skinbase_vertex>
  #include <begin_vertex>
  #include <skinning_vertex>
  #include <project_vertex>
  #include <clipping_planes_vertex>
  vDepth=-mvPosition.z;
}`;
const fragmentShader=`
#include <common>
#include <clipping_planes_pars_fragment>
uniform float reach;
varying float vDepth;
void main(){
  #include <clipping_planes_fragment>
  vec4 k=fract(clamp(vDepth/reach,0.,.999999)*vec4(1.,255.,65025.,16581375.));
  gl_FragColor=k-k.yzww*vec4(1./255.,1./255.,1./255.,0.);
}`;

/** dress(material,kind): puts into a skin's paint the rule by which that skin is taken away (cutaway, frame). */
export function probe(renderer,scene,cam,dress){
  const patch=new T.WebGLRenderTarget(N,N,{minFilter:T.NearestFilter,magFilter:T.NearestFilter,generateMipmaps:false});
  const eye=new T.PerspectiveCamera(),lens=new T.Matrix4(),bytes=new Uint8Array(N*N*4),clear=new T.Color();
  eye.matrixAutoUpdate=eye.matrixWorldAutoUpdate=false;eye.layers.set(31);
  const reach={value:200},paints=new Map(),idle=()=>{};
  function paint(m,skin){
    const planes=m.clippingPlanes?.length?m.clippingPlanes:null,k=m.side+'|'+(planes?planes.map(p=>paints.get(p)??(paints.set(p,paints.size),paints.get(p))).join():'')+'|'+(dress&&skin||0);
    if(!paints.has(k)){
      const p=new T.ShaderMaterial({vertexShader,fragmentShader,uniforms:{reach},side:m.side,clipping:true,clippingPlanes:planes,blending:T.NoBlending,toneMapped:false});
      if(dress&&skin)dress(p,skin);
      paints.set(k,p);
    }
    return paints.get(k);
  }
  /** x, y in pixels of a picture w by h. solid(mesh) says which parts count. Returns a point in the scene, or null.
      Without x it draws the whole picture once, so that the shaders are ready before a hand needs them. */
  return function(x,y,w,h,solid,root=scene){
    const whole=x==null,nx=whole?0:x/w*2-1,ny=whole?0:1-y/h*2,sx=whole?1:w/REACH,sy=whole?1:h/REACH,kept=[];
    root.traverseVisible(m=>{
      if(!m.isMesh||!m.material||Array.isArray(m.material)||!solid(m))return;
      kept.push([m,m.material,Object.hasOwn(m,'onBeforeRender')?m.onBeforeRender:null]);
    });
    // Without the lights three.js would take the scene for a changed one, and
    // set up every material again for the next picture.
    const lamps=[];scene.traverseVisible(l=>{if(l.isLight)lamps.push(l)});
    lens.set(sx,0,0,-nx*sx,0,sy,0,-ny*sy,0,0,1,0,0,0,0,1);
    eye.near=cam.near;eye.far=cam.far;reach.value=cam.far;
    eye.projectionMatrix.multiplyMatrices(lens,cam.projectionMatrix);eye.projectionMatrixInverse.copy(eye.projectionMatrix).invert();
    eye.matrixWorld.copy(cam.matrixWorld);eye.matrixWorldInverse.copy(cam.matrixWorld).invert();
    const {background,overrideMaterial,environment}=scene,target=renderer.getRenderTarget(),shadow=renderer.shadowMap;
    const alpha=renderer.getClearAlpha(),auto=[shadow.autoUpdate,shadow.needsUpdate,renderer.autoClear];renderer.getClearColor(clear);
    try{
      for(const [m,a] of kept){m.material=paint(a,m.userData.skin);m.onBeforeRender=idle;m.layers.enable(31)}
      for(const l of lamps)l.layers.enable(31);
      scene.background=scene.overrideMaterial=scene.environment=null;shadow.autoUpdate=shadow.needsUpdate=false;renderer.autoClear=true;
      renderer.setRenderTarget(patch);renderer.setClearColor(0,0);renderer.render(scene,eye);
      if(!whole)renderer.readRenderTargetPixels(patch,0,0,N,N,bytes);
    }finally{
      for(const [m,a,f] of kept){m.material=a;m.layers.disable(31);if(f)m.onBeforeRender=f;else delete m.onBeforeRender}
      for(const l of lamps)l.layers.disable(31);
      Object.assign(scene,{background,overrideMaterial,environment});[shadow.autoUpdate,shadow.needsUpdate,renderer.autoClear]=auto;
      renderer.setRenderTarget(target);renderer.setClearColor(clear,alpha);
    }
    if(whole)return null;
    // the part nearest to the pointer in the picture
    let best=null,near=1e9;const c=(N-1)/2;
    for(let j=0;j<N;j++)for(let i=0;i<N;i++){
      const o=(j*N+i)*4,d=(bytes[o]+bytes[o+1]/255+bytes[o+2]/65025+bytes[o+3]/16581375)/255,r=(i-c)**2+(j-c)**2;
      if(d>0&&r<near){near=r;best=[(i-c)/N*2/sx+nx,(j-c)/N*2/sy+ny,d*cam.far]}
    }
    if(!best)return null;
    const p=new T.Vector3(best[0],best[1],.5).applyMatrix4(cam.projectionMatrixInverse);
    return p.multiplyScalar(-best[2]/p.z).applyMatrix4(cam.matrixWorld);
  };
}
