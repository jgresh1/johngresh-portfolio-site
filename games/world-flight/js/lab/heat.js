import * as T from 'three';
import {group,object,along,rings,surface,PI,TAU} from './metal.js';

// Analytic exposure for a fast blade row. Its opaque wheel hub, races and
// nearby guide vanes are still solid geometry, regardless of shaft speed.
export function shutter(root,twin,L,R,inner,tip) {
  const blur=group(root,'Shutter exposure'),clock={value:0},spin={value:0};
  const row=(profile,throat,num,c)=>{
    const m=new T.MeshStandardMaterial({color:c,roughness:.36,metalness:.82,transparent:true,opacity:.8,side:T.DoubleSide,depthWrite:false});
    m.name='Swept metal';m.forceSinglePass=true;
    m.customProgramCacheKey=()=>'blade-integral';
    m.onBeforeCompile=s=>{
      Object.assign(s.uniforms,{streakTime:clock,streakSpeed:spin,band:{value:new T.Vector4(throat[0]*R,throat[1]*R,num,1/L)}});
      s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 bladePos;')
        .replace('#include <begin_vertex>','#include <begin_vertex>\nbladePos=position;');
      s.fragmentShader=s.fragmentShader.replace('#include <common>',`#include <common>
        varying vec3 bladePos;
        uniform float streakTime,streakSpeed;
        uniform vec4 band;`).replace('#include <map_fragment>',`#include <map_fragment>
        float r=clamp((length(bladePos.yz)-band.x)/(band.y-band.x),0.,1.);
        float a=atan(bladePos.z,bladePos.y);
        float contact=pow(1.-r,2.);
        float phase=(a-streakTime+.46*r+bladePos.x*band.w)*band.z;
        float stroke=(.5+.5*cos(phase))*max(0.,1.-fwidth(phase)*.31);
        float lines=(.6*cos(91.*r)+.4*sin(257.*r))*max(0.,1.-fwidth(r)*26.);
        float glint=sin(6.*a+streakTime*1.9+r*4.);
        float k=max(.025,.33-.48*streakSpeed);
        diffuseColor.rgb*=(.812+.071*lines+.075*glint+k*(stroke-.5))*(1.-.28*contact);
        diffuseColor.a=clamp(.76+.21*contact+.05*glint+.075*lines+k*(stroke-.5),.27,.99);`);
    };
    const geo=rings(profile.map(([x,r])=>[x*L,r*R]),112);
    const part=object(blur,geo,m);part.castShadow=false;
  };
  row([[.224,.148],[.224,.168],[.224,.461],[.224,.476],[.246,.479],[.271,.512],[.289,.613],[.295,.704],[.296,.764],[.342,.766]],[.152,.765],twin?15:16,0xbdb9b1);
  row([[.763,inner-.003],[.766,tip-.002],[.786,tip-.002],[.791,inner-.002]],[inner,tip],twin?37:24,0x8c8984);
  function update(e,t){
    // At resolving speed the individual, fully swept foils are shown.
    blur.visible=e.rpm>2350;
    clock.value=t*3.23;spin.value=e.n;
  }
  return {blur,update};
}

// A confined luminous volume behind the cut plane. The axial profile follows
// the direction of fuel injection in each engine. The gas layers and
// the cooling holes of the flame tube respond on different time scales.
export function firebox(root,twin,L,R,lite) {
  const flames=group(root,'Combustion zone'),samples=lite?2:6;
  const uniforms={clock:{value:0},power:{value:0},heat:{value:0},jets:{value:twin?10:24},strength:{value:1/Math.sqrt(samples)}};
  const mat=new T.ShaderMaterial({
    uniforms,side:T.DoubleSide,transparent:true,blending:T.AdditiveBlending,depthWrite:false,clipping:true,
    vertexShader:`varying vec3 chamber;attribute float band;
      #include <clipping_planes_pars_vertex>
      void main(){
        chamber=vec3(uv,band);
        vec4 mvPosition=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*mvPosition;
        #include <clipping_planes_vertex>
      }`,
    fragmentShader:`varying vec3 chamber;
      uniform float clock,power,heat,jets,strength;
      #include <clipping_planes_pars_fragment>
      float rand(vec2 p){
        vec3 d=fract(vec3(p.xyx)*vec3(.1031,.103,.0973));
        d+=dot(d,d.yzx+33.33);
        return fract((d.x+d.y)*d.z);
      }
      float noise(vec2 x){
        vec2 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
        return mix(mix(rand(i),rand(i+vec2(1.,0.)),f.x),mix(rand(i+vec2(0.,1.)),rand(i+1.),f.x),f.y);
      }
      void main(){
        #include <clipping_planes_fragment>
        float u=chamber.x,v=chamber.y,b=chamber.z;
        float time=clock*(.47+.63*power);
        float sw=sin(u*5.-time*.42+v*17.3);
        // Fuel leaves the Palas slinger radially. On the TRS 18 the flame
        // runs toward the nose through a bank of stationary injectors.
        float phase=jets*3.14159265*(v-.5)+u*2.86+sw*.46;
        if(jets>12.)phase-=time*.67;
        float spray=.5-.5*cos(phase);
        vec2 field=vec2(u*6.-time+sw*.2,23.*v+.92*b+u*2.34);
        float bend=noise(field*.62+vec2(1.5,4.2));
        float eddy=.58*noise(field+vec2(.27*b,bend))+.27*noise(field*2.6+time*.52)+.15*noise(field*5.1);
        float plume=.46+.69*spray+.47*(bend-.5);
        float base=smoothstep(.022,.19,u);
        float width=mix(.41,1.06,smoothstep(.04,.36,u));
        float radial=b+(bend-.5)*.85*base+.26*sw*u;
        float density=exp(-1.84*radial*radial/(width*width));
        float end=mix(.568,.945,power)+.27*(eddy-.5)+.093*spray;
        float tail=1.-smoothstep(.175,end,u);
        float c=base*tail*mix(plume,.89,smoothstep(0.,.71,u));
        c*=smoothstep(0.,.014,v)*smoothstep(0.,.014,1.-v);
        float gas=density*c*(.40+1.4*eddy);
        // A cooler blue root, hot yellow-white reaction zone and a dim,
        // ragged amber tail. No free flame is added outside the nozzle.
        vec3 flame=mix(vec3(.16,.41,1.03),vec3(2.34,.398,.046),smoothstep(.035,.285,u+.081*eddy));
        flame=mix(flame,vec3(3.44,1.77,.54),smoothstep(.409,1.12,gas));
        gl_FragColor=vec4(flame,clamp(gas*(.315+.344*power)*heat*strength,0.,.575));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  mat.forceSinglePass=true;
  const geo=new T.BufferGeometry(),pos=[],uv=[],band=[],idx=[];
  for(let i=0;i<samples;i++){
    const f=2*(i+.5)/samples-1;
    const g=surface(lite?18:27,lite?36:72,(u,v)=>{
      const k=Math.sin(u*PI);
      const r=twin?.618-.04*u+f*(.047+.084*k):.32+.307*Math.sin(u*2.16)-.115*u+f*(.018+.138*k);
      const x=twin?.653-.226*u:.509+.205*u;
      return along(x*L,r*R,PI*(v-.5));
    });
    const start=pos.length/3;
    pos.push(...g.attributes.position.array);uv.push(...g.attributes.uv.array);
    for(const index of g.index.array)idx.push(start+index);
    for(let j=0;j<g.attributes.position.count;j++)band.push(f);
  }
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setAttribute('band',new T.Float32BufferAttribute(band,1));
  geo.setIndex(idx);
  const o=object(flames,geo,mat,'Flame front');o.castShadow=o.receiveShadow=false;
  return {flames,update(e,t,section){
    flames.visible=section===1&&e.lit;
    uniforms.heat.value=Math.min(1,.34+Math.max(0,e.egt-18)/263);
    uniforms.clock.value=t*21;uniforms.power.value=e.power;
  }};
}
