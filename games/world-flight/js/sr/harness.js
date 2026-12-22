import {PI,around,vec,sin,cos,delta,blend,sample} from './shape.js';

// Service looms turn together over the front frame. The change of radius
// takes each bank clear of the bends of the six large bypass ducts. Keep
// the bottom bank on the right clear of the removable oil tank cap.
// Angles are relative to the split plane of one half of the engine.
const runs=[
  [.195,.231,.334,1.978,4],
  [.663,.865,.815,2.096,4],
  [1.153,1.238,1.285,2.166,3],
  [1.764,1.894,1.852,2.023,3],
  [2.272,2.242,2.394,2.192,4],
  [2.914,2.953,2.909,1.891,4]
];
const rail=1.496,radius=.85;

export function trunk(caseR,half,bank,j,n){
  const [from,along,to,x]=runs[bank],a=half?-PI/2:PI/2;
  const index=j-(n-1)*.5;
  const spread=index*.033;
  const start=a+from+spread*1.28,guide=a+along+spread;
  const end=a+to+spread*1.19;
  const foot=.212+(bank%2)*.011+.001*index;
  const r=.784+.006*cos(7*bank);
  const deck=.823+.005*cos(5*bank);
  const exit=.816+.014*sin(bank);
  const off=bank===0&&half?.158:0;
  return [
    around(foot,caseR(foot)-.002,start),around(foot,.693,start),around(foot+.011,r-.027,start),
    around(foot+.056,r,start+.012),
    around(.393,r+.003,start+.021),around(.498,r+.013,start+.027),
    around(.625,deck-.007,guide+.014),around(.712,deck,guide),
    around(.916,deck+.003,guide),around(1.067,deck+.005,guide+.043),
    around(1.227,.834,guide+.048+off),around(1.364,.844,guide+.016+off),
    around(rail-.056,radius,guide+off),around(rail+.047,radius,guide+off),
    around(rail+.122,radius-.007,guide+off),
    around(x-.176,exit,end),around(x-.104,exit-.009,end),
    around(x-.027,exit-.038,end),around(x,exit-.092,end),
    around(x,caseR(x)+.066,end),around(x,caseR(x)+.035,end)
  ];
}

function strap(b,g,path,station,R,mat){
  let left=0,right=1;
  for(let j=0;j<15;j++){
    const mid=(left+right)/2;
    if(path.getPointAt(mid).x<station)left=mid;else right=mid;
  }
  const t=(left+right)*.5;
  b.clamp(g,path,t,R,.019,mat);
  return path.getPointAt(t);
}
function terminal(b,g,pts,r,at,nut){
  const k=at?pts.length-1:0;
  const d=delta(pts[k],pts[k? k-1:1]);
  b.coupling(g,pts[k],d,r,nut);
  if(!b.micro)return;
  const axis=vec(...d).normalize(),base=vec(...pts[k]);
  const fit=t=>base.clone().addScaledVector(axis,t*r).toArray();
  b.rod(g,'iron',fit(1.766),fit(2.037),r*1.32,r*1.32,10);
  b.rod(g,'mag',fit(2.068),fit(2.465),r*1.28,r*1.26,12);
}

export function compressorLines(b,g,half,caseR){
  const a=half?-PI/2:PI/2;
  for(const [bank,[,along,to,x,num]] of runs.entries()){
    const n=b.lite?2:num;
    const offset=bank===0&&half?.158:0;
    const guide=a+along+offset,end=a+to,R=caseR(x);
    const bus=(s,r,u)=>[x+s,r*cos(end)-u*sin(end),r*sin(end)+u*cos(end)];
    const width=.028*n+.023;
    b.cover(g,'mag',bus(0,R+.014,0),[.065,.043,width],.007,[end,0,0]);
    b.box(g,'iron',bus(0,R+.004,0),[.088,.013,width+.012],[end,0,0]);
    for(const d of [-1,1])b.bolt(g,bus(.001,R+.035,d*(width*.5-.008)),around(0,1,end),.005);
    const shaders=['pressed','woven','steel','nickel','keeper','titanium'];
    const sheath=bank%2?1:0;
    for(let j=0;j<n;j++){
      const pts=trunk(caseR,half,bank,j,n),id=bank*3+j;
      const r=j===sheath?.0082:.0057;
      const m=j===sheath?(bank===3?'sheath':'woven'):shaders[id%6];
      const path=b.wire(g,m,pts,r,b.lite?8:10,b.lite?43:96);
      for(const e of [0,1])terminal(b,g,pts,r,e,id%3?'titanium':'brass');
      strap(b,g,path,.412,r,'iron');
      if(b.micro)strap(b,g,path,.937,r,'steel');
      strap(b,g,path,rail,r,'mag');
      const joint=pts.at(-1);
      const phi=Math.atan2(joint[2],joint[1]);
      b.rod(g,'keeper',around(x,R+.02,phi),around(x,R+.041,phi),.0113,.0111,6);
    }
    // A rubber-lined saddle and bolted top plate bridge the whole bank.
    const seat=(q,v)=>[rail,q*cos(guide)-v*sin(guide),q*sin(guide)+v*cos(guide)];
    const span=.0285*n+.031;
    b.box(g,'rubber',seat(radius-.009,0),[.02,.008,span],[guide,0,0]);
    b.box(g,'steel',seat(radius+.011,0),[.021,.004,span],[guide,0,0]);
    for(const d of [-1,1]){
      const v=d*(span/2-.009);
      b.rod(g,'mag',seat(radius-.026,v),seat(radius+.012,v),.0055,.0055,8);
      if(b.micro)b.bolt(g,seat(radius+.012,v),around(0,1,guide),.0057);
    }
  }
  for(const [j,X]of [.169,.561,rail].entries()){
    const R=[.729,.752,.825][j];
    const points=sample(36,t=>around(X,R,a+.059+t*(PI-.118)));
    b.loom(g,j?'mag':'woven',[around(X,caseR(X),a+.039),...points,around(X,caseR(X),a+PI-.039)],.0088,9);
    for(const phi of [.072,.387,.748,1.329,1.799,2.423,2.869,3.046]){
      const u=a+phi;
      b.rod(g,'steel',around(X,caseR(X)-.002,u),around(X,R,u),.007);
      b.box(g,'mag',around(X,R,u),[.029,.017,.038],[u,0,0]);
      if(b.micro)b.bolt(g,around(X,R+.009,u),around(0,1,u),.0055);
    }
  }
}
