import {clamp} from './shape.js';
import {el,put} from '../lab/instrumentation.js';
import {fingers} from '../lab/fingers.js';
import {valueOf,modes} from './interface.js';

export function events({cv,st,v,p,rig,ui,photo,act,change,marks,redraw,operate,setLevel,flight,session,note}){
  const contacts=new Map(),hand=fingers(),tip=el('tip');
  const point=e=>{const b=cv.getBoundingClientRect();return {x:e.clientX-b.left,y:e.clientY-b.top}};
  let drag=null,pinch=null;
  function hover(pos,hit){
    cv.classList.toggle('hit',!!hit);tip.hidden=!hit;
    if(!hit)return;
    const value=valueOf(p,hit.k);
    put(tip,hit.label+(value?' · '+value:''));
    tip.style.transform=`translate(${clamp(pos.x+13,4,cv.clientWidth-tip.offsetWidth-5)}px,${Math.max(4,pos.y-54)}px)`;
  }
  function down(e){
    if(v.exposing||photo.busy)return;
    if(!el('drawer').hidden&&innerWidth<=1060){act('controls');return}
    e.preventDefault();cv.focus({preventScroll:true});
    const a=point(e);
    cv.setPointerCapture(e.pointerId);contacts.set(e.pointerId,a);
    if(contacts.size===2){pinch=true;hand.start(...contacts.values());drag=null;return}
    if(contacts.size>1)return;
    const hit=!v.photo&&v.mode==='cockpit'?marks.pick(a.x,a.y):null;
    drag={...a,origin:a,hit,button:e.button,pan:e.button>0||e.shiftKey,moved:false,base:0};
    if(hit){
      if(hit.kind==='throttle')drag.base=p.engines[+hit.k.at(-1)].lever;
      if(hit.kind==='dial')drag.base=p.sw[hit.k];
      hover(a,hit);
    }else{hover(null,null);if(!drag.pan)rig.settle()}
    act('manual');v.drag=true;
  }
  function motion(e){
    const a=point(e);
    if(!contacts.has(e.pointerId)){
      if(!v.photo&&v.mode==='cockpit'&&e.pointerType!=='touch')hover(a,marks.pick(a.x,a.y));
      return;
    }
    contacts.set(e.pointerId,a);
    if(contacts.size===2&&pinch){
      const b=hand.move(...contacts.values());
      if(!b)return;
      if(v.mode!=='cockpit')rig.pan(b.dx,b.dy);
      if(b.k!==1)rig.zoom(b.k,b.x,b.y);
      redraw();return;
    }
    if(!drag||contacts.size!==1)return;
    const dx=a.x-drag.x,dy=a.y-drag.y,u=a.x-drag.origin.x,w=a.y-drag.origin.y;
    const g=drag.hit;
    if(!drag.moved&&u*u+w*w<16)return;
    drag.moved=true;
    if(g){
      if(g.kind==='throttle')p.throttle(drag.base-w/144,+g.k.at(-1));
      else if(g.kind==='dial'){
        const n=g.k==='gauge'?8:g.k==='pages'||g.k.startsWith('bypass')?3:1;
        const f=clamp(drag.base+(u-w)*n/147,0,n);
        p.sw[g.k]=n===1?f:Math.round(f);
      }else if(!flight&&g.kind==='stick'){
        p.air.pitch=clamp(w/65,-1,1);p.air.roll=clamp(u/72,-1,1);
      }else if(!flight&&g.kind==='rudder'){
        p.air.yaw=(g.k==='rudder0'?-1:1)*clamp(.48-w/81);
        p.air.brake=clamp(w/54);
      }
      hover(a,g);
    }else if(drag.pan)rig.pan(dx,dy);
    else rig.turn(dx,dy);
    drag.x=a.x;drag.y=a.y;redraw();
  }
  function end(e){
    if(!contacts.has(e.pointerId))return;
    contacts.delete(e.pointerId);
    const g=drag?.hit;
    if(v.photo&&drag&&!drag.moved&&!drag.pan&&e.type==='pointerup')photo.focus(drag.x,drag.y);
    if(g){
      if(g.kind==='stick'||g.kind==='rudder'){
        if(flight)note('Resume flight to steer');
        else if(g.kind==='stick')p.air.pitch=p.air.roll=0;
        else p.air.brake=p.air.yaw=0;
      }else if(e.type==='pointerup'&&(!drag.moved||!['throttle','dial'].includes(g.kind))){
        if(g.kind==='throttle')p.throttle(g.k&&clamp(drag.base+(drag.button===2?-.1:.1)),+g.k.at(-1));
        else operate(g.k,drag.button===2?-1:1);
      }
    }
    drag=pinch=null;v.drag=contacts.size>0;hover(null,null);redraw(true);
  }
  cv.addEventListener('pointerdown',down);
  // Capture can be lost during a drag on desktop. Keep tracking that
  // contact through a temporary release. A window blur cancels input
  // without toggling a switch or leaving the stick deflected.
  window.addEventListener('pointermove',e=>{
    if(!contacts.has(e.pointerId)&&e.target!==cv)return;
    if(e.pointerType==='mouse'&&!e.buttons&&contacts.has(e.pointerId))end(e);
    else motion(e);
  });
  for(const k of ['pointerup','pointercancel'])window.addEventListener(k,end);
  window.addEventListener('blur',()=>{
    for(const pointerId of contacts.keys())end({pointerId,type:'pointercancel'});
  });
  cv.addEventListener('pointerleave',()=>hover(null,null));
  cv.addEventListener('contextmenu',e=>e.preventDefault());
  cv.addEventListener('wheel',e=>{
    e.preventDefault();if(v.exposing||photo.busy)return;
    const {x,y}=point(e);
    act('manual');rig.zoom(Math.exp(clamp(e.deltaY*(e.ctrlKey?6:1)*(e.deltaMode?.021:.00177),-.46,.46)),x,y);redraw();
  },{passive:false});
  cv.addEventListener('dblclick',e=>{const {x,y}=point(e);rig.focus(x,y);redraw()});
  document.addEventListener('click',e=>{
    const b=e.target.closest('button');
    if(!b||b.disabled)return;
    const {mode,cmd,key}=b.dataset;
    if(mode)change(mode);else if(cmd)act(cmd);else if(key)operate(key);
  });
  // A short drag on a compact native range can be interpreted as a
  // tap at the first contact. Track that contact through lift-off, even
  // when the motion is shorter than the browser's pan threshold.
  function scrub(e){
    const control=e.target;
    const key=control.dataset?.range;
    if(!key||control.disabled||e.touches.length>1||!e.changedTouches.length)return;
    if(e.cancelable)e.preventDefault();
    const rect=control.getBoundingClientRect();
    const t=clamp((e.changedTouches[0].clientX-rect.x-8)/Math.max(1,rect.width-16));
    control.value=+control.min+t*(control.max-control.min);
    setLevel(key,+control.value/ui.scale(key));
  }
  for(const type of ['touchstart','touchmove','touchend']){
    el('bottom').addEventListener(type,scrub,{passive:false});
  }
  document.addEventListener('input',e=>{
    const k=e.target.dataset.range;
    if(k)setLevel(k,+e.target.value/ui.scale(k));
  });
  document.addEventListener('change',e=>{
    if(e.target.id!=='quality')return;
    const url=new URL(location.href);
    url.searchParams.set('quality',e.target.value);url.searchParams.set('view',v.mode);
    url.searchParams.set('section',String(v.section));url.searchParams.set('unit',String(v.unit));
    if(v.sub==='finish'){
      url.searchParams.set('surface',v.study);url.searchParams.set('light',v.lamp);url.searchParams.set('angle',v.azimuth);
    }else for(const k of ['surface','light','angle'])url.searchParams.delete(k);
    for(const [key,val]of [['crew',v.crew||(v.study==='helmet'?'0':'')],['canopy',p.sw.canopy&&'open'],['rear',p.sw.rear&&'open'],['raised',v.raised],['aft',v.lookAft],['port',p.sw.door&&'open'],['hatch',v.unlatched&&'open']]){
      if(val)url.searchParams.set(key,val===true?'1':val);else url.searchParams.delete(key);
    }
    if(session)session.plant=p;
    location.replace(url.href);
  });
  document.addEventListener('keydown',e=>{
    if(e.metaKey||e.altKey||e.ctrlKey||el('help').open)return;
    const k=e.key.toLowerCase();
    if(k==='c'&&!e.repeat&&!e.target.matches('input,select')){e.preventDefault();act('photograph');return}
    if(v.photo){
      if(k==='escape'){e.preventDefault();act('cameraClose');return}
      if(k===' '&&!e.target.matches('button,a')){e.preventDefault();if(!e.repeat)act('shutter');return}
      if(v.exposing||!(k.startsWith('arrow')||['r','+','-','_','='].includes(k)))return;
    }
    if(k==='escape'){
      if(!el('drawer').hidden)act('controls');
      else if(v.lesson)act('cold');
      else if(marks.selection)act('dismiss');
      else if(v.sub==='finish')act('surfaceClose');
      else if(v.bay||v.axis||v.route)act('full');
      else session?.close?.();
      e.preventDefault();return;
    }
    if(e.target.matches('input,select')&&k!=='k')return;
    if(k==='k'){act(flight?'fly':'controls');e.preventDefault();return}
    if(/^[1-4]$/.test(k)){change(modes[+k-1]);return}
    if(k==='r')act('home');
    else if(k==='l')act(v.mode==='cockpit'?'guide':'labels');
    else if(k==='e'&&!e.repeat)act('run-'+v.unit);
    else if(k==='g'&&!e.repeat)operate('gear');
    else if(k==='+'||k==='=')act('closer');
    else if(k==='-'||k==='_')act('further');
    else if(k.startsWith('arrow')){
      act('manual');rig.settle();rig.turn((k==='arrowleft'?1:k==='arrowright'?-1:0)*26,(k==='arrowup'?1:k==='arrowdown'?-1:0)*26);redraw();
    }else return;
    e.preventDefault();
  });
  cv.addEventListener('webglcontextlost',e=>{e.preventDefault();window.issue('Graphics memory was reset. Retry in Light quality.')});
}
