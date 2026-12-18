// Join the runway surfaces in metres before constructing their meshes.
// Take-off uses the longest hard strip. Its surveyed grade stays unchanged.
// Work in runway-local coordinates to survive a change of world origin.
export const runwayOrder = (a,b) => Number(b.hard)-Number(a.hard) || b.length-a.length;
const ease=t=>t*t*(3-2*t);

// Affine transform from r's (metres along, metres right) to p's frame.
// Sampling two basis vectors also accounts for slightly different local
// scales. Runway.local wraps longitude at the date line.
function project(r,p) {
  const [u,v]=p.local(...r.A);
  const [u1,v1]=p.local(...r.geo(100,0)),[u2,v2]=p.local(...r.geo(0,100));
  const a=(u1-u)*.01,b=(u2-u)*.01,c=(v1-v)*.01,d=(v2-v)*.01;
  const half=r.length/2+r.pad, across=r.edge+7;
  const x=u+a*r.length/2-p.length/2,y=v+c*r.length/2;
  if(Math.abs(x)>p.length/2+p.pad+Math.abs(a)*half+Math.abs(b)*across ||
     Math.abs(y)>p.edge+7+Math.abs(c)*half+Math.abs(d)*across)return null;
  return {p,u,v,a,b,c,d};
}

export function linkGrades(runways) {
  const sorted=[...runways].sort(runwayOrder);
  for(let i=0;i<sorted.length;i++){
    const r=sorted[i];
    r.joins=[];
    for(let j=0;j<i;j++){
      const p=sorted[j], x=project(r,p);
      if(!x||!project(p,r))continue; // separate on either runway's axes
      const s=Math.abs(x.c)>.001 ? Math.max(0,Math.min(r.length,-x.v/x.c)) : r.length/2;
      const diff=Math.abs(r.baseGrade(s,0)-p.baseGrade(x.u+x.a*s,0));
      // Broader shoulders where the surveyed heights disagree substantially.
      x.ease=Math.max(95,Math.min(380,diff*55));
      r.joins.push(x);
    }
  }
  return sorted;
}

// Use the same crown for the wheel contact model and the vertices of the
// secondary runway. Keep the centre strip of the dominant runway intact.
export function surface(r,s,d) {
  let h=r.baseGrade(s,d);
  for(let i=r.joins.length-1;i>=0;i--){
    const x=r.joins[i],p=x.p;
    const u=x.u+x.a*s+x.b*d,v=x.v+x.c*s+x.d*d;
    const out=Math.max(-u-p.pad,u-p.length-p.pad,Math.abs(v)-p.edge)-7;
    if(out>=x.ease)continue;
    // At triple intersections the supporting strip has already been
    // fitted to the main grade. Applying it a second time creates a step.
    if(out<=0)return p.elev(u,v);
    const t=ease(out/x.ease);
    const ref=p.elev(u,v);
    h=ref+(h-ref)*t;
  }
  return h;
}

// Previously the last runway laid could lift the terrain above the asphalt
// of a neighbour. An actual footprint always wins over any graded verge.
// Blend only the surrounding natural ground. Continuous weights keep the
// grass smooth in the gap between parallel runways.
export function gradedTerrain(strips,lat,lon,natural) {
  let sum=0,total=0,mix=0;
  for(const r of strips){
    if(Math.abs(lat-r.latC)>r.reach)continue;
    const [s,d]=r.local(lat,lon);
    const out=Math.max(-s-r.pad,s-r.length-r.pad,Math.abs(d)-r.edge);
    if(out>68)continue;
    const y=r.elev(s,d)-(r.hard?.33:0);
    if(out<=0)return y;
    const w=1-ease(Math.max(0,(out-8)/60));
    const k=w*w/(out+1);
    sum+=k*y;total+=k;mix=Math.max(mix,w);
  }
  return total>0 ? natural+(sum/total-natural)*mix : natural;
}
