// rim.js — two flat things the buildings lay on the ground (both made in shapes.js, one mesh for each square of the map):
//   the rim      a strip along the foot of every wall near the camera, dark at the wall and gone a metre or three out:
//                the light of the sky does not reach into that corner, and without it a house looks pasted on the ground
//   the mask     where the filled-in buildings stand, drawn into the picture the trees read (land.js), so that no tree
//                grows through a house the map does not know
import * as THREE from 'three';
import { ATMO } from './atmo.js';

// The strip lies on the ground as it is drawn: its height is read from the picture of the heights that the trees stand
// on (terrain.js). Where there is none (the lighter settings) there is no strip.
let rimLook = null;
export const rimReady = () => !!ATMO.uniforms.tTall;
function rimMaterial(uReach) {
  const { tTall, uTall, uGroundA, uGroundB } = ATMO.uniforms;
  return (rimLook ??= new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false, uniforms: { tTall, uTall, uGroundA, uGroundB, uReach },
    vertexShader: /* glsl */`
      attribute vec4 aRim; uniform sampler2D tTall; uniform vec4 uGroundA, uGroundB, uTall, uReach; varying vec3 vR;
      bool tIn( vec4 G, vec2 xz, out vec2 q ) { q = vec2( xz.x - G.x, G.y - xz.y ) * G.z + 0.5; return G.w > 0.5 && min( q.x, q.y ) > 0.004 && max( q.x, q.y ) < 0.996; }
      float tHigh( vec2 at, vec2 q ) {
        vec2 p = q * at.y - 0.5, f = fract( p ); ivec2 i = ivec2( floor( p ) ) + ivec2( int( at.x ), 0 ); const vec3 k = vec3( 65536.0, 256.0, 1.0 ) * 255.0 / 16777215.0 * 12000.0;
        float a = dot( texelFetch( tTall, i, 0 ).rgb, k ), b = dot( texelFetch( tTall, i + ivec2( 1, 0 ), 0 ).rgb, k ), c = dot( texelFetch( tTall, i + ivec2( 0, 1 ), 0 ).rgb, k ), d = dot( texelFetch( tTall, i + ivec2( 1, 1 ), 0 ).rgb, k );
        return mix( mix( a, b, f.x ), mix( c, d, f.x ), f.y ) - 1000.0;
      }
      void main() {
        vec2 xz = ( modelMatrix * vec4( aRim.x * 0.04, 0.0, aRim.y * 0.04, 1.0 ) ).xz, q; float y; gl_Position = vec4( 2.0, 2.0, 2.0, 1.0 ); vR = vec3( 0.0 );
        if ( tIn( uGroundA, xz, q ) ) y = tHigh( uTall.xz, q ); else if ( tIn( uGroundB, xz, q ) ) y = tHigh( uTall.yw, q ); else return;
        vec3 p = vec3( xz.x, y + 0.05, xz.y ); float d = distance( p, cameraPosition ), near = 1.0 - smoothstep( 0.55, 1.0, d / uReach.w ); if ( near <= 0.0 ) return;
        vec4 v = viewMatrix * vec4( p, 1.0 ); gl_Position = projectionMatrix * v; vR = vec3( aRim.z, aRim.w / 32767.0 * near, d );
        // (drawn as if a little nearer than it is, so that the ground, which is not quite as flat, does not cover it)
        vec4 n = projectionMatrix * vec4( v.xyz * ( 1.0 - min( ( 0.3 + d * 0.005 ) / max( d, 1.0 ), 0.5 ) ), 1.0 ); gl_Position.z = n.z / n.w * gl_Position.w;
      }`,
    fragmentShader: /* glsl */`
      varying vec3 vR; void main() { float a = 1.0 - clamp( vR.x, 0.0, 1.0 ); gl_FragColor = vec4( 0.0, 0.0, 0.0, 0.68 * a * sqrt( a ) * vR.y ); }` }));
}
export function rimMesh(rim, index, matrix, sphere, uReach) {
  const g = new THREE.BufferGeometry(), free = function () { this.array = null; }, a = new THREE.BufferAttribute(rim, 4), i = new THREE.BufferAttribute(index, 1);
  a.onUpload(free); i.onUpload(free); g.setAttribute('aRim', a); g.setIndex(i); g.boundingSphere = sphere;
  const m = new THREE.Mesh(g, rimMaterial(uReach)); m.matrixAutoUpdate = false; m.matrix.copy(matrix); m.matrixWorld.copy(matrix); m.castShadow = false; m.receiveShadow = false; m.renderOrder = -2; m.userData.rim = true; m.userData.bytes = rim.byteLength + index.byteLength;
  return m;
}

let maskLook = null;
export function maskMesh(made, matrix) {
  maskLook ??= new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, fog: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
    vertexShader: 'attribute vec2 aAt; void main() { gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4( aAt.x * 0.04, 0.0, aAt.y * 0.04, 1.0 ); }', fragmentShader: 'void main() { gl_FragColor = vec4( 0.0, 0.0, 1.0, 0.0 ); }' });
  const n = made.length / 8, idx = n * 4 < 65536 ? new Uint16Array(n * 6) : new Uint32Array(n * 6); for (let i = 0; i < n; i++) idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3], i * 6);
  const g = new THREE.BufferGeometry(); g.setAttribute('aAt', new THREE.BufferAttribute(made, 2)); g.setIndex(new THREE.BufferAttribute(idx, 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
  const m = new THREE.Mesh(g, maskLook); m.frustumCulled = false; m.matrixAutoUpdate = false; m.matrix.copy(matrix); m.matrixWorld.copy(matrix); m.renderOrder = 1; return m;
}
