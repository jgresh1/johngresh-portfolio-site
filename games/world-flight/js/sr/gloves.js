// Pressure gloves, articulated sleeves and a two-link elbow solution.
// The wrist is driven by the real grip. The elbow flexes away from the
// harness and the shoulder stays seated through all input combinations.
import {T,vec,group,PI,TAU,sin,cos,mix,clamp,blend,sample} from './shape.js';
import {handPose} from './pose.js';
const down=vec(0,0,-1);
function finger(b,g,knuckles,R){
  const curve=new T.CatmullRomCurve3(knuckles.map(a=>vec(...a)));
  const n=b.flight?5:b.lite?9:16;
  const axis=curve.computeFrenetFrames(n,false);
  const point=(k,a,d=0)=>{
    const t=k/n;
    const r=R*(1.135-.299*t+.026*cos(18*t)+.063*sin(a*2+2*t))+d;
    return curve.getPointAt(t).addScaledVector(axis.normals[k],cos(a)*r).addScaledVector(axis.binormals[k],sin(a)*r).toArray();
  };
  b.grid(g,'leather',n,b.flight?6:11,(u,v,k)=>point(k,TAU*v),true);
  b.bead(g,'leather',knuckles.at(-1),R*.871);
  if(!b.flight){
    for(const a of [.144,3.251])b.grid(g,'gaiter',n,1,(u,v,k)=>point(k,a+v*.086,.00042));
    for(const k of [Math.floor(n*.286),Math.floor(n*.682)])
      b.grid(g,'lining',1,9,(u,v)=>blend(point(k,TAU*v,.0005),point(k+1,TAU*v,.0005),u*.378));
  }
}
function stickGlove(b,g){
  // The fingers curl round the front. The thumb reaches under the hat,
  // leaving the push-to-talk and trim buttons above the knuckles.
  b.bead(g,'leather',[.015,.044,.282],.046,[1.305,.654,1.225]);
  b.bead(g,'leather',[.046,.065,.277],.042,[.977,.837,1.061]);
  for(let j=0;j<4;j++){
    const z=.245+j*.024,x=-.004-j*.006;
    finger(b,g,[[.025,.041,z],[x-.029,.047,z+.002],[x-.055,.027,z],[x-.061,-.005,z+.002],[x-.045,-.033,z+.004],[x-.017,-.045,z+.008]],j===0?.0116:.0126);
  }
  finger(b,g,[[.042,.054,.294],[.045,.016,.32],[.029,-.004,.345],[.009,-.01,.369]],.0166);
  if(!b.flight){
    for(const j of [-1,0,1])b.wire(g,'lining',[[.058,.076,.282+j*.019],[.032,.074,.282+j*.021],[-.013,.068,.285+j*.021]],.0019,6);
    b.cover(g,'gaiter',[.022,.071,.272],[.053,.009,.067],.004,[.065,-.073,.115]);
    b.cover(g,'lining',[.023,.076,.279],[.021,.005,.036],.002,[.05,-.05,.119]);
  }
}
function throttleGlove(b,g){
  b.bead(g,'leather',[.006,.003,.04],.049,[1.264,1.034,.661]);
  b.bead(g,'leather',[.045,.002,.034],.04,[1.01,1.157,.911]);
  for(let j=0;j<4;j++){
    const y=(j-1.5)*.022;
    finger(b,g,[[.023,y,.051],[-.027,y,.055],[-.05,y,.037],[-.058,y,.01],[-.053,y,-.013],[-.034,y,-.027]],j?.0122:.011);
  }
  finger(b,g,[[.047,.017,.039],[.038,.047,.021],[.039,.056,-.007],[.018,.056,-.02]],.017);
  if(!b.flight){
    for(let j=0;j<3;j++)b.wire(g,'gaiter',[[.055,.019*j-.02,.06],[.019,.02*j-.021,.072],[-.021,.019*j-.02,.067]],.0017,5);
    b.cover(g,'lining',[.048,-.006,.071],[.027,.053,.009],.004,[0,.147,0]);
  }
}
export function pilotArm(b,body,s,sleeve){
  const upper=group(body,'Upper sleeve'),lower=group(body,'Lower sleeve');
  const hand=group(body,s===1?'Stick glove':'Throttle glove');
  const joint=group(body,'Flexible elbow');
  const shoulder=vec(s>0?-.206:-.171,.175*s,.708);
  const L=s===1?.264:.248,R=s===1?.231:.189;
  if(s===1)stickGlove(b,hand);else throttleGlove(b,hand);
  const cuff=s===1?vec(.061,.081,.273):vec(.071,.001,.051);
  sleeve(b,upper,[[0,0,.008],[.014,.009*s,-L*.38],[0,0,-L]],[.068,.083,.077,.067]);
  sleeve(b,lower,[[0,0,0],[-.006,.012*s,-R*.453],[0,0,-R]],[.065,.069,.059,.048]);
  b.bead(joint,'pressure',[0,0,0],.069,[1.024,.998,1.009]);
  b.bead(upper,'pressure',[0,0,-.016],.075,[1.06,1,.974]);
  for(const [m,w,r,h]of [['lining',.045,.057,.052],['gaiter',.028,.058,.006],['knit',.041,.058,.017],['titanium',.029,.054,.035]]){
    b.rod(lower,m,[0,0,-R+w],[0,0,-R+w-h],r,r*.986,22);
  }
  if(!b.flight){
    b.cover(lower,'gaiter',[0,.052*s,-R+.036],[.037,.011,.031],.004);
    b.rod(lower,'nickel',[0,.056*s,-R+.036],[0,.061*s,-R+.036],.0067);
    b.grid(upper,'knit',2,34,(u,v)=>{
      const a=TAU*v;
      return [.014+.083*cos(a),.009*s+.083*sin(a),-.101-u*.014];
    },true);
    // Stitched panel on the outside of the shoulder.
    const at=(u,v,r=.092)=>[.014+r*sin(u-.5),s*(.009+r*cos(u-.5)),-.136+.052*v+.002*sin(8*u)];
    b.grid(upper,s<0?'shoulder':'knit',16,6,(u,v)=>at(u,v));
    for(const k of [0,1]){
      b.wire(upper,'knit',sample(13,u=>at(u,k)),.00177,6,16);
      b.wire(upper,'knit',sample(6,v=>at(k,v)),.00177,6,7);
    }
    if(s>0)b.grid(upper,'pressure',14,3,(u,v)=>at(.042+.92*u,.694+.309*v,.0941));
  }
  const wrist=vec(),axis=vec(),elbow=vec(),bend=vec(),v=vec();
  const pole=s===1?vec(.69,.795,-.92):vec(.686,-.703,-.311);
  const aim=(obj,a,b,l)=>{
    obj.position.copy(a);v.subVectors(b,a);
    obj.scale.z=v.length()/l;obj.quaternion.setFromUnitVectors(down,v.normalize());
  };
  function update(p){
    handPose(hand,p,s);
    wrist.copy(cuff).applyQuaternion(hand.quaternion).add(hand.position);
    axis.subVectors(wrist,shoulder);
    const d=Math.max(.005,axis.length());
    axis.normalize();
    const reach=clamp((L*L-R*R+d*d)/(2*d),.015,L);
    bend.copy(pole).addScaledVector(axis,-pole.dot(axis)).normalize();
    elbow.copy(shoulder).addScaledVector(axis,reach).addScaledVector(bend,Math.sqrt(Math.max(0,L*L-reach*reach)));
    joint.position.copy(elbow);
    aim(upper,shoulder,elbow,L);aim(lower,elbow,wrist,R);
  }
  return {hand,upper,lower,wrist,elbow,update};
}
