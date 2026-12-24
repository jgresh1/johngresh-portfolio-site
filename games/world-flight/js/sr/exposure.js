// Coverage of the outer shell, starter, clips and accessory lines.
// Both engines share one set of buffers.
// A changed mesh or an offline asset failure leaves the analytic pass intact.
export function caseObjects(engine){
  const result=[];
  for(const g of [...engine.shrouds,...engine.cases,engine.oil.body,engine.pad,engine.coupling]){
    for(const child of g.children){
      if(!child.isMesh||child.isInstancedMesh||child.geometry.attributes.finishTone?.itemSize!==4)continue;
      result.push(child);
    }
  }
  return result;
}

export const caseMeshes=engine=>caseObjects(engine).map(o=>o.geometry);
export function caseTag(meshes){
  // Sample each buffer, including seams at both ends. Round to microns to
  // ignore platform-dependent sin/cos differences at the last place.
  let key=7325;
  const put=x=>key=(Math.imul(key,151)+x)>>>0;
  for(const geo of meshes){
    const p=geo.attributes.position.array;
    put(p.length);
    for(let i=0;i<p.length;i+=127)put(Math.round(p[i]*1e4));
    put(geo.index.count);
  }
  return key;
}

export function setOcclusion(meshes,bytes){
  const n=meshes.reduce((t,g)=>t+g.attributes.position.count,0);
  if(bytes.length!==n+4||new DataView(bytes.buffer,bytes.byteOffset).getUint32(0,true)!==caseTag(meshes))return false;
  let src=4;
  for(const geo of meshes){
    const attr=geo.attributes.finishTone,color=attr.array;
    for(let i=3;i<color.length;i+=4)color[i]=bytes[src++];
    attr.needsUpdate=true;
  }
  return true;
}

// Wheel geometry is instanced between stations. Bake and upload its
// ambient visibility once. Each unique leaf and brace keeps its own data.
export function bayObjects(gear){
  const groups=[],seen=new Set();
  for(const {station} of gear.sets){
    const objects=[];
    station.traverse(o=>{
      if(!o.isMesh||o.geometry.attributes.finishTone?.itemSize!==4||seen.has(o.geometry))return;
      objects.push(o);seen.add(o.geometry);
    });
    groups.push(objects);
  }
  return groups;
}
// Leave toggles, hands, gimbals and both removable harnesses out of the
// fixed shadow. Work per station so the pressure shell cannot block every
// sample and the two panels cannot darken one another.
export function cabinObjects(pit){
  const result=[];
  const metal=o=>o.isMesh&&!o.isInstancedMesh&&o.geometry.attributes.finishTone?.itemSize===4;
  for(const {g}of pit.sets){
    const members=(...names)=>g.children.filter(o=>names.includes(o.name));
    const parts=groups=>groups.flatMap(o=>o.children.filter(metal));
    const panel=members('Instruments','Padded coaming');
    const sides=members('Port lining','Starboard lining','Pilot left','Pilot right','Aft left','Aft right','Forward pressure wall');
    const seats=members('Pressure bulkhead','Pilot seat','Observer seat');
    const cushions=seats.flatMap(o=>o.children.filter(k=>k.name==='Head cushion'));
    result.push(parts(panel),parts(sides),parts([...seats,...cushions]));
  }
  return result;
}
export function loadCabin(pit,lite,refresh){
  return loadCoverage(cabinObjects(pit).flat().map(o=>o.geometry),
    ()=>lite?new URL('../../assets/inspect/pit-lite.aoz?v=2',import.meta.url):new URL('../../assets/inspect/pit.aoz?v=2',import.meta.url),refresh);
}
export function loadBays(gear,lite,refresh){
  return loadCoverage(bayObjects(gear).flat().map(o=>o.geometry),
    ()=>lite?new URL('../../assets/inspect/wells-lite.aoz?v=2',import.meta.url):new URL('../../assets/inspect/wells.aoz?v=2',import.meta.url),refresh);
}
export function loadExposure(engine,lite,refresh){
  return loadCoverage(caseMeshes(engine),
    ()=>lite?new URL('../../assets/inspect/j58-lite.aoz',import.meta.url):new URL('../../assets/inspect/j58.aoz',import.meta.url),refresh);
}
function loadCoverage(meshes,address,refresh){
  const stop=new AbortController();
  const load=async()=>{
    const url=address();
    const response=await fetch(url,{signal:stop.signal});
    if(!response.ok)return false;
    const decoded=response.body.pipeThrough(new DecompressionStream('deflate'));
    const bytes=new Uint8Array(await new Response(decoded).arrayBuffer());
    if(stop.signal.aborted)return false;
    if(!setOcclusion(meshes,bytes)){console.warn('Stored shade does not fit the shapes:',url.pathname.split('/').pop());return false}
    refresh?.(true);
    return true;
  };
  return {ready:load().catch(()=>false),cancel:()=>stop.abort()};
}
