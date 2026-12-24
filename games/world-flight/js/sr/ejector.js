// Secondary nozzle. Separate from the engine's own variable throat.
// A hinged flap carries three stepped, fluted plates. Its interleaf
// remains under the adjacent flap through the excursion at speed.
import {PI,cos,sin,mix,vec,around,unitEnd,sides} from './shape.js';

function liner(b,g,P){
  const high=b.micro,steps=high||b.near?64:32;
  const flute=v=>{
    const t=.5+.5*cos(16*PI*v);
    return -.0329-.0083*(t*t*(3-2*t));
  };
  const edge=(u,v,h=0)=>P(u,(v-.5)*1.927,flute(v)+h);
  const metal=['sooted','blued','oxidized'];
  for(let k=0;k<3;k++){
    const a=[0,.346,.663][k],c=[.346,.663,.992][k];
    const form=(u,v)=>edge(mix(a,c,u),v,.0038*u);
    b.grid(g,metal[k],b.flight?1:4,steps,form);
    b.grid(g,'interleaf',1,steps,(u,v)=>edge(c,v,.0038*u));
    if(!b.flight){
      b.grid(g,'thermalSeal',1,steps,(u,v)=>edge(a+u*.006,v,-.001));
      for(let i=0;i<8;i++){
        const v=(i+.5)/8;
        const p=edge(a+.012,v,-.001),q=[0,-p[1],-p[2]];
        // Spot welds and a folded return lip on each heat shield.
        b.bolt(g,p,q,.0059,'oxidized');
        if(high){
          const t=edge(c-.023,v,.0019);
          b.rod(g,'jet',t,[t[0],t[1]*.997,t[2]*.997],.0049,.0057,8);
          for(const d of sides)b.grid(g,'thermalSeal',1,2,(x,y)=>edge(mix(a,c,x),v+d*(.048+.006*y),.0037*x-.00064));
          // Individual attachment washers in the cooler end of a flute.
          b.rod(g,'interleaf',edge(a+.012,v,.001),edge(a+.012,v,-.0013),.0096,.0087,11);
        }
      }
    }
  }
}
export function ejector(b,g,half,petals){
  const start=half>0?-PI/2:PI/2;
  const n=b.flight?32:72;
  // Outer band, throat reinforcement and the thin interior flow guide.
  b.lathe(g,b.flight||b.near?'sooted':'bleed',[[9.692,.939],[9.764,.953],[9.996,.965],[10.15,.962],[10.195,.945],[10.205,.914],[10.178,.836],[10.01,.824],[9.92,.832]],n,start,PI);
  b.lathe(g,'sooted',[[9.682,.946],[9.732,.891],[9.813,.849],[9.916,.817],[10.044,.794],[10.178,.798],[10.228,.81],[10.228,.823],[10.187,.867]],n,start,PI);
  b.rim(g,'interleaf',10.151,.812,.019,.021,n,start,PI);
  b.rim(g,'oxidized',10.178,.815,.017,.012,n,start,PI);
  for(const x of [9.801,9.911,10.052,10.139])b.rim(g,'joint',x,.968,.018,.019,n,start,PI);
  if(!b.flight){
    for(const [x,r]of [[9.815,.852],[9.916,.825],[10.029,.804]]){
      b.rim(g,'thermalSeal',x,r,.013,.019,n,start,PI);
    }
    // Braces terminate above the service envelope of the primary nozzle.
    for(let j=0;j<12;j++){
      const a=start+PI*j/12;
      const slot=(u,v,d)=>around(9.369+.452*u-.059*v,.719+.227*v,a+d*.017*sin(u*PI));
      for(const d of sides)b.grid(g,'oxidized',6,2,(u,v)=>slot(u,v,d));
      b.lathe(g,'sooted',[[9.348,.715],[9.477,.695],[9.746,.67],[9.912,.648],[9.944,.641],[9.952,.653],[9.898,.681],[9.784,.712],[9.561,.739],[9.39,.737],[9.348,.715]],7,a,PI/12);
      for(const x of [9.671,9.853])b.bolt(g,around(x,x>9.8?.692:.721,a+.025),[1,0,0],.0078,b.near?'sooted':undefined);
    }
    for(const [x,r]of [[9.916,.659],[9.936,.654]])b.rim(g,b.near?'iron':'steel',x,r,.015,.008,n,start,PI);
  }
  const h=PI/12;
  for(let i=0;i<6;i++){
    const a=start+2*h*(i+.5),anchor=around(10.18,.923,a),axis=vec(0,-sin(a),cos(a));
    const pivot=b.pivot(g,'Ejector flap',anchor,leaf=>{
      const p=(u,v,d=0)=>around(mix(10.18,unitEnd,u),.941-.151*u+d,a+v*h);
      b.grid(leaf,'petal',4,13,(u,v)=>p(u,(v-.5)*1.966));
      liner(b,leaf,p);
      // The sliding tongue lives BETWEEN the skin and its fluted hot
      // face. It is visible in the slot, never on top of the heat shield.
      b.grid(leaf,'sooted',5,9,(u,v)=>p(u*.993,.901+v*(.212+.52*u),-.016));
      b.grid(leaf,'interleaf',1,9,(u,v)=>p(.993,.901+v*.732,mix(-.025,-.011,u)));
      const N=b.micro?48:20;
      b.grid(leaf,'interleaf',1,N,(u,v)=>p(1,(v-.5)*1.97,-.038*u));
      b.grid(leaf,'titanium',2,N,(u,v)=>p(.998+.0028*sin(PI*u),(v-.5)*1.985,-.0036*u));
      b.grid(leaf,'steel',1,N,(u,v)=>p(mix(.988,1,u),(v-.5)*1.976,-.038));
      b.grid(leaf,'oxidized',1,N,(u,v)=>p(mix(.982,.997,u),(v-.5)*1.977,.0008));
      if(b.micro)for(let j=0;j<8;j++){
        const v=((j+.5)/8-.5)*1.927;
        b.bolt(leaf,p(1,v,-.021),[1,0,0],.0037,'steel');
      }
      for(const t of sides){
        b.grid(leaf,'interleaf',6,1,(u,v)=>p(u,t*.981,-.039*v));
        b.grid(leaf,'rimDark',3,2,(u,v)=>p(u,t*(.929+.046*v),.0013));
        if(!b.flight){
          b.rod(leaf,'interleaf',p(.273,.983*t,.002),p(.998,.983*t,.002),.0041,.0037,7);
          for(const k of [.027,.274,.631,.913,.982])b.bolt(leaf,p(k,t*.946,.002),around(0,1,a+t*h),.0056,b.near?'sooted':'mag');
        }
      }
      b.grid(leaf,'duct',2,2,(u,v)=>p(.99*u,.936+.152*v,-.006-.017*v));
      if(!b.flight){
        for(const v of [-.923,-.31,.31,.923])b.bolt(leaf,p(.048,v,.001),around(0,1,a+v*h),.009,b.near?'sooted':'mag');
        for(const t of sides){
          b.rod(leaf,'iron',p(.014,t*.048,-.004),p(.014,t*.871,-.004),.016,.016,10);
          for(const v of [.164,.476,.768])b.rod(leaf,b.near?'oxidized':'nickel',p(.015,t*v,-.003),p(.015,t*(v+.097),-.003),.019,.019,10);
        }
      }
    });
    petals.push({pivot,axis});
  }
}
