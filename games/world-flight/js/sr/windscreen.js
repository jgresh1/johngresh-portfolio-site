import {T,group,vec,at,bodyZ,hoodPoint,hoodWidth,windshieldZ,sample,sides,mix,step,clamp,PI,cos,sin} from './shape.js';
import {flushHead} from './retainers.js';

// The pilot's fixed V windscreen ends at a sloping bow forward of the
// canopy hinge. Only the seal on the hatch side travels with the hatch.
export function bow(b,root,s){
  const P=(u,x=0,d=0)=>{
    const [X,Y,Z]=hoodPoint(5.419+x,s*u);
    return [X,Y-s*d*u,Z-d*(1-.67*u)];
  };
  const run=(m,p,r,n=8)=>b.wire(root,m,sample(24,p),r,n,34);
  run('joint',t=>P(t,.002,.017),.016);
  run('mag',t=>P(t,.013,.019),.0098);
  run('rubber',t=>P(t,-.022,.012),.0077);
  b.grid(root,'blackPaint',38,2,(u,v)=>P(u,.024,.004+.034*v));
  b.grid(root,'blackPaint',38,2,(u,v)=>P(u,.024-.031*v,.038));
  b.grid(root,'titanium',38,1,(u,v)=>P(u,.0245,.033+.0024*v));
  run('seal',t=>P(t,.019,.037),.005);
  // Cadmium hardware with sealing compound, over a continuous backing strip.
  for(let j=0;j<13;j++){
    const v=.076+j*.072;
    const p=(x=0,d=0)=>P(v,.024+x,.019+d);
    const r=j<7?.0091:.0076;
    b.rod(root,'joint',p(-.0015),p(.002),1.32*r,1.21*r,12);
    b.rod(root,'steel',p(.001),p(.0033),r*1.09,r*1.1,12);
    b.rod(root,'steel',p(.0033),p(.009),r,r*.94,6);
    b.rod(root,'thermal',p(.009),p(.0101),r*.484,r*.46,9);
    if(!b.flight){
      const a=p(.0102);
      b.box(root,'joint',a,[.00045,.0064,.0011],[.926+1.65*j,0,0]);
      b.rod(root,'mark',p(.0098,.0028),p(.004,.0085),.0018,.0012,6);
    }
  }
  for(const j of [.501,.723,.871]){
    const A=t=>P(j+t*.061,.022,.035);
    const B=t=>P(j+t*.061,.035,.043);
    b.join(root,'graphite',A(-.5),A(.5),.037,.016,[1,0,0]);
    b.join(root,'mag',B(-.5),B(.5),.019,.013,[1,0,0]);
    b.bolt(root,B(.2),[1,0,0],.0074);
    b.rod(root,'brass',B(-.34),B(-.04),.0095);
  }
}

// Retaining angles, chafing trim, the glare-shield fixtures and cable runs.
export function glare(b,g,contour){
  for(const s of sides){
    const p=(j,u,x=0,d=0)=>{
      const [y,z]=contour[j],[Y,Z]=contour[j+1];
      return [x,s*(mix(y,Y,u)-d*(z-Z)/.166),mix(z,Z,u)-d*(Y-y)/.166];
    };
    for(let j=0;j<4;j++){
      b.grid(g,'dash',1,1,(u,v)=>p(j,u,.0596,.014*v));
      b.grid(g,'blackPaint',1,1,(u,v)=>p(j,u,.056*v,.014));
      b.rod(g,'rubber',p(j,0,.058,.011),p(j,1,.058,.011),.005,.005,11);
      b.rod(g,'keeper',p(j,0,.057,.014),p(j,1,.057,.014),.0017,.0017,7);
      if(!b.flight){
        for(let k=0;k<11;k++){
          // Chips on the hand-contact edge, with varied lengths.
          const a=.03+.084*k+.018*sin(j*91+k*57);
          b.rod(g,k%3?'titanium':'mag',p(j,a,.063,.011),p(j,a+.003+.016*cos(37*k)**4,.063,.0112),.00077,.00013,5);
        }
      }
    }
    const strut=(u,x,d)=>p(2,u,x,d);
    for(const x of [.009,.038]){
      b.rod(g,'bleed',strut(.081,x,-.012),strut(.817,x,-.012),.0095,.0091,15);
      b.rod(g,'nickel',strut(.158,x,-.014),strut(.698,x,-.014),.0099,.0099,12);
      for(const t of [.08,.202,.638,.712])b.rod(g,'seal',strut(t,x,-.013),strut(t+.045,x,-.013),.0113,.0117,14);
    }
    for(const a of [.063,.608]){
      const h=(u,d)=>strut(a+.165*u,.027,d);
      b.join(g,'blackPaint',h(0,-.009),h(1,-.009),.048,.029,[1,0,0]);
      b.rod(g,'steel',h(.06,-.022),h(.93,-.022),.0051,.0053,11);
      b.bolt(g,strut(a+.073,.047,-.009),[1,0,0],.006);
    }
    const cable=[strut(.66,.027,-.018),strut(.873,.044,.007),p(3,.397,.039,-.002),p(3,.876,.033,.007),[.035,s*.395,.568]];
    b.wire(g,'cord',cable,.0063,8,24);
    b.rod(g,'steel',cable.at(-1),[-.012,s*.385,.553],.012);
  }
}


// Form the two fixed triangular panes in their respective planes.
// Construct all rings by offsetting each straight edge by a measured
// distance, then describe the corners about the same three centres.
export function frontPanes(b,g,s){
  const V=(x,y)=>vec(x,s*y,windshieldZ(x,y));
  const n=vec(-.798,1.258*s,1).normalize();
  const A=V(4.784,.0115),B=V(5.366,.0135),C=V(5.366,.448);
  const tri=[A,B,C],r=.0255;
  const trim=tri.map((point,i)=>tri[(i+1)%3].clone().sub(point).cross(n).normalize().multiplyScalar(s));
  const centres=tri.map((point,i)=>{
    const a=trim[(i+2)%3],c=trim[i];
    return point.clone().addScaledVector(a.clone().add(c),-r/(1+a.dot(c)));
  });
  // Leave a physical opening between the centre post and the two
  // skirts that lead down to the cockpit lining.
  const hem=(x,y)=>hoodPoint(x,s*y/hoodWidth(x));
  const m=b.lite||b.flight?14:29;
  b.grid(g,'hood',8,m,(t,u)=>hoodPoint(mix(4.68,A.x,t),s*u));
  b.grid(g,'hood',7,m,(t,u)=>hoodPoint(mix(B.x,5.403,t),s*u));
  b.grid(g,'hood',m,3,(t,u)=>hem(mix(A.x,B.x,t),s*mix(A.y,B.y,t)*u));
  b.grid(g,'hood',m,b.flight?7:15,(t,u)=>{
    const x=mix(A.x,C.x,t);
    return hem(x,mix(s*mix(A.y,C.y,t),hoodWidth(x),u));
  });

  const path=[],sharp=[];
  for(let i=0;i<3;i++){
    const prev=trim[(i+2)%3],alpha=prev.angleTo(trim[i]),k=b.micro?11:b.lite?6:4;
    const fixed=tri[i];
    for(let j=0;j<=k;j++){
      const dir=prev.clone().applyAxisAngle(n,s*j*alpha/k);
      path.push([centres[i],dir]);
      sharp.push(fixed);
    }
    // Subdivide straight runs for coherent reflection and lighting.
    const N=b.micro?14:5;
    for(let j=1;j<N;j++){
      path.push([centres[i].clone().lerp(centres[(i+1)%3],j/N),trim[i]]);
      sharp.push(fixed.clone().lerp(tri[(i+1)%3],j/N));
    }
  }
  const sampleAt=(i,d,h)=>{
    const [c,u]=path[i%path.length];
    return c.clone().addScaledVector(u,r-d).addScaledVector(n,h);
  };
  const angle=(i,h=0)=>sharp[i%sharp.length].clone().addScaledVector(n,h);
  const strip=(m,d,D,h,H)=>b.grid(g,m,path.length,1,(t,v,i)=>sampleAt(i,mix(d,D,v),mix(h,H,v)).toArray());
  b.grid(g,'hood',path.length,1,(t,v,i)=>angle(i).lerp(sampleAt(i,0,0),v).toArray());
  strip('graphite',0,.0019,0,.0039);
  strip('inspection',.0019,.009,.0039,.0046);
  strip('lockRing',.009,.0103,.0046,.0031);
  strip('joint',.0103,.0115,.0031,.0019);
  strip('titanium',.0115,.0128,.0019,.00259);
  strip('machined',.0128,.0153,.00259,.00248);
  strip('keeper',.0153,.0163,.00248,.0017);
  strip('seal',.0163,.0175,.0017,-.00028);
  strip('gasket',.0175,.0175,-.00028,-.0022);
  strip('blued',.0175,.017,-.0022,-.0088);
  strip('seal',.017,.0176,-.0088,-.0116);
  strip('steel',.0176,.0168,-.0116,-.0138);
  strip('plateLip',.0168,.011,-.0138,-.0157);
  strip('seal',.011,.001,-.0157,-.0161);
  strip('blackPaint',.001,0,-.0161,0);
  const pane=(offset,material)=>{
    const centre=A.clone().add(B).add(C).multiplyScalar(1/3).addScaledVector(n,offset);
    const vertices=[...centre.toArray()],indices=[];
    for(let i=0;i<path.length;i++){
      vertices.push(...sampleAt(i,.0172,offset).toArray());
      const a=i+1,c=1+(i+1)%path.length;
      indices.push(0,s>0?a:c,s>0?c:a);
    }
    const glass=new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(vertices,3));
    glass.setIndex(indices);glass.computeVertexNormals();
    b.add(g,material,glass);
  };
  pane(-.00034,'glazing');
  if(b.micro)pane(-.01048,'windReturn');
  if(!b.flight){
    for(let i=0;i<3;i++){
      const edge=trim[i],a=centres[i],c=centres[(i+1)%3],N=Math.round(a.distanceTo(c)/.081);
      for(let j=0;j<N;j++){
        const P=a.clone().lerp(c,(j+.5)/N).addScaledVector(edge,r-.00541);
        flushHead(b,g,P.clone().addScaledVector(n,.00435).toArray(),n.toArray(),.00286,i*.3+j*2.634,'mag');
        if(b.micro)flushHead(b,g,P.clone().addScaledVector(n,-.01615).toArray(),n.clone().negate().toArray(),.0032,i+.571*j,'rimDark');
      }
    }
  }
  // Protect the V joint with a burnished strip and a separate inner rail.
  const ridge=(t,y,h=0)=>V(mix(4.742,5.395,t),y).addScaledVector(n,h).toArray();
  b.grid(g,'surround',8,2,(u,v)=>ridge(u,.0084*v,.0022));
  b.grid(g,'plateLip',8,1,(u,v)=>ridge(u,.0084+.002*v,.0022-.002*v));
  b.wire(g,'joint',sample(12,u=>ridge(u,.0048,-.015)),.0114,8,14);
  b.wire(g,'blackPaint',sample(12,u=>ridge(u,.001,-.014)),.0111,8,14);
}


// The forward cover rolls from the instrument eyebrow into the foot
// of the V. The low shelf on either side closes the pressure cabin.
export function brow(b,root){
  const g=group(root,'Padded coaming'),N=b.flight?18:b.lite?29:54,M=b.flight?14:b.lite?23:43;
  const belt=[[0,.973],[.082,.955],[.108,.941],[.161,.893],[.204,.862],[.312,.786],[.326,.771],[.395,.659],[.409,.626],[.433,.538],[.46,.486],[.52,.473]];
  for(const s of sides){
    const surface=(u,v,h=0)=>{
      const x=mix(4.706,5.439,u),w=hoodWidth(x),y=v*(w-.0118);
      const floor=bodyZ(x,w)-.022;
      const crown=at(y,belt);
      const run=step(.106+.313*v**1.34,.96,u);
      const clear=mix(.061,.019,step(5.331,5.397,x));
      const ceiling=hoodPoint(x,y/w)[2]-mix(clear,.022,step(.88,1,v));
      let z=mix(floor,crown,run**1.24);
      // Smooth minimum against the inner pane. Leave a recess at the
      // demister and a few shallow wrinkles in the rolled edge.
      const lip=.024;
      const p=clamp(.5+(ceiling-z)*.5/lip);
      z=mix(ceiling,z,p)-lip*p*(1-p);
      const crease=(.76+.13*sin(36*u+v*13))*step(.16,.33,u)*(1-step(.81,.977,u));
      const d=v-(.33-.027*sin(4.5*u));
      z+=crease*(.0035*Math.exp(-(d*d)*851)-.0018*Math.exp(-((d-.037)**2)*2611));
      z-=.0025*step(.85,.934,u)*Math.exp(-((u-.942)**2)*7476);
      return [x,s*y,z+h];
    };
    b.grid(g,'dash',N,M,(u,v)=>surface(u,v));
    for(const j of [0,1,2]){
      const edge=(u,v)=>{
        const [x,y,z]=j===0?surface(u,1):surface(j-1,u);
        return [x,y,mix(z,j===2?.425:Math.min(.456,z-.047),v)];
      };
      b.grid(g,j===0?'surround':'blackPaint',j===0?N:M,1,edge);
    }
    // Rolled lip at the deck, cloth seam and the retaining strip.
    const rail=(m,F,r)=>b.wire(g,m,sample(b.flight?14:31,F),r,b.flight?6:9,b.flight?19:48);
    rail('seal',t=>surface(t,.994,-.004),.0079);
    rail('rubber',t=>surface(.936,t,-.0007),.0046);
    if(b.flight)continue;
    const seam=(t,d,h)=>{const u=.24+.696*t;return surface(u,.33-.027*sin(4.5*u)+d,h)};
    rail('plateLip',t=>seam(t,0,.0001),.0022);
    if(b.micro)for(let j=0;j<70;j++){
      b.rod(g,'lockRing',seam(j/70,.014,.00032),seam((j+.63)/70,.014,.00032),.00038,.00038,4);
    }
    const strap=(t,v,h)=>surface(.907+.028*v,.042+.751*t,h);
    b.grid(g,'joint',33,2,(u,v)=>strap(u,v,.00065));
    b.grid(g,'graphite',33,3,(u,v)=>strap(u,.11+.78*v,.0014));
    const stud=(point,r,k)=>{
      const P=vec(...point(0,0)),U=vec(...point(.001,0)).sub(P),V=vec(...point(0,.001)).sub(P);
      const normal=U.cross(V).normalize();
      if(normal.z<0)normal.negate();
      flushHead(b,g,P.toArray(),normal.toArray(),r,k,'mag');
    };
    for(let j=0;j<6;j++){
      const t=(j+.5)/6;
      stud((u,v)=>strap(t+v,.5+u,.00165),.0043,j*2.418);
    }
    // Tapered defog outlets sit inside the sill. Each one follows the
    // slope of the cowl instead of crossing it in a straight line.
    for(const [a,c]of [[.263,.533],[.558,.83]]){
      const outlet=(u,v,h)=>surface(mix(a,c,u),.823+.149*v,h);
      const arc=(m,y,Y,h,H)=>b.grid(g,m,25,1,(t,v)=>outlet(t,mix(y,Y,v),mix(h,H,v)));
      arc('joint',0,1,.0023,.0023);
      arc('inspection',0,.09,.001,.008);
      arc('mag',.09,.16,.008,.0074);
      arc('surround',.16,.25,.0074,.0023);
      arc('shutter',.74,.89,.0023,.0053);
      arc('blackPaint',.89,1,.0053,.0008);
      for(let j=0;j<=9;j++){
        const k=j/9;
        b.grid(g,'blackPaint',2,1,(u,v)=>outlet(k+.011*u,.17+.69*v,.0072-.002*v));
      }
      for(const k of [.056,.944])stud((u,v)=>outlet(k+u,.116+v,.0072),.00252,k*3.11);
    }
  }
  return g;
}
