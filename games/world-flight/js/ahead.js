// ahead.js — what the first picture of a new place needs is given to the graphics card while the place is still loading.
//
// The world is not drawn while the globe or the black is on screen. So the first drawing of a city used to send all its
// shapes at once, 30 to 90 megabytes, and to build shaders again that had been thrown away with the last city: the page
// stood still for a quarter of a second at every arrival. Here the shapes go a few at a time, and a shader once built stays.
import * as THREE from 'three';

const LOT = 1.6e6;                 // bytes sent in one go
const size = (a) => (a ? (a.data || a).array?.byteLength || 0 : 0);

export class Ahead {
  constructor(renderer) {
    this.renderer = renderer; this.kept = new WeakSet(); this.sent = new WeakSet(); this.scene = new THREE.Scene(); this.scene.matrixWorldAutoUpdate = false; this.eye = new THREE.Camera(); this.state = 0;
    // (nothing of it is ever seen: every corner lies outside the picture, and the picture is 4 x 4 dots)
    this.plain = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, vertexShader: 'void main() { gl_Position = vec4( 2.0, 2.0, 2.0, 1.0 ); }', fragmentShader: 'void main() { gl_FragColor = vec4( 0.0 ); }' });
    this.rt = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false }); this.ball = new THREE.Sphere(new THREE.Vector3(), 1); this.pool = [];
    renderer.domElement.addEventListener('webglcontextrestored', () => { this.sent = new WeakSet(); this.kept = new WeakSet(); }); void this.ready;
  }
  // The one small shader this needs is built beside the running picture and used once at once, for the first use of a shader
  // makes the page wait for the card. Until it is there nothing is sent ahead, and what is drawn is sent when it is drawn.
  get ready() {
    if (!this.state) {
      this.state = 1; const s = new THREE.Scene(), g = new THREE.BufferGeometry(), was = this.renderer.getRenderTarget(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3)); s.add(new THREE.Mesh(g, this.plain));
      this.renderer.setRenderTarget(this.rt); try { this.renderer.compileAsync(s, this.eye).then(() => { this.state = 2; this.send([g]); }, () => { this.state = 3; }); } finally { this.renderer.setRenderTarget(was); }
    }
    return this.state === 2;
  }

  // A shader is thrown away with the last thing that wears it: a square of buildings, a place's lamps. The next place needs
  // the same ones. There are some dozens of them, and each now counts as worn once more than it is.
  keepShaders() { for (const p of this.renderer.info.programs) if (!this.kept.has(p)) { this.kept.add(p); p.usedTimes++; } }

  // draws three corners of each, which sends all of it
  send(list) {
    const r = this.renderer, S = r.shadowMap, was = [r.getRenderTarget(), r.autoClear, S.autoUpdate, S.needsUpdate], held = [];
    list.forEach((g, i) => {
      const m = (this.pool[i] ||= Object.assign(new THREE.Mesh(g, this.plain), { frustumCulled: false, matrixAutoUpdate: false })); m.geometry = g; this.scene.add(m);
      held.push([g, g.drawRange.start, g.drawRange.count, g.instanceCount]); g.setDrawRange(0, 3); if (g.instanceCount === 0) g.instanceCount = 1; g.boundingSphere ||= this.ball;
    });
    r.autoClear = false; S.autoUpdate = false; S.needsUpdate = false; r.setRenderTarget(this.rt);
    try { r.render(this.scene, this.eye); } finally {
      r.setRenderTarget(was[0]); r.autoClear = was[1]; S.autoUpdate = was[2]; S.needsUpdate = was[3]; this.scene.clear();
      for (const [g, a, n, c] of held) { g.setDrawRange(a, n); if (c !== undefined) g.instanceCount = c; if (g.boundingSphere === this.ball) g.boundingSphere = null; }
    }
  }

  // One shape in parts: its lists of numbers one after the other, about a megabyte and a half at a time (a list longer than
  // that goes whole). Call it again until it says true. `until`: how long it may go on now. `at`: where it had got to.
  parts(g, at, until) {
    if (!this.ready) return this.state !== 1;
    at.list ||= [...Object.values(g.attributes), ...(g.index ? [g.index] : [])].filter((a) => !this.sent.has(a));
    while (at.list.length) {
      const q = new THREE.BufferGeometry(); let n = 0, k = 0;
      while (at.list.length && (!k || n + size(at.list[0]) < LOT)) { const a = at.list.shift(); n += size(a); this.sent.add(a); if (a === g.index) q.setIndex(a); else q.setAttribute('a' + k, a); k++; }
      this.send([q]);
      // (thrown away empty: with the lists still in it they would be taken off the card again)
      for (const name of Object.keys(q.attributes)) q.deleteAttribute(name); q.setIndex(null); q.dispose();
      if (performance.now() > until) break;
    }
    // (all there: the shape itself is drawn once too, so that it is known, and taken off the card with everything when it goes)
    if (!at.list.length && !at.known) { at.known = true; this.send([g]); }
    return !at.list.length;
  }

  // The meshes of a group that are in the picture and not on the card yet, as many as fit into the time. True when none is left.
  group(o, until) {
    if (!this.ready) return this.state !== 1;
    let lot = [], n = 0;
    for (const m of o.children) {
      if (!m.visible || !m.geometry || this.sent.has(m.geometry)) continue;
      this.sent.add(m.geometry); lot.push(m.geometry); for (const k in m.geometry.attributes) n += size(m.geometry.attributes[k]);
      if (lot.length >= 24 || n > LOT) { this.send(lot); lot = []; n = 0; if (performance.now() > until) return false; }
    }
    if (lot.length) this.send(lot);
    return true;
  }
}
