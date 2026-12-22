import {T,PI,TAU,group,sides,cos,sin,mix,around,circular,vec,rings,at} from './shape.js';
import {object} from '../lab/metal.js';

// Stage positions are a visual reconstruction. All eleven discs share a
// shaft. Stators have their own platforms and never turn with the wheels.
export const stages=Array.from({length:9},(_,i)=>{
  const f=i/8;
  return {x:.277+.157*i-.0018*i*i,inner:.216+.129*f,outer:.549-.094*f,
    count:27+i*4,chord:.081-.023*f};
});
stages.push({x:3.056,inner:.309,outer:.452,count:52,chord:.119,hot:true},
            {x:3.314,inner:.273,outer:.484,count:56,chord:.118,hot:true});
export const hotSteps=stages.slice(9);
// Common blade clearance surfaces. Each stationary platform and rear
// bearing support meets the local jet pipe, including its diverging aft end.
export const bore=[[0,.579],[.192,.575],...stages.slice(0,9).flatMap(({x,outer:r,chord:c})=>[[x-.55*c,r+.013],[x+.56*c,r+.009]]),
  [1.529,.461],[1.719,.493],[1.997,.524],[2.646,.517],[2.84,.467],[2.972,.46],[3.142,.462],
  [3.213,.489],[3.396,.496],[3.662,.55],[3.92,.578],[4.447,.601],[5.27,.592],[5.636,.554]];
export const aftHub=[[3.39,.257],[3.608,.256],[3.772,.231],[3.993,.186],[4.201,.117],[4.361,.039],[4.398,.001]];
export function station(spec){
  const {x,inner,outer,chord,hot}=spec;
  if(hot)return {tx:x-.125,roof:outer-.002,height:inner+.017,width:chord};
  // The wheel pitch tightens aft. Bound both stator platforms by the
  // adjacent blade roots, which extend ahead of the curved leading edge.
  const next=stages[stages.indexOf(spec)+1];
  const a=x+.548*chord,c=next.hot?1.525:next.x-.544*next.chord;
  return {tx:(a+c)/2,roof:outer-.004,height:inner+.015,width:Math.min(chord,(c-a)*.963)};
}
const HUB=.072;
function spokes(b,g,a){
  // A closed teardrop skin carries the exhaust-frame load. Its mounting
  // pads wrap around the cone and the bore with a small lap at each end.
  for(let j=0;j<5;j++){
    const t=a+PI*(j+.5)/5;
    const place=(u,v,skew=0,offset=0)=>{
      const x=3.475+.232*u+.081*v;
      const r=mix(at(x,aftHub)-.003,at(x,bore)+.0024,v)+offset;
      return around(x,r,t+.045*sin(v*PI)+.066*u+skew);
    };
    const side=(u,v)=>{
      const q=(1-cos(TAU*u))*.5;
      return place(q,v,.047*sin(TAU*u)*(1-.46*q));
    };
    b.grid(g,'heat',b.lite?10:18,b.lite?4:9,side,true);
    for(const v of [0,1]){
      const h=v?-.0065:.0062,angle=.068;
      b.grid(g,'cone',6,2,(u,f)=>place(u,v,(2*f-1)*angle,h));
      for(const e of sides)b.grid(g,'thermal',6,1,(u,f)=>place(u,v,e*angle,f*h));
      for(const j of [0,1])b.grid(g,'thermal',3,1,(u,f)=>place(j,v,(2*u-1)*angle,f*h));
      if(!b.micro)continue;
      for(const u of [.073,.458,.937])for(const d of sides){
        const pos=place(u,v,d*.054,h);
        b.rod(g,'steel',pos,place(u,v,d*.054,h+(v?-.003:.003)),.0039,.0032,6);
      }
    }
  }
}

function row(b,g,m,{x,inner,outer,count,chord,hot},fixed=false,inlet=false){
  const dir=fixed?-1:1;
  const mRoot=inlet?.008:.0022;
  const nf=b.lite?2:4,na=b.lite?6:12;
  for(let i=0;i<count;i++){
    const phi=TAU*(i+.5)/count;
    const p=(s,t)=>{
      const a=t*TAU,along=.5-.5*cos(a);
      const r=mix(inner-mRoot,outer,s);
      const sweep=hot?.07*s:(.202*s*s-.049*s);
      const w=chord*(inlet?1:1-.172*s);
      const dx=(along-.5+sweep)*w;
      const thick=(.055+.027*(1-s))*sin(a)*(1-.63*along);
      const camber=dir*(hot?.285:inlet?.072:.128)*sin(along*PI);
      const incidence=dir*(inlet?.16:hot?.46:.26+.57*s);
      const da=w*(thick+camber+incidence*(along-.5))/r;
      return around(x+dx,r,phi+da);
    };
    // The blade wraps around a curved leading edge to a fine trailing
    // edge, then closes over its tip. The platform is below the root.
    b.grid(g,m,nf,na,p,true);
    if(!b.lite)b.grid(g,m,na/2,1,(u,v)=>p(1,v?1-u*.5:u*.5));
    if(!fixed&&b.micro)b.grid(g,hot?'heat':'mag',2,3,(u,v)=>around(x+chord*(u-.507),inner+.0021,phi+TAU*.962*(v-.5)/count+.009*(u-.5)));
  }
}
function disc(b,g,{x,inner:r,chord:w,hot},i){
  const f=hot?.068:.041,a=r-.059,H=hot?.172:.128;
  const flank=[[x-f,H*.78],[x-f,H],[x-.69*f,H+.019],[x-.332*f,H+.027],
    [x-.239*f,a-.014],[x-.38*f,a],[x-.78*f,r-.027],[x-w*.52,r-.024],[x-w*.53,r]];
  b.lathe(g,hot?'jet':'steel',[...flank,...flank.slice().reverse().map(([U,R])=>[2*x-U,R])],b.lite?34:64);
  b.rim(g,'machined',x-w*.537,r-.004,.009,w*1.074,50);
  b.rim(g,'nickel',x-f-.0012,H,.021,.003,44);
  if(!b.lite)circular(13,(phi,j)=>{
    b.rod(g,'dark',around(x-f*.34,H+.024,phi),around(x+f*.34,H+.024,phi),.006,.006,8);
    if(i===0||hot)b.rod(g,'nickel',around(x-f*1.048,H-.012,phi),around(x+f*1.048,H-.012,phi),.006,.006,6);
  });
}
export const bearingStations=[1.762,2.68,3.602];
function bearing(b,shell,shaft,race,x){
  b.rim(shaft,'machined',x-.066,.091,.026,.132,52);
  b.rim(shaft,'steel',x-.039,.104,.018,.078,52);
  // An open bronze cage leaves each rolling element visible between
  // the races. The side plates sit just beyond the balls axially.
  for(const d of sides)b.rim(race,'bronze',x+d*.018-.003,.127,.018,.006,57);
  circular(19,phi=>{
    b.bead(race,'edge',around(x,.118,phi),.0141);
    const t=phi+PI/19;
    b.rod(race,'pinion',around(x-.021,.118,t),around(x+.021,.118,t),.0046,.0046,9);
    if(b.micro)for(const d of sides)b.rod(race,'nickel',around(x+d*.02,.118,t),around(x+d*.023,.118,t),.0058,.0054,8);
  });
  for(const [k,g]of shell.entries()){
    const a=k?-PI/2:PI/2;
    b.rim(g,'mag',x-.043,.157,.024,.086,36,a,PI);
    b.rim(g,'machined',x-.023,.14,.007,.046,36,a,PI);
    for(const s of sides)b.rim(g,'iron',x+s*.055,.169,.053,.011,36,a,PI);
    for(const d of [.25,.75]){
      const t=a+d*PI;
      b.rod(g,'steel',around(x,.146,t),around(x,.19,t),.021);
      b.line(g,'copper',[around(x,.183,t),around(x,.221,t),around(x-.085,.23,t+.113),around(x-.134,.238,t+.113)],.006,'steel');
    }
  }
}
// At high rpm the eye integrates a succession of many blades. Use an annular
// envelope for each row, retaining its true hub, shaft and stationary vanes.
function exposure(b,root){
  const film=group(root,'Exposure of rotating airfoils'),time={value:0},speed={value:0};
  for(const {x,chord:w,inner:r,outer:R,count,hot}of stages){
    const mat=new T.MeshStandardMaterial({color:hot?0xab8f75:0xaeb8c1,roughness:.395,metalness:.781,transparent:true,side:T.DoubleSide,depthWrite:false});
    mat.name='Integrated blade row';mat.forceSinglePass=true;
    mat.customProgramCacheKey=()=> 'J58-spin-v4';
    mat.onBeforeCompile=sh=>{
      b.underCover??={value:1};
      Object.assign(sh.uniforms,{underCover:b.underCover,rowTime:time,rowDrive:speed,rowSpec:{value:new T.Vector4(r,R,count,x)}});
      sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 rowPt;')
       .replace('#include <begin_vertex>','#include <begin_vertex>\nrowPt=position;');
      sh.fragmentShader=sh.fragmentShader.replace('#include <common>',`#include <common>
        varying vec3 rowPt;uniform float rowTime,rowDrive,underCover;uniform vec4 rowSpec;`)
       .replace('#include <map_fragment>',`#include <map_fragment>
        float angle=atan(rowPt.z,rowPt.y);
        float t=clamp((length(rowPt.yz)-rowSpec.x)/(rowSpec.y-rowSpec.x),0.,1.);
        float phase=angle*rowSpec.z+3.2*t-4.0*rowTime+rowSpec.w;
        float line=cos(phase)*(1.-smoothstep(.3,3.,fwidth(phase)));
        float m=sin(angle*2.-rowTime+t*5.);
        float fine=cos(t*171.+sin(t*11.))*(1.-smoothstep(.005,.032,fwidth(t)));
        float trace=line*mix(.27,.048,rowDrive)+.153*m+.058*fine;
        diffuseColor.rgb*=.72+trace+.224*smoothstep(.7,.99,m);
        diffuseColor.a=clamp(.84+.69*trace,.48,.99);`)
       .replace('#include <opaque_fragment>',`outgoingLight*=1.-underCover*(.711+.196*smoothstep(.32,.62,rowSpec.w));
        #include <opaque_fragment>`);
    };
    const mesh=object(film,rings([[x-w*.5,r],[x-w*.285,R],[x+w*.52,R],[x+w*.5,r]],b.lite?48:93),mat);
    mesh.castShadow=false;
  }
  return {film,time,speed};
}
export function rotor(b,root,shell){
  const rotor=group(root,'J58 single rotor'),blades=group(rotor,'Eleven blade rows'),race=group(root,'Oil bearings');
  const blur=exposure(b,root);
  b.lathe(rotor,'machined',[[.076,.001],[.078,.062],[.146,.084],[.194,.087],[.214,HUB],[3.59,HUB],[3.652,.06],[3.67,.001]],68);
  // Compressor drum and interstage seal lands.
  b.lathe(rotor,'steel',[[.184,.128],[.184,.211],[.258,.216],
    ...stages.slice(0,9).map(s=>[s.x,s.inner]),[1.506,.343],[1.553,.245],[1.568,.104],[1.606,.104],[1.626,.069]],76);
  b.lathe(rotor,'jet',[[2.847,.071],[2.886,.129],[2.973,.281],[3.04,.309],[3.285,.264],[3.379,.261],[3.449,.161],[3.486,.072]],74);
  for(let i=0;i<stages.length;i++){
    const spec=stages[i],{x,inner,outer,chord,count,hot}=spec;
    disc(b,rotor,spec,i);
    row(b,blades,hot?'burner':i%3?'machined':'nickel',spec);
    if(!hot&&i<8){
      b.rim(rotor,'dark',x+chord*.626,inner+.009,.012,.009,56);
      b.rim(rotor,'edge',x+chord*.769,inner+.011,.013,.005,56);
    }
    const {tx,roof,height,width}=station(spec);
    for(const [k,g]of shell.entries()){
      const a=k?-PI/2:PI/2;
      const start=tx-width*.43,stop=start+width*.896;
      const pad=Math.max(roof+.019,at(start,bore)+.0023,at(stop,bore)+.0023);
      b.rim(g,hot?'hot':'mag',start,pad,pad-roof+.003,width*.896,42,a,PI);
      b.rim(g,hot?'jet':'steel',tx-width*.409,height+.007,.005,width*.82,42,a,PI);
    }
    // Build once and divide precisely between the casing halves.
    stators(b,shell,hot?'heat':'face',{x:tx,inner:inner+.02,outer:roof,count:count+(count%2?1:2),chord:width*.749,hot});
  }
  stators(b,shell,'forged',{x:.105,inner:.205,outer:.577,count:24,chord:.189},true);
  for(const [i,g]of shell.entries()){
    const a=i?-PI/2:PI/2;
    b.lathe(g,'inletCap',[[.011,0],[.0113,.059],[.012,.102],[.014,.129],[.018,.151],[.025,.166],[.032,.179],[.038,.184],[.042,.208],[.04,.215],[.184,.217],[.19,.204],[.19,.102],[.149,.101]],64,a,PI);
    b.lathe(g,'keeper',[[.033,.17],[.029,.173],[.029,.192],[.031,.195],[.042,.195],[.042,.171],[.033,.17]],64,a,PI);
    b.rim(g,'iron',.029,.175,.0027,.003,64,a,PI);
    b.rim(g,'mag',.0304,.2,.0057,.013,64,a,PI);
    b.rim(g,'dark',.0278,.1917,.0019,.0034,64,a,PI);
    for(let j=0;j<8;j++){
      const t=a+PI*(j+.5)/8;
      const pt=(x,r=.183)=>around(x,r,t);
      b.rod(g,'iron',pt(.031),pt(.0278),.0065,.0061,16);
      b.rod(g,'titanium',pt(.0285),pt(.0272),.0052,.0048,16);
      if(b.micro)b.box(g,'joint',pt(.0271),[.0004,.0075,.00093],[t+sin(j*7),0,0]);
    }
    b.lathe(g,'mag',[[1.528,.35],[1.616,.296],[1.724,.266],[1.859,.219],[2.58,.219],[2.887,.327],[2.928,.33],
       [2.916,.303],[2.699,.184],[1.833,.183],[1.559,.302]],58,a,PI);
    b.lathe(g,'cone',aftHub,50,a,PI);
    for(const x of [3.672,3.702,3.73])b.rim(g,'dark',x,.252-.14*(x-3.672),.016,.008,44,a,PI);
    for(const x of bearingStations){
      b.rim(g,'iron',x-.037,x>3?.223:.213,x>3?.066:.056,.074,44,a,PI);
      b.rim(g,'nickel',x-.018,.195,.018,.036,44,a,PI);
    }
    spokes(b,g,a);
  }
  for(const x of bearingStations)bearing(b,shell,rotor,race,x);
  for(let j=0;j<6;j++)b.rim(rotor,j%2?'bronze':'steel',2.32+j*.031,.088,.017,.022,62);
  return {rotor,blades,race,blur,update(e){
    rotor.rotation.x=e.angle;race.rotation.x=e.cage;
    blur.film.visible=e.rpm>352;blades.visible=!blur.film.visible;
    blur.speed.value=e.n;blur.time.value=e.exposure;
  }};
}
function stators(b,groups,m,spec,inlet=false){
  // Align even blade counts with the parting line. The far vanes stay in
  // place in Section. Both sets withdraw with the cowl during Explode.
  const {count}=spec;
  for(let k=0;k<2;k++){
    const n=count/2,dir=k?-PI/2:PI/2;
    for(let j=0;j<n;j++){
      const a=dir+PI*(j+.5)/n;
      const {x,inner,outer,chord,hot}=spec;
      const fn=(v,u)=>{
        const t=(1-cos(u*TAU))*.5;
        const r=mix(inner-.002,outer+.001,v);
        const camber=(hot?.278:inlet?.087:.118)*sin(t*PI);
        const pitch=inlet?.123:hot?.446:.247+.297*v;
        const h=.078*sin(u*TAU)*(1-.51*t);
        return around(x+chord*(t-.5),r,a+chord*(camber-pitch*(t-.5)+h)/r);
      };
      b.grid(groups[k],m,b.lite?2:4,b.lite?6:inlet?18:10,fn,true);
      if(inlet){
        // Fixed guide vane trunnions meet the inner platform. The exposed
        // leading edges carry a narrow, burnished rubbing strip.
        const y=a+.009;
        for(const r of [.216,.578]){
          const dir=r>.31?-1:1;
          b.rod(groups[k],'mag',around(.099,r-.003*dir,y-.026),around(.099,r+.006*dir,y-.026),.029,.024,b.lite?9:18);
        }
        if(b.micro)b.grid(groups[k],'mag',4,4,(v,u)=>{
          const p=fn(v,(u-.5)*.078);
          p[0]-=.00067;
          return p;
        });
      }
    }
  }
}
