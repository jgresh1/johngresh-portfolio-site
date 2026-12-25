// jet.js — the aircraft: Payen Pa 49 Katy, from the Blender model in Desktop/katy_studio (tools/export_jet.py).
// The file keeps Blender's axes (X aft of the nose tip, Y starboard, Z up). `root` is the body frame the rest of
// the page uses: -Z forward, +Y up, +X starboard, origin at the centre of gravity.
import * as THREE from 'three';
import { patch } from '../atmo.js';
import { buildPilot, pilotSteps, loadHands, turnHose } from './pilot.js';
import { NOISE, FINE, calm } from './finish.js';
import { surface, clearGlass, padShade, lit, shadeOf, makeDetail, groundCopy, outdoors, LIGHT, DETAIL } from './skin.js';
import { katyPaint } from './paint.js';
import { buildExhaust, ZC as PIPE_Z, BORE } from './engine.js';
import { shadowPieces } from './merge.js';
import {finishIntakes} from './inlet.js';
import { splitRudder } from './split-rudder.js';
import { SHADERS, room, building, sendShapes, firstDrawings, inPieces } from './ready.js';

export const CG = new THREE.Vector3(2.74, 0, 1.16);      // Blender coordinates; the main wheels are at x = 2.97
export const GEAR_H = 1.16;                              // centre of gravity above the ground when standing on its wheels
export const EYE = new THREE.Vector3(2.096, 0, 1.786);    // just forward of the seat, above the compass
const D2R = Math.PI / 180;
const LIMIT = { ail: 17, elev: 20, dn: 16, rud: 22 };           // degrees either way, the elevators up and down: the travel the physics gives them (specs.js)

const MODEL_V = 7;            // 7: the light Katy's tail (add_parts.py, katy_light) and corners. 6: the stored shade (tools/bake_shade.py) and new wheels, fork and cowl band (tools/add_parts.py). 5: the cockpit's lettering, slotted screws and rounded edges (tools/jet_cockpit.py). 4: the control rods are parts of their own (linkUp). 2: the jet pipe's old internals left out (engine.js builds them). 3: rudder markings ride on the rudder; pilot name
// A download that cannot hang. If no bytes arrive for `quiet` milliseconds the request is dropped and asked for
// again (three times, the later ones past the browser's own copy); `onProgress(bytes so far, bytes in all or 0)`.
export async function grab(url, { onProgress, tries = 3, quiet = 12000 } = {}) {
  let last;
  for (let k = 0; k < tries; k++) {
    const ac = new AbortController(); let timer = setTimeout(() => ac.abort(), quiet);
    try {
      const r = await fetch(k ? url + (url.includes('?') ? '&' : '?') + 'again=' + k : url, { signal: ac.signal, cache: k ? 'reload' : 'default' });
      if (!r.ok) throw new Error('http ' + r.status);
      const total = +r.headers.get('content-length') || 0, rd = r.body.getReader(), parts = []; let got = 0;
      for (;;) {
        const { done, value } = await rd.read(); if (done) break;
        parts.push(value); got += value.length;
        clearTimeout(timer); timer = setTimeout(() => ac.abort(), quiet);
        onProgress?.(got, total);
      }
      clearTimeout(timer);
      const out = new Uint8Array(got); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; }
      return out.buffer;
    } catch (e) { clearTimeout(timer); last = e; await new Promise((r) => setTimeout(r, 500 * (k + 1))); }
  }
  throw new Error('could not get ' + url.split('/').pop().split('?')[0] + ' (' + (last?.name === 'AbortError' ? 'the download stopped' : last?.message || last) + ')');
}
export async function fetchBin(url, onProgress) {
  let buf = await grab(url, { onProgress });
  const u = new Uint8Array(buf, 0, 2);
  // a server may or may not have unpacked the gzip on the way: look at the bytes rather than trust headers
  if (u[0] === 0x1f && u[1] === 0x8b) buf = await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  await calm();                                            // (what is made of it next takes up to half a second in one piece)
  return buf;
}

/* ------------------------------------------------------------------ paint, rebuilt from the Blender rules */
const f = (v) => Number(v).toFixed(5);
const v3 = (c) => `vec3(${f(c[0])}, ${f(c[1])}, ${f(c[2])})`;
// (the noise and the close-range finishes are in finish.js; the name is handed on for the modules that take it from here)
export { NOISE };
// The skin of the light model (the full one's is in paint.js). The airframe is plywood on ribs, spars and frames, under
// aluminium paint: it has joints and no rivets. Only the engine's cowl is sheet, with its rows of rivets (kRv). Each kind of surface lays out its
// joints (kSm) and the height of its skin in metres (kH: each rivet head is a low dome under half a millimetre proud, kDm; joints
// sit a third of a millimetre low; and each bay between its supports is dished by about half a millimetre, which is
// what makes real metal skin catch the light). Seen from a hand's breadth the heads are what the eye checks first.
// The dish is nil along every support and deepest mid-bay, and how deep differs bay to bay; it must be nil exactly
// where the bay changes, or the step between two bays shows as a broken hairline down the joint.
const SKIN = {
  wing: /* glsl */`
      float sAy = abs(vKp.y), sN = knear(vKp), sM = kmid(vKp);
      float sRib = (fract(sAy / 0.27 + 0.5) - 0.5) * 0.27, sSpar = (fract(vKp.x / 0.46 + 0.5) - 0.5) * 0.46;
      float sJr = step(0.5, mod(floor(sAy / 0.27 + 0.5), 2.0)), kRv = 0.0, kDm = 0.0;
      float kSm = max(kline(sRib, 0.0014) * sJr, kline(sSpar, 0.0014)) * sM;
      float kH = 0.00042 * kDm - 0.00045 * kSm - 0.00055 * sM * (0.3 + 0.7 * kh3(vec3(floor(sAy / 0.27), floor(vKp.x / 0.46), 3.0))) * (0.5 - 0.5 * cos(6.2832 * sAy / 0.27)) * (0.5 - 0.5 * cos(6.2832 * vKp.x / 0.46));
      // dirt drawn back from each joint by the air
      diffuseColor.rgb *= 1.0 - 0.07 * sM * kvn(vec3(vKp.x * 2.2, sAy * 55.0, 2.0)) * smoothstep(0.0, 0.20, sSpar + 0.23);`,
  fuselage: /* glsl */`
      vec2 sC = vec2(vKp.y, vKp.z - 1.20); float sRad = max(length(sC), 0.04), sTh = atan(sC.x, sC.y);
      float sN = knear(vKp), sM = kmid(vKp), sBody = 1.0 - kCone, sTin = smoothstep(3.585, 3.595, vKp.x);      // the cowl
      float sFr = (fract(vKp.x / 0.31 + 0.5) - 0.5) * 0.31, sSt = (fract(sTh / 0.2618 + 0.5) - 0.5) * 0.2618 * sRad;
      float sJf = step(0.5, mod(floor(vKp.x / 0.31 + 0.5), 2.0)), sJs = step(mod(floor(sTh / 0.2618 + 0.5) + 12.0, 4.0), 0.5);
      float sFv = sFr - 0.009 * sJf, sSv = sSt - 0.009 * sJs;
      float kRv = max(krow(sTh * sRad, sFv, 0.028), krow(vKp.x, sSv, 0.034)) * sN * sTin;
      float kDm = max(kdom(sTh * sRad, sFv, 0.028), kdom(vKp.x, sSv, 0.034)) * sN * sTin;
      float kSm = max(kline(sFr, 0.0014) * sJf, kline(sSt, 0.0014) * sJs) * sM * sBody;
      float kH = 0.00042 * kDm - 0.00045 * kSm - 0.00030 * sM * sBody * (0.3 + 0.7 * kh3(vec3(floor(vKp.x / 0.31 + 0.5), floor(sTh / 0.2618), 5.0))) * (0.5 + 0.5 * cos(6.2832 * vKp.x / 0.31)) * (0.5 - 0.5 * cos(6.2832 * sTh / 0.2618));
      diffuseColor.rgb *= 1.0 - 0.06 * sM * sBody * kvn(vec3(vKp.x * 2.0, sTh * 30.0, 4.0)) * smoothstep(0.0, 0.14, sFr + 0.155);`,
  fin: /* glsl */`
      float sN = knear(vKp), sM = kmid(vKp);
      float sRib = (fract(vKp.z / 0.24 + 0.5) - 0.5) * 0.24, sSpar = (fract(vKp.x / 0.38 + 0.5) - 0.5) * 0.38;
      float sJr = step(0.5, mod(floor(vKp.z / 0.24 + 0.5), 2.0)), sJp = step(0.5, mod(floor(vKp.x / 0.38 + 0.5), 2.0));
      float kRv = 0.0, kDm = 0.0;
      float kSm = max(kline(sRib, 0.0014) * sJr, kline(sSpar, 0.0014) * sJp) * sM;
      float kH = 0.00042 * kDm - 0.00045 * kSm - 0.00045 * sM * (0.5 - 0.5 * cos(6.2832 * vKp.z / 0.24)) * (0.5 - 0.5 * cos(6.2832 * vKp.x / 0.38));`,
};
const SKIN_TONE = `
      float headEdge = (1.0 - smoothstep(0.0,.234,kDm))*kRv;
      float recess = headEdge * qsee(vKp,.0047);
      float lid = smoothstep(.59,.97,kDm);
      float fringe = kSm*(1.-kSm)*qsee(vKp,.006);
      kH+=.000041*lid-.000149*recess+.000302*fringe;
      diffuseColor.rgb *= 1.0-.27*headEdge-.181*recess-.355*kSm+.036*lid+.085*fringe;`;      // the thin shadow round each head, and the joints
const SKIN_ROUGH = ' roughnessFactor = clamp(roughnessFactor + 0.10 * kRv + 0.15 * kSm + .073*recess-.083*lid, 0.05, 1.0);';
// the skin's height bends the light (Mikkelsen's surface gradient: no texture coordinates needed)
export const SKIN_BUMP = /* glsl */`{
      vec3 sPx = dFdx( - vViewPosition ), sPy = dFdy( - vViewPosition ); float sHx = dFdx( kH ), sHy = dFdy( kH );
      vec3 sR1 = cross( sPy, normal ), sR2 = cross( normal, sPx ); float sDet = dot( sPx, sR1 );
      normal = normalize( abs( sDet ) * normal - sign( sDet ) * ( sHx * sR1 + sHy * sR2 ) ); }`;
const lipFn = (C) => /* glsl */`
float klip(vec3 p){
  float X = p.x, ay = abs(p.y), Z = p.z;
  float t1 = kmapr(X, ${f(C.IN_S0)}, ${f(C.IN_S1)}); t1 = t1 * t1 * (3.0 - 2.0 * t1);
  float a = max(t1 * ${f(C.IN_A)}, 0.0012), b = max(t1 * ${f(C.IN_B)}, 0.0012);
  float t = X - 0.978;
  float skin = 0.283 + t * (0.1103 - t * 0.0303);
  float yc = skin + (0.20 + t1 * 0.55) * a;
  float zc = mix(1.205, 1.135, kmapr(X, 0.62, 1.47));
  float dy = abs(ay - yc) / a, dz = abs(Z - zc) / b;
  float e = pow(pow(dy, ${f(C.IN_N)}) + pow(dz, ${f(C.IN_N)}), 1.0 / ${f(C.IN_N)});
  float dist = (e - 1.0) * a;
  float w = 0.005 + t1 * 0.022;
  return kaa(-0.006, dist) * (1.0 - kaa(w, dist)) * step(${f(C.LIP0)}, X) * step(X, ${f(C.IN_S1 + 0.035)});
}`;

// Lettering and markings are paint on that same skin, so they rise over the rivets and dip at the joints under them
// and take the same dishing: worked out from the same rules, by where on the aircraft the paint is (fin and rudder,
// wing, or fuselage; the tail pod, the cone and anything inside the cockpit have no such skin). The enamel itself
// is not perfectly even: a little variation in its gloss and its tone.
function decalParts(C) {
  const part = (w, code) => `{${code}
      dRv += ${w} * kRv; dSm += ${w} * kSm; dH += ${w} * kH; dDm += ${w} * kDm; }`;
  return { vertPars: 'varying vec3 vKp;', vert: 'vKp = position;', fragPars: 'varying vec3 vKp;' + NOISE,
    color: /* glsl */`
      float kCone = 1.0 - kaa(${f(C.CONE_S)}, vKp.x);
      float dIn = step(1.2, vKp.x) * step(vKp.x, 2.4) * step(abs(vKp.y), 0.28) * step(0.9, vKp.z) * step(vKp.z, 1.66);
      float wFin = step(2.6, vKp.x) * step(1.5, vKp.z), wWing = (1.0 - wFin) * step(0.5, abs(vKp.y)) * step(vKp.z, 1.25);
      float wFus = (1.0 - wFin) * (1.0 - wWing) * step(vKp.x, 4.15) * (1.0 - dIn);
      float dRv = 0.0, dSm = 0.0, dH = 0.0, dDm = 0.0;` + part('wFin', SKIN.fin) + part('wWing', SKIN.wing) + part('wFus', SKIN.fuselage) + /* glsl */`
      float kRv = dRv, kSm = dSm, kH = dH, kDm = dDm;
      diffuseColor.rgb *= ( 0.95 + 0.10 * kfbm( vKp * 22.0 ) ) * ( 1.0 - 0.10 * kRv * ( 1.0 - smoothstep( 0.0, 0.10, kDm ) ) - 0.12 * kSm );`,
    rough: 'roughnessFactor = clamp( roughnessFactor + 0.16 * ( kfbm( vKp * 34.0 ) - 0.5 ) + 0.06 * kSm, 0.08, 1.0 );', normal: SKIN_BUMP };
}

// What each of the Katy's other materials is made of (skin.js, SURF), by its name in the model, with what differs from
// the table there. Nearly all of them are in the cockpit, which is what is looked at from a hand's breadth.
const FINISH = [
  [/^Katy_panelblack$/, 'crackle', { color: [.022, .022, .023] }],
  [/^Katy_(bezel|grip|sleeve)$/, 'bakelite', {}],
  [/^Katy_interior$/, 'enamel', { dirt: .5, wear: .5, wearColor: [.33, .23, .12], wearMetal: 0, wearRough: .6 }],      // the tub is wood under its paint
  [/^Katy_red$/, 'enamelclean', { rough: .30 }],
  [/^Katy_(wood|floorwood)$/, 'ply', {}],
  [/^Katy_leather$/, 'leather', {}],
  [/^Katy_webbing$/, 'webbing', {}],
  [/^Katy_canvas$/, 'cloth', {}],
  [/^(Katy_alu|KatyFrameAlu)$/, 'sheet', { size: .2, bump: .45, rough: .33 }],
  [/^Katy_alu_dull$/, 'sheet', {}],
  [/^Katy_duct$/, 'sheet', { dirt: .5 }],
  [/^(Katy_zinc|Katy_chromate)$/, 'cast', { bump: .3 }],
  [/^KatyTape$/, 'sheet', { bump: .3, dirt: .4 }],
  [/^Katy_steel$/, 'steel', {}],
  [/^Katy_chrome$/, 'chrome', { rough: .09 }],
  [/^Katy_brass$/, 'brass', {}],
  [/^Katy_ceramic$/, 'chrome', { dirt: .3, bump: .2 }],
  [/^Katy_(dialblack|placard)$/, 'dial', {}],
  [/^Katy_(dialwhite|yellow|green)$/, 'ink', {}],
  [/^Katy_(black|navy|white|red_mark|white_mark|blue_ins|blue_rnd|red_rnd|white_rnd|yellow_mark)$/, 'ink', { size: .17, bump: .3, av: .12, blot: .12, mott: .12, rough: .40, dirt: .25 }],      // lettering brushed on by hand
  [/^Katy_(sealant|rubber_mark)$/, 'rubber', { bump: .4 }],
];

// nothing painted may show inside the jet pipe: the fuselage's end cap and the fin's base both run through its bore
const PIPE_CUT = `if ( vKp.x > 4.296 && length( vec2( vKp.y, vKp.z - ${f(PIPE_Z)} ) ) < ${f(BORE)} ) discard;
`;
function paintParts(kind, C) {
  const RED = v3(C.RED), BLUE = v3(C.BLUE), BLACK = v3(C.BLACK);
  const p = { vertPars: 'varying vec3 vKp; varying vec3 vKn;', vert: 'vKp = position; vKn = normal;', fragPars: 'varying vec3 vKp; varying vec3 vKn;' + NOISE };
  const CUT = PIPE_CUT;
  if (kind === 'fuselage') {
    // red cone and intake lip; matt black anti-glare panel; nose cone and engine cowl are sheet metal
    p.fragPars += lipFn(C);
    p.color = CUT + /* glsl */`
      float kCone = 1.0 - kaa(${f(C.CONE_S)}, vKp.x);
      float kRed = max(kCone, klip(vKp));
      float kZe = mix(1.375, 1.436, kmapr(vKp.x, 0.33, 0.93)) + 0.031 * kmapr(vKp.x, 0.93, 1.62);
      float kGlare = (1.0 - kCone) * (1.0 - kaa(1.62, vKp.x)) * kaa(kZe, vKp.z);
      float kSheet = max(kCone, kaa(${f(C.COWL_S)}, vKp.x));
      diffuseColor.rgb *= 0.93 + 0.10 * kfbm(vKp * 2.6);
      diffuseColor.rgb = mix(mix(diffuseColor.rgb, ${RED}, kRed), ${BLACK}, kGlare);` + SKIN.fuselage + SKIN_TONE;
    p.rough = /* glsl */`roughnessFactor = mix(roughnessFactor, ${f(C.SHEET_ROUGH)}, kSheet);
      roughnessFactor = mix(mix(clamp(roughnessFactor + 0.10 * (kfbm(vKp * 6.0) - 0.5), 0.05, 1.0), 0.26, kRed), 0.76, kGlare);`;
    p.metal = `metalnessFactor = mix(metalnessFactor, ${f(C.SHEET_METAL)}, kSheet) * (1.0 - max(kRed, kGlare));`;
    p.rough += SKIN_ROUGH; p.normal = SKIN_BUMP;
  } else if (kind === 'wing') {
    p.vertPars += 'attribute float le_dist; varying float vLe;'; p.vert += 'vLe = le_dist;';
    p.fragPars += lipFn(C) + 'varying float vLe;';
    p.color = /* glsl */`
      float kInb = 1.0 - kaa(2.445, abs(vKp.y));
      float kRed = max(kaa(-0.004, vLe) * (1.0 - kaa(0.020, vLe)) * kInb, klip(vKp));
      float kBlue = kaa(-0.070, vLe) * (1.0 - kaa(-0.004, vLe)) * kInb * (1.0 - kRed);
      diffuseColor.rgb *= 0.92 + 0.11 * kfbm(vKp * 2.6);
      diffuseColor.rgb = mix(mix(diffuseColor.rgb, ${RED} * 0.8, kRed), ${BLUE}, kBlue);` + SKIN.wing + SKIN_TONE;
    p.rough = 'roughnessFactor = mix(clamp(roughnessFactor + 0.10 * (kfbm(vKp * 6.0) - 0.5), 0.05, 1.0), 0.62, max(kRed, kBlue));';
    p.metal = 'metalnessFactor *= 1.0 - max(kRed, kBlue);';
    p.rough += SKIN_ROUGH; p.normal = SKIN_BUMP;
  } else if (kind === 'bare') {                       // hand-beaten aluminium: dull oxidised blotches
    p.color = 'float kOx = smoothstep(0.42, 0.66, kfbm(vKp * 5.0)); diffuseColor.rgb *= mix(1.0, 0.70, kOx * 0.8);';
    p.rough = 'roughnessFactor = clamp(roughnessFactor + 0.22 * kOx + 0.10 * (kfbm(vKp * 14.0) - 0.5), 0.05, 1.0);';
  } else {
    p.color = CUT + 'diffuseColor.rgb *= 0.93 + 0.10 * kfbm(vKp * 2.6);';
    p.rough = 'roughnessFactor = clamp(roughnessFactor + 0.12 * (kfbm(vKp * 6.0) - 0.5), 0.05, 1.0);';
    if (kind === 'fin') { p.color += SKIN.fin + SKIN_TONE; p.rough += SKIN_ROUGH; p.normal = SKIN_BUMP; }       // the fin and rudder: ribs across, spars up
  }
  return p;
}

// Glass adds its reflection to what is behind it and takes a little of that away: more at a glancing angle.
const GLASS = {
  color: /* glsl */`
    float kFr = pow( 1.0 - abs( dot( normalize( vNormal ), normalize( vViewPosition ) ) ), 3.0 );
    diffuseColor.a = mix( uGlass.x, uGlass.y, kFr );`,
  fragPars: 'uniform vec2 uGlass;',
};

// acrylic 3 mm thick: clear straight through, more and more mirror towards its edges, with the faint film every canopy carries.
// `alpha` is how much it hides seen square on and seen edge on.
export function clearMaterial(key, alpha, color = 0x0b0e10, parts = GLASS) {
  const mat = new THREE.MeshPhysicalMaterial({ color, metalness: 0, roughness: 0.035, ior: 1.49, specularIntensity: 1, clearcoat: 1, clearcoatRoughness: 0.02, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
  return patch(mat, key, parts, { uGlass: { value: alpha } });
}

// one level of detail of the aircraft: its meshes, its moving parts, its pilot
class JetModel {
  constructor(man, buf, lod, jet, later = false) {
    this.lod = lod;
    // The normal and index attributes already keep this buffer alive. Let a
    // section build its own editable index lists without another download.
    this.forInspection = owner => new JetModel(man, buf, lod, owner);
    this.model = new THREE.Group(); this.model.name = 'jet-' + lod;
    this.model.matrix.copy(jet.toBody); this.model.matrixAutoUpdate = false;
    this.eye = jet.body(EYE.x, EYE.y, EYE.z);
    this.materials = []; this.glass = [];
    this.uHeat = jet.uHeat; this.uLamp = jet.uLamp;
    this.parts = {}; this.links = []; this._lv = new THREE.Vector3();
    for (const [name, p] of Object.entries(man.parts)) {
      const pivot = new THREE.Group(); pivot.position.fromArray(p.p);
      this.parts[name] = { pivot, axis: new THREE.Vector3().fromArray(p.a), sign: p.sign || 1, rest: (p.rest || 0) * D2R, radius: p.radius || 0, angle: 0 };
      this.model.add(pivot);
      // a rod that works a surface: its fixed end is the pivot, its other end is on the surface it is linked to
      if (p.link) { const fixed = pivot.position.clone(), end = new THREE.Vector3().fromArray(p.link.end), dir = end.clone().sub(fixed); this.links.push({ part: this.parts[name], to: p.link.to, fixed, end, len: dir.length(), dir: dir.normalize() }); }
    }
    // (a model that comes while the page is running is put together piece by piece: ready.js, inPieces)
    this.work = this.build(man, buf, lod, jet); if (!later) for (const _ of this.work);
  }
  *build(man, buf, lod, jet) {
    const [b0, b1] = man.bbox, sx = (b1[0] - b0[0]) / 65535, sy = (b1[1] - b0[1]) / 65535, sz = (b1[2] - b0[2]) / 65535;
    const mats = man.materials.map((m) => this.material(m, man.consts));
    // straps as they lie on the empty seat; and the plain ones the inspection page starts from, which dresses the seat itself
    this.empty = new THREE.Group(); this.bare = new THREE.Group(); this.bare.visible = false; this.model.add(this.empty, this.bare);
    for (const g of man.groups) {
      const q = new Uint16Array(buf, g.pos, g.verts * 3), pos = new Float32Array(g.verts * 3);
      for (let i = 0; i < g.verts; i++) { pos[i * 3] = b0[0] + q[i * 3] * sx; pos[i * 3 + 1] = b0[1] + q[i * 3 + 1] * sy; pos[i * 3 + 2] = b0[2] + q[i * 3 + 2] * sz; }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(buf, g.nor, g.verts * 3), 3, true));
      shadeOf(geo, buf, g);
      if (g.led !== undefined) geo.setAttribute('le_dist', new THREE.BufferAttribute(new Float32Array(buf, g.led, g.verts), 1));
      geo.setIndex(new THREE.BufferAttribute(g.i32 ? new Uint32Array(buf, g.idx, g.tris * 3) : new Uint16Array(buf, g.idx, g.tris * 3), 1));
      const info = man.materials[g.m], mesh = new THREE.Mesh(geo, mats[g.m]);
      if(!g.part){finishIntakes(info.name,geo,lod==='lo');padShade(geo);}
      geo.computeBoundingSphere(); geo.computeBoundingBox();
      mesh.name = info.name + (g.part ? ':' + g.part : '');
      // A pair of flat closure plates in the old wheel fairings protruded
      // past their lower lips. The tyres now show through the openings.
      if(mesh.name==='Katy_dark'){
        const ix=geo.index.array,out=[];
        for(let j=0;j<ix.length;j+=3){
          const a=ix[j]*3,b=ix[j+1]*3,c=ix[j+2]*3;
          const z=(pos[a+2]+pos[b+2]+pos[c+2])/3;
          if(Math.abs(z-.09)<.001&&Math.abs(pos[a+1])>.76&&pos[a]>2.5)continue;
          out.push(ix[j],ix[j+1],ix[j+2]);
        }
        geo.setIndex(out);
      }
      const clear = info.kind === 'glass' || info.kind === 'thin';
      mesh.castShadow = !clear && !info.decal; mesh.receiveShadow = !clear;
      if (clear) { mesh.renderOrder = 20; this.glass.push(mesh); }
      if (g.empty || g.lab) { mesh.castShadow = false; (g.empty ? this.empty : this.bare).add(mesh); }
      else if (g.part) { const p = this.parts[g.part]; mesh.position.copy(p.pivot.position).negate(); p.pivot.add(mesh); }
      else this.model.add(mesh);
      yield;
    }
    this.splitTail = splitRudder(this); yield;
    this.pilot = jet.sectionOnly ? new THREE.Group() : jet.newPilot();
    this.head = this.pilot.userData.head || new THREE.Group(); this.model.add(this.pilot);
    this.oxygenLine=this.pilot.getObjectByName('Flexible oxygen line'); yield;
    if (!jet.sectionOnly) {
      this.materials.push(...this.pilot.userData.materials); for (const m of this.pilot.userData.materials) if (!m.transparent) lit(m, { open: [.62, .10], inside: true });      // (he sits under the canopy, in the tub)
      const ex = buildExhaust(jet.uHeat); for (const m of ex.userData.materials) lit(m, { open: [.42, .30] }); this.model.add(ex); this.materials.push(...ex.userData.materials);
    }
    yield;
    this.tris = man.groups.reduce((s, g) => s + g.tris, 0);
    this._q = new THREE.Quaternion(); this._q2 = new THREE.Quaternion(); this._ax = new THREE.Vector3(1, 0, 0);
    // The aircraft has a pass of its own (layer 1) and is drawn only there. Its shadow is cast by stand-ins, one for
    // each group of parts that moves together, which are on the world's layer (merge.js says why).
    if (!jet.sectionOnly) yield* shadowPieces(this.model, Object.values(this.parts).map((p) => p.pivot));
    this.model.traverse((o) => { if (!o.isShadowProxy) o.layers.set(1); });
  }

  material(m, C) {
    let mat;
    if (m.kind === 'glass' || m.kind === 'thin') {
      mat = m.kind === 'glass' ? clearGlass('jet-pane-k', { axis: 1.62 }) : clearGlass('jet-lens', { dust: 0.010, scratch: 0.6, tint: [0.985, 0.99, 0.985] });
    } else {
      // (the close-range surfaces are the full model's: the light one, which every device starts on, keeps the plain rules)
      const kind = /PaintFin|Rudder/.test(m.name) ? 'fin' : m.kind, skin = ['fuselage', 'wing', 'silver', 'bare'].includes(m.kind);
      const fine = FINE.on && this.lod === 'hi', own = fine && !skin ? FINISH.find((e) => e[0].test(m.name)) : null, o = own?.[2] || {}, c = o.color || m.color;
      const p = { color: new THREE.Color().setRGB(c[0], c[1], c[2]), metalness: o.metal ?? m.metal, roughness: o.rough ?? m.rough, side: THREE.DoubleSide };
      mat = m.coat > 0 && !own ? new THREE.MeshPhysicalMaterial({ ...p, clearcoat: m.coat, clearcoatRoughness: 0.05 }) : new THREE.MeshStandardMaterial(p);
      if (m.decal) { mat.polygonOffset = true; mat.polygonOffsetFactor = -2; mat.polygonOffsetUnits = -2; }
      if (m.name === 'Katy_seam') { mat.polygonOffsetFactor = -5; mat.polygonOffsetUnits = -24; }       // hair-thin strips on a curved skin: from close they broke into dashes
      const paint = m.decal && /Katy_(black|navy|white|red_mark|white_mark|blue_ins|blue_rnd|red_rnd|white_rnd|yellow_mark)$/.test(m.name);
      if (skin && fine) { const F = katyPaint(kind, C, lipFn(C), PIPE_CUT); patch(mat, F.key, F.parts, { uDet: DETAIL.uDet }); }
      else if (skin) patch(mat, 'jet-' + kind, paintParts(kind, C));
      else if (own) { const F = surface(own[1], o); patch(mat, 'jet-' + F.key, F.parts, F.uniforms); }
      else if (paint) patch(mat, 'jet-decal', decalParts(C));
      else if (m.name === 'Katy_hotsteel') {
        // the jet pipe's outer skin: stainless, straw then purple then blue towards the lip where it runs hottest
        patch(mat, 'jet-pipe', { vertPars: 'varying vec3 vKp;', vert: 'vKp = position;', fragPars: 'varying vec3 vKp;',
          color: `float pT = smoothstep( 4.30, 4.60, vKp.x ), pN = apNoise( vec2( atan( vKp.z - 1.198, vKp.y ) * 6.0, vKp.x * 70.0 ) );
            vec3 pC = mix( vec3( 0.46, 0.45, 0.44 ), vec3( 0.50, 0.40, 0.24 ), smoothstep( 0.25, 0.55, pT + 0.12 * pN ) );
            pC = mix( pC, vec3( 0.34, 0.22, 0.30 ), smoothstep( 0.55, 0.78, pT + 0.10 * pN ) );
            pC = mix( pC, vec3( 0.17, 0.21, 0.31 ), smoothstep( 0.78, 0.97, pT + 0.08 * pN ) );
            diffuseColor.rgb = pC * ( 0.85 + 0.3 * pN );`,
          rough: 'roughnessFactor = 0.30 + 0.25 * pN;', metal: 'metalnessFactor = 0.92;' });
      } else if(m.name==='Katy_duct'){
        // Continue the leading-edge enamel over the root's exposed cut face.
        patch(mat,'jet-intake-return',{vertPars:'varying vec3 vRoot;',vert:'vRoot=position;',
          fragPars:'varying vec3 vRoot;',color:`
          float paintRoot=smoothstep(.472,.492,abs(vRoot.y));
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.34,.016,.01),paintRoot);`,
          metal:'metalnessFactor*=1.-paintRoot;',rough:'roughnessFactor=mix(roughnessFactor,.294,paintRoot);'});
      } else if (m.name === 'KatyBareRamp' || m.name === 'Katy_dark') {
        // the intake: a dished ramp of beaten sheet that deepens into a duct. Past the lip the duct is riveted up in
        // three rings and less and less light reaches it; the duct turns inboard to the engine, so its far end is dark.
        const ramp = m.name === 'KatyBareRamp';
        patch(mat, 'jet-' + (ramp ? 'ramp' : 'dark'), { vertPars: 'varying vec3 vKp;', vert: 'vKp = position;', fragPars: 'varying vec3 vKp;' + NOISE,
          color: ramp ? /* glsl */`
            float kOx = smoothstep( 0.42, 0.66, kfbm( vKp * 5.0 ) ); diffuseColor.rgb *= mix( 1.0, 0.72, kOx * 0.8 );
            float dA = atan( vKp.z - 1.135, abs( vKp.y ) - 0.444 ), dSeam = 0.0, dRiv = 0.0;
            for ( int i = 0; i < 3; i ++ ) {
              float dx = vKp.x - ( 1.585 + 0.150 * float( i ) );
              dSeam = max( dSeam, 1.0 - smoothstep( 0.0005, 0.0014, abs( dx ) ) );
              float u = ( fract( dA * 4.4563 ) - 0.5 ) * 0.0168;
              dRiv = max( dRiv, 1.0 - smoothstep( 0.0021, 0.0030, length( vec2( dx - 0.009, u ) ) ) );
            }
            float kIn = step( 1.50, vKp.x );
            diffuseColor.rgb *= 1.0 - 0.5 * dSeam * kIn; diffuseColor.rgb *= 1.0 + 0.22 * dRiv * kIn;
            // streaks drawn back along the duct by the air
            diffuseColor.rgb *= 1.0 - 0.16 * kIn * kvn( vec3( dA * 9.0, vKp.x * 3.0, 1.0 ) );` : '',
          rough: ramp ? 'roughnessFactor = clamp( roughnessFactor + 0.22 * kOx + 0.10 * ( kfbm( vKp * 14.0 ) - 0.5 ) - 0.12 * dRiv * kIn, 0.05, 1.0 );' : '',
          final: 'gl_FragColor.rgb *= mix( 1.0, '+(ramp?'0.214':'0.015')+', smoothstep( 1.49, 1.93, vKp.x ) * step( 0.30, abs( vKp.y ) ) * step( vKp.x, 2.06 ) * step( vKp.z, 1.30 ) );' });
      } else if (m.name === 'Katy_rubber') {
        // the tyres: tread ribs with grooves between them, a moulded ring and lettering on the sidewall, dust where they run.
        // (other rubber parts are nowhere near a wheel centre and are left as they are)
        patch(mat, 'jet-tyre', { vertPars: 'varying vec3 vKp;', vert: 'vKp = position;', fragPars: 'varying vec3 vKp;' + NOISE,
          color: /* glsl */`
            vec3 tD = vec3( vKp.x - 0.47, vKp.y, vKp.z - 0.13 ); float tR = 0.13;
            if ( vKp.x > 1.7 ) { tD = vec3( vKp.x - 2.97, abs( vKp.y ) - 1.005, vKp.z - 0.20 ); tR = 0.20; }
            float tr = length( tD.xz ) / tR, tOn = step( 0.5, tr ) * step( tr, 1.1 ) * step( abs( tD.y ), tR * 0.6 ), tM = kmid( vKp );
            float tTread = smoothstep( 0.88, 0.94, tr ) * tOn, tSide = ( 1.0 - smoothstep( 0.88, 0.94, tr ) ) * tOn;
            float tl = abs( tD.y ) / ( tR * 0.34 ), tAng = atan( tD.z, tD.x );
            float tGroove = max( kline( tl - 0.26, 0.09 ), kline( tl - 0.74, 0.09 ) ) * tTread;
            float tRing = kline( tr - 0.82, 0.012 ) * tSide;
            float tLetter = step( 0.35, fract( tAng * 5.41 ) ) * step( fract( tAng * 5.41 ), 0.9 ) * step( 0.3, kh3( vec3( floor( tAng * 5.41 ), 1.0, 2.0 ) ) ) * kline( tr - 0.72, 0.035 ) * tSide;
            float kH = ( - 0.0030 * tGroove + 0.0008 * tRing + 0.0006 * tLetter ) * tM;
            diffuseColor.rgb *= 1.0 - 0.45 * tGroove * tM;
            diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.20, 0.19, 0.18 ), tTread * ( 1.0 - tGroove ) * ( 0.25 + 0.35 * kvn( vec3( tAng * 9.0, tD.y * 90.0, 3.0 ) ) ) );`,
          rough: 'roughnessFactor = clamp( roughnessFactor + 0.08 * tTread - 0.10 * tLetter, 0.2, 1.0 );', normal: SKIN_BUMP });
      } else if (/Lamp|RedGlass|GreenGlass|AmberGlass/.test(m.name)) {
        // a moulded lens: fine ribs round it (they run across the aircraft's length), which break the light up close
        patch(mat, 'jet-lamp', { vertPars: 'varying vec3 vKp;', vert: 'vKp = position;', fragPars: 'uniform float uLamp; varying vec3 vKp;' + NOISE,
          color: 'float kLn = 1.0 - smoothstep( 0.0007, 0.0030, kpx( vKp ) ); float kH = 0.00022 * kLn * cos( vKp.x * 1745.0 ); diffuseColor.rgb *= 1.0 - 0.10 * kLn * ( 0.5 + 0.5 * cos( vKp.x * 1745.0 + 3.1416 ) );',
          emissive: 'totalEmissiveRadiance += diffuseColor.rgb * uLamp;', normal: SKIN_BUMP }, { uLamp: this.uLamp });
      } else patch(mat, 'jet-std', {});
      lit(mat, { inside: /^Katy_(interior|panelblack|bezel|grip|dial\w+|leather|webbing|canvas|\w*wood|green|yellow|slot|placard|coverglass)$/.test(m.name) });
    }
    mat.envMapIntensity = 1.0;
    this.materials.push(mat);
    return mat;
  }

  turn(name, deg) {
    const p = this.parts[name]; if (!p) return;
    p.pivot.quaternion.setFromAxisAngle(p.axis, deg * D2R * p.sign);
  }

  // The rods that work the surfaces (the link at the rudder's foot, the pushrods under the wing). One end is on the
  // fixed structure, the other on a fitting that swings with the surface. Each rod is kept on the line between the
  // two: it leans to follow its fitting, and slides in or out of its fairing by the change in the distance. Left
  // fixed, as they were, the surface swung away from the rod that was meant to be moving it.
  linkUp() {
    for (const L of this.links) {
      const s = this.parts[L.to]; if (!s) continue;
      const v = this._lv.copy(L.end).sub(s.pivot.position).applyQuaternion(s.pivot.quaternion).add(s.pivot.position).sub(L.fixed), len = v.length();
      if (len < 1e-6) continue;
      v.multiplyScalar(1 / len);
      L.part.pivot.quaternion.setFromUnitVectors(L.dir, v);
      L.part.pivot.position.copy(L.fixed).addScaledVector(v, len - L.len);
    }
  }

  // put the control surfaces, stick, throttle and the pilot's head where the smoothed commands `c` say
  apply(c) {
    this.turn('ail_R', -c.ailS * LIMIT.ail); this.turn('ail_L', c.ailS * LIMIT.ail);
    const e = -c.elevS * (c.elevS > 0 ? LIMIT.elev : LIMIT.dn) - (1 - c.parked) * 7;                          // 7 degrees of droop built into the parked model
    this.turn('elev_R', e); this.turn('elev_L', e);
    this.turn('rudder', c.rudS * LIMIT.rud);
    this.splitTail?.pose(c.rudS * LIMIT.rud, c.brake || 0);
    this.linkUp();
    this.turn('throttle', c.thr * 38);
    const st = this.parts.stick;
    if (st) {
      this._q.setFromAxisAngle(st.axis, c.elev * 9 * D2R);
      this._q2.setFromAxisAngle(this._ax, -c.ail * 9 * D2R);
      st.pivot.quaternion.copy(this._q).multiply(this._q2);
    }
    for (const n of ['wheel_N', 'wheel_L', 'wheel_R']) {
      const p = this.parts[n]; if (!p) continue;
      p.pivot.quaternion.setFromAxisAngle(p.axis, ((c.rolled / p.radius) * p.sign) % (Math.PI * 2));
    }
    this.head.rotation.y = -c.look * 0.55;                                        // the pilot looks into the turn
    if(this.pilot.visible)turnHose(this.oxygenLine,this.head.rotation.y);
  }
}

// The aircraft as the page uses it. It can hold more than one level of detail (phones fly the light one but show
// the full one in the hangar close-ups); `use` picks which is drawn.
export class Jet {
  constructor() {
    this.root = new THREE.Group(); this.root.name = 'jet';
    // Blender (aft, starboard, up) -> body (starboard, up, aft)
    const M = new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0));
    this.toBody = M.clone().multiply(new THREE.Matrix4().makeTranslation(-CG.x, -CG.y, -CG.z));
    this.uHeat = { value: 0 }; this.uLamp = { value: 0 };
    this.models = {}; this.active = null; this.lod = null; this.env = null; this.envK = 1; this.inside = false; this.aboard = false;
    this.ctl = { ail: 0, elev: 0, rud: 0, ailS: 0, elevS: 0, rudS: 0, thr: 0, parked: 1, look: 0, rolled: 0, sweep: 0, flap: 0 };
    this.hands = null; this._pilot = null;
  }
  // one pilot is built; each level of detail gets its own copy of him (same meshes)
  newPilot() {
    if (!this._pilot) { this._pilot = this._early || buildPilot(this.hands); this._early = null; return this._pilot; }
    // (a copy is made by writing the original's userData out as text and reading it back; with the head and the
    // materials in there that means writing out every mesh and texture of the pilot, so they are taken out first)
    const ud = this._pilot.userData; this._pilot.userData = {};
    const c = this._pilot.clone(true); this._pilot.userData = ud;
    c.userData.head = c.getObjectByName('head'); c.userData.materials = ud.materials; return c;
  }
  add(lod, man, buf) { return this.addModel(lod, new JetModel(man, buf, lod, this)); }
  // Anything with a `model` to draw, `materials`, a `pilot` to hide, an `eye` point, `tris` and `apply(commands)` can
  // be flown: the Katy's levels of detail are, and so is the second aircraft (ad1.js). `use` picks which is drawn.
  // With `hold` set, a model that arrives is kept out of the scene (and `use` will not take it) until `release`: the
  // page builds its shaders off the main thread first. Without that the start-up, which builds every shader in the
  // scene, built the full models' as well when they arrived early, and a first visit waited five seconds longer.
  addModel(lod, m) {
    m.model.visible = false; m.held = !!this.hold; if (!m.held) this.root.add(m.model); this.models[lod] = m;
    if (this.env) for (const mat of m.materials) { mat.envMap = this.env; mat.envMapIntensity = this.envK * (mat.userData.envK ?? 1); }
    m.pilot.visible = this.aboard && !this.inside; if (m.empty) m.empty.visible = !this.aboard;
    if (!this.active) this.use(lod);
    return m;
  }
  has(lod) { return !!this.models[lod]; }
  release(lod) { const m = this.models[lod]; if (m && m.held) { m.held = false; this.root.add(m.model); } return !!m; }
  use(lod) {
    const m = this.models[lod]; if (!m || m.held) return false;
    if (this.active !== m) { for (const k in this.models) this.models[k].model.visible = this.models[k] === m; this.active = m; this.lod = lod; m.apply(this.ctl); }
    return true;
  }
  get tris() { return this.active ? this.active.tris : 0; }

  // reflections: the page's sky map, at its real strength (the city is drawn with it turned well down). A material
  // that sits where the whole sky cannot reach it (inside a cockpit) says so with userData.envK.
  setEnv(tex, intensity = 1) {
    if (tex === this.env && intensity === this.envK) return;
    this.env = tex; this.envK = intensity;
    for (const k in this.models) for (const m of this.models[k].materials) { m.envMap = tex; m.envMapIntensity = intensity * (m.userData.envK ?? 1); }
  }

  // roll, pitch, yaw commands -1..1 (right, nose up, nose right), throttle 0..1, parked 0..1 (elevators hang as built),
  // surfaces: where the flight's physics has the control surfaces (degrees, flight.js); without them they follow the stick.
  // wheel = metres rolled since the last call; sweep 0..1 = how far a wing that can turn has been turned; flap 0..1 = how far down the flaps are
  pose(dt, { roll = 0, pitch = 0, yaw = 0, throttle = 0, parked = 0, wheel = 0, look = 0, sweep = 0, flap = 0, flight, brake = flight?.plant?.brake || 0, surfaces = flight?.surfaces?.live ? flight.surfaces : null } = {}) {
    const c = this.ctl, k = dt > 0 ? 1 - Math.exp(-dt * 14) : 1, L = this.active?.limit || LIMIT, S = surfaces, share = (deg, most) => Math.max(-1, Math.min(1, deg / most));
    c.ail += (roll - c.ail) * k; c.elev += (pitch - c.elev) * k; c.rud += (yaw - c.rud) * k;
    const kS = S && dt > 0 ? 1 - Math.exp(-dt * 40) : k;                          // (these come smoothed already, by the speed the real ones can move at)
    c.ailS += ((S ? share(S.ailL, L.ail) : roll) - c.ailS) * kS; c.elevS += ((S ? share(-S.elevL, S.elevL > 0 && L.dn || L.elev) : pitch) - c.elevS) * kS; c.rudS += ((S ? share(S.rud, L.rud) : yaw) - c.rudS) * kS;
    c.thr += (throttle - c.thr) * k; c.parked += (parked - c.parked) * k; c.look += (look - c.look) * (dt > 0 ? 1 - Math.exp(-dt * 3) : 1);
    c.rolled += wheel; c.sweep = sweep; c.flap = flap;c.brake=brake;
    // what reaches the underside: the floor's light while it stands on its wheels, the whole country's in the air
    LIGHT.uStand.value = !flight || flight.onGround ? 1 : THREE.MathUtils.clamp(1 - ((flight.agl || 0) - 2.5) / 4, 0, 1);
    LIGHT.uUpK.value = flight ? 2.2 : 1.2; if (!flight) { LIGHT.uGndX.value.w = 0; LIGHT.uAmb.value.set(1, 1, 1, 0); }
    this.active?.apply(c);
  }

  // in flight, once a frame: how sun and sky are balanced, and the colour of the ground below (skin.js)
  light(renderer, atmo, flight) { outdoors(atmo, this.bare); if (FINE.on) groundCopy(renderer, atmo.uniforms, flight.pos, flight.agl || 0); }

  // a point given in Blender coordinates, in the body frame
  body(x, y, z, out = new THREE.Vector3()) { return out.set(x, y, z).applyMatrix4(this.toBody); }

  // seen from the pilot's seat the pilot is in the way
  cockpit(on) { this.inside = on; this.crew(); }
  // Nobody sits in an aircraft standing in its hangar: the pilot is aboard only while it is out in the world.
  board(on) { this.aboard = on; this.crew(); }
  crew() { const v = this.aboard && !this.inside; for (const k in this.models) { const m = this.models[k]; m.pilot.visible = v; if (m.empty) m.empty.visible = !this.aboard; } }
}

// Build a model's shaders before it is shown, without stopping the page. The places are where it is drawn, the one
// it is in now first: [{ env, camera, scene, target? }, ...] (the hangar and the sky are mirrored in a surface from pictures of
// different sizes, which makes them different shaders, so each place is asked for with its own picture in the
// material's hands for the moment of asking). `placesNow()` gives them afresh each time it is asked. Asked for all at once, sixty shaders stopped the page for a second
// and the frames stuttered while the graphics card built them; so they are asked for one a frame. It resolves when
// the first place's are ready; the other place's follow behind, slowly.
// Then its shapes, its pictures and each part's first drawing are done too, a little each frame (ready.js), and the place is
// noted in `m.places`; `there(scene)` is told. Only in such a place does a full model take over from the light one.
export async function prebuild(renderer, m, placesNow, there, rush = false) {
  const seen = new Set(), meshes = [], done = new Set();
  m.model.traverse((o) => { if (!o.isMesh || o.isShadowProxy || !o.layers.mask || Array.isArray(o.material)) return; const k = o.material.uuid + (o.receiveShadow ? 'r' : ''); if (!seen.has(k)) { seen.add(k); meshes.push(o); } });
  // Match the actual render target while requesting a shader. The hangar
  // camera resolves an HDR texture, whereas direct flight goes to the canvas.
  const request = (P, obj, asyncBuild) => {
    const previous = renderer.getRenderTarget(), target = P.target || null;
    try {
      if (target !== previous) renderer.setRenderTarget(target);
      return asyncBuild ? renderer.compileAsync(obj, P.camera, P.scene) : renderer.compile(obj, P.camera, P.scene);
    } finally {
      if (target !== previous) renderer.setRenderTarget(previous);
    }
  };
  const one = (o, P) => { const mat = o.material, keep = mat.envMap; try { mat.envMap = P.env; request(P, o, false); const p = renderer.properties.get(mat).currentProgram; building(p); return p; } catch (e) { console.warn('precompile', e); } finally { mat.envMap = keep; } };
  const next = () => new Promise((r) => { const t = setTimeout(r, 60); requestAnimationFrame(() => { clearTimeout(t); r(); }); }).then(calm);
  const pass = async (P, first) => {
    if (first) SHADERS.first++;
    try { for (const o of meshes) { do await next(); while (!room() || !first && SHADERS.first); one(o, P); } } finally { if (first) SHADERS.first--; }
  };
  const whole = (P) => { const keep = m.materials.map((x) => x.envMap); try { for (const x of m.materials) x.envMap = P.env; return request(P, m.model, true); } finally { m.materials.forEach((x, i) => { x.envMap = keep[i]; }); } };
  const wait = (P) => Promise.race([whole(P), new Promise((r) => setTimeout(r, 15000))]).catch((e) => console.warn('precompile', e));
  const settle = async (P) => { if (!m.places) return; await sendShapes(renderer, m, next); await firstDrawings(renderer, m, P, (o) => one(o, P), next); m.places.add(P.scene); there?.(P.scene); };
  if (m.held) m.places = new Set();
  if (FINE.on) await makeDetail(renderer);
  const left = () => placesNow().filter((P) => P && P.env && !done.has(P.scene));
  // where it stands now; and if it has been moved meanwhile (the flight began), where it stands then
  for (let k = 0; k < 3; k++) { const P = placesNow()[0]; if (!P || !P.env || done.has(P.scene)) break; done.add(P.scene); if (!rush) await pass(P, true); await wait(P); await settle(P); }          // (rush: no picture is being drawn that could stutter)
  for (const P of left()) { done.add(P.scene); pass(P, false).then(() => wait(P)).then(() => settle(P)).catch((e) => console.warn('precompile', e)); }
}

async function fetchLod(lod, base, onProgress) {
  // browsers keep the model for a day: the number on the end changes when the export does, so nobody flies an old one
  return Promise.all([grab(base + 'jet-' + lod + '.json?v=' + MODEL_V).then((b) => JSON.parse(new TextDecoder().decode(b))), fetchBin(base + 'jet-' + lod + '.bin.gz?v=' + MODEL_V, onProgress)]);
}
export async function loadJet(lod = 'hi', base = './assets/jet/', onProgress, quiet = false) {
  // (the pilot's hands are wanted but never waited for: after six seconds he is built with plain ones)
  const hands = Promise.race([loadHands(), new Promise((r) => setTimeout(() => r(null), 6000))]);
  const jet = new Jet(), [[man, buf], hd] = await Promise.all([fetchLod(lod, base, onProgress), hands]);
  jet.hold = !!quiet;          // (coming in behind another aircraft: not here until the page says so, see holdBack in ready.js)
  const handsGot = hd;
  jet.hands = handsGot;
  if (!quiet) { jet.add(lod, man, buf); return jet; }
  await inPieces({ work: (function* () { jet._early = yield* pilotSteps(jet.hands); })() }); await new Promise((r) => setTimeout(r, 12));
  jet.addModel(lod, await inPieces(new JetModel(man, buf, lod, jet, true)));
  return jet;
}
// bring in another level of detail later, without holding anything up
export async function addLod(jet, lod, base = './assets/jet/') {
  if (jet.has(lod)) return jet;
  const [man, buf] = await fetchLod(lod, base);
  jet.addModel(lod, await inPieces(new JetModel(man, buf, lod, jet, true)));
  return jet;
}
