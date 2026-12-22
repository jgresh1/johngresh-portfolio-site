import {WELLS,bodyZ,wingZ,sides,step,mix} from './shape.js';

export const underside=(x,y)=>Math.abs(y)<1.846?bodyZ(x,y,-1):wingZ(x,y,-1);
const aftCut=10.295;

// The moving sheet shares the conic of the belly. Coordinates u and v
// run along the hinge and from the pin to the opposite edge respectively.
function stamping(b,leaf,pt,l,w,kind){
  const nose=kind==='nose',aft=kind==='aft';
  const n=aft?14:7,k=nose?9:aft?6:30;
  const skin=(u,v)=>pt(u,v,0);
  b.sheet(leaf,'skin',-1,n,k,skin);
  b.grid(leaf,'insideDoor',n,k,(u,v)=>pt(u,v,.021));
  for(const p of [0,1]){
    b.grid(leaf,'joint',1,k,(u,v)=>pt(p,v,.021*u));
    b.grid(leaf,'joint',n,1,(u,v)=>pt(u,p,.021*v));
  }
  if(b.flight)return;

  // Folded edge and compressed weather strip along each return.
  for(const end of [0,1]){
    const d=end?-1:1;
    for(const [m,h,a,c]of [['forged',.022,.007,.023],['gasket',.024,.011,.018]]){
      b.grid(leaf,m,n,1,(u,v)=>pt(u,end+d*mix(a,c,v)/w,h));
      b.grid(leaf,m,1,k,(u,v)=>pt(end+d*mix(a,c,u)/l,v,h));
    }
  }
  // Roll a top-hat section out of the inside face. End the shorter
  // stringers at the two end rails so there are no loose rods.
  function hat(along,q,a,c,width){
    const p=along?(t,h,z)=>pt(t,q+h/w,z):(t,h,z)=>pt(q+h/l,t,z);
    const len=(c-a)*(along?l:w),slices=along?5:k;
    const shape=[[-1,.021],[-.703,.024],[-.49,.039],[-.39,.041],[.39,.041],[.49,.039],[.703,.024],[1,.021]];
    for(let i=1;i<shape.length;i++){
      const [r,y]=shape[i-1],[R,Y]=shape[i];
      b.grid(leaf,i===4?'titanium':i===1||i===7?'forged':'mag',slices,1,
        (u,v)=>p(mix(a,c,u),mix(r,R,v)*width,mix(y,Y,v)));
    }
    for(const t of [a,c])b.grid(leaf,'forged',1,1,(u,v)=>p(t,mix(-.465,.465,u)*width,.021+.02*v));
    if(b.micro){
      const n=Math.ceil(len/.132);
      for(let j=0;j<n;j++){
        const t=mix(a,c,(j+.5)/n);
        b.bolt(leaf,p(t,0,.041),[0,0,1],.0042,'steel');
      }
    }
  }
  const ends=.045/w;
  for(const v of [ends,1-ends])hat(true,v,.028/l,1-.028/l,.023);
  const ribs=nose?[.024,.217,.407,.587,.789,.974]:aft?[.084,.379,.621,.916]:[.039,.332,.668,.961];
  for(const u of ribs)hat(false,u,ends,1-ends,.026);
  if(!nose){
    for(const v of aft?[.518]:[.268,.746]){
      for(let i=1;i<ribs.length;i++)hat(true,v,ribs[i-1]+.02/l,ribs[i]-.02/l,.014);
    }
  }
  if(b.micro){
    // Small rolled lip on the outer surface along the locking edge.
    for(const u of [0,1]){
      const count=Math.ceil(w/.124);
      for(let i=0;i<count;i++){
        const v=(.5+i)/count;
        b.rod(leaf,'forged',pt(u?1-.026/l:.026/l,v,.02),pt(u?1-.026/l:.026/l,v,.026),.0045,.0045,9);
      }
    }
  }
  if(!aft){
    const f=nose?.34:.833;
    for(const u of [.094,.892]){
      b.box(leaf,'iron',pt(u,f,.033),[.068,.055,.023]);
      b.rod(leaf,'keeper',pt(u,f,.041),pt(u,f,.059),.016,.012,6);
      b.bolt(leaf,pt(u,f,.059),[0,0,1],.006);
    }
    // The door bonding jumper terminates in eyelets under two screws.
    const v=nose?.42:.786;
    b.loom(leaf,'cord',[pt(.101,f,.05),pt(.143,v,.052),pt(.282,v,.052),
      pt(.71,v+.022,.053),pt(.838,v,.05),pt(.883,f,.05)],.0051,b.micro?4:1,'keeper');
  }
}
function hinges(b,bay,leaf,origin,pt,count,aft){
  if(b.flight)return;
  // Alternating knuckles have one common pin. The middle leaf follows
  // the panel, and the two outer eyes stay on the bulkhead.
  const along=aft?1:0,dir=aft?[0,1,0]:[1,0,0];
  for(let j=0;j<count;j++){
    const u=mix(.075,.925,j/(count-1)),P=pt(u,0,0);
    const pin=a=>origin.map((n,i)=>i===along?P[along]+a:n);
    b.rod(bay,'steel',pin(-.056),pin(.056),.0056,.0056,10);
    b.rod(leaf,'forged',pin(-.026),pin(.026),.0104,.0104,14);
    b.join(leaf,'mag',pin(0),pt(u,.053,.028),.016,.034,dir);
    for(const v of sides){
      const foot=pt(u,0,.039);
      foot[along]+=v*.04;
      const j=aft?0:1;
      foot[j]=origin[j]+Math.sign(origin[j]-P[j])*(aft?.038:.029);
      b.join(bay,'iron',pin(.04*v),foot,.012,.024,dir);
      b.rod(bay,'mag',pin(.028*v),pin(.052*v),.0105,.0105,14);
      if(b.micro)b.bolt(bay,pin(v*.052),dir.map(c=>c*v),.0056,'steel');
    }
  }
}

export function wellDoors(b,bay,s,main){
  const panels=[],[a,x,t,w]=WELLS[main?'main':'nose'];
  const create=(label,kind,axis,sign,origin,pt,l,w,count)=>{
    const pivot=b.pivot(bay,label,origin,leaf=>{
      stamping(b,leaf,pt,l,w,kind);
      hinges(b,bay,leaf,origin,pt,count,kind==='aft');
    });
    const P=pt(0,0,0),Q=pt(1,1,0);
    panels.push({pivot,kind,sign,axis,limits:[Math.min(P[0],Q[0]),Math.max(P[0],Q[0]),Math.min(P[1],Q[1]),Math.max(P[1],Q[1])]});
  };
  for(const [from,to]of main?[[t,1.474],[w,1.477]]:[[t,.0015]]){
    const inner=from<to,dir=inner?1:-1;
    const X0=a+.003,X1=(main?x:aftCut)-.003;
    const mid=(X0+X1)*.5;
    const Y=from+dir*.027;
    const origin=[mid,s*Y,underside(mid,Y)+.018];
    const pt=(u,v,h)=>{
      const X=mix(X0,X1,u),y=s*mix(Y+dir*.004,to,v);
      return [X,y,underside(X,y)+h];
    };
    const kind=!main?'nose':inner?'inner':'outer';
    create(!main?'Nose doors':inner?'Inboard door':'Outboard door',kind,'x',-dir*s,origin,pt,X1-X0,Math.abs(to-Y)-.004,main?4:5);
    // Fixed reveal along the opening, leaving the axis inside the skin.
    b.sheet(bay,'skin',-1,8,1,(u,v)=>{
      const X=mix(a,main?x:aftCut,u),y=s*(from+v*dir*.024);
      return [X,y,underside(X,y)];
    });
    b.grid(bay,'joint',8,1,(u,v)=>{
      const X=mix(a,main?x:aftCut,u),y=s*(from+v*dir*.032);
      return [X,y,underside(X,y)+.009];
    });
  }
  // The aft nose panel swings around a transverse axis. The two longer
  // forward panels move to either side of the descending wheel pack.
  if(!main&&s>0){
    const X=x-.035;
    const pt=(u,v,h)=>{
      const y=mix(-t+.004,t-.004,u),x=mix(X-.005,aftCut+.002,v);
      return [x,y,underside(x,y)+h];
    };
    create('Aft door','aft','y',-1,[X,0,underside(X,0)+.031],pt,2*t-.008,X-aftCut-.007,3);
    b.sheet(bay,'skin',-1,1,14,(u,v)=>{
      const a=x-u*.033,y=t*(2*v-1);
      return [a,y,underside(a,y)];
    });
    b.grid(bay,'joint',1,14,(u,v)=>{
      const a=x-u*.041,y=t*(2*v-1);
      return [a,y,underside(a,y)+.008];
    });
  }
  return panels;
}

export function trackDoors(doors,gear){
  const arm=step(.16,.902,gear);
  // Hydraulic inner leaf leads the gear. The linked outboard and nose
  // doors then follow the strut, opening rapidly for the tyre shoulders.
  for(const {pivot,kind,sign,axis}of doors){
    let angle;
    if(kind==='inner')angle=1.665*step(0,.159,gear)-.371*step(.714,.962,gear);
    if(kind==='outer')angle=1.738*(1-(1-arm)**3);
    if(kind==='nose')angle=1.627*(1-(1-arm)**9);
    if(kind==='aft')angle=1.524*(1-(1-arm)**2);
    pivot.rotation[axis]=sign*angle;
  }
}
