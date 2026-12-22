// The two port rings sit outside the inlet throat. A shield turns in
// front of each port, uniformly around the circumference. Opening areas,
// not the external louvers, follow the inlet controller. Port pitch and
// fastener counts are estimated from published schematic views.
import {vec,group,sides,PI,mix,around,sample,at,rigidNose,lipShift} from './shape.js';
export const throat=[[0,.759],[.021,.749],[.067,.744],[.344,.733],[.716,.697],[1.023,.689],[1.262,.693],
  [1.361,.689],[1.672,.679],[1.682,.678],[2.38,.656],[2.894,.627],[3.372,.604],[3.583,.595],[3.661,.589],[3.815,.581]];
const holes=[[1.361,1.672],[3.372,3.583]];
const bore=(x,a,d=0)=>around(x,at(x,throat)+d,a);
function shutter(b,g,s,aft,start){
  const [x,end]=holes[+aft];
  // The rear gate and joints use the straight engine datum. Do not
  // apply the nose bend to the *local* coordinates of the ram barrel.
  const fixed=aft?group(g,'Aft bypass mounting'):rigidNose(g,s,'Forward bypass mounting');
  fixed.userData.inlet=true;
  const basket=group(fixed,aft?'Aft bypass':'Forward bypass');
  const pitch=PI/(aft?10:12),n=b.lite?2:4;
  const window=.431*pitch;
  for(let k=0;k<(aft?10:12);k++){
    const a=start+(k+.5)*pitch;
    const slot=(g,m,t0,t1,d0,d1)=>{
      b.grid(g,m,2,n,(u,v)=>bore(mix(x,end,u),a+mix(t0,t1,v),mix(d0,d1,u)));
    };
    // Looking into the duct, the space behind a port is hollow.
    for(const j of sides){
      const h=t=>a+j*(.5*window+.023*t);
      slot(fixed,'duct',j*window*.5,j*pitch*.5,0,0);
      b.grid(fixed,'machined',2,2,(u,v)=>bore(mix(x,end,u),h(v),v*.026));
      b.grid(fixed,'titanium',2,n,(u,v)=>bore(mix(x,end,u),mix(h(1),a+j*pitch*.5,v),.026));
      b.grid(basket,'steel',2,1,(u,v)=>bore(mix(x-.006,end+.006,u),a+j*(window*.5+.002),.031+.009*v));
    }
    slot(basket,'mag',-.5*window-.003,.5*window+.003,.031,.031);
    slot(basket,'pressed',-.5*window-.003,.5*window+.003,.04,.04);
    if(b.micro){
      for(const X of [x+.021,end-.023])for(const d of sides){
        const v=a+d*.36*window;
        b.bolt(basket,bore(X,v,.04),around(0,1,v),.0063);
      }
    }
    if(!aft){
      const r=a+pitch*.5;
      const P=(X,d=0)=>around(X,at(X,throat)+.079+d,r);
      const path=[P(1.269,-.017),P(1.344),P(1.675),P(1.831,.024),P(2.06,.056)];
      b.wire(fixed,'heat',path.slice(0,4),.019,8,11);
      b.line(g,'titanium',path.slice(3),.017);
      for(const X of [1.363,1.662])b.rod(fixed,'steel',P(X-.009),P(X+.016),.026);
    }
  }
  for(const X of [x,end]){
    const dir=X===x?-1:1;
    b.grid(fixed,'steel',1,46,(u,v)=>bore(X,start+PI*v,u*.03));
    b.grid(fixed,'mag',1,46,(u,v)=>bore(X+dir*.016,start+PI*v,mix(.011,.081,u)));
    b.rim(fixed,'titanium',X+(dir<0?-.032:0),at(X,throat)+.085,.018,.032,54,start,PI);
    b.rim(basket,'machined',X-.007,at(X,throat)+.051,.019,.014,52,start,PI);
    if(!b.lite)for(let i=0;i<22;i++){
      const a=start+(i+.5)*PI/22;
      b.rod(fixed,'nickel',bore(X,a,.084),bore(X,a,.091),.0074,.0069,6);
    }
  }
  // Hydraulic cylinder and its sliding rod meet the rotating drive pin.
  const middle=mix(x,end,.54),A=start+PI*.528,r=at(middle,throat)+.128,travel=.602;
  const pin=around(middle,r,A),foot=around(middle,r,A+travel);
  const base=group(fixed,'Bypass hydraulic ram',...foot),slide=group(fixed,'Bypass piston',...pin);
  const shaft=(root,m,a,c,s)=>b.rod(root,m,[0,0,a],[0,0,c],s,s,14);
  const span=2*r*Math.sin(travel*.5);
  shaft(base,'mag',.01,.681*span,.028);shaft(base,'nickel',.626*span,.695*span,.034);
  shaft(base,'brass',.111*span,.146*span,.031);
  shaft(slide,'machined',0,.56*span,.016);
  b.bead(fixed,'forged',foot,.035);
  b.rod(basket,'mag',bore(middle,A,.034),pin,.036,.031,12);
  b.bead(slide,'steel',[0,0,0],.034);
  for(const h of [-.034,.034])b.rod(basket,'nickel',pin,around(middle+h,r,A),.013);
  b.rod(fixed,'cast',foot,bore(middle,A+travel,.029),.036);
  const offset=(p,a)=>[p[0]+a,p[1],p[2]];
  const port=around(middle-.093,r,A+travel);
  b.rod(fixed,'steel',offset(foot,.018),port,.026);
  for(const d of sides)b.loom(fixed,d===1?'nickel':'bronze',[offset(foot,-.042),around(middle-.056,r+.023,A+.058*d+travel+.007),
    around(x+.017,r+.019,A+travel+.029+d*.099),around(x-.053,r,A+travel+.029+d*.099),bore(x-.072,A+travel+.029+d*.099,.048)],.008,1);
  return state=>{
    const angle=(aft?state.aft:state.door)*pitch*.496;
    basket.rotation.x=angle;
    slide.position.set(...around(middle,r,A+angle));
    // Both groups are in the local inlet frame, including in Engine view.
    slide.quaternion.setFromUnitVectors(zAxis,delta.copy(base.position).sub(slide.position).normalize());
    base.quaternion.setFromUnitVectors(zAxis,delta.negate());
  };
}
const delta=vec(),zAxis=vec(0,0,1);
export function diffuser(b,g,s,start,n){
  const gates=[];
  const arc=(s,k)=>s+PI*k;
  for(let j=1;j<throat.length;j++){
    const [x]=throat[j-1],[X]=throat[j];
    if(holes.some(row=>x===row[0])){
      gates.push(shutter(b,g,s,x>3,start));continue;
    }
    b.grid(g,'duct',1,n,(u,v)=>{
      const U=mix(x,X,u),a=arc(start,v);
      const pt=bore(U,a);pt[0]+=lipShift(a,U);
      return pt;
    });
    if(j>=5)b.grid(g,'mag',1,n,(u,v)=>bore(mix(x,X,u),arc(start,v),.012));
  }
  return e=>{for(const gate of gates)gate(e)};
}

// Half-cylinders of the pressure spike, including a recessed slotted belt.
// The display divides the near side at the same meridian as the duct.
const profile=[[-1.504,.003],[-1.47,.015],[-1.379,.042],[-.524,.266],[.06,.421],[.328,.491],[.49,.523],[.616,.531],
  [.69,.528],[.737,.508],[.741,.426],[.71,.388]];
const slotR=x=>at(x,profile);
export function spikeSkin(b,g,start){
  const near=.276,far=.53;
  b.lathe(g,'spike',[...profile.slice(0,5),[near,slotR(near)]],74,start,PI);
  b.lathe(g,'spike',[[far,slotR(far)],...profile.slice(7)],74,start,PI);
  b.lathe(g,'bleed',[[-1.525,0],[-1.52,.006],[-1.509,.008],[-1.427,.031]],32,start,PI);
  b.lathe(g,'joint',[[near,slotR(near)-.015],[.328,.476],[.49,.508],[far,slotR(far)-.015]],72,start,PI);
  const rows=9,cols=b.lite?24:46;
  for(let k=0;k<rows;k++){
    const A=mix(near,far,k/rows),B=mix(near,far,(k+1)/rows),w=(B-A)*.235;
    b.lathe(g,'spike',[[A,slotR(A)],[B-w,slotR(B-w)]],88,start,PI);
    for(let j=0;j<cols;j++){
      const arc=PI/cols,q=start+arc*(j+(k%2?.11:.55));
      b.grid(g,'mag',1,1,(u,v)=>around(B-w*u,slotR(B-w*u)-.0004,q+arc*.187*v));
    }
    b.grid(g,'bleed',1,84,(u,v)=>around(B,slotR(B)-.014*u,start+PI*v));
  }
  b.lathe(g,'bleed',[[.532,.53],[.67,.535],[.693,.529]],79,start,PI);
  for(let k=0;k<6;k++)b.rim(g,'joint',.541+k*.022,.533+k*.00049,.006,.011,71,start,PI);
  b.lathe(g,'mag',[[near,slotR(near)-.016],[-.6,.218],[-1.36,.027],[-1.45,.009]],64,start,PI);
  for(const x of [-.86,-.49,-.146,.237,.581]){
    const r=slotR(x)-.011;
    b.rim(g,'titanium',x,r,.022,.018,63,start,PI);
    b.rim(g,'steel',x-.008,r-.022,.008,.037,62,start,PI);
    if(b.micro)for(let j=0;j<12;j++)b.bolt(g,around(x+.017,r-.011,start+(j+.5)*PI/12),[1,0,0],.005);
  }
  for(let j=0;j<6;j++){
    const a=start+(j+.516)*PI/6;
    b.wire(g,'mag',sample(15,u=>{
      const x=mix(-1.28,.585,u);return around(x,slotR(x)-.03,a);
    }),.009);
  }
}


export function translator(b,moving,fixed){
  // Both spherical end fittings are centred on the inlet. The ram remains
  // inside its sleeve at either end of the 26-inch translation.
  const layer=(g,m,L,R,a,c=a,N=30)=>b.rod(g,m,[L,0,0],[R,0,0],a,c,N);
  layer(moving,'mag',-.866,-.828,.157,.171);
  layer(moving,'forged',-.83,-.665,.12,.064);
  layer(moving,'machined',-.692,.674,.047);
  layer(moving,'steel',-.707,-.677,.063);
  layer(fixed,'cast',.31,1.482,.084);
  layer(fixed,'titanium',1.477,1.928,.101,.067);
  layer(fixed,'mag',1.892,2.176,.059);
  layer(fixed,'duct',2.173,3.817,.06,.101);
  for(const [x,r]of [[.31,.092],[.33,.094],[.477,.098],[1.106,.094],[1.38,.105],[1.751,.098]]){
    layer(fixed,'nickel',x,x+.023,r);
    layer(fixed,'joint',x-.004,x,r-.006);
  }
  for(const s of sides){
    const route=(x,y,z)=>[x,s*y,z];
    layer(fixed,'brass',s<0?.52:1.326,s<0?.551:1.361,.102);
    b.loom(fixed,'bronze',[route(.537,.089,.006),route(.587,.155,.012),route(.804,.156,.023),
      route(1.863,.156,.032),route(2.197,.114,.076),route(2.356,.102,.117)],.008,5);
    b.loom(fixed,'steel',[route(1.346,.091,-.011),route(1.373,.163,-.053),
      route(1.787,.161,-.053),route(2.254,.141,-.064),route(2.484,.107,-.131)],.011,3);
    b.rod(fixed,'mag',route(.876,.07,0),route(.876,.337,0),.022);
  }
  for(let j=0;j<8;j++){
    const a=PI*j*.25;
    b.bolt(moving,around(-.827,.139,a),[1,0,0],.009);
    b.rod(fixed,'mag',around(1.79,.057,a),around(1.949,.258,a),.019,.021);
    b.rod(fixed,'titanium',around(2.63,.049,a),around(2.63,.173,a),.022,.019);
    b.rod(fixed,'steel',around(3.67,.077,a),around(3.67,.142,a),.017,.015);
  }
}

