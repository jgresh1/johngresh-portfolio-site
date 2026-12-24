// water.js — the sea's waves for the two heavier tiers, worked out afresh each frame by the graphics card.
//
// Two squares that repeat without a seam: one 260 m across with the long waves the wind has raised, one 27 m across with
// the short ones riding on them. Each is the sum of 28 waves of a wind sea (longest and tallest downwind), every one
// running at the speed deep water gives its length, so the sea moves as a sea does and not as a sliding picture. A
// square holds the slope both ways, the height, and the mean square of the slope: seen from far off, where many waves
// share a dot of the picture, that last one says how rough the water is, and so how wide the sun's path on it.
// The ground's shader lays each square twice, turned and scaled differently, so that no repeat is seen from above.
import * as THREE from 'three';
import { ATMO } from './atmo.js';

const M = 28, SIZE = [260, 27];
export const WAVES = { tWave: { value: null }, uWaveK: { value: new THREE.Vector4(1, 1, 0, 0) } };       // what turns the long square's heights into shares of the usual height, how far a crest runs in three seconds (metres), the wind's way

export class Waves {
  constructor(renderer, n = 512) {
    this.r = renderer; this.t = 0; this.w = -1; this.dir = 0;
    const rt = this.rt = new THREE.WebGLArrayRenderTarget(n, n, 2, { type: THREE.HalfFloatType, depthBuffer: false }), t = rt.texture;
    t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; t.generateMipmaps = false; WAVES.tWave.value = t;
    this.waves = [0, 1].map(() => Array.from({ length: M }, () => new THREE.Vector4())); this.om = [new Float32Array(M), new Float32Array(M)]; this.ph = [0, 1].map(() => Float32Array.from({ length: M }, (_, i) => (i * 2.39996 * 7.1) % 6.28318));
    this.u = { uW: { value: this.waves[0] } };
    const f = new THREE.BufferGeometry(); f.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending, uniforms: this.u, vertexShader: 'out vec2 q; void main() { q = ( position.xy * 0.5 + 0.5 ) * 6.283185307; gl_Position = vec4( position.xy, 0.0, 1.0 ); }',
      // (each wave a little peaked at its crest, as water is: a second beat at half the length, by its own steepness)
      fragmentShader: `precision highp float; in vec2 q; out vec4 o; uniform vec4 uW[ ${M} ];
        void main() { vec3 s = vec3( 0.0 ); for ( int i = 0; i < ${M}; i ++ ) { vec4 w = uW[ i ]; float p = dot( w.xy, q ) + w.w, k = w.z * length( w.xy ), c = cos( p ), n = sin( p ), e = 0.22; s += vec3( w.xy * ( w.z * - ( n + 2.0 * e * sin( 2.0 * p ) ) ), w.z * ( c + e * cos( 2.0 * p ) ) ); } o = vec4( s.xy, s.z, dot( s.xy, s.xy ) ); }` });
    const mesh = new THREE.Mesh(f, m); mesh.frustumCulled = false; this.sc = new THREE.Scene(); this.sc.matrixWorldAutoUpdate = false; this.sc.add(mesh); this.cam = new THREE.Camera();
  }

  // The waves for a wind (metres a second, and the way it blows): how steep each is comes from its length and the wind.
  raise(v, dir) {
    this.w = v; this.dir = dir; let seed = 11; const R = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    const sum = [0, 0];
    for (let s = 0; s < 2; s++) {
      const L = SIZE[s], lo = s ? 0.42 : 7.5, hi = s ? 6.5 : 95;
      for (let i = 0; i < M; i++) {
        const len = hi * Math.pow(lo / hi, (i + 0.5 * R()) / M), off = (R() + R() + R() - 1.5) * (s ? 1.35 : 0.85), a = dir + off, k = L / len;
        let x = Math.round(Math.cos(a) * k), z = Math.round(Math.sin(a) * k); if (!x && !z) x = 1;
        const kk = Math.hypot(x, z), lam = L / kk, peak = 0.75 * v * v / 1.56 * 1.2 + 2;             // the longest wave this wind keeps up, metres
        const steep = 0.030 * Math.exp(-1.1 * Math.max(lam / peak - 0.6, 0)) * (s ? 0.62 + 0.03 * v : Math.min(0.25 + v * 0.085, 1.25)) * Math.pow(Math.max(Math.cos(off * 0.8), 0.05), 1.5) * (0.6 + 0.8 * R());
        const amp = steep / (2 * Math.PI / lam);                                      // metres
        this.waves[s][i].set(x, z, amp * 2 * Math.PI / L, this.ph[s][i]); this.om[s][i] = Math.sqrt(9.81 * 2 * Math.PI / lam + 7.4e-5 * Math.pow(2 * Math.PI / lam, 3));
        sum[s] += amp * amp / 2;
      }
    }
    // (heights in the square are in units of its own length over a whole turn, so that slopes come out as slopes)
    WAVES.uWaveK.value.set(SIZE[0] / 6.2831853 / Math.max(Math.sqrt(sum[0]), 0.004), 3.2 * 1.25 * Math.sqrt(0.6 * (0.58 * v * v + 2)), Math.cos(dir), Math.sin(dir));
  }

  update(clock, wind) {
    const v = Math.min(Math.max(Math.hypot(wind.x, wind.z), 1.5), 20), d = Math.atan2(wind.z, wind.x);
    if (this.w < 0 || Math.abs(v - this.w) > 0.8 || (v > 2 && Math.abs(Math.atan2(Math.sin(d - this.dir), Math.cos(d - this.dir))) > 0.4)) this.raise(this.w < 0 ? v : this.w + Math.min(Math.max(v - this.w, -0.25), 0.25), this.w < 0 ? d : this.dir + Math.min(Math.max(Math.atan2(Math.sin(d - this.dir), Math.cos(d - this.dir)), -0.04), 0.04));
    const dt = Math.min(Math.max(clock - this.t, 0), 0.25); this.t = clock;
    const r = this.r, was = r.getRenderTarget(), sh = r.shadowMap.autoUpdate, ac = r.autoClear; r.shadowMap.autoUpdate = false; r.autoClear = false;
    for (let s = 0; s < 2; s++) {
      const W = this.waves[s], P = this.ph[s], O = this.om[s]; for (let i = 0; i < M; i++) { P[i] = (P[i] - O[i] * dt) % 6.283185307; W[i].w = P[i]; }
      this.u.uW.value = W; this.rt.texture.generateMipmaps = s === 1; r.setRenderTarget(this.rt, s); r.render(this.sc, this.cam);
    }
    r.setRenderTarget(was); r.shadowMap.autoUpdate = sh; r.autoClear = ac;
  }
}

export const WATER_PARS = /* glsl */`
uniform highp sampler2DArray tWave; uniform vec4 uWaveK;
float wVar, wHigh, wFresnel, wFoamK, wOpen; vec3 wN;
// a square laid at a turn: its slopes are turned back
vec4 wLay( float layer, vec2 p, float span, float c, float s, vec2 dx, vec2 dy ) {
  mat2 m = mat2( c, s, - s, c ); vec4 v = textureGrad( tWave, vec3( m * p / span, layer ), m * dx / span, m * dy / span ); v.xy = v.xy * m; return v;
}`;
// Leaves wN (the water's lean, for what can be told apart), wVar (how rough the rest is) and wHigh (height, 1 for a common crest).
export const WATER_WAVES = /* glsl */`
    wN = vec3( 0.0, 1.0, 0.0 ); wVar = 0.002; wHigh = 0.0; wFoamK = 0.0; wOpen = 0.0;
    if ( gWater > 0.01 ) {
      vec2 wdx = dFdx( gq ), wdy = dFdy( gq ); wOpen = mix( 0.10, 1.0, smoothstep( 0.60, 0.92, gMask ) * ( 0.35 + 0.65 * gOpen ) );
      // gusts: patches a few hundred metres to a kilometre or two across where the water is rougher or smoother
      float wGu = apNoise( gq * 0.00093 + vec2( uTime * 0.004, 0.0 ) ) * 0.6 + apNoise( gq * 0.0037 - vec2( 0.0, uTime * 0.009 ) ) * 0.4; float wG = mix( 0.62, 1.30, wGu );
      // (the big waves are read on ground bent a little, and now one laying of them leads, now the other: from a few
      // kilometres up the squares would otherwise be seen standing in rows)
      vec2 wB = vec2( apNoise( gq * 0.00071 + 3.0 ), apNoise( gq * 0.00071 + 41.0 ) ), wq = gq + 230.0 * wB; float wA = smoothstep( 0.25, 0.75, apNoise( gq * 0.0021 + 19.0 ) ); vec2 wW = vec2( mix( 1.0, 0.4, wA ), mix( 0.4, 1.0, wA ) ); wW /= length( wW );
      vec4 a = wLay( 0.0, wq, 260.0, 1.0, 0.0, wdx, wdy ), b = wLay( 0.0, gq * 0.97 - 170.0 * wB.yx + 77.0, 421.0, 0.921, 0.389, wdx, wdy );
      vec4 c = wLay( 1.0, gq, 27.0, 0.956, -0.292, wdx, wdy ), d = wLay( 1.0, gq + 11.0, 43.7, 0.754, 0.656, wdx, wdy );
      vec2 lo = a.xy * wW.x + b.xy * wW.y, hi = ( c.xy + d.xy * 0.75 ) * 0.80 * mix( 0.32, 1.0, wOpen );
      wHigh = ( a.z * wW.x + b.z * wW.y ) * uWaveK.x; float vLo = max( a.w * wW.x * wW.x + b.w * wW.y * wW.y, 0.0 ), vHi = max( c.w + 0.56 * d.w, 0.0 ) * 0.64 * mix( 0.1, 1.0, wOpen );
      // The swell: long low waves from weather somewhere else, under and across the wind's own, in groups that come and go.
      // Its three lengths share no measure with the squares above, so the squares do not show through as one cloth.
      float wSw = wOpen * smoothstep( 0.5, 1.0, gOpen ) * ( 1.0 - smoothstep( 12.0, 45.0, length( wdx ) + length( wdy ) ) ); vec2 wSl = vec2( 0.0 );
      if ( wSw > 0.0 ) {
        vec2 wD = mat2( 0.545, 0.839, - 0.839, 0.545 ) * uWaveK.zw, wE = mat2( 0.921, - 0.390, 0.390, 0.921 ) * uWaveK.zw, wF = mat2( 0.848, 0.530, - 0.530, 0.848 ) * wD; float wBn = 4.0 * apNoise( gq * 0.0068 - 9.0 ); vec2 wGr = 0.35 + 1.3 * vec2( apNoise( gq * 0.0016 + 7.0 ), apNoise( gq * 0.0019 - 23.0 ) );
        wSl = wD * cos( dot( gq, wD ) * 0.0352 - uTime * 0.588 + wB.x * 11.0 + wBn ) * wGr.x + wE * cos( dot( gq, wE ) * 0.0517 - uTime * 0.712 + wB.y * 13.0 - wBn ) * wGr.y + wF * cos( dot( gq, wF ) * 0.0271 - uTime * 0.516 + 1.4 * wBn ) * ( 1.6 - wGr.x );
        wSl *= wSw * ( 0.010 + 0.022 * uSea );
      }
      vec2 s = ( lo * wOpen + hi ) * wG; wVar = max( ( vLo * wOpen * wOpen + vHi ) * wG * wG - dot( s, s ), 0.0 ) + 0.0004 + ( 0.0008 + 0.0085 * uSea ) * wOpen * wG * ( 0.22 + 0.78 * smoothstep( 40.0, 900.0, gDist ) ); s += wSl;
      // (what leans more from one dot to the next than the eye can part is roughness too: else the edge of the sun's path is a comb)
      vec2 wDs = min( abs( dFdx( s ) ) + abs( dFdy( s ) ), vec2( 0.25 ) ); wVar += 0.35 * dot( wDs, wDs );
      wN = normalize( vec3( - s.x, 1.0, - s.y ) );
    }`;
// White horses, as the lighter tiers have them (terrain.js), on the crests of these waves: foam on the crest itself, lace
// and strings, and a paler patch where a crest broke three seconds ago.
export const WATER_FOAM = /* glsl */`
    if ( gWater > 0.01 ) {
      float wWind = smoothstep( 0.40, 0.98, uSea ) * wOpen;
      if ( wWind > 0.0 && gDist < 6000.0 ) {
        float wPx = length( fwidth( gq ) ), wSeen = ( 1.0 - smoothstep( 0.8, 2.4, wPx ) ) * gWater;
        if ( wSeen > 0.0 ) {
          float wt = uTime, wGust = apNoise( gq * 0.0042 + vec2( wt * 0.011, - wt * 0.007 ) ), w0 = 0.68 + 0.115 * wHigh;
          float wLace = apFbm( gq * 1.25 + vec2( wt * 0.33, wt * 0.09 ) ), wRag = wLace * 0.7 + apNoise( gq * 7.3 - vec2( 0.0, wt * 0.8 ) ) * 0.3;
          float wTh = mix( 1.085, 0.94, wWind ) - 0.09 * ( wGust - 0.5 ), wOver = w0 + 0.24 * ( wLace - 0.47 ) - wTh;
          float wFoam = smoothstep( 0.0, 0.05, wOver ) * smoothstep( 0.34, 0.54, wRag + 1.6 * wOver );
          vec2 wp = gq + uWaveK.zw * uWaveK.y, wdx = dFdx( gq ), wdy = dFdy( gq ); float wWas = 0.68 + 0.115 * 0.80 * uWaveK.x * ( wLay( 0.0, wp, 260.0, 1.0, 0.0, wdx, wdy ).z + 0.75 * wLay( 0.0, wp + 77.0, 421.0, 0.921, 0.389, wdx, wdy ).z );
          float wSpent = smoothstep( - 0.03, 0.09, wWas + 0.24 * ( wLace - 0.47 ) - wTh ) * smoothstep( 0.30, 0.62, wRag ) * 0.7;
          diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.20, 0.30, 0.31 ), wSpent * wSeen * ( 1.0 - wFoam ) );
          diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.74, 0.78, 0.80 ), wFoam * wSeen );
          wFoamK = max( wFoam, 0.4 * wSpent ) * wSeen; wVar = mix( wVar, 0.12, wFoamK ); wN = normalize( mix( wN, vec3( 0.0, 1.0, 0.0 ), 0.7 * wFoamK ) );
        }
      }
      roughnessFactor = mix( roughnessFactor, clamp( pow( 2.0 * wVar, 0.25 ), 0.12, 1.0 ), gWater );
      normal = normalize( mix( normal, normalize( ( viewMatrix * vec4( wN, 0.0 ) ).xyz ), gWater ) );
    }`;
// The water's own colour, the light that comes back up out of it. Far out it is a dark clear blue whatever the photograph
// has there (a grey sheet, somebody else's glint); near a shore it is greener and lighter; and where the photograph shows
// a bright bottom through it, a lagoon or a sand bank, that is kept. Rivers and lakes keep the photograph's colour.
export const WATER_BODY = /* glsl */`
      float gBig = smoothstep( 0.60, 0.92, gMask ), gMpt = length( dFdx( gq ) ) / max( length( dFdx( gMuv ) * vec2( textureSize( tMask, 0 ) ) ), 1e-5 );
      float gShore = 1.0 - textureLod( tMask, gMuv, clamp( log2( 260.0 / max( gMpt, 0.01 ) ), 0.0, 8.0 ) ).r; gShore = smoothstep( 0.02, 0.5, gShore );
      vec3 gSea = mix( vec3( 0.0065, 0.0300, 0.0560 ), vec3( 0.018, 0.064, 0.072 ), gShore );`;
// the look of it: the sky (from the same tables as the dome) thrown back by the slopes seen and the ones too small to see
export const WATER_FINAL = /* glsl */`
    if ( gWater > 0.01 && uBake < 0.5 ) {
      vec3 wV = normalize( cameraPosition - vWp ); float wS = sqrt( wVar ), wC = max( dot( wN, wV ), 0.0 );
      // Bruneton's fit for how much a rough sea throws back at a slant; the slopes that face the eye are the ones seen, so what they mirror lies higher
      wC = max( wC, 0.02 ); wFresnel = 0.02 + 0.98 * pow( 1.0 - wC, 5.0 * exp( - 2.69 * wS ) ) / ( 1.0 + 22.7 * pow( wS, 1.5 ) );
      vec3 wR = reflect( - wV, wN ); wR.y = abs( wR.y ) + wS * 1.1 * ( 1.0 - wR.y * wR.y ) + 0.015; wR = normalize( wR );
      vec3 wSky = apSky( wR );
      vec3 wBody = ( reflectedLight.directDiffuse + reflectedLight.indirectDiffuse ) * ( 1.0 - wFresnel );
      // The sun's own glitter. Averaged over a dot of the picture it came out as one white sheet; it is thousands of small
      // mirrors, most dark at any instant. Near by, the crests that lean right keep it and the hollows let it go; and what is
      // brighter than white is held back, so the path has a middle and edges.
      vec3 wGl = reflectedLight.directSpecular; { float wM = max( wGl.r, max( wGl.g, wGl.b ) ), wTw = apHash( floor( gq * 9.0 ) + floor( uTime * 7.0 + 8.0 * apHash( floor( gq * 9.0 ) ) ) * 0.37 ), wNr = 1.0 - smoothstep( 25.0, 160.0, gDist );
        wGl *= mix( 1.0, 0.25 + 3.4 * wTw * wTw * wTw * wTw * wTw, 0.75 * wNr ) * 2.4 / ( 2.4 + wM ); }
      vec3 wOut = wBody + wSky * wFresnel * ( 1.0 - wFoamK ) + wGl * ( 1.0 - wFoamK );
      gl_FragColor.rgb = mix( gl_FragColor.rgb, wOut, gWater );
    }`;
