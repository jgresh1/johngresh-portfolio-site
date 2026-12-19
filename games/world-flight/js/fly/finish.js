// finish.js — what each surface of an aircraft is made of, for a look from a hand's breadth on a 4K screen.
//
// The models carry a colour, a metalness and a roughness for each material and nothing else: from the seat of the
// Katy the panel was one even black, the leather one even brown, every bracket one even grey. Nothing real is even.
// Each kind of surface here is worked out from where the point is on the aircraft (no pictures, no texture
// coordinates), so it is as sharp at one centimetre as at one metre and costs no download:
//   wrinkle    black wrinkle-finish paint (instrument panel, consoles, coaming)
//   enamel     brushed or sprayed paint on metal or wood: peel, brush marks, chips to the primer, scuffs, grime low down
//   wood       plywood frames and spruce members under varnish: grain, pores
//   leather    pebbled hide: grain, creases, polished where it is sat on
//   weave      webbing, canvas and seat cloth: the threads, over and under
//   bakelite   moulded black plastic: flow marks, hairlines, finger marks
//   metal      machined or drawn metal: the tool's lines, oxide, pits, smears (aluminium, steel, chrome, brass)
//   rubber     moulded rubber: grain, dust
//   dialface   the matt black of an instrument face;  ink: lettering and marks, the cream of old paint
//   glosspaint what is added to an outside skin's own rules (jet.js, ad1.js): polishing hairlines, dust, stone chips
// Every layer fades out before it is finer than a pixel (qsee), so nothing shimmers from further off.
// `kH` is the surface's height in metres; BUMP bends the light by it (Mikkelsen's surface gradient).

// app.js turns this off for phones and the low tier before the aircraft are loaded: they get the plain materials.
export const FINE = { on: true };

export const NOISE = /* glsl */`
float kh3(vec3 p){ p = fract(p * 0.3183099 + vec3(0.1, 0.2, 0.3)); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float kvn(vec3 x){ vec3 i = floor(x), u = fract(x); u = u * u * (3.0 - 2.0 * u);
  return mix(mix(mix(kh3(i), kh3(i + vec3(1,0,0)), u.x), mix(kh3(i + vec3(0,1,0)), kh3(i + vec3(1,1,0)), u.x), u.y),
             mix(mix(kh3(i + vec3(0,0,1)), kh3(i + vec3(1,0,1)), u.x), mix(kh3(i + vec3(0,1,1)), kh3(i + vec3(1,1,1)), u.x), u.y), u.z); }
float kfbm(vec3 p){ return 0.5 * kvn(p) + 0.3 * kvn(p * 2.1 + 7.0) + 0.2 * kvn(p * 4.3 + 3.0); }
float kaa(float e, float x){ float w = fwidth(x) * 0.75 + 1e-6; return smoothstep(e - w, e + w, x); }
float kmapr(float x, float a, float b){ return clamp((x - a) / (b - a), 0.0, 1.0); }
// the skin's structure. What is finer than a pixel is faded out, not left to shimmer: rivets within a few metres, joints further.
float kpx(vec3 p){ return length(fwidth(p)); }
float knear(vec3 p){ return 1.0 - smoothstep(0.0020, 0.0070, kpx(p)); }
float kmid(vec3 p){ return 1.0 - smoothstep(0.012, 0.06, kpx(p)); }
// a row of rivets (u along the row, v across it, metres): where each one and its shadow are; and a sheet joint
float krow(float u, float v, float pitch){ return 1.0 - smoothstep(0.0021, 0.0031, length(vec2((fract(u / pitch) - 0.5) * pitch, v))); }
float kline(float v, float w){ return 1.0 - smoothstep(0.5 * w, w, abs(v)); }
// the head of the nearest rivet in that row as a low dome: 1 at its centre, 0 from its rim (2.6 mm out) onwards
float kdom(float u, float v, float pitch){ vec2 q = vec2((fract(u / pitch) - 0.5) * pitch, v); return clamp(1.0 - dot(q, q) / 6.76e-6, 0.0, 1.0); }
// how much of a detail L metres across can be drawn here: all of it while a pixel is a fifth of it, none once a pixel is 0.6 of it
float qsee(vec3 p, float L){ return 1.0 - smoothstep(0.2 * L, 0.6 * L, kpx(p)); }
// 1 along the lines where a noise crosses its middle: cracks, wrinkles, creases
float qridge(vec3 p){ return 1.0 - abs(2.0 * kvn(p) - 1.0); }
// hairlines running along a (b and c are across it; unit vectors), n of them to the metre
float qhair(vec3 p, vec3 a, vec3 b, vec3 c, float n){ return smoothstep(0.86, 0.96, kvn(vec3(dot(p, a) * 18.0, dot(p, b) * n, dot(p, c) * n))); }
`;

export const BUMP = /* glsl */`{
      vec3 sPx = dFdx( - vViewPosition ), sPy = dFdy( - vViewPosition ); float sHx = dFdx( kH ), sHy = dFdy( kH );
      vec3 sR1 = cross( sPy, normal ), sR2 = cross( normal, sPx ); float sDet = dot( sPx, sR1 );
      normal = normalize( abs( sDet ) * normal - sign( sDet ) * ( sHx * sR1 + sHy * sR2 ) ); }`;

const f = (v) => Number(v).toFixed(5);
const v3 = (c) => `vec3(${f(c[0])}, ${f(c[1])}, ${f(c[2])})`;

// What a gloss-painted outside skin gains close to (added after the skin's own kH, colour and roughness are set):
// the hairlines every polished surface carries, in three directions; dust settled on it; a few stone chips through
// to the primer. `primer` is the colour under the paint.
// The top coat follows the panel below it. A separate perfectly smooth
// reflection would wash out the bevel and grain at shallow viewing angles.
export const POLISH = /* glsl */`
    #ifdef USE_CLEARCOAT
      clearcoatNormal = normalize(mix(clearcoatNormal,normal,.78));
    #endif
  `;
export const GLOSS = {
  color: (primer = [0.40, 0.41, 0.40], chips = '1.0') => /* glsl */`
      float gFaint = qsee(vKp,.007);
      float gFleck = kvn(vKp * 612. + vec3(3.1,11.1,2.8))-.5;
      float gPeel = (kvn(vKp * 336. + gFleck*.36)-.5)*gFaint;
      float gScuff = smoothstep(.52,.883,kvn(vKp*vec3(19.,218.,257.)+gFleck*.13))*gFaint;
      float gSpeckle = (gFleck*.66+gPeel*.48)*qsee(vKp,.0026);
      kH += .000043*gPeel+.000017*gSpeckle;
      diffuseColor.rgb *= 1.+.087*gPeel+.095*gSpeckle-.036*gScuff;
      float gSee = qsee( vKp, 0.00045 );
      float gHair = max( qhair( vKp, vec3( 1.0, 0.0, 0.0 ), vec3( 0.0, 1.0, 0.0 ), vec3( 0.0, 0.0, 1.0 ), 2900.0 ),
        max( qhair( vKp + 3.1, vec3( 0.5, 0.0, 0.866 ), vec3( 0.0, 1.0, 0.0 ), vec3( -0.866, 0.0, 0.5 ), 2700.0 ), qhair( vKp + 7.7, vec3( 0.342, 0.94, 0.0 ), vec3( -0.94, 0.342, 0.0 ), vec3( 0.0, 0.0, 1.0 ), 3100.0 ) ) ) * gSee;
      float gDust = smoothstep( 0.80, 0.93, kvn( vKp * 2300.0 + 4.0 ) ) * smoothstep( 0.35, 0.75, kfbm( vKp * 9.0 + 1.0 ) ) * qsee( vKp, 0.0005 );
      float gSpeck = smoothstep( 0.93, 0.975, kvn( vKp * 1500.0 + 11.0 ) ) * qsee( vKp, 0.0007 );              // pinholes, and grit caught in the paint
      float gChip = smoothstep( 0.925, 0.95, kvn( vKp * 520.0 + 8.0 ) ) * smoothstep( 0.62, 0.85, kfbm( vKp * 5.0 + 13.0 ) ) * qsee( vKp, 0.0014 ) * ${chips};
      // what rain and the air leave on it: faint runs down a side, drawn back along a top; and the film they dry to
      float gTop = smoothstep( 0.5, 0.8, abs( normalize( vKn ).z ) );
      float gRun = mix( kvn( vec3( vKp.x * 260.0, vKp.y * 260.0, vKp.z * 9.0 ) + 2.0 ), kvn( vec3( vKp.x * 9.0, vKp.y * 260.0, vKp.z * 260.0 ) + 2.0 ), gTop );
      float gFilm = kfbm( vKp * 140.0 + 3.0 ), gFar = qsee( vKp, 0.004 );
      kH += 0.000020 * kvn( vKp * 1000.0 + 2.0 ) * qsee( vKp, 0.0012 ) - 0.0000035 * gHair - 0.000045 * gChip - 0.000015 * gSpeck;
      diffuseColor.rgb *= 1.0 - ( 0.05 * gRun * smoothstep( 0.35, 0.75, gFilm ) + 0.035 * ( gFilm - 0.5 ) ) * gFar;
      diffuseColor.rgb *= ( 1.0 + 0.05 * gHair ) * ( 1.0 - 0.32 * gSpeck );
      diffuseColor.rgb = mix( diffuseColor.rgb, ${v3(primer)}, 0.85 * gChip );
      diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.52, 0.49, 0.44 ), 0.40 * gDust );`,
  rough: ' roughnessFactor = clamp( roughnessFactor + .123*gPeel + .073*gScuff + .092*gSpeckle + 0.20 * gHair + 0.40 * gDust + 0.35 * gChip + 0.10 * ( gFilm - 0.4 ) * gFar + 0.2 * gSpeck, 0.04, 1.0 );',
};

const KINDS = {
  // worm ridges two thirds of a millimetre apart; dust that has settled in it; polished where sleeves have rubbed
  wrinkle: () => ({
    color: /* glsl */`
      float wr = smoothstep( 0.35, 0.95, qridge( vKp * 1500.0 + 2.5 * kvn( vKp * 600.0 ) ) ) * qsee( vKp, 0.0007 );
      float wDust = smoothstep( 0.80, 0.92, kvn( vKp * 2600.0 + 5.0 ) ) * smoothstep( 0.35, 0.75, kfbm( vKp * 11.0 ) ) * qsee( vKp, 0.0004 );
      float wWorn = smoothstep( 0.55, 0.85, kfbm( vKp * 13.0 + 2.0 ) );
      float kH = 0.000060 * wr;
      diffuseColor.rgb *= ( 0.84 + 0.26 * wr * ( 1.0 - 0.6 * wWorn ) ) * ( 0.92 + 0.14 * kfbm( vKp * 5.0 + 1.0 ) );
      diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.30, 0.28, 0.25 ), 0.45 * wDust );`,
    rough: 'roughnessFactor = clamp( roughnessFactor + 0.10 * wr - 0.16 * wWorn + 0.30 * wDust, 0.2, 1.0 );',
  }),
  // paint: `chip` is what shows where it has gone; `floor` (a height) is where the grime of boots and oil gathers
  enamel: ({ chip = [0.34, 0.35, 0.33], floor = null, wear = 1 } = {}) => ({
    color: /* glsl */`
      float ePeel = kvn( vKp * 850.0 ) * qsee( vKp, 0.0012 );
      float eBrush = kvn( vec3( vKp.x * 60.0, vKp.y * 1500.0, vKp.z * 1500.0 ) ) * qsee( vKp, 0.0007 );
      float eBlot = kfbm( vKp * 7.0 + 3.0 );
      float eChip = smoothstep( 0.905, 0.935, kvn( vKp * 430.0 + 1.0 ) ) * smoothstep( 0.55, 0.80, kfbm( vKp * 17.0 + 9.0 ) ) * qsee( vKp, 0.0012 ) * ${f(wear)};
      float eSpeck = smoothstep( 0.90, 0.96, kvn( vKp * 1500.0 + 11.0 ) ) * qsee( vKp, 0.0007 );
      float eScuff = smoothstep( 0.60, 0.90, kfbm( vec3( vKp.x * 25.0, vKp.y * 90.0, vKp.z * 90.0 ) + 4.0 ) ) * qsee( vKp, 0.004 ) * ${f(wear)};
      float eGrime = ${floor === null ? '0.0' : `( 1.0 - smoothstep( ${f(floor)}, ${f(floor + 0.32)}, vKp.z ) ) * ( 0.30 + 0.55 * kfbm( vKp * 19.0 + 5.0 ) )`};
      float kH = 0.000030 * ePeel + 0.000020 * eBrush - 0.00004 * eChip - 0.000012 * eSpeck;
      diffuseColor.rgb *= ( 0.90 + 0.16 * eBlot ) * ( 1.0 - 0.10 * eScuff ) * ( 1.0 - 0.38 * eGrime ) * ( 1.0 + 0.07 * ( eBrush - 0.5 ) ) * ( 1.0 - 0.30 * eSpeck );
      diffuseColor.rgb = mix( diffuseColor.rgb, ${v3(chip)}, 0.9 * eChip );`,
    rough: 'roughnessFactor = clamp( roughnessFactor + 0.10 * ( eBlot - 0.5 ) + 0.14 * eScuff + 0.06 * ( eBrush - 0.5 ) + 0.18 * eGrime + 0.2 * eChip, 0.08, 1.0 );',
  }),
  // grain runs up a frame (which lies across the aircraft) and along a member that runs fore and aft
  wood: () => ({
    color: /* glsl */`
      float wAx = step( 0.7, abs( normalize( vKn ).x ) );
      vec3 wq = mix( vec3( vKp.x * 5.0, vKp.y * 430.0 + 3.0 * kvn( vKp * vec3( 4.0, 9.0, 9.0 ) ), vKp.z * 430.0 ), vec3( vKp.z * 5.0, vKp.y * 430.0 + 3.0 * kvn( vKp * vec3( 9.0, 9.0, 4.0 ) ), 1.0 ), wAx );
      float wGr = kfbm( wq ), wRing = smoothstep( 0.36, 0.64, wGr );
      float wPore = smoothstep( 0.74, 0.92, kvn( wq * vec3( 11.0, 3.0, 3.0 ) + 7.0 ) ) * qsee( vKp, 0.0006 );
      float kH = ( 0.000016 * wGr - 0.00003 * wPore ) * qsee( vKp, 0.002 );
      diffuseColor.rgb *= mix( 1.08, 0.80, wRing ) * ( 1.0 - 0.38 * wPore ) * ( 0.90 + 0.18 * kfbm( vKp * 6.0 ) );`,
    rough: 'roughnessFactor = clamp( roughnessFactor + 0.16 * ( wGr - 0.5 ) + 0.28 * wPore, 0.15, 1.0 );',
  }),
  leather: () => ({
    color: /* glsl */`
      float lCrack = smoothstep( 0.55, 0.95, qridge( vKp * 1100.0 + 1.5 * kvn( vKp * 420.0 ) ) );
      float lPeb = ( 1.0 - lCrack ) * qsee( vKp, 0.0010 );
      float lCrease = smoothstep( 0.93, 0.995, qridge( vKp * 38.0 + 1.5 * kvn( vKp * 14.0 ) ) ) * smoothstep( 0.45, 0.70, kfbm( vKp * 6.0 + 2.0 ) ) * qsee( vKp, 0.003 );
      float lWorn = smoothstep( 0.45, 0.80, kfbm( vKp * 9.0 + 5.0 ) );
      float kH = 0.00011 * lPeb - 0.00016 * lCrease;
      diffuseColor.rgb *= mix( 1.0, 0.78 + 0.30 * lPeb, qsee( vKp, 0.0010 ) ) * ( 1.0 - 0.16 * lCrease ) * ( 0.86 + 0.30 * lWorn );`,
    rough: 'roughnessFactor = clamp( roughnessFactor + 0.10 - 0.24 * lWorn * lPeb + 0.1 * lCrease, 0.22, 1.0 );',
  }),
  // threads `pitch` metres apart, each crossing over the next and under the one after
  weave: ({ pitch = 0.0011 } = {}) => ({
    color: /* glsl */`
      vec3 vN = abs( normalize( vKn ) );
      vec2 vU = ( vN.x > vN.y && vN.x > vN.z ? vKp.yz : ( vN.y > vN.z ? vKp.xz : vKp.xy ) ) / ${f(pitch)};
      vec2 vC = floor( vU ), vF = fract( vU ) - 0.5; float vOver = mod( vC.x + vC.y, 2.0 );
      float vTh = mix( cos( 3.1416 * vF.y ), cos( 3.1416 * vF.x ), vOver ) * ( 0.55 + 0.45 * mix( cos( 3.1416 * vF.x ), cos( 3.1416 * vF.y ), vOver ) );
      float vSee = qsee( vKp, ${f(pitch)} ), vFuzz = kvn( vKp * 4200.0 ) * qsee( vKp, 0.0003 );
      float kH = 0.00017 * vTh * vSee;
      diffuseColor.rgb *= mix( 1.0, 0.60 + 0.52 * vTh, vSee ) * ( 0.90 + 0.20 * vFuzz ) * ( 0.84 + 0.30 * kfbm( vKp * 12.0 ) );`,
    rough: 'roughnessFactor = clamp( roughnessFactor + 0.10 * ( 1.0 - vTh ) * vSee, 0.3, 1.0 );',
  }),
  bakelite: () => ({
    color: /* glsl */`
      float bFlow = smoothstep( 0.40, 0.70, kfbm( vKp * vec3( 40.0, 40.0, 14.0 ) ) );
      float bHair = max( qhair( vKp, vec3( 1.0, 0.0, 0.0 ), vec3( 0.0, 1.0, 0.0 ), vec3( 0.0, 0.0, 1.0 ), 2800.0 ), qhair( vKp + 3.0, vec3( 0.6, 0.0, 0.8 ), vec3( 0.0, 1.0, 0.0 ), vec3( -0.8, 0.0, 0.6 ), 2600.0 ) ) * qsee( vKp, 0.0005 );
      float bFing = smoothstep( 0.50, 0.78, kfbm( vKp * 70.0 + 2.0 ) ) * qsee( vKp, 0.004 );
      float bDust = smoothstep( 0.89, 0.96, kvn( vKp * 2400.0 + 9.0 ) ) * smoothstep( 0.40, 0.75, kfbm( vKp * 14.0 + 6.0 ) ) * qsee( vKp, 0.0005 );
      float kH = - 0.000005 * bHair;
      diffuseColor.rgb += vec3( 0.022, 0.011, 0.004 ) * bFlow;
      diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.30, 0.28, 0.25 ), 0.28 * bDust );`,
    rough: 'roughnessFactor = clamp( roughnessFactor + 0.22 * bHair + 0.14 * bFing + 0.35 * bDust, 0.06, 1.0 );',
  }),
  // `ox` how much it has dulled; `tint` what the oxide does to its colour; `line` how strongly the tool's lines show
  metal: ({ ox = 0.08, tint = [0.92, 0.92, 0.92], line = 1 } = {}) => ({
    color: /* glsl */`
      float mAx = smoothstep( 0.55, 0.85, abs( normalize( vKn ).x ) );          // a face square to the aircraft's length is finished across it
      float mLine = mix( kvn( vec3( vKp.x * 26.0, vKp.y * 2400.0, vKp.z * 2400.0 ) ), kvn( vec3( vKp.x * 2400.0, vKp.y * 2400.0, vKp.z * 26.0 ) ), mAx ) - 0.5;
      float mSee = qsee( vKp, 0.0006 ) * ${f(line)};
      float mOx = smoothstep( 0.45, 0.90, kfbm( vKp * 17.0 + 6.0 ) );
      float mPit = smoothstep( 0.92, 0.97, kvn( vKp * 1300.0 + 2.0 ) ) * smoothstep( 0.45, 0.70, kfbm( vKp * 31.0 ) ) * qsee( vKp, 0.0008 );
      float mSmear = smoothstep( 0.55, 0.85, kfbm( vKp * 55.0 + 11.0 ) ) * qsee( vKp, 0.006 );
      float kH = 0.000010 * mLine * mSee;
      diffuseColor.rgb *= ( 1.0 + 0.12 * mLine * mSee ) * mix( vec3( 1.0 ), ${v3(tint)}, ${f(ox)} * 4.0 * mOx ) * ( 1.0 - ${f(ox)} * mOx ) * ( 1.0 - 0.75 * mPit );`,
    rough: `roughnessFactor = clamp( roughnessFactor + 0.12 * mLine * mSee + ${f(ox * 0.7)} * mOx + 0.05 * mSmear + 0.5 * mPit, 0.05, 1.0 );`,
  }),
  rubber: () => ({
    color: /* glsl */`
      float rGr = kvn( vKp * 2400.0 ) * qsee( vKp, 0.0005 );
      float rDust = smoothstep( 0.55, 0.85, kfbm( vKp * 30.0 + 3.0 ) );
      float kH = 0.00002 * rGr;
      diffuseColor.rgb = mix( diffuseColor.rgb * ( 0.85 + 0.3 * rGr ), vec3( 0.20, 0.19, 0.17 ), 0.20 * rDust );`,
    rough: 'roughnessFactor = clamp( roughnessFactor + 0.10 * rDust, 0.3, 1.0 );',
  }),
  dialface: () => ({
    color: /* glsl */`
      float dGr = kvn( vKp * 5200.0 ) * qsee( vKp, 0.00025 );
      float kH = 0.0;
      diffuseColor.rgb *= ( 0.88 + 0.24 * dGr ) * ( 0.92 + 0.16 * kfbm( vKp * 90.0 ) );`,
    rough: 'roughnessFactor = clamp( roughnessFactor + 0.06 * dGr, 0.2, 1.0 );',
  }),
  // lettering and marks: paint laid on thick, gone cream unevenly with age
  ink: ({ aged = 1 } = {}) => ({
    color: /* glsl */`
      float iAge = smoothstep( 0.35, 0.75, kfbm( vKp * 420.0 ) ) * ${f(aged)};
      float kH = 0.0;
      diffuseColor.rgb *= mix( vec3( 1.0 ), vec3( 0.96, 0.89, 0.72 ), iAge ) * ( 0.93 + 0.12 * kvn( vKp * 5200.0 ) * qsee( vKp, 0.00025 ) );`,
    rough: '',
  }),
};

// The parts `patch` (atmo.js) wants for one kind of surface. `key` tells one set of numbers from another, so that
// two materials share a program only when their rules are the same.
export function finish(kind, opts = {}) {
  const k = KINDS[kind](opts);
  return {
    key: kind + (Object.keys(opts).length ? '-' + JSON.stringify(opts).replace(/[^\w.]+/g, '_') : ''),
    parts: { vertPars: 'varying vec3 vKp; varying vec3 vKn;', vert: 'vKp = position; vKn = normal;', fragPars: 'varying vec3 vKp; varying vec3 vKn;' + NOISE, color: k.color, rough: k.rough, normal: BUMP },
  };
}
