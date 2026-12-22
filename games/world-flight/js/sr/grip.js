import {T,vec,group,PI,TAU,cos,sin,mix,fair,step,sides,circular} from './shape.js';
import {ink} from './finish.js';
import {flushHead} from './retainers.js';

// View from the seat. All points on the sloped face are local to the
// column, so the printed legend, switches, and input targets move together.
function gripPrint(b){
  if(b.m.gripType)return b.m.gripType;
  const R=b.micro?896:512;
  const label=ink('Control grip',R,R,(c,w,h)=>{
    c.scale(w/128,h/128);c.translate(71,38);c.textAlign='center';c.textBaseline='middle';
    c.fillStyle='#dfded4';c.font='bold 3.5px Arial';
    const word=(s,x,v,angle)=>{
      c.save();c.translate(x,-v);c.rotate(-angle);c.fillText(s,0,0);c.restore();
    };
    word('INPH',-30.4,-16.6,.304);word('TRIM',3.1,-17.5,.062);
    word('CSC',31.5,.09,.289);word('NWS',32.6,-3.99,.289);
    c.font='bold 2.46px Arial';
    const arc=(text,dir,r,k)=>{
      for(let i=0;i<text.length;i++){
        const a=(i-(text.length-1)/2)*.106*dir+k;
        word(text[i],2.2+dir*r*sin(a),8+dir*r*cos(a),-a);
      }
    };
    arc('NOSE DOWN',1,18.37,-.325);arc('NOSE UP',-1,18.42,.157);
    for(const d of [-1,1]){
      c.save();c.translate(2.2+d*17.97,-8.01);c.rotate(d*.094);
      c.fillRect(-.43,-3.9,.86,7.8);
      for(const k of [-1,1]){
        c.beginPath();c.moveTo(-1.16,3.32*k);c.lineTo(1.16,3.32*k);c.lineTo(0,5.63*k);c.fill();
      }
      c.restore();
    }
    // Abrasion on the central heel and the aluminium undercoat.
    let seed=4173;
    const rand=()=>(seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296;
    for(const [x,y,a]of [[-32,24,-.13],[18,39,.21],[-9,-26,.419],[12,-14,-.121],[25,-48,-.23]]){
      for(let j=0;j<11;j++){
        const X=x+(rand()-.48)*6,Y=y+(rand()-.5)*6;
        c.fillStyle=j%3?'#595548':'#9e9e8e';
        c.save();c.translate(X,-Y);c.rotate(a+rand()*.44);
        c.fillRect(0,0,.09+rand()*.297,rand()*2.63);c.restore();
      }
    }
  });
  b.m.gripType=label;return label;
}

function gripShell(b,shaft){
  const cap=group(shaft,'Moulded grip',-.004,0,.395);
  cap.rotation.set(.098,-.356,-.023,'YXZ');
  // Stations in the local grip frame. The palm swell and the skirt
  // below the hat are a single casting. The aft surface flattens to
  // receive the controls. The forward edge rolls into the fingertips.
  const sections=[
    [-.208,-.046,.009,-.039,-.102],[-.191,-.055,.018,-.026,-.105],
    [-.173,-.055,.022,-.016,-.099],[-.149,-.047,.019,-.012,-.091],
    [-.126,-.044,.021,-.009,-.085],[-.093,-.042,.024,-.004,-.079],
    [-.068,-.039,.026,.001,-.076],[-.054,-.039,.028,.0018,-.075],
    [-.042,-.041,.03,.001,-.074],[-.033,-.044,.033,.0004,-.073],
    [-.024,-.052,.0355,0,-.072],[-.017,-.064,.037,0,-.071],
    [-.01,-.067,.039,0,-.069],[.003,-.068,.044,0,-.067],
    [.013,-.063,.047,0,-.061],[.021,-.051,.046,0,-.056],
    [.027,-.032,.04,0,-.049],[.0305,-.019,.034,-.00051,-.042],
    [.033,-.009,.027,-.0035,-.034],[.0346,-.002,.019,-.008,-.029],
    [.0353,.007,.008,-.016,-.017],[.03531,.0075,.0075,-.0165,-.0165]
  ];
  const [lo,hi,fwd,back]=[1,2,3,4].map(i=>fair(sections,i));
  const surf=(z,q,d=0)=>{
    const left=lo(z),right=hi(z);
    const depth=fwd(z)-back(z),width=.5*(right-left);
    const transition=step(-.085,-.022,z);
    const a=Math.acos(Math.max(-1,Math.min(1,cos(q)))),edge=1.049;
    const flank=a<edge?0:(Math.min(PI*.5,a)-edge)/(PI*.5-edge)*PI*.5;
    const dx=a>PI/2?.187+.813*(-cos(a)):.187*(1-cos(flank));
    const dy=a>PI/2?sin(a):a>edge?.774+.226*sin(flank):.774*a/edge;
    const x=mix((1-cos(a))*.5,dx,transition);
    const y=mix(sin(a),dy,transition)*Math.sign(sin(q));
    const curl=.0043*cos((z+.147)*244)*Math.exp(-(((z+.117)*13)**4))*(1-cos(a))**4/16;
    return [fwd(z)-depth*x+curl+d*cos(q),left+width*(1+y)+d*sin(q),z];
  };
  const stations=sections.slice(1).flatMap(([z],i)=>{
    const t=sections[i][0],N=Math.max(2,Math.ceil((z-t)/(b.micro?.0026:.0048)));
    return Array.from({length:N},(_,j)=>mix(t,z,j/N));
  });
  stations.push(sections.at(-1)[0]);
  const mould=b.m.gripMould??=b.m.inspection.clone();
  mould.name='Black moulding';mould.color.setHex(0x201f21);mould.roughness=.333;mould.metalness=.266;
  mould.customProgramCacheKey=()=>b.lite?'grip-mould-s':'grip-mould';
  mould.onBeforeCompile=(sh,r)=>{
    b.m.inspection.onBeforeCompile.call(b.m.inspection,sh,r);
    sh.fragmentShader=sh.fragmentShader.replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
      vec2 st=vec2(factory.y+factory.x*.29,factory.z+factory.x*.84);
      vec3 fleck=texture2D(shopMap,st*5.71).rgb;
      float mottling=texture2D(shopMap,st*2.57).g;
      float polish=smoothstep(.08,.72,abs(sin(stockUV.y*6.28318)));
      float wipe=smoothstep(.51,.88,mottling+.20*fleck.g);
      float chip=smoothstep(.71,.927,mottling*.67+fleck.r*.49)*polish;
      diffuseColor.rgb*=.769+fleck.g*.63;
      diffuseColor.rgb+=vec3(.102,.087,.058)*chip;
      roughnessFactor=clamp(.346+fleck.g*.157-.145*polish-.088*wipe,.19,.65);`);
  };
  b.grid(cap,mould,stations.length-1,b.micro?94:48,(u,v,i)=>surf(stations[i],TAU*v),true);
  if(!b.flight){
    for(const d of sides){
      b.grid(cap,'plateLip',68,1,(u,v)=>surf(mix(-.173,.017,u),d*(1.972+.017*v),.00017));
      for(let j=0;j<(b.micro?47:15);j++){
        const z=mix(-.15,.024,(j*.618033989)%1),a=d*(.824+.48*sin(j*17));
        const l=.00041+.00328*cos(j*79)**8;
        b.rod(cap,j%3?'rimDark':j%2?'mag':'keeper',surf(z,a,.00007),surf(z+l,a+.013,.00011),.000216,.000071,4);
      }
    }
    // Keep the label stock inside the flattest area of the casting.
    b.add(cap,gripPrint(b),new T.PlaneGeometry(.128,.128)
      .applyMatrix4(new T.Matrix4().makeBasis(vec(0,1,0),vec(0,0,1),vec(1,0,0)))
      .translate(.00017,-.007,-.026));
  }
  return cap;
}
const pushed=(p,k)=>p.pressed===k&&p.elapsed-p.lastPress<.21;
function trimHat(b,face,input){
  const f=group(face,'Trim',0,.0022,.008);
  const pad=(g,m,a,h,r,R=r,n=40)=>b.rod(g,m,[a,0,0],[h,0,0],r,R,n);
  for(const [m,x,h,r,R]of [['rubber',-.002,.002,.01675,.01685],['blackPaint',.002,.003,.01658,.01587],
    ['mag',.003,.0036,.0158,.0156],['seal',.0036,.0042,.01555,.0141]])pad(f,m,x,h,r,R);
  const hat=group(f,'Trim hat',.0043);
  const N=b.micro?64:30;
  const ribs=[[0,.0109],[.004,.012],[.005,.0146],[.0067,.0147]];
  for(let j=0;j<9;j++){
    const x=.0067+.00123*j,r=.0147-.001119*j;
    ribs.push([x+.00034,r-.00073],[x+.00046,r-.00119],[x+.00097,r-.00121],[x+.00123,r-.001119]);
  }
  b.add(hat,'machined',new T.LatheGeometry(ribs.map(([x,r])=>new T.Vector2(r,x)),N).rotateZ(-PI/2));
  for(let j=0;j<9;j++){
    const r=.0136-.001119*j,x=.00734+j*.00123;
    b.add(hat,'fastCap',new T.TorusGeometry(r,.000229,5,N).rotateY(PI/2).translate(x,0,0));
  }
  pad(hat,'nickel',.0175,.0184,.00465,.00438);
  b.bead(hat,'steel',[.0185,0,0],.00436,[.209,1,1]);
  for(const [k,y,z]of [['trimDn',0,1],['trimUp',0,-1],['trimRight',1,0],['trimLeft',-1,0],['trimZero',0,0]]){
    input.register(hat,k,false,'stick',[y||z?.0096:.019,.0113*y,.0113*z],y||z?.009:.0061,'press');
  }
  input.animations.push(p=>{
    hat.rotation.y=.29*(pushed(p,'trimUp')-pushed(p,'trimDn'));
    hat.rotation.z=.29*(pushed(p,'trimRight')-pushed(p,'trimLeft'));
    hat.position.x=pushed(p,'trimZero')?.002:.0043;
  });
}
function switchgear(b,g,input){
  const base=group(g,'Interphone switch',0,-.041,.0033);
  base.rotation.x=.52;
  const disc=(h,m,x,X,r,R=r,n=26)=>b.rod(h,m,[x,0,0],[X,0,0],r,R,n);
  disc(base,'seal',-.002,.003,.0193,.0189);
  disc(base,'inspection',.003,.006,.01896,.01691);
  disc(base,'blackPaint',.006,.007,.01643,.01568);
  disc(base,'joint',.007,.0074,.0142);
  const rocker=group(base,'Interphone',.007);
  b.cover(rocker,'fastCap',[.003,0,0],[.009,.022,.027],.0036);
  b.cover(rocker,'titanium',[.006,0,0],[.0053,.0218,.0266],.0025);
  for(let j=-3;j<=3;j++){
    const z=j*.00333,span=.0104-.00077*(Math.abs(j)/3)**4;
    b.rod(rocker,'joint',[.0081,-span,z+.00111],[.0081,span,z+.00111],.00082,.00082,7);
    b.rod(rocker,'nickel',[.00817,-span,z],[.00817,span,z],.00125,.00125,b.micro?12:7);
  }
  input.register(rocker,'comm',false,'stick',[.01,0,0],.0206,'press');
  const button=group(g,'Steering control',0,.0323,.0164);
  disc(button,'seal',-.001,.00175,.01185);
  disc(button,'mag',.00175,.003,.0114,.0109,16);
  disc(button,'blackPaint',.003,.00675,.0107,.00947);
  disc(button,'keeper',.00675,.0075,.00943,.00867);
  disc(button,'rubber',.0075,.008,.0087,.00813);
  const tip=group(button,'CSC and steering',.0079);
  disc(tip,'cream',-.002,.00648,.00671,.00643);
  disc(tip,'cream',.00648,.0073,.00643,.00591);
  b.bead(tip,'cream',[.0073,0,0],.00591,[.178,1,1]);
  input.register(tip,'csc',false,'stick',[.0084,0,0],.0126,'press');
  input.animations.push(p=>{
    rocker.rotation.y=(p.sw.comm?1:-1)*.227;
    tip.position.x=pushed(p,'csc')?.004:.0079;
  });
}
export function grip(b,shaft,input){
  const cap=gripShell(b,shaft);
  switchgear(b,cap,input);trimHat(b,cap,input);
  input.register(shaft,'stick',false,'stick',[-.002,0,.308],.059,'stick','Pitch and roll');
  b.rod(shaft,'seal',[0,0,.166],[0,0,.184],.059,.059,42);
  b.rod(shaft,'blackPaint',[0,0,.184],[0,0,.207],.059,.048,42);
  b.rod(shaft,'fastCap',[0,0,.207],[0,0,.212],.048,.046,42);
  b.rod(shaft,'rubber',[0,0,.212],[0,0,.22],.046,.042,42);
  if(b.flight)return;
  for(const [z,r]of [[.169,.059],[.182,.059],[.201,.051]])b.add(shaft,'lockRing',new T.TorusGeometry(r,.00094,5,49).translate(0,0,z));
  for(const s of sides){
    const p=[.002,s*.047,.199];
    b.rod(shaft,'blackPaint',p,[.002,s*.056,.199],.0107,.0095,19);
    flushHead(b,shaft,[.002,s*.056,.199],[0,s,0],.0064,.99+s,'steel');
  }
  // A small arc of chipped finish between the hand and the thumb rest.
  circular(39,(a,i)=>{
    const r=.04246+.00007*sin(a*3);
    const point=w=>[r*cos(a+w),r*sin(a+w),.2197];
    b.rod(shaft,i%3?'plateLip':'mag',point(0),point(.047+.071*sin(3*a)**4),.00051,.00022,5);
  });
}
