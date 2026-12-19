// Hangar exercise. Read the simulation on every step, including interruptions.
// The guide only locates the switch. It never starts or powers an engine.
export function cold(p){
  p.reset();
  p.preview=false;
  if(p.twin)p.sw.normal0=p.sw.normal1=false;
}
export function nextStart(p){
  const ad=p.twin,s=p.sw,count=ad?7:5;
  const action=(n,key,text,i=0,done=false)=>({n,count,key,text,i,done});
  const breaker=(n,id)=>action(n,'cb:'+id,'Push breaker back in');
  if(!p.enabled('master'))return breaker(1,'master');
  if(!s.master)return action(1,'master',ad?'Switch on master':'Switch on Contact');
  if(!p.powered)return action(1,'reset','Recharge battery');
  for(let i=0;i<p.engines.length;i++){
    const a=2+i*3,side=i?'right':'left',e=p.engines[i];
    if(ad&&s['fire'+i])return action(a,'fire'+i,'Release '+side+' shutoff',i);
    if(!p.tanks[i])return action(a,'refill','Refill '+(ad?(i?'aft':'front'):'fuel')+' tank',i);
    if(!p.enabled('pump'+i))return breaker(a,'pump'+i);
    if(ad){
      if(!p.enabled('run'+i))return breaker(a,'run'+i);
      if(!s['run'+i])return action(a,'run'+i,'Set '+side+' to RUN',i);
      if(!s['normal'+i])return action(a+1,'normal'+i,'Select '+side+' NORM',i);
    }else{
      if(!s.fuel)return action(2,'fuel','Open Essence');
      if(!s.pump0)return action(3,'pump0','Switch on Pompe');
      if(!p.enabled('ignition'))return breaker(4,'ignition');
      if(!s.ignition)return action(4,'ignition','Switch on Allumage');
      if(!p.enabled('starter'))return breaker(5,'starter');
    }
    const n=ad?a+2:5;
    if(e.start>0||e.lit&&e.n<p.spec.idle*.966)
      return action(n,'watch',!e.lit?'Cranking':e.start?'Light-off':'Stabilizing',i);
    if(!e.lit)return action(n,'start'+i,ad?'Press '+side+' starter':'Press Démarrage',i);
    if(!p.enabled('gen'+i))return breaker(n,'gen'+i);
  }
  return action(count,'inspect',ad?'Both engines running':'Palas running',0,true);
}
