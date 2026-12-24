import {T,group,vec,PI,TAU,sin,cos,sides,clamp,mix,step,around,sample,circular,bodyZ} from './shape.js';
import {packCover} from './parachute-pack.js';
import {card} from './payload.js';

function compartment(b,g,pack){
  const x=29.3;
  b.box(g,'dark',[x,0,.667],[1.009,.873,.048]);
  if(!b.flight){
    b.cover(g,'rubber',[29.208,0,.692],[.739,.596,.009],.004);
    for(const y of [-.236,-.117,0,.117,.236]){
      b.box(g,'seal',[29.208,y,.698],[.673,.022,.003]);
    }
  }
  for(const s of sides){
    b.grid(g,'titanium',12,1,(u,v)=>{
      const X=x+.49*s,y=.839*(u-.5);return [X,y,mix(.667,bodyZ(X,y)-.024,v)];
    });
    b.grid(g,'mag',12,1,(u,v)=>{
      const X=x+.977*(u-.5);return [X,s*.419,mix(.667,bodyZ(X,.419)-.019,v)];
    });
    b.rod(g,'steel',[28.877,s*.332,.711],[29.735,s*.332,.711],.019);
    b.rod(g,'mag',[29.664,s*.242,.699],[29.664,s*.242,.846],.051);
    b.rod(g,'steel',[29.664,s*.277,.848],[29.664,s*.226,.848],.046);
    b.rod(g,'nickel',[29.664,s*.228,.848],[29.664,0,.848],.024);
    if(!b.flight){
      const X=x+s*.483;
      const rim=sample(24,v=>[X,(v-.5)*.829,bodyZ(X,(v-.5)*.829)-.043]);
      b.wire(g,'primer',rim,.009,8,27);
      for(const i of [-2,-1,0,1,2]){
        const y=i*.159;
        b.rod(g,'primer',[X,y,.692],[X,y,bodyZ(X,y)-.041],.011,.009,10);
        b.bolt(g,[X-.012*s,y,bodyZ(X,y)-.067],[-s,0,0],.0068);
      }
      for(let i=0;i<7;i++){
        const x=28.876+.138*i;
        b.bolt(g,[x,.406*s,bodyZ(x,.419)-.057],[0,-s,0],.0078);
        b.bolt(g,[x,.305*s,.692],[0,0,1],.0087);
      }
      for(const r of [.091,.197,.225]){
        b.rod(g,'hubAlloy',[29.664,(r-.006)*s,.848],[29.664,(r+.006)*s,.848],.034,.034,16);
      }
      b.rod(g,'mag',[29.664,.276*s,.848],[29.664,.293*s,.848],.033,.033,18);
      b.bolt(g,[29.664,.294*s,.848],[0,s,0],.018);
      b.box(g,'keeper',[29.664,.242*s,.707],[.14,.114,.03]);
      b.loom(g,'cord',[[29.687,s*.27,.869],[29.711,s*.352,.754],[29.36,s*.377,.741],[28.935,s*.374,.741],[28.815,s*.303,.712]],.015,3);
    }
  }
  packCover(b,pack);
}
function tailEquipment(b,g){
  const housing=group(g,'Aft equipment',30.429,0,.57);
  b.cover(housing,'mag',[0,0,0],[1.075,.89,.487],.08);
  b.box(housing,'black',[0,0,.237],[.871,.757,.058]);
  for(const s of sides){
    b.box(housing,'dark',[0,s*.443,0],[1.009,.034,.352]);
    b.box(housing,'black',[0,s*.478,0],[.853,.048,.339]);
    card(b,housing,'aftCard',['TAIL   EQUIPMENT','SIGNAL  PROCESSOR','MODULE    04'],[0,.504*s,.018],.251,.126,[0,s,0]);
    for(const d of sides){
      for(let i=0;i<10;i++)b.box(housing,'steel',[d*(.172+i*.024),s*.51,.021],[.009,.023,.249]);
      b.rod(housing,'nickel',[.465*d,.464*s,-.151],[.465*d,.464*s,.151],.018);
      for(const t of sides)b.bolt(housing,[.465*d,.482*s,.13*t],[0,s,0],.009);
      const y=s*(.173+d*.095);
      const end=s*(.182+d*.048);
      const run=[[.524,y,.059],[.678,y,.078],[.873,end,.082],[1.047,end,.081],[1.217,end,.081]];
      b.loom(housing,d>0?'woven':'cord',run,.014,3);
      b.rod(housing,'lockRing',[1.206,end,.081],[1.231,end,.081],.028,.028,16);
    }
    b.cover(housing,'forged',[1.312,s*.182,.081],[.177,.173,.122],.017);
    for(const u of sides)b.bolt(housing,[1.308,s*.268,.081+.037*u],[0,s,0],.009);
    // Below the mixer linkage, over the two wing transfer lines, to
    // a bulkhead socket on the rear face of the last fuselage cell.
    const cable=[[-.522,.389,-.076],[-.594,.392,-.094],[-.66,.429,-.147],
      [-.755,.464,-.196],[-.884,.474,-.195],[-1.011,.469,-.197],[-1.097,.443,-.268],[-1.165,.439,-.284]];
    b.loom(housing,'sheath',cable.map(([x,y,z])=>[x,y*s,z]),.0155,3);
    const a=(x,k=0)=>[x,.439*s,-.284+k];
    b.cover(housing,'forged',a(-1.191),[.032,.089,.112],.008);
    b.rod(housing,'steel',a(-1.177),a(-1.157),.034,.028,16);
    for(const d of sides)b.bolt(housing,a(-1.175,d*.042),[1,0,0],.006,'nickel');
    b.rod(housing,'steel',[-.531,s*.281,-.259],[.523,s*.281,-.259],.024);
  }
}
function* chute(b,g){
  // Vented ribbon canopy. A 40 foot nominal diameter gives a smaller
  // projected opening under tension. Each gore has a raised load seam.
  const panels=b.flight?28:40;
  const max=4.061;
  function point(u,a,d=0){
    const t=.026+1.419*u;
    const r=(max-.421*(1-u))*cos(t)+.201;
    const billow=sin(a*panels*.5)**2*sin(t*2.091);
    const rr=r+.113*billow+d;
    return [3.812*sin(t)+.134*billow,cos(a)*rr,sin(a)*rr];
  }
  for(let i=0;i<panels;i++){
    if(i%3===0)yield;
    const angle=TAU*i/panels;
    const n=b.flight?4:7;
    for(let k=0;k<9;k++){
      const a=k/9,c=(k+.94)/9;
      b.grid(g,k%4===1?'silkLight':'silk',3,n,(u,v)=>point(mix(a,c,u),angle+TAU*v/panels));
      if(!b.flight&&k%2===0)b.grid(g,'tan',1,n,(u,v)=>point(c-.0012*u,angle+TAU*v/panels,.008));
    }
    b.wire(g,'webbing',sample(12,u=>point(u,angle,.007)),.011,5,16);
    b.wire(g,'cream',[[-10.47,.008*cos(angle),.008*sin(angle)],point(0,angle)],.0065,5);
  }
  for(const u of [0,1])b.wire(g,'webbing',sample(panels+1,t=>point(u,t*TAU)),.026,6,2*panels);
}
export function* tailKit(b,root){
  Object.assign(b.m,{khaki:b.m.lapKhaki});
  for(const [k,c]of [['silk',0xd34217],['silkLight',0xe4501d]]){
    const m=b.m[k]=b.m.wool.clone();
    m.onBeforeCompile=b.m.wool.onBeforeCompile;m.customProgramCacheKey=b.m.wool.customProgramCacheKey;
    m.color.setHex(c);m.metalness=.008;m.roughness=.646;
  }
  const aft=group(root,'Tail cone'),box=group(root,'Drag chute compartment'),pack=group(box,'Packed canopy');
  compartment(b,box,pack);yield;
  if(!b.flight)tailEquipment(b,aft);
  const mount=group(root,'Drag chute',29.66,0,1.344),cord=group(mount,'Tow bridle');
  b.rod(cord,'tan',[0,0,0],[4.545,0,0],.023,.025);
  b.rod(cord,'mag',[4.473,0,0],[4.597,0,0],.054,.047);
  const sling=group(root,'Pack anchor');
  for(const s of sides)b.rod(sling,'tan',[29.664,s*.143,.851],[29.66,0,1.344],.024);
  if(!b.flight){
    // Webbing wraps around the tow bar, meeting the riser in a shackle.
    for(const s of sides){
      b.wire(sling,'webbing',sample(24,t=>[29.664+.037*cos(t*TAU),s*.143,.848+.037*sin(t*TAU)]),.014,8,24);
      b.rod(sling,'khaki',[29.664,s*.13,.89],[29.663,s*.112,.955],.027,.026,15);
    }
    b.rod(sling,'forged',[29.66,-.058,1.344],[29.66,.058,1.344],.034,.034,18);
    b.rod(cord,'khaki',[.013,0,0],[.181,0,0],.032,.028,14);
    for(const dx of [.029,.093,.153])b.rod(cord,'webbing',[dx,0,0],[dx+.013,0,0],.033,.033,18);
    for(const s of sides)b.bolt(sling,[29.66,.058*s,1.344],[0,s,0],.021);
  }
  const parachute=group(mount,'Vented canopy',15.015,0,0);yield* chute(b,parachute);
  return {box,mount,parachute,pack,update(p,v){
    const isolated=!!v.bay||v.mode==='engine'||v.mode==='cockpit';
    const cut=v.mode==='cutaway'&&!isolated;
    aft.visible=cut&&(!v.route||v.route==='power');
    const q=step(.191,1,p.chute);
    box.visible=!isolated&&(cut&&!v.route||p.chute>.001||v.hatchLift>0);
    pack.visible=q<.071;
    mount.visible=sling.visible=!isolated&&q>.011;
    if(!mount.visible)return;
    const bloom=.018+.982*step(.48,.984,q);
    mount.scale.set(.034+.966*q,bloom,bloom);
    mount.rotation.y=-.266+.145*step(.34,.917,q)-.013*sin(3.131*p.elapsed);
    mount.rotation.z=.019*sin(2.813*p.elapsed);
    parachute.rotation.x=.092*sin(2.351*p.elapsed)+.09*p.elapsed;
  }};
}
