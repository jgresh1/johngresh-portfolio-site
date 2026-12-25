// fx.js — what the air shows round a jet: the gas and the heat behind its engines, vapour over its wings, smoke from
// its tyres.
//
//   plume    With the engine well up, the gas leaving each pipe is hot enough to be seen: pale at the mouth, orange,
//            then a deep red where it has mixed with the air, drawn out into filaments by the rush. It is a volume
//            behind the pipe, worked out along each line of sight, so it holds from any side and from close to.
//            Bright in the dark, faint by day. The pipe's own metal glows too (heatOf).
//   heat     Hot gas is followed as it slows, spreads, cools and (when the aircraft is slow) rises: a few dozen
//            parcels a pipe. Each bends what is seen through it, as hot air does: the picture behind is copied and
//            drawn again through the parcels, displaced by a turbulence that is fixed in the air and drawn out along
//            the flow. Stronger with thrust.
//   vapour   Pulled hard, a wing's suction drops the air over it below its dew point: a bank of cloud stands on the
//            top of the wing, and a thread trails from each tip. How readily depends on how damp the air is.
//   collar   Fast and in damp air, a cone of cloud stands round the aircraft behind its thickest part: thin where it
//            starts on the body, thickening outward and aft, and ending at once in a rim. (On a real aircraft that
//            takes nearly the speed of sound, which neither of these reaches: here it comes in near each one's own
//            top speed, because it was asked for.)
//   smoke    The wheels are standing still when they meet the runway: for the instant it takes them to spin up they
//            skid, and the rubber burns off as blue-white smoke, left behind in the wind. Hard braking makes a little.
//            Off the runway there is no smoke: a little dust.
// The plume, the bank and the cone are meshes on the aircraft (the bank is laid over the wing's own top surface, read
// from the model, so it fits either aircraft and turns with the AD-1's wing). Parcels, smoke and threads are in the
// world. Everything in the world is drawn after the aircraft, in its pass: `draw(renderer, camera)`.
import * as THREE from 'three';
import { createNeneWash } from './nene.js';
import { inPieces } from './ready.js';

const clamp = THREE.MathUtils.clamp;
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
// how red the pipe's metal shows for a given engine speed (0..1): none below 55%, all of it flat out
export const heatOf = (spool) => 0.012 + 0.50 * Math.pow(sstep(0.55, 1.0, spool), 1.5);

const NOISE = /* glsl */`
float fh(vec3 p){ p = fract(p * 0.3183099 + vec3(0.1, 0.2, 0.3)); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float fn(vec3 x){ vec3 i = floor(x), u = fract(x); u = u * u * (3.0 - 2.0 * u);
  return mix(mix(mix(fh(i), fh(i + vec3(1,0,0)), u.x), mix(fh(i + vec3(0,1,0)), fh(i + vec3(1,1,0)), u.x), u.y),
             mix(mix(fh(i + vec3(0,0,1)), fh(i + vec3(1,0,1)), u.x), mix(fh(i + vec3(0,1,1)), fh(i + vec3(1,1,1)), u.x), u.y), u.z); }
float ff(vec3 p){ return 0.5 * fn(p) + 0.3 * fn(p * 2.1 + 7.0) + 0.2 * fn(p * 4.3 + 3.0); }
// four octaves, each turned from the last so that the grid they are made on does not show
const mat3 FR = mat3( 0.00, 0.80, 0.60, -0.80, 0.36, -0.48, -0.60, -0.48, 0.64 );
float dith(vec2 c, float t){ return fract( 52.9829189 * fract( dot( c + 5.588238 * floor( t * 60.0 ), vec2( 0.06711056, 0.00583715 ) ) ) ); }
float fb(vec3 p){ float s = 0.0, a = 0.5; for ( int i = 0; i < 4; i ++ ) { s += a * fn( p ); p = FR * p * 2.03 + 11.0; a *= 0.5; } return s * 1.0667; }`;
const OUT = /* glsl */`
  #include <tonemapping_fragment>
  #include <colorspace_fragment>`;
// where each aircraft's collar stands (model axes: x aft, z up): centre line height, where it starts, its length, its radii
const COLLAR = { sr71: { z: .13, x0: 14.84, len: 9.72, r0: 1.78, r1: 8.31 }, pulqui: { z: .04, x0: -.68, len: 4.1, r0: .79, r1: 4.48 }, jet: { z: 1.20, x0: 2.25, len: 2.0, r0: 0.75, r1: 2.7 }, ad1: { z: 0.56, x0: 4.7, len: 2.2, r0: 0.6, r1: 2.6 } };
// the plume, in pipe radii: how far aft it is followed, and the cone it is kept in (its radius at the mouth, and how fast that widens)
const PLUME = { len: 24, a: 1.22, b: 0.10 };

// squares that face the camera, one per parcel or puff
class Sprites {
  constructor(max, material) {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.max = max; this.pos = new Float32Array(max * 3); this.par = new Float32Array(max * 4);
    this.aPos = new THREE.InstancedBufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage); this.aPar = new THREE.InstancedBufferAttribute(this.par, 4).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iPos', this.aPos); g.setAttribute('iPar', this.aPar); g.instanceCount = 0;
    this.mesh = new THREE.Mesh(g, material); this.mesh.frustumCulled = false; this.n = 0;
  }
  begin() { this.n = 0; }
  put(p, size, a, seed, w) { if (this.n >= this.max) return; const i = this.n++; this.pos[i * 3] = p.x; this.pos[i * 3 + 1] = p.y; this.pos[i * 3 + 2] = p.z; this.par[i * 4] = size; this.par[i * 4 + 1] = a; this.par[i * 4 + 2] = seed; this.par[i * 4 + 3] = w; }
  end() { this.mesh.geometry.instanceCount = this.n; this.mesh.visible = this.n > 0; this.aPos.needsUpdate = true; this.aPar.needsUpdate = true; }
}
// (vWp: where in the world each point of the square is)
const SPRITE_V = /* glsl */`
  attribute vec3 iPos; attribute vec4 iPar; varying vec2 vUv; varying vec4 vPar; varying float vPx; varying vec3 vWp; uniform float uPxScale;
  void main(){ vUv = position.xy; vPar = iPar; vec4 mv = viewMatrix * vec4( iPos, 1.0 );
    float c = cos( iPar.z * 6.2832 ), s = sin( iPar.z * 6.2832 );
    vec2 o = mat2( c, - s, s, c ) * position.xy * iPar.x; mv.xy += o;
    vWp = iPos + vec3( viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0] ) * o.x + vec3( viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1] ) * o.y;
    vPx = iPar.x * uPxScale / max( - mv.z, 0.05 );
    gl_Position = projectionMatrix * mv; }`;

// a thread of vapour left behind a wing tip: a strip that always faces the camera. It is thin and bright where it
// leaves the tip, widens and thins as it ages, and breaks up; its pattern stays where it was left in the air.
class Thread {
  constructor(material, max = 96) {
    this.max = max; this.nodes = []; this.pos = new Float32Array(max * 6); this.par = new Float32Array(max * 8); this.run = Math.random() * 100;
    const g = new THREE.BufferGeometry(), idx = [];
    for (let i = 0; i < max - 1; i++) idx.push(2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 1, 2 * i + 3, 2 * i + 2);
    this.aPos = new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage); this.aPar = new THREE.BufferAttribute(this.par, 4).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.aPos); g.setAttribute('aPar', this.aPar); g.setIndex(idx); g.setDrawRange(0, 0);
    this.mesh = new THREE.Mesh(g, material); this.mesh.frustumCulled = false; this.mesh.visible = false;
    this._t = new THREE.Vector3(); this._s = new THREE.Vector3(); this._c = new THREE.Vector3(); this.tip = new THREE.Vector3(); this.had = false;
  }
  // tip: where the wing tip is now; amt: how much vapour it is making now
  update(dt, tip, amt, wind, cam, life = 0.42) {
    const N = this.nodes;
    if (this.had) this.run += this.tip.distanceTo(tip); this.tip.copy(tip); this.had = true;         // how far the tip has come: the thread's own measure along itself
    for (const n of N) { n.age += dt; n.p.addScaledVector(wind, dt); }
    while (N.length && N[N.length - 1].age > life) N.pop();
    if (!N.length || N[0].p.distanceToSquared(tip) > 0.8 * 0.8) { if (amt > 0.01 || N.length) N.unshift({ p: tip.clone(), a: amt * (0.7 + 0.3 * Math.random()), age: 0, s: this.run }); if (N.length > this.max - 1) N.pop(); }
    if (N.length < 2 && amt < 0.01) { this.mesh.visible = false; return; }
    let k = 0;
    const put = (p, a, age, s, prev, next) => {
      const f = Math.min(age / life, 1);
      this._t.copy(next).sub(prev); this._c.copy(cam).sub(p); this._s.crossVectors(this._t, this._c).normalize().multiplyScalar(0.024 + 0.19 * Math.pow(age, 0.8));
      for (const sgn of [-1, 1]) { this.pos[k * 3] = p.x + this._s.x * sgn; this.pos[k * 3 + 1] = p.y + this._s.y * sgn; this.pos[k * 3 + 2] = p.z + this._s.z * sgn;
        this.par[k * 4] = sgn; this.par[k * 4 + 1] = a * Math.pow(1 - f, 1.25); this.par[k * 4 + 2] = s; this.par[k * 4 + 3] = f; k++; }
    };
    const first = N[0] ? N[0].p : tip;
    put(tip, amt, 0, this.run, first, tip);                       // the thread starts on the tip itself
    for (let i = 0; i < N.length; i++) put(N[i].p, N[i].a, N[i].age, N[i].s, N[Math.min(i + 1, N.length - 1)].p, i ? N[i - 1].p : tip);
    this.aPos.needsUpdate = true; this.aPar.needsUpdate = true; this.mesh.geometry.setDrawRange(0, Math.max(0, (k / 2 - 1) * 6)); this.mesh.visible = k >= 4;
  }
  clear() { this.nodes.length = 0; this.mesh.visible = false; this.had = false; }
  shift(M) { for (const n of this.nodes) n.p.applyMatrix4(M); this.tip.applyMatrix4(M); }
}

// the speed (m/s) at which an aircraft's thrust and drag meet in level flight near the ground: what `fast` is measured against
export function topSpeed(S) {
  if (S.blackbird) return 953;
  let v = 60;
  for (; v < 400; v += 1) {
    const sw = S.sweepV ? sstep(S.sweepV[0], S.sweepV[1], v) : 0, q = 0.5 * 1.225 * v * v, CL = S.mass * 9.81 / (q * S.S);
    // (with the extra thrust that easy flying has: the speed the player can really reach)
    if (q * S.S * (S.CD0 + (S.sweepCD || 0) * sw + (S.k + (S.sweepK || 0) * sw) * CL * CL) >= S.thrust * (S.boost || 1) * Math.max(0.55, 1 - S.lapse * v)) break;
  }
  return v;
}

export class Effects {
  // haze: whether the picture behind the engines is bent (a copy of the frame each frame: not for the weakest devices);
  // where it is not, the plume, the bank and the cone are also worked out more coarsely
  constructor({ renderer, haze = true }) {
    this.renderer = renderer; this.hazeOn = haze; this.fine = haze;
    this.neneWash = null; this.nenePose = new THREE.Matrix4(); this.neneBasis = new THREE.Matrix4().makeRotationX(Math.PI/2);
    this.scene = new THREE.Scene(); this.hazeScene = new THREE.Scene();
    this.light = new THREE.Vector3(1, 1, 1); this.sunV = new THREE.Vector3(0, 1, 0);
    this.U = { uLight: { value: this.light }, uSunV: { value: this.sunV }, uTime: { value: 0 }, uPxScale: { value: 1000 } };
    this.force = {};                                  // tests: { g, fast, humid, spool } set here stand in for the real thing
    this.t = 0; this.amt = { wing: 0, tip: 0, collar: 0 }; this.humid = 0.5; this.fits = [];
    // smoke
    this.smoke = []; this.smokeS = new Sprites(320, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: this.U, vertexShader: SPRITE_V, fragmentShader: NOISE + /* glsl */`
      uniform vec3 uLight; uniform vec3 uSunV; varying vec2 vUv; varying vec4 vPar;
      void main(){ float r = length( vUv ); if ( r > 1.0 ) discard;
        vec3 q = vec3( vUv * 1.5, vPar.z * 37.0 + vPar.w * 0.8 );
        float n = ff( q + 0.6 * ff( q * 2.3 + 5.0 ) );
        float d = smoothstep( 0.0, 0.5, n * 1.3 - r * r * ( 0.7 + 0.6 * vPar.w ) ) * ( 1.0 - smoothstep( 0.45, 1.0, r ) );
        float lit = 0.74 + 0.36 * clamp( dot( normalize( uSunV.xy + 1e-4 ), vUv ) * 0.7 + 0.5 * ( n - 0.5 ), -1.0, 1.0 );
        gl_FragColor = vec4( mix( vec3( 0.66, 0.70, 0.78 ), vec3( 0.50, 0.40, 0.29 ), step( 1.5, vPar.z ) ) * uLight * lit, d * vPar.y );      // burnt rubber, or (off the runway) dust` + OUT + '}' }));
    this.smokeS.mesh.renderOrder = 3; this.scene.add(this.smokeS.mesh);
    // threads from the wing tips: a bright core in a faint sheath, torn as they age
    const thread = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: this.U, vertexShader: /* glsl */`
      attribute vec4 aPar; varying vec4 vPar; void main(){ vPar = aPar; gl_Position = projectionMatrix * viewMatrix * vec4( position, 1.0 ); }`, fragmentShader: NOISE + /* glsl */`
      uniform vec3 uLight; varying vec4 vPar;
      void main(){ float x = vPar.x, f = vPar.w;
        float core = exp( - x * x * mix( 9.0, 3.2, f ) ), sheath = pow( max( 1.0 - x * x, 0.0 ), 2.0 );
        float n = 0.6 * fn( vec3( vPar.z * 0.55, x * 1.3 + 3.0, 1.7 ) ) + 0.4 * fn( vec3( vPar.z * 1.9, x * 2.6, 7.3 ) );
        float torn = mix( 1.0, smoothstep( 0.26, 0.66, n ), smoothstep( 0.04, 0.55, f ) );
        float a = vPar.y * ( 0.36 * core + 0.09 * sheath ) * torn; if ( a < 0.003 ) discard;
        gl_FragColor = vec4( vec3( 0.95, 0.97, 1.0 ) * uLight * 0.78 * ( 0.86 + 0.14 * core ), min( a, 0.85 ) );` + OUT + '}' });
    this.threads = [new Thread(thread), new Thread(thread)];
    for (const t of this.threads) { t.mesh.renderOrder = 2; this.scene.add(t.mesh); }
    // the heat behind the pipes
    this.hot = []; this.copy = null; this.rect = new THREE.Vector4(0, 0, 1, 1); this._v2 = new THREE.Vector2(); this.flow = new THREE.Vector3(1, 0, 0);
    this.hotU = { ...this.U, tCopy: { value: null }, uRect: { value: this.rect }, uFlowDir: { value: this.flow }, uAmp: { value: 8 } };
    this.hotS = new Sprites(200, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, toneMapped: false, uniforms: this.hotU, vertexShader: SPRITE_V, fragmentShader: NOISE + /* glsl */`
      uniform sampler2D tCopy; uniform vec4 uRect; uniform float uTime, uAmp; uniform vec3 uFlowDir; varying vec2 vUv; varying vec4 vPar; varying float vPx; varying vec3 vWp;
      void main(){ float r2 = dot( vUv, vUv ); if ( r2 > 1.0 ) discard;
        float s = vPar.y * ( 1.0 - r2 ) * ( 1.0 - r2 ); if ( s < 0.006 ) discard;
        // The air's own turbulence: one field for every parcel, fixed in the world and drawn out along the flow, so
        // the parcels make one piece of shimmering air and not so many lenses. A broad swell, a ripple, and (close
        // to, in the hottest gas) a fine one; each is left out where it would be finer than the screen can show.
        float al = dot( vWp, uFlowDir ); vec3 q = ( vWp - uFlowDir * al ) * 4.6 + uFlowDir * ( al * 0.5 );
        float pxm = vPx / max( vPar.x, 1e-3 );
        vec2 d = ( vec2( fn( q * 0.5 + vec3( 0.0, uTime * 2.9, 0.0 ) ), fn( q * 0.5 + vec3( 31.7, - uTime * 2.6, 5.2 ) ) ) - 0.5 ) * smoothstep( 2.0, 8.0, pxm * 0.43 );
        float k2 = smoothstep( 2.0, 8.0, pxm * 0.125 );
        if ( k2 > 0.0 ) d += ( vec2( fn( q * 1.7 + vec3( uTime * 5.3, 0.0, 3.0 ) ), fn( q * 1.7 + vec3( 13.1, 7.7, - uTime * 5.9 ) ) ) - 0.5 ) * 0.75 * k2;
        float k3 = smoothstep( 2.0, 8.0, pxm * 0.045 ) * ( 1.0 - vPar.w );
        if ( k3 > 0.0 ) d += ( vec2( fn( q * 4.7 + vec3( 2.0, uTime * 9.0, 0.0 ) ), fn( q * 4.7 + vec3( - uTime * 8.0, 9.4, 21.0 ) ) ) - 0.5 ) * 0.5 * k3;
        vec2 uv0 = ( gl_FragCoord.xy - uRect.xy ) / uRect.zw, k = d * ( min( uAmp, vPx * 0.14 ) * s ) / uRect.zw, uv = uv0 + k;
        if ( uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0 ) discard;
        // (seen through air that is boiling, things are a little smeared as well as moved)
        vec3 c = texture2D( tCopy, uv ).rgb * 0.5 + texture2D( tCopy, uv0 + k * 0.45 ).rgb * 0.3 + texture2D( tCopy, uv0 - k * 0.3 ).rgb * 0.2;
        gl_FragColor = vec4( c, smoothstep( 0.0, 0.10, s ) ); }` }));
    this.hazeScene.add(this.hotS.mesh);
    this.model = null; this.fit = null; this.last = new THREE.Vector3(); this.had = false; this.vel = new THREE.Vector3(); this.acc = 0;
    this._a = new THREE.Vector3(); this._b = new THREE.Vector3(); this._aft = new THREE.Vector3(); this._up = new THREE.Vector3(); this._w = new THREE.Vector3(); this._w2 = new THREE.Vector3();
    this.soot = null;                                  // the YB-49's black smoke (js/yb/smoke.js), once that aircraft is here
    this.burst = []; this.nosed = true; this.paved = true;
  }

  // What is needed of one model, read from it once: where its pipes end, where its wheels and wing tips are, and the
  // plumes, bank and cone made for it (they are its children, drawn with it).
  fitTo(m) { const work = this.fitting(m); let r; do r = work.next(); while (!r.done); return r.value; }
  // (the same a little at a time, for a model that is not shown yet)
  fitSoon(m) { return inPieces({ work: this.fitting(m) }); }
  *fitting(m) {
    if (m.fx) return m.fx;
    const sr71 = m.model.name.startsWith('sr71'), yb49 = m.model.name.startsWith('yb49'), pulqui = m.model.name.startsWith('pulqui'), ad1 = m.model.name.startsWith('ad1'), F = { nozzles: [], wheels: [], tips: [], sheet: null, collar: null, plumes: [], sr71, ad1, pulqui, yb49 };
    const wing = []; let pipe = [];
    m.model.traverse((o) => { if (!o.isMesh || o.isShadowProxy) return; if (pulqui ? o.name === 'Pulqui:wing' : ad1 ? o.name === 'AD1Wing:wing' : o.name === 'KatyPaintWing') wing.unshift(o); else if (ad1 && /^AD1White:(wing|ail_|flap_)/.test(o.name)) wing.push(o); if (o.name === 'AD1Bronze') pipe.push(o); });
    yield; const S = wing.length ? yield* buildSheet(wing, this.U, this.fine) : null; if (m.fx) return m.fx;       // (fitted by somebody else meanwhile)
    if (sr71) {
      for(const s of [-1,1]){
        F.nozzles.push({p:new THREE.Vector3(29.827,s*4.217,.451),r:.682});
        F.tips.push({mesh:m.model,p:new THREE.Vector3(28.876,s*8.43,.106)});
      }
    } else if (yb49) {
      // eight pipes, port outer first; a pair of tyres on each main leg
      for (let i = 0; i < 8; i++) { const k = i < 4 ? i : 7 - i; F.nozzles.push({ p: new THREE.Vector3(13.57 - (k ? .05 + .2 * k : 0), (i < 4 ? -1 : 1) * (10.662 - 1.0033 * k), .27 - .02 * k), r: .2125 }); }
      for (const s of [-1, 1]) F.tips.push({ mesh: m.model, p: new THREE.Vector3(16.17, s * 26.21, .61) });
    } else if (ad1) {
      for (const o of pipe) { const p = o.geometry.attributes.position; for (const sgn of [-1, 1]) { let x = -1e9, y = 0, z0 = 1e9, z1 = -1e9, n = 0; for (let i = 0; i < p.count; i++) if (p.getY(i) * sgn > 0) { x = Math.max(x, p.getX(i)); y += p.getY(i); z0 = Math.min(z0, p.getZ(i)); z1 = Math.max(z1, p.getZ(i)); n++; } if (n) F.nozzles.push({ p: new THREE.Vector3(x, y / n, (z0 + z1) / 2), r: (z1 - z0) / 2 }); } }
    } else if (pulqui) F.nozzles.push({ p: new THREE.Vector3(4.278, 0, .09), r: .238125 });
    else F.nozzles.push({ p: new THREE.Vector3(4.60, 0, 1.198), r: 0.073 });
    // (three.js reads `pivot` of an object itself as the point it turns about: a wheel that names itself there stands nowhere)
    const own = (p) => { if (p.pivot !== p) return p; p.pivot = null; return { pivot: p, radius: p.radius }; };
    for (const k of ['wheel_L', 'wheel_R', 'wheel_N']) if (m.parts[k]) F.wheels.push({ part: own(m.parts[k]), r: m.parts[k].radius || 0.15, nose: k === 'wheel_N', pair: yb49 && k !== 'wheel_N' ? .42 : 0 });
    if (S) { F.sheet = S.mesh; F.sheetU = S.uniforms; F.tips = S.tips; }
    if (!yb49) { const C = COLLAR[sr71 ? 'sr71' : pulqui ? 'pulqui' : ad1 ? 'ad1' : 'jet']; F.collar = buildCollar(C, this.U, this.fine); F.collarU = F.collar.material.uniforms; m.model.add(F.collar); }        // (a wing has no body for a cone to stand round)
    // The Nene uses one depth-tested refractive volume in both scenes.
    if (!pulqui && !sr71 && !yb49) for (const Z of F.nozzles) { const P = buildPlume(Z, this.U, this.fine); F.plumes.push(P); m.model.add(P); }
    for (const o of [F.sheet, F.collar, ...F.plumes]) if (o) { o.layers.set(1); o.visible = false; }
    this.fits.push(F);
    return (m.fx = F);
  }

  // dt seconds on. S: { jet (the holder flown), spool 0..1, g, speed (m/s through the air), top (its top speed, m/s),
  // gMax, onGround, brake 0..1, pitch (degrees), wind (Vector3, m/s), humid 0..1, night 0..1, camera }
  update(dt, S) {
    const J = S.jet, m = J && J.active; if (!m || dt <= 0) return;
    this.t += dt; this.U.uTime.value = this.t % 1000;
    const F = this.fitTo(m), X = this.force;
    m.model.updateWorldMatrix(true, false, true);      // (it has just been moved: where it is now, not where it was last drawn; forced, since its own matrix never changes)
    const M = m.model.matrixWorld;
    if (this.model !== m) { if (this.fit) for (const o of [this.fit.sheet, this.fit.collar, ...this.fit.plumes]) if (o) o.visible = false; this.model = m; this.fit = F; this.clear(); }
    // how the aircraft is moving through the world (from where it was: it is flown by more than one thing)
    const here = this._a.setFromMatrixPosition(M);
    if (this.had && here.distanceToSquared(this.last) < 250 * 250) this.vel.copy(here).sub(this.last).multiplyScalar(1 / dt); else { this.vel.set(0, 0, 0); this.clear(); }
    this.last.copy(here); this.had = true;
    const wind = S.wind || this._w.set(0, 0, 0), spool = X.spool ?? S.spool ?? 0, g = X.g ?? S.g ?? 1, speed = X.speed ?? S.speed ?? this.vel.length();
    this.humid = X.humid ?? S.humid ?? 0.5; if (X.onGround !== undefined) S = { ...S, onGround: X.onGround };
    const aft = this._aft.set(1, 0, 0).transformDirection(M), up = this._up.set(0, 0, 1).transformDirection(M);
    // ---- vapour: how much of each, eased so that it gathers and clears rather than switching
    const gMax = S.gMax || 6, q = sstep(45, 85, speed), damp = Math.pow(this.humid, 0.8);
    const want = { wing: sstep(0.46 * gMax, 0.82 * gMax, g) * q * damp, tip: sstep(0.30 * gMax, 0.66 * gMax, g) * q * damp,
      // (the last few km/h only, and never below 540: cruising, or coasting in on the arrival film, there is none)
      collar: X.fast ?? clamp((damp + 0.35 * sstep(0.6 * gMax, 0.95 * gMax, g)) * sstep(0.96 * Math.max(S.top || 0, 157), 1.04 * Math.max(S.top || 0, 157), speed), 0, 1) };
    if (F.sr71) {
      const mach=S.plant?.air.mach??speed/340;
      want.collar=X.fast??Math.exp(-(((mach-1.01)/.074)**2))*.68*damp;
      want.tip*=sstep(1.24,1.94,g)*(1-sstep(1,1.49,mach));
    }
    if (F.yb49) { want.tip = sstep(1.3, 2.05, g) * q * damp; want.collar = 0; }           // it is built for small loads: two g is a hard pull
    for (const k in want) this.amt[k] += (want[k] - this.amt[k]) * (1 - Math.exp(-dt / (want[k] > this.amt[k] ? 0.18 : 0.42)));
    if (F.sheet) { F.sheet.visible = this.amt.wing > 0.01; F.sheetU.uAmt.value = this.amt.wing; F.sheetU.uFlow.value = (F.sheetU.uFlow.value + dt * clamp(speed, 20, 200) * 0.09) % 4000; }
    const flick = 0.88 + 0.12 * Math.sin(this.t * 23) * Math.sin(this.t * 13.7);
    if (F.collar) F.collar.visible = this.amt.collar > 0.01, F.collarU.uAmt.value = this.amt.collar * flick, F.collarU.uFlow.value = (F.collarU.uFlow.value + dt * 6) % 4000;
    const cam = S.camera ? S.camera.position : here;
    for (let i = 0; i < 2; i++) { const T = F.tips[i]; if (T) { T.mesh.updateWorldMatrix(true, false, true); this.threads[i].update(dt, this._b.copy(T.p).applyMatrix4(T.mesh.matrixWorld), this.amt.tip, wind, cam); } }
    // ---- the gas that can be seen: only with the engine well up, bright in the dark and faint by day
    const engines=X.spool===undefined?S.plant?.engines:null;
    const daylight=.07+.93*Math.pow(S.night??0,.7);
    if (F.yb49 && engines) {
      for (let i = 0; i < 8; i++) J.uPipes.value[i] = engines[i].lit ? (.08 + .42 * Math.pow(sstep(.5, 1, engines[i].n), 1.4)) * daylight : 0;        // its pipes redden inside, each for itself, a dull red that daylight drowns; its gas is too cool to be seen, but it smokes
    }
    this.soot?.tick(dt, { M, engines: F.yb49 && J.root.visible ? engines : null, wind, speed, onGround: S.onGround, floor: S.floor });
    if(m.uPodHeat){
      const hot=e=>e.lit?heatOf(e.power):0;
      if(engines?.length===2)m.uPodHeat.value.set(hot(engines[0]),hot(engines[1]));
      else m.uPodHeat.value.set(-1,-1);
    }
    for (let i=0;i<F.plumes.length;i++) {
      const P=F.plumes[i],e=engines?.[+(F.nozzles[i].p.y>0)];
      const pow=sstep(.50,1,e?e.power:spool),gain=Math.pow(pow,1.3)*daylight;
      P.visible=pow>.02&&gain>.004;P.material.uniforms.uPow.value=pow;P.material.uniforms.uGain.value=gain;
    }
    // ---- the heat: parcels leave each pipe all along the path it moved this frame
    const hotLife = 0.26 + 0.55 * (1 - sstep(10, 70, speed));
    this.flow.copy(aft).multiplyScalar(60).sub(this.vel).normalize();
    if (!F.pulqui && this.hazeOn && J.root.visible) {
      const rate = F.yb49 ? 26 : 64; this.acc += dt * rate; const nNew = Math.floor(this.acc); this.acc -= nNew;
      for (const [i, Z] of F.nozzles.entries()) {
        const engine=engines?.[F.yb49?i:+(Z.p.y>0)];
        if(engine&&!engine.lit)continue;
        const rpm=engine?.power??spool, heat=.3+.7*rpm, ve=70+190*rpm;
        const p0 = this._b.copy(Z.p).applyMatrix4(M);
        for (let k = 0; k < nNew; k++) { const u = (k + Math.random()) / nNew, age = u * dt;
          this.hot.push({ p: p0.clone().addScaledVector(this.vel, -age).addScaledVector(aft, ve * age * 0.6), v: this.vel.clone().addScaledVector(aft, ve), age, life: hotLife * (0.8 + 0.4 * Math.random()), r: Z.r * 1.5, a: heat, seed: Math.random() }); }
      }
    }
    this.hotS.begin();
    for (let i = this.hot.length - 1; i >= 0; i--) { const h = this.hot[i]; h.age += dt;
      if (h.age > h.life) { this.hot[i] = this.hot[this.hot.length - 1]; this.hot.pop(); continue; }
      const k = 1 - Math.exp(-dt * 7); h.v.x += (wind.x - h.v.x) * k; h.v.y += (wind.y - h.v.y) * k + 2.2 * dt; h.v.z += (wind.z - h.v.z) * k; h.p.addScaledVector(h.v, dt);
      const f = h.age / h.life; this.hotS.put(h.p, h.r + 1.5 * Math.sqrt(h.age), h.a * sstep(0, 0.06, f) * Math.pow(1 - f, 1.4), h.seed, f); }
    this.hotS.end();
    // ---- smoke: the wheels' first skid, the nose wheel's a moment after, and hard braking
    const gs = Math.hypot(this.vel.x, this.vel.z);
    const puff = (W, n, amount) => { const c = W.part.pivot.getWorldPosition(this._b).addScaledVector(up, -W.r * 0.9), side = W.pair ? this._w2.set(0, 1, 0).transformDirection(M).multiplyScalar(W.pair) : null, big = W.pair ? 1.8 : 1;      // (a big tyre leaves a big cloud)
      for (let k = 0; k < n; k++) this.smoke.push({ p: (side ? c.clone().addScaledVector(side, Math.random() < .5 ? -1 : 1) : c.clone()).addScaledVector(this.vel, -Math.random() * dt), v: new THREE.Vector3(this.vel.x * 0.22 + (Math.random() - 0.5) * 2.4, 0.5 + Math.random() * 1.6, this.vel.z * 0.22 + (Math.random() - 0.5) * 2.4),
        age: 0, life: 1.5 + Math.random() * 1.6, s0: (0.16 + 0.14 * Math.random()) * big, grow: (0.55 + 0.6 * Math.random()) * (0.7 + 0.4 * amount) * big, a: (0.13 + 0.12 * Math.random()) * Math.min(amount, 1.3) * (W.pair ? .5 : 1), seed: Math.random() + (this.paved ? 0 : 2) }); };
    for (let i = this.burst.length - 1; i >= 0; i--) { const B = this.burst[i]; B.t -= dt; if (B.wait > 0) { B.wait -= dt; continue; }
      B.acc += dt * 80 * B.amount * (B.W.pair ? 2 : 1); const n = Math.floor(B.acc); B.acc -= n; if (n && S.onGround !== false) puff(B.W, n, B.amount); if (B.t <= 0) this.burst.splice(i, 1); }
    if (S.onGround && !this.nosed && (S.pitch ?? 0) < (F.yb49 ? 3.6 : 2.0)) { this.nosed = true; const W = F.wheels.find((w) => w.nose); if (W && gs > 12) this.burst.push({ W, t: 0.16, acc: 0, wait: 0, amount: clamp(gs / 70, 0.25, 0.7) }); }
    if (S.onGround && this.paved && (S.brake ?? 0) > 0.8 && gs > 22) { this.brakeAcc = (this.brakeAcc || 0) + dt * 16; if (this.brakeAcc >= 1) { this.brakeAcc -= 1; for (const W of F.wheels) if (!W.nose) puff(W, 1, 0.35); } }
    this.smokeS.begin();
    for (let i = this.smoke.length - 1; i >= 0; i--) { const s = this.smoke[i]; s.age += dt;
      if (s.age > s.life) { this.smoke[i] = this.smoke[this.smoke.length - 1]; this.smoke.pop(); continue; }
      const k = 1 - Math.exp(-dt * 2.4); s.v.x += (wind.x - s.v.x) * k + Math.sin(s.seed * 40 + s.age * 5) * 1.4 * dt; s.v.z += (wind.z - s.v.z) * k + Math.cos(s.seed * 57 + s.age * 4.3) * 1.4 * dt; s.v.y += (0.35 - s.v.y) * k * 0.6;
      s.p.addScaledVector(s.v, dt);
      const f = s.age / s.life; this.smokeS.put(s.p, s.s0 + s.grow * Math.sqrt(s.age) * 1.25, s.a * sstep(0, 0.04, f) * Math.pow(1 - f, 1.6), s.seed, f); }
    this.smokeS.end();
  }

  // The puffs', threads' and parcels' own shaders, asked for ahead (off the main thread), so that the first touchdown
  // or the first vapour does not stop to build them; and each aircraft's plume, bank and cone, in case they were not
  // built with it.
  warm(camera) {
    for (const sc of [this.scene, this.hazeScene]) this.renderer.compileAsync(sc, camera).catch((e) => console.warn('precompile', e));
    for (const F of this.fits) for (const o of [F.sheet, F.collar, ...F.plumes]) if (o) try { this.renderer.compileAsync(o, camera).catch((e) => console.warn('precompile', e)); } catch (e) { console.warn('precompile', e); }
  }
  // the wheels have just met the ground at `speed` m/s over it; `paved`: a runway (rubber smoke), or not (a little dust)
  touchdown(speed = 50, paved = true) {
    if (!this.fit) return; this.paved = paved; const amount = clamp(speed / 48, 0.35, 1.5) * (paved ? 1 : 0.6);
    for (const W of this.fit.wheels) if (!W.nose) this.burst.push({ W, t: 0.14 + 0.16 * amount, acc: 0, wait: 0, amount });
    this.nosed = false;
  }
  clear() { if (this.fit) for (const o of [this.fit.sheet, this.fit.collar, ...this.fit.plumes]) if (o) o.visible = false;
    this.hot.length = 0; this.smoke.length = 0; this.burst.length = 0; for (const t of this.threads) t.clear(); this.amt.wing = this.amt.tip = this.amt.collar = 0; this.had = false; this.nosed = true; this.soot?.clear(); }
  // the world's origin has been moved (M takes old places to new)
  rebase(M) { for (const h of this.hot) h.p.applyMatrix4(M); for (const s of this.smoke) s.p.applyMatrix4(M); for (const t of this.threads) t.shift(M); this.last.applyMatrix4(M); this.soot?.rebase(M); }
  setLight(r, g, b, sunView) { this.light.set(r, g, b); if (sunView) this.sunV.copy(sunView); }

  // After the aircraft has been drawn (same camera, depth still there): the smoke and threads, then the heat, which
  // needs the finished picture: the part of the frame the parcels cover is copied, and drawn again through them.
  drawNene(renderer, camera, jet, night=0, depth=null) {
    const m=jet?.active, c=jet?.ctl;
    if (!m?.crewRig || jet.inside || !jet.root.visible || c.exhibit!=='whole' || !(c.shaftRPM>650)) return false;
    const sys=c.flight?.systems;
    const heat=sys ? (sys.burning ? clamp((sys.egt-80)/460,0,1) : 0) : c.power;
    if (!heat) return false;
    if (!this.neneWash) this.neneWash=createNeneWash(THREE,!this.fine);
    this.nenePose.multiplyMatrices(m.model.matrixWorld,this.neneBasis);
    return this.neneWash.draw(renderer,camera,this.nenePose,c.shaftRPM,c.jetTravel,heat,night,depth);
  }
  draw(renderer, camera) {
    const mask = camera.layers.mask, auto = renderer.autoClear; camera.layers.enableAll(); renderer.autoClear = false;
    renderer.getDrawingBufferSize(this._v2); const W = this._v2.x, H = this._v2.y;
    this.U.uPxScale.value = 0.5 * H * camera.projectionMatrix.elements[5];
    if (this.smokeS.n || this.soot?.mesh.visible || this.threads[0].mesh.visible || this.threads[1].mesh.visible) renderer.render(this.scene, camera);
    if (this.hazeOn && this.hotS.n && renderer.getRenderTarget() === null) {
      // the rectangle of the screen the parcels fall in, no larger than the copy
      let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, any = false; const v = this._a, P = this.hotS.pos, Q = this.hotS.par;
      for (let i = 0; i < this.hotS.n; i++) { v.set(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]).applyMatrix4(camera.matrixWorldInverse); if (v.z > -0.05) continue;
        const r = Q[i * 4] * this.U.uPxScale.value / -v.z; v.applyMatrix4(camera.projectionMatrix); const sx = (v.x * 0.5 + 0.5) * W, sy = (v.y * 0.5 + 0.5) * H;
        x0 = Math.min(x0, sx - r * 1.3); x1 = Math.max(x1, sx + r * 1.3); y0 = Math.min(y0, sy - r * 1.3); y1 = Math.max(y1, sy + r * 1.3); any = true; }
      x0 = Math.max(0, Math.floor(x0)); y0 = Math.max(0, Math.floor(y0)); x1 = Math.min(W, Math.ceil(x1)); y1 = Math.min(H, Math.ceil(y1));
      if (any && x1 - x0 > 2 && y1 - y0 > 2) {
        const T = Math.min(1024, W, H), cw = Math.min(T, W), ch = Math.min(T, H);
        if (!this.copy || this.copy.image.width !== cw || this.copy.image.height !== ch) { this.copy?.dispose(); this.copy = new THREE.FramebufferTexture(cw, ch); this.copy.minFilter = this.copy.magFilter = THREE.LinearFilter; this.hotU.tCopy.value = this.copy; }
        // (a plume wider than the copy: the copy is centred on it)
        const cx = clamp(Math.round((x0 + x1) / 2 - cw / 2), 0, W - cw), cy = clamp(Math.round((y0 + y1) / 2 - ch / 2), 0, H - ch);
        renderer.copyFramebufferToTexture(this.copy, this._v2.set(cx, cy));
        this.rect.set(cx, cy, cw, ch); this.hotU.uAmp.value = 0.0095 * H;          // how far the picture is moved at most: the same share of the picture on any screen
        renderer.render(this.hazeScene, camera);
      }
    }
    camera.layers.mask = mask; renderer.autoClear = auto;
  }
}

// The gas behind one pipe. The mesh is only the cone the gas is kept in; what is drawn is worked out for each point of
// the picture by going through that cone along the line of sight and adding up what the gas gives off on the way
// (it gives off light and hides nothing). Places are measured in pipe radii, x aft from the pipe's mouth.
const _inv = new THREE.Matrix4(), _up3 = new THREE.Vector3();
function buildPlume(Z, U, fine) {
  const r = Z.r, L = PLUME.len * r, g = new THREE.CylinderGeometry((PLUME.a + PLUME.b * PLUME.len) * r, PLUME.a * r, L, 32, 1, false);
  g.rotateZ(-Math.PI / 2); g.translate(Z.p.x + 0.004 + L / 2, Z.p.y, Z.p.z);
  const uniforms = { uTime: U.uTime, uCam: { value: new THREE.Vector3() }, uNoz: { value: new THREE.Vector4(Z.p.x + 0.004, Z.p.y, Z.p.z, r) }, uPow: { value: 0 }, uGain: { value: 0 }, uInside: { value: 0 } };
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms,
    defines: { STEPS: fine ? 46 : 18, COARSE: fine ? '1.0' : '2.6' }, vertexShader: /* glsl */`
    varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }`, fragmentShader: NOISE + /* glsl */`
    uniform vec3 uCam; uniform vec4 uNoz; uniform float uPow, uGain, uTime, uInside; varying vec3 vP;
    const float LN = ${PLUME.len.toFixed(1)}, CA = ${PLUME.a.toFixed(3)}, CB = ${PLUME.b.toFixed(3)};
    // how hot the gas is at a place, 0..1
    float heat( vec3 p ) {
      float x = max( p.x, 0.0 ), rr = length( p.yz );
      float core = 2.6 + 6.4 * uPow;                                     // the unmixed core reaches further the harder the engine is run
      float w = 0.82 + 0.056 * x, e = rr / w;                            // the mixing layer spreads as it goes
      float t = exp( - e * e * 2.3 ) / ( 1.0 + pow( x / core, 2.6 ) );
      if ( t < 0.01 ) return 0.0;
      // the mixing: filaments drawn out along the flow and rushing aft, eating in from the edge and from downstream
      vec3 q = vec3( x * 0.40 - uTime * 31.0, p.yz * 2.0 );
      float n = 0.62 * fn( q ) + 0.38 * fn( q * vec3( 2.3, 2.9, 2.9 ) + 9.1 );
      float eat = clamp( 0.24 + 0.9 * smoothstep( 0.10, 0.95, e ) + 0.8 * smoothstep( 0.35 * core, 2.0 * core, x ), 0.0, 1.0 );      // (a little even in the core: it is never quite even)
      return t * ( 1.0 - eat * smoothstep( 0.30, 0.68, n ) ) * smoothstep( -0.05, 0.55, p.x );
    }
    // what gas that hot gives off: a deep red, then orange, then the pale core at the mouth; far more the hotter
    vec3 glow( float t ) {
      vec3 c = mix( vec3( 0.92, 0.065, 0.008 ), vec3( 1.0, 0.31, 0.050 ), smoothstep( 0.08, 0.55, t ) );
      c = mix( c, vec3( 1.0, 0.70, 0.34 ), smoothstep( 0.58, 1.0, t ) );
      return c * t * t * ( 0.30 + 2.3 * t );
    }
    void main(){
      bool inside = uInside > 0.5; if ( inside == gl_FrontFacing ) discard;       // from outside, its near faces; from within, its far ones
      vec3 ro = ( uCam - uNoz.xyz ) / uNoz.w, rd = normalize( vP - uCam ), p = inside ? ro : ( vP - uNoz.xyz ) / uNoz.w;
      float along = ( 1.0 + 2.2 * rd.x * rd.x ) * COARSE;                       // longer steps looking along it, where nothing changes fast
      float h = ( 0.032 + 0.06 * ( CA + CB * max( p.x, 0.0 ) ) ) * along;
      p += rd * h * dith( gl_FragCoord.xy, uTime );       // (each line of sight starts a little differently, so the steps never show as rings)
      vec3 sum = vec3( 0.0 );
      for ( int i = 0; i < STEPS; i ++ ) {
        float R = CA + CB * p.x;
        if ( p.x < - 0.03 || p.x > LN + 0.03 || dot( p.yz, p.yz ) > R * R * 1.03 ) break;
        h = ( 0.032 + 0.06 * R ) * along;
        float t = heat( p ); if ( t > 0.0 ) sum += glow( t ) * h;
        p += rd * h;
      }
      sum *= uGain * 0.62;
      sum /= 1.0 + 0.62 * max( sum.r, sum.g );                                  // looked at end on there is a great depth of it: it must not burn out
      if ( sum.r < 0.0015 ) discard;
      gl_FragColor = vec4( sum, 1.0 );` + OUT + '}' }));
  mesh.name = 'plume'; mesh.renderOrder = 28; mesh.castShadow = mesh.receiveShadow = false; mesh.frustumCulled = false;
  mesh.onBeforeRender = (renderer, scene, camera) => {
    const c = uniforms.uCam.value.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(_inv.copy(mesh.matrixWorld).invert());
    const x = (c.x - uniforms.uNoz.value.x) / r, rr = Math.hypot(c.y - Z.p.y, c.z - Z.p.z) / r;
    uniforms.uInside.value = x > 0 && x < PLUME.len && rr < PLUME.a + PLUME.b * x ? 1 : 0;
  };
  return mesh;
}

// The bank of cloud that stands on a wing pulled hard. Like the plume it is a volume, worked out along each line of
// sight. Its floor is the wing's own top surface, which is read from the wing's meshes (every point of the top, sorted
// into a grid by span and by how far back from the leading edge it is) and handed to the graphics card as two small
// tables; the cloud is thin at the leading edge, deepens aft, and its top billows. The mesh is the shape the cloud is
// kept in: a lid over the wing, a floor just clear of it, and walls round the edge. Returns the mesh (a child of the
// wing, so it turns with it), its uniforms, and where the tips are.
function* buildSheet(wing, U, fine) {
  const src = wing[0], NY = 44, NX = 16, tris = [];
  { // every triangle of the wing that faces up or down (its outline from above, and the top of it), in the first mesh's own axes
    const inv = new THREE.Matrix4(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), d = new THREE.Vector3(), n = new THREE.Vector3();
    src.updateWorldMatrix(true, false, true); inv.copy(src.matrixWorld).invert();
    const rels = wing.map((o) => { o.updateWorldMatrix(true, false, true); return new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld); });
    for (const [k, o] of wing.entries()) { const rel = rels[k], P = o.geometry.attributes.position, ix = o.geometry.index; if (!P) continue;
      // (each point is set in place once, not once for every triangle that has it: this runs while the page does)
      const W = new Float64Array(P.count * 3); for (let i = 0; i < P.count; i++) { a.fromBufferAttribute(P, i).applyMatrix4(rel).toArray(W, i * 3); if (!(i & 8191)) yield; }
      for (let i = 0, N = ix ? ix.count : P.count; i + 2 < N; i += 3) { if (i % 12288 === 0) yield;
        a.fromArray(W, 3 * (ix ? ix.getX(i) : i)); b.fromArray(W, 3 * (ix ? ix.getX(i + 1) : i + 1)); c.fromArray(W, 3 * (ix ? ix.getX(i + 2) : i + 2));
        n.copy(b).sub(a).cross(d.copy(c).sub(a)); if (Math.abs(n.z) > 0.3 * n.length() && n.lengthSq() > 1e-12) tris.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z); } }
  }
  if (tris.length < 9 * 20) return null;
  let yMax = 0; for (let i = 1; i < tris.length; i += 3) yMax = Math.max(yMax, Math.abs(tris[i]));
  const bin = (y) => clamp(Math.floor((y / yMax * 0.5 + 0.5) * NY), 0, NY - 1);
  // Each triangle is cut along three lines of every strip of span it crosses: the pieces give that strip's leading
  // and trailing edge, and then the height of the top along its chord. (Cut, not read off the corners: a plain
  // model has corners only every metre or so, and at the edges of the flaps' bays.)
  const le = new Float32Array(NY).fill(1e9), te = new Float32Array(NY).fill(-1e9), cuts = Array.from({ length: NY }, () => []), hit = [];
  for (let t = 0; t < tris.length; t += 9) { if (t % 36864 === 0) yield; const y0 = Math.min(tris[t + 1], tris[t + 4], tris[t + 7]), y1 = Math.max(tris[t + 1], tris[t + 4], tris[t + 7]);
    for (let b = bin(y0); b <= bin(y1); b++) for (const off of [0.15, 0.5, 0.85]) { const y = ((b + off) / NY * 2 - 1) * yMax; if (y < y0 || y > y1) continue;
      hit.length = 0;
      for (let e = 0; e < 3; e++) { const p = t + e * 3, q = t + ((e + 1) % 3) * 3, py = tris[p + 1], qy = tris[q + 1]; if (py === qy || (py - y) * (qy - y) > 0) continue; const k = (y - py) / (qy - py); hit.push(tris[p] + (tris[q] - tris[p]) * k, tris[p + 2] + (tris[q + 2] - tris[p + 2]) * k); }
      if (hit.length < 4) continue;
      let i0 = 0, i1 = 0; for (let h = 0; h < hit.length; h += 2) { if (hit[h] < hit[i0]) i0 = h; if (hit[h] > hit[i1]) i1 = h; }
      cuts[b].push(hit[i0], hit[i0 + 1], hit[i1], hit[i1 + 1]); le[b] = Math.min(le[b], hit[i0]); te[b] = Math.max(te[b], hit[i1]); } }
  for (let b = 0; b < NY; b++) if (le[b] > 1e8) { let k = b; while (k < NY - 1 && le[k] > 1e8) k++; if (le[k] > 1e8) { k = b; while (k > 0 && le[k] > 1e8) k--; } le[b] = le[k]; te[b] = te[k]; }
  const zs = new Float32Array(NY * (NX + 1)).fill(-1e9), at = (b, c) => b * (NX + 1) + c;
  for (let b = 0; b < NY; b++) { const C = cuts[b], ch = Math.max(te[b] - le[b], 0.05);
    for (let h = 0; h < C.length; h += 4) for (let c = Math.max(0, Math.ceil((C[h] - le[b]) / ch * NX - 0.02)); c <= NX; c++) { const x = le[b] + ch * c / NX; if (x > C[h + 2] + 0.02 * ch) break; const k = clamp((x - C[h]) / Math.max(C[h + 2] - C[h], 1e-6), 0, 1); zs[at(b, c)] = Math.max(zs[at(b, c)], C[h + 1] + (C[h + 3] - C[h + 1]) * k); } }
  for (let b = 0; b < NY; b++) for (let c = 0; c <= NX; c++) if (zs[at(b, c)] < -1e8) { let best = -1e9, d = 99; for (let cc = 0; cc <= NX; cc++) { const z = zs[at(b, cc)]; if (z > -1e8 && Math.abs(cc - c) < d) { d = Math.abs(cc - c); best = z; } } zs[at(b, c)] = best; }
  for (let b = 0; b < NY; b++) if (zs[at(b, 0)] < -1e8) { let k = -1, d = 99; for (let bb = 0; bb < NY; bb++) if (zs[at(bb, 0)] > -1e8 && Math.abs(bb - b) < d) { d = Math.abs(bb - b); k = bb; } for (let c = 0; c <= NX; c++) zs[at(b, c)] = k < 0 ? 0 : zs[at(k, c)]; }
  // A wing's top is rounded and has no pits: along each chord nothing is left lower than the straight line between
  // what stands either side of it (a gap in the meshes, the floor of a flap's bay), and the whole is smoothed a little.
  for (let b = 0; b < NY; b++) { const hull = [];
    for (let c = 0; c <= NX; c++) { while (hull.length >= 2) { const a = hull[hull.length - 2], m = hull[hull.length - 1]; if ((zs[at(b, m)] - zs[at(b, a)]) * (c - a) <= (zs[at(b, c)] - zs[at(b, a)]) * (m - a)) hull.pop(); else break; } hull.push(c); }
    for (let h = 0; h < hull.length - 1; h++) for (let c = hull[h] + 1; c < hull[h + 1]; c++) zs[at(b, c)] = zs[at(b, hull[h])] + (zs[at(b, hull[h + 1])] - zs[at(b, hull[h])]) * (c - hull[h]) / (hull[h + 1] - hull[h]); }
  for (let pass = 0; pass < 2; pass++) { const z0 = zs.slice(), l0 = le.slice(), t0 = te.slice();
    for (let b = 1; b < NY - 1; b++) { le[b] = 0.25 * l0[b - 1] + 0.5 * l0[b] + 0.25 * l0[b + 1]; te[b] = 0.25 * t0[b - 1] + 0.5 * t0[b] + 0.25 * t0[b + 1]; for (let c = 0; c <= NX; c++) zs[at(b, c)] = 0.25 * z0[at(b - 1, c)] + 0.5 * z0[at(b, c)] + 0.25 * z0[at(b + 1, c)]; } }
  // the same tables for the graphics card: the wing's top (span across, chord down), and its two edges at each span
  const half = THREE.DataUtils.toHalfFloat, tabTop = new Uint16Array(NY * (NX + 1)), tabEdge = new Uint16Array(NY * 2);
  for (let b = 0; b < NY; b++) { for (let c = 0; c <= NX; c++) tabTop[c * NY + b] = half(zs[at(b, c)]); tabEdge[b * 2] = half(le[b]); tabEdge[b * 2 + 1] = half(te[b]); }
  const table = (data, w, h, format) => { const t = new THREE.DataTexture(data, w, h, format, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.needsUpdate = true; return t; };
  const AFT = 1.6, NC = 20, CLEAR = 0.012, pos = [], idx = [];
  const top = (b, f) => { const u = clamp(f, 0, 1) * NX, c0 = Math.min(Math.floor(u), NX - 1), t = u - c0; return zs[at(b, c0)] * (1 - t) + zs[at(b, c0 + 1)] * t; };       // the wing's top there (aft of the wing: its trailing edge's)
  const deep = (cd) => 0.035 + 0.34 * (1 - Math.exp(-Math.max(cd, 0) / 0.5));                    // how deep the bank can be, by how far aft of the leading edge
  // the lid (a little above the deepest the cloud can be) and the floor, then the walls between their edges
  for (const lam of [1.06, -0.04]) for (let b = 0; b < NY; b++) for (let c = 0; c <= NC; c++) { const y = ((b + 0.5) / NY * 2 - 1) * yMax, ch = Math.max(te[b] - le[b], 0.05), f = AFT * c / NC * 1.01 - 0.005, cd = ch * f; pos.push(le[b] + cd, y, top(b, f) + CLEAR + lam * deep(cd)); }
  const V = (lid, b, c) => (lid ? 0 : NY * (NC + 1)) + b * (NC + 1) + c, quad = (a, b, c, d) => idx.push(a, b, c, c, b, d);
  for (let b = 0; b < NY - 1; b++) for (let c = 0; c < NC; c++) { quad(V(1, b, c), V(1, b + 1, c), V(1, b, c + 1), V(1, b + 1, c + 1)); quad(V(0, b, c), V(0, b, c + 1), V(0, b + 1, c), V(0, b + 1, c + 1)); }
  for (let b = 0; b < NY - 1; b++) for (const c of [0, NC]) quad(V(1, b, c), V(0, b, c), V(1, b + 1, c), V(0, b + 1, c));
  for (let c = 0; c < NC; c++) for (const b of [0, NY - 1]) quad(V(1, b, c), V(0, b, c), V(1, b, c + 1), V(0, b, c + 1));
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  const uniforms = { uLight: U.uLight, uTime: U.uTime, uAmt: { value: 0 }, uFlow: { value: 0 }, uCam: { value: new THREE.Vector3() }, tTop: { value: table(tabTop, NY, NX + 1, THREE.RedFormat) }, tEdge: { value: table(tabEdge, NY, 1, THREE.RGFormat) } };
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms,
    defines: { STEPS: fine ? 72 : 26, DS0: fine ? '0.016' : '0.04', DS1: fine ? '0.05' : '0.12' }, vertexShader: /* glsl */`
    varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }`, fragmentShader: NOISE + /* glsl */`
    uniform vec3 uLight, uCam; uniform float uAmt, uFlow, uTime; uniform sampler2D tTop, tEdge; varying vec3 vP;
    const float YMAX = ${yMax.toFixed(4)}, NXF = ${NX.toFixed(1)}, AFT = ${AFT.toFixed(2)}, CLEAR = ${CLEAR.toFixed(3)};
    float gChord, gTopOf;
    // where a place is in the bank: how far aft of the leading edge (m), how far up through it (0 the wing, 1 as deep as it gets), how far out along the span (0..1)
    vec3 where( vec3 p ) {
      float v = p.y / YMAX * 0.5 + 0.5; vec2 e = texture2D( tEdge, vec2( v, 0.5 ) ).rg; gChord = max( e.g - e.r, 0.05 );
      float cd = p.x - e.r, zt = texture2D( tTop, vec2( v, ( clamp( cd / gChord, 0.0, 1.0 ) * NXF + 0.5 ) / ( NXF + 1.0 ) ) ).r;
      return vec3( cd, ( p.z - zt - CLEAR ) / ( 0.035 + 0.34 * ( 1.0 - exp( - max( cd, 0.0 ) / 0.5 ) ) ), abs( p.y ) / YMAX );
    }
    bool within( vec3 w ) { return w.y > - 0.045 && w.y < 1.065 && w.x > - 0.006 * gChord && w.x < AFT * 1.006 * gChord && w.z < 1.0; }
    // how much cloud there is at a place
    float bank( vec3 p, vec3 w ) {
      float cd = w.x, lam = w.y, sp = w.z; if ( lam < 0.0 || lam > 1.0 ) return 0.0;
      // where it stands: from just behind the leading edge, as far aft as the pull holds it, thinning towards the tips
      float reach = 0.30 + 1.55 * uAmt;
      float k = uAmt * smoothstep( 0.0, 0.09, cd ) * ( 1.0 - smoothstep( 0.35 * reach, reach, cd ) ) * ( 1.0 - 0.4 * sp ) * ( 1.0 - smoothstep( 0.86, 0.985, sp ) );
      if ( k < 0.02 ) return 0.0;
      // the cloud: drawn out along the flow and streaming aft; billows, and a finer grain on them
      float body = 0.8 * fb( vec3( p.x * 0.95 - uFlow, p.y * 3.1, lam * 0.9 + uFlow * 0.05 ) ) + 0.2 * fn( vec3( p.x * 4.6 - uFlow * 3.1, p.y * 15.0, lam * 3.0 ) );
      gTopOf = k * ( 0.12 + 1.7 * body );                                 // how far up it reaches here
      return smoothstep( 0.0, 0.34, gTopOf - lam ) * smoothstep( 0.22, 0.60, body + 0.45 * k ) * smoothstep( 0.0, 0.10, lam );      // under its top; torn where it is thin
    }
    void main(){
      vec3 rd = normalize( vP - uCam );
      if ( ! within( where( vP + rd * 0.006 ) ) ) discard;                // (this is where the line of sight leaves the shape, not where it enters)
      float ds = clamp( DS0 / max( abs( rd.z ), 0.02 ), DS0, DS1 );       // looked along, a longer way through: longer steps
      float s = ds * ( 0.05 + 0.95 * dith( gl_FragCoord.xy, uTime ) );
      vec3 col = vec3( 0.0 ); float A = 0.0;
      for ( int i = 0; i < STEPS; i ++ ) {
        vec3 p = vP + rd * s, w = where( p ); if ( ! within( w ) ) break;
        float dn = bank( p, w );
        float step = dn > 0.0 ? ds : ds * 2.5;
        if ( dn > 0.0 ) {
          float a = 1.0 - exp( - dn * 6.5 * ds );
          // lit from above: its top white, its depths a cooler grey
          vec3 c = mix( vec3( 0.60, 0.66, 0.76 ), vec3( 0.97 ), smoothstep( 0.15, 0.95, clamp( w.y / max( gTopOf, 0.05 ), 0.0, 1.0 ) ) );
          col += ( 1.0 - A ) * a * c; A += ( 1.0 - A ) * a; if ( A > 0.985 ) break;
        }
        s += step;
      }
      if ( A < 0.004 ) discard;
      gl_FragColor = vec4( col / A * uLight * 0.78, A );` + OUT + '}' }));
  mesh.name = 'vapour'; mesh.position.copy(src.position); mesh.renderOrder = 30; mesh.castShadow = mesh.receiveShadow = false; mesh.frustumCulled = false; src.parent.add(mesh);
  mesh.onBeforeRender = (renderer, scene, camera) => { uniforms.uCam.value.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(_inv.copy(mesh.matrixWorld).invert()); };
  // the tips: the outermost bin each side, at the trailing edge
  const tips = [0, NY - 1].map((b) => ({ mesh, p: new THREE.Vector3(te[b] - 0.05, ((b + 0.5) / NY * 2 - 1) * yMax, zs[at(b, NX)]) }));
  return { mesh, uniforms, tips };
}

// The collar: a cone of cloud round the aircraft behind its thickest part. The air thins as it speeds up round the
// body, cools, and its water comes out; where it is squeezed again the cloud ends at once. So the cloud fills a cone:
// its front face is the cone itself, soft, and thin where it starts on the body; it is whole and even inside; and
// it ends in a flat, sharp face at the back, so that from the side it is a white wedge and from behind a white disc
// with the tail standing out of it. It is smooth: a real one is milk, not smoke. What little unevenness it has is
// held level with the horizon, not fixed to the aircraft, so nothing in it is seen to turn when the aircraft rolls.
// Like the plume it is a volume: the mesh is only the shape the cloud is kept in, and what is drawn is worked out
// along each line of sight. The aircraft stands in the middle of it, and the picture cannot be asked how far off the
// aircraft is; so the cloud is drawn as two halves, split where the line of sight passes nearest the axis: the far
// half on the shape's far faces (which the aircraft hides, where it is in front of them), then the near half on its
// near faces, over the aircraft.
function buildCollar(C, U, fine) {
  const NP = 14, pts = [new THREE.Vector2(0.0005, C.x0 - 0.01)], R = (t) => C.r0 + (C.r1 - C.r0) * Math.pow(t, 0.86);
  for (let i = 0; i <= NP; i++) pts.push(new THREE.Vector2(R(i / NP) * 1.07 + 0.03, C.x0 - 0.01 + (C.len + 0.02) * i / NP));
  pts.push(new THREE.Vector2(0.0005, C.x0 + C.len + 0.01));
  const g = new THREE.LatheGeometry(pts, 56); g.rotateZ(-Math.PI / 2); g.translate(0, 0, C.z); g.deleteAttribute('normal'); g.deleteAttribute('uv');
  { // its faces must face outward (the near ones are told from the far ones by that): one from the middle of its side says
    const P = g.attributes.position, ix = g.index, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), k = Math.floor(pts.length / 2) * 6;
    a.fromBufferAttribute(P, ix.getX(k)); b.fromBufferAttribute(P, ix.getX(k + 1)); c.fromBufferAttribute(P, ix.getX(k + 2)); b.sub(a).cross(c.sub(a));
    if (b.y * a.y + b.z * (a.z - C.z) < 0) { const A = ix.array; for (let i = 0; i < A.length; i += 3) { const t = A[i + 1]; A[i + 1] = A[i + 2]; A[i + 2] = t; } }
  }
  const f = (v) => v.toFixed(3);
  const uniforms = { uLight: U.uLight, uTime: U.uTime, uCam: { value: new THREE.Vector3() }, uSunM: { value: new THREE.Vector3(0, 0, 1) }, uUpM: { value: new THREE.Vector2(0, 1) }, uAmt: { value: 0 }, uFlow: { value: 0 }, uInside: { value: 0 } };
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms, defines: { STEPS: fine ? 60 : 24, DS: fine ? '0.055' : '0.14' }, vertexShader: /* glsl */`
    varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }`, fragmentShader: NOISE + /* glsl */`
    uniform vec3 uLight, uCam, uSunM; uniform vec2 uUpM; uniform float uAmt, uFlow, uInside, uTime; varying vec3 vP;
    const float X0 = ${f(C.x0)}, LEN = ${f(C.len)}, R0 = ${f(C.r0)}, R1 = ${f(C.r1)}, CZ = ${f(C.z)};
    vec3 gOut;                                                            // which way is out of the cone at the last place asked about
    // how much cloud there is at a place
    float cloud( vec3 p ) {
      float t = ( p.x - X0 ) / LEN; if ( t < 0.0 || t > 1.0 ) return 0.0;
      vec2 a = vec2( p.y, p.z - CZ ); float rho = length( a ), k = rho / ( R0 + ( R1 - R0 ) * pow( t, 0.86 ) );
      if ( k > 1.0 ) return 0.0;
      gOut = normalize( vec3( - 0.6, a / max( rho, 1e-4 ) ) );
      // soft where it begins (the cone's own face), thin where it starts on the body, thickening aft
      float d = smoothstep( 0.0, 0.09, 1.0 - k ) * smoothstep( 0.0, 0.30, t ) * ( 0.55 + 0.45 * t );
      if ( d < 0.004 ) return 0.0;
      // a slow, broad, slight unevenness, in axes that stay level when the aircraft rolls
      float n = fn( vec3( p.x * 0.8 - uFlow * 0.2, dot( a, uUpM ) * 0.8, ( a.x * uUpM.y - a.y * uUpM.x ) * 0.8 ) ) - 0.5;
      // and it ends at once, in a face that is all but flat
      float rim = 0.975 + 0.014 * n;
      return d * ( 1.0 - smoothstep( rim - 0.022, rim, t ) ) * ( 1.0 + 0.22 * n );
    }
    void main(){
      bool near = gl_FrontFacing; if ( near && uInside > 0.5 ) discard;
      vec3 rd = normalize( vP - uCam ); float s = length( vP - uCam );
      vec2 o = vec2( uCam.y, uCam.z - CZ ); float dd = dot( rd.yz, rd.yz ), mid = dd > 1e-5 ? - dot( o, rd.yz ) / dd : 1e9;      // where the line of sight is nearest the axis
      float way = near ? 1.0 : - 1.0, stop = near ? mid : ( uInside > 0.5 ? 0.0 : max( mid, 0.0 ) );
      s += way * DS * ( 0.03 + 0.97 * dith( gl_FragCoord.xy, uTime ) );
      vec3 col = vec3( 0.0 ); float A = 0.0;
      for ( int i = 0; i < STEPS; i ++ ) {
        if ( ( stop - s ) * way <= 0.0 ) break;
        vec3 p = uCam + rd * s; float t = ( p.x - X0 ) / LEN;
        if ( t < - 0.03 || t > 1.03 || length( vec2( p.y, p.z - CZ ) ) > ( R0 + ( R1 - R0 ) * pow( clamp( t, 0.0, 1.0 ), 0.86 ) ) * 1.09 + 0.05 ) break;
        float dn = cloud( p );
        if ( dn > 0.0 ) {
          float a = 1.0 - exp( - dn * uAmt * 2.9 * DS );
          // the side towards the sun is the brighter; the thick of it whiter than its thin edges
          vec3 c = mix( vec3( 0.82, 0.87, 0.94 ), vec3( 0.97 ), smoothstep( 0.05, 0.6, dn ) ) * ( 0.78 + 0.22 * clamp( dot( gOut, uSunM ) * 0.6 + 0.5, 0.0, 1.0 ) );
          if ( near ) { col += ( 1.0 - A ) * a * c; A += ( 1.0 - A ) * a; if ( A > 0.985 ) break; }
          else { col = a * c + ( 1.0 - a ) * col; A = a + ( 1.0 - a ) * A; }
        }
        s += way * DS;
      }
      if ( A < 0.004 ) discard;
      gl_FragColor = vec4( col / A * uLight * vec3( 0.74, 0.78, 0.84 ), A );` + OUT + '}' }));          // (a shade cooler than the light on it: it is lit by the sky as well as the sun)
  mesh.name = 'collar'; mesh.renderOrder = 31; mesh.castShadow = mesh.receiveShadow = false; mesh.frustumCulled = false;
  mesh.onBeforeRender = (renderer, scene, camera) => {
    _inv.copy(mesh.matrixWorld).invert();
    const c = uniforms.uCam.value.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(_inv), t = (c.x - C.x0) / C.len;
    uniforms.uInside.value = t > -0.01 && t < 1.01 && Math.hypot(c.y, c.z - C.z) < R(clamp(t, 0, 1)) * 1.07 + 0.03 ? 1 : 0;
    uniforms.uSunM.value.copy(U.uSunV.value).transformDirection(camera.matrixWorld).transformDirection(_inv);
    const up = _up3.set(0, 1, 0).transformDirection(_inv), l = Math.hypot(up.y, up.z); if (l > 0.2) uniforms.uUpM.value.set(up.y / l, up.z / l);          // which way is up, seen along the axis (kept as it was while the aircraft points straight up or down)
  };
  return mesh;
}
