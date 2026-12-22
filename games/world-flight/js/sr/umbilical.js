// Flexible pressure-suit hoses. Rest positions are in seat coordinates.
// Head rotation is blended out along the hose, keeping the seat end fixed.
import {T,vec,step,TAU,cos} from './shape.js';

export function breathingHose(b,parent,head,s){
  const n=b.flight?13:b.lite?58:96,k=b.flight?7:b.lite?8:12;
  const a=vec(-.129,s*.118,-.127).add(head.position);
  const arc=new T.CatmullRomCurve3([a,a.clone().add(vec(-.038,s*.018,-.022)),
    vec(-.435,.149*s,.806),vec(-.491,.117*s,.741),vec(-.479,.093*s,.718),vec(-.452,.09*s,.716)]);
  const geo=new T.TubeGeometry(arc,n,.018,k,false);
  const {position:pos,normal}=geo.attributes;
  const w=[],d=vec(),norm=vec();
  if(!b.flight){
    for(let i=0;i<=n;i++){
      const t=i/n,r=.00163*cos(TAU*(n/4)*t);
      for(let j=0;j<=k;j++){
        const ix=i*(k+1)+j;
        d.fromBufferAttribute(pos,ix).addScaledVector(norm.fromBufferAttribute(normal,ix),r);
        pos.setXYZ(ix,d.x,d.y,d.z);
      }
    }
    geo.computeVertexNormals();
  }
  const hose=new T.Mesh(geo,b.m.rubber);
  hose.name='Breathing hose';hose.castShadow=hose.receiveShadow=true;
  parent.add(hose);
  geo.computeBoundingSphere();geo.boundingSphere.radius+=.09;
  const rest=pos.array.slice(),restNormals=normal.array.slice();
  const v=vec(),p=vec(),h=vec(),m=new T.Matrix4();
  for(let i=0;i<=n;i++)w.push(1-step(.062,.833,i/n));
  for(const buf of [pos,normal])buf.setUsage(T.DynamicDrawUsage);
  return ()=>{
    m.makeRotationFromQuaternion(head.quaternion);
    for(let i=0;w[i]>0;i++)for(let j=0;j<=k;j++){
      const ix=i*(k+1)+j;
      p.fromArray(rest,3*ix).sub(head.position);
      v.copy(p).applyMatrix4(m);
      p.lerp(v,w[i]).add(head.position);
      pos.setXYZ(ix,p.x,p.y,p.z);
      h.fromArray(restNormals,3*ix);
      v.copy(h).applyMatrix4(m);
      h.lerp(v,w[i]).normalize();
      normal.setXYZ(ix,h.x,h.y,h.z);
    }
    pos.needsUpdate=normal.needsUpdate=true;
  };
}
