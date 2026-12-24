import {T,group,PI,TAU,cos,sin,clamp,mix,vec,sides,circular} from './shape.js';
import {object} from '../lab/metal.js';

export const bone='#edeadd',straw='#d9ccb4',amber='#fcba44',coral='#f75235',dark='#18181b';
export function letter(c,str,x,y,size,color=bone,maxWidth=4096,weight=600,font='Arial'){
  c.font=weight+' '+size+'px '+font;
  c.textAlign='center';c.textBaseline='middle';c.fillStyle=color;
  c.fillText(String(str),x,y,maxWidth);
}
export function path(c,coords,tint,width=2,fill=false){
  c.beginPath();
  for(const [i,[x,y]] of coords.entries()){
    if(!i)c.moveTo(x,y);else c.lineTo(x,y);
  }
  if(fill){c.fillStyle=tint;c.fill()}else{c.lineWidth=width;c.strokeStyle=tint;c.stroke()}
}
export function ring(c,x,y,r,color,w=0,a=0,end=TAU){
  c.beginPath();c.arc(x,y,r,a,end);
  if(!w){c.fillStyle=color;c.fill()}else{c.lineWidth=w;c.strokeStyle=color;c.stroke()}
}
export function sphere(c,r,color='#131416'){
  ring(c,0,0,r,color);
  const shadow=c.createRadialGradient(-4,13,r*.322,0,0,r);
  shadow.addColorStop(0,'#ffffff0c');shadow.addColorStop(.68,'#00000000');shadow.addColorStop(1,'#010103ef');
  ring(c,0,0,r,shadow);
}
export function blockPrint(c,lines,x,y,size,width=168,color=bone){
  if(typeof lines==='string')lines=lines.split('|');
  for(const [j,word]of lines.entries())letter(c,word,x,y+size*1.09*(j-(lines.length-1)*.5),size,color,width);
}
export function azimuth(c,a,r,s,color,w){
  path(c,[[sin(a)*r,-cos(a)*r],[sin(a)*s,-cos(a)*s]],color,w);
}
// Paint each family at the same scale. Coordinates are in the 426-unit
// plate frame, with 194 units inside the seal. The scale and pointer
// both use the same f -> angle mapping (including offset-zero dials).
export function dialFace(c,{text,units,range,digits=0,major=10,minor=5,arc=1.614,base=-.807,red,yellow,index,track,ratio=1,wrap=false},key,lit=false){
  const ivory='#f6f2e6',oat='#dbd9cc';
  const alt=key==='alt',speed=key==='speed',clock=key==='clock',incidence=key==='alpha';
  const r=clock||alt?177:182;
  const small=['clock','egt','flow','rpm','oil','hyd','surf','cabin','fuel','heat','skin'].includes(key);
  // (flat black paint gives back some light: against it the pointers' shadows and the shade of the rim can be seen)
  sphere(c,205,lit?'#302f2e':['climb','heat','cg'].includes(key)?'#262629':alt||speed?'#222226':'#17181b');
  const a=t=>PI*(base+arc*t);
  const f=t=>mix(range[0],range[1],t)/ratio;
  if(incidence)c.translate(63,30);
  for(const [section,color]of [[red,coral],[yellow,amber],[track,'#86bc87']]){
    if(section)ring(c,0,0,r-5,color,10,a(section[0])-PI*.5,a(section[1])-PI*.5);
  }
  for(let i=0;i<=major*minor-(wrap?1:0);i++){
    const t=i/(major*minor),v=a(t),big=i%minor===0;
    const y=big?(small?150:148):minor%2===0&&i%minor===minor/2?155:small?166:164;
    azimuth(c,v,r,y,big?ivory:oat,big?5.93:small?3.73:3);
    if(!big)continue;
    const i0=i/minor,label=index?index[i0]:+f(t).toFixed(digits);
    if(label===undefined||label==='')continue;
    if(speed){
      c.save();c.rotate(v);letter(c,label,0,-126,34,ivory,52);c.restore();
    }else{
      const size=alt?39:clock?35:key==='climb'?34:incidence?28:small?30:31;
      letter(c,label,123*sin(v),-123*cos(v),size,ivory,major>9?55:65,600);
    }
  }
  if(incidence){
    blockPrint(c,'ANGLE|OF|ATTACK',8,-61,21,93,ivory);
    c.translate(-63,-30);
    return;
  }
  if(alt){
    letter(c,'ALT',43,-46,24,ivory,55);
    letter(c,'100 FT',57,1,15,oat,48);
    c.save();c.beginPath();c.arc(0,10,83,2.43,3.87);c.lineTo(-42,10);c.clip();
    for(let j=0;j<7;j++)path(c,[[-104,55-19*j],[-22,136-19*j]],ivory,9);
    c.restore();
    ring(c,0,0,91,'#7c7770',1.3,-.16,.148);
    return;
  }
  if(speed){
    c.save();c.rotate(-.46);letter(c,'MACH',-39,-59,18,ivory,62);c.restore();
    c.save();c.rotate(.46);letter(c,'NO.',35,-59,18,ivory,46);c.restore();
    for(const s of sides)ring(c,0,0,96,'#b8b7ac',2.4,-PI*.5+.53*s-.32,-PI*.5+.53*s+.32);
    blockPrint(c,'IAS|x 100',0,124,17,74,ivory);
    for(const t of [.214,.69,.96])azimuth(c,a(t),190,170,t===.96?coral:oat,7);
    return;
  }
  if(clock){
    for(let k=0;k<60;k++)azimuth(c,k*TAU/60,184,188,oat,k%5?2:6);
    return;
  }
  if(key==='climb'){
    blockPrint(c,'IVSI',0,-54,28,130);
    blockPrint(c,'VERTICAL|SPEED',0,51,21,130);
    letter(c,'UP',-93,-24,15);letter(c,'DN',-93,24,15);
    return;
  }
  if(key==='flow'){
    blockPrint(c,'FUEL|FLOW',0,-41,19,74,ivory);
    blockPrint(c,'1000 LB/HR',0,45,14,113,ivory);
    return;
  }
  if(key==='heat'){blockPrint(c,'COMP|INLET',0,-49,21,104);letter(c,'°C',0,49,22);return}
  const above=key==='fuel',wide=key==='surf'||key==='hyd';
  blockPrint(c,text,0,above?-62:wide?45:-49,small?27:24,158,ivory);
  if(units)blockPrint(c,units,0,above?-37:wide?72:51,20,154,oat);
  if(key==='rpm')for(let j=0;j<3;j++)azimuth(c,a(.937+j*.008),185,153,coral,3.3);
  if(key==='oil'||key==='hyd'||key==='surf')for(const v of [.27,.78])azimuth(c,a(v),188,165,'#d89969',5.8);
  if(key==='ramp')for(const s of sides)letter(c,s>0?'UP':'DN',s*31,111,16);
}
// The face lies a centimetre down a dark tube: its edge is in the shade of the rim, most of all under the top of it.
export function rimShade(c){
  const all=c.createRadialGradient(0,14,150,0,4,212);
  all.addColorStop(0,'#00000000');all.addColorStop(.55,'#00000030');all.addColorStop(1,'#000000a8');
  ring(c,0,0,212,all);
}
// All independent plates and dials share sheets. A sheet is static until
// a live glass surface in it actually needs a new reading.
export function sheet(b,name,cols,rows,res,kind='paper'){
  // In flight the panel is read from a pilot's distance: a dial is up to 300 points wide on a large screen.
  const w=b.desk?(res===160?160:res<300?Math.round(res*1.35):Math.min(res,name==='Cockpit enamel wear'?256:res>600?640:336)):b.flight?Math.min(res,160):b.lite?Math.ceil(res*.625):res;
  const canvas=document.createElement('canvas');
  canvas.width=w*cols;canvas.height=rows*w;
  const c=canvas.getContext('2d');
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=b.lite?2:8;
  const mat=new T.MeshStandardMaterial({map,color:0xf1f0ee,metalness:.133,roughness:.496,side:T.DoubleSide,emissiveMap:map,emissive:0xffdfba,emissiveIntensity:.03});
  mat.name=name;
  if(kind==='letters'&&b.desk)softLetters(mat);
  else if(kind==='letters'){mat.alphaTest=.379;mat.polygonOffset=true;mat.polygonOffsetFactor=-1.3;mat.polygonOffsetUnits=-2}
  const index=new Map();
  function tile(key,paint,again=false){
    const k=index.get(key)??index.size;
    if(k>=cols*rows)throw new Error('Sheet full '+name);
    if(again||!index.has(key)){
      index.set(key,k);c.save();
      c.translate(((k%cols)+.5)*w,(Math.floor(k/cols)+.5)*w);c.scale(w/426,w/426);
      c.clearRect(-213,-213,426,426);c.beginPath();c.rect(-212,-212,424,424);c.clip();paint(c);c.restore();
      map.needsUpdate=true;
    }
    return k;
  }
  function place(g,k,at,width,height,plane=0,n=0,rotation=0){
    const geom=n?new T.CircleGeometry(width*.5,n):new T.PlaneGeometry(width,height);
    const uv=geom.attributes.uv;
    for(let j=0;j<uv.count;j++){
      uv.setXY(j,(k%cols+.004+.992*uv.getX(j))/cols,(rows-Math.floor(k/cols)-.996+.992*uv.getY(j))/rows);
    }
    const z=plane===0?vec(1,0,0):plane===1?vec(0,0,1):vec(...plane[0]);
    const y=plane===0?vec(0,0,1):plane===1?vec(-1,0,0):vec(...plane[1]);
    const x=y.clone().cross(z).normalize();y.copy(z).cross(x).normalize();
    if(rotation)geom.rotateZ(rotation);
    geom.applyMatrix4(new T.Matrix4().makeBasis(x,y,z)).translate(...at);
    b.add(g,mat,geom);
  }
  return {canvas,c,map,mat,index,tile,place};
}
// Paint with soft edges, laid over the plate. The clear parts of a canvas are black, and a filtered edge has some of
// that in it: divided by how much of it is paint, the colour is the paint's again.
function softLetters(mat){
  mat.transparent=true;mat.depthWrite=false;mat.alphaTest=.02;
  mat.polygonOffset=true;mat.polygonOffsetFactor=-1.3;mat.polygonOffsetUnits=-2;mat.forceSinglePass=true;
  mat.customProgramCacheKey=()=>'sr-soft-letters';
  mat.onBeforeCompile=sh=>{
    sh.fragmentShader=sh.fragmentShader.replace('#include <map_fragment>','#include <map_fragment>\n      diffuseColor.rgb/=max(diffuseColor.a,.04);')
      .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\n      totalEmissiveRadiance/=max(diffuseColor.a,.04);');
  };
}
// The pointers' shadows on the faces below them, with a soft edge. The light comes over the pilot's head, from higher
// than the eye: otherwise the pointer would hide its own shadow.
function pointerShade(g,rows){
  const pos=[],rgba=[],index=[],spans=[];
  for(const {at,r,a,kind,depth}of rows){
    const start=pos.length/3,pts=[],high=Math.min(.0062,-depth),soft=.0011+.10*high,dy=-.42*high,dz=-1.3*high;
    const row=(z,w,k)=>{
      for(const [y,o]of [[-w-soft/r,0],[-Math.max(0,w-soft/r*.6),k],[Math.max(0,w-soft/r*.6),k],[w+soft/r,0]]){
        pos.push(at[0]+depth,0,0);rgba.push(.004,.004,.005,o);pts.push([y,z,dy,dz]);
      }
    };
    const strip=(z,w,top,t)=>{
      const i=pos.length/3;row(z,w,.72);row(top,t,.72);
      for(let j=i;j<i+3;j++)index.push(j,j+1,j+4,j+1,j+5,j+4);
    };
    const shape={flag:[[.12,.014,.743,.014],[.703,.069,.881,.001]],seconds:[[-.212,.015,.835,.008]],stub:[[.04,.099,.609,.087],[.609,.087,.857,.003]],
      alt:[[-.24,.034,.743,.034],[.743,.034,.885,.008]],saber:[[.208,.051,.68,.031],[.68,.031,.862,.006]],broad:[[.02,.089,.319,.059],[.319,.059,.863,.008]],
      alpha:[[.023,.096,.372,.059],[.372,.059,.793,.001]]}[kind]||[[.012,.045,.647,.034],[.647,.034,.847,.005]];
    for(const s of shape)strip(...s);
    spans.push({start,pts,r,a,at,last:null});
  }
  const geo=new T.BufferGeometry(),coords=new T.Float32BufferAttribute(pos,3);
  coords.setUsage(T.DynamicDrawUsage);geo.setIndex(index);geo.setAttribute('position',coords);geo.setAttribute('color',new T.Float32BufferAttribute(rgba,4));
  const mat=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1,forceSinglePass:true});
  mat.name='Pointer shadows';
  const mesh=object(g,geo,mat);mesh.frustumCulled=false;mesh.castShadow=mesh.receiveShadow=false;
  // under the glass, which is drawn with the other clear things
  mesh.renderOrder=-1;
  return {coords,spans};
}
export function needles(g,rows,b){
  const geo=new T.BufferGeometry(),pos=[],rgb=[],index=[];
  const shade=new T.Color(),spans=[];
  // The pointers are built in one draw. A bevel runs down the spine,
  // with a dark return on the underside and a short balance weight.
  for(const {at,r,a,tint=bone,kind,depth}of rows){
    const start=pos.length/3,pts=[],h=Math.min(.00037,.012*r);
    const point=(y,z,offset,color,m=1,dy=0,dz=0)=>{
      const i=pos.length/3;
      shade.set(color).multiplyScalar(m);
      pos.push(at[0]+offset,r*y+at[1]+dy,r*z+at[2]+dz);
      rgb.push(shade.r,shade.g,shade.b);
      pts.push([y,z,dy,dz]);
      return i;
    };
    const strip=(z,a,top,t)=>{
      const i=point(-a,z,-h*.764,'#19191b'),w=kind==='seconds'?.27:.758;
      point(-a,z,0,tint,.69);point(0,z,w*h,tint);point(a,z,0,tint,.84);point(a,z,-h*.764,'#151516');
      point(-t,top,-h*.764,'#19191b');point(-t,top,0,tint,.69);point(0,top,w*h,tint);point(t,top,0,tint,.84);point(t,top,-h*.764,'#151516');
      for(let j=i;j<i+4;j++)index.push(j,j+1,j+5,j+1,j+5,j+6);
      index.push(i,i+4,i+5,i+4,i+9,i+5);
      if(b.desk)return;
      const k=point(-a,z,depth,'#100f12',1,-h*.352,-h*1.846);
      point(a,z,depth,'#100f12',1,-h*.352,-h*1.846);
      point(t,top,depth,'#100f12',1,-h*.352,-h*1.846);
      point(-t,top,depth,'#100f12',1,-h*.352,-h*1.846);
      index.push(k,k+1,k+2,k,k+2,k+3);
    };
    if(kind==='flag'){strip(.12,.014,.743,.014);strip(.703,.069,.881,.001)}
    else if(kind==='seconds')strip(-.212,.015,.835,.008);
    else if(kind==='stub'){strip(.04,.099,.609,.087);strip(.609,.087,.857,.003)}
    else if(kind==='alt'){strip(-.24,.034,.743,.034);strip(.743,.034,.885,.008)}
    else if(kind==='saber'){strip(.208,.051,.68,.031);strip(.68,.031,.862,.006)}
    else if(kind==='broad'){strip(.02,.089,.319,.059);strip(.319,.059,.863,.008)}
    else if(kind==='alpha'){strip(.023,.096,.372,.059);strip(.372,.059,.793,.001)}
    else{strip(.012,.045,.647,.034);strip(.647,.034,.847,.005)}
    const mount=kind==='saber'?.235:.064;
    const i=point(-.054,-.241,h*1.04,'#262529');
    point(.054,-.241,h*1.04,'#18181a');point(.069,mount,h*1.04,'#1b1c1e');point(-.069,mount,h*1.04,'#2c2b2c');
    index.push(i,i+1,i+2,i,i+2,i+3);
    spans.push({start,pts,r,a,at,last:null});
  }
  const coords=new T.Float32BufferAttribute(pos,3);
  coords.setUsage(T.DynamicDrawUsage);
  geo.setIndex(index);geo.setAttribute('position',coords);geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3));geo.computeBoundingSphere();
  const mat=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,toneMapped:false});
  mat.name='Instrument pointers';
  const mesh=object(g,geo,mat);mesh.frustumCulled=false;mesh.castShadow=false;
  const below=b.desk?pointerShade(g,rows):null;
  return (p,k)=>{
    if(below)turn(below.coords,below.spans,p);
    turn(coords,spans,p);
    mat.color.setScalar(k);
  };
}
function turn(coords,spans,p){
  let dirty=false;
  for(const row of spans){
    const theta=row.a(p);
    if(row.last!==null&&Math.abs(theta-row.last)<.0008)continue;
    dirty=true;row.last=theta;
    const u=cos(theta)*row.r,v=sin(theta)*row.r;
    for(const [i,[dy,dz,w,h]]of row.pts.entries()){
      coords.setY(row.start+i,row.at[1]+dy*u+dz*v+w);
      coords.setZ(row.start+i,row.at[2]-dy*v+dz*u+h);
    }
  }
  if(dirty)coords.needsUpdate=true;
}
