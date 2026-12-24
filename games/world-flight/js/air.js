// air.js — the air itself: how sunlight is scattered by the gas, the haze and the ozone, from the sea to 60 km up.
//
// The method is Hillaire's (2020). What light loses on its way through the air (`depth`) and the light that has been
// scattered more than once (`multi`) depend only on height and the sun's height, so they are worked out once, here, and
// kept as two small pictures. From them a third is drawn on the graphics card whenever the sun, the height or the haze
// has changed: the sky in every direction, and the light the air adds in front of a point, by direction and distance.
// Every surface, the sky dome and the clouds read that one picture, so haze, sky and light always belong together.
//
// The colours. Three bands stand in for the whole spectrum, and three single wavelengths give too pure a blue. These
// numbers are fitted to a sky worked out in 41 bands from 390 to 710 nm and seen by the CIE eye: with them the three
// bands give the same colours to within a few hundredths, from noon to a sun at 2 degrees and from the ground to 10 km.
// White is paper in the sun at 50 degrees, as a camera set to daylight has it.
import * as THREE from 'three';

export const R0 = 6371000, TOP = 60000, R1 = R0 + TOP;
export const BR = [6.676e-6, 14.044e-6, 32.36e-6];            // scattering by the gas at sea level, 1/m
export const BO = [3.976e-6, 1.776e-6, 0];                    // what ozone takes where it is thickest (25 km), 1/m
export const HUE = [0.818, 1.025, 1.313];                     // the haze's extinction by colour, times uHaze
export const SUN0 = [1.297, 1.303, 1.571];                    // sunlight above the air, where paper in the midday sun is 1
export const HR = 8000, HM = 1400, SSA = 0.97;                // the heights gas and haze thin over; how much of what haze stops it sends on
// Over the weather a trace of fine dust hangs in the still air to well above 20 km. By day it hardly shows; to somebody up
// there at sunset it is what makes the band over the horizon wide and pale, where clean gas alone gives a hard-edged spectrum.
const DUST = 2.4e-6, HD = 9000;                               // what it stops at sea level, 1/m; the height it thins over
const STD = 5.0e-5;                                           // the haze the light scattered many times is worked out with
// How the air is printed. Worked out strictly, the last degrees over the horizon come out grey-brown by day and orange
// towards the sun, more than a camera's picture has them: haze lit by haze is left short, and a camera's film and white
// balance hold the horizon near white. So by day the air is lifted where the haze is deep, and where its light is redder
// than PALE (red over blue) most of the excess goes. After sunset the green that three bands leave between the blue
// above and the yellow below is taken back, and evening keeps its reds; the more so from high up, where the whole run of
// colours stands within two degrees. tau: the haze looked through; mu: the sine of the sun's height; h: the camera's height.
const PALE = 0.70;
const printed = (c, tau, mu, h) => {
  const s = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }, day = s(0.09, 0.27, mu), eve = s(0.07, -0.03, mu), up = 1 + 0.42 * day * (1 - Math.exp(-tau)), high = s(3000, 14000, h);
  const q = Math.pow(Math.max(c[0] / Math.max(c[2] * PALE, 1e-12), 1), 0.34 * day), m = Math.sqrt(Math.max(c[0] * c[2], 0)) * 1.02, g = c[1] + (m - c[1]) * (c[1] > m ? (0.42 + 0.33 * high) * eve : 0.9 * day);
  c[0] *= up / q; c[1] = g * up; c[2] *= up * q;
  const y = 0.3 * c[0] + 0.55 * c[1] + 0.15 * c[2], w = 0.30 * high * eve; for (let k = 0; k < 3; k++) c[k] += (y - c[k]) * w; return c;
};
const N = 3, clamp = (x, a, b) => Math.min(Math.max(x, a), b);
const ozone = (h) => Math.max(0, 1 - Math.abs(h - 25000) / 15000);

/* ------------------------------------------------------------------ how much air lies between a height and space */
// Laid out as Bruneton does: the rows by height, the columns by the length of the way out, so the horizon is sharp.
const DW = 96, DH = 32, Hh = Math.sqrt(R1 * R1 - R0 * R0);
const depth = new Float32Array(DW * DH * 4);                  // gas, ozone and high dust together (r, g, b); metres of sea-level haze (a), in 10 km
function buildDepth() {
  const n = 32;
  for (let j = 0; j < DH; j++) {
    const rho = Hh * (j / (DH - 1)), r = Math.sqrt(rho * rho + R0 * R0), d0 = R1 - r, d1 = rho + Hh;
    for (let i = 0; i < DW; i++) {
      const d = d0 + (i / (DW - 1)) * (d1 - d0), mu = d < 1 ? 1 : clamp((Hh * Hh - rho * rho - d * d) / (2 * r * d), -1, 1);
      let g = 0, m = 0, o = 0, f = 0, at = 0;
      for (let s = 0; s < n; s++) {
        const e = ((s + 1) / n) ** 2 * d, t = (at + e) / 2, ds = e - at, h = Math.max(Math.sqrt(r * r + t * t + 2 * r * t * mu) - R0, 0);
        g += Math.exp(-h / HR) * ds; m += Math.exp(-h / HM) * ds; o += ozone(h) * ds; f += Math.exp(-h / HD) * ds; at = e;
      }
      const k = (j * DW + i) * 4;
      for (let c = 0; c < N; c++) depth[k + c] = BR[c] * g + BO[c] * o + DUST * f;
      depth[k + 3] = m / 1e4;
    }
  }
}
const _d = [0, 0, 0, 0];
function depthAt(h, mu, out = _d) {
  const r = R0 + clamp(h, 0, TOP - 1), rho = Math.sqrt(Math.max(r * r - R0 * R0, 0)), d = Math.max(0, -r * mu + Math.sqrt(Math.max(r * r * (mu * mu - 1) + R1 * R1, 0)));
  const x = clamp((d - (R1 - r)) / (rho + Hh - (R1 - r)), 0, 1) * (DW - 1), y = clamp(rho / Hh, 0, 1) * (DH - 1);
  const i = Math.min(x | 0, DW - 2), j = Math.min(y | 0, DH - 2), u = x - i, v = y - j, a = (j * DW + i) * 4;
  for (let c = 0; c < 4; c++) out[c] = (depth[a + c] * (1 - u) + depth[a + 4 + c] * u) * (1 - v) + (depth[a + DW * 4 + c] * (1 - u) + depth[a + DW * 4 + 4 + c] * u) * v;
  return out;
}
// how much of the sun's disc stands above the Earth's edge, seen from height h
const upSun = (h, mu) => { const e = mu + Math.sqrt(Math.max(1 - (R0 / (R0 + Math.max(h, 0))) ** 2, 0)); const t = clamp((e + 0.0055) / 0.011, 0, 1); return t * t * (3 - 2 * t); };

/* ------------------------------------------------------------------ light scattered more than once */
const MW = 24, MH = 10;                                        // the sun's height by the height in the air
const multi = new Float32Array(MW * MH * 4);
const muOf = (i) => { const x = (i / (MW - 1)) * 2 - 1; return Math.sign(x) * x * x; };       // finer about the horizon
const MZ = (j) => TOP * (j / (MH - 1)) ** 2;
function buildMulti() {
  const dirs = 20, steps = 10, D = [];
  for (let k = 0; k < dirs; k++) { const y = 1 - (2 * (k + 0.5)) / dirs, a = k * 2.399963, q = Math.sqrt(1 - y * y); D.push([q * Math.cos(a), y, q * Math.sin(a)]); }
  const L = [0, 0, 0], F = [0, 0, 0], Tv = [0, 0, 0], sd = [0, 0, 0, 0];
  for (let j = 0; j < MH; j++) for (let i = 0; i < MW; i++) {
    const h = MZ(j) + 1, r = R0 + h, ms = muOf(i), sx = Math.sqrt(1 - ms * ms);
    L.fill(0); F.fill(0);
    for (const v of D) {
      const b = r * v[1], q = b * b - r * r + R0 * R0; let len = -b + Math.sqrt(b * b - r * r + R1 * R1), hit = false;
      if (v[1] < 0 && q > 0) { len = -b - Math.sqrt(q); hit = true; }
      Tv.fill(1); let at = 0;
      for (let s = 0; s < steps; s++) {
        const e = ((s + 1) / steps) ** 2 * len, t = (at + e) / 2, ds = e - at; at = e;
        const px = v[0] * t, py = r + v[1] * t, pz = v[2] * t, rr = Math.sqrt(px * px + py * py + pz * pz), hh = Math.max(rr - R0, 0), m = (px * sx + py * ms) / rr;
        const g = Math.exp(-hh / HR), a = Math.exp(-hh / HM) * STD, o = ozone(hh), up = upSun(hh, m); depthAt(hh, m, sd);
        for (let c = 0; c < N; c++) {
          const sc = BR[c] * g + SSA * a * HUE[c], ex = BR[c] * g + a * HUE[c] + BO[c] * o, x = Math.exp(-ex * ds), w = Tv[c] * (ex > 1e-12 ? (1 - x) / ex : ds);
          L[c] += (sc * up * Math.exp(-sd[c] - sd[3] * 1e4 * STD * HUE[c]) * w) / (4 * Math.PI); F[c] += sc * w; Tv[c] *= x;
        }
      }
      if (hit) { const px = v[0] * len, py = r + v[1] * len, m = (px * sx + py * ms) / R0; if (m > 0) { depthAt(0, m, sd); for (let c = 0; c < N; c++) L[c] += Tv[c] * 0.24 * m * Math.exp(-sd[c] - sd[3] * 1e4 * STD * HUE[c]) / Math.PI; } }
    }
    const k = (j * MW + i) * 4; for (let c = 0; c < N; c++) multi[k + c] = L[c] / dirs / (1 - F[c] / dirs);
    multi[k + 3] = 1;
  }
}
const _m = [0, 0, 0];
function multiAt(h, mu, out = _m) {
  const x = (Math.sign(mu) * Math.sqrt(Math.abs(mu)) * 0.5 + 0.5) * (MW - 1), y = Math.sqrt(clamp(h / TOP, 0, 1)) * (MH - 1);
  const i = clamp(x | 0, 0, MW - 2), j = Math.min(y | 0, MH - 2), u = clamp(x - i, 0, 1), v = y - j, a = (j * MW + i) * 4;
  for (let c = 0; c < N; c++) out[c] = (multi[a + c] * (1 - u) + multi[a + 4 + c] * u) * (1 - v) + (multi[a + MW * 4 + c] * (1 - u) + multi[a + MW * 4 + 4 + c] * u) * v;
  return out;
}
buildDepth(); buildMulti();

/* ------------------------------------------------------------------ the same, asked for a single direction (for the lights) */
// The sun's light at a height, by colour, where paper in the midday sun is 1. mu: the sine of the sun's height.
export function sunlight(h, mu, haze, out = [0, 0, 0]) {
  const d = depthAt(h, mu), up = upSun(h, mu);
  for (let c = 0; c < N; c++) out[c] = up * SUN0[c] * Math.exp(-d[c] - d[3] * 1e4 * haze * HUE[c]);
  return out;
}
const _s = [0, 0, 0, 0], _q = [0, 0, 0], _T = [0, 0, 0];
export const hazePhase = (mu) => { const g = 0.55, h = 0.93, a = (3 / (8 * Math.PI)) * (1 - g * g) * (1 + mu * mu) / ((2 + g * g) * (1 + g * g - 2 * g * mu) ** 1.5), b = (1 - h * h) / (4 * Math.PI * (1 + h * h - 2 * h * mu) ** 1.5); return 0.96 * a + 0.04 * b; };
// The sky seen from height h in a direction: el its sine, az the angle from the sun's; mu the sine of the sun's height.
export function skylight(h, el, az, mu, haze, out = [0, 0, 0], steps = 24) {
  const r = R0 + Math.max(h, 1), ce = Math.sqrt(Math.max(1 - el * el, 0)), cs = Math.sqrt(Math.max(1 - mu * mu, 0)), nu = ce * cs * Math.cos(az) + el * mu;
  const b = r * el, q = b * b - r * r + R0 * R0; let len = -b + Math.sqrt(b * b - r * r + R1 * R1); if (el < 0 && q > 0) len = -b - Math.sqrt(q);
  const pR = (3 / (16 * Math.PI)) * (1 + nu * nu), pM = hazePhase(nu), vx = ce * Math.cos(az), vz = ce * Math.sin(az);
  out[0] = out[1] = out[2] = 0; _T.fill(1); let at = 0, hz = 0;
  for (let s = 0; s < steps; s++) {
    const e = ((s + 1) / steps) ** 2 * len, t = (at + e) / 2, ds = e - at; at = e;
    const px = vx * t, py = r + el * t, pz = vz * t, rr = Math.sqrt(px * px + py * py + pz * pz), hh = Math.max(rr - R0, 0), m = (px * cs + py * mu) / rr;
    const g = Math.exp(-hh / HR), a = Math.exp(-hh / HM) * haze, o = ozone(hh), f = DUST * Math.exp(-hh / HD), up = upSun(hh, m); depthAt(hh, m, _s); multiAt(hh, m, _q); hz += a * ds;
    for (let c = 0; c < N; c++) {
      const sR = BR[c] * g, sM = SSA * a * HUE[c], ex = sR + a * HUE[c] + f + BO[c] * o, x = Math.exp(-ex * ds), w = _T[c] * (ex > 1e-12 ? (1 - x) / ex : ds);
      out[c] += SUN0[c] * w * (up * Math.exp(-_s[c] - _s[3] * 1e4 * haze * HUE[c]) * ((sR + f) * pR + sM * pM) + (sR + f + sM) * _q[c]); _T[c] *= x;
    }
  }
  return printed(out, hz, mu, h);
}

/* ------------------------------------------------------------------ the picture on the card */
// 256 x 224: the sky (gas and many-times scattered light left, haze right, each 128 x 96), under it the light in front
// of a point, 16 distances of 32 x 32 directions (gas and many times: two rows of eight; haze: the next two).
// Haze is kept without its brightening towards the sun, which is far too sharp for a small picture and is put on where it is read.
const W = 256, H = 224, SL = 16;
export const AIR = {
  uniforms: {
    tAir: { value: null },
    uAirA: { value: new THREE.Vector4(Math.PI / 2, 60000, 1, 0) },      // the horizon's angle from straight up; the farthest distance in it; 1 = kept in 8 bits a colour; -
    uAirS: { value: new THREE.Vector2(0, 1) },                          // the sun's direction over the ground (x, z), length 1
    uGain: { value: new THREE.Color(3.3, 3.3, 3.3) },                   // the light's strength in the scene, with the camera's opening and balance in it
    uToe: { value: 0 },                                                 // how much of the darkest tones is given back (apFilm)
    uOver: { value: new THREE.Color(0, 0, 0) },                         // the light under a closed sky
    uNightZ: { value: new THREE.Color(0, 0, 0) }, uNightH: { value: new THREE.Color(0, 0, 0) },       // the night sky's own light, overhead and low down
    uSunLow: { value: new THREE.Vector4(1, 1, 1, 0) },                  // the sun's light at the ground over that at the camera, by colour; one over the camera's height
  },
};
const U = AIR.uniforms;

export const AIR_GLSL = /* glsl */`
#ifndef PI
#define PI 3.141592653589793
#endif
uniform vec4 uAirA, uSunLow;
uniform vec2 uAirS;
uniform float uToe;
uniform vec3 uGain, uOver, uNightZ, uNightH;
const vec3 AIR_BR = vec3( ${BR.map((v) => v.toExponential(4)).join(', ')} ), AIR_HUE = vec3( ${HUE.join(', ')} );
float apHazePhase( float mu ) {
  float q = 1.0 + mu * mu;
  return 0.96 * 0.119366 * 0.6975 * q / ( 2.3025 * pow( max( 1.3025 - 1.10 * mu, 1e-4 ), 1.5 ) ) + 0.04 * 0.0795775 * 0.1351 / pow( max( 1.8649 - 1.86 * mu, 1e-4 ), 1.5 );
}
#ifndef AIR_NEAR
uniform sampler2D tAir;
vec3 airTex( vec2 px ) { vec3 c = texture2D( tAir, px / vec2( ${W}.0, ${H}.0 ) ).rgb; return uAirA.z > 0.5 ? c * c * 0.5 : c; }
// where a direction is found: x by its turn from the sun, y by its height over or under the horizon (0 straight up, 0.5 the horizon, 1 straight down)
vec2 airAt( vec3 d ) {
  vec3 up = normalize( vec3( cameraPosition.x, 6371000.0, cameraPosition.z ) );
  float th = acos( clamp( dot( d, up ), - 1.0, 1.0 ) ), hz = uAirA.x;
  float c = dot( d.xz, uAirS ) / max( length( d.xz ), 1e-4 );
  float v = th < hz ? 0.5 - 0.5 * sqrt( max( 1.0 - th / hz, 0.0 ) ) : 0.5 + 0.5 * sqrt( min( ( th - hz ) / ( PI - hz ), 1.0 ) );
  return vec2( sqrt( clamp( 0.5 - 0.5 * c, 0.0, 1.0 ) ), v );
}
vec3 airSky( vec3 d ) {
  vec2 q = airAt( d );
  float x = 0.5 + q.x * 127.0, y = q.y < 0.5 ? 0.5 + q.y * 2.0 * 47.0 : 48.5 + ( q.y * 2.0 - 1.0 ) * 47.0;
  return uGain * ( airTex( vec2( x, y ) ) + airTex( vec2( x + 128.0, y ) ) * apHazePhase( dot( d, uSunDir ) ) );
}
// the light the air sends from in front of a point dist away, as if it stopped everything (the caller knows how much it stops);
// and how much longer the way through gas and haze is than a straight line between the two heights would make it
vec3 airFront( vec3 d, float dist, out vec2 longer ) {
  vec2 q = airAt( d );
  float w = pow( clamp( dist / uAirA.y, 0.0, 1.0 ), 0.33333 ) * ${SL - 1}.0, k = min( floor( w ), ${SL - 2}.0 ), f = w - k;
  vec2 p = vec2( 0.5 + q.x * 31.0, 96.5 + ( q.y < 0.5 ? q.y * 2.0 * 15.0 : 16.0 + ( q.y * 2.0 - 1.0 ) * 15.0 ) );
  vec2 a = p + vec2( mod( k, 8.0 ) * 32.0, floor( k / 8.0 ) * 32.0 ), b = p + vec2( mod( k + 1.0, 8.0 ) * 32.0, floor( ( k + 1.0 ) / 8.0 ) * 32.0 );
  const vec2 s = 1.0 / vec2( ${W}.0, ${H}.0 );
  vec4 g = mix( texture2D( tAir, a * s ), texture2D( tAir, b * s ), f ), m = mix( texture2D( tAir, ( a + vec2( 0.0, 64.0 ) ) * s ), texture2D( tAir, ( b + vec2( 0.0, 64.0 ) ) * s ), f );
  longer = 1.0 / max( vec2( g.a, m.a ), 0.02 );
  if ( uAirA.z > 0.5 ) { g *= g * 0.5; m *= m * 0.5; }
  return uGain * ( g.rgb + m.rgb * apHazePhase( dot( d, uSunDir ) ) );
}
#endif
`;

const half = (src) => { const o = new Uint16Array(src.length); for (let i = 0; i < src.length; i++) o[i] = THREE.DataUtils.toHalfFloat(src[i]); return o; };
export class Air {
  // light: the phone's share, fewer steps
  constructor(renderer, { steps = 28 } = {}) {
    this.renderer = renderer;
    const gl = renderer.getContext(), ok = !!(renderer.extensions.get('EXT_color_buffer_float') || renderer.extensions.get('EXT_color_buffer_half_float'));
    const tex = (d, w, h) => { const t = new THREE.DataTexture(half(d), w, h, THREE.RGBAFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; };
    this.rt = new THREE.WebGLRenderTarget(W, H, { type: ok ? THREE.HalfFloatType : THREE.UnsignedByteType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, generateMipmaps: false });
    U.tAir.value = this.rt.texture; U.uAirA.value.z = ok ? 0 : 1;
    this.u = { tDepth: { value: tex(depth, DW, DH) }, tMulti: { value: tex(multi, MW, MH) }, uH: { value: 0 }, uLift: { value: 0 }, uMu: { value: 1 }, uB: { value: STD }, uHM: { value: HM }, uFar: { value: 60000 }, uHz: { value: 1.57 }, uGround: { value: new THREE.Color(0.055, 0.062, 0.058) } };
    this.mat = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, uniforms: this.u, defines: { STEPS: steps, PACK: ok ? 0 : 1 },
      vertexShader: 'void main() { gl_Position = vec4( position.xy, 0.0, 1.0 ); }',
      fragmentShader: /* glsl */`
        uniform sampler2D tDepth, tMulti;
        uniform float uH, uLift, uMu, uB, uHM, uFar, uHz;
        uniform vec3 uGround;
        #define PI 3.141592653589793
        #define R0 ${R0.toFixed(1)}
        const vec3 BR = vec3( ${BR.map((v) => v.toExponential(4)).join(', ')} ), BO = vec3( ${BO.map((v) => v.toExponential(4)).join(', ')} ), HUE = vec3( ${HUE.join(', ')} ), SUN0 = vec3( ${SUN0.join(', ')} );
        // (heights are kept as heights, and (R0 + h)^2 - R0^2 as h * (2 R0 + h): numbers this large lose their metres otherwise)
        vec4 depthTo( float h, float mu ) {
          h = clamp( h, 0.0, ${TOP - 1}.0 );
          float r = R0 + h, r2 = h * ( 2.0 * R0 + h ), rho = sqrt( r2 ), Hh = ${Hh.toFixed(1)}, dm = ${TOP}.0 - h;
          float d = max( 0.0, - r * mu + sqrt( max( r * r * mu * mu + ${(Hh * Hh).toExponential(8)} - r2, 0.0 ) ) );
          vec2 q = vec2( ( d - dm ) / ( rho + Hh - dm ), rho / Hh );
          return texture2D( tDepth, ( clamp( q, 0.0, 1.0 ) * vec2( ${DW - 1}.0, ${DH - 1}.0 ) + 0.5 ) / vec2( ${DW}.0, ${DH}.0 ) );
        }
        vec3 multiAt( float h, float mu ) {
          vec2 q = vec2( sign( mu ) * sqrt( abs( mu ) ) * 0.5 + 0.5, sqrt( clamp( h / ${TOP}.0, 0.0, 1.0 ) ) );
          return texture2D( tMulti, ( q * vec2( ${MW - 1}.0, ${MH - 1}.0 ) + 0.5 ) / vec2( ${MW}.0, ${MH}.0 ) ).rgb;
        }
        float upSun( float h, float mu ) { return smoothstep( - 0.0055, 0.0055, mu + sqrt( h * ( 2.0 * R0 + h ) ) / ( R0 + h ) ); }
        // (printed, above)
        vec3 printed( vec3 c, float tau ) {
          float day = smoothstep( 0.09, 0.27, uMu ), eve = 1.0 - smoothstep( - 0.03, 0.07, uMu ), deep = 1.0 - exp( - tau ), up = 1.0 + 0.42 * day * deep, high = smoothstep( 3000.0, 14000.0, uH ), m = 1.02 * sqrt( max( c.r * c.b, 0.0 ) );
          float q = pow( max( c.r / max( c.b * ${PALE.toFixed(2)}, 1e-12 ), 1.0 ), 0.34 * day ); c.g = mix( c.g, m, c.g > m ? ( 0.42 + 0.33 * high ) * eve : 0.9 * day );
          c *= up * vec3( 1.0 / q, 1.0, q ); return mix( c, vec3( dot( c, vec3( 0.3, 0.55, 0.15 ) ) ), 0.30 * high * eve );
        }
        vec3 sunAt( float h, float mu ) {
          vec4 d = depthTo( h, mu ); if ( uLift > 1.0 ) d.a = depthTo( max( h - uLift, 0.0 ), mu ).a;
          return SUN0 * upSun( h, mu ) * exp( - d.rgb - d.a * 1e4 * uB * HUE );
        }
        void main() {
          vec2 p = gl_FragCoord.xy - 0.5; bool front = p.y > 95.5, haze; float az, v, want = 1e9;
          if ( ! front ) { haze = p.x > 127.5; az = ( haze ? p.x - 128.0 : p.x ) / 127.0; v = p.y < 47.5 ? 0.5 * p.y / 47.0 : 0.5 + 0.5 * ( p.y - 48.0 ) / 47.0; }
          else {
            p.y -= 96.0; haze = p.y > 63.5; if ( haze ) p.y -= 64.0;
            vec2 c = floor( ( p + 0.5 ) / 32.0 ), q = p - c * 32.0; az = q.x / 31.0; v = q.y < 15.5 ? 0.5 * q.y / 15.0 : 0.5 + 0.5 * ( q.y - 16.0 ) / 15.0;
            float k = ( c.x + c.y * 8.0 ) / ${SL - 1}.0; want = uFar * max( k * k * k, 1e-5 );
          }
          bool down = front ? v > 0.5 : p.y > 47.5;
          float x = down ? 2.0 * v - 1.0 : 1.0 - 2.0 * v, th = down ? uHz + x * x * ( PI - uHz ) : uHz * ( 1.0 - x * x );
          float el = cos( th ), ce = sin( th ), ca = 1.0 - 2.0 * az * az, cs = sqrt( max( 1.0 - uMu * uMu, 0.0 ) ), nu = ce * cs * ca + el * uMu;
          float r = R0 + uH, r2 = uH * ( 2.0 * R0 + uH ), b = r * el, len = - b + sqrt( max( b * b + ${(Hh * Hh).toExponential(8)} - r2, 0.0 ) );
          bool hit = false;
          if ( down ) { hit = true; len = r2 / max( - b + sqrt( max( b * b - r2, 0.0 ) ), 1e-3 ); }        // (the near root, written so that it keeps its figures)
          if ( front ) { if ( want < len ) { len = want; hit = false; } len = max( len, 1.0 ); }
          float pR = 0.0596831 * ( 1.0 + nu * nu ), at = 0.0;
          vec3 T = vec3( 1.0 ), L = vec3( 0.0 ); vec2 col = vec2( 0.0 );
          for ( int i = 0; i < STEPS; i ++ ) {
            float e = float( i + 1 ) / float( STEPS ); e = e * e * len;
            float t = 0.5 * ( at + e ), ds = e - at; at = e;
            // the height at t, and the sun's height over the horizon there
            float up2 = r2 + t * ( t + 2.0 * b ), h = max( up2 / ( R0 + sqrt( max( R0 * R0 + up2, 0.0 ) ) ), 0.0 ), m = ( t * ce * ca * cs + ( r + t * el ) * uMu ) / ( R0 + h );
            float g = exp( - h / ${HR}.0 ), a = exp( - max( h - uLift, 0.0 ) / uHM ), o = max( 0.0, 1.0 - abs( h - 25000.0 ) / 15000.0 ), f = ${DUST.toExponential(3)} * exp( - h / ${HD}.0 );
            vec3 sR = BR * g, sM = ${SSA} * uB * a * HUE, ex = sR + uB * a * HUE + f + BO * o, xx = exp( - ex * ds ), w = T * mix( ( 1.0 - xx ) / max( ex, 1e-12 ), vec3( ds ), step( ex * ds, vec3( 1e-4 ) ) ), S = sunAt( h, m );
            L += haze ? S * sM * w : ( S * ( sR + f ) * pR + SUN0 * ( sR + f + sM ) * multiAt( h, m ) ) * w;
            T *= xx; col += vec2( g, a ) * ds;
          }
          L = printed( L, uB * col.y ); vec4 c = vec4( L, 1.0 );
          if ( front ) {
            // as if the air in front stopped everything; and the ratio between a straight line's air and the true way's
            float h1 = max( ( r2 + len * ( len + 2.0 * b ) ) / ( 2.0 * R0 ), 0.0 ), lo = min( uH, h1 ), hi = max( uH, h1 ), sp = hi - lo;
            float gm = sp > 8.0 ? ${HR}.0 * ( exp( - lo / ${HR}.0 ) - exp( - hi / ${HR}.0 ) ) / sp : exp( - lo / ${HR}.0 );
            float l1 = lo - uLift, h2 = hi - uLift;
            float am = sp > 1.4 ? ( min( h2, 0.0 ) - min( l1, 0.0 ) + uHM * ( exp( - max( l1, 0.0 ) / uHM ) - exp( - max( h2, 0.0 ) / uHM ) ) ) / sp : exp( - max( l1, 0.0 ) / uHM );
            c.rgb = L / max( 1.0 - exp( - BR * col.x - uB * HUE * col.y ), 1e-6 );
            c.a = haze ? am * len / max( col.y, 1e-9 ) : gm * len / max( col.x, 1e-9 ); c.a = clamp( c.a, 0.0, 1.0 );
          } else if ( hit && ! haze ) {
            float m = ( len * ce * ca * cs + ( r + len * el ) * uMu ) / R0;
            c.rgb += T * uGround * ( sunAt( 0.0, m ) * max( m, 0.0 ) / PI + SUN0 * multiAt( 0.0, m ) * 2.0 );
          }
          #if PACK == 1
          c.rgb = sqrt( clamp( c.rgb * 2.0, 0.0, 1.0 ) );
          #endif
          gl_FragColor = c;
        }` });
    this.scene = new THREE.Scene(); this.cam = new THREE.Camera();
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    const m = new THREE.Mesh(g, this.mat); m.frustumCulled = false; this.scene.add(m);
    this.was = { h: -1, mu: 9, b: -1, lift: -1e9, hm: 0 }; this.gap = 0; this.n = 0; this.drawn = 0;
  }

  // Every frame. h: the camera's height above the sea; mu: the sine of the sun's height; b: the haze at the ground, 1/m.
  // Drawn again only when something in it has moved enough to show; every other frame it costs nothing.
  update(h, mu, b, lift, hm, dir, every = 1) {
    const w = this.was, u = this.u; h = clamp(h, 1.5, 50000);
    const q = Math.hypot(dir.x, dir.z); if (q > 1e-4) U.uAirS.value.set(dir.x / q, dir.z / q);
    if (this.n++ % every && w.b >= 0) return false;
    if (Math.abs(h - w.h) < Math.max(0.004 * h, 1.5) && Math.abs(mu - w.mu) < 0.0004 && Math.abs(b - w.b) < 0.01 * b && Math.abs(lift - w.lift) < 8 && hm === w.hm) return false;
    w.h = h; w.mu = mu; w.b = b; w.lift = lift; w.hm = hm;
    const hz = Math.PI - Math.asin(R0 / (R0 + h)), far = Math.max(60000, 1.15 * Math.sqrt(2 * R0 * h) + 30000);
    u.uH.value = h; u.uMu.value = mu; u.uB.value = b; u.uLift.value = Math.min(lift, h); u.uHM.value = hm; u.uHz.value = hz; u.uFar.value = far;
    U.uAirA.value.x = hz; U.uAirA.value.y = far;
    const R = this.renderer, was = R.getRenderTarget(), ac = R.autoClear, sh = R.shadowMap.autoUpdate; R.autoClear = false; R.shadowMap.autoUpdate = false;
    R.setRenderTarget(this.rt); R.render(this.scene, this.cam); R.setRenderTarget(was); R.autoClear = ac; R.shadowMap.autoUpdate = sh;
    this.drawn++;
    return true;
  }
}
