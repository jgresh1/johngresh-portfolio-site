import {T,group,vec,sides,PI,TAU,sin,cos,mix,clamp,step,blend,sample,circular} from './shape.js';
import {flushHead} from './retainers.js';
import {ink} from './finish.js';
import {crew} from './suit.js';

// Flexible cover over a profiled head pad. The hollow under the helmet
// follows the helmet radius in each station. Both the seam and lacing
// use the same pattern in the inspection model and the flight mesh.
export function seatPad(b,g,rear,top=rear?.985:1.006){
  const base=group(g,'Head cushion',0,0,top);
  const radius=t=>Math.sign(t)*Math.abs(t)**.465;
  const point=(u,v,f=0,d=0)=>{
    const a=u*TAU,Y=radius(cos(a)),Z=radius(sin(a));
    const y=.143*v*Y*(1-.093*Math.max(0,-Z)**2*v);
    const z=v*Z*.091;
    const w=step(.59,1,v);
    const crease=.0017*w*(.61*sin(36*a+3.11*v)+.439*sin(22*a-8.2*v)+.23*sin(61*a+3*v));
    const face=(rear?-.025:-.044)-.032*(y/.143)**2-.021*(z/.091)**2+.009*w+crease;
    return [mix(face,.046,f)-d,y,z];
  };
  const n=b.micro?80:b.lite?36:44,r=b.micro?16:7;
  b.grid(base,'pad',r,n,(v,u)=>point(u,.92*v),true);
  b.grid(base,'pad',6,n,(v,u)=>point(u,.92+.08*sin(v*PI*.5),.136*(1-cos(v*PI*.5))),true);
  b.grid(base,'pad',3,n,(v,u)=>point(u,1,.136+.864*v),true);
  b.grid(base,'seat',3,n,(v,u)=>point(u,1-v,1),true);
  if(!b.flight){
    b.wire(base,'pad',sample(n,u=>point(u,1,.332)),.00285,7,n);
    b.wire(base,'gasket',sample(n,u=>point(u,.987,.914)),.003,6,n);
    if(b.micro)for(let j=0;j<84;j++){
      const seam=t=>point((j+t)/84,.934,.0018,.00061);
      b.rod(base,'tan',seam(.19),seam(.789),.00044,.0004,5);
    }
  }
}
// Lift rails, bushes and cross stays. Every change of diameter shares
// the same inclined axis, including the cap and the split collar.
function seatGuide(b,g,sy,H,rear){
  const s=Math.sign(sy),z0=-.12,z1=H+.144;
  const foot=z=>[.09+.074*(z-z0)/(z1-z0),sy,z];
  const tube=(m,a,c,r,R=r)=>b.rod(g,m,foot(a),foot(c),r,R,b.micro?28:14);
  tube('steel',z0,H+.054,.029);
  tube('rimDark',H+.049,H+.071,.031);
  tube('brass',H+.067,H+.079,.0315,.0303);
  tube('mag',H+.079,H+.087,.0295,.0268);
  tube('keeper',H+.087,H+.09,.0238);
  tube('machined',H+.089,z1-.004,.0195);
  tube('steel',z1-.006,z1,.0198,.0167);
  tube('lockRing',z1,z1+.004,.011,.009);
  const stay=foot(H+.028);
  b.rod(g,'steel',stay,[.087,s*.126,H+.031],.014);
  const seam=rear?.249:.375;
  for(const z of [.252,.631,H-.064]){
    const [x,y]=foot(z);
    b.join(g,'blackPaint',[x,y,z],[seam,y,z],.039,.032,[0,0,1]);
    b.box(g,'mag',[seam-.015,y,z],[.018,.063,.071]);
    tube('mag',z-.022,z+.022,.0328);
    for(const d of sides){
      tube('rimDark',z+d*.019-.0015,z+d*.019+.0015,.0333);
      if(b.micro)flushHead(b,g,[seam-.024,y,z+d*.026],[-1,0,0],.0052,d*8.172);
    }
  }
  if(!b.micro)return;
  for(let j=0;j<7;j++){
    const [x,y,z]=foot(H+.074),a=TAU*j/7;
    const n=[cos(a),sin(a),-.062*cos(a)];
    flushHead(b,g,[x+.031*n[0],y+.031*n[1],z],n,.0037,j*4.121,'rimDark');
  }
  const [x,y,z]=foot(z1);
  b.rod(g,'keeper',[x,y-.006,z+.004],[x,y+.006,z+.004],.00082,.00082,6);
}
function headCase(b,g,s,h){
  // Stepped head box side, including the sloping lower corner and the
  // starboard / port mirrors of the orange escape legend.
  const rim=[[-.071,.029],[.077,.029],[.093,.011],[.093,-.156],[-.014,-.156],[-.071,-.097]];
  const at=(x,z,v)=>[x,s*(.158+.044*v),h+z];
  const P=(a,t)=>at(...a,t);
  for(let i=0;i<6;i++){
    const q=rim[i],r=rim[(i+1)%6];
    b.join(g,'blackPaint',P(q,.5),P(r,.5),.007,.044,[0,1,0]);
    for(const d of [0,1]){
      b.grid(g,'bleed',1,1,(u,v)=>blend(at(.02,-.048,d),blend(P(q,d),P(r,d),v),u));
    }
    if(!b.micro)continue;
    const a=at(mix(q[0],.02,.123),mix(q[1],-.048,.119),1);
    flushHead(b,g,a,[0,s,0],.0043,i*1.882,'lockRing');
    b.rod(g,'rimDark',P(q,1),P(r,1),.002,.002,7);
  }
  const foot=at(.031,-.123,1);
  b.box(g,'mag',foot,[.076,.006,.024]);
  for(const j of sides)flushHead(b,g,[foot[0]+.028*j,foot[1]+.003*s,foot[2]],[0,s,0],.004,4.241*j);
  const hole=(u,d)=>at(-.014+u,-.012,1+d);
  b.rod(g,'mag',hole(0,-.03),hole(0,.063),.014,.013,15);
  b.rod(g,'joint',hole(0,.061),hole(0,.084),.0104,.0102,15);
  b.plate(g,'seatMark',at(0,-.065,1.019),.111,.053,[0,s,0]);
}
function harness(b,g,s){
  // Centreline splines with true edge and stitch geometry avoid crossed
  // or paper-thin straps at the bends over the shoulder cushions.
  const belt=(tape,width,normal,stitch=true)=>{
    const curve=new T.CatmullRomCurve3(tape.map(p=>vec(...p)));
    const side=vec(...normal),n=b.lite?15:29;
    function p(u,v,l=0){
      const turn=curve.getTangentAt(u);
      const across=turn.clone().cross(side).normalize().cross(turn).normalize();
      const out=turn.clone().cross(across).normalize();
      return curve.getPointAt(u).addScaledVector(across,v*width).addScaledVector(out,l).toArray();
    }
    b.grid(g,'lapKhaki',n,3,(u,v)=>p(u,v-.5,.0019*sin(v*PI)));
    for(const d of sides){
      b.grid(g,'woven',n,1,(u,v)=>p(u,d*.499,.0029*v-.00145));
      if(!b.micro||!stitch)continue;
      for(let j=0;j<54;j++){
        const f=t=>p((j+t)/54,d*.424,.001);
        b.join(g,'cream',f(.1),f(.64),.00069,.00054);
      }
    }
  };
  const y=.121*s;
  b.box(g,'mag',[-.014,y,.889],[.029,.07,.055]);
  b.rod(g,'blackPaint',[-.032,y-.033,.895],[-.032,y+.033,.895],.014);
  belt([[-.014,y,.86],[-.035,y,.908],[-.123,y,.898],[-.161,y,.868],[-.177,y,.757],[-.183,y,.664],
    [-.191,y,.535],[-.204,y,.331],[-.221,y,.237],[-.279,.09*s,.197],[-.342,.043*s,.189]],.059,[0,1,0]);
  belt([[-.127,s*.197,.092],[-.219,s*.202,.171],[-.304,s*.173,.203],[-.326,s*.102,.19],[-.342,s*.013,.184]],.046,[1,0,0],false);
  for(const [dx,h]of [[-.182,.68],[-.211,.325]]){
    const joint=group(g,'Shoulder adjuster',dx,y,h);joint.rotation.y=.087;
    for(const d of sides){
      b.cover(joint,'titanium',[0,d*.034,0],[.014,.008,.058],.0037);
      b.rod(joint,'lockRing',[0,-.033,d*.025],[0,.033,d*.025],.0045,.0045,12);
      b.rod(joint,'mag',[0,-.029,d*.025],[0,.029,d*.025],.005,.005,12);
      b.box(joint,'graphite',[-.003,d*.028,0],[.011,.004,.049]);
      if(b.micro)for(const v of sides)flushHead(b,joint,[-.0074,d*.034,v*.018],[ -1,0,0],.0028,d*.532+v);
    }
    b.rod(joint,'keeper',[-.009,-.036,0],[-.009,.036,0],.0071,.0071,12);
    const angle=(t,u,r=.0091)=>[-.009-r*cos(t),.051*(u-.5),r*sin(t)];
    b.grid(joint,'lapKhaki',5,14,(u,v)=>angle(-1.893+v*3.611,u));
    b.grid(joint,'lapKhaki',3,10,(u,v)=>[-.006-.004*v,.051*(u-.5),.025-.016*v]);
    for(const d of sides){
      b.wire(joint,'woven',sample(11,t=>angle(-1.893+3.611*t,d<0?0:1,.0092)),.001,5,14);
    }
  }
  b.rod(g,'steel',[-.339,.037*s,.179],[-.339,.037*s,.191],.023);
}
// The upholstery is a single welted face. End the sewn troughs before
// the side bolsters so there are no open cuts under the shoulder straps.
function backrest(b,g){
  b.cover(g,'seat',[-.076,0,.537],[.123,.353,.718],.052,[0,.048,0]);
  if(b.flight)return;
  const n=b.micro?43:21;
  const P=(u,v,d=0)=>{
    const z=.205+.681*u,y=(v-.5)*.312;
    const side=Math.pow(Math.abs(v*2-1),4),edge=Math.pow(Math.abs(u*2-1),10);
    const fold=step(.054,.32,Math.abs(v-.5))*.0015*sin(v*17+u*118+cos(14*v+18*u));
    const curve=.0055*cos(Math.PI*2*u*6)*(.91-side*.57);
    const x=-.19+.048*(z-.19)+.023*side+.028*edge+curve+fold;
    return [x-d,y,z];
  };
  b.grid(g,'seat',b.micro?100:45,n,(u,v)=>P(u,v));
  for(const s of [0,1]){
    b.grid(g,'seat',56,4,(u,v)=>blend(P(u,s),[-.084,.333*(s-.5),.205+.681*u],v));
    b.grid(g,'seat',n,5,(u,v)=>blend(P(s,u),[-.086,.298*(u-.5),s?.891:.172],v));
    b.wire(g,'selvedge',sample(60,u=>P(u,s,.0012)),.0028,7,75);
  }
  for(let i=1;i<6;i++){
    const u=i/6;
    b.wire(g,'joint',sample(16,v=>P(u,.032+.936*v,.0002)),.0014,6,23);
    if(b.micro)for(let j=0;j<37;j++){
      const a=t=>P(u+.005,.034+.932*(j+t)/37,.00047);
      b.rod(g,'woven',a(.13),a(.718),.00041,.00041,4);
    }
  }
}

function* chair(b,parent,rear){
  const x=rear?7.573:6.349;
  const g=group(parent,rear?'Observer seat':'Pilot seat',x,0,0);
  const web=group(g,'Loose belts');
  const top=rear?.985:1.006;
  const H=rear?.893:.927;
  b.cover(g,'mag',[-.182,0,.013],[.527,.447,.133],.04);
  b.cover(g,'blackPaint',[.037,0,.54],[.118,.398,.919],.037,[0,.075,0]);
  b.cover(g,'grey',[-.194,0,.093],[.462,.417,.083],.031);
  b.cover(g,'seat',[-.21,0,.139],[.405,.39,.077],.036,[0,-.031,0]);
  for(const s of sides){
    const sy=s*.186;
    b.wire(g,'selvedge',[[-.408,sy,.134],[-.374,sy,.169],[-.162,sy,.176],[-.043,sy,.152]],.004);
    b.box(g,'mag',[-.171,sy,.11],[.418,.036,.106]);
    b.cover(g,'black',[-.017,.189*s,.504],[.151,.038,.716],.015,[0,.052,0]);
    seatGuide(b,g,sy,H,rear);
    headCase(b,g,s,top);yield;
    if(!b.flight){
      for(let j=0;j<7;j++){
        const z=.171+j*.099,p=[.057*z-.019,s*.209,z];
        b.bolt(g,p,[0,s,0],.007);
      }
      for(const d of sides){
        b.rod(g,'nickel',[.106+d*.014,sy,.046],[.118+d*.014,sy,.227],.011);
        b.box(g,'mag',[.127,s*.186,.17+.062*d],[.124,.074,.039]);
      }
      const leg=[[-.35,s*.184,.154],[-.352,s*.204,.212],[-.259,s*.213,.241],[-.153,s*.207,.225],[-.14,s*.194,.151]];
      b.wire(g,'yellow',leg,.011,9,25);
      const arc=new T.CatmullRomCurve3(leg.map(p=>vec(...p)));
      for(let i=0;i<12;i++)b.rod(g,'blackPaint',arc.getPointAt(i/12).toArray(),arc.getPointAt((i+.42)/12).toArray(),.0115,.0115,9);
      harness(b,web,s);yield;
    }
  }
  seatPad(b,g,rear,top);
  b.cover(g,'blackPaint',[.081,0,top-.056],[.096,.296,.213],.033,[0,.069,0]);
  const points=sample(34,u=>[.086,.124*cos(u*TAU),top-.059+.116*sin(u*TAU)]);
  b.wire(g,'cord',points,.008,8,32);
  backrest(b,g);yield;
  if(!b.flight){
    b.rod(web,'mag',[-.341,0,.185],[-.341,0,.205],.041,.04,28);
    b.rod(web,'nickel',[-.341,0,.205],[-.341,0,.212],.034,.033,24);
    b.rod(web,'black',[-.341,0,.212],[-.341,0,.22],.025,.026,22);
    b.box(web,'mag',[-.341,0,.222],[.012,.049,.011],[0,0,.43]);
  }
  const suited=yield* crew(b,g,rear);
  return {g,web,suited,rear};
}
export function* chairs(b,front,back){
  b.m.seatMark=ink('Seat identification',368,180,c=>{
    c.fillStyle='#cb402a';c.beginPath();c.moveTo(9,9);c.lineTo(272,9);c.lineTo(359,90);
    c.lineTo(272,171);c.lineTo(9,171);c.closePath();c.fill();
    c.textAlign='center';c.fillStyle='#f6e4c2';
    c.font='bold 41px Arial';c.fillText('SEAT  GUN',148,57,236);
    c.font='bold 32px Arial';c.fillText('CARTRIDGE',148,102,236);
    c.fillText('INSTALLED',148,147,236);
  });
  const sets=[yield* chair(b,front,false)];
  if(!b.flight)sets.push(yield* chair(b,back,true));
  return {sets,update(p,v){
    for(const {web,suited,rear}of sets){
      const hands=v.mode==='cockpit'&&v.hands&&!rear&&!v.rear&&(v.station==='seat'||v.station==='stick');
      suited.g.visible=!!(hands||v.crew&&v.mode!=='cockpit');
      web.visible=!suited.g.visible;
      if(suited.g.visible)suited.update(p,hands);
    }
  }};
}
