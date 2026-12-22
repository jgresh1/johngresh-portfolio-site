import {aperture} from './starter.js';
import {mix,PI} from './shape.js';

// Fixed inlet spill / cooling louvers. They are separate from the moving
// bypass shutters inside the diffuser. x in metres, t in half turns measured
// from the keel. The layout and individual louver dimensions are visual fits.
const grilles=[
  [1.529,.278,.842,.103,7],[2.31,.919,.776,.069,17],[2.31,.919,.94,.064,17],
  [1.525,.285,.14,.091,7],[3.971,.405,.333,.044,9]
];
const ordered=a=>[...new Set(a)].sort((a,b)=>a-b);
function cuts(a,pitch){
  const out=[a[0]];
  for(let j=1;j<a.length;j++){
    const n=Math.max(1,Math.ceil((a[j]-a[j-1])*pitch));
    for(let k=1;k<n;k++)out.push(mix(a[j-1],a[j],k/n));
    out.push(a[j]);
  }
  return out;
}

function grille(b,g,point,bay){
  const {x,X,l,r,count}=bay;
  const n=b.flight?3:b.lite?5:9;
  const w=X-x,pitch=w/count;
  const at=(d,t,h)=>point(x+d,mix(l,r,t),h);
  // A recessed backing, return walls and a folded four-sided rim. At
  // low angles the vanes actually occlude one another and the dark well.
  const depth=.034;
  b.grid(g,'joint',3,n,(u,v)=>at(w*u,v,-depth));
  for(let j=0;j<4;j++){
    const k=j%2,s=k?1:-1;
    const edge=(u,a,h)=>j<2?at(k*w+s*a,u,h):at(u*w,k+s*a/(2.811*(r-l)),h);
    const segments=j<2?n:Math.ceil(w*14);
    b.grid(g,'joint',segments,1,(u,v)=>edge(u,0,-depth*v));
    b.grid(g,'graphite',segments,2,(u,v)=>edge(u,.017*v,.0015));
    b.grid(g,'plateLip',segments,1,(u,v)=>edge(u,.0033*v,.00191-.004*(1.-v)));
    b.grid(g,'joint',segments,1,(u,v)=>edge(u,.017+.00184*v,.0016));
    if(b.flight)continue;
    const screws=j<2?2:Math.max(3,Math.round(w/.095));
    for(let i=0;i<screws;i++){
      const t=(i+.5)/screws;
      b.rod(g,'joint',edge(t,.0101,-.0013),edge(t,.0101,.0021),.0043,.004,9);
      if(b.micro)b.rod(g,'lockRing',edge(t,.0101,.00185),edge(t,.0101,.00248),.00349,.00317,10);
    }
  }
  // Stamped blades, dark on the recessed side with a turned highlight
  // on the exposed fold. A sightline remains clear between adjacent fins.
  for(let i=0;i<count;i++){
    const d=i*pitch,blade=(u,v,z)=>at(d+pitch*u,v,z);
    const form=b.lite||b.flight?[[.08,-.032],[.782,.00088],[.912,.00026]]:
      [[.044,-.033],[.624,-.0027],[.724,-.00027],[.817,.00094],[.889,.00047],[.912,-.00126],[.588,-.0138]];
    b.grid(g,'shutter',form.length-1,n,(u,v,j)=>blade(form[j][0],v,form[j][1]));
    if(!b.flight){
      b.grid(g,'plateLip',1,n,(u,v)=>blade(.762+.115*u,v,.00105));
      if(b.micro)for(const a of [0,1]){
        b.grid(g,'thermalSeal',2,1,(u,v)=>blade(.37+.41*u,a+(1-2*a)*v*.039,-.017+.0176*u));
      }
    }
  }
  // End clips over the mitres of the frame.
  for(const a of [0,1])for(const t of [l,r]){
    const side=t===l?-1:1;
    b.grid(g,'graphite',2,1,(u,v)=>point(x+a*w+(2*a-1)*.018*u,t+side*.0064*v,.0015));
  }
}
export function inletSkins(b,g,half,point){
  const bays=grilles.map(([x,w,t,h,count])=>{
    const a=half>0?t:1-t;
    return {x,X:x+w,l:a-h*.5,r:a+h*.5,count};
  });
  if(!b.flight){
    const {a,c,arc}=aperture,h=arc/PI;
    bays.push({x:a,X:c,l:half>0?0:1-h,r:half>0?h:1,count:0});
  }
  const stations=ordered([0,.028,.064,.19,.32,.545,.89,1.257,2.112,3.91,5.26,6.505,7.75,8.84,8.986,
    ...bays.flatMap(o=>[o.x,o.X])]);
  const angles=cuts(ordered([0,1,...bays.flatMap(o=>[o.l,o.r])]),b.flight?29:b.lite?49:94);
  // Keeping a common set of samples on each edge avoids T junctions.
  // There is no exterior sheet behind a punched opening.
  for(let i=1;i<stations.length;i++){
    const a=stations[i-1],end=stations[i],mid=(a+end)*.5;
    const list=bays.filter(o=>o.x<mid&&o.X>mid).sort((a,b)=>a.l-b.l);
    let first=0;
    const nx=Math.max(1,Math.ceil((end-a)*(b.flight?2:4)));
    for(let j=0;j<=list.length;j++){
      const stop=j<list.length?angles.indexOf(list[j].l):angles.length-1;
      if(stop>first)b.sheet(g,'cowl',half,nx,stop-first,(u,v,m,k)=>point(mix(a,end,u),angles[first+k]));
      if(j<list.length)first=angles.indexOf(list[j].r);
    }
  }
  for(const bay of bays)if(bay.count)grille(b,g,point,bay);
  // Shallow scarf at the cowl lip and a fine oxidised contact edge.
  for(const [mat,d,X,h,H] of [['graphite',.002,.026,.00032,.00084],['lockRing',0,.0036,.00068,.00049],['joint',.026,.028,.00061,.0005]]){
    b.grid(g,mat,1,angles.length-1,(u,v,i,j)=>point(mix(d,X,u),angles[j],mix(h,H,u)));
  }
}
