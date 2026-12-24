// earth.js — what a camera in orbit records, worked out for every dot of the screen in one pass: the ground or the sea
// under a line of sight, the clouds over it and their shadow, the air in between, the city lights, the sun. The pictures
// come from tiles.js, the air from air.js; globe.js says where the camera is.
//
// Lengths are in Earth radii. Directions are kept as east, north and up at the place straight under the camera: near
// the ground every length is then small and exact, where places counted from the middle of the Earth would jump about by
// a metre or so.
import * as THREE from 'three';
import { AIR_GLSL, airTables } from './air.js';
import { TILES_GLSL } from './tiles.js';
import { CLOUD_GLSL } from './cloud.js';

export const DAY = 0, CLOUD = 1, LIGHTS = 2, LAND = 3;     // the pyramids' places in the table

// One small square of noise that joins up with itself, made here: soft lumps (red), a second set (green), cells (blue).
let noiseTex = null;
export function noise() {
  if (noiseTex) return noiseTex;
  const S = 256, px = new Uint8Array(S * S * 4); let s = 4242; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const acc = [new Float32Array(S * S), new Float32Array(S * S), new Float32Array(S * S)];
  for (let c = 0; c < 2; c++) for (let o = 0; o < 5; o++) {
    const n = 8 << o, g = new Float32Array(n * n), a = 0.56 ** o; for (let i = 0; i < g.length; i++) g[i] = rnd() * 2 - 1;
    // (each size of lump starts at a place of its own: with their corners on top of each other they stood in rows)
    const line = () => { const at = rnd() * n, I = new Int32Array(S), F = new Float32Array(S); for (let i = 0; i < S; i++) { const t = i / S * n + at, k = Math.floor(t), f = t - k; I[i] = k % n; F[i] = f * f * f * (f * (f * 6 - 15) + 10); } return [I, F]; };
    const [I, F] = line(), [J, G] = line();
    for (let y = 0; y < S; y++) { const r0 = J[y] * n, r1 = ((J[y] + 1) % n) * n, v = G[y]; for (let x = 0; x < S; x++) { const i0 = I[x], i1 = (i0 + 1) % n, u = F[x]; acc[c][y * S + x] += a * ((g[r0 + i0] * (1 - u) + g[r0 + i1] * u) * (1 - v) + (g[r1 + i0] * (1 - u) + g[r1 + i1] * u) * v); } }
  }
  for (let o = 0; o < 3; o++) {                             // heaps of round cells, as fair-weather cloud stands
    const n = 9 << o, a = 0.6 ** o, X = new Float32Array(n * n), Y = new Float32Array(n * n); for (let i = 0; i < n * n; i++) { X[i] = rnd(); Y[i] = rnd(); }
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const u = x / S * n, v = y / S * n, i = Math.floor(u), j = Math.floor(v); let d = 9;
      for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) { const k = ((j + q + n) % n) * n + ((i + p + n) % n), e = i + p + X[k] - u, f = j + q + Y[k] - v; d = Math.min(d, e * e + f * f); }
      acc[2][y * S + x] += a * (0.5 - Math.sqrt(d));
    }
  }
  for (let c = 0; c < 3; c++) { let lo = 1e9, hi = -1e9; for (const v of acc[c]) { if (v < lo) lo = v; if (v > hi) hi = v; } for (let i = 0; i < S * S; i++) px[i * 4 + c] = Math.round((acc[c][i] - lo) / (hi - lo) * 255); }
  for (let i = 0; i < S * S; i++) px[i * 4 + 3] = 255;
  noiseTex = new THREE.DataTexture(px, S, S); noiseTex.wrapS = noiseTex.wrapT = THREE.RepeatWrapping; noiseTex.magFilter = THREE.LinearFilter; noiseTex.minFilter = THREE.LinearMipmapLinearFilter; noiseTex.generateMipmaps = true; noiseTex.needsUpdate = true;
  return noiseTex;
}
// The patterns made here (wind on the sea, the grain of clouds): how many times each square of noise goes round the
// Earth, and how far it is turned, so that no two of them line up with each other or with the compass.
export const GRAIN = [[23, 0.4], [118, 1.3], [640, 2.2], [3300, 0.7], [15100, 1.9], [71000, 2.7]];

const VERT = /* glsl */`
  uniform vec3 uF, uR, uU; varying vec3 vRay;
  void main() { vRay = uF + position.x * uR + position.y * uU; gl_Position = vec4( position.xy, 0.0, 1.0 ); }`;

const ON_MAP = /* glsl */`
// how far a point is from the place under the camera on the square map: e, m = its way east and north, R = its distance from the Earth's middle
vec2 onMap( float e, float m, float R, out float slat ) {
  float q = e * e + m * m, du = - q / ( R + sqrt( max( R * R - q, 0.0 ) ) ), w = ( R + du ) * uLat.y - m * uLat.x, k = e / w;
  float x = abs( k ) < 0.02 && w > 0.0 ? k * ( 1.0 - k * k / 3.0 ) : atan( e, w );
  float ds = ( m * uLat.y + du * uLat.x ) / R; slat = uLat.x + ds;
  float a = clamp( ds / ( 1.0 - uLat.x * slat ), -0.999999, 0.999999 ), y = abs( a ) < 0.02 ? a * ( 1.0 + a * a / 3.0 ) : 0.5 * log( ( 1.0 + a ) / ( 1.0 - a ) );
  return vec2( x, - y ) * 0.15915494;
}`;

const FRAG = /* glsl */`
precision highp float; precision highp int;
varying vec3 vRay;
uniform vec4 uEye;                                         // the camera: height; its distance from the middle squared, less one; the width of a dot at distance 1; how far the camera has opened up for the night
uniform vec2 uLat;                                         // sine and cosine of the latitude under it
uniform mat3 uWorld;                                       // from its east, north, up to the Earth's own axes
uniform vec3 uSun, uMoon, uMoonCol;
uniform vec4 uDusk;                                        // the light that shows the land by night to a camera close in, and (w) how far it is up: none from afar, and none in the film
uniform vec4 uGain;                                        // the camera's response: daylight, city lights, moonlight, the glow of the night air
uniform vec4 uCloud;                                       // how much cloud, how far it is thinned out, its sharpest level, its height
uniform vec4 uDetail;                                      // the sharpest level of NASA's ground, of the lights, of the land's shape; how near the ground's own colours are to those of the flight
uniform vec4 uFlare;                                       // how much of the sun is clear of the Earth, how strong the lens shows it, ice north, ice south (sine of the latitude it starts at)
uniform vec4 uGrain[ ${GRAIN.length} ];
uniform float uIn;                                         // the picture coming in over the plain one
uniform vec2 uPole; uniform float uFold;                   // uFold: the equator's row, counted from the camera's own
uniform sampler2D tNoise, tSeen, tEdge;
${AIR_GLSL}
${TILES_GLSL}
${CLOUD_GLSL}
uniform sampler2DArray tDay, tCloud, tLights, tLand, tPole;
const float VEIL = 0.66;                                   // (the haze of the air, held back a little as a filter on the lens does)
const float PI = 3.14159265, KM = ${(1 / 6371).toFixed(9)};
const vec3 LUM = vec3( 0.2126, 0.7152, 0.0722 );

${ON_MAP}
// a pattern of the list above; px: the size of a screen dot on the map. The map bunches up towards the poles, so there the
// pattern is laid on the plane of the pole instead (gPole: the place on it, gCap: how much of it).
vec2 gPole; float gCap;
vec3 grain( int i, vec2 dm, float px ) {
  vec4 g = uGrain[ i ]; float f = length( g.zw ), l = max( log2( px * f * 256.0 ), 0.0 ); vec3 c = vec3( 0.5 );
  if ( gCap < 1.0 ) c = textureLod( tNoise, vec2( dm.x * g.z - dm.y * g.w, dm.x * g.w + dm.y * g.z ) + g.xy, l ).rgb;
  if ( gCap > 0.0 ) c = mix( c, textureLod( tNoise, vec2( gPole.x * g.z - gPole.y * g.w, gPole.x * g.w + gPole.y * g.z ) * 0.37, max( l - 1.4, 0.0 ) ).rgb, gCap );
  return c;
}
// 0 where so many repeats of a pattern are in view that the eye would find them, 1 where a square of it is large
float large( int i, float px ) { return 1.0 - smoothstep( 1.0 / 260.0, 1.0 / 90.0, px * length( uGrain[ i ].zw ) ); }
float fairly( int i, float px ) { return 1.0 - smoothstep( 1.0 / 110.0, 1.0 / 45.0, px * length( uGrain[ i ].zw ) ); }       // (for a pattern that is broken up by another)
// between two levels the finer comes in over the middle of the way (so a view that needs little of it need not fetch it)
float part( float L ) { return clamp( ( fract( L ) - 0.3 ) * 2.5, 0.0, 1.0 ); }
vec3 ground( float L, vec2 dm ) {
  int z = int( L ); float k = part( L ); vec3 c = look( tDay, spotEdge( ${DAY}, z, dm ) ).rgb;
  return k > 0.0 ? mix( c, look( tDay, spotEdge( ${DAY}, z + 1, dm ) ).rgb, k ) : c;
}
// cloud is what is bright and white in NASA's picture (bright sand is bright and not white), less the even grey the
// sun's own glint lays on the sea there (tSeen, second part)
float white( vec3 c, float glare ) {
  float mn = min( c.r, min( c.g, c.b ) ), mx = max( c.r, max( c.g, c.b ) );
  float a = clamp( ( mn - 0.022 - glare ) / 0.90, 0.0, 1.0 ); a *= smoothstep( -0.03, 0.16, a );   // (haze is held back: it stops in a line where two passes meet)
  return a * smoothstep( 0.42, 0.74, mn / max( mx, 1e-3 ) );
}
// Where the satellite passed in the dark there is no picture. Real weather does not stop there, and a bald cap with a rim
// looks false, so what is missing is borrowed: the same day's clouds from as far on the other side of the equator, turned
// over so that the storms wind the right way, and from a third of the way round the Earth. Those are invented there.
// (tSeen, red: how far the picture is to be believed; the borrowed cloud fills the rest. Blue: borrow from the same
// latitude instead, where the other side of the equator has none either.)
float believe; // how far the last cloud read was a true one
vec2 borrowed( vec2 dm, float same ) { return vec2( dm.x + 0.31, same > 0.5 ? dm.y : 2.0 * uFold - dm.y + ( dm.y < uFold ? -0.085 : 0.085 ) ); }
// The borrowed picture. That far off the table goes no deeper than level 5: closer in it is enlarged, so the smoothed copy
// is taken, and at a square's edge its dots are blended with the next square's.
vec4 spare( int z, vec2 b, bool joined ) {
  vec3 at, by; float f, ok, ok2; int r, r2, l = min( z, 5 ); spotRaw( ${CLOUD}, l, b, at, f, ok, r ); vec4 c = textureLod( tCloud, at, 0.0 );
  vec2 e = at.xy * 256.0, o = min( e, 256.0 - e ); float n = min( o.x, o.y );
  if ( joined && n < 0.5 ) {
    vec2 way = o.x < o.y ? vec2( e.x < 128.0 ? -1.0 : 1.0, 0.0 ) : vec2( 0.0, e.y < 128.0 ? -1.0 : 1.0 );
    spotRaw( ${CLOUD}, l, b + way * ( n + 0.02 ) * exp2( - float( r ) - 8.0 ), by, f, ok2, r2 ); c = mix( c, textureLod( tCloud, by, 0.0 ), ( 0.5 - n ) * ok2 );
  }
  if ( z > 5 ) c.r = mix( c.r, c.g, min( float( z - 5 ) * 0.7, 1.0 ) );
  return c * ok;
}
float glareAt( vec2 dm ) { return textureLod( tSeen, uWin[ 0 ].xy + dm, 0.0 ).g * 0.35; }
// Past the picture's end towards a pole its own cloud first carries on: the picture is folded back over the end, so that
// thickness and grain are the same on both sides, and leant over so that a band goes on the way it was running (tEdge:
// globe.js, edges). past: how far past the end (the Earth's girth = 1; less than none before it), gone: the same, never less than none.
vec2 onward( vec2 dm, out float past, out float gone, out float lean ) {
  vec2 p = uWin[ 0 ].xy + dm; vec4 e = textureLod( tEdge, vec2( p.x, 0.5 ), 0.0 ); bool north = p.y < 0.5; lean = north ? e.y : e.w;
  past = north ? e.x - p.y : p.y - e.z; gone = max( past, 0.0 ); if ( past <= 0.0 ) return dm;
  vec2 w = vec2( sin( 6.2832 * ( 11.0 * p.x + 23.0 * p.y ) ) + sin( 6.2832 * ( 31.0 * p.y - 19.0 * p.x ) ), sin( 6.2832 * ( 13.0 * p.x - 17.0 * p.y ) ) + sin( 6.2832 * ( 29.0 * p.x + 11.0 * p.y ) ) );
  return dm + vec2( lean * gone, north ? 2.0 * gone : -2.0 * gone ) + w * 0.06 * gone;
}
// How far a place has passed over from the picture (0) to what is borrowed (1). Uneven, by the same patterns as the clouds'
// grain: a change along a line of latitude is seen for what it is, however slow.
float rough; // the unevenness here, read once for each dot of the screen (unevenAt)
float unevenAt( vec2 dm, float px ) { vec3 a = grain( 0, dm, px ); return ( ( a.r - 0.5 ) * 0.9 + ( a.g - 0.5 ) * 0.5 + ( grain( 1, dm, px ).r - 0.5 ) * 0.5 ) * 5.0; }
float passed( float past, float k ) {
  float T = max( smoothstep( -0.02, 0.045, past ), 1.0 - k ); return clamp( T + rough * T * ( 1.0 - T ), 0.0, 1.0 );
}
// One cloud gives way to another as clouds do: the thin of it goes first, the thick last.
float worn( float a, float t ) { float e = smoothstep( 0.12, 0.90, t ); return max( a - e, 0.0 ) / ( 1.0 - 0.6 * e ); }
// how much cloud, how high it stands, and which way it runs (cloud.js); soften: seen larger than its own dots
vec4 cloudAt( vec2 dm, int z, bool soften ) {
  float past, gone, lean; vec2 d = onward( dm, past, gone, lean ); vec4 seen = textureLod( tSeen, uWin[ 0 ].xy + d, 0.0 ), a = vec4( 0.0 ), c = a; float t = passed( past, seen.r ); believe = 1.0 - t;
  if ( t < 1.0 ) {
    Spot s = spotEdge( ${CLOUD}, z, d ); c = soften ? lookSoft( tCloud, s ) : look( tCloud, s ); float g = glareAt( d ); if ( gone > 0.0 && z > 5 && s.size > exp2( -13.5 ) ) c.r = mix( c.r, c.g, min( float( z - 5 ) * 0.7, 1.0 ) );
    a = vec4( cloudOf( c.r, g ), cloudOf( c.g, g ), c.ba * 2.0 - s.ok ); if ( gone > 0.0 ) a.w *= clamp( abs( lean ) * 1.4 - 1.0, -1.0, 1.0 );       // (folded over, streaks run the other way; leant over, as before)
  }
  if ( t > 0.0 ) {
    vec2 b = borrowed( gone > 0.0 ? dm : d, seen.b ); c = spare( z, b, true ); float g = glareAt( b ); c = vec4( cloudOf( c.r, g ), cloudOf( c.g, g ), c.b * 2.0 - 1.0, ( c.a * 2.0 - 1.0 ) * ( seen.b > 0.5 ? 1.0 : -1.0 ) );
    a.x = worn( a.x, t ); a.y = worn( a.y, t ); c.x = worn( c.x, 1.0 - t ); c.y = worn( c.y, 1.0 - t ); a = c.y > a.y ? vec4( max( a.x, c.x ), c.yzw ) : vec4( max( a.x, c.x ), a.yzw );
  }
  return a;
}
// the height alone, for the light and the shade
float cloudPlain( vec2 dm, float L ) {
  int z = int( L ); float past, gone, lean; vec2 d = onward( dm, past, gone, lean ); vec4 seen = textureLod( tSeen, uWin[ 0 ].xy + d, 0.0 ); float t = passed( past, seen.r ), f = part( L ), a = 0.0;
  if ( t < 1.0 ) { float g = glareAt( d ); for ( int i = 0; i < 2; i ++ ) if ( i == 0 || f > 0.0 ) a = mix( a, cloudOf( look( tCloud, spotEdge( ${CLOUD}, z + i, d ) ).g, g ), i == 0 ? 1.0 : f ); }
  if ( t > 0.0 ) { vec2 b = borrowed( gone > 0.0 ? dm : d, seen.b ); a = max( worn( a, t ), worn( cloudOf( spare( z, b, false ).g, glareAt( b ) ), 1.0 - t ) ); }
  return a;
}
#ifdef CLOUD_FINE
// a pattern drawn out along the way the cloud runs (way: the direction, as long as the cloud is streaky there)
vec3 streak( int i, vec2 dm, vec2 way, float px ) {
  float dot1 = 1.0 / ( 256.0 * length( uGrain[ i ].zw ) ); vec2 d = way * dot1 * 6.0; px = max( px, 3.0 * dot1 * length( way ) );      // (dot1: a dot of the pattern. Steps wider than what is read would show as copies of it side by side)
  vec3 s = vec3( 0.0 ); for ( int k = 0; k < 6; k ++ ) s += grain( i, dm + d * ( float( k ) - 2.5 ), px );
  return ( s / 6.0 - 0.5 ) * ( 1.0 + 0.8 * length( way ) );
}
#endif
float thin( float a ) { float c = uCloud.y; return clamp( ( a - c ) / max( 1.0 - c, 0.02 ), 0.0, 1.0 ); }

// Three colours stand in for the whole spectrum, which turns the air's blue towards violet: set back to the blue it is.
vec3 tint( vec3 L ) { return vec3( L.r * 0.74, L.g * 0.92, L.b * 0.90 ) * VEIL; }

// (a camera set for daylight takes a well risen sun as white; towards dusk its colour is let through)
vec3 balance( vec3 S, float mu ) { return mix( S, vec3( dot( S, LUM ) ), 0.65 * smoothstep( 0.12, 0.45, mu ) ); }

void main() {
  vec3 rd = normalize( vRay ), col = vec3( 0.0 ); float cover = 0.0;
  float h = uEye.x, c0 = uEye.y, b = ( 1.0 + h ) * rd.z, q = b * b - c0, cs = ( 1.0 + h ) * uSun.z, nu = dot( rd, uSun );
  float cT = c0 - ( TOP * TOP - 1.0 ), qT = b * b - cT;
  float low = b < 0.0 ? - q / ( 1.0 + sqrt( max( 1.0 - q, 0.0 ) ) ) : h;       // how high over the ground the line of sight passes
  float dotW = uEye.z * max( - b, 1e-5 ), solid = b < 0.0 ? clamp( 0.5 - low / dotW, 0.0, 1.0 ) : 0.0;
  vec3 through = vec3( 1.0 );
  if ( qT > 0.0 && ! ( b > 0.0 && cT > 0.0 ) ) {
    float rT = sqrt( qT ), tA = max( - b - rT, 0.0 ), tB = - b + rT;
    if ( solid > 0.0 ) {
      float rq = sqrt( max( q, 0.0 ) ), t = c0 / ( - b + rq );
      vec3 P = rd * t, La, Ta; float e = P.x, m = P.y, qq = e * e + m * m, slat;
      vec3 n = vec3( e, m, sqrt( max( 1.0 - qq, 0.0 ) ) );
      float mv = max( rq, 1e-3 ), mu = dot( n, uSun ), dt = uEye.z * t;            // (the way up at the point, times the line of sight, is just that root)
      vec2 dm = onMap( e, m, 1.0, slat ); float clat = sqrt( max( 1.0 - slat * slat, 1e-6 ) );
      float dotM = dt / ( 2.0 * PI * max( clat, 0.02 ) );                         // a screen dot on the map
      float slant = log2( 1.0 / mv ), L0 = clamp( - log2( dotM * 256.0 ) - 0.3 - 0.55 * slant, 0.0, 17.0 );
      vec3 north = normalize( vec3( 0.0, uLat.y, uLat.x ) - n * slat ), east = cross( north, n );
      vec2 mp = vec2( dm.x, clamp( dm.y, -0.4999 - uWin[ 0 ].y + 0.5, 0.4999 - uWin[ 0 ].y + 0.5 ) );

      float dusk = ( 1.0 - smoothstep( 0.0, 0.26, mu ) ) * step( 1e-5, uDusk.w );
      { vec3 w0 = uWorld * n; gCap = smoothstep( 0.90, 0.95, abs( slat ) ); gPole = w0.xz; }

      /* ---------------------------------- what the ground is */
      vec3 alb = ground( L0, mp ), blue = alb;
      if ( L0 > uDetail.x ) { Spot s = spotAt( ${DAY}, int( uDetail.x ), mp ); blue = lookSoft( tDay, s ).rgb; }
      float fine = smoothstep( uDetail.x, uDetail.x + 1.0, L0 );                 // 1 where the picture is Esri's (sharper, and its sea a map of the sea floor)
      float lum = dot( alb, LUM );
      float wet = smoothstep( 0.22, 0.48, ( alb.b - alb.r ) / ( alb.b + alb.r + 0.0015 ) ) * ( 1.0 - smoothstep( 0.45, 0.7, alb.r / max( alb.g, 1e-4 ) ) * smoothstep( 0.1, 0.3, lum ) );
      wet = max( wet, 1.0 - smoothstep( 0.0022, 0.0050, lum ) );
      // Close in, colour alone is not enough: wooded slopes in shade are as blue as a lake, and a muddy harbour is not. There
      // the coarser Blue Marble has its say too, and where the heights are known, that water lies flat.
      float wb = max( smoothstep( 0.12, 0.40, ( blue.b - blue.r ) / ( blue.b + blue.r + 0.0015 ) ), 1.0 - smoothstep( 0.0022, 0.0060, dot( blue, LUM ) ) );
      if ( fine > 0.0 ) { wet *= mix( 1.0, max( wb, smoothstep( 0.50, 0.70, ( alb.b - alb.r ) / ( alb.b + alb.r + 0.0015 ) ) ), fine ); wet = max( wet, fine * wb * ( 1.0 - smoothstep( 0.03, 0.08, lum ) ) ); }
      vec4 lie = vec4( 0.0 );
#ifdef RELIEF
      if ( L0 > 3.5 ) {
        float Ll = min( L0, uDetail.z ); int z = int( Ll ); float k = part( Ll ); lie = look( tLand, spotAt( ${LAND}, z, mp ) ); if ( k > 0.0 ) lie = mix( lie, look( tLand, spotAt( ${LAND}, z + 1, mp ) ), k );
        if ( fine > 0.0 && lie.a > 0.5 ) wet = max( wet, fine * ( 1.0 - smoothstep( 0.004, 0.013, lie.b ) ) * ( 1.0 - smoothstep( 0.03, 0.07, lum ) ) * ( 1.0 - smoothstep( 0.028, 0.045, dot( blue, LUM ) ) ) );       // (dark in both pictures, and no height at all: a harbour)
        if ( lie.a > 0.5 ) wet *= 1.0 - smoothstep( 0.10, 0.20, length( lie.xy * 2.0 - 1.0 ) );
        if ( lie.a > 0.5 ) wet *= 1.0 - smoothstep( 0.90, 0.93, abs( slat ) ) * smoothstep( 0.10, 0.16, lie.b );       // (rock in blue shade among the ice is not water)
      }
#endif
      float pole = smoothstep( 0.9903, 0.9948, abs( slat ) ); vec3 nw = uWorld * n; vec2 pu = vec2( 0.0 ); float side = slat > 0.0 ? 0.0 : 1.0;
      if ( pole > 0.0 ) {                                                         // past the map's edge: NASA's own polar pictures
        vec2 a = nw.xz / ( 1.0 + abs( nw.y ) ); a = side < 0.5 ? vec2( a.x + a.y, a.y - a.x ) * 0.70710678 * uPole.x : a * vec2( 1.0, -1.0 ) * uPole.y;
        pu = 0.5 + 0.5 * a; vec4 p = soft( tPole, vec3( pu, side ) ); if ( p.a > 0.5 ) { alb = mix( alb, p.rgb, pole ); blue = mix( blue, p.rgb, pole ); lum = dot( alb, LUM ); }
        float w = smoothstep( 0.3, 0.6, ( alb.b - alb.r ) / ( alb.b + alb.r + 0.0015 ) ); wet = mix( wet, w, pole );
      }
      // The sea. NASA's Blue Marble has it as it looks from orbit: near black where it is deep, turquoise over banks and
      // reefs. Esri's picture has a map of the sea floor there, right only where Blue Marble says the bottom shows.
      vec3 g1 = grain( 1, dm, dotM ), g0 = grain( 0, dm, dotM );
      float bank = smoothstep( 0.010, 0.060, dot( blue, LUM ) );
      vec3 deep = mix( vec3( 0.0010, 0.0070, 0.0250 ), vec3( 0.0022, 0.0105, 0.0190 ), smoothstep( 0.55, 0.95, abs( slat ) + ( g0.r - 0.5 ) * 0.5 ) );
      vec3 shoal = max( mix( blue, alb, fine ) - vec3( 0.0006, 0.0015, 0.0068 ), 0.0 ) * 0.62;
      vec3 sea = deep + shoal * mix( 1.0, bank, fine );
      float ice = slat > 0.0 ? uFlare.z : uFlare.w; ice = wet * smoothstep( ice - 0.012, ice + 0.012, abs( slat ) + ( g1.r - 0.5 ) * 0.03 + ( g0.g - 0.5 ) * 0.03 );
      // (Blue Marble has its forests darker than a camera records them)
      vec3 land = mix( alb, vec3( lum ), 0.05 ); land *= 1.0 + 0.85 * ( 1.0 - smoothstep( 0.02, 0.16, lum ) ) * ( 1.0 - wet );
      // (its red soils are far redder than any other camera has them, and under the blue of the air they went mauve: ochre again)
      { float v = max( 0.56 * land.r - land.g, 0.0 ); land += vec3( -0.10, 0.85, 0.10 ) * v; }
      { float v = max( land.g - land.r, 0.0 ); land += vec3( 0.50, 0.0, -0.10 ) * v; float w = smoothstep( 0.40, 0.65, lum ); land = mix( land, dot( land, LUM ) * vec3( 0.95, 1.0, 1.06 ), 0.85 * w ); }       // (snow is white, and a little blue in itself)
      vec3 body = mix( land, sea, wet );
      if ( ice > 0.0 ) {                                                          // the pack: floes run together, with open leads where it thins (guessed; no picture shows it in the dark months)
        vec3 g2 = grain( 2, dm, dotM ), g3 = grain( 3, dm, dotM ); float k1 = large( 1, dotM ), k2 = large( 2, dotM ), k3 = large( 3, dotM ), e2 = ( g2.g - 0.5 ) * k2, m = 0.3 + ( g1.g - 0.5 ) * 0.6 * k1 + g0.r * 0.4 + e2 * 0.35 + ( g3.g - 0.5 ) * k3 * 0.25;
        float lead = smoothstep( 0.035, 0.0, abs( g1.r - 0.5 + e2 * 0.5 + ( g3.r - 0.5 ) * k3 * 0.15 ) ) * 0.45 * k1;
        ice *= smoothstep( 0.30, 0.44, m + 0.10 ) * ( 1.0 - lead ); body = mix( body, vec3( 0.60, 0.67, 0.74 ) * ( 0.86 + 0.25 * ( g0.g - 0.5 ) + 0.30 * ( g1.b - 0.5 ) * k1 + 0.4 * ( g2.r - 0.5 ) * k2 ), ice );
      }
      float water = wet * ( 1.0 - ice );

      // the lie of the land, for the sun to fall on as it stands
      vec3 ln = n; float relief = 1.0;
#ifdef RELIEF
      if ( lie.a > 0.5 ) { vec2 s = lie.xy * 2.0 - 1.0; s = sign( s ) * s * s * 2.0 * ( 1.0 - water ) * ( 1.0 - pole ); ln = normalize( n - east * s.x - north * s.y ); relief = 1.0 - 0.35 * clamp( length( s ), 0.0, 1.0 ); }
#endif

      /* ---------------------------------- the clouds over it */
      float hc = uCloud.w, cl = 0.0, shade = 1.0; vec3 clCol = vec3( 0.0 );
      vec3 wide = look( tDay, spotAt( ${DAY}, min( int( L0 ), 5 ), dm ) ).rgb;
      float have = uCloud.x * ( 1.0 - smoothstep( 0.42, 0.66, min( wide.r, wide.b ) ) );       // (white ice on the ground is not cloud. Judged over a wide stretch: a single glacier is not cut out of the cloud over it)
      if ( slat < -0.9 ) have *= 1.0 - max( pole, smoothstep( 0.90, 0.93, - slat ) * smoothstep( 0.10, 0.16, lie.b ) );       // (nor is the dark rock that stands out of it a gap in cloud)
      if ( have > 0.004 && c0 > hc * 2.2 ) {
        float cq = b * b - ( c0 - hc * ( 2.0 + hc ) ), tc = ( c0 - hc * ( 2.0 + hc ) ) / ( - b + sqrt( max( cq, 0.0 ) ) ), sl;
        vec2 cm = onMap( rd.x * tc, rd.y * tc, 1.0 + hc, sl ); cm.y = clamp( cm.y, -0.4999 - uWin[ 0 ].y + 0.5, 0.4999 - uWin[ 0 ].y + 0.5 );
        float Lc = min( L0, uCloud.z ); int z = int( Lc ); float k = part( Lc ), over = L0 - Lc;
        rough = unevenAt( cm, dotM ); vec4 cv = cloudAt( cm, z, over > 0.4 ); float real = believe;
        if ( k > 0.0 ) cv = mix( cv, cloudAt( cm, z + 1, false ), k );
        float fine = cv.x - cv.y, a = cv.y + fine * mix( 1.0, smoothstep( 0.012, 0.07, abs( fine ) ), clamp( ( Lc - 5.0 ) / 3.0, 0.0, 1.0 ) ) * ( 1.0 - 0.8 * smoothstep( 0.0, 1.4, over ) ), tall = cv.y;       // (what the smoothing took away is put back where there was much of it: faint ripples are the JPEG's own)
        if ( pole > 0.0 ) { a = mix( a, white( soft( tPole, vec3( pu, 2.0 + side ) ).rgb, 0.0 ), pole ); tall = mix( tall, a, pole ); }
        // the sun's way along the map, and how far cloud of this height throws its shade
        vec3 lamp = mu > -0.06 ? uSun : uMoon; float ml = dot( n, lamp ); vec3 st = lamp - n * ml; float sl1 = max( length( st ), 1e-4 ); vec2 sd = vec2( dot( st, east ), - dot( st, north ) ) / sl1 / ( 2.0 * PI * clat ); float up = max( ml, 0.03 ), tanS = up / sl1, swell = 0.0;
#ifdef CLOUD_FINE
        // Grain finer than NASA's dots, drawn out the way the cloud runs: edges fray, decks break into cells.
        // (and thick decks, which NASA's picture has burnt to plain white, get their swells back, lit from the sun's side)
        float over2 = max( L0 - uCloud.z, 0.0 ), g = 0.0, near = smoothstep( -0.8, 1.2, L0 - 7.5 ); float lw = smoothstep( 0.15, 0.75, length( cv.zw ) ); vec2 way = lw > 1e-3 ? normalize( cv.zw ) : vec2( 1.0, 0.0 );
        way = vec2( sqrt( max( 0.5 + 0.5 * way.x, 0.0 ) ), ( way.y < 0.0 ? -1.0 : 1.0 ) * sqrt( max( 0.5 - 0.5 * way.x, 0.0 ) ) ) * lw;
        { vec3 w = grain( 2, cm, dotM ) - 0.5; vec2 wm = cm + w.rg * 0.00005; vec3 a2 = streak( 2, cm, way, dotM ), a3 = streak( 3, wm, way, dotM ), a4 = streak( 4, wm, way, dotM ); float l3 = fairly( 3, dotM );
          float g2 = a2.r + a2.g * 0.4; g = g2 / ( 1.0 + 2.5 * abs( g2 ) ) * 1.3 * near * fairly( 2, dotM ) + ( a3.r * 0.6 + a3.b * 0.35 ) * l3 + ( a4.r * 0.5 + a4.b * 0.35 ) * large( 4, dotM );
          vec3 w1 = grain( 1, cm, dotM ), w1s = grain( 1, cm + sd * 11.0 * KM, dotM ), w2s = grain( 2, cm + sd * 2.6 * KM, dotM );
          float some = mix( 0.25, 1.3, smoothstep( 0.36, 0.66, w1.g * 0.85 + w.g * 0.15 + 0.075 ) );       // (smooth sheets here, broken ones there)
          swell = ( ( w1.r - w1s.r ) * 1.2 + ( w1.b - w1s.b ) * 0.3 ) * large( 1, dotM ) + ( ( w.r + 0.5 - w2s.r ) * 1.0 + ( w.b + 0.5 - w2s.b ) * 0.2 ) * fairly( 2, dotM );
          if ( l3 > 0.0 ) { vec3 b3 = streak( 3, wm + sd * 0.5 * KM, way, dotM ); swell += ( ( a3.r - b3.r ) * 1.0 + ( a3.b - b3.b ) * 0.25 ) * l3; }
          swell *= smoothstep( 0.25, 0.8, a ) * some; g *= some; }
        a = clamp( a + g * ( 0.18 + 0.9 * a * ( 1.0 - a ) ) * smoothstep( 0.02, 0.2, a ), 0.0, 1.0 );
#endif
        have *= mix( 1.0 - smoothstep( 0.945, 0.985, abs( slat ) ), 1.0, real );      // (nothing borrowed over the pole itself: it would be drawn out into rays)
        float a0 = thin( a ); cl = ( 1.0 - ( 1.0 - a0 ) * ( 1.0 - a0 * 0.75 ) ) * have;
        // tall cloud stands in the light and in its neighbours' way
        float H = 11.0 * KM, lit = 1.0, face = 0.0;
#ifdef CLOUD_SHADE
        float t0 = thin( tall ), base = t0 * H, run = max( dotM * 2.0 * PI * clat * 1.6, 1.1 * KM );
        for ( int i = 0; i < CLOUD_SHADE; i ++ ) {
          float d = run * ( i == 0 ? 1.0 : i == 1 ? 2.7 : 6.5 ), ai = thin( cloudPlain( cm + sd * d, max( Lc - float( i ) * 0.7, 0.0 ) ) ), over1 = ( ai * H - base ) / d;
          if ( i == 0 ) face = clamp( ( t0 - ai ) * H * 0.7 / d, -0.45, 0.45 );
          lit *= 1.0 - 0.45 * smoothstep( tanS * 0.6, tanS * 0.6 + 0.45, over1 );
        }
#endif
        vec3 dir = balance( sunAt( ( 3.0 + 7.0 * a0 ) * KM, mu ), mu ), amb = skyAt( mu, 1.0 );
        face += swell; face *= ( 1.0 - pole ) / sqrt( 1.0 + 1.8 * face * face ); lit = mix( lit, 1.0, pole );       // (bent over gently: cut off, whole patches came out one flat grey)
        float slope = clamp( ( ml + face * sl1 ) / sqrt( 1.0 + face * face ), 0.0, 1.0 );
        // light that comes through thin cloud towards the camera: strongest looking towards the sun
        float fw = pow( clamp( nu * 0.5 + 0.5, 0.0, 1.0 ), 12.0 ), silver = ( 1.0 - a0 ) * fw * 2.2;
        clCol = ( dir * ( slope * lit * mix( 0.52, 0.92, smoothstep( 0.10, 1.0, a0 ) ) + silver * smoothstep( -0.05, 0.1, mu ) * 0.35 ) + amb * 0.80 + dir * mu * body * 0.12 ) * uGain.x;
        clCol += uDusk.rgb * dusk * mix( 0.70, 1.1 * slope * lit, smoothstep( -0.06, -0.20, mu ) ) * mix( 0.16, 0.55, a0 );       // (no step where the shading changes over from the sun to the moon)
        clCol += uMoonCol * ( mu > -0.06 ? max( dot( n, uMoon ), 0.0 ) : slope * lit ) * mix( 0.16, 0.55, a0 * a0 ) * uGain.z;
        // the shade on the ground: cloud on the way to the sun
        float reach = min( hc / tanS, 0.012 ); shade = 1.0 - 0.80 * thin( cloudPlain( mp + sd * reach, max( min( L0, uCloud.z ) - 0.8, 0.0 ) ) ) * have * smoothstep( 0.0, 0.06, mu );
      }

      /* ---------------------------------- the light on it */
      vec3 S0 = balance( sunAt( 0.0, mu ), mu ), sk = skyAt( mu, 0.0 );
      float ls = max( dot( ln, uSun ), 0.0 ); ls = mix( max( mu, 0.0 ), ls, 0.85 );
      // (by moonlight a camera, like the eye, finds next to no colour)
      vec3 light = ( S0 * ls * shade + sk * relief * ( 0.55 + 0.45 * shade ) ) * uGain.x;
      vec3 Lg = body * light + mix( body, vec3( dot( body, LUM ) ), 0.8 ) * uMoonCol * max( dot( ln, uMoon ), 0.0 ) * uGain.z;
      // Close in, a place has to be found by night too: a soft light from halfway up the north-west, as on a night of full
      // moon, with some of the land's colour left in it, and a thin blue veil of air. The sea has only the veil, and stays the darker.
      if ( dusk > 0.0 ) {
        float fall = max( dot( ln, normalize( n + ( north - east ) * 0.62 ) ), 0.0 ) * 1.33;
        Lg += uDusk.rgb * dusk * ( mix( body, vec3( dot( body, LUM ) ), 0.55 ) * ( 0.42 + 0.58 * fall ) / ( 1.0 + ( 1.2 + 1.4 * smoothstep( 2.5, 5.0, L0 - 8.0 ) ) * lum ) + vec3( 0.004, 0.008, 0.014 ) * mix( 1.7, 1.0, water ) / max( mv, 0.25 ) );
      }
      // Sunlight thrown back by the waves. How the slopes of the sea are spread for a wind is Cox and Munk's measurement
      // (1954); the wind comes in patches, and currents and films of oil lie across it in streaks.
      if ( water > 0.01 ) {
        vec3 hv = normalize( uSun - rd ); float ch = max( dot( hv, n ), 1e-3 ), tan2 = ( 1.0 - ch * ch ) / ( ch * ch );
        float px = dotM / max( mv, 0.06 ); vec3 g2 = grain( 2, dm + ( g1.rg - 0.5 ) * 0.004, px ), g3 = grain( 3, dm + ( g2.rg - 0.5 ) * 0.0008, px );      // (seen slantwise a dot covers more of the sea)
        float wind = 1.0 + 7.5 * smoothstep( 0.25, 0.75, g0.r * 0.6 + g1.g * 0.4 );
        float film = ( g2.g - 0.5 ) * 0.9 + ( g3.r - 0.5 ) * 0.5 + ( g1.r - 0.5 ) * 0.5 + smoothstep( 0.10, 0.0, abs( g2.r - 0.5 ) ) * smoothstep( 0.45, 0.7, g1.r ) * 0.18;
        float s2 = ( 0.003 + 0.00512 * wind ) * clamp( 1.0 - film * 0.6, 0.5, 1.6 );
        float F = 0.02 + 0.98 * pow( 1.0 - max( dot( hv, - rd ), 0.0 ), 5.0 );
        float gl = F * exp( - tan2 / s2 ) / ( PI * s2 ) / ( 4.0 * max( mv, 0.30 ) * ch * ch * ch * ch );
        float Fs = 0.02 + 0.98 * pow( 1.0 - mv, 5.0 ) / ( 1.0 + 22.7 * pow( s2 * 2.0, 0.75 ) );
        float gs = 1.7 * ( 1.0 - exp( - gl * PI * uDetail.w / 1.7 ) ); vec3 Sg = mix( S0, vec3( dot( S0, LUM ) ) * mix( vec3( 1.0 ), vec3( 1.0, 1.0, 0.97 ), smoothstep( 0.1, 0.8, gs ) ), 0.9 * smoothstep( 0.2, 0.6, mu ) );       // (silver, a warm white where it is strongest)
        Lg += water * ( Sg * smoothstep( 0.0, 0.05, mu ) * gs * shade + sk * Fs * 1.3 ) * uGain.x;
        vec3 hm = normalize( uMoon - rd ); float cm2 = max( dot( hm, n ), 1e-3 ), t2 = ( 1.0 - cm2 * cm2 ) / ( cm2 * cm2 );
        Lg += water * uMoonCol * uGain.z * 0.012 * exp( - t2 / s2 ) / s2 / ( 4.0 * max( mv, 0.2 ) );
      }

      /* ---------------------------------- the lights of the towns */
      vec3 town = vec3( 0.0 ); float dark = 1.0 - smoothstep( -0.12, 0.02, mu );
      if ( dark > 0.0 && uGain.y > 0.0 ) {
        float Ln = min( L0, uDetail.y ); int z = int( Ln ); float k = part( Ln ); Spot s = spotEdge( ${LIGHTS}, z, mp ); vec3 c = ( L0 > Ln + 0.4 ? lookSoft( tLights, s ) : look( tLights, s ) ).rgb; if ( k > 0.0 ) c = mix( c, look( tLights, spotAt( ${LIGHTS}, z + 1, mp ) ).rgb, k );
        vec3 wide = look( tLights, spotAt( ${LIGHTS}, max( z - 3, 0 ), mp ) ).rgb;
        // (the picture shows the unlit land too, in blue: three times as much blue as red, where a lamp has less blue than red)
        float g = clamp( ( c.r - 0.31 * c.b ) * 1.34 - 0.002, 0.0, 1.0 ), w = clamp( ( wide.r - 0.31 * wide.b ) * 1.34 - 0.002, 0.0, 1.0 );
        float street = 1.0, past = L0 - mix( uDetail.y, 8.0, uDusk.w ), near = smoothstep( 0.0, 1.3, past ), core = 1.0;
        // Where the land is shown too (uDusk), the lights let it through: brightest in the middle of a city and dying away
        // towards its edge, never on the water, with the blocks of the photograph in them; and from very close the roofs,
        // which are to be seen anyway, no longer all shine. (8: a phone has a coarser picture of the lights, drawn out soft here)
        if ( uDusk.w > 0.0 ) { core = mix( 1.0, ( 0.45 + 0.55 * smoothstep( 0.05, 0.95, w ) ) * ( 0.24 + 1.6 * smoothstep( mix( 0.03, 0.06, fine ), mix( 0.17, 0.30, fine ), lum ) ), uDusk.w ); street = core; }
        // closer than those dots go, the streets and blocks of the photograph carry the light (and a scatter of lamps, though
        // not on the water or in the woods, nor so close that they would be seen as spots)
        float lamp = 0.0; if ( near > 0.0 ) { vec3 k = grain( 5, dm, dotM ); street = mix( street, 0.018 * smoothstep( 0.03, 0.09, lum ) + 0.60 * smoothstep( 0.14, 0.44, lum ) + 4.0 * smoothstep( 0.35, 0.75, lum ) + 1.2 * ( 1.0 - uDusk.w * smoothstep( 2.0, 3.5, past ) ) * smoothstep( 0.60, 0.85, k.b ) * ( 1.0 - wet ) * smoothstep( 0.020, 0.070, lum ) * smoothstep( 1.0 / 900.0, 1.0 / 260.0, dotM * length( uGrain[ 5 ].zw ) ), near ); lamp = near * 0.7 * smoothstep( 0.62, 0.38, k.r ); }       // (lamp: here still the old orange ones)
        street = mix( street, min( street, 0.5 ), near * ( 1.0 - smoothstep( 0.06, 0.40, g ) ) );      // (bare sand shines by day, not by night)
        street *= ( 1.0 - 0.85 * wet * uDusk.w ) * ( 1.0 - 0.7 * uDusk.w * smoothstep( 2.5, 5.0, past ) );
        float bright = g * ( mix( 1.3, 0.16, smoothstep( 3.0, 7.0, L0 ) ) + 1.9 * g ) * street;     // (from far off a town is a fraction of a dot, and its light is spread over all of it)
        town = mix( vec3( 1.0, 0.52, 0.18 ), vec3( 1.0, 0.84, 0.62 ), clamp( smoothstep( 0.12, 0.80, g * mix( min( core * 1.4, 1.0 ), 1.0, near ) ) + ( g0.g - 0.5 ) * 0.3 - lamp, 0.0, 1.0 ) ) * bright + vec3( 1.0, 0.58, 0.26 ) * w * mix( 0.022, 0.005, near ) * ( 1.0 - near * smoothstep( 0.09, 0.03, lum ) );
        town += vec3( 1.0, 0.64, 0.32 ) * g * uDusk.w * near * ( 1.0 - wet ) * ( 1.0 - smoothstep( 3.0, 5.0, past ) ) * 0.40 * pow( clamp( ( lum - 0.015 ) / 0.20, 0.0, 1.0 ), 1.2 );       // (a town's glow over its blocks, so that its outline is seen)
        town *= dark * uGain.y * mix( 1.0, 0.16, cl );
      }

      air( c0, b, cs, nu, tA, t, true, La, Ta ); La = tint( La ); Ta = pow( Ta, vec3( VEIL ) );
      vec3 Tc = pow( Ta, vec3( 0.42 ) ), Lc2 = La * vec3( 0.52, 0.50, 0.47 );       // what of the air lies above the cloud
      vec3 gnd = La * PI * uGain.x + Ta * ( Lg + town );
      col = mix( gnd, Lc2 * PI * uGain.x + Tc * clCol + Ta * town, cl );
      // White light seen through blue air (the sun's path on the sea, thin haze over it) comes out short of green, a mauve no
      // picture from orbit shows: where a dot is close to grey, green is brought up to between the other two.
      { float mx = max( col.r, max( col.g, col.b ) ), k = smoothstep( 0.22, 0.55, min( col.r, min( col.g, col.b ) ) / max( mx, 1e-4 ) ) * smoothstep( 0.10, 0.35, mu ); col.g = max( col.g, mix( col.g, sqrt( max( col.r * col.b, 0.0 ) ), k ) ); }
      cover = 1.0; through = vec3( 0.0 );
    }
    if ( solid < 1.0 ) {
      vec3 Lm, Tm; air( c0, b, cs, nu, tA, tB, false, Lm, Tm ); Lm = tint( Lm ) * PI * uGain.x;
      // The night air's own faint light: oxygen about 95 km up, green, seen as a line because the eye looks along the layer.
      float hk = low * 6371.0, gl = exp( - pow( ( hk - 94.0 ) / 4.5, 2.0 ) ) + 0.35 * smoothstep( 0.0, 90.0, hk ) * step( hk, 94.0 );
      vec3 px = ( rd * max( - b, 0.0 ) + vec3( 0.0, 0.0, 1.0 + h ) ); float lit = dot( px, uSun ) / max( length( px ), 0.1 );
      Lm += vec3( 0.20, 0.62, 0.24 ) * gl * uGain.w * ( 1.0 - smoothstep( -0.30, -0.12, lit ) );
      col = mix( Lm, col, solid ); through = mix( Tm, vec3( 0.0 ), solid ); cover = mix( 1.0 - dot( Tm, LUM ), 1.0, solid );
    }
  }
  // the sun: its disc through whatever air is in the way, and the little a clean lens adds round it
  float th = length( rd - uSun ), disc = 1.0 - smoothstep( 0.00455, 0.00455 + max( uEye.z, 0.0002 ), th );
  if ( nu > 0.0 ) {
    float r = min( th / 0.00465, 1.0 ); col += disc * through * ( 30.0 * ( 1.0 - 0.6 * ( 1.0 - sqrt( max( 1.0 - r * r, 0.0 ) ) ) ) ) * uGain.x;
    float g = 0.00006 / ( th * th + 0.00004 ) + 0.0035 / ( th + 0.02 ) * smoothstep( 1.1, 0.0, th );
    col += vec3( 1.0, 0.95, 0.88 ) * g * uFlare.x * uFlare.y;
  }
  // The game's tone curve takes the least of the three colours out of everything dark, which in a picture this dark turns
  // forest to teal and dusk to blood red: most of that is put back beforehand.
  #ifdef TONE_MAPPING
  { float ex = max( toneMappingExposure, 1e-3 ), m = max( min( col.r, min( col.g, col.b ) ), 0.0 ) * ex; col += mix( 0.75, 0.30, uEye.w ) * cover * ( ( m < 0.04 ? 0.4 * sqrt( m ) : m + 0.04 ) - m ) / ex; }
  #endif
  // (a grain finer than one step of the screen's colours, so that the long soft slopes of light show no bands)
  float dith = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ) - 0.5;
  gl_FragColor = vec4( max( col, 0.0 ), cover );
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor.rgb += dith / 255.0; gl_FragColor *= uIn;
}`;

// The shader above takes a graphics driver seconds to make ready the first time. This small one is ready at once and
// shows the same Earth from its coarse pictures, plainly lit, until then.
const PLAIN = /* glsl */`
precision highp float; precision highp int;
varying vec3 vRay; uniform vec4 uEye, uGain, uCloud, uDetail; uniform vec2 uLat; uniform vec3 uSun, uMoon, uMoonCol; uniform vec4 uDusk;
${TILES_GLSL}
uniform sampler2DArray tDay, tCloud, tLights; uniform sampler2D tSeen, tEdge; uniform float uFold; const float PI = 3.14159265;
${ON_MAP}
// The clouds past the end of the day's picture, as the shader above has them (onward, borrowed, worn), in short: folded
// back over the end, then giving way raggedly to those from the other side. Simply faded out they stopped in a line.
float thick( vec2 dm, int z ) { float c = look( tCloud, spotAt( ${CLOUD}, z, dm ) ).r; return smoothstep( 0.02, 0.75, c * c ); }
float worn( float a, float t ) { float e = smoothstep( 0.12, 0.90, t ); return max( a - e, 0.0 ) / ( 1.0 - 0.6 * e ); }
float clouds( vec2 dm, int z ) {
  vec2 p = uWin[ 0 ].xy + dm; vec4 e = textureLod( tEdge, vec2( p.x, 0.5 ), 0.0 ); bool north = p.y < 0.5; float past = north ? e.x - p.y : p.y - e.z, gone = max( past, 0.0 );
  vec2 w = vec2( sin( 6.2832 * ( 11.0 * p.x + 23.0 * p.y ) ) + sin( 6.2832 * ( 31.0 * p.y - 19.0 * p.x ) ), sin( 6.2832 * ( 13.0 * p.x - 17.0 * p.y ) ) + sin( 6.2832 * ( 29.0 * p.x + 11.0 * p.y ) ) );
  vec2 d = dm + vec2( ( north ? e.y : e.w ) * gone, north ? 2.0 * gone : -2.0 * gone ) + w * 0.06 * gone; vec4 seen = textureLod( tSeen, uWin[ 0 ].xy + d, 0.0 );
  float T = max( smoothstep( -0.02, 0.045, past ), 1.0 - seen.r ), t = clamp( T + 0.9 * ( w.x + w.y ) * 0.25 * T * ( 1.0 - T ) * 4.0 * 0.6, 0.0, 1.0 ), a = t < 1.0 ? worn( thick( d, z ), t ) : 0.0;
  if ( t > 0.0 ) { vec2 b = vec2( dm.x + 0.31, seen.b > 0.5 ? dm.y : 2.0 * uFold - dm.y + ( dm.y < uFold ? -0.085 : 0.085 ) ); a = max( a, worn( thick( b, min( z, 5 ) ), 1.0 - t ) ); }
  return a;
}
void main() {
  vec3 rd = normalize( vRay ), col = vec3( 0.0 ); float c0 = uEye.y, b = ( 1.0 + uEye.x ) * rd.z, q = b * b - c0, cover = 0.0;
  float low = b < 0.0 ? - q / ( 1.0 + sqrt( max( 1.0 - q, 0.0 ) ) ) : uEye.x, solid = b < 0.0 ? clamp( 0.5 - low / ( uEye.z * max( - b, 1e-5 ) ), 0.0, 1.0 ) : 0.0;
  if ( solid > 0.0 ) {
    float mv = sqrt( max( q, 0.0 ) ), t = c0 / ( - b + mv ), slat; vec3 P = rd * t, n = vec3( P.xy, sqrt( max( 1.0 - dot( P.xy, P.xy ), 0.0 ) ) ); float mu = dot( n, uSun );
    vec2 dm = onMap( P.x, P.y, 1.0, slat ); dm.y = clamp( dm.y, -0.4999 - uWin[ 0 ].y + 0.5, 0.4999 - uWin[ 0 ].y + 0.5 );
    int z = int( clamp( - log2( uEye.z * t / ( 2.0 * PI * sqrt( max( 1.0 - slat * slat, 1e-3 ) ) ) * 256.0 ), 0.0, 17.0 ) );
    vec3 g = look( tDay, spotAt( ${DAY}, z, dm ) ).rgb;
    float a = clouds( dm, min( z, int( uCloud.z ) ) ) * uCloud.x;
    float day = smoothstep( -0.08, 0.25, mu ) * max( mu, 0.02 ), lum = dot( g, vec3( 0.2126, 0.7152, 0.0722 ) ); g = mix( g + vec3( 0.0, 0.004, 0.014 ), vec3( 0.82 ), a );
    col = ( g * mix( vec3( 1.0, 0.72, 0.5 ), vec3( 1.0 ), smoothstep( 0.0, 0.35, mu ) ) + vec3( 0.012, 0.028, 0.062 ) / max( mv, 0.12 ) ) * day * uGain.x; cover = solid;
    float dark = 1.0 - smoothstep( -0.12, 0.02, mu ); col += uDusk.rgb * ( 1.0 - smoothstep( 0.0, 0.26, mu ) ) * ( 1.0 - 0.6 * a ) * ( mix( g, vec3( dot( g, vec3( 0.2126, 0.7152, 0.0722 ) ) ), 0.55 ) + vec3( 0.004, 0.006, 0.006 ) );
    if ( dark > 0.0 ) {
      vec3 l = look( tLights, spotAt( ${LIGHTS}, min( z, int( uDetail.y ) ), dm ) ).rgb; float w = clamp( ( l.r - 0.31 * l.b ) * 1.34 - 0.002, 0.0, 1.0 );
      col += dark * ( vec3( dot( g, vec3( 0.3, 0.6, 0.1 ) ) ) * uMoonCol * max( dot( n, uMoon ), 0.0 ) * uGain.z * 0.6 + vec3( 1.0, 0.74, 0.44 ) * w * ( 0.5 + w ) * ( float( z ) > uDetail.y ? 0.02 + 0.65 * smoothstep( 0.14, 0.44, lum ) + 3.2 * smoothstep( 0.35, 0.75, lum ) : 1.0 ) * uGain.y * ( 1.0 - 0.84 * a ) );
    }
  } else col = vec3( 0.10, 0.22, 0.46 ) * exp( - low * 6371.0 / 13.0 ) * smoothstep( -0.1, 0.4, dot( normalize( rd * - b + vec3( 0.0, 0.0, 1.0 + uEye.x ) ), uSun ) );
  #ifdef TONE_MAPPING
  { float m = min( col.r, min( col.g, col.b ) ); col += 0.6 * ( ( m < 0.04 ? 0.4 * sqrt( m ) : m + 0.04 ) - m ); }
  #endif
  gl_FragColor = vec4( col, cover );
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
// (it reads the big one's values)
export const plainMaterial = (big) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: PLAIN, uniforms: big.uniforms, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });

export function earthMaterial(set, pics, { steps = 10, relief = true, cloudFine = true, cloudShade = 3 } = {}) {
  const A = airTables(), v3 = () => ({ value: new THREE.Vector3() }), v4 = (...a) => ({ value: new THREE.Vector4(...a) });
  const none = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); none.needsUpdate = true;
  const edge = new THREE.DataTexture(new Uint16Array(1024), 256, 1, THREE.RGBAFormat, THREE.HalfFloatType); edge.wrapS = THREE.RepeatWrapping; edge.magFilter = edge.minFilter = THREE.LinearFilter;
  for (let i = 0; i < 1024; i++) edge.image.data[i] = [0xc000, 0, 0x4000, 0][i & 3]; edge.needsUpdate = true;       // (-2 and 2: the picture ends nowhere)
  const defines = { AIR_N: steps }; if (relief) defines.RELIEF = 1; if (cloudFine) defines.CLOUD_FINE = 1; if (cloudShade) defines.CLOUD_SHADE = cloudShade;
  return new THREE.ShaderMaterial({
    defines, vertexShader: VERT, fragmentShader: FRAG, depthTest: false, depthWrite: false, transparent: true,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    uniforms: {
      ...A, ...set.uniforms, tDay: pics.day.uniform, tCloud: pics.cloud.uniform, tLights: pics.lights.uniform, tLand: (pics.land || pics.day).uniform, tPole: { value: pics.pole }, tNoise: { value: noise() }, tSeen: { value: none }, tEdge: { value: edge },
      uF: v3(), uR: v3(), uU: v3(), uEye: v4(), uLat: { value: new THREE.Vector2() }, uWorld: { value: new THREE.Matrix3() }, uSun: v3(), uMoon: v3(), uMoonCol: v3(), uDusk: v4(),
      uGain: v4(1, 1, 0, 0), uCloud: v4(1, 0, 5, 6 / 6371), uDetail: v4(8, 8, 11, 0), uFlare: v4(1, 1, 2, 2), uGrain: { value: GRAIN.map(() => new THREE.Vector4()) }, uIn: { value: 0 }, uPole: { value: new THREE.Vector2(1, 1) }, uFold: { value: 0 },
    },
  });
}

// The shape of the land as the shader wants it, worked out once for each square on the graphics card: how the ground
// falls to the east and to the north (small slopes kept finely), from a square of heights.
export function landPainter(renderer) {
  const cam = new THREE.Camera(), scene = new THREE.Scene(), src = new THREE.Texture(); src.flipY = false; src.generateMipmaps = false; src.magFilter = src.minFilter = THREE.NearestFilter; src.colorSpace = THREE.NoColorSpace;
  const mat = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, uniforms: { t: { value: src }, uSize: { value: new THREE.Vector4() } },
    vertexShader: 'void main() { gl_Position = vec4( position.xy, 0.0, 1.0 ); }',
    fragmentShader: /* glsl */`precision highp float; uniform highp sampler2D t; uniform vec4 uSize;       // metres a dot at the top and the bottom of the square
      float H( ivec2 p ) { vec3 c = texelFetch( t, clamp( p, ivec2( 0 ), ivec2( 255 ) ), 0 ).rgb * 255.0; return max( floor( c.r + 0.5 ) * 256.0 + floor( c.g + 0.5 ) + c.b / 256.0 - 32768.0, 0.0 ); }
      void main() {
        ivec2 p = ivec2( gl_FragCoord.xy ), a = max( p - 1, ivec2( 0 ) ), z = min( p + 1, ivec2( 255 ) ); float m = mix( uSize.x, uSize.y, gl_FragCoord.y / 256.0 );
        vec2 s = vec2( ( H( ivec2( z.x, p.y ) ) - H( ivec2( a.x, p.y ) ) ) / float( z.x - a.x ), ( H( ivec2( p.x, a.y ) ) - H( ivec2( p.x, z.y ) ) ) / float( z.y - a.y ) ) / m;
        s = sign( s ) * sqrt( min( abs( s ) * 0.5, 1.0 ) ); gl_FragColor = vec4( s * 0.5 + 0.5, sqrt( clamp( H( p ) / 9000.0, 0.0, 1.0 ) ), 1.0 );
      }` });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; scene.add(mesh);
  const paint = (t, target, layer) => {
    const lat = (y) => Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / 2 ** t.z))), m = (y) => 40075016 * Math.cos(lat(y)) / (256 * 2 ** t.z);
    mat.uniforms.uSize.value.set(m(t.y), m(t.y + 1), 0, 0);
    src.image = t.bmp; src.needsUpdate = true;
    const old = renderer.getRenderTarget(), clear = renderer.autoClear; renderer.autoClear = false; renderer.setRenderTarget(target, layer); renderer.render(scene, cam); renderer.setRenderTarget(old); renderer.autoClear = clear;
  };
  paint.stages = [scene]; paint.camera = cam; return paint;
}
