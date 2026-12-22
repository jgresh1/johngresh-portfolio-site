import {group,PI,mix,bodyZ,sides,sin,cos,circular,around} from './shape.js';

// Short pressure head and stepped boom, on the nose datum. End the bore
// inside the tip so a head-on macro shot sees a recessed pressure port.
export function airData(b,nose){
  const shaft=group(nose,'Pressure head',0,0,-.107);
  shaft.rotation.y=-Math.atan(.011);
  const axial=x=>x*Math.hypot(1,.011);
  const n=b.flight?18:b.lite?28:48;
  const lay=(key,profile)=>b.lathe(shaft,key,profile.map(([x,r])=>[axial(x),r]),n);
  lay('joint',[[.048,0],[.048,.00182],[.006,.00182],[0,.0017]]);
  lay('nickel',[[.004,.0017],[0,.0017],[0,.0023],[.004,.00294],[.031,.00474],[.091,.00574],[.223,.00775]]);
  lay('steel',[[.222,.00773],[.281,.008468],[.288,.00891],[.328,.00943],[.447,.01088],[.465,.01155]]);
  lay('titanium',[[.464,.01155],[.47,.01173],[.667,.01517],[.704,.01556]]);
  lay('lockRing',[[.701,.01551],[.706,.01647],[.719,.01673],[.727,.01676]]);
  lay('seal',[[.724,.01674],[.727,.01752],[.731,.01752],[.731,.01638]]);
  if(!b.flight){
    for(const [x,r] of [[.087,.00572],[.224,.00785],[.287,.00897],[.326,.00953],[.466,.01168],[.688,.01551],[.718,.01678]]){
      b.rim(shaft,'rimDark',axial(x),r,.00057,.00071,n);
    }
    for(const [x,r]of [[.113,.00606],[.311,.00922]])circular(6,(a,j)=>{
      const t=a+(x>.2?.47:0);
      const point=d=>around(axial(x),r+d,t);
      b.rod(shaft,'lockRing',point(-.00039),point(.000131),.00153,.00137,12);
      b.rod(shaft,'joint',point(.000072),point(.000186),.00105,.00116,10);
    });
  }
  // Match the actual first loft, including its unequal crown and keel.
  // One circle gradually flattens into the two sharp chines.
  for(const s of sides)for(const t of sides){
    const f=(u,v)=>{
      const x=mix(.725,1.02,u),a=v*PI*.5;
      const k=u*u*u,r=.01688+.0057*u;
      const w=mix(r*sin(a),.036*v,k);
      const z=mix(-.107+.011*x+t*r*cos(a),bodyZ(1.02,.036*v,t),k);
      return [x,s*w,z];
    };
    b.grid(nose,'hood',b.lite?9:17,b.flight?16:b.lite?24:35,f);
  }
}
