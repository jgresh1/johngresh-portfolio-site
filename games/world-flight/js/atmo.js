// atmo.js — sun position for any place on Earth, sky colours through the day, haze, sky dome, sun shadows,
// and the shader patch every material in the scene goes through.
import * as THREE from 'three';
import { Air, AIR, AIR_GLSL, HM, sunlight, skylight } from './air.js';

const D2R = Math.PI / 180;

export const ATMO = {
  hour: 14.5,                 // the local hour by the sun's own clock (noon = the sun due south or north), 0..24
  dayOfYear: 172,             // day of the year, 1..365
  lat: 35.55, lon: 139.78,    // where the sun is being looked at from (the page keeps these at the aircraft)
  sunDir: new THREE.Vector3(0, 1, 0),
  sunEl: 0, sunAz: 0,
  sunLight: 0,                // direct light strength (0 below the horizon)
  night: 0,                   // 0 day .. 1 full night
  moon: 0,                    // 0 .. 1: how much of the night's own light (a film's moon) is on
  uniforms: {
    uSunDir: { value: new THREE.Vector3(0, 1, 0) },
    uMoon: { value: new THREE.Vector4(0, 1, 0, 0) },        // where the moon is, and how much of it there is
    uSunCol: { value: new THREE.Color(1, 0.95, 0.86) },
    uZenith: { value: new THREE.Color(0.11, 0.26, 0.66) },
    uHorizon: { value: new THREE.Color(0.62, 0.74, 0.9) },
    uHaze: { value: 0.55e-4 },          // extinction at sea level, 1/m
    uHazeH: { value: HM },              // haze scale height, m
    ...AIR.uniforms,                    // the air's own light (air.js)
    uNight: { value: 0 },
    uTime: { value: 0 },
    uBake: { value: 0 },                // 1 while the ground photo is being copied into the roof lookup
    uPaint: { value: 0 },               // 1 where surveyed road markings are drawn, so the photo's blurred copy is faded
    uRelief: { value: new THREE.Vector4(1, 0.11, 0.22, 0.4) },   // window relief on photo walls: strength, how much darker than the wall counts (from, to), glass roughness
    tGroundA: { value: null }, uGroundA: { value: new THREE.Vector4(0, 0, 1, 0) },
    tGroundB: { value: null }, uGroundB: { value: new THREE.Vector4(0, 0, 1, 0) },
    // the airfield ground map (fly/airfield.js): the texture, world xz -> its u and v, its size and origin in metres, the runway's length
    tField: { value: null }, uFieldA: { value: new THREE.Vector3() }, uFieldB: { value: new THREE.Vector3() }, uFieldL: { value: new THREE.Vector4(1, 1, 0, 0) }, uFieldOn: { value: 0 }, uFieldRun: { value: 0 },
    // the clouds (clouds.js): this frame's picture of them (light sent and let through; where they start and end),
    // one over the size of the screen in pixels, and whether there is a picture at all
    tCloud: { value: null }, tCloudZ: { value: null }, uCloudInv: { value: new THREE.Vector2(1, 1) }, uCloudOn: { value: 0 },
    // their shadow: the picture, its centre and one over its width, the layers' base and top heights, the light let through past its edge
    tCloudSh: { value: null }, uCloudShA: { value: new THREE.Vector3() }, uCloudShB: { value: new THREE.Vector4(900, 1700, 3600, 4300) }, uShadeFar: { value: new THREE.Vector2(1, 1) }, uShadeOn: { value: 0 },
    uLift: { value: 0 },                // metres above the sea of the ground the weather sits on: haze, fog and cloud bases are measured up from it
    uCamAlt: { value: 0 },              // the camera's height above the sea (the scene is flat; the Earth under it is not)
    uFog: { value: new THREE.Vector3(0, 120, 0) },      // fog and falling rain or snow: what a metre stops at the ground (1/m), the height it thins over
    uGrey: { value: 0 },                // how closed the sky is over the camera, 0 clear .. 1 overcast
    uEnvSky: { value: 0 },              // 1 while the sky is drawn for the reflection map (no screen picture of the clouds to read)
    uEnvCloud: { value: new THREE.Vector3() },          // low, middle and high cover, for that map
    uFlash: { value: 0 },               // lightning: everything lit for an instant
    uWet: { value: 0 }, uSnow: { value: 0 },            // rain on the ground, snow lying
    uSea: { value: 0.25 },              // how rough the wind makes the water, 0 calm .. 1 a gale
    uShift: { value: new THREE.Vector2() },             // metres the page's origin has moved so far (east, south), so patterns tied to the ground stay put when it moves
  },
  eye: 100,                             // the camera's height above the sea, as the light was last worked out for it
  // the clear-sky values for the hour and height (relight); the weather greys and dims them into the uniforms (weather.js)
  clear: { zenC: new THREE.Color(), horC: new THREE.Color(), zen: new THREE.Color(), hor: new THREE.Color(), sun: new THREE.Color(), haze: 5e-5, light: 0, all: 1 },     // (all: what level ground gets of sun and sky together, as light sent back by white paper)
  sunCut: 1,                            // how much of the sun the cloud over the camera lets through (weather.js)
};
const U = ATMO.uniforms;

/* ------------------------------------------------------------------ sun */
export function sunAt(hour, dayOfYear) {
  const decl = 23.44 * D2R * Math.sin((2 * Math.PI * (284 + dayOfYear)) / 365);
  const B = (2 * Math.PI * (dayOfYear - 81)) / 364;
  const eot = 9.87 * Math.sin(2 * B) - 7.53 * Math.cos(B) - 1.5 * Math.sin(B);       // minutes
  const solar = hour + eot / 60;
  const H = 15 * (solar - 12) * D2R, lat = ATMO.lat * D2R;
  const sinEl = Math.sin(lat) * Math.sin(decl) + Math.cos(lat) * Math.cos(decl) * Math.cos(H);
  const el = Math.asin(sinEl);
  const az = Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(lat) - Math.tan(decl) * Math.cos(lat)) + Math.PI;   // from north, clockwise
  return { el: el / D2R, az: ((az / D2R) % 360 + 360) % 360 };
}

export const SUN = 3.3;                 // the scene's strength of light that turns white paper in the midday sun to 1.05 (the picture is exposed for that)
const CLEAR_HAZE = 4.0e-5;              // a clear day's haze at the ground, 1/m: about 75 km to the far hills
const NIGHT_Z = [0.0035, 0.0055, 0.013], NIGHT_H = [0.030, 0.024, 0.022], NIGHT_HI = [0.010, 0.0125, 0.019];       // the night sky's own light, overhead and low down over lit country
const lum3 = (c) => 0.3 * c[0] + 0.55 * c[1] + 0.15 * c[2], ramp = (a, b, x) => { x = THREE.MathUtils.clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
const L_ = { sun: [0, 0, 0], low: [0, 0, 0], zen: [0, 0, 0], hor: [0, 0, 0], zenC: [0, 0, 0], horC: [0, 0, 0], q: [0, 0, 0], g: [0, 0, 0], nh: [0, 0, 0] };

// What the light is, at the camera's height and the sun's: worked out from the air itself (air.js), and how far the
// camera opens for it. A camera opens up as the day goes, but never all the way: evening still looks like evening.
// The opening is put on the daylight here and not on the finished picture, so lamps, windows and flames, which are set
// for the night, keep their own brightness and come out of the dusk as they would.
function light() {
  const el = ATMO.sunEl, mu = Math.sin(el * D2R), h = ATMO.eye, b = CLEAR_HAZE, K = ATMO.clear;
  sunlight(h, mu, b, L_.sun); sunlight(0, mu, b, L_.low); skylight(h, 1, 0, mu, b, L_.zen, 16);
  const dip = -Math.sqrt(2 * h / 6371000), low = Math.sin(2 * D2R + dip); L_.hor[0] = L_.hor[1] = L_.hor[2] = 0;
  for (let i = 0; i < 3; i++) { skylight(h, low, (0.7 + 0.85 * i), mu, b, L_.q, 20); for (let c = 0; c < 3; c++) L_.hor[c] += L_.q[c] / 3; }
  // the same two for the clouds, from about their height: what a high aircraft sees of the sky is not what lights the clouds far below it
  const hc = Math.min(h, 1800); skylight(hc, 1, 0, mu, b, L_.zenC, 16); L_.horC[0] = L_.horC[1] = L_.horC[2] = 0;
  for (let i = 0; i < 3; i++) { skylight(hc, 0.14, (0.7 + 0.85 * i), mu, b, L_.q, 16); for (let c = 0; c < 3; c++) L_.horC[c] += L_.q[c] / 3; }
  const sky = 0.62 * lum3(L_.zen) + 0.38 * lum3(L_.hor), flat = lum3(L_.sun) * Math.max(mu, 0) + Math.PI * sky;       // what level ground gets
  const seen = 0.30 / (1 + 0.36 * ramp(0.09, 0.27, mu)) * lum3(L_.hor) + 0.15 * lum3(L_.zen) + 0.077 / Math.PI * (lum3(L_.sun) * (0.25 + 0.75 * Math.max(mu, 0)) + Math.PI * sky);
  const open = Math.min(1.42 * Math.pow(0.056 / Math.max(seen, 1e-7), 0.88), 420) * (1 - 0.30 * ramp(5, 0.5, el) - 0.20 * ramp(0.5, -3, el))
    * (1 - 0.45 * ramp(4000, 16000, h) * ramp(4, -2, el)), n = ramp(-1, -11, el);        // (from high up the evening's bright band fills the picture, and it is set for that)
  // (the lit country's brown glow stays below: from high up the night horizon is blue-grey)
  const up = ramp(3000, 14000, h), NH = L_.nh; for (let c = 0; c < 3; c++) NH[c] = NIGHT_H[c] + (NIGHT_HI[c] - NIGHT_H[c]) * up;
  // the camera's colour balance follows the light, but less than half of the way: evening stays warm and dusk blue, neither all over
  const G = L_.g; for (let c = 0; c < 3; c++) G[c] = L_.sun[c] * Math.max(mu, 0.12) + Math.PI * (0.62 * L_.zen[c] + 0.38 * L_.hor[c]) + 1e-7;
  const gl = lum3(G); for (let c = 0; c < 3; c++) G[c] = SUN * open * Math.pow(gl / G[c], 0.42);
  const gw = lum3(G) / (SUN * open); for (let c = 0; c < 3; c++) G[c] /= gw;
  U.uGain.value.setRGB(G[0], G[1], G[2]);
  U.uNightZ.value.setRGB(NIGHT_Z[0] * n, NIGHT_Z[1] * n, NIGHT_Z[2] * n); U.uNightH.value.setRGB(NH[0] * n, NH[1] * n, NH[2] * n);
  K.zen.setRGB(...L_.zen.map((v, c) => v * G[c] + NIGHT_Z[c] * n)); K.hor.setRGB(...L_.hor.map((v, c) => v * G[c] + NH[c] * n));
  K.zenC.setRGB(...L_.zenC.map((v, c) => v * G[c] + NIGHT_Z[c] * n)); K.horC.setRGB(...L_.horC.map((v, c) => v * G[c] + NH[c] * n));
  let sr = L_.sun[0] * G[0], sg = L_.sun[1] * G[1], sb = L_.sun[2] * G[2];
  // (what the sun lights is balanced further than the sky is: by day a camera shows snow in the sun as white, and its shade as blue)
  const wh = 0.55 * ramp(0.05, 0.21, mu), sl = 0.3 * sr + 0.55 * sg + 0.15 * sb; sr += (sl - sr) * wh; sg += (sl - sg) * wh; sb += (sl - sb) * wh;
  const m = Math.max(sr, sg, sb, 1e-9);
  K.sun.setRGB(sr / m, sg / m, sb / m); K.light = ATMO.sunLight = m < 6e-3 ? 0 : m / SUN; K.haze = b;
  K.all = flat * SUN * open / Math.PI;
  // the ground far below a high aircraft gets a lower, redder sun than the aircraft does
  U.uSunLow.value.set(...L_.sun.map((v, c) => v > 1e-5 ? Math.min(L_.low[c] / v, 1) : 1), 1 / Math.max(h, 400));
  U.uZenith.value.copy(K.zen); U.uHorizon.value.copy(K.hor); U.uSunCol.value.copy(K.sun); U.uHaze.value = b;
}
// The sun as something at height h gets it, in the camera's present opening: its strength (the midday sun's is 1) and, in
// `col`, its colour. Clouds are lit after the sun has set on the ground, and those far below a high aircraft before it rises on them.
export function sunOver(h, col) {
  const g = U.uGain.value, q = sunlight(Math.max(h, 0), Math.sin(ATMO.sunEl * D2R), CLEAR_HAZE, L_.q), r = q[0] * g.r, b = q[2] * g.b, t = q[1] * g.g, y = t + Math.min(1.06 * Math.sqrt(r * b) - t, 0) * 0.55 * ramp(6, 1, ATMO.sunEl), m = Math.max(r, y, b, 1e-9);        // (the low sun's green is taken back as the sky's is)
  col.setRGB(r / m, y / m, b / m); return m < 6e-3 ? 0 : m / SUN;
}
// The bright band low in the sky where the sun has just gone, or is about to come, taken as one lamp for a cloud at
// height h: its strength and, in `col`, its colour. It shines level, so it lights the sides and undersides turned to it.
export function glowOver(h, col) {
  const g = U.uGain.value, mu = Math.sin(ATMO.sunEl * D2R), q = L_.q; let r = 0, y = 0, b = 0;
  for (let i = 0; i < 2; i++) { skylight(Math.max(h, 0), 0.012 + 0.032 * i, 0.35, mu, CLEAR_HAZE, q, 14); r += q[0] * g.r; y += q[1] * g.g * 0.84; b += q[2] * g.b; }
  const m = Math.max(r, y, b, 1e-9); col.setRGB(r / m, y / m, b / m); return 0.4 * m * 1.3 / SUN;
}
// The camera has climbed or gone down: true when the light was worked out afresh for its height.
export function relight(h) {
  h = Math.max(h, 2);
  if (Math.abs(h - ATMO.eye) < Math.max(120, 0.06 * ATMO.eye)) return false;
  const z = U.uZenith.value.clone(), o = U.uHorizon.value.clone(), b = U.uHaze.value;
  ATMO.eye = h; light();
  U.uZenith.value.copy(z); U.uHorizon.value.copy(o); U.uHaze.value = b;        // (the weather puts the new ones in, through its own cloud and haze)
  return true;
}

export function setTime(hour, dayOfYear = ATMO.dayOfYear) {
  ATMO.hour = hour; ATMO.dayOfYear = dayOfYear;
  const { el, az } = sunAt(hour, dayOfYear);
  ATMO.sunEl = el; ATMO.sunAz = az;
  // below the horizon the light keeps coming from where the sun went down (afterglow), the strength goes to zero
  const e = Math.max(el, 1.5) * D2R, a = az * D2R;
  ATMO.sunDir.set(Math.cos(e) * Math.sin(a), Math.sin(e), -Math.cos(e) * Math.cos(a)).normalize();
  const eg = el * D2R;
  U.uSunDir.value.set(Math.cos(eg) * Math.sin(a), Math.sin(eg), -Math.cos(eg) * Math.cos(a)).normalize();
  light();
  ATMO.night = THREE.MathUtils.clamp((2 - el) / 9, 0, 1);       // lights come on from just before sunset to -7 deg
  U.uNight.value = ATMO.night;
  // The night has a moon. Not the real one (which is down half the time, and then a night flight is a black
  // picture): a film's moon, always up once the sun is 6 degrees under, across the sky from where the sun went,
  // higher the deeper the night. With no direct light at all an aircraft is one flat grey and the ground a murk;
  // with it there is a lit side, a shaded side, and a glint on anything glossy. The direct light has stood at
  // nothing since the sun was 3 degrees under, so it changes direction unseen.
  ATMO.moon = THREE.MathUtils.clamp((-6 - el) / 5, 0, 1);
  if (ATMO.moon > 0) {
    const me = THREE.MathUtils.clamp(26 + 0.55 * (-el - 8), 24, 56) * D2R, ma = (az + 158) * D2R;
    ATMO.sunDir.set(Math.cos(me) * Math.sin(ma), Math.sin(me), -Math.cos(me) * Math.cos(ma)).normalize();
  }
  U.uMoon.value.set(ATMO.sunDir.x, ATMO.sunDir.y, ATMO.sunDir.z, ATMO.moon);
}

/* ------------------------------------------------------------------ shared GLSL */
export const ATMO_GLSL = /* glsl */`
uniform vec3 uSunDir, uSunCol, uZenith, uHorizon;
uniform vec4 uMoon;
uniform float uHaze, uHazeH, uNight, uTime, uBake, uPaint, uLift;
uniform vec4 uRelief;
uniform sampler2D tCloud, tCloudZ, tCloudSh;
uniform vec2 uCloudInv, uShadeFar;
uniform vec3 uCloudShA, uFog, uEnvCloud;
uniform vec4 uCloudShB;
uniform float uCloudOn, uShadeOn, uCamAlt, uGrey, uEnvSky, uFlash, uWet, uSnow, uSea;
${AIR_GLSL}
float apHash( vec2 p ) { p = fract( p * vec2( 0.1031, 0.1030 ) ); p += dot( p, p.yx + 33.33 ); return fract( ( p.x + p.y ) * p.x ); }
float apHash3( vec3 p ) { p = fract( p * 0.1031 ); p += dot( p, p.zyx + 31.32 ); return fract( ( p.x + p.y ) * p.z ); }
float apNoise( vec2 x ) {
  vec2 i = floor( x ), w = fract( x ); w = w * w * ( 3.0 - 2.0 * w );
  return mix( mix( apHash( i ), apHash( i + vec2( 1.0, 0.0 ) ), w.x ), mix( apHash( i + vec2( 0.0, 1.0 ) ), apHash( i + vec2( 1.0, 1.0 ) ), w.x ), w.y );
}
float apFbm( vec2 p ) {
  float a = 0.5, s = 0.0;
  for ( int i = 0; i < 4; i ++ ) { s += a * apNoise( p ); p = mat2( 1.6, 1.2, -1.2, 1.6 ) * p + 7.3; a *= 0.5; }
  return s;
}
// The sky in a direction: the air's own light (air.js); under a closed sky, the grey of the cloud; at night, its own glow.
// AIR_NEAR is for what is only ever seen close to (the aircraft): no picture to read, for want of room among its own.
vec3 apSky( vec3 d ) {
  float h = max( d.y, 0.0 ), t = pow( 1.0 - h, 4.5 );
  #ifdef AIR_NEAR
  return mix( uZenith, uHorizon, t );
  #else
  vec3 col = airSky( d );
  if ( uGrey > 0.0 ) col = mix( col, uOver * mix( vec3( 0.72, 0.75, 0.82 ), vec3( 0.93, 0.97, 1.03 ), t ), uGrey );
  return col + mix( uNightZ, uNightH, t );
  #endif
}
// height above the sea of a point in the scene: the scene is a flat sheet touching the Earth at Tokyo Station,
// and the Earth falls away under it by the distance squared over twice its radius
float apAlt( vec3 wp ) { return wp.y + dot( wp.xz, wp.xz ) * 7.848e-8; }
// how much light is lost in a layer of haze between the camera and a point dist away at height a1:
// sig = what a metre stops at the ground, H = the height it thins over
float apLayer( float sig, float H, float dist, float a1 ) {
  // the air is as thick as at the ground up to the level the weather sits on (uLift), and thins above it: the mean
  // thickness along the line of sight, between the camera's height and the point's
  float x0 = uCamAlt - uLift, x1 = a1 - uLift, lo = min( x0, x1 ), hi = max( x0, x1 ), span = hi - lo;
  float mean = span > 1e-3 * H ? ( min( hi, 0.0 ) - min( lo, 0.0 ) + H * ( exp( - max( lo, 0.0 ) / H ) - exp( - max( hi, 0.0 ) / H ) ) ) / span : exp( - max( x0, 0.0 ) / H );
  return sig * dist * mean;
}
// The clouds between the camera and a point dist away. The clouds' picture says how much light they send and let
// through along this line of sight in all, and where along it they start and end; the point takes the share that
// lies in front of it. So a tower in front of a cloud is untouched, one inside it fades, the ground under it is veiled.
vec3 apClouded( vec3 col, float dist ) {
  if ( uCloudOn < 0.5 ) return col;
  vec2 suv = gl_FragCoord.xy * uCloudInv;
  vec4 c = texture2D( tCloud, suv ), z = texture2D( tCloudZ, suv );
  if ( z.b < 0.003 ) return col;
  float zA = z.r / z.b * 1000.0, zM = z.g / z.b * 1000.0;
  if ( dist <= zA ) return col;
  // The cloud is taken as even from where it starts. Its whole depth of dimming and the middle of what is seen of
  // it give how fast it thickens: half way through a thin veil, one clear-sight length into a thick one.
  float T = max( c.a, 1e-4 ), tauT = - log( T );
  float g = ( 1.0 - ( 1.0 + tauT ) * T ) / max( 1.0 - T, 1e-4 );
  float Tf = exp( - min( tauT, g * ( dist - zA ) / max( zM - zA, 1.0 ) ) );
  return col * Tf + c.rgb * ( ( 1.0 - Tf ) / max( 1.0 - T, 1e-4 ) );
}
// aerial perspective: gas and haze between here and there stop some of its light, blue more than red, and send light of
// their own (air.js); fog and falling rain are another, shallower layer; then the clouds
vec3 apHazed( vec3 col, vec3 wp ) {
  vec3 ray = wp - cameraPosition;
  float dist = length( ray );
  ray /= max( dist, 1e-3 );
  col *= 1.0 + uFlash;
  float a1 = apAlt( wp );
  #ifdef AIR_NEAR
  col = mix( uHorizon * 0.92, col, exp( - apLayer( uHaze, uHazeH, dist, a1 ) ) );
  #else
  // far off, the last squares of ground give way to the plain ground the sky dome has under its horizon
  float far = uCamAlt > 4000.0 ? smoothstep( 90000.0, 170000.0, dist ) : 0.0;
  vec2 longer; vec3 air = airFront( ray, dist, longer );
  float sp = abs( a1 - uCamAlt ), lo = min( a1, uCamAlt ), gas = sp > 8.0 ? 8000.0 * exp( - lo / 8000.0 ) * ( 1.0 - exp( - sp / 8000.0 ) ) / sp : exp( - lo / 8000.0 );
  vec3 T = exp( - AIR_BR * ( gas * dist * longer.x ) - AIR_HUE * ( apLayer( uHaze, uHazeH, dist, a1 ) * longer.y ) );
  // (the sun in a far lake by day is white to a camera, not the orange that is left of it here: as in printed(), air.js)
  T = mix( T, vec3( dot( T, vec3( 0.3, 0.55, 0.15 ) ) ), 0.75 * smoothstep( 0.08, 0.26, uSunDir.y ) * smoothstep( 0.9, 2.6, max( col.r, col.g ) ) );
  col = mix( mix( air, uOver * vec3( 0.93, 0.97, 1.03 ), uGrey ) + uNightH, col, T );
  if ( far > 0.0 ) col = mix( col, apSky( ray ), far );
  #endif
  if ( uFog.x > 0.0 ) col = mix( uHorizon * 0.95, col, exp( - apLayer( uFog.x, uFog.y, dist, a1 ) ) );
  return apClouded( col, dist );
}
// The page's tone curve (three.js, Neutral) takes 0.04 off every colour, for the gloss a picture of goods on white has.
// Out of doors that turns a wood in daylight black. This gives most of it back (uToe) before the curve is put on;
// nothing changes where uToe is nil: indoors, on the globe, and at night.
vec3 apFilm( vec3 c ) {
  #ifdef TONE_MAPPING
  if ( uToe > 0.0 ) {
    float x = min( c.r, min( c.g, c.b ) ) * toneMappingExposure, off = x < 0.08 ? x - 6.25 * x * x : 0.04, t = max( x - ( 1.0 - uToe ) * off, 0.0 );
    c += ( ( t < 0.04 ? sqrt( t * 0.16 ) : t + 0.04 ) - x ) / toneMappingExposure;
  }
  #endif
  return c;
}
// the sun's strength at a height, over that at the camera: low down it has come through more air
vec3 apSunAt( vec3 wp ) { return mix( uSunLow.rgb, vec3( 1.0 ), clamp( max( wp.y, 0.0 ) * uSunLow.w, 0.0, 1.0 ) ); }
// how much of the sun reaches a point through the clouds above it
float apCloudShade( vec3 wp ) {
  if ( uShadeOn < 0.5 || uSunDir.y < 0.02 ) return 1.0;
  float alt = apAlt( wp );
  vec2 q = wp.xz - uSunDir.xz * ( max( alt, 0.0 ) / max( uSunDir.y, 0.06 ) );
  vec2 uv = ( q - uCloudShA.xy ) * uCloudShA.z + 0.5;
  vec2 s = texture2D( tCloudSh, uv ).rg;
  s = mix( s, uShadeFar, smoothstep( 0.42, 0.5, max( abs( uv.x - 0.5 ), abs( uv.y - 0.5 ) ) ) );
  // a point inside or above a layer is not under it
  float lo = mix( s.r, 1.0, smoothstep( uCloudShB.x, uCloudShB.y, alt ) );
  float mi = mix( s.g, 1.0, smoothstep( uCloudShB.z, uCloudShB.w, alt ) );
  return lo * mi;
}
`;

// Rain and snow on whatever stands outside. Wet: darker, and shiny where the water lies (level surfaces, most in the
// low places). Snow: lies on what is level, not on walls. Goes in after a surface has set its own colour and roughness.
export const WEATHERED = /* glsl */`
    if ( uWet + uSnow > 0.001 ) {
      float wUp = clamp( vWn.y, 0.0, 1.0 );
      float wWet = uWet * ( 0.35 + 0.65 * wUp ) * WX_DRY * WX_SOAK;
      diffuseColor.rgb *= 1.0 - 0.27 * wWet;
      float wPud = smoothstep( 0.42, 0.74, apNoise( vWp.xz * 0.21 ) * 0.6 + apNoise( vWp.xz * 0.9 ) * 0.4 );
      roughnessFactor = mix( roughnessFactor, mix( 0.40, 0.07, wPud * wUp ), wWet * 0.88 );
      float wSn = uSnow * smoothstep( 0.5, 0.82, wUp ) * smoothstep( 0.15, 0.55, uSnow * 0.9 + apNoise( vWp.xz * 0.07 ) * 0.5 + apNoise( vWp.xz * 0.6 ) * 0.2 ) * WX_DRY;
      diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.80, 0.83, 0.88 ) * ( 0.94 + 0.06 * apNoise( vWp.xz * 1.7 ) ), wSn * WX_SNOW );
      roughnessFactor = mix( roughnessFactor, 0.86, wSn );
    }`;
const NEAR = /^(jet-|hg-|pilot)/;            // seen from close to only (apSky, apHazed)
const INDOORS = /^(jet-|hg-|pilot)/;         // the aircraft's own surfaces and the hangar's are not rained on

/* ------------------------------------------------------------------ material patch */
// Every material is a stock three material plus named pieces of GLSL. `parts` may hold:
//   vertPars, vert (after project_vertex), fragPars, color (after map_fragment), rough (after roughnessmap_fragment),
//   normal (after normal_fragment_maps), emissive (after emissivemap_fragment), final (before tone mapping)
export function patch(material, key, parts = {}, extraUniforms = {}) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, U, extraUniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vWp;\nvarying vec3 vWn;\n${parts.vertPars || ''}`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        vWp = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;
        vWn = normalize( mat3( modelMatrix ) * objectNormal );
        ${parts.vert || ''}`);
    let fs = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n#define AP_PATCHED\n${NEAR.test(key) ? '#define AIR_NEAR\n' : ''}varying vec3 vWp;\nvarying vec3 vWn;\n${ATMO_GLSL}\n${parts.fragPars || ''}`)
      .replace('#include <tonemapping_fragment>', `${parts.final || ''}
        if ( uBake < 0.5 ) gl_FragColor.rgb = apHazed( gl_FragColor.rgb, vWp );
        gl_FragColor.rgb = apFilm( gl_FragColor.rgb );
        #include <tonemapping_fragment>`);
    const after = (chunk, code) => { if (code) fs = fs.replace(`#include <${chunk}>`, `#include <${chunk}>\n${code}`); };
    if (parts.map) fs = fs.replace('#include <map_fragment>', `${parts.map}\n${parts.color || ''}`);       // replaces the stock texture lookup
    else after('map_fragment', parts.color);
    // the weather on it, unless it is indoors; `wet` and `snowed` are GLSL for how much of each this surface takes (the ground: none on water)
    const weathered = INDOORS.test(key) ? '' : WEATHERED.replaceAll('WX_DRY', parts.wet || '1.0').replaceAll('WX_SOAK', parts.soak || '1.0').replaceAll('WX_SNOW', parts.snowed || '1.0');
    after('roughnessmap_fragment', (parts.rough || '') + weathered);
    after('normal_fragment_maps', parts.normal);
    after('emissivemap_fragment', parts.emissive);
    after('metalnessmap_fragment', parts.metal);
    for (const chunk of parts.drop || []) fs = fs.replace(`#include <${chunk}>`, '');
    shader.fragmentShader = fs;
  };
  material.customProgramCacheKey = () => 'world-' + key;
  return material;
}

export const MOONLIGHT = 0.30;        // the moon's direct light, where the midday sun's is 3.3 (the picture is also exposed 1.45 times brighter at night)

/* ------------------------------------------------------------------ cascaded sun shadows */
// One sun, several shadow maps: each fragment takes the first (finest) map of the ground's that contains it, and the aircraft's own
// (always the first in the list) on top of that: the aircraft moves in every frame, the ground's maps are drawn anew only now and then.
let baseLights = null;
export function installCascades() {
  const C = THREE.ShaderChunk;
  if (!baseLights) baseLights = C.lights_fragment_begin;
  const dirBlock = /#if \( NUM_DIR_LIGHTS > 0 \) && defined\( RE_Direct \)[\s\S]*?#pragma unroll_loop_end\s*#endif/;
  if (!dirBlock.test(baseLights)) { console.warn('atmo: directional light block not found; stock shadows'); return; }
  C.lights_fragment_begin = baseLights.replace(dirBlock, /* glsl */`
#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )
	DirectionalLight directionalLight;
	float csmShadow = 1.0;
	#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
	DirectionalLightShadow directionalLightShadow;
	float csmDone = 0.0;
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_DIR_LIGHT_SHADOWS; i ++ ) {
		if ( csmDone < 0.5 ) {
			vec3 csmC = vDirectionalShadowCoord[ i ].xyz / vDirectionalShadowCoord[ i ].w;
			vec2 csmE = abs( csmC.xy - 0.5 );
			if ( max( csmE.x, csmE.y ) < 0.485 && csmC.z > 0.0 && csmC.z < 1.0 ) {
				directionalLightShadow = directionalLightShadows[ i ];
				csmShadow = min( csmShadow, getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ) );
				if ( UNROLLED_LOOP_INDEX > 0 ) csmDone = 1.0;
			}
		}
	}
	#pragma unroll_loop_end
	#endif
	directionalLight = directionalLights[ 0 ];
	getDirectionalLightInfo( directionalLight, directLight );
	csmShadow = ( directLight.visible && receiveShadow ) ? csmShadow : 1.0;
	directLight.color *= csmShadow;
	#ifdef AP_PATCHED
	directLight.color *= apCloudShade( vWp ) * apSunAt( vWp );
	#endif
	RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
#endif`);
}

const _one = new THREE.Vector3(1, 1, 1);
export class SunShadows {
  // near: { size, radius } adds one more map held tight round a moving object (the aircraft). It is listed first,
  // and holds the aircraft, which the others leave out (merge.js) as long as this one is on: it shades itself crisply at any height.
  constructor(scene, { radii = [320, 1300, 5200], sizes = [4096, 4096, 4096], near = null } = {}) {
    this.lights = []; this.keys = []; this.base = radii; this.sizes = sizes; this.scale = 1;
    this.right = new THREE.Vector3(); this.up = new THREE.Vector3();
    this.D = 9000;
    this.dirty = radii.map(() => 0);        // time a re-render was last asked for
    this.sunOn = true; this.nearOn = true;  // the page can do without the cascades, or the tight map (setOn)
    this.lit = true;                        // is there any direct light to shade from (sync)
    this.turn = radii.map(() => false);     // maps to redraw because the light has crept round: one a frame
    this._sd = new THREE.Vector3();         // where the light stood when the maps were last all redrawn
    this.sunParked = false; this.nearParked = false;
    this.last = radii.map(() => -1e9);
    this.near = null;
    if (near || !radii.length) {
      const l = new THREE.DirectionalLight(0xffffff, 0), R = near ? near.radius : 1;
      l.castShadow = !!near;
      if (near) {
        l.shadow.mapSize.set(near.size, near.size);
        l.shadow.autoUpdate = false; l.shadow.needsUpdate = true; l.shadow.radius = 1.5;
        Object.assign(l.shadow.camera, { left: -R, right: R, top: R, bottom: -R, near: 1, far: 2 * R + 50 }); l.shadow.camera.updateProjectionMatrix();
        l.shadow.bias = -0.0006; l.shadow.normalBias = 0.014;
      }
      scene.add(l); scene.add(l.target);
      this.near = l; this.nearR = R; this.nearShadow = !!near;
    }
    radii.forEach((R, i) => {
      const l = new THREE.DirectionalLight(0xffffff, 0);
      l.castShadow = true;
      l.shadow.mapSize.set(sizes[i], sizes[i]);
      l.shadow.autoUpdate = false; l.shadow.needsUpdate = true;
      l.shadow.radius = 1.4; l.shadow.camera.userData.ground = true;
      scene.add(l); scene.add(l.target);
      this.lights.push(l); this.keys.push('');
    });
    this._c = new THREE.Vector3(); this._f = new THREE.Vector3();
    this.setScale(1);
  }

  get all() { return this.near ? [this.near, ...this.lights] : this.lights; }

  // keep the tight map on a point (call every frame the object moves). `reach`: from there to the object's farthest end; `height`: over
  // the ground, so that its shade down there is in the map too (as far as 900 m along the light)
  // body: the aircraft itself. With `half` set (phones) its map is drawn in every second picture only, and in between the
  // one from before goes on with the aircraft as if it were painted on it.
  follow(p, reach = 7, height = 0, body = null) {
    const l = this.near; if (!l) return;
    const own = this.nearShadow && this.nearOn && this.lit; for (const g of this.lights) g.shadow.camera.userData.alone = own;
    if (this.nearShadow && (!this.nearOn || !this.lit)) {  // parked: it only has to go on pointing the sun's way
      if (!this.nearParked) { this.park(l); this.nearParked = true; }
      l.position.copy(l.target.position).addScaledVector(ATMO.sunDir, 10); l.updateMatrixWorld();
      return;
    }
    let due = !this.half || body !== this.nearBody || !(this.nearHeld = !this.nearHeld); this.nearBody = body;
    if (this.nearShadow) {
      const R = this.nearR = Math.max(7, reach), C = l.shadow.camera, far = Math.round(2 * R + 50 + Math.min(900, Math.max(0, height) / Math.max(ATMO.sunDir.y, .05)));
      if (this.nearParked || C.right !== R || C.far !== far) { Object.assign(C, { left: -R, right: R, top: R, bottom: -R, near: 1, far }); C.updateProjectionMatrix(); l.shadow.bias = -.0384 / far; l.shadow.normalBias = .002 * R; due = true; }
      this.nearParked = false;
    }
    l.target.position.copy(p); l.position.copy(p).addScaledVector(ATMO.sunDir, this.nearR + 25);
    l.target.updateMatrixWorld(); l.updateMatrixWorld();
    if (!this.nearShadow) return;
    if (this.half && body) { const now = (this._now ||= new THREE.Matrix4()).compose(body.position, body.quaternion, _one), was = this._was ||= new THREE.Matrix4(); if (due) { was.copy(now); this.nearHeld = false; } else { l.shadow.matrix.multiply(was).multiply(now.invert()); return; } }
    l.shadow.needsUpdate = true;
  }

  // Do without the cascades (sun) or the tight map (near), for a machine that cannot keep up. The lights go on
  // casting, because every lit shader is rebuilt when the number of shadow maps changes and that freezes the
  // picture for seconds on the very machines this is for. Instead a map that is not wanted is parked: drawn once
  // more round a speck far under the ground, with nothing in it, and then left alone. Nothing falls inside it,
  // so nothing is shaded by it, and it costs no more draws.
  setOn(sun, near) {
    if (sun === this.sunOn && near === this.nearOn) return false;
    this.sunOn = sun; this.nearOn = near; this.keys.fill('');
    return true;
  }
  park(l) {
    const c = l.shadow.camera; c.left = c.bottom = -0.5; c.right = c.top = 0.5; c.near = 1; c.far = 20; c.updateProjectionMatrix();
    l.target.position.set(0, -1e6, 0); l.position.copy(l.target.position).addScaledVector(ATMO.sunDir, 10);
    l.target.updateMatrixWorld(); l.updateMatrixWorld();
    l.shadow.needsUpdate = true;
  }

  setScale(s) {
    this.scale = s;
    this.lights.forEach((l, i) => {
      const R = this.base[i] * s, texel = (2 * R) / this.sizes[i], sh = l.shadow;
      sh.camera.left = -R; sh.camera.right = R; sh.camera.top = R; sh.camera.bottom = -R;
      sh.camera.near = 10; sh.camera.far = this.D * 2; sh.camera.updateProjectionMatrix();
      sh.bias = -Math.max(texel * 1.5, 0.05) / (this.D * 2);
      sh.normalBias = texel * 1.8 + 0.02;
    });
    this.keys.fill('');
  }

  // Light colour / strength and direction follow ATMO. `soft` is for the clock's own creep, asked for every few
  // seconds of a flight: the maps are then redrawn only once the light has moved a sixth of a degree, one a frame.
  sync(soft = false) {
    const d = ATMO.sunDir, c = U.uSunCol.value;
    this.right.crossVectors(new THREE.Vector3(0, 1, 0), d).normalize();
    this.up.crossVectors(d, this.right).normalize();
    const m = Math.max(c.r, c.g, c.b, 1e-3), moon = ATMO.moon > 0 && ATMO.sunLight < 1e-3;
    this.all.forEach((l, i) => {
      if (moon) l.color.setRGB(0.56, 0.70, 1.0); else l.color.setRGB(c.r / m, c.g / m, c.b / m);
      // Every texture here is a photograph of an already sunlit surface, so the sun is kept modest:
      // at full strength roads and roofs come out twice as bright as they were photographed.
      l.intensity = i === 0 ? SUN * ATMO.sunLight + MOONLIGHT * ATMO.moon : 0;
    });
    // With no direct light there is nothing to shade. The lights go on casting all the same (see setOn): when they
    // stopped as the sun went down, the number of shadow maps changed, every lit shader was rebuilt in one frame
    // and the picture stood still for six seconds. Their maps are parked instead (update, follow).
    const lit = ATMO.sunLight > 0.02 || ATMO.moon > 0.2;
    if (soft && lit === this.lit) {
      if (this._sd.angleTo(d) < 0.003) return;
      this._sd.copy(d); this.turn.fill(true);
      return;
    }
    this.lit = lit; this._sd.copy(d); this.turn.fill(false);
    this.keys.fill('');
  }

  // the light's colour and strength alone (the camera has climbed): nothing is drawn again
  tint() {
    const c = U.uSunCol.value, m = Math.max(c.r, c.g, c.b, 1e-3), l = this.all[0]; if (!l) return;
    if (ATMO.moon > 0 && ATMO.sunLight < 1e-3) l.color.setRGB(0.56, 0.70, 1.0); else l.color.setRGB(c.r / m, c.g / m, c.b / m);
    l.intensity = SUN * ATMO.sunLight + MOONLIGHT * ATMO.moon;
  }

  // call when casters appear / disappear; cascades then re-render, the far ones less often
  invalidate() { const t = performance.now(); for (let i = 0; i < this.dirty.length; i++) if (!this.dirty[i]) this.dirty[i] = t; }

  update(camera, groundY) {
    const alt = Math.max(camera.position.y - groundY, 2);
    // cascade sizes grow with height above the ground, in steps so the maps are not redrawn every frame
    const s = THREE.MathUtils.clamp(2 ** (Math.round(Math.log2(Math.max(alt / 260, 1)) * 2) / 2), 1, 8);
    if (Math.abs(s - this.scale) > 1e-3) this.setScale(s);
    const d = ATMO.sunDir, c = this._c, fwd = this._f, now = performance.now();
    if (!this.sunOn || !this.lit) { if (!this.sunParked) { for (const l of this.lights) this.park(l); this.sunParked = true; } return; }
    if (this.sunParked) { this.sunParked = false; this.setScale(this.scale); }
    camera.getWorldDirection(fwd);
    const gap = [140, 420, 1100];
    let turned = false;
    for (let i = 0; i < this.lights.length; i++) {
      if (this.turn[i] && !turned) { this.turn[i] = false; this.keys[i] = ''; turned = true; }
      const R = this.base[i] * this.scale, texel = (2 * R) / this.sizes[i];
      // centre the map ahead of the camera, on the ground the camera is looking at
      const reach = Math.min(R * 0.7, alt / Math.max(-fwd.y, 0.12) * 0.9 + R * 0.25);
      c.copy(camera.position).addScaledVector(fwd, reach);
      const G = Math.max(texel, Math.round(R / 5 / texel) * texel);
      const u = Math.round(c.dot(this.right) / G) * G, v = Math.round(c.dot(this.up) / G) * G, w = Math.round(c.dot(d) / 200) * 200;
      const key = u + '|' + v + '|' + w;
      const l = this.lights[i];
      let redraw = false;
      if (key !== this.keys[i]) {
        this.keys[i] = key;
        l.target.position.set(0, 0, 0).addScaledVector(this.right, u).addScaledVector(this.up, v).addScaledVector(d, w);
        l.position.copy(l.target.position).addScaledVector(d, this.D);
        l.target.updateMatrixWorld(); l.updateMatrixWorld();
        redraw = true;
      } else if (this.dirty[i] && now - this.last[i] > gap[i]) redraw = true;
      if (redraw) { l.shadow.needsUpdate = true; this.last[i] = now; this.dirty[i] = 0; }
    }
  }
}

/* ------------------------------------------------------------------ sky dome */
const SUNE = { value: 1 };
let AIRP = null;
// The air's picture for this frame, drawn only when the sun, the height or the haze has moved (air.js). Before anything that reads it.
export function drawAir(renderer, light = false) {
  if (!AIRP) AIRP = new Air(renderer, { steps: light ? 16 : 28 });
  SUNE.value = ATMO.sunLight;
  return AIRP.update(U.uCamAlt.value, Math.sin(ATMO.sunEl * D2R), U.uHaze.value, U.uLift.value, U.uHazeH.value, U.uSunDir.value, light ? 6 : 1);
}
export function makeSky() {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false,
    uniforms: { ...U, uSunDisc: { value: 1 }, uSunE: SUNE },
    vertexShader: /* glsl */`
      varying vec3 vDir;
      void main() {
        vec4 wp = modelMatrix * vec4( position, 1.0 );
        vDir = wp.xyz - cameraPosition;
        gl_Position = projectionMatrix * viewMatrix * wp;
        gl_Position.z = gl_Position.w * 0.999999;
      }`,
    fragmentShader: /* glsl */`
      varying vec3 vDir;
      uniform float uSunDisc, uSunE;
      ${ATMO_GLSL}
      void main() {
        vec3 d = normalize( vDir );
        vec3 col = apSky( d );
        float day = 1.0 - uNight;
        // the sun: a disc half a degree wide, and the little light a clean lens spreads round it
        float sa = dot( d, uSunDir ) > 0.0 ? length( cross( d, uSunDir ) ) : 1.0, sUp = smoothstep( - 0.0065, 0.0025, d.y + sqrt( max( uCamAlt, 0.0 ) * 3.1392e-7 ) );
        col += uSunDisc * uSunCol * uSunE * ( 60.0 * smoothstep( 0.0056, 0.0044, sa ) * sUp + 0.55 * exp( - sa * 130.0 ) + 0.05 * exp( - sa * 22.0 ) );
        float mm = dot( d, uMoon.xyz );
        col += uSunDisc * uMoon.w * vec3( 0.80, 0.86, 1.0 ) * ( 2.6 * smoothstep( 0.999962, 0.999982, mm ) + 0.07 * pow( max( mm, 0.0 ), 1600.0 ) + 0.014 * pow( max( mm, 0.0 ), 60.0 ) );
        vec3 sd = d * 420.0; vec3 cell = floor( sd );
        float st = step( 0.9965, apHash3( cell ) ) * smoothstep( 0.45, 0.0, length( fract( sd ) - 0.5 ) );
        col += vec3( 0.9, 0.95, 1.0 ) * st * 0.5 * smoothstep( 0.6, 1.0, uNight ) * smoothstep( 0.0, 0.25, d.y );
                if ( uEnvSky > 0.5 ) {
          // The reflection map has no picture of the clouds to read, so they are painted on it flat: enough for the
          // light they send down and for what polished metal mirrors.
          if ( d.y > 0.012 ) {
            vec3 sunC = uSunCol * ( 1.0 * day * ( 1.0 - uGrey ) + 0.08 ) + uHorizon * 0.45;
            vec3 base = uZenith * 0.5 + uHorizon * 0.42;
            float fade = smoothstep( 0.012, 0.16, d.y ) * ( 1.0 - smoothstep( 5100.0, 24800.0, uCamAlt ) );
            vec2 q = d.xz * ( 9000.0 / d.y );
            float ci = smoothstep( 1.0 - 0.6 * uEnvCloud.z, 1.25 - 0.6 * uEnvCloud.z, apFbm( q / vec2( 6200.0, 17000.0 ) + 4.0 ) + 0.25 ) * 0.5;
            col = mix( col, mix( uHorizon, sunC, 0.7 ), ci * fade );
            float cov = max( uEnvCloud.x, uEnvCloud.y * 0.8 );
            vec2 p = d.xz * ( 2000.0 / d.y );
            float n = apFbm( p / 2300.0 + 3.1 ), n2 = apFbm( ( p + uSunDir.xz * 260.0 ) / 2300.0 + 3.1 );
            float cu = smoothstep( 0.92 - 0.72 * cov, 1.06 - 0.72 * cov, n + 0.18 );
            float lit = clamp( 0.55 + ( n - n2 ) * 7.0, 0.0, 1.0 ) * ( 1.0 - 0.8 * uGrey );
            col = mix( col, mix( base, sunC, lit ), cu * 0.94 * fade );
          }
        } else if ( uCloudOn > 0.5 ) {
          vec4 c = texture2D( tCloud, gl_FragCoord.xy * uCloudInv );
          col = col * c.a + c.rgb;
        }
        gl_FragColor = vec4( uEnvSky > 0.5 ? col : apFilm( col ), 1.0 );
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = -100;
  mesh.onBeforeRender = (r, s, cam) => { mesh.position.copy(cam.position); mesh.scale.setScalar(cam.far * 0.5); mesh.updateMatrixWorld(); };
  return mesh;
}

// Reflection / sky-light map made from the sky dome plus a grey city floor.
// It is asked for again whenever the light or the sky has changed, so the generator, the little scene and their
// shaders are made once and kept: made and thrown away each time, every one of those shaders was built again.
let ENV = null;
// lean: the generator's scratch picture, as large as the result, is let go each time
export function makeEnvironment(renderer, sky, prev, lean = false) {
  if (!ENV || ENV.renderer !== renderer || ENV.sky !== sky) {
    const pm = new THREE.PMREMGenerator(renderer), sc = new THREE.Scene();
    // The environment uses the very same light and weather inputs. Copying
    // the uniform dictionary also tried to clone live render-target textures.
    const {vertexShader,fragmentShader,side,depthTest,depthWrite}=sky.material;
    const s2 = new THREE.Mesh(sky.geometry,new THREE.ShaderMaterial({
      vertexShader,fragmentShader,side,depthTest,depthWrite,fog:false,uniforms:{...U,uSunE:SUNE}
    }));
    s2.material.uniforms.uSunDisc = { value: 0 };
    s2.material.uniforms.uEnvSky = { value: 1 }; s2.material.uniforms.uCloudOn = { value: 0 };
    s2.material.toneMapped = false;
    s2.scale.setScalar(900); s2.frustumCulled = false;
    sc.add(s2);
    const g = new THREE.Mesh(new THREE.SphereGeometry(880, 24, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), new THREE.MeshBasicMaterial({ side: THREE.BackSide, fog: false }));
    sc.add(g);
    ENV = { renderer, sky, pm, sc, g };
  }
  // the lower half is the city itself: sunlit streets and roofs by day, a dim warm glow at night
  // (what level ground sends back: a sixth of the light it gets, a little warm; under closed cloud, of the cloud's light)
  const h = U.uHorizon.value, z = U.uZenith.value, c = U.uSunCol.value, sun = SUN / Math.PI * ATMO.sunLight * Math.max(Math.sin(ATMO.sunEl * D2R), 0) * (1 - U.uGrey.value);
  const f = (sk, k, s, n) => k * (sun * s + sk) + n;
  const floor = new THREE.Color(f(0.4 * h.r + 0.6 * z.r, 0.17, c.r, 0.012), f(0.4 * h.g + 0.6 * z.g, 0.165, c.g, 0.009), f(0.4 * h.b + 0.6 * z.b, 0.145, c.b, 0.006));
  ENV.g.material.color.copy(floor);
  const rt = ENV.pm.fromScene(ENV.sc, 0, 1, 2000);
  if (prev) prev.dispose(); if (lean) ENV.pm._pingPongRenderTarget?.dispose();
  return rt;
}
