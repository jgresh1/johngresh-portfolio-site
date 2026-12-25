// land.js — what the map says grows and lies on the ground round the camera, as one picture seen from straight above.
//
// The squares of the vector map are read by land.worker.js; here they are asked for, nearest first, and drawn together
// into one picture `span` metres wide that moves with the camera. The trees (trees.js) and the ground's shader look
// things up in it by place: r how thickly trees stand, g what the ground is, b where no tree may stand, a paving.
import * as THREE from 'three';
import { ATMO } from './atmo.js';
import { geoToWorld, worldToGeo, tileLon, tileLat, lonTile, latTile, tileMetres, wrapX } from './geo.js';
import { mapReady, mapUrl } from './net.js';

const Z = 14, _v = new THREE.Vector3(), _g = {};
export const LAND = { tLand: { value: null }, uLand: { value: new THREE.Vector4(0, 0, 1, 0) } };
Object.assign(ATMO.uniforms, LAND);
export const LAND_GLSL = /* glsl */`
uniform sampler2D tLand; uniform vec4 uLand;
vec4 landAt( vec2 xz ) {
  if ( uLand.w < 0.5 ) return vec4( 0.0 );
  vec2 q = vec2( xz.x - uLand.x, uLand.y - xz.y ) * uLand.z + 0.5;
  return q.x < 0.0 || q.y < 0.0 || q.x > 1.0 || q.y > 1.0 ? vec4( 0.0 ) : textureLod( tLand, q, 0.0 );
}`;

export class Land {
  constructor(renderer, { span = 9600, res = 2048, tile = 512, jobs = 3 } = {}) {
    this.renderer = renderer; this.span = span; this.tile = tile; this.jobs = jobs;
    this.tiles = new Map(); this.busy = 0; this.next = 1; this.wait = new Map(); this.dirty = true; this.last = -1e9; this.cx = 1e9; this.cz = 1e9; this.rev = 0; this.anchor = new THREE.Vector3();
    this.rt = new THREE.WebGLRenderTarget(res, res, { depthBuffer: false, type: THREE.UnsignedByteType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });
    LAND.tLand.value = this.rt.texture;
    this.cam = new THREE.OrthographicCamera(-span / 2, span / 2, span / 2, -span / 2, 1, 30000); this.cam.up.set(0, 0, -1);
    this.scene = new THREE.Scene(); this.scene.matrixWorldAutoUpdate = false;
    const uv = new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), 2);
    this.uT = { value: null };
    this.mat = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, blending: THREE.NoBlending, uniforms: { t: this.uT },
      vertexShader: 'varying vec2 vQ; void main() { vQ = uv; gl_Position = projectionMatrix * viewMatrix * vec4( position, 1.0 ); }',
      // (what the ground is is a number that stands for a kind, so it is taken from the nearest dot, never from between two)
      fragmentShader: 'uniform sampler2D t; varying vec2 vQ; void main() { vec4 c = texture2D( t, vQ ); c.g = texelFetch( t, ivec2( vQ * vec2( textureSize( t, 0 ) ) ), 0 ).g; gl_FragColor = c; }' });
    this.uvAttr = uv;
    this.worker = new Worker(new URL('./land.worker.js?v=wf40', import.meta.url), { type: 'module' });
    this.worker.onmessage = (e) => this.arrived(e.data); this.worker.onerror = (e) => console.warn('land worker', e.message);
    this.look();
    renderer.domElement.addEventListener('webglcontextrestored', () => { this.dirty = true; });
  }

  look() { if (this.asking) return; this.asking = true; mapReady().then((ok) => { this.ready = !!ok; this.asking = false; }); }
  place(t) {
    const p = t.mesh.geometry.attributes.position; let k = 0;
    for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { geoToWorld(tileLat(t.y + dy, Z), tileLon(t.x + dx, Z), 0, _v); p.setXYZ(k++, _v.x, 0, _v.z); }
    p.needsUpdate = true;
  }
  // No tree stands on a runway that is laid (airports.js), whatever the map has there, nor close beside or before it.
  strips(list) {
    this.laid = list;
    if (!this.strip) {
      this.strip = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
        vertexShader: 'void main() { gl_Position = projectionMatrix * viewMatrix * vec4( position, 1.0 ); }', fragmentShader: 'void main() { gl_FragColor = vec4( 0.0, 0.0, 1.0, 0.0 ); }' }));
      this.strip.frustumCulled = false; this.strip.matrixAutoUpdate = false; this.strip.renderOrder = 1; this.scene.add(this.strip);
    }
    const p = new Float32Array(list.length * 18); let k = 0;
    for (const r of list) { const w = r.half + 38, e = r.pad + 90, c = [[-e, -w], [r.length + e, -w], [-e, w], [r.length + e, w]].map(([s, d]) => { const [la, lo] = r.geo(s, d); geoToWorld(la, lo, 0, _v); return [_v.x, 0, _v.z]; }); for (const i of [0, 1, 2, 2, 1, 3]) { p.set(c[i], k); k += 3; } }
    this.strip.geometry.dispose(); this.strip.geometry = new THREE.BufferGeometry(); this.strip.geometry.setAttribute('position', new THREE.BufferAttribute(p, 3)); this.strip.visible = k > 0; this.dirty = true;
  }
  // (the picture keeps to a raster nailed to the ground, like the copies of the ground itself: terrain.js, GroundBake.reset)
  rebase(M) { this.anchor.applyMatrix4(M).setY(0); for (const t of this.tiles.values()) if (t.mesh) this.place(t); if (this.laid) this.strips(this.laid); this.dirty = true; this.cx = 1e9; }
  clear() { this.anchor.set(0, 0, 0); for (const t of this.tiles.values()) this.drop(t); this.tiles.clear(); this.dirty = true; this.cx = 1e9; LAND.uLand.value.w = 0; }
  drop(t) { t.gone = true; if (t.mesh) { this.scene.remove(t.mesh); t.mesh.geometry.dispose(); t.tex.dispose(); } }

  arrived(m) {
    const t = this.wait.get(m.id); this.wait.delete(m.id); this.busy--; if (!t || t.gone) return;
    // (asked for again for as long as it is wanted, later each time; the first to come brings the others back at once)
    if (!m.ok) { t.state = 0; t.after = performance.now() + Math.min(1500 * 2 ** Math.min(t.tries++, 6), 30000); return; }
    if (t.tries) for (const q of this.tiles.values()) q.after = 0;
    t.state = 2; t.tries = 0; this.rev++;
    if (m.empty) { this.dirty = true; return; }
    t.lamps = m.lamps; t.kinds = m.kinds; t.size = m.size;
    // the share of woods in each 32nd of the square, for whoever has to know without asking the card (trees.js)
    const n = 32, s = m.size / n, w = t.wood = new Uint8Array(n * n);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { let top = 0; for (let y = 0; y < s; y += 3) for (let x = 0; x < s; x += 3) { const v = m.land[((j * s + y | 0) * m.size + (i * s + x | 0)) * 4]; if (v > top) top = v; } w[j * n + i] = top; }
    const tex = t.tex = new THREE.DataTexture(m.land, m.size, m.size, THREE.RGBAFormat, THREE.UnsignedByteType);
    tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.generateMipmaps = false; tex.needsUpdate = true;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(12), 3)); g.setAttribute('uv', this.uvAttr); g.setIndex([0, 2, 1, 1, 2, 3]);
    t.mesh = new THREE.Mesh(g, this.mat); t.mesh.frustumCulled = false; t.mesh.matrixAutoUpdate = false;
    t.mesh.onBeforeRender = () => { this.uT.value = tex; this.mat.uniformsNeedUpdate = true; };
    this.place(t); this.scene.add(t.mesh); this.dirty = true;
  }

  // how thickly woods stand near a place in the scene, 0 to 1; null where the map has not come yet
  woodNear(x, z) {
    worldToGeo(_v.set(x, 0, z), _g); const fx = lonTile(_g.lon, Z), fy = latTile(_g.lat, Z), t = this.tiles.get(Math.floor(fx) + '_' + Math.floor(fy));
    if (!t || t.state !== 2) return null; if (!t.wood) return 0;
    return t.wood[Math.min(Math.floor((fy - Math.floor(fy)) * 32), 31) * 32 + Math.min(Math.floor((fx - Math.floor(fx)) * 32), 31)] / 255;
  }

  // Squares close by that have not come yet. Without them trees stand in rivers and on roofs, for only this map knows either.
  get late() { let n = 0; for (const t of this.tiles.values()) if (t.d < 1.6 && t.state < 2) n++; return n; }

  // Every frame. Asks for the squares the picture covers, and draws it again when it has to move or something came.
  update(camera, airports) {
    if (!this.ready) { this.look(); return false; }
    if (airports && airports.rev !== this.apRev) { this.apRev = airports.rev; this.strips(airports.all); }
    const now = performance.now(), p = camera.position;
    if (now - (this.looked || -1e9) > 250) {
      this.looked = now;
      const g = worldToGeo(_v.set(p.x, 0, p.z), _g), n = 2 ** Z, fx = lonTile(g.lon, Z), fy = latTile(g.lat, Z), r = this.span / 2 / tileMetres(Z, g.lat);
      const want = [];
      for (let y = Math.max(Math.floor(fy - r), 0); y <= Math.min(Math.floor(fy + r), n - 1); y++) for (let x = Math.floor(fx - r); x <= Math.floor(fx + r); x++) {
        const k = x + '_' + y; let t = this.tiles.get(k); if (!t) this.tiles.set(k, t = { k, x, y, state: 0, tries: 0, after: 0, seen: 0 });
        t.seen = now; t.d = Math.hypot(x + 0.5 - fx, y + 0.5 - fy); if (!t.state && now > t.after) want.push(t);
      }
      want.sort((a, b) => a.d - b.d);
      for (const t of want) { if (this.busy >= this.jobs) break; t.state = 1; this.busy++; const id = this.next++; this.wait.set(id, t); this.worker.postMessage({ id, url: mapUrl(Z, wrapX(t.x, Z), t.y), size: this.tile, metres: tileMetres(Z, tileLat(t.y + 0.5, Z)) }); }
      for (const [k, t] of this.tiles) if (now - t.seen > 20000) { this.drop(t); this.tiles.delete(k); }
    }
    const G = this.span / 16, A = this.anchor, cx = Math.round((p.x - A.x) / G) * G + A.x, cz = Math.round((p.z - A.z) / G) * G + A.z;
    if (cx === this.cx && cz === this.cz && !(this.dirty && now - this.last > 300)) return false;
    this.cx = cx; this.cz = cz; this.last = now; this.dirty = false;
    this.cam.position.set(cx, 10000, cz); this.cam.lookAt(cx, 0, cz); this.cam.updateMatrixWorld();
    const R = this.renderer, was = R.getRenderTarget(), sh = R.shadowMap.autoUpdate, ac = R.autoClear; R.shadowMap.autoUpdate = false; R.autoClear = true;
    R.getClearColor(this._cc || (this._cc = new THREE.Color())); const ca = R.getClearAlpha(); R.setClearColor(0, 0);
    R.setRenderTarget(this.rt); R.render(this.scene, this.cam); R.setRenderTarget(was); R.setClearColor(this._cc, ca); R.autoClear = ac; R.shadowMap.autoUpdate = sh;
    LAND.uLand.value.set(cx, cz, 1 / this.span, 1);
    return true;
  }
}
