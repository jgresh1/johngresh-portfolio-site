import {T,PI,TAU,clamp,cos,sin,rings,sides,mix,circular,around,group,vec,surface,step} from './shape.js';
import {wakeVolume} from './wake.js';
import {object} from '../lab/metal.js';

// A longitudinal section leaves real openings through the liner. The
// perforations are evaluated in cylinder coordinates and mip filtered.
function liner(base,heat){
  const m=base.clone(),compile=base.onBeforeCompile;
  m.name='Perforated nickel liner';
  m.customProgramCacheKey=()=>base.customProgramCacheKey()+'-sr-ports-3';
  m.onBeforeCompile=(sh,r)=>{
    compile.call(m,sh,r);sh.uniforms.linerHeat=heat;
    sh.fragmentShader=sh.fragmentShader.replace('#include <common>',`#include <common>
     uniform float linerHeat;`)
     .replace('#include <alphatest_fragment>',`#include <alphatest_fragment>
        vec2 cell=vec2(factory.x-.004,stockUV.y);
        float f=mod(cell.x,.115);
        bool primary=f<.054;
        float diameter=primary?.0131:.0052;
        float count=primary?13.:26.;
        float hole=length(vec2(f-(primary?.024:.085),(.5-fract(cell.y*count+floor(cell.x/.115)*.5))*.732/count));
        float ring=abs(hole-diameter);
        float af=max(.00009,fwidth(hole));
        float edge=1.-smoothstep(.0002,.0021+af,ring);
        if(hole<diameter && af<.02)discard;
        diffuseColor.rgb*=1.+.26*edge-.48*(1.-smoothstep(.0,.003,abs(f-.056)));
        totalEmissiveRadiance+=vec3(1.,.163,.011)*linerHeat*(.17+.22*edge)*smoothstep(1.88,2.3,factory.x);`);
  };return m;
}
export const canR=.357;
const tubeShape=[[1.863,.034],[1.877,.073],[1.903,.095],[1.957,.105],[2.047,.109],[2.059,.115],[2.075,.115],
  [2.088,.111],[2.323,.118],[2.342,.122],[2.35,.122],[2.354,.116],[2.565,.122],[2.593,.127],[2.62,.122],[2.742,.123]];
function cans(b,parent,k,mat){
  const start=k?-PI/2:PI/2;
  const cans=[];
  for(let j=0;j<4;j++){
    const a=start+PI*(j+.5)/4,p=(x,r,q)=>[x,canR*cos(a)+r*cos(q+a),canR*sin(a)+r*sin(q+a)];
    const core=group(parent,'Burner '+(4*k+j+1)),out=group(core,'Outboard half'),inside=group(core,'Inboard half');
    const p0=around(0,canR,a);
    const lathe=(g,m,profile,n=32,t=0,span=TAU)=>{
      const geo=rings(profile,n,t,span);
      const uv=geo.attributes.uv;
      for(let i=0;i<uv.count;i++)uv.setY(i,(t+uv.getY(i)*span)/TAU);
      b.add(g,m,geo.rotateX(a).translate(...p0));
    };
    const tube=(m,profile)=>lathe(core,m,profile);
    for(const [n,g]of [inside,out].entries()){
      const arc=n?-PI/2:PI/2;
      lathe(g,mat,tubeShape,b.lite?15:27,arc,PI);
      for(const [x,r]of [[1.925,.101],[2.061,.117],[2.338,.123],[2.597,.131],[2.712,.127]]){
        lathe(g,'heat',[[x-.004,r-.007],[x,r],[x+.011,r],[x+.013,r-.006]],b.lite?14:24,arc,PI);
      }
      // Transition from round flame tube to an annular turbine throat.
      b.grid(g,'burner',7,19,(u,v)=>{
        const t=arc+PI*v;
        return p(2.742+.142*u,.123,t).map((f,i)=>i?mix(f,around(0,.391+.063*cos(t)/Math.max(.67,Math.abs(cos(t)),Math.abs(sin(t))),a+.391*sin(t)/Math.max(.67,Math.abs(cos(t)),Math.abs(sin(t))))[i],u):f);
      });
    }
    tube('steel',[[1.68,.018],[1.713,.041],[1.791,.042],[1.792,.07],[1.805,.073],[1.862,.056],[1.868,.047]]);
    tube('brass',[[1.846,.017],[1.846,.029],[1.888,.034],[1.904,.023],[1.913,.013],[1.918,.009],[1.895,.006]]);
    tube('iron',[[1.914,.001],[1.914,.009],[1.919,.008],[1.919,0]]);
    tube('machined',[[1.85,.054],[1.867,.061],[1.872,.061],[1.912,.04],[1.921,.043]]);
    circular(12,t=>{
      b.grid(core,'bronze',1,3,(u,v)=>p(1.873+u*.039,.024+.028*v,t+.33*u));
      if(b.micro)b.rod(core,'mag',p(1.778,.063,t),p(1.807,.063,t),.0056,.0056,6);
    });
    b.rod(core,'mag',around(1.748,.376,a),around(1.748,.52,a),.019,.017);
    b.rod(core,'keeper',around(1.748,.472,a),around(1.748,.508,a),.029,.029,6);
    if(j<3){
      const first=around(2.015,canR,a),second=around(2.015,canR,a+PI/4);
      const pt=t=>first.map((v,m)=>mix(v,second[m],t));
      const pipe=group(core,'Crossfire tube');
      b.rod(pipe,'thermal',pt(.355),pt(.646),.022,.022,24);
      for(const t of [.399,.575])b.rod(pipe,'nickel',pt(t),pt(t+.027),.028,.028,24);
      core.userData.crossfire=pipe.uuid;
    }
    cans.push({a,core,inside,out});
  }
  return cans;
}
function glow(kind,uniforms){
  const augment=kind==='duct';
  const mat=new T.ShaderMaterial({
    name:augment?'Augmentor combustion':'Ignition kernels',
    vertexShader:`varying vec3 local;
      #include <clipping_planes_pars_vertex>
      void main(){
        local=vec3(uv,position.z);
        vec4 mvPosition=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*mvPosition;
        #include <clipping_planes_vertex>
      }`,
    fragmentShader:`varying vec3 local;
      uniform float seconds,power,flame,ab,lightoff;
      #include <clipping_planes_pars_fragment>
      float hash(vec2 p){vec3 a=fract(p.xyx*vec3(.1031,.1030,.0973));a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);}
      float noise(vec2 p){
        vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
      }
      void main(){
        #include <clipping_planes_fragment>
        float u=local.x,v=local.y,a=v*6.2831853;
        float t=seconds*(.48+.52*power);
        float band=cos(a*5.+u*5.-t*6.);
        vec2 pt=vec2(u*6.-t*13.,13.*v+u*.945+local.z*.64);
        float first=noise(pt*.594);
        float grain=.52*first+.29*noise(pt*1.63+first*2.)+.19*noise(pt*4.12+t);
        float tinge=sin(a*3.+u*6.+t*.3)+sin(a*9.-t*.94);
        float cloud=clamp(.57+grain*.65+.109*tinge+.054*band,.04,1.35);
        float start=smoothstep(.004,.115,u);
        float end=1.-smoothstep(.23,.567+.402*grain+.16*power,u);
        float streak=.49+.5*cos(${augment?'19.':'7.'}*a-u*4.4+grain*2.67);
        float mid=cloud*(.64+.48*streak);
        vec3 rgb=mix(vec3(.12,.352,1.46),vec3(1.83,.219,.009),smoothstep(.03,.31,u+.09*grain));
        rgb=mix(rgb,vec3(3.859,1.673,.418),smoothstep(.67,1.27,mid));
        rgb=mix(rgb,vec3(.238,2.17,.754),.9*lightoff*(1.-u));
        gl_FragColor=vec4(rgb,start*end*mid*${augment?'ab':'flame'}*.314);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,uniforms,side:T.DoubleSide,transparent:true,blending:T.AdditiveBlending,
    depthWrite:false,clipping:true});
  mat.forceSinglePass=true;return mat;
}
function flame(b,g,mat,n,fn){
  const mesh=object(g,surface(b.lite?14:29,n,fn,true),mat);
  mesh.renderOrder=3;mesh.castShadow=mesh.receiveShadow=false;
  return mesh;
}
export function jetEffects(b,g,x,index){
  const uniforms={mixture:{value:1},exitStation:{value:0},seconds:{value:0},power:{value:0},flame:{value:0},ab:{value:0},lightoff:{value:0}};
  const wake=group(g,'Jet plume',x,0,0),duct=group(g,'Augmentor',x-1.858,0,0);
  wakeVolume(wake,uniforms,b.lite);
  const inside=glow('duct',uniforms);
  for(const q of b.lite?[.52,.928]:[.29,.516,.738,.957]){
    flame(b,duct,inside,22,(u,v)=>around(2.063*u,(.21+.291*q)*(.773+.22*sin(u*PI)),TAU*v));
  }
  return {uniforms,wake,duct,update(e){
    // The wakes of the two engines break up independently. Use the
    // scheduled fuel flow to scale visible radiance on a high-altitude run.
    uniforms.seconds.value=e.clock+index*4.181;uniforms.power.value=e.n;
    uniforms.mixture.value=clamp(e.flow/(.19+2.34*e.power+2.436*e.ab),.28,1);
    uniforms.flame.value=e.fire;uniforms.ab.value=e.ab;uniforms.lightoff.value=e.flash;
    wake.visible=duct.visible=e.ab>.009;uniforms.exitStation.value=x>8?1.54:0;
  }};
}
export function hotEnd(b,root,halves,effects,burner){
  const heat={value:0},mat=liner(b.m.burner,heat),fire=glow('can',effects.uniforms),all=[];
  for(const [i,g]of halves.entries()){
    const start=i?-PI/2:PI/2;
    const groupCans=cans(b,burner[i],i,mat);
    for(const can of groupCans){
      const hot=group(can.core,'Flame',0,canR*cos(can.a),canR*sin(can.a));can.fire=hot;
      for(const q of b.lite?[.79]:[.4,.68,.897])flame(b,hot,fire,17,(u,v)=>around(1.915+u*.929,(.033+.071*step(0,.45,u)+.007*sin(u*PI*6))*q,TAU*v));
    }
    all.push(groupCans);
    // Flameholding gutters and spray manifold. Open centre along the jet
    // axis. The rings are anchored to the diffuser by radial standoffs.
    for(let j=0;j<4;j++){
      const r=.222+j*.09,x=4.249+.041*j;
      b.lathe(g,'nickel',[[x+.044,r-.017],[x,r],[x+.044,r+.018],[x+.045,r+.012],[x+.012,r],[x+.045,r-.011]],56,start,PI);
      b.rim(g,'thermal',x-.073,r+.007,.014,.019,50,start,PI);
      if(!b.lite)for(let k=0;k<18;k++){
        const a=start+PI*(k+.5)/18;
        b.rod(g,'brass',around(x-.066,r,a),around(x-.02,r,a),.0042,.003,7);
      }
    }
    for(let j=0;j<8;j++){
      const a=start+PI*(j+.5)/8;
      b.rod(g,'iron',around(4.241,.226,a),around(4.407,.574,a),.010);
      b.rod(g,'steel',around(4.181,.221,a),around(4.335,.563,a),.007);
    }
    for(let j=0;j<26;j++){
      const x=4.15+.055*j,r=.567-.034*step(5.23,5.59,x);
      b.lathe(g,j%4?'jet':'hot',[[x,r+.011],[x+.007,r],[x+.023,r-.002],[x+.041,r+.008],[x+.055,r+.01]],b.lite?25:51,start,PI);
    }
  }
  return {all,update(e,v){
    heat.value=clamp((e.egt-222)/528)*.82;
    for(const [k,list] of all.entries())for(const [j,can]of list.entries()){
      can.fire.visible=e.fire>.012;
      if(j<3)can.core.getObjectByName('Crossfire tube').visible=!(v.cutHot&&k===v.near&&j!==1);
      can.out.visible=true;can.core.visible=true;
      if(v.cutHot&&k===v.near){
        can.core.visible=j===1||j===2;can.out.visible=false;
      }
    }
  }};
}
