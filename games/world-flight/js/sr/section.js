import {T,vec,ground} from './shape.js';

// Keep the inboard ribs with the integral tanks. The outboard door
// reaches 3.338 m during retraction, just inboard of this section.
export const rootCut=3.356;
export const trimWing=v=>v.mode==='cutaway'&&v.hideWing&&!v.bay&&!v.axis&&!v.route;

// Keep one user plane bound, even at rest. Sweeping or reversing the plane
// changes a uniform instead of compiling a new family of metal shaders.
export function section(st,inst,v){
  const plane=new T.Plane(vec(0,0,1),80);
  const width={value:0},done=new WeakSet();
  st.renderer.clippingPlanes=[plane];
  function prepare(){
    inst.root.traverse(o=>{
      const m=o.material;
      if(!o.isMesh||!m?.isMeshStandardMaterial||m.transparent||done.has(m))return;
      done.add(m);
      const compile=m.onBeforeCompile,key=m.customProgramCacheKey();
      m.customProgramCacheKey=()=>key+'-kerf';
      m.onBeforeCompile=function(sh,r){
        compile.call(this,sh,r);
        sh.uniforms.saw=width;
        sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nuniform float saw;')
          .replace('#include <opaque_fragment>',`
            #if NUM_CLIPPING_PLANES > 0
            if(saw>0.){
              float gap=clippingPlanes[0].w-dot(vClipPosition,clippingPlanes[0].xyz);
              float px=clamp(fwidth(gap),.00008,.009);
              float w=max(saw,1.13*px);
              float stripe=1.-smoothstep(w*.65,w+.46*px,gap);
              outgoingLight=mix(outgoingLight,vec3(.938,.083,.037)+outgoingLight*.21,stripe*.934);
            }
            #endif
            #include <opaque_fragment>`);
      };
    });
  }
  function update(){
    width.value=v.edges&&v.axis?.0016:0;
    const sign=v.reverse?-1:1;
    if(v.axis==='front')plane.setComponents(sign,0,0,-sign*32.741*v.depth);
    else if(v.axis==='side')plane.setComponents(0,-sign*v.side,0,sign*v.side*16.941*(v.depth-.5));
    else if(v.axis==='top')plane.setComponents(0,0,-sign,sign*(v.depth*5.647-2.123));
    else if(trimWing(v))plane.setComponents(0,-v.side,0,rootCut);
    else plane.setComponents(0,0,1,80);
  }
  return {plane,prepare,update};
}
export function footprint(st){
  const c=document.createElement('canvas');c.width=c.height=128;
  const g=c.getContext('2d'),grad=g.createRadialGradient(64,64,1,64,64,64);
  for(const [t,a]of [[0,1],[.22,.835],[.565,.373],[.836,.061],[1,0]])grad.addColorStop(t,'rgba(255,255,255,'+a+')');
  g.fillStyle=grad;g.fillRect(0,0,128,128);
  const map=new T.CanvasTexture(c);
  const floor=new T.Group();st.scene.add(floor);
  const shadow=(x,y,w,h,a)=>{
    const mesh=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({color:0x1c2736,map,transparent:true,opacity:a,depthWrite:false}));
    mesh.position.set(x,y,ground+.012);floor.add(mesh);return mesh;
  };
  shadow(18.5,0,31,8,.162);shadow(22.645,0,13,18,.148);
  for(const d of [-1,1]){
    shadow(22.644,d*2.474,1.08,2.5,.658);
    shadow(22.644,d*2.474,.522,1.241,.956);
    shadow(24,d*4.24,13.1,3.97,.137);
    shadow(10.43,d*.166,.665,.474,.85);
    shadow(10.43,d*.166,.334,.238,.91);
    for(const offset of [-.277,0,.277])shadow(22.644,d*2.474+offset,.456,.262,.81);
  }
  return (p,v)=>floor.visible=st.cam.position.z>ground+.014&&p.gear>.997&&v.mode==='exterior'&&!(v.sub==='finish'&&v.lamp==='sky');
}
