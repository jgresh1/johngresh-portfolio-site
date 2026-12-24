import {vec,clamp,mix,cos,sin} from './shape.js';

// A shallow turned head with a dark annular seat. Orient the recessed
// drive with the local tangent plane instead of the world axes.
export function flushHead(b,g,at,normal,r,k,metal='lockRing'){
  const n=vec(...normal).normalize(),p=vec(...at);
  const a=vec(1,0,0);
  if(Math.abs(n.x)>.924)a.set(0,1,0);
  a.addScaledVector(n,-a.dot(n)).normalize();
  const l=n.clone().cross(a);
  const offset=(d,j=0)=>p.clone().addScaledVector(n,r*d).addScaledVector(a,r*cos(k)*j).addScaledVector(l,r*sin(k)*j).toArray();
  const res=b.micro?13:9;
  b.rod(g,'joint',offset(-.44),offset(.081),1.12*r,1.18*r,res);
  b.rod(g,metal,offset(.072),offset(.216),1.035*r,.89*r,res);
  if(!b.micro&&!b.desk)return;
  b.rod(g,'joint',offset(.19,-.66),offset(.19,.66),r*.104,r*.104,6);
}

export function* retainers(b,g,s,part,point,lo,hi,left,right){
  const fix=(u,v)=>vec(...point(mix(lo,hi,u),mix(left(u),right(u),v)));
  const section=(U,V,e,h=0)=>{
    // Offset both coordinates together at a corner, so adjacent strips
    // share a mitre rather than four tubes overlapping at their ends.
    const d=.002;
    const q=fix(U,V),du=fix(U+d,V).sub(q),dv=fix(U,V+d).sub(q);
    const u=U+(2*U-1)*clamp(e*d/Math.max(du.length(),.00012),-.052,.059);
    const v=V+(2*V-1)*clamp(e*d/Math.max(dv.length(),.00013),-.051,.059);
    const P=fix(u,v);
    const n=fix(u+d,v).sub(P).cross(fix(u,v+d).sub(P)).multiplyScalar(s).normalize();
    return [P.addScaledVector(n,h).toArray(),n.toArray()];
  };
  const width=part===0?.017:part===2?.026:.021;
  for(let j=0;j<4;j++){
    yield;
    const along=(t,e,h)=>j<2?section(t,j,e,h):section(j-2,t,e,h);
    const n=b.flight?9:b.lite?14:22;
    const edge=(m,a,A,h,H)=>{
      b.grid(g,m,n,1,(u,v)=>along(u,mix(a,A,v),mix(h,H,v))[0]);
    };
    // Blackened frame, rubbed lip, brown silicone seal, inner return.
    edge('seal',-.009,.009,-.001,.0073);
    edge('keeper',-.0071,-.0047,.0035,.0053);
    edge('seal',-.0047,.002,.0053,.0061);
    edge('plateLip',.002,.006,.0061,.008);
    edge('surround',.006,width,.008,.005);
    edge('joint',width,width+.0035,.005,-.0007);
    edge('graphite',-.009,-.011,-.001,-.014);
    edge('grey',-.011,.021,-.014,-.0195);
    if(part&& !b.flight){
      edge('gasket',-.0126,-.0081,-.0146,-.0175);
      edge('shutter',.021,.027,-.0195,-.004);
    }
    if(b.flight)continue;
    const a=vec(...along(0,0,0)[0]),z=vec(...along(1,0,0)[0]);
    const count=Math.max(2,Math.round(a.distanceTo(z)/(b.lite?.142:.084)));
    for(let i=0;i<count;i++){
      const u=(i+.5)/count;
      const [p,n]=along(u,(width+.006)*.5,.0067);
      if(part===0&&i===0&&j<2)continue;
      if(part&&b.micro){
        const [inside,N]=along(u,.0064,-.0176);
        flushHead(b,g,inside,N.map(x=>-x),.0045,i*.64+j,'rimDark');
      }
      flushHead(b,g,p,n,part===0?.00367:.00461,i*1.934+j*.753,(j+i)%5?'rimDark':'lockRing');
    }
  }
}
