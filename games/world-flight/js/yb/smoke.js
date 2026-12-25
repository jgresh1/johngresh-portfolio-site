// smoke.js — the soot eight J35s leave near full power. Photographs of the take-offs show eight streams that close up into two dark
// bands, one a side, and hang in the air a long way back; at cruise there is none. Each band is a row of soft clouds of real size.
// How much smoke lies along a line of sight is worked out exactly, so it can be flown past, looked along and entered. (From the
// YB-49's own page, and lit here by this game's sun, sky and air.)
import * as THREE from 'three';
import { ATMO, ATMO_GLSL } from '../atmo.js';

const ss = THREE.MathUtils.smoothstep;
const PIPES = [[13.57, 10.6617, .27], [13.32, 9.6584, .25], [13.12, 8.6551, .23], [12.92, 7.6518, .21]];      // middle of each pipe's end, outer first: metres aft, to the side, up (the model's own axes)
const STREAM = [[.75, .55, .19, 1], [1.9, .75, .25, .95], [3.4, 1.0, .34, .8], [5.4, 1.4, .47, .55], [8.2, 1.9, .66, .3]];       // behind each pipe: how far, half length, half width, how dense
export const soot = (n) => ss(n, .90, .99);                       // (none at cruise: two thirds of the lever is .91)
// soft noise that repeats without a seam: 32 steps a side, a byte each
const block = () => {
  const n = 32, d = new Uint8Array(n * n * n); let h = 11; for (let i = 0; i < d.length; i++) { h = (h * 16807) % 2147483647; d[i] = h >> 9; }
  const t = new THREE.Data3DTexture(d, n, n, n); t.format = THREE.RedFormat; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.unpackAlignment = 1; t.needsUpdate = true; return t;
};
const F = 8;                                                              // numbers kept for each puff: x y z, how much, when, how far the aircraft had come, how hard the jet still blows it back, in the air or not

export class Soot {
  constructor(fx) {
    this.every = fx.fine ? .08 : .16; this.last = fx.fine ? 48 : 24; this.N = Math.ceil(this.last / this.every); this.max = this.N * 2 + 40;
    this.ring = [new Float64Array(this.N * F), new Float64Array(this.N * F)];
    const g = this.g = new THREE.InstancedBufferGeometry(), b = new THREE.BoxGeometry(2, 2, 2); g.index = b.index; g.setAttribute('position', b.attributes.position); this.at = {};
    // aC: middle, strength; aU: the way the band runs, its reach; aL: the way to the side, half width; aS: half height, where in the noise, age, how far it is held back
    for (const k of ['aC', 'aU', 'aL', 'aS']) { const a = this.at[k] = new THREE.InstancedBufferAttribute(new Float32Array(this.max * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); } g.instanceCount = 0;
    const own = { uLight: fx.U.uLight, uN: { value: block() }, uFloor: this.floor = { value: -1e4 }, uDirect: this.direct = { value: .6 } };
    this.mat = new THREE.ShaderMaterial({ name: 'yb-soot', transparent: true, depthWrite: false, side: THREE.BackSide, uniforms: { ...ATMO.uniforms, ...own },
      vertexShader: /* glsl */`attribute vec4 aC, aU, aL, aS; varying vec3 vP; flat varying vec4 fC, fU, fL, fS;
        void main(){ fC = aC; fU = aU; fL = aL; fS = aS; vec3 n = cross( aU.xyz, aL.xyz );
          vP = aC.xyz + 2.7 * ( aU.xyz * position.x * aU.w + aL.xyz * position.y * aL.w + n * position.z * aS.x );
          gl_Position = projectionMatrix * viewMatrix * vec4( vP, 1.0 );
          // each cloud lies in the depth where its middle is, never past the ends of what the lens reaches
          float z = -( viewMatrix * vec4( aC.xyz, 1.0 ) ).z - aS.w, near = projectionMatrix[3][2] / ( projectionMatrix[2][2] - 1.0 ), far = projectionMatrix[3][2] / ( projectionMatrix[2][2] + 1.0 );
          z = clamp( z, near * 1.02, far * 0.995 ); gl_Position.z = ( -projectionMatrix[2][2] * z + projectionMatrix[3][2] ) / z * gl_Position.w; }`,
      fragmentShader: /* glsl */`varying vec3 vP; flat varying vec4 fC, fU, fL, fS; uniform vec3 uLight; uniform float uFloor, uDirect; uniform highp sampler3D uN;
        ${ATMO_GLSL}
        float n3( vec3 p ){ vec3 i = floor( p ), f = p - i; f = f * f * ( 3.0 - 2.0 * f ); return textureLod( uN, ( i + f + 0.5 ) / 32.0, 0.0 ).r; }
        float ph( float x ){ float t = 1.0 / ( 1.0 + 0.3275911 * abs( x ) ), y = 1.0 - ( ( ( ( 1.061405429 * t - 1.453152027 ) * t + 1.421413741 ) * t - 0.284496736 ) * t + 0.254829592 ) * t * exp( -x * x ); return x < 0.0 ? -y : y; }
        void main(){
          vec3 V = normalize( vP - cameraPosition ), o = cameraPosition - fC.xyz, n = cross( fU.xyz, fL.xyz ), k = 1.0 / vec3( fU.w, fL.w, fS.x );
          vec3 a = vec3( dot( o, fU.xyz ), dot( o, fL.xyz ), dot( o, n ) ) * k, d = vec3( dot( V, fU.xyz ), dot( V, fL.xyz ), dot( V, n ) ) * k;
          float A = dot( d, d ), B = dot( a, d ), C = dot( a, a ), s = max( -B / A, 0.0 ); vec3 p = a + d * s; float q = max( C - B * B / A, 0.0 ); if ( q > 7.3 ) discard;
          // rolling edges: the noise moves the cloud's surface more than its middle, and is finer close by. Its grains are of fixed
          // sizes, each 2.3 times the last, in metres along the band, so that neighbouring clouds agree about them; as the band
          // widens the smallest fade out and larger ones come in. (Stretched with the cloud's own size they drew a row of bristles.)
          float r = 0.55 * ( fS.x + 0.25 ), a0 = 1.2 - log( r ) * 1.2006, w = s * 0.0011 / r; vec3 m = vec3( p.x * fU.w + fS.y - fS.z * 0.35 * r, p.y * fL.w, p.z * fS.x + fS.z * 0.12 * r ); float t = 0.0, run = inversesqrt( A );
          for ( float i = 0.0; i < 3.5; i ++ ) {
            float x = i - fract( a0 ) - 0.2, e = x + a0 - 1.2, g = exp( 0.8329 * e );
            t += ( n3( m * g + 7.0 * mod( floor( e + 0.5 ), 5.0 ) ) - 0.5 ) * 0.9 * exp( -0.55 * ( x + 0.72 ) ) * smoothstep( -1.2, -0.7, x ) * smoothstep( 2.8, 1.9, x ) * smoothstep( 1.4, 0.35, w * g * r * 2.6 )
              * sqrt( ( 1.0 + 0.25 * fS.x * g ) / ( 1.0 + 0.25 * max( run, fS.x ) * g ) );            // (looked along, a line of sight meets many grains and they even out)
          }
          t *= 1.0 + 0.3 * q; float tau = fC.w * exp( -0.5 * q + t * 1.15 ) * min( ( 7.3 - q ) * 0.45, 1.0 ) * sqrt( 1.5708 / A ) * ( 1.0 - ph( B / sqrt( 2.0 * A ) ) );
          vec3 wp = cameraPosition + V * s; tau *= smoothstep( -0.1, 0.5, wp.y - uFloor ); if ( tau < 0.0015 ) discard;
          float mu = dot( V, uSunDir ), g = 0.55, hg = 0.0796 * ( 1.0 - g * g ) / pow( 1.0 + g * g - 2.0 * g * mu, 1.5 ) + 0.03;
          // (soot is grey: under a low sun the full colour of the light made it mud)
          vec3 c = vec3( 0.097, 0.094, 0.092 ) * mix( vec3( dot( uLight, vec3( 0.25, 0.65, 0.10 ) ) ), uLight, 0.4 ) * mix( 0.8 + 0.18 * p.z, 4.7 * hg * clamp( 0.75 + 0.3 * p.z, 0.35, 1.2 ), uDirect );
          gl_FragColor = vec4( apFilm( apHazed( c, wp ) ), 1.0 - exp( -tau ) );
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` });
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 1; this.mesh.visible = false; this.mesh.matrixAutoUpdate = false; fx.scene.add(this.mesh);
    this.v = [0, 1, 2, 3, 4].map(() => new THREE.Vector3()); this.clear();
  }
  clear() { this.n = 0; this.t = 0; this.due = 0; this.run = [0, 0]; this.old = [null, null]; this.g.instanceCount = 0; this.mesh.visible = false; }
  // the world's origin has moved (M takes old places to new)
  rebase(M) { const v = this.v[0]; for (const r of this.ring) for (let i = 0; i < Math.min(this.n, this.N) * F; i += F) { v.set(r[i], r[i + 1], r[i + 2]).applyMatrix4(M); r[i] = v.x; r[i + 1] = v.y; r[i + 2] = v.z; } for (const o of this.old) if (o) o.applyMatrix4(M); }

  // once a frame. M: where the model stands; engines: eight of { n }, or none; wind m/s; speed through the air; floor: the ground's height
  tick(dt, { M, engines, wind, speed = 0, onGround = false, floor = -1e4 }) {
    const k8 = engines ? engines.map((e) => (e.lit === false ? 0 : soot(e.n))) : null, any = !!k8 && k8.some((k) => k > .004);
    if (!any && !this.n) return; this.t += dt; this.floor.value = floor; this.direct.value = .66 * Math.min(ATMO.sunLight, 1) * (1 - ATMO.uniforms.uGrey.value);
    const [e, side, back, u, l] = this.v, put = this.at, ring = this.ring, N = this.N; side.set(0, 1, 0).transformDirection(M); back.set(1, 0, 0).transformDirection(M); let o = 0;
    const how = [0, 1].map((s) => k8 ? (k8[s * 4] + k8[s * 4 + 1] + k8[s * 4 + 2] + k8[s * 4 + 3]) / 4 : 0), now = [0, 1].map((s) => new THREE.Vector3(13.23, (s ? 1 : -1) * 9.157, .24).applyMatrix4(M));
    for (let s = 0; s < 2; s++) { if (this.old[s]) this.run[s] += now[s].distanceTo(this.old[s]); this.old[s] = now[s]; }
    if (this.t >= this.due) {
      this.due = Math.max(this.due + this.every, this.t); const i = (this.n++ % N) * F;
      for (let s = 0; s < 2; s++) ring[s].set([now[s].x, now[s].y, now[s].z, how[s], this.t, this.run[s], (1 - Math.min(speed, 300) / 560) ** 2, onGround ? 0 : 1], i);
      if (!any && how[0] + how[1] === 0) { let left = false; for (const r of ring) for (let j = 0; j < Math.min(this.n, N) && !left; j++) left = r[j * F + 3] > .004 && this.t - r[j * F + 4] < this.last; if (!left) { this.clear(); return; } }
    }
    const add = (x, y, z, w, a, reach, b, wide, high, nd, age, hold) => { if (o >= this.max) return; put.aC.array.set([x, y, z, w], o * 4); put.aU.array.set([a.x, a.y, a.z, reach], o * 4); put.aL.array.set([b.x, b.y, b.z, wide], o * 4); put.aS.array.set([high, nd, age, hold], o * 4); o++; };
    // the streams straight behind the pipes, fast and dense
    if (any) for (let i = 0; i < 8; i++) {
      const S = i < 4 ? -1 : 1, p = PIPES[i < 4 ? i : 7 - i], k = k8[i]; if (k < .004) continue;
      for (const [x, r, w, h] of STREAM) { e.set(p[0] + x, S * p[1] * (1 - .012 * x) + S * .11 * x, p[2] + .01 * x).applyMatrix4(M); add(e.x, e.y, e.z, k * h * .42 / w, back, r, side, w, w, x - this.t * 210, i * 9, 0); }
    }
    // the bands: where each puff was let go, pushed back by its jet, carried by the wind, slowly sinking and spreading
    const place = (r, i) => { const a = this.t - r[i + 4], j = Math.min(Math.sqrt(300 + 3800 * r[i + 6] * a) - 17.3, 150); return [r[i] + wind.x * a, r[i + 1] - r[i + 7] * 46 * (1 - Math.exp(-a / 22)), r[i + 2] + wind.z * a, r[i + 6] > .8 ? j : j * .6, a]; };
    const have = Math.min(this.n, N);
    for (let s = 0; s < 2 && have > 1; s++) {
      const r = ring[s]; let turned = false;
      for (let q = 0; q < have; q++) {                                     // newest first
        const id = this.n - 1 - q, i = (id % N) * F, k = r[i + 3]; if (k <= .004 && turned) continue; const next = q + 1 < have ? ((id - 1) % N) * F : -1, P = place(r, i), a = P[4]; let gap0 = 0;
        if (next >= 0) { e.set(r[next] - r[i], r[next + 1] - r[i + 1], r[next + 2] - r[i + 2]); gap0 = e.length(); if (gap0 > .3) { u.copy(e).divideScalar(gap0); turned = true; } else if (!turned) u.copy(back); } else if (!turned) u.copy(back);
        if (k <= .004 || a >= this.last) continue;
        const far = P[3] + this.run[s] - r[i + 5], thin = far * Math.min(1, 30 / (far + 1)), h = Math.sqrt(.36 + .05 * thin + 1.1 * a), w = Math.sqrt(1.9 + .05 * thin + 1.5 * a);
        const gap = Math.max(next >= 0 ? gap0 + place(r, next)[3] - P[3] : 1.2, 1.2), fade = ss(far, 4, 13) * (1 - ss(a, this.last * .45, this.last)); if (fade <= .003) continue;
        const y = Math.max(P[1] + u.y * Math.min(P[3], 40), floor + h * .75); l.set(-u.z, 0, u.x); if (l.lengthSq() < 1e-6) l.copy(side); l.normalize();
        // where they crowd together every second one hands its smoke to its neighbours, then every second one of those
        const lv = Math.max(0, Math.min(4, Math.log2(Math.max(3.5, 1.7 * h) / gap))), fl = Math.floor(lv), f1 = lv - fl, step = 1 << fl; if (id % step) continue;
        const share = id % (step * 2) === 0 ? 1 : (1 - f1) / (1 + f1);
        if (share > .01) add(P[0] + u.x * P[3], y, P[2] + u.z * P[3], k * fade * share * .86 / (h * w), u, Math.max(Math.min(gap * step * (1 + f1) * .6, far * .42), .8), l, w, h, -r[i + 5] - P[3] * .15, a, Math.min(2.2 * h, far * .25));
      }
    }
    this.g.instanceCount = o; this.mesh.visible = o > 0; if (o) for (const k in put) { const a = put[k]; a.clearUpdateRanges(); a.addUpdateRange(0, o * 4); a.needsUpdate = true; }
  }
}
