// slim.js — an aircraft made light enough for a phone, without giving it other parts.
//
// The models are drawn mesh by mesh: up to 170 of them, 270 000 triangles in the lightest set, and in the hangar four
// aircraft at once. A phone's graphics chip sorts every triangle into tiles before it colours one, and its processor
// pays for every mesh. So on phones
//   · everything of one material is drawn as one mesh. Each corner knows which part it belongs to, and where the parts
//     are this frame comes in a small table, so wheels, flaps and canopies move as before;
//   · how many triangles are drawn follows from how large the aircraft is on the screen (thin.js): what is left out is
//     never farther from where it was than about half a dot.
// The parts themselves stay where they were built and are still what the aircraft's own code moves, shows and hides.
// They are only no longer drawn: this reads them.
import * as THREE from 'three';
import { ShadowProxy } from './merge.js';
import { kind, onePaint, coatOf, paintable, source, traits } from './onepaint.js';
import { inRuns, viewIn, Eye } from './runs.js';

const NONE = 0, ERRS = [0.0015, 0.004, 0.010, 0.025];        // metres a surface may be off, for each shorter list; list 0 is the whole model
const SHADE = 3;                   // the list the shadow is cast with
const SMALL = 600;                 // corners: a part with fewer is drawn without asking whether it is in view
const CELL = 0.9;                  // metres: close to, only the stretches of a list that are in view are drawn, and this is how large a stretch is

// A part moves as one piece: one matrix a corner, not the four with weights that three.js reads for a bending arm.
// (Nothing else in the game is a SkinnedMesh.)
let taught = false;
function teach() {
  if (taught) return; taught = true; const C = THREE.ShaderChunk;
  C.skinning_pars_vertex = `#ifdef USE_SKINNING
    uniform highp sampler2D boneTexture;
    mat4 partMatrix( const in float i ) { int y = int( i + 0.5 ); return mat4( texelFetch( boneTexture, ivec2( 0, y ), 0 ), texelFetch( boneTexture, ivec2( 1, y ), 0 ), texelFetch( boneTexture, ivec2( 2, y ), 0 ), texelFetch( boneTexture, ivec2( 3, y ), 0 ) ); }
  #endif`;
  C.skinbase_vertex = `#ifdef USE_SKINNING
    mat4 skinMatrix = partMatrix( skinIndex.x );
  #endif`;
  C.skinnormal_vertex = `#ifdef USE_SKINNING
    objectNormal = mat3( skinMatrix ) * ( objectNormal / vec3( dot( skinMatrix[0].xyz, skinMatrix[0].xyz ), dot( skinMatrix[1].xyz, skinMatrix[1].xyz ), dot( skinMatrix[2].xyz, skinMatrix[2].xyz ) ) );
  #endif`;
  C.skinning_vertex = `#ifdef USE_SKINNING
    transformed = ( skinMatrix * vec4( transformed, 1.0 ) ).xyz;
  #endif`;
}

// Can this material's shader take it? Some place their corners themselves.
const able = new Map();
function fits(mat) {
  if (Array.isArray(mat) || mat.isShaderMaterial || !(mat.isMeshStandardMaterial || mat.isMeshBasicMaterial || mat.isMeshLambertMaterial || mat.isMeshPhongMaterial)) return false;
  const key = mat.type + mat.customProgramCacheKey(); if (able.has(key)) return able.get(key);
  let ok = false; try { const sh = source(mat); ok = /#include <skinning_vertex>/.test(sh.vertexShader) && /#include <skinbase_vertex>/.test(sh.vertexShader) && !/m(odel|odelView)Matrix\s*\*\s*vec4\s*\(\s*position/.test(sh.vertexShader); } catch (e) { ok = false; }
  able.set(key, ok); return ok;
}

// Two workers (one on a small processor) take jobs in the order they were asked for. A job is a function that gives the
// arrays: they are copied out only when its turn has come.
const workers = [], waiting = []; let jobs = 0;
export function ask(job) {
  if (!workers.length) for (let i = 0; i < ((navigator.hardwareConcurrency || 4) > 4 ? 2 : 1); i++) {
    const w = new Worker(new URL('./thin.worker.js?v=wf40', import.meta.url), { type: 'module' }), me = { w, now: null }; workers.push(me);
    w.onmessage = ({ data }) => { const n = me.now; me.now = null; next(); if (data.error) n?.no(new Error(data.error)); else n?.yes(data.out); };
    w.onerror = (e) => { const n = me.now; me.now = null; me.dead = true; n?.no(new Error(e.message || 'thin.worker')); if (workers.every((x) => x.dead)) for (const x of waiting.splice(0)) x.no(new Error('thin.worker')); };
  }
  return new Promise((yes, no) => { waiting.push({ job, yes, no }); next(); });
}
function next() {
  for (const me of workers) {
    if (me.now || me.dead || !waiting.length) continue; const n = me.now = waiting.shift(), job = n.job(), send = job.parts.flatMap((p) => [p.pos, p.normal, p.index, ...(p.attrs || []).map((a) => a.array)].filter(Boolean).map((a) => a.buffer));
    me.w.postMessage({ id: ++jobs, job }, send);
  }
}

const _m = new THREE.Matrix4(), _inv = new THREE.Matrix4(), _c = new THREE.Matrix4(), _p = new THREE.Vector3(), _f = new THREE.Frustum(), _eye = new Eye(), PLAIN = THREE.Object3D.prototype.onBeforeRender;

// three.js builds shaders for everything it finds in a scene, also for what no camera sees. The parts that are only there
// to be moved would each ask for one that is never used: while it looks, they step aside.
let looking = false;
function aside(renderer) {
  if (renderer.compile.aside) return; const compile = renderer.compile;
  renderer.compile = function (...a) { looking = true; try { return compile.apply(this, a); } finally { looking = false; } }; renderer.compile.aside = true;
}
// Nothing is drawn from a welded part, so its place in the world is not worked out in every picture, only when
// somebody asks for it (updateWorldMatrix, getWorldPosition: the flag left standing makes them do it).
function still(force) {
  if (this.children.length) { THREE.Object3D.prototype.updateMatrixWorld.call(this, force); return; }
  if (this.matrixAutoUpdate) this.updateMatrix(); this.matrixWorldNeedsUpdate = true;
}
function traverse(visit) { if (!looking || this.layers.mask) visit(this); for (const c of this.children) c.traverse(visit); }

export class Slim extends THREE.Object3D {
  // m: a model as jet.js holds it. only: just this part of it (one that is built later: see join)
  constructor(m, renderer, only = null) {
    super(); teach(); this.name = 'slim'; this.isLOD = true; this.autoUpdate = true; this.layers.enableAll();       // (three.js asks an LOD, once a pass, what this camera should see)
    this.m = m; this.root = m.model; this.renderer = renderer; this.src = []; this.groups = []; this.level = NONE; this.lists = this.places = null; this.inside = true; this.cast = null; this.casters = []; this.replaced = []; this.only = only; this.more = [];
    const root = this.root, groups = new Map(), kinds = new Map(); root.updateMatrixWorld(true); _inv.copy(root.matrixWorld).invert();
    (only || root).traverse((o) => {
      if (o.isShadowProxy) { this.casters.push(o); return; }
      if (!o.isMesh || o.isInstancedMesh && (o.instanceColor || o.morphTexture || !o.instanceMatrix.count || o.instanceMatrix.count > 64) || o.isSkinnedMesh || o.onBeforeRender !== PLAIN || o.morphTargetInfluences) return;
      const g = o.geometry, P = g.attributes.position; if (!P?.array || P.isInterleavedBufferAttribute || g.drawRange.start || g.drawRange.count !== Infinity || !fits(o.material)) return;
      const names = Object.keys(g.attributes).sort(); if (names.some((k) => g.attributes[k].isInterleavedBufferAttribute || g.attributes[k].isInstancedBufferAttribute || g.attributes[k].usage === THREE.DynamicDrawUsage)) return;
      const mat = o.material; if (!kinds.has(mat)) kinds.set(mat, paintable(mat) && kind(mat, true) || mat.uuid);
      const key = [kinds.get(mat), o.renderOrder, o.receiveShadow, o.layers.mask, ...names.map((k) => { const a = g.attributes[k]; return k + a.itemSize + a.array.constructor.name + a.normalized; })].join('|');
      if (!groups.has(key)) groups.set(key, []);
      for (let i = 0, n = o.isInstancedMesh ? o.instanceMatrix.count : 1; i < n; i++) groups.get(key).push([o, i]);          // (flaps drawn as many copies of one: each copy is a part, also one that does not count yet)
    });
    // the table of where each part is
    const total = [...groups.values()].reduce((s, l) => s + l.length, 0); this.rel = new Float32Array(total * 16); this.shown = new Uint8Array(total);
    this.table = new THREE.DataTexture(this.rel, 4, total, THREE.RGBAFormat, THREE.FloatType);
    this.skeleton = { boneTexture: this.table, update() {} }; this.own8 = new Float32Array(total * 8); this.ownTable = new THREE.DataTexture(this.own8, 2, total, THREE.RGBAFormat, THREE.FloatType); this.ownTable.needsUpdate = true;
    for (const list of groups.values()) this.weld(list);
    aside(renderer); for (const s of this.src) { s.mask = s.group.mesh.layers.mask; s.mesh.layers.mask = 0; s.mesh.traverse = traverse; s.mesh.updateMatrixWorld = still; }                          // (still there, still moved: just not drawn)
    root.add(this); this.sync(); if (!only) m.slim = this; this.stale = this.src.some((s) => s.casts); if (this.stale) this.shade();
  }

  // A part of the model that is only built in flight (the SR-71's cabin, 184 meshes of its own) is welded for itself when
  // it is there. Gives the welded one back, to have its shaders made.
  join(part) { const s = new Slim(this.m, this.renderer, part); this.more.push(s); s.thin().then(() => s.thin(true)).catch((e) => console.warn('slim', e.message || e)); return s; }

  // The model has been changed by hand (two aircraft get moving instruments when they fly, cut out of the finished
  // meshes): everything as it was, and then the same again from what is there now.
  again() { this.undo(); this.m.slim = null; const next = new Slim(this.m, this.renderer); return next.thin().then(() => next.thin(true)); }
  undo() {
    for (const s of this.more) s.undo();
    for (const s of this.src) { delete s.mesh.traverse; delete s.mesh.updateMatrixWorld; if (!s.mesh.layers.mask) s.mesh.layers.mask = s.mask; }
    for (const [o, at] of this.replaced) at.add(o);
    for (const G of this.groups) { for (const g of G.geo) g?.dispose(); if (G.own) { const i = this.m.materials.indexOf(G.mesh.material); if (i >= 0) this.m.materials.splice(i, 1); G.mesh.material.dispose(); } }
    this.cast?.geometry.dispose(); this.table.dispose(); this.ownTable.dispose(); this.removeFromParent(); this.gone = true;
  }

  // one mesh from all of one kind. The parts' own arrays become windows into it, so nothing is held twice.
  weld(copies) {
    const list = copies.map(([o]) => o), first = list[0], A = first.geometry.attributes, nv = list.reduce((s, o) => s + o.geometry.attributes.position.count, 0), attrs = {}, part = new Uint16Array(nv * 2), G = { id: this.groups.length, list: [], nv };
    for (const k in A) attrs[k] = new A[k].array.constructor(nv * A[k].itemSize);
    let v = 0; const sphere = new THREE.Sphere(), one = new THREE.Sphere(); sphere.makeEmpty();
    for (const [o, copy] of copies) {
      const g = o.geometry, n = g.attributes.position.count, id = this.src.length;
      for (const k in attrs) { const a = g.attributes[k], s = a.itemSize; attrs[k].set(a.array.subarray(0, n * s), v * s); a.array = attrs[k].subarray(v * s, (v + n) * s); }
      for (let i = v; i < v + n; i++) part[i * 2] = id;
      _m.multiplyMatrices(_inv, o.matrixWorld); if (o.isInstancedMesh) _m.multiply(o.getMatrixAt(copy, _c)); if (!g.boundingSphere) g.computeBoundingSphere(); sphere.union(one.copy(g.boundingSphere).applyMatrix4(_m));
      const s = { own: o.castShadow, casts: o.castShadow, mesh: o, copy: o.isInstancedMesh ? copy : -1, id, group: G, base: v, n, flip: _m.determinant() < 0, tri: (g.index ? g.index.count : n) / 3, watch: Object.values(g.attributes), ver: [] }; s.ver = s.watch.map((a) => a.version); this.src.push(s); G.list.push(s); v += n;
    }
    G.attrs = {}; for (const k in attrs) G.attrs[k] = new THREE.BufferAttribute(attrs[k], A[k].itemSize, A[k].normalized);
    for (const s of G.list) s.into = Object.keys(s.mesh.geometry.attributes).map((k) => G.attrs[k]);
    let mat = first.material;
    if (list.some((o) => o.material !== mat)) {                                // (more than one paint: it goes on the corners)
      const paint = new Uint8Array(nv * 4), coat = new Uint8Array(nv * 4); for (const s of G.list) { const c = coatOf(s.mesh.material); this.own8.set(traits(s.mesh.material), s.id * 8); for (let i = s.base * 4, e = i + s.n * 4; i < e; i += 4) { paint[i] = c[0]; paint[i + 1] = c[1]; paint[i + 2] = c[2]; coat[i] = c[4]; coat[i + 1] = c[5]; } }
      G.attrs.paint = new THREE.BufferAttribute(paint, 4, true); G.attrs.coat = new THREE.BufferAttribute(coat, 4, true); mat = onePaint(mat, this.ownTable); this.m.materials.push(mat); G.own = true;
    }
    G.attrs.skinIndex = new THREE.BufferAttribute(part, 2); sphere.radius *= 1.25; G.sphere = sphere; G.geo = [];
    const mesh = G.mesh = new THREE.Mesh(this.geometry(G, 0), mat); mesh.isSkinnedMesh = true; mesh.skeleton = this.skeleton; mesh.name = 'slim ' + (mat.name || first.name);
    mesh.matrixAutoUpdate = false; mesh.renderOrder = first.renderOrder; mesh.receiveShadow = first.receiveShadow; mesh.castShadow = false; mesh.layers.mask = first.layers.mask; this.add(mesh); this.groups.push(G);
    inRuns(mesh, (add, camera, g) => { if (this.inside) { g.setDrawRange(0, g.userData.count); return false; } this.inView(add, camera, g); });
  }

  geometry(G, level) {
    if (G.geo[level]) return G.geo[level];
    const g = new THREE.BufferGeometry(); for (const k in G.attrs) g.setAttribute(k, G.attrs[k]); g.boundingSphere = G.sphere; g.userData.stale = true; return (G.geo[level] = g);
  }

  // the stretches of this mesh's list that this camera sees
  inView(add, camera, g) {
    let last = -2; _eye.at(camera, this.root.matrixWorld);
    for (const { s, from, count, cells } of g.userData.parts) {
      if (!cells || count < SMALL) { add(from, count); continue; }                  // (sooner drawn than looked at)
      if (s.place !== last || last < 0) { _eye.from(this.rel, s.id * 16); last = s.place; }       // (what hangs on one thing sees the camera from one place)
      for (let c = 0; c < cells.length; c += 8) if (_eye.sees(cells, c + 2)) add(from + cells[c], cells[c + 1]);
    }
  }

  // the triangles of the parts that show, in the list for this level (a part without one yet: all of it)
  fill(G, level) {
    let g = this.geometry(G, level); if (!g.userData.stale) return g; const L = this.lists?.[level], size = (s) => L && L[s.id] ? L[s.id].length : s.tri * 3;
    let n = 0; for (const s of G.list) if (this.shown[s.id]) n += size(s);
    if (!g.index || g.index.array.length < n) {
      // (letting a geometry go lets go of its corners as well, and those are shared by every level: only the list is to go)
      if (g.index) { for (const k in G.attrs) g.deleteAttribute(k); g.dispose(); G.geo[level] = null; g = this.geometry(G, level); }
      g.setIndex(new THREE.BufferAttribute(G.nv > 65535 ? new Uint32Array(n) : new Uint16Array(n), 1));
    }
    const a = g.index.array, parts = g.userData.parts = []; let p = 0; g.userData.stale = false; g.userData.count = n;
    for (const s of G.list) {
      if (!this.shown[s.id]) continue;
      const c = this.corners(s, level); a.set(c, p); parts.push({ s, from: p, count: c.length, cells: this.places?.[level][s.id] }); p += c.length;
    }
    g.index.needsUpdate = true; return g;
  }

  // What the aircraft's own code has moved, shown or hidden since the last time. Everything between the aircraft and its
  // parts is gone through from the top down, but only what has a new matrix of its own, or hangs on something that has,
  // is worked out: hundreds of parts stand still in every frame.
  sync() {
    if (!this.nodes) this.chain(); const { nodes, own, all, mark } = this; let moved = false;
    for (let i = 0, n = nodes.length; i < n; i++) {
      const { o, up, s } = nodes[i], M = o.matrix.elements, at = i * 16; let now = up < 0 ? 0 : mark[up] & 2;            // (mark: 1 it shows, 2 it has moved)
      if (o.parent !== (up < 0 ? up === -1 ? this.root : null : nodes[up].o)) { this.nodes = null; return this.sync(); }       // (it hangs on something else now)
      if (!now) for (let k = 0; k < 16; k++) if (own[at + k] !== M[k]) { now = 2; break; }
      if (now) {
        for (let k = 0; k < 16; k++) own[at + k] = M[k];
        if (up < 0) for (let k = 0; k < 16; k++) all[at + k] = M[k]; else for (let c = 0; c < 16; c += 4) for (let r = 0; r < 4; r++) all[at + c + r] = all[up * 16 + r] * M[c] + all[up * 16 + 4 + r] * M[c + 1] + all[up * 16 + 8 + r] * M[c + 2] + all[up * 16 + 12 + r] * M[c + 3];
      }
      mark[i] = now | (o.visible && (up === -1 || up >= 0 && mark[up] & 1) ? 1 : 0); if (!s) continue;
      for (const p of s) {
        const on = mark[i] & 1 && !(p.copy >= o.count) ? 1 : 0;
        if (on !== this.shown[p.id]) { this.shown[p.id] = on; for (const g of p.group.geo) if (g) g.userData.stale = true; if (p.casts) this.stale = true; }
        // (a hose that bends, a horizon that tips, shade that came late: its corners were written anew, and they are the welded mesh's own)
        if (on || !this.placed) for (let k = 0; k < p.watch.length; k++) if (p.watch[k].version !== p.ver[k]) { p.ver[k] = p.watch[k].version; const a = p.into[k]; a.addUpdateRange(p.base * a.itemSize, p.n * a.itemSize); a.needsUpdate = true; }
        if (!now && !(p.copy >= 0 && o.instanceMatrix.version !== p.seen)) continue;
        if (p.copy >= 0) { p.seen = o.instanceMatrix.version; _m.fromArray(all, at).multiply(o.getMatrixAt(p.copy, _c)); this.rel.set(_m.elements, p.id * 16); } else for (let k = 0; k < 16; k++) this.rel[p.id * 16 + k] = all[at + k];
        p.place = p.copy >= 0 ? -1 : i; moved = true;
      }
    }
    if (moved) this.table.needsUpdate = true; this.placed = true;
  }
  chain() {
    const nodes = [], index = new Map(), of = new Map(); for (const s of this.src) { if (!of.has(s.mesh)) of.set(s.mesh, []); of.get(s.mesh).push(s); }
    const add = (o) => { if (o === this.root) return -1; if (!o) return -2; if (index.has(o)) return index.get(o); const up = add(o.parent), i = nodes.length; index.set(o, i); nodes.push({ o, up, s: of.get(o) || null }); return i; };
    for (const o of of.keys()) add(o); this.nodes = nodes; this.own = new Float64Array(nodes.length * 16).fill(NaN); this.all = new Float64Array(nodes.length * 16); this.mark = new Uint8Array(nodes.length);
  }
  updateMatrixWorld(force) { super.updateMatrixWorld(force); this.sync(); }     // (last of the model's children: the parts have their places by now)

  // three.js calls this for each camera that is about to draw the aircraft
  update(camera) {
    let level = NONE;
    if (this.lists) {
      // out of the picture altogether (its box, in its own frame, against what the camera takes in)
      viewIn(_f, camera, this.root.matrixWorld);
      if (!_f.intersectsBox(this.reach)) { for (const G of this.groups) G.mesh.visible = false; if (this.stale) this.shade(); return; }
      const R = this.reach;
      this.inside = _f.planes.every(({ normal: n, constant: c }) => n.x * (n.x > 0 ? R.min.x : R.max.x) + n.y * (n.y > 0 ? R.min.y : R.max.y) + n.z * (n.z > 0 ? R.min.z : R.max.z) + c >= 0);
      const b = this.box, p = _p.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(_inv.copy(this.root.matrixWorld).invert()), rt = this.renderer.getRenderTarget();
      const d = Math.hypot(Math.max(b.min.x - p.x, 0, p.x - b.max.x), Math.max(b.min.y - p.y, 0, p.y - b.max.y), Math.max(b.min.z - p.z, 0, p.z - b.max.z));
      const dot = 2 * d / (camera.projectionMatrix.elements[5] * (rt ? rt.height : this.renderer.domElement.height)), most = dot * (camera.dull || 0.6);       // (metres on the aircraft that one dot of the picture covers; `dull`: a mirror image that is blurred anyway)
      while (level < ERRS.length && ERRS[level] <= most) level++;
    }
    this.level = level;
    for (const G of this.groups) { const g = this.fill(G, level); G.mesh.geometry = g; G.mesh.visible = g.userData.count > 0; }
    if (this.stale) this.shade();
  }

  // the corners of one part's triangles, in the list for this level
  corners(s, level) {
    const L = this.lists?.[level][s.id]; if (L) return L; const I = s.mesh.geometry.index?.array, a = new Uint32Array(s.tri * 3);
    for (let i = 0; i < a.length; i++) a[i] = (I ? I[i] : i) + s.base; if (s.flip) for (let i = 0; i < a.length; i += 3) { const t = a[i]; a[i] = a[i + 1]; a[i + 1] = t; } return a;
  }

  // One stand-in casts the whole aircraft's shadow, with corners of its own. A shadow map's dot is larger
  // than what list 3 leaves out.
  shade() {
    this.stale = false; const from = this.src.filter((s) => s.casts);
    if (!this.cast || this.cast.userData.whole && this.thinned) {
      const lists = from.map((s) => this.corners(s, SHADE)), all = new Uint32Array(lists.reduce((n, l) => n + l.length, 0)), old = []; let p = 0, nv = 0;
      from.forEach((s, k) => { const to = new Int32Array(s.n).fill(-1); s.first = p; for (const v of lists[k]) { let i = to[v - s.base]; if (i < 0) { i = to[v - s.base] = nv++; old.push(v); } all[p++] = i; } s.count = p - s.first; s.upto = nv; });
      const pos = new Float32Array(nv * 3), part = new Uint16Array(nv * 2); let i = 0;
      for (const s of from) for (const P = s.group.attrs.position.array; i < s.upto; i++) { const v = old[i] * 3; pos[i * 3] = P[v]; pos[i * 3 + 1] = P[v + 1]; pos[i * 3 + 2] = P[v + 2]; part[i * 2] = s.id; }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('skinIndex', new THREE.BufferAttribute(part, 2)); g.setIndex(new THREE.BufferAttribute(nv > 65535 ? new Uint32Array(p) : new Uint16Array(p), 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e3);
      if (this.cast) { this.cast.geometry.dispose(); this.cast.removeFromParent(); }
      this.castAll = all; const c = this.cast = new ShadowProxy(g); c.isSkinnedMesh = true; c.skeleton = this.skeleton; c.matrixAutoUpdate = false; c.frustumCulled = false; c.userData.whole = !this.thinned; this.add(c);
      if (from[0].own) c.layers.mask = from[0].group.mesh.layers.mask;          // (it throws its shadow where its parts did)
      c.onBeforeShadow = () => g.setDrawRange(0, this.casting); c.onBeforeRender = () => g.setDrawRange(0, -1);
      for (const o of this.casters) if (o.parent && from.some((s) => s.mesh === o.parent)) { this.replaced.push([o, o.parent]); o.removeFromParent(); }
    }
    const ix = this.cast.geometry.index; let p = 0; for (const s of from) if (this.shown[s.id]) { ix.array.set(this.castAll.subarray(s.first, s.first + s.count), p); p += s.count; }
    ix.needsUpdate = true; this.casting = p;
  }

  // which mesh draws this part now
  of(mesh) { for (const s of this.src) if (s.mesh === mesh) return s.group.mesh; for (const x of this.more) { const o = x.of(mesh); if (o !== mesh) return o; } return mesh; }

  // Work out the shorter lists: first for what can be seen now, and with `rest` for what is inside. Until they are here
  // the whole model is drawn.
  async thin(rest = false) {
    const nodes = new Map();
    if (!this.box) {
      const box = this.box = new THREE.Box3(); for (const s of this.src) { const g = s.mesh.geometry; if (!g.boundingBox) g.computeBoundingBox(); if (this.shown[s.id] || this.only) box.union(new THREE.Box3().copy(g.boundingBox).applyMatrix4(_m.fromArray(this.rel, s.id * 16))); }
      this.reach = box.clone().expandByScalar(0.4); box.expandByScalar(-0.15 * Math.min(box.max.x - box.min.x, box.max.y - box.min.y, box.max.z - box.min.z));       // (its corners are air)
    }
    const first = !this.lists, lists = this.lists || [[], ...ERRS.map(() => [])], places = this.places || lists.map(() => []), shown = this.shown.slice();
    for (const s of this.src) {
      if (lists[0][s.id] || s.copy > 0 || !rest && !shown[s.id]) continue;
      s.mesh.updateMatrix(); const k = s.mesh.parent.uuid + Array.from(s.mesh.matrix.elements, (x) => x.toFixed(5)).join() + (s.copy < 0 ? '' : s.mesh.uuid); if (!nodes.has(k)) nodes.set(k, []); nodes.get(k).push(s);
    }
    // The largest first. What has come in is taken up now and then, not each time: that sends the card a new list.
    const heavy = (l) => l.reduce((n, s) => n + s.tri, 0); let fresh = [], at = performance.now(); this.lists = lists; this.places = places;
    const take = () => { for (const s of fresh) for (const g of s.group.geo) if (g) g.userData.stale = true; fresh = []; at = performance.now(); };
    await Promise.all([...nodes.values()].sort((a, b) => heavy(b) - heavy(a)).map(async (part) => {
      const scale = Math.cbrt(Math.abs(_m.fromArray(this.rel, part[0].id * 16).determinant())) || 1;
      const out = await ask(() => ({ errs: ERRS.map((x) => x / scale), cell: CELL / scale, parts: part.map((s) => { const { position, ...more } = s.mesh.geometry.attributes; return { pos: position.array.slice(), index: s.mesh.geometry.index?.array.slice() || null, attrs: Object.entries(more).map(([k, a]) => ({ array: a.array.slice(), size: a.itemSize, normal: k === 'normal', print: k === 'uv' })), base: s.base, flip: s.flip, most: s.mesh.material.transparent ? 0.00015 / scale : 1 }; }) }));
      out.lists.forEach((l, i) => part.forEach((s, j) => {
        lists[i][s.id] = l[j]; places[i][s.id] = out.places[i][j]; if (s.copy < 0) return;
        for (const c of s.group.list) if (c.mesh === s.mesh && c !== s) { const a = lists[i][c.id] = l[j].slice(); places[i][c.id] = out.places[i][j]; for (let n = 0; n < a.length; n++) a[n] += c.base - s.base; if (c.flip !== s.flip) for (let n = 0; n < a.length; n += 3) { const t = a[n]; a[n] = a[n + 1]; a[n + 1] = t; } }
      }));
      fresh.push(...part); if (performance.now() - at > 1500) take();
    }));
    take(); if (!first || this.gone) return;
    const cast = new Set(this.casters.map((o) => o.parent)); if (this.casters.length > 6) for (const s of this.src) s.casts ||= cast.has(s.mesh) && !!lists[SHADE][s.id];
    this.thinned = true; this.stale = this.src.some((s) => s.casts);
    // (where one shape already casts for many parts, as on the older models, that shape is thinned as it is)
    await Promise.all(this.casters.map(async (o) => {
      const was = o.geometry, P = was.attributes.position; if (!o.parent || cast.has(o.parent) && this.casters.length > 6 && this.src.some((s) => s.mesh === o.parent) || o.userData.light || !was.index || !(P.array instanceof Float32Array)) return;
      const out = await ask(() => ({ errs: [ERRS[SHADE - 1]], cell: 1e3, parts: [{ pos: P.array.slice(), index: was.index.array.slice(), attrs: [], base: 0, flip: false, most: 1 }] })), list = out.lists[1][0];
      const to = new Int32Array(P.count).fill(-1); let n = 0; for (const v of list) if (to[v] < 0) to[v] = n++;
      const pos = new Float32Array(n * 3), index = n > 65535 ? new Uint32Array(list.length) : new Uint16Array(list.length); for (let v = 0; v < P.count; v++) if (to[v] >= 0) pos.set(P.array.subarray(v * 3, v * 3 + 3), to[v] * 3); for (let i = 0; i < list.length; i++) index[i] = to[list[i]];
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(new THREE.BufferAttribute(index, 1)); g.boundingSphere = was.boundingSphere; g.boundingBox = was.boundingBox; o.geometry = g; o.userData.light = true; was.dispose();
    }));
  }
}
