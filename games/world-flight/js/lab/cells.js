import * as T from 'three';
import {vec,mix,group,object,surface,turned,plaque,PI,TAU,cos,sin} from './metal.js';
import {cellAt,CELL_FRONT,CELL_END} from './layout.js';
import {profile} from './frame.js';

// End plates, internal baffles, sight gauge and float. Every profile runs
// from the lower centreline over starboard and back down the port side.
export const cellsFor=ad=>ad?
 [[4.791,.503,1.291,.415,.317,'FWD    /    40 US GAL'],[7.207,.584,1.06,.385,.321,'AFT    /    32 US GAL']]:
 [[(CELL_FRONT+CELL_END)/2,1.381,CELL_END-CELL_FRONT,.324,.836,'CARBURANT    /    KÉROSÈNE']];
export function vessel(shop,parent,ad,i){
  const [x,z,w,d,h,tag]=cellsFor(ad)[i];
  const shell=group(parent,tag,x,0,z),service=group(shell,'Removable side');
  const half=d/2,top=h/2,r=.067;
  function section(k,offset=0){
    if(!ad)return cellAt(x+k,offset).slice(0,19).map(([y,a])=>[y,a-z]);
    const pts=[];
    for(let sign of [-1,1])for(let j=0;j<11;j++){
      const a=((sign-1)*.5+j/10)*PI/2;
      pts.push([half-r+(r+offset)*cos(a),sign*(top-r)+(r+offset)*sin(a)]);
    }
    return pts;
  }
  // Width at a particular height in the tank. Used for both the free
  // surface and the volume-to-height lookup for the tapered Payen cell.
  function width(pts,z){
    for(let j=1;j<pts.length;j++){
      const [y1,z1]=pts[j-1],[y2,z2]=pts[j];
      if(z<=z2)return mix(y1,y2,Math.max(0,(z-z1)/(z2-z1)));
    }
    return pts.at(-1)[0];
  }
  const n=ad?2:32,profiles=Array.from({length:n+1},(_,j)=>section(w*(j/n-.5)));
  const cumulative=[0];
  for(let j=1;j<=96;j++) {
    const level=h*((j-.5)/96-.5);
    const area=profiles.reduce((sum,pts,k)=>sum+(k===0||k===n?.5:1)*width(pts,level),0);
    cumulative.push(cumulative.at(-1)+area);
  }
  const side=(k,s,o=0)=>{
    const pts=section(k,o);
    return [[k,0,pts[0][1]],...pts.map(([y,z])=>[k,s*y,z]),[k,0,pts.at(-1)[1]]];
  };
  const p=profile(ad),inX=new T.Matrix4().makeBasis(vec(0,1,0),vec(0,0,1),vec(1,0,0));
  const metal=ad?'cell':'alu';
  for(const s of [-1,1]){
    const g=s<0?service:shell;
    const sides=profiles.map((pts,j)=>side(w*(j/n-.5),s));
    shop.add(g,metal,surface(n,sides[0].length-1,(t,u,i,j)=>sides[i][j]));
    for(const k of [-w*.5,w*.5]){
      const hull=side(k,s).map(([x,y,z])=>new T.Vector2(y,z));
      shop.add(g,metal,new T.ShapeGeometry(new T.Shape(hull)).applyMatrix4(inX).translate(k,0,0));
      shop.wire(g,ad?'rubber':'nickel',side(k,s),.0033,7,64);
    }
    for(const k of [-w*.314,w*.314]){
      const wide=ad?.034:.023;
      const strap=[-1,1].map(sign=>side(k+sign*wide/2,s,.004));
      shop.add(g,'steel',surface(1,strap[0].length-1,(u,v,j,l)=>strap[j][l]));
      for(const rail of strap)shop.wire(g,'nickel',rail,.0024,6,68);
      const y=width(section(k),ad?0:.011)+.006;
      const a=ad?0:-.024;
      shop.cover(g,'nickel',[k,s*y,a],[.041,.012,.049],.003);
      for(const t of [-1,1])shop.bolt(g,[k,s*(y+.006),a+.014*t],[0,s,0],.0051);
    }
    if(ad)shop.plate(g,plaque('FUEL CELL',tag,'AD–1     •     JET FUEL'),[0,s*(half+.001),.024],.232,.096,[0,s,0]);
    else{
      const q=[-.035,s*.177,.112];
      shop.cover(g,'nickel',q,[.183,.042,.084],.005);
      shop.plate(g,plaque('PAYEN',tag,'PA 49   •   F–WGVA'),[q[0],s*.1985,q[2]],.179,.08,[0,s,0]);
    }
  }
  // Anti-surge partitions with radiused passages for the pick-up and vent.
  for(let j=1;j<(ad?4:3);j++){
    const k=w*(j/(ad?4:3)-.5);
    const points=section(k,-.0004);
    const outline=[...points,...points.slice().reverse().map(([y,z])=>[-y,z])];
    const sh=new T.Shape(outline.map(pt=>new T.Vector2(...pt)));
    for(let a of (ad?[-.082,0,.082]:[-.318,-.165,0,.164,.318])){
      const radius=Math.min(ad?.031:.044,width(points,a)*.39);
      const hole=new T.Path();hole.absarc(0,a,radius,0,TAU,true);sh.holes.push(hole);
      if(!shop.lite){
        const lip=new T.TorusGeometry(radius+.00103,.00141,6,32).rotateY(PI/2);
        shop.add(shell,'nickel',lip.translate(k+.0015,0,a));
        for(const s of [-1,1]){
          const y=s*(width(points,a)-.012);
          shop.rod(shell,'nickel',[k-.0013,y,a],[k+.0043,y,a],.0039,.004,10);
        }
      }
    }
    shop.add(shell,'pressed',new T.ExtrudeGeometry(sh,{depth:.003,bevelEnabled:false,curveSegments:shop.lite?8:16}).applyMatrix4(inX).translate(k,0,0));
    // Pressed flange along the return, rolled inwards at both ends.
    for(const s of [-1,1]){
      const flange=side(k,s,-.0014);
      shop.add(shell,'alu',surface(1,flange.length-1,(u,v,i,j)=>[k-.008+.019*u,flange[j][1],flange[j][2]]));
      shop.wire(shell,'nickel',flange,.0021,6,ad?45:62);
    }
  }
  if(ad){
    for(const [rr,low,hi,k] of [[.068,-.005,.009,'steel'],[.041,.009,.03,'alu'],[.046,.03,.038,'black'],[.038,.038,.043,'brass']])
      shop.rod(shell,k,[.035,.033,top+low],[.035,.033,top+hi],rr,rr,28);
    for(let j=0;j<8;j++)shop.bolt(shell,[.035+.055*cos(j*PI/4),.033+.055*sin(j*PI/4),top+.009],[0,0,1],.0048);
  }else{
    // Match the starboard fuel filler on the actual exterior mesh.
    const end=p(2.65,PI/2-.70,.004);
    shop.line(parent,'nickel',[[2.65,.12,1.396],[2.65,.163,1.404],[2.65,.2,1.417],end],.021,'steel');
    shop.line(parent,'brass',[[2.424,.044,1.797],[2.424,.049,1.833],[2.48,.039,1.852],[2.81,.03,1.841],[2.885,.03,1.771],[2.885,.03,1.523]],.005);
    shop.box(shell,'brass',[-.19,.034,.418],[.057,.049,.011]);
  }
  const gauge=group(service,'Level transmitter',ad?w*.19:-.139,ad?-half-.015:-.193,ad?-h*.31:.028);
  const gaugeH=ad?h*.62:.148;
  shop.cover(gauge,'dark',[0,0,gaugeH*.5],[.03,.024,gaugeH+.025],.005);
  const liquid=object(gauge,turned([0,-.012,0],[0,-.012,gaugeH],.006),shop.m.oil);
  for(let j=0;j<9;j++)shop.box(gauge,'cream',[.011,-.012,gaugeH*j/8],[j%4===0?.012:.005,.002,.0016]);
  for(let t of [0,gaugeH]){
    shop.rod(gauge,'nickel',[0,-.009,t-.009],[0,-.009,t+.009],.013);
    shop.rod(gauge,'brass',[0,0,t],[0,.048,t],.006);
  }
  const fuel=new T.MeshStandardMaterial({color:0xd2ad6b,roughness:.132,transparent:true,opacity:.354,side:T.DoubleSide,depthWrite:false});
  const levelUniform={value:0};
  // In the inspection section the vertical face is an optical cut. Keep
  // the actual liquid surface glossier, with a narrow rim at the waterline.
  fuel.onBeforeCompile=s=>{
    s.uniforms.freeLevel=levelUniform;
    s.vertexShader='varying float hFuel;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nhFuel=position.z;');
    s.fragmentShader='varying float hFuel;uniform float freeLevel;\n'+s.fragmentShader.replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
      float head=max(0.,freeLevel-hFuel);
      float rim=1.-smoothstep(.00048,.0028,head);
      float schlick=pow(1.-clamp(abs(dot(normal,normalize(vViewPosition))),0.,1.),4.);
      diffuseColor.rgb*=mix(vec3(.97,.78,.48),vec3(1.014,1.08,1.12),exp(-9.*head));
      diffuseColor.a=clamp(.226+.143*(1.-exp(-13.*head))+.318*rim+.193*schlick,.23,.84);
    `);
  };
  fuel.forceSinglePass=true;
  const sectionView=group(shell,'Fuel section');
  // Slice the fuel itself where the inspection plane meets the cell.
  // The Payen cell has a narrow waist at the intake ducts. Clipping each
  // panel trapezoid individually preserves the two separated lobes there.
  const capGeo=new T.BufferGeometry(),capacity=n*(profiles[0].length-1)*12;
  const capPos=new T.BufferAttribute(new Float32Array(capacity*3),3).setUsage(T.DynamicDrawUsage);
  const capNor=new T.BufferAttribute(new Float32Array(capacity*3),3).setUsage(T.DynamicDrawUsage);
  capGeo.setAttribute('position',capPos);capGeo.setAttribute('normal',capNor);
  const face=object(sectionView,capGeo,fuel);
  const pool=object(sectionView,surface(n,1,(u,v)=>[w*(u-.5),v*.03,0]),fuel);
  pool.frustumCulled=face.frustumCulled=false;
  face.castShadow=pool.castShadow=false;
  let count=0;
  const put=(v,nx,ny,nz)=>{
    capPos.setXYZ(count,v[0],v[1],v[2]);capNor.setXYZ(count++,nx,ny,nz);
  };
  function trim(pts,axis,upper){
    const clipped=[];
    for(let i=0;i<pts.length;i++){
      const a=pts[i],b=pts[(i+1)%pts.length],A=a[axis]-upper,B=b[axis]-upper;
      if(A<=0)clipped.push(a);
      if(A*B<0){
        const t=A/(A-B);
        clipped.push([mix(a[0],b[0],t),mix(a[1],b[1],t),mix(a[2],b[2],t),mix(a[3],b[3],t)]);
      }
    }
    return clipped;
  }
  function polygon(pts,nx,ny,nz){
    for(let i=2;i<pts.length;i++){
      put(pts[0],nx,ny,nz);put(pts[i-1],nx,ny,nz);put(pts[i],nx,ny,nz);
    }
  }
  function clipLiquid(axis,d,level){
    count=0;
    if(axis==='front'&&Math.abs(d)<w*.5){
      const pts=section(d);
      for(let j=1;j<pts.length;j++){
        const [a,b]=pts[j-1],[c,e]=pts[j];
        if(b>level)break;
        polygon(trim([[d,-a,b,0],[d,a,b,0],[d,c,e,0],[d,-c,e,0]],2,level),1,0,0);
      }
    }else if(axis==='side'){
      for(let i=0;i<n;i++){
        const low=profiles[i],high=profiles[i+1];
        const pt=(k,j)=>[w*(k/n-.5),d,profiles[k][j][1],-profiles[k][j][0]];
        for(let j=1;j<low.length;j++){
          if(low[j-1][1]>level&&high[j-1][1]>level)break;
          const pane=[pt(i,j-1),pt(i+1,j-1),pt(i+1,j),pt(i,j)];
          polygon(trim(trim(pane,3,-Math.abs(d)),2,level),0,-1,0);
        }
      }
    }else if(axis==='top'&&d<level-.0003&&d>-top){
      const pt=(i,s)=>[w*(i/n-.5),s*width(profiles[i],d),d];
      for(let i=0;i<n;i++)polygon([pt(i,-1),pt(i+1,-1),pt(i+1,1),pt(i,1)],0,0,1);
    }
    face.visible=count>0;
    capGeo.setDrawRange(0,count);
    for(const a of [capPos,capNor]){
      a.clearUpdateRanges();
      if(count){a.addUpdateRange(0,count*3);a.needsUpdate=true}
    }
  }
  shop.rod(shell,'steel',[-.073,.018,-top],[-.073,.018,top],.0038);
  const float=group(shell,'Fuel float',-.073,.018,0);
  shop.rod(float,'brass',[0,0,-.012],[0,0,.012],.02,.02,24);
  shop.rod(float,'dark',[0,0,-.005],[0,0,.005],.0205,.0205,24);
  let last=-1,prior='',distance=0;
  function update(ratio,open,axis,plane){
    service.visible=!open;
    sectionView.visible=!!(open||axis)&&ratio>.00001;
    liquid.scale.z=Math.max(.002,ratio);
    const key=open?'cut':axis||'';
    const prop=axis==='front'?'x':axis==='side'?'y':'z';
    const normal=axis?plane.normal[prop]:0;
    const d=axis?-plane.constant/normal-shell.position[prop]+normal*.00016:0;
    if(prior===key&&Math.abs(distance-d)<.000001&&Math.abs(last-ratio)<.00005)return;
    prior=key;last=ratio;distance=d;
    const target=ratio*cumulative.at(-1);
    let j=1;while(j<96&&cumulative[j]<target)j++;
    const level=h*(j-1+(target-cumulative[j-1])/(cumulative[j]-cumulative[j-1]))/96-top;
    levelUniform.value=level;
    float.position.z=Math.min(top-.013,Math.max(-top+.013,level));
    if(!sectionView.visible)return;
    clipLiquid(open?'side':axis,d,level);
    const pos=pool.geometry.attributes.position;
    for(let i=0;i<=n;i++){
      const y=width(profiles[i],level);
      pos.setY(i*2,open?0:-y);pos.setZ(i*2,level);
      pos.setY(i*2+1,y);pos.setZ(i*2+1,level);
    }
    pos.needsUpdate=true;
  }
  return {shell,sectionView,service,float,update};
}
