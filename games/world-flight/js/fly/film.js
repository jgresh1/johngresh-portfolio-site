// World Flight. The three featured films share the opening light sequence,
// rollout, music and approach to the player's destination. Each has a
// different camera script, built around that aircraft's actual 3D parts.
// The orbital shots remain addressable for the world preview and tooling.
import * as THREE from 'three';
import { neneFlowSpeed } from './nene.js';
import { CITIES } from '../places.js';
import { dirOf } from '../globe.js';

export const D2R = Math.PI / 180;
const clamp = THREE.MathUtils.clamp;
export const seg = (t, a, b) => clamp((t - a) / (b - a), 0, 1), ease = (k) => k * k * (3 - 2 * k), mix = (a, b, k) => a + (b - a) * k;
export const pace = (k) => 0.3 * k + 0.7 * ease(k);              // already moving when the shot begins, still moving when it ends

const LEN = {
  first: 8.0, edge: 6.6, marble: 5.6, glint: 5.2,
  dark: 6.2, helmet: 3.4, pivot: 4.8, band: 3.0, probe: 2.8, name: 3.2, rudder: 2.8, vertigo: 4.6, doors: 9.0,
  fall: 5.2,
};
const EARTH = new Set(['first', 'edge', 'marble', 'glint', 'fall']);
export function timeline(seconds){
  const at = {seconds, order:Object.keys(seconds)};
  let t=0;
  for(const k of at.order){at[k]=t; t+=seconds[k]}
  at.end=t;
  at.lamps=[1,1.9,2.8,3.7].map(dt=>at.dark+dt);
  at.start=at.vertigo+.5;
  at.doorA=at.doors+.5;at.doorB=at.doors+5.7;at.roll=at.doors+3.7;
  return at;
}
export const T=timeline(LEN);
const EXPERIMENTAL=timeline({
  first:LEN.first,edge:LEN.edge,marble:LEN.marble,glint:LEN.glint,
  dark:LEN.dark,helmet:3.45,pivot:4.86,systems:3.6,mechanism:3.78,intake:3.64,split:4.04,
  instruments:3.5,flame:4.68,outlet:3.33,
  vertigo:LEN.vertigo,doors:LEN.doors,fall:LEN.fall
});
EXPERIMENTAL.ignition=EXPERIMENTAL.instruments+2.38;
EXPERIMENTAL.second=EXPERIMENTAL.ignition+3.65;
// The film can be scrubbed or sampled out of order. Integrate the same
// rpm ramp at 120 Hz once and interpolate accumulated (unwrapped) phase.
const introDrive = (t,m=T) => .34 * ease(seg(t,m.start,m.start+4.4)) + .2 * ease(seg(t,m.roll-.8,m.roll+1.8));
const neneStart = t => ease(seg(t,T.band+.42,T.name+.85));
const neneTimeline = (() => {
  const rate=120, n=Math.ceil((T.end-T.band)*rate)+1;
  const angle=new Float64Array(n), glint=new Float64Array(n), gas=new Float64Array(n);
  let lastRPM=0, lastG=0;
  for(let i=1;i<n;i++){
    const t=T.band+i/rate, fraction=neneStart(t), throttle=Math.max(introDrive(t),.23*fraction);
    const rpm=(2500+9800*throttle)*fraction,g=(3+36*rpm/12300)*clamp(rpm/1260,0,1);
    angle[i]=angle[i-1]+(lastRPM+rpm)*Math.PI/(60*rate);
    glint[i]=glint[i-1]+(lastG+g)*.5/rate;
    gas[i]=gas[i-1]+(neneFlowSpeed(lastRPM)+neneFlowSpeed(rpm))*.5/rate;
    lastRPM=rpm; lastG=g;
  }
  return t=>{
    const w=clamp((t-T.band)*rate,0,n-1),i=Math.min(n-2,Math.floor(w));
    const phase=a=>mix(a[i],a[i+1],w-i)%(2*Math.PI);
    return {rotor:phase(angle), glintAngle:phase(glint), jetTravel:mix(gas[i],gas[i+1],w-i)%4096};
  };
})();
const ROLL_A = 1.7, STOP = 0.074, DIP = 0.55;
// open ocean, far from land: [latitude, longitude]
const SEAS = [[0, -140], [-22, -112], [18, -162], [-14, -24], [24, -46], [-22, 80], [-32, 62], [8, 160], [-36, -150], [34, -160], [-8, -90], [-40, -20], [-38, 100], [12, 62], [-18, 176]];              // m/s2 out of the hangar; how far the lens closes for daylight; seconds to and from black

const curve3 = (pts) => new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p[0], p[1], p[2])), false, 'centripetal');
export const move = (pos, look, lens, lens1 = lens) => ({ pos: curve3(pos), look: curve3(look), lens, lens1 });
// hangar moves, in metres from the ground point under an aircraft's centre of gravity (x right, y up, z aft; the nose
// points at -z, towards the doors). `on` says which aircraft: 'a' the AD-1, 'k' the Katy, 'w' the hangar itself.
const SHOTS = {
  // from the dark of the floor by the doors, in and up towards the two of them, while the lamps come on
  dark: { on:'w', ...move([[-4.2,6.7,-26.5],[-3.2,5.8,-24.8],[-2.1,3.37,-22.4],[-1.27,1.71,-19.9]], [[0,1.0,.5],[0,1.35,-.2],[0,1.5,-1.7],[0,1.68,-3.65]], 53,38) },
  // the AD-1: nobody is aboard in the hangar, so the push in is over the cockpit's sill to the instrument panel and the
  // stick, through the long flat canopy, the lens tightening as the camera closes (it was a push in to the pilot's visor)
  helmet: { on: 'a', ...move([[-2.5, 2.0, -0.7], [-1.45, 1.62, -1.25], [-0.52, 1.30, -1.86]], [[0, 0.62, -2.5], [0, 0.54, -2.68], [0, 0.49, -2.76]], 31, 22) },
  // from under the roof: the whole wing turns on its pivot, right tip forward, and comes part of the way back
  pivot: { on: 'a', ...move([[-3.8, 7.0, -3.6], [-2.9, 7.9, -1.0], [-1.6, 8.6, 2.0]], [[0, 0.85, 0.1], [0, 0.85, 0.4], [0, 0.85, 0.7]], 41, 36) },
  // along the blue band and the gold lines to the engine pods
  band: { on: 'a', ...move([[-4.1, 1.5, 1.0], [-3.6, 1.38, 2.1], [-3.0, 1.26, 3.2]], [[-0.3, 0.62, 2.5], [-0.3, 0.6, 2.95], [-0.3, 0.6, 3.4]], 28, 21) },
  // the Katy: down from above the nose probe and round to the red cone and the name painted on it
  probe: { on: 'k', ...move([[-0.66, 1.84, -4.16], [-0.86, 1.62, -3.66], [-1.02, 1.42, -3.15]], [[0, 1.245, -3.34], [-0.03, 1.25, -2.92], [-0.09, 1.255, -2.56]], 17, 16) },
  // under the canopy: along the lettering and down to the pilot's name beneath it
  name: { on: 'k', ...move([[-1.52, 1.47, -2.30], [-1.50, 1.455, -2.04], [-1.47, 1.44, -1.78]], [[-0.30, 1.415, -1.82], [-0.30, 1.40, -1.62], [-0.30, 1.385, -1.44]], 17, 15.5) },
  // close on the foot of the rudder while it is swung one way and the other
  rudder: { on: 'k', ...move([[-1.62, 1.66, 3.42], [-1.42, 1.74, 3.20], [-1.22, 1.83, 2.98]], [[0, 1.68, 1.84], [0, 1.74, 1.88], [0, 1.80, 1.92]], 19, 18) },
  // from under the roof behind the picked one down to the floor, and on after it as it goes
  doors: { on: 'h', ...move([[3.4, 6.2, 16], [2.6, 4.4, 13], [1.4, 2.8, 10], [0.4, 1.9, 5.5], [0, 1.72, -1.0]], [[0, 1.6, -6], [0, 1.6, -6.4], [0, 1.58, -7], [0, 1.56, -8], [0, 1.55, -9]], 30, 33) },
};

// The Pulqui's shorter cut begins in the workshop. The outside, the structural
// reveal and the engine table share one set of parts and one continuous shaft.
const PULQUI_SHOTS = {
  helmet: { id: 'canopy', label: ['FMA  /  I.AE. 33', 'Pulqui II'], ...move(
    [[-3.66,2.36,-6.19],[-2.23,2.97,-4.36],[-1.28,3.1,-3.55],[-.871,2.955,-3.28]],
    [[0,2.18,-4.13],[0,2.58,-3.04],[0,2.685,-2.769],[0,2.756,-2.726]], 32, 27) },
  pivot: { id:'airframe', label:['AIRFRAME  /  CUTAWAY','Inlet, frames and jet pipe'], ...move(
    [[-16.5,5.68,-4.4],[-15.8,6.14,-1.5],[-13.1,5.65,.22],[-7.97,3.36,1.52]],
    [[0,1.64,.16],[0,1.64,.25],[0,1.56,.13],[0,1.68,-.2]], 31, 24) },
  band: { id:'compressor', display:'engine', label:['ROLLS-ROYCE  /  NENE II', 'Front accessory drive'], ...move(
    [[-2.42,2.54,-4.85],[-3.41,2.75,-4.12],[-4.16,2.88,-2.65]],
    [[0,1.68,-.29],[0,1.71,-.18],[0,1.73,-.11]], 28, 27) },
  probe: { id:'exhaust', display:'engine', label:['NENE II  /  AFT','Turbine outlet'], ...move(
    [[3.16,2.71,3.53],[1.91,2.47,4.13],[.18,2.03,4.24]],
    [[0,1.68,.15],[0,1.68,.33],[0,1.68,.71]], 30, 26) },
  name: { id:'hotsection', display:'section', label:['NENE II  /  SECTION','Nine combustion chambers'], ...move(
    [[-4.11,2.67,1.92],[-4.28,2.46,.56],[-4.15,2.06,-.69]],
    [[0,1.67,.06],[0,1.69,-.03],[0,1.69,-.10]], 31, 30) },
  rudder: { id:'shaft', display:'section', label:['NENE II  /  ROTATION','Compressor and turbine'], ...move(
    [[-2.03,1.94,-1.79],[-2.12,1.82,-1.12],[-2.45,1.61,.34]],
    [[0,1.68,-.51],[0,1.67,-.22],[0,1.67,.33]], 29, 37) },
};
// The portraits and fallback moves are in hangar coordinates. A failed
// optional workshop download can never send the viewer to the wrong plane.
const BLACKBIRD_LIGHTS={on:'h',id:'sr71-lamps',label:null,...move(
  [[-23.67,8.31,-36.25],[-19.82,6.6,-34.87],[-13.74,4.15,-32.47],[-8.67,2.32,-30.19]],
  [[-1.18,2.28,-4.6],[-.78,2.54,-5.41],[0,2.72,-6.73],[0,2.57,-8.31]],42,31)};
// (where a cutaway cannot be shown: along its left engine to the tail, away from the canopies, for nobody is aboard)
const BLACKBIRD_ENGINE={on:'h',id:'blackbird-engine',label:['LOCKHEED  /  61-7972','SR-71A Blackbird'],...move(
  [[-17.6,2.05,-9.4],[-18.2,3.1,-4.6],[-17.4,4.6,1.2],[-15.2,5.9,6.4]],
  [[-6.2,2.35,-1.4],[-6.0,2.5,-.2],[-5.2,2.9,1.2],[-4.4,3.3,2.6]],36,33)};
const PORTRAITS={
  sr71:{on:'h',id:'blackbird',label:['LOCKHEED  /  61-7972','SR-71A Blackbird'],...move(
    [[-7.48,3.38,-21.19],[-7.16,4.82,-18.82],[-6.36,5.53,-15.63],[-5.81,5.49,-12.68]],
    [[0,2.79,-13.4],[0,2.75,-13.6],[0,2.86,-13.67],[0,2.98,-13.31]],34,28)},
  ad1:{on:'a',id:'dryden',label:['NASA  /  DRYDEN','AD-1'],...move(
    [[-5.9,2.02,-10.7],[-6.8,3.16,-7.5],[-7.96,4.69,-4.32],[-8.62,5.6,.19]],
    [[0,.67,-1.21],[0,.72,-.96],[0,.82,-.56],[0,.78,.17]],34,32)},
  katy:{on:'k',id:'payen',label:['PAYEN  /  PA. 49','Katy'],...move(
    [[-3.67,2.21,-6.24],[-4.42,2.51,-4.26],[-4.99,3.68,-1.53],[-4.84,4.21,.38]],
    [[0,1.26,-.7],[0,1.26,-.58],[0,1.44,-.35],[0,1.42,-.16]],34,38)}
};
const FALLBACK_AD={pivot:'pivot',systems:'helmet',mechanism:'band',intake:'helmet',split:'pivot',instruments:'helmet',flame:'band',outlet:'pivot'};
const FALLBACK_KATY={pivot:'probe',systems:'name',mechanism:'rudder',intake:'name',split:'probe',instruments:'name',flame:'rudder',outlet:'probe'};
export class Film {
  // planes: { ad1: { jet, at: Vector3 (where its centre of gravity stands), gearH, nose, wide }, katy: {...} }
  // hero(): which one was picked ('ad1' | 'katy'); home(): { lat, lon, dist } the globe's view the film ends on
  constructor({ hangar, globe, planes, sound, hero = () => 'pulqui', home = () => ({ lat: 25, lon: 0, dist: 3.3 }) }) {
    Object.assign(this, { hangar, globe, planes, sound, hero, home });
    this.scripts = {};                                  // an aircraft with a film of its own (js/yb/film.js) puts it here: its marks, its sounds and its part in the hangar
    this.t = 0; this.playing = false; this.reel = null; this.fired = new Set(); this.rolled = 0;
    this.state = { stage: false, exposure: 1, bars: 1, done: false, look: { cloud: 1, night: 1, dim: 0, stars: 1, air: 1, glint: 1, flare: 1 } };
    this._p = new THREE.Vector3(); this._l = new THREE.Vector3(); this._u = new THREE.Vector3(); this._a = new THREE.Vector3(); this._b = new THREE.Vector3();
    this.S = new THREE.Vector3(); this.E = new THREE.Vector3(); this.N = new THREE.Vector3(); this.psi = 0;
  }

  get script(){return this.scripts[this.hero()]}
  get marks(){return this.script?.marks||(this.hero()==='pulqui'?T:EXPERIMENTAL)}
  get end(){return this.marks.end}
  start() { this.t = this.marks.dark; this.playing = true; this.fired.clear(); this.rolled = 0; this.frame(); }
  skip() { this.t = this.end; }

  // The orbit the Earth shots are flown on: a plane through the sun's direction, turned so that the night half of it
  // passes over as many lit cities as it can at this hour.
  frame() {
    const S = this.S.copy(this.globe.sun), Y = this._u.set(0, 1, 0);
    const T0 = new THREE.Vector3().crossVectors(Y, S).normalize(), N0 = new THREE.Vector3().crossVectors(S, T0).normalize();
    let best = -1, bp = 0, bs = 1;
    for (const side of [1, -1]) for (const psi of [-34, -16, 0, 16, 32, 48]) {
      const E = this._a.copy(T0).multiplyScalar(Math.cos(psi * D2R) * side).addScaledVector(N0, Math.sin(psi * D2R));
      // the ground under the first shot: 24 to 34 degrees past the terminator on the night side
      const G = this._b.copy(S).multiplyScalar(Math.cos(118 * D2R)).addScaledVector(E, Math.sin(118 * D2R));
      let score = 0;
      for (const c of CITIES) { const d = dirOf(c[1], c[2], this._l), a = Math.acos(clamp(d.dot(G), -1, 1)) / D2R, night = d.dot(S) < -0.05; if (night && a < 26) score += c[3] * (1 - a / 26); }
      if (score > best) { best = score; bp = psi; bs = side; }
    }
    this.psi = bp; this.side = bs;
    this.E.copy(T0).multiplyScalar(Math.cos(bp * D2R) * bs).addScaledVector(N0, Math.sin(bp * D2R)).normalize();      // on the terminator, in the orbit's plane
    this.N.crossVectors(this.S, this.E).normalize();                                                                  // along the terminator
    // the open sea with the sun highest over it just now, for the shot of its glint
    this.ocean = new THREE.Vector3(); let hi = -2;
    for (const [la, lo] of SEAS) { const d = dirOf(la, lo, this._l), k = d.dot(S); if (k > hi) { hi = k; this.ocean.copy(d); } }
  }

  update(dt) {
    if (!this.playing) return this.state;
    const T=this.marks;
    const t0 = this.t; this.t = Math.min(this.t + dt, this.end);
    const cross = (at, fn) => { if (t0 <= at && this.t > at && !this.fired.has(at)) { this.fired.add(at); fn(); } };
    T.lamps.forEach((at) => cross(at, () => this.sound.hit('clunk')));
    if(this.script)this.script.cues(this,cross);
    else if(this.hero()==='pulqui'){
      cross(T.start, () => this.sound.hit('click'));
      cross(T.band+.42,()=>this.sound.hit('starter'));
    }else{
      cross(T.mechanism+.44,()=>this.sound.hit('click'));
      cross(T.split+.68,()=>this.sound.hit('lock'));
      cross(T.instruments+.24,()=>this.sound.hit('click'));
      cross(T.ignition,()=>this.sound.hit('starter'));
      if(this.hero()==='ad1'||this.hero()==='sr71')cross(T.second,()=>this.sound.hit('starter'));
    }
    cross(T.doorA, () => this.sound.door(T.doorB - T.doorA));
    const s = this.at(this.t, dt);
    // the music bed: in with first light, opening over the whole Earth, close in the hangar, wide again for the fall
    const t = this.t, level = ease(seg(t, 0.3, 4.5)) * (1 - 0.5 * ease(seg(t, this.end - 2.5, this.end)));
    const open = t < T.dark ? 0.25 + 0.6 * ease(seg(t, T.edge, T.glint)) : t < T.fall ? 0.16 + 0.5 * ease(seg(t, T.doorA, T.fall)) : 0.9;
    this.sound.music?.(level, open);
    if (this.t >= this.end) { this.playing = false; s.done = true; }
    return s;
  }

  shotAt(t) { const T=this.marks;let name=T.order[0];for(const k of T.order)if(t>=T[k])name=k;return name; }
  // Ask now for the ground an Earth shot will need at time t (nothing is drawn): the shot then opens on a sharp
  // picture. The camera is left where that shot has it; the caller poses it again for the frame it is about to draw.
  ahead(t, h) {
    const T=this.marks;
    if (t >= this.end) return false;
    const name = this.shotAt(t); if (!EARTH.has(name)) return false;
    if (!this.S.lengthSq()) this.frame();
    const st = this._ahead || (this._ahead = { look: {} });
    this.earth(name, seg(t, T[name], T[name] + LEN[name]), st); this.globe.refine(h, st.look);
    return true;
  }

  at(t, dt = 0) {
    const T=this.marks;
    const st=this.state,name=this.shotAt(t),k=seg(t,T[name],T[name]+T.seconds[name]);
    st.studio=false;
    st.caption = null; st.alpha = 0; st.done = false; st.bars = 1 - ease(seg(t, this.end - 1.6, this.end - 0.3)); st.shot = name;
    // to black and back between the acts
    const dip = t < T.dark ? Math.min(ease(seg(t, 0, 1.6)), 1 - ease(seg(t, T.dark - DIP, T.dark - 0.04))) : ease(seg(t, T.fall + 0.05, T.fall + 0.9));
    if (EARTH.has(name)) { st.stage = false; this.earth(name, k, st); st.exposure = dip; this.sound.update({ spool: 0, where: 'hangar', dist: 400, gain: 0 }); return st; }
    st.stage = true; this.stage(name, k, t, dt, st);
    st.exposure *= ease(seg(t, T.dark, T.dark + 0.7));
    return st;
  }

  /* ---------------------------------------------------------------- the Earth */
  earth(name, k, st) {
    const G = this.globe, S = this.S, E = this.E, N = this.N, P = this._p, L = this._l, U = this._u, A = this._a, B = this._b, e = pace(k), look = st.look;
    look.cloud = 1; look.night = 1; look.dim = 0; look.air = 1; look.glint = 1; look.flare = 1; look.stars = 0.5;
    if (name === 'first') {
      // 520 km up on the night side, flying towards the day: the sun starts 7 degrees under the limb and ends 9 over it
      const h = 0.082, dipA = Math.acos(1 / (1 + h)), th = Math.PI / 2 + dipA + mix(7.0, -9.0, e) * D2R;
      P.copy(S).multiplyScalar(Math.cos(th)).addScaledVector(E, Math.sin(th)); U.copy(P);
      A.copy(S).multiplyScalar(Math.sin(th)).addScaledVector(E, -Math.cos(th));                 // the way it is going
      B.copy(A).multiplyScalar(Math.cos(dipA * 0.66)).addScaledVector(U, -Math.sin(dipA * 0.66)); // the lens a little below level: the limb in the upper third
      B.applyAxisAngle(U, mix(0.16, 0.09, e));                                                    // the sun rises off to one side of the frame
      P.multiplyScalar(1 + h); L.copy(P).add(B);
      G.pose(P, L, U, mix(37, 28.5, e));
      look.stars = mix(1, 0.2, ease(seg(k, 0.35, 0.8)));
    } else if (name === 'edge') {
      // high over the terminator, travelling along it and a little into the night, the lens closing on the far limb
      const a = mix(-13, 15, e) * D2R, h = 0.52;
      P.copy(E).multiplyScalar(Math.cos(a)).addScaledVector(N, Math.sin(a)).addScaledVector(S, -0.17).normalize(); U.copy(P);
      L.copy(E).multiplyScalar(Math.cos(a + 0.72)).addScaledVector(N, Math.sin(a + 0.72)).addScaledVector(S, 0.05).normalize();
      P.multiplyScalar(1 + h);
      G.pose(P, L, U, mix(31, 21, e));
      look.stars = 0.35;
    } else if (name === 'marble') {
      // the whole of it, from the day side and a little round, drifting; the Earth sits off centre with space beside it
      const a = mix(-0.10, 0.10, e);
      P.copy(S).multiplyScalar(0.80).addScaledVector(E, 0.50).addScaledVector(N, 0.30).normalize().applyAxisAngle(N, a).multiplyScalar(mix(7.8, 6.5, e));
      U.copy(N); A.crossVectors(U, P).normalize();
      L.copy(A).multiplyScalar(-0.62);
      G.pose(P, L, U, mix(27.5, 24.5, e));
      look.stars = 0.3;
    } else if (name === 'glint') {
      // a very long lens on the place where the sea throws the sun back at the camera
      const a = mix(-0.05, 0.07, e);
      const O = this.ocean;                                         // a patch of open sea in daylight (frame())
      P.copy(O).multiplyScalar(2 * O.dot(S)).sub(S).normalize().applyAxisAngle(N, a);          // the sun mirrored in it: where the lens has to be
      L.copy(S).add(P).normalize();                                 // where the surface faces half way between the sun and the lens
      P.multiplyScalar(2.15); U.copy(N);
      G.pose(P, L, U, mix(13.5, 7.6, e));
      look.stars = 0; look.flare = 0.4;
    } else {
      // the fall: from far out down to the view a place is picked from, the night side filling with moonlight
      const H = this.home(), q = 1 - Math.pow(1 - k, 2.4);
      dirOf(H.lat + mix(24, 0, q), H.lon + mix(-46, 0, q), P).multiplyScalar(mix(7.4, H.dist, q)); U.set(0, 1, 0); L.set(0, 0, 0);
      G.pose(P, L, U, 30);
      G.jumpTo(H.lat, H.lon, H.dist);
      const m = ease(seg(k, 0.25, 1)); look.dim = mix(0, H.dim ?? 0.5, m); look.cloud = mix(1, H.cloud ?? 0.6, m); look.stars = mix(0.3, 0.7, m); look.flare = mix(1, 0.55, m);
    }
  }

  /* ---------------------------------------------------------------- the hangar */
  stage(name, k, t, dt, st) {
    const T=this.marks;
    const H = this.hangar, cam = H.camera, PL = this.planes, heroName = this.hero(), hero = PL[heroName];
    const pulqui = hero === PL.pulqui, ad=hero===PL.ad1, sr=hero===PL.sr71;
    const close = !pulqui && t>=T.pivot && t<T.vertigo;
    // The studio owns an independent aircraft and clock. No cut or
    // inspection pose is ever applied to the flyable aircraft.
    if(close&&this.reel?.ready&&this.reel.shows(name)){
      const take=this.reel.pose(name,k,t);
      if(take){
        st.studio=true;st.shot=heroName+'-'+name;st.caption=take.label;
        st.alpha=String(ease(seg(k,.025,.145))*(1-ease(seg(k,.825,.98))));
        st.exposure=take.exposure;
        this.sound.update(take.mic);
        return;
      }
    }
    const track = pulqui ? PULQUI_SHOTS[name] : sr&&name==='dark'?BLACKBIRD_LIGHTS:name==='helmet'?PORTRAITS[heroName]:sr&&close?BLACKBIRD_ENGINE:null;
    const isolated = !!track?.display, cut = pulqui && name === 'pivot';
    H.showEngine(isolated);
    if (track) {
      st.shot = track.id; st.caption = track.label;
      st.alpha = String(ease(seg(k,.038,.21)) * (1 - ease(seg(k,.78,.977))));
    }
    let n = 0; for (const at of T.lamps) n += ease(seg(t, at, at + 0.5));
    // The film opens before sunrise, so that the lamps are what lights the hall. By the time the doors move it is
    // day outside, and with the lens closed for it the panes are as bright as the sky beyond the doors.
    const dawn = ease(seg(t, T.lamps.at(-1) + 0.6, T.doorA)), noon = ease(seg(t, T.doorA + 0.3, T.doorB - 0.4));
    H.setBeam(0); H.setDay(mix(mix(0.07, 1, dawn), 3, noon));
    H.setLamps(n); H.setDoor(seg(t, T.doorA, T.doorB));
    // Leave the other aircraft in place, even if the pilot changed aircraft during the last flight.
    const d = t > T.roll ? .5 * ROLL_A * (t - T.roll)**2 : 0;
    if (name !== this.shown) { this.shown = name; this.late?.cut(); }
    for (const P of Object.values(PL)) {
      const own = P === hero, z = P.at.z - (own ? d : 0);
      P.jet.root.position.set(P.at.x, P.gearH, z); if (P.tilt) P.jet.root.quaternion.copy(P.tilt); else P.jet.root.quaternion.identity();
      P.jet.root.visible = (own || !isolated) && !P.alone === !hero.alone && !this.late?.out.has(P);        // (late.js: one that arrives in the middle of a shot waits for the next)
      P.jet.cockpit(false); P.jet.board(own && (t >= T.vertigo || ((pulqui||sr) && name === 'helmet')));
      if (!own) { P.jet.uHeat.value = 0; P.jet.uLamp.value = 0; }
    }
    // the lens stops down as the doors let the day in; over the last moments the picture dips to black
    st.exposure = H.exposure * mix(1.5, 1, dawn) * Math.pow(STOP, noon) * (1 - ease(seg(t, T.fall - 0.8, T.fall - 0.05)));
    if (this.script) { this.script.stage(this, { name, k, t, dt, st, d, dawn, noon }); return; }
    // engine: lit in the dolly zoom, idling by the long take, a little more to roll
    const spool = pulqui?introDrive(t,T):Math.max(introDrive(t,T),.33*ease(seg(t,T.ignition,T.flame+.1)));
    hero.jet.uHeat.value = 0.4 * Math.pow(spool / 0.54, 1.5); hero.jet.uLamp.value = 0.9 * seg(t, T.start - 0.4, T.start);
    const spinning = pulqui?neneStart(t):0;
    const spoolNene = pulqui ? Math.max(spool, .23 * spinning) : spool;
    if (pulqui && t >= T.band) hero.jet.uHeat.value = .03 + .59 * spoolNene;
    // Hold position on unselected aircraft. The picked aircraft runs
    // its control check in the portrait before the studio takes over.
    const check= name==='helmet'?Math.sin(Math.PI*k)**2:0;
    const sweep=ad?check*.088:0;
    const poseOf = (P, isHero) => {
      const ad = P === PL.ad1;
      if (P === PL.sr71) {
        const bird=isHero&&t>=T.vertigo?P.jet.rollout(t-T.vertigo,d):null;
        P.jet.pose(dt,{bird,parked:bird?0:1});
        return;
      }
      if (P === PL.pulqui) {
        const section = cut ? 'cutaway' : track?.display || 'whole';
        const phase = neneTimeline(t);
        P.jet.pose(dt, { parked: t < T.vertigo || !isHero ? 1 : 0, close: !!track, exhibit: section,
          reveal: cut ? ease(seg(k,.045,.63)) : 1, power: isHero ? spinning : 0, spool: isHero ? spoolNene : 0,
          look: isHero && name==='helmet' ? -.55*ease(seg(k,.24,.91)) : 0,
          throttle: isHero ? spoolNene : 0, wheel: isHero ? d-this.rolled : 0, shotTime:t,
          jetTravel:isHero ? phase.jetTravel : 0, rotor:isHero ? phase.rotor : 0, glintAngle:isHero ? phase.glintAngle : 0, gear:1 });
        return;
      }
      P.jet.pose(dt, {yaw: !ad && isHero ? -.31*check : 0, brake:!ad&&isHero?check:0,
        sweep:ad&&isHero?sweep:0,throttle:isHero?spool/.72:0,
        parked:isHero?1-seg(t,T.start+.4,T.start+1.4):1,wheel:isHero?d-this.rolled:0,look:0});
    };
    for (const P of Object.values(PL)) if (!P.alone) poseOf(P, P === hero); this.rolled = d;
    const e = pace(k), L = this._l;
    let fov, wideShot = false;
    if (name === 'vertigo') {
      // The dolly zoom: the camera backs away down the hangar while the lens tightens to keep the aircraft the same
      // size, so it holds still and the far wall, the lamps and the other aircraft swell up behind it.
      const d0 = hero.wide * (sr?1.01:.82), d1 = hero.wide * (sr?1.62:1.9), dist = mix(d0, d1, ease(k)), side = hero.at.x < 0 ? 1 : -1;
      cam.position.set(hero.at.x + side * mix(1.5, 0.5, e), mix(1.5, 1.08, e), hero.at.z + hero.nose * 0.42 - dist);
      L.set(hero.at.x, hero.gearH + 0.32, hero.at.z + hero.nose * 0.42);
      fov = (2 * Math.atan((hero.wide * 0.74) / (dist * Math.max(cam.aspect, 0.6)))) / D2R; wideShot = true;
    } else {
      const S = track || (close?SHOTS[(ad?FALLBACK_AD:FALLBACK_KATY)[name]]:SHOTS[name]), P = track ? hero : S.on === 'a' ? PL.ad1 : S.on === 'k' ? PL.katy : S.on === 'h' ? hero : null;
      S.pos.getPointAt(e, cam.position); S.look.getPointAt(e, L);
      if (isolated) {
        for (const v of [cam.position,L]){
          v.x*=.809; v.z*=.809; v.y=hero.gearH+(v.y-hero.gearH)*.809;
        }
      }
      if (P) {
        // an aircraft's shots are in its own metres; the Katy's were drawn with her standing at the hangar's middle
        const k0 = S.on === 'h' ? Math.min(hero.wide / 5.4, 1.2) : 1;
        if (S.on === 'h'&&!sr) { cam.position.x *= k0; cam.position.z *= k0; cam.position.y = 1.2 + (cam.position.y - 1.2) * k0; }
        cam.position.x += P.at.x; cam.position.z += P.at.z; L.x += P.at.x; L.z += P.at.z;
        if (sr && name==='doors') {
          cam.position.set(hero.at.x+mix(-7.11,1.27,e),mix(8.32,3.79,e),hero.at.z+mix(24.91,22.35,e)-.742*d);
          L.set(hero.at.x,hero.gearH+.45,hero.at.z-d+1.39);
        } else if (S.on === 'h' && pulqui) {
          const chase = ease(seg(e,.38,1));
          cam.position.set(hero.at.x+mix(4.27,-2.6,e),mix(7.4,3.18,e),hero.at.z + mix(18.1,13.79,e) - d*(.38+.33*chase));
          L.set(hero.at.x,hero.gearH+.52,hero.at.z-d-1.22);
        } else if (S.on === 'h'&&!sr) { L.y = hero.gearH + 0.4; L.z -= 0.85 * d; }                          // the look goes with it as it rolls away
      }
      fov = sr&&name==='doors'?mix(42.4,37.9,e):mix(S.lens, S.lens1, e);
    }
    cam.up.set(0, 1, 0); cam.lookAt(L); cam.userData.focus=cam.position.distanceTo(L);
    // Maintain a finite field of view on phones and keep both ends of the engine in frame.
    cam.fov = wideShot ? fov : 2*Math.atan(Math.tan(.5*D2R*fov)*Math.max(1,(track ? 1.68 : 1.5)/Math.max(cam.aspect,.32)))/D2R;
    cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    if (isolated) st.exposure = 1.34;
    if (!pulqui&&name==='vertigo'){
      st.shot=heroName+'-roll';
      st.caption=sr?['SR-71A  /  DEPARTURE','Twin J58 engines']:ad?['NASA  /  AD-1','Twin TRS 18 turbojets']:['PAYEN  /  PA. 49','Katy'];
      st.alpha=String(ease(seg(k,.05,.21))*(1-ease(seg(k,.76,.965))));
    }
    this.sound.update({ spool: spoolNene, rpm:sr&&t>=T.vertigo?hero.jet.roll.engines[0].rpm:0, where: 'hangar', dist: cam.position.distanceTo(hero.jet.root.position), aft:(cam.position.z-hero.jet.root.position.z)/Math.max(.1,cam.position.distanceTo(hero.jet.root.position)) });
  }
}
