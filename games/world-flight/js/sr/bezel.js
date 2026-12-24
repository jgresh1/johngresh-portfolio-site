import {sheet,path} from './graphics.js';
import {T,PI,TAU,cos,sin,mix,rings,sides} from './shape.js';

// The enamel wears through first on the rolled edge and on the corners
// of the mounting lugs. Flecks lie on the annulus and follow the part.
export function rubbed(b,g,y,z,r,x,seed,width,amount=1){
  if(!b.micro&&!b.desk)return;
  let hash=Math.round(38481*(seed+2));
  const rand=()=>((hash=Math.imul(1664525,hash)+1013904223|0)>>>0)/4294967296;
  for(let j=0;j<Math.ceil(12*amount);j++){
    const span=rand()*.143+.003;
    const a=rand()*TAU,d=rand()*width*.515,w=width*(.16+rand()*.36);
    const count=4+Math.floor(span*47);
    const q=Array.from({length:count+1},()=>rand());
    const m=rand()<.28?'titanium':rand()<.52?'mag':'fastCap';
    b.grid(g,m,count,1,(u,v,i)=>{
      const f=a+span*u,R=r+d+w*(v-.5)*sin(PI*u)*(.1+q[i]);
      return [x+.000045+.000013*q[i],y+R*cos(f),z+R*sin(f)];
    });
  }
}
export function bezelPlate(b,g,y,z,r,key){
  const P=(x,i,j)=>[x,y+r*i,z+r*j];
  const q=key==='att'||key==='course'||key==='standby';
  const finish=q?'surround':sin(617*y+z*71)<.14?'blackPaint':'inspection';
  // Rounded mounting flange, rolled lip and recessed cross-head screws.
  b.cover(g,'joint',P(-.00002,0,0),[.0039,r*1.969,r*1.969],.00187);
  b.cover(g,finish,P(.00105,0,0),[.0042,r*1.923,r*1.923],.0021);
  for(const i of sides)for(const j of sides){
    if(q&&(key==='course'||i>0&&j<0))continue;
    const size=Math.min(.00381,r*.095),Y=y+i*r*.799,Z=z+j*r*.799,A=157*y*z+23*y+j*.786+i*1.37;
    const spin=sin(A),cosA=cos(A);
    const point=(x,a=0,h=0)=>[x,Y+size*(a*cosA-h*spin),Z+size*(a*spin+h*cosA)];
    b.rod(g,'joint',point(.00267),point(.00359),size*1.32,size*1.31,14);
    b.rod(g,'lockRing',point(.00353),point(.00395),size*1.18,size*1.128,13);
    b.rod(g,sin(A)>.78?'mag':'plateLip',point(.00394),point(.00486),size*1.05,size*.829,12);
    if(b.micro||b.desk){
      for(const u of sides){
        b.rod(g,'joint',point(.00484,u*.659),point(.00484),size*.113,size*.208,6);
        b.rod(g,'joint',point(.00484,0,u*.659),point(.00484),size*.113,size*.208,6);
        b.rod(g,'titanium',point(.004851,u*.234,-.159),point(.00485,u*.657,-.107),size*.056,size*.023,5);
      }
      rubbed(b,g,Y,Z,size*1.459,.00316,A,size*.62,.29);
    }else b.rod(g,'joint',point(.00484,-.69),point(.00484,.69),size*.119,size*.119,5);
  }
  if(!b.micro&&!b.desk)return;
  for(const i of sides){
    const d=.00029+.00038*r*17;
    for(let k=0;k<6;k++){
      const phase=y*71+z*84+i*7+k*6.77,base=r*.094*cos(phase),e=(.945*r-.00111)*i;
      const len=r*(.028+.137*(sin(phase*6.512)**2)),offset=r*mix(-.801,.801,k/5)+base;
      b.grid(g,k%3?'fastCap':'mag',5,1,(u,v,n)=>{
        const a=e+d*(v-.5)*sin(PI*u)*(.55+.45*sin(phase+n*4.1)),p=offset+len*(u-.5);
        return [.003181,y+(k%2?a:p),z+(k%2?p:a)];
      });
    }
  }
}
export function glassFinish(){
  const shine=new T.MeshStandardMaterial({color:0x69727c,transparent:true,opacity:.084,metalness:.192,roughness:.135,depthWrite:false,side:T.DoubleSide});
  shine.forceSinglePass=true;shine.name='Gauge glass';
  // A curved reflection of the triangular windscreen moves with the
  // visitor at oblique angles. Deliberately keep the central field clear.
  shine.customProgramCacheKey=()=> 'dial-glass-4';
  shine.onBeforeCompile=sh=>{
    sh.vertexShader=sh.vertexShader.replace('#include <common>',`#include <common>
      varying vec3 lensPlane;varying vec3 sightRay;`).replace('#include <project_vertex>',`#include <project_vertex>
      lensPlane=position;
      sightRay=transpose(mat3(modelViewMatrix))*(-mvPosition.xyz);`);
    sh.fragmentShader=sh.fragmentShader.replace('#include <common>',`#include <common>
      varying vec3 lensPlane;varying vec3 sightRay;`).replace('#include <opaque_fragment>',`
      vec3 eyeOnGlass=normalize(sightRay);
      vec2 pane=lensPlane.yz*1.931+eyeOnGlass.yz;
      float bevel=pane.y+.237*pane.x;
      float w=1.-smoothstep(.031,.048,abs(bevel-1.28));
      float windscreen=smoothstep(.98,1.27,bevel)*(1.-smoothstep(1.51,1.724,bevel));
      float frame=smoothstep(.016,.041,abs(pane.x-.26*pane.y+.114));
      float refl=(.25*w+.474*windscreen)*frame*(.47+.53*smoothstep(.06,.746,abs(eyeOnGlass.y)));
      outgoingLight+=vec3(.371,.432,.534)*refl;
      diffuseColor.a+=.166*refl+.339*pow(1.-abs(eyeOnGlass.x),3.);
      #include <opaque_fragment>`);
  };
  return shine;
}
export function dialGlass(b,g,x,y,z,r,n){
  b.add(g,'dialWindows',rings([[x+.00071,.000001],[x+.000613,.392*r],[x+.000426,.722*r],[x,r]],n).translate(0,y,z));
}


// Worn enamel is most visible at the raised service plate edges and under
// the overhang. Keep the abrasion in the part's coordinates as it moves.
export function edgeWear(b){
  if(!b.micro&&!b.desk)return ()=>{};
  if(b.scuffs)return b.scuffs;
  const atlas=sheet(b,'Cockpit enamel wear',4,3,351,'letters');
  atlas.mat.metalness=.53;atlas.mat.roughness=.47;
  let seed=73571019;
  const r=()=>((seed=Math.imul(1664525,seed)+1013904223|0)>>>0)/4294967296;
  const colors=['#665e50','#7c756a','#484645','#3f3932','#989690','#bcb9ae'];
  const shade=()=>colors[Math.floor(r()**1.51*colors.length)];
  for(let tile=0;tile<12;tile++)atlas.tile(tile,c=>{
    // Shallow edge scuffs, satellite chips and scratches trailing each
    // scruff. Broken lines are more characteristic here than smooth noise.
    for(let i=0;i<19;i++){
      const x=r()*385-192,y=r()**3*329-157;
      const n=2+Math.floor(r()*14);
      for(let j=0;j<n;j++){
        const U=x+(r()-.5)*44,V=y+(r()-.5)*64;
        const W=.34+3*r()**3,H=.76+5.8*r()**2;
        path(c,[[U,V-H],[U+W,V],[U+.6*W,V+H],[U-.91*W,V+.2*H]],shade(),0,true);
      }
      const dx=r()**2*37,dy=r()**2*27;
      if(i%3===0)path(c,[[x,y],[x+dx,y+.38*dy],[x+.97*dx,y+.6*dy],[x+dx*1.21,y+dy]],shade(),.83+r()*.88);
    }
    for(let i=0;i<5;i++){
      const x=r()*359-186,y=r()*19-165,L=r()*56;
      path(c,[[x,y],[x+L*.3,y+3],[x+L*.57,y-2],[x+L,y+2],[x+L*.55,y+6],[x+L*.39,y+11],[x+L*.09,y+7]],shade(),0,true);
    }
  });
  let k=5;
  return b.scuffs=(g,p,width,depth,top=false,angle=0)=>{
    const slot=(k+=7)%12;
    atlas.place(g,slot,p,width,depth,top?1:0,0,angle);
  };
}

export function trayWear(b,g,contour,rear){
  if(!b.micro&&!b.desk)return;
  const band=edgeWear(b);
  for(const side of sides){
    for(let j=1;j<contour.length;j++){
      const [y0,z0]=contour[j-1],[y1,z1]=contour[j];
      const angle=Math.atan2(z1-z0,side*(y1-y0))+(side<0?PI:0);
      const L=Math.hypot(y1-y0,z1-z0),n=Math.ceil(L/.089);
      const w=.939*L/n,h=j<5?.039:.015;
      for(let i=0;i<n;i++){
        const t=(i+.5)/n;
        const y=side*mix(y0,y1,t)+.571*h*sin(angle);
        const z=mix(z0,z1,t)-.571*h*cos(angle);
        band(g,[-.000946,y,z],w,h,false,angle);
      }
    }
    if(rear)continue;
    // Raised separators between the four primary instrument trays.
    for(const z of [.655,.663,.507,.514]){
      const top=z===.655||z===.507;
      for(const c of [.046,.124])band(g,[-.000946,side*c,z],.076,.008,false,top?0:PI);
    }
  }
}
