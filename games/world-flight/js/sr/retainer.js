// Pressure suit harness and flotation retainer. All straps use the chest
// profile, including sewn selvages on both edges and folded return tabs.
import {T,vec,PI,TAU,cos,sin,step,group,mix,sample,sides,at,circular} from './shape.js';
const chest=[[.718,.163,.198],[.787,.136,.196],[.826,.111,.166],[.855,.086,.105]];
const width=[[.234,.139],[.307,.153],[.394,.149],[.537,.155],[.692,.163],[.742,.164],[.785,.132],[.832,.085]];
const point=(z,y,d=0)=>{
  const h=at(z,width),front=.055*step(.263,.568,z)*(1-step(.743,.806,z));
  const r=Math.sqrt(Math.max(0,1-(y/.204)**2));
  return [-.247-(h+front)*r-d,y,z];
};
function straps(b,g,pts,w,m='strap'){
  const curve=new T.CatmullRomCurve3(pts.map(p=>vec(...p)));
  const q=(u,v,d=0)=>{
    const p=curve.getPointAt(u),t=curve.getTangentAt(u);
    // Let the edges follow the curve of the pressure bladder as the
    // harness wraps the chest. At the crown the belt banks outward.
    const dy=v*w;
    const bank=step(.774,.816,p.z);
    const drop=step(.808,.831,p.z);
    const x=point(p.z,p.y+dy)[0]-point(p.z,p.y)[0];
    p.y+=dy;p.x+=d*t.z+x*(1-bank)*step(.311,.433,p.z);
    p.z-=d*t.x+Math.sign(p.y)*dy*.418*drop;
    // Project the return over the garment instead of burying either
    // selvedge in the neck of the suit.
    if(p.z>.721&&p.x<-.247){
      const z=p.z-.003;
      const front=at(z,chest)*Math.sqrt(Math.max(0,1-(p.y/at(z,chest,2))**2));
      p.x=Math.min(p.x,-.247-front-.004-d);
    }
    return p.toArray();
  };
  b.grid(g,m,48,5,(u,v)=>q(u,v-.5));
  if(!b.flight)for(const d of sides){
    b.grid(g,'selvedge',29,1,(u,v)=>q(u,(.449+v*.051)*d,.0008));
    b.wire(g,m,sample(31,u=>q(u,.5*d)),.00198,6,42);
    b.grid(g,'lining',31,1,(u,v)=>q(u,(.387+v*.019)*d,.0017));
  }
}
function harnessClip(b,g,z,y){
  const pin=point(z,y,.014);
  const frame=group(g,'Harness adjuster',...pin);
  b.cover(frame,'mag',[0,0,0],[.012,.066,.052],.004);
  b.box(frame,'strap',[-.006,0,.004],[.006,.052,.04]);
  for(const d of sides){
    b.box(frame,'steel',[-.01,.029*d,0],[.008,.006,.054]);
    b.rod(frame,'steel',[-.01,-.029,.019*d],[-.01,.029,.019*d],.005);
  }
  b.box(frame,'keeper',[-.013,0,.001],[.006,.06,.01]);
  b.bolt(frame,[-.015,.021,.001],[-1,0,0],.003);
  b.bolt(frame,[-.015,-.021,.001],[-1,0,0],.003);
}
export function retainer(b,g){
  for(const s of sides){
    const vest=(u,v,d=0)=>{
      const y=(.002+v*(.173-.037*step(.61,.785,u)))*s;
      return point(u,y,d-.024*step(.81,.999,v));
    };
    const patch=(u,v,d=0)=>vest(.304+.48*u,v,d);
    b.grid(g,'bladder',24,18,(u,v)=>patch(u,v));
    for(const edge of [0,1]){
      b.wire(g,'knit',sample(26,u=>patch(u,edge,.002)),.004,6,29);
      b.wire(g,'knit',sample(14,u=>patch(edge,u,.002)),.003);
    }
    b.grid(g,'knit',18,1,(u,v)=>patch(u,.029+.011*v,.001));
    const lanyard=[[-.056,.125*s,.842],[-.116,.134*s,.825],[-.174,.138*s,.831],[-.246,.137*s,.849],
      [-.302,.136*s,.836],[-.348,.133*s,.804],point(.765,.133*s,.007),point(.723,.133*s,.007),
      point(.608,.136*s,.007),point(.493,.127*s,.007),point(.407,.113*s,.011),
      point(.338,.069*s,.024),point(.303,.01*s,.015)];
    straps(b,g,lanyard,.047);
    harnessClip(b,g,.491,.127*s);
    b.wire(g,'strap',[[-.032,.136*s,.231],[-.19,.169*s,.246],[-.34,.141*s,.311],point(.316,.051*s,.013)],.017);
    const fitting=(d,r=0,h=0)=>point(.645+h,s*(.062+r),d);
    for(const [m,a,x,r]of [['gasket',-.375,-.432,.031],['steel',-.431,-.443,.029],['joint',-.442,-.455,.025]])
      b.rod(g,m,[a,.09*s,.716],[x,.09*s,.716],r,r,19);
    const boss=group(g,s<0?'Vent control':'Suit pressure control',...fitting(.004));
    boss.rotation.z=-s*.223;
    const R=s<0?.784:1;
    for(const [m,x1,x2,r]of [['gasket',.001,.014,.053],['mag',.013,.029,.049],['brass',.028,.043,.044],
      ['steel',.042,.051,.034],['rubber',.05,.059,.029],['mag',.058,.064,.017]]){
      b.rod(boss,m,[-x1,0,0],[-x2,0,0],r*R,r*R,23);
    }
    if(!b.flight){
      circular(8,a=>b.bolt(boss,[-.032,R*.039*sin(a),R*.039*cos(a)],[-1,0,0],.0031));
      for(let j=0;j<7;j++){
        const y=(j-3)*.0049;
        const w=.022*R*Math.sqrt(1-(y/.021)**2);
        b.rod(boss,'mag',[-.06,-w,y],[-.06,w,y],.00096,.00096,6);
      }
      const cap=point(.556,.057*s,.004);
      b.rod(g,'mag',cap,[cap[0]-.015,cap[1],cap[2]],.019);
      b.rod(g,'joint',[cap[0]-.015,cap[1],cap[2]],[cap[0]-.021,cap[1],cap[2]],.016);
      b.loom(g,'sheath',[[cap[0]-.018,cap[1],cap[2]],point(.543,.056*s,.032),point(.483,.049*s,.027),
        point(.417,.082*s,.036),point(.388,.141*s,.02),[-.247,s*.179,.316],[-.156,s*.169,.243]],.0067,3);
    }
  }
  b.rod(g,'iron',[-.393,0,.317],[-.424,0,.317],.047,.047,24);
  b.rod(g,'nickel',[-.423,0,.317],[-.432,0,.317],.04,.039,24);
  b.rod(g,'rubber',[-.431,0,.317],[-.439,0,.317],.031,.031,24);
  b.rod(g,'red',[-.438,0,.317],[-.445,0,.317],.017,.017,18);
}
export function faceSeal(b,g){
  // Visor hinge, anti-suffocation valve and drinking port.
  for(const s of sides){
    const p=(d,r=0,h=0)=>[-.134-.866*d+r*.491,s*(.052+.5*d+r*.87),-.083+h];
    const disk=(mat,a,c,r,n)=>b.rod(g,mat,p(a),p(c),r,r,n);
    disk('joint',-.021,.006,.026,24);
    disk('helmet',.004,.013,.023,25);
    disk('steel',.013,.017,.018,22);
    if(s>0){
      disk('mag',.016,.021,.015,21);
      disk('iron',.02,.023,.01,7);
      disk('seal',.022,.024,.006,16);
    }else{
      disk('dark',.016,.019,.015,22);
      for(let j=-2;j<=2;j++)b.rod(g,'nickel',p(.019,.004*j,-.011),p(.019,.004*j,.011),.0014,.0012,6);
    }
    // The keeper follows the lower lip of the visor, clear of the lens.
    b.wire(g,'mag',[p(.008,.018,-.013),[-.109,s*.091,-.093],[-.082,s*.115,-.088],[-.049,s*.133,-.079],[-.027,s*.139,-.063],[.003,s*.145,-.032]],.0043,8,20);
  }
  b.cover(g,'helmet',[-.139,0,-.102],[.042,.088,.041],.015,[0,-.14,0]);
  b.cover(g,'joint',[-.158,0,-.095],[.012,.045,.021],.004);
  b.box(g,'titanium',[-.165,0,-.096],[.007,.04,.009]);
}
