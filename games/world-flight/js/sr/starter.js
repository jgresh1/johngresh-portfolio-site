import {T,group,vec,TAU,rad,sin,cos,mix,circular} from './shape.js';
import {slotted} from './plates.js';

// The nominal 15 by 30 inch cover straddles the nacelle keel. It is
// detachable, with no hinge. Both removable halves share one pattern.
export const socketX=4.614;
export const aperture={a:socketX-.381,c:socketX+.381,arc:.1905/rad(socketX)};
export function openPad(v,index){
  return v.mode==='exterior'&&v.sub==='finish'&&v.study==='starter'&&v.unit===index&&v.uncovered;
}
export function starterLid(b,g,half){
  const {a,c,arc}=aperture;
  const cover=group(g,'Starter cover');
  const skin=(x,t,h=0)=>{
    const r=rad(x)+h;
    return [x,half*sin(t)*r,-cos(t)*r];
  };
  const l=.00178,r=.00182,k=arc-.00191;
  const A=a+l,C=c-r;
  const m=b.micro?18:10,n=b.micro?8:5;
  b.sheet(cover,'cowl',half,n,m,(u,v)=>skin(mix(A,C,u),v*k,.00018));
  b.grid(cover,'joint',n,1,(u,v)=>skin(mix(A,C,u),k,-.0028+.003*v));
  for(const X of [A,C])b.grid(cover,'joint',m,1,(u,v)=>skin(X,u*k,-.0028+.003*v));
  // The fixed flange is exposed after removal. The empty fastener holes
  // are at the same positions as the seated screws on the outer plate.
  for(let j=0;j<3;j++){
    const point=(u,dt,h)=>j===0?skin(mix(a,c,u),arc-dt,h):
      skin(j===1?a+dt:c-dt,(arc-.031)*u,h);
    const steps=j===0?n:m;
    for(const [material,w,W,d,D]of [
      ['joint',-.006,.031,-.0034,-.0034],['mag',.001,.028,-.0031,-.0031],
      ['forged',.028,.031,-.0031,-.0041],['plateLip',.031,.031,-.0034,-.023],
      ['mag',.031,.037,-.022,-.026],['seal',.037,.035,-.026,-.031]
    ])b.grid(g,material,steps,1,(u,v)=>point(u,mix(w,W,v),mix(d,D,v)));
  }
  const screw=(x,t,phase)=>{
    const O=vec(...skin(x,t,.00018)),dx=.00032;
    const u=vec(...skin(x+dx,t,.00018)).sub(O).normalize();
    const N=vec(...skin(x,t,1.00018)).sub(O).normalize();
    N.addScaledVector(u,-u.dot(N)).normalize();
    slotted(b,cover,O,u,N,.0053,phase,.00021);
    const at=d=>O.clone().addScaledVector(N,-d).toArray();
    b.rod(g,'keeper',at(.004),at(.00289),.0067,.0064,12);
    b.rod(g,'joint',at(.003),at(.00271),.0046,.0046,12);
  };
  for(let j=0;j<16;j++)screw(mix(A+.014,C-.014,j/15),k-.015,2.96*sin(j*17.4+half*.94));
  for(const X of [A+.014,C-.014]){
    for(let i=1;i<4;i++)screw(X,(k-.015)*i/4,sin(X*20+i)*3.1);
    if(half>0)screw(X,0,X*4);
  }
  return cover;
}

// The stationary housing carries the three locating pins. Only the
// splined coupling turns when the starter is engaged. The external
// cart itself is omitted for a clear sightline down the bore.
export function starterPad(b,root,datum){
  const pad=group(root,'J58 starter pad',socketX-datum,0,0),n=b.micro?96:48;
  const coupling=group(pad,'Starter drive');
  const g=pad;
  // Positive depth extends down towards the mechanic.
  const at=(q,r,z)=>[r*cos(q),r*sin(q),-z];
  const ring=(m,a,d,r,R=r,N=n)=>b.rod(g,m,[0,0,-a],[0,0,-d],r,R,N);
  const wall=(m,a,d,r,R=r,h=g)=>b.grid(h,m,n,1,(u,v)=>at(u*TAU,mix(r,R,v),mix(a,d,v)));
  // Cast foot and neck. The inside shoulder stops below the deepest
  // tooth, leaving an uninterrupted path for the external drive.
  ring('cast',.591,.671,.076,.068);
  ring('mag',.664,.697,.069,.066);
  ring('steel',.688,.697,.074);
  wall('cast',.697,.818,.061,.071);
  ring('forged',.712,.716,.064,.066);
  ring('forged',.758,.769,.071);
  wall('steel',.817,.817,.071,.072);
  wall('mag',.817,.841,.072,.108);
  wall('gasket',.841,.845,.11);
  wall('seal',.845,.845,.11,.108);
  wall('forged',.841,.841,.108,.11);
  wall('forged',.845,.855,.108,.115);
  wall('keeper',.855,.861,.115,.115);
  wall('titanium',.861,.863,.115,.112);
  wall('mag',.863,.863,.112,.083);
  wall('forged',.863,.857,.083,.077);
  wall('iron',.857,.857,.077,.051);
  wall('joint',.857,.86,.051,.049);
  wall('steel',.86,.865,.049,.047);
  wall('machined',.865,.865,.047,.042);
  wall('blued',.865,.863,.042,.041);
  wall('joint',.863,.858,.041);
  wall('joint',.858,.858,.041,.0399);
  for(const r of [.059,.075,.099,.112]){
    const z=r>.08?-.863:-.857;
    b.add(g,r>.08?'plateLip':'keeper',new T.TorusGeometry(r,.00076,6,n).translate(0,0,z));
  }
  // Annular thrust ledge, closed bottom and a central dimple. Model
  // each spline as a constant section with a small entrance chamfer.
  const turn=(...args)=>wall(...args,coupling);
  turn('keeper',.858,.8623,.0401,.0401);
  turn('steel',.8623,.8623,.0401,.0387);
  turn('blued',.8623,.8598,.0387,.0381);
  turn('iron',.8598,.804,.0381,.0381);
  turn('sooted',.804,.8,.0381,.0362);
  turn('blackPaint',.8,.8,.0362,.0129);
  turn('plateLip',.8,.802,.0129,.0101);
  turn('lockRing',.802,.802,.0101,.0068);
  turn('joint',.802,.796,.0068,.0045);
  b.rod(coupling,'joint',[0,0,-.795],[0,0,-.796],.0046,.0046,24);
  const shape=[[-.085,.03811],[-.067,.035],[-.052,.03391],[.052,.03391],[.067,.035],[.085,.03811]];
  circular(24,(q,index)=>{
    const strand=(i,t,z)=>{
      const [a,r]=shape[i];
      return at(q+a,mix(r,.03814,t),z);
    };
    // The ends break the reflected highlights at very small angles.
    b.grid(coupling,'blued',5,1,(u,v,i)=>strand(i,.65*(1-v),.805+v*.004));
    b.grid(coupling,'fastCap',5,2,(u,v,i)=>strand(i,0,.809+v*.038));
    b.grid(coupling,'steel',5,1,(u,v,i)=>strand(i,0,.847+v*.0118));
    b.grid(coupling,index%5?'machined':'nickel',5,1,(u,v,i)=>strand(i,.39*v,.8588+v*.00154));
    b.grid(coupling,'titanium',5,1,(u,v,i)=>strand(i,.39+.61*v,.86034-.00025*v));
  });
  circular(3,q=>{
    const v=h=>at(q,.071,h);
    for(const [m,a,z,r,R]of [['joint',.856,.861,.016,.016],['steel',.861,.865,.015,.014],
      ['keeper',.865,.87,.012,.012],['machined',.87,.897,.0101,.0101],
      ['titanium',.897,.908,.0101,.0025],['steel',.908,.9088,.0025,.0011]]){
      b.rod(g,m,v(a),v(z),r,R,b.micro?30:14);
    }
  },.25);
  circular(12,(q,i)=>{
    b.bolt(g,at(q,.091,.863),[0,0,-1],.0056,i%3?'steel':'keeper');
    if(b.micro){
      b.bolt(g,at(q,.0669,.697),[0,0,-1],.0046,'steel');
      b.join(g,'forged',at(q,.06,.699),at(q,.069,.814),.005,.009,[cos(q),sin(q),0]);
    }
  });
  return {pad,coupling};
}
