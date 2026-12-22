import {T,cos,sin} from './shape.js';
import {letter,sheet,bone,blockPrint} from './graphics.js';

// Four independent kinds of counter share one film strip. The faces are
// cylindrical with darkened lips. Only the UVs change as they scroll,
// including the carry from the units wheel to the tens wheel at rollover.
export function counters(b){
  const paint=sheet(b,'Number wheels',1,12,123);
  for(let j=0;j<12;j++)paint.tile(j,c=>{
    c.fillStyle='#26241f';c.fillRect(-214,-214,428,428);
    c.fillStyle='#131311';c.fillRect(-214,-212,19,426);c.fillRect(194,-212,20,426);
    const ch=String((j+9)%10);
    letter(c,ch,0,9,389,bone,264,700,'monospace');
  });
  const captions=sheet(b,'Air data labels',2,2,172,'letters');
  const sets=[];
  let current;
  function begin(g){current={g,items:[]};sets.push(current)}
  function aperture(g,[x,y,z],size,digits,get,roll=true){
    const step=.699*size,w=step*digits;
    b.cover(g,'plateLip',[x-.00042,y,z],[.00375,w+.0038,size+.0036],.00087);
    b.box(g,'joint',[x+.00152,y,z],[.0005,w+.00194,size+.00168]);
    current.items.push({x:x+.00204,y,z,size,digits,get,step,roll});
  }
  function end(){
    const {g,items}=current;
    if(!items.length)return;
    const n=b.lite?4:10,positions=[],col=[],uv=[],tri=[];
    const mesh=new T.BufferGeometry();
    for(const item of items){
      const {x,y,z,size,digits,step}=item;
      item.i=uv.length/2;item.last=-1;
      for(let j=0;j<digits;j++){
        const u=y+step*(j-(digits-1)*.5);
        for(let i=0;i<=n;i++){
          const t=i/n*2-1,a=t*.461,v=uv.length/2;
          const light=1-.227*t*t-.491*t**6;
          for(const sign of [-1,1]){
            positions.push(x+(cos(a)-.785)*size*1.122,u+sign*step*.486,z+sin(a)*size*1.122);
            col.push(light,light,light);uv.push(sign===1?.994:.006,0);
          }
          if(i)tri.push(v-2,v-1,v,v,v-1,v+1);
        }
      }
    }
    mesh.setIndex(tri);
    mesh.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    mesh.setAttribute('color',new T.Float32BufferAttribute(col,3));
    const strip=new T.Float32BufferAttribute(uv,2);strip.setUsage(T.DynamicDrawUsage);mesh.setAttribute('uv',strip);
    mesh.computeVertexNormals();
    paint.mat.vertexColors=true;
    const face=new T.Mesh(mesh,paint.mat);face.name='Rolling figures';g.add(face);
    current.update=p=>{
      let dirty=false;
      for(const item of items){
        const {digits,get,roll}=item,m=Math.min(Math.max(get(p),0),10**digits-1);
        const raw=roll?Math.round(m*32)/32:Math.round(m);
        if(raw===item.last)continue;
        item.last=raw;dirty=true;
        const value=Math.floor(raw),carry=Math.max(0,(raw-value)*4-3);
        for(let j=0;j<digits;j++){
          const power=10**(digits-1-j),here=Math.floor(value/power)%10;
          const shift=value%power===power-1?carry:0;
          const center=1-(here+1.5+shift)/12;
          for(let i=0;i<=n;i++){
            const v=item.i+2*(j*(n+1)+i),h=(i/n-.5)*.924/12;
            strip.setY(v,center+h);strip.setY(v+1,center+h);
          }
        }
      }
      if(dirty)strip.needsUpdate=true;
    };
  }
  function computer(g,y,z,r,airspeed){
    b.cover(g,'surround',[.0051,y,z],[.009,1.91*r,1.91*r],.0028);
    b.cover(g,'fastCap',[.0091,y,z],[.007,1.052*r,1.704*r],.0035);
    b.cover(g,'blackPaint',[.0116,y,z],[.005,.987*r,1.65*r],.0023);
    for(const [key,offset,digits,read]of [
      ['EAS-KNOTS',.603,3,airspeed],['ALTITUDE-FT',.082,5,p=>p.air.alt*3.28084],['MACH',-.446,3,p=>p.air.mach*100]
    ]){
      const legend=captions.tile(key,c=>blockPrint(c,key,0,0,293,392,bone));
      const level=z+offset*r;
      captions.place(g,legend,[.0168,y,level-.202*r],key==='MACH'?r*.475:r*.904,r*.15);
      aperture(g,[.01412,y,level],r*.203,digits,read);
    }
    b.rod(g,'cream',[.017,y-.071*r,z-.525*r],[.0185,y-.071*r,z-.525*r],r*.013,r*.013,9);
    b.box(g,'dialWindows',[.0191,y,z],[.00037,.926*r,1.541*r]);
    for(const s of [-1,1]){
      b.rod(g,'steel',[.009,y+.723*r*s,z-.733*r],[.011,y+.723*r*s,z-.733*r],r*.058,r*.05,11);
    }
  }
  function update(p,k){
    paint.mat.emissiveIntensity=.183+.49*k;captions.mat.emissiveIntensity=.197+.44*k;
    for(const {g,update} of sets)if(g.visible)update?.(p);
  }
  return {begin,aperture,computer,end,update};
}
