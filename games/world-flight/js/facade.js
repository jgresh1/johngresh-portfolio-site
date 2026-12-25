// facade.js — how the buildings are drawn. shapes.js decides what each building is, solid.js and kit.js turn that
// into corners and small parts with a few numbers each; this turns those numbers into walls, windows and roofs.
//
//   the body     walls and roofs (bodyMaterial), with its own versions for the sun's shadow maps (shadowMaterial) and
//                for the roof heights an aircraft can hit (heightMaterial)
//   the kit      parapets, chimneys, balconies and the like, drawn near the camera (kitMaterial)
//
// A window near the camera is a hole in the wall: the line of sight is followed into it to the side of the opening,
// the frame or the glass, and through the glass into a room with a floor, a ceiling, curtains and lamps. From
// further off it is a dark pane that reflects the sky, and beyond the distance where a window is smaller than a dot
// the wall takes the average of wall and glass, so nothing glitters.
import { FOOT } from './solid.js';
import * as THREE from 'three';
import { patch } from './atmo.js';
import { LAYERS, SPAN } from './skins.js';

/* ------------------------------------------------------------------ what all buildings share */
export const SHARED = {
  uGrow: { value: new THREE.Vector4(0.004, 14000, 1, 0) },      // how big a building must look to be drawn (metres of it per metre away), how far out they are drawn, how small a part of the kit may look, how far out that is drawn
  uEye: { value: new THREE.Vector3() },                         // where the camera is, for the shadow maps too
  tSkin: { value: null },
};
{ const t = new THREE.DataArrayTexture(new Uint8Array(4 * LAYERS).fill(128), 1, 1, LAYERS); t.needsUpdate = true; SHARED.tSkin.value = t; }
let skinsAsked = false;
// the wall and roof materials, made in a worker the first time a city is shown
export function loadSkins(size, aniso = 8) {
  if (skinsAsked) return; skinsAsked = true;
  const w = new Worker(new URL('./skins.worker.js?v=wf40', import.meta.url), { type: 'module' });
  w.onmessage = (e) => { const t = new THREE.DataArrayTexture(e.data.data, e.data.size, e.data.size, LAYERS); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = aniso; t.colorSpace = THREE.NoColorSpace; t.onUpdate = () => { t.image.data = null; }; t.needsUpdate = true; const old = SHARED.tSkin.value; SHARED.tSkin.value = t; old.dispose(); w.terminate(); };
  w.onerror = (e) => { console.warn('wall materials', e.message); w.terminate(); };
  w.postMessage({ size });
}

// from the small numbers of a corner to a place: the same in all three versions of the body
const UNPACK_PARS = /* glsl */`
  attribute vec4 aPos, aNor; attribute vec2 aSty;
  uniform highp sampler2D tStyle; uniform vec4 uGrow; uniform vec3 uEye; uniform float uAge;
  vec4 bLine( float l, int k ) { int i = int( l + 0.5 ); return texelFetch( tStyle, ivec2( ( i & 63 ) * 8 + k, i >> 6 ), 0 ); }
  float bGrow( float size, vec3 foot ) {
    // it comes up out of the ground while it is too small to be noticed, so none appears from one frame to the next
    float d = distance( uEye, foot );
    return smoothstep( 1.0, 1.45, size / ( d * uGrow.x ) ) * uAge * ( 1.0 - smoothstep( 0.86, 1.0, d / ( uGrow.y * max( 1.0, size / 45.0 ) ) ) );
  }`;
const UNPACK = /* glsl */`
  vec4 b5 = floor( bLine( aSty.x, 5 ) * 255.0 + 0.5 );
  float bFoot = dot( b5.xyz, vec3( 1.0, 256.0, 65536.0 ) ) * 0.02 - 1000.0, bUp = ( aPos.y + 32768.0 ) * 0.02 - ${FOOT}.0;
  vec3 transformed = vec3( aPos.x * 0.04, bFoot, aPos.z * 0.04 );
  float bG = bGrow( exp2( b5.w / 16.0 ), ( modelMatrix * vec4( transformed, 1.0 ) ).xyz );
  transformed.y += bUp > 0.0 ? bUp * bG - 3.0 * ( 1.0 - bG ) : bUp;`;

/* ------------------------------------------------------------------ the body */
const BODY_PARS = /* glsl */`
  flat varying vec4 vA, vB, vC, vD, vN; varying vec4 vP;`;
const BODY_VERT = /* glsl */`
  vA = bLine( aSty.x, 0 ); vB = bLine( aSty.x, 1 );
  vec4 b2 = bLine( aSty.x, 2 ) * 255.0, b3 = floor( bLine( aSty.x, 3 ) * 255.0 + 0.5 );
  vC = vec4( b2.x, b2.y * 0.1, b2.z, b2.w / 255.0 );
  vD = vec4( ( b3.x + b3.y * 256.0 ) * 0.02, ( b3.z + b3.w * 256.0 ) / 65535.0, bLine( aSty.x, 7 ).w * 255.0, aSty.x );
  vN = vec4( aNor.x / 127.0, aNor.z / 127.0, aNor.w, aSty.y / 256.0 );
  vP = vec4( aPos.x * 0.04, aPos.z * 0.04, bUp, ( aPos.w + 32768.0 ) / 64.0 );`;

const FRAG_PARS = /* glsl */`
  flat varying vec4 vA, vB, vC, vD, vN; varying vec4 vP;
  uniform highp sampler2D tStyle; uniform mediump sampler2DArray tSkin;
  uniform sampler2D tGroundA, tGroundB; uniform vec4 uGroundA, uGroundB;
  const float SPAN[ 16 ] = float[ 16 ]( ${SPAN.map((v) => v.toFixed(2)).join(', ')} );
  const int WALLSKIN[ 9 ] = int[ 9 ]( 0, 1, 2, 0, 4, 5, 3, 6, 7 );
  const int ROOFSKIN[ 13 ] = int[ 13 ]( 8, 9, 10, 11, 12, 13, 14, 15, 10, 8, 11, 15, 2 );
  vec4 bLine( int k ) { int i = int( vD.w + 0.5 ); return texelFetch( tStyle, ivec2( ( i & 63 ) * 8 + k, i >> 6 ), 0 ); }
  float bBox( float x, float a, float b, float w ) { return smoothstep( a - w, a + w, x ) - smoothstep( b - w, b + w, x ); }
  // the aerial photo under a point (sharp copy near the view, wide copy beyond)
  vec3 bPhoto( vec2 xz ) {
    vec2 ua = vec2( xz.x - uGroundA.x, uGroundA.y - xz.y ) * uGroundA.z + 0.5, ub = vec2( xz.x - uGroundB.x, uGroundB.y - xz.y ) * uGroundB.z + 0.5, ea = abs( ua - 0.5 ), eb = abs( ub - 0.5 );
    float ia = uGroundA.w * ( 1.0 - smoothstep( 0.44, 0.49, max( ea.x, ea.y ) ) ), ib = uGroundB.w * ( 1.0 - smoothstep( 0.44, 0.49, max( eb.x, eb.y ) ) );
    vec3 c = mix( vec3( 0.33, 0.34, 0.34 ), texture2D( tGroundB, ub ).rgb, ib );
    return mix( c, texture2D( tGroundA, ua ).rgb, ia );
  }
  // what a pane of glass shows of the world opposite: the sky, the houses across the street, the ground
  vec3 bMirror( vec3 r, float y, float across ) {
    vec3 far = uHorizon * mix( 0.42, 0.20, clamp( across / 60.0, 0.0, 1.0 ) ) + uSunCol * 0.03;
    float e = r.y / max( length( r.xz ), 0.05 ), top = ( across * 0.9 - y ) / 20.0;
    vec3 c = apSky( normalize( vec3( r.x, max( r.y, 0.015 ), r.z ) ) );
    c += uSunCol * min( pow( max( dot( r, uSunDir ), 0.0 ), 420.0 ), 1.0 ) * 1.6 * ( 1.0 - uGrey ) * step( 0.0, uSunDir.y );
    c = mix( c, far, ( 1.0 - smoothstep( top - 0.12, top + 0.12, e ) ) * smoothstep( 2.0, 6.0, across ) );
    return mix( c, uHorizon * mix( 0.62, 0.20, smoothstep( - 0.02, - 0.45, r.y ) ), smoothstep( 0.02, - 0.05, r.y ) );
  }
  const vec3 LAMPW = vec3( 1.0, 0.66, 0.36 ), LAMPC = vec3( 0.78, 0.88, 1.0 );
  #ifdef B_FULL
  // the town under a place, for a reflection: mostly its middle tone, a little of what the photograph has there (all of
  // it would be blotches: what a wall of glass has in it is roofs and fronts seen from the side, not a map)
  vec3 bTown( vec2 xz, float dot_ ) {
    vec2 ub = vec2( xz.x - uGroundB.x, uGroundB.y - xz.y ) * uGroundB.z + 0.5, eb = abs( ub - 0.5 );
    float ib = uGroundB.w * ( 1.0 - smoothstep( 0.44, 0.49, max( eb.x, eb.y ) ) ) * ( 1.0 - 0.8 * smoothstep( 25.0, 90.0, dot_ ) ); if ( ib < 0.002 ) return vec3( 0.115, 0.12, 0.115 );
    const float k = 45.0; vec2 q = vec2( k * uGroundB.z, 0.0 ); vec3 c = ( textureLod( tGroundB, ub + q, 0.0 ).rgb + textureLod( tGroundB, ub - q, 0.0 ).rgb + textureLod( tGroundB, ub + q.yx, 0.0 ).rgb + textureLod( tGroundB, ub - q.yx, 0.0 ).rgb ) * 0.25;
    return mix( vec3( 0.115, 0.12, 0.115 ), c, ib * 0.75 );
  }
  // What a whole wall of glass has in it. Above the horizon the sky, by its direction. Below it the fronts across the
  // street, each block as tall as its lot has it and lit as a wall that faces this one is; and over their roofs the town
  // and the water themselves, from the photograph, paler the further off. (u, y: the place on the wall in metres; px: a dot of the picture there)
  vec3 bWorld( vec3 r, vec3 n, vec3 t, float u, float y, float across, vec3 sun, float px, float seed ) {
    vec3 open = mix( uZenith, uHorizon, 0.45 ), sky = apSky( normalize( vec3( r.x, max( r.y, 0.004 ), r.z ) ) );
    float dn = max( - r.y, 1e-4 ), d = min( max( y - across * 0.45, 3.0 ) / dn, 14000.0 ), dot_ = px * ( 1.0 + d / max( distance( vWp, cameraPosition ), 1.0 ) ) / max( dn, 0.03 );
    vec3 town = bTown( vWp.xz + r.xz * d, dot_ ) * ( sun * max( uSunDir.y, 0.0 ) * 0.8 + open * 0.8 );
    town = mix( town, uHorizon * 0.95, 1.0 - exp( - d * ( uHaze * 1.2 + 4e-5 ) ) );
    // (no pane is flat: each shows a good piece of what lies round about the one direction, so the sky goes over into the town by degrees)
    vec3 c = mix( sky, town, smoothstep( 0.02, - 0.15, r.y ) ); float on = 0.0;
    if ( across > 3.0 ) {
      float way = ( 22.0 + 14.0 * seed ) / max( dot( r, n ), 0.05 ), v = ( u + dot( r, t ) * way ) / 27.0 + seed * 13.0, id = floor( v ), h1 = apHash( vec2( id, seed * 71.0 ) ), h2 = fract( h1 * 17.3 ), up = y + r.y * way;
      float H = across * ( 0.30 + 1.15 * h1 ) * ( h2 > 0.86 ? 1.9 : 1.0 ), soft = 0.4 + px * 1.5, k = clamp( up / H, 0.0, 1.0 ), rw = fract( up / 3.7 ), cl = fract( v * 9.0 );
      vec3 tone = h2 < 0.34 ? vec3( 0.30, 0.265, 0.215 ) : h2 < 0.58 ? vec3( 0.24, 0.24, 0.235 ) : h2 < 0.76 ? vec3( 0.19, 0.135, 0.11 ) : vec3( 0.12, 0.14, 0.16 );
      float w = mix( step( 0.30, rw ) * step( rw, 0.82 ) * step( 0.25, cl ) * step( cl, 0.80 ), 0.29, smoothstep( 0.35, 1.1, px ) );
      vec3 front = tone * ( 1.0 - 0.7 * w ) * ( sun * max( - dot( n, uSunDir ), 0.0 ) * smoothstep( 0.1, 0.6, k ) + open * ( 0.25 + 0.6 * k ) ) + LAMPW * uNight * 0.09 * w;
      front = mix( front, vec3( 0.09 ) * ( sun * 0.25 + open * 0.4 ), smoothstep( 0.6, - 0.6, up ) );
      on = smoothstep( H + soft, H - soft, up ); c = mix( c, front, on );
    }
    // the sun in it: a wider glow where the panes are not quite true, held down so that a front that looks towards the
    // sun is a bright one and not a white sheet, and in that a small fierce disc
    float s = max( dot( r, uSunDir ), 0.0 ), day = step( 0.0, uSunDir.y ) * ( 1.0 - on ); c += sun * 0.05 * pow( s, 50.0 ) * day;
    float l = max( c.r, max( c.g, c.b ) ), lid = 1.2 * max( uHorizon.r, max( uHorizon.g, uHorizon.b ) ); if ( l > lid ) c *= ( lid + ( l - lid ) * 0.32 ) / l;
    c += sun * 5.0 * pow( s, 900.0 ) * day;
    return c;
  }
  #endif`;

// The body's own look. bAlb, bRgh, bNw (the way the surface leans, in the world) and bEm (light it sends) come out.
const FRAG_COLOR = /* glsl */`
  int bCode = int( vN.z + 0.5 ), bSurf = bCode & 7, bRole = bCode >> 3;
  vec3 bN = normalize( vWn ), bT, bU3;
  float bY = vP.z, bH = max( vD.x, 1.9 ), bSeed = vD.y, bFl = max( vC.y, 1.5 ), bAcross = vD.z;
  int bMat = int( vC.z + 0.5 ) & 15, bWin = int( vC.x + 0.5 ) & 15, bGnd = int( vC.x + 0.5 ) >> 4, bPane = int( vC.z + 0.5 ) >> 4, bCov = int( vB.w * 255.0 + 0.5 ) & 15;
  float bPhS = float( int( vB.w * 255.0 + 0.5 ) >> 4 ) / 15.0;
  bool bRoof = bSurf == 1 || bSurf == 2 || bSurf == 7;
  vec2 bM; int bLay;
  if ( bSurf == 1 || bSurf == 5 ) { float a = vN.w * 0.0122718; vec2 t = vec2( cos( a ), sin( a ) ); bM = vec2( dot( vP.xy, t ), dot( vP.xy, vec2( - t.y, t.x ) ) ); bT = vec3( t.x, 0.0, t.y ); bU3 = vec3( - t.y, 0.0, t.x ); }
  else if ( bSurf == 2 || bSurf == 7 ) { float l = max( length( vN.xy ), 1e-3 ); vec2 n = vN.xy / l, t = vec2( - n.y, n.x ); float c = sqrt( max( 1.0 - l * l, 0.01 ) ); bM = vec2( dot( vP.xy, t ), - dot( vP.xy, n ) / c ); bT = vec3( t.x, 0.0, t.y ); bU3 = normalize( vec3( - n.x * c, l, - n.y * c ) ); }
  else if ( bSurf == 6 ) { bM = vec2( atan( bN.z, bN.x ) * 4.0, bY ); bT = normalize( vec3( - bN.z, 1e-4, bN.x ) ); bU3 = vec3( 0.0, 1.0, 0.0 ); }
  else { vec2 t = vec2( - vN.y, vN.x ); bM = vec2( dot( vP.xy, t ), bY ); bT = vec3( t.x, 0.0, t.y ); bU3 = vec3( 0.0, 1.0, 0.0 ); }
  bLay = bRoof ? ROOFSKIN[ min( bCov, 12 ) ] : WALLSKIN[ min( bMat, 8 ) ];
  vec2 bDx = dFdx( bM ), bDy = dFdy( bM ); if ( bSurf == 6 ) { bDx.x = min( abs( bDx.x ), 0.5 ); bDy.x = min( abs( bDy.x ), 0.5 ); }
  vec2 bFw = abs( bDx ) + abs( bDy ); float bPx = max( bFw.x, bFw.y ), bSp = SPAN[ bLay ];
  // each building starts its bricks and stains somewhere else
  vec2 bOff = vec2( fract( bSeed * 57.31 ), fract( bSeed * 91.7 ) ) * bSp * ( bLay == 1 || bLay == 2 || bLay == 5 || bLay == 6 ? vec2( 1.0, 0.0 ) : vec2( 1.0 ) );
  vec4 bSk = textureGrad( tSkin, vec3( ( bM + bOff ) / bSp, float( bLay ) ), bDx / bSp, bDy / bSp );
  vec3 bAlb = bRoof ? vB.rgb * vB.rgb : vA.rgb * vA.rgb, bEm = vec3( 0.0 ), bNw = bN; float bRgh = bSk.a, bBump = 1.0 - smoothstep( 0.02, 0.09, bPx );
  vec3 bV = normalize( vWp - cameraPosition );
  float bPatch = apNoise( vP.xy * 0.11 + bM.yy * 0.07 ), bAge = 0.5;
  if ( bRoof || bSurf == 5 ) {
    bAlb *= bSk.b * 2.0;
    #ifdef B_FULL
    // no two tiles quite alike, whatever the picture of them repeats
    if ( bPx < 0.12 && bLay >= 8 && bLay <= 10 ) bAlb *= 0.90 + 0.20 * apHash( floor( bM / vec2( bLay == 9 ? 0.2 : 0.3, bLay == 9 ? 0.3 : 0.2 ) ) + bSeed * 31.0 );
    bAge = bLine( 4 ).w;
    // rain runs down a slope and stands on a flat roof; moss on the old ones
    float st = apNoise( vec2( bM.x * 1.7, bM.y * ( bSurf == 2 ? 0.22 : 1.1 ) ) + bSeed * 40.0 );
    bAlb *= 1.0 - 0.30 * bAge * smoothstep( 0.42, 0.85, st * 0.6 + bPatch * 0.4 ) - 0.10 * ( bPatch - 0.5 );
    if ( bCov == 1 || bCov == 2 || bCov == 8 ) bAlb = mix( bAlb, vec3( 0.07, 0.085, 0.045 ), 0.35 * smoothstep( 0.55, 0.9, bAge * 0.6 + st * 0.5 ) * smoothstep( 0.4, 0.7, bPatch ) );
    #else
    bAlb *= 0.92 + 0.16 * bPatch;
    #endif
    if ( bSurf == 7 ) { float row = fract( bM.y / 0.85 ), s = smoothstep( 0.0, 0.1, row ) * ( 1.0 - smoothstep( 0.45, 0.6, row ) ), l = smoothstep( 0.2, 0.6, bFw.y / 0.85 ), gang = step( 0.05, abs( fract( bM.x / 14.0 ) - 0.5 ) ); bAlb = mix( vec3( 0.36 ), bAlb, mix( s, 0.5, l ) * mix( gang, 0.9, smoothstep( 0.2, 1.0, bFw.x ) ) ) * ( 0.8 + 0.4 * apHash( floor( vec2( bM.x / 0.5, bM.y / 0.85 ) ) * step( bFw.x, 0.3 ) ) ); }
    if ( bPhS > 0.01 && bSurf != 5 ) {
      vec3 ph = bPhoto( vWp.xz ); float veg = smoothstep( 0.0, 0.05, ph.g - max( ph.r, ph.b ) ) * ( 1.0 - smoothstep( 0.40, 0.65, dot( ph, vec3( 0.333 ) ) ) );
      bAlb = mix( bAlb, ph * mix( 1.0, bSk.b * 2.0, 0.7 ), bPhS * ( 1.0 - 0.9 * veg ) );
    }
    // a roof lower than the houses round it stands in their shade
    bAlb *= 1.0 - 0.28 * clamp( ( bAcross - bH ) / 30.0, 0.0, 1.0 );
    if ( bSurf == 5 ) bAlb *= 0.45;
  } else {
    vec3 bWall = bAlb * bSk.b * 2.0; float bSkB = bSk.b;
    vec3 bGlass = bAlb; float bGl = dot( bGlass, vec3( 0.3, 0.55, 0.15 ) );                       // (for a wall of glass its colour is the glass's own; what holds the panes has the colour of the trim)
    #ifndef B_FULL
    if ( bMat == 3 ) bWall = vec3( 0.13, 0.135, 0.14 );
    #endif
    #ifdef B_FULL
    if ( bPx < 0.10 && bMat == 1 ) { float r = floor( bM.y / 0.075 ); bWall *= 0.90 + 0.20 * apHash( vec2( floor( bM.x / 0.225 + 0.5 * mod( r, 2.0 ) ), r ) + bSeed * 17.0 ); }
    vec4 b4 = bLine( 4 ), b6 = bLine( 6 ), b7 = bLine( 7 ); vec3 bTrim = b4.rgb * b4.rgb, bAcc = b6.rgb * b6.rgb; int bFlag = int( b6.a * 255.0 + 0.5 ); bAge = b4.w;
    if ( bMat == 3 ) bWall = bTrim * ( 0.8 + 0.4 * bSk.b );
    #define STRIPS bAcc
    // weather: dirt splashed up from the ground, streaks run down from the top, paler where the rain washes
    float bStr = apNoise( vec2( bM.x * 2.6 + bSeed * 70.0, bY * 0.16 ) ), bCloud = apNoise( bM * vec2( 0.31, 0.23 ) + bSeed * 90.0 );
    float bFromTop = max( bH - bY, 0.0 );
    // (glass and sheet metal are washed by the rain, not stained by it)
    bWall *= 1.0 - bAge * ( bMat == 3 || bMat == 4 ? 0.3 : 1.0 ) * ( 0.26 * smoothstep( 0.45, 0.95, bStr ) * exp( - bFromTop * 0.45 ) + 0.16 * smoothstep( 0.35, 0.8, bCloud ) );
    bWall *= mix( 1.0, 0.70 + 0.3 * smoothstep( 0.0, 0.7 + 0.5 * bStr, bY ), 0.4 + 0.6 * bAge );
    #else
    vec4 b7 = bLine( 7 ); vec3 bTrim = min( bAlb * 1.15 + 0.03, vec3( 0.7 ) ), bAcc = vec3( 0.09, 0.10, 0.12 ); int bFlag = 0;
    #define STRIPS vec3( 0.10, 0.105, 0.11 )
    bWall *= 0.80 + 0.2 * smoothstep( 0.0, 0.9, bY );
    #endif
    // the floor of a narrow street gets less of the sky
    float bAo = 1.0 - 0.42 * ( bAcross / ( bAcross + 14.0 ) ) * pow( 1.0 - clamp( bY / max( bAcross, 1.0 ), 0.0, 1.0 ), 1.4 );
    bAlb = bWall;
    #ifdef B_FULL
    // what stands on top of a tall building behind a screen: louvres between posts
    if ( bSurf == 3 && bH > 34.0 && bY > bH - 0.5 ) { float lv = fract( bY / 0.32 ), ps = min( fract( bM.x / 3.0 ), 1.0 - fract( bM.x / 3.0 ) ) * 3.0; bAlb = mix( vec3( dot( bAlb, vec3( 0.333 ) ) ), bAlb, 0.6 ) * mix( mix( 0.55, 1.08, smoothstep( 0.15, 0.85, lv ) ), 0.84, smoothstep( 0.1, 0.3, bFw.y ) ); bAlb *= mix( 1.0, 0.7, ( 1.0 - smoothstep( 0.05, 0.05 + bFw.x, ps ) ) * ( 1.0 - smoothstep( 0.3, 1.0, bFw.x ) ) ); }
    #endif
    if ( bSurf == 0 && ( bWin > 0 || bGnd > 0 ) && bY > 0.0 ) {
      /* ---- which bay, which floor, and where in it (metres) */
      float bay = max( vN.w, 0.4 ), gh = bFl * ( bGnd == 1 ? 1.3 : bGnd == 2 ? 1.45 : 1.0 ); bool low = bY < gh; bool street = bRole == 1 || bRole >= 6 || bRole == 0;
      vec2 S = vec2( bay, low ? gh : bFl ), q = vec2( vP.w, low ? bY / gh : ( bY - gh ) / bFl + 1.0 ), cell = floor( q ), p = ( q - cell ) * S, w = bFw * 0.75;
      float h = apHash( cell + bSeed * 91.7 ), h2 = fract( h * 7.31 ), h3 = fract( h * 23.7 );
      vec4 R = vec4( 0.0 ); float has = 1.0, some = 1.0, dep = 0.12, bar = 0.055; int what = 1;       // R: the opening (left, foot, right, head); what: 1 glass, 2 a door, 3 a roller door, 4 an open deck
      float ww = b7.x * bay, y0 = b7.z * bFl, y1 = min( ( b7.z + b7.y ) * bFl, S.y - 0.16 );
      if ( bWin == 2 ) { R = vec4( 0.0, y0, bay, y1 ); dep = 0.10; }
      else if ( bWin == 3 ) {
        // a wall of glass: most are flush, some have thin fins between the panes, a few a band of metal at each floor
        float st = fract( bSeed * 13.7 ), fin = st < 0.34 || st > 0.70 ? 0.0 : 0.03 + 0.06 * fract( bSeed * 57.0 ), bd = st < 0.70 || st > 0.86 ? 0.0 : bFl * ( 0.08 + 0.12 * fract( bSeed * 57.0 ) );
        R = vec4( fin, bd, bay - fin, bFl ); dep = 0.04 + fin * 1.2 + bd * 0.12; bar = 0.028; }
      else if ( bWin == 4 ) { R = vec4( 0.14, 0.36 * bFl, bay - 0.14, 0.90 * bFl ); dep = 0.35; what = 4; }
      else if ( bWin == 7 ) { R = vec4( 0.06 * bay, 0.74 * bFl, 0.94 * bay, 0.88 * bFl ); dep = 0.08; }
      else if ( bWin == 0 ) { has = some = 0.0; }
      else {
        if ( bWin == 5 ) { ww = min( ww, 1.7 ); some = bRole == 2 ? 0.5 : bRole == 1 || bRole >= 6 ? 0.94 : 0.78; has = step( h2, some ); dep = bMat == 5 || bMat == 8 ? 0.06 : 0.11; }
        else dep = bMat == 2 ? 0.24 : bMat == 1 ? 0.12 : 0.17;
        if ( bRole == 2 && bWin != 6 && bWin != 5 && bWin != 9 ) { some = 0.62; has = step( apHash( vec2( cell.x, 3.0 ) + bSeed * 11.0 ), some ); }
        R = vec4( ( bay - ww ) * 0.5, y0, ( bay + ww ) * 0.5, y1 );
      }
      float shop = 0.0;
      if ( low ) {
        if ( bGnd == 1 ) { if ( street ) { R = vec4( 0.13, 0.40, bay - 0.13, gh * 0.69 ); has = some = 1.0; dep = 0.16; shop = 1.0; what = 1; if ( h3 < 0.16 ) { what = 3; R.y = 0.03; } } else { R.w = min( R.w, 2.4 ); has *= step( 0.35, h3 ); some *= 0.65; } }
        else if ( bGnd == 2 && bRole != 3 ) { R = vec4( 0.07, 0.10, bay - 0.07, gh * 0.82 ); has = some = 1.0; dep = 0.22; shop = 1.0; what = 1; }
        else if ( bGnd == 3 ) { R = vec4( 0.12 * bay, 0.02, 0.88 * bay, min( 4.4, bH * 0.62 ) ); has = step( h, 0.42 ); some = 0.42; dep = 0.14; what = 3; }
        if ( bRole >= 6 && ( bGnd == 4 || bGnd == 6 ) ) {
          if ( cell.x < 0.5 ) { R = vec4( bay * 0.5 - 0.5, 0.14, bay * 0.5 + 0.5, 2.24 ); has = some = 1.0; what = 2; dep = 0.14; }
          else if ( bRole == 7 && cell.x < 2.5 ) { p.x += ( cell.x - 1.0 ) * bay; float g = min( bay * 2.0 - 0.7, 4.9 ) * 0.5; R = vec4( bay - g, 0.02, bay + g, min( 2.2, gh - 0.3 ) ); has = some = 1.0; what = 3; dep = 0.16; }
        }
      }
      // nothing in the last hand's breadth under the roof
      if ( R.y + ( cell.y > 0.5 ? gh + ( cell.y - 1.0 ) * bFl : 0.0 ) + 0.5 > bH ) has = 0.0;
      vec2 sz = R.zw - R.xy; float cov = clamp( sz.x * sz.y / ( S.x * S.y ), 0.0, 1.0 ) * some, lx = smoothstep( 0.25, 0.70, bFw.x / S.x ), ly = smoothstep( 0.25, 0.70, bFw.y / S.y ), lod = max( lx, ly );        // (the bays are lost to the eye before the floors are: each fades by itself)
      float arch = 0.0, sheet = bWin == 3 && shop < 0.5 ? 1.0 : 0.0, sill_ = 0.27 * mix( 1.0, 0.35, step( 0.55, fract( bSeed * 71.3 ) ) );       // (sheet: a wall of glass; sill_: how much of each floor of it is a panel you cannot see through)
      // stone piers from the ground to the top, and dark panels between the windows of one floor and the next
      if ( bWin == 9 && !low ) bAlb = mix( bAlb, STRIPS, mix( bBox( p.x, R.x, R.z, w.x ), clamp( sz.x / S.x, 0.0, 1.0 ), lx ) * step( bY, bH - 1.2 ) );
      float open = mix( bBox( p.x, R.x, R.z, w.x ), clamp( sz.x / S.x, 0.0, 1.0 ), lx ) * mix( bBox( p.y, R.y, R.w, w.y ), clamp( sz.y / S.y, 0.0, 1.0 ), ly );
      #ifdef B_FULL
      if ( ( bFlag & 16 ) != 0 && what == 1 && shop < 0.5 ) { float r = sz.x * 0.5, u = ( p.x - R.x - r ) / r, v = ( p.y - ( R.w - r ) ) / r; arch = v > 0.0 ? smoothstep( 1.0 - w.y / r, 1.0 + w.y / r, length( vec2( u, v ) ) ) : 0.0; open *= 1.0 - arch; }
      #endif
      open *= mix( has, some, lod ); float vis = open;
      // every so many floors a tall building has one for its machines, with louvres in place of windows
      float mech = 0.0;
      if ( bH > 70.0 && bWin <= 3 && fract( bSeed * 37.0 ) < ( bWin == 3 ? 0.35 : 0.55 ) ) { float every = ( 13.0 + floor( bSeed * 11.0 ) ) * bFl, u = mod( bY - gh, every ); mech = bBox( u, every - 1.25 * bFl, every, max( bFw.y, 0.05 ) ) * step( every * 0.5, bY ) * step( bY, bH - bFl * 2.0 ); vis *= 1.0 - mech; }

      /* ---- the wall round it: surrounds, sills, courses, piers, shutters */
      #ifdef B_FULL
      float keep = ( 1.0 - lod ) * ( 1.0 - mech );
      if ( mech > 0.0 ) bAlb = mix( bAlb, mix( bMat == 3 ? bTrim * 0.6 : vA.rgb * vA.rgb, vec3( 0.10 ), 0.62 ) * mix( mix( 0.6, 1.2, fract( bY / 0.30 ) ), 0.9, smoothstep( 0.1, 0.3, bFw.y ) ), mech );
      if ( ( bFlag & 32 ) != 0 && low ) { float g = fract( bY / 0.46 ), j = bBox( g, 0.0, 0.06, bFw.y / 0.46 ); bAlb = mix( bAlb, bTrim * bSkB * 2.0, 0.5 ) * ( 1.0 - 0.42 * j * keep ); }
      if ( ( bFlag & 4 ) != 0 ) { float e = min( p.x, S.x - p.x ), pr = 1.0 - smoothstep( 0.15 - w.x, 0.15 + w.x, e ); bAlb = mix( bAlb, bAlb * 1.10, pr * keep ); bNw = normalize( bNw + bT * sign( p.x - S.x * 0.5 ) * -0.5 * bBox( e, 0.11, 0.17, w.x ) * keep ); bAlb *= 1.0 - 0.22 * bBox( e, 0.16, 0.24, w.x ) * keep; }
      if ( ( bFlag & 2 ) != 0 && !low ) { float b = 1.0 - smoothstep( 0.16 - w.y, 0.16 + w.y, p.y ); bAlb = mix( bAlb, bTrim * bSkB * 2.0, 0.75 * b * ( 1.0 - ly ) ); bAlb *= 1.0 - 0.30 * smoothstep( S.y - 0.30, S.y - 0.02, p.y ) * keep; }
      if ( ( bFlag & 128 ) != 0 && what == 1 && shop < 0.5 ) { float s = bBox( p.x, R.x - 0.13, R.z + 0.13, w.x ) * bBox( p.y, R.y - 0.05, R.w + 0.16, w.y ) * has * keep * ( 1.0 - open ); bAlb = mix( bAlb, bTrim * bSkB * 2.0, s ); }
      if ( ( bFlag & 1 ) != 0 && what == 1 && shop < 0.5 && bRole != 2 ) {
        float sw = min( sz.x * 0.46, R.x - 0.05 ), a = min( abs( p.x - ( R.x - sw * 0.5 - 0.03 ) ), abs( p.x - ( R.z + sw * 0.5 + 0.03 ) ) ), s = ( 1.0 - smoothstep( sw * 0.5 - w.x, sw * 0.5 + w.x, a ) ) * bBox( p.y, R.y - 0.02, R.w + 0.02, w.y ) * has * keep * step( 0.12, sw );
        float lou = 0.72 + 0.42 * smoothstep( 0.1, 0.9, fract( p.y / 0.055 ) ); bAlb = mix( bAlb, bAcc * mix( 0.93, lou, bBump ), s );
      }
      if ( what == 1 && bWin != 3 && bWin != 9 && shop < 0.5 ) {
        // a sill standing out under the window, its shade, and the dirt the rain brings down from its ends
        float al = bBox( p.x, R.x - 0.07, R.z + 0.07, w.x ) * has * keep;
        bAlb = mix( bAlb, bTrim * 0.95, al * bBox( p.y, R.y - 0.09, R.y, w.y ) ); bAlb *= 1.0 - 0.40 * al * bBox( p.y, R.y - 0.20, R.y - 0.09, w.y + 0.02 );
        float ends = exp( - 18.0 * min( abs( p.x - R.x ), abs( p.x - R.z ) ) ) * step( p.y, R.y - 0.09 ); bAlb *= 1.0 - 0.28 * bAge * ends * has * keep * smoothstep( - 0.9, 0.0, p.y - R.y );
      }
      if ( bGnd == 1 && low && street ) { float sg = bBox( p.y, gh * 0.715, gh * 0.885, w.y ); bAlb = mix( bAlb, bAcc, sg * ( 1.0 - lod * 0.3 ) ); bAlb = mix( bAlb, bTrim * 0.55, bBox( p.y, 0.03, 0.40, w.y ) * 0.8 * keep ); }
      if ( bGnd == 5 ) { float t = bY / bH; bAlb = mix( bAlb, bAcc, bBox( t, 0.70, 0.86, fwidth( bY ) / bH ) * step( 0.3, fract( bSeed * 23.1 ) ) ); }
      #endif

      /* ---- the opening */
      vec3 g0 = bN; vec3 oAlb = vec3( 0.03 ), oEm = vec3( 0.0 ), oN = bN; float oR = 0.9, glass = 1.0, depthIn = 0.0;
      vec2 lampAt = vec2( 0.0 );
      // who is in: homes by the flat (two bays together), offices by the floor
      float home = step( 0.5, vA.a ), flat2 = apHash( vec2( floor( cell.x * 0.5 ), cell.y ) + bSeed * 5.0 ), whole = apHash( vec2( cell.y, 9.0 ) + bSeed * 3.0 );
      float lit = mix( step( 1.0 - vC.w * 1.25, h2 ) * 0.8 + step( whole, 0.10 ) * 0.7, step( 1.0 - min( vC.w * 1.7, 0.9 ), flat2 ) * step( 0.28, h2 ), home ); lit = min( lit, 1.0 ) * ( 0.45 + 0.75 * h3 );
      float litAvg = mix( vC.w * 0.85, vC.w * 0.85, home );
      vec3 lamp = mix( LAMPC, LAMPW, clamp( vA.a + ( fract( h * 13.3 ) - 0.5 ) * 0.5 * ( 1.0 - lod ), 0.0, 1.0 ) ); lamp = mix( lamp, vec3( 0.45, 0.62, 1.0 ), home * step( fract( h * 41.0 ), 0.08 ) );
      if ( shop > 0.5 ) { lit = bGnd == 1 ? step( 0.30, h2 ) * 1.1 : 0.55; litAvg = 0.6; lamp = vec3( 1.0, 0.86, 0.66 ); }
      if ( what == 4 ) { lit = 0.12; litAvg = 0.12; lamp = vec3( 1.0, 0.80, 0.52 ); }
      if ( what == 2 || what == 3 ) { lit = litAvg = 0.0; glass = 0.0; }
      float vz = max( - dot( bV, bN ), 0.04 ), vx = dot( bV, bT ), vy = bV.y; vx = vx < 0.0 ? min( vx, - 1e-4 ) : max( vx, 1e-4 ); vy = vy < 0.0 ? min( vy, - 1e-4 ) : max( vy, 1e-4 );
      #ifdef B_FULL
      float near = ( 1.0 - smoothstep( 0.035, 0.075, bPx ) ) * step( 0.5, open );
      if ( near > 0.0 ) {
        // follow the line of sight into the opening: to a side of it, or to the frame and the glass at the back
        float tx = ( vx > 0.0 ? R.z - p.x : R.x - p.x ) / ( abs( vx ) < 1e-4 ? 1e-4 : vx ), ty = ( vy > 0.0 ? R.w - p.y : R.y - p.y ) / ( abs( vy ) < 1e-4 ? 1e-4 : vy ), tb = dep / vz;
        vec3 sun = vec3( dot( uSunDir, bT ), uSunDir.y, dot( uSunDir, bN ) );
        if ( min( tx, ty ) < tb ) {
          bool side = tx < ty; oN = side ? - bT * sign( vx ) : vec3( 0.0, - sign( vy ), 0.0 ); float in_ = min( tx, ty ) * vz / dep;
          oAlb = mix( bAlb, bTrim, bMat == 1 || bMat == 7 || ( bFlag & 128 ) != 0 ? 0.7 : 0.25 ) * mix( 0.95, 0.62, in_ ); glass = 0.0; oR = 0.85;
        } else {
          vec2 g = p + vec2( vx, vy ) * tb;
          // is the sun on this spot at the back of the opening?
          vec2 so = g + sun.xy * ( dep / max( sun.z, 0.02 ) ); float inSun = sun.z > 0.02 ? smoothstep( R.x - 0.01, R.x + 0.02, so.x ) * smoothstep( R.z + 0.01, R.z - 0.02, so.x ) * smoothstep( R.w + 0.01, R.w - 0.02, so.y ) * smoothstep( R.y - 0.02, R.y + 0.01, so.y ) : 1.0, shade = mix( 0.50, 1.0, inSun );
          vec2 a = g - R.xy, b = R.zw - g; float e = min( min( a.x, b.x ), min( a.y, b.y ) ), aw = max( bFw.x, 0.002 );
          if ( what == 2 ) { vec2 d = a / sz; float pn = bBox( d.x, 0.14, 0.86, 0.012 ) * ( bBox( d.y, 0.08, 0.40, 0.006 ) + bBox( d.y, 0.46, 0.90, 0.006 ) ), ed = bBox( d.x, 0.17, 0.83, 0.012 ) * ( bBox( d.y, 0.095, 0.385, 0.006 ) + bBox( d.y, 0.475, 0.885, 0.006 ) ); oAlb = mix( bAcc, bAcc * 0.72, pn - ed ) * shade; oAlb = mix( oAlb, bTrim * shade, smoothstep( 0.06, 0.05, min( a.x, min( b.x, b.y ) ) ) ); oR = 0.45; float kn = 1.0 - smoothstep( 0.025, 0.032, length( a - vec2( sz.x * 0.88, 0.96 ) ) ); oAlb = mix( oAlb, vec3( 0.45, 0.40, 0.28 ), kn ); if ( h3 > 0.5 && bBox( d.x, 0.2, 0.8, 0.01 ) * bBox( d.y, 0.72, 0.87, 0.006 ) > 0.5 ) { oAlb = vec3( 0.03 ); glass = 0.8; } }
          else if ( what == 3 ) { float sl = fract( a.y / ( bGnd == 6 ? 0.52 : 0.10 ) ), j = bBox( sl, 0.0, bGnd == 6 ? 0.05 : 0.22, bGnd == 6 ? 0.02 : 0.08 ); oAlb = ( bGnd == 6 ? bTrim : mix( vec3( 0.40, 0.41, 0.42 ), bAcc, step( 0.6, h2 ) * 0.7 ) ) * ( 1.0 - 0.34 * j ) * shade; oR = 0.5; oN = normalize( bN + bU3 * ( sl - 0.5 ) * 0.25 ); }
          else if ( what == 4 ) { float d = fract( ( g.x + vx / vz * 6.0 ) / 5.0 ); oAlb = bWall * 0.16 + 0.05 * step( 0.9, d ) * vec3( 1.0 ); glass = 0.0; oEm = lamp * 0.10 * uNight; }
          else {
            // the bars of the window
            float f = smoothstep( bar + aw, bar - aw, e ), m = 0.018 + bar * 0.35; vec2 d = a / sz;
            if ( shop > 0.5 ) { f = max( f, smoothstep( 0.03 + aw, 0.03 - aw, abs( fract( a.x / ( sz.x / max( 1.0, floor( sz.x / 1.7 + 0.5 ) ) ) + 0.5 ) - 0.5 ) * sz.x / max( 1.0, floor( sz.x / 1.7 + 0.5 ) ) ) ); f = max( f, smoothstep( 0.025 + aw, 0.025 - aw, abs( a.y - sz.y * 0.80 ) ) ); }
            else if ( bWin == 3 ) { f = max( smoothstep( bar + aw, bar - aw, min( a.x, b.x ) ), smoothstep( bar + aw, bar - aw, abs( a.y - sill_ * bFl ) ) ); }
            else if ( bPane == 1 ) f = max( f, smoothstep( m + aw, m - aw, abs( a.x - sz.x * 0.5 ) ) );
            else if ( bPane == 2 ) f = max( f, smoothstep( m + aw, m - aw, abs( a.y - sz.y * 0.5 ) ) );
            else if ( bPane == 3 ) f = max( f, smoothstep( 0.014 + aw, 0.014 - aw, min( abs( fract( d.x * 3.0 + 0.5 ) - 0.5 ) * sz.x / 3.0, abs( fract( a.y / 0.42 + 0.5 ) - 0.5 ) * 0.42 ) ) );
            else if ( bPane == 4 ) f = max( f, smoothstep( m + aw, m - aw, abs( a.x - sz.x * ( h3 < 0.5 ? 0.62 : 0.38 ) ) ) );
            if ( bWin == 6 && bPane != 3 ) f = max( f, smoothstep( m + aw, m - aw, abs( fract( a.y / 1.1 ) - 0.5 ) * 1.1 ) );
            if ( bWin == 1 && sz.y > 2.0 && shop < 0.5 ) f = max( f, smoothstep( m + aw, m - aw, abs( a.y - sz.y * 0.74 ) ) );
            vec3 frame = bWin == 3 || bWin == 2 || shop > 0.5 ? ( fract( bSeed * 9.1 ) < 0.6 ? vec3( 0.055, 0.057, 0.06 ) : vec3( 0.36, 0.37, 0.38 ) ) : fract( bSeed * 9.1 ) < 0.72 ? vec3( 0.60, 0.59, 0.56 ) : fract( bSeed * 9.1 ) < 0.86 ? vec3( 0.07, 0.07, 0.075 ) : vec3( 0.16, 0.10, 0.065 );
            // through the glass: a room as wide as the bay and as high as the floor, four or five metres deep
            float deep = shop > 0.5 ? 7.0 : 3.6 + 2.0 * h3, rw = shop > 0.5 || bWin == 3 ? bay * 3.0 : bay, ox = shop > 0.5 || bWin == 3 ? mod( cell.x, 3.0 ) * bay : 0.0; vec3 o3 = vec3( g.x + ox, g.y, 0.0 ), d3 = vec3( vx, vy, vz );
            float cx = ( vx > 0.0 ? rw - o3.x : - o3.x ) / ( abs( vx ) < 1e-4 ? 1e-4 : vx ), ceilY = S.y - 0.32, cy = ( vy > 0.0 ? ceilY - o3.y : 0.05 - o3.y ) / ( abs( vy ) < 1e-4 ? 1e-4 : vy ), cz = deep / vz, t = max( min( min( cx, cy ), cz ), 0.0 ); vec3 at = o3 + d3 * t;
            vec3 paint = mix( vec3( 0.62, 0.58, 0.51 ), mix( vec3( 0.50, 0.53, 0.52 ), vec3( 0.55, 0.45, 0.36 ), fract( h * 5.7 ) ), fract( h * 3.3 ) ), room = paint;
            if ( t == cy ) { room = vy > 0.0 ? vec3( 0.72 ) : mix( vec3( 0.26, 0.19, 0.13 ), vec3( 0.30, 0.30, 0.31 ), step( vA.a, 0.5 ) ); if ( vy > 0.0 && vA.a < 0.5 ) { vec2 lp = abs( fract( at.xz / vec2( 1.5, 1.2 ) ) - 0.5 ); lampAt.x = step( lp.x, 0.30 ) * step( lp.y, 0.07 ); } }
            else { float fu = step( at.y, 0.75 + 0.9 * step( 0.6, apHash( floor( at.xz * 0.9 ) + h * 40.0 ) ) ) * step( 0.35, apHash( floor( at.xz * 0.9 ) + h * 17.0 ) ); room = mix( room, room * vec3( 0.42, 0.34, 0.28 ) + shop * 0.10 * vec3( apHash( floor( at.xy * 3.0 ) ), apHash( floor( at.xy * 3.0 ) + 7.0 ), apHash( floor( at.xy * 3.0 ) + 3.0 ) ), fu ); }
            float fall = exp( - at.z * 0.55 );
            // curtains, or a blind some way down
            float cu = 0.0; vec3 cloth = mix( vec3( 0.56, 0.53, 0.47 ), mix( vec3( 0.34, 0.30, 0.27 ), vec3( 0.40, 0.44, 0.46 ), fract( h * 17.0 ) ), step( 0.7, fract( h * 29.0 ) ) );
            if ( shop < 0.5 ) { vec2 c2 = a + vec2( vx, vy ) / vz * 0.10; if ( home > 0.5 ) { float wd = sz.x * ( 0.12 + 0.30 * h2 * step( 0.35, h3 ) ); cu = max( step( c2.x, wd ), step( sz.x - wd, c2.x ) ) * step( 0.25, h ); cloth *= 0.80 + 0.24 * sin( c2.x * 62.0 + h * 9.0 ); if ( h > 0.86 ) { cu = step( sz.y * ( 0.2 + 0.6 * h3 ), c2.y ); } } else { float dn = sz.y * ( h2 < 0.45 ? 0.0 : h2 * h3 ); cu = step( sz.y - dn, c2.y ); cloth = vec3( 0.52, 0.52, 0.50 ) * ( 0.82 + 0.26 * step( 0.4, fract( c2.y / 0.05 ) ) ); } }
            vec3 seen = mix( room * ( 0.05 + 0.24 * fall ) , cloth * 0.42 * shade, cu ), glow = mix( room * ( 0.30 + 0.5 * exp( - abs( at.z - deep * 0.45 ) * 0.5 ) + 3.0 * lampAt.x ), cloth * 0.55, cu );
            oAlb = mix( seen, frame * shade, f ); glass = 1.0 - f; oR = mix( 0.9, 0.5, f ); oEm = lamp * glow * lit * 1.35 * uNight * ( 1.0 - f );
            if ( sheet > 0.5 ) { oAlb = mix( oAlb, frame * shade, f ); if ( a.y < sill_ * bFl ) { oEm *= 0.0; oAlb = mix( bGlass * 0.55, frame * shade, f ); } else oAlb = mix( oAlb * ( 0.35 + 0.65 * bGlass / max( bGl, 0.02 ) ), frame * shade, f ); }
            if ( ( bFlag & 8 ) != 0 && shop < 0.5 && ( !low || bGnd == 0 ) ) { float ry = p.y - R.y, bars = max( smoothstep( 0.012 + w.x, 0.012 - w.x, abs( fract( p.x / 0.11 ) - 0.5 ) * 0.11 ), max( bBox( ry, 0.92, 0.97, w.y ), bBox( ry, 0.06, 0.09, w.y ) ) ) * step( ry, 0.97 ); oAlb = mix( oAlb, vec3( 0.03 ), bars ); glass *= 1.0 - bars; oEm *= 1.0 - bars; }
          }
        }
      }
      if ( near < 1.0 )
      #else
      float near = 0.0;
      #endif
      {
        // from further off: a pane, some with a blind down, the shade of the opening's top across it
        vec3 fa = mix( vec3( 0.035, 0.038, 0.042 ), vec3( 0.20, 0.195, 0.185 ), mix( step( 0.80, h ), 0.2, lod ) * ( 1.0 - shop ) * ( bWin == 3 ? 0.16 : bWin == 2 ? 0.5 : 1.0 ) ); float fg = 1.0;
        if ( sheet > 0.5 ) { float sp = mix( 1.0 - bBox( p.y, sill_ * bFl, bFl, w.y ), sill_, ly ), mu = ( 1.0 - smoothstep( 0.025, 0.025 + w.x, min( p.x, S.x - p.x ) ) ) * min( 0.05 / max( w.x, 1e-3 ), 1.0 ); fa = mix( fa * 0.5 + bGlass * 0.30, bGlass * 0.55, sp ); fa = mix( fa, bWall, mu ); fg = 1.0 - 0.8 * mu; }
        if ( what == 4 ) { fa = bWall * mix( 0.32, 0.12, clamp( ( p.y - R.y ) / sz.y, 0.0, 1.0 ) ); fg = 0.0; }
        if ( what == 2 ) { fa = bAcc; fg = 0.0; } if ( what == 3 ) { fa = bGnd == 6 ? bTrim * 0.9 : vec3( 0.34 ); fg = 0.0; }
        if ( bWin == 2 && shop < 0.5 ) { float mu = ( 1.0 - smoothstep( 0.04, 0.04 + w.x * 2.0, min( p.x, S.x - p.x ) ) ) * ( 1.0 - lx ); fa = mix( fa, vec3( 0.12 ), mu ); fg *= 1.0 - 0.8 * mu; }
        vec3 fe = lamp * mix( lit, litAvg, lod ) * uNight * mix( 1.0, 0.45 + 0.55 * clamp( ( p.y - R.y ) / max( sz.y, 0.1 ), 0.0, 1.0 ), 1.0 - lod ) * ( sheet > 0.5 ? mix( smoothstep( sill_ - 0.02, sill_ + 0.03, p.y / bFl ), 1.0 - sill_, lod ) : 1.0 ) * 0.42;
        if ( ( bFlag & 8 ) != 0 && shop < 0.5 && !low ) { float ra = step( p.y - R.y, 0.95 ) * ( 1.0 - lod ) + 0.4 * lod; fa *= 1.0 - 0.3 * ra; fg *= 1.0 - 0.35 * ra; }
        if ( near <= 0.0 ) { oAlb = fa; oEm = fe; glass = fg; oN = bN; oR = 0.9; } else { oAlb = mix( fa, oAlb, near ); oEm = mix( fe, oEm, near ); glass = mix( fg, glass, near ); oN = normalize( mix( bN, oN, near ) ); }
      }
      if ( glass > 0.01 ) {
        // no pane is quite flat or quite square to the next
        vec3 gn = normalize( bN + ( bT * ( h - 0.5 ) + bU3 * ( h2 - 0.5 ) ) * ( sheet > 0.5 ? 0.009 : 0.022 ) * ( 1.0 - lod ) + ( bT * ( apNoise( p * 1.3 + h * 50.0 ) - 0.5 ) + bU3 * ( apNoise( p * 1.1 + h * 90.0 ) - 0.5 ) ) * ( sheet > 0.5 ? 0.010 : 0.016 ) * ( 1.0 - lod ) );
        // (coated glass throws back between a seventh and two fifths of the light, the paler the more; a plain window a twelfth)
        float f0 = sheet > 0.5 ? mix( 0.14, 0.42, smoothstep( 0.015, 0.20, bGl ) ) : 0.085, fr = f0 + ( 1.0 - f0 ) * pow( 1.0 - vz, 5.0 ) * 0.85; vec3 mi;
        #ifdef B_FULL
        if ( sheet > 0.5 ) {
          // the panes were put in by hand, floor after floor: whole groups of them lean a little one way or another, and the picture in them breaks up
          float g1 = apHash( floor( cell / vec2( 3.0, 2.0 ) ) + bSeed * 37.0 ), g2 = fract( g1 * 29.3 ), far = 1.0 - smoothstep( 1.2, 4.0, bPx );
          gn = normalize( gn + ( bT * ( g1 - 0.5 ) + bU3 * ( g2 - 0.5 ) ) * 0.007 * far );
          vec3 sun = vec3( 0.0 );
          #if NUM_DIR_LIGHTS > 0
          sun = directionalLights[ 0 ].color * 0.31831;
          #endif
          mi = bWorld( reflect( bV, gn ), bN, bT, bM.x, bY, bAcross, sun, bPx, bSeed );
        } else
        #endif
        mi = bMirror( reflect( bV, gn ), bY, bAcross );
        if ( sheet > 0.5 ) { mi *= mix( vec3( 1.0 ), ( bGlass + 0.01 ) / ( bGl + 0.01 ), 0.28 ); fr *= mix( 1.0, 0.72, mix( 1.0 - bBox( p.y, sill_ * bFl, bFl, w.y ), sill_, ly ) ); }
        oEm += mi * fr * glass * bAo; oAlb *= mix( 1.0, 1.0 - fr, glass );
      }
      #ifdef B_FULL
      if ( near > 0.5 ) vis = open;
      #endif
      bAlb = mix( bAlb, oAlb, vis ); bEm += oEm * vis; bRgh = mix( bRgh, oR, vis ); bNw = normalize( mix( bNw, oN, vis ) ); bBump *= 1.0 - vis;
    }
    bAlb *= bAo;
    // a landmark lit up from its foot at night; and one of polished steel, in which the sky and the town are seen, drawn out up and down
    if ( bWin >= 14 ) {
      #ifdef B_FULL
      if ( bWin == 14 && bAlb.r > 0.05 ) { vec3 r = reflect( bV, normalize( bN + bU3 * ( apNoise( vec2( bM.x * 3.0, bY * 0.4 ) ) - 0.5 ) * 0.10 ) ); float f = 0.55 + 0.35 * pow( 1.0 - max( - dot( bV, bN ), 0.0 ), 4.0 ); bEm += bMirror( r, bY, bAcross ) * f * normalize( bAlb + 0.05 ) * 1.6 * 0.62; bAlb *= 0.34; bRgh = 0.32; }
      #endif
      // (the lamps stand to one side of it more than to the other: with every face as bright it looks cut out of paper)
      float lamp = uNight * vC.w * ( 0.74 + 0.26 * dot( bN, vec3( 0.52, -0.4, 0.75 ) ) );
      #ifdef B_FULL
      bEm += bAcc * vec3( 1.0, 0.78, 0.52 ) * lamp;
      #else
      bEm += bAlb * vec3( 1.0, 0.78, 0.52 ) * lamp;
      #endif
    }
    // street lamps on the lower floors
    if ( uNight > 0.01 ) bEm += bAlb * vec3( 1.0, 0.66, 0.36 ) * uNight * 0.10 * smoothstep( 3.0, 9.0, bAcross ) * exp( - bY * 0.16 ) * ( 0.6 + 0.8 * apNoise( vec2( bM.x * 0.045, bSeed * 9.0 ) ) );
  }
  diffuseColor.rgb = bAlb;`;

const FRAG_NORMAL = /* glsl */`
  #ifdef B_FULL
  { vec2 b = ( bSk.rg * 2.0 - 1.0 ) * bBump * ( bMat == 3 && !bRoof ? 0.15 : 1.0 ); bNw = normalize( bNw + bT * b.x + bU3 * b.y ); }
  #endif
  normal = normalize( ( viewMatrix * vec4( bNw, 0.0 ) ).xyz );`;

const DEF = (full) => (full ? '#define B_FULL\n' : '');
function reshape(m) {
  const was = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    was(sh, r);
    sh.vertexShader = sh.vertexShader.replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normalize( aNor.xyz );').replace('#include <begin_vertex>', UNPACK);
  };
  return m;
}
const nearest = (data, w, h) => { const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat, THREE.UnsignedByteType); t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.unpackAlignment = 1; t.needsUpdate = true; return t; };
export const styleTexture = nearest;

// Each square has materials of its own, because each has its own style table. They all run the same programs.
export function bodyMaterial(tStyle, uAge, full) {
  const m = patch(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, metalness: 0 }), 'osm-body' + (full ? '' : '-lite'), {
    vertPars: UNPACK_PARS + BODY_PARS, vert: BODY_VERT, fragPars: DEF(full) + FRAG_PARS, color: FRAG_COLOR, rough: 'roughnessFactor = bRgh;', normal: FRAG_NORMAL, emissive: 'totalEmissiveRadiance += bEm;',
  }, { tStyle: { value: tStyle }, uAge, ...SHARED });
  return reshape(m);
}
export function shadowMaterial(tStyle, uAge) {
  const m = new THREE.MeshDepthMaterial();
  m.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, { tStyle: { value: tStyle }, uAge }, SHARED); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + UNPACK_PARS).replace('#include <begin_vertex>', UNPACK); };
  m.customProgramCacheKey = () => 'osm-body-shadow';
  return m;
}
// the same shape, coloured by how high it is (fly/roofs.js reads it back to know what an aircraft can hit)
export function heightMaterial(tStyle, uAge, LO, RANGE) {
  return new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { tStyle: { value: tStyle }, uAge, ...SHARED },
    vertexShader: UNPACK_PARS + 'varying float vY; void main() {' + UNPACK + 'vec4 w = modelMatrix * vec4( transformed, 1.0 ); vY = w.y; gl_Position = bLine( aSty.x, 2 ).x > 0.93 ? vec4( 2.0, 2.0, 2.0, 1.0 ) : projectionMatrix * viewMatrix * w; }',   // (15 of 15 for a ground floor: a bridge, to be flown under)
    fragmentShader: `varying float vY; void main() { float h = clamp( ( vY - ( ${LO.toFixed(1)} ) ) / ${RANGE.toFixed(1)}, 0.0, 1.0 ) * 65535.0; float hi = floor( h / 256.0 ); gl_FragColor = vec4( hi / 255.0, ( h - hi * 256.0 ) / 255.0, 1.0, 1.0 ); }` });
}

/* ------------------------------------------------------------------ the kit */
const KIT_PARS = /* glsl */`
  attribute vec4 iA, iB, iC, iD; uniform highp sampler2D tStyle; uniform vec4 uGrow; uniform vec3 uEye; uniform float uAge;
  vec4 bLine( float l, int k ) { int i = int( l + 0.5 ); return texelFetch( tStyle, ivec2( ( i & 63 ) * 8 + k, i >> 6 ), 0 ); }`;
const KIT_UNPACK = /* glsl */`
  vec4 b5 = floor( bLine( iB.w, 5 ) * 255.0 + 0.5 ); int kKind = int( iC.w * 255.0 + 0.5 );
  vec3 kAt = vec3( iA.x * 0.04, dot( b5.xyz, vec3( 1.0, 256.0, 65536.0 ) ) * 0.02 - 1000.0 + ( iA.y + 32768.0 ) * 0.02 - ${FOOT}.0, iA.z * 0.04 ), kH = iB.xyz * 0.005;
  float kSize = 2.0 * ( kH.x + kH.y + kH.z - max( max( kH.x, kH.y ), kH.z ) - min( min( kH.x, kH.y ), kH.z ) ), kFar = distance( uEye, ( modelMatrix * vec4( kAt, 1.0 ) ).xyz );
  // it shrinks away before it is left out
  float kG = smoothstep( 1.0, 1.5, kSize / ( kFar * uGrow.z ) ) * ( 1.0 - smoothstep( 0.85, 1.0, kFar / uGrow.w ) ) * uAge;
  vec3 kL = position * 2.0; bool kPeak = ( kKind & 32 ) != 0; 
  if ( kPeak ) { if ( kL.y > 0.0 ) kL.z *= 0.02; if ( kL.y > 0.0 && abs( normal.y ) < 0.5 && abs( kH.x - kH.z ) < 1e-3 ) kL.x *= 0.02; }
  kL *= kH; float kC = cos( iA.w * 9.58738e-5 ), kS = sin( iA.w * 9.58738e-5 ), kT = iD.x * 0.0123684, kCt = cos( kT ), kSt = sin( kT );
  vec3 kX = vec3( kC, 0.0, kS ), kZ0 = vec3( - kS, 0.0, kC ), kZ = kZ0 * kCt + vec3( 0.0, kSt, 0.0 ), kY = vec3( 0.0, kCt, 0.0 ) - kZ0 * kSt;`;
const KIT_NORMAL = /* glsl */`
  vec3 kN = normal; if ( kPeak && abs( kN.y ) < 0.5 ) { if ( abs( normal.z ) > 0.5 || abs( kH.x - kH.z ) < 1e-3 ) kN = normalize( vec3( kN.x * kH.y, length( kH.xz ) * 0.7, kN.z * kH.y ) ); }
  vec3 objectNormal = normalize( kX * kN.x + kY * kN.y + kZ * kN.z );`;
const KIT_FRAG_PARS = /* glsl */`
  varying vec4 vK; varying vec3 vKl; flat varying vec3 vKh, vKn; flat varying vec4 vKc; flat varying vec3 vKx;
  uniform mediump sampler2DArray tSkin;
  const float SPAN[ 16 ] = float[ 16 ]( ${SPAN.map((v) => v.toFixed(2)).join(', ')} );`;
const KIT_COLOR = /* glsl */`
  int k = int( vK.w + 0.5 ) & 31; vec3 kn = abs( vKn ), kA = vKc.rgb * vKc.rgb, kE = vec3( 0.0 ); float kR = 0.8;
  // which face of the piece, and where on it in metres
  vec2 kM = kn.y > 0.5 ? vKl.xz : kn.x > 0.5 ? vKl.zy : vKl.xy, kHf = kn.y > 0.5 ? vKh.xz : kn.x > 0.5 ? vKh.zy : vKh.xy; vec2 kW = fwidth( kM ); float kPx = max( kW.x, kW.y ), kNear = 1.0 - smoothstep( 0.02, 0.07, kPx );
  int lay = k == 1 ? 1 : k == 8 ? 8 : k == 10 ? 7 : k == 12 ? 0 : k == 2 ? 14 : k == 13 ? 0 : 0; vec2 kUv = ( kM + vKx.xy ) / SPAN[ lay ]; vec4 sk = texture( tSkin, vec3( kUv, float( lay ) ) );
  kA *= mix( 1.0, sk.b * 2.0, k == 5 || k == 4 || k == 11 ? 0.15 : 0.9 ) * ( 0.86 + 0.28 * vKx.z );
  // edges catch the light, corners hold the dirt
  if ( k == 17 ) { if ( kn.y > 0.5 && min( kHf.x - abs( kM.x ), kHf.y - abs( kM.y ) ) > 0.09 ) discard; }                  // a walled balcony: open at the top, inside its rim
  else if ( k == 2 ) kR = 0.5;
  else if ( k == 3 ) { // an air conditioner: a grille on its sides, a fan on top
    if ( kn.y < 0.5 ) { float in_ = step( abs( kM.x ), kHf.x - 0.05 ) * step( abs( kM.y ), kHf.y - 0.05 ), l = fract( kM.y / 0.045 ); kA *= mix( 1.0, mix( 0.62, 0.45 + 0.6 * l, kNear ), in_ ); if ( kHf.y < 0.4 && kHf.x < 0.6 ) { float r = length( kM + vec2( 0.08, 0.0 ) ), f = smoothstep( 0.23, 0.22, r ); kA = mix( kA, vec3( 0.06 ) + 0.10 * step( 0.6, fract( r / 0.03 ) ) * kNear, f ); } }
    else { float r = length( vec2( abs( kM.x ) - kHf.x * 0.5, kM.y ) ), rr = min( kHf.x * 0.42, kHf.y * 0.72 ); kA = mix( kA, vec3( 0.05 ), smoothstep( rr + kPx, rr - kPx, r ) * 0.85 ); }
    kR = 0.6; }
  else if ( k == 4 ) { float e = min( kHf.x - abs( kM.x ), kHf.y - abs( kM.y ) ), f = smoothstep( 0.05, 0.04, e ); vec3 v = normalize( vWp - cameraPosition ), r = reflect( v, normalize( vWn ) ); float fr = 0.09 + 0.8 * pow( 1.0 - abs( dot( v, normalize( vWn ) ) ), 5.0 ); kA = mix( vec3( 0.05, 0.06, 0.065 ), vec3( 0.42 ), f ); kE = apSky( normalize( vec3( r.x, abs( r.y ), r.z ) ) ) * fr * ( 1.0 - f ); kR = 0.7; }
  else if ( k == 16 ) { if ( kn.y > 0.5 || vKn.z > 0.5 ) discard; float e = min( kHf.x - abs( kM.x ), kHf.y - abs( kM.y ) ), f = max( smoothstep( 0.035, 0.028, e ), smoothstep( 0.016, 0.012, abs( fract( kM.x / 1.1 ) - 0.5 ) * 1.1 ) ); vec3 v = normalize( vWp - cameraPosition ), n = normalize( vWn ), r = reflect( v, n ); vec3 s = apSky( normalize( vec3( r.x, abs( r.y ) + 0.02, r.z ) ) ); kA = mix( vec3( 0.13, 0.145, 0.145 ), vec3( 0.38 ), f ); kE = mix( s, vec3( dot( s, vec3( 0.3, 0.6, 0.1 ) ) ), 0.5 ) * ( 0.05 + 0.6 * pow( 1.0 - abs( dot( v, n ) ), 5.0 ) ) * ( 1.0 - f ); kR = 0.7; }       // the glass front of a balcony
  else if ( k == 5 ) { vec2 c = abs( fract( ( kM + kHf ) / vec2( 1.05, 1.72 ) ) - 0.5 ), g = abs( fract( ( kM + kHf ) / 0.172 ) - 0.5 ); float f = max( smoothstep( 0.482, 0.49, c.x ), smoothstep( 0.489, 0.494, c.y ) ); kA = mix( vec3( 0.012, 0.016, 0.030 ) + 0.010 * step( 0.46, max( g.x, g.y ) ) * kNear, vec3( 0.42 ), mix( f, 0.05, smoothstep( 0.1, 0.3, kPx ) ) ); vec3 v = normalize( vWp - cameraPosition ), r = reflect( v, normalize( vWn ) ); kE = apSky( normalize( vec3( r.x, abs( r.y ), r.z ) ) ) * ( 0.05 + 0.6 * pow( 1.0 - abs( dot( v, normalize( vWn ) ) ), 5.0 ) ); kR = 0.6; }
  else if ( k == 6 ) { // a railing: bars with air between them
    if ( kn.y > 0.5 || vKn.z > 0.5 ) discard; vec2 w = kW * 0.7 + 1e-4; float b = abs( fract( kM.x / 0.115 ) - 0.5 ) * 0.115;
    float s = mix( 1.0 - smoothstep( 0.011 - w.x, 0.011 + w.x, b ), 0.2, smoothstep( 0.03, 0.06, kW.x ) ), t = max( 1.0 - smoothstep( 0.028 - w.y, 0.028 + w.y, abs( kM.y - kHf.y + 0.03 ) ), 1.0 - smoothstep( 0.02 - w.y, 0.02 + w.y, abs( kM.y + kHf.y - 0.06 ) ) );
    diffuseColor.a = max( s, t ); if ( diffuseColor.a < 0.12 ) discard; kR = 0.55; }
  else if ( k == 7 ) { // the front of a dormer: a window in a frame
    if ( vKn.z < - 0.5 ) { vec2 e = kHf - abs( kM ); float o = step( 0.13, min( e.x, e.y ) ), f = max( step( min( e.x, e.y ), 0.18 ), max( step( abs( kM.x ), 0.022 ), step( abs( kM.y - kHf.y * 0.35 ), 0.018 ) ) ); vec3 v = normalize( vWp - cameraPosition ), r = reflect( v, normalize( vWn ) ); kA = mix( kA, mix( vec3( 0.035 ), vec3( 0.62, 0.61, 0.58 ), f ), o ); kE = o * ( 1.0 - f ) * ( apSky( normalize( vec3( r.x, abs( r.y ) + 0.02, r.z ) ) ) * 0.13 + uNight * step( 0.62, vKx.z ) * vec3( 0.40, 0.25, 0.13 ) ); } }
  else if ( k == 9 ) { kA *= mix( 1.0, step( 0.5, fract( kM.x / 0.36 ) ) * 0.55 + 0.62, step( 0.55, fract( vKx.z * 7.0 ) ) * ( 1.0 - smoothstep( 0.1, 0.25, kPx ) ) ); kR = 0.95; }
  else if ( k == 11 ) { kA *= 0.94 + 0.10 * step( 0.5, fract( kM.y / 0.16 ) ) * kNear; kR = 0.45; }
  else if ( k == 14 ) { kE = kA * uNight * 0.5; kR = 0.6; }
  if ( vKn.y > 0.5 && k != 5 && k != 4 ) kA *= 1.0 - 0.22 * apNoise( vWp.xz * 1.9 );
  diffuseColor.rgb = kA;`;
const kitVary = 'varying vec4 vK; varying vec3 vKl; flat varying vec3 vKh, vKn; flat varying vec4 vKc; flat varying vec3 vKx;';
export function kitMaterial(tStyle, uAge) {
  const m = patch(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, metalness: 0, alphaToCoverage: true }), 'osm-kit', {
    vertPars: KIT_PARS + kitVary, vert: 'vK = vec4( 0.0, 0.0, 0.0, float( kKind ) ); vKl = kL; vKh = kH; vKn = normal; vKc = iC; vKx = vec3( fract( iA.x * 0.0137 ) * 2.4, fract( iA.z * 0.0171 ) * 2.4, iD.y / 127.0 );',
    fragPars: KIT_FRAG_PARS, color: KIT_COLOR, rough: 'roughnessFactor = kR;', emissive: 'totalEmissiveRadiance += kE;',
  }, { tStyle: { value: tStyle }, uAge, ...SHARED });
  const was = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => { was(sh, r); sh.vertexShader = sh.vertexShader.replace('#include <beginnormal_vertex>', KIT_UNPACK + KIT_NORMAL).replace('#include <begin_vertex>', 'vec3 transformed = kAt + ( kX * kL.x + kY * kL.y + kZ * kL.z ) * kG;'); };
  return m;
}
export function kitShadowMaterial(tStyle, uAge) {
  const m = new THREE.MeshDepthMaterial();
  m.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, { tStyle: { value: tStyle }, uAge }, SHARED); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + KIT_PARS).replace('#include <begin_vertex>', KIT_UNPACK + 'vec3 transformed = kAt + ( kX * kL.x + kY * kL.y + kZ * kL.z ) * kG;'); };
  m.customProgramCacheKey = () => 'osm-kit-shadow';
  return m;
}
// the two shapes the kit is drawn with, one metre each way
export const BOX = new THREE.BoxGeometry(1, 1, 1), POST = new THREE.CylinderGeometry(0.5, 0.5, 1, 12, 1);
