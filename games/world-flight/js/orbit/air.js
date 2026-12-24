// air.js — the Earth's air as light goes through it, for the view from space (globe.js).
//
// The real numbers: molecules (blue scatters most), haze low down, and the ozone layer (which keeps the twilight blue).
// The Earth has radius 1 here, so lengths are in Earth radii and the air is a skin 0.0157 thick. Three small tables are
// worked out once on the processor (about 50 ms) and read by the shader:
//   tSun   how much sunlight is left at a height, for a height of the sun (red, green, blue)
//   tMany  the light that has been scattered more than once
//   tSky   what the whole sky sheds on level ground, and on a cloud top, by the height of the sun
// The method is Hillaire's (2020), "A Scalable and Production Ready Sky and Atmosphere Rendering Technique".
import * as THREE from 'three';

const KM = 6371;                                           // one Earth radius
export const TOP = 1 + 100 / KM;                           // where the air is taken to end
const HR = 8 / KM, HM = 1.2 / KM;                          // how fast molecules and haze thin out with height
const RAY = [5.802e-3, 13.558e-3, 33.1e-3].map((v) => v * KM), MIE = 3.996e-3 * KM, MIEX = 8.40e-3 * KM, OZO = [0.650e-3, 1.881e-3, 0.085e-3].map((v) => v * KM);
const OZ0 = 25 / KM, OZ1 = 15 / KM, G = 0.8;
const HTOP = Math.sqrt(TOP * TOP - 1);

const SW = 96, SH = 28, MW = 24, MH = 12, KW = 40;
let made = null;

const density = (h, o) => { o[0] = Math.exp(-h / HR); o[1] = Math.exp(-h / HM); o[2] = Math.max(0, 1 - Math.abs(h - OZ0) / OZ1); return o; };

export function airTables() {
  if (made) return made;
  const d = [0, 0, 0], sun = new Float32Array(SW * SH * 3);
  // sunlight left after coming down to height h with the sun at mu (the cosine from overhead)
  for (let j = 0; j < SH; j++) {
    const rho = HTOP * (j / (SH - 1)), r = Math.sqrt(rho * rho + 1), dmin = TOP - r, dmax = rho + HTOP;
    for (let i = 0; i < SW; i++) {
      const L = dmin + (dmax - dmin) * (i / (SW - 1)), mu = L < 1e-9 ? 1 : Math.min(1, Math.max(-1, (HTOP * HTOP - rho * rho - L * L) / (2 * r * L)));
      let a = 0, b = 0, c = 0; const N = 24;
      for (let k = 0; k < N; k++) { const t = L * (k + 0.5) / N, h = Math.sqrt(r * r + t * t + 2 * r * mu * t) - 1; density(Math.max(h, 0), d); a += d[0]; b += d[1]; c += d[2]; }
      const s = L / N; for (let q = 0; q < 3; q++) sun[(j * SW + i) * 3 + q] = Math.exp(-s * (a * RAY[q] + b * MIEX + c * OZO[q]));
    }
  }
  const T = [0, 0, 0];
  const sunAt = (h, mu) => {
    const r = 1 + h, rho = Math.sqrt(Math.max(h * (2 + h), 0)), hor = -rho / r; if (mu < hor) { T[0] = T[1] = T[2] = 0; return T; }
    const L = -r * mu + Math.sqrt(Math.max(r * r * (mu * mu - 1) + TOP * TOP, 0)), dmin = TOP - r, dmax = rho + HTOP;
    const x = Math.min(Math.max((L - dmin) / (dmax - dmin), 0), 1) * (SW - 1), y = Math.min(rho / HTOP, 1) * (SH - 1), i = Math.min(SW - 2, x | 0), j = Math.min(SH - 2, y | 0), fx = x - i, fy = y - j, p = (j * SW + i) * 3;
    for (let q = 0; q < 3; q++) T[q] = (sun[p + q] * (1 - fx) + sun[p + 3 + q] * fx) * (1 - fy) + (sun[p + SW * 3 + q] * (1 - fx) + sun[p + SW * 3 + 3 + q] * fx) * fy;
    return T;
  };
  // a walk along one line of sight from height h: adds the light sent back along it (first the sun's, then what `many`
  // already knows) and, for `many` itself, how much of an even glow comes back
  const walk = (h0, mu, mus, nu, N, out, many) => {
    const r0 = 1 + h0, disc = r0 * r0 * (mu * mu - 1) + 1, hit = mu < 0 && disc > 0;
    const L = hit ? -r0 * mu - Math.sqrt(disc) : -r0 * mu + Math.sqrt(Math.max(r0 * r0 * (mu * mu - 1) + TOP * TOP, 0));
    const pr = many ? 3 / (16 * Math.PI) * (1 + nu * nu) : 1 / (4 * Math.PI), pm = many ? (1 - G * G) / (4 * Math.PI * Math.pow(1 + G * G - 2 * G * nu, 1.5)) : 1 / (4 * Math.PI);
    let ta = 1, tb = 1, tc = 1; const tt = [ta, tb, tc];
    for (let k = 0; k < N; k++) {
      const u0 = k / N, u1 = (k + 1) / N, t0 = L * u0 * u0, t1 = L * u1 * u1, t = (t0 + t1) / 2, dt = t1 - t0, r = Math.sqrt(r0 * r0 + t * t + 2 * r0 * mu * t), h = Math.max(r - 1, 0), ms = (r0 * mus + t * nu) / r;
      density(h, d); sunAt(h, ms); const m = many ? many(h, ms) : null;
      for (let q = 0; q < 3; q++) {
        const sr = d[0] * RAY[q], sm = d[1] * MIE, ext = sr + d[1] * MIEX + d[2] * OZO[q], st = Math.exp(-ext * dt), k1 = ext > 1e-9 ? (1 - st) / ext : dt;
        out[q] += tt[q] * k1 * (T[q] * (sr * pr + sm * pm) + (m ? m[q] * (sr + sm) : 0)); if (!many) out[3 + q] += tt[q] * k1 * (sr + sm); tt[q] *= st;
      }
    }
    if (hit) { const nx = (r0 * mus + L * nu); sunAt(0, nx); for (let q = 0; q < 3; q++) out[q] += tt[q] * T[q] * Math.max(nx, 0) * (many ? 0 : 0.3 / Math.PI); }
  };
  const many = new Float32Array(MW * MH * 3), acc = [0, 0, 0, 0, 0, 0];
  for (let j = 0; j < MH; j++) for (let i = 0; i < MW; i++) {
    const mus = (i / (MW - 1)) * 2 - 1, h = Math.pow(j / (MH - 1), 2) * (TOP - 1) * 0.999 + 1e-6, sm = Math.sqrt(Math.max(1 - mus * mus, 0)); acc.fill(0);
    const NA = 5, NB = 4;
    for (let a = 0; a < NA; a++) for (let b = 0; b < NB; b++) { const mu = 1 - 2 * (a + 0.5) / NA, sn = Math.sqrt(1 - mu * mu), nu = mu * mus + sn * sm * Math.cos((b + 0.5) / NB * Math.PI); walk(h, mu, mus, nu, 12, acc, null); }
    for (let q = 0; q < 3; q++) many[(j * MW + i) * 3 + q] = (acc[q] / (NA * NB)) / (1 - Math.min(acc[3 + q] / (NA * NB), 0.95));
  }
  const M = [0, 0, 0], manyAt = (h, mu) => {
    const x = Math.min(Math.max(mu * 0.5 + 0.5, 0), 1) * (MW - 1), y = Math.sqrt(Math.min(h / (TOP - 1), 1)) * (MH - 1), i = Math.min(MW - 2, x | 0), j = Math.min(MH - 2, y | 0), fx = x - i, fy = y - j, p = (j * MW + i) * 3;
    for (let q = 0; q < 3; q++) M[q] = (many[p + q] * (1 - fx) + many[p + 3 + q] * fx) * (1 - fy) + (many[p + MW * 3 + q] * (1 - fx) + many[p + MW * 3 + 3 + q] * fx) * fy;
    return M;
  };
  // the sky's own light on something level: row 0 at the sea, row 1 at 7 km
  const sky = new Float32Array(KW * 2 * 3);
  for (let j = 0; j < 2; j++) for (let i = 0; i < KW; i++) {
    const mus = (i / (KW - 1)) * 1.3 - 0.3, sm = Math.sqrt(Math.max(1 - mus * mus, 0)); acc.fill(0); const NA = 4, NB = 5;
    for (let a = 0; a < NA; a++) for (let b = 0; b < NB; b++) { const mu = Math.sqrt((a + 0.5) / NA), sn = Math.sqrt(1 - mu * mu); walk(j ? 7 / KM : 1e-5, mu, mus, mu * mus + sn * sm * Math.cos((b + 0.5) / NB * Math.PI), 14, acc, manyAt); }
    for (let q = 0; q < 3; q++) sky[(j * KW + i) * 3 + q] = acc[q] / (NA * NB) * Math.PI;                 // (spread evenly over the cosine, so the mean times pi is the light received)
  }
  const tex = (a, w, h) => {
    const p = new Uint16Array(w * h * 4); for (let i = 0; i < w * h; i++) { for (let q = 0; q < 3; q++) p[i * 4 + q] = THREE.DataUtils.toHalfFloat(a[i * 3 + q]); p[i * 4 + 3] = 15360; }
    const t = new THREE.DataTexture(p, w, h, THREE.RGBAFormat, THREE.HalfFloatType); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
  };
  made = { tSun: { value: tex(sun, SW, SH) }, tMany: { value: tex(many, MW, MH) }, tSky: { value: tex(sky, KW, 2) } };
  return made;
}

const f = (v) => { const s = String(+v.toPrecision(7)); return /[.e]/.test(s) ? s : s + '.0'; }, v3 = (a) => `vec3( ${a.map(f).join(', ')} )`;
export const AIR_GLSL = /* glsl */`
uniform sampler2D tSun, tMany, tSky;
const float TOP = ${f(TOP)}, HTOP = ${f(HTOP)};
const vec3 RAY = ${v3(RAY)}, OZO = ${v3(OZO)};
const float MIE = ${f(MIE)}, MIEX = ${f(MIEX)};
// sunlight left at height h, the sun at mu; it goes out over the width of the sun's disc as the sun sets there
vec3 sunAt( float h, float mu ) {
  float r = 1.0 + h, rho = sqrt( max( h * ( 2.0 + h ), 0.0 ) ), hor = - rho / r, m = max( mu, hor );
  float L = - r * m + sqrt( max( r * r * ( m * m - 1.0 ) + TOP * TOP, 0.0 ) ), dmin = TOP - r, dmax = rho + HTOP;
  vec2 uv = vec2( clamp( ( L - dmin ) / ( dmax - dmin ), 0.0, 1.0 ), min( rho / HTOP, 1.0 ) );
  return textureLod( tSun, ( uv * vec2( ${SW - 1}.0, ${SH - 1}.0 ) + 0.5 ) / vec2( ${SW}.0, ${SH}.0 ), 0.0 ).rgb * smoothstep( -0.0055, 0.0055, mu - hor );
}
vec3 manyAt( float h, float mu ) {
  vec2 uv = vec2( mu * 0.5 + 0.5, sqrt( clamp( h / ( TOP - 1.0 ), 0.0, 1.0 ) ) );
  return textureLod( tMany, ( uv * vec2( ${MW - 1}.0, ${MH - 1}.0 ) + 0.5 ) / vec2( ${MW}.0, ${MH}.0 ), 0.0 ).rgb;
}
vec3 skyAt( float mu, float up ) { return textureLod( tSky, vec2( ( clamp( ( mu + 0.3 ) / 1.3, 0.0, 1.0 ) * ${KW - 1}.0 + 0.5 ) / ${KW}.0, up * 0.5 + 0.25 ), 0.0 ).rgb; }
// The air along a line of sight, from t0 to t1. c0: the camera's distance from the middle squared, less one; b: how the
// ray leans away from the middle (its product with the camera's place); cs: the camera's place along the sun's
// direction; nu: the ray's own lean to the sun. ground: it ends on the Earth (the steps close up towards the ground),
// else it passes by (they close up towards the place nearest the Earth). Gives the light added and what gets through.
void air( float c0, float b, float cs, float nu, float t0, float t1, bool ground, out vec3 L, out vec3 T ) {
  L = vec3( 0.0 ); T = vec3( 1.0 );
  float pr = 0.0596831 * ( 1.0 + nu * nu ), g = ${f(G)}, pm = ${f((1 - G * G) / (4 * Math.PI))} / pow( max( 1.0 + g * g - 2.0 * g * nu, 1e-4 ), 1.5 );
  float mid = ground ? t1 : clamp( - b, t0, t1 ), prev = t0;
  for ( int i = 1; i <= AIR_N; i ++ ) {
    float u = float( i ) / float( AIR_N ), t;
    if ( ground ) t = t1 - ( t1 - t0 ) * ( 1.0 - u ) * ( 1.0 - u );
    else { float s = u * 2.0 - 1.0; t = s < 0.0 ? mid - ( mid - t0 ) * s * s : mid + ( t1 - mid ) * s * s; }
    float dt = t - prev, m = ( t + prev ) * 0.5; prev = t;
    float q = c0 + m * ( 2.0 * b + m ), h = max( q / ( 1.0 + sqrt( 1.0 + q ) ), 0.0 ), mu = ( cs + m * nu ) / ( 1.0 + h );
    float dr = exp( - h * ${f(1 / HR)} ), dm = exp( - h * ${f(1 / HM)} ), dz = max( 0.0, 1.0 - abs( h - ${f(OZ0)} ) * ${f(1 / OZ1)} );
    vec3 sr = RAY * dr, ext = sr + MIEX * dm + OZO * dz, st = exp( - ext * dt );
    vec3 S = sunAt( h, mu ) * ( sr * pr + MIE * dm * pm ) + manyAt( h, mu ) * ( sr + MIE * dm );
    L += T * S * ( 1.0 - st ) / max( ext, vec3( 1e-6 ) ); T *= st;
  }
}`;
