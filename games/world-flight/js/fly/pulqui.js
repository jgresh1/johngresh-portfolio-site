// FMA I.Ae. 33 Pulqui II • the airframe, cockpit and Rolls-Royce Nene II exported
// from the interactive reconstruction. Geometry stays in metres, +X aft, +Y right, +Z up.
// Camera shots, chase flight and cross sections all use this same articulated aircraft.
import * as THREE from 'three';
import { ATMO, patch } from '../atmo.js';
import { navigationLenses } from './lighting.js';
import { Jet, fetchBin, clearMaterial } from './jet.js';
import { neneFlowSpeed, rotorOptics } from './nene.js';
import { poseAviator } from './pulqui-crew.js';
import { ShadowProxy } from './merge.js';
import { FINE } from './finish.js';
import { skinUniforms, skinSteps, skinPars, skinBend, skinGloss } from './pulqui-skin.js';

export const PULQUI_VIEW = { dist: 18.35, height: 3.84, min: 9.5, size: 1.98, trackingShot: true };
export const PULQUI_VERSION = 6;
const D = Math.PI / 180, TAU = Math.PI * 2;
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
const body = new THREE.Matrix4().makeBasis(Z, X, Y);
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const v = (a) => new THREE.Vector3().fromArray(a);
const one = (a) => ({ value: a });

function unpack(bytes, offset, length, ArrayType) {
  const out = new ArrayType(length);
  const bytesPer = out.BYTES_PER_ELEMENT;
  let value = 0;
  for (let i = 0; i < length; ++i) {
    let delta = bytes[offset + i];
    if (bytesPer > 1) delta |= bytes[offset + i + length] << 8;
    if (bytesPer > 2) delta |= (bytes[offset + i + 2 * length] << 16) | (bytes[offset + i + 3 * length] << 24);
    out[i] = value = (value + delta) | 0;
  }
  return out;
}

function vectors(bytes, info, n) {
  const size = info.length, result = new Float32Array(n * size);
  for (let a = 0; a < size; ++a) {
    const [offset, start, scale] = info[a], src = unpack(bytes, offset, n, Uint16Array);
    for (let i = 0; i < n; ++i) result[i * size + a] = start + src[i] * scale;
  }
  return result;
}

// Written in steps, so that the full model's three million points can be unpacked between frames (loadPulqui).
function* geometry(g, bytes, palette) {
  const geo = new THREE.BufferGeometry(), n = g.n;
  const attr = (name, a, k, normalize = false) => geo.setAttribute(name, new THREE.BufferAttribute(a, k, normalize));
  attr('position', vectors(bytes, g.pos, n), 3); yield;
  // The painted sheets and the glass carry sixteen bits a direction: eight show as steps in what they mirror.
  const fineNormals = !!g.fineNormals, Dir = fineNormals ? Int16Array : Int8Array;
  const normal = new Dir(n * 3);
  g.nrm.forEach((offset, j) => {
    const s = unpack(bytes, offset, n, Dir);
    for (let i = 0; i < n; ++i) normal[i * 3 + j] = s[i];
  });
  attr('normal', normal, 3, true); yield;
  // how much of the open air each point sees (tools/bake_pulqui_shade.cjs); all of it where nothing was worked out
  attr('openAir', g.ao == null ? new Uint8Array(n).fill(255) : unpack(bytes, g.ao, n, Uint8Array), 1, true);
  if (g.uv) attr('uv', vectors(bytes, g.uv, n), 2);
  // (the covers of the lights know no distance to a frame: as far as can be, or the canopy's shader takes them for all rim)
  else if (g.clear) attr('uv', new Float32Array(n * 2).fill(1), 2);
  yield;
  const data = new Uint8Array(n * 4), paint = new Uint8Array(n * 3);
  const mid = g.mat == null ? null : unpack(bytes, g.mat, n, Uint16Array);
  const tone = g.tone == null ? null : unpack(bytes, g.tone, n, Uint8Array);
  for (let i = 0; i < n; ++i) {
    const p = palette[mid ? mid[i] : g.m];
    paint[i*3] = p[0]; paint[i*3+1] = p[1]; paint[i*3+2] = p[2];
    if(tone){
      const gain=Math.sqrt(tone[i]/176);
      for(let j=0;j<3;j++)paint[i*3+j]=Math.min(255,Math.round(p[j]*gain));
    }
    data[i*4] = p[3]; data[i*4+1] = p[4]; data[i*4+2] = p[5]; data[i*4+3] = p[6];
  }
  attr('color', paint, 3, true);
  attr('finish', data, 4, true); yield;
  if (g.clip) attr('sectionDistance', vectors(bytes, [g.clip], n), 1);
  geo.setIndex(new THREE.BufferAttribute(unpack(bytes, g.idx, g.t * 3, n > 65535 ? Uint32Array : Uint16Array), 1)); yield;
  geo.computeBoundingBox(); geo.computeBoundingSphere();
  return geo;
}

async function texture(bytes, rec) {
  const blob = new Blob([bytes.subarray(rec.start, rec.start + rec.length)], { type: 'image/webp' });
  let source = null, bitmap = false;
  // HTMLImageElement also works in browsers that cannot flip a WebP in createImageBitmap.
  if (globalThis.createImageBitmap) {
    try { source = await createImageBitmap(blob, { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); bitmap = true; }
    catch { /* image decode below */ }
  }
  if (!source) {
    const url = URL.createObjectURL(blob);
    try { source = new Image(); source.src = url; await source.decode(); }
    finally { URL.revokeObjectURL(url); }
  }
  const t = new THREE.Texture(source);
  t.flipY = !bitmap; t.name = 'Pulqui / ' + rec.name; t.colorSpace = rec.sheet || rec.name === 'raised' ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  if (rec.repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.fromArray(rec.repeat); }
  t.anisotropy = 8; t.needsUpdate = true;
  return t;
}

// Light that comes from everywhere at once (the sky, the hangar's walls) reaches a point only through the part of the
// open air it can see. Pale paint gives some of it back between its own surfaces, so its corners are not as dark as a
// tyre's. A reflection is cut off sooner than soft light, and sooner the smoother the surface is.
const SHADE = /* glsl */`
  {
    float air = pAir;
    #ifdef PU_CABIN
      // under a clear canopy the light has also been round the cabin's own walls
      if (puCabin > .5) air = mix(air, 1., .46);
    #endif
    vec3 body = clamp(diffuseColor.rgb, 0., .95);
    vec3 back = max(vec3(air), ((air * (2.0404 * body - .3324) + (-4.7951 * body + .6417)) * air + (2.7552 * body + .6903)) * air);
    reflectedLight.indirectDiffuse *= back;
    float facing = saturate(dot(geometryNormal, geometryViewDir));
    reflectedLight.indirectSpecular *= saturate(pow(facing + air, exp2(-16. * material.roughness - 1.)) - 1. + air);
    #ifdef USE_CLEARCOAT
      clearcoatSpecularIndirect *= saturate(pow(facing + air, exp2(-16. * material.clearcoatRoughness - 1.)) - 1. + air);
    #endif
  }
`;
// hooks that atmo.js's patch does not have: the shade above, and the top coat of a physical material
function shaded(material, coat = '') {
  const compile = material.onBeforeCompile;
  material.onBeforeCompile = (s, r) => {
    compile(s, r);
    s.fragmentShader = s.fragmentShader.replace('#include <aomap_fragment>', SHADE)
      .replace('#include <clearcoat_normal_fragment_begin>', '#include <clearcoat_normal_fragment_begin>\n#ifdef USE_CLEARCOAT\n clearcoatNormal = normal;\n#endif')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n' + (coat ? '#ifdef USE_CLEARCOAT\n' + coat + '\n#endif' : ''));
  };
  return material;
}

// The painted sheets themselves (hull, wings, fin, tailplane). pulqui-skin.js works out joints, rivets, doors, dents
// and dirt; what is here is the sweep of the opening view, the inside of a sheet and the lights at night.
const sheetShader = (fine) => ({
  vertPars: 'attribute float openAir; varying float pAir; varying vec3 pLocal; varying vec3 vSkAft;',
  vert: 'pLocal = position; pAir = openAir; vSkAft = (modelViewMatrix * vec4(1., 0., 0., 0.)).xyz;',
  fragPars: `${fine ? '#define SK_FINE\n' : ''}varying float pAir; varying vec3 pLocal; varying vec3 vSkAft;
    uniform float puPulse, puSweep, puLayer;
    ${skinPars}`,
  map: `
    float cutGap = vWp.z + 4.60 - puSweep;
    bool cutting = puSweep < 8.0 && abs(puLayer) > .5;
    if (cutting && cutGap * puLayer < 0.) discard;
    vec3 skN = normalize(vNormal) * (gl_FrontFacing ? 1. : -1.);
    SkinCoat skCoat = skinFinish(vMapUv, skN, skinInk(map, vMapUv), normalize(vSkAft));
    if (!gl_FrontFacing) { skCoat.colour = vec3(.093, .101, .073); skCoat.rough = .7; skCoat.metal = 0.; skCoat.coat = 0.; }
    diffuseColor.rgb = skCoat.colour;`,
  rough: 'roughnessFactor = skCoat.rough;',
  metal: 'metalnessFactor = skCoat.metal;',
  normal: fine ? skinBend : '',
  emissive: `
    if (cutting) totalEmissiveRadiance += vec3(1.4,.62,.135) * (1.-smoothstep(.003,.034,abs(cutGap)));
    if (uNight > .01 && puSweep > 8.) {
      totalEmissiveRadiance += diffuseColor.rgb * uNight * .043 * (.54+.46*max(0.,vWn.y));
      vec3 lampDelta = pLocal-vec3(-.28,0.,.957);
      totalEmissiveRadiance += vec3(.18,.002,.001)*puPulse*uNight*exp(-9.*dot(lampDelta,lampDelta));
    }`,
});

// Value noise out of a small block of random numbers. Worked out in the shader instead, the same noise took a graphics
// card's compiler six times as long to build, and these are a dozen shaders.
const GRAIN = /* glsl */`
  uniform sampler3D puGrain;
  float kh3(vec3 p){ return textureLod(puGrain, (floor(p)+.5)*.015625, 0.).r; }
  float kvn(vec3 p){ vec3 i=floor(p), u=p-i; u*=u*(3.-2.*u); return textureLod(puGrain, (i+u+.5)*.015625, 0.).r; }
  float kfbm(vec3 p){ return .5*kvn(p)+.3*kvn(p*2.1+7.)+.2*kvn(p*4.3+3.); }
`;
let grainBlock = null;
function grain() {
  if (grainBlock) return grainBlock;
  const data = new Uint8Array(64 ** 3); let s = 20650209;
  for (let i = 0; i < data.length; i++) { s = Math.imul(s ^ s >>> 15, 1 | s) + 0x6D2B79F5 | 0; data[i] = (s ^ s >>> 14) >>> 24; }
  const t = grainBlock = new THREE.Data3DTexture(data, 64, 64, 64);
  t.format = THREE.RedFormat; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping;
  t.unpackAlignment = 1; t.name = 'Pulqui / grain'; t.needsUpdate = true;
  return t;
}

// What each stock of the airframe looks like from close to (the marks are set by tools/pack_pulqui.js): 84 sprayed
// enamel (85 the same, on the fittings in the intake), 86 the dark sheet round the jet pipe, 87 and 88 the tyres, 89 castings, 90 the polished legs, 91 rubber and
// hose, 92 bare sheet. Grime gathers where little air reaches.
const STOCK = /* glsl */`
  if (pMark>83.5 && pMark<93.) {
    float px=length(fwidth(pLocal)), near=1.-smoothstep(.0004,.0030,px), close=1.-smoothstep(.00012,.0009,px);
    float mid=kfbm(pLocal*23.+4.), wash=smoothstep(.95,.25,pAir)*(.35+.9*mid);
    float grit=(kvn(pLocal*1450.)-.5)*close;
    if (pMark<85.5) {
      float runs=kvn(vec3(pLocal.x*7.,pLocal.y*210.,pLocal.z*95.));
      vec3 own=diffuseColor.rgb*(pFinish.g>.2?1.:.962);
      float dirt=.05+.03*smoothstep(.62,.95,runs)+.36*smoothstep(.95,.25,pAir)*(.62+.35*mid);
      // the end of the hull is dulled by the jet, on these parts as on the sheets round them
      float hot=smoothstep(2.60,4.10,pLocal.x)*step(abs(pLocal.y),.75)*step(pLocal.z,1.1);
      dirt+=hot*hot*(.08+.07*smoothstep(.35,.75,kvn(vec3(pLocal.x*3.,pLocal.y*70.,pLocal.z*70.))));
      own=mix(own,own*vec3(1.02,.93,.80),hot*.6);
      float speck=smoothstep(.93,.97,kvn(pLocal*470.))*smoothstep(.55,.8,mid)*near;
      diffuseColor.rgb=mix(own*(1.+.02*broad+.015*(mid-.5)),vec3(.105,.088,.068),clamp(dirt,0.,.85));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.235,.262,.135),speck*.8);
      pRough=.44+.05*broad+.30*dirt+.08*grit; pMetal=0.; pCoat=(1.-.8*dirt)*(1.-speck); pNoise=0.;
      pHeight=.0000016*(kvn(pLocal*390.)-.5)*near*3.+.0000022*grit-.00003*speck;
    } else if (pMark==86.) {
      // heat-proof paint, burnt: straw, brown and a blue bloom towards the end, streaked by the gas
      float angle=atan(pLocal.y,pLocal.z-.09), back=smoothstep(3.72,4.60,pLocal.x+(mid-.5)*.22);
      float run=.55*kvn(vec3(pLocal.x*2.3,angle*31.,1.))+.45*kvn(vec3(pLocal.x*4.1+3.,angle*97.,4.));
      vec3 c=mix(vec3(.058,.056,.057),vec3(.118,.096,.078),back*(.35+.9*mid));
      c=mix(c,vec3(.082,.086,.104),.55*smoothstep(.45,.75,kfbm(pLocal*8.+9.))*back);
      c*=.80+.45*run;
      float chip=smoothstep(.90,.95,kvn(pLocal*360.+3.))*smoothstep(.5,.8,mid)*near;
      diffuseColor.rgb=mix(c,vec3(.33,.31,.29),chip);
      pRough=.63+.16*(mid-.5)+.10*run+.10*grit; pMetal=mix(.08,.8,chip); pCoat=0.; pNoise=0.;
      pHeight=.0000050*grit+.000004*(kvn(pLocal*300.)-.5)*near-.00002*chip;
    } else if (pMark==87. || pMark==88.) {
      float R=pMark==87.?.325:.223, half_=pMark==87.?.091:.088, r=length(pLocal.xz)/R, w=abs(pLocal.y)/half_, a=atan(pLocal.z,pLocal.x);
      float crown=smoothstep(.955,.985,r), wall=1.-crown;
      // rubber is dark grey, bleached by the sun and by dust; the part that runs on concrete is scuffed pale
      vec3 c=vec3(.0268,.0264,.0262)*(1.+.30*(broad+mid-.5));
      float scuff=crown*(.35+.65*smoothstep(.95,.3,w))*(.55+.7*kvn(vec3(a*9.,pLocal.y*130.,2.)));
      c=mix(c,vec3(.092,.088,.083),.55*scuff);
      c=mix(c,vec3(.128,.119,.106),wall*(.10+.20*smoothstep(.45,.85,kfbm(vec3(a*3.,r*21.,w*3.))))+.35*smoothstep(.62,.50,r));
      float rib=0.;
      for(int i=0;i<4;i++){float at=i==0?.63:i==1?.70:i==2?.865:.915;rib+=1.-smoothstep(.0012,.0028,abs(r-at)*R);}
      float word=0.;
      #ifdef USE_MAP
        word=(sampledDiffuseColor.g-.38)*2.;
      #endif
      word=clamp(word,-.5,1.)*wall;
      float sipe=crown*(1.-smoothstep(.00025,.0009,abs(fract(a*R/.011)-.5)*.011))*step(.35,kvn(vec3(floor(a*R/.011)*.7,floor(pLocal.y*70.),5.)))*near;
      c*=1.+.35*word-.35*sipe;
      diffuseColor.rgb=c;
      pRough=.86-.10*word*wall-.05*scuff+.10*grit; pMetal=0.; pNoise=0.;
      pHeight=.00030*word*near+.00035*rib*near-.0002*sipe+.000022*grit+.00001*(kvn(pLocal*420.)-.5)*near;
    } else if (pMark==89.) {
      float sand=(kvn(pLocal*620.)-.5)*near;
      diffuseColor.rgb*=.86+.20*mid+.16*sand+.10*grit;
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.050,.042,.034),clamp(.10+.75*wash+.22*smoothstep(.6,.85,kfbm(pLocal*61.)),0.,.88));
      pRough=clamp(pFinish.r+.14+.30*wash+.10*sand,.3,.9); pMetal*=1.-.65*clamp(wash,0.,1.);
      pHeight=.000016*sand+.000006*grit; pNoise*=.3;
    } else if (pMark==90.) {
      float line=(kvn(pLocal*vec3(900.,900.,14.))-.5)*near, oil=smoothstep(.45,.8,kfbm(pLocal*vec3(14.,14.,5.)));
      diffuseColor.rgb*=.92+.10*line; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.20,.16,.11),.20*oil);
      pRough=.10+.10*line+.16*oil; pNoise=0.;
    } else if (pMark==91.) {
      diffuseColor.rgb=mix(diffuseColor.rgb*(.8+.4*mid),vec3(.10,.088,.072),.14+.25*wash);
      pRough=clamp(pFinish.r+.12+.1*grit,.4,.92); pMetal*=.3; pHeight=.000010*grit; pNoise=0.;
    } else {
      float roll=(kvn(pLocal*vec3(22.,1300.,1300.))-.5)*near;
      diffuseColor.rgb*=.90+.13*mid+.08*roll;
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.060,.050,.040),clamp(.06+.62*wash,0.,.8));
      pRough=clamp(pFinish.r+.06+.12*(mid-.5)+.07*roll+.25*wash,.2,.9); pHeight=.0000022*roll; pNoise*=.4;
    }
  }
`;

// The two channels to the engine and the wall between them: rolled sheets riveted to rings, sprayed the hull's pearl
// at the mouth and dulled with what the engine has breathed. (joints across the flow every 0.36 m, one along the top)
const DUCT = /* glsl */`
  if (puDuct>.5 && pMark<84.5) {
    diffuseColor.rgb=mix(vec3(.76,.75,.70),diffuseColor.rgb,smoothstep(-4.97,-4.51,pLocal.x));
    float px=length(fwidth(pLocal)), close=1.-smoothstep(.0004,.0026,px), wide=1.-smoothstep(.002,.012,px);
    // the wall is the part that does not face the middle of the hole
    vec3 face=normalize(cross(dFdx(pLocal),dFdy(pLocal)));
    bool wall_=abs(dot(face.yz,normalize(pLocal.yz+1.e-4)))<.62 || abs(face.x)>.8 || (abs(face.y)>.5 && abs(pLocal.y)<.19);
    float r=max(.05,length(pLocal.yz)), a=wall_ ? pLocal.z : atan(pLocal.y,pLocal.z)*.33;
    float at=pLocal.x+4.83, dx=(fract(at/.36+.5)-.5)*.36, da=wall_ ? 9. : (fract(a/.52+.27)-.5)*.52;
    float joint=max(clamp(1.-abs(dx)/(.0007+px),0.,1.)*.0007/(.0007+px*.5),clamp(1.-abs(da)/(.0007+px),0.,1.)*.0007/(.0007+px*.5));
    vec2 one_=vec2(abs(dx)-.010,(fract(a/.024)-.5)*.024), two=vec2((fract(at/.024)-.5)*.024,abs(da)-.010);
    vec2 n=dot(one_,one_)<dot(two,two)?one_:two;
    float d=length(n), k=kh3(vec3(floor(at/.024),floor(a/.024),3.));
    float ring=clamp(1.-abs(d-.0026)/(.00025+px),0.,1.)*close, head=clamp(.5-(d-.0026)/px,0.,1.)*close;
    if (wall_ && pLocal.x<-4.70) {
      // the nose of the wall is one sheet wrapped round three ribs, with a row of rivets along each, evenly spaced round
      // the curve
      float bend=atan(abs(pLocal.y),max(.15-(pLocal.x+5.061),.0005));
      float round_=pLocal.x<-4.912 ? .15*min(bend,1.571) : .2356+pLocal.x+4.912;
      vec3 up=abs(pLocal.z-vec3(.212,-.068,-.262));
      vec2 row=vec2(min(up.x,min(up.y,up.z)),(fract(round_/.026)-.5)*.026);
      if (length(row)<d) { d=length(row); k=kh3(vec3(floor(round_/.026)+step(0.,pLocal.y)*50.,floor(pLocal.z*9.),3.)); }
      ring=clamp(1.-abs(d-.0026)/(.00025+px),0.,1.)*close; head=clamp(.5-(d-.0026)/px,0.,1.)*close;
    }
    float smear=wall_ ? kfbm(pLocal*vec3(2.1,9.,17.)) : kfbm(vec3(pLocal.x*1.3,a*23.,r*3.)), damp=kfbm(pLocal*9.);
    float dirt=.05+(wall_?.05:.24)*smoothstep(.45,.85,smear)+.30*exp(-abs(dx)*90.)*damp+.22*smoothstep(-4.9,-3.6,pLocal.x);
    diffuseColor.rgb*=1.+.10*(kh3(vec3(floor(at/.36+.5),wall_?7.:floor(a/.52+.27),1.))-.5);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.105,.090,.070),clamp(dirt,0.,.8));
    diffuseColor.rgb*=(1.-.80*joint)*(1.-ring*(wall_ ? .34+.44*k : .15+.50*k))*(1.+.10*head*(k-.5));
    pRough=.40+.30*dirt; pMetal=.05; pNoise=0.;
    pHeight=.00005*head*smoothstep(.0030,.0015,d)-.00018*joint*wide-.00016*exp(-d*d*16000.)*close+(wall_?.00022:.0006)*(kfbm(pLocal*vec3(5.,9.,9.))-.5)*wide;
  }
`;

// Blown acrylic 8 mm thick. Each point knows how far it is from the frame (uv, in metres). Towards the frame one looks
// into the cut edge of the sheet: a grey-green band, and in it a bright hairline where the inner face ends. The glints
// show what the polishing cloth left; seen straight through there is next to nothing.
const canopy = (fine) => ({
  vertPars: 'varying vec2 pRim; varying vec3 pLocal;', vert: 'pRim = uv; pLocal = position;',
  fragPars: `uniform vec2 uGlass; varying vec2 pRim; varying vec3 pLocal; ${fine ? GRAIN : ''}`,
  color: `
    float kSee = abs(dot(normalize(vNormal), normalize(vViewPosition)));
    float kFr = pow(1. - kSee, 3.);
    diffuseColor.a = mix(uGlass.x, uGlass.y, kFr);
    float rim = min(pRim.x, pRim.y), thick = .0065 + .010 * (1. - kSee), wide = fwidth(rim) + 1e-5;
    float edge = 1. - smoothstep(thick * .55, thick * 1.25, rim), line = clamp(1. - abs(rim - thick) / (.0007 + wide), 0., 1.) * .0014 / (.0014 + wide);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.060, .082, .074), edge);
    diffuseColor.a = max(diffuseColor.a, .34 * edge);
    diffuseColor.rgb += vec3(.095, .115, .107) * line;
    ${fine ? `
      // hairlines from polishing, in two directions, and the dust that settles along the frame
      float near = 1. - smoothstep(.0003, .0022, length(fwidth(pLocal)));
      vec3 across = vec3(pLocal.x * .78 + pLocal.y * .62, pLocal.y * .74 - pLocal.x * .55, pLocal.z);
      float wipe = smoothstep(.70, .95, kvn(across * vec3(11., 1500., 1500.))) + smoothstep(.74, .97, kvn(pLocal.yxz * vec3(9., 1300., 1300.) + 5.));
      float film = smoothstep(.42, .80, kfbm(pLocal * 6.)) * .5 + .8 * exp(-max(rim, 0.) * 32.);
      diffuseColor.rgb += vec3(.021, .022, .022) * film + vec3(.035) * wipe * near * film;
      diffuseColor.a += .022 * film;` : ''}`,
  rough: fine ? 'roughnessFactor = clamp(roughnessFactor + .030 * film + .10 * wipe * near, .03, .4);' : '',
});

const finishShader = (cut, fine, running) => ({
  vertPars: `attribute vec4 finish; varying vec4 pFinish; varying vec3 pLocal; attribute float openAir; varying float pAir;
    uniform float puDoor, puShut;
    ${cut ? 'attribute float sectionDistance; varying float pSection;' : ''}`,
  vert: `pLocal = position;
    #ifdef USE_INSTANCING
      pLocal=(instanceMatrix*vec4(position,1.)).xyz;
    #endif
    // (the shade on the gear doors is that of open doors: shut, their outside lies in the open like the skin round it)
    pFinish = finish; pAir = mix(openAir, 1., puDoor * puShut); ${cut ? 'pSection = sectionDistance;' : ''}`,
  fragPars: `#define PU_CABIN
    ${fine ? GRAIN : ''}
    varying vec4 pFinish; varying vec3 pLocal; varying float pAir;
    ${cut ? 'varying float pSection;' : ''}
    uniform vec3 puExposure;
    ${running ? rotorOptics : ''}
    uniform float puCut, puPower, puDial, puGear, puPulse, puHeat, puSoak;
    uniform vec4 puLight, puWarn, puState;
    ${fine ? '' : 'uniform float puRaised;'}
    uniform float puCabin, puMotor, puDuct, puSweep, puLayer, puOpen, puBay, puDoor, puShut;`,
  color: `
    ${cut ? 'if (puCut>.5 && pSection>0.) discard;' : ''}
    float cutGap = vWp.z + 4.60 - puSweep;
    bool cutting = puSweep < 8.0 && abs(puLayer)>.5;
    if (cutting && cutGap * puLayer < 0.) discard;
    // Vertex palette is stored in square-root space for dark enamel and rubber.
    diffuseColor.rgb *= vColor.rgb;
    diffuseColor.a *= pFinish.a;
    ${fine ? '' : `
    #ifdef USE_MAP
      // the full model's tyres carry the height of their lettering, not a colour
      if (puRaised>.5) diffuseColor.rgb = vec3(.036,.034,.032)*(1.+.7*(sampledDiffuseColor.g-.38));
    #endif`}
    float pMark = floor(255.*pFinish.b+.5);
    ${running ? `
    if (puExposure.z<=155.) discard;
    float warm=float(pMark>75.5);
    float cover=smoothstep(155.,1285.,puExposure.z)*(.996-.212*exp(-puExposure.z/1700.));
    diffuseColor.a=min(.998,cover*(1.+.021*warm));
    diffuseColor.rgb*=exposeWheel(vec3(pLocal.x,pLocal.z,-pLocal.y),puExposure,warm);
    ` : ''}
    float pNoise = 0., pRough = pFinish.r, pMetal = pFinish.g, pCoat = 1., pHeight = 0.;
    ${fine ? `
      float broad = kfbm(pLocal * 3.9) - .5;
      float patina = kfbm(pLocal * 95.) - .5;
      pNoise = (broad + .37*patina) * (.24 + .52*pFinish.g + .57*puMotor);
      if(puMotor>.5){
        float footprint=length(fwidth(pLocal));
        float visible=1.-smoothstep(.00061,.0043,footprint);
        float grain=(kvn(pLocal*691.)-.5)*visible;
        float roll=(kvn(pLocal*vec3(1481.,20.,28.))-.5)*visible;
        pNoise+=.47*grain+.391*roll;
        if(pMark==83.||pMark==81.||pMark==82.){
          float oxide=sin(39.*pLocal.x+1.21*patina+.36*grain+2.3*broad);
          diffuseColor.rgb*=mix(vec3(1.08,.89,.694),vec3(.801,.864,1.134),smoothstep(-.26,.958,oxide));
          diffuseColor.rgb*=1.+.163*patina+.158*grain;
        }
      }
      // Close views show woven fibres on the harness and small pebbles
      // in the gloves and leather seat. Fade when the weave is subpixel.
      if (pMark==79. || pMark==80.) {
        float fibre=1.-smoothstep(.00028,.002,length(fwidth(pLocal)));
        float grain=kfbm(pLocal*465.)-.5;
        pNoise+=grain*.61;
        if (pMark==79.) {
          vec2 uv=vec2(pLocal.x-pLocal.y,pLocal.z+.31*pLocal.y);
          pNoise+=fibre*.17*sin(uv.x*5110.)*sin(uv.y*4130.);
        }
      }
      if (pMark==77.) pNoise*=.1;
      #ifndef USE_MAP
        // The cabin's black is a crinkle paint: a dry dark grey, not ink. Rubbed paler where hands and boots pass.
        if (puCabin>.5 && pMark<.5 && pFinish.g<.6) {
          float ink=1.-smoothstep(.014,.062,dot(diffuseColor.rgb,vec3(.3,.6,.1)));
          float seen=1.-smoothstep(.0002,.0016,length(fwidth(pLocal)));
          float crinkle=(kvn(pLocal*930.)-.5)*seen, worn=smoothstep(.56,.80,kfbm(pLocal*31.)*.7+kvn(pLocal*vec3(140.,60.,60.))*.35);
          diffuseColor.rgb+=ink*(vec3(.0270,.0265,.0258)+vec3(.022,.0215,.020)*worn);
          diffuseColor.rgb*=1.+.22*crinkle+.10*(broad+patina*.5);
          pMetal*=1.-ink; pRough=mix(pRough,clamp(.60+.10*crinkle-.12*worn,.4,.9),.75); pNoise*=.5; pHeight+=.000022*crinkle;
        }
      #endif
      ${STOCK}
      ${DUCT}
      diffuseColor.rgb *= clamp(1.+pNoise*.24,.78,1.17);
    ` : ''}
    // Occlusion under the cockpit coaming and the helmet brow. (the close model has it at every point instead)
    ${fine ? 'if (puCabin>.5 && pMark==79.) diffuseColor.rgb*=.72;' : ''}
    if (puCabin>.5 && ${fine ? 'false' : 'true'}) {
      if (pMark==78.) diffuseColor.rgb*=vec3(.62,.68,.77);
      if (pMark==79.) diffuseColor.rgb*=vec3(.43,.49,.52);
      if (pMark==80.) diffuseColor.rgb*=vec3(.5,.5,.54);
      if (pMark==77.) diffuseColor.rgb*=.68;
    }
    if (!gl_FrontFacing && puMotor<.5 && abs(puDuct)<.5) {
      #ifdef USE_MAP
        if (puCabin < .5) diffuseColor.rgb = vec3(.155,.166,.131);
      #endif
      diffuseColor.rgb *= vec3(.60,.61,.56);
    }
    #ifdef USE_MAP
      if (puDuct>.5) {
        // These openings expose the recessed sleeves and their backplates
        // on the exported model. pLocal is in metres with Z up.
        if (pLocal.x < -5.026) {
          vec2 a = pLocal.zy - vec2(.375,0.);
          vec2 b = pLocal.zy - vec2(.036,0.);
          vec2 c = pLocal.zy - vec2(-.167,0.);
          if (dot(a,a)<.000576 || dot(b,b)<.000961 || dot(c,c)<.00015625) discard;
        }
        ${fine ? '' : 'diffuseColor.rgb = mix(vec3(.76,.75,.70), diffuseColor.rgb, smoothstep(-4.97,-4.51,pLocal.x));'}
      }
    #endif
    // The bifurcated inlet has a painted aluminium splitter. Light at the
    // lip reaches its face, then falls away down the two curving channels.
    if (puDuct>.5 && puOpen<.5) {
      float depth = max(0.,pLocal.x+5.31);
      diffuseColor.rgb *= .095+.87/(1.+5.8*depth*depth);
    }
    if (puDuct<-.5 && puOpen<.5) diffuseColor.rgb *= .27+.58*exp(-max(0.,4.25-pLocal.x)*3.1);
  `,
  rough: 'roughnessFactor = clamp(pRough + pNoise*.155, .09, .995);',
  metal: 'metalnessFactor = pMetal;',
  normal: fine ? `
    // Micro-etching at the rim of rivets, seams and printed 1950s markings.
    vec3 pa = dFdx(vViewPosition), pb = dFdy(vViewPosition);
    vec3 pu = cross(pb, normal), pv = cross(normal, pa);
    float pd = dot(pa, pu);
    float heightP = pNoise * .000038 + pHeight;
    #ifdef USE_MAP
    if (pMark<87. || pMark>88.)
      heightP += dot(diffuseColor.rgb, vec3(.20,.68,.12)) * .00018;
    #endif
    vec3 deltaP = sign(pd) * (dFdx(heightP) * pu + dFdy(heightP) * pv);
    normal = normalize(normal + deltaP / max(abs(pd), 1e-10));
  ` : '',
  emissive: `
    if (puDuct>.5 && puOpen<.5) {
      float viewToLip = (1.-smoothstep(.11,.32,abs(pLocal.y))) * (1.-smoothstep(.34,.94,pLocal.x+5.31));
      float bounce = (.075+.212*viewToLip) * (1.-.9*uNight)${fine ? '*.42' : ''};
      totalEmissiveRadiance += diffuseColor.rgb * bounce * vec3(.87,.943,1.);
    }
    if (puDuct<-.5 && puOpen<.5) {
      totalEmissiveRadiance += diffuseColor.rgb * (.15-.12*uNight);
      // Only the deep end of the pipe sees incandescent turbine hardware.
      float distanceToWheel=max(0.,pLocal.x-.73);
      totalEmissiveRadiance += vec3(1.,.245,.053) * (.39*puSoak) * exp(-1.385*distanceToWheel);
    }
    // Soft light reflected from the apron reaches the down-facing walls
    // of the gear bays, with the deeper ribs and hoses still in shade.
    if (puBay>.01)
      totalEmissiveRadiance += diffuseColor.rgb * puBay * (1.-puDoor*puShut) * (.12+.084*max(0.,-vWn.y)) * (1.-.92*uNight);
    if (cutting) totalEmissiveRadiance += vec3(1.4,.62,.135) * (1.-smoothstep(.003,.034,abs(cutGap)));
    // The flame is recessed behind the perforations. Its uneven light
    // travels down each can. Heat stain on the cone decays with EGT.
    if (pMark==70. && puHeat>0.) {
      float phase = puExposure.y;
      float around = dot(pLocal.yz,vec2(18.3,32.44));
      float core = sin(37.*pLocal.x + around - phase + .91*sin(around));
      float gas = cos(55.*pLocal.x - 2.*phase + sin(pLocal.y*65.+phase) + core);
      float flicker = .878+.124*core+.106*gas;
      totalEmissiveRadiance += vec3(1.,.206+.132*flicker,.026+.035*core*core) * puHeat*flicker;
    }
    if (pMark==81.) {
      float cone = pLocal.x/.809;
      float fade = smoothstep(1.16,1.478,cone);
      totalEmissiveRadiance += vec3(.094,.036,.013) * puSoak * (1.-.79*fade);
    }
    if (pMark==82.||pMark==76.)
      totalEmissiveRadiance += vec3(.189,.052,.014) * puSoak * (.9+.11*cos(46.*length(pLocal.yz)));
    if (pMark==83.) totalEmissiveRadiance += vec3(.048,.012,.002) * puSoak;
    if (pMark==71.) totalEmissiveRadiance += vec3(1.,.87,.65) * puGear * puPower * puLight.y * 3.;
    if (pMark==72.) totalEmissiveRadiance += vec3(1.,.05,.011) * puPulse;
    if (pMark==73.) totalEmissiveRadiance += diffuseColor.rgb * puPower * puLight.x * 4.;
    if (pMark==74.) totalEmissiveRadiance += diffuseColor.rgb * puDial * vec3(1.,.79,.57);
    if (pMark>0. && pMark<15.) {
      float on = pMark<3.5 ? max(puGear,puLight.w) :
        pMark==4. ? puWarn.x : pMark==5. ? puWarn.y : pMark==6. ? puWarn.z :
        pMark==7. ? puWarn.w : pMark==8. ? puState.x : pMark==9. ? puState.y :
        pMark==10. ? puLight.y : pMark==11. ? puState.z : puLight.z;
      vec3 tint = pMark==4. ? vec3(1.,.029,.01) :
        ((puLight.w>.5 && pMark<3.5) || pMark==5. || pMark==6. || pMark==8.) ?
        vec3(1.,.46,.036) : vec3(.06,1.,.35);
      totalEmissiveRadiance += puPower * max(puState.w,on) * tint * 1.32;
    }
    totalEmissiveRadiance += diffuseColor.rgb * puLight.z * puPower * puCabin * vec3(.61,.465,.28);
    // Reflected night sky on the airframe and spill from the beacon dome.
    if (uNight>.01 && puCabin<.5 && puMotor<.5 && puDuct==0. && puSweep>8.) {
      float upSky=.54+.46*max(0.,vWn.y);
      totalEmissiveRadiance += diffuseColor.rgb * uNight * (.043*upSky);
      vec3 lampDelta=pLocal-vec3(-.28,0.,.957);
      totalEmissiveRadiance += vec3(.18,.002,.001)*puPulse*uNight*exp(-9.*dot(lampDelta,lampDelta));
    }
    totalEmissiveRadiance += diffuseColor.rgb * (.047*puCabin + .075*puMotor + .24*puOpen*abs(puDuct));
    ${cut ? 'if(puCut>.5) totalEmissiveRadiance += vec3(1.,.34,.072)*(1.-smoothstep(.001,.004,abs(pSection)));' : ''}
  `,
});

// A proxy shares its GPU attributes with the visible surface. Its draw range
// is independent, so the ground shadow does not require copying the shell.
function shadow(mesh) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', mesh.geometry.attributes.position);
  g.setIndex(mesh.geometry.index); g.boundingSphere = mesh.geometry.boundingSphere;
  const proxy = new ShadowProxy(g);
  mesh.add(proxy);
  return proxy;
}

// The intake and open main bay both have sight lines into the Nene. Put
// their surfaces at the front of the index buffer once, so assembled and
// cutaway views can share the same geometry without drawing the full core
// in flight. Coordinates are in the body frame. Keep moving shafts intact.
function exposedEngine(geo, moving) {
  const index = geo.index.array, xyz = geo.attributes.position.array;
  if (moving) return { inlet: index.length, bay: index.length };
  const exposed = new Uint8Array(xyz.length / 3);
  for (let v = 0, i = 0; i < xyz.length; v++, i+=3)
    exposed[v] = xyz[i] < -.87 ? 2 : xyz[i+2] < -.22 && Math.abs(xyz[i+1]) < .48 ? 1 : 0;
  const zone = new Uint8Array(index.length / 3);
  let inlet = 0, bay = 0;
  for (let t = 0, i = 0; i < index.length; t++, i+=3) {
    const k = zone[t] = Math.max(exposed[index[i]], exposed[index[i+1]], exposed[index[i+2]]);
    if (k === 2) inlet += 3;
    if (k) bay += 3;
  }
  const order = [bay, inlet, 0], src = index.slice();
  for (let t = 0, i = 0; i < src.length; t++, i+=3) {
    const k = zone[t], j = order[k]; order[k] += 3;
    index[j] = src[i]; index[j+1] = src[i+1]; index[j+2] = src[i+2];
  }
  return { inlet, bay };
}

// How far the model's joints turn at full stick, in degrees: 22 for the elevators both ways, though the physics takes them down 14 only.
const LIMIT = { ail: 20, elev: 22, dn: 22, rud: 24 };

class PulquiModel {
  constructor(man, jet) {
    this.lod = man.level; this.man = man; this.jet = jet; this.limit = LIMIT;      // (jet.js, pose, turns the physics' degrees into shares of these)
    this.model = new THREE.Group(); this.model.name = 'pulqui-' + this.lod;
    this.toBody = body.clone(); this.model.matrix.copy(body); this.model.matrixAutoUpdate = false;
    this.eye = new THREE.Vector3(-2.655, 0, 1.122).applyMatrix4(body);
    this.tris = 0; this.parts = {}; this.materials = []; this.glass = [];
    this.batches = []; this.joints = []; this.gear = -1; this.mode = '';
    this.u = { puExposure: one(new THREE.Vector3()), puCut: one(0), puSweep: one(12), puOpen: one(0), puPower: one(0), puDial: one(0), puGear: one(1), puShut: one(0), puPulse: one(0), puHeat: one(0), puSoak: one(0),
      puLight: one(new THREE.Vector4()), puWarn: one(new THREE.Vector4()), puState: one(new THREE.Vector4()) };
    this.tmp = new THREE.Quaternion(); this.tmp2 = new THREE.Quaternion();
    // Keep the seat, stick, pedals and throttle in the aircraft's original
    // coordinates. The crew has a single basis change, then 13 local joints.
    this.crewRig = {};
    this.pilot = new THREE.Group(); this.pilot.name = 'Test pilot';
    this.pilot.rotation.x = Math.PI/2;
    this.model.add(this.pilot);
    for (const r of man.rig) {
      const pivot = new THREE.Group(); pivot.name = r.name;
      pivot.position.fromArray(r.pose); pivot.quaternion.fromArray(r.pose, 3); pivot.scale.fromArray(r.pose, 7);
      const p = { ...r, pivot, at: pivot.position.clone(), q: pivot.quaternion.clone(), axis: r.axis && v(r.axis) };
      this.parts[r.name] = p; this.joints.push(p);
      if (r.kind === 'crew') {
        pivot.position.set(0,0,0); pivot.rotation.set(0,0,0); pivot.scale.setScalar(1);
        this.crewRig[r.key] = pivot; this.pilot.add(pivot);
      } else this.model.add(pivot);
    }
  }
  // the rest of the aircraft, a piece at a time
  *assemble(bytes, maps) {
    const { man, jet } = this;
    const palette = man.materials.map(({ rgb, p }) => [...rgb.map(x => Math.round(255 * Math.sqrt(clamp(x)))), Math.round(255*p[0]), Math.round(255*p[1]), p[2], Math.round(255*p[3])]);
    yield* skinSteps(THREE, FINE.on && this.lod === 'hi');
    const cache = new Map();
    for (const g of man.groups) {
      const { kind, tex, clear, alpha } = g, clip = !!g.clip;
      const inside = kind === 'cabin' || kind === 'instruments' || kind === 'crew' || kind === 'emptyBelts';
      const helmet = kind === 'crew' && this.joints[g.anchor]?.key === 'head';
      const running=kind==='rotorBlur';
      const metal = kind === 'engine' || kind === 'exhaust' || running;
      const sheet = man.textures[tex]?.sheet;
      // enamel without a sheet of its own: lips, fences, fillets, doors
      const enamel = !clear && !sheet && ['skin', 'wing', 'outer', 'gear', 'well'].includes(kind);
      // (phones and weak cards draw the full model with the light one's shaders: no new ones to build, and cheaper)
      const fine = !running && FINE.on && this.lod === 'hi' && !!(sheet || enamel || metal || inside || kind === 'ribs' || kind === 'intake');      // (true or false: the skin's tables are kept by it, and were made twice)
      const duct = kind === 'intake' ? 1 : kind === 'duct' ? -1 : 0;
      const bay = kind === 'well' ? 1 : kind === 'gear' ? .57 : 0;
      const door = +/^(door|slide)_/.test(this.joints[g.anchor]?.name || '');
      const layer = (g.bits & 3) === 1 ? 1 : (g.bits & 3) === 2 ? -1 : 0;
      const key = [tex, clear, alpha, clip, enamel, inside, metal, fine, duct, layer, bay, door, running, helmet].join('/');
      let m = cache.get(key);
      if (!m) {
        if (clear && !inside) {
          const see = new THREE.Vector2(.085, .56), close = FINE.on && this.lod === 'hi', name = 'jet-pulqui-canopy' + Number(close);
          m = patch(clearMaterial(name, see, 0x122429), name, canopy(close), { uGlass: one(see), ...(close ? { puGrain: one(grain()) } : {}) });
          m.userData.envK = .78; m.forceSinglePass = true;
        } else if (sheet) {
          const opt = { side: THREE.DoubleSide, color: 0xffffff, map: maps[tex], roughness: .5, metalness: 0 };
          m = fine ? new THREE.MeshPhysicalMaterial({ ...opt, clearcoat: 1, clearcoatRoughness: .06, specularIntensity: .45 }) : new THREE.MeshStandardMaterial(opt);
          patch(m, 'jet-pulqui-sheet' + Number(!!fine), sheetShader(fine), { ...this.u, puLayer: one(layer), ...skinUniforms(THREE, ...sheet, fine) });
          shaded(m, skinGloss);
          m.userData.envK = 1;
        } else {
          const opt = { side: THREE.DoubleSide, color: 0xffffff, vertexColors: true,
            map: maps[tex] || null, roughness: .32, metalness: .22, transparent: clear || running, depthWrite: !clear,
            alphaTest: alpha, forceSinglePass: true };
          m = (enamel || helmet) && fine ? new THREE.MeshPhysicalMaterial({ ...opt, clearcoat: helmet ? .32 : 1, clearcoatRoughness: helmet ? .101 : .10, specularIntensity: helmet ? 1 : .45 }) : new THREE.MeshStandardMaterial(opt);
          patch(m, 'jet-pulqui-' + Number(clip) + Number(fine) + Number(running) + Number(helmet), finishShader(clip, fine, running),
            { ...this.u, puCabin: one(+inside), puMotor: one(+metal), puDuct: one(duct), puLayer: one(layer), puBay: one(bay), puDoor: one(door), ...(fine ? { puGrain: one(grain()) } : { puRaised: one(+/raised$/.test(maps[tex]?.name)) }) });
          shaded(m, helmet ? '' : 'material.clearcoat *= pMark==84. || pMark==86. ? pCoat : 0.; material.clearcoatRoughness = clamp(pRough*.45-.06, .08, .8);');
          m.userData.envK = duct > 0 ? (fine ? .82 : .47) : duct < 0 ? .16 : helmet ? 1.2 : inside ? (fine ? 1.1 : .51) : metal ? 1.19 : 1;
        }
        cache.set(key, m); this.materials.push(m);
      }
      const geo = yield* geometry(g, bytes, palette);
      const mesh = g.copies ? new THREE.InstancedMesh(geo,m,g.copies.length) : new THREE.Mesh(geo, m);
      if(g.copies){
        const mx=new THREE.Matrix4();
        g.copies.forEach((pose,j)=>mesh.setMatrixAt(j,mx.fromArray(pose)));
        mesh.computeBoundingSphere();
      }
      const r = this.joints[g.anchor];
      mesh.name = 'Pulqui:' + kind; mesh.receiveShadow = clear ? !inside && FINE.on && this.lod === 'hi' : !inside || fine; mesh.castShadow = false;
      if (running) mesh.renderOrder=3;
      if (clear) { this.glass.push(mesh); mesh.renderOrder = inside ? 17 : 20; }
      (r?.pivot || this.model).add(mesh);
      if (!g.copies && !running && !clear && !inside && !['lines','well','duct','intake'].includes(kind)) shadow(mesh);
      if (r?.key === 'attitude' && geo.attributes.uv) {
        this.horizon = geo.attributes.uv; this.horizonBase = this.horizon.array.slice();
      }
      const exposed = kind === 'engine' && (g.bits & 2) && !g.copies ? exposedEngine(geo, !!r) : null;
      if (exposed) {
        // The upper chase view cannot see through either opening. Recheck
        // per camera because the floor reflection sees the belly too.
        const eye = new THREE.Vector3();
        mesh.onBeforeRender = (_renderer, _scene, camera) => {
          let count = Infinity;
          if (this.mode === 'whole') {
            eye.setFromMatrixPosition(camera.matrixWorld);
            this.model.worldToLocal(eye);
            count = this.gear > .002 && eye.z < -.42 ? exposed.bay :
              eye.x < -1.1 && Math.hypot(eye.y, eye.z) < 1.1 + .26 * -eye.x ? exposed.inlet : 0;
          }
          geo.setDrawRange(0, count);
        };
      }
      this.batches.push({ g, mesh, r, exposed }); this.tris += g.t*(g.copies?.length||1);
    }
    this.head = this.crewRig.head;
    poseAviator(THREE, this.crewRig, 0, 0, .24, 0, 0, 0);
    this.lenses=navigationLenses(this.u,ATMO.uniforms.uNight);
    this.lenses.visible=false;
    this.model.add(this.lenses);
    this.model.traverse(o => { if (!o.isShadowProxy) o.layers.set(1); });
    this.select('whole', false, 1);
  }

  // Only the necessary parts participate in each pass. Geometry and joint state
  // survive a cut or a return to the runway, including in the light build.
  select(mode, inside, gear, close = false) {
    const mask = ({ whole: 1, reveal: 3, cutaway: 2, engine: 4, section: 8 })[mode] || 1;
    const key = mode + '/' + inside + '/' + (gear > .002) + (gear > .3) + '/' + close + '/' + this.jet.aboard;
    if (this.lastSelect === key) return;
    this.lastSelect = key; this.mode = mode; this.u.puCut.value = +(mask === 8);
    let rendered = 0;
    for (const {g, mesh, r, exposed} of this.batches) {
      const k = g.kind;
      let show = (g.bits & mask) !== 0;
      let count = g.t*(g.copies?.length||1);
      if (exposed) {
        if (mask === 1) {
          count = (gear > .002 ? exposed.bay : exposed.inlet) / 3;
          show = !inside && count > 0;
        }
        mesh.geometry.setDrawRange(0, count * 3);
        for (const child of mesh.children) if (child.isShadowProxy) child.visible = mask !== 1;
      }
      if (mask === 1) {
        if (inside && ['well','exhaust','rotorBlur','duct','intake','gear'].includes(k)) show = false;
        // Dashboard shell, bezels and faces stay with the cockpit in every
        // exterior shot. Only the tiny separate handles and needles vary.
        if (k === 'instruments' && r && !(inside || close)) show = false;
        if (gear <= .002 && (k === 'well' || r?.stow) || r?.late && gear <= r.late) show = false;
      }
      if (k === 'emptyBelts' && this.jet.aboard) show = false;
      if (k === 'crew' && (inside || !this.jet.aboard)) show = false;
      mesh.visible = show;
      if (show) rendered += count;
    }
    this.drawn = rendered;
  }

  setGear(extension, distance) {
    const { gear } = this.man, x = clamp(extension);
    if (x === this.gear && distance === this.distance) return;
    this.gear = x; this.distance = distance;
    let n = 1;
    while (n < gear.length-1 && gear[n] < x) ++n;
    const t = (x - gear[n-1]) / (gear[n]-gear[n-1]);
    for (const a of this.joints) if (a.kind === 'gear') {
      const p = a.pivot, u = a.keys[n-1], w = a.keys[n];
      p.position.set(u[0]+t*(w[0]-u[0]),u[1]+t*(w[1]-u[1]),u[2]+t*(w[2]-u[2]));
      p.quaternion.fromArray(u,3).slerp(this.tmp.fromArray(w,3),t);
      // (a jack's rod and barrel change their length)
      if (a.jack) p.scale.set(u[7]+t*(w[7]-u[7]),u[8]+t*(w[8]-u[8]),u[9]+t*(w[9]-u[9]));
      if (a.radius) p.rotateY(-(distance / a.radius) % TAU);
    }
  }

  apply(c) {
    const f = c.flight, on = c.power ?? (c.parked > .98 ? 0 : 1), gear = c.gear ?? 1;
    const spool = c.spool ?? f?.spool ?? c.thr, rotor = c.rotor || 0;
    const opening = c.exhibit === 'cutaway' && c.reveal < .9998;
    this.u.puOpen.value = +(c.exhibit === 'cutaway');
    this.u.puSweep.value = opening ? -5.95 + 12.4*c.reveal : 12;
    this.select(opening ? 'reveal' : c.exhibit || 'whole', this.jet.inside, gear, c.close || false);
    this.setGear(gear, c.rolled);
    if (this.pilot.visible && !this.jet.inside) poseAviator(THREE, this.crewRig, c.ail, c.elev, c.thr, c.rud, clamp(-c.look-.29*c.rud,-1,1), .23*c.elev);
    const s = this.u, sys = f?.systems, sw = sys?.switches;
    const bus = sys ? +sys.bus : on;
    this.lenses.visible=!!(sys && bus && !this.jet.inside && c.exhibit==='whole');
    s.puPower.value = bus;
    s.puExposure.value.set(rotor,c.glintAngle||0,c.shaftRPM||0);
    s.puDial.value = bus * (sw ? sw.panel*sw.dimmer*1.4 : 1) * (.34 + this.jet.uLamp.value * .35);
    const n1=clamp(c.shaftRPM/12300);
    const burning=sys ? +sys.burning : clamp((c.shaftRPM-1050)/1150);
    s.puHeat.value = burning*(.47+4.3*Math.pow(n1,1.92));
    s.puSoak.value = sys ? clamp((sys.egt-205)/469)**1.58 : burning*(.145+.855*n1*n1);
    s.puPulse.value = bus * (sw?.beacon ?? 1) * ((c.age || 0) % 1.08 < .094 ? 4.4 : 0);
    s.puGear.value = +(gear > .985);
    s.puShut.value = 1 - clamp(gear / .2);
    s.puLight.value.set(sw?.nav ?? 1, sw?.landing ?? 1, sw?.flood ?? 0, +(gear>.015 && gear<.985));
    s.puWarn.value.set(Number(sys ? !sys.generated : false), Number(sys ? !sys.feed||sys.main<95 : false), +(sys?.pressure<60), +(sys?.feed ?? on));
    s.puState.value.set(+(sys?.transferring ?? 0), +(sys?.burning ?? on), +(s.puPulse.value>0), sw?.test ?? 0);
    const alt = Math.max(0, f?.pos.y || 0), bank = sys?.gyroBank ?? (f?.bank || 0), pitch = sys?.gyroPitch ?? (f?.pitch || 0);
    const read = { speed: (f?.V || 0)*3.6, climb: f?.vs || 0,
      fuel: Math.max(0,1150-(c.fuelUsed || 0)), oil: (2.4+spool*3.91)*on,
      rpm: (2500+9800*spool)*on, egt: 18+(340+320*spool)*on, pressure: 136*on,
      volt: 28*on, amps: 11*on, alt: alt%1000 };
    if (sys) {
      read.fuel=sys.indicatedFuel; read.rpm=sys.rpm; read.egt=sys.indicatedTemp;
      read.pressure=sys.pressure; read.volt=sys.volt; read.amps=sys.amps;
    }
    this.readings=read;
    const ctl = { pitch:Math.max(-14/22, c.elevS ?? c.elev), yaw:c.rudS ?? c.rud, roll:c.ailS ?? c.ail, flap:c.flap, brake:c.brake || 0,
      gear, throttle:c.thr, landing:+(gear>.92), transfer:0, tank:0, flood:0, canopy:c.canopy || 0 };
    const column = this.tmp, q2 = this.tmp2;
    for (const r of this.joints) {
      const a = r.pivot;
      if (r.kind === 'gear' || r.kind === 'crew') continue;
      if (r.kind === 'rotor') { a.quaternion.copy(r.q).multiply(column.setFromAxisAngle(X, rotor)); continue; }
      if (r.kind === 'carriage') {
        const samples = this.man.gear, u=clamp(ctl.canopy);
        let i=1; while(i<samples.length-1 && samples[i]<u) ++i;
        const t=(u-samples[i-1])/(samples[i]-samples[i-1]), b=r.keys[i-1], d=r.keys[i];
        const at=j=>b[j]+t*(d[j]-b[j]);
        a.position.set(at(0),at(1),at(2)); a.scale.set(at(7),at(8),at(9));
        a.quaternion.fromArray(b,3).slerp(column.fromArray(d,3),t);
        continue;
      }
      if (r.kind === 'hood') { a.position.copy(r.at); a.position.x += ctl.canopy*.946; a.position.z += ctl.canopy*.08+.019*(1-(1-ctl.canopy)**7); continue; }
      if (r.kind === 'dial') {
        const angle = r.key === 'alt10' ? -TAU*(alt/10000%1) : r.key === 'heading' ? (sys?.gyroHeading ?? (f?.heading || 0))*D :
          r.key === 'attitude' ? bank : -D*(r.start+r.sweep*clamp((read[r.key] || 0)/r.max+r.zero));
        a.quaternion.copy(r.q).multiply(column.setFromAxisAngle(r.axis,angle));
      } else if (r.kind === 'control') {
        const val = r.key==='brake' ? c.brake : r.key==='flap' && f?.spec.flap ? f.flapSet/f.spec.flap.steps :
          r.key==='gear' && f ? +f.gearDown : sw?.[r.key] ?? ctl[r.key] ?? on;
        a.quaternion.copy(r.q);
        switch (r.motion) {
          case 'column': a.quaternion.multiply(column.setFromAxisAngle(X,-c.ail*.153)).multiply(q2.setFromAxisAngle(Y,c.elev*.185)); break;
          case 'pedal': a.position.x = r.at.x + (r.key === 'portPedal' ? 1 : -1)*c.rud*.053; break;
          case 'quadrant': a.rotateX(.551-1.114*c.thr); break;
          case 'lever': a.rotateX((val-.5)*1.27); break;
          case 'toggle': a.rotateX((.5-val)*.986); break;
          case 'push': a.position.x = r.at.x - (sw?.test || 0)*.006; break;
          case 'rotary': a.rotateY(sw ? (.5-(r.key==='trim'?.5+sw.trim*.5:sw.dimmer))*D*270 : (r.key==='trim'?0:.282)); break;
        }
      } else a.quaternion.copy(r.q).multiply(column.setFromAxisAngle(r.axis, r.gain*(ctl[r.kind] || 0)));
    }
    if (this.horizon && this.jet.inside && this.prevPitch !== pitch) {
      this.prevPitch = pitch;
      const delta = clamp(pitch*.38,-.236,.236) * (this.lod === 'hi' ? .135 : .134);
      for (let i = 1; i < this.horizonBase.length; i += 2) this.horizon.array[i] = this.horizonBase[i] + delta;
      this.horizon.needsUpdate = true;
    }
  }
}

export class PulquiJet extends Jet {
  pose(dt, options = {}) {
    const f = options.flight, c = this.ctl;
    c.flight = f || null;
    c.age = options.shotTime ?? ((c.age || 0) + dt);
    c.spool = options.spool ?? f?.spool ?? options.throttle ?? 0;
    c.exhibit = options.exhibit || 'whole'; c.reveal = options.reveal ?? 1; c.close = options.close || false;
    c.power = options.power ?? f?.systems?.core ?? (f ? 1 : 0);
    c.gear = options.gear ?? f?.gear ?? 1;
    c.canopy = options.canopy ?? f?.systems?.canopy ?? 0;
    c.fuelUsed = f?.fuelUsed || 0;
    c.brake = options.brake ?? f?.systems?.brake ?? f?.input.brake ?? 0;
    const rpm=clamp(f?.systems?.rpm ?? (2500+9800*c.spool)*c.power,0,12300);
    const mean=.5*((c.shaftRPM ?? rpm)+rpm);
    c.rotor=options.rotor ?? ((c.rotor||0)+dt*TAU*mean/60)%TAU;
    c.jetTravel = options.jetTravel ?? ((c.jetTravel||0)+dt*.5*(neneFlowSpeed(c.shaftRPM??rpm)+neneFlowSpeed(rpm)))%4096;
    c.shaftRPM=rpm;
    c.glintAngle=options.glintAngle ?? ((c.glintAngle||0)+dt*(3+36*rpm/12300)*clamp(rpm/1260))%TAU;
    if (f?.systems?.switches.trim) {
      options = { ...options, pitch:clamp((options.pitch||0)+f.systems.switches.trim*.108,-1,1) };
    }
    // (the brake is passed on: without a value of its own Jet.pose looks for an engine plant, which this aircraft has not)
    super.pose(dt, { ...options, brake: c.brake });
  }
  board(on) {
    if (this.aboard === on) return;
    super.board(on);
    this.active?.apply(this.ctl);
  }
  cockpit(on) {
    if (this.inside === on) return;
    super.cockpit(on);
    this.active?.apply(this.ctl);
  }
}
export async function loadPulqui(jet, level = 'hi', onProgress, base = './assets/pulqui/') {
  const key = 'pulqui-' + level;
  if (jet.has(key)) return key;
  const buf = await fetchBin(base + key + '.bin.gz?v=' + PULQUI_VERSION, onProgress);
  const count = new DataView(buf).getUint32(0,true);
  const man = JSON.parse(new TextDecoder().decode(new Uint8Array(buf,4,count)));
  if (man.format !== 3 || man.level !== level) throw Error('Unexpected Pulqui export');
  const src = new Uint8Array(buf,4+count);
  const maps = await Promise.all(man.textures.map(m => texture(src,m)));
  const model = new PulquiModel(man,jet);
  // The light model is wanted at once and comes while the page is still loading; the full one while it is being looked at.
  let since = performance.now();
  const calm = level === 'hi' || jet.hold && !jet.rush, slice = calm ? 7 : 60;           // (hold: it comes after the title, app.js bringLot)
  for (const _ of model.assemble(src, maps)) if (performance.now()-since > slice) {
    await new Promise(r => setTimeout(r, calm ? 8 : 0)); since = performance.now();
  }
  jet.addModel(key, model);
  return key;
}
