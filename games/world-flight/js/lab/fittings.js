// Small cockpit fittings use the same native metre coordinates as the
// source meshes. They are combined by material separately on each joint.
import {group,vec,PI,cos,sin,decal} from './metal.js';

export function pedalBox(root,ad,shop,hit,drives){
  const pedals=[],a=-(ad?22:18)*PI/180,up=vec(sin(a),0,cos(a)),normal=vec(cos(a),0,-sin(a));
  if(ad){
    shop.rod(root,'steel',[2.3,-.166,.461],[2.3,.166,.461],.009);
    for(const s of [-1,1]){
      shop.cover(root,'forged',[2.3,s*.15,.465],[.036,.018,.035],.004);
      shop.rod(root,'nickel',[2.3,s*.132,.461],[2.3,s*.162,.461],.011);
      shop.rod(root,'steel',[2.301,s*.149,.46],[2.444,s*.119,.411],.0041);
    }
  }else{
    // The end bearings for the cross-shaft sit on timber doublers.
    for(const s of [-1,1]){
      shop.rod(root,'steel',[1.06,s*.18,1.215],[1.06,s*.248,1.215],.0088);
      shop.rod(root,'nickel',[1.06,s*.187,1.215],[1.06,s*.216,1.215],.0148);
      shop.cover(root,'forged',[1.06,s*.21,1.215],[.045,.022,.044],.004);
      shop.cover(root,'spruce',[1.049,s*.23,1.205],[.051,.024,.196],.005,[s*-.13,0,0]);
      shop.rod(root,'steel',[1.062,s*.212,1.207],[1.029,s*.191,1.082],.0058);
      for(const y of [-1,1])shop.bolt(root,[1.083,s*.211,1.215+.014*y],[1,0,0],.0036);
    }
  }
  for(const sign of [-1,1]){
    const pivot=ad?[2.30,.108*sign,.461]:[1.06,.115*sign,1.215];
    const base=group(root,sign<0?'Port pedal':'Starboard pedal',...pivot);
    const shoe=ad?group(root,'Toe brake',...pivot):base,index=sign>0?1:0;
    pedals.push(shoe);
    const center=ad?vec(-.128,0,-.126):vec(.032,0,-.130);
    const point=(y,v,w)=>center.clone().add(vec(0,y,0)).addScaledVector(up,v).addScaledVector(normal,w).toArray();
    const h=ad?.048:.055,d=ad?.038:.045,z=ad?.006:.004;
    const side=(Y,dx=0,dz=0)=>[dx,Y,dz];
    const ends=ad?[-.047,.047]:[-.045,.045];
    for(const y of ends){
      shop.rod(base,'nickel',side(y-.011),side(y+.011),.013);
      shop.rod(base,'dark',side(y-.009),side(y+.009),.0138);
      if(ad){
        shop.wire(base,'forged',[side(y),[-.056,y,-.041],[-.118,y,-.093],point(y,0,-.008)],.0076,12);
        shop.rod(base,'steel',point(y,0,-.008),point(y*.77,0,-.004),.006);
        shop.bolt(base,point(y,0,-.002),normal.toArray(),.0046);
      }else shop.rod(base,'steel',side(y,.001,-.007),side(y,.004,-.028),.0055);
    }
    // Keep the corrugations parallel with the pitched pedal face. The
    // original transverse ribs sloped the other way, floating off at the toe.
    shop.box(shoe,'dark',point(0,0,z+.0007),[.0016,d*2,h*1.94],[0,a,0]);
    for(let j=-4;j<=4;j++){
      const v=h*j/5.2;
      shop.rod(shoe,ad?'rubber':'nickel',point(-d,v,z+.0018),point(d,v,z+.0018),.0024,.0024,10);
      if(!shop.lite&&ad)shop.rod(shoe,'steel',point(-d,v,z+.0039),point(d,v,z+.0039),.00056,.00056,6);
    }
    for(const y of [-1,1])for(const side of [-1,1]){
      shop.bolt(shoe,point(y*(d-.004),side*h*.90,z+.0014),normal.toArray(),.0026);
    }
    const toe=point(0,-h,z+.004);
    shop.box(shoe,'steel',toe,[.014,d*2+.008,.003],[0,a,0]);
    shop.rod(shoe,'nickel',point(-d,-h,z+.011),point(d,-h,z+.011),.0024);
    // Covers the lower end of the hangers and keys the pedal to its arm.
    shop.rod(shoe,'steel',point(-d-.002,0,-.004),point(d+.002,0,-.004),.0062);
    // The moving clevis and the fixed fairlead are also the endpoints
    // of the rudder run shown in Trace. Extend along the cable axis only.
    const pin=vec(...point(sign*(d+.012),-.66*h,-.007));
    shop.rod(base,'steel',point(sign*d,-.66*h,-.005),pin.toArray(),.006);
    shop.bead(base,'nickel',pin.toArray(),.0066);
    const eye=ad?vec(2.315,sign*.162,.254):vec(1.181,sign*.17,1.059);
    const rig=group(root,'Pedal clevis',...eye.toArray()),dx=vec(1,0,0),delta=vec();
    shop.rod(rig,'steel',[0,0,0],[1,0,0],.0029);
    shop.rod(rig,'nickel',[.65,0,0],[.91,0,0],.0041);
    shop.rod(rig,'dark',[.87,0,0],[.99,0,0],.0053);
    shop.bead(root,'steel',eye.toArray(),.0081);
    const hard=ad?[2.315,sign*.185,.231]:[1.18,sign*.202,1.048];
    shop.rod(root,'forged',hard,eye.toArray(),.0057);
    shop.box(root,'steel',hard,[.028,.015,.027]);
    shop.bolt(root,[hard[0]+.014,hard[1],hard[2]],[1,0,0],.0041);
    const transformed=vec();
    if(ad){
      // Toe pressure is a second movement about the pedal's transverse pin.
      hit('toe'+index,vec(...point(0,.028,z+.004)),.026,'pedals',shoe);
      const boss=point(0,.031,-.017);
      shop.rod(shoe,'steel',point(0,.031,-.004),boss,.0053);
      shop.rod(shoe,'nickel',boss,point(0,.031,-.048),.0031);
      shop.rod(base,'forged',point(0,.031,-.033),point(0,.031,-.072),.0088);
      for(const y of [-.046,.046])shop.rod(base,'steel',point(0,.031,-.069),point(y,0,-.009),.003);
      shop.line(base,'rubber',[point(0,.031,-.071),point(.036*sign,.019,-.077),
        point(.058*sign,-.017,-.042),point(.05*sign,-.035,-.008)],.0025,'nickel');
    }
    hit('pedal'+index,vec(...point(0,ad?-.014:0,z+.005)),ad?.032:.049,'pedals',shoe);
    drives.push(m=>{
      base.rotation.y=(ad?.17:.21)*m.air.yaw*sign;
      if(ad){
        shoe.rotation.y=base.rotation.y-.195*m.wheels[index].pressure;
        shoe.position.copy(base.position).add(transformed.copy(center).applyQuaternion(base.quaternion))
          .sub(transformed.copy(center).applyQuaternion(shoe.quaternion));
      }
      delta.copy(pin).applyQuaternion(base.quaternion).add(base.position).sub(eye);
      rig.scale.x=delta.length();
      rig.quaternion.setFromUnitVectors(dx,delta.normalize());
    });
  }
  return pedals;
}

export function loom(main,shop){
  const g=main.g;
  // Sleeved leads, clamp plates and a junction block behind the service
  // aperture. The terminations sit in the rails even at a grazing angle.
  shop.box(g,'black',[0,-.026,-.061],[.132,.051,.009]);
  for(const sign of [-1,1]){
    shop.box(g,'forged',[sign*.047,-.026,-.045],[.009,.045,.022]);
    shop.box(g,'nickel',[sign*.047,-.026,-.033],[.008,.042,.002]);
    for(const y of [-.008,-.044])shop.bolt(g,[sign*.047,y,-.032],[0,0,1],.0022);
  }
  for(let i=0;i<5;i++){
    const y=-.010-.0065*i,k=(i-2)*.0018;
    shop.line(g,['cream','fire','cord','cream','blue'][i],[
      [-.044,y-.002,-.04],[-.028,y-.002,-.04],[.001,y-.006+k,-.047+k],
      [.027,y-.005,-.041],[.044,y-.004,-.041]],.00142,'nickel');
  }
  shop.cover(g,'rubber',[.019,-.029,-.041],[.0034,.035,.009],.0012);
  shop.box(g,'nickel',[.019,-.029,-.0364],[.0026,.034,.001]);
  shop.bolt(g,[.019,-.014,-.0358],[0,0,1],.0015);
}

const up=[0,0,1],north=[0,1,0];
export function throttleScale(f,shop){
  const paint=decal(256,768,(c,w,h)=>{
    c.fillStyle='#cbc8bf';c.fillRect(0,0,w,h);c.fillStyle='#212124';
    c.font='bold 32px Arial';c.textAlign='center';c.textBaseline='middle';
    c.fillText('MAX',w*.5,40);c.fillText('IDLE',w*.5,h-42);
    for(let i=0;i<=20;i++){
      const y=86+596*i/20,L=i%5===0?57:i%2===0?32:18;
      c.fillRect(0,y-2.7,L,5.4);c.fillRect(w-L,y-2.7,L,5.4);
      if(i%5===0)c.fillText(String(100-5*i),128,y);
    }
  },'Throttle scale');
  shop.plate(f.g,paint,[0,.024,.00061],.036,.154,up,north);
  for(const s of [-1,1]){
    shop.box(f.g,'rubber',[s*.030,.024,.00027],[.0057,.139,.00034]);
    for(const dy of [-1,1])shop.rod(f.g,'steel',[s*.030+dy*.0034,-.046,.0007],[s*.030+dy*.0034,.094,.0007],.00063);
  }
}

export function receiver(root,shop,drives){
  const board=decal(768,432,(c,w,h)=>{
    c.fillStyle='#25242a';c.fillRect(0,0,w,h);c.fillStyle='#f1e9ce';
    c.strokeStyle='#e3dec4';c.lineWidth=2;c.strokeRect(7,7,w-14,h-14);
    c.textAlign='center';c.font='bold 29px Arial';
    const legends=['MHz','kHz','VOLUME'];
    for(let k=0;k<3;k++){
      const x=384+(k-1)*242; c.fillText(legends[k],x,357);
      for(let i=-10;i<=10;i++){
        c.save();c.translate(x,216);c.rotate(i*.239);c.fillRect(-2,-100,4,i%5===0?23:11);c.restore();
      }
    }
    c.font='bold 28px Arial';c.fillText('RADIO',167,67);c.fillText('VHF',593,67);
    c.fillStyle='#100f11';c.fillRect(249,22,270,72);c.strokeRect(249,22,270,72);
    c.font='20px Arial';c.fillStyle='#b4b09f';c.fillText('RÉCEPTION',384,406);
  },'Radio placard');
  shop.plate(root,board,[1.74,.258,1.32656],.158,.083,up,north);
  const drums=decal(384,92,()=>{},'Frequency rollers');
  shop.plate(root,drums,[1.74,.28836,1.32697],.051,.0125,up,north);
  let lastFreq;
  drives.push(p=>{
    const on=p.powered&&p.sw.radio&&p.enabled('radio'),key=1000*+on+p.channel;
    if(lastFreq===key)return;
    lastFreq=key;
    const c=drums.map.image.getContext('2d');
    c.fillStyle='#0e0d10';c.fillRect(0,0,384,92);
    c.fillStyle=on?'#ffe1a0':'#bab5a3';c.font='bold 90px monospace';c.textAlign='center';
    c.fillText(p.channel.toFixed(2),192,79);
    drums.emissiveMap=drums.map;drums.emissive.setHex(0xffc471);drums.emissiveIntensity=on?.42:0;
    drums.map.needsUpdate=true;
  });
  const fuse=decal(840,480,(c,w,h)=>{
    c.fillStyle='#cdc9bd';c.fillRect(0,0,w,h);c.fillStyle='#251e1d';
    c.strokeStyle='#453932';c.lineWidth=2;c.strokeRect(8,8,w-16,h-16);
    c.font='bold 26px Arial';c.textAlign='center';
    const terms=['GÉNÉRAL','POMPE','ALLUM.','DÉMAR.','VHF','DYNAMO','JAUGE','FEUX','ÉCLAIR.','FEU'];
    for(let i=0;i<10;i++){
      const x=120+150*(i>>1),y=i%2?144:348;
      c.beginPath();c.arc(x,y,47,0,2*PI);c.stroke();
      c.fillText(terms[i],x,y-63);
    }
  },'Circuit breaker panel');
  shop.plate(root,fuse,[1.94,.258,1.2912],.14,.08,up,north);
  for(const x of [1.69,1.74,1.79]){
    shop.rod(root,'nickel',[x,.258,1.3262],[x,.258,1.3276],.0132,.0129,24);
    shop.rod(root,'dark',[x,.258,1.3276],[x,.258,1.3282],.012,.0122,24);
  }
  for(const [x,X,z,Y] of [[1.667,1.813,1.3261,.036],[1.876,2.004,1.29135,.034]]){
    for(const dx of [x,X])for(const s of [-1,1])shop.bolt(root,[dx,.258+Y*s,z],up,.0021);
  }
  for(let i=0;i<10;i++){
    const x=1.89+.025*(i>>1),y=.24+.034*(i%2);
    shop.rod(root,'steel',[x,y,1.2912],[x,y,1.2931],.007,.0068,6);
  }
}
