// ground.js — what the ground is made of close to, for the two heavier tiers: grass, soil, sand, rock, paving and forest
// floor, each drawn once at start-up by the graphics card as a square that repeats without a seam.
//
// The photograph has a dot every 15 to 30 cm, so from a few metres up it is a blur. Near the camera its colour is kept
// (smoothed) and the grain of the stuff itself is laid over it. What stuff it is, is told from the photograph's colour,
// the slope, and what the map says (land.js). Each picture holds: r how light, g a shift of colour (warm above a half),
// b and a how the surface leans, so the sun lights the grain.
import * as THREE from 'three';

const N = 1024, KIND = ['grass', 'soil', 'sand', 'rock', 'paving', 'litter'], SPAN = [2.6, 3.4, 3.0, 9.0, 2.2, 3.0];      // metres each square covers

export const GRAIN = { tGrain: { value: null }, uDry: { value: 0 } };         // the pictures, for whoever else lies on the ground (runway.js); nothing on the lighter tiers
// How dry the country is, 0 to 1, roughly from where on Earth it lies (a guess, for want of a map of it): pale warm ground is sand in a desert, and dead grass or bare earth elsewhere.
const DRY = [[14, 33, -18, 75], [25, 42, -122, -101], [35, 47, 52, 107], [-33, -18, 114, 146], [-30, -5, -81, -67], [-31, -15, 11, 25], [-50, -38, -72, -64]];
export function dryness(lat, lon) { let d = 0; for (const [s, n, w, e] of DRY) d = Math.max(d, Math.min(1, Math.max(0, 1 + Math.min(lat - s, n - lat, (lon - w) * 0.8, (e - lon) * 0.8) / 3))); GRAIN.uDry.value = d; }

export function makeGround(renderer) {
  const f = new THREE.BufferGeometry(); f.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const vs = 'out vec2 q; void main() { q = position.xy * 0.5 + 0.5; gl_Position = vec4( position.xy, 0.0, 1.0 ); }', cam = new THREE.Camera(), mk = (fs, u) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending, vertexShader: vs, fragmentShader: fs, uniforms: u });
  const first = new THREE.WebGLRenderTarget(N, N, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  const out = new THREE.WebGLArrayRenderTarget(N, N, KIND.length, { type: THREE.UnsignedByteType, depthBuffer: false }), t = out.texture;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.generateMipmaps = false;
  const A = mk(MAKE, { uKind: { value: 0 } }), B = mk(/* glsl */`
    precision highp float; in vec2 q; out vec4 o; uniform sampler2D t; uniform float uLean;
    vec4 at( int x, int y ) { ivec2 p = ivec2( gl_FragCoord.xy ) + ivec2( x, y ); return texelFetch( t, ivec2( ( p.x + ${N} ) % ${N}, ( p.y + ${N} ) % ${N} ), 0 ); }
    void main() { vec4 c = at( 0, 0 ); vec2 s = vec2( at( -1, 0 ).r - at( 1, 0 ).r, at( 0, -1 ).r - at( 0, 1 ).r ) * uLean;
      float round_ = ( at( 5, 0 ).r + at( -5, 0 ).r + at( 0, 5 ).r + at( 0, -5 ).r ) * 0.25; o = vec4( c.g * clamp( 1.0 + ( c.r - round_ ) * 0.9, 0.35, 1.5 ), c.b, clamp( s * 0.5 + 0.5, 0.0, 1.0 ) ); }`, { t: { value: first.texture }, uLean: { value: 1 } });
  const mesh = new THREE.Mesh(f, A); mesh.frustumCulled = false; const sc = new THREE.Scene(); sc.add(mesh);
  const was = renderer.getRenderTarget(), sh = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false;
  KIND.forEach((k, i) => {
    A.uniforms.uKind.value = i; mesh.material = A; renderer.setRenderTarget(first); renderer.render(sc, cam);
    if (i === KIND.length - 1) t.generateMipmaps = true;
    B.uniforms.uLean.value = [2.4, 3.0, 2.0, 4.0, 1.6, 2.4][i]; mesh.material = B; renderer.setRenderTarget(out, i); renderer.render(sc, cam);
  });
  renderer.setRenderTarget(was); renderer.shadowMap.autoUpdate = sh; first.dispose(); A.dispose(); B.dispose(); f.dispose();
  return GRAIN.tGrain.value = t;
}

// r the height, g how light, b the shift of colour
const MAKE = /* glsl */`
precision highp float; precision highp int; in vec2 q; out vec4 o; uniform int uKind;
uint mx( uvec3 p ) { p = p * 1664525u + 1013904223u; p.x += p.y * p.z; p.y += p.z * p.x; p.z += p.x * p.y; p ^= p >> 16u; p.x += p.y * p.z; p.y += p.z * p.x; p.z += p.x * p.y; return p.x ^ p.z; }
vec4 rnd( ivec2 c, int per, int salt ) { c = ( c % per + per ) % per; uint a = mx( uvec3( c, salt ) ), b = mx( uvec3( c.yx + 31, salt + 97 ) ); return vec4( a & 65535u, a >> 16u, b & 65535u, b >> 16u ) / 65535.0; }
float vn( vec2 p, int per, int s ) { vec2 x = p * float( per ), i = floor( x ), w = x - i; w = w * w * w * ( w * ( w * 6.0 - 15.0 ) + 10.0 ); ivec2 c = ivec2( i ); return mix( mix( rnd( c, per, s ).x, rnd( c + ivec2( 1, 0 ), per, s ).x, w.x ), mix( rnd( c + ivec2( 0, 1 ), per, s ).x, rnd( c + 1, per, s ).x, w.x ), w.y ); }
float fb( vec2 p, int per, int oct, int s ) { float a = 0.5, v = 0.0, n = 0.0; for ( int i = 0; i < oct; i ++ ) { v += a * vn( p, per, s + i * 13 ); n += a; a *= 0.55; per *= 2; } return v / n; }
// nearest and second nearest scattered points; who: the nearest one's own numbers
vec2 wor( vec2 p, int per, int s, out vec4 who ) { vec2 x = p * float( per ), i = floor( x ), w = x - i; float a = 9.0, b = 9.0; for ( int k = 0; k < 9; k ++ ) { ivec2 e = ivec2( k % 3 - 1, k / 3 - 1 ); vec4 r = rnd( ivec2( i ) + e, per, s ); float d = length( vec2( e ) + r.xy * 0.9 + 0.05 - w ); if ( d < a ) { b = a; a = d; who = r; } else b = min( b, d ); } return vec2( a, b ); }
// thin things lying about: blades, straws, leaves. len, wid in cells
void lay( vec2 p, int per, int s, float len, float wid, float base, float rise, inout float h, inout vec3 c, float lo, float hi, float warm ) {
  vec2 x = p * float( per ), i = floor( x ), w = x - i;
  for ( int k = 0; k < 25; k ++ ) { ivec2 e = ivec2( k % 5 - 2, k / 5 - 2 ); vec4 r = rnd( ivec2( i ) + e, per, s ), u = rnd( ivec2( i ) + e, per, s + 500 );
    float a = r.z * 6.2831853; vec2 d = w - vec2( e ) - r.xy, ax = vec2( cos( a ), sin( a ) ); float L = len * ( 0.6 + 0.8 * r.w ), t = dot( d, ax ) / L, bend = ( u.x - 0.5 ) * 0.5 * t * t * L, v = dot( d, vec2( - ax.y, ax.x ) ) - bend;
    if ( t < 0.0 || t > 1.0 ) continue; float W = wid * ( 1.0 - t * t ) * ( 0.6 + 0.4 * smoothstep( 0.0, 0.2, t ) ); float in_ = 1.0 - smoothstep( W * 0.75, W, abs( v ) ); if ( in_ < 0.02 ) continue;
    float up = base + rise * ( u.y * 0.6 + 0.7 * t * ( 1.35 - t ) ) - 0.05 * abs( v ) / W; if ( up > h ) { h = mix( h, up, in_ ); c = mix( c, vec3( mix( lo, hi, u.z ) * ( 0.62 + 0.5 * t ), 0.5 + ( u.w - 0.5 ) * warm, 0.0 ), in_ ); } }
}
void main() {
  float h = 0.0; vec3 c = vec3( 0.5, 0.5, 0.0 ); vec4 w;
  if ( uKind == 0 ) {            // grass: dark at the root, blades over blades, a dry one here and there
    h = 0.12 * fb( q, 24, 4, 3 ); c = vec3( 0.16 + 0.12 * fb( q, 40, 3, 5 ), 0.56, 0.0 );
    for ( int l = 0; l < 5; l ++ ) lay( q, 34 + l * 7, 20 + l * 7, 1.9, 0.085, 0.10 + 0.12 * float( l ), 0.35, h, c, 0.30 + 0.05 * float( l ), 0.62 + 0.05 * float( l ), 0.34 );
    float cl = fb( q, 5, 4, 9 ); c.x *= 0.80 + 0.42 * cl; c.y += ( cl - 0.5 ) * 0.12;
  } else if ( uKind == 1 ) {     // tilled soil: clods of all sizes, small stones, a few straws
    float a = fb( q, 7, 6, 3 ); vec2 v = wor( q, 26, 4, w ), v2 = wor( q + 0.02 * vn( q, 60, 8 ), 64, 6, w ); h = 0.45 * a + 0.34 * sqrt( max( 1.0 - v.x * v.x * 1.5, 0.0 ) ) * ( 0.4 + 0.6 * w.z ) + 0.16 * ( 1.0 - v2.x );
    c = vec3( 0.32 + 0.30 * h + 0.10 * fb( q, 90, 2, 7 ), 0.5 + 0.08 * ( a - 0.5 ), 0.0 ); if ( w.w > 0.93 ) { float st = 1.0 - smoothstep( 0.30, 0.38, v2.x ); c = mix( c, vec3( 0.72, 0.44, 0.0 ), st ); h += 0.10 * st; }
    lay( q, 17, 60, 1.2, 0.035, 0.62, 0.12, h, c, 0.62, 0.86, 0.10 );
  } else if ( uKind == 2 ) {     // sand: soft ripples and grains, a pebble now and then
    float a = fb( q, 4, 4, 3 ), r = sin( ( q.y * 14.0 + 1.6 * vn( q, 3, 5 ) + 0.5 * vn( q, 9, 6 ) ) * 6.2831853 ); h = 0.35 * a + 0.075 * r + 0.10 * fb( q, 180, 2, 7 );
    vec2 v = wor( q, 22, 8, w ); c = vec3( 0.46 + 0.05 * r + 0.10 * ( fb( q, 256, 2, 9 ) - 0.5 ) * 2.0, 0.5, 0.0 ); if ( w.w > 0.86 ) { float st = 1.0 - smoothstep( 0.12 + 0.12 * w.z, 0.16 + 0.14 * w.z, v.x ); h += 0.25 * st * ( 1.0 - v.x ); c = mix( c, vec3( 0.28 + 0.4 * w.z, 0.46, 0.0 ), st ); }
  } else if ( uKind == 3 ) {     // rock: broken faces, cracks between them, lichen
    vec2 b = q + 0.05 * vec2( fb( q, 6, 4, 2 ), fb( q, 6, 4, 4 ) ) , v; v = wor( b, 5, 3, w ); float face = w.z, cr = smoothstep( 0.0, 0.09, v.y - v.x ); vec2 v2 = wor( b, 17, 5, w ); float cr2 = smoothstep( 0.0, 0.10, v2.y - v2.x );
    float rg = 1.0 - abs( 2.0 * fb( q, 9, 6, 6 ) - 1.0 ); h = 0.42 * face * cr + 0.20 * w.z * cr2 + 0.35 * rg * rg + 0.10 * fb( q, 64, 4, 8 ); c = vec3( 0.30 + 0.16 * face + 0.10 * w.z + 0.18 * rg * fb( q, 30, 4, 11 ), 0.5 + 0.10 * ( face - 0.5 ), 0.0 ); c.x *= ( 0.62 + 0.38 * cr ) * ( 0.80 + 0.20 * cr2 );
    float li = smoothstep( 0.60, 0.72, fb( q, 12, 5, 17 ) ); c = mix( c, vec3( 0.56, 0.42, 0.0 ), li * 0.4 );
  } else if ( uKind == 4 ) {     // paving: stones in tar, worn; fine cracks
    vec2 v = wor( q, 190, 3, w ); float st = 1.0 - smoothstep( 0.28, 0.5, v.x ), a = fb( q, 5, 5, 6 ); h = 0.30 * st * ( 0.5 + 0.5 * w.z ) + 0.10 * fb( q, 60, 3, 5 ); c = vec3( mix( 0.36, 0.36 + 0.34 * w.z * w.z, st ) + 0.14 * ( a - 0.5 ), 0.5 + 0.05 * ( w.x - 0.5 ), 0.0 );
    vec2 b = q + 0.03 * vec2( fb( q, 8, 4, 2 ), fb( q, 8, 4, 4 ) ); vec4 z; vec2 k = wor( b, 3, 21, z ); float cr = ( 1.0 - smoothstep( 0.004, 0.013, k.y - k.x ) ) * smoothstep( 0.45, 0.6, vn( q, 4, 33 ) ); c.x *= 1.0 - 0.5 * cr; h -= 0.25 * cr;
  } else {                       // the floor of a wood: old leaves, twigs, moss
    h = 0.25 * fb( q, 10, 5, 3 ); c = vec3( 0.20 + 0.10 * h, 0.55, 0.0 ); float mo = smoothstep( 0.52, 0.66, fb( q, 6, 4, 15 ) );
    for ( int l = 0; l < 3; l ++ ) lay( q, 30 + l * 9, 20 + l * 7, 0.95, 0.30, 0.18 + 0.10 * float( l ), 0.16, h, c, 0.26, 0.62, 0.5 );
    lay( q, 9, 70, 1.5, 0.03, 0.55, 0.15, h, c, 0.18, 0.34, 0.1 ); c = mix( c, vec3( 0.36, 0.30, 0.0 ), mo * 0.5 );
  }
  o = vec4( h, c.x, c.y, 1.0 );
}`;

/* ------------------------------------------------------------------ in the ground's shader */
export const DETAIL_PARS = /* glsl */`
uniform highp sampler2DArray tGrain; uniform float uDry;
const float GSPAN[ 6 ] = float[ 6 ]( ${SPAN.map((v) => v.toFixed(2)).join(', ')} );
// One stuff, laid so that its square is never seen to repeat: two copies, shifted by an amount that changes every few
// metres, one giving way to the other where the shift changes.
vec4 gGrain_( float k, vec2 p, vec2 dx, vec2 dy ) {
  float s = 1.0 / GSPAN[ int( k ) ]; p *= s; dx *= s; dy *= s;
  float n = apNoise( p * 0.37 + k * 7.0 ) * 8.0, i = floor( n ), f = n - i; vec2 oa = sin( vec2( 3.0, 7.0 ) * i ), ob = sin( vec2( 3.0, 7.0 ) * ( i + 1.0 ) );
  vec4 a = textureGrad( tGrain, vec3( p + oa, k ), dx, dy ), b = textureGrad( tGrain, vec3( p + ob, k ), dx, dy ); return mix( a, b, smoothstep( 0.25, 0.75, f - 0.25 * ( a.r - b.r ) ) );
}`;
// gPhoto: the photograph here; gSoft: the same without its fine dots. Leaves gFine (how much of this is seen), gLean (the surface's lean) and the colour.
export const DETAIL = /* glsl */`
    vec2 gLean = vec2( 0.0 ); float gFine = ( 1.0 - smoothstep( 70.0, 340.0, gDist ) ) * ( 1.0 - gWater ), gPave = 0.0;
    if ( gFine > 0.004 ) {
      vec4 gL = landAt( vWp.xz ); float gCls = gL.g * 255.0;
      // (at the edge of a square its blurred copies hold nothing of the neighbour's and a seam would show: there it is read sharper)
      vec2 gIn = min( gUv, 1.0 - gUv ) * vec2( textureSize( tPhoto, 0 ) ); float gRim = log2( max( min( gIn.x, gIn.y ) * 1.4, 1.0 ) ), gWid = 1.0 / max( gTexel, 0.02 );
      vec3 gSoft = textureLod( tPhoto, gUv, max( min( log2( 0.5 + 1.2 * gWid ), gRim ), 0.0 ) ).rgb, gHues = textureLod( tPhoto, gUv, max( min( log2( 0.5 + 7.0 * gWid ), gRim ), 0.0 ) ).rgb;
      float gl = max( dot( gSoft, gW ), 0.004 ), gMx = max( gSoft.r, max( gSoft.g, gSoft.b ) ), gMn = min( gSoft.r, min( gSoft.g, gSoft.b ) ), gSat = ( gMx - gMn ) / max( gMx, 0.004 ), gGr = ( gSoft.g - 0.5 * ( gSoft.r + gSoft.b ) ) / gl, gWarm = ( gSoft.r - gSoft.b ) / gl, gSteep = smoothstep( 0.86, 0.70, vWn.y );
      float kMap = smoothstep( 0.35, 0.5, gL.a );
      float is120 = step( abs( gCls - 120.0 ), 12.0 ), is160 = step( abs( gCls - 160.0 ), 12.0 );
      float kRock = max( gSteep * ( 1.0 - 0.75 * smoothstep( 0.02, 0.14, gGr ) ), is120 * 0.9 ), kPave = max( kMap, smoothstep( 0.20, 0.10, gSat ) * smoothstep( 0.02, 0.05, gl ) * ( 1.0 - max( is120, is160 ) ) * smoothstep( 0.05, 0.0, gGr ) * ( 1.0 - smoothstep( 0.25, 0.5, gL.r ) ) ) * ( 1.0 - gSteep );
      float kLit = smoothstep( 0.45, 0.8, gL.r ) * ( 1.0 - kPave ), kSand = max( is160, smoothstep( 0.24, 0.36, gl ) * smoothstep( 0.12, 0.3, gWarm ) * uDry ) * ( 1.0 - kLit );
      float kSoil = smoothstep( 0.30, 0.62, gWarm ) * smoothstep( 0.06, 0.0, gGr ) * ( 1.0 - kSand ) * ( 1.0 - kLit ), kGrass = 1.0;
      float gLeft = 1.0; kPave *= gLeft; gLeft -= kPave; kRock *= gLeft; gLeft -= kRock; kLit *= gLeft; gLeft -= kLit; kSand *= gLeft; gLeft -= kSand; kSoil *= gLeft; gLeft -= kSoil; kGrass = gLeft; gPave = kPave;
      vec2 gdx = dFdx( gq ), gdy = dFdy( gq ); vec4 gG = vec4( 0.0 );
      if ( kGrass > 0.04 ) gG += kGrass * gGrain_( 0.0, gq, gdx, gdy ); if ( kSoil > 0.04 ) gG += kSoil * gGrain_( 1.0, gq, gdx, gdy ); if ( kSand > 0.04 ) gG += kSand * gGrain_( 2.0, gq, gdx, gdy );
      if ( kRock > 0.04 ) { vec3 gb = abs( vWn ); vec2 gr = gb.x > gb.z ? vec2( gq.y, vWp.y ) : vec2( gq.x, vWp.y ); if ( vWn.y > 0.78 ) gr = gq; gG += kRock * gGrain_( 3.0, gr, dFdx( gr ), dFdy( gr ) ); }
      if ( kPave > 0.04 ) gG += kPave * gGrain_( 4.0, gq, gdx, gdy ); if ( kLit > 0.04 ) gG += kLit * gGrain_( 5.0, gq, gdx, gdy );
      gG /= max( gG.r + gG.g > 0.0 ? step( 0.04, kGrass ) * kGrass + step( 0.04, kSoil ) * kSoil + step( 0.04, kSand ) * kSand + step( 0.04, kRock ) * kRock + step( 0.04, kPave ) * kPave + step( 0.04, kLit ) * kLit : 1.0, 0.04 );
      // the middle of each picture is near 0.45: the ground keeps the photograph's own brightness, and gains the light and shade inside it
      float gGain = gG.r / 0.45, gHue = ( gG.g - 0.5 ) * ( 1.0 - 0.7 * kPave );
      float gClose = 1.0 - smoothstep( 12.0, 130.0, gDist );
      vec3 gKeep = mix( gPhoto, gSoft, gClose * ( 1.0 - 0.45 * kPave - 0.40 * min( kMap, kPave ) ) );
      // Seen from a few metres the photograph's fine colours are blots: crowns of trees, single bushes, the camera's own
      // colour noise. So close to, the hue is that of the few metres round about, and the light and dark are
      // half the spot's.
      float gHl = max( dot( gHues, gW ), 0.004 ); gKeep = mix( gKeep, gHues * mix( 1.0, dot( gKeep, gW ) / gHl, 0.55 ), 0.85 * gClose * ( 1.0 - kMap ) );
      // Ground has no violet in it, dead grass and earth least of all: that is the photograph's haze and its colour balance.
      { float gm = 0.5 * ( gKeep.r + gKeep.b ), gx = max( gm - gKeep.g, 0.0 ) * ( 1.0 - 0.8 * kPave ); gKeep += vec3( 0.0, 0.8, -1.6 ) * gx; }
      // Under woods the photograph shows the crowns and not the floor. The floor is a guess: dead leaves, or low green
      // where the crowns are green, a little lighter and darker with the picture above it.
      gKeep = mix( gKeep, mix( vec3( 0.115, 0.082, 0.050 ), vec3( 0.062, 0.078, 0.034 ), smoothstep( 0.0, 0.14, gGr ) ) * ( 0.65 + 0.35 * clamp( gl / 0.09, 0.4, 2.2 ) ), 0.8 * kLit );
      vec3 gNow = gKeep * mix( 1.0, gGain, mix( 1.0, 0.45, kPave ) ) * vec3( 1.0 + 0.9 * gHue, 1.0, 1.0 - 0.9 * gHue );
      diffuseColor.rgb = mix( diffuseColor.rgb, gNow, gFine ); gLean = ( gG.ba * 2.0 - 1.0 ) * gFine;
    }`;
export const DETAIL_NORMAL = /* glsl */`
    if ( gFine > 0.004 ) normal = normalize( normal + ( viewMatrix * vec4( gLean.x, 0.0, gLean.y, 0.0 ) ).xyz * vec3( 0.75 ) );`;
