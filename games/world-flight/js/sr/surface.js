import {skyPitch} from './stratosphere.js';
import {opticPose} from './periscope.js';
import {D,cos,sin} from './shape.js';

// Exterior bookmarks are on the same rig as free inspection. They do not
// freeze the plant, close a hatch or change the inlet. Helmet adds crew.
export const studies=[
  ['airframe','Aircraft',[[16.636,0,.237],[-1,-.733,.482],31.67,25,false,14.1]],
  ['probe','Probe',[[.746,0,-.09],[-.29,-1,.31],1.71,27,false,.72]],
  ['canopy','Canopy',[[6.043,-.425,.881],[-.478,-1,.288],2.556,24,false,1.16]],
  ['windshield','Windscreen',[[5.273,-.228,.813],[-.534,-1,.197],1.316,24,false,.737]],
  ['pair','Both seats',[[6.276,-.304,.872],[-.485,-1,.298],3.875,25,false,1.668]],
  ['helmet','Helmet',[[6.109,-.078,.976],[-.884,-1,.137],.893,24,false,.493]],
  ['seat','Seat',[[6.231,-.092,.846],[-1,-.757,.348],1.061,24,false,.614]],
  ['sill','Sill',[[5.929,-.537,.735],[.377,-1,.447],1.334,25,false,.644]],
  ['release','Latch',[[6.518,-.567,.561],[-.356,-.882,.646],.136,26,false,.124]],
  ['scope','Periscope',null],
  ['chine','Chine',[[6.041,-.923,.266],[.33,-1,.932],1.032,25,false,.655]],
  ['seam','Fasteners',[[6.808,-.74,.442],[-.258,-1,.702],.219,25,false,.144]],
  ['cover','Panel',[[8.62,-1.178,.228],[-.634,-1,.746],.972,27,false,.485]],
  ['service','Cap',[[7.69,-1.38,.093],[-.362,-.87,.886],.349,26,false,.221]],
  ['refuel','Refueling',[[11.667,0,1.045],[-1,-.594,.832],1.241,26,false,.678]],
  ['tracker','Tracker',[[9.214,0,1.071],[-.351,-.504,.866],.856,26,false,.554]],
  ['scanner','Nose',[[3.249,0,-.331],[-.429,-.036,-1],1.756,27,false,.722]],
  ['oblique','Side',[[10.233,-.822,-.423],[.093,-.317,-1],.842,25,false,.596]],
  ['intake','Inlet',[[18.49,-4.101,-.019],[-1,-.555,.248],3.097,25,false,1.937]],
  ['grille','Louvers',[[21.158,-4.847,.798],[-.717,-1,.54],1.229,26,false,.667]],
  ['starter','Starter',[[23.027,-4.217,-.657],[.104,-.327,-1],1.113,24,false,.573]],
  ['wing','Wing',[[20.599,-2.379,.193],[-.611,-1,.748],2.451,24,false,1.199]],
  ['shoulder','Shoulder',[[20.211,1.048,.492],[-.55,1,.626],3.119,24,false,1.922]],
  ['elevon','Elevon',[[29.477,-.93,.31],[1,-.453,.596],2.64,25,false,1.274]],
  ['tip','Wingtip',[[28.644,-8.408,.024],[-.573,-1,.244],.597,26,false,.307]],
  ['lamps','Lamps',[[10.224,0,-1.327],[-1,-.457,-.066],.754,24,false,.475]],
  ['gear','Wheels',[[22.614,-2.67,-1.739],[-.891,-.736,-.117],1.39,27,false,.979]],
  ['strut','Strut',[[22.652,-2.521,-1.159],[-.92,-1,-.41],1.274,25,false,.717]],
  ['truck','Doors',[[22.624,0,-.825],[.411,-.056,-1],7.638,24,false,4.031]],
  ['pivot','Pivot',[[22.932,-2.404,.062],[-.788,.364,-.97],.734,26,false,.459]],
  ['shield','Shield',[[22.657,-.583,.069],[.033,-.167,-1],1.728,25,false,1.19]],
  ['well','Nose',[[9.529,0,-.309],[.032,.15,-1],3.494,24,false,1.685]],
  ['ports','Ports',[[8.721,0,.407],[-.069,.123,-1],1.131,26,false,.757]],
  ['legend','Names',[[9.113,.349,-.735],[.145,1,-.093],2.312,24,false,1.094]],
  ['chute','Brake chute',[[29.334,0,1.108],[.492,-.291,1],2.373,25,false,1.302]],
  ['outlet','Outlet',[[32.695,0,.582],[1,-.596,.277],.391,24,false,.21]],
  ['rudder','Fin',[[27.667,-4.051,1.827],[.386,-1,.212],5.907,24,false,3.828]],
  ['jet','Nozzle',[[28.97,-4.879,.376],[.917,-1,.47],3.347,26,false,1.896]],
  ['tailpipe','Tailpipe',[[28.995,-4.19,.467],[1,-.243,.041],4.758,25,false,2.509]]
];
// A station includes the section that exposes it. The inlet guide vanes
// and bypass pipes are on the assembled case, the rotors inside it.
export const engineStudies=[
  ['face','Front',[[.114,-.019,.071],[-1,-.346,.171],2.046,24,false,1.76],0],
  ['harness','Lines',[[.936,-.46,.422],[-.657,-1,.638],1.484,24,false,.897],0],
  ['drive','Starter',[[.799,0,-.852],[.102,-.238,-1],.369,24,false,.247],0],
  ['plate','Plate',[[1.743,-.627,.395],[.013,-1,.715],.374,23,false,.251],0],
  ['bypass','Bypass',[[2.236,-.513,.232],[-.258,-1,.317],1.683,25,false,.966],0],
  ['blades','Blades',[[.739,-.061,.21],[-.241,-1,.224],1.421,26,false,.976],1],
  ['burner','Combustors',[[2.326,-.051,.183],[.069,-1,.162],1.676,26,false,.872],1],
  ['turbine','Turbine',[[3.091,-.113,.179],[.326,-1,.109],1.033,27,false,.748],1],
  ['nozzle','Nozzle',[[5.585,-.035,.107],[1,-.323,.157],2.24,24,false,1.614],0]
];
export const groups=[
  ['Canopy','canopy','windshield','pair','helmet','seat','sill','release'],
  ['Chine','chine','seam','cover','service'],
  ['Optics','tracker','scanner','oblique'],
  ['Nacelle','grille','starter'],
  ['Wing','wing','shoulder','elevon'],
  ['Gear','gear','strut','truck','pivot','shield','well','ports','legend'],
  ['Tail','chute','outlet'],
  ['Nozzle','jet','tailpipe']
];
export const wheelStudy=k=>groups.some(group=>group[1]==='gear'&&group.includes(k));
export const lighting=[
  ['studio','Studio',229,51.7,0xffebd6,2.08,.59,.809],
  ['hall','Hangar',351,36,0xffebd4,2.81,2.49,.903],
  ['sun','Late sun',204,17.5,0xffc78c,3.88,.466,.79],
  ['edge','Grazing',39,20.8,0xe1efff,4.29,.674,.814],
  ['sky','Sky',305,skyPitch,0xfff5eb,4.93,2.054,.943]
];
export function lightFor(v){
  return lighting.find(([k])=>k===v.lamp)||lighting[0];
}
export function surfacePose(v,aspect,p){
  if(v.sub!=='finish')return;
  if(v.mode==='engine')return engineStudies.find(([k])=>k===v.study)?.[2];
  if(v.mode!=='exterior')return;
  const shot=studies.find(([k])=>k===v.study);
  if(!shot)return;
  if(v.study==='starter'&&v.unit)return [[23.027,4.217,-.657],[.104,.327,-1],1.113,24,false,.573];
  if(v.study==='scope')return opticPose(v,p,aspect);
  if(v.study==='pair'&&(p?.sw.canopy||p?.sw.rear||p?.canopy>.01||p?.rear>.01))
    return [[6.447,-.072,1.252],[-.634,-1,.232],4.052,25,false,2.553];
  if(v.study==='lamps'&&p?.gear<.95)return [[9.623,.071,-.473],[-.371,-.493,-1],3.411,24,false,1.566];
  if((v.study==='gear'||v.study==='strut')&&p?.gear<.95)return [[22.57,-1.91,-.16],[-.45,-.3,-1],3.7,24,false,2.17];
  const [,key,pose]=shot;
  if(key==='Aircraft'&&aspect<.91)return [[18.31,0,.39],[-1,-.416,1.03],24.6,24,false,26.8];
  return pose;
}
export function lightRig(st){
  const {scene,renderer,sun}=st;
  const initial={color:sun.color.clone(),power:sun.intensity,exposure:renderer.toneMappingExposure};
  let chosen=false,env,rotation;
  return v=>{
    sun.userData.turntable=v.sub==='finish';
    if(st.bounce){
      const hall=sun.userData.turntable&&v.lamp==='hall';
      const belly=v.mode==='exterior'&&!hall;
      st.bounce.color.setHex(hall?0xffd6b0:0xdce3ef);
      st.bounce.intensity=hall?1.846:belly?2.116:.94;
      st.bounce.position.set(belly?.31:hall?-1.34:1,-2,hall?-3.51:belly?-4.4:-2);
    }
    if(v.mode==='exterior'||v.sub==='finish'){
      // Separate a lit face by about one shadow texel. The smaller
      // depth atlas needs a proportionately larger bias at shallow angles.
      sun.shadow.normalBias=sun.shadow.camera.right*(st.lite?.00164:.00104);
      sun.shadow.bias=st.lite?-.000119:-.000086;
    }
    if(v.sub!=='finish'){
      if(chosen){
        sun.color.copy(initial.color);sun.intensity=initial.power;
        renderer.toneMappingExposure=initial.exposure;
        scene.environmentIntensity=env;scene.environmentRotation.copy(rotation);chosen=false;
      }
      return;
    }
    if(!chosen){env=scene.environmentIntensity;rotation=scene.environmentRotation.clone();chosen=true}
    const [,,,alt,color,power,brightness,exposure]=lightFor(v);
    const phi=v.azimuth*D,angle=alt*D,d=sun.shadow.camera.right*3.93;
    sun.position.set(cos(phi)*cos(angle),sin(phi)*cos(angle),sin(angle)).multiplyScalar(d).add(sun.target.position);
    sun.intensity=power;sun.color.setHex(color);
    scene.environmentIntensity=brightness;scene.environmentRotation.copy(rotation);scene.environmentRotation.y=rotation.y+(v.azimuth-229)*D;
    if(v.lamp==='sky')scene.environmentRotation.set(0,0,phi);
    renderer.toneMappingExposure=exposure;renderer.shadowMap.needsUpdate=true;
  };
}
