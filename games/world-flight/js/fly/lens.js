// lens.js — the camera that photographs the hangar. The room is drawn into a picture of real brightness, shaded
// where surfaces meet (ground-truth ambient occlusion at half size), gathered over successive frames that are each
// moved by a fraction of a pixel, and then developed once: focus, glare around what is truly overexposed, a film curve.
// While nothing moves the frames simply add up, which leaves no jagged edge at all, and after enough of them the
// room is not drawn again until something changes. While the camera moves, the last picture is carried along by depth
// and kept only where it agrees with the new one.
// `light` (phones and weak cards) goes straight from the drawn picture to the curve.
import * as THREE from 'three';

const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
const VERT = 'varying vec2 v; void main() { v = uv; gl_Position = vec4( position.xy, 0., 1. ); }';
const LUM = 'float lum( vec3 c ) { return dot( c, vec3( .2126, .7152, .0722 ) ); }';
// a gentle shoulder and toe with colours that pale as they burn out (the same curve as the owner's YB-49 pictures)
export const CURVE = /* glsl */`
  vec3 developed( vec3 c, float con ) {
    c = mat3( .8424790, .0423282, .0423756, .0784336, .8784686, .0784336, .0792237, .0791661, .8791430 ) * max( c, 0. );
    c = clamp( ( log2( max( c, 1e-10 ) ) + 12.47393 ) / 16.5, 0., 1. );
    vec3 x2 = c * c, x4 = x2 * x2; c = 15.5 * x4 * x2 - 40.14 * x4 * c + 31.96 * x4 - 6.868 * x2 * c + .4298 * x2 + .1191 * c - .00232;
    float l = dot( c, vec3( .2126, .7152, .0722 ) ); c = pow( max( c, 0. ), vec3( 1. + con * .22 ) ); c = l + ( c - l ) * ( 1. + con * .14 );
    c = mat3( 1.19687900, -.05289685, -.05297163, -.09802088, 1.15190313, -.09804345, -.09902974, -.09896118, 1.15107367 ) * c;
    return pow( max( c, 0. ), vec3( 2.2 ) );
  }`;

const half = (w, h, min = THREE.LinearFilter) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: min, magFilter: min, generateMipmaps: false });

export class Lens {
  constructor(r, rt, light) {
    this.r = r; this.rt = rt; this.light = light; this.n = 0; this.frame = 0; this.shade = 0; this.key = ''; this.last = new THREE.Matrix4(); this.seen = 0; this.counts = new Set();
    this.scene = new THREE.Scene(); this.eye = new THREE.Camera(); this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.scene.add(this.quad);
    const M = (fragmentShader, uniforms, defines) => new THREE.ShaderMaterial({ fragmentShader, uniforms, vertexShader: VERT, depthTest: false, depthWrite: false, blending: THREE.NoBlending, ...(defines && { defines }) });
    const tex = () => ({ value: null }), v2 = () => ({ value: new THREE.Vector2() }), v4 = () => ({ value: new THREE.Vector4() }), m4 = () => ({ value: new THREE.Matrix4() }), f = (x = 0) => ({ value: x });
    this.out = M(/* glsl */`
      varying vec2 v; uniform sampler2D colour, depth, glow; uniform vec4 lens; uniform vec3 keep; uniform vec2 px; uniform float ex, con, glare, grain; ${LUM} ${CURVE}
      float far( vec2 p ) { return lens.x * lens.y / ( lens.y - ( lens.y - lens.x ) * textureLod( depth, p, 0. ).r ); }
      // squeezed into 0..1, so that a bright window does not swallow the dark bar beside it when the two are mixed
      vec3 soft( vec2 p ) { vec3 z = textureLod( colour, p, 0. ).rgb; return z / ( 1. + ex * lum( z ) ); }
      void main() {
        vec3 c = textureLod( colour, v, 0. ).rgb;
        #ifdef EDGE
          // one sample a pixel (phones): steps along an edge are smoothed by looking along it
          vec3 m = soft( v ); vec4 q4 = ex * vec4( lum( soft( v - px ) ), lum( soft( v + px * vec2( 1., -1. ) ) ), lum( soft( v + px * vec2( -1., 1. ) ) ), lum( soft( v + px ) ) );
          float me = ex * lum( m ), lo = min( min( q4.x, q4.y ), min( q4.z, q4.w ) ), hi = max( max( q4.x, q4.y ), max( q4.z, q4.w ) );
          bool past = me < lo - .03 || me > hi + .03;
          if ( past || hi - lo > max( .035, hi * .12 ) ) {
            vec3 n = soft( v + px * vec2( 0., 1. ) ), s = soft( v - px * vec2( 0., 1. ) ), e = soft( v + px * vec2( 1., 0. ) ), w = soft( v - px * vec2( 1., 0. ) );
            vec4 a4 = ex * vec4( lum( n ), lum( s ), lum( e ), lum( w ) ) - me; vec2 line = a4.xz * a4.yw;
            // a line one pixel wide (both sides differ from it alike) would be broken into dashes, so it stays;
            // a speck, with nothing like it on any side, goes
            if ( past && min( line.x, line.y ) > .006 && a4.x * a4.z > 0. ) { m = .25 * ( n + s + e + w ); c = m / max( 1. - ex * lum( m ), .002 ); }
            else if ( ! past && max( line.x, line.y ) < .0025 ) {
              vec2 go = vec2( q4.z + q4.w - q4.x - q4.y, q4.x + q4.z - q4.y - q4.w );
              go = clamp( go / ( min( abs( go.x ), abs( go.y ) ) + max( dot( q4, vec4( .03125 ) ), .0078 ) ), -8., 8. ) * px;
              vec3 a = .5 * ( soft( v - go / 6. ) + soft( v + go / 6. ) ), b = .5 * a + .25 * ( soft( v - go * .5 ) + soft( v + go * .5 ) );
              float lb = ex * lum( b ); m = lb < min( lo, me ) || lb > max( hi, me ) ? a : b; c = m / max( 1. - ex * lum( m ), .002 );
            }
          }
        #endif
        #ifdef FULL
          // out of focus: a disc whose size follows the distance; what is sharp and in front does not spill into it.
          // keep: how far in front of and behind the focus everything is sharp, and where the softening sets in
          float d = far( v ), k = clamp( 1. / ( px.y * 955. ), .65, 2.2 ), z1 = lens.z + keep.y, z0 = lens.z - keep.x, co = d > z1 ? 1. - z1 / d : d < z0 ? 1. - z0 / max( d, .001 ) : 0., b = lens.w * k * smoothstep( keep.z, .82, abs( co ) ) * ( co >= 0. ? 1. : .29 );
          if ( b > .4 ) { float n = 1. / ( 1. + ex * lum( c ) * .25 ), t = 6.2831853 * fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( .06711056, .00583715 ) ) ) ); vec3 s = c * n;
            for ( int i = 1; i <= 18; i ++ ) { float a = float( i ) * 2.3999632 + t * .16; vec2 q = v + px * vec2( cos( a ), sin( a ) ) * b * sqrt( float( i ) / 18. ); vec3 z = textureLod( colour, q, 0. ).rgb; float w = smoothstep( .5, .9, far( q ) / d ) / ( 1. + ex * lum( z ) * .25 ); s += z * w; n += w; } c = s / n; }
          else {
            // a picture carried along or put together from many is a trace softer than the thing: the fine detail back, never past what lies beside it
            vec3 m = soft( v ), n = soft( v + px * vec2( 0., 1. ) ), s = soft( v - px * vec2( 0., 1. ) ), e = soft( v + px * vec2( 1., 0. ) ), w = soft( v - px * vec2( 1., 0. ) );
            m = clamp( m + ( m - .25 * ( n + s + e + w ) ) * .35, min( m, min( min( n, s ), min( e, w ) ) ), max( m, max( max( n, s ), max( e, w ) ) ) ); c = m / max( 1. - ex * lum( m ), .002 );
          }
          c += textureLod( glow, v, 0. ).rgb * glare;
        #endif
        vec2 q = ( v - .5 ) * vec2( px.y / px.x, 1. ); c *= ex * ( 1. - .15 * smoothstep( .15, 1.15, dot( q, q ) ) );
        c = developed( c, con ); c = max( mix( vec3( lum( c ) ), c, 1.07 ), 0. );
        gl_FragColor = vec4( c, 1. );
        #include <colorspace_fragment>
        // one step of 255 up or down against banding, with no pattern in it: a regular one shows as a weave on an even floor
        uvec2 at = uvec2( gl_FragCoord.xy ) * uvec2( 1597334673u, 3812015801u ); uint die = ( at.x ^ at.y ) * 1597334673u; die = ( die ^ ( die >> 15 ) ) * 2654435769u; gl_FragColor.rgb += grain * ( float( die >> 16 ) + float( die & 65535u ) - 65535. ) / 65535.;
      }`, { colour: tex(), depth: tex(), glow: tex(), lens: v4(), keep: { value: new THREE.Vector3(0, 0, .25) }, px: v2(), ex: f(1), con: f(.85), glare: f(0), grain: f(1 / 255) }, light ? ( rt.samples ? {} : { EDGE: 1 } ) : { FULL: 1 });
    if (light) return;
    const PLACE = /* glsl */`uniform sampler2D depth; uniform vec4 lens, proj; float far( vec2 p ) { return lens.x * lens.y / ( lens.y - ( lens.y - lens.x ) * textureLod( depth, p, 0. ).r ); } vec3 at( vec2 p ) { float d = far( p ); return vec3( ( p * proj.xy + proj.zw ) * d, d ); }`;
    this.ao = M(/* glsl */`
      varying vec2 v; uniform vec2 px; uniform float seed, reach; ${PLACE}
      void main() {
        vec3 p = at( v ); if ( p.z > 70. ) { gl_FragColor = vec4( 1., p.z, 0., 1. ); return; }
        // the face's direction from its nearer neighbours on each side, so that an edge does not bend it
        vec3 r = at( v + vec2( px.x, 0. ) ) - p, l = p - at( v - vec2( px.x, 0. ) ), u = at( v + vec2( 0., px.y ) ) - p, d = p - at( v - vec2( 0., px.y ) );
        vec3 n = normalize( cross( abs( r.z ) < abs( l.z ) ? r : l, abs( u.z ) < abs( d.z ) ? u : d ) ); if ( dot( n, p ) > 0. ) n = - n; vec3 e = - normalize( p );
        float R = min( reach, p.z * .06 + .10 ), rad = R / p.z / ( proj.x * px.x ); rad = min( rad, 70. ); float z1 = fract( 52.9829189 * fract( dot( gl_FragCoord.xy + seed * 5.588238, vec2( .06711056, .00583715 ) ) ) ), z2 = fract( z1 * 7.13 + seed * .618034 ), sum = 0.;
        for ( int s = 0; s < 2; s ++ ) {
          float a = ( float( s ) + z1 ) * 1.5707963; vec3 dir = vec3( cos( a ), sin( a ), 0. ), o = dir - dot( dir, e ) * e, ax = cross( dir, e ); vec3 pn = n - ax * dot( n, ax ) / dot( ax, ax ); float nl = length( pn ), cg = clamp( dot( pn, e ) / nl, -1., 1. ), g = sign( dot( o, pn ) ) * acos( cg ); float h[ 2 ];
          for ( int k = 0; k < 2; k ++ ) { float sg = k == 0 ? -1. : 1., c = cos( g + sg * 1.5707963 );
            for ( int i = 0; i < 4; i ++ ) { float t = ( float( i ) + z2 ) / 4.; vec3 q = at( v + dir.xy * px * sg * max( t * t * rad, 1.3 * float( i + 1 ) ) ) - p; float q2 = dot( q, q ), w = clamp( 1.35 - q2 / ( R * R ), 0., 1. ); c = max( c, mix( cos( g + sg * 1.5707963 ), dot( q, e ) / sqrt( max( q2, 1e-9 ) ), w ) ); }
            h[ k ] = acos( clamp( c, -1., 1. ) ); }
          float a0 = g + max( - h[ 0 ] - g, -1.5707963 ), a1 = g + min( h[ 1 ] - g, 1.5707963 );
          sum += nl * .25 * ( ( cg + 2. * a0 * sin( g ) - cos( 2. * a0 - g ) ) + ( cg + 2. * a1 * sin( g ) - cos( 2. * a1 - g ) ) );
        }
        gl_FragColor = vec4( clamp( sum * .5, 0., 1. ), p.z, 0., 1. );
      }`, { depth: tex(), lens: v4(), proj: v4(), px: v2(), seed: f(), reach: f(.55) });
    this.calm = M(/* glsl */`
      varying vec2 v; uniform sampler2D ao; uniform vec2 px;
      void main() { vec2 c = textureLod( ao, v, 0. ).rg; float s = 0., n = 0.; for ( int y = -2; y < 2; y ++ ) for ( int x = -2; x < 2; x ++ ) { vec2 q = textureLod( ao, v + ( vec2( x, y ) + .5 ) * px, 0. ).rg; float w = max( 0., 1. - abs( q.g - c.g ) / ( .012 * c.g + .01 ) ); s += q.r * w; n += w; } gl_FragColor = vec4( n > 0. ? s / n : c.r, c.g, 0., 1. ); }`, { ao: tex(), px: v2() });
    this.gather = M(/* glsl */`
      varying vec2 v; uniform sampler2D colour, before, ao; uniform mat4 back, now, then; uniform vec2 px; uniform float ex, mixk, shade, loose; ${PLACE} ${LUM}
      vec3 lit( vec2 p ) { return max( textureLod( colour, p, 0. ).rgb, 0. ); }
      vec3 fold( vec3 c ) { return c / ( 1. + ex * max( c.r, max( c.g, c.b ) ) ); } vec3 open( vec3 c ) { return c / max( 1. - ex * max( c.r, max( c.g, c.b ) ), 1e-4 ); }
      vec3 ycc( vec3 c ) { return vec3( dot( c, vec3( .25, .5, .25 ) ), dot( c, vec3( .5, 0., -.5 ) ), dot( c, vec3( -.25, .5, -.25 ) ) ); } vec3 rgb( vec3 c ) { return vec3( c.x + c.y - c.z, c.x + c.z, c.x - c.y - c.z ); }
      void main() {
        // shade where surfaces meet, taken from the half-size picture's texels at this depth; not on what gives light
        float d = far( v ), s = 0., n = 0.; for ( int i = 0; i < 4; i ++ ) { vec2 q = textureLod( ao, v + ( vec2( i & 1, i >> 1 ) - .5 ) * px * 2., 0. ).rg; float w = 1. / ( .004 + abs( q.g - d ) / d ); s += q.r * w; n += w; }
        vec3 c = lit( v ); float o = pow( s / n, 1.25 ); o = mix( 1., o, shade * ( 1. - smoothstep( .9, 2.6, ex * lum( c ) ) ) );
        vec3 m1 = vec3( 0. ), m2 = vec3( 0. ), sharp = fold( c * o ); vec2 near = v; float nd = 1.;
        for ( int y = -1; y <= 1; y ++ ) for ( int x = -1; x <= 1; x ++ ) { vec2 q = v + vec2( x, y ) * px; vec3 z = ycc( fold( lit( q ) * o ) ); m1 += z; m2 += z * z; float w = textureLod( depth, q, 0. ).r; if ( w < nd ) { nd = w; near = q; } }
        m1 /= 9.; vec3 dev = sqrt( max( m2 / 9. - m1 * m1, 0. ) ) * loose;
        vec4 w = back * vec4( near * 2. - 1., nd * 2. - 1., 1. ), a = now * w, b = then * w; vec2 h = v - ( a.xy / a.w - b.xy / b.w ) * .5;
        vec3 past = sharp; float k = mixk < .5 && loose < 50. ? mix( .045, mixk, smoothstep( .3, 5., length( ( h - v ) / px ) ) ) : mixk;       // the slower things move, the more frames are taken together
        if ( h.x > 0. && h.y > 0. && h.x < 1. && h.y < 1. ) {
          if ( loose > 50. ) past = fold( max( textureLod( before, v, 0. ).rgb, 0. ) );
          else {
            // a sharp (Catmull-Rom) look at the last picture, or it would grow softer with every frame it is carried along
            vec2 t = h / px, c1 = floor( t - .5 ) + .5, g = t - c1, w0 = g * ( -.5 + g * ( 1. - .5 * g ) ), w1 = 1. + g * g * ( -2.5 + 1.5 * g ), w2 = g * ( .5 + g * ( 2. - 1.5 * g ) ), w3 = g * g * ( -.5 + .5 * g ), w12 = w1 + w2, c12 = ( c1 + w2 / w12 ) * px, c0 = ( c1 - 1. ) * px, c3 = ( c1 + 2. ) * px;
            vec4 q = vec4( textureLod( before, vec2( c12.x, c0.y ), 0. ).rgb, 1. ) * w12.x * w0.y + vec4( textureLod( before, vec2( c0.x, c12.y ), 0. ).rgb, 1. ) * w0.x * w12.y + vec4( textureLod( before, c12, 0. ).rgb, 1. ) * w12.x * w12.y + vec4( textureLod( before, vec2( c3.x, c12.y ), 0. ).rgb, 1. ) * w3.x * w12.y + vec4( textureLod( before, vec2( c12.x, c3.y ), 0. ).rgb, 1. ) * w12.x * w3.y;
            vec3 y = ycc( fold( max( q.rgb / q.a, 0. ) ) ), off = y - m1, u = abs( off / max( dev, 1e-5 ) ); float far_ = max( u.x, max( u.y, u.z ) ); past = max( rgb( far_ > 1. ? m1 + off / far_ : y ), 0. );
          }
        } else k = 1.;
        gl_FragColor = vec4( open( mix( past, sharp, k ) ), 1. );
      }`, { colour: tex(), before: tex(), ao: tex(), depth: tex(), lens: v4(), proj: v4(), px: v2(), back: m4(), now: m4(), then: m4(), ex: f(1), mixk: f(1), shade: f(0), loose: f(1.1) });
    // glare: what is brighter than white, halved again and again and added back up, wide and faint. (Taken from the whole picture
    // it was a veil: no tyre and no open bay could be black.) The first step holds back single hot pixels.
    this.down = M(/* glsl */`
      varying vec2 v; uniform sampler2D a; uniform vec2 px; uniform float first, ex; ${LUM} vec4 g( vec2 o ) { vec3 c = textureLod( a, v + o * px, 0. ).rgb; if ( first > .5 ) c *= max( 0., 1. - 1.1 / max( ex * lum( c ), 1e-4 ) ); float w = first > .5 ? 1. / ( 1. + ex * lum( c ) * .12 ) : 1.; return vec4( c * w, w ); }
      void main() { vec4 s = g( vec2( 0. ) ) * .125 + ( g( vec2( -1., -1. ) ) + g( vec2( 1., -1. ) ) + g( vec2( -1., 1. ) ) + g( vec2( 1. ) ) ) * .125 + ( g( vec2( -2., 0. ) ) + g( vec2( 2., 0. ) ) + g( vec2( 0., -2. ) ) + g( vec2( 0., 2. ) ) ) * .0625 + ( g( vec2( -2., -2. ) ) + g( vec2( 2., -2. ) ) + g( vec2( -2., 2. ) ) + g( vec2( 2. ) ) ) * .03125; gl_FragColor = vec4( s.rgb / s.a, 1. ); }`, { a: tex(), px: v2(), first: f(), ex: f(1) });
    this.up = M(/* glsl */`
      varying vec2 v; uniform sampler2D a, b; uniform vec2 px; uniform float k; vec3 g( float x, float y ) { return textureLod( b, v + vec2( x, y ) * px, 0. ).rgb; }
      void main() { vec3 s = g( 0., 0. ) * 4. + ( g( -1., 0. ) + g( 1., 0. ) + g( 0., -1. ) + g( 0., 1. ) ) * 2. + g( -1., -1. ) + g( 1., -1. ) + g( -1., 1. ) + g( 1., 1. ); gl_FragColor = vec4( mix( textureLod( a, v, 0. ).rgb, s / 16., k ), 1. ); }`, { a: tex(), b: tex(), px: v2(), k: f(.62) });
    this.gl = new THREE.Vector2(); this.P = new THREE.Matrix4(); this.W = new THREE.Matrix4(); this.ready = false;
  }

  // the extra passes are built behind the first picture; until they are, the plain way is used
  async warm() {
    if (this.light || this.warming) return; this.warming = true;
    const was = this.quad.material; try { for (const m of [this.ao, this.calm, this.gather, this.down, this.up, this.out]) { this.quad.material = m; const p = this.r.compileAsync(this.scene, this.eye); this.quad.material = was; await p; } } catch (e) { console.warn('lens', e); }
    this.ready = true;
  }

  fit(w, h) {
    if (this.w === w && this.h === h) return; this.w = w; this.h = h; this.n = 0; this.drop();
    if (this.light) return; const a = Math.ceil(w / 2), b = Math.ceil(h / 2);
    this.acc = [half(w, h), half(w, h)]; this.occ = [half(a, b, THREE.NearestFilter), half(a, b, THREE.NearestFilter)]; this.dn = []; this.ups = []; let x = a, y = b; for (let i = 0; i < 6 && y > 8; i++) { this.dn.push(half(x, y)); if (i < 5) this.ups.push(half(x, y)); x = Math.ceil(x / 2); y = Math.ceil(y / 2); }
  }
  drop() { for (const t of [...(this.acc || []), ...(this.occ || []), ...(this.dn || []), ...(this.ups || [])]) t.dispose(); this.acc = this.occ = this.dn = this.ups = null; }
  rest() { this.drop(); this.w = this.h = this.n = 0; }
  pass(m, to) { this.quad.material = m; this.r.setRenderTarget(to); this.r.render(this.scene, this.eye); }

  // room: { scene, camera, reflection }, key: everything besides the camera that changes the picture, as text
  draw(room, key, { blur = 3.7, exposure = 1, con = .85, plain = false, keep = null } = {}) {
    const { r, rt } = this, c = room.camera, prev = r.getRenderTarget(), w = rt.width, h = rt.height, full = !this.light && !plain && this.ready, U = room.reflection?.U, lamp = room.light?.lamp, sun = lamp ? Math.floor(lamp.distance) : 0; this.fit(w, h);
    const O = this.out.uniforms; O.px.value.set(1 / w, 1 / h); O.lens.value.set(c.near, c.far, c.userData.focus || 15, full ? blur : 0); O.depth.value = rt.depthTexture; O.ex.value = exposure; O.con.value = con; O.keep.value.set(...(keep || [0, 0, .25]));
    if (!full) {
      // (a cutaway of the film stands alone: no room around it, so neither its reflections nor its lamp)
      if (U) U.hgLens.value.w = 0; this.n = 0; O.colour.value = rt.texture; O.glow.value = rt.texture; O.glare.value = 0;
      // panes far past white would leave the bars in front of them jagged: held to just past it here
      if (room.cap) room.cap.value = 2.4 / exposure; try { r.setRenderTarget(rt); r.render(room.scene, c); } finally { r.setRenderTarget(prev); if (room.cap) room.cap.value = 1e3; } this.pass(this.out, prev); return;
    }
    c.updateMatrixWorld(); this.P.copy(c.projectionMatrix); this.W.multiplyMatrices(this.P, c.matrixWorldInverse);
    const G = this.gather.uniforms, moved = this.n === 0 ? 9 : this.W.elements.reduce((s, x, i) => s + Math.abs(x - this.last.elements[i]), 0), cut = this.n === 0 || !this.where || this.where.distanceTo(c.position) > 1.2, same = key === this.key;
    this.key = key; (this.where ||= new THREE.Vector3()).copy(c.position);
    if (moved < 1e-5 && same) this.n++; else { this.n = cut ? 1 : 2; this.counts.clear(); }
    this.age = cut ? 1 : (this.age || 0) + 1;                   // pictures gathered since the last cut
    const still = this.n > 2 && this.shade >= 1, rest = this.n > 90 && this.shade >= 1;
    if (!rest || (this.seen = (this.seen + 1) % 40) === 0) {
      this.frame = (this.frame + 1) % 1024; const j = this.frame % 64 + 1, jx = halton(j, 2) - .5, jy = halton(j, 3) - .5, e = c.projectionMatrix.elements;
      e[8] -= jx * 2 / w; e[9] -= jy * 2 / h; c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
      U.hgLens.value.w = 1; U.hgFrame.value = this.frame % 64; lamp.distance = sun + this.frame % 64 / 128; this.shade = Math.min(1, this.shade + .05);
      G.back.value.multiplyMatrices(c.matrixWorld, c.projectionMatrixInverse);
      try { r.setRenderTarget(rt); r.render(room.scene, c); } finally { r.setRenderTarget(prev); lamp.distance = sun; }
      // A finer model has come in: gathered anew. A part that lies just on the edge of the view comes and goes with the
      // moves of a fraction of a pixel, so a count that was there before from this spot is no news.
      this.calls = r.info.render.calls + ':' + r.info.render.triangles; if (!this.counts.has(this.calls)) { this.counts.add(this.calls); if (this.n > 2) this.n = 2; }
      const E = c.projectionMatrixInverse.elements, A = this.ao.uniforms; A.depth.value = rt.depthTexture; A.lens.value.set(c.near, c.far, 0, 0);
      A.proj.value.set(E[0] * 2, E[5] * 2, E[12] / -E[14] * 1 - E[0], E[13] / -E[14] * 1 - E[5]); A.px.value.set(2 / w, 2 / h); A.seed.value = this.frame % 64;
      this.pass(this.ao, this.occ[0]); this.calm.uniforms.ao.value = this.occ[0].texture; this.calm.uniforms.px.value.set(2 / w, 2 / h); this.pass(this.calm, this.occ[1]);
      G.colour.value = rt.texture; G.before.value = this.acc[0].texture; G.ao.value = this.occ[1].texture; G.depth.value = rt.depthTexture; G.lens.value.copy(A.lens.value); G.proj.value.copy(A.proj.value); G.px.value.set(1 / w, 1 / h); G.now.value.copy(this.W); G.then.value.copy(this.last); G.ex.value = exposure; G.shade.value = this.shade;
      G.mixk.value = this.n <= 1 ? 1 : still ? Math.max(1 / Math.min(this.n + 6, this.age), 1 / 90) : Math.max(1 / this.age, .11); G.loose.value = still ? 100 : 1.15; this.pass(this.gather, this.acc[1]); this.acc.reverse();
      c.projectionMatrix.copy(this.P); c.projectionMatrixInverse.copy(this.P).invert(); this.last.copy(this.W); U.hgLens.value.w = 0;
      const D = this.down.uniforms, N = this.up.uniforms; D.ex.value = exposure; let from = this.acc[0]; for (let i = 0; i < this.dn.length; i++) { D.a.value = from.texture; D.px.value.set(1 / from.width, 1 / from.height); D.first.value = i ? 0 : 1; this.pass(this.down, this.dn[i]); from = this.dn[i]; }
      for (let i = this.ups.length - 1; i >= 0; i--) { N.a.value = this.dn[i].texture; N.b.value = from.texture; N.px.value.set(1 / from.width, 1 / from.height); this.pass(this.up, this.ups[i]); from = this.ups[i]; }
    }
    O.colour.value = this.acc[0].texture; O.glow.value = this.ups[0].texture; O.glare.value = .035; this.pass(this.out, prev);
  }
  dispose() { this.drop(); for (const m of [this.out, this.ao, this.calm, this.gather, this.down, this.up]) m?.dispose(); this.quad.geometry.dispose(); }
}
