import {group,PI,TAU,cos,sin,around,sample,sides,circular} from './shape.js';
import {bearingStations} from './rotor.js';
import {plaque} from '../lab/metal.js';

// Direction is fixed in engine coordinates on BOTH installations. The
// tank follows the compressor case in the gap between the lower ducts.
const a=-1.354,normal=around(0,1,a),up=around(0,1,a+PI/2);
const point=(x,r,t=0)=>[x,r*cos(a)-t*sin(a),r*sin(a)+t*cos(a)];
const tankAt=(x,r,u=.5)=>around(x,r,a+(u-.5)*.382);
function hotTank(b,g){
  const X=1.061,L=.609;
  // Roughly 25 litres between the inner and outer skins.
  const outline=[[0,.632],[.014,.615],[L-.014,.615],[L,.632],[L,.757],[L-.022,.777],[.022,.777],[0,.757],[0,.632]];
  b.lathe(g,'jacket',outline.map(([x,r])=>[X+x,r]),24,a-.191,.382);
  for(const u of [0,1]){
    b.grid(g,'jacket',3,1,(s,t,j)=>{
      const [x,r]=outline[j],[y,q]=outline[7-j];
      return tankAt(X+x+(y-x)*t,r+(q-r)*t,u);
    });
    b.wire(g,'steel',outline.map(([x,r])=>tankAt(X+x,r,u)),.0039,8);
  }
  for(const x of [1.14,1.576]){
    for(const [mat,r,w]of [['rubber',.779,.05],['steel',.782,.039],['nickel',.784,.025]]){
      b.band(g,mat,x-w/2,x+w/2,r,a-.191,a+.191,18);
    }
    for(const u of [0,1]){
      b.join(g,'steel',tankAt(x,.782,u),tankAt(x,.553,u),.031,.008,[0,-sin(a),cos(a)]);
      b.rod(g,'mag',tankAt(x,.737,u),tankAt(x,.735,u?1.054:-.054),.019);
      b.bolt(g,tankAt(x,.735,u?1.054:-.054),up.map(k=>k*(u?1:-1)),.011);
    }
    for(const u of [.068,.932])b.bolt(g,tankAt(x,.783,u),normal,.008);
  }
  const cap=r=>point(1.468,r,.048);
  for(const [key,r,R,w,n]of [['iron',.767,.786,.044,32],['nickel',.784,.793,.039,24],['fire',.792,.804,.034,14],['cast',.802,.808,.023,6]]){
    b.rod(g,key,cap(r),cap(R),w,w,n);
  }
  b.wire(g,'steel',[cap(.807),point(1.494,.813,.074),point(1.542,.798,.085),point(1.576,.788,.094)],.0024,6);
  b.m.oilName??=plaque('ENGINE OIL','MIL-L-87100','SERVICE   5.15   US GAL');
  b.cover(g,'steel',point(1.289,.779),[.198,.014,.107],.004,[a,0,0]);
  b.plate(g,b.m.oilName,point(1.289,.7865),.188,.091,normal,up);
  for(const s of sides)for(const d of sides)b.bolt(g,point(1.289+.084*s,.786,.037*d),normal,.0037);
  // Two fittings in the aft bulkhead. The pickup is below the return.
  for(const s of sides){
    const f=x=>point(x,.688-.045*s,.062*s);
    b.rod(g,'cast',f(1.666),f(1.681),.028,.027);
    b.rod(g,'steel',f(1.681),f(1.692),.023,.023,6);
  }
}
function oilPump(b,g,lid,inside){
  const X=1.861,p=(x,r,u=0)=>point(X+x,r,u);
  b.cover(g,'cast',p(0,.621),[.232,.141,.189],.019,[a,0,0]);
  for(const w of [-.069,0,.069])b.cover(g,'steel',p(w,.617),[.031,.164,.199],.009,[a,0,0]);
  b.rod(g,'iron',p(0,.68),p(0,.708),.086,.093,24);
  b.cover(g,'machined',p(0,.706),[.242,.023,.17],.01,[a,0,0]);
  b.cover(g,'iron',p(0,.721),[.199,.011,.115],.005,[a,0,0]);
  b.cover(lid,'forged',p(0,.739),[.242,.056,.17],.012,[a,0,0]);
  for(let k=-2;k<3;k++)b.cover(lid,'mag',p(k*.031,.768),[.012,.011,.119],.003,[a,0,0]);
  for(const s of sides)for(const n of [-1,0,1]){
    b.bolt(g,p(n*.101,.717,.069*s),normal,.0072);
    b.bolt(lid,p(n*.101,.767,.069*s),normal,.0072);
  }
  const base=group(inside,'Pressure stage',...p(0,.741));base.rotation.x=a;
  const gears=sides.map((s,i)=>{
    const gear=group(base,i?'Idler':'Drive pinion',s*.04,0,0);
    const pt=r=>[0,r,0];
    b.rod(gear,'steel',pt(-.013),pt(.011),.035,.035,32);
    b.rod(gear,'machined',pt(.01),pt(.013),.034,.034,32);
    b.rod(gear,'bronze',pt(.013),pt(.016),.018,.018,24);
    b.rod(gear,'edge',pt(.015),pt(.019),.01,.01,6);
    circular(16,t=>b.box(gear,'nickel',[.039*cos(t),0,.039*sin(t)],[.01,.024,.0064],[0,-t,0]));
    circular(6,t=>b.rod(gear,'dark',[.026*cos(t),.012,.026*sin(t)],[.026*cos(t),.0135,.026*sin(t)],.0048,.0044,9));
    return gear;
  });
  return gears;
}


// Separate covers withdraw only in the oil study. The visible pleats
// and tube bundle use the same centres and flanges as the outer cans.
function canisters(b,g,lid,inside){
  for(const cooler of [false,true]){
    const x=cooler?2.498:2.137,L=cooler?.151:.097,R=cooler?.082:.065;
    const p=(dx,r=0,t=0)=>point(x+dx,.686+r,t);
    const at=(dx,r,t)=>p(dx,r*cos(t),r*sin(t));
    b.rod(g,'iron',p(0,-.123),p(0,-.034),.057,.064,18);
    for(const j of sides){
      b.rod(g,'forged',p(L*j),p((L+.014)*j),R+.006,R+.006,32);
      b.rod(g,'steel',p((L+.013)*j),p((L+.017)*j),R,R,32);
      b.rod(g,'cast',p((L+.017)*j),p((L+.024)*j),R*.732,R*.612,32);
      b.rod(g,'mag',p((L-.017)*j),p(L*j),R-.005,R,32);
      circular(10,a=>b.bolt(g,at(j*(L+.017),R*.873,a),[j,0,0],.0053));
      b.rod(g,'steel',p((L+.023)*j),p((L+.039)*j),.023,.021,12);
    }
    const skin=(grp,from)=>b.grid(grp,'titanium',1,b.lite?10:24,(u,v)=>at((u*2-1)*L,R,from+v*PI));
    skin(g,PI/2);skin(lid,-PI/2);
    for(const j of sides){
      const dx=j*L*.667;
      b.rod(lid,'nickel',p(dx),p(dx+.012),R+.003,R+.003,32);
    }
    if(cooler){
      for(let i=-3;i<=3;i++){
        const r=.059-.002*i*i;
        b.rod(inside,'copper',p(-L,r,i*.017),p(L,r,i*.017),.0083,.0083,10);
      }
      b.rod(inside,'bronze',p(-L),p(L),.055,.055,32);
      for(let j=-2;j<=2;j++){
        b.rod(inside,'steel',p(j*.045),p(j*.045+.005),.073,.073,26);
      }
      for(const d of sides){
        const A=p(.113*d,0,-.066),B=p(.113*d,0,-.105);
        b.rod(g,'cast',A,B,.021);
        b.rod(g,'brass',B,p(.113*d,0,-.12),.018,.018,6);
      }
    }else{
      b.rod(inside,'bronze',p(-L),p(L),.044,.044,30);
      b.grid(inside,'cream',1,90,(u,v,i,j)=>at((u*2-1)*(L-.016),j%2?.044:.057,TAU*v));
      b.rod(inside,'brass',p(-.005),p(.005),.058,.058,48);
    }
  }
}
export function oilKit(b,parent,tracer){
  const body=group(parent,'J58 lubrication'),lid=group(body,'Oil service covers'),inside=group(body,'Oil circuit section');
  hotTank(b,body);
  const wheels=oilPump(b,body,lid,inside);
  canisters(b,body,lid,inside);
  const supply=tracer(b,inside,'Oil feed',0xffb137),scavenge=tracer(b,inside,'Scavenge return',0x48d4d3);
  const bypass=tracer(b,inside,'Filter bypass',0xff6145),filtered=tracer(b,inside,'Filtration',0xffca43);
  const pipe=(pts,r,flow=supply,where=body,count=1)=>{
    b.loom(where,flow===scavenge?'steel':'nickel',pts,r,count,flow===scavenge?'nickel':'brass');
    flow.path(pts,r*1.18,Math.max(.07,r*16));
  };
  // Pickup and pump outlet. Additional lines on the return side lead
  // into a separate scavenge stage and the top of the reservoir.
  pipe([point(1.69,.733,-.062),point(1.713,.733,-.062),point(1.729,.687,-.041),point(1.757,.669,-.041)],.009);
  pipe([point(1.967,.673,-.034),point(1.991,.673,-.034),point(2.004,.686),point(2.012,.686)],.008);
  pipe([point(2.262,.686),point(2.285,.686),point(2.297,.686),point(2.316,.686)],.009);
  pipe([point(1.752,.645,.044),point(1.73,.644,.044),point(1.709,.643,.062),point(1.691,.643,.062)],.009,scavenge);
  pipe([point(2.005,.686),point(2.007,.736),point(2.046,.781),point(2.22,.781),point(2.284,.751),point(2.285,.686)],.0069,bypass);
  filtered.path([point(2.003,.686),point(2.04,.731),point(2.072,.748),point(2.209,.748),point(2.241,.731),point(2.284,.686)],.0062,.109);
  // JP-7 fuel connections run to a head on the engine fuel manifold.
  b.cover(body,'cast',point(2.416,.568,-.131),[.38,.062,.041],.012,[a,0,0]);
  for(const d of sides){
    const X=2.498+.113*d;
    b.loom(body,'bronze',[point(X,.686,-.114),point(X,.679,-.141),point(X-.017,.629,-.15),point(X-.023,.587,-.132)],.0086,1);
  }
  const feed=x=>point(x,.608,.156),back=x=>point(x,.607,-.063);
  // Rings are fixed. Keep the jet tips off the moving balls. Routes
  // share junction coordinates with the two longitudinal manifolds.
  for(const x of bearingStations){
    const jet=r=>point(x+.024,r,.043);
    const pick=r=>point(x-.021,r,-.028);
    for(const [f,material]of [[jet,'brass'],[pick,'steel']]){
      b.rod(inside,material,f(.148),f(.188),.009,.014,13);
      b.rod(inside,'nickel',f(.182),f(.21),.016,.016,6);
      b.rod(inside,'mag',f(.208),f(.239),.014,.011,16);
    }
    // A collector under the outer race seals to the scavenge line.
    b.rim(inside,'iron',x-.039,.156,.022,.078,16,a-.431,.431);
    b.rim(inside,'nickel',x-.03,.16,.006,.06,20,a-.391,.33);
    b.rod(inside,'cast',pick(.152),pick(.176),.016,.012,16);
    b.rod(inside,'nickel',jet(.133),jet(.154),.004,.008,14);
    supply.path([jet(.144),jet(.132),point(x+.009,.114,.035)],.0025,.019);
    for(const t of [a-.475,a-.065,a+1.868]){
      const f=r=>around(x-.028,r,t);
      b.bolt(inside,f(.148),around(0,1,t),.005);
    }
    pipe([feed(x),point(x+.024,.535,.156),point(x+.024,.349,.116),point(x+.024,.271,.059),jet(.226)],.007,supply,inside,3);
    pipe([pick(.227),point(x-.021,.281,-.028),point(x-.021,.393,-.057),point(x-.021,.542,-.063),back(x)],.009,scavenge,inside,3);
    b.bead(inside,'brass',feed(x),.019);
    b.bead(inside,'cast',back(x),.021);
    b.rim(inside,'mag',x-.028,.145,.012,.056,54,a+1.761,TAU-2.091);
    b.rim(inside,'nickel',x-.022,.148,.006,.01,54,a+1.761,TAU-2.091);
  }
  // Saddle brackets carry both long pipes around the outside of the
  // compressor and turbine. Their split caps stay with the lines.
  for(const x of [1.819,2.105,2.437,2.791,3.178,3.447]){
    b.band(inside,'steel',x-.013,x+.013,.59,a-.146,a+.284,11);
    for(const [c,t] of [[feed(x),.156],[back(x),-.063]]){
      b.join(inside,'mag',point(x,.567,t),point(x,.604,t),.023,.026,up);
      b.rod(inside,'steel',[x-.012,c[1],c[2]],[x+.012,c[1],c[2]],.014,.014,16);
      b.bolt(inside,point(x,.621,t),normal,.0056);
    }
  }
  const [x1,x2,x3]=bearingStations;
  const tee=feed(2.724);
  pipe([point(2.682,.686),point(2.715,.686),point(2.747,.664,.067),point(2.748,.626,.132),tee],.009,supply,inside);
  pipe([tee,feed(x2),feed(2.3),feed(x1)],.009,supply,inside,4);
  pipe([tee,feed(3.001),feed(3.322),feed(x3)],.009,supply,inside,4);
  pipe([back(x3),back(3.136),back(x2),back(2.151),back(1.938),point(1.936,.615,-.089)],.0105,scavenge,inside,7);
  pipe([back(x1),back(1.783),point(1.794,.614,-.088)],.009,scavenge,inside,0);
  return {body,inside,lid,wheels,supply,scavenge,filtered,bypass,update(e,v,section,near,spread){
    const view=v.mode==='engine'&&v.oiling,o=e.lube;
    body.visible=!!view||section!==2&&!(v.service&&v.mode==='engine')&&(section!==1||!near||spread>.002);
    if(!body.visible)return;
    body.position.y=spread*1.61;
    inside.visible=!!view;lid.visible=!view;
    if(!view)return;
    wheels[0].rotation.y=o.phase;wheels[1].rotation.y=PI/16-o.phase;
    const strength=.16+.84*Math.min(1,o.feed*5);
    supply.update(o.delivery,strength);
    filtered.update(o.delivery,strength*(1-o.relief));
    scavenge.update(o.recovery,.16+.84*Math.min(1,o.returned*5));
    bypass.update(o.delivery,o.relief*strength);
  }};
}
