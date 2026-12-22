// J58 hot-tank model. Oil quantities use US gallons. The manual gives the
// tank capacity, service level, low switch and fuel bypass threshold. Line
// volumes, heating, regulation and pump speed ratios are exhibit estimates.
export const fullOil=5.15,oilCapacity=6.7,lowLevel=2.25;
export const fuelLimit=12000*.45359237/3600;
const unit=x=>Math.max(0,Math.min(1,x));
const slew=(v,goal,dt,t)=>goal+(v-goal)*Math.exp(-dt/t);
const turn=Math.PI*2;
export function oilCircuit(live){
  const line=live?.434:0;
  return {charge:fullOil,tank:fullOil-line,line,low:false,blocked:false,relief:0,
    feed:live?.21:0,returned:live?.21:0,cooled:0,bypass:0,delivery:0,recovery:0,
    phase:0,drive:0,generator:0,regulated:live?1:0,adsTemp:live?67:22};
}
export function serviceOil(o,qty){
  o.charge=Math.max(0,Math.min(oilCapacity,+qty||0));
  o.line=Math.min(o.line,o.charge);
  o.tank=o.charge-o.line;
  o.low=o.tank<lowLevel;
}
export function oilStep(p,e,h,angle){
  const o=e.lube;
  // Static slow spin only turns the hardware. Oil circulates when the
  // shaft is actually driven, including cranking, windmilling and rundown.
  const drive=unit(e.n/.454),wet=unit(o.tank/.716);
  const valve=o.blocked?unit((drive*wet-.1)/.32):0;
  o.relief=slew(o.relief,valve,h,.16);
  const through=o.blocked?.026+.932*o.relief:1;
  const heatLoss=unit((e.oil-154)/110);
  const head=(60+4*e.n)*drive*wet*through*(1-.37*heatLoss);
  e.oilP=slew(e.oilP,head,h,.316);
  // Limit both transfers by what is physically present. The pump feeds
  // the jets. Return pumps and gravity drain the lines after shutdown.
  const delivery=Math.min(o.tank,h*.228*drive*wet*through);
  const recovery=Math.min(o.line,h*o.line*(.146+.362*drive));
  o.line=Math.max(0,o.line-recovery+delivery);
  o.tank=o.charge-o.line;
  o.low=o.tank<lowLevel;
  o.feed=h>0?delivery/h:0;
  o.returned=h>0?recovery/h:0;
  o.cooled=Math.min(fuelLimit,e.flow);
  o.bypass=Math.max(0,e.flow-o.cooled);
  const lift=unit(o.cooled/.85);
  const sink=unit(p.fuelHeat/150);
  const cold=22+Math.max(0,p.skin-22)*.184;
  const target=e.lit?52+57*e.n+41*sink-17*lift+49*(1-through*wet)+(p.sw.cool?0:43):cold;
  e.oil=slew(e.oil,target,h,e.lit?23:71);
  // The aircraft gearbox has an independent, pressurized dry sump.
  o.adsTemp=slew(o.adsTemp,e.n>.01?27+55*e.n+36*sink+(p.sw.cool?0:22):cold,h,38);
  o.phase=(o.phase+angle*.17)%turn;
  o.drive=(o.drive+angle*.322)%turn;
  // Constant-speed drive. Below its regulating range the generator
  // follows the input shaft. Above it, speed holds as throttle changes.
  o.regulated=unit(e.n/.42);
  o.generator=(o.generator+(e.n>0?turn*100*h*o.regulated:angle*.246))%turn;
  o.delivery=(o.delivery+delivery*9)%1;
  o.recovery=(o.recovery+recovery*7.9)%1;
}
