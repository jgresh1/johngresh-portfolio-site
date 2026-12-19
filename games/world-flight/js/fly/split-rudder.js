import * as T from 'three';

// Split the exported Payen skin where it meets the aircraft centre plane.
// Both sides retain the original vertex normals, paint and registration.
// Triangles over the seam are clipped exactly so the two edges still meet.
function bisect(mesh,outline){
  const src=mesh.geometry,idx=src.index.array,q=src.attributes.position;
  const lists=[[],[]],mixes=[],edges=new Map();
  function midway(a,b){
    const key=Math.min(a,b)*q.count+Math.max(a,b);
    if(edges.has(key))return edges.get(key);
    const t=q.getY(a)/(q.getY(a)-q.getY(b)),i=q.count+mixes.length;
    mixes.push({a,b,t});edges.set(key,i);
    if(outline){
      const x=T.MathUtils.lerp(q.getX(a),q.getX(b),t);
      const z=T.MathUtils.lerp(q.getZ(a),q.getZ(b),t);
      outline.set(Math.round(x*1e6)+'/'+Math.round(z*1e6),new T.Vector2(x,z));
    }
    return i;
  }
  for(let j=0;j<idx.length;j+=3){
    const a=idx[j],b=idx[j+1],c=idx[j+2];
    const side=+(q.getY(a)>0);
    if(+(q.getY(b)>0)===side&&+(q.getY(c)>0)===side){
      lists[side].push(a,b,c);continue;
    }
    const tri=[a,b,c];
    for(const k of [0,1]){
      const output=[];
      for(let l=0;l<3;l++){
        const i=tri[l],h=tri[(l+1)%3],keep=+(q.getY(i)>0)===k;
        if(keep)output.push(i);
        if(keep!==(+(q.getY(h)>0)===k))output.push(midway(i,h));
      }
      for(let p=1;p+1<output.length;p++)lists[k].push(output[0],output[p],output[p+1]);
    }
  }
  const attributes={};
  for(const [k,attr] of Object.entries(src.attributes)){
    if(!mixes.length){attributes[k]=attr;continue}
    const ar=new attr.array.constructor((q.count+mixes.length)*attr.itemSize);
    ar.set(attr.array);
    const dest=new T.BufferAttribute(ar,attr.itemSize,attr.normalized);
    mixes.forEach(({a,b,t},j)=>{
      for(let h=0;h<attr.itemSize;h++){
        const v=T.MathUtils.lerp(attr.getComponent(a,h),attr.getComponent(b,h),t);
        dest.setComponent(q.count+j,h,v);
      }
    });
    attributes[k]=dest;
  }
  return lists.map(list=>{
    if(!list.length)return null;
    const geo=new T.BufferGeometry();
    for(const [k,value] of Object.entries(attributes))geo.setAttribute(k,value);
    geo.setIndex(list);geo.computeBoundingBox();geo.computeBoundingSphere();
    const m=mesh.clone(false);m.geometry=geo;return m;
  });
}

function innerPlate(points){
  const contour=[...points.values()];
  if(contour.length<3)return;
  const polar=v=>Math.atan2(v.y-2.002,v.x-4.706);
  contour.sort((a,b)=>polar(a)-polar(b));
  const geo=new T.ShapeGeometry(new T.Shape(contour));
  const q=geo.attributes.position,uv=geo.attributes.uv;
  for(let i=0;i<q.count;i++){
    uv.setXY(i,(q.getX(i)-4.26)*1.065,(q.getY(i)-1.5));
  }
  geo.rotateX(Math.PI/2);
  return geo;
}
function ribsTexture(){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=512;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='#988572';ctx.fillRect(0,0,512,512);
  for(let y=0;y<512;y++){
    ctx.fillStyle='rgba(43,29,16,'+(.028*(1+Math.sin(y*2.91)+Math.sin(.7*y)))+')';ctx.fillRect(0,y,512,1);
  }
  for(let j=0;j<8;j++){
    const y=23+67*j;
    ctx.fillStyle='#786554';ctx.fillRect(0,y-4,512,9);
    ctx.fillStyle='#ad9a7e';ctx.fillRect(0,y-2,512,5);
    for(let x=12;x<512;x+=21){
      ctx.fillStyle='#50473d';ctx.beginPath();ctx.arc(x,y,1.35,0,Math.PI*2);ctx.fill();
    }
  }
  const t=new T.CanvasTexture(canvas);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;return t;
}
export function splitRudder(model){
  const {parts,links}=model,rudder=parts.rudder;
  if(!rudder)return null;
  const leaves=['L','R'].map(side=>{
    const pivot=new T.Group();pivot.name='Rudder '+side;pivot.position.copy(rudder.pivot.position);
    model.model.add(pivot);
    parts['rudder_'+side]={...rudder,pivot};
    return pivot;
  });
  const seam=new Map();
  for(const o of rudder.pivot.children.slice()){
    if(!o.isMesh)continue;
    const halves=bisect(o,o.name.startsWith('KatyRudder:')?seam:null);
    halves.forEach((mesh,i)=>{if(mesh)leaves[i].add(mesh)});
    o.removeFromParent();
  }
  for(const link of links)if(link.to==='rudder')link.to+=link.end.y<0?'_L':'_R';
  const geo=innerPlate(seam),covers=[];
  if(geo){
    const inside=new T.MeshStandardMaterial({map:ribsTexture(),roughness:.6,metalness:.14,side:T.DoubleSide});
    inside.name='Rudder inner faces';model.materials.push(inside);
    for(const pivot of leaves){
      const panel=new T.Mesh(geo,inside);panel.position.copy(pivot.position).negate();
      panel.visible=false;panel.receiveShadow=true;panel.name='Inner face';pivot.add(panel);covers.push(panel);
    }
  }
  return {leaves,covers,pose(yaw,brake){
    for(let j=0;j<2;j++){
      // Opposite opening adds drag. Common deflection still commands yaw.
      const angle=yaw*(1-.28*brake)+brake*(j?24:-24);
      leaves[j].quaternion.setFromAxisAngle(rudder.axis,T.MathUtils.degToRad(angle));
      if(covers[j])covers[j].visible=brake>.001;
    }
  }};
}
