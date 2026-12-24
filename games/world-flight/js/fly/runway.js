// runway.js — a runway laid exactly over the one in the photograph, at any airport whose runway ends are surveyed
// (airports.js gives the ends, the width and the names, from OurAirports).
//
//   where it is     the two surveyed ends
//   its height      the two ends' own elevations, a straight grade between them; a 1% fall to each edge
//   its markings    drawn by rule in the shader, to the ICAO pattern: threshold stripes, the designation, centre line,
//                   aiming points, touchdown zone bars on the long ones, side stripes, rubber where aircraft land and,
//                   after dark, edge and centre-line lights where the airport has them
//
// The ground model is pressed down 30 cm under it (Terrain.flatten), so the photo never shows through, and the
// aircraft's wheels run on this surface, not on the 30 m ground model. A grass or gravel strip gets no surface of its
// own (the photograph is the strip) but the ground is levelled the same way, so a take-off roll is smooth.
// It is built in metres round its own middle and placed by `frameAt`, so it survives the page moving its origin.
import * as THREE from 'three';
import { geoToWorld, frameAt } from '../geo.js';
import { patch } from '../atmo.js';
import { GRAIN, DETAIL_PARS } from '../ground.js';
import { landing, beamPars, beamLight } from './lighting.js';
import { surface } from './grading.js';

const PAD = 60, BANK = 6.5;                        // paved overrun at each end; the earth bank along each side, metres
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const D2R = Math.PI / 180;

// The surface is written twice: plain for the lighter tiers, and with everything that is seen from the wheels up for
// the others (`fine`): the stones in the tar, repairs, sealed cracks, grooves, single tyre marks, worn paint, and a
// verge that takes its colour from the photograph beside it.
const FINE_PARS = /* glsl */`
    ${DETAIL_PARS}
    uniform vec2 uRwDir; uniform float uRwGroove; uniform sampler2D tGroundA, tGroundB; uniform vec4 uGroundA, uGroundB;
    float rLine( float d, float w, float px ) { return ( 1.0 - smoothstep( w - px * 0.5, w + px, abs( d ) ) ) * min( 1.0, w / px ); }
    vec3 rPhoto( vec2 xz, vec3 c ) {
      vec2 a = vec2( xz.x - uGroundA.x, uGroundA.y - xz.y ) * uGroundA.z, b = vec2( xz.x - uGroundB.x, uGroundB.y - xz.y ) * uGroundB.z;
      c = mix( c, textureLod( tGroundB, b + 0.5, 0.0 ).rgb, uGroundB.w * ( 1.0 - smoothstep( 0.44, 0.49, max( abs( b.x ), abs( b.y ) ) ) ) );
      return mix( c, textureLod( tGroundA, a + 0.5, 0.0 ).rgb, uGroundA.w * ( 1.0 - smoothstep( 0.44, 0.49, max( abs( a.x ), abs( a.y ) ) ) ) );
    }`;
const FINE_TAR = /* glsl */`
    float rDist = length( vWp - cameraPosition ), rNear = 1.0 - smoothstep( 90.0, 320.0, rDist ), rTar = 0.0; vec2 rm = vRw, rdx = dFdx( rm ), rdy = dFdy( rm ), rpx = abs( rdx ) + abs( rdy ) + 1e-4, rLean = vec2( 0.0 );
    // laid in lanes, each with its own age; here and there a stretch cut out and laid again, its edges sealed
    float rL = floor( rd / 7.5 ), rLx = rd - rL * 7.5; rCol *= 0.93 + 0.14 * apHash( vec2( rL, 3.0 ) );
    { float s = rs / 34.0 + rL * 0.37, c = floor( s ), h = apHash( vec2( c, rL + 40.0 ) ), h2 = apHash( vec2( c, rL + 60.0 ) ), h3 = apHash( vec2( c, rL + 80.0 ) ); s = ( s - c ) * 34.0;
      if ( h > 0.80 ) { vec4 b = vec4( 2.0 + 10.0 * h2, 15.0 + 17.0 * h3, h2 > 0.5 ? 0.0 : 3.75 * h3, h3 > 0.6 ? 7.5 : 4.5 );
        float in_ = rBox( s, b.x, b.y, rw.x ) * rBox( rLx, b.z, b.w, rw.y ), ed = min( min( abs( s - b.x ), abs( s - b.y ) ), min( abs( rLx - b.z ), abs( rLx - b.w ) ) * uRwK );
        rCol *= mix( 1.0, h2 > 0.35 ? 0.74 : 1.16, in_ ); rTar = max( rTar, rBox( s, b.x - 0.1, b.y + 0.1, rw.x ) * rBox( rLx, b.z - 0.1, b.w + 0.1, rw.y ) * rLine( ed, 0.045, max( rpx.x, rpx.y ) ) * 0.9 ); } }
    // cracks across and along the joints, filled with tar by hand
    if ( rDist < 500.0 ) { float w = ( apNoise( vec2( rm.y * 0.30, rm.x * 0.02 ) ) - 0.5 ) * 1.5 + ( apNoise( vec2( rm.y * 3.1, 7.0 ) ) - 0.5 ) * 0.35, s = ( rm.x + w ) / 23.0, c = floor( s ), h = apHash( vec2( c, 11.0 ) ), d = ( s - c - 0.2 - 0.6 * h ) * 23.0;
      float on = step( 0.45, apHash( vec2( c, 12.0 ) ) ) * smoothstep( 0.30, 0.36, apNoise( vec2( rm.y * 0.11 + c * 5.0, 2.0 ) ) );
      rTar = max( rTar, on * rLine( d, 0.028 + 0.022 * apNoise( vec2( rm.y * 2.3, c ) ), rpx.x ) );
      float jd = ( rd / 7.5 - floor( rd / 7.5 + 0.5 ) ) * 7.5 * uRwK + ( apNoise( vec2( rm.x * 0.7, rL ) ) - 0.5 ) * 0.06;
      rTar = max( rTar, smoothstep( 0.42, 0.50, apNoise( vec2( rm.x * 0.045, floor( rd / 7.5 + 0.5 ) * 9.0 ) ) ) * rLine( jd, 0.030, rpx.y ) ); }
    vec4 rG = vec4( 0.45, 0.5, 0.5, 0.5 ); if ( rNear > 0.004 && ra < 38.0 ) rG = gGrain_( 4.0, rm, rdx, rdy );
    rCol *= mix( 1.0, 0.45 + 0.55 * rG.r / 0.45, rNear ); rLean = ( rG.ba * 2.0 - 1.0 ) * rNear;
    // saw cuts across the runway that let the rain out: 6 mm wide, 38 mm apart
    if ( uRwGroove > 0.5 ) { float g = rm.x / 0.038, q = fract( g ), px = rpx.x / 0.038, see = 1.0 - smoothstep( 0.22, 0.60, px ), cut = rBox( q, 0.40, 0.58, px * 0.6 ), on = ( 1.0 - smoothstep( 26.0, 26.1, ra ) ) * step( 0.0, rse );
      rCol *= 1.0 - 0.42 * on * mix( 0.18, cut, see ); rLean.x += on * see * ( rBox( q, 0.34, 0.44, px * 0.6 ) - rBox( q, 0.54, 0.64, px * 0.6 ) ) * 0.5; }
    rCol = mix( rCol, vec3( 0.030, 0.030, 0.032 ), rTar * 0.85 ); rLean *= 1.0 - 0.8 * rTar;`;
const FINE_RUBBER = /* glsl */`
    // single tyre marks over the smear: each starts dark where the wheel met the ground and thins out
    { float zone = smoothstep( 90.0, 260.0, rse ) * ( 1.0 - smoothstep( 520.0, 1250.0, rse ) ) * exp( - pow( ( ra - 4.4 ) / 5.2, 2.0 ) ), sum = 0.0;
      if ( zone > 0.02 && rDist < 900.0 ) for ( int k = 0; k < 3; k ++ ) { float f = float( k ), wd = 0.34 + 0.09 * f, y = rm.y + rm.x * ( f - 1.0 ) * 0.0022 + 0.5 * sin( rm.x * 0.006 + f * 2.0 ) + 11.0 * f, i = floor( y / wd ), s = rm.x / ( 90.0 + 40.0 * f ) + apHash( vec2( i, f + 5.0 ) ) * 9.0, c = floor( s ), q = s - c, h = apHash( vec2( i * 3.0 + f, c ) );
        float a = abs( y / wd - i - 0.5 ) * wd; sum += smoothstep( 1.0 - 0.62 * zone, 1.12 - 0.62 * zone, h ) * smoothstep( 0.0, 0.03, q ) * pow( 1.0 - q, 1.5 ) * ( 1.0 - smoothstep( 0.11, 0.13 + rpx.y, a ) ) * ( 0.65 + 0.35 * smoothstep( 0.03, 0.08, a ) ); }
      rRub = min( rRub * 0.85 + sum * 0.8 * ( 0.7 + 0.6 * rG.r ), 1.0 ); }
    // paint: gone first from the tops of the stones and where the wheels run
    if ( rP > 0.004 ) { vec2 q = rm + 0.35 * vec2( apNoise( rm * 2.1 ), apNoise( rm.yx * 2.1 + 9.0 ) ); float w = apFbm( q * vec2( 0.9, 2.2 ) ) * 0.55 + apFbm( rm * 11.0 ) * 0.30 + rG.r * 0.55 * rNear + 0.10 * exp( - pow( ( ra - 4.5 ) / 4.0, 2.0 ) ); rP *= 1.0 - 0.62 * smoothstep( 0.66, 0.92, w ); rP *= 1.0 - 0.75 * rTar; rLean *= 1.0 - 0.35 * rP; }`;
const FINE_BANK = /* glsl */`
    if ( ra > 36.0 ) { float cr = ra + ( apNoise( rm * 0.8 ) - 0.5 ) * 0.7 + ( apNoise( rm * 5.0 ) - 0.5 ) * 0.35; rBank = smoothstep( 37.3, 37.5, cr );
      if ( rBank > 0.003 ) { vec3 c = rPhoto( vWp.xz, rVerge ); float l = max( dot( c, vec3( 0.3, 0.55, 0.15 ) ), 0.01 ), soil = smoothstep( 0.30, 0.62, ( c.r - c.b ) / l ) * smoothstep( 0.06, 0.0, ( c.g - 0.5 * ( c.r + c.b ) ) / l );
        vec4 g = mix( vec4( 0.45, 0.5, 0.5, 0.5 ), mix( gGrain_( 0.0, rm, rdx, rdy ), gGrain_( 1.0, rm, rdx, rdy ), soil ), rNear );
        // (the photograph has tarmac under the outermost metre of the verge as often as not: grass grows up to the edge all the same)
        rVerge = mix( c, rVerge * l / 0.115, 0.22 * ( 1.0 - smoothstep( 0.0, 5.0, ( cr - 37.4 ) * uRwK ) ) ) * ( g.r / 0.45 ) * vec3( 1.0 + 0.9 * ( g.g - 0.5 ), 1.0, 1.0 - 0.9 * ( g.g - 0.5 ) );
        rLean = mix( rLean, ( g.ba * 2.0 - 1.0 ) * rNear, rBank ); } }`;

const runwayParts = (fine) => ({
  vertPars: 'attribute vec2 aRw; varying vec2 vRw;', vert: 'vRw = aRw;',
  fragPars: /* glsl */`
    ${beamPars}
    uniform int uJoinCount;
    uniform vec4 uJoinMatrix[8],uJoinBounds[8];
    varying vec2 vRw; uniform float uRwLen, uRwK, uRwAim, uRwTdz, uRwLit; uniform sampler2D tRwA, tRwB;
    float rBox( float x, float a, float b, float w ) { return smoothstep( a - w, a + w, x ) - smoothstep( b - w, b + w, x ); }${fine ? FINE_PARS : ''}
    // the paint at one end. se: metres from that end; d: metres across, + to the right of a pilot lined up there
    float rEnd( float se, float d, vec2 w, sampler2D num ) {
      float ad = abs( d ), p = 0.0;
      // threshold: sixteen stripes, 30 m long, 1.8 m wide
      float m = mod( ad - 1.8, 3.6 );
      p = max( p, rBox( se, 6.0, 36.0, w.x ) * rBox( m, 0.0, 1.8, w.y ) * step( 1.8, ad ) * ( 1.0 - step( 28.8, ad ) ) );
      // designation: letter nearer the threshold, number beyond it, 18 m characters
      vec2 uv = vec2( ( d + 9.0 ) / 18.0, ( se - 46.0 ) / 52.0 );
      float inside = step( 0.0, uv.x ) * step( uv.x, 1.0 ) * step( 0.0, uv.y ) * step( uv.y, 1.0 );
      p = max( p, smoothstep( 0.35, 0.65, texture2D( num, clamp( uv, 0.002, 0.998 ) ).r ) * inside );
      // aiming point: two blocks, further in the longer the runway
      p = max( p, rBox( se, uRwAim, uRwAim * 1.15, w.x ) * rBox( ad, 9.0, 18.0, w.y ) );
      // touchdown zone: bars 22.5 m long in threes, twos and ones
      float k = floor( se / 150.0 + 0.001 ), z = se - k * 150.0;
      float n = k < 0.5 ? 0.0 : k < 2.5 ? 3.0 : k < 3.5 ? 0.0 : k < 4.5 ? 2.0 : k < 6.5 ? 1.0 : 0.0;
      float j = floor( ( ad - 9.0 ) / 3.3 ), q = ad - 9.0 - j * 3.3;
      p = max( p, uRwTdz * rBox( z, 0.0, 22.5, w.x ) * rBox( q, 0.0, 1.8, w.y ) * step( 9.0, ad ) * ( 1.0 - step( n - 0.5, j ) ) );
      return p;
    }`,
  color: /* glsl */`
    // across the runway everything is measured as on a 60 m one and squeezed to this one's width
    float rs = vRw.x, rd = vRw.y / uRwK, ra = abs( rd ), rsB = uRwLen - rs;
    vec2 rw = vec2( fwidth( rs ), fwidth( rd ) ) * 0.75 + 1e-4;
    // Only one layer of markings and lights at a crossing. Test in
    // metres along and right so each edge follows the survey exactly.
    for(int j=0;j<8;j++){
      if(j>=uJoinCount)break;
      vec4 rMat=uJoinMatrix[j],rBounds=uJoinBounds[j];
      vec2 rp=vec2(dot(rMat.xy,vRw),dot(rMat.zw,vRw))+rBounds.xy;
      if(all(lessThan(abs(rp),rBounds.zw)))discard;
    }
    float rse = min( rs, rsB );
    // asphalt: laid in lanes, a shade lighter where wheels have polished it, darker shoulders
    float rN = apFbm( vec2( rd * 0.9, rs * 0.07 ) ), rF = apNoise( vec2( rd, rs ) * 9.0 );
    vec3 rCol = vec3( 0.112, 0.114, 0.118 ) * ( 0.80 + 0.30 * rN ) * ( 0.94 + 0.12 * rF );
    rCol *= 1.0 - 0.22 * rBox( abs( fract( rd / 7.5 ) - 0.5 ), 0.49, 0.6, rw.y / 7.5 + 0.004 );          // paving joints
    rCol *= 1.0 + 0.10 * exp( - pow( ( ra - 4.2 ) / 3.0, 2.0 ) );
    rCol = mix( rCol, vec3( 0.085, 0.087, 0.09 ) * ( 0.85 + 0.25 * rN ), smoothstep( 30.0, 30.3, ra ) );
    // the overruns: older, paler asphalt with yellow chevrons pointing at the threshold
    float rPad = 1.0 - smoothstep( -0.3, 0.3, rse );
    rCol = mix( rCol, vec3( 0.150, 0.150, 0.146 ) * ( 0.82 + 0.3 * rN ) * ( 0.94 + 0.12 * rF ), rPad );
    float rChev = rPad * rBox( mod( - rse + ra * 0.8, 15.0 ), 0.0, 0.9, rw.x + rw.y ) * ( 1.0 - step( 30.0, ra ) ) * step( rse, -2.0 );${fine ? FINE_TAR : ''}
    // paint
    float rP = max( rEnd( rs, rd, rw, tRwA ), rEnd( rsB, - rd, rw, tRwB ) );
    rP = max( rP, rBox( mod( rs - 110.0, 50.0 ), 0.0, 30.0, rw.x ) * rBox( rd * uRwK, -0.45, 0.45, rw.y * uRwK ) * step( 110.0, rs ) * step( 110.0, rsB ) );      // centre line
    rP = max( rP, rBox( ra, 29.1, 30.0, rw.y ) * step( 6.0, rse ) );                                              // side stripes
    // rubber where aircraft touch down: streaks along the runway that dull the asphalt and bury the paint
    float rRub = smoothstep( 110.0, 320.0, rse ) * ( 1.0 - smoothstep( 650.0, 1150.0, rse ) ) * exp( - pow( ( ra - 4.6 ) / 4.6, 2.0 ) ) * ( 0.35 + 0.65 * apFbm( vec2( rd * 2.3, rs * 0.021 ) ) );${fine ? FINE_RUBBER : ''}
    rCol *= 1.0 - 0.42 * rRub;
    vec3 rPaint = vec3( 0.80, 0.80, 0.76 ) * ( 0.78 + 0.22 * apNoise( vec2( rd, rs ) * 2.6 ) ) * ( 1.0 - 0.72 * rRub );
    diffuseColor.rgb = mix( rCol, rPaint, rP * ( 0.86 + 0.14 * rF ) );
    diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.66, 0.50, 0.07 ) * ( 0.8 + 0.2 * rF ), rChev * 0.85 );
    // beyond the shoulder the surface turns down into a grass bank
    float rBank = smoothstep( 37.4, 37.9, ra ); vec3 rVerge = vec3( 0.100, 0.122, 0.070 ) * ( 0.8 + 0.4 * rN )${fine ? '' : ' * ( 0.8 + 0.4 * apNoise( vec2( rd, rs ) * 2.3 ) ) * ( 0.86 + 0.28 * rF )'};${fine ? FINE_BANK : ''}
    diffuseColor.rgb = mix( diffuseColor.rgb, rVerge, rBank );`,
  rough: 'roughnessFactor = mix( 0.92, 0.72, max( rP * 0.6, rRub ) );' + (fine ? ' roughnessFactor = mix( roughnessFactor, 0.84, rTar ); roughnessFactor = mix( roughnessFactor, 0.95, rBank );' : ''),
  normal: fine ? 'normal = normalize( normal + ( viewMatrix * vec4( uRwDir.x * rLean.x - uRwDir.y * rLean.y, 0.0, uRwDir.y * rLean.x + uRwDir.x * rLean.y, 0.0 ) ).xyz * 0.7 );' : '',
  // after dark: white edge lights every 60 m, centre-line lights every 15 m, a bar across each end
  emissive: /* glsl */`
    ${beamLight}
    if ( uNight > 0.01 ) {
      float rr = max( 0.32, max( rw.x, rw.y ) * 1.3 );
      float rE = ( 1.0 - smoothstep( rr * 0.6, rr, length( vec2( mod( rs + 30.0, 60.0 ) - 30.0, ra - 30.7 ) ) ) ) * step( -1.0, rse );
      float rC = ( 1.0 - smoothstep( rr * 0.4, rr * 0.75, length( vec2( mod( rs + 7.5, 15.0 ) - 7.5, rd ) ) ) ) * step( 0.0, rse );
      float rT = ( 1.0 - smoothstep( rr * 0.5, rr * 0.9, length( vec2( rse - 3.0, mod( ra + 1.5, 3.0 ) - 1.5 ) ) ) ) * ( 1.0 - step( 30.0, ra ) );
      float rK = 0.1024 / ( rr * rr );                                   // a far light covers more of a pixel than it should: dim it to match
      totalEmissiveRadiance += ( vec3( 1.0, 0.93, 0.80 ) * ( rE * 7.0 + rC * 4.0 * uRwTdz ) + vec3( 0.25, 1.0, 0.45 ) * rT * 5.0 ) * uNight * rK * uRwLit;
    }`,
});

// the lamps along the edges as things: a plate, a stem that breaks if it is hit, a glass on top
const LAMP = { vertPars: 'attribute float aGlass; varying float vGlass;', vert: 'vGlass = aGlass;', fragPars: 'varying float vGlass;', color: 'diffuseColor.rgb = mix( vec3( 0.62, 0.40, 0.03 ), vec3( 0.55, 0.60, 0.62 ), vGlass );', rough: 'roughnessFactor = mix( 0.55, 0.12, vGlass );', emissive: 'totalEmissiveRadiance += vec3( 1.0, 0.93, 0.80 ) * ( 9.0 * vGlass * uNight );' };
let lampShape = null, lampPaint = null;
function lampParts() {
  if (lampShape) return;
  const P = [[0.15, 0], [0.15, 0.025], [0.03, 0.04], [0.03, 0.22], [0.075, 0.235], [0.08, 0.30], [0.06, 0.305], [0.06, 0.35], [0.045, 0.385], [0, 0.40]], n = 10, pos = [], glass = [], idx = [];
  P.forEach(([r, y], j) => { for (let i = 0; i <= n; i++) { const a = i / n * 6.283185; pos.push(Math.cos(a) * r, y, Math.sin(a) * r); glass.push(j >= 6 ? 1 : 0); if (j && i < n) { const k = j * (n + 1) + i, b = k - n - 1; idx.push(b, k, b + 1, k, k + 1, b + 1); } } });
  lampShape = new THREE.BufferGeometry(); lampShape.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); lampShape.setAttribute('aGlass', new THREE.Float32BufferAttribute(glass, 1)); lampShape.setIndex(idx); lampShape.computeVertexNormals();
  lampPaint = patch(new THREE.MeshStandardMaterial({ roughness: 0.5, metalness: 0 }), 'rwlamp', LAMP);
}
export function lampBody() { lampParts(); return lampShape; }
let parts = null;
function paint(extra) {
  const fine = !!GRAIN.tGrain.value; parts ??= runwayParts(fine);
  return patch(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -6 }), fine ? 'runway-fine' : 'runway', parts, { ...landing, ...(fine ? GRAIN : {}), ...extra });
}
// Two hidden scraps with the runway's and the lamps' paint, so that both are ready before the flight and not built by
// the card on the way to the first airfield.
export function runwayWarm() {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(9), 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(9), 3)); g.setAttribute('aRw', new THREE.Float32BufferAttribute(new Float32Array(6), 2));
  const out = new THREE.Group(), a = new THREE.Mesh(g, paint({})); a.receiveShadow = true; out.add(a); out.visible = false; out.name = 'runway-warm';
  if (GRAIN.tGrain.value) { lampParts(); const l = new THREE.InstancedMesh(lampShape, lampPaint, 1); l.receiveShadow = true; out.add(l); }
  return out;
}

// the designation as a pilot lined up on it sees it: number at the far end of the block, letter nearer
function designation(number, letter) {
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 512;
  const cx = cv.getContext('2d');
  cx.fillStyle = '#000'; cx.fillRect(0, 0, 256, 512); cx.fillStyle = '#fff'; cx.textAlign = 'center'; cx.textBaseline = 'alphabetic';
  cx.font = 'bold 246px Arial, Helvetica, sans-serif';
  const put = (text, base, sx) => { cx.save(); cx.translate(128, base); cx.scale(sx, 1); cx.fillText(text, 0, 0); cx.restore(); };
  if (letter) { put(number, 197, 0.60); put(letter, 492, 0.52); } else put(number, 420, 0.60);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.NoColorSpace; t.anisotropy = 8; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

const _F = new THREE.Matrix4(), _I = new THREE.Matrix4();
export class Runway {
  // a, b: [lat, lon] of the two ends (take-offs here start at `a`); names: ['34R', '16L'] as painted at a and b
  constructor({ a, b, width = 45, names = ['', ''], elev = [0, 0], hard = true, lit = true, airport = '', defer = false }) {
    this.A = a; this.B = b; this.width = width; this.half = width / 2; this.hard = hard; this.lit = lit; this.names = names;
    this.shoulder = hard ? Math.min(7.5, width * 0.125) : 0; this.edge = this.half + this.shoulder;
    this.mLat = 110574 + 1120 * Math.sin(a[0] * D2R) ** 2; this.mLon = 111320 * Math.cos(a[0] * D2R);
    let dl = b[1] - a[1]; if (dl > 180) dl -= 360; else if (dl < -180) dl += 360;
    const de = dl * this.mLon, dn = (b[0] - a[0]) * this.mLat;
    this.length = Math.hypot(de, dn);
    this.ue = de / this.length; this.un = dn / this.length;                    // unit vector along it (east, north)
    this.heading = ((Math.atan2(de, dn) * 180) / Math.PI + 360) % 360;          // degrees clockwise from north, a to b
    this.e0 = elev[0]; this.e1 = elev[1];
    this.airport = airport; this.name = (airport ? airport + ' ' : '') + names[0];
    this.pad = hard ? PAD : 20;
    const mid = this.geo(this.length / 2, 0); this.latC = mid[0]; this.lonC = mid[1];
    this.reach = (this.length / 2 + 200) / 110000;                              // degrees of latitude round the middle it can touch
    this.mesh = null; this.joins=[];
    if (hard && !defer) this.build();
  }

  build() {
    // surface mesh: a strip every 20 m along, nine lines across (banks, shoulders, quarter lines, centre)
    const H = this.half, E = this.edge, s0 = -this.pad, pitch = this.joins.length ? 5 : 20, rows = Math.ceil((this.length + 2 * this.pad) / pitch), across = [-E - BANK, -E, -H, -H / 2, 0, H / 2, H, E, E + BANK];
    const n = (rows + 1) * across.length;
    const pos = new Float32Array(n * 3), rw = new Float32Array(n * 2), idx = [], v = new THREE.Vector3();
    const inv = _I.copy(frameAt(this.latC, this.lonC, 0, _F)).invert();
    for (let i = 0; i <= rows; i++) for (let j = 0; j < across.length; j++) {
      const s = Math.min(s0 + i * pitch, this.length + this.pad), d = across[j], k = i * across.length + j;
      this.point(s, d, v);
      if (Math.abs(d) > E) v.y -= 0.55;                                 // the bank ends under the ground beside it
      v.applyMatrix4(inv);
      pos[k * 3] = v.x; pos[k * 3 + 1] = v.y; pos[k * 3 + 2] = v.z; rw[k * 2] = s; rw[k * 2 + 1] = d;
      if (i < rows && j < across.length - 1) { const a = k, b = k + 1, e = k + across.length, f = e + 1; idx.push(a, b, e, b, f, e); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aRw', new THREE.BufferAttribute(rw, 2));
    g.setIndex(idx); g.computeVertexNormals(); g.computeBoundingSphere(); g.computeBoundingBox();
    if (g.attributes.normal.getY(0) < 0) { g.index.array.reverse(); g.computeVertexNormals(); }        // wound so the top faces the sky
    const L = this.length, split = (nm) => { const m = /^(\d{1,2})([LRC]?)/.exec(nm || ''); return m ? [m[1].padStart(2, '0'), m[2]] : ['', '']; };
    const na = split(this.names[0]), nb = split(this.names[1]);
    this.texA = designation(na[0], na[1]); this.texB = designation(nb[0], nb[1]);
    const jm=new Float32Array(32), jb=new Float32Array(32);
    this.joins.slice(0,8).forEach(({p,u,v,a,b,c,d},i)=>{
      jm.set([a,b,c,d],4*i);jb.set([u-p.length*.5,v,p.length*.5+p.pad-.03,p.edge-.03],4*i);
    });
    const mat = paint({
      uRwDir: { value: new THREE.Vector2(this.ue, -this.un) }, uRwGroove: { value: L >= 1800 ? 1 : 0 },
      uJoinCount: { value: Math.min(8,this.joins.length) }, uJoinMatrix: { value: jm }, uJoinBounds: { value: jb },
      uRwLen: { value: L }, uRwK: { value: this.half / 30 }, uRwAim: { value: L >= 2400 ? 400 : L >= 1200 ? 300 : L >= 800 ? 250 : 150 }, uRwTdz: { value: L >= 1500 ? 1 : 0 }, uRwLit: { value: this.lit ? 1 : 0 },
      tRwA: { value: this.texA }, tRwB: { value: this.texB } });
    this.mesh = new THREE.Mesh(g, mat);
    this.mesh.receiveShadow = true; this.mesh.name = 'runway'; this.mesh.matrixAutoUpdate = false;
    this.mesh.renderOrder = -1;                                           // before the ground, whose hidden part under it is then not worked out at all
    if (GRAIN.tGrain.value && this.lit) this.lamps(inv);
    this.place();
  }
  // edge lamps every 60 m, 0.7 m outside the side stripe (where the shader has them alight); none where another runway crosses
  lamps(inv) {
    lampParts();
    const at = [], m = new THREE.Matrix4(), v = new THREE.Vector3(), y = this.half * 30.7 / 30;
    for (let s = 0; s <= this.length; s += 60) for (const d of [-y, y]) {
      if (this.joins.some((x) => { const u = x.u + x.a * s + x.b * d, w = x.v + x.c * s + x.d * d; return u > -x.p.pad && u < x.p.length + x.p.pad && Math.abs(w) < x.p.edge + 2; })) continue;
      this.point(s, d, v).applyMatrix4(inv); at.push(v.x, v.y, v.z);
    }
    const n = at.length / 3, l = new THREE.InstancedMesh(lampShape, lampPaint, n);
    for (let i = 0; i < n; i++) l.setMatrixAt(i, m.makeTranslation(at[i * 3], at[i * 3 + 1], at[i * 3 + 2]));
    l.receiveShadow = true; l.name = 'runway-lamps'; l.computeBoundingSphere(); this.mesh.add(l); this.lampMesh = l;
  }
  // where it sits in the scene now (again after the page moves its origin)
  place() { if (this.mesh) { frameAt(this.latC, this.lonC, 0, this.mesh.matrix); this.mesh.matrixWorld.copy(this.mesh.matrix); } }
  dispose() { if (!this.mesh) return; this.lampMesh?.dispose(); this.mesh.parent?.remove(this.mesh); this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.texA?.dispose(); this.texB?.dispose(); this.mesh = null; }

  // latitude, longitude -> metres along from end a, metres across (+ right of the take-off direction)
  local(lat, lon) {
    let dl = lon - this.A[1]; if (dl > 180) dl -= 360; else if (dl < -180) dl += 360;
    const e = dl * this.mLon, n = (lat - this.A[0]) * this.mLat;
    return [e * this.ue + n * this.un, e * this.un - n * this.ue];
  }
  geo(s, d) { const e = s * this.ue + d * this.un, n = s * this.un - d * this.ue; return [this.A[0] + n / this.mLat, this.A[1] + e / this.mLon]; }
  // height of the surface above sea level
  elev(s,d) { return this.joins.length ? surface(this,s,d) : this.baseGrade(s,d); }
  baseGrade(s, d) {
    const k = clamp(s / this.length, 0, 1);
    return this.e0 + (this.e1 - this.e0) * k - 0.0105 * Math.min(Math.abs(d), this.edge);
  }
  point(s, d, out = new THREE.Vector3()) { const [lat, lon] = this.geo(s, d); return geoToWorld(lat, lon, this.elev(s, d), out); }

  // the surface height at a place on the runway or its shoulders, else null
  at(lat, lon) {
    if (Math.abs(lat - this.latC) > this.reach) return null;
    const [s, d] = this.local(lat, lon);
    return s >= -this.pad && s <= this.length + this.pad && Math.abs(d) <= this.edge ? this.elev(s, d) : null;
  }
  // lined up for take-off at end a (`s` metres in), or at the other end looking back along it
  start(s = 30, far = false) {
    const [lat, lon] = this.geo(far ? this.length - s : s, 0);
    return { lat, lon, heading: far ? (this.heading + 180) % 360 : this.heading, s };
  }
}
