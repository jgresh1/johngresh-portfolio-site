// Bench plumbing in airframe space. Both fittings on the airspeed
// capsule share the same panel datum as its hands, including the rake.
import {group,cos,sin,PI,path3} from './metal.js';
import {collar} from './fixtures.js';

// Backplane coordinates are normal to the inclined dial faces. W increases
// towards the pilot, U to starboard and V towards the top of the panel.
function datum(ad){
  const angle=(ad?15:10)*PI/180,S=sin(angle),C=cos(angle);
  const at=(w,u,v)=>[(ad?2.8:1.615)-S*v+C*w,u,(ad?.485:1.385)+C*v+S*w];
  return {angle,S,C,at};
}

export function pressureLines(shop,frame,ad,route){
  const rack=group(frame,'Pitot and static plumbing');
  const {angle,S,C,at}=datum(ad),rot=[0,-angle,0],fore=[-C,0,-S];
  function meter(u,v,r,depth,ports){
    const point=(w,offset=0,h=0)=>at(w,u+offset,v+h);
    const n=shop.lite?16:32;
    shop.rod(rack,'forged',point(-depth),point(-.002),r,r,n);
    for(const w of [-.012,-depth+.004])shop.rod(rack,'steel',point(w-.003),point(w),r+.0017,r+.0017,n);
    shop.rod(rack,'black',point(-depth-.0045),point(-depth),r*.86,r*.925,n);
    if(!shop.lite)for(let i=0;i<4;i++){
      const a=PI*(i*.5+.25);
      shop.bolt(rack,point(-depth-.0045,cos(a)*r*.696,sin(a)*r*.696),fore,.0022);
    }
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
  const busHeight=ad?-.008:-.098;
  const bar=(w,u=0,h=0)=>at(w,u,busHeight+h);
  shop.cover(rack,'steel',bar(-.141),[.022,.312,.032],.003,rot);
  shop.cover(rack,'black',bar(-.153),[.005,.206,.026],.0015,rot);
  for(const side of [-1,1]){
    // The bearer carries the loom and takes strain off the instruments.
    const p=side*.15;
    shop.rod(rack,'steel',bar(-.131,p),bar(-.002,side*(ad?.184:.144),ad?-.025:.045),.004);
    shop.bolt(rack,bar(-.152,p),fore,.0037);
  }
  const instruments=ad?[
    // Horizontal and vertical strip indicators share a folded steel case.
    [-.204,.03,0,.072,.04,.073],[-.158,.03,0,.077,.04,.073],
    [-.039,.037,.022,.069],[.041,.037,.022,.073],[.076,.119,.023,.093],
    [.112,.009,0,.081,.028,.073],[.153,.009,0,.082,.028,.073],
    [.161,.115,.027,.106],[.194,.009,0,.078,.028,.073]
  ]:[
    [-.16,-.1,.022,.058],[-.112,-.008,.034,.084],[-.098,-.1,.022,.067],
    [0,.088,.034,.106],[.098,-.1,.022,.065],[.112,-.008,.034,.082],[.16,-.1,.022,.061]
  ];
  instruments.forEach(([u,v,r,d,width,height],i)=>{
    const end=-d-.0045,port=(w,y=0,h=0)=>at(w,u+y,v+h);
    if(r)meter(u,v,r,d,0);
    else{
      shop.cover(rack,'forged',port(-d/2-.001),[d-.002,width,height],.0025,rot);
      shop.box(rack,'black',port(-d-.002),[.004,width-.004,height-.005],rot);
      if(!shop.lite)for(const side of [-1,1]){
        shop.bolt(rack,port(end,0,side*(height*.5-.009)),fore,.002);
        for(let j=0;j<5;j++)shop.box(rack,'steel',port(-d+.012+.006*j,side*width/2,.013),[.002,.001,.022],rot);
      }
    }
    const socket=(i-(instruments.length-1)*.5)*(ad?.021:.028);
    for(const [mat,a,b,r,n] of [['brass',0,.004,.009,6],['nickel',.004,.009,.0064,14],['rubber',.009,.015,.0054,12]]){
      shop.rod(rack,mat,port(end-a),port(end-b),r,r,n);
      shop.rod(rack,mat,bar(-.155-a,socket),bar(-.155-b,socket),r,r,n);
    }
    // Route over the top edge of the strip and loop back into the socket.
    // Vary the loop heights to clear the longer capsules in the upper row.
    const over=v-busHeight<.047?-.032:Math.min(.071,(v-busHeight)*.7);
    const bend=ad?(i===4||i===7?.04:0):i===3?.029:0;
    const lead=[port(end-.015),port(end-.042),bar(-.147,u*.93+socket*.07,over),
      bar(-.188-bend,u*.31+socket*.69,over*.92),bar(-.196-bend,socket,over*.24),
      bar(-.183,socket),bar(-.17,socket)];
    shop.wire(rack,['sheath','rubber','woven','cord'][i%4],lead,.00285,9);
    if(!shop.lite){
      const path=path3(lead);
      for(const t of [.16,.73])collar(shop,rack,path,t,.00285,t<.5?'enamel':'steel',1.91);
    }
  });
  for(let j=0;j<4;j++){
    const {socket,shoulder}=panelPlug(ad,j);
    shop.rod(rack,'brass',shoulder,socket,.009,.008,12);
    shop.rod(rack,'nickel',shoulder,shoulder.map((v,i)=>v*.48+socket[i]*.52),.0103,.0103,6);
  }
  if(!ad){
    // The six leads in the original side looms terminate at these exact
    // centres. Each insulated post is backed by the common mounting foot.
    for(const side of [-1,1]){
      const anchors=[];
      for(let k=0;k<3;k++){
        const u=side*(.232-.010*k),z=1.35+.02*k;
        const a=[1.596,u,z],b=[1.582,u,z],foot=at(-.054,u-side*.017,(z-1.385+.009)/C);
        shop.rod(rack,'ceramic',b,a,.0066,.0057,14);
        shop.rod(rack,'brass',[1.593,u,z],[1.598,u,z],.0043,.0043,6);
        shop.rod(rack,'brass',b,foot,.005);
        shop.bolt(rack,foot,fore,.0032);
        anchors.push(foot);
      }
      shop.rod(rack,'black',anchors[0],anchors[2],.008,.008,8);
      for(const i of [0,2]){
        const pt=anchors[i],face=at(-.003,side*.177,(pt[2]-1.385+.009)/C);
        shop.rod(rack,'steel',pt,face,.004);
      }
    }
  }
  const pos=ad?[2.408,-.107,.524]:[1.313,-.141,1.406];
  const [x,y,z]=pos;
  const plate=[x,y,z-.008];
  shop.cover(rack,'steel',plate,[.056,.126,.012],.004);
  for(const d of [-1,1]){
    shop.bolt(rack,[x,y+.054*d,z],[0,0,1],.004);
    const post=[x,y+.054*d,ad?.471:z-.042];
    shop.rod(rack,'nickel',[x,y+.054*d,z-.011],post,.005);
    if(ad)shop.rod(rack,'steel',[x,post[1],.468],[x,post[1],.477],.011);
    else{
      const foot=[x-.028*d,-.284,1.325];
      shop.rod(rack,'alu',post,foot,.0054);
      shop.cover(rack,'steel',foot,[.036,.008,.019],.002);
      shop.bolt(rack,[foot[0],-.28,foot[2]],[0,1,0],.0036);
    }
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

export function panelPlug(ad,j){
  const {at}=datum(ad),u=(j%2?1:-1)*(j<2?.116:.139),v=ad?-.008:-.098;
  return {socket:at(-.165,u,v),shoulder:at(-.15,u,v),approach:at(-.196,u,v)};
}
