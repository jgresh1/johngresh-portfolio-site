// Blackbird master surfaces. Metres from the boom tip, aft / right / up.
// The datum runs through the chine. The skin, pressure shells, wheel wells,
// hinges, structures and inspection targets all use these same stations.
import * as T from 'three';
import {pin} from './machining.js';
import {flushBatch,flushSteps,queueGeometry} from './batch.js';
import {mix,vec,group,surface,rings,Shop,PI,TAU,cos,sin,decal} from '../lab/metal.js';
export {T,mix,vec,group,surface,rings,PI,TAU,cos,sin,decal};
export const CG=[20.1,0,.33], ground=-2.12, sides=[-1,1], D=PI/180;
export const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x));
export const ease=x=>clamp(x)**2*(3-2*clamp(x));
export const step=(a,b,x)=>ease((x-a)/(b-a));
export const blend=(a,b,t)=>a.map((x,k)=>mix(x,b[k],t));
export const delta=(a,b)=>b.map((x,k)=>x-a[k]);
export const plus=(a,b)=>b.map((x,k)=>x+a[k]);
export const around=(x,r,a)=>[x,r*cos(a),r*sin(a)];
export const sample=(n,fn)=>Array.from({length:n+1},(_,i)=>fn(i/n,i));
export const circular=(n,fn,offset=0)=>{for(let i=0;i<n;i++)fn(TAU*(i+offset)/n,i)};
export const lineAt=(a,b,k)=>a.map((x,i)=>x+k*(b[i]-x));
export function at(t,nodes,k=1){
  if(t<=nodes[0][0])return nodes[0][k];
  for(let i=1;i<nodes.length;i++){
    const a=nodes[i-1],b=nodes[i];
    if(t<=b[0])return mix(a[k],b[k],(t-a[0])/(b[0]-a[0]));
  }
  return nodes.at(-1)[k];
}
// Monotone cubic for the silhouette. Stops at a local extremum so a flat
// run (parallel chines, fuel section) never grows a spurious waist.
export function fair(nodes,k){
  const a=nodes.map(r=>r[0]),b=nodes.map(r=>r[k]),n=b.length-1;
  const d=b.slice(1).map((v,i)=>(v-b[i])/(a[i+1]-a[i]));
  const s=b.map((v,i)=>!i?d[0]:i===n?d[i-1]:d[i-1]*d[i]<=0?0:2/(1/d[i-1]+1/d[i]));
  return t=>{
    if(t<=a[0])return b[0];
    if(t>=a[n])return b[n];
    let i=0;while(t>a[i+1])i++;
    const h=a[i+1]-a[i],q=(t-a[i])/h;
    return mix(b[i],b[i+1],q*q*(3-2*q))+h*q*(1-q)*((1-q)*s[i]-q*s[i+1]);
  };
}
// x, half breadth, upper crown (without glazing), keel depth, edge rise,
// width of the centre body at the inflection into the chine
export const loft=[
  [1.02,.036,.041,.043,-.095,.032],[1.27,.176,.102,.094,-.082,.13],
  [1.95,.505,.278,.212,-.076,.35],[2.85,.848,.426,.324,-.059,.53],
  [3.94,1.15,.565,.425,-.036,.71],[4.83,1.326,.658,.478,-.018,.795],
  [5.83,1.497,.761,.515,-.009,.861],[7.2,1.656,.953,.545,-.002,.91],
  [8.6,1.764,1.108,.556,0,.951],[10.4,1.828,1.117,.556,0,.97],
  [11.9,1.846,1.117,.552,0,.975],[16.51,1.846,1.117,.552,.004,.98],
  [19.2,1.846,1.117,.552,.035,.99],[23.6,1.846,1.117,.552,.088,1.04],
  [26.8,1.846,1.098,.549,.153,1.016],[28.7,1.846,1.045,.506,.212,.962],
  [29.2,1.846,1.029,.45,.224,.931],[29.9,1.61,.925,.337,.251,.866],
  [30.6,1.152,.763,.23,.316,.746],[31.34,.632,.515,.14,.412,.523],
  [32.17,.381,.258,.097,.52,.324],[32.65,.198,.122,.063,.563,.172],
  [32.74,.119,.064,.045,.573,.102]
];
export const [mould,crown,keel,chZ,beam]=[1,2,3,4,5].map(k=>fair(loft,k));
// Behind the inboard elevon's hinge the body is a round, evenly tapering cone. Beside it lies a thin fixed strip that
// fills the space to the elevon's root (y = .988) and ends in a raked edge of its own. Ahead of the hinge the wing's
// broad fillet gives way to the same section over two metres.
export const rootStart=29.353228,rootEnd=31.06;
const round=fair([[26,.76],[28.2,.75],[29.353,.725],[30,.66],[30.6,.585],[31.34,.475],[32.17,.32],[32.65,.19],[32.74,.119]],1);
export const breadth=x=>x>rootStart?girth(x):Math.min(mould(x),Math.max(.988,(29.619-x)/.269));
export const rootEdge=x=>Math.min(.988,.988-(x-30.55)/.8);
// The strip has the height of the elevon beside it and thins out towards its own trailing edge.
const ledge=(x,y,t)=>{
  const h=.097-.034*step(29.34,30.592,x),f=x>29.8?clamp((30.55+.8*(.988-Math.min(.988,y))-x)/.6):1;
  return .2191+t*mix(.004,h,1-(1-f)**2);
};
// The cone's half height and the height of its axis. The loft bends at each of its stations; a mean over 0.7 m takes the
// waves out of the long highlights.
const evened=f=>x=>{
  const h=.35*(1-step(31,32,x));
  return h?(f(x-h)+f(x+h)+2*(f(x-h*.5)+f(x+h*.5)+f(x)))/8:f(x);
};
const halfUp=evened(x=>(crown(x)+keel(x))*.5),axisUp=evened(x=>chZ(x)+(crown(x)-keel(x))*.5),girth=evened(round);
// Where the cone meets the strip: the last angle of the cone, then the three points of a fillet that leaves the cone
// along its tangent and runs out level. Two and a half metres ahead of the hinge it leaves the cone high up and is half a
// metre wide, much as the wing's own fillet is there; towards the hinge it draws together.
let lastRoot=[];
function rootFillet(x,t){
  if(lastRoot[0]===x&&lastRoot[1]===t)return lastRoot[2];
  const W=girth(x),mid=axisUp(x),half=halfUp(x),wide=1-step(26.4,29.353,x);
  const r=.17*(1-step(29.9,31,x))+.006,e=ledge(x,W,t);
  const a=mix(Math.asin(clamp((t*(e-mid)+r)/half,-.93,.985)),t>0?.72:1.08,wide),s=Math.sin(a),c=Math.cos(a);
  const y0=W*c,z0=mid+t*half*s,y1=Math.max(.01,y0+W*s*Math.abs(z0-e)/(half*c));
  const q={W,mid,half,a,y0,z0,y1,y2:y1+mix(r,.5,wide),e};
  lastRoot=[x,t,q];return q;
}
// v from 0 at `inner` to 1 at the elevon's root; A and B are the shares taken by the cone and by the fillet.
export function tailSection(x,v,t,inner=0,A=.6,B=.82){
  const q=rootFillet(x,t);
  if(A&&v<=A){
    const a=mix(Math.acos(Math.min(1,inner/q.W)),q.a,v/A);
    return [q.W*Math.cos(a),q.mid+t*q.half*Math.sin(a)];
  }
  if(v<=B){
    const k=(v-A)/(B-A),y=(1-k)**2*q.y0+2*k*(1-k)*q.y1+k*k*q.y2;
    return [y,mix(ledge(x,y,t),q.z0,(1-k)**2)];
  }
  const y=mix(q.y2,Math.max(q.y2,rootEdge(x)),(v-B)/(1-B));
  return [y,ledge(x,y,t)];
}
export const tailCone=(x,v,t,inner=0)=>{
  const W=girth(x),a=mix(Math.acos(Math.min(1,inner/W)),0,v);
  return [W*Math.cos(a),axisUp(x)+t*halfUp(x)*Math.sin(a)];
};
function tailZ(x,y,t){
  const q=rootFillet(x,t);
  if(x>rootEnd||y<=(q.a<0?q.W:q.y0))return q.mid+t*q.half*Math.sqrt(Math.max(0,1-(y/q.W)**2));
  if(y>=q.y2)return ledge(x,y,t);
  let a=0,b=1;
  for(let i=0;i<14;i++){const k=(a+b)*.5;(1-k)**2*q.y0+2*k*(1-k)*q.y1+k*k*q.y2<y?a=k:b=k}
  return mix(ledge(x,y,t),q.z0,(1-a)**2);
}
const tailShare=(x,y)=>{
  const o=step(.988,1.846,y);
  return step(mix(26.8,27.81,o),mix(29,29.108,o),x);
};
// (the forward side of the change, for a skin that follows the section round)
export function tailBlend(x,v,t,inner=0,A,B){
  const [y,z]=tailSection(x,v,t,inner,A,B),k=tailShare(x,y);
  return [y,k<1?mix(loftZ(x,y,t),z,k):z];
}
// A broad gently convex underside, pinched leading edge and strongly
// cambered shoulders. Meet the inner wing with an actual thickness.
export function bodyZ(x,y,top=1){
  if(x<=26.8)return loftZ(x,y,top);
  const Y=Math.abs(y),k=x>rootStart?1:tailShare(x,Y);
  return k>=1?tailZ(x,Y,top):mix(loftZ(x,y,top),tailZ(x,Y,top),k);
}
function loftZ(x,y,top){
  const w=mould(x),u=clamp(Math.abs(y)/w),z=chZ(x);
  const feather=(mix(.017,.119,step(16.495,17.593,x))+.102*step(20.43,22.03,x)*(1-step(23.252,24.62,x)))*(1-step(27.97,30.5,x));
  const h=feather*step(1.03,2.8,x)*Math.pow(u,2);
  if(top<0)return z-keel(x)*(1-u*u)**.83-h*.84;
  const t=Math.abs(y)/beam(x);
  let c=(Math.exp(-.986*t*t)-Math.exp(-.986*(w/beam(x))**2))/(1-Math.exp(-.986*(w/beam(x))**2));
  c=mix(c,Math.max(0,1-u*u)**.81,.86*(1-step(2.4,6,x))+.90*step(29.1,31.1,x));
  return z+c*crown(x)+h;
}
// Where the pressure cabin meets the lifting covers. Points on the glass,
// retainer and sill derive from the same aperture.
export const hoodBreak=[4.68,5.403,5.455,6.738,6.861,7.772,8.498];
const rim=[
 [4.68,.011,.638],[4.806,.147,.755],[5.403,.497,1.164],[5.62,.511,1.226],
 [6.28,.505,1.264],[6.805,.472,1.282],[7.36,.449,1.277],[7.772,.425,1.247],
 [8.158,.27,1.174],[8.498,.012,1.106]
];
const rw=fair(rim,1),rh=fair(rim,2);
export const hoodWidth=x=>x<4.68||x>8.498?0:rw(x);
// Both forward panes are planar. A short formed titanium return between
// the glass and the sill lets the outer chine retain its original loft.
export function windshieldZ(x,y){return 1.210+.798*(x-5.403)-1.258*Math.abs(y)}
function windshield(x,y,w,s){
  const X=Math.min(x,5.403);
  const rise=windshieldZ(X,0)+(x>X?rh(x)-rh(X):0);
  const land=clamp(.041+.759*(X-4.804),0,Math.min(.455,w*.94));
  if(y<=land)return rise-1.258*y;
  const start=rise-1.258*land,end=s,d=w-land;
  const k=clamp((y-land)/d);
  return mix(start,end,k*k*(3-2*k))-1.258*d*k*(1-k)**2+.934*d*k*k*(1-k);
}
export function hoodPoint(x,u){
  const w=rw(x),a=Math.abs(u),y=w*u;
  const s=bodyZ(x,w),cap=Math.max(s+.002,rh(x)),t=Math.min(1,a);
  const arch=mix(1-t**1.43,(1-.678*t**1.84-.322*t**5.2),step(5.41,5.72,x));
  const curved=s+(cap-s)*arch;
  if(x>5.54)return [x,y,curved];
  const edge=windshield(x,t*w,w,s);
  return [x,y,mix(edge,curved,step(5.403,5.54,x))];
}
// The hinge sits on the dorsal bridge, above the crew bulkhead.
// Share the pivot with the optical eyepoint as well as both hatch halves.
export const hatchAxis=end=>vec(end,0,hoodPoint(end,0)[2]);
export const canopyTravel=1.063;
// Coordinate frame of an inlet, positive x aft (x=0 at cowl lip).
export const mountAngle=.028,unitX=18.39,unitY=4.217,unitZ=.131,unitEnd=11.44;
// Draw the duct on its own axis, then make the bend in the diffuser.
// The forward axis is 5.6° down and 3.2° inboard relative to the aircraft.
// The downstream J58 station, wing box and ejector stay on the aft datum.
const droop=5.6*D-mountAngle,toe=3.2*D,bendAt=1.935,straight=3.338,run=straight-bendAt;
const ca=cos(droop),cb=cos(toe),sa=sin(droop),sb=sin(toe);
const slope=x=>clamp((straight-x)/run);
const arm=x=>x<bendAt?x-(bendAt+straight)*.5:-((straight-x)**2)/(2*run);
export function inletPoint(s,x,y=0,z=0){
  if(x>=straight)return [x,y,z];
  const h=arm(x),f=slope(x),a=droop*f,r=s*toe*f;
  return [x+(ca*cb-1)*h-cos(a)*sin(r)*y-sin(a)*z,
    s*sb*h+cos(r)*y,sa*cb*h+cos(a)*z-sin(a)*sin(r)*y];
}
export const nacelle=(s,x,y=0,z=0)=>{
  const [X,Y,Z]=inletPoint(s,x,y,z);
  return [unitX+X*cos(mountAngle)-Z*sin(mountAngle),s*unitY+Y,unitZ+X*sin(mountAngle)+Z*cos(mountAngle)];
};
export function rigidNose(root,s,name){
  const g=group(root,name,...inletPoint(s,0));
  g.rotation.set(0,-droop,s*toe,'YZX');g.userData.inlet=true;
  return g;
}
// All annular ribs, pressure taps and panel beads follow the same normal
// plane. The translating barrel and rotary gate ride rigid transforms.
export function curveBay(b,unit,s){
  const collect=g=>{
    if(g.userData.inlet)return;
    const items=b.bins.get(g);
    if(items)for(const pieces of items.values())for(const {pos,normal}of pieces){
      for(let i=0;i<pos.length;i+=3){
        const x=pos[i];
        if(x>=straight)continue;
        const f=slope(x),a=droop*f,r=s*toe*f;
        const [X,Y,Z]=inletPoint(s,x,pos[i+1],pos[i+2]);
        pos[i]=X;pos[i+1]=Y;pos[i+2]=Z;
        const m=normal[i],n=normal[i+1],k=normal[i+2],u=m*cos(r)-n*sin(r);
        normal[i]=u*cos(a)-k*sin(a);normal[i+1]=m*sin(r)+n*cos(r);normal[i+2]=u*sin(a)+k*cos(a);
      }
    }
    for(const ch of g.children)collect(ch);
  };
  collect(unit);
}
export function podGroup(root,s,name='Nacelle'){
  const g=group(root,name,unitX,s*unitY,unitZ);g.rotation.y=-mountAngle;return g;
}
export const cowlTable=[[0,.759],[.064,.782],[.294,.814],[.91,.856],[1.72,.884],[3.39,.904],[5.1,.934],[7.61,.967],[9.18,.971],[9.93,.961],[10.24,.954],[10.4,.943],[11.44,.808]];
export const rad=fair(cowlTable,1);
export const lipShift=(a,x)=>(-.011*sin(a)+.016*cos(2*a))*(1-step(.03,.55,x));
export const wingStart=1.846, innerEnd=3.84, outerStart=4.69,span=8.47;
const sweepFront=fair([[outerStart,18.48],[5.02,18.5],[5.245,18.97],[5.64,20.27],[5.905,21.78],[6,23.21],[6.045,24.225]],1);
const tipFront=fair([[6.045,24.225],[8.07,28.033],[8.275,28.263],[8.4,28.52],[8.458,28.762],[8.47,28.879]],1);
const tipBack=fair([[8.04,29.671],[8.23,29.476],[8.39,29.21],[8.466,28.978],[8.47,28.88]],1);
export function forecast(y){
  const a=Math.abs(y);
  if(a<4)return Math.min(19.318,16.518+(a-1.846)*1.909);
  if(a<6.045)return sweepFront(a);
  return tipFront(a);
}
export function aft(y){
  const a=Math.abs(y);
  if(a<4)return a<2.65?31.488-.256*a:30.809-2.143*(a-2.65);
  if(a<5.58)return 30.34+1.84*(a-5.58);
  return a<8.04?30.34-.272*(a-5.58):tipBack(a);
}
export const hinge=y=>Math.abs(y)<4?29.63-.269*Math.abs(y):28.76-.056*(Math.abs(y)-5.58);
export function wingZ(x,y,t){
  const a=Math.abs(y),u=clamp((x-forecast(a))/(aft(a)-forecast(a)));
  const inner=a<4;
  const rise=inner?chZ(Math.min(29,x)):(.017*(x-18.54)-.065-.031*(a-5.22));
  const peak=inner?.178+.023*step(21.11,22.03,x)*(1-step(23.252,24.29,x)):mix(.12,.058,step(5.5,8.47,a));
  const tip=a<8.392?1:Math.sqrt(Math.max(.00001,1-((a-8.392)/.078)**2));
  const thickness=(peak*Math.sin(Math.PI*(.83*u+.17*Math.sqrt(u)))**.61+.009)*tip;
  const blendIn=inner?1-step(1.846,2.57,a):0;
  if(!blendIn)return rise+t*thickness;
  const root=bodyZ(Math.min(x,29.122),1.846,t);
  const feather=step(1.846,1.938,a)*(1-step(0,.806,x-forecast(a)));
  const base=mix(root,rise+t*.01,feather);
  const tail=step(28.11,29.122,x);
  const innerHeight=mix(base,.2191+t*.097,tail);
  return mix(rise+t*thickness,innerHeight,blendIn*(1-step(29.18,29.88,x)));
}
// Formed metal above the nominal box surface. Keep in phase with the
// analytic tangent in layup.js. The inexpensive models retain that tangent
// and omit the sub-centimetre displacement of the inspection mesh.
export function pressing(x,y){
  if(x>28.11)return 0;
  const a=Math.abs(y),inner=a<4;
  const width=inner?1.073:.926,v=a-(inner?1.846:5.2);
  const start=x<25.88?16.47:25.88,pitch=x<25.88?(25.88-16.47)/9:(30.8-25.88)/5;
  const X=(x-start)%pitch,Y=v-Math.floor(v/width)*width;
  const ledge=Math.min(.914,.64*(aft(a)-forecast(a)));
  const front=x-forecast(a)-ledge;
  const ends=step(.028,.086,Math.min(X,pitch-X))*step(.028,.054,Math.min(Y,width-Y));
  const wave=cos(TAU*Y*(inner?10:9)/width);
  return ends*step(.12,.528,front)*(1-step(27.64,28.11,x))*(.00136+.00188*(.83*wave+.17*(2*wave*wave-1)));
}
// Do not leave the root of either wing showing inside the open engine.
// Project every hidden end onto the inside face of the nacelle skin.
export function fitWing([x,y,z]){
  if(Math.abs(Math.abs(y)-unitY)>1.04)return [x,y,z];
  const X=(x-unitX)*cos(mountAngle)+(z-unitZ)*sin(mountAngle);
  const Z=(z-unitZ)*cos(mountAngle)-(x-unitX)*sin(mountAngle);
  if(X<-.11)return [x,y,z];
  // The moving ejector can open to nearly the cowl radius. The fixed
  // wing roots terminate on the outside of that swept volume.
  const s=Math.sign(y),q=Math.abs(y)-unitY;
  let k=X,dist;
  // Solve the y intersection at this fixed x and z. Reproject twice
  // near the canted inlet so a wing root never shows inside the duct.
  for(let i=0;i<(X<straight?3:1);i++){
    const [dx,dy,dz]=inletPoint(1,k);
    const r=mix(rad(k)-.016,.971,step(9.88,10.28,k));
    dist=dy+Math.sign(q)*Math.sqrt(Math.max(0,r*r-(Z-dz)**2-(dx-X)**2));
    k=X+slope(X)*(toe*(dist-dy)+droop*(Z-dz));
  }
  return [x,s*(unitY+(q<0?Math.min(q,dist):Math.max(q,dist))),z];
}
export const WELLS={nose:[8.116,10.89,.406],main:[22.03,23.252,.064,2.949]};
export class Bench extends Shop{
  constructor(materials,lite=false,flight=false){
    super(materials,lite);this.flight=flight;this.micro=!lite&&!flight;
  }
  rod(g,m,a,b,r,R=r,n=12){pin(this,g,m,a,b,r,R,Math.floor(n))}
  add(g,key,geo){return queueGeometry(this,g,key,geo)}
  flush(){flushBatch(this)}
  flushing(){return flushSteps(this)}
  grid(g,m,n,k,fn,loop=false){this.add(g,m,surface(n,k,fn,loop))}
  // Flat patterns in metres. The charts move with the control surface.
  // A signed ordinate distinguishes the lower skin even across the chine.
  // `round`: the tangent comes from the patch itself, where the skin turns under and no longer has one height at each y.
  sheet(g,key,side,n,k,fn,round=false){
    const geo=surface(n,k,fn),{position:p,uv,normal:N}=geo.attributes;
    const wing=key==='wing',pod=key==='cowl',f=wing?wingZ:bodyZ;
    const e=.0009;
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i),Y=Math.abs(y);
      if(pod){
        const angle=Math.atan2(Y,z),X=x-lipShift(Math.atan2(z,y),x);
        uv.setXY(i,X,side*angle*.94);
        // Each chunk shares the true tangent, including along a slot.
        const a=(rad(X-e)-rad(X+e))/(e*2),r=Math.hypot(y,z);
        const k=Math.sign(N.getY(i)*y+N.getZ(i)*z)||1,u=k/Math.sqrt(1+a*a);
        N.setXYZ(i,a*u,u*y/r,u*z/r);
        continue;
      }
      if(wing){
        uv.setXY(i,x-forecast(Y),side*(.1+aft(Y)-x));
        if(side>0&&this.micro)p.setZ(i,z+pressing(x,y));
      }
      else uv.setXY(i,breadth(x)-Y,side*(.1+Y+.417*Math.abs(chZ(x)+(side>0?crown(x):-keel(x))-z)));
      // Analytic common tangent across the boundaries of separately cut
      // faces. Leave the end wall and the bay walls sharply creased.
      if(round){
        const u=Math.floor(i/(k+1))/n,v=i%(k+1)/k,h=.002,d=(a,c)=>c.map((q,j)=>q-a[j]);
        const [a,c,l]=d(fn(u-h,v),fn(u+h,v)),[f,q,m]=d(fn(u,v-h),fn(u,v+h));
        const N0=[c*m-l*q,l*f-a*m,a*q-c*f],s=Math.sign(N0[0]*N.getX(i)+N0[1]*N.getY(i)+N0[2]*N.getZ(i))/(Math.hypot(...N0)||1);
        if(s)N.setXYZ(i,N0[0]*s,N0[1]*s,N0[2]*s);
        continue;
      }
      if((wing&&this.lite)||Math.abs(N.getZ(i))<.035)continue;
      const a=f(x-e,y,side)-f(x+e,y,side),c=f(x,y-e,side)-f(x,y+e,side);
      const l=Math.sign(N.getZ(i))/Math.sqrt(a*a+c*c+4*e*e);
      N.setXYZ(i,a*l,c*l,2*e*l);
    }
    return this.add(g,key,geo);
  }
  rim(g,m,x,r,t,b,n=64,a=0,l=TAU){
    this.lathe(g,m,[[x,r-t],[x,r],[x+b,r],[x+b,r-t],[x,r-t]],n,a,l);
  }
  strip(g,m,fn,n=30){this.grid(g,m,n,1,fn)}
  band(g,m,a,b,r,t0,t1,n=32){
    this.grid(g,m,1,n,(u,v)=>around(mix(a,b,u),r,mix(t0,t1,v)));
  }
  // A removable assembly is built at its own pivot. Batched geometry on
  // each side of the hinge remains independent of the airframe skin.
  pivot(g,label,at,build){
    const h=group(g,label,...at),child=group(h,'Leaf',...at.map(x=>-x));
    build(child);return h;
  }
  clamp(g,path,t,r,len,mat='nickel'){
    const a=path.getPointAt(t),b=path.getTangentAt(t);
    const ends=l=>[a.clone().addScaledVector(b,-l*.5).toArray(),a.clone().addScaledVector(b,l*.5).toArray()];
    this.rod(g,'rubber',...ends(len*1.12),r*1.3,r*1.3,10);
    this.rod(g,mat,...ends(len),r*1.36,r*1.36,10);
  }
  loom(g,m,pts,r,count=3,nut='nickel'){
    const path=this.wire(g,m,pts,r,this.lite?7:10);
    for(const i of [0,pts.length-1])this.coupling(g,pts[i],delta(pts[i],pts[i?i-1:1]),r,nut);
    if(path?.getPointAt)for(let i=0;i<count;i++)this.clamp(g,path,(i+1)/(count+1),r,r*1.6);
  }
  join(g,m,p,q,w,d=w,up=[0,0,1]){
    const dir=vec(...q).sub(vec(...p)),length=dir.length();dir.normalize();
    const across=vec(...up).cross(dir);
    if(across.lengthSq()<.0001)across.copy(vec(0,1,0)).cross(dir);
    across.normalize();
    const normal=dir.clone().cross(across);
    this.add(g,m,new T.BoxGeometry(length,w,d).applyMatrix4(new T.Matrix4().makeBasis(dir,across,normal)).translate(...blend(p,q,.5)));
  }
}
