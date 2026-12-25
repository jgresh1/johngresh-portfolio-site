// ad1.js — the second aircraft: NASA's AD-1 oblique-wing research jet (N805NA, flown 1979 to 1982), from the
// Blender model in Desktop/ad1_studio (tools/export_ad1.py). It is not part of the first load: the menu asks for it.
//
// It goes into the same holder as the Katy (jet.js `Jet.addModel`), so everything that moves, lights and films "the
// aircraft" works on it unchanged. What is its own: the whole wing turns on a pivot (`sweep`, up to 60 degrees, right
// tip forward) with the ailerons riding on it; the white paint with the blue band and gold lines, laid out by
// numbers stored at each point of the body; and its pilot, who is part of the model.
// The file keeps Blender's axes (X aft of the nose cone's tip, Y starboard, Z up from the ground).
import * as THREE from 'three';
import { patch } from '../atmo.js';
import { grab, fetchBin, clearMaterial } from './jet.js';
import { NOISE, BUMP, FINE } from './finish.js';
import { surface, clearGlass, lit, shadeOf, DETAIL, LIGHT } from './skin.js';
import { ad1Paint } from './paint.js';
import { shadowPieces } from './merge.js';
import { inPieces } from './ready.js';

const MODEL_V = 6;            // change when tools/export_ad1.py's output does: browsers keep the model for a day
const D2R = Math.PI / 180;
const LIMIT = { ail: 25, elev: 25, dn: 15, rud: 25, sweep: 60, flap: 30 };      // degrees (elev: up, dn: down), the travel the physics gives them (specs.js)
export const AD1_VIEW = { dist: 19, height: 3.3, min: 10.5, size: 1.9 };      // the chase camera's arm for an aircraft 11.8 m long
export const AD1_BYTES = { hi: 7.80e6, lo: 1.88e6 };          // for the progress read-out where the server gives no length

const f = (v) => Number(v).toFixed(5);
const v3 = (c) => `vec3(${f(c[0])}, ${f(c[1])}, ${f(c[2])})`;
const PARS = NOISE + /* glsl */`
// a joint: a line w metres wide where d is zero. Finer than a pixel it is thinned to the share of the pixel it covers.
float aline(float d, float w){ float px = max(fwidth(d), 1e-6), a = abs(d); return clamp((min(a + 0.5 * px, 0.5 * w) - max(a - 0.5 * px, -0.5 * w)) / px, 0.0, 1.0); }
// distance to the edge of a rectangle with rounded corners (negative inside)
float arrect(vec2 p, vec2 c, vec2 h, float r){ vec2 q = abs(p - c) - (h - r); return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
`;
const BASE = { vertPars: 'varying vec3 vKp; varying vec3 vKn;', vert: 'vKp = position; vKn = normal;', fragPars: 'varying vec3 vKp; varying vec3 vKn;' + PARS };
// The light model's skin (the full model's is in paint.js): the same slow swell in the lay-up, joints as grooves, and
// a white that is not one white. `kH` is the skin's height in metres; SKIN_BUMP bends the light by it.
const SKIN_H = (seam) => /* glsl */`
      float sSlow = kfbm( vKp * vec3( 1.6, 2.1, 2.1 ) + 4.0 ), sMid = kvn( vKp * 9.0 + 9.0 );
      float kH = 0.0017 * sSlow + 0.00010 * sMid - 0.00045 * ${seam};
      diffuseColor.rgb *= 0.925 * ( 0.985 + 0.03 * sSlow ) * mix( vec3( 1.0 ), vec3( 1.0, 0.985, 0.95 ), 0.6 * smoothstep( 0.30, 0.80, kvn( vKp * 0.9 + 2.0 ) ) );`;
const SKIN_R = (seam) => `roughnessFactor = clamp( 0.15 + 0.12 * ( sSlow - 0.5 )${seam ? ' + 0.4 * ' + seam : ''}, 0.05, 1.0 );`;
const SKIN_BUMP = BUMP;

// Under the canopy the sky comes through acrylic, which keeps a little of it back. (How much of it reaches each point
// of the cockpit is stored with the model: skin.js.)
const INSIDE = /Cockpit|Panel|Shroud|Dial|Ink|Seat|Leather|Grip|Lens|Wire|Alu|[Ss]uit|Knit|Webbing|Strap|Glove|Shirt|Liner|Skin|Mask|Hose|Supply|BlackMetal|Boot|EdgeRoll|Brass|Yellow|Helmet|Visor/;

// what the AD-1's other materials are made of (skin.js, SURF), by name, with what differs from the table there;
// `color`, `metal` and `rough` stand in for the model's own
const FINISH = [
  [/^AD1Cockpit$/, 'enamel', { dirt: .5, blot: .14 }],
  [/^AD1Well$/, 'enamel', { dirt: .6 }],
  [/^AD1Panel$/, 'enamelclean', {}],
  [/^AD1Shroud$/, 'crackle', { color: [.055, .056, .057] }],
  [/^AD1(Instr|Grip)$/, 'bakelite', {}],
  [/^AD1(Dial|InkBlack)$/, 'dial', {}],
  [/^AD1(DialWhite|InkWhite|Yellow)$/, 'ink', {}],
  [/^AD1Mark/, 'ink', { size: .19, bump: .2, av: .08, blot: .06, rough: .17, dirt: .2 }],
  [/^AD1Seat$/, 'cloth', {}],
  [/^AD1(Leather|Boot|Glove\w*Leather|EdgeRoll)$/, 'leather', {}],
  [/^AD1Alu$/, 'machined', {}],
  [/^AD1AluPlate$/, 'sheet', {}],
  [/^AD1Cast$/, 'cast', { color: [.42, .425, .43], rough: .50, metal: .85, size: .09, bump: .28, dirt: .5 }],
  [/^AD1Hub$/, 'cast', { color: [.50, .505, .51], rough: .46, metal: .9, size: .07, bump: .5 }],
  [/^AD1Duct$/, 'sheet', { color: [.40, .40, .405], rough: .42, metal: .95, dirt: .5 }],
  [/^AD1Steel$/, 'steel', {}],
  [/^AD1Screw$/, 'steel', { dirt: .8, rough: .42, color: [.46, .46, .465] }],
  [/^AD1BlackMetal$/, 'steeldark', { color: [.03, .03, .031] }],
  [/^AD1Brass$/, 'brass', {}],
  [/^AD1Leg$/, 'enamel', { dirt: .6, wear: .7 }],
  [/^AD1Dark$/, 'rubber', { dirt: .3 }],
  [/^AD1(Wire|Hose|MaskRubber|Mask|Supply)$/, 'bakelite', { bump: .5, rv: .25, dirt: .3 }],
  [/^AD1Tyre$/, 'tyre', { color: [.022, .022, .023], rough: .82 }],
  [/^AD1(Suit|suit_\w+|Shirt|Liner)$/, 'nomex', {}],
  [/^AD1(Knit|Glove\w*Knit)$/, 'cloth', { size: .03, bump: .7 }],
  [/^AD1(Webbing|StrapWeave|StrapWhite)$/, 'webbing', {}],
];

function paintParts(kind, C) {
  const JOINT = v3(C.JOINT), p = { ...BASE };
  const joint = (s) => `diffuseColor.rgb = mix( diffuseColor.rgb, ${JOINT}, ${s} * ${f(C.SEAM_DARK)} );`;
  const dirt = (s) => `diffuseColor.rgb *= 1.0 - ${s};`;
  const P2 = C.POD;
  if (kind === 'body') {
    // the blue band and its two gold lines: each point knows how far it is from the band's upper and lower edge.
    // Past the band's tip the two edges cross over, which leaves the gold lines running together to a point.
    const S = C.SEAMS, P = C.PANEL;
    p.vertPars += 'attribute float band_hi; attribute float band_lo; attribute float dorsal; varying float vBh; varying float vBl; varying float vDo;';
    p.vert += 'vBh = band_hi; vBl = band_lo; vDo = dorsal;';
    p.fragPars += 'varying float vBh; varying float vBl; varying float vDo;';
    p.color = /* glsl */`
      float bBlue = ( 1.0 - kaa( 0.0, vBh ) ) * kaa( 0.0, vBl );
      float bGold = ( 1.0 - kaa( ${f(C.STRIPE)}, vBh ) ) * kaa( ${f(-C.STRIPE)}, vBl ) * ( 1.0 - bBlue );
      diffuseColor.rgb = mix( mix( diffuseColor.rgb, ${v3(C.BLUE)}, bBlue ), ${v3(C.GOLD)}, bGold );
      float bD = min( min( abs( vKp.x - ${f(S[0])} ), abs( vKp.x - ${f(S[1])} ) ), min( abs( vKp.x - ${f(S[2])} ), abs( vKp.x - ${f(S[3])} ) ) );
      float bSeam = aline( bD, ${f(C.SEAM)} );
      bSeam = max( bSeam, aline( vDo, ${f(C.SEAM)} ) * step( ${f(C.DORSAL_X[0])}, vKp.x ) * step( vKp.x, ${f(C.DORSAL_X[1])} ) );
      bSeam = max( bSeam, aline( arrect( vKp.xz, vec2( ${f((P.x0 + P.x1) / 2)}, ${f((P.z0 + P.z1) / 2)} ), vec2( ${f((P.x1 - P.x0) / 2)}, ${f((P.z1 - P.z0) / 2)} ), ${f(P.r)} ), ${f(C.SEAM)} ) * step( 0.15, abs( vKp.y ) ) );
      // the shell is two halves joined along the keel (seen from below), and the tail cone unbolts
      bSeam = max( bSeam, aline( vKp.y, ${f(C.SEAM)} ) * step( vKn.z, -0.6 ) * step( 0.9, vKp.x ) );
      ${joint('bSeam')}
      // where it gets dirty: the belly, behind the wheels; and a grey breath of soot along the tail cone from each
      // jet pipe, which lies just outboard of it
      float bBelly = ( 1.0 - smoothstep( -0.9, -0.2, vKn.z ) ) * ( 0.05 + 0.10 * kvn( vKp * vec3( 3.0, 14.0, 14.0 ) ) );
      float bSoot = smoothstep( ${f(P2.x1 - 0.05)}, ${f(P2.x1 + 0.9)}, vKp.x ) * ( 1.0 - smoothstep( 0.05, 0.26, abs( vKp.z - ${f(P2.z + 0.02)} ) ) ) * smoothstep( 0.10, 0.24, abs( vKp.y ) )
        * ( 0.10 + 0.16 * kvn( vKp * vec3( 1.8, 21.0, 21.0 ) ) ) * ( 1.0 - 0.6 * smoothstep( 9.4, 10.9, vKp.x ) );
      ${dirt('( bBelly + bSoot ) * ( 1.0 - bBlue * 0.5 )')}` + SKIN_H('bSeam');
    p.rough = SKIN_R('bSeam') + ' roughnessFactor = clamp( roughnessFactor + 1.6 * ( bBelly + bSoot ), 0.05, 1.0 );';
    p.normal = SKIN_BUMP;
  } else if (kind === 'wing') {
    // the panel over the pivot, drawn on the wing's top; the joint where the nose of the section is bonded on, top
    // and bottom; the joint of each tip cap. (The flaps' and ailerons' gaps are real gaps.)
    const P = C.WING_PANEL, W = C.WING || { qc: 5.965, c0: 1.30, c1: 0.47, b2: 4.9, tip: 0.93 };
    p.color = /* glsl */`
      float wEta = abs( vKp.y ) / ${f(W.b2)}, wC = ${f(W.c0)} + ${f(W.c1 - W.c0)} * wEta, wF = ( vKp.x - ${f(W.qc)} ) / wC + 0.25;
      float wSeam = aline( arrect( vKp.xy, vec2( ${f(P.x)}, 0.0 ), vec2( ${f(P.hx)}, ${f(P.hy)} ), ${f(P.r)} ), ${f(C.SEAM)} ) * step( 0.2, vKn.z );
      wSeam = max( wSeam, aline( ( wF - 0.115 ) * wC, ${f(C.SEAM)} ) * step( wEta, ${f(W.tip - 0.004)} ) );
      wSeam = max( wSeam, aline( ( wEta - ${f(W.tip)} ) * ${f(W.b2)}, ${f(C.SEAM)} ) );
      ${joint('wSeam')}
      // flies on the nose of the wing, and the fine grey that collects behind any joint in the airflow
      float wBugs = ( 1.0 - smoothstep( 0.0, 0.035, wF ) ) * smoothstep( 0.62, 0.80, kvn( vKp * vec3( 60.0, 28.0, 60.0 ) ) ) * 0.22;
      float wTrail = smoothstep( 0.115, 0.118, wF ) * ( 1.0 - smoothstep( 0.118, 0.30, wF ) ) * 0.05 * kvn( vKp * vec3( 2.2, 44.0, 6.0 ) );
      ${dirt('wBugs + wTrail')}` + SKIN_H('wSeam');
    p.rough = SKIN_R('wSeam') + ' roughnessFactor = clamp( roughnessFactor + 1.4 * wBugs, 0.05, 1.0 );';
    p.normal = SKIN_BUMP;
  } else if (kind === 'pod') {
    // two joints round each engine drum and the small plate low on its outer side; heat and soot towards the pipe
    const P = C.POD;
    p.color = /* glsl */`
      float pAng = atan( vKp.z - ${f(P.z)}, abs( vKp.y ) - ${f(P.y)} );
      float pSeam = max( aline( min( abs( vKp.x - ${f(P.seams[0])} ), abs( vKp.x - ${f(P.seams[1])} ) ), ${f(C.SEAM)} ),
        aline( arrect( vec2( vKp.x, pAng * ${f(P.r)} ), vec2( ${f(P.door_x)}, ${f(P.door_a * P.r)} ), vec2( ${f(P.door_hx)}, ${f(P.door_ha * P.r)} ), 0.006 ), ${f(C.SEAM * 0.8)} ) );
      ${joint('pSeam')}
      float pHot = smoothstep( ${f(P.x1 - 0.42)}, ${f(P.x1)}, vKp.x );
      diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * vec3( 0.80, 0.74, 0.62 ), pHot * ( 0.35 + 0.4 * kvn( vKp * vec3( 4.5, 27.0, 27.0 ) ) ) );
      float pLip = ( 1.0 - smoothstep( ${f(P.x0)}, ${f(P.x0 + 0.05)}, vKp.x ) ) * 0.10;
      ${dirt('pLip')}` + SKIN_H('pSeam');
    p.rough = SKIN_R('pSeam') + ' roughnessFactor = clamp( roughnessFactor + 0.30 * pHot, 0.05, 1.0 );';
    p.normal = SKIN_BUMP;
  } else {
    // tail, fin, control surfaces, the wing's turntable: the same skin, no joints of their own
    p.color = SKIN_H('0.0');
    p.rough = SKIN_R('');
    p.normal = SKIN_BUMP;
  }
  return p;
}

// one level of detail of the AD-1: its meshes, its moving parts, its pilot
// The source cloth simulation gathered the top of each sleeve into a
// pinched ridge above the shoulder seam. Dress the shoulder on import,
// retaining the drape and the position of the forearm, cuff and fingers.
function fitCrew(geo,name){
  const sleeve=name.startsWith('AD1suit_sleeve');
  const cord=name==='AD1Instr';
  if(!sleeve&&!cord&&name!=='AD1Steel'&&name!=='AD1StrapWhite')return;
  const P=geo.attributes.position,clamp=x=>Math.max(0,Math.min(1,x));
  for(let i=0;i<P.count;i++){
    const x=P.getX(i),y=P.getY(i),z=P.getZ(i);
    if(sleeve){
      const k=clamp((z-.515)/.096)*clamp((x-3.128)/.115);
      const fit=k*k*(3-2*k);
      if(!fit)continue;
      const s=Math.sign(y),u=x-3.341,v=Math.abs(y)-.191,h=z-.577;
      const smooth=.65*clamp((z-.565)/.055);
      const r=Math.hypot(u/.09,v/.076,h/.083);
      const shape=1+fit*smooth*(1/Math.max(.82,r)-1);
      P.setXYZ(i,3.341+u*shape-.003*fit,s*(.191+v*shape-.024*fit),.577+h*shape-.008*fit);
    }else if(cord&&x>3.48&&z>.621&&y<-.066){
      // Continue the communications lead into the socket at the nape.
      const f=clamp((z-.621)/.046);
      P.setXYZ(i,x-f*.011,y+f*.01,z+f*.041);
    }else if(!cord&&x>2.98&&x<3.186&&z>.414&&z<.645&&Math.abs(y)<.017){
      const t=clamp((z-.414)/.034)*clamp((.645-z)/.041);
      P.setXYZ(i,x-.0036*t,y,z+.0023*t);
    }
  }
  if(sleeve){
    geo.setAttribute('normal',new THREE.BufferAttribute(new Float32Array(P.count*3),3));
    geo.computeVertexNormals();
  }
  geo.computeBoundingSphere();geo.computeBoundingBox();
}
class AD1Model {
  constructor(man, buf, lod, jet, later = false) {
    this.lod = lod; this.frame = man.frame;
    this.forInspection = owner => new AD1Model(man, buf, lod, owner);
    this.model = new THREE.Group(); this.model.name = 'ad1-' + lod;
    // Blender (aft, starboard, up) -> body (starboard, up, aft), about its own balance point
    const cg = man.frame.cg;
    this.toBody = new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0)).multiply(new THREE.Matrix4().makeTranslation(-cg[0], -cg[1], -cg[2]));
    this.model.matrix.copy(this.toBody); this.model.matrixAutoUpdate = false;
    this.eye = new THREE.Vector3().fromArray(man.frame.eye).applyMatrix4(this.toBody);
    this.materials = []; this.glass = []; this.swept = man.groups.some((g) => g.sh2 !== undefined);
    this.uHeat = jet.uHeat; this.uLamp = jet.uLamp;
    this.uPodHeat = {value:new THREE.Vector2(-1,-1)};
    // a part hangs from the model, or from another part (the ailerons from the wing)
    this.parts = {};
    for (const [name, p] of Object.entries(man.parts)) {
      this.parts[name] = { pivot: new THREE.Group(), at: new THREE.Vector3().fromArray(p.p), axis: new THREE.Vector3().fromArray(p.a).normalize(), sign: p.sign || 1, radius: p.radius || 0, parent: p.parent || null };
    }
    for (const p of Object.values(this.parts)) {
      const up = p.parent ? this.parts[p.parent] : null;
      p.pivot.position.copy(p.at); if (up) p.pivot.position.sub(up.at);
      (up ? up.pivot : this.model).add(p.pivot);
    }
    this.pilot = new THREE.Group(); this.pilot.name = 'pilot'; this.model.add(this.pilot); this.limit = LIMIT;      // (jet.js, pose, turns the physics' degrees into shares of these)
    this.empty = new THREE.Group(); this.empty.name = 'straps on the empty seat'; this.model.add(this.empty);
    // (a model that comes while the page is running is put together piece by piece: ready.js, inPieces)
    this.work = this.build(man, buf, lod, jet); if (!later) for (const _ of this.work);
  }
  *build(man, buf, lod, jet) {
    const [b0, b1] = man.bbox, sx = (b1[0] - b0[0]) / 65535, sy = (b1[1] - b0[1]) / 65535, sz = (b1[2] - b0[2]) / 65535;
    const mats = man.materials.map((m) => this.material(m, man.consts));
    for (const g of man.groups) {
      if (g.pilot && jet.sectionOnly) continue;
      const q = new Uint16Array(buf, g.pos, g.verts * 3), pos = new Float32Array(g.verts * 3);
      for (let i = 0; i < g.verts; i++) { pos[i * 3] = b0[0] + q[i * 3] * sx; pos[i * 3 + 1] = b0[1] + q[i * 3 + 1] * sy; pos[i * 3 + 2] = b0[2] + q[i * 3 + 2] * sz; }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(buf, g.nor, g.verts * 3), 3, true));
      shadeOf(geo, buf, g);
      for (const [an, off] of Object.entries(g.att || {})) geo.setAttribute(an, new THREE.BufferAttribute(new Float32Array(buf, off, g.verts), 1));
      geo.setIndex(new THREE.BufferAttribute(g.i32 ? new Uint32Array(buf, g.idx, g.tris * 3) : new Uint16Array(buf, g.idx, g.tris * 3), 1));
      geo.computeBoundingSphere(); geo.computeBoundingBox();
      const info = man.materials[g.m], mesh = new THREE.Mesh(geo, mats[g.m]);
      mesh.name = info.name + (g.part ? ':' + g.part : '');
      if(g.pilot)fitCrew(geo,info.name);
      const clear = ['glass', 'thin', 'visor'].includes(info.kind);
      mesh.castShadow = !clear && !info.decal; mesh.receiveShadow = !clear;
      if (clear) { mesh.renderOrder = info.kind === 'glass' ? 20 : 19; this.glass.push(mesh); }       // what is under the canopy is drawn before the canopy
      if (g.empty) { mesh.castShadow = false; this.empty.add(mesh); }
      else if (g.part) { const p = this.parts[g.part]; mesh.position.copy(p.at).negate(); p.pivot.add(mesh); }
      else (g.pilot ? this.pilot : this.model).add(mesh);
      yield;
    }
    this.tris = man.groups.reduce((s, g) => s + g.tris, 0);
    // drawn in the aircraft's own pass (layer 1) only; its shadow is cast by stand-ins, one for each group of parts
    // that moves together (merge.js says why)
    if (!jet.sectionOnly) yield* shadowPieces(this.model, [...Object.values(this.parts).map((p) => p.pivot), this.pilot]);
    this.model.traverse((o) => { if (!o.isShadowProxy) o.layers.set(1); });
  }

  material(m, C) {
    let mat;
    const key = 'jet-ad1-' + m.kind, col = new THREE.Color().setRGB(m.color[0], m.color[1], m.color[2]);
    if (m.kind === 'glass') mat = clearGlass('jet-pane', { axis: 0.50 });      // (the axis: the height its sheet is bowed round)
    else if (m.kind === 'thin') mat = clearGlass('jet-lens', { dust: 0.010, scratch: 0.6, tint: [0.985, 0.99, 0.985] });
    else if (m.kind === 'visor') { mat = clearMaterial(key, new THREE.Vector2(0.90, 0.985), 0x050506); mat.roughness = 0.24; mat.clearcoat = 0.25; mat.clearcoatRoughness = 0.18; }      // smoke polycarbonate: a dark mirror
    else {
      // (the close-range surfaces are the full model's: the light one, which every device starts on, keeps the plain rules)
      const fine = FINE.on && this.lod === 'hi', skin = ['body', 'wing', 'pod', 'white'].includes(m.kind), own = fine && !skin ? FINISH.find((e) => e[0].test(m.name)) : null, o = own?.[2] || {};
      if (o.color) col.setRGB(...o.color);
      const p = { color: col, metalness: o.metal ?? m.metal, roughness: o.rough ?? m.rough, side: THREE.DoubleSide };
      mat = m.coat > 0 && !skin ? new THREE.MeshPhysicalMaterial({ ...p, clearcoat: m.coat, clearcoatRoughness: m.kind === 'helmet' ? 0.03 : 0.05 }) : new THREE.MeshStandardMaterial(p);
      if (m.decal) { mat.polygonOffset = true; mat.polygonOffsetFactor = -2; mat.polygonOffsetUnits = -2; }
      const P = C.POD;
      if (skin && fine) { const F = ad1Paint(m.kind, C); patch(mat, F.key, F.parts, { uDet: DETAIL.uDet }); }
      else if (skin) patch(mat, key, paintParts(m.kind, C));
      else if (own) { const F = surface(own[1], o); patch(mat, 'jet-' + F.key, F.parts, F.uniforms); }
      else if (m.kind === 'cloth') patch(mat, key, { ...BASE, color: 'diffuseColor.rgb *= 0.81 + 0.31 * kfbm( vKp * 26.0 );' });
      else if (m.kind === 'tyre') {
        // rubber with dust settled on it unevenly
        patch(mat, key, { ...BASE, color: 'float tD = pow( kfbm( vKp * 34.0 ), 2.8 ) * 0.8; diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.070, 0.062, 0.052 ), tD );',
          rough: 'roughnessFactor = clamp( roughnessFactor + 0.5 * tD, 0.2, 1.0 );' });
      } else if (m.kind === 'pipe') {
        // the jet pipes: steel that has run hot, straw to bronze with a little purple
        if (fine) { const F = surface('hot', { size: .22, heat: 1 }); col.setRGB(.44, .35, .27); mat.color.copy(col); mat.roughness = .40; patch(mat, 'jet-' + F.key, F.parts, F.uniforms); }
        else patch(mat, key, { ...BASE, color: /* glsl */`float pN = kfbm( vKp * 9.0 );
          vec3 pC = mix( vec3( 0.30, 0.17, 0.085 ), vec3( 0.46, 0.30, 0.14 ), smoothstep( 0.30, 0.50, pN ) );
          pC = mix( pC, vec3( 0.34, 0.20, 0.11 ), smoothstep( 0.50, 0.62, pN ) );
          diffuseColor.rgb = mix( pC, vec3( 0.20, 0.13, 0.17 ), smoothstep( 0.62, 0.74, pN ) );`,
        rough: 'roughnessFactor = clamp( roughnessFactor + 0.14 * ( kfbm( vKp * 45.0 ) - 0.5 ), 0.1, 1.0 );' });
      } else if (m.kind === 'soot') {
        // inside each pipe: it glows a little with the engines running, more the further in
        const glow = `float podK = vKp.y<0. ? uPodHeat.x : uPodHeat.y;
            totalEmissiveRadiance += vec3( 1.0, 0.34, 0.08 ) * (podK<0. ? uHeat : podK) * 0.9 * ( 1.0 - smoothstep( ${f(P.x1 - 0.30)}, ${f(P.x1 + 0.02)}, vKp.x ) );`, heat = { uHeat: this.uHeat, uPodHeat: this.uPodHeat }, pars = 'uniform float uHeat; uniform vec2 uPodHeat;';
        if (fine) { const F = surface('soot', { emissive: glow, id: 'pipe', fragPars: pars }); patch(mat, 'jet-' + F.key, F.parts, { ...F.uniforms, ...heat }); }
        else patch(mat, key, { ...BASE, fragPars: BASE.fragPars + pars, emissive: glow }, heat);
      } else patch(mat, key, {});
      lit(mat, { sweep: this.swept, inside: INSIDE.test(m.name) || /^AD1(Soot|Cast|Duct|Bronze)$/.test(m.name) });
    }
    mat.name = m.name; mat.envMapIntensity = 1.0;
    if (INSIDE.test(m.name)) mat.userData.envK = 0.85;
    this.materials.push(mat);
    return mat;
  }

  turn(name, deg) {
    const p = this.parts[name]; if (!p) return;
    p.pivot.quaternion.setFromAxisAngle(p.axis, deg * D2R * p.sign);
  }

  // put the wing, the control surfaces and the wheels where the smoothed commands `c` say
  apply(c) {
    this.turn('wing', (c.sweep || 0) * LIMIT.sweep);
    this.turn('ail_R', -c.ailS * LIMIT.ail); this.turn('ail_L', c.ailS * LIMIT.ail);
    const fd = (c.flap || 0) * LIMIT.flap; this.turn('flap_R', fd); this.turn('flap_L', fd);
    const e = -c.elevS * (c.elevS > 0 ? LIMIT.elev : LIMIT.dn);
    this.turn('elev_R', e); this.turn('elev_L', e);
    this.turn('rudder', c.rudS * LIMIT.rud);
    for (const n of ['wheel_N', 'wheel_L', 'wheel_R']) {
      const p = this.parts[n]; if (!p) continue;
      p.pivot.quaternion.setFromAxisAngle(p.axis, ((c.rolled / p.radius) * p.sign) % (Math.PI * 2));
    }
    LIGHT.uSwept.value = c.sweep || 0;      // which of the two stored shades counts (skin.js)
  }
}

// Fetch the AD-1 at one level of detail and add it to the aircraft holder under the name returned. It is not shown
// until `jet.use(name)`. Downloads cannot hang (jet.js `grab`); `onProgress(bytes so far, bytes in all or 0)`.
export async function loadAD1(jet, lod = 'hi', onProgress, base = './assets/ad1/') {
  const key = 'ad1-' + lod;
  if (jet.has(key)) return key;
  const [man, buf] = await Promise.all([grab(base + 'ad1-' + lod + '.json?v=' + MODEL_V).then((b) => JSON.parse(new TextDecoder().decode(b))), fetchBin(base + 'ad1-' + lod + '.bin.gz?v=' + MODEL_V, onProgress)]);
  const quiet = lod === 'hi' || jet.hold, m = new AD1Model(man, buf, lod, jet, quiet);
  jet.addModel(key, quiet ? await inPieces(m) : m);
  return key;
}
