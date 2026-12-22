// A deep link can open the inspection studio on its own. The hangar,
// globe and other aircraft only get a WebGL context and assets when needed.
import {Blackbird} from './systems.js';

export function blackbirdURL(query,airborne,view){
  const q=new URLSearchParams({view:airborne?'cockpit':view,v:'blackbird61'});
  for(const k of ['test','quality','labels','rso','station','focus','section','oil','unit','side','inlet','flow','slice','bay','gear','sensor','route','isolate','cycle','surface','light','angle','aft','raised','crew','port','hatch','canopy','rear','cover','travel','detail']){
    if(query.has(k)&&(!airborne||k==='test'||k==='quality'))q.set(k,query.get(k));
  }
  if(!q.has('quality')&&['low','phone','lite'].includes(query.get('q')))q.set('quality','lite');
  return './assets/inspect/sr71.html?'+q;
}

export function openFirst(B,query){
  const dialog=document.getElementById('inspection'),frame=dialog.querySelector('iframe');
  const back=document.getElementById('closeInspection');
  const session={plane:'sr71',header:true,flight:null,plant:new Blackbird(),launch:false,
    close(){if(frame.simSession===session)dialog.close()},
    fly(){session.launch=true;session.close()}
  };
  dialog.setAttribute('aria-label','Lockheed SR-71A interactive inspection');
  dialog.querySelector('span').textContent='WORLD FLIGHT   /   LOCKHEED SR-71A';
  frame.title='Explore the SR-71A and operate its cockpit';
  B.studio=session;
  return new Promise(resolve=>{
    frame.simSession=session;
    back.onclick=()=>session.close();
    dialog.addEventListener('close',()=>{
      frame.simSession=null;
      frame.removeAttribute('src');
      back.onclick=null;
      B.t0=Date.now();B.waiting=false;
      resolve();
    },{once:true});
    dialog.showModal();
    // A hidden lazy frame normally waits for the first hangar paint.
    frame.loading='eager';
    frame.src=blackbirdURL(query,false,query.get('inspect'));
    back.focus();
  });
}
