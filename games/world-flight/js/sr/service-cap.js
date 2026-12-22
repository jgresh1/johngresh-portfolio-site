import {around,PI,TAU,sides,sin,cos,sample} from './shape.js';
import {ink} from './finish.js';

// An identification plate drawn for the reconstruction. The casting and
// plate share the same transform, including the downward-facing half.
function identification(){
  return ink('J58 data plate',768,516,(c,w,h)=>{
    c.fillStyle='#242421';c.fillRect(0,0,w,h);
    let seed=6290;
    const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296;
    for(let i=0;i<5803;i++){
      c.fillStyle='rgba(214,198,173,'+rnd()*.164+')';
      c.fillRect(rnd()*w,rnd()*h,.3+rnd()*9,.51+rnd());
    }
    c.fillStyle=c.strokeStyle='#d7d3bc';c.lineWidth=4;c.strokeRect(22,21,w-44,h-42);
    c.textAlign='center';c.font='bold 49px Arial';c.fillText('TURBOJET ENGINE',384,95);
    c.fillRect(47,122,674,5);
    c.font='bold 30px Arial';
    c.fillText('TYPE',180,176);c.fillText('MODEL',536,176);
    c.font='bold 99px Arial';c.fillText('J58',182,284);c.fillText('JT11D',531,284,307);
    c.fillRect(333,143,3,158);c.fillRect(47,321,674,5);
    c.font='bold 32px Arial';c.fillText('UNIT',132,379);
    c.fillRect(229,343,463,53);c.fillStyle='#292621';
    c.font='bold 43px monospace';c.fillText('3   5   9',456,387);
    c.fillStyle='#d7d3bc';c.font='bold 29px Arial';c.fillText('P & W       •       U.S.A.',384,458);
    for(let i=0;i<63;i++){
      c.fillStyle='rgba(51,44,39,.42)';
      c.fillRect(rnd()*w,rnd()*h,3+rnd()*92,.68+rnd());
    }
  });
}
export function serviceCap(b,g,f,a){
  const normal=around(0,1,a);
  const hub=t=>f(.052,0,t);
  const rim=(m,u,v,r,q=r,n=b.lite?24:54)=>b.rod(g,m,hub(u),hub(v),r,q,n);
  rim('cast',.068,.137,.076,.068);
  rim('iron',.134,.146,.068);
  rim('mag',.141,.167,.07,.067);
  rim('steel',.164,.177,.069);
  rim('titanium',.176,.181,.068,.064);
  rim('cast',.18,.183,.061,.06);
  rim('joint',.182,.185,.042);
  rim('keeper',.184,.189,.04);
  rim('iron',.187,.19,.033);
  rim('brass',.189,.203,.031,.029,6);
  rim('keeper',.2029,.2033,.017,.0161);
  rim('dark',.2032,.204,.008,.007,6);
  for(let i=0;i<6;i++){
    const t=i*TAU/6+.4;
    b.bolt(g,f(.052+.052*cos(t),.052*sin(t),.182),normal,.0049,'mag');
  }
  if(b.micro){
    const twist=(t,d)=>{
      const phi=41*PI*t+d;
      return f(.052+.021+.043*t+.00068*cos(phi),-.012-.066*t,
        .195-.061*t+.029*sin(t*PI)+.00068*sin(phi));
    };
    for(const d of [0,PI])b.wire(g,'nickel',sample(40,t=>twist(t,d)),.00059,5,74);
    b.rod(g,'iron',f(.116,-.078,.081),f(.116,-.078,.136),.0065,.0061,10);
    b.bolt(g,f(.116,-.078,.135),normal,.0058,'mag');
    for(const s of sides){
      // Fins on the cast shoulder, peened edges on the stamped cap.
      for(let j=0;j<3;j++){
        const v=s*(.026+.015*j);
        b.rod(g,'mag',f(-.008,v,.083),f(.017,v,.13),.0044,.0042,10);
      }
    }
  }
  b.m.j58plate??=identification();
  const centre=-.074,bx=.098,by=.069;
  b.cover(g,'titanium',f(centre,0,.0867),[bx,.0042,by],.0016,[a,0,0]);
  b.plate(g,b.m.j58plate,f(centre,0,.08892),bx-.001,by-.001,normal,around(0,1,a-PI/2));
  for(const s of sides)for(const d of sides){
    const at=t=>f(centre+s*.042,.027*d,t);
    b.rod(g,'iron',at(.0886),at(.0892),.0039,.004,15);
    b.rod(g,'nickel',at(.0891),at(.09),.0034,.0029,15);
    if(b.micro)b.rod(g,'joint',at(.0899),at(.0902),.0008,.0006,9);
  }
}
