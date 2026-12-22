// Shared templates avoid building a Three.js object, triangulating a
// barrel and recalculating normals for every single rivet, washer and pin.
// The position and normal buffers stay private until curveBay has applied
// its bend. Only immutable indices and UVs are shared between copies.
import * as T from 'three';
import {queueBuffers} from './batch.js';

const Y=new T.Vector3(0,1,0),d=new T.Vector3(),spin=new T.Quaternion(),rot=new T.Matrix4();
const barrels=new Map();
function template(n){
  // One centre per end face. The normal is discontinuous across the lip
  // so a cap and the turned surface never share a vertex.
  const count=(n+1)*4+2,xi=n+1,uv=new Float32Array(count*2),ix=new Uint16Array(n*12);
  const u=new Float64Array(n+1),v=new Float64Array(n+1);
  for(let i=0;i<=n;i++){
    const angle=i/n*Math.PI*2;
    u[i]=Math.sin(angle);v[i]=Math.cos(angle);
    for(let k=0;k<2;k++){
      const side=i+k*xi,face=i+(k+2)*xi,center=4*xi+k;
      uv[2*side]=i/n;uv[2*side+1]=1-k;
      uv[2*face]=.5+.5*v[i];uv[2*face+1]=.5+(.5-k)*u[i];
      uv[2*center]=uv[2*center+1]=.5;
      if(i===n)continue;
      const base=12*i+k*3;
      ix[base]=side-k*xi+k;ix[base+1]=side+(1-k)*xi;ix[base+2]=side+1;
      ix[base+6]=face+k;ix[base+7]=face+1-k;ix[base+8]=center;
    }
  }
  const value={count,u,v,uv,ix};barrels.set(n,value);
  return value;
}

export function pin(b,g,m,A,B,r,R,n){
  const {u,v,uv,ix,count}=barrels.get(n)||template(n);
  const pos=new Float32Array(count*3),normal=new Float32Array(count*3);
  d.set(B[0]-A[0],B[1]-A[1],B[2]-A[2]);
  const len=Math.max(1.e-5,d.length()),slope=(r-R)/len,flat=1/Math.sqrt(1+slope*slope);
  if(d.lengthSq()<1.e-18)d.copy(Y);else d.normalize();
  const M=rot.makeRotationFromQuaternion(spin.setFromUnitVectors(Y,d)).elements;
  const pitch=(n+1)*3;
  for(let k=0;k<2;k++){
    const c=k?A:B,h=k?r:R,sign=k?-1:1,base=k*pitch;
    for(let j=0;j<3;j++){
      pos[4*pitch+3*k+j]=c[j];normal[4*pitch+3*k+j]=M[4+j]*sign;
    }
    for(let i=0;i<=n;i++){
      const p=base+3*i,q=p+2*pitch;
      for(let j=0;j<3;j++){
        const radial=M[j]*u[i]+M[j+8]*v[i];
        pos[q+j]=pos[p+j]=c[j]+radial*h;
        normal[p+j]=(radial+M[j+4]*slope)*flat;
        normal[q+j]=M[j+4]*sign;
      }
    }
  }
  queueBuffers(b,g,m,{pos,normal,uv,ix});
}
