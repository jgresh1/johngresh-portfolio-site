import * as T from 'three';
import {equipment} from './accessories.js';
import {journals,gasPath} from './rotating-group.js';
import {shutter,firebox} from './heat.js';
import {group,object,vec,PI,TAU,sin,cos,mix,along,Shop,rings,surface,path3} from './metal.js';

// Local origin at the accessory end of the engine. A pod, connecting duct
// or tailpipe belongs to the installation and stays with the airframe.
export function makeEngine(parent,twin,index,materials,lite=false){
  const build=new Shop(materials,lite);
  const L=twin?.615:1.2, R=twin?.147:.2025;
  const root=group(parent,twin?(index?'Right TRS 18':'Left TRS 18'):'Palas II',twin?6.117:2.963,twin?(index?.66:-.66):0,twin?.43:1.198);
  const core=group(root,'Stationary fairings'), shaft=group(root,'Single spool'), wheels=group(shaft,'Rotor blades');
  const races=group(root,'Bearing cages'),drive=group(root,'Starter armature');
  const hsg=group(root,'Housings'), shell=[group(hsg,'Inboard half'),group(hsg,'Service half')];
  const mount=[group(hsg,'Rear fittings'),group(hsg,'Front fittings')];
  const edges=group(hsg,'Cut faces'), tracer=group(root,'Air stream');
  const hot=new T.MeshStandardMaterial({color:0x5c5047,metalness:.745,roughness:.49,emissive:0xff520b,emissiveIntensity:0,side:T.DoubleSide});
  hot.name='Flame tube';
  const H=(u,r,a)=>along(L*u,R*r,a), ring=(u,r,a)=>H(u,r,a);
  const p=(profile)=>profile.map(([u,r])=>[u*L,r*R]);
  const turn=(g,k,profile,n=88)=>build.lathe(g,k,p(profile),n);
  // Closed annular shells. The two halves meet on the centre plane, with
  // flat machined edges present only when the service side has been lifted.
  function part(k,profile,rim='rim',halves=shell){
    const pts=p(profile);
    for(let j=0;j<2;j++)build.lathe(halves[j],k,[...pts,pts[0]],lite?30:58,j*PI-PI/2,PI);
    for(const s of [-1,1]) {
      const cut=new T.ShapeGeometry(new T.Shape(pts.map(([x,r])=>new T.Vector2(x,s*r))));
      build.add(edges,rim,cut.rotateX(PI/2).translate(0,-.00007,0));
    }
  }
  function band(k,u,r,w,d,bolts=0){
    const w2=w/2,b=.002;
    part(k,[[u-w2,r],[u-w2,r+d-b],[u-w2+b,r+d],[u+w2-b,r+d],[u+w2,r+d-b],[u+w2,r]],'nickel');
    if(!bolts)return;
    for(let i=0;i<bolts;i++){
      const a=TAU*(i+.5)/bolts, side=+(cos(a)<0);
      const B=R*.019;
      build.bolt(shell[side],H(u-w2,r+d*.6,a),[-1,0,0],B);
      build.rod(shell[side],'steel',H(u+w2-.001,r+d*.6,a),H(u+w2+.004,r+d*.6,a),B*.77,B*.69,6);
    }
  }
  // Section the generator housing, leaving a commutator, windings, brush
  // holders and a geared coupling visible in the centre of the intake.
  part('steel',[[.013,.17],[.024,.194],[.073,.194],[.083,.223],[.164,.224],[.184,.199],[.217,.168],[.217,.153],[.198,.149],[.193,.137],[.167,.191],[.087,.191],[.077,.169],[.017,.159]],'nickel');
  part(twin?'forged':'alu',[[.013,.164],[.023,.207],[.076,.208],[.078,.218],[.09,.218],[.091,.192],[.02,.184]],'nickel');
  for(const [x,r] of [[.091,.222],[.163,.222],[.196,.178]])band('edge',x,r-.003,.005,.012);
  turn(drive,'steel',[[.013,0],[.013,.048],[.153,.048],[.157,.121],[.165,.121],[.168,.056],[.168,0]],36);
  turn(drive,'iron',[[.021,.049],[.028,.109],[.072,.109],[.079,.059]]);
  turn(drive,'forged',[[.081,.049],[.084,.136],[.14,.136],[.146,.063]]);
  for(let j=0;j<24;j++){
    const a=j*TAU/24;
    build.lathe(drive,'copper',p([[.029,.107],[.029,.114],[.068,.114],[.069,.107]]),5,a+.02,TAU/24-.04);
    build.wire(drive,j%3?'copper':'bronze',[H(.068,.109,a),H(.08,.139,a+.17),H(.134,.143,a+.19),H(.143,.118,a+.188),H(.146,.058,a+.044)],.011*R,6,11);
    if(j%2===0)build.bolt(shell[+(cos(a)<0)],H(.077,.213,a),[-1,0,0],.013*R);
  }
  for(let j=0;j<4;j++){
    const a=(j+.5)*PI*.5,g=shell[+(cos(a)<0)];
    build.box(g,'black',H(.049,.14,a),[.018*L,.044*R,.092*R],[a,0,0]);
    build.wire(g,'copper',[H(.049,.16,a),H(.065,.16,a),H(.077,.188,a-.27),H(.101,.195,a-.28)],.008*R);
    build.lathe(g,'iron',p([[.081,.187],[.088,.163],[.134,.163],[.142,.194]]),14,a-.582,1.164);
  }
  turn(shaft,'edge',[[.167,0],[.167,.069],[.849,.069],[.849,0]],60);
  for(let j=0;j<16;j++){
    const a=j*TAU/16;
    build.box(shaft,'steel',H(.184,.074,a),[L*.034,R*.014,R*.013],[a,0,0]);
    build.box(drive,'steel',H(.159,.128,a),[L*.01,R*.017,R*.026],[a,0,0]);
  }
  const stations=twin?[.392,.667]:[.39,.66];
  for(const u of stations){
    const w=.086*R/L;
    turn(shaft,'machined',[[u-w,.067],[u-w,.088],[u-.32*w,.088],[u-.139*w,.082],[u,.079],[u+.139*w,.082],[u+.32*w,.088],[u+w,.088],[u+w,.067]]);
    for(const s of [-1,1])build.torus(races,'brass',(u+s*w*.255)*L,R*.096,R*.005,52);
    for(let j=0;j<15;j++){
      const a=j*TAU/15;
      build.bead(races,'edge',H(u,.097,a),.016*R);
      build.rod(races,'brass',H(u-w*.29,.096,a+.21),H(u+w*.29,.096,a+.21),R*.005,R*.005,6);
    }
    for(let s of [-1,1])turn(shaft,'steel',[[u+s*w,.069],[u+s*w,.09],[u+s*w*1.33,.087],[u+s*w*1.35,.069]]);
  }
  journals({b:build,shaft,drive,shell,stations,H,L,R,twin,part,turn,lite});
  // Annular inlet, bell lip and the aerodynamic fairings over the supports.
  part(twin?'forged':'alu',[[.064,.659],[.06,.646],[.063,.622],[.08,.605],[.115,.592],[.176,.548],[.221,.51],[.238,.51],[.243,.532],[.241,.61],[.182,.622],[.12,.658],[.087,.673]]);
  band('edge',.071,.649,.014,.051,18);
  for(let i=0;i<(twin?4:6);i++) {
    const a=TAU*(i+.5)/(twin?4:6),s=+(cos(a)<0);
    const foil=surface(4,16,(t,f)=>H(.136+.044*t+.04*cos(TAU*f),.208+t*.39,a+.015*sin(TAU*f)*(1.4-.8*t)),true);
    build.add(shell[s],twin?'steel':'alu',foil);
    build.rod(shell[s],'steel',H(.171,.594,a),H(.176,.716,a),R*.046,R*.054);
    build.bolt(shell[s],H(.176,.711,a),[0,cos(a),sin(a)],R*.034);
  }
  // Centrifugal impeller. Full blades and splitters follow the curved hub
  // out into a diffuser. The casing clears the swept envelope at all phases.
  const bladeRoot=t=>[.224+.119*(1-(1-t)**2.52),.155+.608*t**1.8];
  const bladeTip=t=>[.224+.072*(1-(1-t)**2.1),.476+.29*t**2.24];
  turn(shaft,'alu',[[.199,.084],[.207,.118],...Array.from({length:25},(_,i)=>bladeRoot(i/24)),[.349,.764],[.353,.741],[.353,.31],[.364,.204],[.366,.07]],128);
  const bladeCount=twin?30:16;
  for(let i=0;i<bladeCount;i++){
    const a=i*TAU/bladeCount,begin=twin&&i%2?.379:0;
    const blade=(u,v)=>{
      const t=begin+(1-begin)*u,f=.5-.5*cos(v*TAU),[x,y]=bladeRoot(t),[z,w]=bladeTip(t);
      return H(mix(x,z,f),mix(y-.009,w,f),a-.28*t+.285*(1-t)**2*f+.0105*sin(v*TAU));
    };
    build.add(wheels,'edge',surface(lite?12:23,lite?8:16,blade,true));
    for(const end of [0,1])build.add(wheels,'edge',surface(lite?4:8,1,(t,j)=>blade(end,j?1-.5*t:.5*t)));
  }
  part(twin?'steel':'bronze',[[.204,.543],[.213,.513],[.234,.5],[.256,.512],[.273,.535],[.281,.6],[.289,.75],[.289,.813],[.307,.901],[.297,.928],[.274,.899],[.247,.827],[.239,.731],[.22,.608]]);
  part('iron',[[.304,.901],[.325,.92],[.366,.93],[.409,.915],[.414,.952],[.36,.966],[.309,.952],[.285,.928]]);
  part('steel',[[.365,.179],[.361,.325],[.357,.686],[.356,.758],[.346,.807],[.35,.84],[.371,.801],[.391,.72],[.38,.235],[.389,.15]],'nickel');
  for(let i=0;i<24;i++){
    const a=TAU*i/24;
    build.add(shell[+(cos(a)<0)],'nickel',surface(8,5,(u,v)=>H(.298+.048*v,.775+.125*u,a+.173*u-.064*u*u+.004*sin(v*PI))));
    // Taper the cast webs into the outer scroll, following its profile.
    // A straight stay here exits the bell early, leaving a row of spikes.
    const web=[[.219,.594],[.225,.643],[.239,.731],[.247,.827],[.261,.864],[.279,.895]];
    build.add(shell[+(cos(a)<0)],'cast',surface(web.length-1,lite?6:10,(u,v,j)=>{
      const [x,r]=web[j],s=.31+.69*sin(PI*u);
      return H(x,r+s*(.026*cos(TAU*v)+.008),a+.018*s*sin(TAU*v));
    },true));
  }
  band('nickel',.298,.923,.024,.059,36);
  band('dark',.32,.955,.007,.022);
  band('alu',.39,.938,.021,.061,36);
  // Distinct hot sections: the 18 has a folded, reverse-flow gas path and
  // ten injectors. In the Palas a rotating slinger feeds an annular liner.
  const c0=.393,c1=twin?.777:.739;
  part(twin?'jacket':'heat',[[c0,.933],[c1-.024,.91],[c1,.87],[c1,.845],[c1-.022,.893],[c0,.915]]);
  for(const u of [.418,.575,c1-.039])band('steel',u,.91,.009,.026);
  band('alu',c1-.009,.881,.018,.087,32);
  const outer=twin?.769:.787;
  // Perforated flame tube: actual apertures in the web with rolled lips.
  // Put the hot backing BEHIND the liner viewed from the shaft. A lining
  // inside the burner would conceal all the cooling apertures in section.
  const xa=.445,xb=twin?.692:.671;
  function perforate(u0,u1,rad,num,hole,k){
    for(let j=0;j<num;j++){
      const a=(j+.5)*TAU/num,delta=PI/num,du=(u1-u0)/2,mid=u0+du;
      const n=lite?12:20;
      const crown=surface(3,n,(u,v)=>{
        const f=TAU*v+PI/4,y=sin(f),x=cos(f),q=1/Math.max(Math.abs(x),Math.abs(y));
        const t=u===0||u===1/3?0:u===2/3?.16:1;
        return H(mid+mix(x*hole*R/L,du*q*x,t),rad+(u===0?-.025:u===1/3?.005:0),a+mix(y*hole/rad,delta*q*y,t));
      },true);
      build.add(shell[+(cos(a)<0)],k,crown);
    }
  }
  const segments=twin?5:7;
  for(let i=0;i<segments;i++){
    const a=mix(xa,xb,i/segments),b=mix(xa,xb,(i+1)/segments);
    perforate(a,b,outer,i%2?40:24,i%2?.023:.044,'burner');
    if(!(i%2))for(let k=0;k<2;k++)build.lathe(shell[k],'jet',p([[a,outer-.005],[a+.002,outer+.013],[a+.004,outer]]),lite?20:50,k*PI-PI/2,PI);
  }
  for(const k of [0,1])build.lathe(shell[k],hot,p([[xa,outer+.007],[xa,outer+.038],[xb,outer+.038],[xb,outer+.007]]),52,k*PI-PI/2,PI);
  if(twin){
    for(const a of [0,1]){
      for(const [x,r,k] of [[.747,.981,'copper'],[.72,.971,'nickel']]){
        build.wire(mount[a],k,Array.from({length:37},(_,i)=>H(x,r,a*PI-PI/2+i*PI/36)),.0135*R,9,64);
        for(const sign of [-1,1]){
          const seat=H(x,r,sign*PI/2);
          const d=a?-1:1;
          build.rod(mount[a],'iron',seat,[seat[0],d*.022*R,seat[2]],R*.019,R*.019,12);
          build.rod(mount[a],k==='nickel'?'steel':'brass',[seat[0],d*.007*R,seat[2]],
            [seat[0],d*.038*R,seat[2]],.022*R,.021*R,6);
        }
      }
    }
    part('heat',[[.449,.77],[.414,.715],[.405,.538],[.421,.472],[.448,.394],[.513,.367],[.666,.372],[.735,.436],[.737,.41],[.67,.348],[.51,.343],[.441,.373],[.405,.431],[.395,.535],[.406,.728],[.448,.787]]);
    part('jet',[[.693,.77],[.729,.75],[.747,.665],[.746,.53],[.727,.472],[.498,.472],[.472,.45],[.49,.437],[.728,.453],[.76,.52],[.76,.68],[.742,.765],[.693,.789]]);
    for(let j=0;j<10;j++){
      const a=TAU*(j+.286)/10,g=shell[+(cos(a)<0)];
      const jet=(m,x0,x1,r0,r1=r0,n=20)=>build.rod(g,m,H(x0,.618,a),H(x1,.618,a),r0,r1,n);
      jet('iron',.659,.765,.004,.007);
      jet('brass',.65,.682,.002,.006);
      jet('dark',.6498,.65,.0014,.0018,12);
      jet('nickel',.662,.664,.0038);
      jet('steel',.68,.691,.0069,.007,6);
      jet('machined',.732,.738,.0066);
      jet('brass',.741,.753,.0088,.0085,6);
      // Injector feed through a ferrule in the case and a tee between
      // the manifold rings. Bring the line inboard of the nozzle cone.
      build.line(g,'copper',[H(.764,.618,a),H(.777,.618,a),H(.781,.651,a),H(.776,.705,a),
        H(.752,.783,a),H(.747,.824,a),H(.747,.851,a)],.0023);
      const feed=(m,r,q,d,n=16)=>build.rod(g,m,H(.747,r,a),H(.747,q,a),d,d,n);
      feed('steel',.835,.953,.0046);
      feed('brass',.872,.893,.0065,6);
      feed('nickel',.897,.917,.0079);
      feed('brass',.917,.948,.0062,6);
      feed('iron',.947,.981,.0034);
      build.rod(g,'brass',H(.72,.971,a),H(.747,.981,a),.0034,.0041,6);
      for(const [x,r] of [[.72,.971],[.747,.981]])build.rod(g,'nickel',H(x,r,a-.027),H(x,r,a+.027),.0037,.0037,10);
    }
  }else{
    part('heat',[[.449,.793],[.426,.723],[.406,.45],[.428,.305],[.468,.262],[.491,.258],[.487,.284],[.461,.293],[.441,.352],[.427,.47],[.439,.721],[.449,.766]]);
    part('heat',[[xb,.795],[.693,.721],[.736,.521],[.757,.485],[.757,.456],[.727,.493],[.68,.711],[xb,.773]]);
    part('jet',[[.529,.271],[.583,.334],[.661,.328],[.743,.25],[.744,.223],[.649,.303],[.579,.308],[.531,.246]]);
    turn(shaft,'brass',[[.469,.071],[.494,.123],[.501,.266],[.505,.312],[.515,.312],[.519,.265],[.524,.123],[.55,.071]]);
    for(let i=0;i<24;i++){
      const a=i*TAU/24;
      build.rod(wheels,'dark',H(.51,.308,a),H(.51,.314,a),.0022);
    }
    // Fuel reaches an annular feed collar, leaving a running clearance
    // around the slinger hub. The collar opens with the bearing case.
    part('machined',[[.459,.127],[.466,.141],[.474,.138],[.476,.11],[.469,.092],[.46,.098]],'steel');
    build.line(shell[0],'brass',[H(.382,.182,1.19),H(.397,.191,1.19),H(.443,.174,1.19),H(.468,.14,1.19)],.0029);
  }
  part('forged',[[.371,.127],[.389,.163],[.416,.153],[.46,.123],[.467,.106],[.429,.1],[.418,.108],[.408,.151],[.379,.151]],'nickel');
  part('jet',[[.542,.106],[.56,.146],[.649,.164],[.706,.215],[.746,.224],[.75,.115],[.723,.114],[.69,.152],[.644,.151],[.563,.12]],'nickel');
  for(const x of [.43,.448,.553,.598,.621,.717,.728])turn(shaft,'steel',[[x-.003,.068],[x-.002,.083],[x+.002,.083],[x+.003,.068]]);
  for(const x of [.574,.594,.643,.703])band('iron',x,x<.643?.154:x<.703?.159:.211,.008,.014);
  const inner=twin?.256:.238,tip=twin?.466:.444;
  turn(shaft,'steel',[[.747,.077],[.757,.177],[.763,inner],[.793,inner],[.801,.141],[.835,.133],[.844,.072]]);
  turn(shaft,'nickel',[[.823,.126],[.836,.147],[.844,.146],[.846,.07],[.86,.07],[.86,.01]]);
  for(let j=0;j<12;j++){
    const a=j*TAU/12;
    build.bolt(shaft,H(.844,.109,a),[1,0,0],.014*R);
    build.rod(shaft,'forged',H(.86,.054,a),H(.865,.054,a),.006*R);
  }
  // Nozzle guide vanes and a separate row of twisted turbine blades.
  for(const [u,count,stationary] of [[.725,twin?29:20,true],[.777,twin?37:24,false]]){
    for(let i=0;i<count;i++){
      const a=TAU*(i+.5)/count;
      const g=stationary?shell[+(cos(a)<0)]:wheels;
      const statorTip=stationary&&twin?.414:tip,k=stationary?'jet':'nickel';
      const blade=(t,f)=>{
        const chord=cos(f*TAU),th=sin(f*TAU),v=t*t;
        return H(u+.0145*chord+.004*v,inner-.006+(statorTip-inner+.004)*t,
          a+(stationary?-1:1)*(.034*(1-chord*chord)+(.047+.023*t)*chord)+.014*th);
      };
      build.add(g,k,surface(6,lite?10:18,blade,true));
      build.add(g,k,surface(lite?5:9,1,(t,j)=>blade(1,j?1-.5*t:.5*t)));
    }
  }
  part('jet',[[.723,tip+.009],[.805,tip+.009],[.859,.531],[.858,.56],[.809,tip+.037],[.722,tip+.047]]);
  const end=twin?.642:.447;
  part('cone',[[c1-.009,.876],[c1+.03,.817],[.876,.699],[.974,end+.023],[.997,end+.017],[1,end],[.998,end-.017],[.975,end-.009],[.867,.656],[.806,tip+.046],[.802,tip+.052],[.836,.638],[c1+.019,.799],[c1-.007,.839]]);
  turn(core,'cone',[[.808,.15],[.814,inner],[.845,inner+.004],[.884,.193],[.93,.128],[.997,.026],[1,0]]);
  const nozzleWall=x=>mix(.656,end-.009,(x-.867)/.108);
  for(let i=0;i<4;i++){
    const a=TAU*(i+.5)/4;
    build.add(shell[+(cos(a)<0)],'heat',surface(5,22,(t,f)=>{
      const x=.858+.052*t+.028*cos(TAU*f);
      return H(x,mix(.168,nozzleWall(.91+.028*cos(TAU*f))+.008,t),a+(.062-.04*t)*sin(TAU*f));
    },true));
  }
  band('steel',.979,end+.008,.014,.059,18);
  for(const k of [0,1]){
    build.lathe(shell[k],'edge',p([[.991,end+.022],[.998,end+.014],[1,end]]),48,k*PI-PI/2,PI);
  }
  gasPath({b:build,shaft,core,wheels,shell,H,L,R,twin,tip,inner,part,turn,nozzleWall,lite});
  equipment(build,twin,shell,mount,core,L,R,H,lite);
  build.flush();
  // A longitudinal display section, not a shop disassembly sequence. Both
  // halves share the same cut geometry. Keep each pipe and all its fittings
  // in the local frame of its casing as the two halves open around the spool.
  const second=edges.clone();
  second.name='Opposite cut faces';second.visible=false;hsg.add(second);
  const halves=[[shell[0],mount[0],edges],[shell[1],mount[1],second]];
  let previous=0;
  function split(f){
    if(f===previous)return;
    previous=f;
    const tilt=.74*f*f,offset=1.81*R*f;
    for(let i=0;i<2;i++){
      const d=i?-1:1;
      for(const piece of halves[i]){
        piece.position.y=d*offset;
        piece.rotation.x=-d*tilt;
      }
    }
    second.visible=f>0;
  }
  // Shutter integration at operating speed. The solid hub continues to turn.
  const exposure=shutter(root,twin,L,R,inner,tip),{blur}=exposure;
  const burner=firebox(root,twin,L,R,lite);
  // Streamlines trace the compressed air around the liner before returning
  // through the combustion zone. A cool and a hot leg share one clock.
  const route=[[.028,.45],[.16,.388],[.222,.367],[.275,.425],[.317,.74],[.331,.846],[.389,.868],
    ...(twin?[[.625,.841],[.712,.825],[.748,.76],[.709,.665],[.563,.612],[.455,.578],[.447,.463],[.523,.416],[.68,.411]]:[[.424,.802],[.475,.633],[.54,.564],[.665,.426]]),
    [.735,.355],[.779,.361],[.86,.365],[.989,end*.712],[1.045,end*.72]];
  const streamMeshes=[];
  for(let j=0;j<5;j++){
    const path=path3(route.map(([x,r])=>H(x,r,PI+(j-2)*.413+(x>.26&&x<.398?.16:0))));
    const line=new T.Mesh(new T.TubeGeometry(path,90,R*.006,5),new T.MeshBasicMaterial({color:0x9bdeff,transparent:true,opacity:.38,depthWrite:false}));
    tracer.add(line);
    const dots=new T.InstancedMesh(new T.SphereGeometry(R*.022,8,6),new T.MeshBasicMaterial({toneMapped:false}),15);
    dots.frustumCulled=false;tracer.add(dots);streamMeshes.push({path,dots});
  }
  const M=new T.Matrix4(),col=new T.Color(),pos=vec();
  function update(e,t,view){
    const {section,flow}=view;
    const spread=view.mode==='engine'?view.spread:0;
    split(spread);
    shell[1].visible=mount[1].visible=section===0;
    edges.visible=section===1||spread>0;
    core.visible=hsg.visible=section!==2;
    races.rotation.x=e.cage;drive.rotation.x=e.drive;
    exposure.update(e);burner.update(e,t,section);
    shaft.rotation.x=e.angle;wheels.visible=!blur.visible;
    hot.emissiveIntensity=Math.max(0,(e.egt-150)/420)*(e.lit?2.4:.47);
    tracer.visible=flow;
    if(flow){
      for(const {path,dots} of streamMeshes){
        for(let j=0;j<15;j++){
          const u=(j/15+t)%1;
          path.getPointAt(u,pos);dots.setMatrixAt(j,M.makeTranslation(pos.x,pos.y,pos.z));
          col.setHex(u<(twin?.52:.445)?0x48cfff:u<.825?0xff9a32:0xffdb8f);
          dots.setColorAt(j,col);
        }
        dots.instanceMatrix.needsUpdate=dots.instanceColor.needsUpdate=true;
      }
    }
  }
  return {root,L,R,core,wheels,shaft,blur,edges,hsg,mount,shell,tracer,burner,update};
}
