// Control identities are shared by the physical panel, the keyboard-accessible
// systems drawer and the flight session. Positions are in metres on each panel.
export const AD_BREAKERS=[
  [-.2,.134,'pitch','Pitch trim'],[-.191,.15,'yaw','Yaw trim'],[-.177,.166,'qty0','Forward sensor'],
  [-.158,.172,'eq','Equalizer'],[-.138,.172,'skew1','Skew drive 2'],[-.119,.172,'skew0','Skew drive 1'],
  [-.098,.172,'pump0','L pump'],[-.079,.172,'gen0','L generator'],[-.059,.172,'run0','L run'],
  [-.04,.172,'fire0','L fire alarm'],[.04,.172,'fire1','R fire alarm'],[.059,.172,'run1','R run'],
  [.08,.172,'gen1','R generator'],[.099,.172,'pump1','R pump'],[.119,.172,'data','Data'],
  [.139,.172,'radio','Radio'],[.159,.169,'qty1','Aft sensor'],[.178,.16,'roll','Roll trim'],
  [.205,.105,'master','Main bus'],[.228,.069,'volts','Voltmeter']
];
export const PA_BREAKERS=['master','pump0','ignition','starter','radio','gen0','qty0','nav','lamps','fire0']
  .map((key,i)=>[1.89+.025*(i>>1),.24+.034*(i%2),key,
    ['Main bus','Fuel pump','Ignition','Starter','Radio','Generator','Fuel sensor','Navigation','Panel light','Fire alarm'][i]]);
export const toggles=ad=>ad?[
  [-.199,.092,'data'],[-.172,.092,'camera'],[-.113,.056,'master'],[-.183,.062,'eq'],[-.099,.014,'skew']
]:['master','pump0','ignition','radio','nav'].map((key,i)=>[-.052+.026*i,-.112,key]);
const names={
  master:'Master power',data:'Flight data',camera:'Test camera',eq:'Fuel equalizer',radio:'VHF radio',
  nav:'Navigation lights',lamps:'Panel lighting',oxygen:'Oxygen supply',fuel:'Fuel valve',pump0:'Fuel pump',
  ignition:'Ignition',brake:'Speed brake',fire0:'Left fire shutoff',fire1:'Right fire shutoff',skew:'Wing sweep',
  autoSkew:'Auto sweep',skew0:'Skew drive 1',skew1:'Skew drive 2',run0:'Left run',run1:'Right run',start0:'Left starter',start1:'Right starter',
  normal0:'Left start circuit',normal1:'Right start circuit',trim:'Pitch trim',rollTrim:'Roll trim',yawTrim:'Yaw trim',
  throttle0:'Left throttle',throttle1:'Right throttle',volume:'Volume',freq:'VHF whole',fine:'VHF fine',
  pressure:'Altimeter setting',stick:'Control stick',resetG:'Reset peak G',unskew:'Emergency unskew',
  canopy:'Canopy latch',pedal0:'Left pedal',pedal1:'Right pedal',toe0:'Left toe brake',toe1:'Right toe brake'
};
const paNames={master:'Contact',pump0:'Pompe',ignition:'Allumage',radio:'Radio',nav:'Feux',fuel:'Essence',brake:'Aérofrein',start0:'Démarrage',throttle0:'Gaz'};
export const breakers=p=>p.twin?AD_BREAKERS:PA_BREAKERS;
export const nameOf=(p,k)=>k.startsWith('cb:')?breakers(p).find(x=>x[2]===k.slice(3))?.[3]+' breaker':
  (!p.twin&&paNames[k])||names[k]||k;
export const positionOf=(p,k)=>{
  if(k.startsWith('cb:'))return +p.enabled(k.slice(3));
  if(k.startsWith('start'))return +(p.engines[+k.at(-1)].start>0);
  if(k.startsWith('throttle'))return p.engines[+k.at(-1)].lever;
  if(k.startsWith('toe'))return p.toe[+k.at(-1)];
  if(k==='skew')return p.skewTarget;
  if(k==='unskew')return +(p.unskewTime>0);
  if(k==='autoSkew')return +p.autoSkew;
  if(k==='fine'||k==='freq')return p.channel;
  return +(p.sw[k]??p[k]??0);
};
export const valueOf=(p,k)=>{
  const n=positionOf(p,k);
  if(p.twin&&k==='trim')return Math.round(n*100)+'% · Roll '+Math.round(p.rollTrim*100)+'%';
  if(k.startsWith('cb:'))return n?'In':'Pulled';
  if(k.startsWith('normal'))return n?'Norm':'Int';
  if(k.startsWith('start'))return p.engines[+k.at(-1)].phase==='Slow spin'?'Press':p.engines[+k.at(-1)].phase;
  if(k.startsWith('throttle')||/trim|volume/i.test(k))return Math.round(n*100)+'%';
  if(k==='freq'||k==='fine')return n.toFixed(2)+' MHz';
  if(k==='pressure')return Math.round(n)+' hPa';
  if(k==='fuel'||k==='canopy')return n?'Open':'Closed';
  if(k.startsWith('pedal'))return 'Hold to deflect rudder';
  if(k.startsWith('toe'))return 'Hold to brake';
  if(k==='skew')return Math.round(p.skew*60)+'° · Hold right to sweep, left to straighten';
  if(k==='unskew')return 'Straighten wing';
  if(k==='resetG')return (p.peakG??1).toFixed(1)+' g';
  if(k==='stick')return 'Drag';
  return n?'On':'Off';
};
const limit=(v,a,b)=>Math.min(b,Math.max(a,v));
export function operate(p,k,d=1){
  const n=positionOf(p,k);
  if(k.startsWith('cb:'))p.breakers[k.slice(3)]=!!n;
  else if(k.startsWith('start')){
    const i=+k.at(-1);
    if(p.engines[i].start)return 'Starter engaged';
    const reason=p.start(i);
    if(reason)return reason;
  }else if(k.startsWith('throttle'))p.throttle(limit(n+d*.1,0,1),+k.at(-1));
  else if(k==='skew')p.commandWing(d>0?'hold':'straight');
  else if(k==='unskew')p.commandWing('trigger');
  else if(k==='autoSkew')p.autoSkew=!n;
  else if(k==='freq'||k==='fine')p.channel=limit(Math.round((p.channel+d*(k==='freq'?1:.05))*20)/20,118,136.95);
  else if(k==='volume')p.volume=limit(n+d*.1,0,1);
  else if(k==='pressure')p.pressure=limit(n+d,950,1050);
  else if(k==='resetG')p.peakG=p.ports.g;
  else if(/trim/i.test(k)){
    if(p.twin){
      if(!p.powered)return 'Switch on master power';
      if(!p.enabled(k==='trim'?'pitch':k.slice(0,-4)))return 'Check trim breaker';
    }
    p[k]=limit(n+d*.1,-1,1);
  }else p.switch(k);
  p.electrical(0);
  return '';
}
