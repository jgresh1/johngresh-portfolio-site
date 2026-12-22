import {pumpPad} from './drive.js';
import {PI,TAU,group,mix,sin,cos,sample,around,circular,sides,rad,nacelle,podGroup} from './shape.js';

// Engine mounts, keel rails and detachable cradle. The outer longerons
// meet the wing carry-through at the three deep frames. Canted intake
// stations are bent with the duct by curveBay before the mesh is packed.
export function basket(b,g){
  const stations=[.335,1.246,2.592,3.747,5.783,7.384,8.871,9.747,10.123];
  for(const [j,x]of stations.entries()){
    const r=rad(x)-.026,deep=x===3.747||x===5.783||x===8.871;
    const w=deep?.074:.037,R=r-(deep?.067:.034);
    b.rim(g,'mag',x-w*.5,r,r-R,w*.063,80);
    b.rim(g,'titanium',x-w*.5,r+.013,.018,w,94);
    b.rim(g,deep?'steel':'mag',x-w*.5,R+.012,.014,w*.892,84);
    b.rim(g,'mag',x+w*.44,r,r-R,w*.06,80);
    if(deep){
      b.rim(g,'seal',x-.014,r+.014,.015,.019,96);
      circular(12,a=>{
        const A=around(x,r-.008,a),B=around(x,R-.026,a);
        b.rod(g,'steel',A,B,.024);
        b.rod(g,'nickel',B,around(x,R-.035,a),.014,.013,6);
        for(const d of sides)b.rod(g,'cast',around(x-.013,r-.008,a+d*.061),B,.008);
      },.5);
    }
    if(b.micro)circular(deep?52:26,a=>{
      b.rod(g,'steel',around(x+w*.5-.006,r-.022,a),around(x+w*.5+.004,r-.022,a),.0066,.006,6);
    });

    if(j>0)for(const t of sides){
      const service=t<0&&x===5.783,L=4.179,H=5.048,angle=.235;
      const at=(X,d,a)=>around(X,rad(X)-d,t*PI/2+a);
      for(const [a,c] of service?[[stations[j-1],L],[H,x]]:[[stations[j-1],x]]){
        const q=(v,d,e)=>at(mix(a,c,v),d,e);
        b.grid(g,'titanium',5,1,(u,v)=>q(u,.036,(v-.5)*.074));
        b.grid(g,'mag',5,1,(u,v)=>q(u,.031+.048*v,0));
        b.grid(g,'steel',5,1,(u,v)=>q(u,.079,(v-.5)*.034));
      }
      if(!service)continue;
      // Route the keel around the starter socket with two curved end
      // frames joined to matching longitudinal rails on either side.
      for(const X of [L,H]){
        const edge=(u,v,d)=>at(X+v,d,(u*2-1)*angle);
        b.grid(g,'mag',24,1,(u,v)=>edge(u,0,.019+.061*v));
        b.grid(g,'forged',24,1,(u,v)=>edge(u,(v-.5)*.042,.019));
        b.grid(g,'steel',24,1,(u,v)=>edge(u,(v-.5)*.027,.079));
      }
      for(const side of sides){
        const edge=(u,d,a)=>at(mix(L,H,u),d,side*(angle+a));
        b.grid(g,'mag',8,1,(u,v)=>edge(u,.014+.044*v,0));
        b.grid(g,'forged',8,1,(u,v)=>edge(u,.014,(v-.5)*.047));
        b.grid(g,'steel',8,1,(u,v)=>edge(u,.058,(v-.5)*.021));
      }
    }
  }
  for(const t of sides){
    const a=t===1?0:PI;
    for(const h of sides){
      const angle=a+.174*h;
      const beam=sample(23,u=>{const x=mix(.424,8.838,u);return around(x,rad(x)-.046,angle)});
      b.wire(g,'titanium',beam,.014,7,25);
      b.wire(g,'mag',beam.map(p=>around(p[0],rad(p[0])-.024,angle)),.011,7,25);
    }
    for(const x of [1.246,2.592,3.747,5.783,7.384,8.871]){
      const r=rad(x)-.035;
      b.cover(g,'forged',[x,r*t,0],[.172,.034,.217],.009);
      b.box(g,'cast',[x,(r-.023)*t,0],[.146,.016,.201]);
      for(const d of sides){
        const pin=[x,(r-.082)*t,.074*d];
        b.rod(g,'iron',[x,(r-.03)*t,.074*d],pin,.032);
        b.rod(g,'machined',pin,[x,(r-.094)*t,.074*d],.023,.022,6);
        for(const dx of sides)b.rod(g,'steel',[x,(r-.055)*t,.074*d],around(x+.127*dx,r-.026,a+t*d*.146),.012);
      }
    }
  }
}
// Accessory pads all refer to the same station numbers as the service
// connections. Each exposed line ends at a flare nut, flange or motor.
export function fuelMeter(b,g,s){
  const [x,L,r,y,z]=[5.105,.178,.071,.68,-.198];
  const boss=podGroup(g,s,'Fuel metering connection');
  const f=(d,Y=0,h=0)=>[x+d,-s*(y+Y),z+h];
  const caseY=.48;
  b.cover(boss,'forged',f(0,-r*.684),[L+.011,r*.719,r*1.659],.009);
  b.rod(boss,'iron',f(0,-r*.473),[x,-s*caseY,z],r*.615,r*.676,18);
  b.rod(boss,'cast',f(-L*.497),f(L*.498),r,r,22);
  for(const d of sides){
    b.rod(boss,'mag',f(d*.457*L),f(d*.514*L),r*1.063,r*1.047,24);
    b.rod(boss,'steel',f(d*.5*L),f(d*.548*L),r*.818,r*.747,20);
    b.rod(boss,'mag',f(d*.544*L),f(d*.557*L),r*.553,r*.52,22);
    if(b.micro)circular(10,a=>b.bolt(boss,f(d*.514*L,.919*r*cos(a),.919*r*sin(a)),[d,0,0],.0056));
  }
  for(let i=0;i<7;i++){
    const X=(i-3)*L*.099;
    b.rod(boss,'mag',f(X),f(X+.008),r*1.029,r*1.029,20);
  }
  b.rod(boss,'steel',f(0,.055),f(0,.111),.058);
  b.rod(boss,'brass',f(0,.109),f(0,.12),.053,.053,6);
  return nacelle(s,x,-s*(y+.119),z);
}

export function hydraulicEnds(b,g,s,link){
  // Manifold at the forward bulkhead, bellcranks on the forward and
  // aft port rings, feed pair on the inboard face of the cowl.
  const P=(x,y,z)=>nacelle(s,x,-s*y,z);
  const a=P(4.071,.712,0);
  b.cover(g,'mag',a,[.138,.098,.222],.021);
  for(const d of sides){
    const p=P(4.067,.711,.062*d);
    const end=P(1.36,.771,.099*d);
    link([p,P(3.665,.768,.109*d),P(3.338,.858,.044*d+.009),P(3.119,.86,.025*d+.013),P(2.688,.852,.028*d+.018),
      P(2.243,.797,.123*d),P(1.713,.814,.115*d),end],.011,'titanium',9);
    const zFeed=d>0?-.091:-.249;
    link([pumpPad(s,d,true),P(3.094,d>0?.859:.827,zFeed),P(3.313,d>0?.861:.834,zFeed),
      P(3.585,d>0?.85:.818,zFeed),P(3.817,.848,zFeed*.773),P(4.054,.809,.061*d),p],.009,d>0?'nickel':'bronze',4);
    b.rod(g,'brass',P(1.357,.77,.1*d),P(1.418,.77,.1*d),.021,.024,6);
    const aft=P(3.429,.681,.123*d);
    link([P(3.665,.768,.109*d),P(3.539,.749,.109*d),aft],.009,'steel',0);
    for(const [x,y,z]of [[1.421,.76,.099*d],[3.413,.689,.112*d]]){
      const pin=P(x+.149,y,z),foot=P(x+.01,y,z);
      b.rod(g,'mag',foot,pin,.029,.038);
      b.rod(g,'machined',pin,P(x+.183,y,z),.031);
      b.rod(g,'steel',P(x+.174,y,z),P(x+.231,y,.015*d),.013);
      b.bead(g,'cast',P(x+.231,y,.015*d),.021);
    }
    // Main gear takeoff at the aft face of the wheel bay.
    const z=.113+.059*d;
    b.rod(g,'steel',[23.253,s*1.48,z],[23.297,s*1.48,z],.026,.024,6);
  }
  const y=-s*.055;
  const tip=nacelle(s,8.872,y,.878);
  b.rod(g,'mag',nacelle(s,8.872,y,.824),nacelle(s,8.872,y,.939),.051,.061,16);
  b.rod(g,'steel',tip,nacelle(s,8.662,y,.883),.023);
  b.rod(g,'nickel',nacelle(s,8.662,y,.883),nacelle(s,8.594,y,.887),.032);
}
