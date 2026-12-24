// The inspection meshes use the same metre-based axes as the two source
// airframes. X increases down the jet pipe, Y to starboard and Z upwards.
import * as T from 'three';
import {field,scoreMap} from './surface-field.js';
export const {sin,cos,PI}=Math,TAU=2*PI,vec=(...p)=>new T.Vector3(...p),mix=(a,b,k)=>a+(b-a)*k;
export function group(parent,name,x=0,y=0,z=0){
  const g=new T.Group();g.name=name;g.position.set(x,y,z);parent?.add(g);return g;
}
export const along=(x,r,a)=>[x,r*cos(a),r*sin(a)];
export function decal(w,h,paint,name) {
  const c=document.createElement('canvas');c.width=w;c.height=h;
  paint(c.getContext('2d'),w,h);
  const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=8;
  const m=new T.MeshStandardMaterial({map:tex,metalness:.23,roughness:.49,side:T.DoubleSide});
  m.name=name;return m;
}
// One shared, seeded sample of abrasive grain. Sampling in object space keeps
// grain stable under magnification and independent of seams in the UV charts.
export function finishTexture(){
  const w=512,bytes=new Uint8Array(w*w*4);
  let seed=48271;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  for(let i=0;i<bytes.length;i+=4){
    bytes[i]=rand()*255;bytes[i+1]=(rand()+rand())*127;
    bytes[i+2]=rand()*255;bytes[i+3]=255;
  }
  scoreMap(bytes,w,rand);
  const map=new T.DataTexture(bytes,w,w);
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipmapLinearFilter;
  map.generateMipmaps=map.needsUpdate=true;return map;
}
const finishes={
  lap:[0x334365,.036,.717,14],lapKhaki:[0x625947,.021,.76,14],
  selvedge:[0x1c293d,.054,.76,10],hidePiping:[0x291d18,.05,.49,15],
  clothBack:[0x444850,.04,.793,10],saddle:[0x392923,.08,.47,15],
  webbing:[0x645c46,.05,.78,10],paintedTub:[0x8b8b8b,.208,.497,11],
  greyGreen:[0x909994,.16,.507,11],dash:[0x242426,.243,.49,11],
  pressed:[0xaaa59c,.778,.357,12],burner:[0x958674,.814,.474,13],
  face:[0x787770,.815,.338,8],pinion:[0xbb8b54,.838,.341,8],
  alu:[0xb7bab8,.81,.34,12], edge:[0xe2dfd2,.85,.264], nickel:[0xb2aaa0,.87,.36],
  steel:[0x727a80,.77,.36], black:[0x252933,.54,.44,11], forged:[0x454952,.67,.5],
  dark:[0x292829,.68,.6], iron:[0x4a3b32,.74,.51], bronze:[0x986748,.74,.39,9],
  brass:[0xcb9857,.8,.3,9], copper:[0xb47045,.73,.39,9], blue:[0x315d7b,.59,.36,11],
  gold:[0xce984b,.71,.38], glass:[0x344054,.4,.243], oil:[0xcd8a36,.51,.42],
  ceramic:[0xeae4cf,.18,.39], zinc:[0x978c56,.39,.52], cream:[0xdfdbc2,.22,.41],
  heat:[0x8d8073,.84,.43,1], jet:[0x645853,.78,.48,1], cone:[0x645f5e,.8,.5,1],
  liner:[0x2e2624,.67,.67,1], duct:[0x36393e,.72,.54],
  cast:[0x9a9a92,.72,.461,4],green:[0x454e41,.42,.428,4],
  jacket:[0xa49c8f,.85,.365,5], machined:[0xc9c7bf,.88,.292,6],
  sheath:[0x4c4542,.45,.58,7],woven:[0x988d76,.74,.47,7],
  wool:[0xb79162,.24,.73,2],rubber:[0x262426,.04,.69,2],cord:[0x45454a,.21,.64,2],
  enamel:[0xd6d2c5,.18,.4,11], primer:[0x7e8873,.28,.49,11], fire:[0xa03322,.25,.45,11],
  orange:[0xd86331,.27,.41], cell:[0x46534e,.27,.58,10],blackCell:[0x313938,.12,.63,10],
  spruce:[0xcf9655,.04,.51,3], ply:[0xb67841,.04,.56,3], birch:[0xe0b477,.05,.52,3],
  resin:[0x925327,.08,.48,3], carbon:[0x2a2f33,.23,.49,2], rim:[0xbc3927,.23,.39]
};
export function palette(lite=false,grain=finishTexture()) {
  const mats={};
  Object.defineProperty(mats,'grain',{value:grain});
  for(const [key,[color,metalness,roughness,style=0]] of Object.entries(finishes)){
    const m=new T.MeshStandardMaterial({color,metalness,roughness,side:T.DoubleSide});
    m.name=key;
    m.customProgramCacheKey=()=>lite?'shop-lite-v3':'shop-grain-v3';
    m.onBeforeCompile=shader=>{
      shader.uniforms.shopMap={value:grain}; shader.uniforms.stock={value:style};
      shader.vertexShader=shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 factory;varying vec2 stockUV;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nfactory=position;stockUV=uv;');
      shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
        varying vec3 factory;varying vec2 stockUV;
        uniform sampler2D shopMap;
        uniform float stock;`).replace('#include <map_fragment>',`#include <map_fragment>
        ${lite?'#define SHOP_ECONOMY 1':''}
        ${field}
        // Braided sleeving. Axial distance measured in tube radii.
          vec2 phase=vec2(stockUV.x*2.28,stockUV.y*15.0);
          float visible=1.-smoothstep(.14,.54,max(fwidth(phase.x),fwidth(phase.y)));
          vec2 wave=cos(vec2(phase.x+phase.y,phase.x-phase.y)*6.2831853);
          float thread=visible*mix(wave.x,wave.y,.5+.44*cos(6.2831853*phase.y)*sin(6.2831853*phase.x));
          diffuseColor.rgb*=1.+thread*.42+.23*flake;
          tool+=thread*2.42;
          patina=.11*thread;
        }else if(stock>5.5){
          float axis=factory.x+length(factory.yz)*.042;
          float ring=sin(23050.*axis)*(1.-smoothstep(.00005,.00021,fwidth(axis)));
          tool=.7*ring+texture2D(shopMap,vec2(8.3*axis,gUV.y*.051)).g-.5;
          diffuseColor.rgb*=.984+.14*tool;
          patina=tool*.11;
        }else if(stock>4.5||stock>.5&&stock<1.5){
          float y=factory.x;
          float roll=texture2D(shopMap,vec2(y*1.86,.169*gUV.y)).r-.5;
          float tide=sin(39.*y+1.96*cloud+.21*flake+.47*sin(33.*factory.z));
          float L=stock>4.5?.615:1.2;
          float loc=y/L;
          float sep=min(abs(loc-.418),min(abs(loc-.575),abs(loc-(stock>4.5?.738:.7))))*L;
          float scaleLoss=1.-smoothstep(.005,.038,sep+.003*cloud);
          float tinted=1.-smoothstep(.0015,.0105,abs(sep-.012+.003*cloud));
          float heat=stock>4.5?.49:1.;
          float bruise=smoothstep(.26,.943,tide+cloud*.49);
          float edge=smoothstep(.51,.979,-tide+roll*.555);
          vec3 tint=mix(vec3(1.09,.96,.792),vec3(.763,.78,1.042),bruise);
          tint=mix(tint,vec3(1.05,.767,.568),edge);
          float oxide=cloud*.24+roll*.103+flake*.125-.119*scaleLoss;
          tint*=mix(vec3(1.),vec3(.858,.819,1.217),tinted*(.69+.28*cloud));
          diffuseColor.rgb*=mix(vec3(1.),tint,heat)*(1.+oxide);
          patina=heat*(.121*bruise+.084*edge+.093*roll)+oxide*.42;
          tool=1.16*roll+.56*cloud;
        }else if(stock>3.5){
          float pore=smoothstep(.222,.43,grain+.214*flake);
          diffuseColor.rgb*=1.-.31*pore+.22*flake;
          tool=3.94*grain-1.48*pore+.77*flake;
          patina=.164*flake+grain*.196;
        }else if(stock>2.5){
          float f=factory.z+.39*factory.y+.041*factory.x+cloud*.004;
          float t=texture2D(shopMap,vec2(factory.x*.058,2.8*f)).g-.5;
          float band=sin(1830.*f+1.4*t)*(1.-smoothstep(.00043,.0022,fwidth(f)));
          float fibres=texture2D(shopMap,vec2(factory.x*.113,9.24*f)).r-.5;
          diffuseColor.rgb*=vec3(1.+.4*t,.99+.59*t,.963+.73*t);
          diffuseColor.rgb*=.963+.064*band+.141*fibres+.24*cloud;
          patina=.142*t-.047*band;tool=fibres*.94+band*.7;
        }else if(stock>1.5){
          float weave=cos(3790.*gUV.x)*sin(3930.*gUV.y);
          diffuseColor.rgb*=1.+.12*weave*clamp(1.-fwidth(gUV.x)*750.,0.,1.)+.16*grain;
          tool=weave*(1.-smoothstep(.00015,.001,fwidth(gUV.x)));
        }`).replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
          roughnessFactor=clamp(roughnessFactor+.131*brushed+.047*grain+.088*cloud+patina,.14,.95);`);
      if(!lite)shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
        vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition);
        vec3 r1=cross(sy,normal), r2=cross(normal,sx);
        float det=dot(sx,r1), depth=.000019*(brushed+grain+.5*flake+tool+wear*1.18);
        vec3 slope=dFdx(depth)*r1+dFdy(depth)*r2;
        normal=normalize(normal-sign(det)*slope/max(abs(det),.000000001));`);
    };
    mats[key]=m;
  }
  return mats;
}
const Z=vec(0,0,1),Y=vec(0,1,0);
export function surface(nx,ny,fn,wrap=false) {
  const pos=new Float32Array((nx+1)*(ny+1)*3),uv=new Float32Array((nx+1)*(ny+1)*2),idx=[];
  for(let i=0;i<=nx;i++)for(let j=0;j<=ny;j++){
    const n=i*(ny+1)+j;
    pos.set(fn(i/nx,j/ny,i,j),n*3);uv.set([i/nx,j/ny],n*2);
    if(i<nx&&j<ny){const a=n+ny+1;idx.push(n,n+1,a,n+1,a+1,a)}
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.BufferAttribute(pos,3));g.setAttribute('uv',new T.BufferAttribute(uv,2));
  g.setIndex(idx);g.computeVertexNormals();
  if(wrap){
    const nor=g.attributes.normal;
    for(let i=0;i<=nx;i++){
      const a=i*(ny+1),b=a+ny;
      const v=vec().fromBufferAttribute(nor,a).add(vec().fromBufferAttribute(nor,b)).normalize();
      nor.setXYZ(a,v.x,v.y,v.z);nor.setXYZ(b,v.x,v.y,v.z);
    }
  }
  return g;
}
export function circle(x,r,n=48){
  return new T.CircleGeometry(r,n).rotateY(PI/2).rotateX(PI/2).translate(x,0,0);
}
export function rings(profile,n=80,start=0,span=TAU){
  // Exact tangents at the two ends of an open half, no alternating dark
  // triangles on thin lips. Keep shoulders crisp while smoothing curves.
  const m=profile.length-1,directions=[],tracks=[],rows=[];
  const closed=profile[0][0]===profile[m][0]&&profile[0][1]===profile[m][1];
  for(let i=0;i<m;i++){
    const x=profile[i+1][0]-profile[i][0],r=profile[i+1][1]-profile[i][1];
    const len=Math.hypot(x,r)||1;
    directions.push([-r/len,x/len]);
  }
  for(let i=0;i<=m;i++){
    const a=directions[i-1]||directions[closed?m-1:0],b=directions[i]||directions[closed?0:m-1];
    tracks.push(rows.length);
    if(a[0]*b[0]+a[1]*b[1]<.681){
      if(i>0)rows.push([i,...a]);
      if(i<m)rows.push([i,...b]);
    }else{
      const x=a[0]+b[0],r=a[1]+b[1],l=Math.hypot(x,r)||1;
      rows.push([i,x/l,r/l]);
    }
  }
  const count=(n+1)*rows.length;
  const pos=new Float32Array(count*3),nor=new Float32Array(count*3),uv=new Float32Array(count*2);
  const idx=new (count>65535?Uint32Array:Uint16Array)(m*n*6);
  for(let j=0;j<=n;j++){
    const a=start+span*j/n,c=cos(a),s=sin(a);
    for(let i=0;i<rows.length;i++){
      const [k,nx,nr]=rows[i],[x,r]=profile[k],p=i*(n+1)+j;
      pos[p*3]=x;pos[p*3+1]=r*c;pos[p*3+2]=r*s;
      nor[p*3]=nx;nor[p*3+1]=nr*c;nor[p*3+2]=nr*s;
      uv[p*2]=k/m;uv[p*2+1]=j/n;
    }
  }
  for(let i=0,j=0;i<m;i++){
    const last=tracks[i+1]*(n+1);
    for(let b=last;b<last+n;b++){
      const a=b-n-1;
      idx[j++]=a;idx[j++]=a+1;idx[j++]=b;
      idx[j++]=a+1;idx[j++]=b+1;idx[j++]=b;
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.BufferAttribute(pos,3));g.setAttribute('normal',new T.BufferAttribute(nor,3));
  g.setAttribute('uv',new T.BufferAttribute(uv,2));g.setIndex(new T.BufferAttribute(idx,1));return g;
}
export function path3(pts,tension=.45) {
  return new T.CatmullRomCurve3(pts.map(p=>vec(...p)),false,'catmullrom',tension);
}
export function turned(a,b,r,R=r,n=12){
  const p=vec(...a),q=vec(...b),axis=q.clone().sub(p),d=axis.length();
  return new T.CylinderGeometry(R,r,Math.max(.00001,d),n,1)
    .applyQuaternion(new T.Quaternion().setFromUnitVectors(Y,axis.normalize()))
    .translate(...p.lerp(q,.5).toArray());
}
export function object(g,geo,mat,name=''){
  const m=new T.Mesh(geo,mat);m.name=name||mat.name;m.castShadow=true;m.receiveShadow=true;
  g.add(m);return m;
}
// Direct indexed batching. A fastening or a tube does not become its own draw
// call. Hinged pieces and each removable housing get separate batches.
export class Shop {
  constructor(materials,lite=false){this.m=materials;this.lite=lite;this.bins=new Map();this.templates=new Map()}
  add(root,key,geo){
    const mat=typeof key==='string'?this.m[key]:key;
    if(!mat)throw Error('Missing material '+key);
    let bin=this.bins.get(root);if(!bin)this.bins.set(root,bin=new Map());
    let b=bin.get(mat);if(!b)bin.set(mat,b={pos:[],normal:[],uv:[],ix:[]});
    const {position:p,normal:n,uv:u}=geo.attributes,o=b.pos.length/3;
    for(let i=0;i<p.count;i++){
      b.pos.push(p.getX(i),p.getY(i),p.getZ(i));
      b.normal.push(n.getX(i),n.getY(i),n.getZ(i));
      b.uv.push(u?.getX(i)||0,u?.getY(i)||0);
    }
    if(geo.index){for(const j of geo.index.array)b.ix.push(o+j)}
    else for(let i=0;i<p.count;i++)b.ix.push(o+i);
    return geo;
  }
  flush(){
    for(const [root,bin] of this.bins)for(const [mat,b] of bin){
      const geo=new T.BufferGeometry();
      geo.setAttribute('position',new T.Float32BufferAttribute(b.pos,3));
      geo.setAttribute('normal',new T.Float32BufferAttribute(b.normal,3));
      geo.setAttribute('uv',new T.Float32BufferAttribute(b.uv,2));
      // The aircraft's own paint wants to know how much light reaches each
      // point (fly/skin.js). These parts sit between wing and body, where the
      // stored values of the parts beside them average this, at any sweep.
      if(mat.customProgramCacheKey().includes('-lit')){
        const n=b.pos.length/3,a=new Uint8Array(n*4),c=new Uint8Array(n*3);
        for(let i=0;i<n;i++){a.set([38,31,31,255],i*4);c.set([38,31,31],i*3)}
        geo.setAttribute('aSh',new T.BufferAttribute(a,4,true));geo.setAttribute('aSh2',new T.BufferAttribute(c,3,true));
      }
      geo.setIndex(b.ix);geo.computeBoundingSphere();
      object(root,geo,mat);
    }
    this.bins.clear();
  }
  lathe(g,m,profile,n=80,start=0,span=TAU){
    return this.add(g,m,rings(profile,this.lite?Math.min(n,Math.max(12,Math.round(n*.65))):n,start,span));
  }
  torus(g,m,x,r,t,n=80){
    const geo=new T.TorusGeometry(r,t,this.lite?5:8,this.lite?Math.round(n*.66):n).rotateY(PI/2).translate(x,0,0);
    this.add(g,m,geo);
  }
  wire(g,m,pts,r,n=9,steps=0){
    if(pts.length===2)return this.rod(g,m,pts[0],pts[1],r,r,n);
    const path=path3(pts);
    const tube=new T.TubeGeometry(path,steps||Math.max(10,pts.length*(this.lite?3:6)),r,this.lite?Math.max(5,n-3):n,false);
    if(m==='sheath'||m==='woven'){
      const uv=tube.attributes.uv,k=path.getLength()/r;
      for(let i=0;i<uv.count;i++)uv.setX(i,k*uv.getX(i));
    }
    this.add(g,m,tube);
    return path;
  }
  box(g,m,at,dims,rot=null){
    const geo=new T.BoxGeometry(...dims);
    if(rot)geo.rotateX(rot[0]).rotateY(rot[1]).rotateZ(rot[2]);
    this.add(g,m,geo.translate(...at));
  }
  cover(g,m,at,dims,rad,rot=null){
    const n=this.lite?4:8,geo=new T.BoxGeometry(...dims,n,n,n);
    const p=geo.attributes.position,nor=geo.attributes.normal;
    const half=vec(...dims).multiplyScalar(.5).addScalar(-rad);
    const lo=half.clone().negate(),a=vec(),b=vec();
    for(let i=0;i<p.count;i++){
      a.fromBufferAttribute(p,i);
      for(let k=0;k<3;k++){
        const x=a.getComponent(k),d=dims[k]*.5;
        if(Math.abs(x)>.00001)a.setComponent(k,Math.sign(x)*(d-rad+rad*Math.max(0,(Math.abs(x)/d-2/n)/(1-2/n))));
      }
      b.copy(a).clamp(lo,half);
      a.sub(b).normalize();b.addScaledVector(a,rad);
      p.setXYZ(i,b.x,b.y,b.z);nor.setXYZ(i,a.x,a.y,a.z);
    }
    if(rot)geo.rotateX(rot[0]).rotateY(rot[1]).rotateZ(rot[2]);
    this.add(g,m,geo.translate(...at));
  }
  rod(g,m,a,b,r,R=r,n=12){this.add(g,m,turned(a,b,r,R,n))}
  bead(g,m,p,r,scale=[1,1,1]){
    this.add(g,m,new T.SphereGeometry(r,this.lite?8:14,this.lite?5:9).scale(...scale).translate(...p));
  }
  bolt(g,p,dir,r=.003,m='nickel'){
    const at=vec(...p),d=vec(...dir).normalize();
    const pos=t=>at.clone().addScaledVector(d,t*r).toArray();
    this.rod(g,'dark',pos(-.32),pos(.12),1.21*r,1.21*r,this.lite?8:12);
    this.rod(g,m,pos(.1),pos(.78),r,.93*r,6);
    if(!this.lite&&r>.0023)this.rod(g,'steel',pos(.78),pos(.82),.38*r,.37*r,8);
  }
  coupling(g,p,d,r,nut='brass'){
    const point=t=>vec(...p).addScaledVector(vec(...d).normalize(),t*r).toArray();
    this.rod(g,'steel',point(-.96),point(.3),r*1.78,r*1.78);
    this.rod(g,nut,point(.28),point(1.82),1.63*r,1.63*r,6);
    this.rod(g,'nickel',point(1.82),point(2.53),r*1.29,r*1.09);
  }
  line(g,m,pts,r,nut='brass'){
    this.wire(g,m,pts,r);
    for(const i of [0,pts.length-1])this.coupling(g,pts[i],vec(...pts[i?i-1:1]).sub(vec(...pts[i])).toArray(),r,nut);
  }
  plate(g,mat,center,width,height,normal,up=[0,0,1]){
    const z=vec(...normal).normalize(),x=vec(...up).cross(z).normalize(),y=z.clone().cross(x);
    const geo=new T.PlaneGeometry(width,height).applyMatrix4(new T.Matrix4().makeBasis(x,y,z)).translate(...center);
    this.add(g,mat,geo);
  }
}
export function plaque(title,subtitle,serial) {
  return decal(512,240,(c,w,h)=>{
    c.fillStyle='#201f1d';c.fillRect(0,0,w,h);
    c.strokeStyle=c.fillStyle='#e1d9bf';c.lineWidth=4;
    c.strokeRect(11,11,w-22,h-22);
    c.textAlign='center';c.font='bold 47px Arial';c.fillText(title,w/2,71,w-56);
    c.font='bold 34px Arial';c.fillText(subtitle,w/2,121,w-48);
    c.fillRect(26,141,w-52,3);c.font='29px Consolas, monospace';c.fillText(serial,w/2,193,w-53);
  },title);
}
