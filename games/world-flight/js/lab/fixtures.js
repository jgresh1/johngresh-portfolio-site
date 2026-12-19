// Most fittings belong to a fixed assembly. Build in that assembly's local
// coordinates so the straps, sockets and reliefs follow it through a section.
import {group,vec,cos,sin,PI,TAU,plaque} from './metal.js';

export function collar(shop,g,path,u,r,kind='steel',long=1.52){
  const p=path.getPointAt(u),a=path.getTangentAt(u).normalize();
  const at=t=>p.clone().addScaledVector(a,t*r).toArray();
  const d=.5*long;
  shop.rod(g,kind,at(-d),at(d),1.27*r,1.27*r,shop.lite?8:13);
  if(!shop.lite)for(const s of [-1,1])
    shop.rod(g,'rubber',at(s*d),at(s*(d+.29)),1.182*r,1.123*r,10);
  return p;
}

// A gland has a threaded body, sealing ferrule and progressively smaller
// strain-relief boot. Its direction is the actual tangent of the connected
// cable, including on the oblique runs through the engine bearers.
export function gland(shop,g,path,r,far=false,ceramic=false){
  const p=path.getPoint(far?1:0),a=path.getTangent(far?1:0).multiplyScalar(far?-1:1);
  const at=t=>p.clone().addScaledVector(a,t*r).toArray();
  const step=(lo,hi,u,v,m,n=12)=>shop.rod(g,m,at(lo),at(hi),u*r,v*r,n);
  step(-.77,.95,2.24,2.23,'dark');
  step(.95,2.15,2.05,2.03,'nickel',8);
  step(2.15,3.66,1.74,1.74,ceramic?'ceramic':'steel');
  step(3.66,5.48,1.76,1.08,'rubber');
  if(!shop.lite)for(let i=0;i<3;i++)step(2.29+i*.438,2.41+i*.438,1.816,1.82,ceramic?'enamel':'alu');
}

export function electricalDetail(shop,g,ad){
  // Folded battery box, pressed stiffeners, a rubber gasket and hold-downs.
  shop.box(g,'rubber',[0,0,.094],[.286,.258,.006]);
  shop.box(g,'forged',[0,0,-.103],[.278,.262,.009]);
  for(const side of [-1,1]){
    const y=.129*side;
    for(const x of [-.108,.108]){
      const k=Math.sign(x)*.101;
      if(side>0)shop.box(g,'alu',[k,.132,-.005],[.019,.008,.245]);
      for(const z of [-.075,.071]){
        shop.box(g,'steel',[k,side*.136,z],[.033,.009,.034]);
        shop.bolt(g,[k,side*.14,z],[0,side,0],.0065);
      }
      shop.box(g,'nickel',[k,side*.133,.121],[.021,.009,.022]);
      shop.bolt(g,[k,side*.092,.131],[0,0,1],.0055,'steel');
    }
    for(const x of [-.078,.078]){
      for(const z of [-.034,.034])shop.bolt(g,[x,y,z],[0,side,0],.0031);
    }
    for(const z of [-.076,-.061,.06,.076])
      shop.box(g,'black',[0,y,z],[.159,.004,.007]);
    for(const x of [-.151,.151]){
      shop.rod(g,'rubber',[x*.88,.065*side,.074],[x,.065*side,.074],.014);
      shop.rod(g,'brass',[x,.065*side,.074],[x*1.06,.065*side,.074],.009,.009,6);
    }
    const s=side*.101;
    shop.rod(g,'nickel',[s,.008,.146],[s,.008,.154],.022,.022,18);
    shop.rod(g,'brass',[s,.008,.167],[s,.008,.176],.015,.014,6);
    shop.box(g,'ceramic',[s,-.029,.132],[.014,.002,.0013]);
    if(side<0)shop.box(g,'ceramic',[s,-.029,.132],[.002,.014,.0014]);
  }
  const n=ad?5:4;
  for(let j=0;j<n;j++){
    const y=(j-.5*(n-1))*.044;
    shop.rod(g,'rubber',[0,y,.117],[0,y,.124],.017,.017,14);
    shop.rod(g,'forged',[0,y,.124],[0,y,.132],.014,.014,8);
    shop.box(g,'dark',[0,y,.132],[.021,.003,.0008],[0,0,-.4+.13*j]);
  }
  if(shop.lite)return;
  // Retaining wire feeds through the clips at both ends of the case.
  for(const x of [-.157,.157]){
    const p=[[x,-.065,.073],[x,-.062,.046],[x,-.041,.026],[x,.041,.026],[x,.062,.046],[x,.065,.073]];
    shop.wire(g,'steel',p,.0032,7,18);
    shop.rod(g,'rubber',[x,-.041,.026],[x,.041,.026],.006);
  }
}

export function receiverDetail(shop,g,ad){
  shop.box(g,'steel',[0,0,.051],[.339,.29,.006]);
  shop.box(g,'black',[0,0,-.048],[.345,.29,.006]);
  for(const side of [-1,1]){
    // Captive cover screws and louvers open onto a dark recess.
    for(const x of [-.157,0,.157])shop.bolt(g,[x,.129*side,.055],[0,0,1],.0048,'alu');
    shop.box(g,'dark',[0,.143*side,.009],[.234,.005,.073]);
    for(const x of [-.155,.155]){
      shop.box(g,'alu',[x,.142*side,.021],[.022,.008,.033]);
      shop.bolt(g,[x,.146*side,.021],[0,side,0],.0048);
    }
    for(let j=0;j<7;j++){
      shop.box(g,'dark',[side*.111,(j-3)*.028,.055],[.043,.013,.002]);
      shop.box(g,'nickel',[side*.111,(j-3)*.028+.005,.056],[.044,.011,.002],[-.29,0,0]);
    }
    for(let s of [-1,1]){
      const x=.135*s;
      shop.rod(g,'rubber',[x,.092*side,-.051],[x,.092*side,-.068],.022);
      shop.rod(g,'alu',[x,.092*side,-.068],[x,.092*side,-.074],.018);
    }
  }
  // Two service connectors on the accessible end and a serial plate.
  for(const y of [-.09,.09]){
    shop.rod(g,'steel',[-.174,y,0],[-.181,y,0],.031,.03,8);
    shop.rod(g,'machined',[-.181,y,0],[-.2,y,0],.024,.024,18);
    shop.rod(g,'dark',[-.2,y,0],[-.201,y,0],.019,.019,18);
    if(!shop.lite)for(let j=0;j<6;j++){
      const p=[y+.011*cos(TAU*j/6),.011*sin(TAU*j/6)];
      shop.rod(g,'brass',[-.2,...p],[-.203,...p],.0023,.0021,6);
    }
  }
  shop.plate(g,plaque(ad?'RECORDER':'RÉCEPTEUR',ad?'TEST   •   DC':'ANTENNE','A    •    B'),[-.1753,0,0],.104,.052,[-1,0,0]);
}

export function pumpDetail(shop,g,ad){
  for(const x of [-.063,.06]){
    for(let j=0;j<7;j++){
      const a=TAU*j/7;
      shop.bolt(g,[x,.036*cos(a),.036*sin(a)],[0,cos(a),sin(a)],.0031,'steel');
    }
  }
  for(let i=0;i<12;i++){
    const a=i*PI/6;
    shop.rod(g,'steel',[-.051,.035*cos(a),.035*sin(a)],[-.017,.035*cos(a),.035*sin(a)],.0023,.0023,6);
  }
  for(const x of [-.083,.061]){
    const s=Math.sign(x);
    shop.rod(g,'cast',[x,0,0],[x+.007*s,0,0],.035,.03,16);
    shop.rod(g,'bronze',[x+.007*s,0,0],[x+.014*s,0,0],.021,.016,8);
    shop.rod(g,'steel',[x+.014*s,0,0],[x+.015*s,0,0],.013,.011,12);
  }
  shop.rod(g,'brass',[.045,0,.036],[.045,0,.045],.016,.016,6);
  shop.rod(g,'nickel',[.045,0,.055],[.045,0,.062],.014,.014,14);
  shop.bolt(g,[.045,0,.069],[0,0,1],.0055);
  // Lockwire, wiring cover and filter bowl visible below the transfer pump.
  shop.box(g,'dark',[.028,-.028,.002],[.031,.024,.042]);
  shop.bolt(g,[.028,-.04,.012],[0,-1,0],.0036);
  shop.bolt(g,[.028,-.04,-.01],[0,-1,0],.0036);
  shop.wire(g,'steel',[[.028,-.042,.012],[.02,-.043,.008],[.02,-.043,-.007],[.028,-.042,-.01]],.00075,5,12);
  if(!ad)return;
  shop.rod(g,'cast',[-.036,0,-.026],[-.036,0,-.041],.021,.025,18);
  shop.rod(g,'bronze',[-.036,0,-.041],[-.036,0,-.057],.024,.019,18);
  shop.rod(g,'steel',[-.036,0,-.057],[-.036,0,-.063],.019,.013,14);
  shop.bolt(g,[-.036,0,-.063],[0,0,-1],.0063,'brass');
}
// Cable sheaves sit tangent to the run at the bend. The same local axes
// locate both cheek plates and their attachment to a real frame station.
export function guides(shop,g,ad,points,side,hull,drums){
  const stations=ad?[3.69,4.01,4.33,4.97,5.29,5.61,5.93,6.39,6.69,7.302,7.909,8.82,9.43,9.735,10.034,10.34]:
                       [2.286,2.493,2.711,2.928,3.122,3.424,3.726,4.028,4.27];
  for(let j=1;j<points.length-1;j++){
    const p=vec(...points[j]),t=vec(...points[j+1]).sub(vec(...points[j-1])).normalize();
    const rad=ad&&p.x>9.8?.0105:.0156;
    const axis=vec(0,1,0).addScaledVector(t,-t.y).normalize();
    const up=vec().crossVectors(t,axis).normalize();
    const c=p.clone().addScaledVector(up,rad+.0029);
    const pt=(a,b=0,z=0)=>c.clone().addScaledVector(axis,a).addScaledVector(t,b).addScaledVector(up,z).toArray();
    const pin=pt(side*.011),clear=ad?'primer':'steel';
    for(const s of [-1,1]){
      shop.rod(g,'brass',pt(.0041*s),pt(.0063*s),rad+.0039,rad+.0039,16);
      shop.rod(g,'iron',pt(.0063*s),pt(.007*s),rad*.79,rad*.765,14);
      shop.rod(g,clear,pt(.0073*s),pt(.009*s),rad*.44,rad*.44,10);
      shop.rod(g,clear,pt(.008*s),pt(.008*s,0,rad*1.26),.0051,.0039,7);
    }
    shop.rod(g,'bronze',pt(-.0042),pt(.0042),rad,rad,18);
    shop.rod(g,'alu',pt(-.011),pt(.011),.0035,.0035,10);
    shop.rod(g,'nickel',pt(-.011,0,rad*1.26),pt(.011,0,rad*1.26),.0044);
    shop.bolt(g,pin,axis.clone().multiplyScalar(side).toArray(),.0037,'nickel');
    if(!shop.lite){
      // The bright steel counterbores are indexed to cable travel.
      drums.push({c,t,axis,up,r:rad*.572,side});
    }
    const saddle=pt(.009*side,0,rad*1.26);
    let foot;
    if(ad&&p.x<3.62)foot=[p.x,side*.175,.18+(p.x-2.6)*.028];
    else if(!ad&&p.x<2.2)foot=[p.x,side*.155,.983];
    else{
      const X=stations.reduce((a,b)=>Math.abs(p.x-a)<Math.abs(p.x-b)?a:b);
      const a=Math.atan2(p.z-hull(X,0)[2],p.y);
      foot=hull(X,a,.019);
    }
    shop.rod(g,clear,saddle,foot,.0043,.007,8);
    shop.rod(g,'steel',pin,foot,.0031,.005,7);
    shop.bolt(g,foot,[0,side,0],.0044,'nickel');
  }
}
