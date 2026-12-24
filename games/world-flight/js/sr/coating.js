import {T} from './shape.js';
import {access} from './access.js';
import {spray} from './stencils.js';
import {helpers,layup} from './layup.js';
import {underSky} from './skylight.js';

// Find the nearest countersunk fastener in the local plate, rather than
// drawing every screw twice on the visible and hidden sides of a seam.
const fittings=`
  vec2 pitch=lengths/max(vec2(2.),floor(lengths/vec2(.098,.085)+.5));
  vec2 across=mod(local,pitch)-pitch*.5;
  vec2 sl=vec2(sideDist.x-.014,across.y),st=vec2(across.x,sideDist.y-.014);
  vec2 slot=dot(sl,sl)<dot(st,st)?sl:st;
  // UV pitch follows the station lines. Rebuild the tangent metric at
  // the fragment so a flush head remains round on a sloping shoulder.
  #ifndef SR_LIGHT
  if(body||pod||fin||wing){
    vec2 A=dFdx(local),B=dFdy(local);
    vec3 U=dFdx(pt),V=dFdy(pt);
    float J=A.x*B.y-A.y*B.x;
    float inv=sign(J)/max(abs(J),1.e-12);
    vec3 Tx=(U*B.y-V*A.y)*inv;
    vec3 Ty=(V*A.x-U*B.x)*inv;
    float along=clamp(length(Tx),.815,1.514);
    float shear=clamp(dot(Ty,Tx)/along,-.363,.363);
    vec2 corrected=vec2(slot.x*along+slot.y*shear,slot.y*sqrt(clamp(dot(Ty,Ty)-shear*shear,.63,2.63)));
    slot=mix(slot,corrected,joinery);
  }
  #endif
  float drill=length(slot);
  float variation=srHash(floor(local/pitch)+panel+4.1*srStyle);
  float drillPx=clamp(fwidth(drill),max(.00004,.79*px),.25);
  float bore=mix(.00372,.00513,step(.637,variation));
  float lipRing=srFillet(drill-bore,.000641,drillPx);
  float rolled=srFillet(drill-bore+.000965,.000413,drillPx);
  float beading=srFillet(drill-bore-.00106,.000892,drillPx);
  float pin=srLine(drill,bore-.00055,drillPx);
  float spin=variation*6.283185;
  vec2 tool=mat2(cos(spin),sin(spin),-sin(spin),cos(spin))*slot;
  float crossHead=1.-step(.493,variation);
  float notch=min(abs(tool.y),abs(tool.x)+1.-crossHead);
  float reach=srLine(drill,bore*(.862-.286*crossHead),drillPx);
  float drive=srFillet(notch,.000517,drillPx)*reach;
  float abrasion=srFillet(notch-.000726,.00024,drillPx)*reach;
  float seat=beading;
  float shininess=smoothstep(-.004,.004,slot.x+slot.y*.528);
  float mark=step(.991,variation)*srLine(abs(tool.x),.00056,drillPx)*srLine(abs(tool.y+.0047),.0029,drillPx);
  float fittingsMask=joinery*joint*(1.-.52*composite);
  fastener=fittingsMask*(1.18*lipRing+1.254*drive+.32*pin*(1.17-variation));
  rim=fittingsMask*(.796*seat*shininess+.42*pin*variation+.36*mark+.726*rolled+.57*abrasion);
  // A shallow drawn ring is visible in reflected light before the
  // head is large enough to resolve the drive cut. The paint is usually
  // unbroken, with occasional bright edges where a driver contacted it.
  float skirt=exp(-drill*drill*5800.)*fittingsMask;
  float rimDust=skirt*smoothstep(.004,.009,drill);
  float polished=pin*variation*variation*fittingsMask;
  float crownHead=max(0.,1.-drill*drill/(bore*bore));
  float impression=srFillet(drill-bore,.00091,drillPx);
  float toolDepth=srFillet(notch,.000725,drillPx)*(1.-smoothstep(.473,1.,drill/bore))*min(1.,bore/drillPx);
  relief+=fittingsMask*(.000072*seat-.000328*impression-.000427*toolDepth+.00016*crownHead);
  relief-=skirt*(.00018+.000096*variation);
  fastener+=rimDust*(.206+.273*variation);
  rim+=.492*polished;
  float turnMark=fittingsMask*(abrasion+rolled)*smoothstep(-.14,.37,fleck+.3*variation-.093);
  alloy+=min(.76,turnMark*.678);
  rough-=polished*.157+seat*shininess*.081*fittingsMask;
  rough+=.061*rimDust;
  float smear=local.x-.014;
  float trail=smoothstep(-.006,.004,smear)*(1.-smoothstep(.01,.16+.29*variation,smear));
  trail*=1.-smoothstep(.0001,.006+smear*.041+.003*variation,abs(across.y+.006*wash));
  run=trail*smoothstep(.59,.99,variation)*fade*draw.x*(.37+.52*streak);
  // Spot-welds and a fine folded seam just inboard of each flap edge.
  if(nozzle){
    float d=abs(outer*.452-.026);
    float w=mod(local.x-.033,.082)-.041;
    float r=length(vec2(d,w));
    float arc=srLine(abs(r-.0042),.0013,px),spot=srLine(r,.0039,px);
    rim=(spot+.47*arc)*fade;
    fastener=fade*(.695*arc+.43*srLine(d,.0011,px));
    relief+=.00029*spot-.000158*arc;
  }
`;
const close=`
  vec4 closeUp=texture2D(srPatina,pattern*1.069+pt.z*.177+seedShift)-.50196;
  vec4 grainA=texture2D(birdGrain,pattern*2.181+seedShift)-.50196;
  vec4 grainB=texture2D(birdGrain,mat2(5.46,-3.21,3.21,5.46)*pattern)-.50196;
  float grit=grainA.b+.627*grainB.r+.784*closeUp.b;
  float nick=closeUp.a+.427*grainA.a+.24*grainB.a;
  float burnish=smoothstep(.057,.4,nick)*(.48+.32*edgeWear+.2*contact+rub*.46);
  float stipple=smoothstep(.362,.691,grit+nick*.2)*smoothstep(-.2,.29,wash+closeUp.r);
  float pit=smoothstep(.497,.842,-grit-.19*fleck);
  float exposed=smoothstep(.08,.462,grit*.31+nick+.49*fleck+.43*wash+.13*streak);
  alloy=clamp(alloy+exposed*(1.25*edgeWear+.683*lip+.47*rim+.096*contact)+burnish*.497,.0,.88);
  wear=clamp(stipple*.55+burnish+.25*nick+.17*contact*exposed+.197*grit-.173*pit,-.17,1.);
  chip=smoothstep(.29,.56,exposed+burnish*.39);
  rough+=.068*grit-.181*burnish+.035*pit-.064*stipple+.061*closeUp.r;
  relief+=.000035*(.41*grit+.43*grainB.g-.77*nick-.93*pit)+.000055*closeUp.r;
`;

// Local discolouration visible on the upper shoulder of 61-7972. Fit
// individual runs downhill in aircraft space, so the diffuse stain and
// the broken specular edge survive orbiting, moving the light and slicing.
const deposits=`
  float scoured=clamp((streak+wash*.31+.23*fleck)*1.086+.41,.0,1.);
  float pale=exp(-gap*85.)*joint*scoured*(1.-land);
  coating+=vec3(.0093,.0087,.0066)*pale;
  rough-=.057*pale;
  if(body&&srUV.y>0.){
    // Narrow deposits follow the horizontal joints with subtler wear
    // around the edges of individual removable panels.
    float seam=abs(srUV.y-1.286);
    float seamWear=exp(-46.*seam)*smoothstep(11.9,16.,x)*(1.-smoothstep(27.,29.2,x));
    coating+=vec3(.006,.0056,.0049)*seamWear*(.61+scoured);
    rough-=seamWear*.058;
    if(x>16.&&x<25.&&y>.251){
      vec2 patchUV=vec2(x*.923,y*.413);
      vec4 rip=texture2D(srPatina,patchUV+.049*ox.gr)-.502;
      float peel=clamp(.032+.114*wash+.098*rip.r,.001,.069);
      float across=x-(pt.y>0.?20.129:22.759)+.053*(y-.83)+.067*dust.r+.012*rip.b;
      float slope=y-.936+.041*wash+.041*rip.r;
      // A broad pool at the joint, two tapered trails and thinner fingers
      // on the faying line. Different deposits on the two sides.
      float pool=length(vec2((across-.055)*.692,(slope-.031*ox.r+.067*across)*(3.76+1.14*streak)));
      float poolAtJoint=smoothstep(-.015,.103,.357-pool+peel+.157*streak+.138*rip.g);
      float d=across+.272-.354*slope*slope;
      float curtain=abs(d+sin(slope*16.)*.014)-(.044-.084*slope);
      float run1=(1.-smoothstep(-peel,.027,curtain+.026*rip.g))*smoothstep(-.169,-.049,slope)*(1.-smoothstep(.61,.722,slope));
      float channel=across-.231-.083*slope-.39*max(.0,slope-.22)+rip.r*.069;
      float run2=(1.-smoothstep(.016,max(.047,.112+.139*wash-.102*slope),abs(channel)))*smoothstep(-.148,.032,slope)*(1.-smoothstep(.28,.339,slope));
      float spillway=1.-smoothstep(-.026,.023,abs(across-.513-.248*slope)-.091*max(.0,slope)-.056*rip.g);
      spillway*=smoothstep(-.306,.132,slope)*(1.-smoothstep(.421,.582,slope));
      float drip=1.-smoothstep(.012,.064,abs(across+.012*sin(slope*6.9)+.431)+.052*slope);
      drip*=smoothstep(-.105,-.022,slope)*(1.-smoothstep(.16,.254,slope));
      float small=1.-smoothstep(.006,.029,abs(across-.083-.024*slope)-.039*rip.g+.026*slope);
      small*=smoothstep(-.127,-.011,slope)*(1.-smoothstep(.208,.411,slope));
      float bank=length(vec2(.88*across-.088,(slope-.636-.043*rip.r)*4.71));
      float pool2=1.-smoothstep(.172,.372,bank-.26*wash-.126*rip.r-.163*streak);
      float spill=clamp(max(max(poolAtJoint,run1),max(.84*run2,.79*pool2))+.83*small+.68*drip+.794*spillway,0.,1.);
      spill*=smoothstep(-.063,.124,.286+.51*rip.r+.628*dust.g+.11*rip.b);
      float residue=spill*(pt.y>0.?.89:.316)*clamp(.746-.225*fleck+.378*rip.r+.358*wash,.24,.931);
      float crust=4.*spill*(1.-spill);
      coating*=1.-residue*vec3(.412,.463,.507);
      coating+=crust*vec3(.00182,.00138,.00083)*scoured;
      rough+=residue*(.097+.073*rip.g)-.076*crust*scoured;
      relief+=.000033*crust;
    }
  }
  if(pod){
    // The streak fan aligns with the louver stations. The forward lip
    // gets a burnished band with pits and scattered traces of bare metal.
    float axial=x-3.218;
    float centre=abs(srUV.y)+.043*streak;
    float width=smoothstep(.057,.135,centre)*(1.-smoothstep(.259,.314,centre));
    width+=smoothstep(.487,.599,centre)*(1.-smoothstep(.744,.863,centre));
    float vents=smoothstep(-.014,.176,axial)*(1.-smoothstep(.287,1.338,axial))*width;
    vents*=clamp(.471+.84*streak+.231*wash,.03,.837);
    coating*=1.-vents*vec3(.231,.221,.212);
    rough+=.069*vents;
    float buff=exp(-max(0.,x-.029)*96.);
    float chatter=clamp(.327+.93*fleck+1.27*wash+.36*streak,0.,1.);
    coating+=buff*(vec3(.014,.011,.008)+chatter*vec3(.036,.032,.027));
    alloy+=.43*chatter*buff;
    rough-=buff*(.095+.044*chatter);
  }
`;

// A shared physical shader for both inspection and flight. The shader
// varies by level of detail only. The lay-up is a per-material uniform.
export function blackTitanium(maps,index,lite,flight){
  const m=new T.MeshStandardMaterial({color:0x34322f,roughness:.545,metalness:.06,side:T.DoubleSide});
  m.name=['Chine panels','Spar covers','Inlet doors','Tail laminate','Canopy fairing','Shock cone','Ejector shingle','Service covers'][index];
  m.defines.HL_MATT='';   // how it mirrors the hangar (fly/roomlight.js)
  m.customProgramCacheKey=()=> 'sr-airframe-62-'+(+lite)+'-'+(+flight);
  m.onBeforeCompile=sh=>{
    if(lite)sh.defines={...sh.defines,SR_LIGHT:1};
    sh.uniforms.birdGrain={value:maps.grain};sh.uniforms.srStyle={value:index};
    sh.uniforms.srPatina={value:maps.patina};sh.uniforms.srLetters={value:maps.stencils};
    const vary=`varying vec3 srCoord; varying vec2 srUV; varying float srSeed;`;
    sh.vertexShader=sh.vertexShader.replace('#include <common>',`#include <common>
      ${vary}`).replace('#include <begin_vertex>',`#include <begin_vertex>
      srCoord=position;srUV=uv;srSeed=0.;
      #ifdef USE_INSTANCING
        srSeed=float(gl_InstanceID);
      #endif`)
      // The two sides of the loft have opposite winding. Orient the
      // shadow offset to the visible face as Three does for shading.
      .replace('#include <shadowmap_vertex>',`
        #ifdef USE_SHADOWMAP
          vec3 srSavedNormal=transformedNormal;
          if(dot(transformedNormal,mvPosition.xyz)>0.)transformedNormal=-transformedNormal;
          #include <shadowmap_vertex>
          transformedNormal=srSavedNormal;
        #endif`);
    sh.fragmentShader=sh.fragmentShader.replace('#include <common>',`#include <common>
      ${vary}
      uniform sampler2D birdGrain,srPatina,srLetters;
      uniform float srStyle;
      ${helpers}
    `).replace('#include <map_fragment>',`#include <map_fragment>
      ${layup}
      vec2 seedShift=vec2(.327*srStyle+.26*srSeed,.17*srSeed+.175*srStyle);
      vec4 ox=texture2D(srPatina,mat2(.124,.028,-.045,.158)*pattern+seedShift)-.50196;
      vec4 dust=texture2D(srPatina,pattern*vec2(.392,.517)+.1*ox.rg+seedShift)-.50196;
      vec4 vapor=texture2D(srPatina,pattern*vec2(.222,.709)+.024*ox.rb+seedShift)-.50196;
      float wash=ox.r+.682*dust.r+.457*vapor.r;
      float streak=ox.g+.698*vapor.g+.397*dust.g;
      float fleck=.77*dust.b+.66*vapor.b;
      float fadeCoat=smoothstep(-.063,.346,wash+.4*streak+.087*fleck);
      float contact=exp(-gap*46.)*joint*clamp(.686+.72*wash+.327*streak,.0,1.);
      float rub=smoothstep(.06,.338,.86*dust.r+.54*ox.r+.39*vapor.g+.21*fleck);
      float relief=0.,run=0.,fastener=0.,rim=0.,alloy=0.,wear=0.,chip=0.;
      float rough=wash*.139+.073*streak+.046*fleck+.064*tone-.037*rub+.071*composite+.021*surround;
      ${flight?'':fittings}
      ${flight?'float bedding=0.,rimPaint=0.;':access}
      ${lite?'':close}
      if(cover){
        rough+=.027-.038*rub;
        wear+=.058*rub;
      }
      float weather=(wash+.39*streak+.112*fleck)*(1.-.36*smoothstep(.007,.022,px));
      vec3 tint=vec3(1.)+vec3(.455,.405,.372)*weather+vec3(.440,.402,.375)*tone;
      tint+=vec3(.139,.114,.076)*fadeCoat;
      tint*=1.+wear*.476+.38*wear*contact-.31*run-.139*contact-.26*surround;
      tint*=1.-.198*composite+.142*inlay+.161*edgeWear;
      tint*=1.-.125*heat;
      tint*=1.-bedding+rimPaint;
      vec3 coating=diffuseColor.rgb*max(tint,vec3(.178));
      coating+=vec3(.004,.00325,.0028)*rub+vec3(.012,.012,.011)*max(.0,wear);
      // Heat changes both tint and reflectivity. Blue and bronze oxide
      // bands on each moving ejector follow its own edges and trailing lip.
      if(nozzle){
        float band=srUV.x+.141*ox.g+.11*ox.r+.116*vapor.r+.12*tone;
        float blue=smoothstep(.21,.41,band)*(1.-smoothstep(.43,.628,band));
        float bronze=smoothstep(.505,.742,band)*(1.-smoothstep(.746,.903,band));
        float smoke=smoothstep(.68,1.01,band);
        coating=vec3(.0415,.0405,.039)*tint*1.23;
        coating+=vec3(-.003,.004,.013)*blue+vec3(.022,.008,-.004)*bronze;
        coating*=.99-.38*smoke+.467*edgeWear+.717*streak;
        rough-=.093+.024*blue-.061*smoke;
      }else if(pod){
        coating+=heat*vec3(.011,.006,.002)*(.631+.71*streak+.49*wash);
      }else if(spike){
        coating=mix(coating,vec3(.0262,.0255,.0245)*tint,.54);
        rough+=.034;
      }
      ${flight?'':deposits}
      ${spray}
      coating*=max(.051,1.-.718*land+.376*lip-.714*fastener+.581*rim);
      coating=mix(coating,vec3(.174,.16,.144),alloy*.49);
      diffuseColor.rgb=max(vec3(.00076),coating);
      // Ripples die into the attached edges. Shallow bulges perturb the
      // reflected light, while the airframe envelope stays continuous.
      vec2 bow=sin(3.1415926*clamp(local/lengths,.0,1.));
      float spring=bow.x*bow.y*(.53+.31*tone+.297*wash)*joint;
      relief+=.00188*flute+.00103*spring-.00069*land+.000143*lip-.000138*feathered-.00041*contact;
      relief+=.000383*ox.r+.000126*dust.r+.000051*streak+.000063*paint;
      rough+=.091*land+.037*fastener-.058*lip-.137*rim+.064*contact+.013*flute-.019*paint-.139*alloy;
    `).replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
      roughnessFactor=clamp(roughnessFactor+rough,.214,.84);`)
    .replace('#include <metalnessmap_fragment>',`#include <metalnessmap_fragment>
      metalnessFactor=clamp(metalnessFactor+.63*alloy+.122*rim-.087*composite+.079*heat+(nozzle?.36:0.),.08,.84);`)
    .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
      vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition);
      vec3 vx=cross(sy,normal),vy=cross(normal,sx);
      float jac=dot(sx,vx);
      vec3 grad=sign(jac)*(vx*dFdx(relief)+vy*dFdy(relief))/max(abs(jac),1.e-11);
      normal=normalize(normal-grad*min(1.,.56/max(.0001,length(grad))));`)
    .replace('#include <opaque_fragment>',`
      // Suppress wide grazing reflections in the flat black topcoat.
      // Bare metal and the polished fastener lips retain a sharper roll-off.
      float glance=1.-max(0.,dot(normal,normalize(vViewPosition)));
      float glare=max(dot(outgoingLight,vec3(.214,.712,.074))-.066,0.);
      float absorb=mix(1.,.364,clamp(alloy+rim+.72*wear+(nozzle?.83:0.),0.,1.));
      outgoingLight/=1.+glare*(.55+1.9*glance*glance)*absorb;
      #include <opaque_fragment>`);
    underSky(sh);
  };
  return m;
}
