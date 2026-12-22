// Integral wing fuel spaces and submerged equipment. Volumes are fitted to
// the lifting surfaces, and the two pumps in each pair share one collector.
// These meshes illustrate their functions. The fittings are reconstructions.
import {T,PI,TAU,mix,clamp,cos,sin,group,sides,bodyZ,wingZ,chZ,forecast,wingStart,circular,sample,surface,vec} from './shape.js';
import {pumpRows} from './transfer.js';
import {slotted} from './plates.js';
import {web} from './structure.js';

const y0=1.681,y1=3.174,cy=mix(y0,y1,.52);
const envelope=(x,y,t)=>(y<wingStart?bodyZ(x,y,t):wingZ(x,y,t))-t*.026;
const front=(a,i,y)=>i===3?Math.max(a,forecast(y)+.413):a;
const back=(c,i)=>i===3?21.882:c;
const padX=([a,c],i)=>mix(front(a,i,cy),back(c,i),.419);
export const wingCell=v=>v.route==='fuel'&&!v.axis&&['cell3','cell6','cell7'].includes(v.fuelZone)?+v.fuelZone.at(-1):-1;
export function inspectionPoint(i,bay,s){
  const x=padX(bay,i);return [x,s*cy,envelope(x,cy,1)+.009];
}

// Each screw is seated on the tangent to the cover at its own bolt
// station. The slopes are large enough to swallow a screw on a flat cap.
function closure(b,g,cover,P,x,t,phase){
  const n=b.micro?64:32;
  const ring=(target,m,a,z,c,h,N=1)=>{
    b.grid(target,m,N,n,(u,v)=>{
      const r=mix(a,c,u);
      return P(x+r*cos(TAU*v),cy+r*sin(TAU*v),t,mix(z,h,u));
    },true);
  };
  // Underside return, dark sealant, bevel and machined inner lip.
  ring(g,'mag',.126,-.005,.084,-.006);
  ring(g,'seal',.126,-.005,.126,.0016);
  ring(g,'graphite',.126,.0016,.123,.0032);
  ring(g,'lockRing',.123,.0032,.119,.0046);
  ring(g,'titanium',.119,.0046,.084,.0046,2);
  ring(g,'steel',.084,.0046,.082,.0032);
  ring(g,'mag',.082,.0032,.082,-.005);
  ring(g,'nickel',.082,-.005,.084,-.006);
  ring(g,'seal',.101,.0045,.099,.006);
  ring(g,'rubber',.099,.006,.092,.006);
  ring(g,'seal',.092,.006,.091,.0045);
  // Removable lid with a shallow pressed recess and captive screws.
  ring(cover,'cover',0,.0057,.117,.0057,5);
  ring(cover,'joint',.117,.0057,.117,.0084);
  ring(cover,'nickel',.117,.0084,.115,.0095);
  ring(cover,'mag',.115,.0095,.094,.0095);
  ring(cover,'steel',.094,.0095,.091,.0101);
  ring(cover,'titanium',.091,.0101,.087,.0101);
  ring(cover,'iron',.087,.0101,.084,.0078);
  ring(cover,'keeper',.084,.0078,.082,.0074);
  ring(cover,'cover',.082,.0074,0,.0074,5);
  const d=.0005;
  circular(8,(a,j)=>{
    const X=x+.1075*cos(a),Y=cy+.1075*sin(a);
    const Q=(u,v,h)=>vec(...P(X+u,Y+v,t,h));
    const at=Q(0,0,.00945),U=Q(d,0,.00945).sub(at).normalize();
    const normal=U.clone().cross(Q(0,d,.00945).sub(at)).normalize();
    if(normal.z*t<0)normal.negate();
    if(b.micro){
      b.rod(g,'lockRing',Q(0,0,-.004).toArray(),Q(0,0,-.007).toArray(),.008,.008,12);
      b.rod(g,'iron',Q(0,0,-.006).toArray(),Q(0,0,-.011).toArray(),.0068,.0061,6);
      b.rod(g,'steel',Q(0,0,-.010).toArray(),Q(0,0,-.0123).toArray(),.0037,.0032,12);
      slotted(b,cover,at,U,normal,.00535,phase+sin(j*13+x)*PI,.0039);
      // The empty holes are visible once the captive screws lift away.
      b.rod(g,'iron',Q(0,0,.00433).toArray(),Q(0,0,.00507).toArray(),.0048,.0043,12);
      b.rod(g,'joint',Q(0,0,.0049).toArray(),Q(0,0,.00517).toArray(),.0036,.0035,12);
    }else{
      b.rod(cover,'lockRing',Q(0,0,.007).toArray(),at.toArray(),.007,.0066,10);
      b.rod(cover,'nickel',Q(0,0,.0092).toArray(),Q(0,0,.0118).toArray(),.0054,.0047,6);
    }
  },.5);
  // Two short paint witness marks line up across the removable seam.
  if(b.micro)for(const [base,before,after,from,to,m]of [
    [cover,.102,.115,.00968,.00968,'honey'],[cover,.115,.117,.00968,.00858,'honey'],
    [g,.117,.119,.00478,.00478,'honey'],[g,.119,.123,.00478,.00338,'honey']
  ])b.grid(base,m,2,1,(u,v)=>P(x+mix(before,after,u),cy+.003*(v-.5),t,mix(from,to,u)));
}

// Integrate the wing cells by volume so a constant quantity change
// raises the surface faster in the shallow tip of the profile.
function wingTable(columns,limits){
  let min=Infinity,max=-Infinity,full=0;
  for(const [lo,hi,w]of columns){
    min=Math.min(min,lo);max=Math.max(max,hi);full+=(hi-lo)*w;
  }
  return sample(100,f=>{
    if(!f)return Math.min(limits[0],min)-.001;
    if(f===1)return Math.max(limits[1],max)+.001;
    let a=min,c=max;
    for(let n=0;n<14;n++){
      const z=(a+c)*.5;
      let volume=0;
      for(let j=0;j<columns.length;j++){
        const k=columns[j];volume+=clamp(z-k[0],0,k[1]-k[0])*k[2];
      }
      if(volume<f*full)a=z;else c=z;
    }
    return (a+c)*.5;
  });
}

// The route overview is colour-coded. Looking through a real opening,
// use a clear surface and reflect the opening itself. A static studio
// environment map alone would show the entire ceiling inside the cell.
export function clearFuel(){
  const port={value:new T.Vector4()},m=new T.MeshStandardMaterial({
    name:'JP-7 inspection surface',transparent:true,depthWrite:false,
    color:0x262a26,metalness:0,roughness:.119,opacity:.26,side:T.DoubleSide
  });
  m.forceSinglePass=true;m.userData.port=port;
  m.onBeforeCompile=shader=>{
    shader.uniforms.hatchPort=port;
    shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 fluidPoint;')
      .replace('#include <begin_vertex>','#include <begin_vertex>\nfluidPoint=position;');
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 fluidPoint; uniform vec4 hatchPort;')
      .replace('#include <opaque_fragment>',`
        vec3 sight=normalize(fluidPoint-cameraPosition);
        float depth=max(.001,hatchPort.z-fluidPoint.z);
        vec2 impact=fluidPoint.xy-hatchPort.xy+sight.xy*depth/max(.02,abs(sight.z));
        float r=length(impact);
        float blur=.0014+.028*depth;
        float windowLight=1.-smoothstep(.082-blur,.082+blur,r);
        float rim=1.-smoothstep(.002,.002+blur,abs(r-.086));
        float fresnel=.032+.968*pow(1.-abs(sight.z),5.);
        float edge=.26+.74*smoothstep(.048,.098,depth);
        float highlight=(windowLight+rim*.352)*hatchPort.w;
        outgoingLight=outgoingLight*.287+vec3(1.,1.04,1.065)*highlight*(.416+fresnel*2.26);
        diffuseColor.a=clamp(.14+.124*edge+fresnel+.21*highlight,.16,.95);
        #include <opaque_fragment>`);
  };
  return m;
}

// Clip a horizontal layer to the roof and floor triangles of both
// wings. Only waterline changes rebuild the reused position buffer.
function wingLevel(g,mat,roof,base){
  const p=roof.attributes.position,q=base.attributes.position;
  const ix=roof.index.array;
  const pos=new T.BufferAttribute(new Float32Array(ix.length*18),3);
  const normal=new T.BufferAttribute(new Int8Array(pos.array.length),3);
  for(let i=0;i<pos.count;i++){
    normal.setZ(i,1);
    // Keep unused capacity inside this compartment, even before the
    // first level update, for bounds, section picking and validation.
    pos.setXYZ(i,p.getX(0),p.getY(0),(q.getZ(0)+p.getZ(0))*.5);
  }
  const geo=new T.BufferGeometry();
  pos.setUsage(T.DynamicDrawUsage);
  geo.setAttribute('position',pos);geo.setAttribute('normal',normal);geo.setDrawRange(0,0);
  const mesh=new T.Mesh(geo,mat);
  mesh.name='Wing free surface';mesh.frustumCulled=false;mesh.renderOrder=2;
  g.add(mesh);
  const xs=new Float64Array(6),ys=new Float64Array(6);
  let previous=Infinity;
  function write(z){
    if(Math.abs(z-previous)<.00035)return;
    previous=z;
    let count=0;
    for(let k=0;k<ix.length;k+=3){
      let n=0;
      for(let j=0;j<3;j++){
        const a=ix[k+j],b=ix[k+(j+1)%3];
        const lo=q.getZ(a),hi=p.getZ(a);
        if(z>=lo&&z<=hi){xs[n]=p.getX(a);ys[n++]=p.getY(a)}
        // A single edge can cross both limits on a steep shoulder.
        const hitsBottom=(z>=lo)!==(z>=q.getZ(b)),hitsTop=(z<=hi)!==(z<=p.getZ(b));
        for(let m=0;m<2;m++){
          const bot=z<lo?m===0:m===1;
          if(bot?!hitsBottom:!hitsTop)continue;
          const start=bot?lo:hi,r=(z-start)/((bot?q:p).getZ(b)-start);
          xs[n]=mix(p.getX(a),p.getX(b),r);ys[n++]=mix(p.getY(a),p.getY(b),r);
        }
      }
      for(let j=2;j<n;j++)for(const s of sides){
        pos.setXYZ(count++,xs[0],s*ys[0],z);
        pos.setXYZ(count++,xs[j-1],s*ys[j-1],z);
        pos.setXYZ(count++,xs[j],s*ys[j],z);
      }
    }
    geo.setDrawRange(0,count);mesh.visible=count>0;
    pos.clearUpdateRanges();if(count)pos.addUpdateRange(0,count*3);
    pos.needsUpdate=true;
    geo.boundingSphere=null;
  }
  return {mesh,write};
}

// Both surfaces share the same XY grid, including the station at the
// change of sweep. The square aperture is hidden under the round flange.
export function wetWing(b,g,fluid,i,bay,liquid,mat){
  const [a,c]=bay,right=back(c,i),cx=padX(bay,i),tint=i===6?'blackCell':'cell';
  const hull=group(g,'Wing cell '+i),ghost=group(fluid,'Wing fill '+i),lids=[],columns=[];
  const div=b.micro?11:7,W=.086;
  const rows=sample(div*2+2,(_,j)=>j<=div?mix(y0,cy-W,j/div):j===div+1?cy:mix(cy+W,y1,(j-div-2)/div));
  rows.push(1.846,2.57);
  if(i===3)rows.push((a-.413-16.518)/1.909+wingStart);
  rows.sort((a,b)=>a-b);
  const ny=rows.length-1,nx=div*2+2;
  const station=(y,j)=>j<=div?mix(front(a,i,y),cx-W,j/div):
    j===div+1?cx:mix(cx+W,right,(j-div-2)/div);
  let level,limits;
  const ribs=group(g,'Wet ribs '+i);
  for(const s of sides){
    const lid=group(g,'Wing cover '+s+' / '+i);
    lids.push(lid);
    const P=(x,y,t,h=0)=>[x,s*y,envelope(x,y,t)+t*h];
    const face=(j,k,t)=>P(station(rows[k],j),rows[k],t);
    // Recover the two ribs alongside the hatch when tracing fuel in
    // isolation. Airframe mode already supplies them with the wing box.
    for(const y of [2.311,2.686]){
      const start=front(a,i,y)+.036,end=right-.023;
      const X=u=>mix(start,end,u);
      web(b,ribs,'cover',(u,t)=>{
        const x=X(u);
        return [x,s*y,mix(envelope(x,y,-1)+.007,envelope(x,y,1)-.007,t)];
      },Math.round((end-start)/.395),[0,s,0],.006);
      for(const t of sides){
        const n=Math.ceil((end-start)/.069);
        const Q=(u,d,h)=>P(X(u),y+d,t,-h);
        b.grid(ribs,'lockRing',n,1,(u,v)=>Q(u,(v-.5)*.036,.008));
        for(const d of sides)b.grid(ribs,'graphite',n,1,(u,v)=>Q(u,d*.018,.008*v));
        if(b.micro)for(let j=0;j<n/2;j++){
          const u=(2*j+.511)/n;
          b.rod(ribs,'steel',Q(u,.009,.006),Q(u,.009,.011),.004,.003,10);
        }
      }
    }
    const base=surface(nx,ny,(u,v,j,k)=>face(j,k,-1));
    const roof=surface(nx,ny,(u,v,j,k)=>face(j,k,1));
    const cut=roof.clone(),index=[];
    const hole=rows.indexOf(cy);
    for(let j=0;j<nx;j++)for(let k=0;k<ny;k++){
      if((j===div||j===div+1)&&(k===hole-1||k===hole))continue;
      const v=(j*ny+k)*6;
      for(let f=0;f<6;f++)index.push(roof.index.array[v+f]);
    }
    cut.setIndex(index);
    b.add(hull,tint,cut);b.add(hull,tint,base);
    b.add(ghost,liquid,base);b.add(ghost,liquid,roof);
    if(s===1){
      level=wingLevel(fluid,mat,roof,base);
      base.computeBoundingBox();roof.computeBoundingBox();
      limits=[base.boundingBox.min.z,roof.boundingBox.max.z];
    }
    for(const [target,m]of [[hull,tint],[ghost,liquid]])for(const d of [0,1]){
      b.grid(target,m,1,ny,(u,v,j,k)=>face(d*nx,k,2*j-1));
      b.grid(target,m,nx,1,(u,v,j,k)=>face(j,d*ny,2*k-1));
    }
    for(const t of sides){
      closure(b,g,t>0?lid:g,P,cx,t,1.34*s+i+.96*t);
      // Formed beads track the actual inboard ribs and spars. Both
      // edges are turned down so the strips also read from below.
      const bead=(length,Q,foot,flange)=>{
        const N=Math.ceil(length/(b.micro?.078:.133));
        for(const [m,d,z,D,Z]of [['joint',-foot,-.002,-foot,.0014],['seal',-foot,.0014,foot,.0014],['joint',foot,.0014,foot,-.002],
          ['lockRing',-flange,.0014,-flange,.0035],[flange>.013?'primer':'mag',-flange,.0035,flange,.0035],['lockRing',flange,.0035,flange,.0014]]){
          b.grid(g,m,N,1,(u,v)=>Q(u,mix(d,D,v),mix(z,Z,v)));
        }
        if(b.micro){
          const count=Math.ceil(length/.148);
          for(let j=0;j<count;j++){
            const u=(j+.5)/count;
            b.rod(g,'titanium',Q(u,0,.002),Q(u,0,.0058),.0049,.0043,8);
          }
        }
      };
      for(const y of [1.884,2.311,2.686,3.086]){
        const x=front(a,i,y)+.049;
        bead(right-.026-x,(u,d,h)=>P(mix(x,right-.026,u),y+d,t,h),.017,.0138);
      }
      for(const x of (i===3?[19.27,20.26,21.043,21.839]:i===6?[23.429,24.81,25.529]:[25.706,26.456,27.826,28.495])){
        const last=i===3?Math.min(y1-.01,(x-.413-.022-16.518)/1.909+wingStart):y1-.01;
        bead(last-y0,(u,d,h)=>P(x+d,mix(y0+.012,last,u),t,h+.0017),.014,.0107);
      }
    }
  }
  // Mirror both halves about the centreline in the volume sum.
  for(let j=0;j<32;j++){
    const y=mix(y0,y1,(j+.5)/32),x0=front(a,i,y),weight=2*(y1-y0)*(right-x0)/(32*28);
    for(let k=0;k<28;k++){
      const x=mix(x0,right,(k+.5)/28);
      columns.push([envelope(x,y,-1),envelope(x,y,1),weight]);
    }
  }
  return {level,hull,ribs,ghost,lids,columns,fill:()=>wingTable(columns,limits)};
}

// Stamped anti-surge diaphragm. Both the cut edge and the return lip on
// every aperture are solid geometry. One side is visible through the next.
export function baffles(b,g,i,bay,radius,thick){
  const [a,c]=bay;
  for(const f of i===0?[.36]:[.314,.82]){
    const x=mix(a,c,f),r=radius(x,i),ny=4,nz=i===0?2:3;
    const P=(y,z,d=0)=>{
      const Y=y*r*.984;
      return [x+d,Y,mix(thick(x,i,Y,-1),thick(x,i,Y,1),z)];
    };
    for(let j=0;j<ny;j++)for(let k=0;k<nz;k++){
      const A=2*(j+.5)/ny-1,H=(k+.5)/nz;
      const Q=(u,v,shift=0,bead=0)=>{
        const angle=TAU*v,C=cos(angle),S=sin(angle);
        const d=mix(.663+bead,1/Math.max(Math.abs(C),Math.abs(S)),u);
        return P(A+d*C/ny,H+d*.5*S/nz,shift);
      };
      const n=b.lite?16:32;
      b.grid(g,'pressed',1,n,(u,v)=>Q(u,v),true);
      b.grid(g,'mag',1,n,(u,v)=>Q(0,v,.018*u,-.037*u),true);
      if(b.micro)b.grid(g,'edge',1,n,(u,v)=>Q(0,v,-.001,.023*u),true);
    }
    for(let k=0;k<=ny;k++){
      const y=(k*2/ny-1)*.987;
      b.join(g,'titanium',P(y,.01),P(y,.99),.018,.023,[0,1,0]);
      if(b.micro)for(let j=1;j<8;j++){
        const q=P(y,j/8,-.014);
        b.rod(g,'steel',q,P(y,j/8,-.009),.005,.0065,6);
      }
    }
    for(const z of [.009,.99])b.grid(g,'steel',18,1,(u,v)=>P(2*u-1,z,.049*(v-.5)));
  }
  // Coaxial capacitance probe with its clips and feed-through at the crown.
  for(const side of sides){
    const x=mix(a,c,.465),y=side*radius(x,i)*.68;
    const p=(t,d=0)=>[x+d,y,mix(thick(x,i,y,-1),thick(x,i,y,1),t)];
    b.rod(g,'steel',p(.009),p(.985),.023);
    b.rod(g,'alu',p(.057),p(.923),.025);
    for(const z of [.016,.125,.482,.85,.982])b.rod(g,'bronze',p(z-.01),p(z+.01),.031);
    b.rod(g,'mag',p(.946),p(1),.047);
    b.line(g,'cord',[p(.953),p(.926,-.028),p(.861,-.04),p(.812,(a-c)*.152)],.007);
  }
}
function submersible(b,g,units,row,x,y,z,scale=1){
  const {k,id}=row;
  const p=(h,dx=0,dy=0)=>[x+dx*scale,y+dy*scale,z+h*scale];
  const n=b.lite?12:24;
  const shell=(m,h,H,r,R=r,N=n)=>b.rod(g,m,p(h),p(H),r*scale,R*scale,N);
  shell('dark',-.014,.013,.116);
  shell('mag',.011,.022,.119);
  shell('black',.022,.083,.071);
  shell('mag',.078,.098,.093,.105);
  shell('cast',.098,.134,.105);
  shell('nickel',.133,.143,.108);
  shell('steel',.14,.162,.101,.072);
  shell('green',.162,.267,.066);
  shell('nickel',.26,.276,.072);
  shell('steel',.276,.293,.069,.058);
  shell('blue',.291,.306,.036);
  shell('brass',.305,.317,.024,.022,6);
  circular(b.lite?10:22,t=>{
    const dx=cos(t)*.073,dy=sin(t)*.073;
    b.rod(g,'machined',p(.02,dx,dy),p(.085,dx,dy),.0035*scale,.0035*scale,5);
  });
  circular(8,t=>{
    const a=cos(t),h=sin(t);
    b.rod(g,'steel',p(.022,a*.101,h*.101),p(.028,a*.101,h*.101),.009*scale,.0085*scale,6);
    b.rod(g,'nickel',p(.143,a*.093,h*.093),p(.151,a*.093,h*.093),.006*scale,.0058*scale,6);
    b.rod(g,'mag',p(.164,a*.065,h*.065),p(.261,a*.065,h*.065),.004*scale,.004*scale,5);
  });
  if(b.micro)for(const j of [.033,.046,.059,.072]){
    shell('nickel',j,j+.0024,.075);
  }
  const winding=group(g,'Boost pump '+id,x,y,z+scale*.235);
  const pulse=new T.MeshBasicMaterial({color:0x64f5d0,side:T.DoubleSide,transparent:true,opacity:.83,depthWrite:false});
  const ring=new T.Mesh(new T.TorusGeometry(.074*scale,.006*scale,6,24),pulse);
  winding.add(ring);units.push({k,id,winding,pulse,at:p(.122)});
  return p;
}
export function pickups(b,g,units,i,bay,thick,skin){
  if(i===0)return;
  const [a,c]=bay,x=mix(a,c,.62);
  for(const s of sides){
    const branch=pumpRows[i-1].filter(row=>row.manifold===+(s===1));
    if(!branch.length)continue;
    const tap=skin(.62,s===1?.977:.523,i),tee=[x,s*.664,tap[2]-.08];
    for(const [j,row]of branch.entries()){
      const sign=j?1:-1,X=x+sign*.184,Y=s*.328;
      const p=submersible(b,g,units,row,X,Y,thick(X,i,Y,-1)+.008);
      const out=p(.116,0,s*.089);
      b.loom(g,'alu',[out,p(.116,0,s*.153),p(.16,0,s*.219),[X,s*.579,tee[2]-.064],[X-sign*.051,s*.615,tee[2]],tee],.023,1);
      b.loom(g,'sheath',[p(.314),p(.361),p(.41,0,s*.081),[X,s*.592,tee[2]+.016],[x+sign*.046,tee[1],tee[2]+.065],[x+sign*.042,tap[1],tap[2]+.057]],.0062,2,'steel');
    }
    b.bead(g,'mag',tee,.052);
    b.line(g,'steel',[tee,[x,tap[1]*.827,tap[2]-.026],tap],.029);
    b.rod(g,'cast',[x,tap[1]-.024*s,tap[2]],tap,.093,.093,18);
  }
}


export const sumpX=29.57;
export function sump(b,skins,g,parts,units){
  const x=sumpX,Y=.218;
  b.cover(skins,'cell',[x,0,.235],[.455,.431,.278],.034);
  for(const z of [.095,.377]){
    b.cover(g,'titanium',[x,0,z],[.471,.445,.016],.006);
    for(const s of sides)for(let i=-2;i<=2;i++){
      const pos=[x+s*.208,i*.089,z];
      b.rod(g,'steel',[pos[0],pos[1],z-.015],[pos[0],pos[1],z+.014],.008,.008,6);
    }
  }
  for(const s of sides){
    const a=x+s*.116;
    b.rod(g,'nickel',[a,.213,.097],[a,.213,.378],.006);
    b.rod(g,'nickel',[a,-.213,.097],[a,-.213,.378],.006);
    const t=submersible(b,parts,units,pumpRows[5][+(s>0)],a,-.046,.117,.681);
    b.line(parts,'steel',[t(.113,0,.092),t(.115,0,.187),[a,.162,.247],[x,Y,.247]],.018);
    b.loom(parts,'cord',[t(.315),t(.344),[a,-.162,.345],[a,-.208,.369]],.0052,1);
  }
  b.rod(g,'cast',[x,Y-.019,.247],[x,Y+.024,.247],.064);
}
// Fit the free surface to the actual mould line at each longitudinal
// sample. This is intentionally independent of frame rate and camera motion.
export function liquidTop(g,mat,bay,i,skin){
  const n=22,[a,c]=bay;
  const contours=sample(n,u=>sample(26,v=>skin(u,(v-.5)*.5,i)));
  const geo=new T.PlaneGeometry(1,1,1,n),pos=geo.attributes.position;
  pos.setUsage(T.DynamicDrawUsage);
  const mesh=new T.Mesh(geo,mat);
  mesh.name='Fuel free surface';mesh.frustumCulled=false;mesh.renderOrder=2;g.add(mesh);
  let last=1e4;
  return h=>{
    if(Math.abs(h-last)<.00038)return;
    last=h;let visible=false;
    for(let j=0;j<=n;j++){
      const row=contours[j];
      let w=0;
      for(let l=1;l<row.length;l++){
        const p=row[l-1],q=row[l];
        if(h<p[2]||h>q[2]||p[2]===q[2])continue;
        w=Math.max(w,mix(p[1],q[1],(h-p[2])/(q[2]-p[2])));
      }
      if(w>0)visible=true;
      const x=mix(a,c,j/n);
      pos.setXYZ(j*2,x,-w,h);pos.setXYZ(j*2+1,x,w,h);
    }
    mesh.visible=visible;pos.needsUpdate=true;
  };
}
