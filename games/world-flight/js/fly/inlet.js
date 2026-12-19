// Same section as the superelliptic cutter used for the two Payen inlets.
// Positive Y is starboard. The lab loft and intake lining share this datum.
import * as T from 'three';
const tau=Math.PI*2;
const ease=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x)};
const power=x=>Math.sign(x)*Math.pow(Math.abs(x),.8);
export function rampAt(x,s,v,e=0){
  const t=x-.978,d=ease((x-1.47)/.4),a=.09-.014*d,b=.095-.019*d;
  const c=.283+t*(.1103-.0303*t)+(.75+.33*ease((x-1.47)/.3))*a;
  const ph=(v-1/3)*tau;
  return [x,s*(c+(a+e)*power(Math.cos(ph))),1.135+(b+e)*power(Math.sin(ph))];
}

// Extend existing material batches so the lip, the beaded returns and the
// pressed sheet shed light together. No additional render calls or maps.
export function finishIntakes(name,geo,lite){
  const red=name==='Katy_red',lip=name==='KatyBareRamp';
  if(!red&&!lip&&name!=='Katy_alu')return;
  const V=(...p)=>new T.Vector3(...p);
  const newParts=[];
  const detail=lite?12:20;
  for(const s of [-1,1]){
    if(lip){
      const rows=lite?18:36,arcs=lite?48:96;
      const p=[],ix=[];
      for(let i=0;i<=rows;i++){
        const t=i/rows,x=1.473+t*.528;
        const e=-.0029+.0017*ease((x-1.48)/.091);
        for(let j=0;j<arcs;j++){
          const v=j/arcs;
          p.push(...rampAt(x,s,v,e));
          if(i===rows)continue;
          const a=i*arcs+j,b=i*arcs+(j+1)%arcs;
          if(s>0)ix.push(a,a+arcs,b,b,a+arcs,b+arcs);
          else ix.push(a,b,a+arcs,b,b+arcs,a+arcs);
        }
      }
      const g=new T.BufferGeometry();
      g.setAttribute('position',new T.Float32BufferAttribute(p,3));
      g.setIndex(ix);g.computeVertexNormals();newParts.push(g);
      continue;
    }
    for(const upper of [true,false]){
      const y=upper?.32974:.31241,z=upper?1.20104:1.12203;
      if(red){
        // The lower bead curves down to meet the lower rolled edge.
        // Its outer return is tucked inside the existing painted lip.
        const ball=new T.SphereGeometry(.02117,detail,detail);
        newParts.push(ball.scale(1.08,1,1).translate(1.4682,s*y,z));
        // Swaged fillet lying against the ramp instead of folding a
        // full-diameter tube round a bend tighter than its own radius.
        const foot=new T.SphereGeometry(1,detail,detail);
        if(upper)foot.scale(.0185,.0166,.0205).rotateY(-.38).translate(1.469,s*.316,1.207);
        else foot.scale(.0197,.0192,.0395).rotateY(-.08).translate(1.472,s*.308,1.094);
        newParts.push(foot);
      }else if(!lite){
        const screw=new T.SphereGeometry(.00277,10,6).scale(1,.32,1);
        newParts.push(screw.translate(1.467,s*(y+.021),z));
      }
    }
  }
  if(!newParts.length)return;
  const {position,normal}=geo.attributes;
  const count=position.count+newParts.reduce((n,g)=>n+g.attributes.position.count,0);
  const p=new Float32Array(count*3),n=new Int8Array(count*3);
  p.set(position.array);n.set(normal.array);
  const size=geo.index.count+newParts.reduce((n,g)=>n+g.index.count,0);
  const indices=count>65535?new Uint32Array(size):new Uint16Array(size);
  indices.set(geo.index.array);
  let offset=position.count,index=geo.index.count;
  for(const g of newParts){
    const att=g.attributes;
    p.set(att.position.array,offset*3);
    for(let j=0;j<att.normal.array.length;j++)n[offset*3+j]=Math.round(127*att.normal.array[j]);
    for(const i of g.index.array)indices[index++]=i+offset;
    offset+=att.position.count;
  }
  geo.setAttribute('position',new T.BufferAttribute(p,3));
  geo.setAttribute('normal',new T.BufferAttribute(n,3,true));
  geo.setIndex(new T.BufferAttribute(indices,1));
}
