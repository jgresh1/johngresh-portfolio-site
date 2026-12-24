// The links, pins and hoses below all live in the rotating strut frame.
// Dimensions use the actual axle and end of the sliding column so the
// fork stays together in the gear exercise and while the leg retracts.
import {PI,TAU,sides,sin,cos,mix,circular,rings} from './shape.js';
import {approachLamps} from './landing-lights.js';

function collar(b,g,z,r,h,finish='iron'){
  const profile=[[0,.9],[.02,.953],[.13,.996],[.21,1],[.76,1],[.91,.984],[.98,.962],[1,.837]];
  b.add(g,finish,rings(profile.map(([x,R])=>[h*(x-.5),R*r]),b.micro?40:23).rotateY(-PI/2).translate(0,0,z));
}
function crossPin(b,g,x,z,width,r){
  const n=b.micro?36:b.flight?12:22;
  const shaft=(material,y,Y,R,t=R)=>b.rod(g,material,[x,y,z],[x,Y,z],R,t,n);
  shaft('forged',-width,width,r);
  if(b.flight)return;
  for(const s of sides){
    const u=width*s,k=r*s;
    shaft('mag',u-.254*k,u-.178*k,r*1.04,r*1.1);
    shaft('mag',u-.18*k,u+.034*k,1.1*r,1.091*r);
    shaft('keeper',u+.031*k,u+.123*k,1.084*r,.944*r);
    shaft('joint',u+.12*k,u+.159*k,.857*r);
    shaft('steel',u+.154*k,u+.249*k,.712*r,.719*r);
    b.bolt(g,[x,u+.236*k,z],[0,s,0],.466*r,'nickel');
    if(b.micro&&r>.04)circular(6,t=>{
      b.bolt(g,[x+cos(t)*r*.931,u+.105*k,z+sin(t)*r*.931],[0,s,0],.075*r,'mag');
    });
  }
}
function link(b,g,y,A,C,w,r,R,mat='mag'){
  const [x,z]=A,u=C[0]-x,v=C[1]-z,length=Math.hypot(u,v);
  const at=(k,s,d)=>{
    const h=mix(r,R,k)*s/length;
    return [x+u*k-v*h,y+w*d,z+v*k+u*h];
  };
  if(b.flight){b.join(g,mat,at(0,0,0),at(1,0,0),2*w,r+R,[1,0,0]);return}
  // A forged web with two rolled flanges. A narrow valley between
  // the flanges dies away as the web meets the bearing at each end.
  const n=b.micro?20:12;
  b.grid(g,mat,b.micro?9:4,n,(u,v)=>{
    const x=cos(v*TAU),d=sin(v*TAU);
    const web=Math.sign(d)*Math.pow(Math.abs(d),.417);
    const lip=1.-.411*Math.exp(-x*x*8.2)*sin(PI*u);
    return at(u,Math.sign(x)*Math.pow(Math.abs(x),.625),web*lip);
  },true);
  if(b.micro)for(const s of sides){
    b.rod(g,'mag',at(.059,.663,.856*s),at(.941,.663,.856*s),.0031);
    b.rod(g,'mag',at(.059,-.663,.856*s),at(.941,-.663,.856*s),.0031);
  }
}
function scissors(b,g,z){
  const A=[.076,-.545*z],B=[.271,-.748*z],C=[.065,-.96*z];
  for(const s of sides){
    link(b,g,s*.036,A,B,.016,.041,.03);
    link(b,g,s*.036,B,C,.016,.03,.039);
    if(b.micro){
      b.rod(g,'steel',[A[0],.035*s,A[1]],[A[0],.073*s,A[1]],.041,.038,20);
      b.rod(g,'steel',[C[0],.035*s,C[1]],[C[0],.073*s,C[1]],.041,.038,20);
    }
  }
  for(const [x,a]of [A,B,C])crossPin(b,g,x,a,.066,.031);
  if(b.micro)b.loom(g,'cord',[[.096,-.033,A[1]],[.186,-.031,A[1]-.129],[.248,-.02,B[1]+.061],
    [.32,-.006,B[1]],[.275,.014,B[1]-.093],[.162,.024,C[1]+.033],[.092,.029,C[1]]],.0047,2,'nickel');
}
function pressureLines(b,g,main,btm,H){
  for(const d of sides){
    const line=(...args)=>b.loom(g,...args);
    // The fixed line ends at the gland, then a flexible loop takes up
    // the motion of the piston before the short run down to the brakes.
    const end=[-.079,d*.071,-btm*.558],next=[main?-.082:-.028,d*(main?.062:.091),-btm+.055];
    line('nickel',[[-.056,.073*d,-.125],[-.077,.079*d,-.194],[-.076,.077*d,-.374],
      [-.097,.069*d,-.653],end],.0082,3,'steel');
    for(const a of [end,next]){
      b.rod(g,'keeper',[a[0]*.6,a[1]*.6,a[2]],a,.021,.018);
      b.bolt(g,[a[0],a[1],a[2]],[-1,.43*d,0],.011);
    }
    line('sheath',main?[end,[-.128,.093*d,-btm*.601],[-.145,.134*d,-btm*.779],[-.129,.132*d,-btm*.887],next]:
      [end,[-.074,.115*d,-btm*.601],[-.061,.14*d,-btm*.779],[-.044,.123*d,-btm*.887],next],.0091,3);
    if(main){
      const y=d*.1385;
      const foot=[-.06,y,-H+.045];
      line('cord',[next,[-.098,d*.098,-btm+.013],[-.088,y,-btm-.034],[-.039,y,-btm-.119],
        [-.031,y,-H+.152],[-.057,y,-H+.083],foot],.0085,2);
      b.rod(g,'steel',foot,[-.024,y,-H+.016],.015,.017);
      if(b.micro){
        for(const a of [-.143,-.302]){
          b.rod(g,'keeper',[-.034,y,-btm+a],[.011,y,-btm+a],.0125);
          b.bolt(g,[-.028,y+d*.011,-btm+a],[0,d,0],.006);
        }
      }
    }
  }
}
export function fork(b,g,main,H,btm,steer){
  scissors(b,g,btm);
  if(main){
    crossPin(b,g,0,-btm,.167,.064);
    for(const d of sides){
      const y=d*.1385;
      link(b,g,y,[0,-btm],[.039,-H+.174],.026,.061,.047);
      link(b,g,y,[.039,-H+.181],[-.001,-H],.026,.047,.062,'forged');
      b.rod(g,'steel',[0,y-.03,-H],[0,y+.03,-H],.069,.069,b.micro?36:16);
      if(!b.flight){
        b.rod(g,'mag',[0,y-.029,-btm],[0,y+.029,-btm],.081,.081,26);
        b.rod(g,'mag',[.039,y-.025,-H+.177],[.039,y+.025,-H+.177],.049,.049,22);
      }
    }
  }else{
    b.rod(steer,'iron',[0,0,-btm+.02],[0,0,-H],.075,.063,b.micro||b.near?36:18);
    for(const [t,r,h,m] of [[.048,.088,.032,'steel'],[.093,.076,.01,'mag'],[.124,.075,.01,'mag'],
      [.237,.0762,.087,'red'],[.314,.0762,.016,'joint'],[.36,.07,.075,'mag']]){
      collar(b,steer,-btm-t,r,h,m);
    }
    b.rod(steer,'forged',[0,-.074,-H],[0,.074,-H],.068,.068,b.micro?36:18);
    if(!b.flight){
      b.cover(steer,'steel',[-.044,0,-H+.015],[.082,.132,.088],.013);
      for(const d of sides){
        b.cover(steer,'cream',[-.085,d*.036,-H+.008],[.004,.046,.055],.001);
        b.bolt(steer,[-.084,d*.036,-H+.044],[-1,0,0],.006);
      }
    }
    approachLamps(b,g,btm);
  }
  if(b.flight)return;
  pressureLines(b,g,main,btm,H);
  for(const [u,r,h,m]of [[.124,.119,.027,'mag'],[.342,.113,.019,'mag'],[.571,.111,.018,'nickel'],[.638,.114,.032,'keeper'],
    [.665,.095,.022,'rimDark'],[.68,.078,.021,'joint'],[.912,.072,.012,'seal'],[.929,.107,.023,'steel'],[.992,.108,.041,'mag']]){
    collar(b,g,-btm*u,r,h,m);
  }
  for(const u of [.124,.342,.638,.963])for(const d of sides){
    const r=u===.124?.119:.112;
    const z=-btm*u;
    b.cover(g,'mag',[0,d*r,z],[.043,.019,.032],.006);
    b.bolt(g,[0,d*(r+.008),z],[0,d,0],.009);
    if(b.micro)b.rod(g,'keeper',[-.034,d*r,z],[.032,d*r,z],.008);
  }
  if(b.micro)circular(12,(a,j)=>{
    const x=.102*cos(a),y=.102*sin(a);
    b.bolt(g,[x,y,-btm*.638-.014],[0,0,-1],.007,j%3?'nickel':'keeper');
  },.32);
}
