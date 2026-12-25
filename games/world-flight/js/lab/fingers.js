// Two fingers read as one hand. The browser reports them one after the
// other, so a hand that slides sideways seems to close and open at every
// step, and no hand keeps its fingers at one distance either. Wait until
// both have reported, and count the gap only once it has clearly changed.
export function fingers(){
  let last=null,from=1,zooming=false,waiting=false;
  const hand=(a,b)=>({x:(a.x+b.x)*.5,y:(a.y+b.y)*.5,gap:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))});
  return {
    start(a,b){last=hand(a,b);from=last.gap;zooming=waiting=false},
    /** After a move of either finger: how far the hand went, and how much closer (k<1) to come. Null: wait. */
    move(a,b){
      if(!last)return null;
      if(!(waiting=!waiting)){
        const now=hand(a,b),was=last;last=now;
        if(!zooming){
          zooming=Math.abs(Math.log(now.gap/from))>.07;
          return {x:now.x,y:now.y,dx:now.x-was.x,dy:now.y-was.y,k:1};
        }
        return {x:now.x,y:now.y,dx:now.x-was.x,dy:now.y-was.y,k:was.gap/now.gap};
      }
      return null;
    },
    end(){last=null}
  };
}

// A label over the aircraft is there to be pressed. A drag or the wheel begun on it is meant for the aircraft behind.
export function through(label,cv){
  label.addEventListener('pointerdown',e=>{
    if(e.button!==0)return;
    const id=e.pointerId,from={pointerId:id,pointerType:e.pointerType,isPrimary:e.isPrimary,clientX:e.clientX,clientY:e.clientY,button:0,buttons:1,shiftKey:e.shiftKey,bubbles:true,cancelable:true};
    const over=()=>{for(const k of ['pointerup','pointercancel'])window.removeEventListener(k,end);window.removeEventListener('pointermove',move)};
    const end=m=>{if(m.pointerId===id)over()};
    const move=m=>{
      if(m.pointerId!==id||Math.hypot(m.clientX-from.clientX,m.clientY-from.clientY)<5)return;
      over();cv.dispatchEvent(new PointerEvent('pointerdown',from));
    };
    window.addEventListener('pointermove',move);for(const k of ['pointerup','pointercancel'])window.addEventListener(k,end);
  });
  label.addEventListener('wheel',e=>{
    e.preventDefault();
    cv.dispatchEvent(new WheelEvent('wheel',{clientX:e.clientX,clientY:e.clientY,deltaX:e.deltaX,deltaY:e.deltaY,deltaMode:e.deltaMode,ctrlKey:e.ctrlKey,shiftKey:e.shiftKey,bubbles:true,cancelable:true}));
  },{passive:false});
}
