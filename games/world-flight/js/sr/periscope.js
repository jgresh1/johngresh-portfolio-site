// The pilot's retractable aft-view instrument. A manually raised head
// rides in a sleeve through the moving hatch. The optic uses a second
// eyepoint in the same scene so both engines, fins and lights stay live.
import {T,PI,TAU,cos,sin,vec,mix,group,hoodWidth,hoodPoint,hatchAxis,canopyTravel} from './shape.js';
import {flushHead} from './retainers.js';
const X=5.833,Z=hoodPoint(X,0)[2],bore=.049,rise=.165,hinge=6.738;
const crown=(x,y)=>hoodPoint(x,y/hoodWidth(x))[2];

export function sightRoof(b,g,s,a,c,point,lo,hi,left){
  // Replace the roof strip with a pair of complementary half holes.
  // Use the same top glass edge as the retainer to avoid a thin gap.
  const L=mix(a,c,lo),H=mix(a,c,hi);
  const ceiling=(x,y,v)=>{
    const t=(x-L)/(H-L);
    const w=hoodWidth(x);
    return point((x-a)/(c-a),mix(y/w,left(t),v));
  };
  for(const [x,y]of [[L,X-bore],[X+bore,H]])b.grid(g,'hood',8,8,(u,v)=>ceiling(mix(x,y,u),0,v));
  const n=b.lite||b.flight?16:36;
  b.grid(g,'hood',n,8,(u,v)=>ceiling(X-bore*cos(PI*u),bore*sin(PI*u),v));
  const base=(u,r,h=0,flat=false)=>{
    const x=X+r*cos(PI*u),y=s*r*sin(PI*u);
    return [x,y,(flat?Z:crown(x,y))+h];
  };
  for(const [m,r,R,h,H,f,F]of [
    ['surround',.082,.079,-.004,.0027],['lipSeal',.079,.076,.0026,.0032],['surround',.076,.062,.0032,.0048],
    ['plateLip',.062,.058,.0048,.0064,false,true],['graphite',.058,.051,.0064,.0066,true,true],
    ['joint',.051,.047,.0066,.0031,true,true],['seal',.047,.047,.0031,-.031,true,true],
    ['surround',.049,.055,-.031,-.025,true,true],['surround',.055,.056,-.025,-.004,true,false]]){
    b.grid(g,m,n,1,(u,v)=>v?base(u,R,H,F):base(u,r,h,f));
  }
  if(!b.flight)for(let i=0;i<6;i++)flushHead(b,g,base((i+.5)/6,.068,.00396),[0,.212*s,1],.00364,i*1.74,'plateLip');
}

export function aftOptic(b,g){
  const root=group(g,'Rear-view periscope',X,0,Z);
  const tube=group(root,'Periscope head');
  const ring=(group,m,profile,num=b.lite||b.flight?32:58)=>{
    const geo=new T.LatheGeometry(profile.map(([z,r])=>new T.Vector2(r,z)),num);
    b.add(group,m,geo.rotateX(PI/2));
  };
  // Coaxial barrel and ribbed clamping nut immediately below the roof.
  ring(root,'graphite',[[-.086,.047],[-.084,.058],[-.074,.060],[-.042,.06],[-.034,.055],[-.022,.055],[-.015,.066],[-.009,.064],[-.009,.053],[-.028,.046],[-.086,.047]]);
  const sleeve=group(tube,'Sliding barrel',0,0,-.063);
  // (in the game the lowered barrel and its eyepiece would hang in the middle of the pilot's view)
  if(!b.flight&&!b.near)ring(sleeve,'steel',[[-.181,.039],[-.164,.043],[-.144,.043],[-.137,.044],[-.004,.044],[0,.043]]);
  ring(tube,'joint',[[-.07,.044],[-.066,.046],[-.062,.046],[-.06,.044]]);
  // Aft-facing aperture. The edge of the tube turns down into the
  // aperture instead of allowing the outside cylinder through the glass.
  const slot=.723;
  const at=(z,a,r)=>[r*cos(a),r*sin(a),z];
  b.grid(tube,'graphite',b.lite?28:57,1,(u,v)=>at(mix(-.065,.005,v),mix(slot,TAU-slot,u),.0459));
  for(const z of [-.061,-.001])b.grid(tube,'lockRing',18,1,(u,v)=>at(z+.006*v,mix(-slot,slot,u),.0459));
  for(const s of [-1,1])b.grid(tube,'seal',1,1,(u,v)=>at(mix(-.055,-.001,u),s*slot,.0459-.005*v));
  const lens=(x,d=0)=>(u,v)=>[x+d*sin(PI*u)*sin(PI*v),.0589*(u-.5),-.055+.054*v];
  b.grid(tube,'joint',1,1,lens(.029));
  b.grid(tube,'glazing',14,14,lens(.031,.00186));
  for(const s of [-1,1]){
    const y=s*.0295;
    b.rod(tube,'plateLip',[.032,y,-.055],[.032,y,-.001],.0023);
    b.rod(tube,'plateLip',[.033,-.030,-.028+s*.026],[.033,.030,-.028+s*.026],.0025);
  }
  for(const [m,r,R]of [['joint',.023,.0214],['nickel',.0205,.018],['haze',.017,.0168]]){
    const x=m==='joint'?.0305:m==='nickel'?.0312:.0318;
    b.rod(tube,m,[x-.0015,0,-.028],[x,0,-.028],r,R,32);
  }
  ring(tube,'plateLip',[[.004,.044],[.0068,.053],[.009,.053],[.01,.049]]);
  ring(tube,'mag',[[.009,.05],[.0105,.046],[.0119,.043],[.012,.038],[.0117,0]]);
  if(!b.flight&&!b.near){
    for(let i=0;i<6;i++){
      const a=i*TAU/6,spot=at(.01186,a,.0394);
      flushHead(b,tube,spot,[0,0,1],.00246,1.373*i,'lockRing');
    }
    for(const [z,r]of [[-.127,.0445],[-.12,.0446],[-.015,.0446]])ring(sleeve,'iron',[[z-.0009,.043],[z,r],[z+.00096,.044]]);
    // Fixed eyepiece, knurled grip and a rubber eye cup in the cabin.
    b.rod(root,'forged',[0,0,-.154],[0,0,-.086],.052,.049,34);
    b.rod(root,'joint',[0,0,-.167],[0,0,-.151],.044,.052,34);
    const center=[0,0,-.132];
    const view=x=>[x,0,-.132-.235*x];
    b.rod(root,'black',center,view(.066),.036,.033,26);
    b.rod(root,'mag',view(.06),view(.074),.033,.033,27);
    b.rod(root,'rubber',view(.074),view(.089),.033,.038,28);
    b.rod(root,'haze',view(.088),view(.0895),.025,.025,28);
    for(let i=0;i<38;i++){
      const a=i*TAU/38;
      b.rod(root,'lockRing',at(-.077,a,.0599),at(-.047,a,.0599),.0016,.0016,5);
    }
    for(const s of [-1,1]){
      b.rod(root,'steel',[0,s*.051,-.059],[0,s*.091,-.059],.0065);
      b.rod(root,'rubber',[0,s*.077,-.059],[0,s*.108,-.059],.009,.012);
    }
  }
  return (lift,angle)=>{
    tube.position.z=rise*lift;
    sleeve.scale.z=.456+.544*lift;
    tube.rotation.z=angle;
  };
}

export function opticPose(v,p,aspect){
  const at=vec(X,0,Z+rise-.028);
  if(v.lookAft){
    const angle=v.lookAngle||0;
    const eye=at.clone().addScaledVector(vec(cos(angle),sin(angle),0),.063);
    const arm=vec(-12*cos(angle),-12*sin(angle),.305);
    return [eye.sub(arm).toArray(),arm.toArray(),aspect<.85?11.1:9.4,aspect<.85?51:31,true];
  }
  at.z=Z+.066;
  const axis=hatchAxis(hinge);
  at.sub(axis).applyAxisAngle(vec(0,1,0),(p?.canopy||0)*canopyTravel).add(axis);
  return [at.toArray(),[.832,-1,.514],.671,23,false,.449];
}
