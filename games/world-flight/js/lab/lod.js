import {Shop,PI,TAU,along,group} from './metal.js';
import {shutter} from './heat.js';

// At aircraft scale a complete engine can occupy fewer than 50 pixels. Keep
// the contours, intake, hot section, shaft and outlet at these distances.
// Use the full part as soon as an engine is large enough to inspect.
export function distant(engine,twin,palette){
  const {root,L,R}=engine;
  const g=group(root,'Installation scale'),shop=new Shop(palette,true);
  const side=group(g,'Near casing'),blades=group(g,'Wheel'),burner=group(g,'Burner');
  const h=(x,r,a)=>along(x*L,r*R,a);
  const profile=p=>p.map(([x,r])=>[x*L,r*R]);
  const end=twin?.642:.447;
  const turn=(u,k,p)=>shop.lathe(u,k,profile(p),29);
  const half=(key,pts)=>{
    for(let i of [0,1])shop.lathe(i?side:g,key,profile(pts),20,i*PI-PI/2,PI);
  };
  half(twin?'forged':'alu',[[.066,.645],[.104,.592],[.237,.497],[.25,.59],[.217,.646],[.066,.682],[.066,.645]]);
  half(twin?'steel':'bronze',[[.218,.598],[.268,.833],[.295,.933],[.391,.95],[.42,.927]]);
  half(twin?'nickel':'heat',[[.406,.927],[.734,.911],[.774,.856],[.811,.787]]);
  half('cone',[[.811,.787],[.973,end+.021],[1,end],[.992,end-.021],[.832,.51],[.78,.49]]);
  for(const [x,r] of [[.074,.691],[.298,.983],[.389,.997],[.558,.951],[.736,.968],[.975,end+.074]]){
    half('steel',[[x-.01,r-.06],[x-.01,r],[x+.01,r],[x+.01,r-.06]]);
  }
  half('jet',[[.727,.45],[.808,.47],[.833,.532]]);
  half('iron',[[.439,.716],[.67,.743],[.737,.472]]);
  turn(g,'steel',[[.02,0],[.02,.177],[.158,.224],[.205,.141],[.215,.132]]);
  turn(g,'edge',[[.19,.078],[.74,.078],[.753,.211],[.802,.233]]);
  turn(g,'cone',[[.812,.046],[.812,.23],[.854,.235],[.997,.007]]);
  turn(g,'alu',[[.211,.085],[.274,.17],[.33,.572],[.342,.767],[.359,.77],[.363,.141]]);
  if(!twin)turn(g,'brass',[[.477,.078],[.493,.126],[.507,.296],[.521,.298],[.543,.078]]);
  for(let j=0;j<4;j++){
    const a=TAU*(j+.5)/4,which=Math.cos(a)>0?g:side;
    shop.rod(which,'steel',h(.106,.187,a),h(.154,.61,a),.014*R,.02*R,5);
    shop.rod(which,'forged',h(.104,.718,a),h(.229,.718,a),.108*R,.114*R,8);
    shop.rod(which,j%2?'black':'copper',h(.285,.968,a),h(.734,.95,a),R*.017,R*.017,5);
  }
  if(twin)for(const s of [-1,1]){
    shop.box(s<0?side:g,'green',[.174*L,s*.845*R,0],[.175*L,.31*R,.565*R]);
  }
  for(let j=0;j<13;j++){
    const a=TAU*j/13;
    shop.rod(blades,'nickel',h(.227,.148,a),h(.236,.485,a+.25),.014*R,.026*R,4);
    shop.rod(blades,'edge',h(.237,.474,a+.25),h(.31,.747,a-.16),.027*R,.055*R,4);
    shop.rod(blades,'nickel',h(.773,.211,a),h(.78,.46,a+.16),.039*R,.027*R,4);
  }
  const exposure=shutter(g,twin,L,R,.215,.453,true);
  const fire=palette.heat.clone();fire.emissive.setHex(0xff5b08);
  for(const s of [-1,1]){
    shop.rod(burner,fire,h(.443,.566,s*PI/2),h(.683,.566,s*PI/2),.096*R,.142*R,7);
    shop.rod(burner,'rim',h(.379,.923,s*PI/2),h(.747,.887,s*PI/2),.017*R,.017*R,5);
  }
  shop.flush();
  return {g,blades,exposure,update(e,open){
    side.visible=!open;burner.visible=open;
    fire.emissiveIntensity=Math.max(0,(e.egt-125)/427)*(e.lit?1.3:.24);
    exposure.update(e);
    blades.visible=!exposure.blur.visible;
    blades.rotation.x=e.angle;
  }};
}
