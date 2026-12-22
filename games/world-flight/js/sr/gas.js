// SR-71A manual, figures 1-38 and 1-82. Capacities are in liquid litres.
// A lumped gas model couples barometric pressure and the increasing gas
// volume above the fuel. Flow rates and heat transfer are approximations.
const ambientPSI=h=>h<11000?14.696*(1-2.25577e-5*Math.max(0,h))**5.25588:3.282*Math.exp(-(h-11000)/6341);
const ullage=(p,capacity)=>.914+(capacity-p.fuel)/799;
export function resetGas(p){
  p.lox=[10,10,10];p.ln2=[106,106,50];
  p.oxygen=100;p.nitrogen=100;
  p.gasCharge=null;p.gasFeed=p.venting=p.tankPSI=0;
}
export function gasStep(p,h,capacity,ac){
  const {sw:s,air:a,lox,ln2}=p;
  if(s.oxygen){
    const use=h*(1+Math.min(1,p.cabinAlt/8030)*.32)/3600;
    if(s.reserve)lox[2]=Math.max(0,lox[2]-use);
    else{
      const share=lox[0]>0&&lox[1]>0?.5:1;
      lox[0]=Math.max(0,lox[0]-use*share);lox[1]=Math.max(0,lox[1]-use*share);
    }
  }
  p.oxygen=s.reserve?lox[2]*10:(lox[0]+lox[1])*5;
  const room=ullage(p,capacity),ambient=ambientPSI(a.alt);
  // Approximately 0.69 cubic metres of gas per litre at the reference
  // pressure. Opening a simulator at altitude begins at equilibrium.
  if(p.gasCharge==null)p.gasCharge=(ambient+(p.burning?1.5:0))*room;
  const need=Math.max(0,(ambient+1.5)*room-p.gasCharge)/(14.696*.69);
  const limit=s.inert&&ac?Math.min(need,h*.793):0;
  let used=0;
  const feed=(i,volume)=>{
    const amount=Math.min(ln2[i],volume);
    ln2[i]-=amount;used+=amount;
  };
  if(limit>0){
    feed(0,.5*limit);feed(1,limit-used);
    if(limit-used>0)feed(0,limit-used);
    if(limit-used>0)feed(2,limit-used);
    p.gasCharge+=used*14.696*.69;
  }
  p.gasFeed=used/Math.max(.000001,h);
  const over=p.gasCharge-(ambient+3.25)*room;
  p.venting=Math.max(0,over*(1-Math.exp(-h*3.562)));
  p.gasCharge=Math.max(ambient*room,Math.min((ambient+4.15)*room,p.gasCharge-p.venting));
  p.tankPSI=Math.max(0,p.gasCharge/room-ambient);
  p.nitrogen=100*(ln2[0]+ln2[1]+ln2[2])/262;
  if(ac&&used>0)p.amps+=7.2;
}
