// runs.js — one mesh drawn in several stretches.
//
// The triangles of a mesh lie in one long list. When only some stretches of that list are wanted (those in view), a
// mesh for each would do, but each would have all its settings sent to the card again, and on a phone that is most of
// what a draw costs. Here three.js draws the first stretch, and the others follow directly behind it with nothing set
// anew: thirty of them cost less than one more mesh.
import * as THREE from 'three';

// pick(add, camera, geometry): calls add(start, count) for each stretch wanted, in the order of the list. Gives back
// false to have the mesh drawn as its geometry says.
export function inRuns(mesh, pick) {
  let from = new Int32Array(16), many = new Int32Array(16), n = 0;
  const add = (start, count) => {
    if (!count) return; if (n && from[n - 1] + many[n - 1] === start) { many[n - 1] += count; return; }
    if (n === from.length) { const a = new Int32Array(n * 2), b = new Int32Array(n * 2); a.set(from); b.set(many); from = a; many = b; }
    from[n] = start; many[n++] = count;
  };
  mesh.onBeforeRender = (r, scene, camera, g) => { n = 0; if (pick(add, camera, g) === false) { n = 0; return; } g.setDrawRange(n ? from[0] : 0, n ? many[0] : 0); };
  mesh.onAfterRender = (r, scene, camera, g) => {
    if (n < 2) { n = 0; return; }
    const gl = r.getContext(), size = g.index.array ? g.index.array.BYTES_PER_ELEMENT : mesh.userData.indexBytes, type = size === 4 ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT, more = r.extensions.get('WEBGL_multi_draw'); let all = 0;
    for (let i = 1; i < n; i++) { from[i] *= size; all += many[i]; }
    if (more) more.multiDrawElementsWEBGL(gl.TRIANGLES, many, 1, type, from, 1, n - 1); else for (let i = 1; i < n; i++) gl.drawElements(gl.TRIANGLES, many[i], type, from[i]);
    r.info.update(all, gl.TRIANGLES, 1); n = 0;
  };
}

const _pv = new THREE.Matrix4();
// what a camera takes in, in the frame of something that stands at `world`
export const viewIn = (frustum, camera, world) => frustum.setFromProjectionMatrix(_pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(world), camera.coordinateSystem, camera.reversedDepth);
