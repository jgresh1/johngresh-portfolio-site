// skin.js: the surfaces of the YB-49, brought over from the inspection page of that aircraft and lit by the game.
//
// Every point carries the number of its material (a row in a table) and of the joint it hangs on, so one draw holds hundreds of parts and
// materials. Rivets and joints between sheets are worked out from lists of lines at the spot that is looked at, so they are sharp from any
// distance. The light is the game's own: these are its standard materials with `patch` (atmo.js) and `lit` (fly/skin.js) like the other
// aircraft, only what the surface is made of comes from here.
import * as THREE from 'three';
import { patch } from '../atmo.js';
import { FINE } from '../fly/finish.js';
import { lit, clearGlass, DETAIL, LAYER, DET_GLSL } from '../fly/skin.js';

const table = (d, w, h, f, t) => { const x = new THREE.DataTexture(d, w, h, f, t); x.needsUpdate = true; return x; };
const grown = (C, a, n) => { const o = new C(n); o.set(a); return o; };
/** the tables of one model: materials, the lines of its skins, and where its joints stand. */
export function tables(d, joints, soft = .0055) {
  const h = Math.ceil(d.nMats / 16), la = Math.max(1, Math.ceil(d.lines.length / 2048)), lc = Math.max(1, Math.ceil(d.bays.length / 8192)), jh = Math.ceil((joints + 1) / 64), J = new Float32Array(192 * jh * 4);
  for (let i = 0; i <= joints; i++) { const o = ((i >> 6) * 192 + (i & 63) * 3) * 4; J[o] = J[o + 5] = J[o + 10] = 1; }
  return { uSoft: { value: soft }, uMT: { value: table(grown(Float32Array, d.mats, 256 * h * 4), 256, h, THREE.RGBAFormat, THREE.FloatType) }, uSA: { value: table(grown(Float32Array, d.lines, 2048 * la), 2048, la, THREE.RedFormat, THREE.FloatType) }, uSC: { value: table(grown(Uint8Array, d.bays, 8192 * lc), 2048, lc, THREE.RGBAFormat, THREE.UnsignedByteType) }, uJT: { value: table(J, 192, jh, THREE.RGBAFormat, THREE.FloatType) } };
}
export const placeJoint = (T, i, m) => { const d = T.uJT.value.image.data, o = ((i >> 6) * 192 + (i & 63) * 3) * 4; for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) d[o + r * 4 + c] = m[c * 3 + r]; };

// where a point stands: its joint's place out of the small table, three dots a joint
const JOINT = /* glsl */`
attribute vec2 aM; uniform highp sampler2D uJT; vec4 jr0, jr1, jr2;
void jLoad(){ int i = int(aM.y + .5); ivec2 p = ivec2((i & 63) * 3, i >> 6); jr0 = texelFetch(uJT, p, 0); jr1 = texelFetch(uJT, p + ivec2(1, 0), 0); jr2 = texelFetch(uJT, p + ivec2(2, 0), 0); }
`;
/** let a finished material move with the joints */
export function jointed(mat, T, name = '') {
  const was = mat.onBeforeCompile, key = mat.customProgramCacheKey(); mat.customProgramCacheKey = () => key + '-ybj' + name;
  mat.onBeforeCompile = function (s, r) {
    was?.call(this, s, r); s.uniforms.uJT = T.uJT;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + JOINT).replace('#include <beginnormal_vertex>', 'jLoad(); vec3 objectNormal = vec3(dot(jr0.xyz, normal), dot(jr1.xyz, normal), dot(jr2.xyz, normal));')
      .replace('#include <begin_vertex>', 'jLoad(); vec3 transformed = vec3(dot(jr0, vec4(position, 1.)), dot(jr1, vec4(position, 1.)), dot(jr2, vec4(position, 1.)));');
  };
  return mat;
}

const VERT_PARS = /* glsl */`
attribute vec4 aC; uniform highp sampler2D uMT; uniform float uSoft; varying vec3 vKp; varying vec3 vKn; varying vec4 vC; flat varying vec2 vMJ;
#ifdef YB_UV
varying vec2 vDuv;
#endif
`;
// Marks (lettering, thin lines) and plates riveted on a skin are drawn nearer along the line of sight, by as much as they and what lies below may
// have been thinned apart (uSoft; pack_yb49.mjs, over.mjs).
const VERT = /* glsl */`
vKp = position; vKn = normal; vC = aC; vMJ = aM;
#ifdef YB_UV
vDuv = uv;
#endif
{ int m = int(aM.x + .5); int f = int(texelFetch(uMT, ivec2((m & 15) * 16 + 3, m >> 4), 0).a + .5); float up = (f & 4) != 0 ? 5. : float(f >> 6); if (up > 0.) { mvPosition.xyz *= 1. - min(.2, up * 1.6 * uSoft / max(length(mvPosition.xyz), .02)) - .0001 * up; gl_Position = projectionMatrix * mvPosition; } }
`;
const HEAD = /* glsl */`
uniform highp sampler2D uMT, uJT; uniform float uPipes[8], uCabin; varying vec4 vC; flat varying vec2 vMJ;
#ifdef YB_UV
varying vec2 vDuv;
#endif
vec4 uTx, uTv, uWear, uDirt, uXtra; vec3 uWearC, uDirtC, mColor, mGlow, uTint; vec2 uSkR2; float mRough, mMetal; int mFlag; mat3 jN;
uniform highp sampler2D uSA; uniform sampler2D uSC; vec4 uSkX, uSkY, uSkR; ivec3 skO; int skE = 0; vec2 skEd = vec2(9.);
void loadMat(){ int m = int(vMJ.x + .5); ivec2 o = ivec2((m & 15) * 16, m >> 4); vec4 a = texelFetch(uMT, o, 0), b = texelFetch(uMT, o + ivec2(1, 0), 0); mColor = a.rgb; mRough = a.a; mMetal = b.x; uTx = vec4(b.yzw, 0.); uTv = texelFetch(uMT, o + ivec2(2, 0), 0);
  a = texelFetch(uMT, o + ivec2(3, 0), 0); uWear = vec4(a.xyz, 0.); mFlag = int(a.a + .5); a = texelFetch(uMT, o + ivec2(4, 0), 0); b = texelFetch(uMT, o + ivec2(5, 0), 0); uWearC = a.rgb; uDirtC = b.rgb; uDirt = vec4(a.a, 1., b.a, 0.); uXtra = texelFetch(uMT, o + ivec2(6, 0), 0); a = texelFetch(uMT, o + ivec2(7, 0), 0); b = texelFetch(uMT, o + ivec2(8, 0), 0); uTint = a.rgb; uSkR2 = vec2(a.a, b.a); mGlow = b.rgb;
#ifdef YB_UV
  if ((mFlag & 1) != 0) { a = texelFetch(uMT, o + ivec2(9, 0), 0); b = texelFetch(uMT, o + ivec2(10, 0), 0); skO = ivec3(a.xyz); skE = int(b.w + .5); uSkX = vec4(b.xy, a.w, b.z); uSkY = texelFetch(uMT, o + ivec2(11, 0), 0); uSkR = texelFetch(uMT, o + ivec2(12, 0), 0); }
#endif
  int i = int(vMJ.y + .5); ivec2 p = ivec2((i & 63) * 3, i >> 6); vec4 r1 = texelFetch(uJT, p + ivec2(1, 0), 0); jN = transpose(mat3(texelFetch(uJT, p, 0).xyz, r1.xyz, texelFetch(uJT, p + ivec2(2, 0), 0).xyz));
  if ((mFlag & 32) != 0) { float y = dot(r1, vec4(vKp, 1.)), h = uPipes[y < 0. ? clamp(int((y + 11.16) / 1.0033), 0, 3) : 4 + clamp(int((y - 7.15) / 1.0033), 0, 3)]; float far = clamp((vKp.x - 3.) / 4., 0., 1.), k = exp(-2.8 * far), skin = step(4.4, vKp.x) * smoothstep(.1, .5, dot(normalize(vKn.yz + 1e-5), normalize(vKp.yz + 1e-5))); mGlow = vec3(1., .17 * mix(.45, 1., k), .022 * k) * h * h * .22 * k * (1. - .93 * skin); } }
  // A tail pipe, by the engine it belongs to: brightest and most yellow round the turbine (3 m along the engine), dull red towards its end (7 m). Its outside, a skin
  // with air on it, hardly shows. How bright it was at night is a guess.
`;
// The crew's lamps: one over the pilots' panel, one over the flight engineer's, whose corner no daylight reaches. (Lamps on goosenecks are there in the source;
// how bright they were, and that they burn by day, is a guess.)
const LAMPS = /* glsl */`
vec3 ybLamps(vec3 p, vec3 n){ if (uCabin < .01 || p.x < .7 || p.x > 5. || abs(p.y) > 1.5 || p.z < -.62 || p.z > 1.15) return vec3(0.); vec3 a = vec3(1.75, -.1, .80) - p, b = vec3(4.10, .52, .92) - p; float q = dot(a, a), r = dot(b, b);
  return vec3(1., .90, .74) * uCabin * (.07 * max(dot(n, a), 0.) * inversesqrt(q) / (.10 + q) + .95 * max(dot(n, b), 0.) * inversesqrt(r) / (.12 + r)); }
`;
// Aircraft skin: joints, flush rivets and the slight pillow of each panel, worked out from lists of lines.
// chart: a metres along the span (or the body), b a share of the local chord (chord = uSkX.x + uSkX.y * a), or metres where uSkX is (1, 0)
const SKIN_HEAD = /* glsl */`
#ifdef YB_UV
float skL(int i){ return texelFetch(uSA, ivec2(i & 2047, i >> 11), 0).r; }
vec4 skC(int i){ return texelFetch(uSC, ivec2(i & 2047, i >> 11), 0) * 255.; }
float sh1(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 sh2(vec2 p){ vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
int skFind(int o, float x, vec2 r, int n){ int i = int(skL(o + n + int(clamp((x - r.x) / (r.y - r.x), 0., .9999) * 512.))); for (int k = 0; k < 8; k++) { if (i < n - 2 && x >= skL(o + i + 1)) i++; else break; } return i; }
// one flush fastener: slope towards (perp, along), dark line round it, sheen difference
vec4 skRivet(vec2 q, float R, vec2 id, float pw, float kind){
  float fade = 1. - smoothstep(.45, 1.3, pw / R); float r = length(q); if (fade <= 0. || r > R * 3.6) return vec4(0.); vec2 n = q / max(r, 1e-6), h = sh2(id) - .5; float g = sh1(id + 3.7);
  float inn = smoothstep(R + pw * .6, R - pw * .6, r), lw = .00007 + .00006 * g, rim = lw / max(lw, pw * .8) * smoothstep(lw + pw * .8, 0., abs(r - R));
  if ((mFlag & 2) != 0) { float x = r / R; return vec4(-n * inn * min(1.5, .60 * x / sqrt(max(1.05 - x * x, .02))), (1. - inn) * exp((R - r) / (R * .30)) * .40, inn * (g - .5) * .05) * fade; }      // inside the airframe the heads stand proud and are painted over
  vec2 s = inn * h * .034 - n * inn * smoothstep(R * .6, R, r) * (.03 + .07 * (g - .3)) + n * (1. - inn) * exp(-pow((r - R) / (R * 1.25), 2.)) * .015; float dk = rim * (.50 + .35 * g), sh = inn * (g - .5) * .07;
  if (kind > .5) { float a = h.x * 9., c = cos(a), z = sin(a); vec2 t = vec2(c * q.x + z * q.y, c * q.y - z * q.x); float sw = R * .115, slot = smoothstep(sw + pw * .6, sw - pw * .6, abs(t.y)) * smoothstep(R * .97, R * .9, r); dk += slot * .8; }
  return vec4(s, dk, sh) * fade; }
// does a row of the line at distance y (kind: code) already have its fasteners here?
bool skBusy(float y, float code){ if (code < .5) return false; if (code > 2.5 && abs(y) < uSkY.w * 1.5) return true; if (code > 5.5) return false; float o = code < 1.5 ? 0. : code < 2.5 ? uSkR.x : code < 4.5 ? uSkR.y : uSkR.w, R = uSkY.w * 2.5; y = abs(y); return abs(y - o) < R || (code > 3.5 && code < 4.5 && abs(y - uSkR.z) < R); }
// a row that stops at the edge of this bay leaves out the fastener that would be cut in two there
vec4 skEnds(vec4 X, float c, int o, int st, int k, int n, int ch){ if (c < .5) return X; float E = uSkY.w * 3.; if (X.y < .5 && X.x < E && (k == 0 || abs(skC(o - st)[ch] - c) > .5)) X.y = 1.; if (X.w < .5 && X.z < E && (k >= n - 1 || abs(skC(o + st)[ch] - c) > .5)) X.w = 1.; return X; }
bool skFree(vec2 q, vec4 X, vec2 K, vec2 tc){ float e = tc.y * (tc.x * q.x - q.y); if (skBusy(X.x + e, X.y) || skBusy(X.z - e, X.w)) return false; if (K.x + K.y < .5) return true; float m = K.y > .5 ? -e : q.x, l = uSkR.z + uSkY.w * 2.6; return skEd.x - m > l && skEd.y + m > l; }
void skEdge(float code, float d, float along, vec2 id, float pw, float sgn, vec4 X, vec2 K, vec2 tc, inout vec2 g, inout float dk, inout float sh){
  if (code < .5) return; float R = uSkY.w, P = uSkY.z, w = .00042; vec4 v; vec2 q; float a;
  if (code > 2.5 && fract(code) < .1) { // a joint between two sheets: a hair-line gap, its rims eased by filing and wear
    float c = smoothstep(w + max(pw * .8, .00016), w * .2, d) * clamp(2. * w / max(pw, 2. * w), 0., 1.); dk += c * .92; g.x += sgn * -(1. - smoothstep(.0003, .0022, d)) * .34 * (1. - smoothstep(.0006, .0022, pw)); }
  float o1 = code < 1.5 ? 0. : code < 2.5 ? uSkR.x : code < 4.5 ? uSkR.y : uSkR.w, kd = code > 4.5 ? 1. : 0., p = kd > .5 ? P * 2.3 : P, rr = kd > .5 ? R * 1.05 : R;
  if (abs(d - o1) < rr * 3.6) { a = along / p; q = vec2((d - o1) * sgn, (fract(a) - .5) * p); if (skFree(q, X, K, tc)) { v = skRivet(q, rr, id + vec2(floor(a), 1.), pw, kd); g += v.xy; dk += v.z; sh += v.w; } }
  if (code > 3.5 && code < 4.5 && abs(d - uSkR.z) < R * 3.6) { a = along / P + .5; q = vec2((d - uSkR.z) * sgn, (fract(a) - .5) * P); if (skFree(q, X, K, tc)) { v = skRivet(q, R, id + vec2(floor(a), 2.), pw, 0.); g += v.xy; dk += v.z; sh += v.w; } }
  // from far off a row of rivets is only a faint line
  dk += .10 * smoothstep(.5, 1.5, pw / R) * smoothstep(R + pw, 0., abs(d - o1)) * min(1., R / pw); }
#endif
`;
const SURF = (fine) => /* glsl */`
vec3 lN = normalize(vKn) * faceDirection; vec3 slope = vec3(0.); vec4 dt = vec4(.5); vec4 gr = vec4(.5), gr2 = vec4(.5); float foot = length(fwidth(vKp)) * .6, wave = 0.;
${fine ? `{ vec3 q; gr = dTri(${LAYER.grime.toFixed(1)}, 1.37, vKp + 3.1, lN, 0., q); gr2 = dTri(${LAYER.grime.toFixed(1)}, .29, vKp.yzx, lN.yzx, 0., q); }` : ''}
bool onChart = false; float skD = 0., skS = 0., skT = 0., skF = 0.;
#ifdef YB_UV
onChart = true;
if ((mFlag & 1) != 0) { vec2 skG = vec2(0.); vec3 skA_, skB_;
  float a = vDuv.x, c = uSkX.x + uSkX.y * a, b = vDuv.y / c; int na = int(uSkX.z), nb = int(uSkX.w);
  vec2 ra = vec2(skL(skO.x), skL(skO.x + na - 1)), rb = vec2(skL(skO.y), skL(skO.y + nb - 1));
  int i = skFind(skO.x, a, ra, na), j = skFind(skO.y, b, rb, nb); float a0 = skL(skO.x + i), a1 = skL(skO.x + i + 1), b0 = skL(skO.y + j), b1 = skL(skO.y + j + 1);
  vec4 C = skC(skO.z + i + j * na); float cr = skC(skO.z + i + 1 + j * na).r, ct = skC(skO.z + i + (j + 1) * na).g;
  float pwa = fwidth(a), pwb = fwidth(b) * c, pw = max(.5 * (pwa + pwb), 1e-6), sA = b * c;
  vec2 gA2 = vec2(0.), gB2 = vec2(0.);
  if (pw < .02) {
  float t0 = uSkY.x + uSkY.y * b0, t1 = uSkY.x + uSkY.y * b1, c0 = inversesqrt(1. + t0 * t0), c1 = inversesqrt(1. + t1 * t1), y0 = (b - b0) * c, y1 = (b - b1) * c;      // the lines of one bay are not quite parallel: each has its own slope
  vec4 X = vec4(y0 * c0, C.g, -y1 * c1, ct), X0 = vec4(a - a0, C.r > 2.5 ? 6. : 0., a1 - a, cr > 2.5 ? 6. : 0.); int o = skO.z + i + j * na;
  float e0 = 0., eh = 1., eu = 0.; int en = 0, eq = 0; if (skE > 0) { e0 = skL(skE); float nn = skL(skE + 2); en = int(nn); eh = (skL(skE + 1) - e0) / (nn - 1.); eu = clamp((a - e0) / eh, 0., nn - 1.001); eq = int(eu); }
  // the sheet's two slanted edges first (the rows below stop short of them), then the four lines round this bay
  for (int e = skE > 0 ? 0 : 2; e < 6; e++) { bool far = (e & 1) == 1; float code, d, al, sg = far ? -1. : 1.; vec2 id, K, tc; vec4 Y = vec4(9., 0., 9., 0.);
    if (e < 2) { int w = skE + 3 + e * en + eq; float p = skL(w), r = skL(w + 1), be = mix(p, r, eu - float(eq)), y = (b - be) * c; d = y * sg; if (d > .2) continue;
      float t = uSkY.x + uSkY.y * be + (r - p) / eh * c, k = inversesqrt(1. + t * t); d *= k; if (far) skEd.y = d; else skEd.x = d; if (d <= 0. || d >= .06) continue; code = 4.2; al = a / k + y * t * k; id = vec2(901. + float(e), 5.); K = vec2(0.); tc = vec2(0., 1.); }
    else if (e < 4) { d = far ? a1 - a : a - a0; code = far ? cr : C.r; al = sA + uSkY.x * (far ? a - a1 : d); id = vec2(float(far ? i + 1 : i) * 17., 3.); K = vec2(0., 1.); tc = vec2(uSkY.x, c0); Y = skEnds(X, code, far ? o + 1 : o, na, j, nb - 1, 0); }
    else { float y = far ? y1 : y0, t = far ? t1 : t0, k = far ? c1 : c0; d = y * k * sg; code = far ? ct : C.g; al = a / k + y * t * k; id = vec2(float(far ? j + 1 : j) * 13., 7.); K = vec2(1., 0.); tc = vec2(t, k); Y = skEnds(X0, code, far ? o + na : o, 1, i, na - 1, 1); }
    vec2 g = vec2(0.); skEdge(code, d, al, id, pw, sg, Y, K, tc, g, skD, skS); if (e == 2 || e == 3) gA2 += g; else gB2 += g; }
  }
  skG = vec2(gA2.x + gB2.y, gA2.y + gB2.x);
  // every bay between ribs and stringers is drawn a little hollow or full
  float u = clamp((a - a0) / (a1 - a0), 0., 1.), v = clamp((b - b0) / (b1 - b0), 0., 1.), hb = sh1(vec2(i, j) + 11.), amp = uXtra.w * (hb * 1.5 - .45) * (1. - .75 * smoothstep(.02, .2, pw)); vec2 L = vec2(a1 - a0, (b1 - b0) * c);
  skG += amp * vec2(cos(3.14159 * u) * sin(3.14159 * v) / max(L.x, .05), sin(3.14159 * u) * cos(3.14159 * v) / max(L.y, .05));
  skT = (sh1(vec2(C.b, 5.)) - .5) * 1.5; skF = C.a; skG += (sh2(vec2(C.b, 21.)) - .5) * .02; vec2 off = sh2(vec2(C.b, 9.)) * 7.;
  ${fine ? `dt = texture(uDet, vec3(vec2(a, sA) / uTx.y + off, uTx.x)); vec4 dt2 = texture(uDet, vec3(vec2(a * .96 - sA * .28, sA * .96 + a * .28) / (uTx.y * 3.37) + off.yx, uTx.x)); vec2 fn = dCloser(pw, uTx.y); vec2 dg = (dt.xy + dt2.xy * (1. - fn.x)) - 1. + fn.x * .5; dt = mix(dt, dt2, .5);
  if (fn.x > .01) { vec4 d3 = textureLod(uDet, vec3(vec2(a * .92 + sA * .39, sA * .92 - a * .39) / uTx.y * 6.13 + off.yx, uTx.x), fn.y); dg = dg * (1. - .4 * fn.x) + (d3.xy * 2. - 1.) * .8 * fn.x; dt += fn.x * .45 * (d3 - .5); }
  skG += dg * uTx.z * (1. - min(1., skD));` : ''}
  // chart directions in the part's own space
  vec3 px = dFdx(vKp), py = dFdy(vKp); vec2 ux = vec2(dFdx(a), dFdx(b) * c), uy = vec2(dFdy(a), dFdy(b) * c); skA_ = px * uy.y - py * ux.y; skB_ = py * ux.x - px * uy.x; float det = sign(ux.x * uy.y - ux.y * uy.x); skA_ *= det * inversesqrt(max(dot(skA_, skA_), 1e-24)); skB_ *= det * inversesqrt(max(dot(skB_, skB_), 1e-24));
  slope = (skA_ * skG.x + skB_ * skG.y) / max(uTx.z, 1e-3); }
else { ${fine ? `dt = texture(uDet, vec3(vDuv / uTx.y, uTx.x)); vec3 px = dFdx(vKp), py = dFdy(vKp); vec2 ux = dFdx(vDuv), uy = dFdy(vDuv); vec3 Tn = px * uy.y - py * ux.y, Bn = py * ux.x - px * uy.x; float k = inversesqrt(max(max(dot(Tn, Tn), dot(Bn, Bn)), 1e-20)); vec2 s = dt.xy * 2. - 1.; slope = (Tn * s.x + Bn * s.y) * k * sign(ux.x * uy.y - ux.y * uy.x);` : ''} }
#endif
${fine ? 'if (!onChart && (mFlag & 4) == 0) dt = dTri(uTx.x, uTx.y, vKp, lN, foot, slope);' : ''}
float gA = gr.a * .6 + gr2.a * .4 - .5, tone = 1. + (dt.a - .5) * 2. * uTv.y + gA * uTv.w * .75 + (vC.w - .5) * .9;
diffuseColor.rgb *= max(tone, .05); roughnessFactor = clamp(roughnessFactor + (dt.b - .5) * 2. * uTv.x + (gr.b - .5) * uTv.z, .04, 1.);
if (uXtra.x > 0.) { float q = clamp(.5 + gA * 1.5 + (vC.z - .3) * .9, 0., 1.); vec3 hc = mix(mix(vec3(1.), vec3(1.05, .78, .46), smoothstep(.2, .5, q)), mix(vec3(.75, .5, .62), vec3(.46, .56, .86), smoothstep(.68, .86, q)), smoothstep(.45, .7, q)); diffuseColor.rgb *= mix(vec3(1.), hc, uXtra.x); }
diffuseColor.rgb *= 1. + skT * uSkR2.x + skS * .5; roughnessFactor = clamp(roughnessFactor + skT * uSkR2.y + skS, .08, 1.);
if (skF > 1.5 && skF < 2.5) { dOver(diffuseColor.rgb, metalnessFactor, vec3(.50, .51, .52) * tone, .35, .85); roughnessFactor = mix(roughnessFactor, .5, .85); }      // aluminium-painted cloth or panel
float wq = vC.y * uWear.x * .9 + (gr2.a - .5) * .30 + (gr.a - .5) * .50 + (dt.a - .5) * .62, wf = clamp(fwidth(wq) * .8, .012, .12), wr = uWear.x > 0. ? smoothstep(.60 - wf, .60 + wf, wq) * step(.02, vC.y) : 0.;      // paint does not fade away: it chips, with a sharp edge along the grain
dOver(diffuseColor.rgb, metalnessFactor, uWearC * (1. + gA * .3), uWear.y, wr); roughnessFactor = mix(roughnessFactor, uWear.z, wr);
float dq = clamp(uDirt.x * (smoothstep(.10, .85, 1. - vC.x) * 1.15 + max(gA, 0.) * .32 * uDirt.z) + vC.z * uDirt.y, 0., 1.); dq = clamp(dq * (1. + (gr2.a - .5) * .6 + (dt.a - .5) * .5), 0., 1.); dq = dq * dq * (3. - 2. * dq) * .55 + dq * .37;
dOver(diffuseColor.rgb, metalnessFactor, uDirtC, 0., dq); roughnessFactor = mix(roughnessFactor, .92, dq * .8);
{ float g = min(skD, 1.); diffuseColor.rgb *= 1. - g * .96; acOwn = 1. - g * .85; }
{ vec3 n2 = dBend(lN, slope, uTx.z * (1. - dq * .5) * (1. - wr * .6)); normal = normalize(normal + normalize(normalMatrix * (jN * n2)) - normalize(normalMatrix * (jN * lN))); }
`;
// The map of the sun's shade is 58 m wide for this aircraft, three centimetres from dot to dot. Three softens an edge with five samples that are turned
// from dot to dot of the picture, and from close by that is a pattern of dots. Here the samples stay where they are and are weighed like a tent (nine, for
// 5 x 5 dots of the map), which gives an even edge of the same width.
const SUN = ['getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] )', 'ybSun( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowBias, vDirectionalShadowCoord[ i ] )', /* glsl */`
#if defined( USE_SHADOWMAP ) && defined( SHADOWMAP_TYPE_PCF )
float ybSun( sampler2DShadow m, vec2 size, float bias, vec4 c ){ vec3 p = c.xyz / c.w; p.z += bias; if (any(lessThan(p.xy, vec2(0.))) || any(greaterThan(p, vec3(1.)))) return 1.;
  vec2 u = p.xy * size, b = floor(u + .5), f = u + .5 - b, w0 = 4. - 3. * f, w2 = 1. + 3. * f, a0 = (3. - 2. * f) / w0 - 2., a1 = (3. + f) / 7., a2 = f / w2 + 2.; b = (b - .5) / size; a0 = a0 / size + b; a1 = a1 / size + b; a2 = a2 / size + b;
  return (w0.y * (w0.x * texture(m, vec3(a0.x, a0.y, p.z)) + 7. * texture(m, vec3(a1.x, a0.y, p.z)) + w2.x * texture(m, vec3(a2.x, a0.y, p.z)))
    + 7. * (w0.x * texture(m, vec3(a0.x, a1.y, p.z)) + 7. * texture(m, vec3(a1.x, a1.y, p.z)) + w2.x * texture(m, vec3(a2.x, a1.y, p.z)))
    + w2.y * (w0.x * texture(m, vec3(a0.x, a2.y, p.z)) + 7. * texture(m, vec3(a1.x, a2.y, p.z)) + w2.x * texture(m, vec3(a2.x, a2.y, p.z)))) / 144.; }
#endif
`];
const evenShade = (m) => { const was = m.onBeforeCompile, key = m.customProgramCacheKey(); m.customProgramCacheKey = () => key + '-ybs';
  m.onBeforeCompile = function (s, r) { was.call(this, s, r); if (s.fragmentShader.includes(SUN[0])) s.fragmentShader = s.fragmentShader.replace('#include <shadowmap_pars_fragment>', '#include <shadowmap_pars_fragment>\n' + SUN[2]).replace(SUN[0], SUN[1]); }; return m; };
const SOLID = (T, lamps, uv, two) => {
  const fine = FINE.on, m = new THREE.MeshStandardMaterial({ color: 0xffffff, side: two ? THREE.DoubleSide : THREE.FrontSide }); m.name = 'yb49' + (uv ? '-skin' : '') + (two ? '-two' : ''); if (uv) m.defines = { ...m.defines, YB_UV: 1 };
  const parts = { vertPars: VERT_PARS, vert: VERT, fragPars: 'varying vec3 vKp; varying vec3 vKn;' + DET_GLSL + HEAD + LAMPS + SKIN_HEAD, color: 'loadMat(); diffuseColor.rgb = mColor;', rough: 'roughnessFactor = mRough;', metal: 'metalnessFactor = mMetal;', normal: SURF(fine), emissive: 'totalEmissiveRadiance += mGlow + diffuseColor.rgb * ybLamps(vKp, lN);' };
  return evenShade(jointed(lit(patch(m, 'jet-yb' + (uv ? 'u' : '') + (fine ? 'f' : ''), parts, { ...T, uDet: DETAIL.uDet, ...lamps })), T));
};
// From the seats the glass is an arm's length away and the eye looks far. Whatever changes from one triangle of the bubble to the next (how shaded its corners
// are, which way they look) was, where the glass curves away, a fan of faint long streaks across the sky; hairlines and specks, out of focus for that eye, too.
// So from inside the glass takes the same from the view everywhere.
// Which side is seen: Three draws the back of see-through glass in a pass of its own (FLIP_SIDED) and turns the faces round for it, so that `faceDirection` says
// "front" there as well. Without a word about that the glass was drawn from the seats as it is from outside, dust, mirror images and all.
const SIDE = `
#ifdef FLIP_SIDED
#define YB_IN 1.0
#else
#define YB_IN ( 1.0 - step( 0.0, faceDirection ) )
#endif
`;
const DUSTY = 'gHair = smoothstep(', EVEN = [['gIn = 1.0 - step( 0.0, faceDirection )', 'gIn = YB_IN'], ['gEdge = smoothstep(', 'gEdge = ( 1.0 - gIn ) * smoothstep('], ['float gNv = abs( dot( normal, normalize( vViewPosition ) ) )', 'float gNv = mix( abs( dot( normal, normalize( vViewPosition ) ) ), 0.8, gIn )']];
// In the hall the bubble mirrors its lamps and window panes, and as it is far longer than it is wide each was drawn out into a hard white streak across
// the cockpit. There (uUpK tells the hall from the open sky) the mirror image is softer, and what is brightest in it is held back.
const HALL = 'step( uUpK, 1.7 )', MIRROR = ['radiance = radiance * so * g + back;', `radiance = radiance / ( 1.0 + 0.6 * ${HALL} * max( radiance.r, max( radiance.g, radiance.b ) ) ) * so * g + back;`];
// Glass is the game's own clear glass; coloured panes (goggles, lamps, a film of oil) take their colour from the table.
function pane(T) {
  const m = clearGlass('jet-ybglass', { scratch: FINE.on ? .5 : 0 }), was = m.onBeforeCompile, key = m.customProgramCacheKey(), at = 'gDust *= 1.0 - 0.65 * gIn;'; m.customProgramCacheKey = () => key + '-ybp';
  m.onBeforeCompile = function (s, r) { was.call(this, s, r); s.uniforms.uMT = T.uMT; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nflat varying float vMt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvMt = aM.x;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + SIDE + 'flat varying float vMt; uniform highp sampler2D uMT;')
      .replace(...EVEN[0]).replace(...EVEN[1]).replace(...EVEN[2]).replace(...MIRROR).replace(at, at + ` roughnessFactor = max( roughnessFactor, 0.15 * ${HALL} );` + ' { int m = int(vMt + .5); ivec2 o = ivec2((m & 15) * 16, m >> 4); vec3 c = texelFetch(uMT, o + ivec2(7, 0), 0).rgb; if (c.g < .9) gThrough *= c * (1. - .5 * texelFetch(uMT, o + ivec2(6, 0), 0).y); }').replace(DUSTY, 'b = mix( b, vec4( 0.5 ), gIn ); gHair = ( 1.0 - gIn ) * smoothstep('); };
  return jointed(m, T, 'g');
}
/** the materials of one model, by what the file calls them */
export function materials(T, lamps) {
  const made = new Map(); return (k, two) => { const id = k + (two ? 2 : ''); if (!made.has(id)) made.set(id, k === 'glass' ? pane(T) : SOLID(T, lamps, k === 'skin', !!two)); return made.get(id); };
}
/** what throws the shadow: the shape alone, moving with the joints */
export const shadowMaterial = (T) => jointed(new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }), T, 'd');
