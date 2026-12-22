import {T,group,vec,sides,sin,cos,TAU} from './shape.js';

// Bearings remain fixed to the bulkheads, even while the sprung parts of
// the leg change length. The pin rotates with the leg but stays circular.
export function suspension(b,bay,pivot,s,x,z,roof){
  if(b.flight)return;
  const main=!!s;
  const u=main?.344:.35,depth=main?.043:.029;
  const n=b.micro?36:18;
  const local=(t,v=0,w=0)=>main?[t,v,w]:[v,t,w];
  const p=(t,v=0,w=0)=>main?[x+t,2.474*s+v,w+z]:[x+v,t,w+z];
  const pin=group(pivot,'Trunnion');
  b.rod(pin,'forged',local(-u),local(u),.071,.071,n);
  for(const k of sides){
    const axis=local(k),q=(a,v=0,w=0)=>p(k*(u+a),v,w);
    const radius=main?.106:.101;
    const drum=(m,a,d,r,R=r)=>b.rod(bay,m,q(a),q(d),r,R,n);
    // Machined cheeks, thrust washer and oil seal on a common axis.
    drum('forged',-depth,depth,radius);
    drum('mag',-depth-.008,-depth+.002,radius-.006,radius);
    drum('joint',-depth-.011,-depth-.008,.089);
    drum('keeper',-depth-.014,-depth-.011,.081);
    drum('steel',-depth-.016,-depth-.014,.0755);
    drum('keeper',depth,depth+.005,.081);
    b.rod(pin,'machined',local(k*.252),local(k*(u+depth+.012)),.074,.074,n);
    b.rod(pin,'mag',local(k*.247),local(k*.264),.084,.079,n);
    b.rod(pin,'iron',local(k*.221),local(k*.24),.074,.074,n);
    b.bolt(pin,local(k*(u+depth+.012)),axis,.026);
    if(b.micro)for(let i=0;i<8;i++){
      const a=TAU*(i+.5)/8;
      b.bolt(bay,q(-depth-.008,.09*cos(a),.09*sin(a)),local(-k),.0058,'steel');
    }
    if(main){
      const h=roof(x+k*u,s*2.474,true)-z;
      b.cover(bay,'mag',q(.015,0,h-.014),[.158,.342,.029],.009);
      for(const t of sides){
        b.join(bay,'forged',q(0,t*.056,.042),q(0,t*.122,h-.026),.068,.029,[1,0,0]);
        for(const a of [-.038,.076])b.bolt(bay,q(a,t*.135,h-.029),[0,0,-1],.011);
        b.join(bay,'mag',q(.02,t*.069,0),q(.267,t*.093,-.028),.035,.091);
        for(const off of [-.038,.037])b.bolt(bay,q(.223,t*.111,off-.012),local(-k),.009);
      }
      b.box(bay,'forged',q(.243,0,0),[.037,.27,.159]);
      b.join(bay,'forged',q(.004,0,.077),q(.023,0,h-.017),.066,.101);
    }else{
      // Short seats through the side frames below the two dewars.
      b.cover(bay,'forged',q(.043,0,0),[.318,.028,.207],.011);
      for(const a of sides)for(const d of sides)b.bolt(bay,q(.028,a*.127,d*.07),local(-k),.011);
      b.join(bay,'mag',q(.018,-.136,-.076),q(.018,.136,-.076),.031,.029);
    }
  }
}

// A straight cylinder and sliding chrome rod with solid ends. At the nose
// a second nested sleeve takes up the shorter space behind the main pin.
// Both eyes remain coaxial with the bearings throughout the swing.
export function retractor(b,station,bay,leg,pivot,s,x,roof){
  const main=!!s;
  const distance=main?.495:.441;
  const axis=main?vec(1,0,0):vec(0,-1,0);
  const off=main?.193:.182;
  const socket=axis.clone().multiplyScalar(off);socket.z=-distance;
  const mount=main?[x+off,s*1.145,.128]:[x+.357,-off,-.216];
  const carrier=group(station,'Retraction jack',...mount);
  const piston=group(carrier,'Chrome rod');
  const middle=main?null:group(carrier,'Telescoping sleeve');
  const n=b.flight?9:b.lite?14:26;
  const L=main?.751:.336,r=main?.048:.039;
  const turn=(g,m,a,d,R,t=R)=>b.rod(g,m,[0,0,a],[0,0,d],r*R,r*t,n);
  const out=(d,u)=>[d,0,u];
  for(const [g,d]of [[carrier,1],[piston,-1]]){
    b.rod(g,'forged',out(-.032,0),out(.032,0),.053,.053,n);
    turn(g,'forged',d*.015,d*.069,.91,.62);
    if(!b.flight){
      for(const k of sides){
        b.rod(g,'keeper',out(k*.032,0),out(k*.036,0),.032,.03,n);
        b.rod(g,'steel',out(k*.035,0),out(k*.067,0),.026,.026,n);
        b.bolt(g,out(.066*k,0),[k,0,0],.015,'steel');
      }
    }
  }
  turn(carrier,'mag',.048,L,.92,.972);
  turn(carrier,'forged',.051,.086,1.093);
  turn(carrier,'forged',L-.061,L-.023,1.083);
  turn(carrier,'keeper',L-.023,L,1.055,.979);
  turn(carrier,'joint',L,L+.005,.811);
  if(middle){
    turn(middle,'steel',-.272,0,.79);
    turn(middle,'keeper',-.026,0,.839);
    turn(middle,'rubber',0,.004,.665);
  }
  turn(piston,'machined',main?-.711:-.313,-.041,main?.676:.535);
  if(!b.flight){
    for(const d of [.101,L-.079])turn(carrier,'steel',d,d+.007,1.017);
    if(b.micro){
      for(const d of [L*.56,L*.57])turn(carrier,'blued',d,d+.002,1.001);
      // The return pipe and the two threaded ports turn with the barrel.
      const end=L-.112;
      for(const u of [.113,end]){
        b.rod(carrier,'forged',[0,-r*.86,u],[0,-r*1.39,u],.0147,.0139,8);
        b.rod(carrier,'keeper',[0,-r*1.35,u],[0,-r*1.56,u],.012,.011,6);
      }
      const y=-r*1.567;
      b.loom(carrier,'alu',[[0,y,.113],[0,y-.01,.118],[0,y-.013,.14],[0,y-.013,end-.027],[0,y-.01,end-.005],[0,y,end]],.0051,main?2:1);
    }
    // Double clevis immediately below the upper strut casting.
    const point=(a,z=0)=>[axis.x*a,axis.y*a,-distance+z];
    b.rod(leg,'mag',[0,0,-distance-.051],[0,0,-distance+.051],.114,.114,n);
    for(const t of sides){
      const a=off+t*.046;
      b.rod(leg,'forged',point(a-.01),point(a+.01),.05,.05,n);
      // Bridge over the eye instead of running a lug through its bore.
      b.join(leg,'forged',point(a,.01),point(a,.074),.059,.019,axis.toArray());
      b.join(leg,'forged',point(a+.009,.075),point(.066,.061),.061,.023);
      if(t<0)b.join(leg,'mag',point(a,-.027),point(.065,-.031),.037,.031);
    }
    const [X,Y,Z]=mount;
    for(const t of sides){
      const A=X+t*axis.x*.047,B=Y+t*axis.y*.047;
      const box=main?[.022,.12,.11]:[.119,.022,.113];
      b.cover(bay,'mag',[A,B,Z],box,.01);
      if(main){
        // This section of the wing curves sharply inboard. Carry the
        // arch and foot plate along the roof instead of through the skin.
        const at=(u,v,d)=>{
          const a=A+.041*u,c=B+.078*v;
          return [a,c,roof(a,c,true)-d];
        };
        for(const d of sides){
          b.grid(bay,'forged',1,8,(u,v)=>at(2*u-1,2*v-1,.015+.013*d));
          b.grid(bay,'forged',1,8,(u,v)=>at(d,2*v-1,.002+.026*u));
          b.grid(bay,'forged',1,1,(u,v)=>at(2*u-1,d,.002+.026*v));
          b.grid(bay,'mag',1,6,(u,v)=>{
            const p=at(d*.27,(2*v-1)*.626,.023);p[2]=Z+u*(p[2]-Z);return p;
          });
          b.grid(bay,'mag',1,1,(u,v)=>{
            const p=at((2*u-1)*.27,.626*d,.023);p[2]=Z+v*(p[2]-Z);return p;
          });
          b.bolt(bay,at(t*.46,d*.773,.028),[0,0,-1],.008);
        }
      }else{
        b.join(bay,'forged',[A,B,Z],[10.882,B,-.212],.022,.107);
        b.box(bay,'mag',[10.876,B,Z],[.026,.079,.176]);
        for(const d of sides)b.bolt(bay,[10.862,B,Z+d*.073],[-1,0,0],.009);
      }
    }
  }
  const ray=vec(),normal=vec(),basis=new T.Matrix4();
  function move(){
    ray.copy(socket);ray.z*=leg.scale.z;
    ray.applyQuaternion(pivot.quaternion).add(pivot.position).sub(carrier.position);
    const length=ray.length();
    ray.normalize();
    normal.crossVectors(ray,axis);
    carrier.quaternion.setFromRotationMatrix(basis.makeBasis(axis,normal,ray));
    piston.position.z=length;
    if(middle)middle.position.z=(length+.319)*.5;
  }
  return {move,carrier,piston,middle,socket,L};
}
