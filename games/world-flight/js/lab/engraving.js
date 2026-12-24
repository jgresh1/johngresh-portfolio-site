import * as T from 'three';
import {fetchBin} from '../fly/jet.js';

// Only the low-detail aircraft need these strokes. High-detail cockpits
// already carry the original digit, tick and placard meshes.
const cache=new Map();
export async function engraving(model,twin){
  if(model.lod!=='lo'||model.inscribed||model.livePanel)return;
  const type=twin?'ad1':'jet';
  try{
    if(!cache.has(type)){
      const path=new URL('../../assets/inspect/'+type+'-ink.bin.gz',import.meta.url);
      cache.set(type,fetchBin(path.href));
    }
    const buf=await Promise.race([cache.get(type),new Promise(resolve=>setTimeout(resolve,1450))]);
    if(!buf)return;
    if(model.inscribed||model.livePanel)return;
    const box=new Float32Array(buf,0,6);
    let offset=24;
    function take(C,n){
      const a=new C(buf,offset,n);offset+=(a.byteLength+3)&~3;return a;
    }
    const replace=[];
    for(const name of twin?['AD1InkBlack','AD1InkWhite']:['Katy_dialwhite']){
      const mesh=model.model.getObjectByName(name);
      if(!mesh)return;
      const [nv,nt]=take(Uint32Array,2);
      const q=take(Uint16Array,nv*3),p=new Float32Array(q.length);
      for(let i=0;i<p.length;i++)p[i]=box[i%3]+q[i]*(box[3+i%3]-box[i%3])/65535;
      const geo=new T.BufferGeometry();
      geo.setAttribute('position',new T.BufferAttribute(p,3));
      geo.setAttribute('normal',new T.BufferAttribute(take(Int8Array,nv*3),3,true));
      geo.setIndex(new T.BufferAttribute(take(Uint16Array,nt*3),1));
      // The dial's shade is stored at the old points; one mean value does for all of the new ones.
      const was=mesh.geometry.attributes.aSh;
      if(was){
        const mean=[0,0,0,0],a=new Uint8Array(nv*4);
        for(let i=0;i<was.array.length;i++)mean[i&3]+=was.array[i]/was.count;
        for(let i=0;i<a.length;i++)a[i]=Math.round(mean[i&3]);
        geo.setAttribute('aSh',new T.BufferAttribute(a,4,true));
      }
      geo.computeBoundingSphere();replace.push([mesh,geo]);
    }
    if(offset!==buf.byteLength)throw Error('Invalid instrument pack');
    for(const [mesh,geo] of replace){mesh.geometry.dispose();mesh.geometry=geo}
    model.inscribed=true;
  }catch(e){cache.delete(type);console.warn('Using the built-in instrument faces',e)}
}
