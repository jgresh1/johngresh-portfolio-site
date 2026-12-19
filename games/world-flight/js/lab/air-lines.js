// Bench plumbing in airframe space. Both fittings on the airspeed
// capsule share the same panel datum as its hands, including the rake.
import {group,cos,sin,PI} from './metal.js';

export function pressureLines(shop,frame,ad,route){
  const rack=group(frame,'Pitot and static plumbing');
  const angle=(ad?15:10)*PI/180,S=sin(angle),C=cos(angle);
  function meter(u,v,r,depth,ports){
    const point=(w,offset=0,h=0)=>[(ad?2.8:1.615)-S*(v+h)+C*w,u+offset,(ad?.485:1.385)+C*(v+h)+S*w];
    shop.rod(rack,'forged',point(-depth),point(-.002),r,r,30);
    for(const w of [-.012,-depth+.004])shop.rod(rack,'steel',point(w-.003),point(w),r+.002,r+.002,30);
    shop.rod(rack,'black',point(-depth-.0045),point(-depth),r*.86,r*.925,28);
    return Array.from({length:ports},(_,i)=>{
      const y=ports===2?(i?1:-1)*.013:0;
      shop.rod(rack,'brass',point(-depth-.011,y),point(-depth,y),.008,.008,6);
      shop.rod(rack,'nickel',point(-depth-.018,y),point(-depth-.011,y),.005,.005,14);
      return point(-depth-.018,y);
    });
  }
  const [total,staticA]=meter(ad?-.103:-.112,ad?.115:.088,.035,.114,2);
  const [alt]=meter(ad?-.009:.112,ad?.115:.088,.035,.121,1);
  const rate=ad?null:meter(0,-.008,.034,.082,1)[0];
  const pos=ad?[2.408,-.107,.524]:[1.313,-.141,1.406];
  const [x,y,z]=pos;
  const plate=[x,y,z-.008];
  shop.cover(rack,'steel',plate,[.056,.126,.012],.004);
  for(const d of [-1,1]){
    shop.bolt(rack,[x,y+.054*d,z],[0,0,1],.004);
    shop.rod(rack,'nickel',[x,y+.054*d,z-.011],[x,y+.054*d,z-.042],.005);
  }
  for(const i of [0,1]){
    const s=i?1:-1,j=y+.024*s,h=z+.017;
    const channel=i?'static':'pitot';
    const fitting=[x-.023,j,h];
    shop.cover(rack,i?'blue':'brass',[x,j,h],[.046,.028,.03],.004);
    shop.bolt(rack,[x,j,h+.015],[0,0,1],.005);
    // A short shared probe ahead of the nose, then two separate lines.
    const run=ad?[[.224,s*.004,.17],[.384,-.007+s*.008,.185],[.767,-.034+.011*s,.214],
      [1.21,-.086+.015*s,.276],[1.649,-.11+.017*s,.338],[1.959,-.135+.019*s,.435],
      [2.177,-.142+.02*s,.495],[2.303,j,h],fitting]:
      [[.047,s*.008,1.247],[.196,-.062+.011*s,1.262],[.389,-.128+.012*s,1.263],[.61,-.153+.012*s,1.269],
      [.79,-.171+.012*s,1.286],[1.11,-.182+.013*s,1.376],[1.217,j,h],fitting];
    const origin=ad?[i?-.214:-.708,0,.167]:[i?-.375:-.558,0,1.247];
    route(rack,'ports','steel',[origin,ad?[.075,0,.165]:[.002,0,1.247],run[0]],.0016,false,false,channel);
    const start=run[0];shop.rod(rack,'nickel',ad?[.042,0,.165]:[0,0,1.247],start,.0024,.0034);
    route(rack,'ports',i?'cord':'copper',run,.0031,true,true,channel);
    for(const at of run.slice(2,-2)){
      const [X,Y,Z]=at;
      shop.rod(rack,'nickel',[X-.004,Y,Z-.001],[X+.004,Y,Z+.001],.0051);
    }
    const end=i?staticA:total;
    const path=[[x+.022,j,h],[x+.051,j,h],[end[0]-.029,end[1],end[2]-.006],end];
    route(rack,'ports',i?'rubber':'cord',path,.0031,true,true,channel);
    if(i){
      route(rack,'ports','rubber',[[x,j+.013,h],[x,j+.062,h],[alt[0]-.031,alt[1]-.004,alt[2]-.008],alt],.0031,true,true,channel);
      if(rate)route(rack,'ports','rubber',[[x,j,h-.014],[x+.026,j+.031,h-.059],[rate[0]-.05,0,rate[2]-.014],rate],.0031,true,true,channel);
    }
  }
  return rack;
}
