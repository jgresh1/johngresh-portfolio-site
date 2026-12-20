// AD-1 wing-to-fuselage interface. Model coordinates are metres, aft,
// starboard, up. The fuselage crown and lower wing skin come from the
// actual render mesh at each detail level. The fittings are reconstructed.
import * as T from 'three';
import {PI,TAU,cos,sin,group,rings,surface} from './metal.js';

export const spindle={x:6.16,z:.686,rx:.363,ry:.306,bore:.082,frames:[5.775,6.54]};
const sides=128,axes=Array.from({length:sides},(_,i)=>{
  const t=(i+.5)*TAU/sides;
  return [cos(t),sin(t)];
}),apothem=cos(PI/sides);

// Trim the original indexed skin once. Subtract a convex prism, clipping
// only triangles near the rim. A vertex shared between the paint, depth,
// section and shadow passes has identical coordinates in all four.
export function socketCut(geo,wing=false){
  const cx=spindle.x,rx=wing?spindle.bore:spindle.rx,ry=wing?spindle.bore:spindle.ry;
  const ii=geo.index.array,xyz=geo.attributes.position.array;
  const data=Object.entries(geo.attributes).map(([key,a])=>({key,a}));
  const extra=[],keep=[],local=[];
  const x=i=>xyz[i*3]-cx,y=i=>xyz[i*3+1],z=i=>xyz[i*3+2];
  const src=(i,k)=>({i,x:x(i)/rx,y:y(i)/ry,a:k===0?1:0,b:k===1?1:0});
  function vertex(v){
    if(v.i>=0)return v.i;
    const ids=local;
    v.i=xyz.length/3+extra.length;
    extra.push([ids[0],ids[1],ids[2],v.a,v.b]);
    return v.i;
  }
  function add(poly){
    for(let k=2;k<poly.length;k++){
      const a=poly[0],b=poly[k-1],c=poly[k];
      if(Math.abs((b.x-a.x)*(c.y-a.y)-(c.x-a.x)*(b.y-a.y))>1e-11)
        keep.push(vertex(a),vertex(b),vertex(c));
    }
  }
  const d=(v,n)=>v.x*n[0]+v.y*n[1]-apothem;
  for(let j=0;j<ii.length;j+=3){
    const a=ii[j],b=ii[j+1],c=ii[j+2];
    if(Math.min(x(a),x(b),x(c))>rx||Math.max(x(a),x(b),x(c))< -rx||
       Math.min(y(a),y(b),y(c))>ry||Math.max(y(a),y(b),y(c))< -ry||
       (wing?Math.min(z(a),z(b),z(c))>.923:Math.max(z(a),z(b),z(c))<.565)){
      keep.push(a,b,c);continue;
    }
    let p=[src(a,0),src(b,1),src(c,2)];
    if(p.every(q=>q.x*q.x+q.y*q.y<apothem*apothem))continue;
    // A separating side lets us retain the original index triplet.
    const planes=[];let outside=false;
    for(const n of axes){
      const i=d(p[0],n),k=d(p[1],n),l=d(p[2],n);
      if(Math.min(i,k,l)>=0){outside=true;break}
      if(Math.max(i,k,l)>0)planes.push(n);
    }
    if(outside){keep.push(a,b,c);continue}
    local[0]=a;local[1]=b;local[2]=c;
    for(const n of planes){
      const outer=[],inner=[];
      let u=p.at(-1),du=d(u,n);
      for(const v of p){
        const dv=d(v,n);
        if((du>0)!==(dv>0)){
          const t=du/(du-dv),at=t<1e-9?u:t>1-1e-9?v:{i:-1,
            x:u.x+(v.x-u.x)*t,y:u.y+(v.y-u.y)*t,
            a:u.a+(v.a-u.a)*t,b:u.b+(v.b-u.b)*t};
          inner.push(at);outer.push(at);
        }
        (dv>0?outer:inner).push(v);u=v;du=dv;
      }
      add(outer);p=inner;if(p.length<3)break;
    }
  }
  if(!extra.length)throw Error('AD-1 pivot aperture missed its skin');
  for(const {key,a} of data){
    const w=a.itemSize,values=a.array,expanded=new values.constructor(values.length+w*extra.length);
    expanded.set(values);let k=values.length;
    for(const [lo,mid,hi,l,m] of extra){
      for(let i=0;i<w;i++){
        const v=l*values[lo*w+i]+m*values[mid*w+i]+(1-l-m)*values[hi*w+i];
        expanded[k++]=a.normalized?Math.round(v):v;
      }
    }
    geo.setAttribute(key,new T.BufferAttribute(expanded,w,a.normalized));
  }
  geo.setIndex(keep);
}

// Local height lookup for the saddle and bearing seat. Sample the original
// triangles before cutting, including the washout of the root airfoil.
function heights(geo,wing){
  const ix=geo.index.array,a=geo.attributes.position.array,face=[];
  const x=i=>a[3*i]-spindle.x,y=i=>a[3*i+1],z=i=>a[3*i+2];
  for(let i=0;i<ix.length;i+=3){
    const p=ix[i],q=ix[i+1],r=ix[i+2];
    if(wing?Math.min(z(p),z(q),z(r))>.923:Math.max(z(p),z(q),z(r))<.563)continue;
    if(Math.max(x(p),x(q),x(r))<-.39||Math.min(x(p),x(q),x(r))>.39||
       Math.max(y(p),y(q),y(r))<-.332||Math.min(y(p),y(q),y(r))>.332)continue;
    const X=x(p),Y=y(p),Z=z(p);
    const ux=x(q)-X,uy=y(q)-Y,vx=x(r)-X,vy=y(r)-Y;
    const den=ux*vy-uy*vx;
    if(Math.abs(den)>1e-12)face.push({X,Y,Z,ux,uy,vx,vy,uz:z(q)-Z,vz:z(r)-Z,den});
  }
  return (x,y)=>{
    let hit=wing?Infinity:-Infinity;
    for(const f of face){
      const dx=x-f.X,dy=y-f.Y;
      const u=(dx*f.vy-dy*f.vx)/f.den,v=(dy*f.ux-dx*f.uy)/f.den;
      if(u>=-1e-6&&v>=-1e-6&&u+v<=1.000001){
        const h=f.Z+u*f.uz+v*f.vz;
        hit=wing?Math.min(hit,h):Math.max(hit,h);
      }
    }
    if(!Number.isFinite(hit))throw Error('No AD-1 surface at '+x+', '+y);
    return hit;
  };
}

export function openSocket(model){
  const body=model.model.getObjectByName('AD1Body').geometry;
  const skin=model.parts.wing.pivot.getObjectByName('AD1Wing:wing').geometry;
  const crown=heights(body,false),wing=heights(skin,true);
  socketCut(body);socketCut(skin,true);
  // The original solid presentation drum is batched with the empennage.
  // Only its stationary facets are replaced by the two-piece fairing.
  const original=model.model.children.find(o=>o.isMesh&&o.name==='AD1White').geometry;
  const q=original.attributes.position,indices=original.index.array,live=[];
  const drum=i=>q.getZ(i)>.799&&q.getZ(i)<.901&&Math.hypot(q.getX(i)-spindle.x,q.getY(i))<.305;
  for(let i=0;i<indices.length;i+=3){
    const a=indices[i],b=indices[i+1],c=indices[i+2];
    if(!(drum(a)&&drum(b)&&drum(c)))live.push(a,b,c);
  }
  original.setIndex(live);
  return {crown,wing};
}
// The fixed saddle follows the curved fuselage rather than terminating in
// a horizontal cylinder. A separate inner member turns with the wing.
export function pivotMount(shop,model,frame,levels,hull){
  const {x:X,z:H,rx,ry,bore}=spindle, {crown,wing}=levels;
  const fixed=group(model.model,'Pivot socket',X);
  const lips=[group(fixed,'Starboard cut edge'),group(fixed,'Port cut edge')];
  const shell=group(fixed,'Stationary pivot fairing');
  const covers=[group(shell,'Starboard fairing'),group(shell,'Port fairing')];
  const attach=group(model.parts.wing.pivot,'Moving wing seat',0,0,-model.parts.wing.at.z);
  const saddle=group(frame,'Skew drive bearers',X);
  const white=model.model.children.find(o=>o.name==='AD1White').material;
  function race(g,k,r0,r1,z0,z1,start=0,span=TAU){
    shop.add(g,k,rings([[z0,r0],[z0,r1],[z1,r1],[z1,r0],[z0,r0]],sides*span/TAU,start,span).rotateY(-PI*.5));
  }
  // Profile columns on the same facets as the trimmed body. Keep crisp
  // corners at the weather seal and the inward return of the flange.
  const loft=(g,k,a,b,start=0,count=sides)=>{
    shop.add(g,k,surface(1,count,(u,t,i,j)=>(i?b:a)[(j+start)%sides],count===sides));
  };
  const row=f=>Array.from({length:sides},(_,i)=>f(cos(i*TAU/sides),sin(i*TAU/sides),i));
  const edge=(rx,ry,dz)=>row((c,s)=>[c*rx,s*ry,crown(c*rx,s*ry)+dz]);
  const ring=(rx,ry,z)=>row((c,s)=>[c*rx,s*ry,z]);
  const outer=edge(rx+.008,ry+.007,-.0019);
  const flange=edge(rx+.0065,ry+.006,.0015);
  const lip=edge(rx-.0007,ry-.0007,.0023);
  const seal=edge(rx-.0023,ry-.0023,.0012);
  const liner=edge(rx-.0026,ry-.0026,-.006);
  const bottom=edge(rx-.0026,ry-.0026,-.014);
  const base=edge(rx+.005,ry+.004,-.012);
  for(const [i,g] of lips.entries()){
    const arc=(k,a,b)=>loft(g,k,a,b,i*sides/2,sides/2);
    arc('dark',outer,flange);
    arc('pressed',flange,lip);arc('edge',lip,seal);
    arc('forged',seal,liner);arc('primer',liner,bottom);
    arc('alu',bottom,base);arc('primer',base,outer);
    // Return the cut edge at the centre line so the near end of the
    // folded flange has thickness even when the port panel is off.
    if(i===0)for(const j of [0,sides/2]){
      const line=[outer,flange,lip,seal,liner,bottom,base].map(r=>new T.Vector2(r[j][0],r[j][2]));
      shop.add(g,'alu',new T.ShapeGeometry(new T.Shape(line)).rotateX(PI/2));
    }
    for(let j=i*sides/2+2;j<(i+1)*sides/2;j+=4){
      const a=TAU*j/sides,c=cos(a),s=sin(a);
      const at=[(rx+.003)*c,(ry+.0027)*s];
      const h=crown(...at);
      const dx=crown(at[0]+.001,at[1])-crown(at[0]-.001,at[1]);
      const dy=crown(at[0],at[1]+.001)-crown(at[0],at[1]-.001);
      shop.bolt(g,[...at,h+.0019],[-dx,-dy,.002],.0021,'steel');
    }
  }
  // Shape the envelope over the pinions, with a narrow seam where the
  // rotating plug meets it. The covers come off with the display panels.
  const throat=ring(.266,.266,.868),land=ring(.254,.254,.868);
  const skirt=(u,j)=>{
    const [x,y,z]=seal[j%sides],a=1-u,t=j/sides;
    // Roll the stamped skirt into the horizontal seal without a hard
    // shading band. Both ends use the very same vertices as the rim.
    const bend=(start,shoulder,land)=>start*a*a*(a+3*u)+3*a*u*u*shoulder+u*u*u*land;
    return [bend(x,.333*cos(TAU*t),throat[j%sides][0]),bend(y,.302*sin(TAU*t),throat[j%sides][1]),
      .868-(.868-z)*a*a*(1+.25*u)];
  };
  // The fixed cover splits along the airframe centreline even when the
  // wing moves. Match the normals at the joint when both halves are on.
  const steps=shop.lite?8:16,half=sides/2,inner=ring(.254,.254,.855);
  for(const [i,g] of covers.entries()){
    const skin=surface(steps,half,(u,t,k,j)=>skirt(u,i*half+j));
    const n=skin.attributes.normal;
    for(let k=0;k<=steps;k++)for(const j of [0,half]){
      const idx=k*(half+1)+j,x=n.getX(idx),z=n.getZ(idx),len=Math.hypot(x,z)||1;
      n.setXYZ(idx,x/len,0,z/len);
    }
    shop.add(g,white,skin);
    loft(g,'alu',throat,land,i*half,half);
    loft(g,'dark',land,inner,i*half,half);
    race(g,'rubber',.252,.254,.858,.865,i*PI-PI*.5,PI);
  }

  // A shoulder on the underside of the wing takes the rotating bolt
  // circle. The rods pass through the central bore into the wing box.
  const wingEdge=r=>row((c,s)=>[r*c,r*s,wing(r*c,r*s)+.0004]);
  const band=ring(.249,.249,H+.166),heel=ring(.249,.249,.8718);
  loft(attach,'alu',band,heel);loft(attach,white,heel,wingEdge(.247));
  loft(attach,'pressed',wingEdge(bore),ring(bore,bore,.8718));
  loft(attach,'primer',ring(bore,bore,.8718),heel);
  race(attach,'steel',.233,.246,H+.162,H+.166);
  loft(attach,'primer',ring(.203,.203,H+.166),band);
  loft(attach,'primer',ring(.203,.203,.8718),ring(.203,.203,H+.166));
  race(attach,'nickel',.242,.2494,.861,.863);
  race(attach,'dark',.083,.092,.869,.8718);
  // Carry the bearing into the two inboard ribs. The centre passage stays
  // open through the doubler, including with the wing at maximum sweep.
  const web=ring(.241,.241,.889),centre=ring(bore,bore,.889);
  loft(attach,'primer',wingEdge(.247),web);
  loft(attach,'primer',web,centre);
  loft(attach,'pressed',centre,wingEdge(bore));
  race(attach,'alu',bore,.101,.889,.893);
  race(attach,'edge',.21,.241,.889,.8903);
  for(let i=0;i<36;i++){
    const a=(i+.5)*TAU/36;
    if(Math.abs(sin(a))<.974)shop.bolt(attach,[.223*cos(a),.223*sin(a),.8903],[0,0,1],.0047);
  }
  for(const sign of [-1,1]){
    for(const x of [-.118,.121]){
      const y=sign*.186;
      shop.cover(attach,'primer',[x,y,.895],[.033,.082,.011],.0016);
      shop.cover(attach,'primer',[x,sign*.219,.909],[.033,.011,.035],.0016);
      shop.bolt(attach,[x,sign*.16,.9005],[0,0,1],.0051);
      shop.bolt(attach,[x,sign*.213,.916],[0,-sign,0],.0048);
    }
  }
  // A guide plate carries the two lower sockets inside the fixed tube.
  const guide=new T.Shape();
  guide.absarc(0,0,.0862,0,TAU,false);
  for(const sign of [-1,1]){
    const slot=new T.Path();slot.absarc(0,.03*sign,.0106,0,TAU,true);guide.holes.push(slot);
  }
  shop.add(saddle,'forged',new T.ExtrudeGeometry(guide,{bevelEnabled:false,depth:.009,curveSegments:26}).translate(0,0,H+.101));
  race(saddle,'nickel',.077,.086,H+.109,H+.112);
  for(let j=0;j<10;j++){
    const a=TAU*j/10;
    shop.bolt(saddle,[.071*cos(a),.071*sin(a),H+.11],[0,0,1],.0038,'steel');
  }
  for(const sign of [-1,1]){
    const y=.03*sign;
    shop.rod(saddle,'brass',[0,y,H+.099],[0,y,H+.114],.0118,.0118,20);
    shop.rod(saddle,'black',[0,y,H+.114],[0,y,H+.118],.012,.009,20);
    shop.add(saddle,'nickel',new T.SphereGeometry(.009,14,10).translate(0,y,H+.122));
  }
  // Tie the drive shelf into the frame stations ahead of and behind it.
  const [forward,aft]=spindle.frames;
  for(const sign of [-1,1]){
    const y=sign*.225,z=H-.071,mid=(forward+aft)/2-X,length=aft-forward-.02;
    shop.cover(saddle,'primer',[mid,y,z],[length,.029,.029],.002);
    shop.cover(saddle,'edge',[mid,y,z+.0155],[length,.047,.003],.001);
    for(const station of spindle.frames){
      const end=Math.sign(station-X),x=station-X-end*.012,at=.26*end;
      // Follow the inside of the hoop at both ends of a tapered web.
      const points=[.07,.16,.25,.34,.43,.52].map(t=>hull(station,sign>0?t:PI-t,.019).slice(1));
      const outline=[[sign*.206,z-.022],...points,[sign*.211,z+.041]];
      const gusset=new T.Shape(outline.map(([y,z])=>new T.Vector2(y,z)));
      const h=new T.Path();h.absarc(sign*.264,z+.008,.016,0,TAU,true);gusset.holes.push(h);
      const web=new T.ExtrudeGeometry(gusset,{bevelEnabled:false,depth:.01,curveSegments:12});
      shop.add(saddle,'primer',web.rotateY(PI/2).rotateX(PI/2).translate(x-.005,0,0));
      for(const [i,p] of points.entries())if(i===1||i===4)
        shop.bolt(saddle,[x-.005*end,...p],[-end,0,0],.0043);
      shop.cover(saddle,'pressed',[x-end*.017,y,z-.018],[.041,.04,.006],.001);
      shop.bolt(saddle,[x-end*.024,y,z+.017],[0,0,1],.0045);
      // Cross-bearer meets the underside of the motor pad, inboard of
      // the harness and junction box. Keep the plug accessible below.
      shop.cover(saddle,'primer',[at,sign*.142,z],[.023,.143,.034],.002);
      shop.cover(saddle,'forged',[at,sign*.082,z+.011],[.034,.025,.012],.001);
      shop.bolt(saddle,[at,y,z+.017],[0,0,1],.0053);
      shop.bolt(saddle,[at,sign*.081,z-.017],[0,0,-1],.0043);
    }
  }
  function update(v){
    const opened=v.mode==='cutaway'&&!v.axis;
    const exposed=opened&&(v.bare||v.reveal===undefined||v.reveal>X-rx);
    shell.visible=!(exposed&&(v.bare||v.hideWing));
    covers[0].visible=shell.visible;
    covers[1].visible=!exposed;
    lips[0].visible=!(opened&&v.bare);
    lips[1].visible=!exposed;
  }
  return {update,fixed,shell,covers,lips,saddle,attach};
}
