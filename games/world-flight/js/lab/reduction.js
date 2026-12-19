import {PI,TAU,cos,sin,surface,mix} from './metal.js';

// Illustrative final reduction on the AD-1. Both pinions run on the same
// pitch circle. Generate each flank from a common transverse module rather
// than arranging individual boxes on radii chosen by eye.
export const stage={centres:.25,ring:72,pinion:10,pressure:26*PI/180};
export function gearOutline(teeth,lite=false){
  const m=2*stage.centres/(stage.ring+stage.pinion);
  const pitch=m*teeth/2,base=pitch*cos(stage.pressure);
  const top=pitch+.965*m,root=pitch-1.24*m;
  const inv=a=>Math.tan(a)-a;
  const width=r=>(PI*.5-.036)/teeth+inv(stage.pressure)-inv(Math.acos(Math.min(base/r,1)));
  const half=PI/teeth,foot=Math.max(root+.13*m,base);
  const side=[[root,-half],[root,-width(foot)-.134*m/root],[root+.044*m,-width(foot)-.044*m/root]];
  const n=lite?2:5;
  for(let j=0;j<=n;j++){
    const r=mix(foot,top-.044*m,j/n);
    side.push([r,-width(r)]);
  }
  side.push([top,-width(top)+.034*m/top]);
  const tooth=[...side,[top,0],...side.slice(1).reverse().map(([r,a])=>[r,-a])];
  const outline=[];
  for(let i=0;i<teeth;i++)for(const [r,a] of tooth)outline.push([r,i*2*half+a]);
  outline.push([root,TAU-half]);
  return outline;
}
export function finalGear(shop,g,pinion=false){
  const count=pinion?stage.pinion:stage.ring;
  const profile=gearOutline(count,shop.lite),z=.096,h=pinion?.0129:.014;
  const inside=pinion?.0175:.2092,step=PI/count;
  const strip=(r0,z0,r1,z1,mat)=>shop.add(g,mat,surface(1,profile.length-1,(u,t,i,j)=>{
    const [r,theta]=profile[j],rad=(i?r1:r0)(r);
    const a=theta+(pinion?step:0);
    return [rad*cos(a),rad*sin(a),z+(i?z1:z0)];
  },true));
  const bore=()=>inside,tip=r=>r,relief=r=>r-.00059;
  const k=pinion?'brass':'nickel',flank=pinion?'pinion':'face';
  strip(bore,-h,relief,-h,k);
  strip(relief,-h,tip,-h+.00068,k);
  strip(tip,-h+.00068,tip,h-.00068,flank);
  strip(tip,h-.00068,relief,h,k);
  strip(relief,h,bore,h,k);
}
