// terrain.js — the ground, anywhere on Earth: a quadtree of map tiles, each one a small height mesh with a photograph on it.
//   photo      Esri World Imagery, zoom 7 to 20 (a metre a pixel or better over most land; 12 cm in much of the
//              United States and western Europe)
//   elevation  Terrain Tiles on AWS ("terrarium"), at zoom 6, 9 and 12 only. A tile holds 256 x 256 heights and a ground
//              square is 33 x 33 points, so one height tile serves every square it covers three levels down (and at
//              zoom 12, one height every 30 m, everything below: that is as fine as most of the world was measured).
//              A flight asks for a few dozen of them, where one per ground square was over a thousand.
//   water      OpenStreetMap's water outlines, drawn into a mask by maps.js: the sea, lakes and rivers become
//              moving, reflecting water in the photo's own colour. The sea is level at 0 m; lakes keep their height.
// The tree's roots follow the aircraft, so there is ground wherever it goes. Every tile is built in metres round its
// own middle and placed by `frameAt`, so when the page moves its origin (geo.js) a tile is put back exactly by
// working its place out again; nothing is rebuilt.
// It also keeps a top-down copy of the photo around the camera (GroundBake) that building roofs read from.
import * as THREE from 'three';
import { geoToWorld, worldToGeo, frameAt, tileLon, tileLat, lonTile, latTile, tileMetres, ORIGIN } from './geo.js';
import { ATMO, patch } from './atmo.js';
import { landing, beamPars, beamLight } from './fly/lighting.js';
import { LAND_GLSL } from './land.js';
import { GRAIN, DETAIL_PARS, DETAIL, DETAIL_NORMAL } from './ground.js';
import { WAVES, WATER_PARS, WATER_WAVES, WATER_FOAM, WATER_FINAL, WATER_BODY } from './water.js';
import { despike } from './despike.js';
import { photoFetch, heightUrl, fetchTile, NET, isBlank, photoMax, SRC } from './net.js';

const ROOT_Z = 7, N = 32, DS = 256, DP = DS + 2;          // (heights are kept with a border one dot wide, the neighbours' own outermost dots: see Terrain.join)
const demLevel = (z) => (z <= 9 ? 6 : z <= 12 ? 9 : 12);      // the level a ground square's heights are read from
const FLAT = { h: new Float32Array(DP * DP), lo: 0, hi: 0 };
export const MASK_Z = [7, 10];             // the zoom levels a water mask is drawn at as a tile arrives (maps.js); tiles between and below use the nearest above
const MASK_NEAR_Z = 14;                    // and close to the camera, the level the buildings' own map tiles are at (fetched anyway): 5 m a dot
const NONE = 0, QUEUED = 1, LOADING = 2, READY = 3;
const OCEAN = 191;                         // mask value from which a spot counts as open sea (maps.js draws the sea at 255, inland water at 128)
const BLANK = Symbol('blank');             // "the source has no photograph at this zoom here": final, unlike a fetch that failed
const pause = (ms, signal) => new Promise((res, rej) => { const t = setTimeout(res, ms); signal?.addEventListener('abort', () => { clearTimeout(t); rej(Object.assign(new Error('aborted'), { name: 'AbortError' })); }, { once: true }); });

/* ------------------------------------------------------------------ elevation records */
const cv = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(DS, DS) : Object.assign(document.createElement('canvas'), { width: DS, height: DS });
const cx = cv.getContext('2d', { willReadFrequently: true });

// terrarium PNG: metres = R * 256 + G + B / 256 - 32768
async function fetchDem(url, signal) {
  let bmp;
  try {
    const r = await fetchTile(url, { signal, mode: 'cors' });
    if (!r.ok) return r.status >= 500 || r.status === 429 ? null : false;          // (false: there are none; null: lost on the way, see Terrain.owe)
    bmp = await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  } catch (e) { if (e.name === 'AbortError') throw e; return null; }
  NET.height++;
  cx.clearRect(0, 0, DS, DS); cx.drawImage(bmp, 0, 0, DS, DS); bmp.close?.();
  const d = cx.getImageData(0, 0, DS, DS).data, h = new Float32Array(DS * DS);
  let lo = Infinity, hi = -Infinity;
  for (let i = 0, p = 0; i < DS * DS; i++, p += 4) h[i] = d[p] * 256 + d[p + 1] + d[p + 2] / 256 - 32768;
  if (/\/12\//.test(url)) despike(h, DS);                  // (only at zoom 12: at 6 and 9 a dot is 240 m and more, and a jump from one to the next says nothing)
  for (const v of h) { if (v < lo) lo = v; if (v > hi) hi = v; }
  const b = new Float32Array(DP * DP);
  for (let y = 0; y < DP; y++) { const r = Math.min(Math.max(y - 1, 0), DS - 1) * DS, q = y * DP; b.set(h.subarray(r, r + DS), q + 1); b[q] = h[r]; b[q + DP - 1] = h[r + DS - 1]; }
  return { h: b, lo, hi };
}
// the height at a place in the part of a record a square covers
function heightIn(view, u, v) {
  const arr = view.rec.h, fx = (view.ox + u * view.s) * DS + 0.5, fy = (view.oy + v * view.s) * DS + 0.5, x = Math.min(Math.max(fx | 0, 0), DS), y = Math.min(Math.max(fy | 0, 0), DS), tx = fx - x, ty = fy - y, i = y * DP + x;
  return (arr[i] * (1 - tx) + arr[i + 1] * tx) * (1 - ty) + (arr[i + DP] * (1 - tx) + arr[i + DP + 1] * tx) * ty;
}

// a water mask as the graphics card reads it; its blurred levels say how far off the nearest land is
function maskRecord(mask, size) {
  const tex = new THREE.DataTexture(mask, size, size, THREE.RedFormat, THREE.UnsignedByteType);
  tex.minFilter = THREE.LinearMipmapLinearFilter; tex.magFilter = THREE.LinearFilter; tex.generateMipmaps = true;
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping; tex.needsUpdate = true;
  return { mask, size, tex };
}
const DRY = maskRecord(new Uint8Array(16), 4);

// bilinear lookup through a view {rec, ox, oy, s} (the part of a record a tile covers)
function sample(view, u, v, arr, S = DS) {
  const fx = Math.min(Math.max((view.ox + u * view.s) * S - 0.5, 0), S - 1.001), fy = Math.min(Math.max((view.oy + v * view.s) * S - 0.5, 0), S - 1.001);
  const x = fx | 0, y = fy | 0, tx = fx - x, ty = fy - y, i = y * S + x;
  return (arr[i] * (1 - tx) + arr[i + 1] * tx) * (1 - ty) + (arr[i + S] * (1 - tx) + arr[i + S + 1] * tx) * ty;
}
const wet = (view, u, v) => sample(view, u, v, view.rec.mask, view.rec.size);
const half = (v, x, y) => ({ rec: v.rec, s: v.s / 2, ox: v.ox + (x & 1) * v.s / 2, oy: v.oy + (y & 1) * v.s / 2 });

// true when the part of a mask a tile covers is all open sea
function allSea(view) {
  const S = view.rec.size, m = view.rec.mask, x0 = Math.floor(view.ox * S), y0 = Math.floor(view.oy * S), n = Math.max(Math.ceil(view.s * S), 1);
  if (view.rec === DRY) return false;
  for (let j = y0; j < Math.min(y0 + n, S); j++) for (let i = x0; i < Math.min(x0 + n, S); i++) if (m[j * S + i] < 250) return false;
  return true;
}

/* ------------------------------------------------------------------ ground material */
const GROUND_ = {
  // Which part of which photograph and which water mask a square shows comes with its mesh (aTileP, aTileM), so
  // every square is drawn with the one material: see Terrain's constructor.
  vertPars: /* glsl */`
    attribute vec4 aTileP; attribute vec4 aTileM; flat varying vec4 vPhotoST; flat varying vec3 vMaskST; varying vec2 vGuv;`,
  vert: /* glsl */`
    vPhotoST = aTileP; vMaskST = aTileM.xyz; vGuv = uv;`,
  fragPars: /* glsl */`
    flat varying vec4 vPhotoST; flat varying vec3 vMaskST; varying vec2 vGuv;
    ${beamPars}
    uniform sampler2D tPhoto; uniform sampler2D tMask; uniform vec2 uShift;
    // Is it the sea's floor that a photograph shows through the water (a reef, a sand bank), or only the haze of the day it
    // was taken? At sea the photographs are patched together from many days with straight cuts, and a hazy one beside a
    // clear one stood on the open sea as a pale sheet with a dark corner in it. A lit floor is a full turquoise, or a
    // pale one far brighter than haze is.
    float apBottom( vec3 c ) {
      float t = max( c.g, c.b ), f = ( t - c.r ) / max( t, 0.004 ), l = dot( c, vec3( 0.30, 0.55, 0.15 ) );
      return max( smoothstep( 0.75, 0.92, f ) * smoothstep( 0.06, 0.16, l ), smoothstep( 0.42, 0.60, f ) * smoothstep( 0.17, 0.26, l ) );
    }`,
  map: /* glsl */`
    vec2 gUv = vGuv * vPhotoST.x + vPhotoST.yz;
    vec4 sampledDiffuseColor = texture2D( tPhoto, gUv );
    float gDist = length( vWp - cameraPosition );
    vec2 gq = vWp.xz + uShift;                                   // ground metres that stay put when the page moves its origin
    const vec3 gW = vec3( 0.30, 0.55, 0.15 );
    // Close up a metre of photo is stretched over many screen pixels. Sharpen it against its own neighbours so
    // kerbs, lane lines and field edges keep an edge instead of melting: where neighbouring texels really differ
    // the blend between them is snapped to one side or the other.
    float gSharp = 1.0 - smoothstep( 60.0, 260.0, gDist );
    if ( gSharp > 0.0 ) {
      const vec2 gT = vec2( 1.0 / 256.0, 0.0 );
      float gM = dot( sampledDiffuseColor.rgb, gW );
      float gA = dot( texture2D( tPhoto, gUv + gT.xy ).rgb, gW ), gB = dot( texture2D( tPhoto, gUv - gT.xy ).rgb, gW );
      float gC = dot( texture2D( tPhoto, gUv + gT.yx ).rgb, gW ), gD = dot( texture2D( tPhoto, gUv - gT.yx ).rgb, gW );
      float gLo = min( gM, min( min( gA, gB ), min( gC, gD ) ) ), gHi = max( gM, max( max( gA, gB ), max( gC, gD ) ) );
      float gEdge = smoothstep( 0.05, 0.16, gHi - gLo );
      float gNew = mix( gLo, gHi, smoothstep( 0.30, 0.70, ( gM - gLo ) / max( gHi - gLo, 1e-4 ) ) );
      sampledDiffuseColor.rgb *= mix( 1.0, gNew / max( gM, 1e-3 ), gEdge * gSharp );
    }
    // The coarse photographs (zoom 11 and up from there) come from another set than the fine ones: one deep, warm summer
    // picture of the world, where the fine ones are paler and bluer. Side by side they made squares: red-brown hills round
    // a sand-coloured plain. The coarse ones are printed as the fine ones are (measured over 90 places round the world).
    sampledDiffuseColor.rgb = mix( sampledDiffuseColor.rgb, vec3( 0.044, 0.054, 0.034 ) + sampledDiffuseColor.rgb * vec3( 0.58, 0.72, 0.98 ), vPhotoST.w );
    // Every photograph was taken down through the air, and has that air's blue in it, worst where the ground is dark. It
    // is put back in by the air of the scene (atmo.js), so it is taken out here: a wood is green again, not blue-grey.
    { vec3 gC = sampledDiffuseColor.rgb; float gH = min( 0.55 * min( gC.b, min( gC.g, gC.r * 1.6 ) ), 0.020 ); gC = max( gC - vec3( 0.42, 0.62, 1.0 ) * ( gH * ( 1.0 - uNight ) ), 0.0 ); float gY = dot( gC, gW ); sampledDiffuseColor.rgb = max( mix( vec3( gY ), gC, min( mix( 1.10, 0.86, smoothstep( 7000.0, 40000.0, gDist ) ), 1.10 - 0.24 * smoothstep( 0.10, 0.42, gC.r - gC.b ) ) ), 0.0 ) * 1.06; }          // (red sand and rock are strong enough as they were taken)
    // (colours pale with distance before the air is laid over them: red ground under blue air came out violet)
    diffuseColor *= sampledDiffuseColor;
    vec3 gPhoto = diffuseColor.rgb;
    vec2 gMuv = vGuv * vMaskST.x + vMaskST.yz;
    float gMask = texture2D( tMask, gMuv ).r;
    float gLum = dot( gPhoto, gW );
    // Water is where the map says it is. What stands out from the water round it in the photograph (a ship, a
    // wake, a pier, a bridge deck) is left as photographed; the rest becomes moving water in the photo's own colour:
    // a turquoise lagoon stays turquoise and a muddy river stays brown.
    vec3 gWide = texture2D( tPhoto, gUv, 4.0 ).rgb;
    float gOpen = smoothstep( 0.86, 0.99, texture2D( tMask, gMuv, 4.0 ).r );
    float gStands = smoothstep( 0.07, 0.16, STANDS - dot( gWide, gW ) );
    float gWater = smoothstep( 0.22, 0.40, gMask ) * ( 1.0 - gStands * ( 1.0 - 0.6 * gOpen ) );
    // (shade was photographed blue, and is lit by the blue sky here a second time: under trees that came out navy)
    gPhoto.b -= max( gPhoto.b - 0.92 * max( gPhoto.r, gPhoto.g ), 0.0 ) * mix( 0.30, 0.86, smoothstep( 0.30, 0.12, gPhoto.b ) ) * ( 1.0 - gWater );
    vec3 gTint = mix( gWide, vec3( dot( gWide, gW ) ) * vec3( 0.55, 0.85, 1.0 ), 0.35 );
    // (the open sea takes little of it where it is only haze: see apBottom)
    vec3 gDeep = mix( vec3( 0.010, 0.032, 0.040 ), gTint * 0.62, 0.55 - gOpen * mix( 0.47, 0.25, apBottom( gWide ) ) );
    diffuseColor.rgb = mix( gPhoto, gDeep, gWater );
    // fine grain close up, so the photo does not read as a smear from a few metres
    float gNear = ( 1.0 - smoothstep( 30.0, 320.0, gDist ) ) * ( 1.0 - gWater );
    float gGrain = apNoise( gq * 3.1 ) * 0.35 + apNoise( gq * 13.0 ) * 0.35 + apNoise( gq * 47.0 ) * 0.30;
    diffuseColor.rgb *= 1.0 + ( gGrain - 0.5 ) * 0.13 * gNear;`,
  rough: /* glsl */`
    // Water: glassy close to, where each wave is seen; from far off and high up the waves are smaller than a pixel
    // and what is left of them is a broad soft sheen, wider and dimmer the rougher the sea.
    roughnessFactor = mix( 0.95, mix( 0.06 + 0.07 * uSea, 0.33 + 0.15 * uSea, smoothstep( 250.0, 6000.0, gDist ) ), gWater );`,
  // (tarmac and grey rock stand wet; whatever has a colour, grass, crops, earth, lets it through)
  wet: '( 1.0 - gWater )', soak: '( 1.0 - 0.78 * smoothstep( 0.10, 0.24, 1.0 - min( gPhoto.r, min( gPhoto.g, gPhoto.b ) ) / max( max( gPhoto.r, max( gPhoto.g, gPhoto.b ) ), 0.01 ) ) )', snowed: '( 0.72 + 0.28 * smoothstep( 0.08, 0.32, gLum ) )',
  normal: /* glsl */`
    if ( gWater > 0.01 ) {
      vec2 wq = gq; float wt = uTime;
      vec2 e = vec2( 0.45, 0.0 );
      #define W_H( p ) ( apFbm( ( p ) * 0.085 + vec2( wt * 0.21, wt * 0.13 ) ) + 0.45 * apFbm( ( p ) * 0.41 - vec2( wt * 0.37, - wt * 0.19 ) ) )
      float w0 = W_H( wq ), wx = W_H( wq + e.xy ), wz = W_H( wq + e.yx );
      float wAmp = ( 0.75 + 1.1 * uSea ) / ( 1.0 + gDist * 0.0011 );
      vec3 wn = normalize( vec3( ( w0 - wx ) * wAmp, 1.0, ( w0 - wz ) * wAmp ) );
      // White horses. From about 6 m/s of wind the tallest crests break: foam on the crest itself (the same waves
      // the light is worked out on, so it sits where a crest is seen), ragged, a few metres long, more of them in
      // the gusts; and where a crest broke a few seconds ago, a paler patch of spent foam that thins and goes.
      // Only as far off as one crest can be told from the next: beyond that they are too few to change the colour.
      float wWind = smoothstep( 0.42, 1.0, uSea );
      if ( wWind > 0.0 && gDist < 6000.0 ) {
        float wPx = length( fwidth( wq ) ), wSeen = ( 1.0 - smoothstep( 0.8, 2.4, wPx ) ) * gWater;
        if ( wSeen > 0.0 ) {
          float wGust = apNoise( wq * 0.0042 + vec2( wt * 0.011, - wt * 0.007 ) );
          // foam is lace, not paint: whole only along the very top of the crest, and holes and strings everywhere else
          float wLace = apFbm( wq * 1.25 + vec2( wt * 0.33, wt * 0.09 ) ), wRag = wLace * 0.7 + apNoise( wq * 7.3 - vec2( 0.0, wt * 0.8 ) ) * 0.3;
          float wTh = mix( 1.10, 0.95, wWind ) - 0.09 * ( wGust - 0.5 ), wOver = w0 + 0.24 * ( wLace - 0.47 ) - wTh;
          float wFoam = smoothstep( 0.0, 0.05, wOver ) * smoothstep( 0.34, 0.54, wRag + 1.6 * wOver );
          float wNow = wt; wt -= 3.2; float wWas = W_H( wq ); wt = wNow;
          float wSpent = smoothstep( - 0.03, 0.09, wWas + 0.24 * ( wLace - 0.47 ) - wTh ) * smoothstep( 0.30, 0.62, wRag ) * 0.7;
          diffuseColor.rgb = mix( diffuseColor.rgb, mix( diffuseColor.rgb, vec3( 0.46, 0.62, 0.64 ), 0.55 ), wSpent * wSeen * ( 1.0 - wFoam ) );
          diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.74, 0.78, 0.80 ), wFoam * wSeen );
          roughnessFactor = mix( roughnessFactor, 1.0, max( wFoam, 0.5 * wSpent ) * wSeen );
          wn = normalize( mix( wn, vec3( 0.0, 1.0, 0.0 ), 0.7 * wFoam * wSeen ) );
        }
      }
      normal = normalize( mix( normal, normalize( ( viewMatrix * vec4( wn, 0.0 ) ).xyz ), gWater ) );
    }`,
  // after dark: lit streets and yards show as a dim warm copy of the photo, strongest where it is pale (roads, roofs, paving);
  // not from far off, where it would set bare desert aglow
  emissive: /* glsl */`
    ${beamLight}
    totalEmissiveRadiance += gPhoto * vec3( 1.0, 0.74, 0.46 ) * ( 0.055 * uNight ) * ( 1.0 - gWater ) * smoothstep( 0.05, 0.35, gLum ) * ( 1.0 - 0.9 * smoothstep( 9000.0, 45000.0, gDist ) );`,
  final: /* glsl */`
    if ( uBake > 0.5 ) gl_FragColor = vec4( gPhoto, 1.0 );`,
};
// (what stands out of the water is judged on the lighter tiers by the one dot of the photograph, on the others over a few: a photographed sea has bright crests)
// (and the sun on the water is held back and whitened as on the others: see wGl in water.js)
const GROUND = { ...GROUND_, map: GROUND_.map.replace('STANDS', 'gLum'), final: /* glsl */`
    if ( gWater > 0.01 && uBake < 0.5 ) {
      vec3 wGl = reflectedLight.directSpecular; float wM = max( wGl.r, max( wGl.g, wGl.b ) );
      if ( wM > 0.2 ) {
        float wFl = ( 1.0 - gOpen ) * smoothstep( 300.0, 3000.0, gDist ), wCap = mix( 2.4, 1.3, wFl );
        vec3 wTo = mix( wGl, vec3( dot( wGl, gW ) ), 0.95 * smoothstep( 0.2, 2.5, wM ) * smoothstep( 0.05, 0.26, uSunDir.y ) ) * wCap / ( wCap + wM );
        if ( wFl > 0.0 ) wTo *= mix( 1.0, 0.45 + 0.95 * smoothstep( 0.22, 0.78, 0.6 * apNoise( mat2( 0.79, 0.61, - 0.61, 0.79 ) * gq * 0.00093 ) + 0.4 * apNoise( mat2( 0.42, 0.91, - 0.91, 0.42 ) * gq * 0.0037 ) ), wFl );
        gl_FragColor.rgb += ( wTo - wGl ) * gWater * smoothstep( 0.2, 0.6, wM );
      }
    }` + GROUND_.final };
const BARE = { ...GROUND, final: GROUND_.final, map: /* glsl */`
    float gDist = length( vWp - cameraPosition ); vec2 gq = vWp.xz + uShift; float gLum = 0.0;
    vec2 gMuv = vGuv * vMaskST.x + vMaskST.yz; float gMask = texture2D( tMask, gMuv ).r;          // (gMuv: the sea of the finer kinds reads it too)
    float gWater = smoothstep( 0.22, 0.40, gMask );
    // Soft field boundaries and fine grass for squares with no aerial image.
    // Use continuous ground metres so a change of tile level is invisible.
    vec2 farm = mat2(0.940, -0.341, 0.341, 0.940) * gq;
    float meadow = apFbm(gq * 0.00147);
    vec2 parcels = farm / vec2(417.0, 288.0) + (meadow - 0.5)*0.18;
    vec2 seg = floor(parcels);
    float crop = apNoise(seg * 3.48 + 0.7);
    vec2 m = min(fract(parcels), 1.0-fract(parcels));
    float verge = smoothstep(0.002, 0.013, min(m.x,m.y));
    float farField = 1.0-smoothstep(3800.0, 16000.0, gDist);
    vec3 turf = mix(vec3(.072,.091,.046), vec3(.171,.148,.089), smoothstep(.16,.80,meadow));
    turf *= 1.0 + ((crop - 0.5)*0.43 - (1.0-verge)*0.19) * farField;
    turf *= 0.77 + apNoise(gq * 0.035) * 0.23 + apNoise(gq * .49) * 0.23;
    vec3 gPhoto = mix(turf, vec3(0.010,0.032,0.040), gWater);
    gLum = dot(gPhoto,vec3(.3,.55,.15));
    diffuseColor.rgb = gPhoto;` };

// The two heavier tiers: the same ground with the grain of what it is made of (ground.js) and a real sea (water.js).
const FINE_WATER = `
      diffuseColor.rgb = mix( diffuseColor.rgb, mix( gDeepOwn, gSea, gBig * ( 1.0 - gGlows ) ), gWater );
      float gDamp = smoothstep( 0.03, 0.22, gMask ) * ( 1.0 - gWater ); diffuseColor.rgb *= 1.0 - 0.42 * gDamp;`;
const fineOf = (G, photo) => ({ ...G,
  fragPars: G.fragPars + LAND_GLSL + WATER_PARS + (photo ? DETAIL_PARS : ''),
  map: G.map.replace(/\/\/ fine grain close up[^]*?gNear;/, '') + (photo ? `            // (the plain grain gives way to the real one)
    float gTexel = length( dFdx( gq ) ) / max( length( dFdx( gUv ) * vec2( textureSize( tPhoto, 0 ) ) ), 1e-5 );
    ${DETAIL}
    { ${WATER_BODY}
      // (close to land any tint will do, as the shallows are there; further out it has to be a floor: apBottom)
      vec3 gBott = texture2D( tPhoto, gUv, 2.2 ).rgb; float gT0 = max( gBott.g, gBott.b ), gGlows = mix( apBottom( gBott ), smoothstep( 0.18, 0.42, ( gT0 - gBott.r ) / max( gT0, 0.004 ) ) * smoothstep( 0.06, 0.16, dot( gBott, gW ) ), max( gNigh, 1.0 - gBig ) ); vec3 gDeepOwn = mix( gDeep, gBott * 0.72, gGlows );` : `
    float gOpen = 1.0; { ${WATER_BODY}
      float gGlows = 0.0; vec3 gDeepOwn = vec3( 0.010, 0.032, 0.040 );`) + FINE_WATER + '\n    }' + WATER_WAVES,
  rough: 'roughnessFactor = 0.95;' + (photo ? ' roughnessFactor = mix( 0.95, 0.80, gPave * gFine );' : '') + ' roughnessFactor = mix( roughnessFactor, 0.45, 0.8 * smoothstep( 0.03, 0.22, gMask ) * ( 1.0 - gWater ) * ( 1.0 - smoothstep( 600.0, 2500.0, gDist ) ) );',      // (the wet strip along a shore, near by only: from far off it is one dot of the picture wide, and shone round every lake and all along the thin rivers)
  normal: (photo ? DETAIL_NORMAL : '') + WATER_FOAM,
  final: WATER_FINAL + GROUND_.final });

/* ------------------------------------------------------------------ the grid every square shares */
// Every square has the same triangles and the same 0-to-1 coordinates across it, skirt included: one copy of each
// is on the graphics card for all of them. Only the heights (and the normals from them) are a square's own.
const V = (N + 1) * (N + 1), TOTAL = V + 4 * (N + 1);
const GRID = (() => {
  const uv = new Float32Array(TOTAL * 2), idx = new Uint16Array((N * N + 4 * N) * 6), from = new Uint16Array(4 * (N + 1));
  let q = 0;
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) { const k = j * (N + 1) + i; uv[k * 2] = i / N; uv[k * 2 + 1] = j / N; }
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const a = j * (N + 1) + i, b = a + 1, d = a + N + 1, e = d + 1;
    idx[q++] = a; idx[q++] = d; idx[q++] = b; idx[q++] = b; idx[q++] = d; idx[q++] = e;
  }
  const tris = q;                                 // the indices before this are the surface; after, the skirt
  // skirts hide the cracks between neighbours of different detail: each edge point again, lower
  const strips = [
    (i) => i,                                   // north
    (i) => N * (N + 1) + (N - i),               // south
    (i) => (N - i) * (N + 1),                   // west
    (i) => i * (N + 1) + N,                     // east
  ];
  let s = V;
  for (const f of strips) {
    for (let i = 0; i <= N; i++) { const k = f(i); from[s - V + i] = k; uv[(s + i) * 2] = uv[k * 2]; uv[(s + i) * 2 + 1] = uv[k * 2 + 1]; }
    for (let i = 0; i < N; i++) { const a = f(i), b = f(i + 1), sa = s + i, sb = s + i + 1; idx[q++] = a; idx[q++] = b; idx[q++] = sa; idx[q++] = b; idx[q++] = sb; idx[q++] = sa; }
    s += N + 1;
  }
  return { uv: new THREE.BufferAttribute(uv, 2), index: new THREE.BufferAttribute(idx, 1), idx, from, tris };
})();
// The renderer hands each mesh's three matrices to the card through setters written to serve every kind of value,
// and written that way the browser's engine makes a throwaway object of every number they copy: with 600 squares
// a frame at 160 frames a second that was 50 MB a second, cleared out three times a second. These two do the
// same job for a matrix and nothing else, and make nothing. `quick` puts them on a shader's three matrices.
const _m4 = new Float32Array(16), _m3 = new Float32Array(9);
function setM4(gl, v) {
  const e = v.elements, c = this.kept || (this.kept = new Float64Array(16).fill(NaN));
  let same = true;
  for (let i = 0; i < 16; i++) if (c[i] !== e[i]) { same = false; break; }
  if (same) return;
  for (let i = 0; i < 16; i++) { c[i] = e[i]; _m4[i] = e[i]; }
  gl.uniformMatrix4fv(this.addr, false, _m4);
}
function setM3(gl, v) {
  const e = v.elements, c = this.kept || (this.kept = new Float64Array(9).fill(NaN));
  let same = true;
  for (let i = 0; i < 9; i++) if (c[i] !== e[i]) { same = false; break; }
  if (same) return;
  for (let i = 0; i < 9; i++) { c[i] = e[i]; _m3[i] = e[i]; }
  gl.uniformMatrix3fv(this.addr, false, _m3);
}
export function quick(gl, map) {
  for (const k of ['modelViewMatrix', 'modelMatrix', 'normalMatrix']) {
    const u = map[k]; if (!u || u.kept) continue;
    if (u.type === gl.FLOAT_MAT4) u.setValue = setM4; else if (u.type === gl.FLOAT_MAT3) u.setValue = setM3;
  }
}
function freeArray() { this.array = null; }       // a square's heights are not needed here once they are on the card
// true when a water mask has open sea in it (ground under open sea is drawn level at 0 m, so its squares change shape)
function hasSea(rec) {
  if (rec.sea !== undefined) return rec.sea;
  const m = rec.mask, S = rec.size, st = S > 512 ? 2 : 1;
  for (let j = 0; j < S; j += st) for (let i = 0, p = j * S; i < S; i += st) if (m[p + i] >= OCEAN) return (rec.sea = true);
  return (rec.sea = false);
}

/* ------------------------------------------------------------------ the shore */
// Open sea lies level at 0 m and the ground beside it has its own height. A corner of the grid knows only the one or the
// other, so wherever land stands up out of the sea (an ice front 40 m high) the edge followed the grid, in square steps.
// Now the ground comes down to the water over 24 m, or 1.2 cells where a cell is large, by how much of what lies round a
// corner is sea: that changes evenly along a shore however it runs across the grid. A corner next to one in the sea is
// kept lower still, or the water would climb the coast in teeth between the two. Land too narrow for that (an island, a
// headland, seen from far off) keeps the height of its crest. This gives each corner's share of its height, 0 at the
// water to 1 inland, or null where there is no shore. up: for a square with one of the sharp masks (MASK_NEAR_Z), the
// coarser mask it lies in. Along its rim that one alone counts: the squares beside it have it too, sharp or not, and
// what one side cannot know of the other would be a step in the ground, or a gap to look through.
const SHK = 48, SHN = N + 7, _sa = new Float32Array((SHK + 13) ** 2), _sb = new Float32Array(_sa.length), _sc = new Float32Array(_sa.length), _sx = new Float32Array(SHK + 13), _sy = new Float32Array(SHK + 13);
const _sf = new Uint8Array(SHN * SHN), _sw = new Float32Array(SHN * SHN), _sm = new Float32Array(SHN * SHN), _sn = new Float32Array(SHN * SHN);
function shoreShare(view, size, X, Y, up = null) {
  const c = shareIn(view, size, X, Y, !up), E = 1e-9, L = view.ox < E, R = view.ox + view.s > 1 - E, T = view.oy < E, D = view.oy + view.s > 1 - E; if (!up || !(L || R || T || D)) return c;
  const a = shareIn(up, size, X, Y, true); if (!a && !c) return null;
  const o = new Float32Array((N + 1) * (N + 1));
  for (let j = 0, q = 0; j <= N; j++) for (let i = 0; i <= N; i++, q++) { const t = Math.min((L ? i : 3) / 3, (R ? N - i : 3) / 3, (T ? j : 3) / 3, (D ? N - j : 3) / 3, 1), e = a ? a[q] : 1; o[q] = e + ((c ? c[q] : 1) - e) * t; }
  return o;
}
function shareIn(view, size, X, Y, rims) {
  const rec = view.rec, cell = size / N; if (cell > 700 || !hasSea(rec)) return null;
  const far = cell > 14, W = cell > 11 ? 2 : 3, reach = Math.max(1.2 * cell, 24), K = Math.max(Math.min(Math.floor(W * size / reach), SHK), 1), G = far ? 2 : 0, e = W + (far ? 3 : 0), M = K + 1 + 2 * e;       // K: looks across the square; W: looks to each side that count for a corner; G: corners past the edge that count for its crest
  const S = rec.size, m = rec.mask, h = view.s * S / K, x0 = view.ox * S - e * h, y0 = view.oy * S - e * h, x1 = x0 + (M - 1) * h, y1 = y0 + (M - 1) * h;
  const at = (x, y) => m[Math.min(Math.max(y | 0, 0), S - 1) * S + Math.min(Math.max(x | 0, 0), S - 1)];
  // both, sea and land, somewhere near?
  let sea = false, land = false; const a0 = Math.max(Math.floor(x0), 0), a1 = Math.min(Math.ceil(x1), S), b0 = Math.max(Math.floor(y0), 0), b1 = Math.min(Math.ceil(y1), S), st = Math.max(Math.floor((a1 - a0) / 48), 1);
  for (let j = b0; j < b1 && !(sea && land); j += st) for (let i = a0; i < a1; i += st) if (m[j * S + i] >= OCEAN) sea = true; else land = true;
  if (!sea || !land) return null;
  const A = _sa, B = _sb, C = _sc, k2 = 0.5 / W;
  // (every row of looks is shifted a little against the next, and every column: on a shore that runs almost along the
  // grid a whole row would else turn from land to sea at once. The shift goes by the place, so the next square has the same.)
  for (let i = 0; i < M; i++) { const a = (X * K + i - e) * 0.6180339887, b = (Y * K + i - e) * 0.6180339887; _sy[i] = (a - Math.floor(a) - 0.5) * h; _sx[i] = (b - Math.floor(b) - 0.5) * h; }
  for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) { const g = at(x0 + i * h + _sx[j], y0 + j * h + _sy[i]); A[j * M + i] = g <= 128 ? 0 : (g - 128) / 127; }
  // the mean over a box round each look: along the rows into B, then down the columns into C (each sum from the one before it)
  const mean = (F, p, d) => { let t = (F[p - W * d] + F[p + W * d]) * 0.5; for (let q = 1 - W; q < W; q++) t += F[p + q * d]; return t; };
  for (let j = 0; j < M; j++) { let p = j * M + W, t = mean(A, p, 1); B[p] = t * k2; for (const z = p + M - 1 - 2 * W; p < z; p++) { t += (A[p + W] + A[p + W + 1] - A[p - W] - A[p - W + 1]) * 0.5; B[p + 1] = t * k2; } }
  for (let i = W; i < M - W; i++) { let p = W * M + i, t = mean(B, p, M); C[p] = t * k2; for (let j = W; j < M - 1 - W; j++, p += M) { t += (B[p + W * M] + B[p + W * M + M] - B[p - W * M] - B[p - W * M + M]) * 0.5; C[p + M] = t * k2; } }
  const E = 1e-9, L = rims && view.ox < E, R = rims && view.ox + view.s > 1 - E, T = rims && view.oy < E, D = rims && view.oy + view.s > 1 - E;
  if (L || R || T || D) {
    if (L) rimSea(m, S, 0, S, 1, view.oy * S, h, K, _rl); if (R) rimSea(m, S, S - 1, S, -1, view.oy * S, h, K, _rr);
    if (T) rimSea(m, S, 0, 1, S, view.ox * S, h, K, _rt); if (D) rimSea(m, S, (S - 1) * S, 1, -S, view.ox * S, h, K, _rd);
    for (let j = 0; j <= K; j++) for (let i = 0; i <= K; i++) {
      const fx = Math.min(L ? i / W : 1, R ? (K - i) / W : 1, 1), fy = Math.min(T ? j / W : 1, D ? (K - j) / W : 1, 1); if (fx >= 1 && fy >= 1) continue;
      const l = L && i < K - i || !R, t = T && j < K - j || !D, g = Math.max(m[(t ? 0 : S - 1) * S + (l ? 0 : S - 1)] - 128, 0) / 127, col = (l ? _rl : _rr)[j], row = (t ? _rt : _rd)[i], p = (j + e) * M + i + e; let v = C[p];
      if (fx < 1) v += ((fy < 1 ? g + (col - g) * fy : col) - v) * (1 - fx);
      if (fy < 1) v += ((fx < 1 ? g + (row - g) * fx : row) - v) * (1 - fy);
      C[p] = v;
    }
  }
  // which corners are in the sea (as build() asks it), one more on each side than are needed below
  const F = _sf, w0 = 2 - G;
  for (let j = w0; j < SHN - w0; j++) for (let i = w0; i < SHN - w0; i++) {
    const u = (i - 3) / N, v = (j - 3) / N, x = (view.ox + u * view.s) * S, y = (view.oy + v * view.s) * S;
    F[j * SHN + i] = (x >= 0 && y >= 0 && x <= S && y <= S ? wet(view, u, v) : at(x, y)) >= OCEAN ? 1 : 0;
  }
  const w1 = 3 - G, Q = _sw, kn = K / N, low = (p, i, j) => !(L && i === 3 || R && i === N + 3 || T && j === 3 || D && j === N + 3) && (F[p - 1] | F[p + 1] | F[p - SHN] | F[p + SHN] | F[p - SHN + 1] | F[p + SHN - 1]);
  for (let j = w1; j < SHN - w1; j++) for (let i = w1; i < SHN - w1; i++) {
    const p = j * SHN + i; if (F[p]) { Q[p] = 0; continue; }
    const fx = (i - 3) * kn + e, fy = (j - 3) * kn + e, x = fx | 0, y = fy | 0, tx = fx - x, ty = fy - y, q = y * M + x;
    const v = Math.max((C[q] * (1 - tx) + C[q + 1] * tx) * (1 - ty) + (C[q + M] * (1 - tx) + C[q + M + 1] * tx) * ty, 0), t = Math.max(1 - v / 0.36, 0) * (low(p, i, j) ? 0.6 : 1), a = Math.max(1 - v, 0.05);
    Q[p] = t * t * (3 - 2 * t) + (far ? 0.004 * a * a * a * a : 0);
  }
  const c = new Float32Array((N + 1) * (N + 1));
  if (!far) { for (let j = 0, q = 0; j <= N; j++) for (let i = 0; i <= N; i++) c[q++] = Q[(j + 3) * SHN + i + 3]; return c; }
  // the crest: the highest share within two corners, over land only (and round it a broad back, not a spike: the power below)
  const best = (I, O, g) => { for (let j = g; j < SHN - g; j++) for (let i = g; i < SHN - g; i++) { const p = j * SHN + i; O[p] = F[p] ? 0 : Math.max(I[p], I[p - 1], I[p + 1], I[p - SHN], I[p + SHN], I[p - SHN - 1], I[p - SHN + 1], I[p + SHN - 1], I[p + SHN + 1]); } };
  best(Q, _sm, 2); best(_sm, _sn, 3); const keep = Math.min((cell - 14) / 6, 1);
  for (let j = 0, q = 0; j <= N; j++) for (let i = 0; i <= N; i++) { const p = (j + 3) * SHN + i + 3; const top = Math.min(_sn[p], 1), r = F[p] ? 0 : Math.min(Q[p] / (1 + (top - 1) * keep), 1); c[q++] = r > 0 ? r ** (1 - (1 - top) * keep * 0.7) : 0; }
  return c;
}
// The share of sea along one rim of a mask (from pixel k, every f pixels), for each of the K steps of h pixels from o on.
// Counted over ten steps: a shore that runs nearly along the rim is soon far off it. The two masks end half a
// pixel short of the rim on either side, which moves such a shore by several, so both are carried on to the rim itself.
const RIM = 5, _rp = new Float32Array(4096), _rl = new Float32Array(SHK + 1), _rr = new Float32Array(SHK + 1), _rt = new Float32Array(SHK + 1), _rd = new Float32Array(SHK + 1);
function rimSea(m, S, k, f, back, o, h, K, out) {
  const lo = Math.floor(o - RIM * h), n = Math.min(Math.ceil(o + (K + RIM) * h) - lo, 4095);
  for (let i = 0; i < n; i++) { const q = lo + i, p = k + (q < 0 ? 0 : q >= S ? S - 1 : q) * f; _rp[i + 1] = _rp[i] + (1.5 * Math.max(m[p], 128) - 0.5 * Math.max(m[p + back], 128) - 128) / 127; }
  const sum = (x) => { const i = Math.min(x | 0, n - 1); return _rp[i] + (_rp[i + 1] - _rp[i]) * (x - i); };
  for (let i = 0; i <= K; i++) { const x = o + i * h - lo; out[i] = (sum(x + RIM * h) - sum(x - RIM * h)) / (2 * RIM * h); }
}
// a value between the corners of a square n steps across
function grid(c, n, u, v) {
  const fx = Math.min(Math.max(u, 0), 1) * n, fy = Math.min(Math.max(v, 0), 1) * n, x = Math.min(fx | 0, n - 1), y = Math.min(fy | 0, n - 1), tx = fx - x, ty = fy - y, i = y * (n + 1) + x;
  return (c[i] * (1 - tx) + c[i + 1] * tx) * (1 - ty) + (c[i + n + 1] * (1 - tx) + c[i + n + 2] * tx) * ty;
}

/* ------------------------------------------------------------------ quadtree */
const _F = new THREE.Matrix4(), _I = new THREE.Matrix4(), _v = new THREE.Vector3();
// distance from a point to a box (nil inside it)
function boxDist(b, p) {
  const a = b.min, c = b.max;
  const x = p.x < a.x ? a.x - p.x : p.x > c.x ? p.x - c.x : 0, y = p.y < a.y ? a.y - p.y : p.y > c.y ? p.y - c.y : 0, z = p.z < a.z ? a.z - p.z : p.z > c.z ? p.z - c.z : 0;
  return Math.sqrt(x * x + y * y + z * z);
}
class Node {
  constructor(z, x, y, parent) {
    this.z = z; this.x = x; this.y = y; this.parent = parent; this.children = null;
    this.state = NONE; this.mesh = null; this.dem = null; this.wat = null; this.share = null; this.tex = null; this.glTex = null; this.glMask = null; this.ownsTex = false; this.ownsDem = false; this.ownsWat = false;
    this.seen = 0; this.shown = 0; this.pri = 0; this.abort = null; this.masking = false;
    this.sea = this.sunk = false; // taken for open sea when it was loaded, so it has neither photograph nor heights; and by the finer outline that came since there is land in it: to be loaded again
    this.lent = false;            // its own heights did not arrive: it stands on the coarser ones from above, or on none (see Terrain.owe)
    this.bare = false;            // no photograph of its own and none to be had (open sea, or sharper than the source goes here)
    this.miss = 0; this.missed = 0; this.fixing = false;      // its photograph failed to arrive: the frame to ask again at, and how often that has happened
    this.lon0 = tileLon(x, z); this.lon1 = tileLon(x + 1, z); this.lat1 = tileLat(y, z); this.lat0 = tileLat(y + 1, z);
    this.latC = (this.lat0 + this.lat1) / 2; this.lonC = (this.lon0 + this.lon1) / 2;
    this.size = tileMetres(z, this.latC);
    // lowest and highest ground, as far as is known before its own heights arrive
    this.lo = parent ? parent.lo - 40 : -450; this.hi = parent ? parent.hi + 40 : 8900;
    this.box = new THREE.Box3(); this.rough();
  }
  // rough bounds until the mesh exists (and again whenever the origin moves)
  rough() {
    this.box.makeEmpty();
    for (const [la, lo] of [[this.lat0, this.lon0], [this.lat0, this.lon1], [this.lat1, this.lon0], [this.lat1, this.lon1], [this.latC, this.lonC]]) {
      this.box.expandByPoint(geoToWorld(la, lo, this.lo - 5, _v)); this.box.expandByPoint(geoToWorld(la, lo, this.hi + 5, _v));
    }
  }
  place() {
    const m = this.mesh; if (!m) { this.rough(); return; }
    frameAt(this.latC, this.lonC, 0, m.matrix); m.matrixWorld.copy(m.matrix);
    this.box.copy(m.geometry.boundingBox).applyMatrix4(m.matrix);
  }
}

export class Terrain {
  constructor(renderer, grain = null) {          // grain: the pictures of what ground is made of (ground.js), on the heavier tiers
    this.renderer = renderer;
    this.group = new THREE.Group(); this.group.name = 'terrain'; this.group.matrixAutoUpdate = false;
    this.group.updateMatrixWorld = () => {};       // every square places itself (Node.place): walking 2,000 of them at each draw found nothing to do
    this.roots = new Map(); this.rootAt = '';
    this.queue = []; this.active = 0; this.maxActive = 14;
    this.frame = 0; this.shownNodes = [];
    this.errPx = 1.25;            // photo pixels per screen pixel before a tile splits
    this.maxZ = 18;               // deepest photo zoom asked for
    this.demZ = 12; this.dems = new Map();
    this.estimate = () => 0;     // supplied by the local airport catalogue
    this.imagePause = 0; this.loadErrors = 0;
    window.addEventListener('online', () => {
      this.imagePause = this.loadErrors = 0;
      for (const n of this.shownNodes) if (n.miss) n.miss=this.frame+1;
    });
    this.flatten = null;          // optional (lat, lon, height) -> height, applied to every ground vertex as it is built (runways)
    this.water = null;            // optional (z, x, y) -> Promise of { mask, size } or null: the water outlines for a tile (maps.js)
    this.maskNear = 5000;         // metres from the camera within which the sharp outlines are asked for
    this.around = 4000;           // metres round the camera within which ground out of view is kept, a level or so coarser, ready for a turn of the head
    this.lead = 1.6;              // seconds: the ground is made as sharp as it will need to be this far ahead along the way the camera is moving
    this.dwell = 0.5;             // seconds: a tile the camera would cross in less than this is not asked for
    this.vel = new THREE.Vector3(); this._last = new THREE.Vector3(); this._had = false; this._t = 0; this._a1 = new THREE.Vector3(); this._a2 = new THREE.Vector3(); this._dv = new THREE.Vector3();
    this.aroundK = 2;             // how many times coarser than it would be in view
    this.grazing = true;          // ground seen at a shallow angle is not made sharper than the card's filter can show it (update)
    this._walk = -1e9;            // when the tree was last walked
    this.aniso = 8;
    this.changed = 0;             // bumps whenever a tile appears: shadows and the roof lookup re-render
    this.old = [];                // what was left behind and is still on the graphics card (dispose, sweep)
    this.redo = [];               // tiles waiting to be built again (rebuildNear)
    this.owed = new Map();        // tiles of heights that were lost on the way: 'z/x/y' -> when to ask again (askOwed)
    this.kinds = 0;               // which ground surfaces exist so far (1 with its photo, 2 without): each is its own shader
    this.nearR = 2500; this.wait = 0; this.wait2 = 0;       // how much of the ground in view within this many metres of the camera is still on its way (stats.near), and how much of that is more than one level from sharp (stats.blurred)
    this.stats = { tiles: 0, loading: 0, masks: 0, near: 0, blurred: 0, ph: { ok: 0, blank: 0, http: 0, net: 0, again: 0, lost: 0 }, byZ: new Array(22).fill(0) };
    this.maxAniso = renderer.capabilities.getMaxAnisotropy();
    // Every ground square is drawn with one of two materials: with a photograph, or without. Each square used to
    // have a material of its own (1,200 of them in view at the top level of detail), and the renderer sets a
    // material up afresh, a hundred values, whenever it differs from the last one drawn: that was most of every
    // frame. Now a square's own photograph and water mask are put on the graphics card's texture slots by hand
    // just before it is drawn (bindTile), and what part of each it shows comes with its mesh (dress).
    const uPhoto = { value: null }, uMask = { value: DRY.tex };
    const surface = () => new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, metalness: 0 });
    const mats = this.mats = [null, patch(surface(), 'ground', grain ? fineOf({ ...GROUND_, map: GROUND_.map.replace('STANDS', 'min( gLum, dot( texture2D( tPhoto, gUv, 1.8 ).rgb, gW ) )') }, true) : GROUND, { ...landing, ...WAVES, ...GRAIN, tPhoto: uPhoto, tMask: uMask }), patch(surface(), 'ground-bare', grain ? fineOf(BARE, false) : BARE, { ...landing, ...WAVES, tMask: uMask })];
    const gl = renderer.getContext(), st = renderer.state, props = this.props = renderer.properties;
    this.bindTile = function (r, scene, camera, geometry, material) {
      if (material !== mats[1] && material !== mats[2]) return;         // drawn with something else (the roof lookup paints heights)
      const n = this.userData.node;
      // if the renderer sets the material up afresh for this draw, it takes these...
      uPhoto.value = n.tex; uMask.value = n.wat.rec.tex;
      // ...and if it does not (the square drawn before was ground too), the slots it used last time are filled here
      const prog = props.get(material).currentProgram;
      if (!prog || !prog.isReady()) return;
      let u = prog._tile; if (!u) { const m = prog.getUniforms().map; u = prog._tile = { p: m.tPhoto, m: m.tMask }; quick(gl, m); }
      if (u.p && u.p.cache.length && n.glTex) st.bindTexture(gl.TEXTURE_2D, n.glTex, gl.TEXTURE0 + u.p.cache[0]);
      if (u.m && u.m.cache.length && n.glMask) st.bindTexture(gl.TEXTURE_2D, n.glMask, gl.TEXTURE0 + u.m.cache[0]);
    };
    // one hidden square of each kind, so both shaders are built with the rest of the page, before any ground exists
    for (const k of [1, 2]) {
      const g = new THREE.InstancedBufferGeometry(); g.instanceCount = 1;
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(9), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(6), 2));
      g.setAttribute('aTileP', new THREE.InstancedBufferAttribute(new Float32Array(4), 4)); g.setAttribute('aTileM', new THREE.InstancedBufferAttribute(new Float32Array(4), 4));
      const m = new THREE.Mesh(g, mats[k]); m.visible = false; m.receiveShadow = true; m.frustumCulled = false; m.name = 'ground shader ' + k;
      this.group.add(m);
    }
    // The graphics card can lose everything it holds (a driver restart). The squares' heights and photographs are no
    // longer kept in memory once they are on the card, so the ground is asked for afresh; the browser has it cached.
    renderer.domElement.addEventListener('webglcontextrestored', () => {
      this.clear();
    });
    this._fr = new THREE.Frustum(); this._m = new THREE.Matrix4(); this._v = new THREE.Vector3(); this._g = {};
    this.setRoots(ORIGIN.lat, ORIGIN.lon);
  }

  // everything let go; update() begins again from the roots
  clear() { for (const r of this.roots.values()) this.dispose(r); this.roots.clear(); this.rootAt = ''; this.redo.length = 0; this.owed.clear(); this.shownNodes = []; this.frame -= this.frame % 30; }

  // the roots cover some 400 km east and west and 300 km north and south of a place; ones left far behind are let go
  setRoots(lat, lon) {
    const n = 2 ** ROOT_Z, cxm = Math.floor(lonTile(lon, ROOT_Z)), cym = Math.floor(latTile(lat, ROOT_Z));
    const rx = THREE.MathUtils.clamp(Math.ceil(300000 / tileMetres(ROOT_Z, lat)), 1, 6), ry = THREE.MathUtils.clamp(Math.ceil(210000 / tileMetres(ROOT_Z, lat)), 1, 5);
    const key = `${cxm}|${cym}|${rx}`; if (key === this.rootAt) return;
    this.rootAt = key;
    const want = new Set();
    for (let y = Math.max(cym - ry, 0); y <= Math.min(cym + ry, n - 1); y++) for (let x = cxm - rx; x <= cxm + rx; x++) {
      const k = x + '_' + y; want.add(k);
      if (!this.roots.has(k)) { const r = new Node(ROOT_Z, x, y, null); this.roots.set(k, r); this.request(r, -10 - Math.hypot(x - cxm, y - cym)); }
    }
    for (const [k, r] of this.roots) {
      if (want.has(k)) continue;
      if (Math.abs(r.x - cxm) > rx + 1 || Math.abs(r.y - cym) > ry + 1) { this.dispose(r, true); this.roots.delete(k); }
    }
  }

  request(node, pri) {
    node.pri = pri; node.seen = this.frame;
    if (node.state === NONE) { node.state = QUEUED; this.queue.push(node); }
  }

  pump() {
    if (!this.queue.length || this.active >= this.maxActive) return;
    // drop requests nobody has asked for lately; of the rest the one needed most goes first (the highest `pri`:
    // the nearest, and of two equally near the coarser). The far ground gets what is left of the connection.
    // (and those whose square above has been thrown away since, as after a jump to another place: there is nothing left to hang them on; and roots of the place left behind)
    this.queue = this.queue.filter((n) => { if (n.parent ? this.frame - n.seen > 20 || !n.parent.wat : this.roots.get(n.x + '_' + n.y) !== n) { n.state = NONE; return false; } return true; });
    this.queue.sort((a, b) => a.pri - b.pri);
    // (ten a frame: the asking itself takes the browser a while, and dozens at once, as at a new place, stopped the page)
    for (let k = 0; k < 10 && this.queue.length && this.active < this.maxActive; k++) {
      const n = this.queue.pop();
      this.active++; n.state = LOADING;
      this.load(n).catch((e) => { if (e.name !== 'AbortError') console.warn('terrain tile', n.z, n.x, n.y, e.message); n.state = NONE; })
        .finally(() => { this.active--; });
    }
  }

  async load(n) {
    const ac = new AbortController(); n.abort = ac;
    const { z, x, y, parent } = n;
    const alive = () => { if (ac.signal.aborted) throw Object.assign(new Error('aborted'), { name: 'AbortError' }); };
    // water first of all from above: a tile wholly at sea needs neither a photograph nor heights
    n.wat = parent ? half(parent.wat, x, y) : { rec: DRY, ox: 0, oy: 0, s: 1 };
    const sea = parent && parent.z >= 8 && allSea(n.wat);
    const noPhoto = sea || z > photoMax() || (parent && parent.bare && parent.z >= 10);      // the source already had nothing sharper one level up
    const src = sea ? null : SRC.photo;           // which source its photograph (or its lack of one) is from: see refreshPhotos
    const photoP = noPhoto ? Promise.resolve(BLANK) : this.photo(z, x, y, ac.signal);
    photoP.catch(() => {});
    const L = demLevel(z), tx = x >> z - L, ty = y >> z - L; let rec = sea ? false : await this.heights(L, tx, ty);
    alive();
    const got = await photoP, bmp = got === BLANK ? null : got;
    if (ac.signal.aborted) bmp?.close?.();
    alive();
    if (rec === null) { rec = this.dems.get(L + '/' + tx + '/' + ty)?.rec || null; if (!rec) this.owe(L, tx, ty); }          // (they may have come for another square while the photograph was on its way)
    let dem; n.lent = !sea && !rec;
    if (rec) dem = this.part(n, rec);
    else if (!sea && parent && parent.dem) { dem = half(parent.dem, x, y); n.lo = parent.lo; n.hi = parent.hi; }
    else { dem = { rec: FLAT, ox: 0, oy: 0, s: 1 }; n.lo = 0; n.hi = 0; }
    n.bare = got === BLANK; n.src = src;
    if (got === null) { n.missed = 1; n.miss = this.frame + 240; }       // it did not arrive: shown with the photo from above meanwhile, asked for again in a few seconds
    if (bmp) this.own(n, bmp); else this.borrow(n);
    n.dem = dem;
    // (the water outline from above may have come while this one was on its way: without this the square kept the one from before, and stood dry and grey in the sea for good)
    if (parent && parent.wat) n.wat = half(parent.wat, x, y);
    n.sea = sea; n.sunk = sea && !allSea(n.wat);
    this.build(n);
    n.state = READY; n.abort = null;
    if (MASK_Z.includes(z) && this.water && !sea) this.mask(n);
  }

  // A tile's photograph: the picture; BLANK where the source has nothing at this zoom (it answers with its "not yet
  // available" card, always the same 2521 bytes); or null when it could not be fetched after three tries. Telling the
  // last two apart matters: a tile that is BLANK is as sharp as this place gets and nothing under it is asked for,
  // but one lost to a bad moment on the connection must not leave the ground under it blurred for good.
  async photo(z, x, y, signal) {
    const ph = this.stats.ph;
    // Do not hold the tile queue behind repeated image retries while offline.
    // The normal missed-tile path still replaces the temporary surface later.
    for (let k = 0; k < 3; k++) {
      if (performance.now() < this.imagePause) return null;
      if (k) await pause(300 * 3 ** (k - 1), signal);
      try {
        const r = await photoFetch(z, x, y, { signal, mode: 'cors' });
        if (!r.ok) { if (r.status === 404) { ph.blank++; return BLANK; } ph.http++; continue; }
        const b = await r.blob();
        if (isBlank(b.size)) { ph.blank++; return BLANK; }
        const bmp = await createImageBitmap(b, { colorSpaceConversion: 'none' });
        this.loadErrors = this.imagePause = 0;
        NET.photo++; NET.bytes += b.size; ph.ok++; this.stats.byZ[z]++;
        return bmp;
      } catch (e) { if (e.name === 'AbortError') throw e; ph.net++;
        if (++this.loadErrors >= 12) {
          this.imagePause = performance.now() + 2400;
          this.loadErrors = 0;
          break;
        }
      }
    }
    ph.lost++; NET.fails++;
    return null;
  }
  own(n, bmp) {
    const t = new THREE.Texture(bmp);
    t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = Math.min(this.aniso, this.maxAniso);
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
    t.needsUpdate = true;
    // onto the graphics card now (not at its first draw, when several come into view in one frame), and the decoded
    // copy in memory is let go: a quarter of a megabyte a square, for a couple of thousand squares
    this.renderer.initTexture(t); bmp.close?.();
    n.tex = t; n.ownsTex = true; n.photoST = new THREE.Vector4(1, 0, 0, n.z <= 11 && SRC.photo === 'esri' ? 1 : 0);          // (w: from the coarse set)
  }
  // a texture's handle on the graphics card (put there first if it is not yet)
  onCard(tex) {
    const p = this.props.get(tex);
    if (p.__webglTexture === undefined || p.__version !== tex.version) this.renderer.initTexture(tex);
    return p.__webglTexture || null;
  }
  // Which photograph and water mask a square shows and what part of each: set when it is built, and again when a
  // sharper one arrives for it or for the square above that it borrows from. Nothing is rebuilt for that.
  dress(n) {
    const m = n.mesh, P = m.geometry.attributes.aTileP, M = m.geometry.attributes.aTileM, w = n.wat, k = n.tex ? 1 : 2;
    P.array[0] = n.photoST.x; P.array[1] = n.photoST.y; P.array[2] = n.photoST.z; P.array[3] = n.photoST.w || 0; P.needsUpdate = true;
    M.array[0] = w.s; M.array[1] = w.ox; M.array[2] = w.oy; M.needsUpdate = true;
    m.material = this.mats[k]; this.kinds |= k;
    n.glTex = n.tex ? this.onCard(n.tex) : null; n.glMask = this.onCard(w.rec.tex);
  }
  // no photograph of its own (open water, sharper than was photographed, or not arrived yet): its part of the one above, stretched
  borrow(n) {
    const up = n.parent;
    if (!up) { n.tex = null; n.photoST = new THREE.Vector4(1, 0, 0, 0); return; }
    const p = up.photoST; n.tex = up.tex;
    n.photoST = new THREE.Vector4(p.x / 2, p.y + (n.x & 1) * p.x / 2, p.z + (n.y & 1) * p.x / 2, p.w);
  }
  // A tile whose photograph was lost asks again (a little longer between tries each time). When it comes, the tile
  // and every loaded tile under it that was showing a stretched part of the same borrowed picture is drawn again.
  again(n) {
    n.miss = 0; n.fixing = true; this.active++; this.stats.ph.again++;
    const ac = new AbortController(), src = SRC.photo; n.abort = ac;
    const job = n.z > photoMax() ? Promise.resolve(BLANK) : this.photo(n.z, n.x, n.y, ac.signal);
    job.then((got) => {
      if (n.state !== READY || ac.signal.aborted) { if (got && got !== BLANK) got.close?.(); return; }
      if (got === null) { n.missed++; n.miss = this.frame + Math.min(300 * 2 ** n.missed, 3600); return; }
      n.src = src;
      if (got === BLANK) { n.bare = true; return; }
      if (n.ownsTex && n.tex) { n.tex.dispose(); n.tex.image?.close?.(); }      // a stand-in photograph being replaced
      this.own(n, got);
      const down = (k) => {
        if (k !== n) { if (k.ownsTex) return; this.borrow(k); }
        if (k.mesh) this.dress(k);
        if (k.children) for (const c of k.children) if (c.state === READY) down(c);
      };
      down(n); this.changed++;
    }).catch(() => {}).finally(() => { this.active--; n.fixing = false; if (n.abort === ac) n.abort = null; });
  }

  // one tile of heights, shared by every ground square that lies in it (the last 150 used are kept)
  heights(z, x, y) {
    const k = z + '/' + x + '/' + y; let p = this.dems.get(k);
    if (p) { this.dems.delete(k); this.dems.set(k, p); return p; }
    p = fetchDem(heightUrl(z, x, y)).catch(() => null).then((d) => { if (!d) this.dems.delete(k); else this.join(p, d, z, x, y); return d; });       // (one that failed is asked for again by the next square, and see owe)
    this.dems.set(k, p); if (this.dems.size > 150) this.dems.delete(this.dems.keys().next().value);
    return p;
  }

  // which part of a tile of heights a square covers; notes the lowest and highest in it
  part(n, rec) {
    const sh = n.z - demLevel(n.z), s = 1 / 2 ** sh, ox = (n.x - (n.x >> sh) * 2 ** sh) * s, oy = (n.y - (n.y >> sh) * 2 ** sh) * s;
    const x0 = Math.floor(ox * DS), y0 = Math.floor(oy * DS), m = Math.max(Math.ceil(s * DS), 1), h = rec.h; let lo = Infinity, hi = -Infinity;
    for (let j = y0; j < Math.min(y0 + m, DS); j++) for (let i = x0; i < Math.min(x0 + m, DS); i++) { const v = h[(j + 1) * DP + i + 1]; if (v < lo) lo = v; if (v > hi) hi = v; }
    n.lo = lo; n.hi = hi; return { rec, ox, oy, s };
  }

  // Heights lost on the way (a moment without a connection) are asked for again, every five seconds (after a while every forty). They used to be
  // given up: ten seconds without a connection at the start of a flight, and Santorini was flat a minute later still, for the
  // squares already built never asked again. When they come, every square that went without is built again, and so is every
  // one that had borrowed its heights from such a square. `onHeights` is called before, and what it returns after (app.js).
  owe(z, x, y) { const k = z + '/' + x + '/' + y; if (!this.owed.has(k)) this.owed.set(k, { z, x, y, tries: 0, at: performance.now() + 2500, busy: false }); }
  askOwed(now) {
    for (const [k, o] of this.owed) {
      if (o.busy || now < o.at) continue;
      if (!this.lacking(o)) { this.owed.delete(k); continue; }
      o.busy = true;
      this.heights(o.z, o.x, o.y).then((d) => {
        o.busy = false; if (this.owed.get(k) !== o) return;
        if (d === null) { o.at = performance.now() + (++o.tries < 20 ? 5000 : 40000); return; }
        this.owed.delete(k); for (const v of this.owed.values()) v.at = 0;          // (the connection is back)
        if (d) this.give(o, d);
      });
    }
  }
  // is any square on the ground still without these heights?
  lacking({ z, x, y }) {
    const look = (n) => { if (n.state !== READY || n.z < z && n.x !== x >> z - n.z || n.z < z && n.y !== y >> z - n.z) return false; const s = n.z - z; return n.lent && demLevel(n.z) === z && n.x >> s === x && n.y >> s === y || !!n.children && n.children.some(look); };
    for (const r of this.roots.values()) if (look(r)) return true;
    return false;
  }
  give({ z, x, y }, d) {
    const after = this.onHeights?.(); let any = 0;
    const walk = (n, moved) => {
      if (n.state !== READY) { if (moved) { n.lo = n.parent.lo - 40; n.hi = n.parent.hi + 40; n.rough(); } return; }
      let now = false; const s = n.z - z;
      if (n.lent) {
        if (demLevel(n.z) === z && n.x >> s === x && n.y >> s === y) { n.dem = this.part(n, d); n.lent = false; now = true; }
        else if (moved) { n.dem = half(n.parent.dem, n.x, n.y); n.lo = n.parent.lo; n.hi = n.parent.hi; now = true; }
      }
      if (now && n.mesh) { any++; n.redoAt = 0; this.redo.push(n); }
      if (n.children) for (const c of n.children) walk(c, now);
    };
    for (const r of this.roots.values()) walk(r, false);
    after?.(); return any;
  }

  // Between the last dot of one height tile and the first of the next lies one more step of the slope: each tile is given
  // its neighbours' outermost dots, so both work out the same height for the edge they share. (Without it the ground had a step
  // there, on a steep mountainside 30 m high, with a gap open to the sky.) Squares built before the neighbour came are built again.
  join(p, d, z, x, y) {
    p.rec = d; const n = 2 ** z, S = DS;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue; const o = this.dems.get(z + '/' + ((x + dx + n) % n) + '/' + (y + dy))?.rec; if (!o || o === d) continue;
      // (i, j: the dots of the shared border, in the new tile's counting, 1 to 256 its own)
      const i0 = dx < 0 ? 0 : dx > 0 ? S + 1 : 1, i1 = dx ? i0 : S, j0 = dy < 0 ? 0 : dy > 0 ? S + 1 : 1, j1 = dy ? j0 : S; let far = 0;
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        d.h[j * DP + i] = o.h[(j - dy * S) * DP + i - dx * S];
        const a = i - dx, b = j - dy, q = (b - dy * S) * DP + a - dx * S, v = d.h[b * DP + a]; far = Math.max(far, Math.abs(v - o.h[q])); o.h[q] = v;
      }
      if (far < 0.4) continue;
      const E = 1e-6, walk = (k) => {
        if (k.state !== READY) return; const w = k.dem;
        if (k.mesh && w?.rec === o && (dx < 0 ? w.ox + w.s > 1 - E : dx > 0 ? w.ox < E : true) && (dy < 0 ? w.oy + w.s > 1 - E : dy > 0 ? w.oy < E : true)) { k.redoAt = 0; this.redo.push(k); }
        if (k.children) for (const c of k.children) walk(c);
      };
      for (const r of this.roots.values()) walk(r);
    }
  }

  // How many dots a square's water outline is wanted with (maskDot: how large a dot may look, in radians; 0: as many as
  // there are). At 1024 dots each holds more than a megabyte, on the card and off it, and most lie 100 km away.
  maskNeed(n) { if (!this.maskDot || n.z >= MASK_NEAR_Z) return Infinity; const d = n.box.distanceToPoint(this._last), dots = n.size / Math.max(d * this.maskDot, 1); return dots > 512 ? Infinity : dots > 256 ? 512 : 256; }

  // The water outlines for a tile arrive after it (they come with the map tiles, which are larger): the tile is shown
  // meanwhile with the coarser mask from above, then it and everything under it is given the sharper one.
  mask(n) {
    const most = this.maskNeed(n);
    if (n.masking || n.ownsWat && !(n.wat.rec.short && most > n.wat.rec.size)) return;
    n.masking = true;
    this.water(n.z, n.x, n.y, most, () => n.state !== READY).then((w) => {
      n.masking = false; if (n.ownsWat && !w) return;
      if (n.state !== READY) return;
      if (w === null) { n.asks ||= 1; n.askAt = this.frame + 600; return; }          // (never looked at: nobody knows yet, so ground below the sea's level is held up)
      if (!w && !n.parent && n.dem.rec !== FLAT && n.hi <= 0.5) w = { mask: new Uint8Array(16).fill(255), size: 4 };       // nothing mapped and no land in its heights: open sea
      if (!w) { n.sure = true; n.asks = (n.asks || 0) + 1; n.askAt = this.frame + Math.min(1500 * 2 ** n.asks, 24000); const low = (k) => { if (k.clamped && k.mesh) this.redo.push(k); if (k.children) for (const c of k.children) if (c.state === READY) low(c); }; low(n); return; }
      // Ground under open sea is drawn level, so a mask with sea in it (or one replacing such) changes the shape of
      // the squares under it: those are built again a few a frame (redoSome). All at once, as it was, a mask
      // arriving stopped the page while a hundred squares were rebuilt. Inland nothing changes shape.
      const old = n.wat, finer = n.ownsWat, rec = maskRecord(w.mask, w.size), reshape = hasSea(rec) || (old && hasSea(old.rec));
      rec.short = !!w.short; n.wat = { rec, ox: 0, oy: 0, s: 1 }; if (!finer) { n.ownsWat = true; this.stats.masks++; }
      const down = (k) => {
        if (k !== n) { if (k.ownsWat) { if (n.z >= MASK_Z[1] && reshape) rims(k); return; } k.wat = half(k.parent.wat, k.x, k.y); k.dry = false; if (k.sea && !allSea(k.wat)) k.sunk = true; }
        if (k.mesh) { this.dress(k); if (reshape || k.clamped) { k.redoAt = 0; this.redo.push(k); } }
        if (k.children) for (const c of k.children) if (c.state === READY) down(c);
      };
      const rims = (k) => { if (k.mesh && k.share) { k.redoAt = 0; this.redo.push(k); } if (k.children) for (const c of k.children) if (c.state === READY) rims(c); };          // (squares with a sharper mask: their rims go by this one, see shoreShare)
      down(n); this.changed++; if (finer) old.rec.tex.dispose();
    }).catch((e) => { n.masking = false; console.warn('water', n.z, n.x, n.y, e.message || e); });
  }

  build(n) {
    const pos = new Float32Array(TOTAL * 3), nor = new Float32Array(TOTAL * 3);
    const F = frameAt(n.latC, n.lonC, 0, _F), inv = _I.copy(F).invert(), v = this._v;
    const y0 = n.y, zz = n.z;
    // The heights go on under the sea. Until the water outlines are here nobody knows whether ground below sea level is
    // sea floor or a dry hollow, and the sea floor used to stand open as a pit with walls: it is held at sea level meanwhile.
    let known = zz < MASK_Z[0]; for (let k = n; k && !known; k = k.parent) known = k.ownsWat || !!k.sure;
    n.clamped = false;
    let up = n; while (up && !up.ownsWat) up = up.parent; do up = up?.parent; while (up && !up.ownsWat);          // (the mask above its own)
    const f = up ? 2 ** (up.z - zz) : 0, share = n.share = shoreShare(n.wat, n.size, n.x, n.y, up && up.z >= MASK_Z[1] ? { rec: up.wat.rec, s: f, ox: n.x * f - up.x, oy: n.y * f - up.y } : null);
    let lo = Infinity, hi = -Infinity, ax = Infinity, ay = Infinity, az = Infinity, bx = -Infinity, by = -Infinity, bz = -Infinity;
    for (let j = 0; j <= N; j++) {
      const lat = tileLat(y0 + j / N, zz);
      for (let i = 0; i <= N; i++) {
        const k = j * (N + 1) + i, lon = n.lon0 + (n.lon1 - n.lon0) * (i / N);
        let h = wet(n.wat, i / N, j / N) >= OCEAN ? 0 :
          n.dem.rec === FLAT ? this.estimate(lat,lon) : heightIn(n.dem, i / N, j / N);
        if (share) h *= share[k];
        if (!known && h < 0) { h = 0; n.clamped = true; }
        if (this.flatten) h = this.flatten(lat, lon, h);
        geoToWorld(lat, lon, h, v).applyMatrix4(inv);
        pos[k * 3] = v.x; pos[k * 3 + 1] = v.y; pos[k * 3 + 2] = v.z;
        if (v.x < ax) ax = v.x; if (v.x > bx) bx = v.x; if (v.y < ay) ay = v.y; if (v.y > by) by = v.y; if (v.z < az) az = v.z; if (v.z > bz) bz = v.z;
        if (h < lo) lo = h; if (h > hi) hi = h;
      }
    }
    // normals from the surface's own triangles, each weighted by its area (as three.js works them out)
    const I = GRID.idx;
    for (let t = 0; t < GRID.tris; t += 3) {
      const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3;
      const cx = pos[c] - pos[b], cy = pos[c + 1] - pos[b + 1], cz = pos[c + 2] - pos[b + 2], ex = pos[a] - pos[b], ey = pos[a + 1] - pos[b + 1], ez = pos[a + 2] - pos[b + 2];
      const nx = cy * ez - cz * ey, ny = cz * ex - cx * ez, nz = cx * ey - cy * ex;
      nor[a] += nx; nor[a + 1] += ny; nor[a + 2] += nz; nor[b] += nx; nor[b + 1] += ny; nor[b + 2] += nz; nor[c] += nx; nor[c + 1] += ny; nor[c + 2] += nz;
    }
    for (let k = 0; k < V * 3; k += 3) { const l = Math.sqrt(nor[k] * nor[k] + nor[k + 1] * nor[k + 1] + nor[k + 2] * nor[k + 2]) || 1; nor[k] /= l; nor[k + 1] /= l; nor[k + 2] /= l; }
    // The skirt: each edge point again, lower, with the edge's own normal. A coarser neighbour draws the same edge with
    // fewer points, straight between them: where a ridge crosses, the skirt has to reach down to that line.
    const from = GRID.from; let above = 0;
    for (let s = 0; s < 4; s++) for (let w = 2; w <= N; w *= 2) for (let a = s * (N + 1), z = a + N; a < z; a += w) {
      const p = pos[from[a] * 3 + 1], q = (pos[from[a + w] * 3 + 1] - p) / w; for (let i = 1; i < w; i++) above = Math.max(above, pos[from[a + i] * 3 + 1] - p - q * i);
    }
    const drop = Math.max(n.size / N * 1.5 + 4, Math.min(above * 1.15 + 6, 900));
    for (let e = 0; e < from.length; e++) {
      const k = from[e] * 3, q = (V + e) * 3;
      pos[q] = pos[k]; pos[q + 1] = pos[k + 1] - drop; pos[q + 2] = pos[k + 2]; nor[q] = nor[k]; nor[q + 1] = nor[k + 1]; nor[q + 2] = nor[k + 2];
    }
    const g = new THREE.InstancedBufferGeometry(); g.instanceCount = 1;
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3).onUpload(freeArray));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3).onUpload(freeArray));
    g.setAttribute('uv', GRID.uv); g.setIndex(GRID.index);
    g.setAttribute('aTileP', new THREE.InstancedBufferAttribute(new Float32Array(4), 4)); g.setAttribute('aTileM', new THREE.InstancedBufferAttribute(new Float32Array(4), 4));
    g.boundingBox = new THREE.Box3(new THREE.Vector3(ax, ay, az), new THREE.Vector3(bx, by, bz));       // without the skirt: what the camera's distance is measured to
    g.computeBoundingSphere();                                                                          // with it: what is drawn
    const m = new THREE.Mesh(g, this.mats[1]);
    m.matrixAutoUpdate = false; m.receiveShadow = true; m.castShadow = false; m.visible = false;
    m.userData.node = n; m.onBeforeRender = this.bindTile;
    n.mesh = m; n.lo = lo; n.hi = hi;
    this.dress(n);
    n.place();
    this.group.add(m);
    this.stats.tiles++;
  }
  // a square's mesh off the page (the triangle list and the 0-to-1 coordinates are every square's: they are taken
  // off it first, or disposing of one square would take them off the graphics card for all)
  drop(m) { const g = m.geometry; this.group.remove(m); g.setIndex(null); g.deleteAttribute('uv'); g.dispose(); this.stats.tiles--; }

  // the same tile again with what is now known (a sharper water mask, a runway to make room for)
  rebuild(n) {
    const old = n.mesh; if (!old) return;
    const shown = old.visible;
    this.drop(old); n.mesh = null;
    this.build(n); n.mesh.visible = shown;
  }
  // every loaded tile that reaches within `radius` metres of a place is built again (a runway has been laid there)
  rebuildNear(lat, lon, radius) {
    const c = geoToWorld(lat, lon, 0, new THREE.Vector3()), s = new THREE.Sphere(c, radius + 9000);
    const walk = (n) => {
      if (n.state !== READY) return;
      if (n.box.distanceToPoint(c) > radius + (n.hi - n.lo) + 9000 && !n.box.intersectsSphere(s)) return;
      const g = Math.hypot(...[(n.latC - lat) * 110574, (n.lonC - lon) * 111320 * Math.cos(lat * Math.PI / 180)]);
      if (n.mesh && g < radius + n.size) { n.redoAt = g; this.redo.push(n); }
      if (n.children) for (const k of n.children) walk(k);
    };
    for (const r of this.roots.values()) walk(r);
    // Built again a few a frame (redoSome), the nearest to the airfield first. All at once they were 150 to 190 ms
    // in one frame, each time an airfield came within reach in a flight.
    this.redo.sort((a, b) => b.redoAt - a.redoAt);
  }
  redoSome(ms = 3) {
    if (!this.redo.length) return;
    const t0 = performance.now(); let any = false;
    while (this.redo.length && performance.now() - t0 < ms) { const n = this.redo.pop(); if (n.state === READY && n.mesh) { this.rebuild(n); any = true; } }
    if (any) this.changed++;
  }

  // Esri's photographs are back after the stand-in was used (net.js): every loaded tile that shows the stand-in's
  // picture, or has none because the stand-in goes no deeper, asks again as it comes into view (again()).
  refreshPhotos() {
    let k = 0;
    const walk = (n) => {
      if (n.state === READY && n.src === 'open' && (n.ownsTex || n.bare) && !n.fixing) { n.bare = false; n.missed = 0; n.miss = this.frame + 1 + (k++ % 120); }
      if (n.children) for (const c of n.children) walk(c);
    };
    for (const r of this.roots.values()) walk(r);
    return k;
  }

  // `later`: off the picture now, off the graphics card a few squares a frame (sweep). The ground of the last place, thrown
  // away in one frame, stopped the page for 20 to 40 ms.
  dispose(n, later = false) {
    if (n.children) { for (const c of n.children) this.dispose(c, later); n.children = null; }
    n.abort?.abort(); n.abort = null;
    if (later) { if (n.mesh) n.mesh.visible = false; this.old.push({ mesh: n.mesh, tex: n.ownsTex && n.tex, wat: n.ownsWat && n.wat && n.wat.rec.tex }); n.mesh = null; n.ownsTex = n.ownsWat = false; }
    if (n.mesh) { this.drop(n.mesh); n.mesh = null; }
    if (n.ownsTex && n.tex) { n.tex.dispose(); n.tex.image?.close?.(); }
    if (n.ownsWat && n.wat) n.wat.rec.tex.dispose();
    n.tex = null; n.glTex = null; n.glMask = null; n.dem = null; n.wat = null; n.share = null; n.ownsTex = n.ownsDem = n.ownsWat = n.sure = n.clamped = false; n.state = NONE;
    n.bare = n.sea = n.sunk = n.lent = n.dry = false; n.miss = 0; n.missed = 0; n.asks = n.askAt = 0;
  }

  scrap(o) { if (o.mesh) this.drop(o.mesh); if (o.tex) { o.tex.dispose(); o.tex.image?.close?.(); } if (o.wat) o.wat.dispose(); }
  sweep(ms = 1.5) { const t = performance.now(); while (this.old.length && performance.now() - t < ms) this.scrap(this.old.pop()); }

  // the page has moved its origin: every tile goes back where it belongs in the new frame
  rebase() {
    const walk = (n) => { n.place(); if (n.children) for (const c of n.children) walk(c); };
    for (const r of this.roots.values()) walk(r);
    this._had = false;
    this.changed++;
  }

  update(camera, viewportH) {
    this.redoSome(); this.sweep();
    // The tree is walked 90 times a second at most: on a 160 Hz screen that is every other frame, which is plenty
    // (nothing shown changes that fast), and the counts below that are in walks keep their meaning in seconds (a
    // square not needed for 600 of them is let go: 4 seconds at 160 a second was fetching the same ground twice).
    const walked = performance.now();
    if (walked - this._walk < 11) return;
    this._walk = walked;
    this.frame++; if (this.owed.size) this.askOwed(walked);
    const fr = this._fr; fr.setFromProjectionMatrix(this._m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const pxK = viewportH / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
    const splitK = (DS * this.errPx) / pxK;                    // split while tile size > splitK * distance
    const cam = camera.position, show = [];
    const filter = this.grazing ? 1.5 * Math.min(this.aniso, this.maxAniso) * Math.max(this.errPx, 1) : 0;      // (half as far again as the filter's reach, for safety; and a level that draws the ground softer anyway has that much further to go before the reach is what limits it)
    // how the camera is moving (a cut or a move of the origin is not movement), and where it will be shortly
    const now = performance.now(), dtv = (now - this._t) / 1000; this._t = now;
    if (this._had && dtv > 0.002 && dtv < 0.3) { const v = this._dv.copy(cam).sub(this._last).divideScalar(dtv); if (v.length() < 600) this.vel.lerp(v, Math.min(dtv * 4, 1)); else this.vel.set(0, 0, 0); }
    else if (!this._had) this.vel.set(0, 0, 0);
    this._last.copy(cam); this._had = true;
    const speed = this.vel.length();
    const ahead = this.lead > 0 && speed > 10, a1 = this._a1.copy(cam).addScaledVector(this.vel, this.lead * 0.5), a2 = this._a2.copy(cam).addScaledVector(this.vel, this.lead);
    if (this.frame % 30 === 1) { const g = worldToGeo(cam, this._g); this.setRoots(g.lat, g.lon); }
    const visit = (n) => {
      n.seen = this.frame;
      if (n.state !== READY) return;
      let d = boxDist(n.box, cam);
      if (ahead && d > 20) d = Math.min(d, boxDist(n.box, a1), boxDist(n.box, a2));
      d = Math.max(d, 1);
      const inView = fr.intersectsBox(n.box);
      if ((n.z === MASK_NEAR_Z && d < this.maskNear || n.asks && MASK_Z.includes(n.z)) && this.water && !n.ownsWat && !n.masking && !n.dry && inView && !(this.frame < n.askAt)) { if (allSea(n.wat)) n.dry = true; else this.mask(n); }
      if (n.ownsWat && n.wat.rec.short && !n.masking && this.maskNeed(n) > n.wat.rec.size) this.mask(n);
      if (n.miss && this.frame >= n.miss && !n.fixing && inView && this.active < this.maxActive) this.again(n);
      // Split while a photo pixel covers more than `errPx` screen pixels. Ground that is out of view but close is
      // kept too, a level or so coarser, so a turn of the head or of the aircraft does not find it blurred. A tile
      // with no photograph of its own is not split past the level the heights give out at: there is nothing to gain.
      let over = n.size / (splitK * d);
      // Ground seen at a shallow angle is squashed on screen: one photo pixel across is many along the line of
      // sight, and the card's filter only reaches `aniso` of them. Past that it reads a blurrier level of the photo
      // whatever is loaded, so a square is asked for only as sharp as can be shown. The angle is the one the ground
      // itself is seen at: how far below the camera it lies, less the Earth's curve (at the horizon it is nil), plus
      // the square's own slope, so a hillside facing the camera keeps its detail. From 260 m up over flat country
      // this takes hold 4 km out and was two fifths of all the squares; past the horizon it was every one of them.
      if (filter && d > 200) {
        const k = filter * (Math.max(cam.y - n.box.min.y, n.box.max.y - cam.y, 0) / d - d / 6371000 + (n.hi - n.lo) / n.size);
        if (k < 1) over *= Math.max(k, 0.0625);
      }
      const want = n.z < this.maxZ && !(n.bare && n.z >= 15) && (inView ? over > 1 : d < this.around && over > this.aroundK);
      if (want) {
        if (!n.children) n.children = [0, 1, 2, 3].map((q) => new Node(n.z + 1, n.x * 2 + (q & 1), n.y * 2 + (q >> 1), n));
        // What goes first: the tile furthest from sharp (each doubling of blur counts one), with up to a level and
        // a half's start for the ground close to the camera, which fills most of the picture when low. So the whole
        // view comes in together, near ground a step ahead, and the far ground is never starved by the near.
        const pri = inView ? Math.log2(over) + 1.5 / (1 + d / 600) : Math.log2(over / this.aroundK) - 0.75;
        let all = true;
        // (not asked for when the camera would be past them in under half a second: at 400 km/h and 100 m up the
        // sharpest level is 30 m squares, gone before they are seen, and they were over half of everything fetched)
        const fast = n.size * 0.5 < speed * this.dwell;
        for (const c of n.children) if (c.sunk && c.state === READY) this.dispose(c);          // (an island the coarse outline knew nothing of: it lay flat and blurred in the sea if its square came first)
        for (const c of n.children) if (c.state !== READY) { all = false; if (!fast) { this.request(c, pri); if (d < this.nearR && inView) { this.wait++; if (over > 2) this.wait2++; } } } else c.seen = this.frame;
        if (all) { for (const c of n.children) visit(c); return; }
      }
      show.push(n);
    };
    this.wait = 0; this.wait2 = 0;
    for (const r of this.roots.values()) { if (r.state === NONE) this.request(r, -50); visit(r); }
    this.stats.near = this.wait; this.stats.blurred = this.wait2;
    // swap visibility
    let changed = false;
    for (const n of show) n.shown = this.frame;
    for (const n of this.shownNodes) if (n.shown !== this.frame && n.mesh) n.mesh.visible = false;
    for (const n of show) if (!n.mesh.visible) { n.mesh.visible = true; changed = true; }
    this.shownNodes = show;
    if (changed) this.changed++;
    this.pump();
    this.stats.loading = this.queue.length + this.active;
    if (this.frame % 90 === 0) this.prune();
  }

  // free subtrees that have not been needed for a while
  prune() {
    const old = this.frame - 600;
    const walk = (n) => {
      if (!n.children) return;
      let stale = true;
      for (const c of n.children) { walk(c); if (c.seen > old || c.children) stale = false; }
      if (stale) { for (const c of n.children) this.dispose(c); n.children = null; }
    };
    for (const r of this.roots.values()) walk(r);
  }

  // deepest loaded tile over a point
  nodeAt(lat, lon) {
    for (const r of this.roots.values()) {
      if (lat < r.lat0 || lat >= r.lat1) continue;
      let l = lon; if (l < r.lon0) l += 360; else if (l >= r.lon1) l -= 360;
      if (l < r.lon0 || l >= r.lon1) continue;
      let n = r;
      if (n.state !== READY) return null;
      for (;;) {
        if (!n.children) break;
        const c = n.children.find((k) => l >= k.lon0 && l < k.lon1 && lat >= k.lat0 && lat < k.lat1);
        if (!c || c.state !== READY) break;
        n = c;
      }
      this._lon = l;
      return n;
    }
    return null;
  }

  // ground elevation (m above sea level) and whether it is water, at a latitude / longitude
  elevation(lat, lon) {
    const n = this.nodeAt(lat, lon);
    if (!n) return { elev: this.estimate(lat,lon), water: false, z: -1, estimated: true, lent: true };
    const u = (this._lon - n.lon0) / (n.lon1 - n.lon0), v = latTile(lat, n.z) - n.y, w = wet(n.wat, u, v);
    const estimated = n.dem.rec === FLAT && w < OCEAN;
    let elev = w >= OCEAN ? 0 : estimated ? this.estimate(lat,lon) : heightIn(n.dem, u, v);
    if (n.share) elev *= grid(n.share, N, u, v);
    return { elev: n.clamped && elev < 0 ? 0 : elev, water: w > 64, z: n.z, estimated, lent: n.lent, shore: !!n.share };
  }
  wetAt(x, z) { const g = worldToGeo(this._v.set(x, 0, z), this._g); return this.elevation(g.lat, g.lon).water; }

  // world height of the ground under a world point
  heightAt(x, z) {
    const g = worldToGeo(this._v.set(x, 0, z), this._g);
    const e = this.elevation(g.lat, g.lon);
    this.lastZoom = e.z;
    return geoToWorld(g.lat, g.lon, e.elev, this._v).y;
  }
}

/* ------------------------------------------------------------------ top-down photo for roofs */
// Building roofs take their colour from the photograph under them. The photo lives in the terrain tiles, so two
// square top-down copies are kept around the view: a sharp one and a wide one.
export class GroundBake {
  // lean: no depth beside the copies, which is as large as they are (seen from straight above no square hides another)
  constructor(renderer, terrain, res = [4096, 2048], tall = null, lean = false) {
    this.renderer = renderer; this.terrain = terrain;
    this.levels = [
      { size: 3600, res: res[0], tex: 'tGroundA', st: 'uGroundA', gap: 900, last: -1e9, cx: 1e9, cz: 1e9, seen: -1 },
      { size: 28000, res: res[1], tex: 'tGroundB', st: 'uGroundB', gap: 3000, last: -1e9, cx: 1e9, cz: 1e9, seen: -1 },
    ];
    for (const L of this.levels) {
      L.rt = new THREE.WebGLRenderTarget(L.res, L.res, { depthBuffer: !lean, type: THREE.UnsignedByteType });
      L.rt.texture.colorSpace = THREE.SRGBColorSpace;
      L.rt.texture.minFilter = L.rt.texture.magFilter = THREE.LinearFilter; L.rt.texture.generateMipmaps = false;
      L.cam = new THREE.OrthographicCamera(-L.size / 2, L.size / 2, L.size / 2, -L.size / 2, 10, 40000);
      L.cam.up.set(0, 0, -1);
      ATMO.uniforms[L.tex].value = L.rt.texture;
    }
    // where trees grow (trees.js), the height of the same ground goes with it, in three bytes: metres above -1000, of 12,000
    if (tall) {
      this.tall = new THREE.Scene(); this.tall.matrixWorldAutoUpdate = false; this.tall.children = [terrain.group];
      this.tall.overrideMaterial = new THREE.ShaderMaterial({ side: THREE.DoubleSide, toneMapped: false,
        vertexShader: 'varying float vY; void main() { vec4 w = modelMatrix * vec4( position, 1.0 ); vY = w.y; gl_Position = projectionMatrix * viewMatrix * w; }',
        fragmentShader: 'varying float vY; void main() { float h = floor( clamp( ( vY + 1000.0 ) / 12000.0, 0.0, 1.0 ) * 16777215.0 + 0.5 ), a = floor( h / 65536.0 ), b = floor( ( h - a * 65536.0 ) / 256.0 ); gl_FragColor = vec4( a, b, h - a * 65536.0 - b * 256.0, 255.0 ) / 255.0; }' });
      const rt = new THREE.WebGLRenderTarget(tall[0] + tall[1], Math.max(...tall), { type: THREE.UnsignedByteType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false }); rt.scissorTest = true;      // (both levels side by side in one picture)
      this.levels.forEach((L, i) => {
        L.trt = rt; L.at = [i ? tall[0] : 0, tall[i]];
      });
      ATMO.uniforms.tTall = { value: rt.texture }; ATMO.uniforms.uTall = { value: new THREE.Vector4(0, tall[0], tall[0], tall[1]) };
    }
    this._f = new THREE.Vector3();
    this.kinds = 0; this.building = 0;       // the ground surfaces whose off-screen shader is built, and being built
  }

  // The copy is drawn with the ground's own surfaces, but drawn off screen they are a different shader from the one
  // on screen. Built at its first use it stopped the page for most of a second, so it is built in the background
  // first, and until it is ready the copy is left as it is.
  ready() {
    if (this.kinds) return this.terrain.kinds > 0;
    if (this.building) return false;
    const r = this.renderer, L = this.levels[0], prev = r.getRenderTarget(), probe = new THREE.Group();
    const own = this.terrain.group.children.filter((o) => o.name.startsWith('ground shader'));
    for (const o of own) probe.add(o);
    r.setRenderTarget(L.rt);
    const mats = r.compile(probe, L.cam);
    r.setRenderTarget(prev);
    for (const o of own) this.terrain.group.add(o);
    const progs = new Set();
    for (const m of mats) { const pr = r.properties.get(m).currentProgram; if (pr) progs.add(pr); }
    this.building = 3;
    const poll = () => { for (const pr of progs) if (pr.isReady()) progs.delete(pr); if (progs.size) setTimeout(poll, 20); else { this.kinds = this.building; this.building = 0; } };
    poll();
    return false;
  }

  // Drawn afresh at the next chance: at a new place, or (with M) after the page has moved its origin. The copies are laid
  // on a raster nailed to the ground: always whole dots apart, before and after either. Laid just anywhere, each new
  // copy read the photograph between other dots, and every tree took a slightly other colour and height from it.
  reset(M) {
    for (const L of this.levels) { L.cx = 1e9; L.cz = 1e9; L.last = -1e9; }
    const A = this.anchor || (this.anchor = new THREE.Vector3()); if (M) A.applyMatrix4(M).setY(0); else A.set(0, 0, 0);
  }

  // one: never two levels in one call, not even at a new place (there is time for them, the picture is not up yet)
  update(camera, groundY, one = false) {
    if (!this.ready()) return;
    const now = performance.now(), f = this._f, U = ATMO.uniforms;
    camera.getWorldDirection(f);
    const alt = Math.max(camera.position.y - groundY, 5);
    const fl = Math.hypot(f.x, f.z) || 1;
    let drawn = false;
    for (const L of this.levels) {
      const ahead = Math.min(L.size * 0.36, alt / Math.max(-f.y, 0.1));
      const dots = L.at ? Math.min(L.res, L.at[1]) : L.res, G = Math.round(dots / 10) * L.size / dots, A = this.anchor || (this.anchor = new THREE.Vector3());
      const cx = Math.round((camera.position.x + (f.x / fl) * ahead - A.x) / G) * G + A.x, cz = Math.round((camera.position.z + (f.z / fl) * ahead - A.z) / G) * G + A.z;
      const moved = cx !== L.cx || cz !== L.cz, stale = L.seen !== this.terrain.changed;
      if (!moved && !(stale && now - L.last > L.gap)) continue;
      // one level a frame: each is a whole drawing of the ground, and two in one frame was a hitch (the other is
      // drawn on the next frame; a level never drawn at all is not made to wait)
      if (drawn && (one || L.last > -1e8)) continue;
      drawn = true;
      L.cx = cx; L.cz = cz; L.last = now; L.seen = this.terrain.changed;
      L.cam.position.set(cx, groundY + 14000, cz); L.cam.lookAt(cx, groundY, cz); L.cam.updateMatrixWorld();
      const r = this.renderer, prev = r.getRenderTarget(), sm = r.shadowMap.autoUpdate;
      U.uBake.value = 1; r.shadowMap.autoUpdate = false;
      r.setRenderTarget(L.rt); r.setClearColor(0x30383a, 1); r.clear();
      r.render(this.terrain.group, L.cam);
      if (L.trt) { L.trt.viewport.set(L.at[0], 0, L.at[1], L.at[1]); L.trt.scissor.copy(L.trt.viewport); r.setRenderTarget(L.trt); r.clear(); r.render(this.tall, L.cam); }
      r.setRenderTarget(prev); r.shadowMap.autoUpdate = sm;
      U.uBake.value = 0;
      U[L.st].value.set(cx, cz, 1 / L.size, 1);
    }
  }
}
