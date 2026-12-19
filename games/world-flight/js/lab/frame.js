// Structure in airframe coordinates. The profile and hinge stations are shared
// with the Blender meshes. Internal stations are illustrative unless documented.
import * as T from 'three';
import {vec,mix,TAU,sin,cos,PI,group,surface,rings,plaque} from './metal.js';
import {ad1HW,ad1_BOT,ad1_TOP,katyHW,katy_BOT,katy_TOP} from './stations.js';
import {ductAt} from './layout.js';
import {stage,finalGear} from './reduction.js';
import {spindle} from './pivot-mount.js';

export function curve(keys) {
  const slope=(a,b)=>(keys[b][1]-keys[a][1])/(keys[b][0]-keys[a][0]);
  const d=keys.map((q,i)=>{
    if(!i)return slope(0,1);
    if(i===keys.length-1)return slope(i-1,i);
    const a=slope(i-1,i),b=slope(i,i+1);
    return a*b>0?mix(a,b,(q[0]-keys[i-1][0])/(keys[i+1][0]-keys[i-1][0])):0;
  });
  return x=>{
    x=Math.min(keys.at(-1)[0],Math.max(keys[0][0],x));let i=0;
    while(i<keys.length-2&&x>keys[i+1][0])i++;
    const l=keys[i],r=keys[i+1],w=r[0]-l[0],f=(x-l[0])/w;
    return mix(l[1],r[1],f*f*(3-2*f))+w*f*(1-f)*((1-f)*d[i]-f*d[i+1]);
  };
}
const adShape=curve([[0,2],[1,2],[2.2,2.15],[5,2.25],[7.5,2.2],[9.5,2.05],[11.09,2]]);
const axis=(a,n)=>Math.sign(a)*Math.abs(a)**n;
export function profile(ad){
  const half=curve(ad?ad1HW:katyHW),bot=curve(ad?ad1_BOT:katy_BOT),top=curve(ad?ad1_TOP:katy_TOP);
  return (x,a,shrink=0)=>{
    const r=half(x),u=!ad&&x<.256?1.247+r*1.015:top(x),b=!ad&&x<.256?1.247-r*1.015:bot(x);
    const n=2/(ad?adShape(x):2+.35*Math.max(0,Math.min(1,(x-.5)/1.2))*Math.max(0,Math.min(1,(4.4-x)/1.2)));
    return [x,(r-shrink)*axis(cos(a),n),(b+u)*.5+((u-b)*.5-shrink)*axis(sin(a),n)];
  };
}
// Wing section coordinates, including washout on the oblique wing and
// the raised intake shoulder and upturned trailing edge on the delta.
function section(ad,y) {
  const s=Math.abs(y);
  if(ad){
    const eta=s/4.9,c=(1.3-.83*eta)*(eta>.93?Math.sqrt(1-((eta-.93)/.07)**2):1);
    const a=PI/90*(1-eta);
    return (t,k)=>{
      const b=1-t;
      const yc=t<.6?.03/.36*(1.2*t-t*t):.03/.16*(-.2+1.2*t-t*t);
      const yt=.6*(t<=.4 ? .197936*Math.sqrt(t)+.046525*t-.313653*t*t+.099823*t*t*t : .002+.315*b-.233333*b*b-.032407*b*b*b);
      const z=c*(yc+k*yt);
      return [5.965+(t-.25)*c*cos(a)+z*sin(a),y,.925-(t-.25)*c*sin(a)+z*cos(a)];
    };
  }
  const le=1.4025+1.453*(s-.516)+.42*(1-Math.sqrt(1-(Math.max(0,s-2.3)/.28)**2));
  const te=4.1225+.514*(s-.715)-.10*(1-Math.sqrt(1-(Math.max(0,s-2.4)/.18)**2));
  const c=te-le,tc=.10-.015*s/2.58;
  return (t,k)=>{
    const x=le+t*c,u=Math.min(1,Math.max(0,(x-1.49)/.36));
    const blend=.17*Math.max(0,(.9-s)/.6)**2.2*Math.sin(PI*t**.75)**1.2*u*u*(3-2*u);
    const full=10*(.2969*Math.sqrt(t)-.126*t-.3516*t*t+.2843*t**3-.1036*t**4)*tc*c;
    const a=Math.max(0,t-.7)/.3;
    return [x,y,.985+.3*tc*c-.035*(s/2.58)**2+.012*c*a*(1-.5*a)+full*(.2+.5*k)+blend*(.5+.5*k)];
  };
}
const obliqueRibs=[.23,.43,.75,.942,1.21,1.49,1.79,2.08,2.36,2.65,2.929,3.063,3.34,3.63,3.91,4.18,4.44,4.71];
// Keep the control run in the aft row of rib lightening holes. Both the
// rod and its guides use the camber and washout at that exact station.
export function aileronRun(sign){
  const bearings=obliqueRibs.filter(y=>y<=3.34).map(y=>section(true,y*sign)(.565,0));
  return [[spindle.x,sign*.03,.934],[6.346,sign*.139,.951],...bearings,[6.174,sign*3.391,.937]];
}
function extrude(poly,holes,thickness){
  const sh=new T.Shape(poly.map(([u,v])=>new T.Vector2(u,v)));
  for(const [u,v,r] of holes){
    const h=new T.Path();h.absarc(u,v,r,0,TAU,true);sh.holes.push(h);
  }
  return new T.ExtrudeGeometry(sh,{depth:thickness,bevelEnabled:false,curveSegments:8}).translate(0,0,-thickness*.5);
}
function onX(geo,x){
  return geo.applyMatrix4(new T.Matrix4().makeBasis(vec(0,1,0),vec(0,0,1),vec(1,0,0))).translate(x,0,0);
}
export function framework(shop,parent,ad,model) {
  const hull=group(parent,'Fuselage frames');
  const f=profile(ad),frame=ad?'primer':'ply',edge=ad?'cream':'spruce';
  const bays=ad?[[.55,1.98,5],[3.69,5.93,7],[6.39,10.34,13]]:[[.17,.704,3],[2.275,2.928,3],[3.122,4.33,5]];
  for(const [a,b,n] of bays) {
    // Leave an uninterrupted opening between the two load-bearing hoops.
    const station=t=>ad&&b===5.93?Math.min(t,spindle.frames[0]):ad&&a===6.39?Math.max(t,spindle.frames[1]):t;
    for(let j=0;j<=n;j++){
      const x=station(mix(a,b,j/n)),r=f(x,0)[1],d=Math.min(r*.18,ad?.021:.017),dr=.009;
      const width=ad?.014:.019;
      const prof=[[-.5,0],[.5,0],[.5,1],[-.5,1],[-.5,0]];
      const tankBay=!ad&&a>2&&a<3;
      const arcs=tankBay?(j===0?[[.346,1.21],[1.93,2.794],[3.539,5.903]]:j===3?[[0,TAU]]:[[-.49,1.04],[2.1,TAU-.49]]):[[0,TAU]];
      for(const [start,stop] of arcs)for(let i=0;i<4;i++){
        shop.add(hull,i===2?edge:frame,surface(1,Math.ceil(64*(stop-start)/TAU),(p,t)=>{
          const v=prof[i+p];return f(x+v[0]*width,mix(start,stop,t),dr+d*v[1]);
        },stop-start===TAU));
      }
      for(let i=0;i<10;i++){
        const t=TAU*(i+.5)/10;
        if(!arcs.some(([from,to])=>t>=from&&t<=to||t-TAU>=from&&t-TAU<=to))continue;
        const hole=f(x,t,dr+d*.48);hole[0]-=width*.5;
        if(!shop.lite)shop.bolt(hull,hole,[-1,0,0],ad?.0032:.0025,ad?'steel':'brass');
      }
    }
    for(let i=0;i<(ad?8:10);i++){
      const t=TAU*(i+.5)/(ad?8:10);
      if(!ad&&a>3&&sin(t)<-.52)continue;
      if(!ad&&a>2&&a<3&&(sin(t)>.899||Math.abs(sin(t))<.36))continue;
      const path=Array.from({length:n*3+1},(_,j)=>f(mix(a,b,j/(3*n)),t,.012))
        .filter(p=>station(p[0])===p[0]);
      if(station(a)!==a)path.unshift(f(station(a),t,.012));
      if(station(b)!==b)path.push(f(station(b),t,.012));
      shop.wire(hull,ad?'alu':'spruce',path,ad?.006:.0056,ad?8:4);
    }
  }
  const walls=ad?[.78,1.62,3.692,5.565,6.556,7.91,8.81,9.64]:[.38,.695,2.286,2.928,4.27];
  for(const x of walls){
    const poly=Array.from({length:56},(_,i)=>f(x,i*TAU/56,.014).slice(1));
    const r=f(x,0)[1],z=f(x,0)[2];
    const holes=[];
    const passage=ad?r*.54:x===4.27?.095:x>2?.13:.047;
    if(!ad&&x===2.928){
      const shape=new T.Shape(poly.map(([y,z])=>new T.Vector2(y,z)));
      for(let s of [-1,1]){
        const path=[],mid=ductAt(x,s,.33333)[1]*.5+ductAt(x,s,.83333)[1]*.5;
        for(let i=0;i<=60;i++){
          const [,y,z]=ductAt(x,s,i/60);
          path.push([x-.006,(y-mid)*1.183+mid,1.196+(z-1.196)*1.14]);
        }
        shape.holes.push(new T.Path(path.slice(0,-1).map(([,y,z])=>new T.Vector2(y,z))));
        shop.wire(hull,edge,path,.0045,7,76);
      }
      for(const [y,z,r] of [[0,1.334,.027],[-.12,.99,.049],[.121,1.036,.027],[0,1.128,.028]]){
        const h=new T.Path();h.absarc(y,z,r,0,TAU,true);shape.holes.push(h);
      }
      shop.add(hull,'ply',onX(new T.ExtrudeGeometry(shape,{depth:.012,bevelEnabled:false}),x-.006));
      continue;
    }
    if(!ad&&x===2.286){
      for(let i=0;i<poly.length;i++){
        const [y,z]=poly[i];
        poly[i][0]=Math.sign(y)*Math.min(Math.abs(y),.203+.129*Math.max(0,Math.min(1,(Math.abs(z-1.194)-.086)/.089)));
      }
    }
    if(!ad&&x===4.27)holes.push([0,1.198,passage]);
    else{
      holes.push([0,z,passage]);
      for(let j=0;j<8;j++) {
        const a=TAU*j/8,pt=f(x,a,r*.29);
        if((x!==2.286||Math.abs(pt[1])<.19)&&Math.hypot(pt[1],pt[2]-z)>passage+r*.12&&r>.17)holes.push([pt[1],pt[2],r*.087]);
      }
    }
    shop.add(hull,frame,onX(extrude(poly,holes,.013),x));
    for(const [y,z,r] of holes){
      const geo=new T.TorusGeometry(r+.0016,.0026,5,r>.05?48:18);
      shop.add(hull,ad?'alu':'birch',geo.rotateY(PI/2).translate(x-.0065,y,z));
    }
  }
  // The rotating wing's ribs, running controls and upper drive wheel all
  // move about the existing pivot. No airframe geometry is duplicated.
  const wing=group(ad?model.parts.wing.pivot:parent,ad?'Pivoting wing structure':'Delta wing box');
  if(ad)wing.position.copy(model.parts.wing.at).negate();
  const ribs=group(wing,'Ribs and spars');
  for(const s of [-1,1]){
    const stations=ad?obliqueRibs:
      [.562,.722,.907,1.061,1.254,1.431,1.571,1.748,1.92,2.10,2.266,2.426];
    const spar=ad?[.186,.43,.698]:[.084,.319,.558,.713];
    for(const y of stations){
      const sec=section(ad,y*s),t1=ad?.724:Math.min(.789,(3.5275+.674*(y-.543)-sec(0,0)[0]-.026)/(sec(1,0)[0]-sec(0,0)[0]));
      const lo=[],hi=[],holes=[];
      for(let k=0;k<=25;k++){
        const t=.009+(t1-.009)*(.5-.5*cos(PI*k/25));
        const [x,,z]=sec(t,.84),under=sec(t,-.84)[2];
        lo.push([x,under]);hi.unshift([x,z]);
      }
      const ts=ad?[.112,.298,.565]:[.203,.434,.64];
      for(let t of ts) {
        if(t+.043>=t1)continue;
        const [x,,z]=sec(t,0);
        const r=Math.min((sec(t,1)[2]-z)*.58,(sec(1,0)[0]-sec(0,0)[0])*.041);
        holes.push([x,z,r]);
        if(ad&&t===.565&&y<=3.34&&stations.indexOf(y)%3===0){
          shop.box(ribs,'primer',[x,s*y,z-(r+.009)*.5],[.013,.009,r-.006]);
          shop.add(ribs,'forged',rings([[-.009,.007],[-.009,.011],[.009,.011],[.009,.007],[-.009,.007]],24)
            .rotateZ(PI/2).translate(x,s*y,z));
        }
        if(ad||y<2.36)for(const sign of [-1,1]){
          shop.add(ribs,ad?'alu':'birch',new T.TorusGeometry(r+.001,.00165,5,20).rotateX(PI/2).translate(x,s*y+sign*.006,z));
        }
      }
      shop.add(ribs,frame,extrude([...lo,...hi],holes,.012).rotateX(PI/2).translate(0,s*y,0));
      for(const k of [1,-1])shop.wire(ribs,edge,(k===1?hi:lo).map(([x,z])=>[x,y*s,z]),.0048,4,30);
      // Flanges on the metal ribs, triangular plywood gussets on the delta.
      // Clip height to the actual local airfoil, especially near the tips.
      for(const t of spar){
        if(t+.032>t1)continue;
        const [x,Y,z]=sec(t,0),h=sec(t,.697)[2]-z;
        if(h<.012)continue;
        const w=Math.min(.027,h*.47);
        for(const a of [-1,1]){
          const y=Y+s*(w*.5+.002);
          if(ad){
            shop.box(ribs,'primer',[x+.009*a,y,z],[.006,w,h*1.93]);
            shop.box(ribs,'primer',[x+a*(.005+w*.49),Y+s*.008,z],[w,.006,h*1.93]);
          }else{
            const brace=extrude([[0,0],[a*w*1.7,0],[0,s*w*1.83]],[],h*1.88);
            shop.add(ribs,'birch',brace.translate(x+a*.004,Y+s*.004,z));
          }
          if(shop.lite||a===-1&&h<.021)continue;
          for(const b of [-1,1]){
            const f=[x+a*(.006+w*.69),Y+s*(ad?.011:w*.89+.005),z+b*h*.62];
            if(ad)shop.rod(ribs,'alu',f,[f[0],f[1]+s*.0015,f[2]],.0033,.0027,7);
            else shop.bolt(ribs,f,[0,s,0],.0028,'brass');
          }
        }
      }
    }
    for(const t of spar){
      const start=ad?.175:.556,span=ad?4.755:2.421;
      const points=Array.from({length:47},(_,j)=>section(ad,s*mix(start,span,j/46)));
      const at=(u,v,i)=>points[i](t,(v-.5)*1.73);
      for(const d of [-.005,.005])shop.add(ribs,ad?'cream':'resin',surface(46,1,at).translate(d,0,0));
      for(let k of [-1,1]){const rail=points.map(sec=>sec(t,.842*k));shop.wire(ribs,ad?'primer':'spruce',rail,.0063,4,72)}
      for(let j=1;j<points.length;j+=ad?2:4){
        const q=points[j](t,.848);
        shop.bolt(ribs,q,[0,0,1],ad?.0023:.0029,ad?'steel':'brass');
      }
    }
    if(!ad){
      // Two cross-members carried through the centre section under the ducts.
      for(let x of [2.448,3.189]){
        const width=(x-1.56)/1.455+.505;
        const root=x<2.8?.26:0;
        shop.box(ribs,'resin',[x,s*(width+root)*.5,1.023],[.019,width-root,.058]);
        for(const z of [1.052,.996])shop.box(ribs,'spruce',[x,s*(width+root)*.5,z],[.043,width-root,.011]);
        if(root){
          shop.wire(ribs,'spruce',[[x,0,.947],[x,s*.143,.947],[x,s*.228,.978],[x,s*.28,1.018],[x,s*.39,1.018]],.0145,4,21);
          shop.box(ribs,'ply',[x,s*.301,1.024],[.062,.089,.039]);
        }
      }
    }
  }
  if(ad)adEmpennage(shop,hull);
  else {
    // Plywood fin frames and leading-edge stringer above the Palas.
    const fin=group(parent,'Fin ribs');
    const front=z=>Math.max(2.352,2.38+(z-1.885)*4.414);
    const rear=z=>4.258+(z-1.54)*.337;
    const peak=x=>1.885+(x-2.38)/4.414;
    for(let j=0;j<7;j++){
      const z=1.591+j*.124,x0=j<2?2.9:front(z),x1=rear(z);
      shop.box(fin,'ply',[(x0+x1)/2,0,z],[x1-x0,.016,.024]);
      for(const s of [-1,1])shop.rod(fin,'spruce',[x0,0,z+s*.012],[x1,0,z+s*.012],.005,.0046,6);
      for(let x of [x0,x1]){
        shop.box(fin,'resin',[x,0,z],[.041,.021,.047]);
        for(let a of [-1,1])shop.bolt(fin,[x,-.011,z+.012*a],[0,-1,0],.0027,'brass');
      }
    }
    shop.rod(fin,'spruce',[2.346,0,1.883],[4.542,0,2.374],.012,.008);
    shop.rod(fin,'resin',[rear(1.494),0,1.494],[rear(2.379),0,2.379],.014,.007);
    for(const x of [2.346,2.9,3.372,3.812,4.144]){
      const low=x<2.86?1.836:x<3.44?1.443:1.416;
      shop.box(fin,'ply',[x,0,(peak(x)+low)*.5],[.023,.026,peak(x)-low]);
      for(let i=0;i<7;i++){
        const z=1.591+i*.124;
        if(z>peak(x)-.022||z<low)continue;
        shop.box(fin,'spruce',[x,-.014,z],[.048,.006,.048],[0,PI/4,0]);
        shop.bolt(fin,[x,-.017,z],[0,-1,0],.0038,'brass');
      }
    }
  }
  return {wing,ribs,hull};
}

export function skewDrive(shop,parent){
  const unit=group(parent,'Wing pivot',spindle.x,0,spindle.z);
  const base=group(unit,'Gearbox support'),table=group(unit,'Drive ring');
  const cage=group(unit,'Roller retainer'),cap=group(unit,'Wing attachment flange');
  function race(g,k,r0,r1,z0,z1){
    const profile=[[z0,r0],[z0,r1],[z1,r1],[z1,r0],[z0,r0]];
    shop.add(g,k,rings(profile,112).rotateY(-PI*.5));
  }
  // The motor pads and the stationary annulus form one casting. Bore the
  // two motor wells through the pads so slices show the actual housings.
  const seat=new T.Shape(),r=.258,lip=.089,end=stage.centres+.072;
  const t=Math.asin(lip/r),u=r*cos(t);
  seat.moveTo(end-.012,lip);seat.lineTo(u,lip);
  seat.absarc(0,0,r,t,PI-t,false);
  seat.lineTo(-end+.012,lip);seat.lineTo(-end,lip-.012);seat.lineTo(-end,.012-lip);
  seat.lineTo(-end+.012,-lip);seat.lineTo(-u,-lip);
  seat.absarc(0,0,r,PI+t,TAU-t,false);
  seat.lineTo(end-.012,-lip);seat.lineTo(end,.012-lip);seat.lineTo(end,lip-.012);seat.closePath();
  for(const x of [-stage.centres,0,stage.centres]){
    const h=new T.Path();h.absarc(x,0,x?.073:.099,0,TAU,true);seat.holes.push(h);
  }
  shop.add(base,'primer',new T.ExtrudeGeometry(seat,{bevelEnabled:false,depth:.028,curveSegments:36}).translate(0,0,-.054));
  race(base,'forged',.15,.175,-.026,.029);
  race(base,'forged',.15,.197,.029,.055);
  race(base,'alu',.089,.145,-.031,.146);
  race(base,'black',.102,.153,.043,.096);
  // NASA's 14 inch roller bearing. The visible pinions and mounts are
  // a reconstruction of the paired motor and reduction-gear arrangement.
  race(base,'steel',.144,.165,.054,.111);
  race(table,'nickel',.19,.211,.058,.14);
  race(cap,'alu',.147,.25,.128,.151);
  race(cap,'steel',.154,.19,.117,.141);
  race(cap,'primer',.182,.25,.151,.16);
  race(cap,'dark',.235,.245,.16,.162);
  race(cap,'nickel',.147,.152,.15,.163);
  race(cage,'brass',.171,.184,.066,.069);
  race(cage,'brass',.171,.184,.107,.11);
  race(table,'dark',.198,.2114,.079,.111);
  finalGear(shop,table);
  for(let i=0;i<72;i++){
    const a=i*TAU/72;
    if(!(i%2)){
      shop.rod(cage,'edge',[.1778*cos(a),.1778*sin(a),.069],[.1778*cos(a),.1778*sin(a),.107],.0116,.0116,14);
      shop.rod(cage,'nickel',[.1778*cos(a),.1778*sin(a),.063],[.1778*cos(a),.1778*sin(a),.112],.0043,.0043,8);
      shop.bolt(cap,[.223*cos(a),.223*sin(a),.16],[0,0,1],.006);
    }else{
      shop.rod(cage,'brass',[.1778*cos(a),.1778*sin(a),.067],[.1778*cos(a),.1778*sin(a),.108],.0027,.0027,7);
      shop.rod(cap,'forged',[.201*cos(a),.201*sin(a),.16],[.201*cos(a),.201*sin(a),.1604],.006,.006,10);
    }
    if(!(i%3)){
      if(Math.abs(sin(a))>.39)shop.bolt(base,[.232*cos(a),.232*sin(a),-.026],[0,0,1],.0062);
      shop.bolt(base,[.123*cos(a),.123*sin(a),.145],[0,0,1],.0042,'brass');
    }
  }
  // Keep the locking flange attached to the fixed tube. Its overlap
  // retains the turntable if the roller race is unloaded.
  race(base,'nickel',.086,.1,.116,.167);
  race(cap,'steel',.102,.15,.163,.174);
  race(cap,'nickel',.102,.153,.174,.179);
  for(let j=0;j<12;j++){
    const a=TAU*j/12;
    shop.bolt(cap,[.118*cos(a),.118*sin(a),.179],[0,0,1],.0053,'steel');
    shop.rod(cap,'steel',[.15*cos(a),.15*sin(a),.149],[.15*cos(a),.15*sin(a),.174],.005,.005);
    if(j%6)shop.box(base,'primer',[.218*cos(a),.218*sin(a),.0016],[.064,.012,.055],[0,0,a]);
  }
  // Limit-switch cams, sprung followers and end stops. The wing position
  // index goes from the port switch to the starboard switch in one sixth turn.
  const point=(a,r,h)=>[r*cos(a),r*sin(a),h];
  const limits=[];
  for(const [j,a] of [-PI*.66666667,-PI/3].entries()){
    const g=group(base,'Limit switch '+j,...point(a,.26,.099));
    g.rotation.z=a;
    shop.cover(g,'primer',[0,0,-.068],[.043,.052,.129],.003);
    shop.cover(g,'black',[.003,0,0],[.024,.052,.033],.004);
    const lever=group(g,'Follower');
    limits.push(lever);
    shop.rod(lever,'steel',[-.008,-.024,.007],[-.025,.009,.005],.003,.003);
    shop.rod(lever,'nickel',[-.025,.009,-.004],[-.025,.009,.012],.006,.006,14);
    for(const s of [-1,1])shop.bolt(g,[.003,s*.018,.0165],[0,0,1],.0038);
    shop.line(g,'cord',[[.012,0,-.009],[.027,0,-.021],[.029,0,-.089],[.003,0,-.122],[-.016,0,-.137]],.0027);
    // Adjustable stop on a folded angle fastened to the switch bracket.
    const side=j?1:-1;
    shop.cover(g,'primer',[.011,side*.029,-.026],[.024,.036,.013],.002);
    shop.cover(g,'primer',[.017,side*.04,.003],[.011,.022,.064],.0018);
    shop.cover(g,'steel',[.012,side*.04,.031],[.033,.02,.018],.0024);
    shop.bolt(g,[.013,side*.04,.04],[0,0,1],.0041);
    shop.bolt(g,[.022,side*.04,-.024],[1,0,0],.0033,'steel');
    for(let z of [-.055,-.091]){
      shop.cover(g,'nickel',[.025,0,z],[.014,.029,.005],.0013);
      for(let s of [-1,1])shop.bolt(g,[.032,s*.009,z],[1,0,0],.0021);
    }
  }
  shop.box(table,'orange',point(-2*PI/3,.228,.109),[.019,.023,.014],[0,0,-2*PI/3]);
  shop.box(cap,'fire',point(-2*PI/3,.24,.162),[.009,.014,.003],[0,0,-2*PI/3]);
  const drives=[];
  for(const s of [-1,1]){
    const motor=group(base,'Skew motor '+(s<0?'A':'B'),s*stage.centres,0,0);
    const gear=group(motor,'Drive pinion');drives.push(gear);
    finalGear(shop,gear,true);
    race(gear,'nickel',.014,.0206,.11,.113);
    race(motor,'dark',.022,.041,.053,.0564);
    race(motor,'machined',.019,.032,.056,.062);
    race(motor,'iron',.019,.024,.061,.063);
    for(let i=0;i<6;i++){
      const a=i*TAU/6;
      shop.bolt(motor,point(a,.042,.054),[0,0,1],.0031,'steel');
    }
    for(const [k,z0,z1,r] of [['steel',-.216,-.191,.051],['black',-.19,-.034,.055],['alu',-.047,.026,.068],['nickel',.025,.054,.049],['iron',.054,.082,.02],['brass',.08,.115,.0196]]){
      shop.rod(z0>=.054?gear:motor,k,[0,0,z0],[0,0,z1],r,r,32);
    }
    for(const z of [-.17,-.149,-.125,-.083,-.062,-.022,.02])race(motor,'nickel',.051,z<-.04?.057:.071,z,z+.0035);
    shop.bolt(gear,[0,0,.115],[0,0,1],.011);
    race(motor,'forged',.067,.078,-.026,-.016);
    race(motor,'nickel',.068,.073,-.054,-.026);
    for(const dy of [-.069,.069])for(const dx of [-.054,.054])shop.bolt(motor,[dx,dy,-.026],[0,0,1],.006);
    shop.cover(motor,'black',[0,-.058,-.121],[.077,.027,.069],.006);
    shop.plate(motor,plaque('SKEW   '+(s<0?'1':'2'),'24 V     DC','AD–1'),[0,-.072,-.118],.066,.031,[0,-1,0]);
    for(let j=0;j<10;j++){
      const a=j*TAU/10;
      shop.bolt(motor,point(a,.056,.026),[0,0,1],.0037);
      shop.rod(motor,'steel',point(a,.055,-.187),point(a,.055,-.04),.0027,.0027,7);
    }
    for(const t of [-1,1]){
      shop.rod(motor,'brass',[t*.021,-.062,-.14],[t*.021,-.074,-.14],.0042);
      shop.rod(motor,'brass',[t*.021,-.061,-.144],[t*.021,-.061,-.159],.0042);
      shop.line(motor,t===1?'fire':'rubber',[[t*.021,-.061,-.157],[t*.021,-.065,-.184],[t*.025,-.054,-.202],[t*.017,-.024,-.233],[.006,0,-.214]],.0033);
    }
    shop.cover(motor,'forged',[s*.048,-.067,-.075],[.038,.044,.042],.005);
    shop.bolt(motor,[s*.049,-.067,-.096],[0,0,-1],.005);
    shop.rod(motor,'nickel',[s*.066,-.067,-.075],[s*.072,-.067,-.075],.012,.012,8);
    shop.rod(motor,'rubber',[s*.072,-.067,-.075],[s*.073,-.067,-.075],.007,.007);
    shop.line(motor,'sheath',[[0,0,-.212],[0,0,-.242],[s*.021,-.064,-.28],[s*.048,-.154,-.255],[s*.051,-.171,-.139],[s*.048,-.12,-.075],[s*.048,-.089,-.075]],.0074);
  }
  return {unit,base,table,cap,cage,drives,update(skew,spread){
    const a=skew*(PI/3);
    table.rotation.z=cap.rotation.z=a;cage.rotation.z=a*.536;
    table.position.z=spread*.098;cage.position.z=spread*.222;cap.position.z=spread*.297;
    limits[0].rotation.z=.19*Math.max(0,1-skew*29);
    limits[1].rotation.z=.19*Math.max(0,1-(1-skew)*29);
    for(const g of drives)g.rotation.z=-a*stage.ring/stage.pinion;
  }};
}
// Derived from the stabilizer and fin stations of the AD-1 source mesh.
// Keep all the caps clear of the upper and lower skins, including at the
// tapered tips. The spaces for the movable surfaces are left open.
function adEmpennage(shop,parent){
  const g=group(parent,'Tail spars and hinge stations');
  function coordinate(fin,s,q,t,u){
    const c=fin?1.8-1.2*q:1.6-1.2*q;
    const le=fin?8.8+1.026*q:9.42+1.2*q;
    const x=le+c*t,z=fin?.955+1.105*q:.985;
    const h=.23*c*(.2969*Math.sqrt(t)-.126*t-.3516*t*t+.2843*t*t*t-.1036*t*t*t*t);
    return fin?[x,h*u,z]:[x,s*1.2*q,z+h*u];
  }
  for(const s of [-1,0,1]){
    const fin=s===0,at=(q,t,u)=>coordinate(fin,s,q,t,u);
    function stop(q){
      const [x]=at(q,0,0),[y]=at(q,1,0),hinge=fin?10.204:10.78;
      return Math.min((hinge-x)/(y-x),.896);
    }
    const spans=fin?[.038,.153,.26,.365,.443,.48,.59,.688,.805,.916,.964]:[.057,.145,.245,.36,.48,.62,.735,.851,.928,.98];
    for(const q of spans){
      const rim=[],holes=[];
      const project=([x,y,z])=>[x,fin?y:z];
      const limit=stop(q);
      for(const side of [-1,1])for(let i=0;i<19;i++){
        const t=mix(.019,limit,.5+.5*side*cos(PI*i/18));
        rim.push(project(at(q,t,side)));
      }
      for(const k of [.126,.381,.62]){
        if(k+.09>=limit)continue;
        const p=at(q,k,0),r=vec(...p).distanceTo(vec(...at(q,k,1)))*.604;
        holes.push([...project(p),r]);
        if(shop.lite)continue;
        const lip=new T.TorusGeometry(r+.001,.0015,5,16);
        if(!fin)lip.rotateX(PI*.5);
        shop.add(g,'alu',lip.translate(p[0],p[1]+(fin?0:s*.0036),p[2]+(fin?.0036:0)));
      }
      const geo=extrude(rim,holes,.007),p=at(q,.4,0);
      if(fin)geo.translate(0,0,p[2]);else geo.rotateX(PI/2).translate(0,p[1],0);
      shop.add(g,'primer',geo);
      for(const k of [-1,1]){
        const edge=Array.from({length:14},(_,j)=>at(q,.019+(limit-.019)*j/13,k));
        shop.wire(g,'cream',edge,.0023,4,21);
      }
    }
    for(const t of [.043,.24,.519,.79,1]){
      const tAt=q=>t===1?stop(q):Math.min(t*stop(q),stop(q)-.015);
      const status=fin?.967:.982;
      for(const d of [-.003,.003])shop.add(g,'primer',surface(24,1,(u,v)=>{
        const q=u*status;
        return at(q,tAt(q),v*1.98-.99);
      }).translate(d,0,0));
      for(const k of [-1,1]){
        const pts=Array.from({length:21},(_,j)=>at(j*status/20,tAt(j*status/20),k));
        shop.wire(g,'alu',pts,.0031,5,28);
        for(const q of spans){
          if(shop.lite||t===.043&&q>.8)continue;
          shop.bolt(g,at(q,tAt(q),k),fin?[0,k,0]:[0,0,k],.0023,'steel');
        }
      }
    }
    for(const q of fin?[.477,.685,.92]:[.152,.573,.893]){
      const p=at(q,stop(q),0),pt=d=>fin?[10.24,0,p[2]+d]:[10.81,p[1]+d,.985];
      const dims=fin?[.067,.014,.022]:[.06,.024,.012];
      const m=pt(0);m[0]=(p[0]+m[0])*.5;
      shop.box(g,'steel',m,dims);
      shop.rod(g,'black',pt(-.021),pt(.021),.0072);
      shop.rod(g,'brass',pt(-.024),pt(.024),.0046);
      shop.bolt(g,pt(.024),fin?[0,0,1]:[0,1,0],.0051);
    }
  }
  shop.rod(g,'alu',[10.602,-.63,.985],[10.602,.63,.985],.0078);
  for(const s of [-1,1]){
    shop.rod(g,'steel',[10.602,s*.58,.985],[10.805,s*.58,.985],.0053);
    shop.rod(g,'steel',[10.198,0,1.599],[10.255,.014*s,1.599],.0061);
  }
  shop.rod(g,'nickel',[10.186,0,1.279],[10.186,0,1.598],.008);
  shop.rod(g,'alu',[10.186,0,1.598],[10.239,0,1.598],.009);
  shop.rod(g,'nickel',[10.109,0,.901],[10.186,0,1.289],.0083);
  shop.bolt(g,[10.187,-.009,1.598],[0,-1,0],.0067);
}
