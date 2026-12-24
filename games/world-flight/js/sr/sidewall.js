import {T,ground} from './shape.js';
import {underSky} from './skylight.js';

// The casing and the shallow tread grooves are a single turned profile.
// Small chamfers at the mould lips keep a highlight while the wheel rolls.
export function casing(r,w){
  const crown=[[.047,r*.537],[w*.723,r*.566],[w*.95,r*.622],[w*.984,r*.671],
    [w*.995,r*.703],[w,r*.78],[w*.971,r*.858],[w*.926,r*.918],[w*.86,r*.961],
    [w*.778,r*.981]];
  for(const [t,R] of [[.675,.992],[.239,.9992]]){
    const x=t*w,y=R*r;
    crown.push([x+.0061,y-.00086],[x+.005,y-.00143],[x+.00293,y-.0095],[x-.00224,y-.0095],
      [x-.00468,y-.00138],[x-.00575,y],[x-.013,y+.00029]);
  }
  crown.push([0,r]);
  return [...crown,...crown.slice(0,-1).reverse().map(([x,h])=>[-x,h])];
}

// The main tyres have a pale aluminium-filled compound, the nose pair
// conventional rubber. Both carry moulded lettering on their own sidewalls.
export function tyreStock(m,main,r,w){
  const stock=new T.MeshStandardMaterial({color:main?0x7c7c7b:0x2a2a2a,metalness:main?.135:.041,roughness:.731,side:T.DoubleSide});
  stock.name=main?'Main tyre sidewall':'Nose tyre sidewall';
  stock.customProgramCacheKey=()=> 'sr-tyre-62';
  stock.onBeforeCompile=sh=>{
    sh.uniforms.srWall={value:m.patina};sh.uniforms.srStamp={value:m.tyreInk.map};
    sh.uniforms.srMain={value:+main};sh.uniforms.srLoad=m.footLoad;
    sh.uniforms.srCasing={value:new T.Vector2(r,w)};
    sh.vertexShader=sh.vertexShader.replace('#include <common>',`#include <common>
      varying vec3 tyre; varying float arc,load;
      uniform float srLoad;`).replace('#include <begin_vertex>',`#include <begin_vertex>
      tyre=position;arc=uv.y;
      // Evaluate the patch in ground coordinates. The lettering rotates
      // with the carcass, while compression always stays at the bottom.
      float above=(modelMatrix*vec4(position,1.)).z-(${ground.toFixed(4)});
      load=srLoad*(1.-smoothstep(.01,.098,above));
      float deflection=max(.0095-above,0.)*srLoad;
      transformed+=transpose(mat3(modelMatrix))*vec3(0.,0.,deflection);
      transformed.x*=1.+load*.033;`);
    sh.fragmentShader=sh.fragmentShader.replace('#include <common>',`#include <common>
      varying vec3 tyre;varying float arc,load;
      uniform vec2 srCasing;
      uniform sampler2D srWall,srStamp;
      uniform float srMain;`).replace('#include <map_fragment>',`#include <map_fragment>
      float radius=srCasing.x,halfW=srCasing.y;
      float a=abs(tyre.x)/halfW,k=length(tyre.yz)/radius;
      vec4 cloud=texture2D(srWall,vec2(.51*a+.34*k,arc*4.))-.50196;
      vec4 buff=texture2D(srWall,vec2(1.3*a+.81*k,arc*12.))-.50196;
      vec4 scaleTyre=texture2D(srWall,vec2(6.1*a+4.72*k,arc*52.))-.50196;
      float tread=smoothstep(.863,1.,k)*(1.-smoothstep(.8,.943,a));
      float groove=min(abs(a-.675),abs(a-.239));
      float well=(1.-smoothstep(.03,.075,groove))*tread;
      float rubbed=cloud.r*.78+.81*buff.r+.45*buff.g+.44*scaleTyre.b;
      float grime=smoothstep(-.107,.259,rubbed+cloud.g*.4);
      float sideView=smoothstep(.91,1.,a);
      float drift=(1.-smoothstep(.575,.737,k))+.16*grime;
      float nick=clamp(.731*abs(scaleTyre.a)+.91*abs(buff.a),0.,1.);
      float type=0.;
      vec2 textPoint=vec2(.5+(arc-.25)*-sign(tyre.x)*4.87,(k-.711)/.084);
      if(textPoint.x>0.&&textPoint.x<1.&&textPoint.y>0.&&textPoint.y<1.)
        type=texture2D(srStamp,vec2(textPoint.x,(textPoint.y+srMain)*.5)).a*sideView;
      float rib=min(abs(k-.688),min(abs(k-.831),abs(k-.855)));
      float raised=(1.-smoothstep(.0013,.0058+fwidth(k),rib))*smoothstep(.93,.97,a);
      float wear=.245*rubbed+.135*buff.b+.12*scaleTyre.r+nick*.28;
      diffuseColor.rgb*=max(.113,1.+wear-.29*drift-.71*well-.11*raised);
      diffuseColor.rgb*=mix(vec3(1.),mix(vec3(1.25),vec3(.63,.615,.60),srMain),tread);
      diffuseColor.rgb*=1.-type*mix(.46,.585,srMain);
      diffuseColor.rgb+=.0053*nick;
      diffuseColor.rgb*=1.-.58*load;
      float bump=.00018*type+.00021*raised+.000056*(buff.b+scaleTyre.b)+.000154*buff.r;
      `).replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
      roughnessFactor=clamp(.72+.074*grime+.076*buff.r+.068*well-.109*type-.068*tread-.088*nick,.34,.91);`)
      .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
      vec3 vx=dFdx(-vViewPosition),vy=dFdy(-vViewPosition),xx=cross(vy,normal),yy=cross(normal,vx);
      float detT=dot(vx,xx);
      normal=normalize(normal-sign(detT)*(xx*dFdx(bump)+yy*dFdy(bump))/max(abs(detT),1.e-10));`);
    underSky(sh);
  };
  return stock;
}
