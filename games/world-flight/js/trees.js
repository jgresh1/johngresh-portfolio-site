// trees.js — standing trees wherever the map or the photograph shows them, near the camera and far.
//
// Nothing is stored per tree. The ground is covered by a grid with one possible tree to every 6.4 m square, and the
// graphics card itself works out for each, from its place alone, whether a tree stands there, of what kind, how tall and
// in what colour: the map's woods say where they are thick and where none may stand (land.js), the copy of the photograph
// seen from above gives the colour and shows single trees and hedges, and the same copy holds the height of the ground
// (terrain.js, GroundBake). So a flight can go anywhere and there is nothing to plant and nothing to throw away.
//
// Farther out only one square in four, then one in sixteen, carries on, and those trees grow a little wider so the wood
// stays closed. Which one carries on is drawn by lot from the finer squares, so a tree seen from far off is still the
// same tree close to. All this is worked out once a frame for every square in view, into a small list on the card (one
// dot a tree: where, how big, what colour); the drawings then only read the list. Within about 300 m a tree is built from its real pieces (treekinds.js); beyond, it is a flat
// picture turned to the camera, taken beforehand from 49 sides, with the way each part of it faces, so it is lit by the
// same sun, haze and shadows as everything else.
import * as THREE from 'three';
import { ATMO, patch } from './atmo.js';
import { LAND_GLSL } from './land.js';
import { SPEC, FLOATS, buildTree, twigPicture, TWIG_GLSL } from './treekinds.js';

const D0 = 6.4, KINDS = SPEC.length, ROWS = Math.ceil(KINDS / 4), SHRUB = 7, LEAFLESS = 8, VIEWS = 7, QN = 900, QF = 430, QC = 132, LW = 1024;       // metres a square; pictures along each side of a kind's sheet; pieces of a tree close to, a little way off, and farther
const clamp = (x, a, b) => Math.min(Math.max(x, a), b);
export const TREES = {
  uTreeMix: { value: [new THREE.Vector4(1, 0, 0, 0), new THREE.Vector4(1, 0, 0, 0)] },       // the shares of four kinds, added up: low down, and high up
  uTreeKinds: { value: new THREE.Vector4(0, 1, 2, 3) },                                      // which four
  uTreeAlt: { value: new THREE.Vector4(900, 1900, 1, 0.5) },                                 // the heights the second mix takes over between; how tall trees grow here; how readily single trees are taken from the photograph
  uTreeSpot: { value: new THREE.Vector4(1, 2000, 0, 0) },                                    // which way shadows fall in the photographs (1 north, -1 south, 0 either); the height above the sea where trees stop; how high the camera is over the ground; whether trees here lose their leaves
  uTreeGrid: { value: new THREE.Vector4(1, 0, 0, 0) },                                         // how the grid the trees stand on lies in the scene: cosine and sine of its turn, and where its zero is
  uTreeLight: { value: new THREE.Vector3(0, 1, 0) }, uTreeEye: { value: new THREE.Vector3() }, uTreeWind: { value: new THREE.Vector4(1, 0, 0, 0) },
};

/* ------------------------------------------------------------------ which kinds grow where */
// A rough rule from latitude and height above the sea, not a survey: the look of the country, not its botany.
const LINE = [[0, 3900], [20, 4000], [30, 3700], [37, 3200], [42, 2500], [46.5, 2150], [52, 1700], [58, 900], [63, 850], [67, 550], [70, 250], [72, 0]];      // where trees stop, metres above the sea, by latitude: north
const LINE_S = [[0, 3900], [18, 4200], [30, 2600], [37, 1900], [42, 1300], [47, 1100], [51, 800], [55, 450], [56.5, 0]];                                     // and south
// Country with no trees but those the map has a wood or a grove for: south, north, west, east.
const BARE = [[62.5, 67.5, -25, -13], [59, 90, -74, -16], [71, 90, -180, 180], [-90, -56, -180, 180], [-53, -50.5, -62, -57], [17, 30.8, -17, 34], [30.8, 34, -6, 11], [16, 31, 36, 60], [-28, -17, 11.5, 15.5], [-29, -17, -71.5, -67.5], [36.5, 45, 76, 108], [29.5, 37, 79, 97], [37, 46, 52, 72], [-53, -38, -70.8, -62]];
export function climate(lat, lon, wet = 1) {
  const a = Math.abs(lat), T = TREES, at = (L) => { let i = 1; while (i < L.length - 1 && L[i][0] < a) i++; const [x0, y0] = L[i - 1], [x1, y1] = L[i]; return y0 + (y1 - y0) * clamp((a - x0) / (x1 - x0), 0, 1); };
  const none = BARE.some(([s, n, w, e]) => lat >= s && lat <= n && lon >= w && lon <= e);
  const mix = (k, lo, hi, from, to, tall, single) => {
    T.uTreeKinds.value.set(...k); let s = 0; T.uTreeMix.value[0].fromArray(lo.map((v) => (s += v))); s = 0; T.uTreeMix.value[1].fromArray(hi.map((v) => (s += v))); T.uTreeAlt.value.set(from, to, tall, none ? 0 : single);
  };
  const O = 0, B = 1, S = 2, P = 3, C = 4, L = 5, A = 6, H = 7;
  const drySW = lon < -101 && lon > -122 && lat > 25 && lat < 42, med = lat > 30 && lat < 45 && lon > -10 && lon < 42, seUS = lat > 25 && lat < 39 && lon > -100 && lon < -74;
  const isles = lat > 49 && lat < 61.5 && lon > -11 && lon < 2;                 // (wind and wet stop them far lower there than on the mainland)
  T.uTreeSpot.value.set(a < 20 ? 0 : Math.sign(lat), isles ? 520 : at(lat < 0 ? LINE_S : LINE) + (lon < -95 && lat > 33 && lat < 52 ? 500 : 0), 0, a > 32 && a < 62 && !drySW && !med ? 1 : 0);
  if (a < 15) mix([B, O, L, H], [0.52, 0.30, 0.10, 0.08], [0.45, 0.35, 0.0, 0.2], 1800, 3000, 1.25, 0.5);
  else if (a < 26) mix([A, O, L, H], [0.24, 0.36, 0.14, 0.26], [0.1, 0.5, 0, 0.4], 1500, 2600, 0.9, 0.5);
  else if (drySW) mix([P, H, O, S], [0.18, 0.62, 0.20, 0.0], [0.55, 0.13, 0.05, 0.27], 1300, 2200, 0.85, 0.35);
  else if (med) mix([O, P, C, H], [0.34, 0.26, 0.12, 0.28], [0.45, 0.45, 0.0, 0.10], 700, 1500, 0.78, 0.2);
  else if (seUS) mix([O, P, B, H], [0.42, 0.28, 0.24, 0.06], [0.50, 0.12, 0.34, 0.04], 500, 1200, 1.0, 0.55);
  else if (a < 47) mix([O, B, P, S], [0.44, 0.32, 0.14, 0.10], [0.05, 0.13, 0.22, 0.60], 700, 1500, 1.0, 0.55);
  else if (a < 57) mix([O, B, S, P], [0.44, 0.34, 0.12, 0.10], [0.05, 0.13, 0.64, 0.18], 450, 1100, 0.95, 0.55);
  else mix([S, P, B, H], [0.46, 0.26, 0.24, 0.04], [0.40, 0.14, 0.16, 0.30], 300, 900, a > 63 ? 0.62 : 0.8, 0.4);
}

/* ------------------------------------------------------------------ the shader's own words */
const PLACE = /* glsl */`
uniform sampler2D tGroundA, tGroundB, tTall; uniform vec4 uGroundA, uGroundB, uTall;
uniform vec4 uTreeMix[2], uTreeKinds, uTreeAlt, uTreeSpot; uniform vec3 uTreeEye, uTreeLight; uniform vec4 uTreeGrid;
// where a place on the trees' grid lies in the scene: the grid is nailed to the ground, and turned and carried along when the page moves its origin
vec2 tScene( vec2 g ) { return vec2( uTreeGrid.x * g.x - uTreeGrid.y * g.y, uTreeGrid.y * g.x + uTreeGrid.x * g.y ) + uTreeGrid.zw; }
${LAND_GLSL}
const vec3 KLEAF[ ${KINDS} ] = vec3[ ${KINDS} ]( ${SPEC.map((s) => `vec3( ${s.leaf.map((v) => v.toFixed(3)).join(', ')} )`).join(', ')} );
uint tMix( uvec2 p ) { p = p * uvec2( 1664525u, 22695477u ) + uvec2( 1013904223u, 1u ); p.x += p.y * 1664525u; p.y += p.x * 22695477u; p ^= p >> 16u; p.x += p.y * 1664525u; p.y += p.x * 22695477u; return p.x ^ ( p.y >> 16u ) ^ p.y; }
vec4 tRand( ivec2 c, uint salt ) { uint h = tMix( uvec2( c + 1048576 ) + salt * 7919u ); return vec4( h & 255u, ( h >> 8u ) & 255u, ( h >> 16u ) & 255u, h >> 24u ) / 255.0; }
bool tIn( vec4 G, vec2 xz, out vec2 q ) { q = vec2( xz.x - G.x, G.y - xz.y ) * G.z + 0.5; return G.w > 0.5 && min( q.x, q.y ) > 0.004 && max( q.x, q.y ) < 0.996; }
float tHigh( vec2 at, vec2 q ) {          // at: where in the picture this level lies. (The height is kept in three bytes, so the four dots round a place are read one by one)
  vec2 p = q * at.y - 0.5, f = fract( p ); ivec2 i = ivec2( floor( p ) ) + ivec2( int( at.x ), 0 ); const vec3 k = vec3( 65536.0, 256.0, 1.0 ) * 255.0 / 16777215.0 * 12000.0;
  float a = dot( texelFetch( tTall, i, 0 ).rgb, k ), b = dot( texelFetch( tTall, i + ivec2( 1, 0 ), 0 ).rgb, k ), c = dot( texelFetch( tTall, i + ivec2( 0, 1 ), 0 ).rgb, k ), d = dot( texelFetch( tTall, i + ivec2( 1, 1 ), 0 ).rgb, k );
  return mix( mix( a, b, f.x ), mix( c, d, f.x ), f.y ) - 1000.0;
}
struct Tree { vec3 foot; vec3 size; vec3 leaf; float yaw; float keep; float far; float sun; int kind; };      // size: across, up, across again; sun: 0 where the slope it stands on hides it from the sun
const vec3 TW = vec3( 0.3, 0.55, 0.15 );
float tLum( vec2 q ) { return dot( textureLod( tGroundA, q, 0.0 ).rgb, TW ); }
float tOver( float a, float b, float x ) { return clamp( ( x - a ) / ( b - a ), 0.0, 1.0 ); }
// Is there the crown of a tree here in the photograph? One is a small dark spot, darker than the ground on every side but
// the one its shadow falls to, and there it is darker still. A hedge is the same drawn out one way. Anything else that is
// dark, a crop beside a pale track, a strip between two tractor lines, a lava field, fails one of these. q: the place in the
// picture; m: a metre in it; how sure: x for a crown, y for a hedge; wide: how far out the dark goes (metres).
vec2 tCrown( vec2 q, float m, out float wide ) {
  float c = ( tLum( q ) * 2.0 + tLum( q + vec2( 1.3, 0.4 ) * m ) + tLum( q + vec2( - 0.4, 1.3 ) * m ) + tLum( q - vec2( 1.3, 0.4 ) * m ) + tLum( q + vec2( 0.4, - 1.3 ) * m ) ) / 6.0; wide = 2.0;
  if ( c > 0.105 ) return vec2( 0.0 );
  c = max( c, 0.004 ); float side = uTreeSpot.x, up = side < 0.0 ? - 1.0 : 1.0, R = 8.0 * m, D = 5.66 * m;       // (north is up in the picture)
  float e = tLum( q + vec2( R, 0.0 ) ), w = tLum( q - vec2( R, 0.0 ) ), s = tLum( q - vec2( 0.0, up * R ) ), se = tLum( q + vec2( D, - up * D ) ), sw = tLum( q + vec2( - D, - up * D ) );
  float n = tLum( q + vec2( 0.0, up * R ) ), ne = tLum( q + vec2( D, up * D ) ), nw = tLum( q + vec2( - D, up * D ) );
  float n5 = tLum( q + vec2( 0.0, up * 4.6 * m ) ), ne5 = tLum( q + vec2( 3.3, up * 3.3 ) * m ), nw5 = tLum( q + vec2( - 3.3, up * 3.3 ) * m );
  float shade = min( min( n5, min( ne5, nw5 ) ), min( n, min( ne, nw ) ) ), beyond = max( tLum( q + vec2( 0.0, up * 17.0 * m ) ), max( tLum( q + vec2( 12.0, up * 12.0 ) * m ), tLum( q + vec2( - 12.0, up * 12.0 ) * m ) ) );
  if ( side == 0.0 ) shade = min( shade, min( tLum( q - vec2( 0.0, 4.6 * m ) ), s ) );
  float k0 = 1.0 / c, lit = min( min( s, se ), min( sw, min( e, w ) ) ) * k0, line = max( min( e, w ), min( s, beyond ) ) * k0; if ( side == 0.0 ) lit = max( lit, min( min( n, ne ), min( nw, min( e, w ) ) ) * k0 );
  float dark = tOver( 0.95, 0.70, shade * k0 ), spare = min( s, min( e, w ) ) * k0;
  wide = 2.0 + 1.1 * ( step( tLum( q + vec2( 4.0, 0.0 ) * m ), 1.25 * c ) + step( tLum( q - vec2( 4.0, 0.0 ) * m ), 1.25 * c ) + step( tLum( q - vec2( 0.0, up * 4.0 ) * m ), 1.25 * c ) );
  return vec2( tOver( 1.25, 1.75, lit ) * dark, tOver( 1.45, 2.0, line ) * tOver( 0.85, 0.60, shade * k0 ) );
}
// The tree of square \`c\` of level \`lv\` (squares of 6.4 m times two to the level). near, far: the stretch from the camera this level draws.
bool treeAt( ivec2 c, int lv, float near, float far, out Tree t ) {
  // by lot down to the finest square; and whether the next coarser level would have drawn this same one
  ivec2 b = c; for ( int k = lv; k > 0; k -- ) { vec4 r = tRand( b, uint( 40 + k ) ); b = b * 2 + ivec2( step( 0.5, r.x ), step( 0.5, r.y ) ); }
  ivec2 up = c >> 1; vec4 ur = tRand( up, uint( 41 + lv ) ); bool goes = all( equal( up * 2 + ivec2( step( 0.5, ur.x ), step( 0.5, ur.y ) ), c ) );
  vec4 r = tRand( b, 1u ), s = tRand( b, 2u );
  vec2 xz = tScene( ( vec2( b ) + 0.5 + ( r.xy - 0.5 ) * 0.78 ) * ${D0} );
  float d = length( vec3( xz - uTreeEye.xz, uTreeSpot.z ) ); t.far = d;
  if ( d < near * 0.97 || d >= far * 1.03 ) return false;
  vec4 land = landAt( xz ); float cls = land.g * 255.0;
  bool scrub = abs( cls - 100.0 ) < 10.0 && land.r < 0.5; float barren = max( max( step( abs( cls - 120.0 ), 14.0 ), step( abs( cls - 160.0 ), 16.0 ) ), step( abs( cls - 200.0 ), 16.0 ) );
  vec2 q; vec3 col = vec3( 0.03, 0.045, 0.02 ); vec3 round = col; bool a = tIn( uGroundA, xz, q ), known = a, alone = false, proved = false; float cover = 1.0, bare = 0.0, wood = land.r, m = uGroundA.z;
  if ( a ) {
    float e = 2.2 * m; vec3 c0 = textureLod( tGroundA, q, 0.0 ).rgb, c1 = textureLod( tGroundA, q + vec2( e, 0.0 ), 0.0 ).rgb, c2 = textureLod( tGroundA, q - vec2( e, 0.0 ), 0.0 ).rgb, c3 = textureLod( tGroundA, q + vec2( 0.0, e ), 0.0 ).rgb, c4 = textureLod( tGroundA, q - vec2( 0.0, e ), 0.0 ).rgb;
    col = ( c0 * 2.0 + c1 + c2 + c3 + c4 ) / 6.0; round = col * 0.25;
    for ( int i = 0; i < 6; i ++ ) { float a_ = float( i ) * 1.0472 + 0.4; round += textureLod( tGroundA, q + vec2( cos( a_ ), sin( a_ ) ) * ( i % 2 == 0 ? 5.0 : 9.0 ) * m, 0.0 ).rgb * 0.125; }
    if ( land.r < 0.5 && lv < 2 ) {
      // Round about: how light, how green, how uneven. A wood the map does not know is rough seen from above, bright crowns
      // beside deep shade every few metres, where a field is even.
      float sum = 0.0, sq = 0.0, tap[ 14 ], shade = 0.0; vec3 tone = vec3( 0.0 );
      for ( int i = 0; i < 14; i ++ ) { float a_ = float( i ) * 2.39996, ra = ( 2.5 + 0.75 * float( i ) ) * m; vec3 p = textureLod( tGroundA, q + vec2( cos( a_ ), sin( a_ ) ) * ra, 0.0 ).rgb; float v = dot( p, TW ); sum += v; sq += v * v; tone += p * v; tap[ i ] = v; }
      tone *= 0.90 / max( sum, 0.02 ); sum /= 14.0;             // (the colour of what stands in the light counts, not that of the shade between)
      float sd = sqrt( max( sq / 14.0 - sum * sum, 0.0 ) ) / max( sum, 0.004 ), green = ( tone.g - 0.5 * ( tone.r + tone.b ) ) / max( sum, 0.004 );
      for ( int i = 0; i < 14; i ++ ) shade += step( tap[ i ], 0.64 * sum ) / 14.0;            // (a field's pale tractor lines make it uneven too, but leave no deep shade)
      // (where trees lose their leaves the photograph may be a winter's: then woods and gardens are brown, not green)
      float bald = uTreeSpot.w * step( 9.0, abs( cls - 80.0 ) );
      float rough = smoothstep( 0.24, 0.46, sd ) * smoothstep( 0.10, 0.30, shade ) * smoothstep( 0.125 + 0.03 * bald, 0.075 + 0.02 * bald, sum ) * smoothstep( - 0.02 - 0.16 * bald, 0.07 - 0.12 * bald, green ), l0 = dot( col, TW );
      if ( scrub ) wood = 0.75 * tOver( 1.02, 0.72, l0 / max( sum, 0.004 ) );                 // bushes stand on the dark dots
      else if ( land.r > 0.04 ) wood = min( land.r * 2.2, 0.8 ) * max( rough, tOver( 0.95, 0.70, l0 / max( sum, 0.004 ) ) );        // parks, gardens, golf: trees where the picture is dark
      else wood = 0.0;
      if ( uTreeAlt.w > 0.0 && barren < 0.5 ) {
        // Gardens and streets under old trees, which no map calls a wood. Whatever its colour, by summer or in autumn, a roof
        // of leaves is grainy everywhere, from one metre to the next, where lawns, tarmac and roofs are smooth between their edges.
        float roof = 0.0; vec3 leafTone = vec3( 1e-4 ); float lw = 1e-4;
        if ( sd > 0.32 && shade > 0.12 && land.r <= 0.04 && abs( cls - 80.0 ) > 9.0 ) {
          float px = 1.0 / float( textureSize( tGroundA, 0 ).x ), off = max( 1.7 * m, 1.7 * px );
          for ( int i = 0; i < 12; i ++ ) { float f = float( i ), a_ = f * 2.39996, b_ = a_ + 1.3 + f * 2.1; vec2 at = q + vec2( cos( a_ ), sin( a_ ) ) * ( 0.8 + 0.55 * f ) * m; vec3 p = textureLod( tGroundA, at, 0.0 ).rgb; float u = dot( p, TW ), v = tLum( at + vec2( cos( b_ ), sin( b_ ) ) * off );
            roof += smoothstep( 0.16, 0.40, 2.0 * abs( u - v ) / max( u + v, 0.01 ) ) / 12.0; float w_ = smoothstep( 1.02, 1.15, ( 0.4 * p.r + 0.6 * p.g ) / max( p.b, 0.004 ) ) * smoothstep( 0.80, 0.90, p.g / max( p.r, 0.004 ) ) * smoothstep( 0.03, 0.08, u ) * smoothstep( 0.45, 0.32, u ); leafTone += p * w_; lw += w_; }
          roof = smoothstep( 0.46, 0.62, roof ) * smoothstep( 0.32, 0.50, sd ) * smoothstep( 0.12, 0.28, shade ) * smoothstep( 0.42, 0.30, l0 ) * max( smoothstep( 0.13, 0.07, l0 ), smoothstep( 1.0, 1.10, ( 0.4 * col.r + 0.6 * col.g ) / max( col.b, 0.004 ) ) ) * smoothstep( 0.8, 2.5, lw );
        }
        // The dark spot nearest: its middle is looked for, and it counts here only if that lies in this square
        float reach = lv > 0 ? 6.0 : 3.2, tw = 0.0, top = 0.0, dk[ 8 ]; vec2 mid = vec2( 0.0 );
        for ( int i = 0; i < 8; i ++ ) { float a_ = float( i ) * 0.7854 + 0.3; dk[ i ] = tLum( q + vec2( cos( a_ ), sin( a_ ) ) * reach * m ); top = max( top, dk[ i ] ); }
        float w0 = max( top - l0, 0.0 ); w0 *= w0; tw = w0 + 1e-6; for ( int i = 0; i < 8; i ++ ) { float a_ = float( i ) * 0.7854 + 0.3, w_ = max( top - dk[ i ], 0.0 ); w_ *= w_; mid += w_ * vec2( cos( a_ ), sin( a_ ) ); tw += w_; }
        mid *= 1.3 * reach / tw; vec2 at = xz + vec2( mid.x, - mid.y ), home = at - tScene( ( vec2( c ) + 0.5 ) * ${D0} * exp2( float( lv ) ) ), off = abs( vec2( uTreeGrid.x * home.x + uTreeGrid.y * home.y, uTreeGrid.x * home.y - uTreeGrid.y * home.x ) ) / ( ${D0} * exp2( float( lv ) ) );
        vec2 p = q + mid * m; vec3 cc = ( textureLod( tGroundA, p, 0.0 ).rgb + textureLod( tGroundA, p + 1.2 * m, 0.0 ).rgb + textureLod( tGroundA, p - 1.2 * m, 0.0 ).rgb ) / 3.0; float lc = max( dot( cc, TW ), 0.004 ), gc = ( cc.g - 0.5 * ( cc.r + cc.b ) ) / lc, wide;
        if ( max( off.x, off.y ) < 0.62 && lc < 0.8 * max( top, sum ) ) {
          // (leaves are greener than the ground they stand on, or at the least green; inside a field the proof has to be better)
          bool field = abs( cls - 80.0 ) < 9.0; vec2 sure = tCrown( p, m, wide ) * smoothstep( 0.02, 0.10, gc ) * smoothstep( - 0.03, 0.05, gc - 0.6 * green ) * smoothstep( 0.095, 0.065, lc );
          float yes = max( smoothstep( 0.20, 0.42, sure.x ), smoothstep( 0.35, 0.65, sure.y ) ); if ( field ) yes = max( smoothstep( 0.45, 0.75, sure.x ), smoothstep( 0.55, 0.85, sure.y ) );
          if ( yes > s.w && land.b < 0.35 ) { alone = true; xz = at; q = p; col = round = cc; cover = clamp( wide / 5.0, 0.42, 1.0 ) * ( sure.y > sure.x ? 0.72 : 1.0 ); }
        }
        if ( ! alone && rough > 0.1 && land.r <= 0.04 ) { wood = rough * ( abs( cls - 80.0 ) < 9.0 ? 0.0 : 0.8 ) * min( uTreeAlt.w * 1.7, 1.0 ); cover = 0.45 + 0.4 * rough; col = round = tone; }
        if ( ! alone && 0.62 * roof > wood ) { wood = 0.62 * roof; cover = 0.88; col = round = leafTone / lw; proved = true; }
      }
    }
  } else if ( tIn( uGroundB, xz, q ) ) { col = round = textureLod( tGroundB, q, 0.0 ).rgb; known = true; }
  float grow = 1.0;
  if ( ! alone ) {
    if ( land.b > 0.35 || barren > 0.5 && land.r < 0.6 ) return false;
    grow = pow( 1.42, float( lv ) ); float edge = smoothstep( far * 0.72, far * 0.97, d );
    if ( goes ) grow *= mix( 1.0, 1.42, edge ); else grow *= 1.0 - edge;
    if ( grow < 0.03 ) return false;
  }
  d = length( vec3( xz - uTreeEye.xz, uTreeSpot.z ) ); t.far = d; if ( d < near || d >= far ) return false;
  float l = dot( col, TW ), gr = ( col.g - 0.5 * ( col.r + col.b ) ) / max( l, 0.004 );
  // a clearing the map does not know, a quarry, snow: pale ground, or ground with no green in it, thins the wood out
  if ( known && ! proved ) bare = smoothstep( 0.10, 0.19, l ) + smoothstep( - 0.02, - 0.22, gr ) * smoothstep( 0.05, 0.10, l );
  wood *= 1.0 - clamp( bare, 0.0, 1.0 );
  if ( ! alone && r.z >= wood ) return false;
  bool inWood = land.r > 0.5; float lean; vec2 rise;
  if ( tIn( uGroundA, xz, q ) ) { t.foot.y = tHigh( uTall.xz, q ); rise = ( vec2( tHigh( uTall.xz, q + vec2( 5.0 * m, 0.0 ) ), tHigh( uTall.xz, q + vec2( 0.0, 5.0 * m ) ) ) - t.foot.y ) / 5.0; }
  else if ( tIn( uGroundB, xz, q ) ) { float mb = uGroundB.z; t.foot.y = tHigh( uTall.yw, q ); rise = ( vec2( tHigh( uTall.yw, q + vec2( 28.0 * mb, 0.0 ) ), tHigh( uTall.yw, q + vec2( 0.0, 28.0 * mb ) ) ) - t.foot.y ) / 28.0; } else return false;
  lean = length( rise ); t.sun = 1.0 - smoothstep( - 0.05, 0.12, ( dot( rise, vec2( uTreeLight.x, - uTreeLight.z ) ) - uTreeLight.y ) / max( length( uTreeLight.xz ), 0.02 ) );
  if ( lean > ( inWood ? 1.7 : 0.9 ) ) return false;                     // (nothing stands on a cliff)
  t.foot.xz = xz;
  // what grows: by lot from this country's mix, sliding into the mountain mix with height; trees keep company with their kind
  float above = t.foot.y + dot( xz, xz ) * 7.848e-8, high = smoothstep( uTreeAlt.x, uTreeAlt.y, above + ( s.y - 0.5 ) * 260.0 );
  if ( above + ( s.z - 0.5 ) * 160.0 > uTreeSpot.y + ( inWood ? 110.0 : 0.0 ) ) return false;      // (a little higher where the map has a wood)
  vec4 mx = mix( uTreeMix[ 0 ], uTreeMix[ 1 ], high ), gang = tRand( b >> 3, 3u ); float pick = fract( r.w * 0.55 + gang.x * 0.45 + 0.0001 );
  t.kind = int( pick < mx.x ? uTreeKinds.x : pick < mx.y ? uTreeKinds.y : pick < mx.z ? uTreeKinds.z : uTreeKinds.w );
  // Leaves or none: where the photograph's crowns are grey and brown it was taken in winter, and what has no needles is bare.
  // (The reddest and brightest are leaves turning.) Whatever is green there keeps its leaves the year round.
  float lr = max( dot( round, TW ), 0.004 ), fallen = 0.0, turning = 0.0;
  if ( known && uTreeSpot.w > 0.5 ) {
    float wideGreen = ( round.g - max( round.r, round.b ) ) / lr, here = ( col.g - max( col.r, col.b ) ) / max( l, 0.004 ); fallen = smoothstep( 0.42, 0.16, wideGreen ) * smoothstep( 1.0, 0.7, ( round.r - round.b ) / lr );
    // (yellow in the grey: the leaves are still on, but no longer green)
    turning = fallen * smoothstep( 0.14, 0.34, ( min( round.r, round.g ) - round.b ) / lr ); if ( proved ) fallen *= 1.0 - turning;
    if ( fallen > 0.24 + 0.26 * s.y ) { if ( here > 0.14 && r.w < 0.8 ) t.kind = r.w < 0.5 ? 3 : 2; else if ( t.kind != ${SHRUB} && ( t.kind == 0 || t.kind == 1 || t.kind == 4 || s.x < 0.85 ) ) t.kind = t.kind == 1 || t.kind == 4 ? ${LEAFLESS + 1} : ${LEAFLESS}; }
  }
  float sz = ( 0.68 + 0.50 * s.x ) * uTreeAlt.z * mix( 1.0, 0.72, smoothstep( 0.75, 1.0, high ) );
  // (young trees and undergrowth among the grown ones; scrub is bushes, with a stunted tree here and there)
  if ( inWood ) sz *= ( 0.62 + 0.38 * smoothstep( 0.3, 0.95, land.r ) ) * ( gang.y * 0.35 + r.x * 0.65 < 0.30 && t.kind != 2 ? 0.58 : 1.0 );
  else if ( scrub && ! alone ) { if ( s.w < 0.94 || uTreeAlt.w == 0.0 ) { t.kind = ${SHRUB}; sz = ( 0.35 + 0.75 * s.x * s.x ) * uTreeAlt.z; } else sz *= 0.42; }
  else { sz *= cover; if ( cover < 0.45 && t.kind != ${SHRUB} ) t.kind = s.w < 0.7 ? 0 : t.kind; }
  if ( t.kind == ${SHRUB} && ! scrub ) sz = max( sz, 0.7 );
  t.size = vec3( sz * ( 0.88 + 0.24 * s.z ), sz, 0.0 ); t.size.x *= grow; t.size.y *= mix( 1.0, min( grow, 1.0 ), step( grow, 1.0 ) ) * ( 1.0 + 0.10 * float( lv ) ); if ( alone && cover < 0.6 ) t.size.x *= lv > 0 ? 1.6 : 1.3; t.size.z = t.size.x;
  t.yaw = s.y * 6.2831853; t.keep = grow;
  // The leaves' colour: as light as the photograph's crowns are round here, with a hue mostly the photograph's and partly the
  // kind's own. (A crown shades itself and its neighbours: seen as a whole it is less than half as light as its leaves.)
  vec3 leaf = KLEAF[ t.kind ];
  if ( known ) { float ll = dot( leaf, TW ), lt = mix( lr, l, alone ? 0.7 : 0.35 ); vec3 hue = mix( leaf / ll, clamp( ( col * 0.4 + round * 0.6 ) / max( 0.4 * l + 0.6 * lr, 0.004 ), 0.25, 2.2 ), t.kind == 2 || t.kind == 3 ? 0.40 : 0.72 );
    hue.r = min( hue.r, hue.g * ( mix( 0.78, 1.0, s.w * s.w ) + ( proved ? 0.22 * turning : 0.0 ) ) );                 // (what keeps its leaves is green, a few are turning)
    leaf = hue * mix( ll, clamp( 2.1 * lt, 0.036, proved ? 0.26 : 0.19 ), 0.82 );
    if ( t.kind >= ${LEAFLESS} ) leaf = mix( vec3( 1.13, 0.99, 0.80 ), hue, 0.25 ) * clamp( 1.1 * lt, 0.034, proved ? 0.115 : 0.078 ); }      // (bare twigs: grey-brown, whatever grows under them)
  // (one is yellower and lighter, the next bluer and darker, as trees of one kind are)
  float hue = fract( s.w * 7.3 + r.w * 3.1 ); t.leaf = leaf * ( 0.60 + 0.50 * s.w ) * mix( vec3( 0.86, 0.97, 1.05 ), vec3( 1.16, 1.05, 0.78 ), hue * hue * 0.6 + 0.4 * gang.z );
  t.leaf = mix( t.leaf, vec3( dot( t.leaf, TW ) ), 0.20 );                 // (leaves shine: from a few metres off their green is never as deep as the colour of one leaf)
  return true;
}
`;
const READ = /* glsl */`
uniform sampler2D tList0, tList1, tList2; uniform vec4 uTreeWind; uniform vec3 uTreeEye; uniform vec2 uShift; uniform int uBase;
const vec4 KSIZE[ ${KINDS} ] = vec4[ ${KINDS} ]( ${SPEC.map((s) => `vec4( ${s.h.toFixed(2)}, ${s.r.toFixed(2)}, ${s.low.toFixed(2)}, 0.0 )`).join(', ')} );
struct Tree { vec3 foot; vec3 size; vec3 leaf; float yaw; float keep; float far; float sun; int kind; };
bool treeRead( out Tree t ) {
  int k = uBase + gl_InstanceID; ivec2 at = ivec2( k % ${LW}, k / ${LW} ); vec4 a = texelFetch( tList0, at, 0 ); if ( a.w < 0.0 ) return false;
  vec4 b = texelFetch( tList1, at, 0 ), c = texelFetch( tList2, at, 0 ); t.foot = a.xyz + uTreeEye; t.kind = int( a.w ); t.sun = fract( a.w ) / 0.9; t.size = b.xyx; t.yaw = b.z; t.far = b.w; t.leaf = c.rgb; t.keep = c.a; return true;
}
vec3 tTurn( vec3 v, float a ) { float c = cos( a ), s = sin( a ); return vec3( c * v.x + s * v.z, v.y, c * v.z - s * v.x ); }
vec3 tGust( float up, vec2 at, float amount ) { float t = uTreeWind.w; vec2 q = ( at + uShift ) * 0.055; float g = sin( t * 1.25 - dot( q, uTreeWind.xy ) * 1.7 ) * 0.5 + sin( t * 2.9 + q.x * 5.0 ) * 0.22 + sin( t * 5.3 + q.y * 9.0 ) * 0.10 + 0.6; return vec3( uTreeWind.x, 0.0, uTreeWind.y ) * ( g * amount * uTreeWind.z ); }
`;
// the pictures' sheet: a kind has a square of 7 x 7 views, spread over the upper half of the sky and a little evenly (octahedron)
const VIEWDIR = /* glsl */`
vec3 vDirOf( vec2 e ) { e = e * 2.0 - 1.0; vec2 p = vec2( e.x + e.y, e.x - e.y ) * 0.5; return normalize( vec3( p.x, max( 1.0 - abs( p.x ) - abs( p.y ), 0.0 ), p.y ) ); }
vec2 vPlaceOf( vec3 d ) { d /= abs( d.x ) + abs( d.y ) + abs( d.z ); return vec2( d.x + d.z, d.x - d.z ) * 0.5 + 0.5; }
void vAxes( vec3 d, out vec3 x, out vec3 y ) { x = abs( d.y ) > 0.999 ? vec3( 1.0, 0.0, 0.0 ) : normalize( vec3( d.z, 0.0, - d.x ) ); y = cross( d, x ); }
`;
const HALF = SPEC.map((s) => Math.hypot(s.h / 2, s.r) * 1.04);           // half the width of a kind's picture, metres

const REACH = { high: { close: 62, mesh: [140, 300], far: [760, 2000, 4600, 9000], shade: 1300 }, mid: { mesh: [55, 130], far: [430, 1150, 2700, 4300], shade: 600 }, low: { far: [330, 1000, 2600], shade: 0 } };          // (low: pictures only, and no shadows of them)

export class Trees {
  constructor(renderer, scene, terrain, land, tier) {
    this.renderer = renderer; this.terrain = terrain; this.land = land; this.group = new THREE.Group(); this.group.name = 'trees'; this.group.matrixAutoUpdate = false; scene.add(this.group);
    const T = this.reach = REACH[tier] || REACH.mid, U = ATMO.uniforms; this.tier = tier; this.sheet = tier === 'high' ? 1024 : 512; this.made = 0; this.ok = true;
    renderer.domElement.addEventListener('webglcontextrestored', () => { this.made = 0; this.shoot = null; });          // (the pictures of the trees went with the card's memory: they are taken again)
    Object.assign(U, TREES);
    // the pieces of every kind, as a table the card reads by the number of the corner
    const table = (Q, fine) => { const w = 1024, per = Q * 4 * FLOATS / 4, rows = Math.ceil(per / w), d = new Uint16Array(w * rows * KINDS * 4); for (let k = 0; k < KINDS; k++) { const v = buildTree(k, Q, fine); for (let i = 0; i < v.length; i++) d[k * w * rows * 4 + i] = THREE.DataUtils.toHalfFloat(v[i]); } const t = new THREE.DataTexture(d, w, rows * KINDS, THREE.RGBAFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return { t, rows }; };
    this.near = T.close ? table(QN, 2) : null; this.fine = table(QF, 1); this.coarse = T.mesh ? table(QC, 0) : this.fine; this.best = this.near || this.fine; this.bestQ = this.near ? QN : QF;
    const tw = this.twigs = new THREE.CanvasTexture(twigPicture(tier === 'high' ? 2048 : 1024)); tw.flipY = false; tw.generateMipmaps = true; tw.minFilter = THREE.LinearMipmapLinearFilter; tw.anisotropy = 4;
    // the sheets of pictures: four kinds in a row; colour times cover (r shade, g openness, b bark, a cover), and which way the parts face
    const rt = (w, h, mips) => { const r = new THREE.WebGLRenderTarget(w, h, { count: 2, depthBuffer: !mips, type: THREE.UnsignedByteType, minFilter: mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false }); return r; };
    this.sheets = rt(this.sheet * 4, this.sheet * ROWS, true); this.rt = rt;
    this.levels = [];
    this.build(T);
  }

  build(T) {
    const quad = (n) => { const i = new Uint16Array(n * 6); for (let q = 0; q < n; q++) i.set([q * 4, q * 4 + 1, q * 4 + 2, q * 4 + 2, q * 4 + 1, q * 4 + 3], q * 6); return new THREE.BufferAttribute(i, 1); };
    const geo = (verts, index) => {
      const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(verts * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(verts * 3), 3)); g.setIndex(index);
      g.instanceCount = 0; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9); return g;
    };
    // the list: which rows and which cells belong to which level is settled once
    const LT = this.listRT = new THREE.WebGLRenderTarget(LW, 2, { count: 3, type: THREE.FloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false }), U = ATMO.uniforms;
    const list = { tList0: { value: LT.textures[0] }, tList1: { value: LT.textures[1] }, tList2: { value: LT.textures[2] }, uTreeWind: TREES.uTreeWind, uTreeEye: TREES.uTreeEye, uTreeLight: TREES.uTreeLight, uShift: U.uShift };
    // lv: the level; near, far: its stretch; side: squares along a cell
    const add = (kind, lv, near, far, side, max) => {
      const mesh = kind !== 'card', tab = kind === 'near' ? this.near : kind === 'fine' ? this.fine : this.coarse, Q = mesh ? (kind === 'near' ? QN : kind === 'fine' ? QF : QC) : 1, g = geo(Q * 4, quad(Q));
      const own = { ...list, uBase: { value: 0 }, tTree: { value: tab.t }, tTwig: { value: this.twigs }, tSheetA: { value: this.sheets.textures[0] }, tSheetB: { value: this.sheets.textures[1] } };
      const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, metalness: 0, side: THREE.DoubleSide, alphaTest: 0.42 }); m.alphaToCoverage = this.renderer.getContext().getContextAttributes().antialias; m.envMapIntensity = 1;
      const three = lv < 2 && !!T.mesh, parts = mesh ? MESH(tab.rows) : three ? CARD3 : CARD1; patch(m, 'trees-' + (mesh ? 'mesh' + tab.rows : three ? 'card3' : 'card1'), parts, own);
      const made = m.onBeforeCompile;
      m.onBeforeCompile = (sh, r) => {
        made(sh, r);
        sh.vertexShader = sh.vertexShader.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n' + parts.shape).replace('#include <begin_vertex>', 'vec3 transformed = tPos;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', parts.facing).replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.specularColorBlended *= 0.22; material.specularF90 = 0.12;').replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directDiffuse *= vSun; reflectedLight.directSpecular *= vSun;');
      };
      const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.matrixAutoUpdate = false; o.receiveShadow = !!T.mesh; o.castShadow = false; o.renderOrder = -1; o.name = `trees ${kind} ${lv} ${near}`; this.group.add(o);
      this.levels.push({ o, g, lv, near, far, side, max, size: D0 * 2 ** lv * side, high: new Map(), n: 0, uBase: own.uBase });
      return o;
    };
    if (T.close) add('near', 0, 0, T.close, 4, 90); if (T.mesh) { add('fine', 0, T.close || 0, T.mesh[0], 4, 260); add('mesh', 0, T.mesh[0], T.mesh[1], 4, 700); }
    add('card', 0, T.mesh ? T.mesh[1] : 18, T.far[0], 8, T.mesh ? 700 : 240); for (let i = 1; i < T.far.length; i++) add('card', i, T.far[i - 1], T.far[i], 16, T.mesh ? 420 : 160);
    // the shadows: one more set of pictures, turned to the light, drawn into the shadow maps only
    const shade = (lv, near, far, side, max) => {
      const g = geo(4, quad(1)), U2 = { ...list, uBase: { value: 0 }, tSheetA: { value: this.sheets.textures[0] } };
      const mat = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: U2, vertexShader: SHADE_V, fragmentShader: SHADE_F });
      const o = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })); o.customDepthMaterial = mat; o.castShadow = true; o.frustumCulled = false; o.matrixAutoUpdate = false; o.name = 'trees shade ' + lv; this.group.add(o);
      const L = { o, g, lv, near, far, side, max, size: D0 * 2 ** lv * side, all: true, n: 0, high: new Map(), uBase: U2.uBase };
      o.onBeforeShadow = (r, ob, cam, sc) => { g.instanceCount = sc.right > 1.02 && sc.right < T.shade * 1.4 * (this.shScale || 1) ? L.n * side * side : 0; }; o.onAfterShadow = () => { g.instanceCount = 0; };
      this.levels.push(L);
    };
    if (T.shade) shade(0, 0, Math.min(T.far[0], T.shade), 8, 900); if (T.shade > T.far[0]) shade(1, T.far[0], T.shade, 16, 300);
    let row = 0, cell = 0; const LV = [], BD = []; for (const L of this.levels) { L.row = row; L.cell = cell; L.rows = Math.ceil(L.max * L.side * L.side / LW); L.uBase.value = row * LW; LV.push(new THREE.Vector4(L.near, L.far, L.side, L.lv)); BD.push(L.band = new THREE.Vector4(row, 0, cell, 0)); row += L.rows; cell += L.max; }
    while (LV.length < 10) { LV.push(new THREE.Vector4(0, 0, 1, 0)); BD.push(new THREE.Vector4(1e6, 0, 0, 0)); }
    LT.setSize(LW, row); LT.scissorTest = true; this.firstShade = T.shade ? this.levels.findIndex((L) => L.all) : this.levels.length;
    this.cells = new THREE.DataTexture(new Float32Array(256 * Math.ceil(cell / 256) * 4), 256, Math.ceil(cell / 256), THREE.RGBAFormat, THREE.FloatType); this.cells.needsUpdate = true;
    const f = new THREE.BufferGeometry(); f.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    this.lister = new THREE.Mesh(f, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, blending: THREE.NoBlending, uniforms: { ...TREES, tCells: { value: this.cells }, uLevels: { value: LV }, uBands: { value: BD }, tGroundA: U.tGroundA, tGroundB: U.tGroundB, tTall: U.tTall, uTall: U.uTall, uGroundA: U.uGroundA, uGroundB: U.uGroundB, uShift: U.uShift, tLand: U.tLand, uLand: U.uLand },
      vertexShader: 'void main() { gl_Position = vec4( position.xy, 0.0, 1.0 ); }', fragmentShader: LIST_F })); this.lister.frustumCulled = false;
    this.listScene = new THREE.Scene(); this.listScene.matrixWorldAutoUpdate = false; this.listScene.add(this.lister); this.listCam = new THREE.Camera();
  }

  // write the rows of the levels from a to b of the list (each only as far as it is filled)
  writeList(a, b) {
    const r = this.renderer, was = r.getRenderTarget(), ac = r.autoClear, sh = r.shadowMap.autoUpdate, LT = this.listRT; r.autoClear = false; r.shadowMap.autoUpdate = false;
    for (let i = a; i < b; i++) { const L = this.levels[i]; if (!L.n) continue; LT.viewport.set(0, 0, LW, LT.height); LT.scissor.set(0, L.row, LW, Math.ceil(L.n * L.side * L.side / LW)); r.setRenderTarget(LT); r.render(this.listScene, this.listCam); }
    r.setRenderTarget(was); r.autoClear = ac; r.shadowMap.autoUpdate = sh;
  }

  // Take the pictures, one kind a call: true when all are taken. Called while the ground is still loading.
  prepare() {
    if (this.made >= KINDS) return true;
    const r = this.renderer, was = r.getRenderTarget(), ac = r.autoClear, sh = r.shadowMap.autoUpdate, S = this.sheet * 2, cc = r.getClearColor(new THREE.Color()), ca = r.getClearAlpha();
    if (!this.shoot) {
      const g = new THREE.BufferGeometry(), Q = this.bestQ, idx = new Uint16Array(Q * 6); for (let q = 0; q < Q; q++) idx.set([q * 4, q * 4 + 1, q * 4 + 2, q * 4 + 2, q * 4 + 1, q * 4 + 3], q * 6);
      g.setIndex(new THREE.BufferAttribute(idx, 1)); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(Q * 12), 3));
      const u = this.sU = { tTree: { value: this.best.t }, tTwig: { value: this.twigs }, uKind: { value: 0 }, uView: { value: new THREE.Vector2() }, uHalf: { value: 1 }, uMid: { value: 1 } };
      const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, glslVersion: THREE.GLSL3, uniforms: u, vertexShader: SHOOT_V(this.best.rows), fragmentShader: SHOOT_F });
      const o = new THREE.Mesh(g, m); o.frustumCulled = false; this.shoot = new THREE.Scene(); this.shoot.add(o); this.big = this.rt(S, S, false);
      const f = new THREE.BufferGeometry(); f.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
      const c = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, uniforms: { a: { value: this.big.textures[0] }, b: { value: this.big.textures[1] } }, vertexShader: 'out vec2 q; void main() { q = position.xy * 0.5 + 0.5; gl_Position = vec4( position.xy, 0.0, 1.0 ); }',
        fragmentShader: 'layout( location = 0 ) out vec4 o0; layout( location = 1 ) out vec4 o1; in vec2 q; uniform sampler2D a, b; void main() { vec2 e = 0.5 / vec2( textureSize( a, 0 ) ); vec4 s = vec4( 0.0 ), n = vec4( 0.0 ); for ( int i = 0; i < 4; i ++ ) { vec2 p = q + e * vec2( float( i & 1 ) * 2.0 - 1.0, float( i >> 1 ) * 2.0 - 1.0 ); s += texture( a, p ); n += texture( b, p ); } o0 = s * 0.25; o1 = n * 0.25; }' });
      const o2 = new THREE.Mesh(f, c); o2.frustumCulled = false; this.copy = new THREE.Scene(); this.copy.add(o2); this.cam = new THREE.Camera();
    }
    r.shadowMap.autoUpdate = false; r.autoClear = false; r.setClearColor(0x000000, 0);
    const k = this.made, F = S / VIEWS; this.sU.uKind.value = k; this.sU.uHalf.value = HALF[k]; this.sU.uMid.value = SPEC[k].h / 2;
    this.big.viewport.set(0, 0, S, S); r.setRenderTarget(this.big); r.clear();
    for (let j = 0; j < VIEWS; j++) for (let i = 0; i < VIEWS; i++) { this.big.viewport.set(i * F, j * F, F, F); this.sU.uView.value.set(i / (VIEWS - 1), j / (VIEWS - 1)); r.setRenderTarget(this.big); r.render(this.shoot, this.cam); }
    const s = this.sheet, out = this.sheets; if (!k) { out.viewport.set(0, 0, s * 4, s * ROWS); r.setRenderTarget(out); r.clear(); }
    if (k === KINDS - 1) for (const t of out.textures) t.generateMipmaps = true;
    out.viewport.set((k % 4) * s, Math.floor(k / 4) * s, s, s); r.setRenderTarget(out); r.render(this.copy, this.cam);
    r.setRenderTarget(was); r.autoClear = ac; r.shadowMap.autoUpdate = sh; r.setClearColor(cc, ca);
    if (++this.made === KINDS) { this.big.dispose(); this.copy = this.shoot = null; return true; }
    return false;
  }

  // The cells are counted from a fixed point, not from the page's origin, so what is known of them stays true when the
  // origin moves; only their heights are off by a metre or two far away, and are asked again a few a frame. (Thrown
  // away, every wood was gone in the next picture and came back over the following dozen.)
  rebase(M) {
    for (const L of this.levels) { L.t = -1e9; for (const h of L.high.values()) h.t = -1e9; }
    // (the new page's north is not quite the old one's: a grid that only moved, and did not turn, shook every tree a kilometre off by a metre)
    const e = M.elements, G = TREES.uTreeGrid.value, n = Math.hypot(e[0], e[2]), c = e[0] / n, k = e[2] / n, x = G.z, z = G.w;
    G.set(G.x * c - G.y * k, G.y * c + G.x * k, e[0] * x + e[8] * z + e[12], e[2] * x + e[10] * z + e[14]);
  }
  // a new place: nothing is known, and the grid starts at its origin
  clear() { for (const L of this.levels) L.high.clear(); TREES.uTreeGrid.value.set(1, 0, 0, 0); }

  // Every frame, after the ground: which cells of each level are in view.
  update(camera, groundY, clock, wind, shadowScale = 1) {
    const U = ATMO.uniforms, p = camera.position; this.shScale = shadowScale;
    const alt = p.y - groundY; this.group.visible = this.on !== false && this.made >= KINDS && alt < 9000;
    if (!this.group.visible) return;
    TREES.uTreeSpot.value.z = Math.max(alt, 0); TREES.uTreeEye.value.copy(p); TREES.uTreeLight.value.copy(ATMO.sunDir);
    const w = TREES.uTreeWind.value, v = Math.hypot(wind.x, wind.z); if (v > 0.2) { w.x = wind.x / v; w.y = wind.z / v; } w.z = 0.25 + Math.min(v, 16) * 0.10; w.w = clock % 4096;
    const fr = this._fr || (this._fr = new THREE.Frustum()), m = this._m || (this._m = new THREE.Matrix4()), s = this._s || (this._s = new THREE.Sphere()), G = TREES.uTreeGrid.value, gc = G.x, gs = G.y, px = p.x - G.z, pz = p.z - G.w;
    fr.setFromProjectionMatrix(m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const now = performance.now(), arr = this.cells.image.data; let asked = 0, shades = false;
    for (const L of this.levels) {
      const C = L.size, at = L.cell * 4, far = L.far, near = L.near; let n = 0;
      if (L.all && now - (L.t || -1e9) < 400) continue; L.t = now; if (L.all) shades = true;
      if (!L.all && alt > far) { L.g.instanceCount = 0; L.n = 0; L.band.y = 0; L.o.visible = false; continue; }
      const cx = Math.floor((gc * px + gs * pz) / C), cz = Math.floor((gc * pz - gs * px) / C), R = Math.ceil(Math.sqrt(Math.max(far * far - alt * alt, 0)) / C) + 1, half = C * 0.7072;
      // nearest first, so that what is in front is drawn first
      for (let ring = 0; ring <= R && n < L.max; ring++) for (let j = -ring; j <= ring; j++) for (let i = -ring; i <= ring; i += Math.abs(j) === ring ? 1 : Math.max(2 * ring, 1)) {
        const gx = cx + i, gz = cz + j, x = (gc * (gx + 0.5) - gs * (gz + 0.5)) * C + G.z, z = (gs * (gx + 0.5) + gc * (gz + 0.5)) * C + G.w, d = Math.hypot(x - p.x, z - p.z, alt);
        if (d - half > far * 1.03 || d + half < near * 0.97 || n >= L.max) continue;
        const key = gx * 65536 + gz; let h = L.high.get(key);
        if (h === undefined || (h.t < now - 9000 && asked < 40)) { if (asked > 160 && h === undefined) continue; asked++; h = { y: this.terrain.heightAt(x, z), t: now + (gx * 7 + gz * 13 & 1023) * 4, wood: L.lv >= 2 ? this.wooded(x, z, C) : !this.wet(x, z, C) }; L.high.set(key, h); }
        if (!h.wood) continue;
        if (!L.all) { s.center.set(x, h.y + 10, z); s.radius = half + 24 + C * 0.35; if (!fr.intersectsSphere(s)) continue; }
        arr[at + n * 4] = gx * L.side; arr[at + n * 4 + 1] = gz * L.side; n++;
      }
      if (L.high.size > 6000) L.high.clear();
      L.n = n; if (!L.all) { L.g.instanceCount = n * L.side * L.side; L.o.visible = n > 0; }
      L.band.y = n;
    }
    this.cells.needsUpdate = true; this.writeList(0, shades ? this.levels.length : this.firstShade);
  }
  // nothing but water in a near cell: its middle and corners
  wet(x, z, C) { for (const [i, j] of [[0, 0], [-1, -1], [1, -1], [-1, 1], [1, 1]]) if (!this.terrain.wetAt(x + i * C / 2, z + j * C / 2)) return false; return true; }
  // any woods in a far cell (its middle and eight places round it)
  wooded(x, z, C) { let any = false; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const w = this.land.woodNear(x + i * C * 0.36, z + j * C * 0.36); if (w === null || w > 0.2) any = true; } return any; }
}

/* ------------------------------------------------------------------ shaders */
const HEAD = /* glsl */`
${READ}${VIEWDIR}`;
// One dot of the list: which level it belongs to is told by its row, which square by its place along the cells of that level.
const LIST_F = /* glsl */`
layout( location = 0 ) out vec4 o0; layout( location = 1 ) out vec4 o1; layout( location = 2 ) out vec4 o2;
uniform highp sampler2D tCells; uniform vec4 uLevels[ 10 ]; uniform vec4 uBands[ 10 ];
${PLACE}
void main() {
  ivec2 p = ivec2( gl_FragCoord.xy ); o0 = vec4( 0.0, 0.0, 0.0, - 1.0 ); o1 = vec4( 0.0 ); o2 = vec4( 0.0 );
  int l = 0; for ( int i = 1; i < 10; i ++ ) if ( float( p.y ) >= uBands[ i ].x ) l = i;
  int s = int( uLevels[ l ].z ), k = ( p.y - int( uBands[ l ].x ) ) * ${LW} + p.x, n = k / ( s * s ); if ( n >= int( uBands[ l ].y ) ) return; k -= n * s * s;
  n += int( uBands[ l ].z ); ivec2 cell = ivec2( texelFetch( tCells, ivec2( n % 256, n / 256 ), 0 ).xy ) + ivec2( k % s, k / s );
  Tree t; if ( ! treeAt( cell, int( uLevels[ l ].w ), uLevels[ l ].x, uLevels[ l ].y, t ) ) return;
  o0 = vec4( t.foot - uTreeEye, float( t.kind ) + 0.9 * t.sun ); o1 = vec4( t.size.xy, t.yaw, t.far ); o2 = vec4( t.leaf, t.keep );
}`;
const GONE = 'tPos = vec3( 0.0, - 1e7, 0.0 ); objectNormal = vec3( 0.0, 1.0, 0.0 );';
// the light that comes through thin leaves when the sun is behind them
const THROUGH = /* glsl */`
  #if NUM_DIR_LIGHTS > 0
  { vec3 tv = normalize( vWp - cameraPosition ), tl = normalize( ( vec4( directionalLights[ 0 ].direction, 0.0 ) * viewMatrix ).xyz ); float tb = clamp( dot( tv, tl ), 0.0, 1.0 ); tb *= tb * tb;
    gl_FragColor.rgb += directLight.color * vSun * diffuseColor.rgb * vec3( 1.30, 1.40, 0.42 ) * ( 0.05 + 0.10 * max( - dot( normal, directLight.direction ), 0.0 ) + 0.42 * tb * tOpen ) * tOpen * ( 1.0 - tBark ); }
  #endif`;
const MESH = (rows) => ({
  vertPars: `uniform sampler2D tTree;\n${HEAD}\nvarying vec2 vTw; varying vec4 vLeaf; varying float vBark, vSun;`,
  shape: /* glsl */`
    vec3 tPos; vTw = vec2( 0.0 ); vLeaf = vec4( 0.0 ); vBark = 0.0; vSun = 1.0; Tree tr;
    if ( treeRead( tr ) ) { vSun = tr.sun;
      int i = gl_VertexID * 3, y0 = tr.kind * ${rows}; vec4 a = texelFetch( tTree, ivec2( i % 1024, y0 + i / 1024 ), 0 ), b = texelFetch( tTree, ivec2( ( i + 1 ) % 1024, y0 + ( i + 1 ) / 1024 ), 0 ), c = texelFetch( tTree, ivec2( ( i + 2 ) % 1024, y0 + ( i + 2 ) / 1024 ), 0 );
      { float an = atan( a.z, a.x ), sd = tr.yaw * 5.0; a.xz *= 1.0 + 0.13 * sin( an * 2.0 + sd ) + 0.08 * sin( an * 3.0 - sd * 1.7 + a.y * 0.35 ); }      // (no two crowns quite alike)
      vec3 p = tTurn( a.xyz * tr.size, tr.yaw ); objectNormal = normalize( tTurn( b.xyz, tr.yaw ) );
      tPos = tr.foot + p + tGust( p.y, tr.foot.xz, a.w ) * smoothstep( 0.0, 1.0, p.y );
      vTw = c.xy; vLeaf = vec4( mix( tr.leaf * c.z, vec3( 0.085, 0.070, 0.055 ), c.w ), b.w ); vBark = c.w;
    } else { ${GONE} }`,
  fragPars: `uniform sampler2D tTwig; varying vec2 vTw; varying vec4 vLeaf; varying float vBark, vSun;${TWIG_GLSL}`,
  map: /* glsl */`
    vec2 tw = tTwigAt( tTwig, vTw ); float tBark = step( 0.5, vBark ), tOpen = vLeaf.a;
    // (a twig seen on its edge would be a line: it goes before that)
    { vec3 tn = cross( dFdx( vWp ), dFdy( vWp ) ), tv = vWp - cameraPosition; tw.y *= smoothstep( 0.06, 0.26, abs( dot( tn, tv ) ) / max( length( tn ) * length( tv ), 1e-9 ) ); }
    diffuseColor = vec4( vLeaf.rgb * ( 0.30 + 1.15 * tw.x ) * ( 0.22 + 0.78 * tOpen ) * ( 1.0 + 0.55 * uGrey ), mix( tw.y, 1.0, tBark ) );       // (under a closed sky light comes in from all sides, and the photograph's woods hold their sunlit shadows)`,
  facing: 'float faceDirection = 1.0; vec3 normal = normalize( vNormal ), nonPerturbedNormal = normal;',
  rough: 'roughnessFactor = mix( 0.8, 0.95, tBark );', final: THROUGH, wet: '0.5', snowed: '0.9 * smoothstep( 0.22, 0.62, tOpen * ( 0.35 + tw.x ) )',
});
const CARD = (three) => ({
  vertPars: `${HEAD}
    varying vec2 vU0; varying vec3 vLeaf; varying float vSun; flat varying vec2 vF0; flat varying vec3 vK; ${three ? 'varying vec2 vU1, vU2; flat varying vec2 vF1, vF2; flat varying vec3 vWt;' : ''}
    const float HALF[ ${KINDS} ] = float[ ${KINDS} ]( ${HALF.map((v) => v.toFixed(3)).join(', ')} );
    vec2 tView( vec3 p, vec2 f ) { vec3 x, y; vAxes( vDirOf( f / ${VIEWS - 1}.0 ), x, y ); return vec2( dot( p, x ), dot( p, y ) ) * 0.5 + 0.5; }`,
  shape: /* glsl */`
    vec3 tPos; vU0 = vec2( 0.0 ); vLeaf = vec3( 0.0 ); vF0 = vec2( 0.0 ); vSun = 1.0; vK = vec3( 0.0 ); ${three ? 'vU1 = vU2 = vec2( 0.0 ); vF1 = vF2 = vec2( 0.0 ); vWt = vec3( 1.0, 0.0, 0.0 );' : ''} Tree tr;
    if ( treeRead( tr ) ) { vSun = tr.sun;
      vec4 K = KSIZE[ tr.kind ]; float H = HALF[ tr.kind ], mid = K.x * 0.5;
      vec3 centre = tr.foot + vec3( 0.0, mid * tr.size.y, 0.0 ), V = normalize( uTreeEye - centre ), x = normalize( vec3( V.z, 0.0, - V.x ) + vec3( 1e-5, 0.0, 0.0 ) ), y = cross( V, x );
      float hw = K.y * 1.06, hh = ( mid * sqrt( max( 1.0 - V.y * V.y, 0.0 ) ) + K.y * abs( V.y ) ) * 1.05; vec2 k = vec2( float( gl_VertexID & 1 ), float( gl_VertexID >> 1 ) ) * 2.0 - 1.0;
      vec3 p = x * ( k.x * hw * tr.size.x ) + y * ( k.y * mix( hh * tr.size.y, hh * tr.size.x, V.y * V.y ) );
      tPos = centre + p;
      tPos += tGust( p.y, tr.foot.xz, 0.012 * K.x ) * step( 0.0, k.y );
      // the same corner in the tree's own frame, and the pictures taken from nearest the camera's side of it
      vec3 q = tTurn( p / tr.size, - tr.yaw ) / H, d = tTurn( V, - tr.yaw ); d.y = max( d.y, 0.02 ); vec2 e = clamp( vPlaceOf( normalize( d ) ), 0.0, 1.0 ) * ${VIEWS - 1}.0;
      ${three ? `vec2 b = min( floor( e ), vec2( ${VIEWS - 2}.0 ) ), f = e - b; vF0 = b; vF1 = f.x > f.y ? b + vec2( 1.0, 0.0 ) : b + vec2( 0.0, 1.0 ); vF2 = b + 1.0; vWt = f.x > f.y ? vec3( 1.0 - f.x, f.x - f.y, f.y ) : vec3( 1.0 - f.y, f.y - f.x, f.x );
      vU0 = tView( q, vF0 ); vU1 = tView( q, vF1 ); vU2 = tView( q, vF2 );` : 'vF0 = floor( e + 0.5 ); vU0 = tView( q, vF0 );'}
      vLeaf = tr.leaf; vK = vec3( float( tr.kind % 4 ), float( tr.kind / 4 ), tr.yaw ); objectNormal = vec3( 0.0, 1.0, 0.0 );
    } else { ${GONE} }`,
  fragPars: `uniform sampler2D tSheetA, tSheetB; varying vec2 vU0; varying vec3 vLeaf; varying float vSun; flat varying vec2 vF0; flat varying vec3 vK; ${three ? 'varying vec2 vU1, vU2; flat varying vec2 vF1, vF2; flat varying vec3 vWt;' : ''}
    vec3 tFace;
    void tPic( vec2 u, vec2 f, float w, inout vec4 a, inout vec3 b ) { vec2 q = clamp( u, 0.012, 0.988 ); q = ( vK.xy + ( f + q ) / ${VIEWS}.0 ) * vec2( 0.25, ${(1 / ROWS).toFixed(6)} ); float in_ = step( abs( u.x - 0.5 ), 0.5 ) * step( abs( u.y - 0.5 ), 0.5 ); a += texture2D( tSheetA, q ) * ( w * in_ ); b += ( texture2D( tSheetB, q ).rgb ) * ( w * in_ ); }`,
  map: /* glsl */`
    vec4 pa = vec4( 0.0 ); vec3 pb = vec3( 0.0 ); ${three ? 'tPic( vU0, vF0, vWt.x, pa, pb ); tPic( vU1, vF1, vWt.y, pa, pb ); tPic( vU2, vF2, vWt.z, pa, pb );' : 'tPic( vU0, vF0, 1.0, pa, pb );'}
    float tC = max( pa.a, 0.004 ), tShade = pa.r / tC, tOpen = pa.g / tC, tBark = pa.b / tC; tFace = pb / tC * 2.0 - 1.0;
    { vec2 tx = vU0 * vec2( textureSize( tSheetA, 0 ).x / ${4 * VIEWS} ); float lod = max( 0.5 * log2( max( dot( dFdx( tx ), dFdx( tx ) ), dot( dFdy( tx ), dFdy( tx ) ) ) ), 0.0 ); pa.a *= 1.12 + 0.22 * min( lod, 5.0 ); }
    diffuseColor = vec4( mix( vLeaf, vec3( 0.085, 0.070, 0.055 ), tBark ) * ( 0.30 + 1.15 * tShade ) * ( 0.22 + 0.78 * tOpen ) * ( 1.0 + 0.55 * uGrey ), pa.a );`,
  facing: 'float faceDirection = 1.0; vec3 tN = tFace; { float c = cos( vK.z ), s = sin( vK.z ); tN = vec3( c * tN.x + s * tN.z, tN.y, c * tN.z - s * tN.x ); } vec3 normal = normalize( ( viewMatrix * vec4( normalize( tN + vec3( 0.0, 1e-3, 0.0 ) ), 0.0 ) ).xyz ), nonPerturbedNormal = normal;',
  rough: 'roughnessFactor = 0.85;', final: THROUGH, wet: '0.5', snowed: '0.9 * smoothstep( 0.22, 0.62, tOpen * ( 0.35 + tShade ) )',
});
const CARD3 = CARD(true), CARD1 = CARD(false);

const SHADE_V = /* glsl */`
uniform vec3 uTreeLight; ${HEAD}
const float HALF[ ${KINDS} ] = float[ ${KINDS} ]( ${HALF.map((v) => v.toFixed(3)).join(', ')} );
varying vec2 vU; flat varying vec4 vF;
void main() {
  Tree tr; gl_Position = vec4( 0.0, 0.0, - 2.0, 1.0 ); vU = vec2( 0.0 ); vF = vec4( 0.0 );
  if ( ! treeRead( tr ) ) return;
  vec4 K = KSIZE[ tr.kind ]; float H = HALF[ tr.kind ], mid = K.x * 0.5; vec3 V = uTreeLight, x = normalize( vec3( V.z, 0.0, - V.x ) + vec3( 1e-5, 0.0, 0.0 ) ), y = cross( V, x );
  float hw = K.y * 1.06, hh = ( mid * sqrt( max( 1.0 - V.y * V.y, 0.0 ) ) + K.y * abs( V.y ) ) * 1.05; vec2 k = vec2( float( gl_VertexID & 1 ), float( gl_VertexID >> 1 ) ) * 2.0 - 1.0;
  vec3 p = x * ( k.x * hw * tr.size.x ) + y * ( k.y * mix( hh * tr.size.y, hh * tr.size.x, V.y * V.y ) ), q = tTurn( p / tr.size, - tr.yaw ) / H, d = tTurn( V, - tr.yaw ), ax, ay;
  d.y = max( d.y, 0.02 ); vec2 f = floor( clamp( vPlaceOf( normalize( d ) ), 0.0, 1.0 ) * ${VIEWS - 1}.0 + 0.5 ); vAxes( vDirOf( f / ${VIEWS - 1}.0 ), ax, ay ); vU = vec2( dot( q, ax ), dot( q, ay ) ) * 0.5 + 0.5; vF = vec4( f, float( tr.kind % 4 ), float( tr.kind / 4 ) );
  // (set back from the light by most of the crown, so a tree does not shade its own lit side)
  gl_Position = projectionMatrix * viewMatrix * vec4( tr.foot + vec3( 0.0, mid * tr.size.y, 0.0 ) + p - V * ( K.y * tr.size.x * 0.75 ), 1.0 );
}`;
const SHADE_F = /* glsl */`
uniform sampler2D tSheetA; varying vec2 vU; flat varying vec4 vF;
void main() { vec2 q = clamp( vU, 0.012, 0.988 ); if ( texture2D( tSheetA, ( vF.zw + ( vF.xy + q ) / ${VIEWS}.0 ) * vec2( 0.25, ${(1 / ROWS).toFixed(6)} ), - 0.5 ).a < 0.4 ) discard; gl_FragColor = vec4( 1.0 ); }`;

// a kind's portrait from one side: colour times cover and facing times cover, so that they blur and shrink cleanly
const SHOOT_V = (rows) => /* glsl */`
uniform sampler2D tTree; uniform int uKind; uniform vec2 uView; uniform float uHalf, uMid; out vec2 vTw; out vec3 vN; out vec3 vC; ${VIEWDIR}
void main() {
  int i = gl_VertexID * 3, y0 = uKind * ${rows}; vec4 a = texelFetch( tTree, ivec2( i % 1024, y0 + i / 1024 ), 0 ), b = texelFetch( tTree, ivec2( ( i + 1 ) % 1024, y0 + ( i + 1 ) / 1024 ), 0 ), c = texelFetch( tTree, ivec2( ( i + 2 ) % 1024, y0 + ( i + 2 ) / 1024 ), 0 );
  vec3 d = vDirOf( uView ), x, y; vAxes( d, x, y ); vec3 p = ( a.xyz - vec3( 0.0, uMid, 0.0 ) ) / uHalf; if ( a.y < - 0.1 ) p.y = - uMid / uHalf;
  gl_Position = vec4( dot( p, x ), dot( p, y ), - dot( p, d ) * 0.5, 1.0 ); vTw = c.xy; vN = b.xyz; vC = vec3( c.z, b.w, c.w );
}`;
const SHOOT_F = /* glsl */`
layout( location = 0 ) out vec4 o0; layout( location = 1 ) out vec4 o1; in vec2 vTw; in vec3 vN; in vec3 vC; uniform sampler2D tTwig;${TWIG_GLSL.replace('texture2D', 'texture')}
void main() { vec2 t = tTwigAt( tTwig, vTw ); float bark = step( 0.5, vC.z ); if ( bark < 0.5 && t.y < 0.42 ) discard; o0 = vec4( clamp( t.x * vC.x * 0.87, 0.0, 1.0 ), vC.y, bark, 1.0 ); o1 = vec4( normalize( vN ) * 0.5 + 0.5, 1.0 ); }`;
