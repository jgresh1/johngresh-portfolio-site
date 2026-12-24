// paint.js: the outside skins of the AD-1 and the Katy as they are seen from close by (the full models, on machines
// that can draw them; the light models keep the plain rules in ad1.js and jet.js). Built on skin.js.
//
// The AD-1 is glass cloth and resin over foam, sanded fair by hand and sprayed gloss white. What tells it from
// plastic is all small: the mirror image of a straight lamp wanders (the skin is fair to a few tenths of a
// millimetre and no better), the spray has its peel, the cloth prints through here and there, dirt lies where the
// air and hands bring it, insects on the leading edges, soot behind the jet pipes.
//
// The Katy is a wooden aircraft (Jane's 1956-57): plywood on ribs and formers, nailed, glued, filled and brushed and
// sprayed with aluminium paint. Only the nose cone, the cowl round the engine, the spats and the leg fairings are
// sheet metal; those have rivets, the wood has the faint dimples of its nails under the paint.
import { NOISE, BUMP } from './finish.js';
import { DET_GLSL, BASE, LAYER, DETAIL } from './skin.js';

const f = (v) => Number(v).toFixed(5), L = (n) => LAYER[n].toFixed(1);
const v3 = (c) => `vec3(${f(c[0])}, ${f(c[1])}, ${f(c[2])})`;
const PARS = NOISE + DET_GLSL + /* glsl */`
// a joint: a line w metres wide where d is zero. Finer than a pixel it is thinned to the share of the pixel it covers.
float aline(float d, float w){ float px = max(fwidth(d), 1e-6), a = abs(d); return clamp((min(a + 0.5 * px, 0.5 * w) - max(a - 0.5 * px, -0.5 * w)) / px, 0.0, 1.0); }
float arrect(vec2 p, vec2 c, vec2 h, float r){ vec2 q = abs(p - c) - (h - r); return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
// the rim of a joint, eased by sanding and paint: height of the skin at distance d from its middle
float arim(float d, float w){ return -smoothstep(w * 2.6, w * 0.4, abs(d)); }
// streaks drawn out along the first axis: a is along (metres), b across
float astreak(float a, float b, float fine){ return 0.6 * kvn(vec3(a * 1.3, b * fine, 1.7)) + 0.4 * kvn(vec3(a * 4.1, b * fine * 2.7, 8.2)); }
// insects: small dark spots, a few to the hand's breadth, each with a short smear
float abugs(vec3 p, float dense){ float s = kvn(p * 470.0 + 5.0) * 0.75 + kvn(p * 80.0) * 0.45; return smoothstep(1.09 - 0.09 * dense, 1.12 - 0.09 * dense, s) * qsee(p, 0.002) + 0.05 * dense * (1.0 - qsee(p, 0.002)); }
`;
const parts = (extra = {}) => ({ ...BASE, fragPars: BASE.fragPars + PARS, ...extra });
export const DETAIL_UNIFORM = { uDet: DETAIL.uDet };

/* ------------------------------------------------------------------ the AD-1 */
export function ad1Paint(kind, C) {
  const P2 = C.POD, p = parts();
  let own = '';
  if (kind === 'body') {
    const S = C.SEAMS, P = C.PANEL;
    p.vertPars += 'attribute float band_hi; attribute float band_lo; attribute float dorsal; varying float vBh; varying float vBl; varying float vDo;';
    p.vert += 'vBh = band_hi; vBl = band_lo; vDo = dorsal;';
    p.fragPars += 'varying float vBh; varying float vBl; varying float vDo;';
    own = /* glsl */`
      // the band's edges are a masking tape's: straight, with a breath of paint crept under it
      float creep = 0.00008 * ( kvn( vKp * 170.0 ) - 0.5 ) + 0.00012 * ( kvn( vKp * 900.0 ) - 0.5 ), hi = vBh + creep, lo = vBl + creep;
      float bBlue = ( 1.0 - kaa( 0.0, hi ) ) * kaa( 0.0, lo ), bGold = ( 1.0 - kaa( ${f(C.STRIPE)}, hi ) ) * kaa( ${f(-C.STRIPE)}, lo ) * ( 1.0 - bBlue );
      base = mix( mix( base, ${v3(C.BLUE)}, bBlue ), ${v3(C.GOLD)}, bGold );
      float bEd = min( min( abs( hi ), abs( lo ) ), min( abs( hi - ${f(C.STRIPE)} ), abs( lo + ${f(C.STRIPE)} ) ) );
      // each colour is a coat of its own on top of the last, and stands up in a fine ridge where the tape was pulled off it
      coat = max( bBlue, bGold ); ridge = smoothstep( 0.00070, 0.00010, bEd );
      kH += ( 0.00005 * bBlue + 0.00003 * bGold + 0.00007 * ridge ) * knear( vKp );
      grime += 0.22 * smoothstep( 0.0016, 0.0004, bEd ) * smoothstep( 0.35, 0.7, g2.a ) * qsee( vKp, 0.0030 );
      float bD = min( min( abs( vKp.x - ${f(S[0])} ), abs( vKp.x - ${f(S[1])} ) ), min( abs( vKp.x - ${f(S[2])} ), abs( vKp.x - ${f(S[3])} ) ) );
      float dDo = step( ${f(C.DORSAL_X[0])}, vKp.x ) * step( vKp.x, ${f(C.DORSAL_X[1])} ) > 0.5 ? vDo : 9.0, dPl = abs( vKp.y ) > 0.15 ? arrect( vKp.xz, vec2( ${f((P.x0 + P.x1) / 2)}, ${f((P.z0 + P.z1) / 2)} ), vec2( ${f((P.x1 - P.x0) / 2)}, ${f((P.z1 - P.z0) / 2)} ), ${f(P.r)} ) : 9.0;
      float dKe = ( vKn.z < -0.6 && vKp.x > 0.9 ) ? vKp.y : 9.0;      // the shell is two halves joined along the keel
      seam = max( max( aline( bD, ${f(C.SEAM)} ), aline( dDo, ${f(C.SEAM)} ) ), max( aline( dPl, ${f(C.SEAM)} ), aline( dKe, ${f(C.SEAM)} ) ) );
      dSeam = min( min( bD, abs( dDo ) ), min( abs( dPl ), abs( dKe ) ) );
      // where it gets dirty: the belly, from the nose wheel aft; hands round the hatch and the cockpit's sill; soot along the tail cone
      float under = 1.0 - smoothstep( -0.85, 0.05, vKn.z ), st = astreak( vKp.x, vKp.y + vKp.z * 0.7, 23.0 );
      grime += under * smoothstep( 1.7, 2.6, vKp.x ) * ( 0.10 + 0.52 * smoothstep( 0.42, 0.78, st ) );
      grime += 0.20 * smoothstep( 0.045, 0.0, abs( dPl ) ) * smoothstep( 0.35, 0.80, g2.a * 0.45 + g1.a * 0.6 );
      grime += 0.30 * smoothstep( 0.42, 0.56, vKp.z ) * step( 0.13, abs( vKp.y ) ) * smoothstep( 2.45, 2.7, vKp.x ) * smoothstep( 3.95, 3.6, vKp.x ) * smoothstep( 0.50, 0.72, g2.a * 0.7 + g1.a * 0.35 );
      soot += smoothstep( ${f(P2.x1 - 0.05)}, ${f(P2.x1 + 0.9)}, vKp.x ) * ( 1.0 - smoothstep( 0.05, 0.30, abs( vKp.z - ${f(P2.z + 0.03)} ) ) ) * smoothstep( 0.08, 0.22, abs( vKp.y ) ) * ( 0.16 + 0.85 * smoothstep( 0.25, 0.8, astreak( vKp.x, vKp.z, 26.0 ) ) ) * ( 1.0 - 0.7 * smoothstep( 9.2, 10.9, vKp.x ) );
      bugs = ( 1.0 - smoothstep( -0.71, 0.55, vKp.x ) ) * 0.8;`;
  } else if (kind === 'wing') {
    const P = C.WING_PANEL, W = C.WING || { qc: 5.965, c0: 1.30, c1: 0.47, b2: 4.9, tip: 0.93 };
    own = /* glsl */`
      float wEta = abs( vKp.y ) / ${f(W.b2)}, wC = ${f(W.c0)} + ${f(W.c1 - W.c0)} * wEta, wF = ( vKp.x - ${f(W.qc)} ) / wC + 0.25;
      float dPl = vKn.z > 0.2 ? arrect( vKp.xy, vec2( ${f(P.x)}, 0.0 ), vec2( ${f(P.hx)}, ${f(P.hy)} ), ${f(P.r)} ) : 9.0, dNo = wEta < ${f(W.tip - 0.004)} ? ( wF - 0.115 ) * wC : 9.0, dTi = ( wEta - ${f(W.tip)} ) * ${f(W.b2)};
      // the nose of the section is a moulding of its own, bonded on, filled and sanded: the joint shows as a hair-line that comes and goes
      float faint = 0.35 + 0.65 * smoothstep( 0.35, 0.6, kvn( vKp * vec3( 3.0, 5.0, 3.0 ) ) );
      seam = max( max( aline( dPl, ${f(C.SEAM)} ), aline( dNo, ${f(C.SEAM * 0.6)} ) * faint ), aline( dTi, ${f(C.SEAM)} ) ); dSeam = min( min( abs( dPl ), abs( dNo ) ), abs( dTi ) );
      bugs = ( 1.0 - smoothstep( 0.0, 0.05, wF ) ) * step( -0.02, wF );
      float st = astreak( vKp.x * 0.7, vKp.y, 34.0 );
      grime += smoothstep( 0.115, 0.120, wF ) * ( 1.0 - smoothstep( 0.12, 0.40, wF ) ) * 0.07 * smoothstep( 0.45, 0.8, st );
      grime += smoothstep( 0.30, 0.0, dPl ) * step( 0.0, dPl ) * 0.22 * smoothstep( 0.45, 0.75, g2.a );
      grime += step( vKn.z, -0.3 ) * 0.14 * smoothstep( 0.40, 0.8, st );
      // where the flaps and ailerons begin, air works dirt out of the gap
      grime += smoothstep( 0.70, 0.75, wF ) * 0.12 * smoothstep( 0.5, 0.8, st );`;
  } else if (kind === 'pod') {
    const P = C.POD;
    own = /* glsl */`
      float pAng = atan( vKp.z - ${f(P.z)}, abs( vKp.y ) - ${f(P.y)} ), dRi = min( abs( vKp.x - ${f(P.seams[0])} ), abs( vKp.x - ${f(P.seams[1])} ) );
      float dDr = arrect( vec2( vKp.x, pAng * ${f(P.r)} ), vec2( ${f(P.door_x)}, ${f(P.door_a * P.r)} ), vec2( ${f(P.door_hx)}, ${f(P.door_ha * P.r)} ), 0.006 );
      seam = max( aline( dRi, ${f(C.SEAM)} ), aline( dDr, ${f(C.SEAM * 0.8)} ) ); dSeam = min( dRi, abs( dDr ) );
      float hot = smoothstep( ${f(P.x1 - 0.46)}, ${f(P.x1)}, vKp.x + 0.10 * ( g1.a - 0.5 ) ), st = astreak( vKp.x, pAng * ${f(P.r)}, 30.0 );
      base = mix( base, base * vec3( 0.82, 0.72, 0.55 ), hot * ( 0.25 + 0.75 * g1.a ) );
      soot += hot * hot * ( 0.18 + 0.55 * smoothstep( 0.35, 0.8, st ) );
      // oil that weeps from the drum's lower joint and is blown aft along the bottom
      float low = smoothstep( 0.50, 0.12, abs( pAng + 1.62 + 0.10 * ( g2.a - 0.5 ) ) ) * smoothstep( ${f(P.seams[1] - 0.01)}, ${f(P.seams[1] + 0.05)}, vKp.x );
      oil = low * smoothstep( 0.42, 0.72, st ) * 0.7;
      bugs = 1.0 - smoothstep( ${f(P.x0)}, ${f(P.x0 + 0.05)}, vKp.x );`;
  } else {
    const F = C.TAIL.fin, H = C.TAIL.ht;
    own = /* glsl */`
      float isFin = step( abs( vKp.y ), 0.09 ) * step( 1.02, vKp.z ), isTail = step( 9.3, vKp.x ) * step( 0.09, abs( vKp.y ) );
      float le = isFin > 0.5 ? vKp.x - mix( ${f(F.base_le)}, ${f(F.tip_le)}, ( vKp.z - ${f(F.z0)} ) / ${f(F.z1 - F.z0)} ) : isTail > 0.5 ? vKp.x - mix( ${f(H.root_le)}, ${f(H.tip_le)}, abs( vKp.y ) / ${f(H.b2)} ) : 9.0;
      bugs = ( 1.0 - smoothstep( 0.0, 0.05, le ) ) * 0.8;
      float dHi = isFin > 0.5 && vKp.x < ${f(F.rud_x)} ? vKp.x - ${f(F.rud_x - 0.10)} : 9.0;      // the post the rudder hangs on, seen as the line where its skin is bonded down
      seam = 0.45 * aline( dHi, ${f(C.SEAM * 0.6)} ) * smoothstep( 0.3, 0.6, kvn( vKp * 6.0 ) ); dSeam = abs( dHi );
      grime += ( isFin + isTail ) * 0.12 * smoothstep( 0.5, 0.8, astreak( vKp.x, isFin > 0.5 ? vKp.z : vKp.y, 30.0 ) );
      soot += isTail * step( vKn.z, 0.1 ) * smoothstep( 0.95, 0.3, abs( vKp.y ) ) * 0.30 * smoothstep( 0.35, 0.8, astreak( vKp.x, vKp.y, 22.0 ) );`;
  }
  p.normal = /* glsl */`{
      vec3 lN = normalize( vKn ) * faceDirection, q, sPeel, sW1, sW2, sCl, sPol; float foot = length( fwidth( vKp ) ) * 0.6, nearBy = 1.0, kH = 0.0;
      #ifdef AC_SHADE
      nearBy = vSh.z;
      #endif
      vec4 g1 = dTri( ${L('grime')}, 1.37, vKp + 3.1, lN, 0.0, q ), g2 = dTri( ${L('grime')}, 0.29, vKp.yzx, lN.yzx, 0.0, q );
      vec4 w1 = dTri( ${L('wave')}, 1.90, vKp, lN, 0.0, sW1 ), w2 = dTri( ${L('wave')}, 0.43, vKp + 0.7, lN, 0.0, sW2 ), pe = dTri( ${L('paint')}, 0.19, vKp, lN, foot, sPeel );
      vec4 cl = dTri( ${L('weave')}, 0.23, vKp, lN, 0.0, sCl );
      vec3 base = diffuseColor.rgb * vec3( 0.925, 0.925, 0.92 ); float seam = 0.0, dSeam = 9.0, grime = 0.0, soot = 0.0, oil = 0.0, bugs = 0.0, coat = 0.0, ridge = 0.0;      // coat: 1 in the coloured bands
      vec4 po = dTri( ${L('polish')}, 0.13, vKp, lN, foot, sPol );
      ${own}
      // the white is not one white: it has yellowed unevenly and been touched up
      base *= mix( vec3( 1.0 ), vec3( 1.0, 0.975, 0.915 ), 0.55 * smoothstep( 0.42, 0.68, w1.a ) ) * ( 1.0 + 0.045 * ( g1.a - 0.5 ) + 0.02 * ( pe.a - 0.5 ) + 0.16 * coat * ( pe.a - 0.5 ) );
      // dirt: a film that lies in patches, thick beside joints and in corners
      float film = clamp( 0.5 + ( g1.a - 0.5 ) * 1.6 + ( g2.a - 0.5 ) * 0.7, 0.0, 1.0 ), corner = smoothstep( 0.30, 0.95, 1.0 - nearBy );
      grime += 0.055 * film + corner * ( 0.25 + 0.5 * g2.a ) + 0.34 * smoothstep( 0.012, 0.0012, dSeam ) * smoothstep( 0.35, 0.75, g2.a * 0.7 + film * 0.4 ) * knear( vKp );
      grime = clamp( grime * ( 0.93 + 0.7 * ( g2.a - 0.5 ) + 0.14 * pe.a ), 0.0, 1.0 );
      bugs *= smoothstep( -0.05, -0.22, vKn.x );      // insects and stones meet only what faces the wind
      float bug = bugs * abugs( vKp, bugs );
      // dust: thickest on what faces up, thin on the sides, more here and less there
      float dust = clamp( po.a * 2.0 - 1.0, 0.0, 1.0 ) * qsee( vKp, 0.0011 ) * ( 0.40 + 0.60 * smoothstep( 0.2, 0.9, lN.z ) ) * ( 0.25 + 0.75 * smoothstep( 0.30, 0.62, 0.55 * kvn( vKp * 31.0 ) + 0.5 * g1.a ) );
      float ch = smoothstep( 0.905, 0.925, kvn( vKp * 420.0 + 2.0 ) * 0.62 + g2.a * 0.45 + 0.05 * bugs ) * step( 0.2, bugs ) * qsee( vKp, 0.0025 );
      base = mix( base, vec3( 0.52, 0.51, 0.48 ), ch * 0.7 );
      diffuseColor.rgb = base * ( 1.0 - 0.55 * grime * vec3( 0.86, 0.97, 1.10 ) );
      diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.050, 0.046, 0.042 ), clamp( soot, 0.0, 1.0 ) * 0.62 );
      diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.16, 0.10, 0.045 ), oil );
      diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.10, 0.075, 0.045 ), clamp( bug, 0.0, 1.0 ) * 0.8 );
      diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.42, 0.39, 0.34 ), ( 0.42 + 0.36 * coat ) * dust );
      diffuseColor.rgb = mix( diffuseColor.rgb, ${v3(C.JOINT)}, seam * ${f(C.SEAM_DARK)} );
      roughnessFactor = clamp( 0.115 - 0.015 * coat + 0.10 * ( film - 0.35 ) + 0.05 * ( pe.b - 0.5 ) + 0.10 * ( w2.b - 0.5 ) + 0.10 * ( po.b - 0.5 ) + 0.42 * grime + 0.55 * soot + 0.35 * bug + 0.25 * dust + 0.3 * ch + 0.5 * seam - 0.05 * oil, 0.06, 0.95 );
      kH += 0.00030 * arim( dSeam, ${f(C.SEAM)} ) * knear( vKp ) + 0.00012 * bug - 0.00006 * ch;
      vec3 sl = sW1 * 0.030 + sW2 * 0.019 + sPeel * ( 0.14 + 0.05 * coat ) * ( 1.0 - 0.6 * grime ) + sCl * 0.018 * smoothstep( 0.40, 0.72, g1.a ) * qsee( vKp, 0.0024 ) + sPol * 0.30 * qsee( vKp, 0.0016 );
      normal = normalize( normal + normalize( normalMatrix * dBend( lN, sl, 1.0 ) ) - normalize( normalMatrix * lN ) );
      ${BUMP}
      #ifdef AC_SHADE
      acOwn = 1.0 - 0.8 * seam;
      #endif
    }`;
  return { key: 'jet-ad1-' + kind + '-near', parts: p };
}

/* ------------------------------------------------------------------ the Katy */
// The bays between ribs and spars, for each kind of surface: how far this point is from the next rib and spar (metres),
// which bay it is in, and the two directions the wood is laid in.
const FRAME = {
  wing: 'float ru = abs( vKp.y ), rv = vKp.x, pu = 0.27, pv = 0.46; vec3 du = vec3( 0.0, sign( vKp.y ), 0.0 ), dv = vec3( 1.0, 0.0, 0.0 ); float wood = 1.0;',
  fin: 'float ru = vKp.z, rv = vKp.x, pu = 0.24, pv = 0.38; vec3 du = vec3( 0.0, 0.0, 1.0 ), dv = vec3( 1.0, 0.0, 0.0 ); float wood = 1.0;',
};
export function katyPaint(kind, C, lip, cutPipe) {
  const RED = v3(C.RED), BLUE = v3(C.BLUE), BLACK = v3(C.BLACK), p = parts();
  let own, frame = 'float ru = 0.135, rv = 0.23, pu = 0.27, pv = 0.46, wood = 1.0; vec3 du = vec3( 0.0, 1.0, 0.0 ), dv = vec3( 1.0, 0.0, 0.0 );', bayed = 1;
  if (kind === 'fuselage') {
    p.fragPars += lip; p.color = cutPipe;
    // formers every 31 cm, stringers every 15 degrees; the cone and the engine cowl are sheet metal
    frame = /* glsl */`vec2 sC = vec2( vKp.y, vKp.z - 1.20 ); float sRad = max( length( sC ), 0.04 ), sTh = atan( sC.x, sC.y ), ru = vKp.x + 0.155, rv = sTh * sRad, pu = 0.31, pv = 0.5236 * sRad;
      vec3 du = vec3( 1.0, 0.0, 0.0 ), dv = normalize( vec3( 0.0, sC.y, -sC.x ) ); float kCone = 1.0 - kaa( ${f(C.CONE_S)}, vKp.x ), kCowl = kaa( ${f(C.COWL_S)}, vKp.x ), wood = 1.0 - max( kCone, kCowl );`;
    own = /* glsl */`
      float brush = 0.0011 * ( kvn( vKp * 95.0 ) - 0.5 ) + 0.0005 * ( kvn( vKp * 420.0 ) - 0.5 );
      float kRed = max( kCone, klip( vKp + brush ) );
      float kZe = mix( 1.375, 1.436, kmapr( vKp.x, 0.33, 0.93 ) ) + 0.031 * kmapr( vKp.x, 0.93, 1.62 );
      float kGlare = ( 1.0 - kCone ) * ( 1.0 - kaa( 1.62, vKp.x ) ) * kaa( kZe, vKp.z + brush );
      paint = max( kRed, kGlare ); base = mix( mix( base, ${RED}, kRed ), ${BLACK} * 1.6, kGlare ); rough = mix( mix( mix( 0.40, 0.36, kCowl ), 0.24, kRed ), 0.62, kGlare ); metal = mix( 0.62, 0.80, kCowl );
      // the cowl's rivets, and the joint where metal meets wood
      float dCo = vKp.x - ${f(C.COWL_S)}; seam = max( seam, aline( dCo, 0.0012 ) ); dSeam = min( dSeam, abs( dCo ) );
      metalRow = max( metalRow, krow( rv, dCo - 0.012, 0.026 ) * knear( vKp ) ); metalDome = max( metalDome, kdom( rv, dCo - 0.012, 0.026 ) * knear( vKp ) );
      // smoke, thickest round the pipe, drawn along the cowl; and oil under it
      float back = smoothstep( 3.75, 4.45, vKp.x );
      soot += back * back * ( 0.16 + 0.30 * smoothstep( 0.30, 0.80, astreak( vKp.x, rv, 46.0 ) ) + 0.12 * g1.a );
      float under = 1.0 - smoothstep( -0.9, -0.1, vKn.z );
      grime += under * smoothstep( 1.3, 2.4, vKp.x ) * ( 0.10 + 0.28 * smoothstep( 0.40, 0.8, astreak( vKp.x, vKp.y, 27.0 ) ) );
      oil = under * smoothstep( 3.45, 3.7, vKp.x ) * smoothstep( 0.55, 0.8, astreak( vKp.x * 0.6, vKp.y, 19.0 ) ) * 0.55;
      // hands and boots on the way in, both sides under the cockpit
      grime += 0.18 * smoothstep( 1.20, 1.45, vKp.z ) * smoothstep( 1.4, 1.7, vKp.x ) * smoothstep( 2.7, 2.4, vKp.x ) * step( 0.12, abs( vKp.y ) ) * smoothstep( 0.48, 0.72, g2.a * 0.7 + g1.a * 0.35 );
      lead = kCone * smoothstep( 0.20, -0.1, vKp.x );`;
  } else if (kind === 'wing') {
    p.vertPars += 'attribute float le_dist; varying float vLe;'; p.vert += 'vLe = le_dist;'; p.fragPars += lip + 'varying float vLe;';
    frame = FRAME.wing;
    own = /* glsl */`
      float brush = 0.0011 * ( kvn( vKp * 95.0 ) - 0.5 ) + 0.0005 * ( kvn( vKp * 420.0 ) - 0.5 ), le = vLe + brush;
      float kInb = 1.0 - kaa( 2.445, abs( vKp.y ) ), kRed = max( kaa( -0.004, le ) * ( 1.0 - kaa( 0.020, le ) ) * kInb, klip( vKp + brush ) );
      float kBlue = kaa( -0.070, le ) * ( 1.0 - kaa( -0.004, le ) ) * kInb * ( 1.0 - kRed );
      paint = max( kRed, kBlue ); base = mix( mix( base, ${RED} * 0.9, kRed ), ${BLUE}, kBlue ); rough = mix( 0.46, 0.34, paint ); metal = 0.58;
      lead = smoothstep( 0.03, 0.0, abs( vLe ) );
      float st = astreak( vKp.x, vKp.y, 31.0 );
      grime += step( vKn.z, 0.0 ) * ( 0.06 + 0.15 * smoothstep( 0.42, 0.8, st ) ) + 0.05 * smoothstep( 0.46, 0.8, st );
      // the walkway beside the cockpit: boots
      grime += 0.11 * step( 0.4, vKn.z ) * smoothstep( 0.78, 0.60, abs( vKp.y ) ) * smoothstep( 1.75, 2.0, vKp.x ) * smoothstep( 3.3, 2.7, vKp.x ) * smoothstep( 0.46, 0.70, g2.a * 0.75 + g1.a * 0.3 );`;
  } else if (kind === 'fin') {
    frame = FRAME.fin; p.color = cutPipe;
    own = /* glsl */`
      rough = 0.42; metal = metalnessFactor * 0.9; float st = astreak( vKp.x, vKp.z, 29.0 );
      grime += 0.16 * smoothstep( 0.44, 0.8, st );
      soot += smoothstep( 1.62, 1.44, vKp.z ) * smoothstep( 3.9, 4.6, vKp.x ) * ( 0.10 + 0.55 * smoothstep( 0.4, 0.8, st ) );`;
  } else if (kind === 'bare') {
    // spats, leg fairings: sheet beaten over a former by hand, then painted: shallow hammer marks, chips to the metal, stones
    bayed = 0;
    own = /* glsl */`
      wood = 0.0; metal = 0.80; rough = 0.40; base = mix( base, vec3( 0.54, 0.545, 0.55 ), 0.8 );
      vec3 sBe; vec4 be = dTri( ${L('wave')}, 0.16, vKp + 0.31, lN, 0.0, sBe ); sl += sBe * 0.045;
      lead = smoothstep( 0.30, 0.02, vKp.z ) * 0.6; grime += 0.34 * smoothstep( 0.36, 0.04, vKp.z ) * smoothstep( 0.35, 0.8, g2.a * 0.5 + g1.a * 0.5 ) + 0.06 * smoothstep( 0.5, 0.8, astreak( vKp.x, vKp.z + vKp.y, 34.0 ) );`;
  } else {
    // everything else in the same paint: wood where it is wood is not known, so neither nails nor rivets
    bayed = 0;
    own = 'rough = 0.42; metal = metalnessFactor * 0.9; grime += 0.05 * smoothstep( 0.45, 0.8, astreak( vKp.x, vKp.y + vKp.z, 62.0 ) );' ; p.color = cutPipe;
  }
  p.normal = /* glsl */`{
      vec3 lN = normalize( vKn ) * faceDirection, q, sPeel, sW1, sW2, sGr, sl = vec3( 0.0 ); float foot = length( fwidth( vKp ) ) * 0.6, nearBy = 1.0, kH = 0.0;
      #ifdef AC_SHADE
      nearBy = vSh.z;
      #endif
      vec4 g1 = dTri( ${L('grime')}, 1.37, vKp + 3.1, lN, 0.0, q ), g2 = dTri( ${L('grime')}, 0.29, vKp.yzx, lN.yzx, 0.0, q );
      vec4 w1 = dTri( ${L('wave')}, 1.30, vKp, lN, 0.0, sW1 ), w2 = dTri( ${L('wave')}, 0.31, vKp + 0.7, lN, 0.0, sW2 ), pe = dTri( ${L('paint')}, 0.17, vKp, lN, foot, sPeel );
      vec3 base = diffuseColor.rgb; float seam = 0.0, dSeam = 9.0, grime = 0.0, soot = 0.0, oil = 0.0, paint = 0.0, rough = roughnessFactor, metal = metalnessFactor, lead = 0.0, metalRow = 0.0, metalDome = 0.0, nail = 0.0;
      ${frame}
      float seeN = knear( vKp ), seeM = kmid( vKp );
      ${bayed ? /* glsl */`
      // distance to the nearest rib or former and to the nearest spar or stringer; the bay's own number
      float a = ( fract( ru / pu + 0.5 ) - 0.5 ) * pu, b = ( fract( rv / pv + 0.5 ) - 0.5 ) * pv; vec2 cell = floor( vec2( ru / pu, rv / pv ) ); float own1 = kh3( vec3( cell, 3.0 ) ), own2 = kh3( vec3( cell.yx, 7.0 ) );
      // each bay is drawn a little hollow, or on wood that has taken up damp a little full
      float dish = ( own1 * 1.3 - 0.95 ) * ${kind === 'fuselage' ? '0.00030' : '0.00042'}, ca = 6.2832 * ru / pu, cb = 6.2832 * rv / pv;
      sl += -du * dish * 0.5 * sin( ca ) * 6.2832 / pu * ( 0.5 - 0.5 * cos( cb ) ) - dv * dish * 0.5 * sin( cb ) * 6.2832 / pv * ( 0.5 - 0.5 * cos( ca ) );
      base *= 1.0 + 0.030 * ( own2 - 0.5 );
      // sheets of plywood butt on every second rib and on the spars: filled, and here and there the filler has cracked
      float jr = step( 0.5, mod( floor( ru / pu + 0.5 ), 2.0 ) ), js = step( 0.5, mod( floor( rv / pv + 0.5 ), 2.0 ) );
      float gone = smoothstep( 0.36, 0.62, kvn( vKp * 7.0 + 2.0 ) ) * ( 0.55 + 0.45 * kvn( vKp * 60.0 ) );
      seam = max( aline( a, 0.0007 ) * jr, aline( b, 0.0007 ) * js ) * gone * 0.75; dSeam = min( jr > 0.5 ? abs( a ) : 9.0, js > 0.5 ? abs( b ) : 9.0 );
      // the nails along every rib and spar: driven, stopped and painted over, each a shallow dimple
      float na = kdom( rv, a - 0.007 * jr, 0.034 ), nb = kdom( ru, b - 0.007 * js, 0.034 ); nail = max( na, nb ) * seeN * wood;
      metalRow = max( krow( rv, a - 0.010, 0.026 ), krow( ru, b - 0.010, 0.030 ) ) * seeN * ( 1.0 - wood ); metalDome = max( kdom( rv, a - 0.010, 0.026 ), kdom( ru, b - 0.010, 0.030 ) ) * seeN * ( 1.0 - wood );
      // the grain of the face veneer telegraphs through the paint, along the span or the length
      vec3 gp = abs( dv.x ) > 0.5 ? vKp.yxz : vKp.xyz; vec4 gr = dTri( ${L('ply')}, 0.42, gp, abs( dv.x ) > 0.5 ? lN.yxz : lN, 0.0, sGr ); sGr = abs( dv.x ) > 0.5 ? sGr.yxz : sGr; sl += sGr * 0.055 * wood * ( 0.4 + 0.9 * g1.a );
      base *= 1.0 + 0.05 * wood * ( gr.a - 0.5 );` : ''}
      ${own}
      // the aluminium in the paint lies unevenly: sprayed in passes, brushed at the edges, rubbed where hands go
      base *= 1.0 + 0.07 * ( w1.a - 0.5 ) + 0.05 * ( g1.a - 0.5 ) + 0.04 * ( pe.a - 0.5 );
      float film = clamp( 0.5 + ( g1.a - 0.5 ) * 1.6 + ( g2.a - 0.5 ) * 0.7, 0.0, 1.0 ), corner = smoothstep( 0.30, 0.95, 1.0 - nearBy );
      grime += 0.07 * film + corner * ( 0.28 + 0.5 * g2.a ) + 0.24 * smoothstep( 0.009, 0.0012, dSeam ) * smoothstep( 0.30, 0.85, g2.a * 0.6 + film * 0.5 ) * seeN;
      grime = clamp( grime * ( 0.93 + 0.7 * ( g2.a - 0.5 ) + 0.14 * pe.a ), 0.0, 1.0 );
      float m = metal * ( 1.0 - paint );
      // paint does not fade away, it chips: along joints, on leading edges, round rivets
      float cq = kvn( vKp * 240.0 + 2.0 ) * 0.34 + kvn( vKp * 90.0 ) * 0.22 + g2.a * 0.45 + 0.13 * lead + 0.08 * smoothstep( 0.007, 0.001, dSeam ) + 0.05 * metalRow, cw = clamp( fwidth( cq ) * 0.8, 0.006, 0.08 ), ch = smoothstep( 0.835 - cw, 0.835 + cw, cq ) * qsee( vKp, 0.006 );
      dOver( base, m, mix( vec3( 0.66, 0.67, 0.68 ), vec3( 0.36, 0.34, 0.27 ), wood ), 1.0 - wood, ch * 0.85 );
      float dust = smoothstep( 0.87, 0.98, kvn( vKp * 3600.0 ) * ( 0.80 + 0.45 * g2.a ) ) * qsee( vKp, 0.0004 ) * ( 0.15 + 0.7 * smoothstep( 0.2, 0.9, lN.z ) );
      dOver( base, m, vec3( 0.060, 0.054, 0.046 ), 0.0, grime * 0.55 ); dOver( base, m, vec3( 0.035, 0.032, 0.030 ), 0.0, clamp( soot, 0.0, 1.0 ) * 0.70 ); dOver( base, m, vec3( 0.13, 0.085, 0.04 ), 0.0, oil * 0.75 );
      dOver( base, m, vec3( 0.40, 0.37, 0.32 ), 0.0, 0.18 * dust );
      float rim = metalRow * ( 1.0 - smoothstep( 0.0, 0.25, metalDome ) );
      base *= 1.0 - 0.85 * seam - 0.45 * rim - 0.10 * nail; m *= 1.0 - 0.7 * seam;
      diffuseColor.rgb = base; metalnessFactor = m;
      roughnessFactor = clamp( rough + 0.14 * ( film - 0.45 ) + 0.10 * ( pe.b - 0.5 ) + 0.12 * ( w2.b - 0.5 ) + 0.40 * grime + 0.45 * soot + 0.3 * dust + 0.15 * seam - 0.12 * oil, 0.12, 0.96 );
      kH += -0.00022 * seam * seeN - 0.000050 * nail + 0.00042 * metalDome - 0.00005 * ch + 0.00004 * paint * seeN;
      sl += sW1 * 0.020 + sW2 * 0.020 + sPeel * 0.30 * ( 1.0 - 0.5 * grime );
      normal = normalize( normal + normalize( normalMatrix * dBend( lN, sl, 1.0 ) ) - normalize( normalMatrix * lN ) );
      ${BUMP}
      #ifdef AC_SHADE
      acOwn = 1.0 - 0.7 * seam - 0.25 * rim;
      #endif
    }`;
  return { key: 'jet-katy-' + kind + '-near', parts: p };
}
