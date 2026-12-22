// Independent of screen coordinates. The polish, retainer and harness
// stay registered to the helmet and sleeve as the pilot looks about.
import {T,vec,sin,cos,PI,TAU,mix,step,decal,fair} from './shape.js';
import {flushHead} from './retainers.js';

export function sunshield(b){
  const m=new T.MeshStandardMaterial({color:0x533924,roughness:.102,metalness:.923,side:T.DoubleSide});
  m.name='Smoked sunshield';
  if(!b.micro)return m;
  m.customProgramCacheKey=()=> 'sr-sunshield-54';
  m.onBeforeCompile=sh=>{
    sh.uniforms.polishTile={value:b.m.patina};
    sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nvarying vec2 visorUV;')
      .replace('#include <begin_vertex>','#include <begin_vertex>\nvisorUV=uv;');
    sh.fragmentShader=sh.fragmentShader.replace('#include <common>',`#include <common>
      uniform sampler2D polishTile;
      varying vec2 visorUV;`)
      .replace('#include <map_fragment>',`#include <map_fragment>
      vec2 disk=(visorUV-vec2(.5))*vec2(.924,.563);
      vec2 land=min(visorUV,1.-visorUV)*vec2(.408,.22);
      float border=min(land.x,land.y);
      vec4 track=texture2D(polishTile,disk*mat2(1.5,.201,-.194,1.22)+.092);
      float streak=abs(track.a-.50196);
      float mask=1.-smoothstep(.008,.022,border);
      float film=.727*smoothstep(.027,.071,abs(disk.y+.426*disk.x*disk.x))+.49*track.r;
      diffuseColor.rgb*=mix(vec3(.94,.882,1.),vec3(1.132,1.21,.864),film);
      diffuseColor.rgb+=vec3(.126,.129,.116)*streak;`)
      .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
      roughnessFactor+=streak*.136+.028*(track.g-.5)+.012*mask;`)
      .replace('#include <opaque_fragment>',`
      float slant=1.-abs(dot(normal,normalize(vViewPosition)));
      vec3 coat=mix(vec3(1.037,.982,.95),vec3(.572,1.062,1.228),smoothstep(.233,.693,slant));
      outgoingLight*=coat*(1.-.54*mask);
      outgoingLight+=vec3(.021,.026,.034)*slant+vec3(.068,.061,.051)*streak;
      #include <opaque_fragment>`);
  };
  return m;
}

export function helmetTrim(b,g,s){
  // Smooth stamped ribs meet the shell tangentially at both ends.
  const crown=(u,v,d=0)=>{
    const t=.402+.831*u;
    const X=.061-.087*u+.021*sin(PI*u)+v*.013;
    const R=Math.sqrt(Math.max(0,1-((X-.003)/.158399)**2));
    const h=d+.0042*sin(PI*u)**.62*(1-v*v)**2-.00067;
    return [X,s*cos(t)*(.144356*R+h),.003+sin(t)*(.152812*R+h)];
  };
  b.grid(g,'helmet',24,10,(u,v)=>crown(u,2*v-1));
  for(const t of [.168,.826]){
    const [x,y,z]=crown(t,0);
    flushHead(b,g,[x,y,z],vec(x,y,z).normalize().toArray(),.0031,t*2.36,'helmet');
  }
  // Leave an unbroken arc for the small LOCK legend.
  for(let k=-3;k<=3;k++){
    const a=k*.821,p=[.021+.0558*sin(a),s*.1574,.009+.0558*cos(a)];
    flushHead(b,g,p,[0,s,0],.00424,k*1.73,'steel');
  }
  b.rod(g,'keeper',[.018,.169*s,.009],[.018,.171*s,.009],.0153,.014,16);
  b.rod(g,'mag',[.018,.171*s,.009],[.018,.173*s,.009],.009,.009,6);
  flushHead(b,g,[.018,.173*s,.009],[0,s,0],.0052,-.59,'machined');
  b.plate(g,'suitFastener',[.021,.1581*s,-.046],.033,.011,[0,s,0]);
  for(const d of [-1,1]){
    b.rod(g,'joint',[.021+d*.016,s*.158,-.044],[.021+d*.021,s*.158,-.043],.00071,.00071,5);
  }
  const stem=[-.093,s*.091,-.099],coupler=[-.117,s*.112,-.121];
  b.rod(g,'keeper',stem,[-.099,s*.096,-.104],.0264,.0264,22);
  b.rod(g,'lockRing',coupler,[-.121,s*.114,-.123],.0256,.0262,22);
  b.rod(g,'machined',[-.122,s*.114,-.123],[-.126,s*.116,-.125],.0253,.0253,22);
  for(const a of [.382,1.041,1.6,2.203,2.808]){
    const n=[-cos(a),s*sin(a),0],q=(r,h)=>[n[0]*r,n[1]*r,h];
    b.rod(g,'gasket',q(.136,-.133),q(.145,-.133),.0037,.0034,10);
    b.rod(g,'steel',q(.144,-.133),q(.146,-.133),.0028,.0023,6);
  }
}

// The embroidered flag is drawn in the garment's own UV coordinates.
export function shoulder(){
  const m=decal(384,208,(ctx,w,h)=>{
    ctx.fillStyle='#ad803b';ctx.fillRect(0,0,w,h);
    ctx.save();ctx.translate(10,9);
    for(let j=0;j<13;j++){
      ctx.fillStyle=j&1?'#d6c9aa':'#87322b';
      ctx.fillRect(0,190*j/13,364,15.1);
    }
    ctx.fillStyle='#283954';ctx.fillRect(0,0,151,102.3);
    ctx.fillStyle='#e2d4b7';
    for(let i=0;i<9;i++)for(let j=0;j<6-(i&1);j++){
      const x=12.41+25.18*j+(i&1)*12.59,y=10.18*(i+1);
      ctx.beginPath();
      for(let k=0;k<10;k++){
        const r=k%2?1.94:4.64;
        ctx.lineTo(x+r*sin(.2*PI*k),y-r*cos(.2*PI*k));
      }
      ctx.fill();
    }
    ctx.restore();ctx.lineWidth=1.54;
    for(let y=1;y<h;y+=4){
      ctx.fillStyle='rgba(24,16,12,.14)';ctx.fillRect(1,y,w-2,1.44);
      ctx.fillStyle='rgba(251,248,227,.12)';ctx.fillRect(1,y+2,w-2,.96);
    }
    ctx.setLineDash([3,3]);ctx.strokeStyle='#e0be79';ctx.strokeRect(4,4,w-8,h-8);
  },'Woven sleeve insignia');
  m.roughness=.843;m.metalness=.03;
  return m;
}

const torsoSections=[[.208,.092,.151],[.261,.143,.181],[.447,.137,.17],[.623,.159,.178],[.718,.163,.198],[.787,.136,.196],[.826,.111,.166],[.855,.086,.105]];
const w=fair(torsoSections,1),h=fair(torsoSections,2);
export function tunic(b,g){
  const panel=(u,v,d=0)=>{
    const a=TAU*v,z=mix(.208,.855,1-(1-u)**1.31);
    const x=cos(a),y=sin(a);
    const tuck=sin(116*z+3.93*x+1.29*y+6*sin(z*5.334+a))+.68*sin(168*z+3*cos(a*5+z*9))+.59*sin(20*a+26*z);
    const compress=.00274+.00384*step(.027,.138,Math.abs(.576-z));
    // Shallow creases in the outer cover stop under the webbing.
    const r=d+compress*tuck*(.323+.587*Math.abs(y))*(1-.684*step(.704,.846,z));
    return [-.247+(w(z)+r)*x,(h(z)+r)*y,z];
  };
  b.grid(g,'pressure',b.micro?47:b.flight?10:25,b.micro?55:27,(u,v)=>panel(u,v),true);
  if(!b.flight)for(const a of [.21,.337,.663,.79]){
    b.grid(g,'knit',32,2,(u,v)=>panel(u,a+.0061*v,.0017));
    b.grid(g,'pressure',32,1,(u,v)=>panel(u,a+.002+.0011*v,.00224));
  }
}
