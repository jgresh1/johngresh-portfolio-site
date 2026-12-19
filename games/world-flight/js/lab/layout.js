// A single description of the Payen intake is used for the duct loft, its
// hoops, the bulkhead openings and the path shown by the air tracer.
// Distances are in the same metres as the source mesh.
const mix=(a,b,t)=>a+(b-a)*t;
const smooth=(x,l,h)=>{
 const q=Math.max(0,Math.min(1,(x-l)/(h-l)));
 return q*q*(3-2*q);
};
export function ductAt(x,s,v) {
 const signPow=x=>Math.sign(x)*Math.abs(x)**.8;
 const arrive=smooth(x,2.005,2.496),bend=smooth(x,2.61,2.854);
 const y=.4462-.201*arrive-.051*bend,z=1.135+.059*arrive;
 const theta=2*Math.PI*(v-1/3);
 const dy=(.076-.018*arrive)*signPow(Math.cos(theta));
 const dz=(.076+.009*arrive)*signPow(Math.sin(theta));
 const q=Math.min(1,1.5*v),angle=(q-.5)*Math.PI;
 const y2=.128*Math.cos(angle);
 const z2=.128*(v>2/3?1-6*(v-2/3):Math.sin(angle));
 const t=smooth(x,2.817,3.037);
 return [x,s*mix(y+dy,y2,t),mix(z+dz,1.198+z2,t)];
}
export const CELL_FRONT=2.31,CELL_END=2.864;
// The three lobes of the tank sit between the two intake trunks, underneath
// them and in the narrow dorsal fairing. The fill hose exits on starboard.
export function cellAt(x,d=0) {
 const end=smooth(x,2.62,2.853),belt=.162-.060*end;
 const fin=smooth(x,2.298,2.87);
 const knee=.199-.087*fin,cap=.158-.108*fin;
 const side=[
   [.102,.963],[.147,.977],[.198,1.004],[.231,1.051],[.226,1.079],
   [belt+.012,1.094],[belt,1.109],[belt,1.275],[belt+.013,1.296],
   [.223-.026*end,1.318],[.234-.023*end,1.344],[.212-.031*end,1.387],
   [knee,1.422],[knee-.011,1.471],[knee-.013,1.527],
   [mix(knee,cap,.5)-.007,1.666],[cap,1.762],[cap*.875,1.787],
   [cap*.733,1.799]
 ];
 return [...side,...side.slice().reverse().map(([y,z])=>[-y,z])].map(([y,z])=>[y+Math.sign(y)*d,z+(z>1.777?d:z<.975?-d:0)]);
}
export function cellLitres(){
 let volume=0;
 for(let i=0;i<120;i++){
   const dx=(CELL_END-CELL_FRONT)/120,poly=cellAt(CELL_FRONT+dx*(i+.5));
   const area=poly.reduce((sum,[y,z],j)=>{
     const [y1,z1]=poly[(j+1)%poly.length];
     return sum+y*z1-y1*z;
   },0)/2;
   volume+=dx*area;
 }
 return volume*1000;
}
