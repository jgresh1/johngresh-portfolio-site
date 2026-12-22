// Arrangement follows SR-71A manual, section I, figs 1-32 through 1-37.
// Flows, pump demand and float thresholds are simplified for the exhibit.
// Group 6B includes the common sump. A transfer changes distribution and
// mass moment only. Fuel becomes consumption only at the engine metering unit.
export const pumps=[];
for(const group of [1,2,3,4,5,6]){
  const num=group===1||group===4?4:2;
  for(let j=1;j<=num;j++){
    const legacy=group===4&&(j===2||j===3);
    const manifold=num===4?+(j===1||j===4):+(group>4);
    const k='boost'+group+j;
    pumps.push({group,n:j,k,manifold,bus:group===4?+!legacy:1-j%2,id:group+'-'+j});
  }
}
export const pumpRows=[1,2,3,4,5,6].map(i=>pumps.filter(a=>a.group===i));
export function fuelControls(p,fields,h,electric,gen){
  const s=p.sw,t=p.tanks;
  const move=(i,j,rate)=>{
    const mass=Math.max(0,Math.min(t[i],fields[j].max-t[j],rate*h));
    t[i]-=mass;t[j]+=mass;
    return mass;
  };
  // The forward auxiliary cell drains into No.1. Maintain a reserve in
  // 6B from the forward wing cells while No.6 is supplying the sump.
  move(0,1,Math.max(0,1-t[1]/fields[1].max)*11.8);
  if(t[7]<272.2&&t[6]>0)move(6,7,Math.min(14.8,Math.max(0,272.2-t[7])*.32));
  p.transfer=0;
  if(electric){
    if(s.forward)p.transfer=-move(5,1,36);
    else if(s.aft)p.transfer=move(2,5,36);
    else if(s.balance&&t[6]+t[7]<.25&&t[2]>217&&t[5]<fields[5].max*.94&&p.cg<20.17&&p.burning)p.transfer=move(2,5,3.1);
  }
  // Normal access on the left is 1, 2, 3 and 4. On the right it is
  // 1, 4, 5 and 6. A pump override augments the automatic schedule.
  // Float contacts overlap briefly before a tank empties. Otherwise the
  // last drop from one group can fail a full fixed-step demand and trip
  // the engine even with thousands of kilograms available downstream.
  if(t[4]>fields[4].max-.012)p.ventFour=true;
  if(t[4]<fields[4].max-385.55)p.ventFour=false;
  const full=p.ventFour;
  const reserve=1.2;
  const ahead=t[1]>0&&(t[1]>2310||t[4]<1640);
  const ordinary=s.balance;
  const masks=p.supply;
  const left=(t[1]>0?2:0)|(t[3]>0?8:0)|(t[3]<reserve?4:0);
  const right=(ahead?2:0)|(t[7]>0?64:0)|(t[7]<reserve?32:0);
  masks[0]=left|(t[1]+t[2]+t[3]<reserve||full?16:0);
  masks[1]=right|(t[7]+t[5]+(ahead?t[1]:0)<reserve||full?16:0);
  if(!ordinary){
    masks[0]=2|(t[1]<reserve?4:0)|(t[1]+t[2]<reserve?8:0)|(t[1]+t[2]+t[3]<reserve?16:0);
    masks[1]=64|(t[7]<reserve?32:0)|(t[7]+t[5]<reserve?16:0)|(t[7]+t[5]+t[4]<reserve?2:0);
  }
  if(t[7]+t[5]+t[4]<reserve)masks[1]|=2;
  for(const k of p.pumpFlags)k.fill(0);
  let live=0;
  for(const o of pumps){
    const {group:g,manifold:i,bus,k}=o;
    const available=t[g===6?7:g]>.00001;
    const ac=!gen||s.cart||s['gen'+bus]&&p.engines[bus].n>.42;
    const demand=masks[i]&(1<<g);
    const tank4Prime=g!==4||t[4]<fields[4].max-385.5||o.n<=2;
    const run=!!(electric&&ac&&available&&s['pump'+i]&&(s[k]||demand&&tank4Prime));
    p.boost[k]=run;
    if(run){p.pumpFlags[i][g]+=s[k]?3:1;live++}
  }
  p.amps+=live*1.27;
}
export function supplyWeight(p,side,group){
  return p.pumpFlags[side][group]+(p.sw.feed?p.pumpFlags[1-side][group]:0);
}
export function drawFrom(p,i,qty){
  const t=p.tanks;
  let total=0,used=0;
  for(let g=1;g<=6;g++)total+=supplyWeight(p,i,g);
  if(!total)return 0;
  for(let g=1;g<=6;g++){
    const weight=supplyWeight(p,i,g);
    if(!weight)continue;
    const index=g===6?7:g;
    const amount=Math.min(t[index],(qty-used)*weight/total);
    if(amount>0){t[index]-=amount;used+=amount}
    total-=weight;
  }
  // A float switch changing state within a tick should not extinguish a
  // running engine if another eligible group can still cover the demand.
  if(qty-used>1e-9){
    for(let g=1;g<=6;g++){
      if(!supplyWeight(p,i,g))continue;
      const id=g===6?7:g;
      const top=Math.min(t[id],qty-used);
      t[id]-=top;used+=top;if(qty-used<1e-9)break;
    }
  }
  p.used+=used;return used;
}
