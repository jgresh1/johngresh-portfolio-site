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

// The same question, asked a few thousand times a picture: is this box in view? Only the signs count for the answer, so
// the six planes stay as long as they come, and all of it is plain numbers.
export class Eye {
  constructor() { this.m = new THREE.Matrix4(); this.p = new Float64Array(24); this.back = false; }
  // what this camera takes in, in the frame of something that stands at `world`
  at(camera, world) { this.m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(world); this.back = camera.reversedDepth; return this; }
  // and in the frame of a part of it, whose matrix is the sixteen numbers of `a` from `o` on
  from(a, o) {
    const e = this.m.elements, p = this.p;
    for (let c = 0, k = o; c < 4; c++, k += 4) {
      const x = a[k], y = a[k + 1], z = a[k + 2], w = a[k + 3], X = e[0] * x + e[4] * y + e[8] * z + e[12] * w, Y = e[1] * x + e[5] * y + e[9] * z + e[13] * w, Z = e[2] * x + e[6] * y + e[10] * z + e[14] * w, W = e[3] * x + e[7] * y + e[11] * z + e[15] * w;
      p[c] = W - X; p[4 + c] = W + X; p[8 + c] = W + Y; p[12 + c] = W - Y; p[16 + c] = this.back ? Z : W - Z; p[20 + c] = this.back ? W - Z : W + Z;
    }
  }
  // the box: its least corner and its greatest, six numbers of `b` from `o` on
  sees(b, o) {
    const p = this.p;
    for (let i = 0; i < 24; i += 4) { const x = p[i], y = p[i + 1], z = p[i + 2]; if (x * b[x > 0 ? o + 3 : o] + y * b[y > 0 ? o + 4 : o + 1] + z * b[z > 0 ? o + 5 : o + 2] + p[i + 3] < 0) return false; }
    return true;
  }
}
