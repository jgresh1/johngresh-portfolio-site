// blocks.js — how the buildings made by shapes.js are drawn. shapes.js decides what each building is and gives
// every corner a few numbers; this turns them into walls, windows and roofs:
//
//   walls    render, brick (courses and single bricks from close to), stone or concrete, a wall of glass, ribbed
//            metal sheet, boards
//   windows  punched, ribbons, glass walls with a solid band at each floor, the open decks of a car park, a house's
//            few, tall church windows, a strip of lights high in a shed wall, flats with balconies; each wall is given
//            a whole number of bays, so no window is cut by a corner
//   ground   shop fronts under name boards, a glazed entrance floor, loading doors, a front door, a big shop's band
//   roofs    the photograph under the building where that is the roof itself (leaves over it left out), otherwise
//            its own covering; level courses of tile or shingle on a slope
//   night    lit windows by kind: homes warm and many, offices cool and few, shop fronts and car parks lit late
//
// The numbers (see shapes.js, Out): a corner carries its height above the building's foot, its place along the wall
// in bays (roofs: along the ridge) with the kind of surface, and which line of the tile's style table (tStyle) it
// uses; the line holds what the whole building shares: wall colour and lamp warmth, roof colour and its share of the
// photograph, windows + 16 x ground floor + 128 x coping, storey height, wall material, lit share, wall height, number.
// Everything is laid out in the building tile's own metres (vLp), so nothing shifts when the page moves its origin.
const PARS = /* glsl */`
  varying vec4 vBld, vCol, vRoof, vSty; varying vec2 vLp;
  uniform sampler2D tGroundA, tGroundB; uniform vec4 uGroundA, uGroundB;
  #define B_IS( v, k ) ( step( k - 0.5, v ) * step( v, k + 0.5 ) )
  float bBox( float x, float a, float b, float w ) { return smoothstep( a - w, a + w, x ) - smoothstep( b - w, b + w, x ); }
  // the aerial photo under a point (sharp copy near the view, wide copy beyond)
  vec3 bPhoto( vec2 xz ) {
    vec2 ua = vec2( xz.x - uGroundA.x, uGroundA.y - xz.y ) * uGroundA.z + 0.5;
    vec2 ub = vec2( xz.x - uGroundB.x, uGroundB.y - xz.y ) * uGroundB.z + 0.5;
    vec2 ea = abs( ua - 0.5 ), eb = abs( ub - 0.5 );
    float ia = uGroundA.w * ( 1.0 - smoothstep( 0.44, 0.49, max( ea.x, ea.y ) ) );
    float ib = uGroundB.w * ( 1.0 - smoothstep( 0.44, 0.49, max( eb.x, eb.y ) ) );
    vec3 c = mix( vec3( 0.33, 0.34, 0.34 ), texture2D( tGroundB, ub ).rgb, ib );
    return mix( c, texture2D( tGroundA, ua ).rgb, ia );
  }`;

// (No slopes or texture reads sit inside an "if": every fragment works all of it out and the kinds are picked by
// multiplying, which is what graphics cards want of anything that asks how fast a value changes across the screen.)
const COLOR = /* glsl */`
    // ---- which surface of what building
    float bSurf = floor( mod( vSty.z + 0.5, 8.0 ) ), bMat = floor( ( vSty.z + 0.5 ) / 8.0 );
    float bSx = vSty.x + 0.5, bCope = step( 128.0, bSx ); bSx -= bCope * 128.0;
    float bWs = floor( mod( bSx, 16.0 ) ), bGnd = floor( bSx / 16.0 );
    float bFl = max( vSty.y * 0.1, 2.0 ), bLit = vSty.w / 255.0;
    float bSeed = vBld.z, bH = max( vBld.y, 1.9 ), bY = vBld.x - 4.0, bU = vBld.w;
    float bRoofy = step( 0.5, bSurf ) * step( bSurf, 2.5 ), bWindowed = step( bSurf, 0.5 );
    vec3 bWallC = vCol.rgb * vCol.rgb, bRoofC = vRoof.rgb * vRoof.rgb;
    vec2 bT = normalize( vec2( - vWn.z, vWn.x ) + vec2( 1e-5, 0.0 ) );
    vec2 bFc = vec2( dot( vLp, bT ), bY );                       // metres along the wall, and up it
    vec2 bPx = fwidth( bFc );
    float bGrain = apNoise( vec2( bFc.x * 1.7, bFc.y * 5.0 ) + vLp * 0.5 ) * 0.5 + apNoise( bFc * 9.0 ) * 0.5;

    // ---- what the wall is made of
    float mBrick = B_IS( bMat, 1.0 ), mStone = B_IS( bMat, 2.0 ), mGlass = B_IS( bMat, 3.0 ), mMetal = B_IS( bMat, 4.0 ), mBoard = B_IS( bMat, 5.0 );
    float bFineY = 1.0 - smoothstep( 0.012, 0.05, bPx.y ), bFineX = 1.0 - smoothstep( 0.02, 0.10, bPx.x );
    float bCo = bFc.y / 0.075, bRo = floor( bCo ), bBx = bFc.x / 0.225 + 0.5 * mod( bRo, 2.0 );
    float bMortar = max( smoothstep( 0.78, 0.95, fract( bCo ) ), smoothstep( 0.90, 0.97, fract( bBx ) ) );
    float bTex = 0.93 + 0.14 * bGrain;
    bTex = mix( bTex, mix( 1.0, ( 0.80 + 0.40 * apHash( vec2( floor( bBx ), bRo ) ) ) * mix( 1.0, 1.22, bMortar ), bFineY ) * ( 0.90 + 0.20 * bGrain ), mBrick );
    bTex = mix( bTex, 0.90 + 0.12 * bGrain + 0.08 * apNoise( vec2( bFc.x * 2.3, bFc.y * 0.11 ) ), mStone );
    bTex = mix( bTex, 0.95 + 0.05 * bGrain + 0.09 * bFineX * sin( bFc.x * 20.9 ), mMetal );
    bTex = mix( bTex, ( 0.93 + 0.10 * bGrain ) * ( 1.0 - 0.22 * bFineY * smoothstep( 0.80, 0.98, fract( bFc.y / 0.16 ) ) ), mBoard );
    // darker at the foot, where the rain splashes; a light coping along the top of a flat-roofed wall
    bWallC *= bTex * ( 0.86 + 0.14 * smoothstep( 0.0, 0.9, bY ) ) * ( 1.0 + 0.10 * bCope * bWindowed * step( bH - 0.32, bY ) );
    vec3 bTint = bWallC;

    // ---- bays along, storeys up (the ground floor may be taller than the rest)
    float g1 = B_IS( bGnd, 1.0 ), g2 = B_IS( bGnd, 2.0 ), g3 = B_IS( bGnd, 3.0 ), g4 = B_IS( bGnd, 4.0 ), g5 = B_IS( bGnd, 5.0 );
    float bGH = bFl * ( 1.0 + 0.3 * g1 + 0.5 * g2 ), bGround = step( bY, bGH );
    g1 *= bGround; g2 *= bGround; g4 *= bGround;
    vec2 bQ = vec2( bU, mix( ( bY - bGH ) / bFl + 1.0, bY / bGH, bGround ) );
    vec2 bF = fract( bQ ), bCell = floor( bQ ), bW = fwidth( bQ ) * 0.75;
    float bLod = smoothstep( 0.35, 0.9, max( bW.x, bW.y ) );
    float bR = apHash( bCell + bSeed * 91.7 );
    // the window in its bay, by kind: 1 punched, 2 ribbon, 3 glass wall, 4 open deck, 5 house, 6 tall, 7 high strip, 8 flats
    float s1 = B_IS( bWs, 1.0 ), s2 = B_IS( bWs, 2.0 ), s3 = B_IS( bWs, 3.0 ), s4 = B_IS( bWs, 4.0 ), s5 = B_IS( bWs, 5.0 ), s6 = B_IS( bWs, 6.0 ), s7 = B_IS( bWs, 7.0 ), s8 = B_IS( bWs, 8.0 );
    float bx0 = 0.24 + 0.06 * s5 + 0.08 * s6 - 0.14 * s7 - 0.04 * s8 - 0.205 * s3;
    float by0 = 0.30 + 0.06 * s2 + 0.10 * s4 - 0.16 * s6 + 0.42 * s7 - 0.288 * s3;
    float by1 = 0.78 + 0.02 * s2 + 0.14 * s4 - 0.04 * s5 + 0.08 * s6 + 0.10 * s7 + 0.04 * s8 + 0.208 * s3;
    float bWide = s2 + s4, bAny = step( 0.5, bWs );
    float bHas = mix( 1.0, step( 0.30, fract( bR * 5.3 ) ), s5 ) * bAny;         // (not every bay of a house has a window)
    // (a ribbon is one band of glass with a thin post at each bay)
    float bWin = mix( bBox( bF.x, bx0, 1.0 - bx0, bW.x ), mix( 1.0, bBox( bF.x, 0.02 + 0.03 * s4, 0.98 - 0.03 * s4, bW.x ), bWide ), bWide ) * bBox( bF.y, by0, by1, bW.y ) * bHas;
    float bCover = mix( 1.0 - 2.0 * bx0, 1.0, bWide ) * ( by1 - by0 ) * mix( 1.0, 0.7, s5 ) * bAny;
    // a lighter surround to a window set in a wall, and the line of shadow under each floor
    float bFrame = clamp( bBox( bF.x, bx0 - 0.035, 1.0 - bx0 + 0.035, bW.x ) * bBox( bF.y, by0 - 0.05, by1 + 0.03, bW.y ) * bHas - bWin, 0.0, 1.0 ) * ( s1 + s5 + s6 + s8 ) * ( 1.0 - bLod );
    float bLine = bBox( bF.y, by1, by1 + 0.07, bW.y ) * ( s1 + s2 ) * ( 1.0 - bLod );
    // the ground floor: shop fronts under name boards; a glazed entrance floor
    bWin = mix( bWin, bBox( bF.x, 0.06, 0.94, bW.x ) * bBox( bF.y, 0.08, 0.66, bW.y ), g1 ); bCover = mix( bCover, 0.52, g1 );
    bWin = mix( bWin, bBox( bF.x, 0.05, 0.95, bW.x ) * bBox( bF.y, 0.03, 0.82, bW.y ), g2 ); bCover = mix( bCover, 0.70, g2 );
    float bShop = max( g1, g2 );
    bFrame *= 1.0 - bShop; bLine *= 1.0 - bShop;
    float bSh = apHash( vec2( floor( bCell.x * 0.5 ), 3.0 ) + bSeed * 57.0 );
    // (name boards and bands come in a few sober colours, not every colour there is)
    #define B_SIGN( h ) mix( mix( mix( mix( vec3( 0.26, 0.05, 0.04 ), vec3( 0.04, 0.08, 0.20 ), step( 0.24, h ) ), vec3( 0.05, 0.14, 0.08 ), step( 0.46, h ) ), vec3( 0.05, 0.05, 0.055 ), step( 0.64, h ) ), vec3( 0.50, 0.46, 0.38 ), step( 0.84, h ) )
    vec3 bHue = B_SIGN( fract( bSh * 7.0 ) );
    float bSign = g1 * bBox( bF.y, 0.70, 0.93, bW.y ) * ( 1.0 - bLod );
    // a big shop: a band of its colour round the top of the wall
    float bTopF = bY / bH;
    float bBand = g5 * bBox( bTopF, 0.70, 0.86, fwidth( bTopF ) ) * step( 0.3, fract( bSeed * 23.1 ) );
    vec3 bHue2 = B_SIGN( fract( bSeed * 7.0 ) * 0.62 ) * 1.5;
    // doors: loading doors here and there along a shed, one front door to a house
    float bLoad = g3 * step( 0.55, apHash( vec2( bCell.x, 7.0 ) + bSeed * 31.0 ) ) * bBox( bF.x, 0.14, 0.86, bW.x ) * ( 1.0 - smoothstep( - bPx.y, bPx.y, bY - min( 4.4, bH * 0.62 ) ) );
    float bFront = g4 * step( apHash( vec2( bCell.x, 5.0 ) + bSeed * 13.0 ), 0.13 ) * bBox( bF.x, 0.37, 0.63, bW.x ) * ( 1.0 - smoothstep( - bPx.y, bPx.y, bY - 2.1 ) );
    float bDoor = max( bLoad, bFront ) * ( 1.0 - bLod );
    // flats: a balcony to some columns of windows (a slab, and a rail across the lower part of the bay)
    float bBc = s8 * ( 1.0 - bGround ) * step( 0.45, apHash( vec2( bCell.x, 11.0 ) + bSeed * 3.0 ) ) * ( 1.0 - bLod );
    float bRail = bBc * bBox( bF.x, 0.07, 0.93, bW.x ) * bBox( bF.y, 0.04, 0.34, bW.y );
    float bSlab = bBc * bBox( bF.x, 0.05, 0.95, bW.x ) * ( 1.0 - smoothstep( 0.05 - bW.y, 0.05 + bW.y, bF.y ) );
    // no windows in the ground, in a gable above the eaves, or on a surface that is not a windowed wall
    float bLive = bWindowed * step( 0.12, bY ) * ( 1.0 - smoothstep( bH - 0.75, bH - 0.25, bY ) );
    bWin = mix( bWin * ( 1.0 - bDoor ) * ( 1.0 - max( bRail, bSlab ) ), bCover, bLod ) * bLive;
    bWallC = mix( bWallC, bWallC * 1.18 + 0.03, bFrame * 0.8 * bLive ) * ( 1.0 - 0.16 * bLine * bLive );
    bWallC = mix( bWallC, mix( bWallC * 0.55, bHue, step( 0.45, fract( bSh * 9.7 ) ) ), bSign * bLive );
    bWallC = mix( bWallC, bHue2, bBand * bWindowed );
    bWallC = mix( bWallC, bWallC * 0.60 + 0.02, bRail * bLive ); bWallC = mix( bWallC, vec3( 0.60 ), bSlab * 0.8 * bLive );

    // ---- glass. Seen from outside by day it is mostly the sky it reflects, not a black hole.
    vec3 bRv = reflect( normalize( vWp - cameraPosition ), normalize( vWn ) );
    vec3 bSkyR = apSky( normalize( vec3( bRv.x, abs( bRv.y ) * 0.6 + 0.10, bRv.z ) ) );
    vec3 bGlass = mix( vec3( 0.022, 0.032, 0.042 ), vec3( 0.30, 0.30, 0.285 ), mix( step( 0.82, bR ), 0.18, bLod ) * 0.6 * ( 1.0 - bShop ) * ( 1.0 - 0.8 * bWide ) );      // some blinds are down
    bGlass = mix( bGlass, bSkyR * 0.38, 0.66 * ( 1.0 - uNight ) );
    // a wall of glass: tinted panes that mirror the sky, a solid band at each floor, grey frames between
    float bSpan = mGlass * mix( 1.0 - bBox( bF.y, 0.26, 0.99, bW.y ), 0.27, bLod ) * ( 1.0 - bShop );
    vec3 bPane = mix( bTint * 0.30, bSkyR * ( 0.22 + bTint * 2.2 ), 0.78 * ( 1.0 - uNight ) );
    bGlass = mix( bGlass, mix( bPane, bTint * 0.55, bSpan * 0.55 ), mGlass );
    bWallC = mix( bWallC, vec3( 0.40, 0.41, 0.43 ) * bTex, mGlass * bWindowed );
    // a car park's decks: the shade under each floor, darker further in (higher up the opening)
    bGlass = mix( bGlass, bTint * mix( 0.34, 0.10, smoothstep( by0, by1, bF.y ) ) * ( 0.8 + 0.4 * bR ), s4 );
    vec3 bFace = mix( bWallC, bGlass, bWin );
    vec3 bDoorC = mix( vec3( 0.50 + 0.05 * sin( bY * 18.0 ) ), B_SIGN( fract( bSeed * 5.0 ) ) * 0.9 + 0.015, step( 0.5, g4 ) );
    bFace = mix( bFace, bDoorC, bDoor * bLive );

    // ---- the roof: the photograph where that is the roof itself, its own covering otherwise
    vec3 bPh = bPhoto( vWp.xz );
    // (leaves over a roof in the photograph are not the roof)
    float bVeg = smoothstep( 0.0, 0.05, bPh.g - max( bPh.r, bPh.b ) ) * ( 1.0 - smoothstep( 0.40, 0.65, dot( bPh, vec3( 0.333 ) ) ) );
    float bPw = vRoof.a * ( 1.0 - 0.9 * bVeg );
    vec3 bGen = bRoofC * ( 0.90 + 0.14 * apNoise( vLp * 0.07 ) + 0.06 * apNoise( vLp * 1.9 ) );
    // courses of tile or shingle run level along a slope
    float bSl = B_IS( bSurf, 2.0 ), bCoR = bY / 0.30, bFineR = bSl * ( 1.0 - smoothstep( 0.03, 0.12, bPx.y ) );
    float bLap = smoothstep( 0.72, 0.98, fract( bCoR ) ) * bFineR;
    bGen *= mix( 1.0, 0.92 + 0.16 * apHash( vec2( floor( bU * 12.0 + 0.5 * mod( floor( bCoR ), 2.0 ) ), floor( bCoR ) ) ), bFineR ) * ( 1.0 - 0.22 * bLap );
    vec3 bRoofCol = mix( bGen, bPh * ( 1.0 - 0.12 * bLap ), bPw );
    diffuseColor.rgb = mix( bFace, bRoofCol, bRoofy );

    // ---- after dark
    float bOn = mix( step( 1.0 - bLit, fract( bR * 7.7 + bSeed ) ), bLit, bLod ) * ( 0.45 + 0.9 * fract( bR * 3.1 ) );
    vec3 bLamp = mix( vec3( 0.78, 0.88, 1.0 ), vec3( 1.0, 0.66, 0.36 ), clamp( vCol.a + ( fract( bR * 13.3 ) - 0.5 ) * 0.5 * ( 1.0 - bLod ), 0.0, 1.0 ) );
    bOn = mix( bOn, mix( step( 0.25, fract( bR * 5.1 ) ), 0.75, bLod ) * 1.1, g1 ); bOn = mix( bOn, 0.55, g2 ); bLamp = mix( bLamp, vec3( 1.0, 0.86, 0.66 ), bShop );
    bOn = mix( bOn, 0.11, s4 ); bLamp = mix( bLamp, vec3( 1.0, 0.80, 0.52 ), s4 );
    // a lit room is brightest near its ceiling, and a whole pane of a glass wall is a big thing to light: neither is a white card
    bOn *= mix( 1.0, 0.50 + 0.50 * smoothstep( by0, by1, bF.y ), 1.0 - bLod ) * mix( 1.0, 0.62, s3 * ( 1.0 - bShop ) );
    vec3 bEm = bLamp * bWin * ( 1.0 - bSpan ) * bOn * ( 1.0 - bRoofy );`;

export const PLAIN = {
  bldg: {
    vertPars: 'attribute vec3 aBld; uniform highp sampler2D tStyle; varying vec4 vBld, vCol, vRoof, vSty; varying vec2 vLp;',
    vert: /* glsl */`
      // this corner's line of the tile's style table (four texels), and the kind of surface from the top of aBld.y
      ivec2 bAt = ivec2( int( mod( aBld.z, 64.0 ) ) * 4, int( aBld.z / 64.0 ) );
      vec4 bS2 = texelFetch( tStyle, bAt + ivec2( 2, 0 ), 0 ) * 255.0, bS3 = texelFetch( tStyle, bAt + ivec2( 3, 0 ), 0 ) * 255.0;
      float bSf = floor( aBld.y / 16384.0 );
      vCol = texelFetch( tStyle, bAt, 0 ); vRoof = texelFetch( tStyle, bAt + ivec2( 1, 0 ), 0 );
      vSty = vec4( bS2.x, bS2.y, bSf + 8.0 * bS2.z, bS2.w );
      vBld = vec4( aBld.x * 0.05, ( bS3.x + bS3.y * 256.0 ) * 0.05, ( bS3.z + bS3.w * 256.0 ) / 65535.0, ( aBld.y - bSf * 16384.0 ) / 64.0 );
      vLp = position.xz;`,
    fragPars: PARS,
    color: COLOR,
    rough: /* glsl */`
    roughnessFactor = mix( mix( mix( 0.90, 0.58, mMetal ), 0.10, bWin * ( 1.0 - s4 ) ), 0.90, bRoofy );`,
    emissive: /* glsl */`
    totalEmissiveRadiance += bEm * uNight * 1.2;`,
  },
};
