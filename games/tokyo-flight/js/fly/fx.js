// fx.js — what the air shows round a jet: the heat behind its engines, vapour over its wings, smoke from its tyres.
//
//   heat     Hot gas leaves each jet pipe and is followed as it slows, spreads, cools and (when the aircraft is slow)
//            rises: a few dozen parcels a pipe. Each bends what is seen through it, as hot air does: the picture
//            behind is copied and drawn again through the parcels, displaced by a moving noise. Stronger with thrust.
//   glow     The pipe's deep metal shows red only with the engine well up (heatOf): nothing at idle or in the cruise.
//   vapour   Pulled hard, a wing's suction drops the air over it below its dew point: a sheet of cloud stands on the
//            top of the wing, and a thread trails from each tip. How readily depends on how damp the air is.
//   collar   Fast and in damp air, a ring of cloud stands round the aircraft behind its thickest part. (On a real
//            aircraft that takes nearly the speed of sound, which neither of these reaches: here it comes in near
//            each one's own top speed, because it was asked for.)
//   smoke    The wheels are standing still when they meet the runway: for the instant it takes them to spin up they
//            skid, and the rubber burns off as blue-white smoke, left behind in the wind. Hard braking makes a little.
//            Off the runway there is no smoke: a little dust.
// The sheet and the collar are meshes on the aircraft (the sheet is laid over the wing's own top surface, read from
// the model, so it fits either aircraft and turns with the AD-1's wing). Parcels, smoke and threads are in the world.
// Everything is drawn after the aircraft, in its pass: `draw(renderer, camera)`.
import * as THREE from 'three';

const clamp = THREE.MathUtils.clamp;
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
// how red the pipe's metal shows for a given engine speed (0..1): none below 55%, all of it flat out
export const heatOf = (spool) => 0.012 + 0.50 * Math.pow(sstep(0.55, 1.0, spool), 1.5);

const NOISE = /* glsl */`
float fh(vec3 p){ p = fract(p * 0.3183099 + vec3(0.1, 0.2, 0.3)); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float fn(vec3 x){ vec3 i = floor(x), u = fract(x); u = u * u * (3.0 - 2.0 * u);
  return mix(mix(mix(fh(i), fh(i + vec3(1,0,0)), u.x), mix(fh(i + vec3(0,1,0)), fh(i + vec3(1,1,0)), u.x), u.y),
             mix(mix(fh(i + vec3(0,0,1)), fh(i + vec3(1,0,1)), u.x), mix(fh(i + vec3(0,1,1)), fh(i + vec3(1,1,1)), u.x), u.y), u.z); }
float ff(vec3 p){ return 0.5 * fn(p) + 0.3 * fn(p * 2.1 + 7.0) + 0.2 * fn(p * 4.3 + 3.0); }`;
const OUT = /* glsl */`
  #include <tonemapping_fragment>
  #include <colorspace_fragment>`;
// where each aircraft's collar stands (model axes: x aft, z up): centre line height, where it starts, its length, its radii
const COLLAR = { jet: { z: 1.20, x0: 2.25, len: 2.0, r0: 0.75, r1: 2.7 }, ad1: { z: 0.56, x0: 4.7, len: 2.2, r0: 0.6, r1: 2.6 } };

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
const SPRITE_V = /* glsl */`
  attribute vec3 iPos; attribute vec4 iPar; varying vec2 vUv; varying vec4 vPar; varying float vPx; uniform float uPxScale;
  void main(){ vUv = position.xy; vPar = iPar; vec4 mv = viewMatrix * vec4( iPos, 1.0 );
    float c = cos( iPar.z * 6.2832 ), s = sin( iPar.z * 6.2832 );
    mv.xy += mat2( c, - s, s, c ) * position.xy * iPar.x; vPx = iPar.x * uPxScale / max( - mv.z, 0.05 );
    gl_Position = projectionMatrix * mv; }`;

// a thread of vapour left behind a wing tip: a strip that always faces the camera
class Thread {
  constructor(material, max = 64) {
    this.max = max; this.nodes = []; this.pos = new Float32Array(max * 6); this.par = new Float32Array(max * 4);
    const g = new THREE.BufferGeometry(), idx = [];
    for (let i = 0; i < max - 1; i++) idx.push(2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 1, 2 * i + 3, 2 * i + 2);
    this.aPos = new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage); this.aPar = new THREE.BufferAttribute(this.par, 2).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.aPos); g.setAttribute('aPar', this.aPar); g.setIndex(idx); g.setDrawRange(0, 0);
    this.mesh = new THREE.Mesh(g, material); this.mesh.frustumCulled = false; this.mesh.visible = false;
    this._t = new THREE.Vector3(); this._s = new THREE.Vector3(); this._c = new THREE.Vector3();
  }
  // tip: where the wing tip is now; amt: how much vapour it is making now
  update(dt, tip, amt, wind, cam, life = 0.5) {
    const N = this.nodes;
    for (const n of N) { n.age += dt; n.p.addScaledVector(wind, dt); }
    while (N.length && N[N.length - 1].age > life) N.pop();
    if (!N.length || N[0].p.distanceToSquared(tip) > 1.4 * 1.4) { if (amt > 0.01 || N.length) N.unshift({ p: tip.clone(), a: amt * (0.55 + 0.45 * Math.random()), age: 0 }); if (N.length > this.max - 1) N.pop(); }
    if (N.length < 2 && amt < 0.01) { this.mesh.visible = false; return; }
    let k = 0;
    const put = (p, a, age, prev, next) => {
      this._t.copy(next).sub(prev); this._c.copy(cam).sub(p); this._s.crossVectors(this._t, this._c).normalize().multiplyScalar(0.05 + 1.1 * age);
      for (const sgn of [-1, 1]) { this.pos[k * 3] = p.x + this._s.x * sgn; this.pos[k * 3 + 1] = p.y + this._s.y * sgn; this.pos[k * 3 + 2] = p.z + this._s.z * sgn; this.par[k * 2] = sgn; this.par[k * 2 + 1] = a * Math.pow(Math.max(1 - age / life, 0), 1.3); k++; }
    };
    const first = N[0] ? N[0].p : tip;
    put(tip, amt, 0, first, tip);                       // the thread starts on the tip itself
    for (let i = 0; i < N.length; i++) put(N[i].p, N[i].a, N[i].age, N[Math.min(i + 1, N.length - 1)].p, i ? N[i - 1].p : tip);
    this.aPos.needsUpdate = true; this.aPar.needsUpdate = true; this.mesh.geometry.setDrawRange(0, Math.max(0, (k / 2 - 1) * 6)); this.mesh.visible = k >= 4;
  }
  clear() { this.nodes.length = 0; this.mesh.visible = false; }
  shift(M) { for (const n of this.nodes) n.p.applyMatrix4(M); }
}

// the speed (m/s) at which an aircraft's thrust and drag meet in level flight near the ground: what `fast` is measured against
export function topSpeed(S) {
  let v = 60;
  for (; v < 400; v += 1) {
    const sw = S.sweepV ? sstep(S.sweepV[0], S.sweepV[1], v) : 0, q = 0.5 * 1.225 * v * v, CL = S.mass * 9.81 / (q * S.S);
    if (q * S.S * (S.CD0 + (S.sweepCD || 0) * sw + (S.k + (S.sweepK || 0) * sw) * CL * CL) >= S.thrust * Math.max(0.55, 1 - S.lapse * v)) break;
  }
  return v;
}

export class Effects {
  // haze: whether the picture behind the engines is bent (a copy of the frame each frame: not for the weakest devices)
  constructor({ renderer, haze = true }) {
    this.renderer = renderer; this.hazeOn = haze;
    this.scene = new THREE.Scene(); this.hazeScene = new THREE.Scene();
    this.light = new THREE.Vector3(1, 1, 1); this.sunV = new THREE.Vector3(0, 1, 0);
    this.U = { uLight: { value: this.light }, uSunV: { value: this.sunV }, uTime: { value: 0 }, uPxScale: { value: 1000 } };
    this.force = {};                                  // tests: { g, fast, humid, spool } set here stand in for the real thing
    this.t = 0; this.amt = { wing: 0, tip: 0, collar: 0 }; this.humid = 0.5;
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
    // threads from the wing tips
    const thread = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: this.U, vertexShader: /* glsl */`
      attribute vec2 aPar; varying vec2 vPar; void main(){ vPar = aPar; gl_Position = projectionMatrix * viewMatrix * vec4( position, 1.0 ); }`, fragmentShader: /* glsl */`
      uniform vec3 uLight; varying vec2 vPar;
      void main(){ float a = vPar.y * pow( 1.0 - vPar.x * vPar.x, 1.5 ) * 0.5; if ( a < 0.003 ) discard; gl_FragColor = vec4( vec3( 0.94, 0.96, 0.98 ) * uLight, a );` + OUT + '}' });
    this.threads = [new Thread(thread), new Thread(thread)];
    for (const t of this.threads) { t.mesh.renderOrder = 2; this.scene.add(t.mesh); }
    // the heat behind the pipes
    this.hot = []; this.copy = null; this.rect = new THREE.Vector4(0, 0, 1, 1); this._v2 = new THREE.Vector2();
    this.hotS = new Sprites(160, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, toneMapped: false, uniforms: { ...this.U, tCopy: { value: null }, uRect: { value: this.rect } }, vertexShader: SPRITE_V, fragmentShader: NOISE + /* glsl */`
      uniform sampler2D tCopy; uniform vec4 uRect; uniform float uTime; varying vec2 vUv; varying vec4 vPar; varying float vPx;
      void main(){ float r = length( vUv ); if ( r > 1.0 ) discard;
        float fall = 1.0 - smoothstep( 0.15, 1.0, r );
        vec3 q = vec3( vUv * 2.4 + vPar.z * vec2( 17.0, 31.0 ), uTime * 7.0 + vPar.z * 9.0 );
        vec2 n = vec2( fn( q ), fn( q + 19.7 ) ) - 0.5 + 0.5 * ( vec2( fn( q * 2.7 + 3.0 ), fn( q * 2.7 + 41.0 ) ) - 0.5 );
        vec2 uv = ( gl_FragCoord.xy + n * vPar.y * fall * min( vPx, 400.0 ) * 0.24 - uRect.xy ) / uRect.zw;
        if ( uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0 ) discard;
        gl_FragColor = vec4( texture2D( tCopy, uv ).rgb, smoothstep( 0.0, 0.25, fall ) ); }` }));
    this.hazeScene.add(this.hotS.mesh);
    // the glow of the gas in each pipe's mouth, seen in the dark with the engine well up
    this.glowS = new Sprites(4, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: this.U, vertexShader: SPRITE_V, fragmentShader: /* glsl */`
      varying vec2 vUv; varying vec4 vPar;
      void main(){ float r = length( vUv ); if ( r > 1.0 ) discard; float a = pow( 1.0 - r, 2.2 ) * vPar.y; gl_FragColor = vec4( vec3( 1.0, 0.36, 0.09 ) * a, 1.0 );` + OUT + '}' }));
    this.glowS.mesh.renderOrder = 1; this.scene.add(this.glowS.mesh);
    this.model = null; this.fit = null; this.last = new THREE.Vector3(); this.had = false; this.vel = new THREE.Vector3(); this.acc = 0;
    this._a = new THREE.Vector3(); this._b = new THREE.Vector3(); this._aft = new THREE.Vector3(); this._up = new THREE.Vector3(); this._w = new THREE.Vector3();
    this.burst = []; this.nosed = true; this.paved = true;
  }

  // What is needed of one model, read from it once: where its pipes end, where its wheels and wing tips are, and the
  // sheet and collar made for it (they are its children, drawn with it).
  fitTo(m) {
    if (m.fx) return m.fx;
    const ad1 = m.model.name.startsWith('ad1'), F = { nozzles: [], wheels: [], tips: [], sheet: null, collar: null, ad1 };
    const wing = []; let pipe = [];
    m.model.traverse((o) => { if (!o.isMesh || o.isShadowProxy) return; if (o.name === (ad1 ? 'AD1Wing:wing' : 'KatyPaintWing')) wing.push(o); if (o.name === 'AD1Bronze') pipe.push(o); });
    if (ad1) {
      for (const o of pipe) { const p = o.geometry.attributes.position; for (const sgn of [-1, 1]) { let x = -1e9, y = 0, z0 = 1e9, z1 = -1e9, n = 0; for (let i = 0; i < p.count; i++) if (p.getY(i) * sgn > 0) { x = Math.max(x, p.getX(i)); y += p.getY(i); z0 = Math.min(z0, p.getZ(i)); z1 = Math.max(z1, p.getZ(i)); n++; } if (n) F.nozzles.push({ p: new THREE.Vector3(x, y / n, (z0 + z1) / 2), r: (z1 - z0) / 2 }); } }
    } else F.nozzles.push({ p: new THREE.Vector3(4.60, 0, 1.198), r: 0.073 });
    for (const k of ['wheel_L', 'wheel_R', 'wheel_N']) if (m.parts[k]) F.wheels.push({ part: m.parts[k], r: m.parts[k].radius || 0.15, nose: k === 'wheel_N' });
    if (wing.length) { const S = buildSheet(wing, this.U); if (S) { F.sheet = S.mesh; F.sheetU = S.uniforms; F.tips = S.tips; } }
    const C = COLLAR[ad1 ? 'ad1' : 'jet']; F.collar = buildCollar(C, this.U); F.collarU = F.collar.material.uniforms; m.model.add(F.collar);
    for (const o of [F.sheet, F.collar]) if (o) { o.layers.set(1); o.visible = false; }
    return (m.fx = F);
  }

  // dt seconds on. S: { jet (the holder flown), spool 0..1, g, speed (m/s through the air), top (its top speed, m/s),
  // gMax, onGround, brake 0..1, pitch (degrees), wind (Vector3, m/s), humid 0..1, camera }
  update(dt, S) {
    const J = S.jet, m = J && J.active; if (!m || dt <= 0) return;
    this.t += dt; this.U.uTime.value = this.t;
    const F = this.fitTo(m), X = this.force, M = m.model.matrixWorld;
    if (this.model !== m) { if (this.fit) for (const o of [this.fit.sheet, this.fit.collar]) if (o) o.visible = false; this.model = m; this.fit = F; this.clear(); }
    // how the aircraft is moving through the world (from where it was: it is flown by more than one thing)
    const here = this._a.setFromMatrixPosition(J.root.matrixWorld);
    if (this.had && here.distanceToSquared(this.last) < 250 * 250) this.vel.copy(here).sub(this.last).multiplyScalar(1 / dt); else { this.vel.set(0, 0, 0); this.clear(); }
    this.last.copy(here); this.had = true;
    const wind = S.wind || this._w.set(0, 0, 0), spool = X.spool ?? S.spool ?? 0, g = X.g ?? S.g ?? 1, speed = X.speed ?? S.speed ?? this.vel.length();
    this.humid = X.humid ?? S.humid ?? 0.5; if (X.onGround !== undefined) S = { ...S, onGround: X.onGround };
    const aft = this._aft.set(1, 0, 0).transformDirection(M), up = this._up.set(0, 0, 1).transformDirection(M);
    // ---- vapour: how much of each, eased so that it gathers and clears rather than switching
    const gMax = S.gMax || 6, q = sstep(45, 85, speed), damp = Math.pow(this.humid, 0.8);
    const want = { wing: sstep(0.46 * gMax, 0.82 * gMax, g) * q * damp, tip: sstep(0.30 * gMax, 0.66 * gMax, g) * q * damp,
      collar: X.fast ?? clamp(sstep(0.92 * (S.top || 150), 1.07 * (S.top || 150), speed) * damp + 0.35 * sstep(0.6 * gMax, 0.95 * gMax, g) * sstep(0.8 * (S.top || 150), 1.0 * (S.top || 150), speed), 0, 1) };
    for (const k in want) this.amt[k] += (want[k] - this.amt[k]) * (1 - Math.exp(-dt / (want[k] > this.amt[k] ? 0.18 : 0.42)));
    if (F.sheet) { F.sheet.visible = this.amt.wing > 0.01; F.sheetU.uAmt.value = this.amt.wing; F.sheetU.uFlow.value += dt * clamp(speed, 20, 200) * 0.09; }
    const flick = 0.72 + 0.28 * Math.sin(this.t * 31) * Math.sin(this.t * 17.3);
    F.collar.visible = this.amt.collar > 0.01; F.collarU.uAmt.value = this.amt.collar * flick; F.collarU.uFlow.value += dt * 6;
    const cam = S.camera ? S.camera.position : here;
    for (let i = 0; i < 2; i++) { const T = F.tips[i]; if (T) this.threads[i].update(dt, this._b.copy(T.p).applyMatrix4(T.mesh.matrixWorld), this.amt.tip, wind, cam); }
    // ---- the heat: parcels leave each pipe all along the path it moved this frame
    const hotLife = 0.26 + 0.55 * (1 - sstep(10, 70, speed)), heat = 0.30 + 0.70 * spool, ve = 70 + 190 * spool;
    if (this.hazeOn && J.root.visible) {
      const rate = 64; this.acc += dt * rate; const nNew = Math.floor(this.acc); this.acc -= nNew;
      for (const Z of F.nozzles) {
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
    this.glowS.begin(); const glow = Math.pow(sstep(0.62, 1.0, spool), 2) * (0.06 + 0.94 * (S.night ?? 0));
    if (glow > 0.01) for (const Z of F.nozzles) this.glowS.put(this._b.copy(Z.p).applyMatrix4(M).addScaledVector(aft, Z.r * 0.6), Z.r * 2.6, glow * 0.8, 0, 0);
    this.glowS.end();
    // ---- smoke: the wheels' first skid, the nose wheel's a moment after, and hard braking
    const gs = Math.hypot(this.vel.x, this.vel.z);
    const puff = (W, n, amount) => { const c = W.part.pivot.getWorldPosition(this._b).addScaledVector(up, -W.r * 0.9);
      for (let k = 0; k < n; k++) this.smoke.push({ p: c.clone().addScaledVector(this.vel, -Math.random() * dt), v: new THREE.Vector3(this.vel.x * 0.22 + (Math.random() - 0.5) * 2.4, 0.5 + Math.random() * 1.6, this.vel.z * 0.22 + (Math.random() - 0.5) * 2.4),
        age: 0, life: 1.5 + Math.random() * 1.6, s0: 0.16 + 0.14 * Math.random(), grow: (0.55 + 0.6 * Math.random()) * (0.7 + 0.4 * amount), a: (0.13 + 0.12 * Math.random()) * Math.min(amount, 1.3), seed: Math.random() + (this.paved ? 0 : 2) }); };
    for (let i = this.burst.length - 1; i >= 0; i--) { const B = this.burst[i]; B.t -= dt; if (B.wait > 0) { B.wait -= dt; continue; }
      B.acc += dt * 80 * B.amount; const n = Math.floor(B.acc); B.acc -= n; if (n && S.onGround !== false) puff(B.W, n, B.amount); if (B.t <= 0) this.burst.splice(i, 1); }
    if (S.onGround && !this.nosed && (S.pitch ?? 0) < 2.0) { this.nosed = true; const W = F.wheels.find((w) => w.nose); if (W && gs > 12) this.burst.push({ W, t: 0.16, acc: 0, wait: 0, amount: clamp(gs / 70, 0.25, 0.7) }); }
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
  // or the first vapour does not stop to build them. (The sheet's and the collar's are the model's: fitTo before the
  // model's shaders are built, and they are built with them.)
  warm(camera) { for (const sc of [this.scene, this.hazeScene]) this.renderer.compileAsync(sc, camera).catch((e) => console.warn('precompile', e)); }
  // the wheels have just met the ground at `speed` m/s over it; `paved`: a runway (rubber smoke), or not (a little dust)
  touchdown(speed = 50, paved = true) {
    if (!this.fit) return; this.paved = paved; const amount = clamp(speed / 48, 0.35, 1.5) * (paved ? 1 : 0.6);
    for (const W of this.fit.wheels) if (!W.nose) this.burst.push({ W, t: 0.14 + 0.16 * amount, acc: 0, wait: 0, amount });
    this.nosed = false;
  }
  clear() { if (this.fit) for (const o of [this.fit.sheet, this.fit.collar]) if (o) o.visible = false;
    this.hot.length = 0; this.smoke.length = 0; this.burst.length = 0; for (const t of this.threads) t.clear(); this.amt.wing = this.amt.tip = this.amt.collar = 0; this.had = false; this.nosed = true; }
  // the world's origin has been moved (M takes old places to new)
  rebase(M) { for (const h of this.hot) h.p.applyMatrix4(M); for (const s of this.smoke) s.p.applyMatrix4(M); for (const t of this.threads) t.shift(M); this.last.applyMatrix4(M); }
  setLight(r, g, b, sunView) { this.light.set(r, g, b); if (sunView) this.sunV.copy(sunView); }

  // After the aircraft has been drawn (same camera, depth still there): the smoke and threads, then the heat, which
  // needs the finished picture: the part of the frame the parcels cover is copied, and drawn again through them.
  draw(renderer, camera) {
    const mask = camera.layers.mask, auto = renderer.autoClear; camera.layers.enableAll(); renderer.autoClear = false;
    renderer.getDrawingBufferSize(this._v2); const W = this._v2.x, H = this._v2.y;
    this.U.uPxScale.value = 0.5 * H * camera.projectionMatrix.elements[5];
    if (this.smokeS.n || this.threads[0].mesh.visible || this.threads[1].mesh.visible || this.glowS.n) renderer.render(this.scene, camera);
    if (this.hazeOn && this.hotS.n && renderer.getRenderTarget() === null) {
      // the rectangle of the screen the parcels fall in, no larger than the copy
      let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, any = false; const v = this._a, P = this.hotS.pos, Q = this.hotS.par;
      for (let i = 0; i < this.hotS.n; i++) { v.set(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]).applyMatrix4(camera.matrixWorldInverse); if (v.z > -0.05) continue;
        const r = Q[i * 4] * this.U.uPxScale.value / -v.z; v.applyMatrix4(camera.projectionMatrix); const sx = (v.x * 0.5 + 0.5) * W, sy = (v.y * 0.5 + 0.5) * H;
        x0 = Math.min(x0, sx - r * 1.3); x1 = Math.max(x1, sx + r * 1.3); y0 = Math.min(y0, sy - r * 1.3); y1 = Math.max(y1, sy + r * 1.3); any = true; }
      x0 = Math.max(0, Math.floor(x0)); y0 = Math.max(0, Math.floor(y0)); x1 = Math.min(W, Math.ceil(x1)); y1 = Math.min(H, Math.ceil(y1));
      if (any && x1 - x0 > 2 && y1 - y0 > 2) {
        const T = Math.min(1024, W, H), cw = Math.min(T, W), ch = Math.min(T, H);
        if (!this.copy || this.copy.image.width !== cw || this.copy.image.height !== ch) { this.copy?.dispose(); this.copy = new THREE.FramebufferTexture(cw, ch); this.copy.minFilter = this.copy.magFilter = THREE.LinearFilter; this.hotS.mesh.material.uniforms.tCopy.value = this.copy; }
        // (a plume wider than the copy: the copy is centred on it)
        const cx = clamp(Math.round((x0 + x1) / 2 - cw / 2), 0, W - cw), cy = clamp(Math.round((y0 + y1) / 2 - ch / 2), 0, H - ch);
        renderer.copyFramebufferToTexture(this.copy, this._v2.set(cx, cy));
        this.rect.set(cx, cy, cw, ch);
        renderer.render(this.hazeScene, camera);
      }
    }
    camera.layers.mask = mask; renderer.autoClear = auto;
  }
}

// The sheet of cloud that stands on a wing pulled hard: four thin layers laid over the wing's own top surface, which
// is read from its meshes (every point of the top, sorted into a grid by span and by how far back from the leading
// edge it is). Returns the mesh (a child of the wing, so it turns with it), its uniforms, and where the tips are.
function buildSheet(wing, U) {
  const src = wing[0], NY = 44, NX = 12, pts = [];
  for (const o of wing) { const p = o.geometry.attributes.position, nr = o.geometry.attributes.normal; for (let i = 0; i < p.count; i++) if (nr.getZ(i) > 0.3) pts.push(p.getX(i), p.getY(i), p.getZ(i)); }
  if (pts.length < 300) return null;
  let yMax = 0; for (let i = 1; i < pts.length; i += 3) yMax = Math.max(yMax, Math.abs(pts[i]));
  const bin = (y) => clamp(Math.floor((y / yMax * 0.5 + 0.5) * NY), 0, NY - 1);
  const le = new Float32Array(NY).fill(1e9), te = new Float32Array(NY).fill(-1e9);
  for (let i = 0; i < pts.length; i += 3) { const b = bin(pts[i + 1]); le[b] = Math.min(le[b], pts[i]); te[b] = Math.max(te[b], pts[i]); }
  for (let b = 0; b < NY; b++) if (le[b] > 1e8) { let k = b; while (k < NY - 1 && le[k] > 1e8) k++; if (le[k] > 1e8) { k = b; while (k > 0 && le[k] > 1e8) k--; } le[b] = le[k]; te[b] = te[k]; }
  const zs = new Float32Array(NY * (NX + 1)).fill(-1e9);
  for (let i = 0; i < pts.length; i += 3) { const b = bin(pts[i + 1]), c = clamp(Math.round((pts[i] - le[b]) / Math.max(te[b] - le[b], 0.05) * NX), 0, NX); zs[b * (NX + 1) + c] = Math.max(zs[b * (NX + 1) + c], pts[i + 2]); }
  for (let b = 0; b < NY; b++) for (let c = 0; c <= NX; c++) if (zs[b * (NX + 1) + c] < -1e8) { let best = -1e9, d = 99; for (let cc = 0; cc <= NX; cc++) { const z = zs[b * (NX + 1) + cc]; if (z > -1e8 && Math.abs(cc - c) < d) { d = Math.abs(cc - c); best = z; } } zs[b * (NX + 1) + c] = best; }
  for (let b = 0; b < NY; b++) if (zs[b * (NX + 1)] < -1e8) { let k = -1, d = 99; for (let bb = 0; bb < NY; bb++) if (zs[bb * (NX + 1)] > -1e8 && Math.abs(bb - b) < d) { d = Math.abs(bb - b); k = bb; } for (let c = 0; c <= NX; c++) zs[b * (NX + 1) + c] = k < 0 ? 0 : zs[k * (NX + 1) + c]; }
  const LAY = [0.06, 0.18, 0.34], AFT = 1.6, pos = [], par = [], idx = [];
  LAY.forEach((h, L) => { const base = pos.length / 3;
    for (let b = 0; b < NY; b++) for (let c = 0; c <= NX; c++) { const y = ((b + 0.5) / NY * 2 - 1) * yMax, ch = Math.max(te[b] - le[b], 0.05), f = AFT * c / NX, x = le[b] + ch * f;
      pos.push(x, y, zs[b * (NX + 1) + Math.min(Math.round(f * NX), NX)] + h * (0.5 + 0.9 * Math.min(f, 1.2))); par.push(L / (LAY.length - 1), ch * f, Math.abs(y) / yMax); }
    for (let b = 0; b < NY - 1; b++) for (let c = 0; c < NX; c++) { const a = base + b * (NX + 1) + c, d = a + NX + 1; idx.push(a, d, a + 1, a + 1, d, d + 1); } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aPar', new THREE.Float32BufferAttribute(par, 3)); g.setIndex(idx);
  const uniforms = { uLight: U.uLight, uAmt: { value: 0 }, uFlow: { value: 0 } };
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms, vertexShader: /* glsl */`
    attribute vec3 aPar; varying vec3 vP; varying vec3 vPar; void main(){ vP = position; vPar = aPar; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }`, fragmentShader: NOISE + /* glsl */`
    uniform vec3 uLight; uniform float uAmt; uniform float uFlow; varying vec3 vP; varying vec3 vPar;
    void main(){
      // over the front of the wing, thinning aft and towards the tips; streaming back with the air
      float prof = smoothstep( 0.0, 0.07, vPar.y ) * exp( - vPar.y / 1.05 ) * ( 1.0 - 0.5 * vPar.z ) * ( 1.0 - smoothstep( 0.9, 1.0, vPar.z ) );
      float k = uAmt * prof; if ( k < 0.03 ) discard;                 // (most of the sheet, most of the time: nothing to work out)
      vec3 q = vec3( vP.x * 2.4 - uFlow, vP.y * 3.2, vPar.x * 2.2 + uFlow * 0.13 );
      float n = ff( q );
      float a = smoothstep( 0.82 - 1.6 * k, 1.0 - 1.1 * k, n ) * ( 1.0 - 0.45 * vPar.x ) * 0.70;
      if ( a < 0.004 ) discard;
      gl_FragColor = vec4( vec3( 0.93, 0.95, 0.98 ) * uLight, a );` + OUT + '}' }));
  mesh.name = 'vapour'; mesh.position.copy(src.position); mesh.renderOrder = 30; mesh.castShadow = mesh.receiveShadow = false; mesh.frustumCulled = false; src.parent.add(mesh);
  // the tips: the outermost bin each side, at the trailing edge
  const tips = [0, NY - 1].map((b) => ({ mesh, p: new THREE.Vector3(te[b] - 0.05, ((b + 0.5) / NY * 2 - 1) * yMax, zs[b * (NX + 1) + NX] ) }));
  return { mesh, uniforms, tips };
}

// The collar: a cloud standing round the aircraft behind its thickest part, sharp at its front, ragged and thin
// aft. It is built of cone shells (which face a camera at the side) and of rings across the axis (which face one
// ahead or behind); each shows most where it faces the camera, so together they read as one soft cloud from anywhere,
// and being geometry the aircraft hides what is behind it.
function buildCollar(C, U) {
  const pos = [], par = [], nor = [], idx = [], SEG = 48, RING = 9, R = (t) => C.r0 + (C.r1 - C.r0) * Math.pow(t, 0.75), rin = C.r0 * 0.45;
  for (const k of [1, 0.88, 0.76, 0.64, 0.52]) { const base = pos.length / 3;                      // shells
    for (let i = 0; i <= RING; i++) { const t = i / RING, r = Math.max(R(t) * k, rin), x = C.x0 + C.len * t;
      for (let j = 0; j <= SEG; j++) { const a = j / SEG * Math.PI * 2; pos.push(x, Math.cos(a) * r, C.z + Math.sin(a) * r); nor.push(-0.5, Math.cos(a), Math.sin(a)); par.push(t, 1 - Math.abs(k - 0.76) / 0.3, 0); } }
    for (let i = 0; i < RING; i++) for (let j = 0; j < SEG; j++) { const a = base + i * (SEG + 1) + j, d = a + SEG + 1; idx.push(a, d, a + 1, a + 1, d, d + 1); } }
  for (const t of [0.02, 0.08, 0.16, 0.26, 0.38, 0.52, 0.68, 0.86]) { const base = pos.length / 3, x = C.x0 + C.len * t;   // rings across the axis
    for (let i = 0; i <= 4; i++) { const f = i / 4, r = rin + (R(t) - rin) * f;
      for (let j = 0; j <= SEG; j++) { const a = j / SEG * Math.PI * 2; pos.push(x, Math.cos(a) * r, C.z + Math.sin(a) * r); nor.push(1, 0, 0); par.push(t, Math.sin(Math.PI * f), 1); } }
    for (let i = 0; i < 4; i++) for (let j = 0; j < SEG; j++) { const a = base + i * (SEG + 1) + j, d = a + SEG + 1; idx.push(a, d, a + 1, a + 1, d, d + 1); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('aPar', new THREE.Float32BufferAttribute(par, 3)); g.setIndex(idx);
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uLight: U.uLight, uAmt: { value: 0 }, uFlow: { value: 0 } }, vertexShader: /* glsl */`
    attribute vec3 aPar; varying vec3 vPar; varying vec3 vN; varying vec3 vV; varying vec3 vP;
    void main(){ vPar = aPar; vP = position; vec4 mv = modelViewMatrix * vec4( position, 1.0 ); vN = normalMatrix * normal; vV = - mv.xyz; gl_Position = projectionMatrix * mv; }`, fragmentShader: NOISE + /* glsl */`
    uniform vec3 uLight; uniform float uAmt; uniform float uFlow; varying vec3 vPar; varying vec3 vN; varying vec3 vV; varying vec3 vP;
    void main(){
      float face = abs( dot( normalize( vN ), normalize( vV ) ) );
      float n = ff( vec3( vP.x * 1.3 - uFlow, vP.y * 1.3, vP.z * 1.3 ) + 0.35 * fn( vP * 2.2 + uFlow * 0.4 ) );
      float body = smoothstep( 0.0, 0.05, vPar.x ) * pow( 1.0 - vPar.x, 1.3 ) * ( 0.35 + 0.65 * vPar.y );
      float a = uAmt * body * smoothstep( 0.55 - 0.40 * uAmt, 1.05 - 0.30 * uAmt, n + 0.45 * body ) * face * mix( 0.80, 1.0, vPar.z );
      if ( a < 0.004 ) discard;
      gl_FragColor = vec4( vec3( 0.94, 0.96, 0.99 ) * uLight, a );` + OUT + '}' }));
  mesh.name = 'collar'; mesh.renderOrder = 31; mesh.castShadow = mesh.receiveShadow = false; mesh.frustumCulled = false;
  return mesh;
}
