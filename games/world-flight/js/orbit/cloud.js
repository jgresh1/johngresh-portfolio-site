// cloud.js — NASA's cloud picture made fit to be looked at closely. It comes as squares of JPEG, whose blocks of 8 x 8
// dots each have their own small error of brightness (and blocks of 16 x 16 one of colour). Lit from the side as if
// brightness were height, those errors stood out as a grid. So every square is worked over on the graphics card as it
// arrives:
//   red         how much cloud there is, the steps between the blocks levelled out
//   green       the same, smoothed over more than a block, though not across a real edge: the height the light falls on
//   blue, alpha which way the cloud runs there (as twice the angle, so that a streak has no front and back)
// Red and green are kept as square roots, which spends the 256 steps where the eye sees them.
import * as THREE from 'three';
import { keyOf } from './tiles.js';

// reading it; glare: the sun's own glint on the sea under it, taken off (globe.js, seen)
export const CLOUD_GLSL = /* glsl */`
float cloudOf( float v, float glare ) { float x = v * v - glare / 0.90; return clamp( x, 0.0, 1.0 ) * smoothstep( 0.02, 0.28, x ); }   // (haze is held back: it stops in a line where two passes meet)
`;

const VERT = 'void main() { gl_Position = vec4( position.xy, 0.0, 1.0 ); }', HEAD = 'precision highp float; precision highp sampler2DArray;\n';
const ROOM = 24;                                           // dots of the squares round about that are laid round a square for the smoothing

// Cloud is what is bright and white in the picture (bright sand is bright and not white). The brightness is the dot's
// own; the colour is taken from all round it, because it is stored so coarsely.
const WHITE = HEAD + /* glsl */`uniform sampler2D t;
vec3 C( ivec2 p ) { vec3 c = texelFetch( t, clamp( p, ivec2( 0 ), ivec2( 255 ) ), 0 ).rgb; return mix( c / 12.92, pow( ( c + 0.055 ) / 1.055, vec3( 2.4 ) ), step( 0.04045, c ) ); }
void main() {
  ivec2 p = ivec2( gl_FragCoord.xy ); const vec3 LUM = vec3( 0.2126, 0.7152, 0.0722 ); vec3 s = vec3( 0.0 );
  for ( int j = -3; j <= 3; j ++ ) for ( int i = -3; i <= 3; i ++ ) s += C( p + 3 * ivec2( i, j ) ) * exp( - float( i * i + j * j ) / 7.0 );
  s *= dot( C( p ), LUM ) / max( dot( s, LUM ), 1e-4 ); float mn = min( s.r, min( s.g, s.b ) ), mx = max( s.r, max( s.g, s.b ) );
  gl_FragColor = vec4( sqrt( clamp( ( mn - 0.022 ) / 0.90, 0.0, 1.0 ) * smoothstep( 0.42, 0.74, mn / max( mx, 1e-3 ) ) ), 0.0, 0.0, 1.0 );
}`;
const LEVEL = HEAD + /* glsl */`uniform sampler2D t; uniform sampler2DArray all; uniform ivec4 uNext;     // the squares to the west, east, north and south, where they are here already
float V( ivec2 p ) { return texelFetch( t, clamp( p, ivec2( 0 ), ivec2( 255 ) ), 0 ).r; }
// the step where two blocks meet, over and above the slope that goes on through it; a large one is a real edge
float stepAt( ivec2 q, ivec2 a, ivec2 b ) {
  float s = 0.0;
  for ( int k = -1; k <= 1; k ++ ) { ivec2 r = q + b * k; float p1 = V( r - 2 * a ), p0 = V( r - a ), q0 = V( r ), q1 = V( r + a ); s += ( q0 - p0 ) - 0.5 * ( ( p0 - p1 ) + ( q1 - q0 ) ); }
  s /= 3.0; return s * ( 1.0 - smoothstep( 0.16, 0.40, abs( s ) ) );
}
// half of it is taken off each side, less and less over four dots
float level( ivec2 p, ivec2 a, ivec2 b, int x ) {
  int i = x & 7; bool left = i < 4; int at = left ? x - i : x - i + 8, d = left ? i : 7 - i; if ( at == 0 || at == 256 ) return 0.0;
  float s = stepAt( p + a * ( at - x ), a, b ); return ( left ? -0.5 : 0.5 ) * s * ( 1.0 - float( d ) * 0.25 );
}
// The same at the square's own edge: the one that comes later takes on the brightness of the one that is there.
// q, r: the dots on either side of the edge, here and there; a: the way out
float join( ivec2 q, ivec2 r, ivec2 a, ivec2 b, int d, int layer ) {
  if ( layer < 0 || d > 11 ) return 0.0; float s = 0.0;
  for ( int k = -2; k <= 2; k ++ ) {
    ivec2 m = clamp( q + b * k, ivec2( 0 ), ivec2( 255 ) ), n = clamp( r + b * k, ivec2( 0 ), ivec2( 255 ) ); float p0 = V( m ), p1 = V( m - a ), q0 = texelFetch( all, ivec3( n, layer ), 0 ).r, q1 = texelFetch( all, ivec3( n + a, layer ), 0 ).r;
    s += ( q0 - p0 ) - 0.5 * ( ( p0 - p1 ) + ( q1 - q0 ) );
  }
  s /= 5.0; return s * ( 1.0 - smoothstep( 0.10, 0.25, abs( s ) ) ) * ( 1.0 - float( d ) / 12.0 );
}
void main() {
  ivec2 p = ivec2( gl_FragCoord.xy ), X = ivec2( 1, 0 ), Y = ivec2( 0, 1 );
  float v = V( p ) + level( p, X, Y, p.x ) + level( p, Y, X, p.y )
    + join( ivec2( 0, p.y ), ivec2( 255, p.y ), -X, Y, p.x, uNext.x ) + join( ivec2( 255, p.y ), ivec2( 0, p.y ), X, Y, 255 - p.x, uNext.y )
    + join( ivec2( p.x, 0 ), ivec2( p.x, 255 ), -Y, X, p.y, uNext.z ) + join( ivec2( p.x, 255 ), ivec2( p.x, 0 ), Y, X, 255 - p.y, uNext.w );
  gl_FragColor = vec4( v, v, 0.5, 0.5 );
}`;
// Inside a block the picture is made of waves that run along its rows and columns: evened out over two dots, edges kept.
const CLEAN = HEAD + /* glsl */`uniform sampler2D t; uniform vec2 uWide;
float D( ivec2 p ) { return texelFetch( t, clamp( p, ivec2( 0 ), ivec2( 255 ) ), 0 ).r; }
void main() {
  ivec2 p = ivec2( gl_FragCoord.xy ); float g = 0.0, n = 0.0, m = ( D( p ) * 2.0 + D( p + ivec2( 1, 0 ) ) + D( p - ivec2( 1, 0 ) ) + D( p + ivec2( 0, 1 ) ) + D( p - ivec2( 0, 1 ) ) ) / 6.0;
  for ( int j = -3; j <= 3; j ++ ) for ( int i = -3; i <= 3; i ++ ) { float d = D( p + ivec2( i, j ) ), e = ( d - m ) / 0.09, w = exp( - 0.5 * ( float( i * i + j * j ) / uWide.x + e * e ) ); g += d * w; n += w; }
  g /= n; gl_FragColor = vec4( g, g, 0.5, 0.5 );
}`;
// a square with a border of what lies round it (its own last dots again, where the next square is not here)
const LAY = HEAD + /* glsl */`uniform sampler2DArray all; uniform int uRound[ 9 ];
void main() {
  ivec2 p = ivec2( gl_FragCoord.xy ) - ${ROOM}, s = ivec2( p.x < 0 ? 0 : p.x > 255 ? 2 : 1, p.y < 0 ? 0 : p.y > 255 ? 2 : 1 ); int l = uRound[ s.y * 3 + s.x ];
  gl_FragColor = vec4( l >= 0 ? texelFetch( all, ivec3( p & 255, l ), 0 ).r : texelFetch( all, ivec3( clamp( p, ivec2( 0 ), ivec2( 255 ) ), uRound[ 4 ] ), 0 ).r, 0.0, 0.0, 1.0 );
}`;
const SMOOTH = HEAD + /* glsl */`uniform sampler2D t; uniform vec2 uWide;
float D( ivec2 p ) { return texelFetch( t, p, 0 ).r; }
void main() {
  ivec2 p = ivec2( gl_FragCoord.xy ) + ${ROOM}; float m = 0.0, n = 0.0, g = 0.0;
  for ( int j = -1; j <= 1; j ++ ) for ( int i = -1; i <= 1; i ++ ) m += D( p + ivec2( i, j ) ); m /= 9.0;
  for ( int j = -REACH; j <= REACH; j ++ ) for ( int i = -REACH; i <= REACH; i ++ ) {
    float d = D( p + ivec2( i, j ) ), e = ( d - m ) / 0.11, w = exp( - 0.5 * ( float( i * i + j * j ) / uWide.y + e * e ) ); g += d * w; n += w;
  }
  vec2 way = vec2( 0.0 ); float all = 0.0006;
  for ( int j = -4; j <= 4; j ++ ) for ( int i = -4; i <= 4; i ++ ) {
    ivec2 q = p + 5 * ivec2( i, j ); vec2 s = vec2( D( q + ivec2( 3, 0 ) ) - D( q - ivec2( 3, 0 ) ), D( q + ivec2( 0, 3 ) ) - D( q - ivec2( 0, 3 ) ) ); float w = exp( - float( i * i + j * j ) / 9.0 );
    way += w * vec2( s.x * s.x - s.y * s.y, 2.0 * s.x * s.y ); all += w * dot( s, s );
  }
  gl_FragColor = vec4( D( p ), g / n, - way / all * 0.5 + 0.5 );      // (the cloud runs across the way it changes in)
}`;

// reach: how many dots the smoothing goes to each side (0: not made, for a device that draws clouds flat)
export function cloudPainter(renderer, reach) {
  const cam = new THREE.Camera(), src = new THREE.Texture(); src.flipY = false; src.generateMipmaps = false; src.magFilter = src.minFilter = THREE.NearestFilter; src.colorSpace = THREE.NoColorSpace;
  const room = (n) => new THREE.WebGLRenderTarget(n, n, { depthBuffer: false, magFilter: THREE.NearestFilter, minFilter: THREE.NearestFilter, generateMipmaps: false });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const stage = (fragmentShader, uniforms, defines = {}) => { const s = new THREE.Scene(), m = new THREE.Mesh(g, new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, defines, uniforms, vertexShader: VERT, fragmentShader })); m.frustumCulled = false; s.add(m); return s; };
  const one = room(256), two = room(256), wide = reach ? room(256 + 2 * ROOM) : null, uWide = { value: new THREE.Vector2(1, 1) }, next = new THREE.Vector4(), round = new Array(9).fill(-1), all = { value: null };
  const white = stage(WHITE, { t: { value: src } }), level = stage(LEVEL, { t: { value: one.texture }, all, uNext: { value: next } }), clean = stage(CLEAN, { t: { value: two.texture }, uWide });
  const lay = reach && stage(LAY, { all, uRound: { value: round } }), smooth = reach && stage(SMOOTH, { t: { value: wide.texture }, uWide }, { REACH: reach });
  // (the coarse levels are seen from far off, a dot of theirs on a dot of the screen, and are full of real detail: they are
  // left sharp. The blocks show on the fine ones, which are also the ones that get enlarged.)
  const width = (z) => { const k = Math.min(Math.max((z - 4) / 3, 0), 1); uWide.value.set(0.12 + 1.18 * k, 1.0 + (0.30 * reach * reach - 1.0) * k); };
  const run = (list) => {
    const old = renderer.getRenderTarget(), clear = renderer.autoClear; renderer.autoClear = false;
    for (const [scene, target, layer] of list) { renderer.setRenderTarget(target, layer); renderer.render(scene, cam); }
    renderer.setRenderTarget(old); renderer.autoClear = clear;
  };
  const beside = (of, t, i, j) => { const n = 2 ** t.z, y = t.y + j, o = y < 0 || y >= n ? null : of.tiles.get(keyOf(t.z, (t.x + i + n) % n, y)); return o && o.layer >= 0 && (o !== t || !(i || j)) ? o : null; };
  const stale = new Set();
  const paint = (t, target, layer, of) => {
    const at = (i, j) => beside(of, t, i, j)?.layer ?? -1;
    src.image = t.bmp; src.needsUpdate = true; next.set(at(-1, 0), at(1, 0), at(0, -1), at(0, 1)); all.value = target.texture; width(t.z);
    run([[white, one, 0], [level, two, 0], [clean, target, layer]]);
    if (reach) { stale.add(t); for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const o = beside(of, t, i, j); if (o) stale.add(o); } }
  };
  // The smoothing looks into the squares round about, so it is done once more for a square when one of those arrives.
  // The latest first: it is not on screen yet. True while there is more to do.
  paint.finish = (target, of, n) => {
    const list = [...stale].sort((a, b) => b.born - a.born);
    for (const t of list) {
      if (n <= 0) break; stale.delete(t); if (t.layer < 0) continue; n--;
      for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) round[j * 3 + i] = beside(of, t, i - 1, j - 1)?.layer ?? -1;
      all.value = target.texture; width(t.z); run([[lay, wide, 0], [smooth, target, t.layer]]);
    }
    return stale.size > 0;
  };
  paint.stages = [white, level, clean, lay, smooth].filter(Boolean); paint.camera = cam; return paint;       // (for being made ready ahead)
}
