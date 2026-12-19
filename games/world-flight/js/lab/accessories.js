import {PI,TAU,sin,cos,vec,plaque} from './metal.js';

// X is expressed in engine lengths and Y/Z in compressor radii. A hose begins
// inside a union and ends inside a boss. The clamps are sampled on that very
// same curve, keeping the saddles and tubes concentric on the bends.
export function equipment(b,twin,shell,mount,core,L,R,H,lite){
  const P=(x,y,z)=>[L*x,R*y,R*z];
  const X=[1,0,0],front=[-1,0,0],top=[0,0,1];
  function skin(g,k,x,y,z,dx,dy,dz,d=.02){
    b.cover(g,k,P(x,y,z),P(dx,dy,dz),Math.min(d*R,dx*L*.493,dy*R*.493,dz*R*.493));
  }
  function roll(g,k,x,X,y,z,r,q=r,n=32){b.rod(g,k,P(x,y,z),P(X,y,z),R*r,R*q,lite?Math.ceil(n*.67):n)}
  function endcap(g,x,y,z,r,fasteners=6,k='steel'){
    roll(g,'dark',x,x+.006,y,z,r*1.04,r*1.04,36);
    roll(g,k,x-.005,x,y,z,r,r*1.043);
    roll(g,k,x-.01,x-.005,y,z,.77*r,.985*r);
    roll(g,'nickel',x-.011,x-.01,y,z,.63*r);
    roll(g,'iron',x-.012,x-.011,y,z,.37*r);
    // Recessed cover with a captive hex plug, crush washer and safety mark.
    roll(g,'dark',x-.01255,x-.0118,y,z,.246*r,.251*r,24);
    roll(g,'brass',x-.0133,x-.01253,y,z,.218*r,.229*r,20);
    roll(g,'machined',x-.016,x-.0133,y,z,.172*r,.188*r,6);
    roll(g,'dark',x-.0161,x-.01591,y,z,.083*r,.086*r,6);
    if(!lite&&r>.112)skin(g,'cream',x-.0111,y+.48*r,z,.00034,r*.19,r*.026);
    for(let j=0;j<fasteners;j++){
      const a=j*TAU/fasteners;
      b.bolt(g,P(x-.005,y+.863*r*cos(a),z+.863*r*sin(a)),front,r*R*.099,'steel');
    }
  }
  function tube(g,k,pts,r=.014,clips=[],nut='brass'){
    const path=b.wire(g,k==='cord'?'sheath':k==='rubber'?'woven':k,pts,R*r,lite?7:10);
    const position=t=>path.getPointAt(t).toArray();
    const dir=t=>path.getTangentAt(t);
    for(let t of [0,1])b.coupling(g,position(t),dir(t).multiplyScalar(t?-1:1).toArray(),R*r,nut);
    for(const t of clips){
      const d=dir(t),p=path.getPointAt(t);
      const radial=vec(0,p.y,p.z).normalize(),near=n=>p.clone().addScaledVector(d,n*R*r).toArray();
      // Sink the mounting stud into the case. A fixed stand-off would
      // leave it hanging in space along the scroll and tapered tail.
      const u=p.x/L;
      const landing=u<.22?.613:u<.278?.725:u<.4?.935:u<.742?.89:.837;
      const foot=radial.clone().multiplyScalar(landing*R);foot.x=p.x;
      b.rod(g,'dark',near(-1.98),near(1.98),1.39*r*R,1.39*r*R,10);
      b.rod(g,'nickel',near(-1.45),near(1.45),1.59*r*R,1.59*r*R,12);
      b.rod(g,'steel',foot.toArray(),p.toArray(),.019*R,.016*R,8);
      if(!lite)b.bolt(g,p.clone().addScaledVector(radial,1.57*r*R).toArray(),radial.toArray(),r*R*.635);
    }
  }
  function nipple(g,u,r,a,length=.065){
    const out=H(u,r+length,a);
    b.rod(g,'forged',H(u,r-(u<.27?.063:.024),a),H(u,r+.008,a),R*.063,R*.061,16);
    b.rod(g,'nickel',H(u,r+.007,a),H(u,r+.025,a),R*.056,R*.047,12);
    b.rod(g,'steel',H(u,r+.019,a),out,.036*R,.032*R,6);
    return out;
  }
  function tag(g,x,y,z,s,w,title,line,id) {
    const h=.469*w,Q=P(x,y,z);
    const depth=.003+.038*R;
    b.box(g,'dark',[Q[0],Q[1]-s*.019*R,Q[2]],[w+.0013,depth,h+.0013]);
    b.plate(g,plaque(title,line,id),[Q[0],Q[1]+s*.00159,Q[2]],w,h,[0,s,0]);
    for(let a of [-1,1])for(let c of [-1,1])b.bolt(g,[Q[0]+a*w*.461,Q[1]+s*.0016,Q[2]+c*h*.38],[0,s,0],w*.015);
  }
  function pins(g,x0,x1,y,z,r,k,count=10){
    for(let j=0;j<count;j++){
      const a=TAU*j/count;
      roll(g,k,x0,x1,y+cos(a)*r,z+sin(a)*r,.006,.006,6);
    }
  }
  // Shaft starter and reduction housing. Front face has a relieved central
  // inspection plug, keeper screws, joint and vent slots around the end bell.
  endcap(core,.015,0,0,.167,twin?8:6,twin?'forged':'alu');
  roll(core,'black',.0014,.0037,0,0,.061,.065,12);
  roll(core,'steel',-.0001,.002,0,0,.047,.048,6);
  const ribs=twin?12:20;
  for(let s=0;s<2;s++){
    b.lathe(shell[s],twin?'black':'bronze',[[.032*L,.206*R],[.033*L,.211*R],[.068*L,.211*R],[.069*L,.206*R]],48,s*PI-PI/2,PI);
  }
  for(let j=0;j<ribs;j++){
    const a=(j+.5)*TAU/ribs;
    b.rod(shell[+(cos(a)<0)],'nickel',H(.03,.212,a),H(.069,.212,a),.006*R,.006*R,7);
  }
  for(let i=0;i<9;i++){
    const a=(i+.5)*TAU/9;
    b.rod(shell[+(cos(a)<0)],'steel',H(.092,.215,a),H(.151,.215,a),.015*R,.015*R,7);
  }
  if(twin){
    // The 18-046 groups electrics, oil supply and accessories at the front.
    // The reservoir is slung below the intake with its pump in the sump.
    const lower=mount[1];
    skin(lower,'forged',.164,0,-.751,.167,.659,.25,.08);
    skin(lower,'blackCell',.156,0,-.871,.166,.716,.269,.088);
    skin(lower,'steel',.151,0,-.78,.168,.716,.038);
    for(const y of [-.241,.241]){
      skin(lower,'nickel',.153,y,-.961,.157,.042,.103);
      b.bolt(lower,P(.092,y,-.99),[0,0,-1],.022*R);
    }
    roll(lower,'steel',.051,.089,.104,-.877,.092);
    endcap(lower,.052,.104,-.877,.094,5);
    skin(lower,'brass',.072,-.146,-.874,.004,.078,.176);
    skin(lower,'glass',.0698,-.146,-.874,.002,.051,.142);
    skin(lower,'oil',.0685,-.146,-.888,.001,.035,.093);
    b.rod(lower,'forged',P(.124,-.813,-.222),P(.124,-.813,-.331),R*.054,R*.047,10);
    tube(lower,'cord',[P(.113,-.354,-.899),P(.113,-.46,-.89),P(.119,-.623,-.787),P(.122,-.812,-.458),P(.124,-.813,-.331)],.019,[]);
    b.rod(lower,'steel',P(.119,-.492,-.813),P(.119,-.341,-.85),.02*R,.026*R,8);
    // Top-mounted high pressure oil filter, pressure pickup and return.
    const upper=mount[0];
    skin(upper,'forged',.166,0,.699,.146,.37,.169);
    skin(upper,'alu',.176,-.033,.806,.117,.378,.111);
    roll(upper,'steel',.076,.228,-.055,.899,.117);
    for(let t of [.084,.138,.221])roll(upper,'edge',t,t+.008,-.055,.899,.122);
    endcap(upper,.074,-.055,.899,.116,6);
    roll(upper,'black',.114,.224,.155,.889,.077);
    roll(upper,'brass',.099,.119,.155,.889,.054,.071,6);
    tube(upper,'nickel',[P(.186,.216,.93),P(.186,.279,.959),P(.213,.308,.981),P(.253,.31,.982),H(.319,1.027,1.317),H(.354,.953,1.317)],.012,[.6]);
    for(const s of [-1,1]){
      const g=mount[+(s<0)];
      const offset=s<0?PI:0;
      // Ribbed control modules use different inserts for sequencer and regulator.
      skin(g,'forged',.16,s*.704,.015,.154,.19,.623,.042);
      skin(g,'dark',.172,s*.843,.046,.193,.228,.573,.044);
      skin(g,s<0?'green':'steel',.174,s*.875,.052,.184,.194,.542,.036);
      skin(g,'black',.174,s*.975,.052,.181,.014,.517,.007);
      skin(g,s<0?'green':'forged',.174,s*.987,.052,.18,.022,.508,.009);
      for(let j=0;j<12;j++)skin(g,'steel',.105+j*.012,s*.999,.195,.005,.022,.133);
      for(const x of [.095,.255])for(const h of [-.155,.258])b.bolt(g,P(x,s*1.0,h),[0,s,0],.021*R);
      tag(g,.171,s*1.007,-.006,s,L*.116,'MICROTURBO',s<0?'RÉGULATION':'SÉQUENCE','28 V   •   CONTINU');
      for(const h of [-.111,.117,.257]){
        roll(g,'black',.055,.086,s*.839,h,.058);
        roll(g,'nickel',.043,.068,s*.839,h,.043,.056,8);
        roll(g,'brass',.03,.043,s*.839,h,.028,.042,8);
        roll(g,'steel',.071,.097,s*.742,h*.756,.034,.038,8);
        tube(g,'cord',[P(.032,s*.839,h),P(.013,s*.839,h),P(.01,s*.784,h*.89),P(.021,s*.745,h*.774),P(.05,s*.742,h*.756),P(.071,s*.742,h*.756)],.014);
      }
      // Stagger the electrical transducers and fuel pressure takeoffs.
      const a=offset+s*.631;
      skin(g,'forged',.169,s*.586,.361,.109,.154,.182,.036);
      skin(g,'forged',.163,s*.615,-.403,.104,.176,.306,.042);
      roll(g,'forged',.108,.222,s*.582,.45,.12);
      endcap(g,.11,s*.582,.45,.122);
      roll(g,'steel',.084,.207,s*.572,-.533,.102);
      endcap(g,.083,s*.572,-.533,.105);
      for(let j=0;j<3;j++){
        const k=offset+s*(.44+j*.071),u=.413+.043*j;
        const sink=nipple(g,u,.916,k,.051);
        const port=.185+j*.023,y=s*(.916-j*.047),high=.347+.018*j;
        b.rod(g,'steel',P(port,y,.3),P(port,y,high),.035*R,.031*R,10);
        tube(g,j===0?'copper':'nickel',[P(port,y,high),P(port,y,high+.045),P(port+.009,y,high+.074),
          H(.239+j*.018,1.038,k),H(.313,1.052,k),H(u-.019,1.04,k),H(u,1.012,k),sink],.012,[.6]);
      }
      const source=nipple(g,.215,.713,a);
      skin(g,'steel',.182,s*.273,.639,.038,.098,.205);
      b.rod(g,'brass',P(.182,s*.273,.735),P(.182,s*.273,.795),.041*R,.035*R,8);
      tube(g,'rubber',[source,H(.215,.833,a),H(.218,.934,a),P(.218,s*.588,.743),P(.209,s*.416,.873),P(.19,s*.326,.884),P(.182,s*.273,.85),P(.182,s*.273,.795)],.018,[]);
      const pump=P(.165,s*.588,-.571);
      tube(g,'copper',[pump,P(.165,s*.624,-.699),P(.187,s*.595,-.771),H(.299,1.037,offset-s*.946),H(.555,1.012,offset-s*.951),H(.687,1.011,offset-s*.874),H(.72,.971,offset-s*.874)],.015,[.457,.804]);
    }
  }else{
    // The Palas has open webs and a cast front case, with the pump and
    // starting equipment concentrated to either side of the inlet.
    const bronze=mount[1];
    skin(bronze,'iron',.178,-.679,-.206,.137,.141,.388,.041);
    skin(bronze,'cast',.159,-.787,-.212,.156,.233,.327,.046);
    roll(bronze,'cast',.064,.235,-.781,-.113,.127);
    endcap(bronze,.064,-.781,-.113,.125,6,'alu');
    roll(bronze,'black',.096,.243,-.777,-.35,.094);
    endcap(bronze,.098,-.777,-.35,.095,5);
    b.rod(bronze,'brass',P(.122,-.802,-.13),P(.122,-1.005,-.13),R*.094,R*.081,8);
    b.rod(bronze,'nickel',P(.122,-.985,-.13),P(.122,-1.036,-.13),R*.061,R*.053,16);
    for(let j=0;j<6;j++)skin(bronze,'nickel',.121+.012*j,-.907,-.285,.004,.049,.174);
    const upper=mount[0];
    skin(upper,'steel',.165,0,.706,.078,.322,.176);
    roll(upper,'alu',.088,.214,.061,.853,.132);
    roll(upper,'dark',.039,.142,.061,.853,.112);
    pins(upper,.063,.113,.061,.853,.113,'alu',18);
    endcap(upper,.04,.061,.853,.11);
    for(const s of [-1,1]){
      const g=mount[+(s<0)],a0=s<0?PI:0;
      for(let j=0;j<5;j++){
        const a=a0+s*(j-2)*.609;
        // Triangular ribs follow the bellmouth into the scroll.
        for(const t of [-.014,.014]){
          b.rod(g,'cast',H(.083,.657,a+t),H(.165,.683,a+t),R*.019,R*.051,8);
          b.rod(g,'cast',H(.157,.689,a+t),H(.244,.792,a+t),R*.049,R*.015,8);
        }
        b.bolt(g,H(.162,.727,a),[0,cos(a),sin(a)],R*.032,'nickel');
      }
      const alpha=a0+.68*s;
      skin(g,'cast',.182,s*.574,.535,.066,.213,.214,.037);
      roll(g,'steel',.071,.223,s*.56,.558,.091);
      endcap(g,.071,s*.56,.558,.09,6,'cast');
      tube(g,'nickel',[P(.17,s*.582,.646),P(.17,s*.624,.694),P(.185,s*.667,.746),H(.255,1.024,alpha),H(.37,1.046,alpha),H(.479,1.005,alpha),nipple(g,.488,.917,alpha,.052)],.012,[.466,.801]);
      const a=a0-s*.623;
      const outlet=nipple(g,.204,.645,a);
      tube(g,'brass',[outlet,H(.204,.84,a),H(.221,.932,a),H(.263,1.025,a),H(.412,1.021,a),H(.598,1.003,a),H(.678,.984,a),nipple(g,.687,.901,a,.051)],.013,[.42,.647]);
    }
    skin(upper,'iron',.153,.752,-.211,.102,.277,.288);
    roll(upper,'iron',.054,.241,.768,-.176,.127);
    endcap(upper,.055,.768,-.176,.126);
    tube(bronze,'copper',[P(.167,-.908,-.35),P(.164,-.955,-.355),P(.136,-.987,-.358),P(.12,-.992,-.287),P(.122,-.981,-.19)],.017);
    skin(bronze,'cast',.184,-.216,.653,.039,.097,.239);
    b.rod(bronze,'brass',P(.182,-.216,.743),P(.182,-.216,.793),.042*R,.038*R,6);
    b.rod(bronze,'steel',P(.132,-.783,-.012),P(.132,-.783,.048),R*.047,R*.044,8);
    tube(bronze,'cord',[P(.182,-.216,.79),P(.179,-.226,.881),P(.155,-.304,.92),P(.134,-.514,.804),
      P(.132,-.729,.63),P(.132,-.817,.417),P(.132,-.783,.166),P(.132,-.783,.048)],.021,[.664]);
  }
  // Two igniters, the fuel manifold and a pair of temperature pickups.
  // Keep serviceable disconnects away from the cylinder split line.
  for(let s of [-1,1]){
    const g=mount[+(s<0)],a=s<0?PI:0,u=twin?.686:.471;
    const angle=a+s*.873,dir=[0,cos(angle),sin(angle)];
    nipple(g,u,.899,angle,.084);
    b.rod(g,'ceramic',H(u,.973,angle),H(u,1.031,angle),R*.029,R*.024,14);
    for(const r of [.988,1.004,1.02])b.rod(g,'cream',H(u,r,angle),H(u,r+.006,angle),R*.034,R*.034);
    const plug=angle-.127*s;
    const post=twin?.873:.977;
    b.rod(g,'forged',H(.184,twin?.705:.736,plug),H(.184,post-.022,plug),R*.045,R*.043,12);
    b.rod(g,'machined',H(.184,post-.022,plug),H(.184,post,plug),R*.046,R*.044,6);
    tube(g,'rubber',[H(u,1.029,angle),H(u,1.071,angle),H(u-.021,1.092,angle),H(.414,1.072,angle),H(.307,1.069,angle),H(.246,1.054,angle-.111*s),H(.198,post+.098,plug),H(.184,post+.062,plug),H(.184,post,plug)],.019,[.307,.607],'nickel');
    // Wound probe cable follows the case and returns to the nose connector.
    const B=a-.326*s;
    const ports=[H(.942,twin?.735:.59,B),H(.942,twin?.823:.682,B),H(.922,twin?.843:.722,B),H(.82,.958,B),H(.742,1.006,B),H(.461,1.004,B),H(.353,1.025,B),H(.271,1.019,B),H(.237,.987,B),nipple(g,.236,.739,B,twin?.094:.19)];
    b.rod(g,'steel',H(.942,.514,B),ports[0],.018*R,.034*R,10);
    tube(g,'cord',ports,.012,[.335,.678],'steel');
    for(let j=0;j<2;j++){
      const phi=a+s*(.264+.064*j);
      tube(g,j?'steel':'brass',[nipple(g,.354,.943,phi,.063),H(.359,1.053,phi),H(.39,1.064,phi),H(.491,1.044,phi),H(.648,1.024,phi),H(.691,1.003,phi),nipple(g,.699,.904,phi,.056)],.012,[.324,.763]);
    }
    tag(g,.507,.937*s,0,s,Math.min(L*.143,R*.647),twin?'MICROTURBO':'TURBOMÉCA',twin?'TRS 18 – 046':'PALAS II',twin?'TOULOUSE   •   FRANCE':'BORDES   •   FRANCE');
  }
}
