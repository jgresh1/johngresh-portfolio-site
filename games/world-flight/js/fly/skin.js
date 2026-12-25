// skin.js: how the surface of an aircraft takes the light, and what it is made of from a hand's breadth away.
//
// Three things live here, all taken over from the YB-49 page and cut to what these aircraft need:
//   1. the shade    the model carries, for every point, how much of the sky, of what lies below and of the hangar's
//                   floor reaches it (tools/bake_shade.py). `lit` makes a material use it: the light from around is
//                   dimmed where the aircraft stands in its own way, mirrored light too, and from below comes the
//                   colour of the ground that is really there.
//   2. the detail   small tiling pictures of surfaces (sprayed paint, rolled sheet, weave, leather, castings ...),
//                   drawn once on the graphics card (`makeDetail`), no download. Each dot holds a slope, a change of
//                   gloss and a change of lightness.
//   3. surfaces     `surface(name)`: one shader for everything inside and on the gear, told by numbers what it is.
//                   Paint chips where an edge is sharp, dirt stays in corners.
import * as THREE from 'three';
import { patch } from '../atmo.js';
import { FINE, calm } from './finish.js';

/* ------------------------------------------------------------------ 1. the shade */
// stand: 1 = on its wheels, 0 = in the air. upK: how much brighter it is above than below. ground: a small copy of
// the picture of the ground round the aircraft, with ever coarser versions of itself (the size it covers, its middle)
// amb: how much of the sky's light, of the fill light and of what is mirrored counts, and how far the sky's blue is taken
// back. The page's sky is drawn about three times as bright beside sunlit paint as a real one, which is right for the
// picture; let at full strength onto the aircraft it drowned the sun, and everything was one flat pale blue.
const blank = new THREE.DataTexture(new Uint8Array([110, 110, 110, 255]), 1, 1); blank.needsUpdate = true;
export const LIGHT = { uStand: { value: 1 }, uUpK: { value: 1.3 }, uGnd: { value: blank }, uGndX: { value: new THREE.Vector4(0, 0, 0, 0) }, uSwept: { value: 0 }, uGndH: { value: 0 }, uAmb: { value: new THREE.Vector4(1, 1, 1, 0) }, uBare: { value: 0 } };

const VERT_PARS = (baked, sweep) => /* glsl */`
  ${baked ? 'attribute vec4 aSh; varying vec4 vSh;' : ''} ${sweep ? 'attribute vec3 aSh2;' : ''} uniform float uStand, uSwept; varying float vUp; varying vec3 vSn;`;
const VERT = (baked, sweep) => /* glsl */`
  vUp = normalize( mat3( modelMatrix ) * vec3( 0.0, 0.0, 1.0 ) ).y; vSn = normal;
  ${baked ? `{ vec3 s = ${sweep ? 'mix( aSh.xyz, aSh2, uSwept )' : 'aSh.xyz'}; vSh = vec4( s.x, mix( s.y, s.z, uStand ), aSh.w, s.x + s.y ); }` : ''}`;
const FRAG_PARS = (baked) => /* glsl */`
  #define AC_LIT
  ${baked ? '#define AC_SHADE\n  varying vec4 vSh;' : ''} varying float vUp; varying vec3 vSn;
  uniform float uUpK, uStand, uBare; uniform vec4 uAmb; uniform sampler2D uGnd; uniform vec4 uGndX;
  float acUp = 1.0, acDn = 1.0, acOpen = 1.0, acOwn = 1.0;      // share of the light from above and from below that gets here; the smaller; and what a groove in the surface itself takes away
  float acDir( float y ){ return mix( acDn, acUp, smoothstep( -0.35, 0.35, y ) ); }
  // a lamp has no shadow of its own here: where the part cannot see that half of the room, it cannot see the lamp
  float acLamp( vec3 dirV ){ return mix( 0.08, 1.0, smoothstep( 0.04, 0.62, acDir( transformDirectionByInverseViewMatrix( dirV, viewMatrix ).y ) ) ) * acOwn; }
  // the ground below against the plain grey the sky picture has there
  vec3 acGround( vec2 xz, float wide ){ vec2 u = ( xz - uGndX.xy ) * uGndX.z + 0.5; vec2 dx = dFdx( u ), dy = dFdy( u );
    float lod = max( 0.5 * log2( max( max( dot( dx, dx ), dot( dy, dy ) ), 1e-12 ) ) + 9.0, log2( max( wide * uGndX.z * 512.0, 1.0 ) ) );
    vec2 e = smoothstep( vec2( 0.5 ), vec2( 0.40 ), abs( u - 0.5 ) ); vec3 g = max( textureLod( uGnd, u, lod ).rgb * 5.6, 0.12 ); g *= min( 1.0, 2.6 / max( g.r, max( g.g, g.b ) ) );      // (held as a whole: channel by channel, pale desert came back as yellow)
    g = mix( vec3( dot( g, vec3( 0.3, 0.59, 0.11 ) ) ), g, 0.5 );      // the ground as it is shown is about half as strong in colour as the pictures it is made of
    return mix( vec3( 1.0 ), g, e.x * e.y * uGndX.w ); }`;
const OPEN = (open) => /* glsl */`
  { float n = clamp( normalize( vSn ).z * faceDirection, -1.0, 1.0 ), su = 0.5 + 0.5 * n;
    ${open ? `vec2 s = vec2( ${open[0].toFixed(3)}, ${open[1].toFixed(3)} ) * vec2( su, 1.0 - su );` : 'vec2 s = vSh.xy;'}
    float a = clamp( ( s.x + 0.045 ) / ( su + 0.045 ), 0.0, 1.0 ), b = clamp( ( s.y + 0.045 ) / ( 1.045 - su ), 0.0, 1.0 ), k = 0.5 + 0.5 * vUp;
    acUp = mix( b, a, k ); acDn = mix( a, b, k ); acOpen = mix( b, a, su ); }`;
const AROUND = /* glsl */`
  { vec3 acN = transformDirectionByInverseViewMatrix( geometryNormal, viewMatrix ), acG = transformDirectionByInverseViewMatrix( nonPerturbedNormal, viewMatrix ), acV = transformDirectionByInverseViewMatrix( geometryViewDir, viewMatrix );
    float w = 0.5 + 0.5 * acN.y, up = w * uUpK / ( w * uUpK + 1.0 - w ), o = mix( acDn, acUp, up ) * mix( 1.0, acOwn, 0.8 );
    vec3 from = vec3( 1.0 );
    if ( uGndX.w > 0.0 ) from = mix( acGround( vWp.xz, 260.0 ), vec3( 1.0 ), up );
    irradiance *= o * from * uAmb.y;
    #ifdef USE_ENVMAP
    iblIrradiance = mix( iblIrradiance, vec3( dot( iblIrradiance, vec3( 0.25, 0.65, 0.10 ) ) ), uAmb.w ) * o * from * uAmb.x;
    #endif
    vec3 R = reflect( - acV, acN ); float oR = acDir( R.y ), nv = saturate( dot( geometryNormal, geometryViewDir ) );
    float so = saturate( pow( nv + oR, exp2( - 16.0 * material.roughness - 1.0 ) ) - 1.0 + oR ), hz = clamp( 1.0 + 1.6 * dot( R, acG ), 0.0, 1.0 ); so *= hz * hz * acOwn;
    // what stands in the way of a reflection is itself lit about as this spot is
    vec3 back = ( irradiance + iblIrradiance ) * RECIPROCAL_PI * 0.55 * ( 1.0 - so );
    #if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
    vec3 g = vec3( 1.0 );
    if ( uGndX.w > 0.0 && R.y < 0.0 ) { float t = max( vWp.y - uGndH, 1.0 ) / max( - R.y, 0.03 ); g = mix( vec3( 1.0 ), acGround( vWp.xz + R.xz * t, t * ( 0.02 + 1.6 * material.roughness * material.roughness ) ), smoothstep( 0.0, -0.16, R.y ) ); }
    float soft = smoothstep( 0.08, 0.50, material.roughness ) * ( 1.0 - uBare * metalnessFactor ); radiance = mix( radiance, vec3( dot( radiance, vec3( 0.25, 0.65, 0.10 ) ) ), uAmb.w * soft ) * mix( 1.0, uAmb.z, soft );
    radiance = radiance * so * g + back;
    #ifdef USE_CLEARCOAT
    clearcoatRadiance = clearcoatRadiance * so * g + back;
    #endif
    #endif
  }`;

// make a material (one that atmo.js `patch` has been through) take the shade. `open`: for a part whose model has no
// stored shade, how much of above and below it sees; `sweep`: it has a second set for the wing turned.
const LIT = new WeakSet();
export function lit(mat, { open = null, sweep = false, glass = false, inside = false } = {}) {
  if (LIT.has(mat)) return mat; LIT.add(mat);
  const was = mat.onBeforeCompile, key = mat.customProgramCacheKey();
  mat.customProgramCacheKey = () => key + '-lit' + (open ? open.join('_') : '') + (sweep ? 's' : '') + (glass ? 'g' : '') + (inside ? 'i' : '');
  mat.onBeforeCompile = function (sh, r) {
    was.call(this, sh, r); Object.assign(sh.uniforms, LIGHT);
    if (!/varying vec3 vWp;/.test(sh.vertexShader)) {          // a plain material (the pilot's cloth) does not know where in the world it is
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;').replace('#include <project_vertex>', '#include <project_vertex>\nvWp = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;');
    }
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + VERT_PARS(!open, sweep && !open)).replace('#include <project_vertex>', '#include <project_vertex>\n' + VERT(!open, sweep && !open));
    const lamps = THREE.ShaderChunk.lights_fragment_begin.replace(/get(Point|Spot)LightInfo\([^;]*;/g, (m) => m + ' directLight.color *= acLamp( directLight.direction );');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <lights_pars_begin>', '#include <lights_pars_begin>\nuniform float uGndH;\n' + FRAG_PARS(!open))
      .replace('#include <lights_fragment_begin>', OPEN(open) + (inside ? '\n  acUp = pow( acUp, 0.55 ); acDn = pow( acDn, 0.55 ); acOpen = pow( acOpen, 0.60 );' : '') + '\n' + lamps)      // (inside a cockpit the eye has grown used to the dark)
      .replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\n' + (glass ? AROUND.replace('* 0.55 * ( 1.0 - so );', '* 0.0;').replace('smoothstep( 0.08, 0.50, material.roughness )', '1.0') : AROUND));       // what stops a pane's mirror image is seen through the pane anyway
  };
  return mat;
}

// the shade a pack carries (tools/bake_shade.py), as the four numbers a vertex the shader wants. A pack without one is lit all round.
export function shadeOf(geo, buf, g) {
  const n = g.verts, take = (o, k) => { const s = new Uint8Array(buf, o, n * k), a = new Uint8Array(n * k); for (let c = 0; c < k; c++) for (let i = 0, j = c * n; i < n; i++) a[i * k + c] = s[j + i]; return new THREE.BufferAttribute(a, k, true); };
  if (g.sh === undefined) { geo.setAttribute('aSh', new THREE.BufferAttribute(new Uint8Array(n * 4).fill(255), 4, true)); return; }
  geo.setAttribute('aSh', take(g.sh, 4)); if (g.sh2 !== undefined) geo.setAttribute('aSh2', take(g.sh2, 3));
}

// Points added to a mesh after it was read (the rolled lip of an intake) have no stored shade: they get what a point
// facing their way in the open would have, less and less of it the further into an intake they lie.
export function padShade(geo) {
  const was = geo.attributes.aSh, P = geo.attributes.position, N = geo.attributes.normal, n = P.count; if (!was || was.count >= n) return;
  const a = new Uint8Array(n * 4); a.set(was.array);
  for (let i = was.count; i < n; i++) { const z = N.getZ(i), deep = Math.exp(-Math.max(0, P.getX(i) - 1.48) / 0.16); a[i * 4] = 255 * (.5 + .5 * z) * .62 * deep; a[i * 4 + 1] = 255 * (.5 - .5 * z) * .72 * deep; a[i * 4 + 2] = 255 * (.5 - .5 * z) * .40 * deep; a[i * 4 + 3] = 255 * (.35 + .45 * deep); }
  geo.setAttribute('aSh', new THREE.BufferAttribute(a, 4, true));
}

// The picture of the ground round the aircraft (terrain.js, GroundBake: two sharp ones without coarser versions) is
// copied small with all its coarser versions, so that a mirror image of a whole county does not shimmer.
const COPY = { rt: null, sc: null, cam: null, at: new THREE.Vector3(1e9, 0, 0), due: 0 };
// bare: an aircraft of unpainted metal. It has no colour of its own under the sun: all one sees of it is mirrored, so what it mirrors has to be as bright
// and as blue as the sky beside it in the picture.
export function outdoors(ATMO, bare = 0) { LIGHT.uBare.value = bare; const s = Math.min(1, ATMO.sunLight * (ATMO.sunCut ?? 1) * 1.15), m = (a) => 1 + (a - 1) * s; LIGHT.uAmb.value.set(m(.55), m(.34), m(.62), .56 * s); }
export function groundCopy(renderer, U, pos, agl) {
  const now = performance.now(); LIGHT.uGndH.value = pos.y - agl;
  if (!U.tGroundB.value || U.uGroundB.value.w < .5) { LIGHT.uGndX.value.w = 0; return; }
  const G = LIGHT.uGndX.value; if (COPY.rt && G.w < 1) G.w = Math.min(1, G.w + .03);          // (the ground's picture may come in while the aircraft is seen: its colour fades in)
  if (now < COPY.due && Math.hypot(pos.x - COPY.at.x, pos.z - COPY.at.z) < 900) return;
  if (!COPY.rt) {
    COPY.rt = new THREE.WebGLRenderTarget(512, 512, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    COPY.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); COPY.sc = new THREE.Scene();
    const m = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { ...U, uMid: { value: new THREE.Vector3() } }, vertexShader: 'varying vec2 v; void main(){ v = position.xy; gl_Position = vec4( position.xy, 0.0, 1.0 ); }',
      fragmentShader: `varying vec2 v; uniform vec3 uMid; uniform sampler2D tGroundA, tGroundB; uniform vec4 uGroundA, uGroundB;
        void main(){ vec3 s = vec3( 0.0 ); for ( int i = 0; i < 9; i ++ ) { vec2 xz = uMid.xy + ( v + ( vec2( mod( float( i ), 3.0 ), floor( float( i ) / 3.0 ) ) - 1.0 ) * 0.0013 ) * uMid.z * 0.5;
          vec2 a = vec2( xz.x - uGroundA.x, uGroundA.y - xz.y ) * uGroundA.z + 0.5, b = vec2( xz.x - uGroundB.x, uGroundB.y - xz.y ) * uGroundB.z + 0.5, e = abs( a - 0.5 );
          s += mix( texture2D( tGroundB, b ).rgb, texture2D( tGroundA, a ).rgb, uGroundA.w * ( 1.0 - smoothstep( 0.44, 0.49, max( e.x, e.y ) ) ) ); } gl_FragColor = vec4( s / 9.0, 1.0 ); }` });
    const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m); q.frustumCulled = false; COPY.sc.add(q); COPY.m = m;
  }
  const size = 9000; COPY.m.uniforms.uMid.value.set(pos.x, pos.z, size); COPY.at.copy(pos); COPY.due = now + 4000;
  const rt = renderer.getRenderTarget(), tone = renderer.toneMapping, au = renderer.autoClear; renderer.toneMapping = THREE.NoToneMapping; renderer.autoClear = true;
  renderer.setRenderTarget(COPY.rt); renderer.render(COPY.sc, COPY.cam); renderer.setRenderTarget(rt); renderer.toneMapping = tone; renderer.autoClear = au;
  LIGHT.uGnd.value = COPY.rt.texture; G.set(pos.x, pos.z, 1 / size, G.w || .03);
}

/* ------------------------------------------------------------------ 2. the detail pictures */
// Each tiles. RG = slope of the surface (0.5 = flat), B = change of roughness, A = change of lightness (0.5 = none).
const NOISE2 = /* glsl */`
float h11(float p){ p = fract(p * .1031); p *= p + 33.33; p *= p + p; return fract(p); }
float h21(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 h22(vec2 p){ vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
float vn(vec2 p, vec2 n){ vec2 i = floor(p), f = fract(p), u = f*f*f*(f*(f*6.-15.)+10.); vec2 a = mod(i, n), b = mod(i + 1., n);
  #define GR(c, o) dot(vec2(cos(h21(c) * 6.2832), sin(h21(c) * 6.2832)), f - o)
  float v = mix(mix(GR(a, vec2(0., 0.)), GR(vec2(b.x, a.y), vec2(1., 0.)), u.x), mix(GR(vec2(a.x, b.y), vec2(0., 1.)), GR(b, vec2(1., 1.)), u.x), u.y); return clamp(v * .85 + .5, 0., 1.); }
float fbm(vec2 uv, vec2 n, int o){ float s = 0., a = .5, w = 0.; for (int i = 0; i < 9; i++) { if (i >= o) break; s += a * vn(uv * n, n); w += a; a *= .5; n *= 2.; } return s / w; }
vec3 cell(vec2 uv, float n, float jit){ vec2 p = uv * n, i = floor(p), f = fract(p); vec3 r = vec3(9., 9., 0.);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x, y), c = mod(i + g, n), o = g + .5 + (h22(c) - .5) * jit - f; float d = dot(o, o); if (d < r.x) r = vec3(d, r.x, h21(c + 7.)); else if (d < r.y) r.y = d; }
  return vec3(sqrt(r.xy), r.z); }
float scratch(vec2 uv, float seed, float n, float wid, float lean){ float s = 0., thin = wid / max(wid, .0020); wid = max(wid, .0020);
  for (float i = 0.; i < n; i++) { float a = h11(seed + i * 7.13), b = h11(seed + i * 3.71 + .5), k = floor((h11(seed + i * 1.9) - .5) * lean + .5), l = h11(seed + i * 5.3);
    float d = abs(fract(uv.y - k * uv.x - a + .5) - .5) / sqrt(1. + k * k), x = fract(uv.x - b); s += smoothstep(wid, 0., d) * smoothstep(0., .08, x) * smoothstep(.1 + l * .7, l * .7, x) * (.4 + .6 * l); } return s * thin; }
float hair(vec2 uv, float n, float len, float wid, float keep, float seed){ float thin = sqrt(wid / max(wid, .0020 * n)); wid = max(wid, .0020 * n); vec2 p = uv * n, i = floor(p), f = fract(p); float s = 0.;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x, y), c = mod(i + g, n) + seed, h = h22(c); if (h21(c + 4.1) > keep) continue; float a = h21(c + 9.7) * 3.1416, b = (h21(c + 2.3) - .5) * .9; vec2 q = f - g - h, d = vec2(cos(a), sin(a)); float t = dot(q, d), o = q.x * d.y - q.y * d.x + b * t * t * .35, l = len * (.35 + .65 * h.x); s += smoothstep(wid, wid * .25, abs(o)) * smoothstep(l, l * .4, abs(t)) * (.4 + .6 * h.y); }
  return s * thin; }
`;
const LAYERS = {
  smooth: 'h = .02 * fbm(uv, vec2(8.), 4) - .035 * scratch(uv, 1., 22., .0011, 5.); r = (fbm(uv + .3, vec2(5.), 5) - .5) * .8 + scratch(uv, 1., 22., .0016, 5.) * .5;',
  sheet: 'float l = fbm(uv, vec2(5., 330.), 3) - .5, m = fbm(uv + .4, vec2(6.), 6) - .5; float k = hair(uv, 13., .85, .010, .55, 0.) + .6 * hair(uv, 29., .8, .014, .5, 40.) + .35 * hair(uv, 57., .7, .02, .45, 90.); h = l * .035 - k * .016; r = l * .4 + m * .34 + k * .28; a = m * .10 + l * .09 - k * .05;',
  brushed: 'float l = fbm(uv, vec2(2., 420.), 4) - .5; h = l * .5; r = l * .9 + (fbm(uv, vec2(5.), 4) - .5) * .12; a = l * .4;',
  cast: 'float g = fbm(uv, vec2(70.), 4), b = fbm(uv + .2, vec2(9.), 4); vec3 c = cell(uv, 46., 1.); h = g * .75 + b * .5 - .35 * smoothstep(.22, .0, c.x) * step(.62, c.z); r = (g - .5) * .9; a = (b - .5) * .5 + (g - .5) * .35 - .3 * smoothstep(.2, 0., c.x) * step(.62, c.z);',
  crackle: 'vec2 w = uv + .012 * vec2(vn(uv * 19., vec2(19.)), vn(uv * 19. + 5., vec2(19.))); vec3 c = cell(w, 58., .95), d = cell(w + .5, 96., .95); float e = smoothstep(.02, .34, c.y - c.x), f = smoothstep(.0, .3, d.y - d.x); h = e * .9 + f * .28; r = (1. - e) * .5 - .15; a = (e - .7) * .5;',
  paint: 'float o = fbm(uv, vec2(38.), 3), p = fbm(uv + .4, vec2(6.), 5); vec3 c = cell(uv, 17., 1.); float sp = smoothstep(.045, .02, c.x) * step(.72, c.z); h = o * .5 + sp * .5; r = (p - .5) * .8 + sp * .3 + scratch(uv, 21., 9., .0012, 4.) * .45; a = (p - .5) * .3 - scratch(uv, 21., 9., .0010, 4.) * .16;',
  leather: 'vec2 w = uv + .02 * vec2(vn(uv * 11., vec2(11.)), vn(uv * 11. + 3., vec2(11.))); vec3 c = cell(w, 62., .95), d = cell(w + .3, 31., .95); float e = smoothstep(.0, .42, c.y - c.x), f = smoothstep(.0, .16, d.y - d.x); float cr = fbm(uv, vec2(5., 9.), 6), pore = smoothstep(.20, .06, c.x) * step(.78, c.z); h = e * .5 + f * .28 + cr * .5 - pore * .4; r = (1. - e) * .35 + (cr - .5) * .7; a = (e - .6) * .35 + (cr - .5) * .6 - pore * .3;',
  weave: 'vec2 p = uv * 96.; float ck = mod(floor(p.x) + floor(p.y), 2.); vec2 f = fract(p) - .5; float t = ck > .5 ? sqrt(max(0., 1. - pow(f.y * 2.15, 2.))) * (1. - f.x * f.x * 1.3) : sqrt(max(0., 1. - pow(f.x * 2.15, 2.))) * (1. - f.y * f.y * 1.3); float fz = fbm(uv, vec2(210.), 2); h = t + fz * .25; r = .2; a = (t - .6) * .7 + (h21(mod(floor(p), 96.)) - .5) * .22 + (fbm(uv, vec2(4.), 4) - .5) * .4;',
  webbing: 'vec2 p = uv * vec2(64., 64.); float band = floor(p.x / 8.), dir = mod(band, 2.) * 2. - 1.; float s = fract((p.y + dir * p.x) * .5), th = 1. - pow(abs(s - .5) * 2., 2.2); float yarn = fract(p.y * 1.), y2 = 1. - pow(abs(yarn - .5) * 2., 2.); h = th * .9 + y2 * .3 + fbm(uv, vec2(180.), 2) * .3; r = .2; a = (th - .6) * .6 + (fbm(uv, vec2(5.), 4) - .5) * .35;',
  rubber: 'float g = fbm(uv, vec2(130.), 3), b = fbm(uv, vec2(7.), 5); h = g * .4 + b * .2 - .15 * scratch(uv, 31., 10., .002, 3.); r = (b - .5) * .9; a = (b - .5) * .6 + scratch(uv, 31., 10., .003, 3.) * .5 + (g - .5) * .2;',
  grime: 'float b = fbm(uv, vec2(4.), 9), c = fbm(uv + .5, vec2(7.), 7); h = b; r = (c - .5) * 2.; a = (b - .5) * 2.;',
  heat: 'float b = fbm(uv, vec2(4.), 7), g = fbm(uv, vec2(60.), 4), l = fbm(uv, vec2(3., 90.), 3); h = g * .3 + l * .1; r = (b - .5) * 1.4; a = (b - .5) * 1.6 + (g - .5) * .3;',
  // the slow unevenness of a surface faired by hand: nothing but slopes, a few to the tile
  wave: 'h = 24. * (.72 * vn(uv * 3., vec2(3.)) + .23 * vn(uv * 7. + 3., vec2(7.)) + .09 * vn(uv * 15. + 8., vec2(15.))); r = (fbm(uv + .2, vec2(5.), 6) - .5) * 1.6; a = (fbm(uv + .7, vec2(4.), 7) - .5) * 1.6;',
  // what a polishing cloth leaves in gloss paint: hair-fine marks in every direction, seen only near the mirror image of a lamp.
  // Its lightness holds what has settled since: grains of dust and a few threads of lint
  polish: 'float k = hair(uv, 11., .95, .006, .95, 3.) + .8 * hair(uv, 19., .95, .008, .95, 50.) + .6 * hair(uv, 37., .9, .010, .9, 110.); h = -k * .075; r = k * .5; vec3 c = cell(uv, 34., 1.), d = cell(uv + .37, 71., 1.); float q = .034 + .060 * fract(c.z * 57.) * fract(c.z * 57.), l = hair(uv + .2, 6., .30, .013, .16, 200.); a = max(max(smoothstep(q, q * .35, c.x) * step(.46, c.z), .6 * smoothstep(.09, .03, d.x) * step(.70, d.z)), .8 * l);',
  // sliced veneer: long grain, the open pores of the wood as short dark strokes along it
  ply: 'vec2 q = uv + vec2(0., .010) * (vn(uv * vec2(3., 5.), vec2(3., 5.)) - .5) * 4.; float g = fbm(q, vec2(2., 74.), 5), ring = smoothstep(.40, .60, fbm(q + .3, vec2(1., 17.), 3)); vec2 p = q * vec2(26., 360.); vec2 c = floor(p), f = fract(p); vec2 k = mod(c, vec2(26., 360.)); float po = step(.72, h21(k + 3.)) * smoothstep(.5, .2, abs(f.y - .5)) * smoothstep(0., .2, f.x) * smoothstep(h21(k + 9.) * .8 + .2, h21(k + 9.) * .6, f.x); h = (g - .5) * .30 + ring * .10 - po * .32; r = po * .5 + (g - .5) * .5; a = (ring - .5) * .55 + (g - .5) * .7 - po * .6;',
};
export const LAYER = Object.fromEntries(Object.keys(LAYERS).map((k, i) => [k, i]));
const N_LAYERS = Object.keys(LAYERS).length;
const flat = new THREE.DataArrayTexture(new Uint8Array(4 * N_LAYERS).fill(128), 1, 1, N_LAYERS); flat.needsUpdate = true;
export const DETAIL = { uDet: { value: flat } };

let made = null, makes = 0; const watched = new WeakSet();
// Draw them, one a frame. Kept per renderer: the inspection page has one of its own. Resolves when all are there.
export function makeDetail(renderer) {
  if (made?.renderer === renderer) return made.done;
  // a graphics context that was lost comes back without the pictures: plain surfaces until they are drawn again
  if (!watched.has(renderer)) { watched.add(renderer); renderer.domElement.addEventListener('webglcontextrestored', () => { DETAIL.uDet.value = flat; COPY.due = 0; if (made?.renderer === renderer) made = null; if (FINE.on) makeDetail(renderer); }); }
  const size = Math.min(FINE.size || 1024, renderer.capabilities.maxTextureSize), id = ++makes;
  const rt = new THREE.WebGLArrayRenderTarget(size, size, N_LAYERS, { type: THREE.UnsignedByteType, format: THREE.RGBAFormat, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping });
  rt.texture.anisotropy = 8; rt.texture.colorSpace = THREE.NoColorSpace; rt.texture.generateMipmaps = false;
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), sc = new THREE.Scene(); quad.frustumCulled = false; sc.add(quad);
  const mats = Object.values(LAYERS).map((L) => new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: `varying vec2 v;\n${NOISE2}\nvoid f(vec2 uv, out float h, out float r, out float a){ h = 0.; r = 0.; a = 0.; ${L} }
      void main(){ float e = ${(1 / size).toFixed(8)}, h, r, a, hx, hy, r2, a2; f(v, h, r, a); f(v + vec2(e, 0.), hx, r2, a2); f(v + vec2(0., e), hy, r2, a2);
      vec2 s = vec2(h - hx, h - hy) / (e * 256.); s = s / sqrt(1. + dot(s, s)); gl_FragColor = vec4(s * .5 + .5, clamp(r * .5 + .5, 0., 1.), clamp(a * .5 + .5, 0., 1.)); }` }));
  const next = () => new Promise((r) => { const t = setTimeout(r, 60); requestAnimationFrame(() => { clearTimeout(t); r(); }); }).then(calm);
  // Asked for and drawn under the same settings: a program is built for the target, the tone and the clipping planes
  // that hold when it is asked for, and any difference means a second one, built with the page waiting.
  const within = (i, job) => { const was = renderer.getRenderTarget(), tone = renderer.toneMapping, clip = renderer.clippingPlanes; renderer.toneMapping = THREE.NoToneMapping; renderer.clippingPlanes = []; renderer.setRenderTarget(rt, i);
    try { return job(); } finally { renderer.setRenderTarget(was); renderer.toneMapping = tone; renderer.clippingPlanes = clip; } };
  const run = async () => {
    // the programs first, built by the driver beside the page, then one picture a frame
    for (const m of mats) { quad.material = m; within(0, () => renderer.compile(sc, cam)); await next(); }
    await Promise.race([Promise.all(mats.map((m) => { const s = new THREE.Scene(), q = new THREE.Mesh(quad.geometry, m); s.add(q); return within(0, () => renderer.compileAsync(s, cam)); })), new Promise((r) => setTimeout(r, 12000))]).catch(() => {});
    await calm();
    for (let i = 0; i < mats.length; i++) {
      quad.material = mats[i]; rt.texture.generateMipmaps = i === mats.length - 1;
      within(i, () => renderer.render(sc, cam));
      await next();
    }
    for (const m of mats) m.dispose(); quad.geometry.dispose();
    if (id === makes) DETAIL.uDet.value = rt.texture;
  };
  made = { renderer, done: run().catch((e) => console.warn('surface detail', e)) };
  return made.done;
}

/* ------------------------------------------------------------------ 3. what things are made of */
export const DET_GLSL = /* glsl */`
uniform highp sampler2DArray uDet; uniform mat3 normalMatrix;
// when the eye comes so near that a dot of the picture is bigger than one on the screen, a copy six times finer fades in
vec2 dCloser(float foot, float size){ float d = foot * float(textureSize(uDet, 0).x) / size; return vec2(smoothstep(1.1, .3, d), max(0., log2(max(d, 1e-4) * 6.13))); }
// one of the pictures laid on from the three axes, by which way the surface faces. foot: metres to a dot of the screen (0: no finer copy). turn: along the second axis
vec4 dTri(float layer, float size, vec3 p, vec3 n, float foot, out vec3 slope){
  vec3 w = abs(n); w = pow(w, vec3(6.)); w /= w.x + w.y + w.z; p /= size; vec4 r = vec4(0.); slope = vec3(0.); vec4 t; vec2 s; vec3 px = dFdx(p), py = dFdy(p);
  if (w.x > .02) { t = textureGrad(uDet, vec3(p.yz, layer), px.yz, py.yz); s = t.xy * 2. - 1.; slope += w.x * vec3(0., s); r += w.x * t; }
  if (w.y > .02) { t = textureGrad(uDet, vec3(p.xz, layer), px.xz, py.xz); s = t.xy * 2. - 1.; slope += w.y * vec3(s.x, 0., s.y); r += w.y * t; }
  if (w.z > .02) { t = textureGrad(uDet, vec3(p.xy, layer), px.xy, py.xy); s = t.xy * 2. - 1.; slope += w.z * vec3(s, 0.); r += w.z * t; }
  vec2 f = dCloser(foot, size); if (foot > 0. && f.x > .01) { p = p * 6.13 + vec3(.37, .71, .13); slope *= 1. - .45 * f.x;
    if (w.x > .02) { t = textureLod(uDet, vec3(p.yz, layer), f.y); s = t.xy * 2. - 1.; slope += f.x * .75 * w.x * vec3(0., s); r += f.x * .45 * w.x * (t - .5); }
    if (w.y > .02) { t = textureLod(uDet, vec3(p.xz, layer), f.y); s = t.xy * 2. - 1.; slope += f.x * .75 * w.y * vec3(s.x, 0., s.y); r += f.x * .45 * w.y * (t - .5); }
    if (w.z > .02) { t = textureLod(uDet, vec3(p.xy, layer), f.y); s = t.xy * 2. - 1.; slope += f.x * .75 * w.z * vec3(s, 0.); r += f.x * .45 * w.z * (t - .5); } }
  return r;
}
// one finish over another: the light each scatters and the light each mirrors are mixed apart, so half-dirty metal is never brighter than either
void dOver(inout vec3 c, inout float m, vec3 c2, float m2, float k){ vec3 D = c * (1. - m) * (1. - k) + c2 * (1. - m2) * k, S = c * m * (1. - k) + c2 * m2 * k; c = D + S; m = clamp(dot(S, vec3(1.)) / max(dot(c, vec3(1.)), 1e-4), 0., 1.); }
vec3 dBend(vec3 n, vec3 slope, float k){ return normalize(n + (slope - n * dot(n, slope)) * k); }
// how sharply the surface turns outward here, 1 / metres: an edge rounded to 2 mm is 500
float dEdge(vec3 n, vec3 p){ vec3 nx = dFdx(n), ny = dFdy(n), px = dFdx(p), py = dFdy(p); return (dot(nx, px) + dot(ny, py)) / max(dot(px, px) + dot(py, py), 1e-12); }
`;
export const BASE = { vertPars: 'varying vec3 vKp; varying vec3 vKn;', vert: 'vKp = position; vKn = normal;', fragPars: 'varying vec3 vKp; varying vec3 vKn;' };

const A = [0.78, 0.79, 0.80];
// tex: a detail picture, size: metres a tile covers, bump: strength of its relief, rv / av: how far it moves gloss and lightness
// mott / blot: large, slow unevenness of gloss and lightness   wear 0..1: how much sharp edges are rubbed, and what shows there
// dirt 0..1: grime in corners and patches   heat 0..1: straw to blue   color, rough, metal: in place of the model's own
export const SURF = {
  enamel: { tex: 'paint', size: .20, bump: .35, rv: .2, av: .2, mott: .12, blot: .10, wear: .55, wearColor: A, wearMetal: 1, wearRough: .35, dirt: .35 },
  enamelclean: { tex: 'paint', size: .16, bump: .28, rv: .14, av: .12, mott: .08, blot: .06, wear: .3, wearColor: A, wearMetal: 1, wearRough: .35, dirt: .22 },
  crackle: { tex: 'crackle', size: .055, bump: 1, rv: .3, av: .5, mott: .1, blot: .1, wear: .7, wearColor: [.52, .53, .54], wearMetal: 1, wearRough: .35, dirt: .25 },
  bakelite: { tex: 'smooth', size: .08, bump: .35, rv: .15, av: .2, mott: .16, wear: .3, wearColor: [.07, .055, .045], dirt: .28 },
  machined: { tex: 'brushed', size: .1, bump: .13, rv: .16, av: .08, mott: .08, wear: .1, wearColor: A, wearMetal: 1, wearRough: .25, dirt: .3 },
  sheet: { tex: 'sheet', size: .27, bump: .6, rv: .2, av: .14, mott: .12, blot: .14, wear: .2, wearColor: A, wearMetal: 1, wearRough: .25, dirt: .3 },
  steel: { tex: 'smooth', size: .12, bump: .6, rv: .25, av: .1, mott: .12, blot: .06, dirt: .35 },
  steeldark: { tex: 'cast', size: .1, bump: .4, rv: .3, av: .25, mott: .1, wear: .7, wearColor: [.5, .5, .5], wearMetal: 1, wearRough: .35, dirt: .35 },
  cast: { tex: 'cast', size: .12, bump: .9, rv: .25, av: .3, mott: .1, wear: .8, wearColor: A, wearMetal: 1, wearRough: .3, dirt: .5 },
  chrome: { tex: 'smooth', size: .1, bump: .12, rv: .06, av: 0, dirt: .12 },
  brass: { tex: 'smooth', size: .08, bump: .4, rv: .3, av: .3, mott: .12, blot: .2, dirt: .4 },
  hot: { tex: 'heat', size: .3, bump: .6, rv: .3, av: .5, mott: .1, dirt: .2, heat: .8 },
  leather: { tex: 'leather', size: .085, bump: .55, rv: .3, av: .55, mott: .1, blot: .12, wear: .5, wearColor: [.14, .10, .075], wearRough: .55, dirt: .28 },
  cloth: { tex: 'weave', size: .055, bump: .9, rv: .05, av: .5, mott: .05, blot: .15, wear: .25, wearColor: [.2, .2, .18], wearRough: .95, dirt: .3 },
  nomex: { tex: 'weave', size: .040, bump: .55, rv: .05, av: .30, blot: .12, dirt: .22 },
  webbing: { tex: 'webbing', size: .045, bump: 1.1, rv: .05, av: .6, blot: .12, wear: .3, wearColor: [.23, .23, .17], wearRough: .95, dirt: .4 },
  rubber: { tex: 'rubber', size: .16, bump: .8, rv: .16, av: .5, mott: .06, blot: .1, wear: .3, wearColor: [.06, .06, .06], wearRough: .85, dirt: .45, dirtColor: [.19, .155, .115] },
  tyre: { tex: 'rubber', size: .22, bump: .9, rv: .12, av: .6, mott: .06, blot: .12, wear: .35, wearColor: [.055, .054, .052], wearRough: .9, dirt: .7, dirtColor: [.26, .215, .16] },
  dial: { tex: 'paint', size: .1, bump: .12, rv: .1, av: .2, dirt: .06 },
  ink: { tex: 'paint', size: .06, bump: .1, rv: .1, av: .3, blot: .10, dirt: .08 },
  ply: { tex: 'ply', size: .34, bump: .5, rv: .2, av: .8, mott: .1, blot: .12, dirt: .35 },
  soot: { tex: 'heat', size: .2, bump: .8, rv: .2, av: .7, mott: .1, dirt: .3 },
};
// Clear acrylic or glass: it mirrors a little seen square on and nearly all at a glance, holds back a little of what
// is behind it (more at the edges, where one looks along the sheet and where dirt gathers against the frame), and
// carries the fine hairlines of years of polishing, which show only round the mirror image of something bright.
// `axis`: the height of the line a canopy is bowed round: its sheet has two faces, and the inner one mirrors the dim
// cockpit, not the sky, so whoever sits under it looks out clearly. `dust`: the film that catches direct light.
export function clearGlass(key, { axis = null, dust = 0.018, tint = [0.955, 0.975, 0.965], scratch = 1, rough = 0.065 } = {}) {
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0, roughness: rough, transparent: true, depthWrite: false, side: axis === null ? THREE.DoubleSide : THREE.FrontSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
  const n = (v) => Number(v).toFixed(4), fine = FINE.on && scratch > 0;
  const parts = { ...BASE, fragPars: BASE.fragPars + (fine ? DET_GLSL : ''),
    normal: /* glsl */`
      float gEdge = 0.0, gDust = ${n(dust)}, gHair = 0.0, gIn = ${axis === null ? '1.0 - step( 0.0, faceDirection )' : `1.0 - step( 0.0, dot( vKn.yz, vec2( vKp.y, vKp.z - ${n(axis)} ) ) )`};
      #ifdef AC_SHADE
      gEdge = smoothstep( 0.72, 0.30, vSh.z );
      #endif
      ${fine ? /* glsl */`{ vec3 lN = normalize( vKn ) * faceDirection, s1, q; float foot = length( fwidth( vKp ) ) * 0.6;
        vec4 a = dTri( ${LAYER.smooth.toFixed(1)}, 0.12, vKp, lN, foot, q ), w = dTri( ${LAYER.wave.toFixed(1)}, 0.55, vKp, lN, 0.0, s1 ), b = dTri( ${LAYER.grime.toFixed(1)}, 0.60, vKp + 1.7, lN, 0.0, q );
        gHair = smoothstep( 0.60, 0.95, a.b ) * ${n(scratch)}; float film = smoothstep( 0.42, 0.80, b.a );
        gDust *= 0.35 + 1.5 * film + 2.6 * gEdge * ( 0.4 + b.b ) + 0.4 * gHair; roughnessFactor += 0.05 * film * film + 0.05 * gHair;
        normal = normalize( normal + normalize( normalMatrix * dBend( lN, s1, 0.012 * ( 1.0 - gIn ) ) ) - normalize( normalMatrix * lN ) ); }` : 'gDust *= 1.0 + 2.0 * gEdge;'}
      float gNv = abs( dot( normal, normalize( vViewPosition ) ) ), gFr = 0.04 + 0.96 * pow( 1.0 - gNv, 5.0 );
      vec3 gThrough = pow( vec3( ${tint.map(n).join(', ')} ), vec3( 1.0 / max( gNv, mix( 0.22, 0.55, gIn ) ) ) ) * ( 1.0 - mix( 1.6, 0.22, gIn ) * min( gFr, 0.55 ) ) * ( 1.0 - mix( 0.40, 0.10, gIn ) * gEdge );
      gDust *= 1.0 - 0.65 * gIn;
      diffuseColor.rgb = vec3( 0.55, 0.53, 0.49 ) * gDust; float gAlpha = clamp( 1.0 - dot( gThrough, vec3( 0.333 ) ) * ( 1.0 - gDust * 1.5 ), 0.0, 1.0 );`,
    final: `gl_FragColor.rgb *= 1.0 - 0.88 * gIn; gl_FragColor.a = gAlpha;` };
  mat.userData.envK = 0.55;
  return lit(patch(mat, key + (fine ? '-f' : ''), parts, { uDet: DETAIL.uDet }), { glass: true });
}
const f4 = (a) => new THREE.Vector4(...a), f3 = (a) => new THREE.Vector3(...a);
export function surface(name, over = {}) {
  const s = { ...SURF[name], ...over }, uvn = !!s.along;
  const uniforms = {
    ...DETAIL_U(), uTx: { value: f4([LAYER[s.tex], s.size, s.bump, s.heat || 0]) }, uTv: { value: f4([s.rv || 0, s.av || 0, s.mott || 0, s.blot || 0]) },
    uWear: { value: f4([s.wear || 0, s.wearMetal || 0, s.wearRough ?? .5, 0]) }, uWearC: { value: f3(s.wearColor || A) }, uDirt: { value: f4([...(s.dirtColor || [.085, .075, .062]), s.dirt || 0]) },
  };
  return { key: 'surf' + (uvn ? '-a' : '') + (s.emissive ? '-' + s.id : ''), uniforms, parts: { ...BASE,
    fragPars: BASE.fragPars + DET_GLSL + 'uniform vec4 uTx, uTv, uWear, uDirt; uniform vec3 uWearC;' + (s.fragPars || ''),
    normal: SURF_GLSL, emissive: s.emissive } };
}
function DETAIL_U() { return { uDet: DETAIL.uDet }; }
const SURF_GLSL = /* glsl */`
{ vec3 lN = normalize( vKn ) * faceDirection, slope, q; float foot = length( fwidth( vKp ) ) * 0.6; float near = 1.0, open = 1.0;
  #ifdef AC_SHADE
  near = vSh.z; open = vSh.w;
  #endif
  vec4 g1 = dTri( ${LAYER.grime.toFixed(1)}, 1.37, vKp + 3.1, lN, 0.0, q ), g2 = dTri( ${LAYER.grime.toFixed(1)}, 0.29, vKp.yzx, lN.yzx, 0.0, q ), dt = dTri( uTx.x, uTx.y, vKp, lN, foot, slope );
  float gA = g1.a * 0.6 + g2.a * 0.4 - 0.5, tone = 1.0 + ( dt.a - 0.5 ) * 2.0 * uTv.y + gA * uTv.w * 1.5;
  diffuseColor.rgb *= max( tone, 0.05 ); roughnessFactor = clamp( roughnessFactor + ( dt.b - 0.5 ) * 2.0 * uTv.x + ( g1.b - 0.5 ) * uTv.z * 1.6, 0.04, 1.0 );
  if ( uTx.w > 0.0 ) { float h = clamp( 0.5 + gA * 1.7, 0.0, 1.0 ); vec3 hc = mix( mix( vec3( 1.0 ), vec3( 1.05, 0.78, 0.46 ), smoothstep( 0.2, 0.5, h ) ), mix( vec3( 0.75, 0.5, 0.62 ), vec3( 0.46, 0.56, 0.86 ), smoothstep( 0.68, 0.86, h ) ), smoothstep( 0.45, 0.7, h ) ); diffuseColor.rgb *= mix( vec3( 1.0 ), hc, uTx.w ); }
  // paint does not fade away: it chips, with a sharp edge, where the part itself has a sharp edge
  float wr = 0.0;
  if ( uWear.x > 0.0 ) { float ed = smoothstep( 60.0, 480.0, dEdge( lN, vKp ) ) * ( 1.0 - smoothstep( 0.002, 0.007, foot ) ), wq = ed * uWear.x * 0.9 + ( g2.a - 0.5 ) * 0.5 + ( g1.a - 0.5 ) * 0.7 + ( dt.a - 0.5 ) * 0.4, wf = clamp( fwidth( wq ) * 0.8, 0.012, 0.12 );
    wr = smoothstep( 0.60 - wf, 0.60 + wf, wq ) * step( 0.05, ed ); dOver( diffuseColor.rgb, metalnessFactor, uWearC * ( 1.0 + gA * 0.3 ), uWear.y, wr ); roughnessFactor = mix( roughnessFactor, uWear.z, wr ); }
  float dq = clamp( uDirt.w * ( smoothstep( 0.15, 0.95, 1.0 - near ) * 0.75 + max( gA, 0.0 ) * 0.9 ), 0.0, 1.0 ); dq = clamp( dq * ( 1.0 + ( g2.a - 0.5 ) * 0.8 + ( dt.a - 0.5 ) * 0.5 ), 0.0, 1.0 );
  dOver( diffuseColor.rgb, metalnessFactor, uDirt.rgb, 0.0, dq * 0.7 ); roughnessFactor = mix( roughnessFactor, 0.92, dq * 0.7 );
  vec3 n2 = dBend( lN, slope, uTx.z * ( 1.0 - dq * 0.5 ) * ( 1.0 - wr * 0.6 ) ); normal = normalize( normal + normalize( normalMatrix * n2 ) - normalize( normalMatrix * lN ) ); }
`;
