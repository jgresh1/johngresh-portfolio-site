// roomlight.js — the light in the hangar. The hall never moves, so how light travels in it was worked out once by a
// path tracer (tools/bake_hall.mjs) and is shipped as one picture (assets/hall/light.webp). It holds, for each of
// eight sources by itself (the four lamp banks, the daylight through the panes, what comes in at the inner and the
// outer half of the open door, and what the morning sun's patches throw back): the light that lands on the floor, the walls and the roof, and the light that
// arrives from six sides at a grid of points in the air, which lights the steelwork, the props and the aircraft.
// The sources are added up by weight into one half-float atlas whenever a lamp or the door changes, so the banks
// still come on one after another.
//
// Each aircraft also has its own two small tables in the atlas' alpha: how much of the light reaches the floor under
// and around it, and how much reaches points close to its skin. They travel with the aircraft.
//
// The atlas reaches every lit material in the hangar's scene, whoever wrote it, as the picture of a spot light that
// gives no light of its own; four more such lights carry where the aircraft stand. No other scene has a spot light
// with a picture, so nothing outside the hangar is touched.
//
// The morning sun itself (the title) is worked out where it lands and not stored: the way back to the sun is followed to
// the window or the clear roof sheet it leaves by, past the roof beams. The farther off the opening, the softer its edge,
// as the sun is a disc and not a point. What stands lower (aircraft, crane, equipment) shades by the shadow map.
import * as THREE from 'three';
import { DATA } from './roomdata.js';

export const ROOM = { W: 80, ZF: -38, ZB: 32, H: 15.2 };
// where things lie in the atlas (texels). Floor, walls 0.2 m; roof 0.5 m; the air every 2.5 m or so.
export const ATLAS = {
  w: 800, h: 512, sets: 8,
  floor: { x: 0, y: 0, w: 400, h: 350 },
  left: { x: 0, y: 350, w: 350, h: 76 }, right: { x: 350, y: 350, w: 350, h: 76 },
  front: { x: 0, y: 426, w: 400, h: 76 }, back: { x: 400, y: 426, w: 400, h: 76 },
  roof: { x: 400, y: 0, w: 160, h: 140 },
  air: { x: 400, y: 140, n: [33, 9, 29], lo: [-39.4, 0.35, -37.6], st: [2.4625, 1.78, 2.4643] },
};
// The morning sun: which way it travels, the row of windows it comes in by, and the roof sheets that are clear and not
// milky (eight columns nine metres apart, twelve rows six metres apart, a bit for each row).
export const BEAM = (() => { const l = Math.hypot(1, .405, .25); return { dir: [1 / l, -.405 / l, .25 / l], win: { y0: 10.47, y1: 14.03, half: 2.27, bar: .965 }, sheet: { x: 1.5, z: 2.1 },
  clear: [[3, 6], [1, 4, 5], [2, 4, 6], [2, 3, 5], [1, 5, 8], [3, 6], [2, 4, 9], [1, 5]].map((c) => c.reduce((s, r) => s | 1 << r, 0)) }; })();
// on a clear morning the light from the sky is cooler than the sun's beside it
export const MORNING = [.90, .985, 1.13];
// the aircraft, in the order their marker lights are added: floor table (metres from the stand) and table of the air
export const PADS = [
  { id: 'sr71', own: true, foot: { x: 270, y: 0, w: 183, h: 312, lo: [-10.98, -22.5], st: 0.12 }, air: { x: 0, y: 0, n: [27, 10, 50], lo: [-9.1, 0.15, -20.7], st: [0.7, 0.72, 0.7] } },
  { id: 'pulqui', own: true, foot: { x: 453, y: 174, w: 188, h: 200, lo: [-7.52, -7.8], st: 0.08 }, air: { x: 453, y: 0, n: [28, 9, 29], lo: [-6.075, 0.12, -6.3], st: [0.45, 0.45, 0.45] } },
  { id: 'ad1', foot: { x: 203, y: 312, w: 175, h: 198, lo: [-7, -8.3], st: 0.08 }, air: { x: 0, y: 312, n: [29, 7, 33], lo: [-5.6, 0.1, -6.9], st: [0.4, 0.36, 0.4] } },
  { id: 'katy', foot: { x: 641, y: 174, w: 132, h: 137, lo: [-4.62, -5.2], st: 0.07 }, air: { x: 378, y: 374, n: [19, 9, 21], lo: [-3.06, 0.1, -3.9], st: [0.34, 0.34, 0.34] } },
];
// The YB-49 stands alone, so its tables need no room beside the others': they are a picture of their own (assets/hall/wing.webp,
// `node tools/bake_hall.mjs --wing`), as large as the whole atlas, fetched with the aircraft and laid over theirs while it
// stands there. It has the first one's lamp too, at twice the strength to tell the two apart.
export const WING = { id: 'yb49', own: true, foot: { x: 0, y: 0, w: 624, h: 260, lo: [-31.2, -12], st: 0.1 }, air: { x: 0, y: 262, n: [80, 9, 32], lo: [-27.65, 0.15, -9.4], st: [0.7, 0.75, 0.7] } };

// a picture that holds numbers: read point by point, given back to the browser once it is on the graphics card
const table = (im) => { const t = new THREE.Texture(im); t.flipY = false; t.generateMipmaps = false; t.minFilter = t.magFilter = THREE.NearestFilter; t.premultiplyAlpha = false; t.colorSpace = THREE.NoColorSpace; t.needsUpdate = true; t.onUpdate = () => { im.close?.(); t.onUpdate = null; }; return t; };
const f = (v) => { const s = String(+v.toFixed(5)); return /[.e]/.test(s) ? s : s + '.'; };
const vec = (...a) => `vec${a.length}(${a.map(f).join(',')})`;
const A = ATLAS, PROBE = [0, 1.5, -1];                       // where the hall's own reflections were taken from (hangar.js)
// own: the model knows how much of the open air each of its points sees, but nothing of the floor it stands on. What this
// table says is both, so there it counts for a part only.
const pad = (P, i) => {
  const own = (s) => P.own ? `pow( ${s}, .6 )` : s, two = i === 0, W = two ? WING : P, top = (v) => v.n.map((n, k) => v.lo[k] + (n - 1) * v.st[k]);
  const g = P.foot, G = W.foot, v = P.air, V = W.air, pick = (a, b) => two && a !== b ? `( w ? ${b} : ${a} )` : a;
  const solid = (q, n) => `hlSolid( ${q}, ${n}, lo, st, ${pick(vec(...v.n), vec(...V.n))}, ${pick(vec(v.x, v.y), vec(V.x, V.y))} )`;
  return `
    if ( spotLights[ ${i + 1} ].color.r > 0. ) {
      vec3 q = p - hlWorld( spotLights[ ${i + 1} ].position );${two ? ` bool w = spotLights[ ${i + 1} ].color.r > 1.5;` : ''}
      #ifdef HALL_FLOOR
      vec2 t = ( q.xz - ${pick(vec(...g.lo), vec(...G.lo))} ) * ${pick(f(1 / g.st), f(1 / G.st))}, e = min( t, ${pick(vec(g.w, g.h), vec(G.w, G.h))} - t );
      if ( min( e.x, e.y ) > .5 ) sh *= mix( 1., hlAt( t + ${pick(vec(g.x, g.y), vec(G.x, G.y))} ).a, smoothstep( 0., 9., min( e.x, e.y ) ) );
      #else
      vec3 lo = ${pick(vec(...v.lo), vec(...V.lo))}, st = ${pick(vec(...v.st.map((s) => 1 / s)), vec(...V.st.map((s) => 1 / s)))}, e = min( q - lo, ${pick(vec(...top(v)), vec(...top(V)))} - q );
      float in_ = min( min( e.x, e.z ), e.y + ${pick(f(v.st[1]), f(V.st[1]))} );
      if ( in_ > 0. ) {
        in_ = smoothstep( 0., ${pick(f(v.st[0] * 1.5), f(V.st[0] * 1.5))}, in_ );
        sh *= ${own(`mix( 1., ${solid(`q + n * ${f(v.st[0] * 0.55)}`, 'n')}, in_ )`)};
        #ifndef HL_SMALL
        so *= ${own(`mix( 1., ${solid(`q + ( n + r ) * ${f(v.st[0] * 0.5)}`, 'r')}, in_ )`)};
        #endif
      }
      #endif
    }`; };
const GLSL = /* glsl */`
#if NUM_SPOT_LIGHT_MAPS > 0
  vec4 hlAt( vec2 t ) { return textureLod( spotLightMap[ 0 ], t * ${vec(1 / A.w, 1 / A.h)}, 0. ); }
  vec3 hlWorld( vec3 v ) { return ( ( vec4( v, 1. ) - viewMatrix[ 3 ] ) * viewMatrix ).xyz; }
  // the light arriving from the six sides, taken together for a surface that faces n
  vec3 hlAir( vec3 p, vec3 n ) {
    const vec3 N = ${vec(...A.air.n)};
    vec3 g = clamp( ( p - ${vec(...A.air.lo)} ) * ${vec(...A.air.st.map((s) => 1 / s))}, vec3( 0. ), N - 1. ), w = n * n, s = step( n, vec3( 0. ) ) + vec3( 0., 2., 4. );
    float l = min( floor( g.y ), N.y - 2. ), u = g.y - l;
    vec2 a = ${vec(A.air.x + 0.5, A.air.y + 0.5)} + g.xz + vec2( l * N.x, 0. ), b = a + vec2( N.x, 0. );
    vec2 x = vec2( 0., s.x * N.z ), y = vec2( 0., s.y * N.z ), z = vec2( 0., s.z * N.z );
    return mix( hlAt( a + x ).rgb, hlAt( b + x ).rgb, u ) * w.x + mix( hlAt( a + y ).rgb, hlAt( b + y ).rgb, u ) * w.y + mix( hlAt( a + z ).rgb, hlAt( b + z ).rgb, u ) * w.z;
  }
  float hlSolid( vec3 q, vec3 n, vec3 lo, vec3 st, vec3 N, vec2 o ) {
    vec3 g = clamp( ( q - lo ) * st, vec3( 0. ), N - 1. ), w = n * n, s = step( n, vec3( 0. ) ) + vec3( 0., 2., 4. );
    float l = min( floor( g.y ), N.y - 2. ), u = g.y - l;
    vec2 a = o + .5 + g.xz + vec2( l * N.x, 0. ), b = a + vec2( N.x, 0. );
    vec2 x = vec2( 0., s.x * N.z ), y = vec2( 0., s.y * N.z ), z = vec2( 0., s.z * N.z );
    return dot( w, vec3( mix( hlAt( a + x ).a, hlAt( b + x ).a, u ), mix( hlAt( a + y ).a, hlAt( b + y ).a, u ), mix( hlAt( a + z ).a, hlAt( b + z ).a, u ) ) );
  }
  // what the aircraft keep off: the light (sh) and the reflection along r (so)
  void hlShade( vec3 p, vec3 n, vec3 r, out float sh, out float so ) {
    sh = 1.; so = 1.;${PADS.map(pad).join('')}
    #ifdef HL_SMALL
      so = sh;
    #endif
  }
  vec3 hlSky( vec3 n ) { vec3 up = vec3( .70, 1.16, 1.95 ), side = vec3( 1.05, 1.22, 1.62 ), dn = vec3( .66, .82, 1.08 ); return mix( side, n.y > 0. ? up : dn, n.y * n.y ); }
  // past the doors, or on the outer face of one
  float hlOutside( vec3 p, vec3 n ) { return smoothstep( -38.6, -41.4, p.z + min( n.z, 0. ) * 2.8 * step( p.z, -37.5 ) ); }
  vec3 hlLight( vec3 p, vec3 n ) {
    vec3 c;
    #if defined( HALL_FLOOR )
      c = hlAt( clamp( ( p.xz - ${vec(-ROOM.W / 2, ROOM.ZF)} ) * 5., vec2( .5 ), ${vec(A.floor.w - 0.5, A.floor.h - 0.5)} ) + ${vec(A.floor.x, A.floor.y)} ).rgb;
    #elif defined( HALL_WALL )
      // the sheet's own map, and the ribs' leaning faces from the grid
      vec3 f = normalize( vWn ), k = abs( f ); vec2 t; float up = clamp( p.y * 5., .5, ${f(A.left.h - 0.5)} );
      if ( k.y > .7 ) t = clamp( ( p.xz - ${vec(-ROOM.W / 2, ROOM.ZF)} ) * 2., vec2( .5 ), ${vec(A.roof.w - 0.5, A.roof.h - 0.5)} ) + ${vec(A.roof.x, A.roof.y)};
      else if ( k.x > k.z ) t = vec2( clamp( ( p.z - ${f(ROOM.ZF)} ) * 5., .5, ${f(A.left.w - 0.5)} ) + ( p.x < 0. ? ${f(A.left.x)} : ${f(A.right.x)} ), up + ${f(A.left.y)} );
      else t = vec2( clamp( ( p.x + ${f(ROOM.W / 2)} ) * 5., .5, ${f(A.front.w - 0.5)} ) + ( p.z < 0. ? ${f(A.front.x)} : ${f(A.back.x)} ), up + ${f(A.front.y)} );
      c = hlAt( t ).rgb;
      #ifdef HL_SMALL
        c *= .7 + .3 * dot( n, f ) + .16 * n.y;
      #else
        c *= clamp( hlAir( p + f * .3, n ) / max( hlAir( p + f * .3, f ), vec3( 1e-4 ) ), .35, 2.2 );
      #endif
    #else
      c = hlAir( p + n * .25, n );
    #endif
    return mix( c, hlSky( n ), hlOutside( p, n ) );
  }
  // the hall's reflection, seen from where the surface is and not from where it was taken: the ray is followed to the walls
  vec3 hlRay( vec3 p, vec3 r ) {
    vec3 q = clamp( p, ${vec(-ROOM.W / 2 + 0.1, 0.02, ROOM.ZF + 0.1)}, ${vec(ROOM.W / 2 - 0.1, ROOM.H - 0.1, ROOM.ZB - 0.1)} );
    vec3 t = ( mix( ${vec(-ROOM.W / 2, 0, ROOM.ZF)}, ${vec(ROOM.W / 2, ROOM.H - 0.4, ROOM.ZB)}, step( vec3( 0. ), r ) ) - q ) / ( r + ( step( vec3( 0. ), r ) * 2. - 1. ) * 1e-5 );
    return q + r * min( t.x, min( t.y, t.z ) ) - ${vec(...PROBE)};
  }
  // how much of the sun's disc is seen past an edge x metres off, and past a bar b wide
  float hlEdge( float x, float w ) { return smoothstep( - w, w, x ); }
  float hlBar( float x, float b, float w ) { return 1. - clamp( ( b * .5 + w - abs( x ) ) / ( 2. * w ), 0., 1. ) * min( 1., b / ( 2. * w ) ); }
  float hlBeam( vec3 p ) {
    if ( spotLights[ 0 ].distance < .5 ) return 1.;
    const vec3 s = ${vec(...BEAM.dir.map((v) => -v))}; const int CLEAR[ 8 ] = int[ 8 ]( ${BEAM.clear.join(', ')} );
    if ( p.z < ${f(ROOM.ZF)} || p.x < ${f(-ROOM.W / 2)} ) return 0.;
    float t = ( ${f(-ROOM.W / 2 + 0.02)} - p.x ) / s.x, k; vec3 q = p + s * t;
    if ( q.y < 14.6 ) {
      float w = .010 + .0036 * t, z = mod( q.z + 36., 6. ) - 3.;
      k = hlEdge( ${f(BEAM.win.half)} - abs( z ), w ) * hlEdge( q.y - ${f(BEAM.win.y0)}, w ) * hlEdge( ${f(BEAM.win.y1)} - q.y, w ) * step( abs( q.z + 3. ), 36. );
      if ( k > 0. ) k *= hlBar( mod( z + ${f(BEAM.win.bar / 2)}, ${f(BEAM.win.bar)} ) - ${f(BEAM.win.bar / 2)}, .085, w ) * hlBar( q.y - 11.65, .08, w ) * hlBar( q.y - 12.85, .08, w );
    } else {
      t = ( ${f(ROOM.H - 0.02)} - p.y ) / s.y; q = p + s * t; float w = .010 + .0036 * t; vec2 c = floor( ( q.xz + 36. ) / vec2( 9., 6. ) ), r = q.xz + vec2( 31.5, 33. ) - c * vec2( 9., 6. );
      k = c.x < 0. || c.x > 7. || c.y < 0. || c.y > 11. ? 0. : float( ( CLEAR[ int( c.x ) ] >> int( c.y ) ) & 1 );
      k *= hlEdge( ${f(BEAM.sheet.x)} - abs( r.x ), w ) * hlEdge( ${f(BEAM.sheet.z)} - abs( r.y ), w );
      if ( k > 0. ) k *= hlBar( mod( q.x + 39., 4. ) - 2., .16, w ) * hlBar( abs( r.y ) - .7, .05, w );                // the purlin under the sheet, and where sheets lap
    }
    if ( k > 0. ) for ( int i = 0; i < 2; i ++ ) {                                                     // the roof beams' two chords, every six metres
      float u = ( ( i == 0 ? 14.95 : 13.18 ) - p.y ) / s.y; if ( u > 0. && u < t ) k *= hlBar( mod( p.z + s.z * u + 39., 6. ) - 3., ${f(0.25 + 0.2 * 0.25 / 0.405)}, .008 + .0036 * u );
    }
    return k;
  }
  // What a surface mirrors of the hall. A morning sky is many times brighter than a wall indoors, more than the picture
  // the reflection is taken from holds: in smooth paint, where a pane keeps its shape, that brightness is put back. Rough
  // paint spreads the panes over half the hall and would lie under an even grey veil: at a glance its grain stands in its
  // own way, so it keeps less of the light and more of the direction it comes from.
  // That holds for sheets that are nearly flat. On a tight curve the sharper picture is squeezed into bright lines, like
  // wet plastic. HL_MATT (the SR-71's paint) looks the hall up as rough as the paint is, without panes or colour, and along
  // the ray itself: so wide a spread has no one spot on a wall, and followed to one it shows the foot of the wall as an edge.
  #if defined( STANDARD ) && defined( USE_ENVMAP ) && defined( ENVMAP_TYPE_CUBE_UV )
  vec3 hlMirror( vec3 p, vec3 r, float rough, float nv ) {
    #ifndef HALL_OWN
      float dull = smoothstep( .32, .58, rough ), look = rough * ( 1. - .62 * dull ), grey = .5 * dull, pane = 1. - .45 * dull, l; vec3 d = hlRay( p, r );
      #ifdef HL_MATT
        dull = smoothstep( .2, .42, rough ); look = rough; grey = .9 * dull; pane = 1. - dull; d = mix( normalize( d ), r, dull );
      #endif
      vec3 c = textureCubeUV( envMap, d, look ).rgb; l = dot( c, vec3( .2126, .7152, .0722 ) );
      c = mix( c, vec3( l ), grey ) * ( 1. + 3.5 * step( .5, spotLights[ 0 ].distance ) * smoothstep( .45 - .2 * dull, 1.1 - .4 * dull, l ) * pane );
      return c * ( 1. - dull * mix( .52, .22, nv ) );
    #else
      return textureCubeUV( envMap, hlRay( p, r ), rough ).rgb;
    #endif
  }
  #endif
  float hlFar( vec3 p, vec3 r ) { return length( hlRay( p, r ) + ${vec(...PROBE)} - p ); }
#endif
`;

let done = false;
export function installRoomLight(light) {
  if (done) return; done = true;
  const C = THREE.ShaderChunk, swap = (chunk, from, to) => { if (!C[chunk].includes(from)) { console.warn('roomlight: ' + chunk + ' is not as expected'); return; } C[chunk] = C[chunk].replace(from, to); };
  // Three softens a shadow's edge with five samples turned by a pattern that is the same in every frame, so gathering
  // frames never wears the pattern away. In the hall it turns from frame to frame (the lens sends the number along in the
  // lamp's distance, whose whole part says whether the sun is in).
  swap('shadowmap_pars_fragment', 'interleavedGradientNoise( gl_FragCoord.xy )', `interleavedGradientNoise( gl_FragCoord.xy
					#if NUM_SPOT_LIGHT_MAPS > 0
						+ fract( spotLights[ 0 ].distance ) * 715.29
					#endif
					)`);
  C.shadowmap_pars_fragment += (light ? '\n#define HL_SMALL\n' : '') + GLSL;
  swap('lights_fragment_begin', '#if ( NUM_SPOT_LIGHTS > 0 ) && defined( RE_Direct )', '#if ( NUM_SPOT_LIGHTS > 0 ) && ( NUM_SPOT_LIGHT_MAPS == 0 ) && defined( RE_Direct )');
  swap('lights_fragment_begin', 'getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight );\n\t\t#if NUM_SPOT_LIGHT_MAPS > 0\n\t\tdirectLight.color *= hlBeam( hlWorld( geometryPosition ) );\n\t\t#endif');
  swap('lights_fragment_maps', '#if defined( RE_IndirectDiffuse )', `
#if NUM_SPOT_LIGHT_MAPS > 0
	vec3 hlP = hlWorld( geometryPosition ), hlN = normalize( ( vec4( geometryNormal, 0. ) * viewMatrix ).xyz ), hlV = normalize( ( vec4( geometryViewDir, 0. ) * viewMatrix ).xyz );
	float hlSh, hlSo;
	#ifdef STANDARD
		vec3 hlR = normalize( mix( reflect( - hlV, hlN ), hlN, pow4( material.roughness ) ) );
	#else
		vec3 hlR = hlN;
	#endif
	#ifdef AC_LIT
		hlSh = 1.; hlSo = 1.;          // this one brings its own shade for standing on a floor (skin.js), finer than the tables here
	#else
		hlShade( hlP, hlN, hlR, hlSh, hlSo );
	#endif
	vec3 hlL = hlLight( hlP, hlN );
	iblIrradiance += PI * hlSh * hlL;
	#ifndef HALL_OWN
		// What a machine's paint gives off by itself was chosen for a camera at 1.6, not for this hall's. The part that is
		// (nearly) only its own colour again stands for light thrown back in a duct or a bay, so it rises and falls with the light there.
		if ( spotLights[ 0 ].decay < .99 ) {
			vec3 hlD = max( diffuseColor.rgb, vec3( .02 ) ), hlE = totalEmissiveRadiance / hlD, hlB = hlD * min( hlE, vec3( min( hlE.r, min( hlE.g, hlE.b ) ) * 1.25 ) );
			totalEmissiveRadiance = ( totalEmissiveRadiance - hlB + hlB * clamp( dot( hlL, vec3( .2126, .7152, .0722 ) ) / .11, 0., 1.3 ) ) * spotLights[ 0 ].decay;
		}
	#endif
	#if defined( STANDARD ) && defined( USE_ENVMAP ) && defined( ENVMAP_TYPE_CUBE_UV ) && defined( RE_IndirectSpecular )
		float hlOut = hlOutside( hlP, hlN );
		radiance += mix( hlMirror( hlP, hlR, material.roughness, saturate( dot( hlN, hlV ) ) ), hlSky( hlR ), hlOut ) * envMapIntensity * hlSo;
		#ifdef USE_CLEARCOAT
			vec3 hlC = reflect( - hlV, normalize( ( vec4( geometryClearcoatNormal, 0. ) * viewMatrix ).xyz ) );
			clearcoatRadiance += mix( hlMirror( hlP, hlC, material.clearcoatRoughness, saturate( dot( hlN, hlV ) ) ), hlSky( hlC ), hlOut ) * envMapIntensity * hlSo;
		#endif
	#endif
#else
#if defined( RE_IndirectDiffuse )`);
  C.lights_fragment_maps += '\n#endif';
}

export class RoomLight {
  // light: phones and weak cards look the tables up half as often
  constructor(renderer, scene, light = false) {
    installRoomLight(light);
    this.r = renderer;
    this.rt = new THREE.WebGLRenderTarget(A.w, A.h, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, generateMipmaps: false });
    const blank = new THREE.DataTexture(new Uint8Array([90, 90, 90, 255]), 1, 1); blank.needsUpdate = true;
    this.w = { value: new Float32Array(A.sets) }; this.tint = { value: Array.from({ length: A.sets }, (_, i) => i === 7 ? new THREE.Color(0xffd3a1) : new THREE.Color(1, 1, 1)) };
    this.U = { src: { value: blank }, have: { value: 0 }, wide: { value: blank }, alone: { value: 0 }, studio: { value: 0 }, w: this.w, tint: this.tint, scale: { value: DATA.scale.map((s) => new THREE.Vector4(...s)) } };
    const m = new THREE.ShaderMaterial({ uniforms: this.U, depthTest: false, depthWrite: false, glslVersion: THREE.GLSL3, vertexShader: 'void main(){ gl_Position = vec4( position.xy, 0., 1. ); }',
      fragmentShader: `precision highp float; layout(location=0) out vec4 o; uniform sampler2D src, wide; uniform float have, alone, studio, w[${A.sets}]; uniform vec3 tint[${A.sets}]; uniform vec4 scale[${A.sets}];
      void main(){
        ivec2 p = ivec2( gl_FragCoord.xy ); vec3 c = vec3( 0. ); float a = 1.;
        bool roof = p.x >= ${A.roof.x} && p.x < ${A.roof.x + A.roof.w} && p.y < ${A.roof.h}, air = p.x >= ${A.air.x} && p.y >= ${A.air.y} && p.y < ${A.left.y};
        vec4 part = p.y >= ${A.left.y} ? vec4( 0., 1., 0., 0. ) : roof ? vec4( 0., 0., 1., 0. ) : air ? vec4( 0., 0., 0., 1. ) : vec4( 1., 0., 0., 0. );
        if ( have > .5 ) {
          for ( int i = 0; i < ${A.sets}; i ++ ) { if ( w[ i ] <= 0. ) continue; vec3 v = texelFetch( src, p + ivec2( 0, i * ${A.h} ), 0 ).rgb; c += v * v * dot( scale[ i ], part ) * tint[ i ] * w[ i ]; }
          a = alone < .5 ? texelFetch( src, p + ivec2( 0, ${A.sets * A.h} ), 0 ).g : alone > 1.5 ? texelFetch( wide, p, 0 ).g : .8944; a *= a * 1.25;
        } else c = vec3( .10, .104, .11 ) * ( w[ 0 ] + w[ 1 ] + w[ 2 ] + w[ 3 ] + w[ 4 ] * 2. ) * .2;
        // the engine by itself in front of a studio sweep: a broad light above, a fill from each side
        if ( studio > .5 ) { int d = ( p.y - ${A.air.y} ) / ${A.air.n[2]}; c = air ? ( d == 2 ? vec3( .92, .95, 1. ) : d == 3 ? vec3( .07, .08, .10 ) : d == 1 ? vec3( .44, .43, .40 ) : vec3( .30, .33, .38 ) ) : c; a = 1.; }
        o = vec4( c, a );
      }` });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m); this.quad.frustumCulled = false; this.eye = new THREE.Camera(); this.key = '';
    const lamp = this.lamp = new THREE.SpotLight(0xffffff, 1); lamp.map = this.rt.texture; lamp.name = 'hall light'; lamp.position.set(0, 10, 0); scene.add(lamp, lamp.target);
    this.marks = PADS.map((p) => { const l = new THREE.SpotLight(0xffffff, 1); l.name = 'stand ' + p.id; scene.add(l); return l; });
    this.ready = fetch('./assets/hall/light.webp?v=' + DATA.v).then((q) => { if (!q.ok) throw Error(q.status); return q.blob(); }).then((b) => createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })).then((im) => {
      this.U.src.value = table(im); this.U.have.value = 1; this.key = '';
    }).catch((e) => console.warn('hall light', e));
  }
  // the YB-49's own tables: 1 it stands there without them yet, 2 with them. (A copy of the page without the file goes on without.)
  wing() {
    return this.wingAsked ||= fetch('./assets/hall/wing.webp?v=' + DATA.wing).then((q) => { if (!q.ok) throw Error(q.status); return q.blob(); }).then((b) => createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })).then((im) => {
      this.U.wide.value = table(im); this.wingHere = true;
    }).catch((e) => console.warn('hall light', e));
  }
  // where an aircraft stands (or that it is not there). True if the atlas has to be mixed again for it.
  stand(id, x, z, on = true) {
    if (id === WING.id) {
      const now = on ? this.wingHere ? 2 : 1 : 0, l = this.marks[0], turned = now !== this.U.alone.value; this.U.alone.value = now; if (turned) this.key = '';
      if (on) { l.position.set(x, 0, z); l.intensity = 2; } return turned;
    }
    const l = this.marks[PADS.findIndex((p) => p.id === id)]; l.position.set(x, 0, z); l.intensity = on ? 1 : 0; return false;
  }
  // w: eight weights. exposure: the camera's, for paint that gives light by itself. Redrawn only when something has moved.
  mix(w, studio = false, exposure = 7.2) {
    const key = w.map((v) => v.toFixed(3)).join() + studio + exposure + this.U.have.value; if (key === this.key) return false;
    this.key = key; this.w.value.set(w); this.U.studio.value = studio ? 1 : 0; this.lamp.decay = studio ? 1 : 1.6 / exposure; this.lamp.distance = w[7] > 0 ? 1 : 0; this.tint.value[4].setRGB(...(w[7] > 0 ? MORNING : [1, 1, 1]));
    const r = this.r, was = r.getRenderTarget(), sc = r.getScissorTest(), ac = r.autoClear; r.setScissorTest(false); r.setRenderTarget(this.rt); r.render(this.quad, this.eye); r.setRenderTarget(was); r.setScissorTest(sc);
    return true;
  }
  dispose() { this.rt.dispose(); this.U.src.value.dispose(); this.quad.geometry.dispose(); this.quad.material.dispose(); }
}
