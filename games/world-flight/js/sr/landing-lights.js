// Two different sealed beams on one bracket, as seen on the surviving
// 17972. X is positive back into the housing. The mounting bar stays
// behind the silvered reflectors and never comes through the lenses.
import {T,rings,sides,cos,sin,TAU,circular} from './shape.js';

export function approachLamps(b,g,btm){
  const m=b.m;
  m.landingLight=new T.MeshStandardMaterial({
    color:0xd8c7a4,metalness:.881,roughness:.142,side:T.DoubleSide,
    emissive:0xffdeaa,emissiveIntensity:0
  });
  m.landingLight.name='Parabolic reflector';
  if(!b.flight){
    m.lampBulb=new T.MeshStandardMaterial({color:0xe5daca,roughness:.231,metalness:.46,emissive:0xfff5df,emissiveIntensity:0});
    m.lampBulb.name='Landing lamp';
    m.lampLens=new T.MeshStandardMaterial({color:0xb2c5bc,transparent:true,opacity:.229,
      depthWrite:false,side:T.DoubleSide,metalness:.283,roughness:.097,emissive:0xffedc9,emissiveIntensity:0});
    m.lampLens.name='Fluted headlight glass';m.lampLens.forceSinglePass=true;
  }
  const cross=-btm+.091;
  b.rod(g,'forged',[-.086,-.161,cross],[-.086,.164,cross],.018,.018,16);
  b.cover(g,'mag',[-.078,0,cross],[.055,.129,.084],.015);
  for(const d of sides){
    const Y=.097*d,Z=cross-.034*d,R=d>0?.109:.078,X=d>0?-.196:-.142,angle=d>0?.078:.181;
    // Point the searchlight a little below the horizon. The flatter
    // glass and lower aim of the small lamp spread light more widely.
    const ca=cos(angle),sa=sin(angle),n=b.flight?24:b.lite?32:64;
    const pos=(x,y=0,z=0)=>[X+R*(ca*x-sa*z),Y+y*R,Z+R*(ca*z+sa*x)];
    const at=(x,t,r)=>pos(x,r*cos(t),r*sin(t));
    const shell=(mat,pts)=>b.add(g,mat,rings(pts.map(([x,r])=>[x*R,r*R]),n).rotateY(-angle).translate(X,Y,Z));
    const bar=[-.086,Y,cross];
    b.rod(g,'steel',pos(.694),bar,.028,.021);
    b.rod(g,'iron',pos(.83),pos(1.14),.021,.016);
    shell('mag',[[.98,.082],[.935,.29],[.687,.557],[.377,.878],[.174,.978],[.004,1.]]);
    shell('keeper',[[.159,.975],[.112,1.006],[.052,1.009],[-.031,.989],[-.053,.95],[-.044,.877],[.03,.874]]);
    shell('landingLight',[[.664,.003],[.656,.137],[.608,.286],[.555,.394],[.447,.561],[.282,.717],[.087,.836],[.012,.86]]);
    if(b.flight)continue;
    shell('rubber',[[.088,.939],[.059,.866],[-.037,.868],[-.045,.921]]);
    shell('nickel',[[.039,.98],[-.047,.966],[-.063,.928],[-.049,.893]]);
    shell('dark',[[.16,.982],[.132,1.009],[.123,1.021]]);
    shell('steel',[[.655,.142],[.39,.106],[.379,.077],[.369,.013]]);
    b.bead(g,'lampBulb',pos(.299),R*.101,[1.41,1,1]);
    for(const s of sides)b.rod(g,'nickel',pos(.397,s*.046),pos(.243,s*.047),.0012);
    b.rod(g,'ceramic',pos(.239,-.068),pos(.239,.068),.0023);
    b.grid(g,'lampLens',b.lite?9:26,n,(u,v)=>{
      const r=.882*u,y=r*cos(v*TAU),z=r*sin(v*TAU);
      const facet=b.lite?0:cos(32*y)*(d===1?.0018:.0041)*(.89-r);
      return pos(-.11+.087*r*r+facet,y,z);
    },true);
    if(!b.lite){
      // Moulded glass borders and short horizontal prisms.
      for(const r of [.789,.813]){
        const x=-.11+.087*r*r;
        shell('lampLens',[[x,r-.014],[x-.012,r],[x,r+.012]]);
      }
      for(let j=-6;j<=6;j++){
        const y=j*.107,w=Math.sqrt(.60-y*y);
        b.grid(g,'lampLens',10,2,(u,v)=>{
          const z=w*(u*2-1),Y=y+.016*(v-.5);
          return pos(-.105+.087*(Y*Y+z*z)+.008*Math.abs(v-.5),Y,z);
        });
      }
    }
    circular(6,t=>b.bolt(g,at(-.057,t,.937),[-ca,0,-sa],.00356,'steel'),.13);
    const tip=pos(.624,.539*d,.029);
    b.loom(g,'cord',[tip,pos(.734,.671*d,.155),[-.036,d*.182,cross+.04],
      [-.038,d*.149,cross+.092],[-.028,.063*d,-btm+.288]],.0049,2,'nickel');
    b.rod(g,'keeper',[-.086,Y,cross],[-.086,.178*d,cross],.021);
    b.bolt(g,[-.086,.178*d,cross],[0,d,0],.013);
  }
}

export function lightPower(materials,p){
  const on=+(p.powered&&p.sw.landing);
  materials.landingLight.emissiveIntensity=on*3.9;
  if(materials.lampBulb){
    materials.lampBulb.emissiveIntensity=on*17.6;
    materials.lampLens.emissiveIntensity=on*1.91;
    materials.lampLens.opacity=.236+.154*on;
  }
}
