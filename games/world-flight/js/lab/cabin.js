import {group,path3,surface,cos,sin,vec,PI} from './metal.js';

// Unoccupied seat trim. Use the same seat pan, back rake, and bolt stations
// as the source meshes. The pilot model brings its own tensioned harness.
export function seatTrim(shop,model,ad){
  const fixed=group(model,'Upholstery'),loose=group(model,'Stowed harness');
  for(const s of [-1,1]){
    if(ad)adSeat(s);
    else katySeat(s);
  }
  const body=ad?[3.048,0,.226]:[1.89,0,1.116];
  const station=(u,w,z)=>[body[0]+u,w,body[2]+z];
  if(ad){
    for(const [r,z,k] of [[.033,0,'forged'],[.031,.009,'alu'],[.026,.013,'black'],[.021,.016,'machined']]){
      shop.rod(loose,k,station(0,0,z-.007),station(0,0,z+.002),r,r-.001,28);
    }
    for(const s of [-1,1]){
      shop.cover(loose,'steel',station(.018,s*.024,-.001),[.031,.023,.006],.002,[0,0,s*.54]);
      shop.rod(loose,'steel',station(0,s*.024,.001),station(0,s*.047,.001),.006,.006,12);
      shop.bolt(loose,station(.006,s*.025,.011),[0,0,1],.002,'nickel');
    }
  }
  const h=ad?.019:.0084;
  shop.cover(loose,'nickel',station(.002,0,h),[.014,.042,.005],.002,[0,0,.38]);
  shop.rod(loose,ad?'blue':'fire',station(0,0,h+.002),station(0,0,h+.0038),.006,.0054,20);
  function adSeat(s){
    const angle=Math.atan2(.57-.207,3.495-3.16),c=cos(angle),a=sin(angle);
    function back(u,v,offset=0){
      const y=(.15+.05*u)*v,loft=.025*(1-.45*v**6)*(.75+.25*Math.sqrt(Math.max(0,sin(PI*u))))+offset;
      return [3.16+.335*u-a*loft,s*y,.207+.363*u+c*loft];
    }
    const edge=Array.from({length:19},(_,j)=>back(j/18,.982,.0003));
    shop.wire(fixed,'carbon',edge,.0028,7,47);
    for(const u of [.264,.496,.724,.946]){
      const points=Array.from({length:11},(_,j)=>back(u,j/10,-.00016));
      shop.wire(fixed,'carbon',points,.00143,5,28);
    }
    const strap=[[3.517,s*.116,.545],[3.497,s*.113,.576],[3.476,s*.11,.586],
      ...[.95,.82,.69,.51,.37,.21,.088,.024].map(t=>back(t,.43+.153*t,.004+.002*sin(t*PI*3)**2)),
      [3.117,s*.062,.225],[3.088,s*.049,.229],[3.066,s*.025,.228]];
    const line=path3(strap,.35);
    const at=(t,v,h)=>{
      const p=line.getPointAt(t),d=line.getTangentAt(t);
      const up=vec(d.z,0,-d.x).normalize();
      const across=vec().crossVectors(d,up).normalize();
      return p.addScaledVector(across,(v-.5)*.043).addScaledVector(up,h).toArray();
    };
    const ns=shop.lite?42:73;
    for(const h of [-.001,.001]){
      shop.add(loose,'lap',surface(ns,4,(t,v)=>at(t,v,h+.00077*sin(PI*v))));
    }
    for(const side of [0,1]){
      const points=Array.from({length:42},(_,j)=>at(j/41,side,.00054));
      shop.wire(loose,'selvedge',points,.00143,6,ns);
    }
    // Cinch at the upper chest, double rail, riveted pull tab and slip bar.
    const pad=(u,v,h)=>back(.677+u/.494,(.098+v)/.184,h+.0046);
    for(const v of [-.0245,.0245]){
      shop.cover(loose,'nickel',pad(0,v,.0031),[.047,.0053,.0065],.002,[0,-angle,0]);
      shop.bolt(loose,pad(.014,v,.006),[-a,0,c],.002);
    }
    for(const u of [-.021,0,.021]){
      shop.rod(loose,u?'edge':'steel',pad(u,-.023,.0033),pad(u,.023,.0033),.0033,.0033,12);
    }
    const belt=path3([[3.092,s*.179,.201],[3.074,s*.148,.218],[3.052,s*.096,.225],[3.046,s*.034,.227]]);
    shop.add(loose,'lap',surface(20,4,(t,v)=>{
      const p=belt.getPointAt(t);p.x+=(v-.5)*.042;p.z+=.0014*sin(PI*v);return p.toArray();
    }));
    shop.cover(loose,'steel',[3.089,s*.164,.209],[.047,.023,.012],.003);
    shop.bolt(loose,[3.089,s*.164,.215],[0,0,1],.0059);
  }
  function katySeat(s){
    const t=17*PI/180,a=sin(t),c=cos(t);
    const back=(u,y,h)=>[2.01+a*u-c*h,s*y,1.01+c*u+a*h];
    shop.wire(fixed,'hidePiping',[back(.056,.169,.032),back(.089,.169,.039),back(.549,.169,.039),back(.595,.17,.03)],.0024,7,42);
    for(const d of [-.024,.024]){
      shop.cover(loose,'nickel',back(.341,.062+d,.055),[.006,.004,.03],.0012,[0,t,0]);
      shop.bolt(loose,back(.341,.062+d,.058),[-c,0,a],.00179,'brass');
    }
    for(const h of [.329,.352]){
      shop.rod(loose,'steel',back(h,.038,.056),back(h,.086,.056),.0026,.0026,14);
    }
    // Existing straps end at the top of the pan. A return over the
    // edge and a bolted lower tab tie them into the aluminium seat.
    shop.add(loose,'lapKhaki',surface(15,5,(u,v)=>back(.619+.019*sin(PI*u),.075+.044*(v-.5),.015+.033*cos(PI*u))));
    shop.cover(loose,'steel',back(.62,.075,-.019),[.009,.053,.019],.002,[0,t,0]);
    shop.bolt(loose,back(.62,.075,-.023),[c,0,-a],.005);
    shop.cover(loose,'nickel',[1.932,s*.198,1.074],[.046,.016,.036],.003);
    shop.bolt(loose,[1.932,s*.206,1.074],[0,s,0],.005);
  }
  return {fixed,loose};
}
