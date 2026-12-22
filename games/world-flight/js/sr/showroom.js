import {T,vec,ground,D} from './shape.js';
import {overhead} from './apron.js';
import {skyDome} from './stratosphere.js';
import {lightStage} from '../lab/studio.js';

// One filtered HDR render of World Flight's hangar with the aircraft
// removed. Match the flight stage's y-up coordinate system to the loft.
// A ray projected onto the walls moves with the camera, even in a macro.
const toRoom=new T.Matrix4().set(0,1,0,0,0,0,1,0,1,0,0,0,0,0,0,1);
function walls(map,atlas){
  const u={radiance:{value:map},boxMap:{value:atlas},world:{value:new T.Matrix4()},inverseLens:{value:new T.Matrix4()},blur:{value:1.2}};
  const m=new T.ShaderMaterial({uniforms:u,depthWrite:false,depthTest:false,
    vertexShader:`varying vec2 rayXY;
      void main(){rayXY=position.xy;gl_Position=vec4(position.xy,.999999,1.);}`,
    fragmentShader:`
      varying vec2 rayXY;
      uniform mat4 world,inverseLens;
      uniform sampler2D boxMap;
      uniform float blur;
      void main(){
        vec4 lens=inverseLens*vec4(rayXY,1.,1.);
        vec3 d=normalize(mat3(world)*lens.xyz).yzx;
        vec3 C=(cameraPosition-vec3(17.1,0.,5.48)).yzx;
        vec3 extent=vec3(40.,7.6,35.);
        // A view can be outside the stage. Use its far intersection.
        vec3 hit=(sign(d+1.e-8)*extent-C)/(d+1.e-8);
        float t=min(min(hit.x,hit.y),hit.z);
        vec3 P=C+d*t;
        vec2 pc;
        float row=0.;
        if(t==hit.y&&d.y>0.){
          row=4.;pc=vec2(P.x/80.,P.z/70.);
        }else if(t==hit.x){
          row=d.x<0.?2.:3.;pc=vec2(P.z*sign(d.x)/70.,-P.y/15.2);
        }else{
          row=d.z<0.?0.:1.;pc=vec2(-P.x*sign(d.z)/80.,-P.y/15.2);
        }
        vec2 size=vec2(2048.,row==4.?1792.:432.);
        float edge=exp2(blur)*1.1;
        vec2 uv=clamp((.5+pc)*size,vec2(edge),size-edge);
        uv.y+=432.*row;
        vec3 c=textureLod(boxMap,uv/vec2(2048.,3520.),blur).rgb;
        c=c*(.755+1.75*smoothstep(.42,1.,c.g))+vec3(.013,.018,.024);
        if(t<.0)c=vec3(.28,.296,.316);
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`});
  const mesh=new T.Mesh(new T.PlaneGeometry(2,2),m);
  mesh.name='Hangar 3';mesh.frustumCulled=false;mesh.renderOrder=-1234;
  mesh.onBeforeRender=(r,s,cam)=>{u.world.value.copy(cam.matrixWorld);u.inverseLens.value.copy(cam.projectionMatrixInverse)};
  return mesh;
}
async function elevations(signal){
  const url=new URL('../../assets/inspect/blackbird-bay.webp',import.meta.url);
  const response=await fetch(url,{signal});
  if(!response.ok)throw Error('Hangar elevations unavailable');
  const map=new T.Texture(await createImageBitmap(await response.blob()));
  map.flipY=false;map.colorSpace=T.SRGBColorSpace;map.needsUpdate=true;
  return map;
}

function slab(tile,u){
  const m=new T.MeshStandardMaterial({color:0x5d5e5b,roughness:.491,metalness:.089});
  m.name='Sealed concrete';m.customProgramCacheKey=()=> 'sr-slab-54';
  m.onBeforeCompile=sh=>{
    Object.assign(sh.uniforms,u,{concrete:{value:tile}});
    sh.vertexShader=sh.vertexShader.replace('#include <common>',`#include <common>
      varying vec3 groundP;`).replace('#include <begin_vertex>',`#include <begin_vertex>
      groundP=(modelMatrix*vec4(position,1.)).xyz;`);
    sh.fragmentShader=sh.fragmentShader.replace('#include <common>',`#include <common>
      varying vec3 groundP;
      uniform sampler2D concrete,refl,shade;
      uniform vec2 keyShift;
      uniform mat4 mirror;
      uniform float strength,landing,weight;
      float sdPaint(float x,float width,float aa){return (1.-smoothstep(width-aa,width+aa,abs(x)))*min(1.,width/max(aa,.001));}`)
      .replace('#include <map_fragment>',`#include <map_fragment>
      vec2 pos=groundP.xy;
      // A very long lens can put the eye beyond a near wall. Keep the
      // apron in front of it, but don't draw through the far wall.
      vec2 limit=(pos-vec2(17.1,0.))*sign(pos-cameraPosition.xy);
      if(any(greaterThan(limit,vec2(35.,40.))))discard;
      vec4 cloud=texture2D(concrete,pos*mat2(.041,.017,-.012,.053))-.5;
      vec4 dust=texture2D(concrete,pos*.218+cloud.r*.039)-.5;
      vec4 grit=texture2D(concrete,pos*1.252)-.5;
      vec2 sep=pos-vec2(1.334,2.875);
      vec2 gaps=abs(mod(sep+2.875,5.75)-2.875);
      vec2 pixel=clamp(fwidth(pos),vec2(.0001),vec2(.3));
      float joint=max(sdPaint(gaps.x,.009,pixel.x),sdPaint(gaps.y,.009,pixel.y));
      float ledge=max(sdPaint(gaps.x-.014,.006,pixel.x),sdPaint(gaps.y-.014,.006,pixel.y));
      float score=abs(grit.a)+.74*abs(dust.a);
      float rubber=(sdPaint(abs(pos.y)-2.51,.39+.16*dust.r,.131)+sdPaint(pos.y,.281+.125*cloud.g,.118))*(1.-smoothstep(17.,26.,pos.x));
      float weather=1.+.293*cloud.r+.207*dust.g+.141*dust.r+.093*grit.b+.323*score;
      float stripe=sdPaint(abs(pos.y)-10.042,.067,pixel.y);
      stripe+=sdPaint(pos.y,.061,pixel.y)*(1.-smoothstep(3.7,3.81,pos.x));
      float wear=clamp(.904+grit.b*1.168+cloud.r*.651-score*1.91,0.,1.);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.544,.275,.034),clamp(stripe*wear,0.,1.));
      diffuseColor.rgb*=weather*(1.-.65*joint+.116*ledge)*(1.-.138*rubber);
      vec2 edge=vec2(35.,40.)-abs(pos-vec2(17.1,0.));
      float margin=min(edge.x,edge.y);
      float tunnel=smoothstep(16.,21.,abs(pos.y));
      float wall=exp(-abs(margin)*1.88)*(pos.x<0.?tunnel:1.)*smoothstep(-.19,.1,max(limit.x-34.85,limit.y-39.85));
      diffuseColor.rgb*=1.-wall*.55;
      vec2 xy=(pos+vec2(7.,16.))/vec2(48.,32.);
      vec3 over=texture2D(shade,xy).rgb;
      vec3 beam=texture2D(shade,xy+keyShift/vec2(48.,32.)).rgb;
      float skyOcclusion=clamp(.085*over.r+.322*over.g+.337*over.b,0.,1.);
      float sunOcclusion=clamp(.204*beam.r+.186*beam.g,0.,1.);
      vec2 fromMain=(vec2(pos.x,abs(pos.y))-vec2(22.644,2.474))/vec2(.536,.725);
      vec2 fromNose=(pos-vec2(10.43,0.))/vec2(.397,.441);
      float contact=(exp(-dot(fromMain,fromMain))+exp(-dot(fromNose,fromNose)))*weight;
      vec3 occlusion=vec3(1.)-skyOcclusion*vec3(1.,.988,.969);
      occlusion*=(1.-sunOcclusion)*(1.-contact*.831);
      `).replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
      roughnessFactor=clamp(.337+cloud.g*.146+dust.r*.092+grit.r*.081+.247*joint+.095*rubber,.252,.828);`)
      .replace('#include <opaque_fragment>',`
      outgoingLight*=occlusion;
      if(landing>.001){
        // Project the two differently aimed lights onto the apron. The
        // lower lamp gives a narrower, longer throw in front of the nose.
        float forward=10.25-pos.x;
        float falloff=smoothstep(.36,2.15,forward)/max(1.,forward);
        vec2 aim=vec2((pos.y-.097)*1.19,.818-.078*forward)/max(.1,forward);
        vec2 wide=vec2((pos.y+.097)*.645,.888-.181*forward)/max(.1,forward);
        float core=exp(-dot(aim,aim)*104.)*7.9;
        float fan=exp(-dot(wide,wide)*33.)*4.8;
        outgoingLight+=vec3(1.,.811,.58)*diffuseColor.rgb*landing*(core+fan)*falloff;
      }
      if(strength>.001){
        vec4 p=mirror*vec4(groundP,1.);
        vec2 t=p.xy/max(.001,p.w)*.5+.5;
        float border=smoothstep(.0,.044,min(min(t.x,t.y),min(1.-t.x,1.-t.y)));
        t+=vec2(dust.g,cloud.g)*.0034+vec2(grit.b,grit.r)*.002;
        float grazing=1.-abs(dot(normalize(vViewPosition),normal));
        // Angular spread grows with distance from the contact patch.
        // The short, coherent lobe is especially visible below the tires.
        float nearWheel=exp(-.22*min(dot(fromMain,fromMain),dot(fromNose,fromNose)))*weight;
        float edgeView=smoothstep(.68,1.,grazing);
        float mip=clamp(roughnessFactor*8.67+.128-1.495*nearWheel-1.812*edgeView,.64,4.46);
        vec2 rise=vec2(.0,.0094*(1.-.74*nearWheel)*(1.-.51*edgeView));
        vec3 c=textureLod(refl,t,mip).rgb*.55;
        c+=textureLod(refl,t+rise,mip+.623).rgb*.225;
        c+=textureLod(refl,t-rise,mip+.623).rgb*.225;
        float gloss=mix(.34,1.,smoothstep(.41,.819,1.-roughnessFactor));
        float fresnel=.103+.747*pow(max(.0,grazing),4.27);
        outgoingLight=mix(outgoingLight,min(c,vec3(.871)),border*strength*gloss*fresnel*(1.-.794*contact));
      }
      #include <opaque_fragment>`);
  };
  const deck=new T.Mesh(new T.PlaneGeometry(360,360),m);
  deck.position.set(17.1,0,ground+.0105);deck.receiveShadow=false;
  return deck;
}


export function showroom(st,inst,refresh,failed){
  const {renderer:r,scene,cam}=st;
  const orient=toRoom.clone().transpose();
  const eye=new T.PerspectiveCamera(),dir=vec(),last=new T.Matrix4(),view=new T.Matrix4();
  const u={shade:{value:null},keyShift:{value:new T.Vector2()},mirror:{value:new T.Matrix4()},refl:{value:null},strength:{value:0},weight:{value:0},landing:{value:0}};
  const abort=new AbortController();
  let loaded,active=false,room,deck,target,original,tag=-1;
  let skyReady,dome,texture,above=false,prior;
  function loadSky(){
    if(skyReady)return skyReady;
    // Prepare only on selection. The prefiltered light stage is baked
    // from this same sky. Software rasterisers use their simpler light.
    const url=st.software?null:new URL('../../assets/inspect/altitude.cubez',import.meta.url);
    skyReady=(st.software?Promise.resolve(null):lightStage({environmentRotation:new T.Euler()},abort.signal,url)).then(tex=>{
      if(abort.signal.aborted){tex?.dispose();return}
      texture=tex;dome=skyDome(inst.m.grain,st.lite);
      dome.visible=false;scene.add(dome);refresh(true);
      return tex;
    }).catch(e=>{skyReady=null;if(!abort.signal.aborted)failed(e)});
    return skyReady;
  }
  const allow=!st.lite&&!!r.extensions.has('EXT_color_buffer_float');
  async function load(){
    if(loaded)return loaded;
    const url=new URL('../../assets/inspect/blackbird.cubez',import.meta.url);
    const spare={environmentRotation:new T.Euler()};
    loaded=Promise.all([lightStage(spare,abort.signal,url),elevations(abort.signal)]).then(([tex,atlas])=>{
      if(!tex||abort.signal.aborted){atlas.image.close();atlas.dispose();tex?.dispose();return}
      room=walls(tex,atlas);u.shade.value=overhead();deck=slab(inst.m.patina,u);room.visible=deck.visible=false;
      scene.add(room,deck);
      if(allow){
        target=new T.WebGLRenderTarget(640,384,{type:T.HalfFloatType,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter});
        u.refl.value=target.texture;
      }
      refresh(true);return tex;
    }).catch(e=>{
      loaded=null;
      if(!abort.signal.aborted)failed(e);
    });
    return loaded;
  }
  function draw(v,p,moving){
    const study=v.sub==='finish'&&v.mode==='exterior';
    if(study&&v.lamp==='hall'&&!loaded)load();
    if(study&&v.lamp==='sky'&&!skyReady)loadSky();
    const visible=!!room&&study&&v.lamp==='hall',sky=!!dome&&study&&v.lamp==='sky';
    if(room){
      room.visible=visible;
      deck.visible=visible&&cam.position.z>ground+.014;
    }
    if(dome){
      dome.visible=sky;
      const stage=dome.material.uniforms;
      if(sky){
        stage.beam.value.subVectors(st.sun.position,st.sun.target.position).normalize();
        if(above&&p.elapsed>prior)stage.travel.value+=(p.elapsed-prior)*p.air.speed*.001;
      }
      prior=p.elapsed;
    }
    if(visible!==active||sky!==above){
      if(!active&&!above)original=scene.environment;
      if(!st.software)scene.environment=visible?room.material.uniforms.radiance.value:sky?texture:original;
      if(!visible){u.strength.value=0.;tag=-1;}
      active=visible;above=sky;
    }
    if(!visible)return;
    scene.environmentRotation.setFromRotationMatrix(orient);
    const axis=dir.subVectors(st.sun.position,st.sun.target.position);
    u.keyShift.value.set(axis.x,axis.y).multiplyScalar(1.98/Math.max(.09,axis.z));
    u.weight.value=p.gear>.998?1:0;
    u.landing.value=p.powered&&p.sw.landing&&p.gear>.9?1:0;
    const frameWidth=2.*cam.position.distanceTo(st.sun.target.position)*Math.tan(D*cam.fov*.5)*cam.aspect;
    room.material.uniforms.blur.value=1.19+1.855/(1.+.124*frameWidth);
    if(!target||!deck.visible||cam.position.z<ground+.028){
      u.strength.value=0.;return;
    }
    // Render from the mirrored eye only when the floor can be seen.
    // The second pass is cached at rest. Macro views and Light quality
    // skip it. Refresh moving gear and open canopies without an orbit.
    const dist=cam.position.distanceTo(scenePoint);
    const fov=cam.fov*D;
    const f=cam.getWorldDirection(dir);
    if((dist<15.5&&f.z>Math.sin(fov*.89))||(cam.position.z>19.&&f.z<-.72)){
      u.strength.value=0.;return;
    }
    const now=performance.now(),id=p.gear+p.canopy*2+p.rear*3+v.azimuth*.01+p.chute*.247+u.landing.value*.082+.018*(p.powered&&p.sw.nav?1:0);
    view.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse);
    if(tag>=0&&u.strength.value>.5&&((view.equals(last)&&Math.abs(id-u.state)<.0001)||moving&&now-tag<97))return;
    u.state=id;last.copy(view);tag=now;
    const prev=r.getRenderTarget(),pending=r.shadowMap.needsUpdate;
    const height=Math.round(640/Math.max(cam.aspect,.825));
    if(target.height!==height)target.setSize(640,height);
    eye.copy(cam);eye.position.z=2*deck.position.z-cam.position.z;
    dir.z*=-1;
    eye.projectionMatrix.elements[8]*=-1;eye.projectionMatrixInverse.copy(eye.projectionMatrix).invert();
    eye.up.set(0,0,-1);eye.lookAt(dir.add(eye.position));eye.updateMatrixWorld();
    u.mirror.value.multiplyMatrices(eye.projectionMatrix,eye.matrixWorldInverse);
    try{
      deck.visible=false;r.setRenderTarget(target);r.render(scene,eye);
    }finally{
      deck.visible=true;r.setRenderTarget(prev);r.shadowMap.needsUpdate=pending;
    }
    u.strength.value=1;
  }
  function dispose(){
    abort.abort();u.shade.value?.dispose();target?.dispose();texture?.dispose();
    if(dome){dome.geometry.dispose();dome.material.dispose();dome.removeFromParent()}
    if(room){
      room.material.uniforms.radiance.value?.dispose();
      const a=room.material.uniforms.boxMap.value;a.image.close();a.dispose();
    }
    for(const mesh of [room,deck])if(mesh){mesh.geometry.dispose();mesh.material.dispose();mesh.removeFromParent()}
  }
  return {draw,load,loadSky,dispose,get active(){return active},get sky(){return above}};
}
const scenePoint=vec(17.1,0,.6);

