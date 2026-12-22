import {T,vec,group,sides,around,podGroup,nacelle,inletPoint,unitEnd,mountAngle,TAU,PI,clamp,mix,sample} from './shape.js';
import {starterPad} from './starter.js';
import {oilKit} from './oil.js';
import {rotor} from './rotor.js';
import {hotEnd,jetEffects} from './hot-end.js';
import {casing,ductPath} from './casing.js';
import {faceX,engineLength} from './installation.js';
import {path3,object} from '../lab/metal.js';

// One stream draw per circuit. Distances along each tube are in metres so
// direction and speed remain legible at the bends when viewed close up.
export function tracer(b,g,tag,tint){
  const phase={value:0},level={value:1};
  const mat=new T.ShaderMaterial({
    name:tag,transparent:true,depthWrite:false,clipping:true,
    uniforms:{phase,level,ink:{value:new T.Color(tint)}},
    vertexShader:`varying vec2 track;
      #include <clipping_planes_pars_vertex>
      void main(){track=uv;
        vec4 mvPosition=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*mvPosition;
        #include <clipping_planes_vertex>
      }`,
    fragmentShader:`varying vec2 track;
      uniform float level,phase;
      uniform vec3 ink;
      #include <clipping_planes_pars_fragment>
      void main(){
        #include <clipping_planes_fragment>
        float f=fract(track.x-phase);
        float edge=smoothstep(.11,.89,f)*(1.-smoothstep(.91,1.,f));
        float tip=smoothstep(.788,.917,f)*(1.-smoothstep(.941,.99,f));
        gl_FragColor=vec4(ink*(.764+edge*1.327)+tip*.715,(.31+.654*edge)*level);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`});
  const root=group(g,tag);
  function path(points,r=.012,repeat=.481){
    // Share tension and station spacing with Shop.wire. Mismatched
    // splines visibly detach the animated layer near tight unions.
    const c=path3(points),d=c.getLength();
    const geo=new T.TubeGeometry(c,Math.max(10,points.length*(b.lite?3:6)),r,b.lite?7:10,false);
    const uv=geo.attributes.uv;
    for(let k=0;k<uv.count;k++)uv.setX(k,d/repeat*uv.getX(k));
    b.add(root,mat,geo);
  }
  return {root,path,update(t,w=1){phase.value=t;level.value=w;root.visible=w>.001}};
}
function streams(b,root,s){
  const group0=group(root,'Flow'),cold=tracer(b,group0,'Compression',0x47c6fb),
    bleed=tracer(b,group0,'Bypass',0x50f3cc),hot=tracer(b,group0,'Combustion',0xff9e41),
    aug=tracer(b,group0,'Augmentation',0xff4f22),front=tracer(b,group0,'Induction',0x57bfff);
  for(const a of [-1.02,-.312,.31,1.01]){
    const q=(p,dr=0)=>p.map(([x,r])=>around(x,r,a+dr));
    front.path(q([[-5.79,.638],[-4.31,.592],[-3.438,.576],[-2.579,.559],[-1.536,.467],[-.6,.422],[-.42,.398]]).map(([x,y,z])=>{const p=inletPoint(s,x+faceX,y,z);p[0]-=faceX;return p}),.018);
    cold.path(q([[-.423,.395],[.12,.396],[.751,.406],[1.184,.416],[1.568,.404],[1.768,.366]]),.017);
    hot.path(q([[1.776,.37],[2.141,.357],[2.657,.356],[3.02,.392],[3.48,.368],[3.773,.347],[4.214,.346]]),.019);
    aug.path(q([[4.222,.346],[4.87,.338],[5.697,.288],[6.074,.286],[6.373,.367]]),.019);
  }
  for(let k=-1;k<2;k++){
    const a=k*PI/3;
    const points=ductPath(a);
    bleed.path([around(.683,.448,a),...points.map(([x,y,z])=>[x,y*1.123,z*1.123]),around(4.022,.513,a),around(4.27,.444,a)],.016);
  }
  return {group0,update(e,shown,install){
    group0.visible=!!shown;
    if(!shown)return;
    const q=e.clock*(.61+e.n*.752);
    cold.update(q*2.61);front.update(q*2.06,+!!install);
    bleed.update(q*2.46,.22+.78*e.bleed);hot.update(q*3.15);aug.update(q*4.18,.536+.464*e.ab);
  }};
}
export function makeEngine(b,parent,index){
  const s=sides[index],root=group(parent,s<0?'Port J58':'Starboard J58',...nacelle(s,faceX));
  root.rotation.y=-mountAngle;
  const pair=name=>sides.map(k=>group(root,name+(k<0?' • near':' • far')));
  const shrouds=pair('Tapered casing'),fixed=pair('Guide vanes'),cases=pair('Accessory drive and harness'),can=pair('Hot section');
  const shaft=rotor(b,root,fixed);
  const outer=casing(b,shrouds,cases),oil=oilKit(b,root,tracer);
  const effects=jetEffects(b,root,engineLength,index);
  const hot=hotEnd(b,root,fixed,effects,can),flow=streams(b,root,s);
  const {pad,coupling}=starterPad(b,root,faceX);
  const home=vec(...nacelle(s,faceX));
  const update=(p,v,visible=true)=>{
    const e=p.engines[index],bench=v.mode==='engine',cut=v.mode==='cutaway'&&!v.axis;
    root.visible=visible&&!v.bay&&(!bench||v.unit===index);
    if(!root.visible)return;
    const near=v.side===1?1:0,opened=cut&&(v.bare||near===index);
    const section=bench?v.section:opened&&v.openEngine!==false?1:0;
    const spread=bench?v.spread||0:0;
    const isolated=bench&&!v.install;
    root.rotation.y=isolated?0:-mountAngle;
    if(isolated)root.position.set(0,0,0);else root.position.copy(home);
    for(let k=0;k<2;k++){
      const reveal=k===near&&section===1;
      for(const pair of [shrouds,fixed,cases,can]){
        const h=pair[k];
        h.visible=section!==2&&(!reveal||pair===can||spread>.002);
        h.position.y=sides[k]*spread*(pair===cases||pair===shrouds?1.61:1.16);
      }
      if(v.service&&bench&&!section)cases[k].visible=false;
    }
    coupling.rotation.z=e.driveAngle;
    pad.visible=section!==2&&spread<.001&&!(bench&&v.service);
    oil.update(e,v,section,near,spread);
    shaft.update(e);outer.update(e);hot.update(e,{near,cutHot:section===1&&spread<.001});
    effects.update(e);effects.uniforms.exitStation.value=isolated?0:1.54;effects.wake.visible&&=section!==2&&spread<.005;effects.duct.visible&&=section!==2&&spread<.005;
    flow.update(e,bench&&v.flow&&spread<.005,v.install);
  };
  return {root,shaft,pad,coupling,outer,oil,hot,effects,shrouds,fixed,cases,can,flow,update,R:.834,L:engineLength};
}
