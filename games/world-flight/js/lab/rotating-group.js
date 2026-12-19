// Additional close-range detail for the shaft, air seals and hot end.
// Each part rides either the shaft, the stationary tail cone or one casing
// half. Coordinates are fractions of the engine length and reference radius.
import {PI,TAU,cos,sin,surface} from './metal.js';

export function journals({b,shaft,drive,shell,stations,H,L,R,twin,part,turn,lite}){
  const size=R/L;
  // Fixed outer ring, inner retaining nut and oil deflectors. The outer
  // race has a concave track centred on each existing rolling element.
  for(const [i,u] of stations.entries()){
    const w=.086*size;
    part('machined',[[u-w,.112],[u-w,.134],[u-.73*w,.146],[u+.73*w,.146],
      [u+w,.134],[u+w,.112],[u+.27*w,.112],[u+.136*w,.114],[u,.115],
      [u-.136*w,.114],[u-.27*w,.112]],'nickel');
    for(const s of [1,-1]){
      const at=t=>u+s*t*w;
      turn(shaft,'machined',[[at(1.28),.071],[at(1.32),.095],[at(1.426),.095],
        [at(1.51),.085],[at(1.51),.069]],52);
      part('iron',[[at(.81),.133],[at(.85),.151],[at(1.05),.147],
        [at(1.15),.115],[at(1.15),.101],[at(1.078),.101],[at(1.05),.129]],'steel');
      if(lite)continue;
      for(let j=0;j<8;j++){
        const a=TAU*(j+.5)/8;
        b.bolt(shell[+(cos(a)<0)],H(at(1.1),.122,a),[s,0,0],.0078*R,'edge');
      }
    }
    const at=u+(i?-1:1)*1.68*w;
    const dir=i?-1:1;
    turn(shaft,'steel',[[at-.002*dir,.069],[at,.079],[at+.008*dir,.079],[at+.01*dir,.069]],48);
    if(!lite)for(let j=0;j<12;j++){
      const a=TAU*j/12;
      b.box(shaft,'nickel',H(at+.0039*dir,.08,a),[.00439*L,.005*R,.018*R],[a,0,0]);
    }
    for(const s of [-1,1]){
      const a=(s<0?PI:0)-s*.592, g=shell[+(s<0)];
      const elbow=H(u,.171,a);
      // Supply and scavenging passages stop in the adjacent bearing
      // carriers. No line bridges the disassembly plane.
      b.rod(g,'brass',H(u,.133,a),elbow,.013*R,.011*R,8);
      const seat=i?H(.581,twin?.346:.334,a):H(.383,.366,a);
      b.line(g,'copper',[elbow,H(u,.194,a),H(u-.012,.209,a),H(i?.603:.383,i?.217:.229,a),seat],.0074*R,'nickel');
      const neck=i?H(.581,twin?.328:.312,a):H(.394,.366,a);
      b.rod(g,'steel',neck,seat,.016*R,.014*R,8);
    }
  }
  // The annular labyrinth faces each other across a running clearance.
  for(const [u,sgn] of [[.414,1],[.628,-1],[.716,1]]){
    const w=.021*size;
    for(let k=0;k<3;k++){
      const s=u+w*k*sgn;
      turn(shaft,'machined',[[s-.25*w,.068],[s-.145*w,.09],[s,.092],[s+.13*w,.092],[s+.2*w,.069]],46);
    }
    part('dark',[[u-w*sgn,.129],[u-w*sgn,.098],[u+w*3*sgn,.098],[u+w*3*sgn,.127]],'iron');
  }
  // Starter coupling teeth and shoulder, keyed to the armature.
  turn(drive,'nickel',[[.148,.051],[.148,.083],[.153,.095],[.157,.093],[.157,.048]],44);
  turn(drive,'machined',[[.166,.056],[.166,.136],[.17,.132],[.173,.078],[.173,.057]],56);
  turn(shaft,'steel',[[.202,.07],[.198,.117],[.2,.134],[.207,.137],[.212,.102]],56);
  if(!lite)for(let j=0;j<12;j++){
    const a=j*TAU/12;
    b.bolt(shaft,H(.2,.116,a),[-1,0,0],.0082*R,'machined');
  }
  // Machined annular reliefs behind the impeller, and seating land at
  // the root of the turbine blades.
  for(const [x,r,d] of [[.353,.335,.002],[.353,.452,.002],[.353,.653,.002],[.751,.134,.006],[.796,.183,.003]]){
    turn(shaft,'machined',[[x-.001,r-.015],[x+d,r-.011],[x+d,r+.007],[x-.001,r+.016]],64);
  }
  if(!twin){
    for(const s of [-1,1]){
      const x=s<0?.503:.517;
      turn(shaft,'machined',[[x,.274],[x+.001*s,.283],[x+.00148*s,.285],[x,.293]],72);
    }
  }
}

export function gasPath({b,shaft,core,wheels,shell,H,L,R,twin,tip,inner,part,turn,nozzleWall,lite}){
  const count=twin?37:24;
  // Pocketed blade platforms between disk and airfoils. The platforms
  // move with the rotor and disappear into its integrated exposure.
  for(let j=0;j<count;j++){
    const a=TAU*j/count;
    b.lathe(wheels,j%2?'steel':'nickel',
      [[.759*L,(inner-.012)*R],[.761*L,(inner+.009)*R],[.793*L,(inner+.009)*R],
       [.796*L,(inner-.008)*R]],4,a+.005,TAU/count-.01);
    if(!lite)b.rod(wheels,'steel',H(.753,inner-.051,a),H(.761,inner-.051,a),R*.006,R*.008,6);
  }
  turn(shaft,'machined',[[.789,inner-.032],[.793,inner+.001],[.795,inner],[.799,inner-.049]],66);
  const limit=twin?.421:tip+.006;
  part('iron',[[.706,limit+.04],[.708,limit],[.743,limit],[.75,tip+.021],[.746,tip+.059]],'heat');
  // The nozzle guide vanes seat on a continuous hub platform.
  part('heat',[[.697,inner-.051],[.699,inner+.005],[.738,inner+.008],
    [.743,inner+.002],[.744,inner-.052]],'nickel');
  // Spacer, heat shields and stiffening beads on the inside of the outlet.
  for(const r of [tip+.013,tip+.069]){
    part('jet',[[.806,r],[.815,r-.002],[.832,r+.035],[.832,r+.042],[.816,r+.005],[.805,r+.008]],'edge');
  }
  const end=twin?.642:.447;
  const radius=x=>.699+(end+.023-.699)*(x-.876)/.098;
  for(const x of [.884,.964]){
    const r=radius(x);
    part('jet',[[x-.003,r-.007],[x-.003,r+.004],[x,r+.014],[x+.003,r+.004],[x+.003,r-.01]],'steel');
  }
  for(let j=0;j<16;j++){
    const a=TAU*(j+.5)/16,s=shell[+(cos(a)<0)];
    const r=.827;
    b.rod(s,'forged',H(twin?.787:.756,r,a),H(twin?.799:.772,r,a),R*.013,R*.011,7);
  }
  // Four hollow struts meet bolted saddles at the heat-stained inner cone.
  const k0=inner+.006;
  turn(core,'jet',[[.818,k0-.01],[.819,k0+.004],[.829,k0+.004],[.833,k0-.004]],80);
  turn(core,'iron',[[.876,.196],[.881,.206],[.886,.198],[.888,.178]],80);
  turn(core,'nickel',[[.978,.046],[.978,.054],[.982,.052],[.984,.035]],48);
  for(let i=0;i<4;i++){
    const a=TAU*(i+.5)/4,g=shell[+(cos(a)<0)];
    for(const [x,j] of [[.862,1],[.907,-1]]){
      const skin=pos=>j<0?nozzleWall(pos)+.007:pos<.845?inner-.004:
        pos<.884?inner-.004+(.193-inner-.004)*(pos-.845)/.039:.185-(pos-.884)*1.4;
      b.add(g,'jet',surface(2,lite?10:18,(u,f)=>{
        const t=TAU*f,ax=x+(.035-.007*u)*cos(t);
        return H(ax,skin(ax)+u*.029*j,a+(.089-.051*u)*sin(t));
      },true));
      if(!lite)for(const s of [-1,1])
        b.bolt(g,H(x+s*.019,skin(x+s*.019)+j*.016,a+.052),[0,j*cos(a),j*sin(a)],.009*R);
    }
  }
}
