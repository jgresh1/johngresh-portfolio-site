import {T,decal,PI,TAU} from './shape.js';
import {palette} from '../lab/metal.js';

import {blackTitanium} from './coating.js';
import {stencils} from './stencils.js';
import {patina} from './patina.js';

// (`ready`: pictures made beforehand, one at a time, by a page that must not stop for them)
export function finishes(lite,flight=false,ready={}) {
  const m=palette(lite||flight,ready.grain);
  m.patina=ready.patina||patina(lite);m.stencils=ready.stencils||stencils();
  for(const [i,key] of ['skin','wing','cowl','fin','hood','spike','petal','panelCover'].entries())m[key]=blackTitanium(m,i,lite,flight&&lite);
  for(const [key,color,r=.51,t=.38,src='black'] of [
    ['inletCap',0x413f3e,.564,.667,'forged'],['j58Case',0x5e6364,.532,.693,'cast'],
    ['bleedWall',0x50504d,.483,.711,'pressed'],
    ['surround',0x29292b,.472,.377,'paintedTub'],
    ['shutter',0x2a2826,.48,.49,'iron'],
    ['lipSeal',0x141519,.809,.093,'rubber'],['joint',0x101217,.73,.19],['graphite',0x1e2026],['bleed',0x383b42,.39,.68],
    ['red',0xb82427,.538,.17,'fire'],['mark',0x9f2929,.58,.26,'fire'],['seal',0x191719,.81,.07,'rubber'],
    ['tan',0xb7916b,.56,.13,'webbing'],['tire',0x666664,.77,.14,'rubber'],['keeper',0x726854,.45,.65,'cast'],['hubAlloy',0x51493c,.462,.671,'cast'],
    ['gasket',0x403633,.734,.12,'rubber'],['seat',0x282b31,.68,.11,'clothBack'],['pad',0x923a29,.67,.11,'hidePiping'],
    ['cover',0x5a5f62,.54,.72,'jacket'],['blackPaint',0x17191b,.62,.28,'dash'],['mag',0x626362,.42,.78,'cast'],
    ['insideDoor',0x84837c,.52,.40,'pressed'],
    ['insulator',0x9d7d57,.839,.058,'webbing'],['insulatorSeam',0x745f47,.894,.064,'webbing'],
    ['shield',0x793b32,.641,.482,'burner'],['oxide',0x532b27,.578,.653,'iron'],
    ['grey',0x454b50,.68,.05,'paintedTub'],['rimDark',0x353234,.64,.473,'iron'],['honey',0xc59731,.64,.09,'webbing'],
    ['fastCap',0x4b4947,.398,.682,'machined'],['rescueRim',0xad7b29,.421,.367,'enamel'],['inspection',0x262523,.549,.285,'dash'],
    ['lockRing',0x555453,.476,.63,'cast'],['plateLip',0x433f40,.584,.532,'black'],
    ['oxidized',0x483b3d,.492,.744,'heat'],['blued',0x384145,.547,.723,'burner'],['sooted',0x29262a,.639,.561,'heat'],
    ['interleaf',0x55524f,.345,.701,'cone'],['thermalSeal',0x241f21,.53,.37,'burner'],
    ['hot',0x614e49,.56,.68,'heat'],['titanium',0x848681,.427,.749,'cast'],['thermal',0x965f47,.57,.74,'burner'],
    ['black',0x2b2a28,.44,.54],['haze',0x243235,.136,.49,'glass'],['yellow',0xe3af37,.482,.163,'enamel'],['plenum',0x393839,.512,.735,'cone']
  ]){
    const b=m[src],n=m[key]=b.clone();n.onBeforeCompile=b.onBeforeCompile;n.customProgramCacheKey=b.customProgramCacheKey;
    n.name=key;n.color.setHex(color);n.roughness=r;n.metalness=t;
  }
  m.red.polygonOffset=true;m.red.polygonOffsetFactor=-1.7;m.red.polygonOffsetUnits=-2;
  m.glazing=new T.MeshStandardMaterial({color:lite?0x26302f:0x1b2221,roughness:.05,metalness:0,opacity:lite?.44:.346,transparent:true,depthWrite:false,side:T.DoubleSide});
  m.glazing.name='Silica windows';m.glazing.forceSinglePass=true;
  if(!lite){
    glazing(m.glazing,m.patina);
    // Low-level second reflection from the insulated forward pane.
    m.windReturn=new T.MeshStandardMaterial({color:0x8da89e,metalness:.43,roughness:.094,
      transparent:true,opacity:.075,depthWrite:false,side:T.DoubleSide});
    m.windReturn.name='Inside face • windscreen';m.windReturn.forceSinglePass=true;
  }
  return m;
}
function glazing(glass,tile){
  // Laminated windows. Keep the surface grain on the glass as the view
  // turns, with more reflection at grazing angles and a muted amber tint.
  glass.customProgramCacheKey=()=> 'sr-window-62';
  glass.onBeforeCompile=sh=>{
    sh.uniforms.polishTile={value:tile};
    sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 silica;')
      .replace('#include <begin_vertex>','#include <begin_vertex>\nsilica=position;');
    sh.fragmentShader=sh.fragmentShader.replace('#include <common>',`#include <common>
      uniform sampler2D polishTile;
      varying vec3 silica;`)
      .replace('#include <map_fragment>',`#include <map_fragment>
      vec2 sUV=vec2(silica.x+.302*silica.y,silica.z-.626*abs(silica.y));
      vec4 coat=texture2D(polishTile,sUV*.307);
      vec4 wipe=texture2D(polishTile,sUV*mat2(1.56,-.24,.2,1.51));
      float bloom=smoothstep(.61,.948,coat.r+.234*wipe.g);
      float hair=abs(wipe.a-.50196);
      float viewOutside=smoothstep(.513,1.786,length(vViewPosition));
      diffuseColor.rgb*=mix(vec3(.838,.963,1.),vec3(1.239,1.052,.711),bloom);
      diffuseColor.rgb+=vec3(.212,.209,.194)*hair;`)
      .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
      roughnessFactor+=bloom*.042+hair*.139+(coat.g-.49)*.033;`)
      .replace('#include <opaque_fragment>',`float slant=1.-abs(dot(normal,normalize(vViewPosition)));
      // A pane two panes thick: it holds back a little of what is behind it, more when looked through at a slant, and
      // its coated faces mirror the rest of the room in a faint straw colour. The mirror is laid over the whole
      // pane, not thinned by how clear the glass is.
      float held=clamp(.10+.13*viewOutside+(.20+.22*viewOutside)*pow(slant,2.6)+.05*bloom+.28*hair,.08,.72);
      vec3 mirror=(reflectedLight.directSpecular+reflectedLight.indirectSpecular)*mix(vec3(1.),vec3(1.34,1.25,1.05),viewOutside);
      vec3 body=reflectedLight.directDiffuse+reflectedLight.indirectDiffuse+totalEmissiveRadiance;
      diffuseColor.a=clamp(held+dot(mirror,vec3(.3,.6,.1)),held,.96);
      outgoingLight=(mirror+body*held)/diffuseColor.a;
      #include <opaque_fragment>`);
  };
}
export function ink(name,w,h,draw){
  const m=decal(w,h,draw,name);
  m.alphaTest=.327;m.roughness=.584;m.metalness=.166;
  m.polygonOffset=true;m.polygonOffsetUnits=-2;m.polygonOffsetFactor=-1.85;
  return m;
}
export function block(name,lines,tint='#b33935',w=512,h=160){
  return ink(name,w,h,(c,w,h)=>{
    c.textAlign='center';c.fillStyle=tint;c.textBaseline='middle';
    lines.forEach((line,i)=>{c.font='bold '+(h*.92/lines.length)+'px Arial';c.fillText(line,w*.5,(i+.53)*h/lines.length,w*.961)});
  });
}
