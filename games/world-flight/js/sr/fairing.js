import {sin,cos,PI,D,mix,rad,step,sides} from './shape.js';
import {flushHead} from './retainers.js';

// The lower face of the rudder and its seat are normal to the canted
// pivot. A rotation about that axis preserves the gap at every deflection.
export const bearingZ=(q,s,y)=>(q+s*sin(15*D)*y)/cos(15*D);
export const heel=(x,y,s)=>bearingZ(.994,s,y)+.139*step(10.88,11.731,x);

export function rudderSeat(b,base,s){
  const m=b.flight?31:58,n=b.micro?10:5;
  const cap=(u,d,r,t=1,h=0)=>{
    const x=mix(6.871,10.176,u);
    const e=step(0,.075,u);
    const a=.028+.207*Math.sin(PI*(.016+.796*u))**.73;
    const w=a*(.32+.68*e)*(1-.328*step(.817,1.,u));
    const y=-.019*s+w*d*(1.-.257*t)*r;
    const deck=bearingZ(.988,s,y),shell=Math.sqrt(rad(x)**2-y*y)-.003;
    return [x,y,mix(shell,deck,t)+h];
  };
  for(const d of sides){
    b.grid(base,'graphite',m,n,(u,v)=>cap(u,d,1.-.19*sin(PI*v),v));
    b.grid(base,'joint',m,3,(u,v)=>cap(u,d,v,1));
    for(const j of [0,1])b.grid(base,'graphite',6,n,(u,v)=>cap(j,d,u*(1.-.19*sin(PI*v)),v));
    // The two rows of screws are set on the fixed apron, clear of the
    // moving flange. Their sockets stay with the aircraft as the fin turns.
    const band=(u,v,t=0)=>{
      const [x,y]=cap(u,d,1.,0);
      const Y=y+d*v;
      return [x,Y,Math.sqrt((rad(x)+t)**2-Y*Y)];
    };
    b.grid(base,'surround',m,3,(u,v)=>band(u,-.006+.034*v,.0023*(1-v*.7)));
    b.grid(base,'joint',m,1,(u,v)=>band(u,.028+.002*v,.00067));
    if(!b.flight)for(let j=0;j<23;j++){
      const p=band((j+.5)/23,.014,.0017);
      flushHead(b,base,p,[0,p[1],p[2]],.0055,j*3.845,'rimDark');
    }
  }
}
export function heelPlate(b,h,point){
  const n=b.flight?30:51;
  for(const t of sides){
    const band=(u,v,lift=0)=>{
      const p=point(v,u,t);
      p[1]+=lift*t;
      return p;
    };
    b.grid(h,'graphite',n,2,(u,v)=>band(u,.014*v,.0025));
    b.grid(h,'rimDark',n,1,(u,v)=>band(u,.014+.00136*v,.0028));
    b.grid(h,'seal',n,1,(u,v)=>band(u,0,.0025*v));
    if(!b.flight)for(let j=0;j<27;j++){
      const k=(j+.56)/27;
      flushHead(b,h,band(k,.0067,.0027),[0,t,0],.0049,j*2.147,'plateLip');
    }
  }
}


// Outer bearing strips are fixed to the wing. The telescoping web in
// installation.js slides into this casting as the ejector opens.
// The fairing between wing and ejector runs out to a thin edge over its last third.
export const guideTaper=u=>step(.68,1,u);
export function guideZ(u,v,outer){
  const f=step(.066,1,u),low=mix(outer?-.431:-.389,-.287,f),high=mix(outer?-.189:-.067,-.239,f);
  return mix(low,high,mix(v,.5,.86*guideTaper(u)));
}
export function nozzleGuide(b,base,s){
  for(const half of sides){
    const at=(t,v,dh=0)=>{
      const u=t*.7,z=guideZ(u,v,half===s);
      const radius=.989-.008*step(.066,1,u)+dh;
      return [10.18+1.248*u,half*Math.sqrt(radius*radius-z*z),z];
    };
    for(const d of [0,1]){
      const p=(u,v,h)=>at(u,d+(1-2*d)*v,h);
      b.grid(base,'lipSeal',24,1,(u,v)=>p(u,.107+.017*v,.00041));
      b.grid(base,'rimDark',24,4,(u,v)=>p(u,.108*v,.0016+.0013*sin(PI*v)));
      b.grid(base,'surround',24,1,(u,v)=>p(u,0,.0016-.012*v));
      if(!b.flight)for(let i=0;i<12;i++){
        const u=(i+.383)/12,pt=p(u,.053,.0026);
        if(u>.715&&d===1)continue;
        flushHead(b,base,pt,[0,pt[1],pt[2]],.0056-.002*u,i*1.413,'iron');
      }
    }
  }
}



// Wing-tip lamp on the local swept tangent. The ferrule, black gasket,
// prismatic backing and clear coloured lens occupy separate depths.
export function positionLight(b,g,s){
  const lamp=s>0?'stbdNav':'portNav';
  const N=[-.2535,.96734*s,0];
  const p=(x,z,d)=>[28.632+.96734*x+d*N[0],s*(8.429+.2535*x)+d*N[1],.009+z+.014*x];
  const ellipse=(angle,r,d)=>p(.117*cos(angle)*r,.033*sin(angle)*r,d);
  const steps=b.flight?16:b.lite?24:44;
  function band(m,profile){
    b.grid(g,m,profile.length-1,steps,(v,u,k)=>ellipse(u*2*PI,...profile[k]),true);
  }
  band('graphite',[[.31,-.097],[1.12,-.079],[1.26,-.054],[1.23,-.011],[1.081,.007],[.99,.009],[.92,.009],[.01,.008]]);
  band('joint',[[1.036,.0075],[1.011,.011],[.879,.0115]]);
  band('plateLip',[[.974,.011],[.954,.013],[.891,.013],[.856,.009]]);
  b.grid(g,lamp,b.flight?4:12,steps,(v,u)=>ellipse(u*2*PI,.889*cos(v*PI*.4999),.0093+.0164*sin(v*PI*.5)),true);
  if(b.flight)return;
  for(const side of sides){
    flushHead(b,g,p(side*.122,0,.0067),N,.0047,.78*side,'steel');
    flushHead(b,g,p(.041*side,.031*side,.0094),N,.0034,1.14*side,'steel');
  }
  b.grid(g,'nickel',8,steps,(v,u)=>ellipse(u*2*PI,.843*v,.0086+.0029*v**2),true);
  for(let j=-6;j<=6;j++){
    const t=j/8,h=.0254*Math.sqrt(1.-t*t);
    b.rod(g,j%2?'titanium':'nickel',p(.105*t,-h,.012),p(.105*t,h,.012),.0024,.0024,6);
  }
}

