// sky.js — what is behind the Earth: the stars and the moon, where they really are at that minute.
//
// The seventy or so brightest stars are the real ones (place, brightness and colour), so that Orion, the Plough, the
// Southern Cross and the rest are there to be found; the thousands of faint ones between them are scattered, more of
// them along the Milky Way. All are fixed to the sky and turn against the Earth with the hour.
import * as THREE from 'three';

const D2R = Math.PI / 180;
// right ascension in hours, declination in degrees, magnitude, colour (B-V)
const BRIGHT = `6.752 -16.72 -1.46 0|6.399 -52.70 -.74 .15|14.660 -60.83 -.27 .71|14.261 19.18 -.05 1.23|18.616 38.78 .03 0|5.278 46.00 .08 .8|5.242 -8.20 .13 -.03|7.655 5.22 .34 .42|1.629 -57.24 .46 -.16|5.919 7.41 .5 1.85|14.064 -60.37 .61 -.23|19.846 8.87 .76 .22|12.443 -63.10 .76 -.24|4.599 16.51 .86 1.54|16.490 -26.43 .96 1.83|13.420 -11.16 .97 -.23|7.755 28.03 1.14 1|22.961 -29.62 1.16 .09|12.795 -59.69 1.25 -.23|20.690 45.28 1.25 .09|10.140 11.97 1.35 -.11|6.977 -28.97 1.5 -.21|7.577 31.89 1.58 .03|12.519 -57.11 1.63 1.59|17.560 -37.10 1.63 -.22|5.419 6.35 1.64 -.22|5.438 28.61 1.65 -.13|9.220 -69.72 1.68 0|5.604 -1.20 1.69 -.18|22.137 -46.96 1.74 -.13|5.679 -1.94 1.77 -.21|12.900 55.96 1.77 -.02|3.405 49.86 1.79 .48|11.062 61.75 1.79 1.07|8.159 -47.34 1.78 -.22|7.140 -26.39 1.84 .68|13.792 49.31 1.86 -.19|18.403 -34.38 1.85 -.03|8.375 -59.51 1.86 1.28|17.622 -43.00 1.87 .4|5.992 44.95 1.9 .03|16.811 -69.03 1.92 1.44|6.629 16.40 1.92 0|20.427 -56.74 1.94 -.2|8.745 -54.71 1.96 .04|6.378 -17.96 1.98 -.23|9.460 -8.66 1.98 1.44|2.530 89.26 1.98 .6|2.120 23.46 2 1.15|10.333 19.84 2.01 1.13|.726 -17.99 2.02 1.02|18.921 -26.30 2.05 -.22|14.111 -36.37 2.06 1.01|.140 29.09 2.06 -.11|1.163 35.62 2.06 1.58|5.796 -9.67 2.09 -.17|14.845 74.16 2.08 1.47|17.582 12.56 2.08 .15|3.136 40.96 2.12 -.05|11.818 14.57 2.14 .09|22.711 -46.88 2.11 1.62|15.578 26.71 2.23 -.02|13.399 54.93 2.27 .02|.675 56.54 2.23 1.17|20.370 40.26 2.23 .68|17.943 51.49 2.23 1.52|5.533 -.30 2.23 -.22|.153 59.15 2.27 .34|11.031 56.38 2.37 -.02|11.897 53.69 2.44 0|.945 60.72 2.47 -.15|1.430 60.24 2.68 .13|1.907 63.67 3.37 -.15|12.257 57.03 3.31 .08|12.252 -58.75 2.8 -.23|22.096 -.32 2.96 .98|21.736 9.88 2.39 1.53|23.079 15.21 2.49 -.04|23.063 28.08 2.42 1.67|15.738 6.43 2.65 1.17|16.091 -19.81 2.62 -.07|16.006 -22.62 2.32 -.12`.split('|').map((r) => r.split(' ').map(Number));

export class Sky {
  constructor(scene, n = 2600) {
    const all = BRIGHT.length + n, pos = new Float32Array(all * 3), lum = new Float32Array(all), tint = new Float32Array(all * 3);
    const put = (i, ra, dec, mag, bv) => {
      const a = ra * 15 * D2R, d = dec * D2R; pos[i * 3] = Math.cos(d) * Math.sin(a) * 90; pos[i * 3 + 1] = Math.sin(d) * 90; pos[i * 3 + 2] = Math.cos(d) * Math.cos(a) * 90;
      lum[i] = Math.pow(10, -0.4 * (mag - 2)); const k = Math.min(1, Math.max(0, (bv + 0.25) / 1.9)); tint[i * 3] = 0.72 + 0.28 * Math.min(1, k * 2.4); tint[i * 3 + 1] = 0.84 + 0.10 * Math.sin(k * Math.PI) - 0.10 * k; tint[i * 3 + 2] = 1 - 0.48 * k;
    };
    BRIGHT.forEach((b, i) => put(i, ...b));
    let s = 7; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647), v = new THREE.Vector3(), pole = new THREE.Vector3(Math.cos(27.1 * D2R) * Math.sin(192.9 * D2R), Math.sin(27.1 * D2R), Math.cos(27.1 * D2R) * Math.cos(192.9 * D2R));
    for (let i = BRIGHT.length; i < all; i++) {
      do { v.set(rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1); } while (v.lengthSq() > 1 || v.lengthSq() < 0.01);
      v.normalize(); if (rnd() < 0.42) { v.addScaledVector(pole, -v.dot(pole) * (0.72 + 0.2 * rnd())).normalize(); }            // drawn in towards the Milky Way
      put(i, Math.atan2(v.x, v.z) / D2R / 15, Math.asin(v.y) / D2R, 2.6 + 3.6 * Math.pow(rnd(), 0.42), rnd() * 1.5 - 0.15);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aL', new THREE.BufferAttribute(lum, 1)); g.setAttribute('aC', new THREE.BufferAttribute(tint, 3));
    this.uStars = { value: 1 }; this.uPx = { value: 1 };
    this.stars = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: { uStars: this.uStars, uPx: this.uPx }, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false,
      vertexShader: 'attribute float aL; attribute vec3 aC; varying vec3 vC; uniform float uPx, uStars; void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); float e = aL * uStars, r = clamp( 1.15 + 0.55 * log2( 1.0 + e * 3.0 ), 1.15, 3.4 ); vC = aC * min( e * 1.6 / ( r * r * 0.4 ), 1.0 ); gl_PointSize = 2.0 * r * uPx; }',
      fragmentShader: 'precision highp float; varying vec3 vC; void main() { vec2 p = gl_PointCoord * 2.0 - 1.0; float a = exp( - dot( p, p ) * 3.6 ) - 0.027; if ( a <= 0.0 ) discard; gl_FragColor = vec4( pow( vC * a, vec3( 0.4545 ) ), 1.0 ); }' }));
    this.stars.frustumCulled = false; this.stars.renderOrder = -5; scene.add(this.stars);
    // the moon: its true size and place, lit by the sun from the side it is on, with the dark plains roughly where they are
    this.uSun = { value: new THREE.Vector3(1, 0, 0) }; this.uLight = { value: 1 };
    this.moon = new THREE.Mesh(new THREE.SphereGeometry(0.2725, 48, 32), new THREE.ShaderMaterial({ uniforms: { uSun: this.uSun, uLight: this.uLight }, transparent: true, depthTest: false, depthWrite: false,
      vertexShader: 'varying vec3 vN, vP; void main() { vP = normalize( position ); vN = normalize( mat3( modelMatrix ) * position ); gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
      fragmentShader: `precision highp float; varying vec3 vN, vP; uniform vec3 uSun; uniform float uLight;
        float hs( vec3 p ) { p = fract( p * 0.3183 + 0.1 ); p *= 17.0; return fract( p.x * p.y * p.z * ( p.x + p.y + p.z ) ); }
        float ns( vec3 x ) { vec3 i = floor( x ), f = fract( x ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( mix( hs( i ), hs( i + vec3( 1, 0, 0 ) ), f.x ), mix( hs( i + vec3( 0, 1, 0 ) ), hs( i + vec3( 1, 1, 0 ) ), f.x ), f.y ), mix( mix( hs( i + vec3( 0, 0, 1 ) ), hs( i + vec3( 1, 0, 1 ) ), f.x ), mix( hs( i + vec3( 0, 1, 1 ) ), hs( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z ); }
        float sea( vec2 c, float r ) { return smoothstep( r, r * 0.55, length( vP.xy - c ) + ( ns( vP * 9.0 ) - 0.5 ) * 0.16 ); }
        void main() { float m = max( vP.z, 0.0 ) * min( 1.0, sea( vec2( -0.28, 0.52 ), 0.34 ) + sea( vec2( 0.28, 0.44 ), 0.24 ) + sea( vec2( 0.46, 0.16 ), 0.26 ) + sea( vec2( 0.72, 0.28 ), 0.15 ) + sea( vec2( -0.62, 0.20 ), 0.42 ) + sea( vec2( -0.36, -0.32 ), 0.25 ) );
          float a = 0.17 - 0.075 * m + 0.05 * ( ns( vP * 22.0 ) - 0.5 ), mu = max( dot( vN, uSun ), 0.0 ); gl_FragColor = vec4( vec3( 1.0, 0.98, 0.94 ) * a * smoothstep( 0.0, 0.22, mu ) * ( 0.72 + 0.28 * mu ) * 1.7 * uLight, 1.0 );
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` }));
    this.moon.renderOrder = -4; this.moon.frustumCulled = false; scene.add(this.moon); this.moonDir = new THREE.Vector3(0, 0, 1);
  }
  // the sky over the Earth at a moment
  set(date, sun) {
    const d = date.getTime() / 86400000 - 10957.5, gmst = (280.46062 + 360.98564737 * d) % 360, S = Math.sin, r = D2R;     // days since noon on Jan 1 2000
    this.turn = -gmst * D2R; this.stars.rotation.y = this.turn;
    const L = 218.316 + 13.176396 * d, M = (134.963 + 13.064993 * d) * r, F = (93.272 + 13.229350 * d) * r, D = (297.850 + 12.190749 * d) * r;
    const lon = (L + 6.289 * S(M) + 1.274 * S(2 * D - M) + 0.658 * S(2 * D) - 0.186 * S((357.529 + 0.98560028 * d) * r)) * r, lat = (5.128 * S(F) + 0.281 * S(M + F)) * r, e = 23.439 * r;
    const x = Math.cos(lat) * Math.cos(lon), y = Math.cos(lat) * S(lon) * Math.cos(e) - S(lat) * S(e), z = Math.cos(lat) * S(lon) * S(e) + S(lat) * Math.cos(e), a = Math.atan2(y, x) + this.turn;
    this.moonDir.set(Math.cos(Math.asin(z)) * S(a), z, Math.cos(Math.asin(z)) * Math.cos(a)); this.uSun.value.copy(sun);
    this.moon.position.copy(this.moonDir).multiplyScalar(60.3); this.moon.lookAt(0, 0, 0);
  }
  look(camera, stars, px, light) { this.uStars.value = stars; this.uPx.value = px; this.uLight.value = light; this.stars.position.copy(camera.position); this.stars.visible = stars > 0.004; }
}
