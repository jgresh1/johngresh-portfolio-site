import {mix,step,sides,cos,sin,sample} from './shape.js';
import {ink} from './finish.js';

// The fabric is pulled low under each retaining band. Use one curved
// surface for the cover, lettering, seams and straps so none can float.
function canvas(u,v,h=0){
  const U=u*2-1,V=v*2-1;
  const x=29.21+.322*U,y=.342*V*(1-.042*U**16);
  const d=Math.abs(y)-.187;
  const compression=1-step(.021,.074,Math.abs(d));
  const edge=step(.72,1,Math.max(Math.abs(U),Math.abs(V)));
  const fold=.0037*sin(25*U+4*V)*sin(17*V+4*U)+.0016*sin(51*V+5*sin(6*U))+.002*sin(26*U-19*V);
  const z=1.058-.05*U**14-.044*V**14-.021*compression+.003*sin(5*U+2*V)+
    (.53+.64*edge-.41*compression)*fold;
  return [x,y,z+h];
}
export function packCover(b,g){
  const n=b.micro?56:b.flight?8:26;
  b.cover(g,'tan',[29.21,0,.841],[.64,.663,.297],.052);
  b.grid(g,'webbing',n,n,(u,v)=>canvas(u,v));
  for(const k of [0,1])for(const across of [true,false]){
    const edge=(t,d=.981)=>across?canvas(t,k?d:1-d):canvas(k?d:1-d,t);
    b.grid(g,'webbing',n,6,(t,w)=>{
      const [x,y,z]=edge(t,1),wave=.0034*cos(41*t+w+sin(16*t));
      return [x+(x-29.21)*wave*3,y+y*wave*3,mix(z,.878+.008*sin(t*9),w)];
    });
    if(b.flight)continue;
    b.wire(g,'khaki',sample(n,t=>edge(t,1)),.0045,7,n);
    b.wire(g,'khaki',sample(n,t=>edge(t)),.0015,6,n);
  }
  if(!b.flight){
    const m=b.m.packCard=ink('Parachute stamp',612,315,(c,w,h)=>{
      c.fillStyle='#22221b';c.textAlign='left';c.textBaseline='middle';
      for(const [text,x,y,size]of [['BRAKE CHUTE',32,73,75],['RIBBON   /   40 FT',34,155,45],['S/N     013',35,239,41],['PACK',430,239,39]]){
        c.font='bold '+size+'px Arial';c.fillText(text,x,y,535);
      }
      c.lineWidth=4;c.strokeStyle='#22221b';c.strokeRect(12,9,w-22,h-18);
      c.fillRect(33,197,540,4);
    });
    b.grid(g,m,24,14,(u,v)=>canvas(.582-.182*v,.5+.358*(u-.5),b.micro?.0019:.0037));
  }
  for(const s of sides){
    const strap=(t,f,h=0)=>{
      const v=.5+(s*.187+.066*(f-.5))/.684;
      const [x,y,z]=canvas(t,v,.006+h);
      return [x,s*.187+.066*(f-.5),z];
    };
    b.grid(g,'khaki',n,6,(t,f)=>strap(t,f));
    for(const a of [0,1]){
      b.grid(g,'khaki',n,1,(t,f)=>strap(t,a,-.008*f));
      b.grid(g,'khaki',6,3,(t,f)=>{
        const [x,y,z]=strap(a,t);
        return [x+(a-.5)*.015*sin(2.11*f),y,mix(z,.706,f)];
      });
      if(!b.flight){
        b.wire(g,'webbing',sample(n,t=>strap(t,a)),.0026,6,n);
        b.wire(g,'tan',sample(n,t=>strap(t,a?.932:.068,.00085)),.0011,5,n);
      }
    }
    // A turned return over the roller and a short pull tab.
    const [x,y,z]=strap(.764,.5,.009);
    for(const t of sides){
      b.cover(g,'keeper',[x,y+t*.038,z],[.064,.008,.016],.0034);
      b.rod(g,'mag',[x+.026*t,y-.043,z],[x+.026*t,y+.043,z],.0064,.0064,10);
    }
    b.rod(g,'nickel',[x,y-.037,z+.002],[x,y+.037,z+.002],.007,.007,11);
    b.grid(g,'webbing',18,6,(u,v)=>{
      const [a,k,d]=strap(.758-.163*u,v,.004);
      return [a,k,d+.024*(1-step(.04,.44,u))+.007*step(.86,1,u)];
    });
    if(b.micro)for(const t of sides)for(let j=0;j<22;j++){
      const u=.07+j*.021,v=.5+t*.32;
      b.rod(g,'tan',strap(u,v,.001),strap(u+.012,v,.001),.00073,.00073,4);
    }
    if(!b.flight)for(let j=0;j<(b.micro?5:2);j++){
      const r=s*(.105+j*.018);
      b.wire(g,'cream',[[29.491,r,.777+j*.028],[29.563,r+.047*s,.789+j*.029],
        [29.616,r,.781+j*.015],[29.658,r,.809],[29.691,r,.846],[29.657,r,.887],[29.547,r,.866+j*.014]],.0079,8,22);
    }
  }
}
